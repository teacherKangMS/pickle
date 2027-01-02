/* =====================================================================
   world.engine.js — 02 부유 하늘섬 신전 (02-sky-island-sanctuary) · v4.0 실사 PBR
   three.js r159 · 단일 파일 엔진 (런타임 외부 요청 0)
   - Poly Haven CC0 HDRI(sunflowers_puresky) → PMREM IBL + 태양 방향 DirectionalLight(2048 PCFSoft)
   - Poly Haven CC0 PBR 텍스처(diff/nor/ARM)로 지은 석조 성역(신전·회랑·개선문·구름다리·제단)
   - Poly Haven CC0 PBR GLB(석상·천마·흉상·화로·문·절벽·식생·제기) 로컬 번들
   - 자체 내장 Idle/Walk/Run 클립 리깅 캐릭터(hero.glb, 정면 +Z) · 속도 기반 가중치 정규화(합 1.0)
   - Box3 슬라이딩 충돌 · 경계 클램프 · 카메라 스프링암 Raycaster(0.4m 앞 당김, 지면 +0.85m)
   - Kenney CC0 VFX PNG · 유물 5곳 클릭 → 슬라이드 드로어(배경 유지)
   ===================================================================== */
(function () {
  'use strict';
  var C = window.WORLD_CONFIG;
  var doc = document, root = doc.documentElement;
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function V3(x, y, z) { return new THREE.Vector3(x, y, z); }
  function qs(s, r) { return (r || doc).querySelector(s); }
  function qsa(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  var EHOOKS = null;   // 꾸미기 스튜디오(vendor/w02.editor.js)가 붙이는 입력·상태 훅
  function editorOn() { return !!(EHOOKS && EHOOKS.active && EHOOKS.active()); }

  /* ---------- WebGL probe ---------- */
  function webglOK() {
    try {
      var cv = doc.createElement('canvas');
      var gl = cv.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) || cv.getContext('webgl', { failIfMajorPerformanceCaveat: false });
      return !!gl;
    } catch (e) { return false; }
  }
  if (!webglOK()) { root.classList.add('no3d'); window.__world = { ready: false, error: 'no-webgl' }; return; }

  /* ---------- renderer ---------- */
  var canvas = doc.getElementById('stage');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch (e) { root.classList.add('no3d'); window.__world = { ready: false, error: 'no-renderer' }; return; }
  var IS_SOFTWARE = false, IS_MOBILE = false;
  try {
    var _gl = renderer.getContext();
    var _dbg = _gl.getExtension('WEBGL_debug_renderer_info');
    if (_dbg) { var _rn = String(_gl.getParameter(_dbg.UNMASKED_RENDERER_WEBGL) || ''); IS_SOFTWARE = /swiftshader|llvmpipe|software/i.test(_rn); }
  } catch (e) {}
  try { IS_MOBILE = !!((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || Math.min(window.innerWidth, window.innerHeight) < 700); } catch (e) {}
  /* 모바일 경량화: 픽셀비 상한·섀도 맵 해상도·포스트 MSAA 샘플을 기기 티어에 맞춤 */
  var DPR_CAP = IS_MOBILE ? Math.min(C.dprMax || 1.75, (C.mobile && C.mobile.dprMax) || 1.45) : (C.dprMax || 1.75);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = C.exposure || 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  if (C.shadows !== false && (!IS_SOFTWARE || /[?&]shadows=1/.test(location.search))) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  var ctxLost = false;
  canvas.addEventListener('webglcontextlost', function (e) { ctxLost = true; }, false);
  canvas.addEventListener('webglcontextrestored', function () { ctxLost = false; }, false);
  var MAX_ANISO = 8;
  try { MAX_ANISO = renderer.capabilities.getMaxAnisotropy() || 8; } catch (e) {}
  function tuneTex(t) { if (t && t.isTexture) { t.anisotropy = MAX_ANISO; if (t.generateMipmaps) t.needsUpdate = true; } return t; }

  var scene = new THREE.Scene();
  if (C.background !== undefined) scene.background = new THREE.Color(C.background);
  if (C.fog) scene.fog = new THREE.FogExp2(C.fog.color, C.fog.density);
  var camera = new THREE.PerspectiveCamera(C.fov || 42, window.innerWidth / window.innerHeight, 0.1, C.far || 640);
  camera.position.set(0, 3, 12);

  /* =====================================================================
     AAA 그래픽 코어 v1.0 연결 — 기본 ON(After) · ?gfx=0 이면 기존 파이프라인(Before)
     AgX+Grade · Selective HDR Bloom · RCAS+IGN · Tight Shadow · Contact Shadow · Rim · Anisotropy Max
     ===================================================================== */
  var GFX_QUERY = window.location.search || '';
  var GFX = (window.GraphicsCore && !/[?&]gfx=0(?:&|$)/.test(GFX_QUERY))
    ? window.GraphicsCore.create({ renderer: renderer, scene: scene, camera: camera, search: GFX_QUERY, pipeline: false })
    : null;
  var gfxPipeline = null, tightShadow = null;
  var gfxContacts = [], gfxHeroContact = null;
  var gfxRim = { hero: null, dragon: null };
  var gfxExposure = 0.97;
  var PA = window.PassAShade || null;   /* Pass A 셰이딩 라이브러리(vendor/w02.passA.js) */
  var PB = window.PassBAtmos || null;   /* Pass B 대기 원근·갓레이·파티클 라이브러리(vendor/w02.passB.js) */
  if (GFX) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    /* 픽셀비 상한을 graphics.core 티어(dprMax)에도 맞춤 (모바일 balanced 1.5 · lite 1.0) */
    var _gfxPrCap = Math.min(DPR_CAP, GFX.tier.dprMax);
    if (_gfxPrCap !== DPR_CAP) { DPR_CAP = _gfxPrCap; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP)); renderer.setSize(window.innerWidth, window.innerHeight, false); }
  }

  /* =====================================================================
     POST PASS — half-float HDR RT → ACESFilmic + grade + IGN dithering
     ===================================================================== */
  var post = null;
  (function initPost() {
    if (GFX || !C.post || !renderer.capabilities.isWebGL2) return;
    try {
      var rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false });
      try {
        var smp = C.post.samples === undefined ? 2 : C.post.samples;
        if (IS_SOFTWARE) smp = 0; else if (IS_MOBILE) smp = Math.min(smp, (C.mobile && C.mobile.postSamples !== undefined) ? C.mobile.postSamples : 1);
        rt.samples = smp;
      } catch (e) {}
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: rt.texture }, uExposure: { value: C.exposure || 1.0 },
          uDither: { value: C.post.dither === undefined ? 1.5 : C.post.dither },
          uContrast: { value: C.post.contrast === undefined ? 1.04 : C.post.contrast },
          uSaturation: { value: C.post.saturation === undefined ? 1.06 : C.post.saturation },
          uLift: { value: new THREE.Vector3().fromArray(C.post.lift || [0, 0, 0]) },
          uGain: { value: new THREE.Vector3().fromArray(C.post.gain || [1, 1, 1]) },
          uVignette: { value: C.post.vignette === undefined ? 0.14 : C.post.vignette },
          uBloom: { value: C.post.bloom === undefined ? 0 : C.post.bloom },
          uBloomThresh: { value: C.post.bloomThresh === undefined ? 0.92 : C.post.bloomThresh },
          uRes: { value: new THREE.Vector2(2, 2) }
        },
        vertexShader: ['varying vec2 vUv;', 'void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'].join('\n'),
        fragmentShader: [
          'uniform sampler2D tDiffuse;', 'uniform float uExposure, uDither, uContrast, uSaturation, uVignette, uBloom, uBloomThresh;',
          'uniform vec3 uLift, uGain;', 'uniform vec2 uRes;', 'varying vec2 vUv;',
          'vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }',
          'vec3 ACESFilmic(vec3 color){',
          '  const mat3 ACESInputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));',
          '  const mat3 ACESOutputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));',
          '  color *= uExposure / 0.6;', '  color = ACESInputMat * color;', '  color = RRTAndODTFit(color);', '  color = ACESOutputMat * color;',
          '  return clamp(color, 0.0, 1.0);', '}',
          'vec3 linToSRGB(vec3 c){ return mix(pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, step(c, vec3(0.0031308))); }',
          'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }',
          'void main(){',
          '  vec3 col = texture2D(tDiffuse, vUv).rgb;',
          '  vec2 tx = 1.0 / uRes;',
          '  vec3 bl = vec3(0.0);',
          '  for (int i = 0; i < 8; i++) {',
          '    float a = float(i) * 0.785398 + 0.3927;',
          '    float rr = 2.4 + 2.2 * mod(float(i), 2.0);',
          '    vec3 s = texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * tx * rr).rgb;',
          '    float sl = dot(s, vec3(0.2126, 0.7152, 0.0722));',
          '    bl += s * smoothstep(uBloomThresh, uBloomThresh + 1.1, sl);',
          '  }',
          '  col += bl * (uBloom * 0.125);',
          '  col = ACESFilmic(col);', '  col = linToSRGB(col);',
          '  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));',
          '  col = mix(vec3(l), col, uSaturation);',
          '  col = (col - 0.5) * uContrast + 0.5;',
          '  col = col * uGain + uLift;',
          '  vec2 q = vUv - 0.5; float vig = 1.0 - dot(q, q) * uVignette * 2.6; col *= clamp(vig, 0.0, 1.0);',
          '  float n = ign(gl_FragCoord.xy) + ign(gl_FragCoord.xy + vec2(17.0, 31.0)) - 1.0;',
          '  col += n * (uDither / 255.0);', '  col = clamp(col, 0.0, 254.0 / 255.0);',
          '  gl_FragColor = vec4(col, 1.0);', '}'
        ].join('\n'),
        depthTest: false, depthWrite: false, toneMapped: false
      });
      var qScene = new THREE.Scene();
      var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      quad.frustumCulled = false;
      qScene.add(quad);
      post = { rt: rt, mat: mat, scene: qScene, cam: new THREE.Camera() };
      sizePost();
    } catch (e) { console.warn('[world] post pass disabled', e); post = null; }
  })();
  if (GFX) {
    gfxPipeline = GFX.createPipeline({
      tone: 'agx',                 // AgX + 쉐도우 쿨블루 × 하이라이트 웜골드 그레이딩
      threshold: 1.35, knee: 0.42, // Pass A: Selective HDR Bloom threshold ≥ 1.35 (화이트아웃 금지)
      sharpness: 0.35,             // RCAS 샤프닝 (0.32~0.38)
      vignetteStrength: 0.30,
      look: { contrast: 1.13, slope: 1.05, saturation: 1.28 },
      /* Complementary Split Toning — 밝은 곳 따뜻 / 그림자 청록-코발트 미세 보정 */
      grading: { saturation: 1.10, split: 1.0, shadowCool: [0.885, 0.96, 1.135], highlightWarm: [1.12, 1.03, 0.865] }
    });
    sizePost();
  }
  function sizePost() {
    if (gfxPipeline) {
      var bs = renderer.getDrawingBufferSize(new THREE.Vector2());
      gfxPipeline.setSize(window.innerWidth, window.innerHeight, bs.x, bs.y);
    }
    if (!post) return;
    var size = renderer.getDrawingBufferSize(new THREE.Vector2());
    post.rt.setSize(size.x, size.y);
    post.mat.uniforms.uRes.value.set(size.x, size.y);
  }
  function renderFrame() {
    if (gfxPipeline) {
      syncGfxFrame();
      gfxPipeline.render({ exposure: gfxExposure, bloom: 0.18, threshold: 1.35, knee: 0.42, time: simTime || 0 });
      return;
    }
    if (post) {
      renderer.setRenderTarget(post.rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(post.scene, post.cam);
    } else {
      renderer.render(scene, camera);
    }
  }

  /* After 전용 매 프레임 동기화 — Tight Shadow(플레이어 추적) · 주인공 Contact Decal */
  function syncGfxFrame() {
    if (tightShadow) tightShadow.update(hero.pos, { dir: sunDirV });
    if (gfxHeroContact) { gfxHeroContact.visible = true; gfxHeroContact.setGround(hero.pos.x, terrainH(hero.pos.x, hero.pos.z) + 0.02, hero.pos.z); }
  }

  /* =====================================================================
     SKY — Poly Haven HDRI graded equirect → PMREM IBL · sun direction
     ===================================================================== */
  var skyInfo = { ready: false, sun: null };
  var sunDirV = V3(-0.42, 0.68, 0.60).normalize();
  var skyDome = null;
  /* 4K equirect 스카이박스 돔 — 카메라 추적 없이 뷰 행렬만Rotation 으로 항상 같은 하늘 (far plane xyww) */
  function initSkyDome(tex, intensity, contrast) {
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    var mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex }, uIntensity: { value: intensity }, uContrast: { value: contrast } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 pos = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = pos.xyww; }',
      fragmentShader: [
        'uniform sampler2D uMap; uniform float uIntensity, uContrast; varying vec3 vDir;',
        'void main(){',
        '  vec3 d = normalize(vDir);',
        '  float u = atan(d.z, d.x) * 0.15915494 + 0.5;',
        '  float v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5;',
        '  vec3 c = texture2D(uMap, vec2(u, v)).rgb;',
        '  c = max(vec3(0.0), (c - 0.18) * uContrast + 0.18);',
        '  gl_FragColor = vec4(c * uIntensity, 1.0);',
        '}'
      ].join('\n'),
      side: THREE.BackSide, depthTest: true, depthWrite: false, fog: false, toneMapped: false
    });
    /* Pass B: 하늘 수평선 컨버전스 밴드 + 하반구 구름바다 블렌드 */
    if (PB) PB.patchSkyDome(mat);
    skyDome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
    skyDome.frustumCulled = false;
    skyDome.renderOrder = -1000;
    skyDome.name = 'sky-dome-4k';
    scene.add(skyDome);
    return skyDome;
  }

  function analyzeSun(img) {
    try {
      var c = doc.createElement('canvas'); c.width = 256; c.height = 128;
      var g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 256, 128);
      var d = g.getImageData(0, 0, 256, 128).data;
      var lum = new Float32Array(256 * 128), maxL = 0, i;
      for (i = 0; i < lum.length; i++) {
        var r = d[i * 4] / 255, gg = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255;
        var l = 0.2126 * r + 0.7152 * gg + 0.0722 * b; lum[i] = l; if (l > maxL) maxL = l;
      }
      var th = maxL * 0.90, sx = 0, sy = 0, sw = 0;
      for (var y = 0; y < 64; y++) for (var x = 0; x < 256; x++) {
        var ll = lum[y * 256 + x];
        if (ll >= th) { var w = ll - th + 1e-4; sx += x * w; sy += y * w; sw += w; }
      }
      if (sw <= 0) return null;
      var u = (sx / sw + 0.5) / 256, v = (sy / sw + 0.5) / 128;
      var lat = (0.5 - v) * Math.PI, phi = (u - 0.5) * Math.PI * 2;
      var dx = Math.cos(phi) * Math.cos(lat), dy = Math.sin(lat), dz = Math.sin(phi) * Math.cos(lat);
      return { u: u, v: v, dir: { x: dx, y: dy, z: dz }, elevation: lat * 180 / Math.PI, azimuth: phi * 180 / Math.PI };
    } catch (e) { return null; }
  }

  var skyReady = (function () {
    var S = C.sky;
    function loadSkyTex(url) {
      return new Promise(function (res) {
        new THREE.TextureLoader().load(url, function (t) { res(t); }, undefined, function () { res(null); });
      });
    }
    return Promise.all([loadSkyTex(S.url), S.bgUrl ? loadSkyTex(S.bgUrl) : Promise.resolve(null)]).then(function (arr) {
      var tex = arr[0], bg = arr[1];
      if (!tex) return false;
      var img = tex.image;
      var sunHint = analyzeSun(img);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
      tuneTex(tex);
      try {
        var pm = new THREE.PMREMGenerator(renderer);
        pm.compileEquirectangularShader();
        var rt = pm.fromEquirectangular(tex);
        rt.texture.name = 'PMREM_sky-island-sanctuary';
        scene.environment = rt.texture;
        pm.dispose();
      } catch (e) { console.warn('[world] pmrem failed', e); }
      /* GIGA-02: 4K 선명 스카이박스는 scene.background 전용 — PMREM IBL 은 기존 sky.jpg 그대로 */
      var bgTex = tex;
      if (bg) {
        bg.mapping = THREE.EquirectangularReflectionMapping;
        bg.colorSpace = THREE.SRGBColorSpace;
        bg.minFilter = THREE.LinearFilter; bg.magFilter = THREE.LinearFilter;
        bg.generateMipmaps = false;
        bgTex = bg;
      }
      var bgInt = S.backgroundIntensity === undefined ? 1 : S.backgroundIntensity;
      try {
        initSkyDome(bgTex, bgInt, S.backgroundContrast === undefined ? 1.0 : S.backgroundContrast);
      } catch (e) { console.warn('[world] skydome failed', e); scene.background = bgTex; scene.backgroundIntensity = bgInt; }
      if (sunHint && sunHint.dir && sunHint.dir.y > 0.05) {
        /* Pass A: 골든아워 태양 고도 ~26° — 하늘 힌트의 방위각은 유지하고 고도만 낮춘다 */
        var pEl = 26 * Math.PI / 180;
        var phx = sunHint.dir.x, phz = sunHint.dir.z, phl = Math.sqrt(phx * phx + phz * phz) || 1;
        sunDirV = V3((phx / phl) * Math.cos(pEl), Math.sin(pEl), (phz / phl) * Math.cos(pEl)).normalize();
        skyInfo.sun = sunHint;
        skyInfo.goldenEl = 26;
      }
      if (PA) PA.setSun(sunDirV);
      if (PB) PB.setSun(sunDirV);
      skyInfo.ready = true;
      return true;
    });
  })();

  /* ---------- lights ---------- */
  var L = C.light;
  var hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiIntensity);
  scene.add(hemi);
  var amb = new THREE.AmbientLight(L.ambientColor, L.ambientIntensity);
  scene.add(amb);
  var sun = new THREE.DirectionalLight(L.sunColor, L.sunIntensity);
  sun.position.copy(sunDirV).multiplyScalar(70);
  sun.target.position.set(0, 0, -1);
  scene.add(sun); scene.add(sun.target);
  if (renderer.shadowMap && renderer.shadowMap.enabled) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(IS_MOBILE ? ((C.mobile && C.mobile.shadowMap) || 1024) : 2048, IS_MOBILE ? ((C.mobile && C.mobile.shadowMap) || 1024) : 2048);
    sun.shadow.camera.near = 30; sun.shadow.camera.far = 150;
    sun.shadow.camera.left = -28; sun.shadow.camera.right = 28; sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -28;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.045;
  }
  /* After: 같은 태양 라이트를 24~28m Tight Player-Following Shadow(texel-snap)로 전환 */
  if (GFX) {
    tightShadow = GFX.createTightShadow({
      light: sun, scene: scene,
      size: Math.min(28, GFX.tier.shadowBox), mapSize: GFX.tier.shadowSize,
      softness: GFX.tier.softness, near: 2, far: 150, distance: 60,
      bias: -0.0005, normalBias: 0.045
    });
  }
  skyReady.then(function (ok) {
    if (ok && !GFX) { sun.position.copy(sunDirV).multiplyScalar(70); sun.target.position.set(0, 0, -1); sun.target.updateMatrixWorld(); }
  });
  var pointLights = [];
  (L.pointLights || []).forEach(function (pl) {
    var p = new THREE.PointLight(pl.color, pl.intensity, pl.distance, pl.decay === undefined ? 2 : pl.decay);
    p.position.set(pl.pos[0], pl.pos[1], pl.pos[2]);
    scene.add(p);
    pointLights.push({ light: p, base: pl.intensity, flicker: pl.flicker || 0, seed: pointLights.length * 1.7 });
  });

  /* =====================================================================
     LOADING — GLB cache + instances + colliders + camera proxies
     ===================================================================== */
  var loader = new THREE.GLTFLoader();
  var glbCache = {};
  function loadGLB(url) {
    if (!glbCache[url]) glbCache[url] = new Promise(function (res, rej) {
      loader.load(url, function (g) { res(g); }, undefined, function (e) { rej(e || new Error('glb fail ' + url)); });
    });
    return glbCache[url];
  }
  var colliders = [];
  var proxyGroup = new THREE.Group(); proxyGroup.name = 'camera-proxies';
  scene.add(proxyGroup);
  var proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  var mixers = [];
  var aoTex = null;

  function registerCollider(cx, cz, hx, hz, top, label, baseY, walk) {
    var c = { minx: cx - hx, maxx: cx + hx, minz: cz - hz, maxz: cz + hz, top: top, label: label || 'solid', baseY: baseY === undefined ? 0 : baseY, walk: walk === undefined ? (baseY === undefined ? 0 : baseY) < 1.8 : !!walk };
    c.cx = cx; c.cz = cz; c.hx = hx; c.hz = hz;
    colliders.push(c);
    if (top - c.baseY > 0.5 && aoTex) {
      var ao = new THREE.Mesh(new THREE.PlaneGeometry(hx * 3.0, hz * 3.0), new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, opacity: 0.36, depthWrite: false, toneMapped: false }));
      ao.rotation.x = -Math.PI / 2;
      ao.position.set(cx, c.baseY + 0.022 + (colliders.length % 7) * 0.0012, cz);
      ao.renderOrder = 1;
      scene.add(ao);
      c.ao = ao;
    }
    var bh = Math.max(0.2, c.top - c.baseY);
    var box = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, bh, hz * 2), proxyMat);
    box.position.set(cx, c.baseY + bh * 0.5, cz);
    proxyGroup.add(box);
    c.proxy = box;
    return c;
  }

  function applyTransform(obj, def) {
    if (def.pos) obj.position.set(def.pos[0], def.pos[1], def.pos[2]);
    obj.rotation.order = 'YXZ';
    if (def.rotX !== undefined) obj.rotation.x = def.rotX;
    if (def.rotY !== undefined) obj.rotation.y = def.rotY;
    if (def.rotZ !== undefined) obj.rotation.z = def.rotZ;
    if (def.scale !== undefined) {
      if (Array.isArray(def.scale)) obj.scale.set(def.scale[0], def.scale[1], def.scale[2]);
      else obj.scale.setScalar(def.scale);
    }
  }

  function prepScene(rootObj) {
    rootObj.traverse(function (o) {
      if (o.isMesh) {
        o.frustumCulled = true;
        if (o.material) {
          var ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(function (m) {
            if (m.map) tuneTex(m.map);
            if (m.normalMap) tuneTex(m.normalMap);
            if (m.roughnessMap) tuneTex(m.roughnessMap);
            if (m.metalnessMap) tuneTex(m.metalnessMap);
            if (m.envMapIntensity === undefined || m.envMapIntensity === 1) m.envMapIntensity = 0.85;
            if (m.metalness !== undefined && m.metalnessMap) m.metalness = 1.0;
            m.needsUpdate = true;
          });
        }
        if (renderer.shadowMap && renderer.shadowMap.enabled) { o.castShadow = true; o.receiveShadow = true; }
      }
    });
    /* Pass B: 높이 기반 공중 안개 주입 (스튜디오 에디터가 나중에 놓는 소품에도 적용) */
    if (PB) PB.applyHaze(rootObj);
  }

  function instantiate(gltf, def) {
    var obj = gltf.scene.clone(true);
    applyTransform(obj, def);
    var pf = def.pivotFix || (C.pivotFix && C.pivotFix[def.url]);
    if (pf) {
      // 모델 로컬 XZ 중심이 원점이 아닌 식생: 중심을 노드 원점에 맞춘 뒤 회전·스케일 적용
      var holder = new THREE.Group();
      holder.position.copy(obj.position);
      holder.rotation.copy(obj.rotation);
      holder.scale.copy(obj.scale);
      obj.position.set(-pf[0], 0, -pf[1]);
      obj.rotation.set(0, 0, 0);
      obj.scale.set(1, 1, 1);
      holder.add(obj);
      obj = holder;
    }
    if (def.only && def.only.length) {
      obj.traverse(function (o) { if (o.isMesh) o.visible = def.only.indexOf(o.name) >= 0; });
    }
    prepScene(obj);
    /* Pass A · Pillar 2: 부유섬 암반(이끼 윗면 블렌드·슬레이트 측면·지층) / 석상·석조 유물(대리석 톤 매칭) */
    if (PA) {
      var paUrl = def.url || '';
      if (/mountainside|rock_face|coastal_cliff/.test(paUrl)) {
        obj.traverse(function (o) { if (o.isMesh && o.material) { var pms = Array.isArray(o.material) ? o.material : [o.material]; pms.forEach(function (m) { PA.rock(m); }); } });
      } else {
        var paStKey = null;
        for (var paSk in PA.STATUE_CFG) if (paUrl.indexOf(paSk) >= 0) { paStKey = paSk; break; }
        if (paStKey) obj.traverse(function (o) { if (o.isMesh && o.material) { var pms = Array.isArray(o.material) ? o.material : [o.material]; pms.forEach(function (m) { PA.statue(m, PA.STATUE_CFG[paStKey]); }); } });
      }
    }
    /* Round 6: 섬 하부 암반(mountainside · rock_face)은 단면(오픈 껍질)이라 안쪽이 비쳐 보이므로 양면 렌더 */
    if (/mountainside|rock_face_0[12]/.test(def.url || '')) {
      obj.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (m) { m.side = THREE.DoubleSide; m.needsUpdate = true; });
      });
    }
    scene.add(obj);
    if (def.collider) {
      var c = def.collider;
      registerCollider(def.pos[0], def.pos[2], c.hx, c.hz, c.top, c.label, c.baseY === undefined ? def.pos[1] : c.baseY, c.walk);
    }
    return obj;
  }

  /* =====================================================================
     동적 콜라이더 · 모델 복제 · 히어로 탈출 (꾸미기 스튜디오가 쓰는 엔진 훅)
     ===================================================================== */
  function addColliderBox(box, label) {
    var cx = (box.min.x + box.max.x) * 0.5, cz = (box.min.z + box.max.z) * 0.5;
    var hx = Math.max(0.06, (box.max.x - box.min.x) * 0.5), hz = Math.max(0.06, (box.max.z - box.min.z) * 0.5);
    var baseY = box.min.y, top = Math.max(baseY + 0.12, box.max.y);
    var c = registerCollider(cx, cz, hx, hz, top, label || 'placed', baseY);
    c.dynamic = true;
    return c;
  }
  function removeCollider(c) {
    var i = colliders.indexOf(c); if (i < 0) return false;
    colliders.splice(i, 1);
    if (c.ao) { scene.remove(c.ao); if (c.ao.geometry) c.ao.geometry.dispose(); if (c.ao.material) c.ao.material.dispose(); }
    if (c.proxy) { proxyGroup.remove(c.proxy); if (c.proxy.geometry) c.proxy.geometry.dispose(); }
    return true;
  }
  function removeDynamicColliders() {
    for (var i = colliders.length - 1; i >= 0; i--) if (colliders[i].dynamic) removeCollider(colliders[i]);
  }
  function nudgeHeroOutOfColliders() {
    if (!heroHits(hero.pos.x, hero.pos.z, H.radius)) return false;
    for (var rad = 0.25; rad <= 8; rad += 0.25) {
      for (var a = 0; a < 24; a++) {
        var ang = a * Math.PI / 12;
        var x = hero.pos.x + Math.cos(ang) * rad, z = hero.pos.z + Math.sin(ang) * rad;
        if (inWalkable(x, z) && !heroHits(x, z, H.radius)) {
          hero.pos.x = x; hero.pos.z = z; hero.pos.y = terrainH(x, z); hero.speed = 0; hero.speedSm = 0; hero.target = null;
          if (hero.root) hero.root.position.set(x, hero.pos.y, z);
          return true;
        }
      }
    }
    return false;
  }
  function cloneModel(url) {
    return loadGLB(url).then(function (g) {
      var obj = g.scene.clone(true);
      var pf = C.pivotFix && C.pivotFix[url];
      if (pf) {
        // 식생 원점 보정(허공 풀 제거와 동일 규칙): 로컬 XZ 중심을 원점으로
        var holder = new THREE.Group();
        obj.position.set(-pf[0], 0, -pf[1]);
        holder.add(obj);
        obj = holder;
      }
      prepScene(obj);
      return obj;
    });
  }
  function boxMesh(matKey, w, h, d) {
    var m = new THREE.Mesh(boxGeo(w, h, d, tileOf(matKey)), matOf(matKey));
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  var propsReady = (function () {
    var list = [];
    C.props.forEach(function (def) {
      list.push(loadGLB(def.url).then(function (g) { instantiate(g, def); }));
    });
    return Promise.all(list).then(function () { return true; }).catch(function (e) { console.warn('[world] props', e); return false; });
  })();

  /* =====================================================================
     ARCHITECTURE — Poly Haven PBR 텍스처(diff/nor/ARM)로 짓는 석조 성역
     ===================================================================== */
  var texLoader = new THREE.TextureLoader();
  var M = {};      // material registry
  /* Pass A: 로컬 제작 커스텀 텍스처 (vendor/textures · 외부 URL 0) — 박공 부조 · 포털 룬 석조 · 보텍스 · 천체 마법진 */
  var PA_TEX = { pediment: {}, portalStone: {}, vortex: null, astrolabe: null };
  function paLoadTex(url, srgb) {
    return new Promise(function (res) {
      texLoader.load(url, function (t) {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tuneTex(t); res(t);
      }, undefined, function () { res(null); });
    });
  }
  var texReady = (function () {
    var jobs = [];
    Object.keys(C.mats).forEach(function (key) {
      var d = C.mats[key];
      var entry = M[key] = { tile: d.tile || 2.0 };
      ['diff', 'nor', 'arm'].forEach(function (k) {
        jobs.push(new Promise(function (res) {
          texLoader.load(C.texBase + d[k], function (t) {
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.colorSpace = (k === 'diff') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tuneTex(t);
            entry[k] = t; res(true);
          }, undefined, function () { res(false); });
        }));
      });
    });
    if (PA) {
      var PTT = 'vendor/textures/';
      jobs.push(paLoadTex(PTT + 'temple_pediment_albedo.jpg', true).then(function (t) { PA_TEX.pediment.diff = t; }));
      jobs.push(paLoadTex(PTT + 'temple_pediment_normal.jpg', false).then(function (t) { PA_TEX.pediment.nor = t; }));
      jobs.push(paLoadTex(PTT + 'temple_pediment_rough.jpg', false).then(function (t) { PA_TEX.pediment.arm = t; }));
      jobs.push(paLoadTex(PTT + 'portal_stone_albedo.jpg', true).then(function (t) { if (t) t.wrapS = t.wrapT = THREE.RepeatWrapping; PA_TEX.portalStone.diff = t; }));
      jobs.push(paLoadTex(PTT + 'portal_stone_normal.jpg', false).then(function (t) { if (t) t.wrapS = t.wrapT = THREE.RepeatWrapping; PA_TEX.portalStone.nor = t; }));
      jobs.push(paLoadTex(PTT + 'portal_stone_rough.jpg', false).then(function (t) { if (t) t.wrapS = t.wrapT = THREE.RepeatWrapping; PA_TEX.portalStone.arm = t; }));
      jobs.push(paLoadTex(PTT + 'portal_vortex.jpg', true).then(function (t) { if (t) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; } PA_TEX.vortex = t; }));
      jobs.push(paLoadTex(PTT + 'astrolabe_albedo.jpg', true).then(function (t) { PA_TEX.astrolabe = t; }));
    }
    return Promise.all(jobs).then(function () {
      Object.keys(C.mats).forEach(function (key) {
        var d = C.mats[key], e = M[key];
        var mat = new THREE.MeshStandardMaterial({
          map: e.diff || null, normalMap: e.nor || null, roughnessMap: e.arm || null,
          roughness: d.rough === undefined ? 1.0 : d.rough, metalness: 0.0,
          color: d.tint || 0xffffff, envMapIntensity: d.env === undefined ? 0.8 : d.env
        });
        if (mat.normalMap) mat.normalScale.set(d.nScale || 1.0, d.nScale || 1.0);
        if (e.diff) e.diff.repeat.set(1 / e.tile, 1 / e.tile);
        if (e.nor) e.nor.repeat.set(1 / e.tile, 1 / e.tile);
        if (e.arm) e.arm.repeat.set(1 / e.tile, 1 / e.tile);
        mat.name = 'pbr:' + key;
        /* Round 6: 바닥 원판(floor·mosaic·grass)과 테두리 스커트(rimrock)는 아래에서 올려다보는 각도에서도 뚫리지 않게 양면 */
        if (key === 'rimrock' || key === 'floor' || key === 'grass' || key === 'mosaic') mat.side = THREE.DoubleSide;
        /* Pass A · Pillar 2: 석조 다층 입체 셰이딩(높이 그라데이션·노이즈/줄눈·캐비티·선별 clearcoat·태양 림) */
        if (PA) {
          if (PA.STONE_CFG[key]) mat = PA.stone(mat, PA.STONE_CFG[key]) || mat;
          else if (key === 'gigarock') mat = PA.rock(mat) || mat;
        }
        M[key].material = mat;
      });
      /* Pass A: 신전 박공 부조 프리즈 전용 재질 (커스텀 알베도/노멀/러프니스 + 석조 셰이딩) */
      if (PA && PA_TEX.pediment.diff) {
        var pdm = new THREE.MeshPhysicalMaterial({
          map: PA_TEX.pediment.diff, normalMap: PA_TEX.pediment.nor, roughnessMap: PA_TEX.pediment.arm,
          roughness: 1.0, metalness: 0.0, color: 0xddd3be, envMapIntensity: 0.78,
          clearcoat: 1.0, clearcoatRoughness: 0.42
        });
        pdm.normalScale.set(1.8, 1.8);
        pdm.name = 'pbr:pediment';
        M.pediment = { material: PA.stone(pdm, {
          key: 'pediment', clearcoat: 1.0, clearcoatRough: 0.40,
          bottomAmt: 0.0, bottomEnd: 0.2, topAmt: 0.30, topTint: [1.12, 1.04, 0.86],
          noiseAmt: 0.035, noiseScale: 0.9, jointAmt: 0, cavityAmt: 0.22,
          rimAmt: 0.15, rimPow: 3.0, bounceAmt: 0.05, roughVar: 0.03, fallbackY: [4.86, 6.28]
        }) };
      }
      return true;
    });
  })();

  function matOf(key) { return M[key].material; }
  function tileOf(key) { return M[key].tile; }

  /* box with world-scale UVs (u,v in meters) */
  function boxGeo(w, h, d, tile) {
    var g = new THREE.BoxGeometry(w, h, d);
    var uv = g.attributes.uv;
    var dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (var f = 0; f < 6; f++) for (var i = 0; i < 4; i++) {
      var k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile);
    }
    return g;
  }
  function addBox(parent, matKey, w, h, d, x, y, z, rot) {
    var m = new THREE.Mesh(boxGeo(w, h, d, tileOf(matKey)), matOf(matKey));
    m.position.set(x, y, z);
    if (rot) { m.rotation.order = 'YXZ'; m.rotation.x = rot[0] || 0; m.rotation.y = rot[1] || 0; m.rotation.z = rot[2] || 0; }
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function planarUV(g) {
    var pos = g.attributes.position, uv = g.attributes.uv;
    for (var i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
    return g;
  }
  function discMesh(matKey, r, x, y, z) {
    var g = new THREE.CircleGeometry(r, 96);
    g.rotateX(-Math.PI / 2);
    planarUV(g);
    var m = new THREE.Mesh(g, matOf(matKey));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  function ringMesh(matKey, r0, r1, x, y, z) {
    var g = new THREE.RingGeometry(r0, r1, 128, 1);
    g.rotateX(-Math.PI / 2);
    planarUV(g);
    var m = new THREE.Mesh(g, matOf(matKey));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  function skirtMesh(matKey, r, x, y0, y1, z) {
    var h = y1 - y0;
    var g = new THREE.CylinderGeometry(r, r * 0.985, h, 96, 1, true);
    var uv = g.attributes.uv;
    var ru = Math.round(2 * Math.PI * r / tileOf(matKey));
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * h / tileOf(matKey));
    var m = new THREE.Mesh(g, matOf(matKey));
    m.position.set(x, (y0 + y1) * 0.5, z);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  /* Classical fluted column (base + shaft with entasis + echinus + abacus) */
  function latheMesh(matKey, pts, segs, circRefR, vScale) {
    var g = new THREE.LatheGeometry(pts, segs);
    var uv = g.attributes.uv;
    var ru = Math.max(1, Math.round(2 * Math.PI * circRefR / tileOf(matKey)));
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * vScale);
    var m = new THREE.Mesh(g, matOf(matKey));
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function makeColumn(mmKey, h, r, flutes, far) {
    var grp = new THREE.Group();
    var tile = tileOf(mmKey);
    var plinthH = 0.13;
    addBox(grp, mmKey, r * 2.55, plinthH, r * 2.55, 0, plinthH * 0.5, 0);
    var basePts = [new THREE.Vector2(r * 1.24, plinthH), new THREE.Vector2(r * 1.27, plinthH + 0.05), new THREE.Vector2(r * 1.10, plinthH + 0.11), new THREE.Vector2(r * 1.06, plinthH + 0.16)];
    grp.add(latheMesh(mmKey, basePts, 28, r * 1.2, (plinthH + 0.16) / tile));
    var baseH = plinthH + 0.16;
    var capH = 0.40;
    var shaftH = h - baseH - capH;
    // shaft with entasis + fluting
    var nPts = 15, pts = [];
    for (var i = 0; i <= nPts; i++) {
      var t = i / nPts;
      var rr = r * (1.0 - 0.11 * Math.pow(t, 1.7));
      pts.push(new THREE.Vector2(rr, t * shaftH));
    }
    var sg = new THREE.LatheGeometry(pts, 56);
    if (flutes) {
      var pos = sg.attributes.position;
      for (var vi = 0; vi < pos.count; vi++) {
        var px = pos.getX(vi), pz = pos.getZ(vi), py = pos.getY(vi);
        var ang = Math.atan2(px, pz);
        var rrNow = Math.sqrt(px * px + pz * pz);
        if (rrNow < 1e-4) continue;
        var f = Math.pow(0.5 + 0.5 * Math.cos(flutes * ang), 1.4);
        var mult = 1 - 0.055 * f;
        pos.setX(vi, px * mult); pos.setZ(vi, pz * mult);
      }
      sg.computeVertexNormals();
    }
    var uvs = sg.attributes.uv;
    var ru = Math.max(1, Math.round(2 * Math.PI * r / tile));
    for (var ui = 0; ui < uvs.count; ui++) uvs.setXY(ui, uvs.getX(ui) * ru, uvs.getY(ui) * shaftH / tile);
    var shaft = new THREE.Mesh(sg, matOf(mmKey));
    shaft.position.y = baseH; shaft.castShadow = true; shaft.receiveShadow = true;
    grp.add(shaft);
    // necking + echinus + abacus
    var capY = baseH + shaftH;
    var ech = [new THREE.Vector2(r * 0.88, 0), new THREE.Vector2(r * 0.90, 0.05), new THREE.Vector2(r * 0.96, 0.08), new THREE.Vector2(r * 1.06, 0.17), new THREE.Vector2(r * 1.24, 0.26), new THREE.Vector2(r * 1.26, 0.30)];
    var echM = latheMesh(mmKey, ech, 28, r, 0.30 / tile); echM.position.y = capY; grp.add(echM);
    addBox(grp, mmKey, r * 2.85, 0.12, r * 2.85, 0, capY + 0.34, 0);
    return grp;
  }

  function makeEntablature(mmKey, len, depth, axis) {
    var grp = new THREE.Group();
    var t = tileOf(mmKey);
    function bar(w, h, d, y) {
      var m = new THREE.Mesh(boxGeo(w, h, d, t), matOf(mmKey));
      m.position.y = y; m.castShadow = true; m.receiveShadow = true; grp.add(m);
    }
    bar(len, 0.28, depth * 0.90, 0.14);
    bar(len, 0.24, depth * 0.82, 0.40);
    bar(len + 0.14, 0.18, depth * 1.08, 0.61);
    if (axis === 'z') grp.rotation.y = Math.PI / 2;
    return grp;
  }

  function makePediment(mmKey, halfW, height, thick) {
    var sh = new THREE.Shape();
    sh.moveTo(-halfW, 0); sh.lineTo(halfW, 0); sh.lineTo(0, height); sh.closePath();
    var g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    var t = tileOf(mmKey);
    var uv = g.attributes.uv;
    var useRelief = !!(mmKey === 'marble' && M.pediment && M.pediment.material);
    if (useRelief) {
      /* Pass A: 커스텀 박공 부조 프리즈 텍스처를 위한 정규화 UV (u -halfW..halfW → 0..1, v 0..height → 0..1) */
      var pos = g.attributes.position;
      for (var i = 0; i < uv.count; i++) uv.setXY(i, clamp((pos.getX(i) + halfW) / (2 * halfW), 0, 1), clamp(pos.getY(i) / height, 0, 1));
    } else {
      for (var j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) / t, uv.getY(j) / t);
    }
    g.computeVertexNormals();
    var m = new THREE.Mesh(g, useRelief ? M.pediment.material : matOf(mmKey));
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  function makeRoof(mmKey, yEave, yRidge, halfW, z0, z1, thick) {
    var grp = new THREE.Group();
    var t = tileOf(mmKey);
    var rise = yRidge - yEave;
    var L = Math.sqrt(halfW * halfW + rise * rise);
    var ang = Math.atan2(rise, halfW);
    var depth = z1 - z0, zc = (z0 + z1) * 0.5;
    for (var s = -1; s <= 1; s += 2) {
      var m = new THREE.Mesh(boxGeo(L, thick, depth, t), matOf(mmKey));
      var mx = s * halfW * 0.5, my = (yEave + yRidge) * 0.5;
      var nx = Math.sin(ang) * thick * 0.5 * 1, ny = Math.cos(ang) * thick * 0.5;
      m.position.set(mx + s * nx, my + ny, zc);
      m.rotation.z = -s * ang;
      m.castShadow = true; m.receiveShadow = true;
      grp.add(m);
    }
    return grp;
  }

  function makeArch(mmKey, trimKey, W, H, openW, pierH, thick) {
    var grp = new THREE.Group();
    var sh = new THREE.Shape();
    sh.moveTo(-W / 2, 0); sh.lineTo(W / 2, 0); sh.lineTo(W / 2, H); sh.lineTo(-W / 2, H); sh.closePath();
    var hole = new THREE.Path();
    var r = openW / 2;
    hole.moveTo(-r, 0); hole.lineTo(-r, pierH);
    hole.absarc(0, pierH, r, Math.PI, 0, true);
    hole.lineTo(r, 0); hole.lineTo(-r, 0);
    sh.holes.push(hole);
    var g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 28 });
    var t = tileOf(mmKey);
    var uv = g.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / t, uv.getY(i) / t);
    g.translate(0, 0, -thick / 2);
    var m = new THREE.Mesh(g, matOf(mmKey));
    m.castShadow = true; m.receiveShadow = true;
    grp.add(m);
    var pierCx = (r + W / 2) * 0.5, pierW = (W / 2 - r);
    // pier plinth bases
    addBox(grp, trimKey, pierW + 0.18, 0.36, thick + 0.18, -pierCx, 0.18, 0);
    addBox(grp, trimKey, pierW + 0.18, 0.36, thick + 0.18, pierCx, 0.18, 0);
    // impost moldings
    addBox(grp, trimKey, pierW + 0.12, 0.14, thick + 0.14, -pierCx, pierH - 0.07, 0);
    addBox(grp, trimKey, pierW + 0.12, 0.14, thick + 0.14, pierCx, pierH - 0.07, 0);
    // cornice + keystone
    addBox(grp, trimKey, W + 0.26, 0.22, thick + 0.22, 0, H + 0.11, 0);
    addBox(grp, trimKey, 0.36, 0.64, thick + 0.12, 0, pierH + r + 0.10, 0);
    return grp;
  }

  function makePlinth(mmKey, w, h, d) {
    var grp = new THREE.Group();
    addBox(grp, mmKey, w + 0.18, 0.18, d + 0.18, 0, 0.09, 0);
    addBox(grp, mmKey, w, Math.max(0.05, h - 0.30), d, 0, 0.18 + (h - 0.30) * 0.5, 0);
    addBox(grp, mmKey, w + 0.16, 0.12, d + 0.16, 0, h - 0.06, 0);
    return grp;
  }

  function makeBalustrade(mmKey, len) {
    var grp = new THREE.Group();
    var t = tileOf(mmKey);
    addBox(grp, mmKey, len, 0.16, 0.24, 0, 0.08, 0);
    addBox(grp, mmKey, len, 0.12, 0.27, 0, 0.86, 0);
    addBox(grp, mmKey, 0.28, 1.0, 0.28, -len / 2 + 0.14, 0.50, 0);
    addBox(grp, mmKey, 0.28, 1.0, 0.28, len / 2 - 0.14, 0.50, 0);
    // balusters (instanced lathe)
    var pts = [new THREE.Vector2(0.062, 0), new THREE.Vector2(0.082, 0.10), new THREE.Vector2(0.108, 0.24), new THREE.Vector2(0.075, 0.40), new THREE.Vector2(0.060, 0.50), new THREE.Vector2(0.070, 0.64)];
    var bg = new THREE.LatheGeometry(pts, 12);
    var uvs = bg.attributes.uv;
    var ru = Math.max(1, Math.round(2 * Math.PI * 0.08 / t));
    for (var i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * ru, uvs.getY(i) * 0.64 / t);
    var span = len - 0.56, n = Math.max(2, Math.floor(span / 0.30));
    var inst = new THREE.InstancedMesh(bg, matOf(mmKey), n);
    var m4 = new THREE.Matrix4();
    for (var b = 0; b < n; b++) {
      var bx = -span / 2 + (b + 0.5) * (span / n);
      m4.makeTranslation(bx, 0.16, 0);
      inst.setMatrixAt(b, m4);
    }
    inst.castShadow = true; inst.receiveShadow = true;
    grp.add(inst);
    return grp;
  }

  /* terrain helpers (used by arch builders before world functions are declared) */
  var W = C.world, T = W.temple, BRI = W.bridge, GAR = W.garden;
  function bridgeH(x) {
    if (x >= BRI.deckX0 && x <= BRI.deckX1) {
      var t = clamp((x - BRI.xc) / BRI.halfSpan, -1, 1);
      return BRI.hump * (1 - t * t);
    }
    return W.surfaceY;
  }
  function terrainH(x, z) {
    if (x >= T.x0 && x <= T.x1 && z >= T.z0 && z <= T.z1) return T.top;
    if (Math.abs(x) <= T.stepW && z > T.z1 && z < T.stepZ1) {
      var total = T.stepZ1 - T.z1;
      var d = T.z1 - z;
      var e = 0.12;
      var h = 0.54;
      h += (0.36 - 0.54) * smooth(0.5 * total / 1.5 - e, 0.5 * total / 1.5 + e, d);
      h += (0.18 - 0.36) * smooth(1.0 * total / 1.5 - e, 1.0 * total / 1.5 + e, d);
      h += (0.0 - 0.18) * smooth(total - e, total + e, d);
      return clamp(h, 0, 0.54);
    }
    if (x >= BRI.deckX0 && x <= BRI.deckX1) return bridgeH(x);
    var gH = gigaTerrainH(x, z);
    if (gH !== null) return gH;
    return W.surfaceY;
  }

  function makeStep(mmKey, x, zPodium, w, run, rise, n) {
    var grp = new THREE.Group();
    var zFar = zPodium + run * n;
    for (var k = 1; k <= n; k++) {
      var top = rise * k;
      var z1 = zFar - run * (k - 1), z0 = zFar - run * k;
      addBox(grp, mmKey, w, top, run + 0.01, x, top * 0.5, (z0 + z1) * 0.5);
    }
    return grp;
  }

  function makeBridgeDeck(mmKey, x0, x1, halfW, yOff) {
    var N = 26, t = tileOf(mmKey);
    var pos = [], uv = [], idx = [];
    for (var i = 0; i <= N; i++) {
      var x = lerp(x0, x1, i / N);
      var y = bridgeH(x) + yOff;
      pos.push(x, y, halfW, x, y, -halfW);
      uv.push(halfW / t, x / t, -halfW / t, x / t);
    }
    for (var j = 0; j < N; j++) {
      var a = j * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    // side skirts (down 0.16)
    var base0 = pos.length / 3;
    for (var s = 0; s <= N; s++) {
      var xx = lerp(x0, x1, s / N), yy = bridgeH(xx) + yOff;
      pos.push(xx, yy, halfW, xx, yy - 0.18, halfW, xx, yy, -halfW, xx, yy - 0.18, -halfW);
      uv.push(xx / t, yy / t, xx / t, (yy - 0.18) / t, xx / t, yy / t, xx / t, (yy - 0.18) / t);
    }
    for (var s2 = 0; s2 < N; s2++) {
      var b0 = base0 + s2 * 4, n0 = b0 + 4;
      idx.push(b0, b0 + 1, n0, b0 + 1, n0 + 1, n0);
      idx.push(b0 + 2, n0 + 2, b0 + 3, b0 + 3, n0 + 2, n0 + 3);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    var m = new THREE.Mesh(g, matOf(mmKey));
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  function makeBridgeArch(mmKey, halfLen, thick) {
    var sh = new THREE.Shape();
    sh.moveTo(-halfLen, -1.66); sh.lineTo(halfLen, -1.66); sh.lineTo(halfLen, 0); sh.lineTo(-halfLen, 0); sh.closePath();
    var hole = new THREE.Path();
    hole.moveTo(-1.75, -1.50); hole.lineTo(-1.75, -1.20);
    hole.absellipse(0, -1.20, 1.75, 0.86, Math.PI, 0, true);
    hole.lineTo(1.75, -1.50); hole.lineTo(-1.75, -1.50);
    sh.holes.push(hole);
    var g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 26 });
    var t = tileOf(mmKey);
    var uv = g.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / t, uv.getY(i) / t);
    g.translate(0, 0, -thick / 2);
    g.computeVertexNormals();
    var m = new THREE.Mesh(g, matOf(mmKey));
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  function makeParapet(mmKey, capKey, x0, x1, z, thick, h) {
    var grp = new THREE.Group();
    var n = 6, seg = (x1 - x0) / n;
    for (var i = 0; i < n; i++) {
      var xc = x0 + (i + 0.5) * seg;
      var yb = bridgeH(xc);
      addBox(grp, mmKey, seg + 0.012, h, thick, xc, yb + h * 0.5, z);
      addBox(grp, capKey, seg + 0.012, 0.07, thick + 0.09, xc, yb + h + 0.035, z);
    }
    grp.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return grp;
  }

  var archReady = texReady.then(function () {
    C.arch.forEach(function (it) {
      var grp = null, mesh = null;
      switch (it.t) {
        case 'disc': discMesh(it.mat, it.r, it.x || 0, it.y === undefined ? 0 : it.y, it.z || 0); break;
        case 'ring': ringMesh(it.mat, it.r0, it.r1, it.x || 0, it.y === undefined ? 0 : it.y, it.z || 0); break;
        case 'skirt': skirtMesh(it.mat, it.r, it.x || 0, it.y0, it.y1, it.z || 0); break;
        case 'box':
          if (it.w !== undefined) {
            mesh = addBox(scene, it.mat, it.w, it.h, it.d, it.x, it.y, it.z, it.rotY ? [0, it.rotY, 0] : null);
          } else {
            mesh = addBox(scene, it.mat, 1, 1, 1, it.x, it.y, it.z, it.rotY ? [0, it.rotY, 0] : null);
          }
          break;
        case 'step': grp = makeStep(it.mat, it.x, it.zPodium, it.w, it.run, it.rise, it.n); if (it.y) grp.position.y = it.y; scene.add(grp); break;
        case 'column': grp = makeColumn(it.mat, it.h, it.r, it.flutes, it.far); grp.position.set(it.x, it.y, it.z); scene.add(grp); break;
        case 'entablature': grp = makeEntablature(it.mat, it.len, it.depth, it.axis); grp.position.set(it.x, it.y, it.z); scene.add(grp); break;
        case 'pediment': grp = makePediment(it.mat, it.halfW, it.height, it.thick); grp.position.set(it.x, it.y, it.z0); scene.add(grp); break;
        case 'roof': grp = makeRoof(it.mat, it.yEave, it.yRidge, it.halfW, it.z0, it.z1, it.thick); grp.position.set(it.x, 0, 0); scene.add(grp); break;
        case 'plinth': grp = makePlinth(it.mat, it.w, it.h, it.d); grp.position.set(it.x, it.y || 0, it.z); scene.add(grp); break;
        case 'balustrade': grp = makeBalustrade(it.mat, it.len); grp.position.set(it.x, it.y || 0, it.z); if (it.axis === 'z') grp.rotation.y = Math.PI / 2; scene.add(grp); break;
        case 'arch': grp = makeArch(it.mat, it.trim, it.W, it.H, it.openW, it.pierH, it.thick); grp.position.set(it.x, it.y || 0, it.z); grp.rotation.y = it.rotY || 0; scene.add(grp); break;
        case 'bridgeDeck': makeBridgeDeck(it.mat, it.x0, it.x1, it.halfW, it.yOff || 0); break;
        case 'bridgeArch': mesh = makeBridgeArch(it.mat, it.halfLen, it.thick); mesh.position.set(it.x, it.y, it.z || 0); scene.add(mesh); break;
        case 'parapet': grp = makeParapet(it.mat, it.cap, it.x0, it.x1, it.z, it.thick, it.h); scene.add(grp); break;
        case 'post':
          grp = new THREE.Group();
          addBox(grp, it.mat, it.w, it.h, it.w, 0, it.h * 0.5, 0);
          addBox(grp, it.mat, it.w + 0.10, 0.08, it.w + 0.10, 0, it.h + 0.04, 0);
          grp.position.set(it.x, it.y || 0, it.z); scene.add(grp); break;
      }
      if (it.far) return;
      if (it.collide) {
        if (Array.isArray(it.collide)) {
          it.collide.forEach(function (c) {
            if (c.x !== undefined) registerCollider(c.x, it.z + (c.dz || 0), c.hx, c.hz, c.top, c.label, c.baseY, c.walk);
            else registerCollider(it.x + (c.dx || 0), it.z + (c.dz || 0), c.hx, c.hz, c.top, c.label, c.baseY, c.walk);
          });
        } else {
          var cc = it.collide;
          registerCollider(it.x, it.z, cc.hx, cc.hz, cc.top, cc.label, cc.baseY, cc.walk);
        }
      }
    });
    return true;
  }).catch(function (e) { console.warn('[world] arch', e); return false; });

  /* =====================================================================
     ARTIFACTS (클릭형 유물 5점)
     ===================================================================== */
  var artifacts = C.artifacts;
  var hitMeshes = [];
  var hitMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  var artifactRefs = {};
  var foundSet = {};
  var vfxTex = { glow: null, spark: null, smoke: null, flame: null };
  function glowSpriteTexture(name) { return vfxTex[name] || null; }

  var artifactsReady = (function () {
    var list = [];
    artifacts.forEach(function (a) {
      list.push(loadGLB(a.glb).then(function (g) {
        var def = { url: a.glb, pos: a.pos, rotY: a.rotY, scale: a.scale };
        var obj = instantiate(g, def);
        var ref = artifactRefs[a.id] = artifactRefs[a.id] || {};
        ref.obj = obj;
        if (a.collider) {
          var cc = a.collider;
          registerCollider(a.pos[0], a.pos[2], cc.hx, cc.hz, cc.top, cc.label, cc.baseY === undefined ? 0 : cc.baseY);
        }
        var sphere = new THREE.Mesh(new THREE.SphereGeometry(a.hit.r, 14, 10), hitMat);
        var hx0 = a.hitPos ? a.hitPos[0] : a.pos[0], hz0 = a.hitPos ? a.hitPos[2] : a.pos[2];
        sphere.position.set(hx0, a.hit.y, hz0);
        sphere.userData.artifact = a.id;
        sphere.name = 'hit:' + a.id;
        scene.add(sphere);
        hitMeshes.push(sphere);
        ref.hit = sphere;
        var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSpriteTexture('glow'), color: new THREE.Color(a.accent || '#ffe6a8'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        sp.position.set(hx0, a.hit.y + a.hit.r * 0.52, hz0);
        sp.scale.setScalar(0.01);
        scene.add(sp);
        ref.beacon = sp;
      }));
    });
    return Promise.all(list).then(function () { return true; }).catch(function (e) { console.warn('[world] artifacts', e); return false; });
  })();

  /* =====================================================================
     HERO — 자체 내장 Idle/Walk/Run 클립 리깅 캐릭터 (정면 +Z)
     ===================================================================== */
  var H = C.hero;
  var hero = {
    root: null, model: null, mixer: null, actions: {},
    pos: new THREE.Vector3(H.start[0], terrainH(H.start[0], H.start[1]), H.start[1]),
    yaw: H.startYaw, speed: 0, speedSm: 0,
    target: null, moving: false, lastDot: 1, weights: { idle: 1, walk: 0, run: 0 }
  };
  var heroInfo = { clips: [], height: 1.62, facing: '+Z' };

  var heroReady = (function () {
    return loadGLB(H.url).then(function (g) {
      var obj = g.scene;
      if (H.scale && H.scale !== 1) obj.scale.setScalar(H.scale);
      obj.traverse(function (o) {
        if (o.isMesh || o.isSkinnedMesh) {
          o.frustumCulled = false;
          if (o.material) {
            var ms = Array.isArray(o.material) ? o.material : [o.material];
            ms.forEach(function (m, mi) {
              m.envMapIntensity = 1.05; if (m.map) tuneTex(m.map);
              /* Pass A · Pillar 1: Silver Mage 하늘섬 톤 매칭 + 이중 림 + 높이/캐비티 + 재질 분리 + 미세 SSS */
              if (PA && /tripo/i.test(String(m.name || ''))) { var pm = PA.hero(m); if (pm) ms[mi] = pm; }
            });
            o.material = Array.isArray(o.material) ? ms : ms[0];
            if (renderer.shadowMap && renderer.shadowMap.enabled) o.castShadow = true;
          }
        }
      });
      var rootG = new THREE.Group(); rootG.rotation.order = 'YXZ';
      rootG.add(obj);
      scene.add(rootG);
      hero.root = rootG; hero.model = obj;
      if (GFX) gfxRim.hero = GFX.applyRimLight(obj, 0xbfe0ff, 0.24, { power: 3.0 });   // Silver Mage Rim Light 0.24
      rootG.position.copy(hero.pos); rootG.rotation.y = hero.yaw;
      obj.updateMatrixWorld(true);
      var bb = new THREE.Box3().setFromObject(obj);
      heroInfo.height = +(bb.max.y - bb.min.y).toFixed(3);
      heroInfo.width = +(bb.max.x - bb.min.x).toFixed(3);
      heroInfo.depth = +(bb.max.z - bb.min.z).toFixed(3);
      heroInfo.minY = +bb.min.y.toFixed(3);
      var mx = new THREE.AnimationMixer(obj);
      hero.mixer = mx;
      var map = {};
      g.animations.forEach(function (a) { map[String(a.name).toLowerCase()] = a; heroInfo.clips.push(a.name); });
      var pick = function (n) { return map[String(n).toLowerCase()] || null; };
      var cI = pick(H.clipIdle), cW = pick(H.clipWalk), cR = pick(H.clipRun);
      var aI = cI ? mx.clipAction(cI) : null, aW = cW ? mx.clipAction(cW) : null, aR = cR ? mx.clipAction(cR) : null;
      [aI, aW, aR].forEach(function (a) { if (a) { a.play(); a.setEffectiveWeight(0); a.setEffectiveTimeScale(1); } });
      if (aI) aI.setEffectiveWeight(1);
      hero.actions = { idle: aI, walk: aW, run: aR };
      hero.weights = { idle: 1, walk: 0, run: 0 };
      return true;
    }).catch(function (e) { console.warn('[world] hero', e); return false; });
  })();

  /* =====================================================================
     ROUND 6 — 마법 포털 (02 ↔ 01 ↔ 03) · 남쪽 광장 좌우 → 초원 마을 / 야간 거리
     ===================================================================== */
  var portalSystem = (window.WorldPortal && C.portals && C.portals.length) ? window.WorldPortal.create({
    THREE: THREE, scene: scene, portals: C.portals, url: 'vendor/scene/portal_magic.glb',
    terrainH: function (x, z) { return terrainH(x, z); },
    getHero: function () { return { x: hero.pos.x, z: hero.pos.z, y: hero.pos.y }; },
    getGlowTex: function () { return vfxTex.glow; },
    maxAniso: MAX_ANISO,
    /* Pass A (Steering): 포털 석재 아치 → 실사 석조 PBR + 금박 룬/금박 에지 림, 중앙 → 다층 회전 소용돌이 셰이더 */
    tuneMat: function (mm, nm, def, mesh) {
      if (!PA) return null;
      if (/body/i.test(nm)) return PA.portalBody(mm, { def: def, mesh: mesh, stone: PA_TEX.portalStone, repeat: [1.0, 1.0], uvScale: 0.45, tint: 0xffffff });
      if (/portal_pink/i.test(nm)) return PA.portalSwirl(mm, { def: def, kind: 'front', vortex: PA_TEX.vortex });
      if (/portal_lilac/i.test(nm)) return PA.portalSwirl(mm, { def: def, kind: 'back', vortex: PA_TEX.vortex });
      return null;
    },
    addCollider: function (x0, y0, z0, x1, y1, z1, label) {
      registerCollider((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, y1, label, y0, true);
    },
    canPrompt: function () { return window.__world.ready && !editorOn() && !root.classList.contains('drawer-open'); },
    canEnter: function () { return window.__world.ready && !editorOn() && !root.classList.contains('drawer-open'); },
    walkTo: function (x, z) { return setMoveTarget(x, z); },
    navigate: function (href) {
      if (String(href).charAt(0) === '#') return gigaTeleportHub();
      window.location.href = href; return 'leave';
    }
  }) : null;
  var portalReady = null;   /* vfxReady(아래에서 정의) 이후 portalSystem.init() 으로 채운다 */

  /* contact shadow blob */
  var contactShadow = null;
  function makeRadialTex() {
    var c = doc.createElement('canvas'); c.width = 128; c.height = 128;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(20,32,52,0.62)');
    grad.addColorStop(0.55, 'rgba(20,32,52,0.28)');
    grad.addColorStop(1, 'rgba(20,32,52,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  (function initContactShadow() {
    aoTex = makeRadialTex();
    var m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, opacity: 0.85, toneMapped: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    contactShadow = m; scene.add(m);
  })();

  /* move-target marker — 클릭 지점 목표 링 (이중 링 + 중심점, 팝·펄스) */
  var moveMarker = null, markerPop = 0;
  (function initMarker() {
    var grp = new THREE.Group();
    var ringMat = new THREE.MeshBasicMaterial({ color: 0x3fc4ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    var coreMat = new THREE.MeshBasicMaterial({ color: 0xffc964, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    var parts = [
      [new THREE.RingGeometry(0.56, 0.72, 56), ringMat],
      [new THREE.RingGeometry(0.32, 0.39, 40), ringMat],
      [new THREE.CircleGeometry(0.10, 24), coreMat]
    ];
    parts.forEach(function (p) {
      var m = new THREE.Mesh(p[0], p[1]);
      m.rotation.x = -Math.PI / 2; m.renderOrder = 4;
      grp.add(m);
    });
    grp.visible = false;
    scene.add(grp);
    moveMarker = { group: grp, ringMat: ringMat, coreMat: coreMat };
  })();

  /* =====================================================================
     VFX — Kenney Particle Pack PNG + GPU drift field shader
     ===================================================================== */
  var driftFields = [];
  var _tmpSize = new THREE.Vector2();
  var vfxReady = (function () {
    var V = C.vfx;
    var keys = ['glow', 'spark', 'smoke', 'flame'];
    var tl = new THREE.TextureLoader();
    return Promise.all(keys.map(function (k) {
      return new Promise(function (res) {
        tl.load(V.base + V[k], function (t) { t.colorSpace = THREE.NoColorSpace; vfxTex[k] = t; res(true); }, undefined, function () { res(false); });
      });
    })).then(function () { return true; });
  })();
  portalReady = portalSystem ? Promise.all([vfxReady, texReady]).then(function () { return portalSystem.init(); }) : Promise.resolve(false);

  function createDriftField(cfg) {
    var count = cfg.count || 150;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(count * 3), seed = new Float32Array(count * 4), size = new Float32Array(count);
    var b = cfg.box, srcs = cfg.sources || [[0, 0]];
    for (var i = 0; i < count; i++) {
      if (cfg.mode === 'vortex') {
        var s = srcs[Math.floor(Math.random() * srcs.length)];
        pos[i * 3] = s[0] + (Math.random() - 0.5) * 0.34;
        pos[i * 3 + 1] = b.y[0] + Math.random() * (b.y[1] - b.y[0]);
        pos[i * 3 + 2] = s[1] + (Math.random() - 0.5) * 0.34;
      } else {
        pos[i * 3] = lerp(b.x[0], b.x[1], Math.random());
        pos[i * 3 + 1] = lerp(b.y[0], b.y[1], Math.random());
        pos[i * 3 + 2] = lerp(b.z[0], b.z[1], Math.random());
      }
      seed[i * 4] = Math.random(); seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = Math.random();
      size[i] = 0.6 + Math.random() * 0.8;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 200);
    var atlas = cfg.atlas || [1, 0];
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uProjScale: { value: 900 }, uSize: { value: cfg.size || 0.1 }, uMaxPx: { value: cfg.maxPx || 180 },
        uMode: { value: cfg.mode === 'vortex' ? 1 : 0 }, uSwirl: { value: cfg.swirl === undefined ? 0.25 : cfg.swirl },
        uFreq: { value: cfg.freq === undefined ? 1.2 : cfg.freq }, uSpin: { value: cfg.spin === undefined ? 1.3 : cfg.spin },
        uRise: { value: cfg.rise === undefined ? 1.4 : cfg.rise },
        uWind: { value: new THREE.Vector3().fromArray(cfg.wind || [0, 0, 0]) },
        uBoxMin: { value: new THREE.Vector3(b.x[0], b.y[0], b.z[0]) },
        uBoxSize: { value: new THREE.Vector3(b.x[1] - b.x[0], b.y[1] - b.y[0], b.z[1] - b.z[0]) },
        uTex: { value: vfxTex[cfg.tex] || null }, uColor: { value: new THREE.Color(cfg.color === undefined ? 0xffffff : cfg.color) },
        uAtlas: { value: new THREE.Vector2(atlas[0] || 1, atlas[1] || 0) },
        uOpacity: { value: cfg.opacity === undefined ? 0.7 : cfg.opacity },
        uTwinkle: { value: cfg.twinkle ? 1 : 0 }, uHDR: { value: cfg.hdr || 1.0 }
      },
      vertexShader: [
        'uniform float uTime, uProjScale, uSize, uMaxPx, uMode, uSwirl, uFreq, uSpin, uRise;',
        'uniform vec3 uWind, uBoxMin, uBoxSize;',
        'attribute vec4 aSeed; attribute float aSize;',
        'varying vec4 vSeed; varying float vFade;',
        'void main(){',
        '  vec3 p = position; float t = uTime; vec4 sd = aSeed; float fade = 1.0;',
        '  if (uMode < 0.5) {',
        '    vec3 q = p + uWind * t;',
        '    vec3 f = (q - uBoxMin) / uBoxSize; f = fract(f); q = uBoxMin + f * uBoxSize;',
        '    float ph = sd.x * 6.28318; float sp = uFreq * (0.55 + sd.y * 0.9);',
        '    q.x += sin(t * sp + ph + p.z * 0.33) * uSwirl;',
        '    q.y += sin(t * sp * 0.83 + ph * 1.7 + p.x * 0.27) * uSwirl * 0.6;',
        '    q.z += cos(t * sp * 0.71 + ph * 0.6 + p.y * 0.23) * uSwirl * 0.7;',
        '    fade = smoothstep(0.0, 0.06, f.x) * (1.0 - smoothstep(0.94, 1.0, f.x))',
        '         * smoothstep(0.0, 0.08, f.y) * (1.0 - smoothstep(0.92, 1.0, f.y))',
        '         * smoothstep(0.0, 0.06, f.z) * (1.0 - smoothstep(0.94, 1.0, f.z));',
        '    p = q;',
        '  } else {',
        '    float ang = sd.y * 6.28318 + t * uSpin * (0.55 + sd.z * 0.9);',
        '    float h = fract(p.y / uBoxSize.y + t * uRise * (0.45 + sd.w * 0.9) / uBoxSize.y);',
        '    float yy = h * uBoxSize.y;',
        '    float rad = (0.10 + sd.z * 0.80) * uSwirl * (0.5 + 0.7 * h);',
        '    p.x = position.x + cos(ang) * rad + sin(yy * 5.0 + sd.y * 12.0) * 0.05;',
        '    p.z = position.z + sin(ang) * rad + cos(yy * 4.2 + sd.z * 9.0) * 0.05;',
        '    p.y = uBoxMin.y + yy;',
        '    fade = smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.55, 1.0, h));',
        '  }',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float dist = max(0.2, -mv.z);',
        '  float rot = sd.w * 6.28318 + t * (sd.z - 0.5) * 1.7;',
        '  vSeed = vec4(sd.x, sd.y, rot, sd.z); vFade = fade;',
        '  gl_PointSize = clamp(uSize * aSize * uProjScale / dist, 1.0, uMaxPx);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uTex; uniform vec3 uColor; uniform float uOpacity, uTwinkle, uTime, uHDR; uniform vec2 uAtlas;',
        'varying vec4 vSeed; varying float vFade;',
        'void main(){',
        '  vec2 uv = gl_PointCoord - 0.5; float c = cos(vSeed.z), s = sin(vSeed.z);',
        '  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;',
        '  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;',
        '  if (uAtlas.x > 1.5) { float fr = floor(mod(vSeed.w * 3.0 + vSeed.x * 2.0 + uTime * uAtlas.y, uAtlas.x)); uv.x = (uv.x + fr) / uAtlas.x; }',
        '  vec4 tx = texture2D(uTex, uv);',
        '  float tw = 1.0;',
        '  if (uTwinkle > 0.5) tw = 0.35 + 0.65 * pow(abs(sin(uTime * (1.4 + vSeed.x * 3.3) + vSeed.y * 23.0)), 2.5);',
        '  float a = tx.a * uOpacity * vFade * tw;',
        '  if (a < 0.002) discard;',
        '  gl_FragColor = vec4(uColor * tx.rgb * uHDR, a);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
      blending: cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    var pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5;
    scene.add(pts);
    driftFields.push({ points: pts, mat: mat, cfg: cfg });
    return pts;
  }

  var flameGlows = [];
  function initVfx() {
    var V = C.vfx;
    if (vfxTex.glow) {
      createDriftField({ count: V.motes.count, box: V.motes.box, tex: 'glow', size: V.motes.size, opacity: V.motes.opacity, color: V.motes.color, additive: true, hdr: V.motes.hdr, twinkle: true, wind: [0.18, 0.05, 0.09], swirl: 0.5, freq: 0.7, maxPx: 70 });
      createDriftField({ count: V.sparkles.count, box: V.sparkles.box, tex: 'spark', size: V.sparkles.size, opacity: V.sparkles.opacity, color: V.sparkles.color, additive: true, hdr: V.sparkles.hdr, twinkle: true, wind: [0.12, 0.11, 0.05], swirl: 0.6, freq: 0.9, maxPx: 90 });
    }
    if (vfxTex.flame) {
      artifacts.forEach(function (a) {
        if (!a.flame) return;
        var fx = a.pos[0], fz = a.pos[2];
        var fy = a.pos[1] + a.flame.y;
        createDriftField({ mode: 'vortex', count: 13, sources: [[fx, fz]], box: { x: [fx, fx], y: [fy, fy + 0.72], z: [fz, fz] }, tex: 'flame', atlas: [2, 5], size: 0.50, opacity: 0.85, color: 0xff9a3e, additive: true, hdr: 1.4, swirl: 0.16, spin: 1.1, rise: 1.55, maxPx: 130 });
        if (vfxTex.glow) {
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: vfxTex.glow, color: 0xffb86a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
          sp.position.set(fx, fy + 0.30, fz); sp.scale.setScalar(2.3); sp.renderOrder = 4;
          scene.add(sp);
          flameGlows.push(sp);
        }
      });
    }
  }

  /* =====================================================================
     COLLISION / BOUNDS / TERRAIN
     ===================================================================== */
  function inPlaza(x, z) { return x * x + z * z <= W.plazaR * W.plazaR; }
  function inTemple(x, z) { return x >= T.x0 && x <= T.x1 && z >= T.z0 && z <= T.stepZ1; }
  function inBridge(x, z) { return x >= BRI.x0 && x <= BRI.x1 && Math.abs(z) <= BRI.halfW; }
  function inGarden(x, z) { var dx = x - GAR.cx, dz = z - GAR.cz; return dx * dx + dz * dz <= GAR.rWalk * GAR.rWalk; }
  function inWalkable(x, z) {
    if (inPlaza(x, z) || inTemple(x, z) || inBridge(x, z) || inGarden(x, z)) return true;
    return gigaTerrainH(x, z) !== null;
  }

  function clampWalk(x, z) {
    if (inWalkable(x, z)) return [x, z];
    var cands = [];
    var r = Math.sqrt(x * x + z * z);
    if (r > 1e-4) { var k = Math.min(1, W.plazaR / r); cands.push([x * k, z * k]); } else cands.push([0, 0]);
    cands.push([clamp(x, T.x0, T.x1), clamp(z, T.z0, T.stepZ1)]);
    cands.push([clamp(x, BRI.x0, BRI.x1), clamp(z, -BRI.halfW, BRI.halfW)]);
    var dx2 = x - GAR.cx, dz2 = z - GAR.cz, r2 = Math.sqrt(dx2 * dx2 + dz2 * dz2);
    if (r2 > 1e-4) { var k2 = Math.min(1, GAR.rWalk / r2); cands.push([GAR.cx + dx2 * k2, GAR.cz + dz2 * k2]); }
    if (C.giga) gigaClampCands(x, z, cands);
    var best = null, bd = 1e9;
    for (var i = 0; i < cands.length; i++) {
      var ddx = cands[i][0] - x, ddz = cands[i][1] - z, d = ddx * ddx + ddz * ddz;
      if (d < bd) { bd = d; best = cands[i]; }
    }
    return best;
  }

  function heroHits(x, z, r) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (!c.walk) continue;
      if (x > c.minx - r && x < c.maxx + r && z > c.minz - r && z < c.maxz + r) return c;
    }
    return null;
  }
  function pointInAnyCollider(x, z, r) { return heroHits(x, z, r); }

  /* =====================================================================
     INPUT
     ===================================================================== */
  var keys = { f: false, b: false, l: false, r: false, run: false };
  var IDLE_KIN = { f: false, b: false, l: false, r: false, run: false };
  var cam = { yaw: C.camera.yaw, pitch: C.camera.pitch, dist: C.camera.dist, cur: C.camera.dist };
  var pointer = { down: false, id: null, x: 0, y: 0, sx: 0, sy: 0, t: 0, drag: false, hoverId: null };
  var raycaster = new THREE.Raycaster();
  var camRay = new THREE.Raycaster();
  var _ndc = new THREE.Vector2();

  function setKey(code, v) {
    switch (code) {
      case 'KeyW': case 'ArrowUp': keys.f = v; break;
      case 'KeyS': case 'ArrowDown': keys.b = v; break;
      case 'KeyA': case 'ArrowLeft': keys.l = v; break;
      case 'KeyD': case 'ArrowRight': keys.r = v; break;
      case 'ShiftLeft': case 'ShiftRight': keys.run = v; break;
    }
  }
  window.addEventListener('keydown', function (e) {
    if (editorOn()) { if (EHOOKS.key) EHOOKS.key(e); return; }
    if (e.code === 'Escape') { closeDrawer(); return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].indexOf(e.code) >= 0) {
      setKey(e.code, true); hero.target = null;
      if (e.code.indexOf('Arrow') === 0) e.preventDefault();
    }
  });
  window.addEventListener('keyup', function (e) { if (editorOn()) return; setKey(e.code, false); });
  window.addEventListener('blur', function () { keys.f = keys.b = keys.l = keys.r = keys.run = false; });

  function ndcFromEvent(ev) {
    var r = canvas.getBoundingClientRect();
    _ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
    return _ndc;
  }
  function pickArtifact(ev) {
    if (!hitMeshes.length) return null;
    raycaster.setFromCamera(ndcFromEvent(ev), camera);
    var hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length) return hits[0].object.userData.artifact;
    return null;
  }
  function pickGround(ev) {
    raycaster.setFromCamera(ndcFromEvent(ev), camera);
    var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -terrainH(hero.pos.x, hero.pos.z));
    var pt = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, pt)) return null;
    return pt;
  }

  var ptrs = {};   // 활성 포인터 레코드 (두 손가락 핀치 줌)
  var pinch = null;
  function twoPointers() {
    var ids = Object.keys(ptrs);
    if (ids.length < 2) return null;
    return [ptrs[ids[0]], ptrs[ids[1]]];
  }
  function pdist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function zoomBy(factor) {
    cam.dist = clamp(cam.dist * factor, C.camera.minDist, C.camera.maxDist);
    return cam.dist;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (editorOn() && EHOOKS.down && EHOOKS.down(ev)) return;
    ptrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
    var two = twoPointers();
    if (two) {
      pinch = { d: pdist(two[0], two[1]) || 1, dist0: cam.dist };
      pointer.down = false; pointer.drag = false;
      return;
    }
    pointer.down = true; pointer.id = ev.pointerId; pointer.sx = ev.clientX; pointer.sy = ev.clientY;
    pointer.x = ev.clientX; pointer.y = ev.clientY; pointer.t = performance.now(); pointer.drag = false;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  });
  canvas.addEventListener('pointermove', function (ev) {
    if (ptrs[ev.pointerId]) { ptrs[ev.pointerId].x = ev.clientX; ptrs[ev.pointerId].y = ev.clientY; }
    if (pinch) {
      var two = twoPointers();
      if (two) {
        var d = pdist(two[0], two[1]) || 1;
        cam.dist = clamp(pinch.dist0 * (pinch.d / d), C.camera.minDist, C.camera.maxDist);
        return;
      }
    }
    if (pointer.down) {
      var dx = ev.clientX - pointer.x, dy = ev.clientY - pointer.y;
      if (!pointer.drag && Math.abs(ev.clientX - pointer.sx) + Math.abs(ev.clientY - pointer.sy) > 8) pointer.drag = true;
      if (pointer.drag) {
        camFly = null;
        cam.yaw -= dx * 0.0052;
        cam.pitch = clamp(cam.pitch + dy * 0.0042, C.camera.minPitch, C.camera.maxPitch);
      }
      pointer.x = ev.clientX; pointer.y = ev.clientY;
    } else if (!editorOn()) {
      var id = pickArtifact(ev);
      if (id !== pointer.hoverId) { pointer.hoverId = id; canvas.style.cursor = id ? 'pointer' : 'grab'; }
    }
  });
  function endPointer(ev) {
    delete ptrs[ev.pointerId];
    if (pinch) { if (!twoPointers()) { pinch = null; pointer.down = false; pointer.drag = false; } return; }
    if (!pointer.down) return;
    pointer.down = false;
    var moved = Math.abs(ev.clientX - pointer.sx) + Math.abs(ev.clientY - pointer.sy);
    var dt = performance.now() - pointer.t;
    if (!pointer.drag && moved <= 8 && dt < 600) handleClick(ev);
    pointer.drag = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', function (ev) { delete ptrs[ev.pointerId]; pointer.down = false; pointer.drag = false; pinch = null; if (editorOn() && EHOOKS.cancel) EHOOKS.cancel(ev); });
  window.addEventListener('blur', function () { pointer.down = false; pointer.drag = false; pinch = null; ptrs = {}; if (editorOn() && EHOOKS.cancel) EHOOKS.cancel(); });
  canvas.addEventListener('wheel', function (ev) {
    ev.preventDefault();
    camFly = null;
    var dy = ev.deltaY;
    if (ev.deltaMode === 1) dy *= 33; else if (ev.deltaMode === 2) dy *= 400;
    dy = clamp(dy, -600, 600);
    cam.dist = clamp(cam.dist * Math.exp(dy * (C.camera.wheelGain || 0.0017)), C.camera.minDist, C.camera.maxDist);
  }, { passive: false });

  function setMoveTarget(tx, tz) {
    var cl = clampWalk(tx, tz);
    if (Math.abs(cl[0] - tx) + Math.abs(cl[1] - tz) > 2.4) return false;
    tx = cl[0]; tz = cl[1];
    if (heroHits(tx, tz, H.radius)) {
      // 장애물 내부 지점을 클릭하면 히어로 쪽으로 목표를 당겨 도달 가능한 지점으로 보정
      var bx = hero.pos.x - tx, bz = hero.pos.z - tz, bd = Math.sqrt(bx * bx + bz * bz) || 1;
      bx /= bd; bz /= bd;
      var ok = false;
      for (var s = 0.12; s <= bd + 0.01; s += 0.12) {
        var qx = tx + bx * s, qz = tz + bz * s;
        if (!heroHits(qx, qz, H.radius)) { tx = qx; tz = qz; ok = true; break; }
      }
      if (!ok) return false;
      cl = clampWalk(tx, tz); tx = cl[0]; tz = cl[1];
    }
    if (Math.abs(tx - hero.pos.x) + Math.abs(tz - hero.pos.z) < 0.2) return false;
    hero.target = { x: tx, z: tz };
    hero.stallT = 0;
    if (moveMarker) {
      moveMarker.group.position.set(tx, terrainH(tx, tz) + 0.04, tz);
      moveMarker.group.visible = true;
      markerPop = 0;
    }
    return true;
  }

  function handleClick(ev) {
    if (editorOn()) { if (EHOOKS.emptyClick) EHOOKS.emptyClick(ev); return; }
    if (portalSystem && !root.classList.contains('drawer-open')) {
      var pi = portalSystem.pick(ndcFromEvent(ev), camera);
      if (pi >= 0 && portalSystem.clickPortal(pi) !== 'none') return;
    }
    var id = pickArtifact(ev);
    if (id) { openArtifact(id); return; }
    var pt = pickGround(ev);
    if (!pt) return;
    setMoveTarget(pt.x, pt.z);
  }

  /* =====================================================================
     HERO UPDATE — movement, facing gate, collision, speed-based animation
     ===================================================================== */
  var _fwd = new THREE.Vector3(), _right = new THREE.Vector3();
  var dirSm = { x: 0, z: 0 };
  var stats = { lastDot: 1, minDotMoving: 1, dotSamples: 0, weightErrMax: 0, footErrMax: 0, blocked: 0, slid: 0, clamps: 0, penetration: 0, speedSamples: 0, maxSpeed: 0 };

  /* AABB(push-out) 슬라이딩 해석: 막힌 축만 밀어내고 나머지 축 운동은 유지 */
  function resolveBody(ox, oz, mx, mz, r) {
    var info = { blocked: 0, slid: 0, clamped: 0 };
    var nx = ox + mx, nz = oz + mz, tx = nx, tz = nz;
    for (var iter = 0; iter < 4; iter++) {
      var c = heroHits(nx, nz, r);
      if (!c) break;
      info.blocked++;
      var dL = nx - (c.minx - r), dR = (c.maxx + r) - nx;
      var dB = nz - (c.minz - r), dF = (c.maxz + r) - nz;
      var px = dL < dR ? dL : dR, pz = dB < dF ? dB : dF;
      if (px <= pz) nx = dL < dR ? c.minx - r : c.maxx + r;
      else nz = dB < dF ? c.minz - r : c.maxz + r;
    }
    if (info.blocked && (Math.abs(nx - ox) + Math.abs(nz - oz)) > 1e-4) info.slid = 1;
    var cl = clampWalk(nx, nz);
    if (cl[0] !== nx || cl[1] !== nz) { info.clamped = 1; nx = cl[0]; nz = cl[1]; }
    if (heroHits(nx, nz, r - 0.002)) {
      info.blocked++;
      nx = ox; nz = oz;
      if (!heroHits(ox + mx, oz, r - 0.002)) { nx = ox + mx; nz = oz; }
      else if (!heroHits(ox, oz + mz, r - 0.002)) { nx = ox; nz = oz + mz; }
    }
    return [nx, nz, info];
  }

  function updateHero(dt, kin) {
    kin = kin || keys;
    _fwd.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    _right.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    var dx = 0, dz = 0, useClick = false;
    var f = (kin.f ? 1 : 0) - (kin.b ? 1 : 0);
    var r = (kin.r ? 1 : 0) - (kin.l ? 1 : 0);
    if (f !== 0 || r !== 0) {
      dx = _fwd.x * f + _right.x * r; dz = _fwd.z * f + _right.z * r;
      hero.target = null;
    } else if (hero.target) {
      var tx = hero.target.x - hero.pos.x, tz = hero.target.z - hero.pos.z;
      var td = Math.sqrt(tx * tx + tz * tz);
      if (td < 0.16) { hero.target = null; } else { dx = tx / td; dz = tz / td; useClick = true; }
    }
    var hasDir = (dx !== 0 || dz !== 0);
    var dirX = 0, dirZ = 0;
    if (hasDir) { var dl = Math.sqrt(dx * dx + dz * dz); dirX = dx / dl; dirZ = dz / dl; }
    // 입력 방향 스무딩 — 방향 전환은 부드럽게, 반응은 즉각적으로
    var kDir = 1 - Math.exp(-(H.dirSmooth || 28) * dt);
    dirSm.x += ((hasDir ? dirX : 0) - dirSm.x) * kDir;
    dirSm.z += ((hasDir ? dirZ : 0) - dirSm.z) * kDir;
    if (!hasDir && (dirSm.x * dirSm.x + dirSm.z * dirSm.z) < 1e-6) { dirSm.x = 0; dirSm.z = 0; }
    var dlSm = Math.sqrt(dirSm.x * dirSm.x + dirSm.z * dirSm.z);
    var mvX = dirX, mvZ = dirZ;
    if (dlSm > 1e-3) { mvX = dirSm.x / dlSm; mvZ = dirSm.z / dlSm; }

    var targetSpeed = 0;
    if (hasDir) {
      var desiredYaw = Math.atan2(mvX, mvZ);
      var delta = wrapAngle(desiredYaw - hero.yaw);
      var maxTurn = (H.turnRate || 14) * dt;
      hero.yaw = wrapAngle(hero.yaw + clamp(delta, -maxTurn, maxTurn));
      _fwd.set(Math.sin(hero.yaw), 0, Math.cos(hero.yaw));
      var gate = _fwd.x * mvX + _fwd.z * mvZ;
      if (gate >= H.faceGateDot) targetSpeed = useClick ? H.clickSpeed : (kin.run ? H.runSpeed : H.walkSpeed);
    }
    var acc = targetSpeed > hero.speed ? (H.accel || 22) : (H.decel || 30);
    hero.speed += clamp(targetSpeed - hero.speed, -acc * dt, acc * dt);
    if (!hasDir && hero.speed < 0.02) hero.speed = 0;

    var ox = hero.pos.x, oz = hero.pos.z;
    var stepLen = hero.speed * dt;
    var nx = ox, nz = oz;
    if (stepLen > 0 && dlSm > 1e-3) {
      var res = resolveBody(ox, oz, mvX * stepLen, mvZ * stepLen, H.radius);
      nx = res[0]; nz = res[1];
      stats.blocked += res[2].blocked; stats.slid += res[2].slid; stats.clamps += res[2].clamped;
      if (useClick) {
        // 장애물 앞에서 완전히 멈추면 잠시 뒤 목표 해제(링 소멸)
        if (Math.abs(nx - ox) + Math.abs(nz - oz) < 1e-4) {
          hero.stallT = (hero.stallT || 0) + dt;
          if (hero.stallT > 0.28) { hero.target = null; useClick = false; }
        } else hero.stallT = 0;
      }
    }
    hero.pos.x = nx; hero.pos.z = nz;
    hero.pos.y = terrainH(nx, nz);

    var mdx = nx - ox, mdz = nz - oz;
    var md = Math.sqrt(mdx * mdx + mdz * mdz);
    var realSpeed = dt > 0 ? md / dt : 0;
    if (md > 1e-4) {
      var ux = mdx / md, uz = mdz / md;
      var dot = Math.sin(hero.yaw) * ux + Math.cos(hero.yaw) * uz;
      if (dot < H.faceGateDot) { hero.yaw = Math.atan2(ux, uz); dot = 1; }
      stats.lastDot = dot; hero.lastDot = dot;
      stats.dotSamples++; if (dot < stats.minDotMoving) stats.minDotMoving = dot;
    }
    hero.moving = md > 1e-4;
    hero.speedSm += (realSpeed - hero.speedSm) * Math.min(1, dt * 12);
    if (hero.speedSm < 0.02) hero.speedSm = 0;
    if (realSpeed > stats.maxSpeed) stats.maxSpeed = realSpeed;
    stats.speedSamples++;

    // ----- animation blending: actual speed → Idle / Walk / Run (sum === 1) -----
    var sp = hero.moving ? hero.speedSm : 0;
    var wRun = smooth(H.walkSpeed + 0.35, H.runSpeed - 0.45, sp);
    var movingW = smooth(0.06, 0.75, sp);
    var wWalk = movingW * (1 - wRun);
    var wIdle = 1 - movingW;
    var sum = wIdle + wWalk + wRun;
    if (sum <= 0) { wIdle = 1; sum = 1; }
    wIdle /= sum; wWalk /= sum; wRun = Math.max(0, 1 - wIdle - wWalk);
    hero.weights.idle = wIdle; hero.weights.walk = wWalk; hero.weights.run = wRun;
    stats.weightErrMax = Math.max(stats.weightErrMax, Math.abs((wIdle + wWalk + wRun) - 1));
    var acts = hero.actions;
    if (acts.idle) {
      acts.idle.setEffectiveWeight(wIdle); acts.idle.setEffectiveTimeScale(1);
      if (acts.walk) { acts.walk.setEffectiveWeight(wWalk); acts.walk.setEffectiveTimeScale(clamp(sp / H.walkNatural, 0.55, 2.5)); }
      if (acts.run) { acts.run.setEffectiveWeight(wRun); acts.run.setEffectiveTimeScale(clamp(sp / H.runNatural, 0.60, 1.6)); }
    }
    if (hero.mixer) hero.mixer.update(dt);   // mixer.timeScale stays 1
    if (hero.root) { hero.root.position.set(hero.pos.x, hero.pos.y, hero.pos.z); hero.root.rotation.y = hero.yaw; }
    stats.footErrMax = Math.max(stats.footErrMax, Math.abs((hero.root ? hero.root.position.y : hero.pos.y) - terrainH(hero.pos.x, hero.pos.z)));
    if (contactShadow) { contactShadow.position.set(hero.pos.x, terrainH(hero.pos.x, hero.pos.z) + 0.025, hero.pos.z); }
  }

  /* =====================================================================
     CAMERA — orbit spring-arm with Raycaster pull-in
     ===================================================================== */
  var camAuditLast = { blocked: 0, want: 0, got: 0, minClear: 99 };
  var camFly = null;
  function flyTo(yaw, pitch, dist, dur) {
    var y0 = cam.yaw, p0 = cam.pitch, d0 = cam.dist;
    var p1 = clamp(pitch === undefined || pitch === null ? p0 : pitch, C.camera.minPitch, C.camera.maxPitch);
    var d1 = clamp(dist === undefined || dist === null ? d0 : dist, C.camera.minDist, C.camera.maxDist);
    var y1 = (yaw === undefined || yaw === null) ? y0 : y0 + wrapAngle(yaw - y0);
    camFly = { t: 0, dur: dur || 0.9, y0: y0, p0: p0, d0: d0, y1: y1, p1: p1, d1: d1 };
    return true;
  }
  function updateFly(dt) {
    if (!camFly) return;
    camFly.t = Math.min(1, camFly.t + dt / camFly.dur);
    var k = camFly.t * camFly.t * (3 - 2 * camFly.t);
    cam.yaw = camFly.y0 + (camFly.y1 - camFly.y0) * k;
    cam.pitch = camFly.p0 + (camFly.p1 - camFly.p0) * k;
    cam.dist = camFly.d0 + (camFly.d1 - camFly.d0) * k;
    cam.cur = cam.dist;
    if (camFly.t >= 1) camFly = null;
  }
  function updateCamera(dt) {
    var focus = new THREE.Vector3(hero.pos.x, hero.pos.y + C.camera.focusH, hero.pos.z);
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var dir = new THREE.Vector3(Math.sin(cam.yaw) * cp, sp, Math.cos(cam.yaw) * cp);
    var want = cam.dist;
    camRay.set(focus, dir); camRay.far = want + 0.3; camRay.near = 0.05;
    var maxD = want, blocked = false;
    try {
      var hits = camRay.intersectObjects(proxyGroup.children, false);
      if (hits.length) {
        var d0 = hits[0].distance - C.camera.springPull;
        if (d0 < maxD - 0.02) { maxD = Math.max(1.75, d0); blocked = true; }
      }
    } catch (e) {}
    if (maxD < cam.cur) cam.cur = maxD; else cam.cur += (maxD - cam.cur) * Math.min(1, dt * 3.2);
    var pos = focus.clone().addScaledVector(dir, cam.cur);
    var minY = terrainH(pos.x, pos.z) + C.camera.minClearance;
    if (pos.y < minY) pos.y = minY;
    camera.position.copy(pos);
    camera.lookAt(focus.x, focus.y + 0.05, focus.z);
    camAuditLast = { blocked: blocked ? 1 : 0, want: want, got: cam.cur, minClear: pos.y - terrainH(pos.x, pos.z) };
    return camAuditLast;
  }

  /* =====================================================================
     UI — HUD, drawer, chips, loading
     ===================================================================== */
  var TX = C.texts;
  var ui = { zone: null, found: null, drawer: null, veil: null, load: null, chips: null };
  var currentArtifact = null;

  function fmt(str, obj) { return String(str).replace(/\{(\w+)\}/g, function (m, k) { return obj && obj[k] !== undefined ? obj[k] : m; }); }
  function zoneName(x, z) {
    var gz = gigaZoneName(x, z);
    if (gz) return gz;
    if (inTemple(x, z)) return TX.zoneTemple;
    if (x <= GAR.cx + GAR.rWalk) return TX.zoneGarden;
    if (x < BRI.x1) return TX.zoneBridge;
    return TX.zoneMain;
  }
  function updateZone() {
    if (!ui.zone) return;
    var z = zoneName(hero.pos.x, hero.pos.z);
    if (ui.zone.textContent !== z) ui.zone.textContent = z;
  }
  function updateFound() {
    if (!ui.found) return;
    var n = Object.keys(foundSet).length;
    ui.found.textContent = fmt(TX.found, { n: n, total: C.artifacts.length });
  }
  function buildChips() {
    if (!ui.chips) return;
    ui.chips.innerHTML = '';
    C.artifacts.forEach(function (a) {
      var b = doc.createElement('button');
      b.className = 'chip'; b.type = 'button'; b.dataset.id = a.id;
      b.innerHTML = '<i></i><b>' + a.no + '</b><span>' + a.title + '</span>';
      b.addEventListener('click', function () { openArtifact(a.id); });
      ui.chips.appendChild(b);
    });
  }
  function refreshChips() {
    if (!ui.chips) return;
    qsa('.chip', ui.chips).forEach(function (el) {
      var id = el.dataset.id;
      el.classList.toggle('found', !!foundSet[id]);
      el.classList.toggle('active', currentArtifact === id);
    });
  }
  function openArtifact(id) {
    var a = null, idx = -1;
    for (var i = 0; i < C.artifacts.length; i++) if (C.artifacts[i].id === id) { a = C.artifacts[i]; idx = i; }
    if (!a || !ui.drawer) return;
    currentArtifact = id;
    foundSet[id] = true;
    qs('.dr-no', ui.drawer).textContent = a.no;
    qs('.dr-kick', ui.drawer).textContent = a.kick;
    qs('.dr-title', ui.drawer).textContent = a.title;
    qs('.dr-sub', ui.drawer).textContent = a.sub;
    qs('.dr-lore', ui.drawer).textContent = a.lore;
    var facts = qs('.dr-facts', ui.drawer);
    facts.innerHTML = '';
    a.facts.forEach(function (f) {
      var row = doc.createElement('div'); row.className = 'dr-fact';
      row.innerHTML = '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>';
      facts.appendChild(row);
    });
    qs('.dr-index', ui.drawer).textContent = fmt(TX.drawerIndex, { i: idx + 1, n: C.artifacts.length });
    /* 학습 스테이션(edu.station.js v1.0) 연동 — 이 성물이 속한 구역의 학습 단원을 여는 금빛 버튼 */
    var eduBtn = qs('#drawerEdu', ui.drawer);
    if (eduBtn) {
      var ezid = a.eduZone || null, ezName = '', ezDone = false;
      if (ezid && window.EduStation) {
        try {
          var eu = window.EduStation.getUnits();
          if (eu && eu.zones) for (var ek = 0; ek < eu.zones.length; ek++) if (String(eu.zones[ek].id) === String(ezid)) { ezName = eu.zones[ek].name; break; }
          var est = window.EduStation.getState(); ezDone = !!(est && est.completed && est.completed[ezid]);
        } catch (e) {}
        eduBtn.hidden = false;
        eduBtn.className = 'drawer-edu' + (ezDone ? ' is-done' : '');
        eduBtn.setAttribute('data-edu-zone', ezid);
        eduBtn.setAttribute('aria-label', '[학습 스테이션] ' + (ezName || ezid) + ' 단원 열기');
        eduBtn.innerHTML = '<span class="de-ico" aria-hidden="true">' + (ezDone ? '✓' : '📚') + '</span>' +
          '<span class="de-tx"><b>' + (ezDone ? '[학습 완료 · 다시 보기]' : '[학습 스테이션]') + '</b><em>' + (ezName || ezid) + ' · ' + ezid + ' 구역</em></span>' +
          '<span class="de-arrow" aria-hidden="true">→</span>';
      } else {
        eduBtn.hidden = true; eduBtn.className = 'drawer-edu'; eduBtn.removeAttribute('data-edu-zone'); eduBtn.innerHTML = '';
      }
    }
    qs('.dr-prev', ui.drawer).textContent = TX.drawerPrev;
    qs('.dr-next', ui.drawer).textContent = TX.drawerNext;
    qs('.dr-close', ui.drawer).textContent = TX.drawerClose;
    ui.drawer.style.setProperty('--accent', a.accent || '#d99a2b');
    ui.drawer.classList.add('open');
    ui.drawer.setAttribute('aria-hidden', 'false');
    if (ui.veil) ui.veil.classList.add('show');
    root.classList.add('drawer-open');
    updateFound(); refreshChips();
  }
  function closeDrawer() {
    if (!ui.drawer || !ui.drawer.classList.contains('open')) return;
    ui.drawer.classList.remove('open');
    ui.drawer.setAttribute('aria-hidden', 'true');
    if (ui.veil) ui.veil.classList.remove('show');
    root.classList.remove('drawer-open');
    currentArtifact = null; refreshChips();
  }
  function stepArtifact(dir) {
    if (!currentArtifact) return;
    var idx = 0;
    for (var i = 0; i < C.artifacts.length; i++) if (C.artifacts[i].id === currentArtifact) idx = i;
    var n = (idx + dir + C.artifacts.length) % C.artifacts.length;
    openArtifact(C.artifacts[n].id);
  }
  function bindUI() {
    ui.zone = qs('#zone'); ui.found = qs('#found'); ui.drawer = qs('#drawer'); ui.veil = qs('#veil'); ui.load = qs('#load'); ui.chips = qs('#chips');
    if (ui.veil) ui.veil.addEventListener('click', closeDrawer);
    var cb = qs('.dr-close'); if (cb) cb.addEventListener('click', closeDrawer);
    var pb = qs('.dr-prev'); if (pb) pb.addEventListener('click', function () { stepArtifact(-1); });
    var nb = qs('.dr-next'); if (nb) nb.addEventListener('click', function () { stepArtifact(1); });
    buildChips(); updateFound();
    if (ui.load) {
      qs('.ld-main', ui.load).textContent = TX.loading;
      qs('.ld-sub', ui.load).textContent = TX.loadingSub;
    }
    var hint = qs('#hint');
    if (hint) hint.textContent = (window.matchMedia && window.matchMedia('(max-width:640px)').matches) ? TX.hintMobile : TX.hint;
  }

  /* =====================================================================
     MAIN LOOP + RESIZE
     ===================================================================== */
  var clockLast = performance.now(), simTime = 0, started = false, paused = false;

  function update(dt) {
    simTime += dt;
    if (PA) PA.tick(simTime);
    if (PB) PB.tick(simTime);
    if (editorOn()) {
      hero.target = null;
      updateHero(dt, IDLE_KIN);
    } else {
      updateHero(dt, null);
    }
    updateFly(dt);
    updateCamera(dt);
    /* After: Tight Shadow가 플레이어 추적(texel-snap) · Contact Shadow 발밑 추적 */
    syncGfxFrame();
    for (var j = 0; j < driftFields.length; j++) {
      var f = driftFields[j];
      f.mat.uniforms.uTime.value = simTime;
      renderer.getDrawingBufferSize(_tmpSize);
      f.mat.uniforms.uProjScale.value = _tmpSize.y * 0.5 / Math.tan((camera.fov || 42) * Math.PI / 360);
    }
    for (var p = 0; p < pointLights.length; p++) {
      var pl = pointLights[p];
      pl.light.intensity = pl.base * (1 + pl.flicker * (Math.sin(simTime * 9.3 + pl.seed) * 0.6 + Math.sin(simTime * 21.7 + pl.seed * 2.1) * 0.4));
    }
    for (var k = 0; k < flameGlows.length; k++) {
      var s = flameGlows[k];
      s.material.opacity = 0.38 + 0.12 * Math.sin(simTime * 9.0 + k * 1.7) + 0.06 * Math.sin(simTime * 23.0 + k);
    }
    for (var pa_i = 0; pa_i < paSpinners.length; pa_i++) paSpinners[pa_i].rotation.y += dt * 0.035;
    for (var a = 0; a < C.artifacts.length; a++) {
      var art = C.artifacts[a], ref = artifactRefs[art.id];
      if (!ref || !ref.beacon) continue;
      var found = !!foundSet[art.id];
      var hovered = pointer.hoverId === art.id;
      var pulse = 0.5 + 0.5 * Math.sin(simTime * 2.1 + a * 1.3);
      var target = found ? 0.10 + 0.05 * pulse : 0.30 + 0.16 * pulse;
      if (hovered) target = 0.72;
      var cur = ref.beacon.material.opacity;
      ref.beacon.material.opacity = cur + (target - cur) * Math.min(1, dt * 7);
      var sc = hovered ? 1.9 : (found ? 0.9 : 1.25) + 0.12 * pulse;
      ref.beacon.scale.setScalar(sc);
    }
    if (moveMarker) {
      if (hero.target) markerPop = Math.min(1, markerPop + dt * 5.5);
      else markerPop = Math.max(0, markerPop - dt * 4.5);
      var pop = 1 + (1 - markerPop) * (1 - markerPop) * 0.9;
      var pulse = 0.82 + 0.18 * Math.sin(simTime * 5.4);
      moveMarker.ringMat.opacity = markerPop * 0.92;
      moveMarker.coreMat.opacity = markerPop * pulse;
      moveMarker.group.scale.setScalar(pop);
      moveMarker.group.rotation.y += dt * 1.4;
      moveMarker.group.visible = markerPop > 0.01;
    }
    if (ui.zone && ((simTime * 10) | 0) % 3 === 0) updateZone();
    if (portalSystem) portalSystem.update(dt, simTime);
    if (GIGA) gigaUpdate(dt, simTime);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, Math.max(0.0001, (now - clockLast) / 1000));
    clockLast = now;
    if (!started || paused) return;
    update(dt);
    renderFrame();
  }

  function onResize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    sizePost();
  }
  window.addEventListener('resize', onResize);

  /* =====================================================================
     GIGA-02 — 반경 140 m 8구역 대확장 (구름다리 18 · 솔리드 암반 하부 · 금룡 · 4K 하늘)
     ===================================================================== */
  var GIGA = C.giga || null;
  var gigaAnim = [], gigaWFMat = null, gigaWaterMat = null, gigaBrassMat = null, gigaGlowMat = null, gigaWarmMat = null;
  var gigaRockMat = null, gigaInstCount = 0, gigaInstMeshes = 0, gigaDragon = null;
  var gigaInstDefs = {};
  var gigaIslands = GIGA ? GIGA.islands : [];
  var gigaBridges = GIGA ? GIGA.bridges.map(function (b) {
    var x1 = b.p1[0], z1 = b.p1[1], y1 = b.p1[2], x2 = b.p2[0], z2 = b.p2[1], y2 = b.p2[2];
    var dx = x2 - x1, dz = z2 - z1, len = Math.sqrt(dx * dx + dz * dz) || 1;
    return { id: b.id, name: b.name, x1: x1, z1: z1, y1: y1, x2: x2, z2: z2, y2: y2, dx: dx / len, dz: dz / len, len: len,
      hw: Math.max(0.5, b.w / 2 - 0.30), w: b.w, ext: 2.6, slope: Math.abs(y2 - y1) / len };
  }) : [];

  function gigaIslandAt(x, z) {
    for (var i = 0; i < gigaIslands.length; i++) {
      var s = gigaIslands[i], dx = x - s.cx, dz = z - s.cz;
      if (dx * dx + dz * dz <= s.walkR * s.walkR) return s;
    }
    return null;
  }
  function gigaBridgeAt(x, z) {
    for (var i = 0; i < gigaBridges.length; i++) {
      var b = gigaBridges[i];
      var px = x - b.x1, pz = z - b.z1;
      var s = px * b.dx + pz * b.dz;
      if (s < -b.ext || s > b.len + b.ext) continue;
      var lat = px * (-b.dz) + pz * b.dx;
      if (Math.abs(lat) > b.hw) continue;
      return { b: b, t: clamp(s / b.len, 0, 1) };
    }
    return null;
  }
  function gigaBridgeY(br) {
    var t = br.t;
    return br.b.y1 + (br.b.y2 - br.b.y1) * t - 0.25 * 4 * t * (1 - t);
  }
  function gigaTerrainH(x, z) {
    if (!GIGA) return null;
    var br = gigaBridgeAt(x, z);
    if (br) return gigaBridgeY(br);
    var isl = gigaIslandAt(x, z);
    if (isl) return isl.y;
    return null;
  }
  function gigaZoneName(x, z) {
    if (!GIGA) return null;
    var br = gigaBridgeAt(x, z);
    if (br) return br.b.name;
    var isl = gigaIslandAt(x, z);
    if (isl) return isl.name;
    return null;
  }
  function gigaClampCands(x, z, cands) {
    var i;
    for (i = 0; i < gigaIslands.length; i++) {
      var s = gigaIslands[i], dx = x - s.cx, dz = z - s.cz, r = Math.sqrt(dx * dx + dz * dz);
      if (r < 1e-4) { cands.push([s.cx, s.cz]); continue; }
      var k = Math.min(1, s.walkR / r);
      cands.push([s.cx + dx * k, s.cz + dz * k]);
    }
    for (i = 0; i < gigaBridges.length; i++) {
      var b = gigaBridges[i], px = x - b.x1, pz = z - b.z1;
      var sAx = clamp(px * b.dx + pz * b.dz, -b.ext, b.len + b.ext);
      var lat = clamp(px * (-b.dz) + pz * b.dx, -b.hw, b.hw);
      cands.push([b.x1 + b.dx * sAx - b.dz * lat, b.z1 + b.dz * sAx + b.dx * lat]);
    }
  }
  function gigaTeleportHub() {
    hero.pos.x = 0; hero.pos.z = 6.4; hero.pos.y = terrainH(0, 6.4);
    hero.speed = 0; hero.speedSm = 0; hero.target = null; dirSm.x = 0; dirSm.z = 0; hero.stallT = 0;
    if (hero.root) { hero.root.position.set(hero.pos.x, hero.pos.y, hero.pos.z); }
    updateCamera(0.016); updateZone();
    return 'stay';
  }

  function gigaMulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function gigaInst(url, def) { (gigaInstDefs[url] = gigaInstDefs[url] || []).push(def); gigaInstCount++; }

  function gigaRockTexture() {
    var s = 256, c = doc.createElement('canvas'); c.width = c.height = s;
    var g = c.getContext('2d'); var img = g.createImageData(s, s), d = img.data;
    function h2(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
    function vn(x, y) { var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); var a = h2(xi, yi), b = h2(xi + 1, yi), cc = h2(xi, yi + 1), dd = h2(xi + 1, yi + 1); return a + (b - a) * u + (cc - a) * v + (a - b - cc + dd) * u * v; }
    for (var y = 0; y < s; y++) for (var x = 0; x < s; x++) {
      var fx = x / s, fy = y / s;
      var nn = 0.46 * vn(fx * 4, fy * 4) + 0.27 * vn(fx * 9, fy * 9) + 0.17 * vn(fx * 19, fy * 19) + 0.10 * vn(fx * 41, fy * 41);
      var strata = 0.5 + 0.5 * Math.sin(fy * 6.28318 * 5 + nn * 3.0);
      var v = 88 + nn * 128 + strata * 20;
      var i4 = (y * s + x) * 4;
      d[i4] = Math.min(255, v * 1.02); d[i4 + 1] = Math.min(255, v * 0.95); d[i4 + 2] = Math.min(255, v * 0.86); d[i4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; tuneTex(t);
    return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.6, roughness: 0.96, metalness: 0.0, color: 0x7d766c, envMapIntensity: 0.26, side: THREE.DoubleSide });
  }

  function gigaRockBody(isl, depth) {
    var r = isl.r * 0.995, N = 14, pts = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N;
      /* 위에서 바로 둥글게 좁아지는 돔형 바위 속심 (판때기·컵 모양 금지) */
      var rr = r * Math.pow(Math.cos(t * Math.PI * 0.5), 0.95);
      var yy = -depth * Math.pow(Math.sin(t * Math.PI * 0.5), 0.9);
      pts.push(new THREE.Vector2(Math.max(0.05, rr), yy));
    }
    pts[N].x = 0.02; pts[N].y = -depth;
    var g = new THREE.LatheGeometry(pts, 36);
    var pos = g.attributes.position;
    for (var v = 0; v < pos.count; v++) {
      var x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      var rd = Math.sqrt(x * x + z * z);
      if (rd > 0.08) {
        var ang = Math.atan2(z, x);
        /* 상단 테두리(y→0)에서는 변형 0 — 섬 상판 밖으로 '챙'이 튀어나오지 않게 */
        var f = clamp(-y / (depth * 0.30), 0, 1);
        var kk = 1 + f * (0.11 * Math.sin(ang * 3 + y * 0.55) + 0.07 * Math.sin(ang * 5 - y * 1.05) + 0.04 * Math.sin(ang * 8 + y * 1.9));
        pos.setXYZ(v, x * kk, y, z * kk);
      }
    }
    g.computeVertexNormals();
    var uv = g.attributes.uv;
    var ru = 2 * Math.PI * r;
    for (var ui = 0; ui < uv.count; ui++) uv.setXY(ui, uv.getX(ui) * ru, uv.getY(ui) * depth);
    var m = new THREE.Mesh(g, gigaRockMat);
    m.position.set(isl.cx, isl.y - 0.07, isl.cz);
    m.castShadow = false; m.receiveShadow = false;
    m.name = 'giga-rockbody:' + isl.id;
    scene.add(m);
    return m;
  }

  function gigaAddOneRock(jobs, url, px, py, pz, sH, sy, ry, shadow) {
    jobs.push(loadGLB(url).then(function (gl) {
      var obj = gl.scene.clone(true);
      obj.position.set(px, py, pz); obj.rotation.order = 'YXZ'; obj.rotation.y = ry;
      obj.scale.set(sH, sy, sH);
      obj.traverse(function (o) { if (o.isMesh) { o.castShadow = !!shadow; o.receiveShadow = false; if (o.material) { var ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(function (mm) { if (mm.map) tuneTex(mm.map); mm.envMapIntensity = 0.5; mm.side = THREE.DoubleSide; if (PA) PA.rock(mm); }); } } });
      scene.add(obj);
    }).catch(function () {}));
  }

  /* 섬 하부: 닫힌(closed manifold) 암반 GLB 20여 개를 겹겹이 겹쳐 하나의 솔리드 바위 덩어리로 (경량 클러스터 + 고해상 원본 1) */
  function gigaAddRocks(isl, jobs) {
    var r = isl.r, y = isl.y, big = !!isl.big, main = isl.id === 'M', garden = isl.id === 'G';
    var depth = big ? Math.min(13, r * 0.70) : main ? 8.2 : garden ? 3.3 : Math.max(2.0, r * 0.62);
    /* 폴리시(큐 #3): 원경/중경 디딤섬(J1·J2·J3) 하부 암반 두께·입체감 보강 (기존 번들 rock_face 재사용 · 신규 파일 0) */
    if (isl.boost) depth = Math.max(3.4, r * 0.92);
    var rnd = gigaMulberry32(Math.round((isl.cx + 300) * 31 + (isl.cz + 300) * 17));
    var LITE03 = 'vendor/scene/rock_face_03_lite.glb', LITE04 = 'vendor/scene/rock_face_04_lite.glb';
    var R03 = 1.37, R04 = 1.0, B03 = 1.383, B04 = 1.002;
    var layers;
    if (big) layers = [
      { n: 10, rf: 0.64, hw: 0.37, hh: 0.44, top: 0.03 },
      { n: 8, rf: 0.36, hw: 0.34, hh: 0.36, top: 0.42 },
      { n: 4, rf: 0.14, hw: 0.30, hh: 0.28, top: 0.70 },
      { n: 1, rf: 0.0, hw: 0.26, hh: 0.22, top: 0.80 }
    ];
    else if (main) layers = [
      { n: 9, rf: 0.64, hw: 0.37, hh: 0.46, top: 0.05 },
      { n: 6, rf: 0.36, hw: 0.32, hh: 0.36, top: 0.46 },
      { n: 2, rf: 0.12, hw: 0.26, hh: 0.26, top: 0.70 }
    ];
    else if (garden) layers = [{ n: 4, rf: 0.46, hw: 0.50, hh: 0.55, top: 0.05 }, { n: 2, rf: 0.12, hw: 0.36, hh: 0.40, top: 0.50 }];
    else if (isl.boost) layers = [
      { n: 5, rf: 0.44, hw: 0.50, hh: 0.62, top: 0.03 },
      { n: 3, rf: 0.16, hw: 0.42, hh: 0.46, top: 0.44 },
      { n: 1, rf: 0.0, hw: 0.34, hh: 0.36, top: 0.62 }
    ];
    else layers = [{ n: 3, rf: 0.34, hw: 0.56, hh: 0.62, top: 0.04 }, { n: 1, rf: 0.0, hw: 0.40, hh: 0.40, top: 0.50 }];
    layers.forEach(function (ly, li) {
      for (var i = 0; i < ly.n; i++) {
        var ang = (isl.rockA0 || 0.5) + li * 0.37 + i * (2 * Math.PI / ly.n) + (rnd() - 0.5) * 0.24;
        var use03 = (i + li) % 2 === 1;
        var hw = r * ly.hw * (0.86 + rnd() * 0.28);
        var hh = depth * ly.hh * (0.86 + rnd() * 0.26);
        var sh = hw / (use03 ? R03 : R04), sy = hh / (use03 ? B03 : B04);
        var px = isl.cx + Math.cos(ang) * r * ly.rf, pz = isl.cz + Math.sin(ang) * r * ly.rf;
        var py = y - ly.top * depth - hh;
        gigaAddOneRock(jobs, use03 ? LITE03 : LITE04, px, py, pz, sh, sy, rnd() * 6.2832, false);
      }
    });
    /* 고해상 원본 폐쇄형 암반(rock_face_03/04) — 큰 섬(구역·본섬·정원) 바깥 실루엣에 크게 1개 · 디딤섬은 경량 클러스터만 (boost 3곳은 원본 1개 추가) */
    if (!big && !main && !garden && !isl.boost) return;
    var angH = (isl.rockA0 || 0.5) - 0.7;
    var use03h = big;
    var hwH = r * (big ? 0.40 : main ? 0.36 : isl.boost ? 0.46 : 0.5), hhH = depth * (big ? 0.42 : isl.boost ? 0.50 : 0.42);
    var shH = hwH / (use03h ? R03 : R04), syH = hhH / (use03h ? B03 : B04);
    var pxH = isl.cx + Math.cos(angH) * r * (big ? 0.58 : isl.boost ? 0.30 : 0.4), pzH = isl.cz + Math.sin(angH) * r * (big ? 0.58 : isl.boost ? 0.30 : 0.4);
    var pyH = y - 0.28 - hhH;
    gigaAddOneRock(jobs, use03h ? 'vendor/scene/rock_face_03.glb' : 'vendor/scene/rock_face_04.glb', pxH, pyH, pzH, shH, syH, rnd() * 6.2832, false);
  }

  function gigaBuildIslands(jobs) {
    var all = gigaIslands.concat([{ id: 'M', cx: 0, cz: 0, r: 12, y: 0, main: true }, { id: 'G', cx: -19.6, cz: 0, r: 4.35, y: 0 }]);
    all.forEach(function (isl) {
      if (!isl.main && isl.id !== 'G') {
        discMesh(isl.top || 'grass', isl.r - 0.02, isl.cx, isl.y, isl.cz);
        ringMesh(isl.rim || 'block', isl.r - 0.46, isl.r + 0.03, isl.cx, isl.y + 0.016, isl.cz);
      }
      var depth = isl.main ? 8.2 : isl.id === 'G' ? 3.3 : Math.max(2.0, Math.min(13, isl.r * 0.70));
      if (isl.boost) depth = Math.max(3.4, isl.r * 0.92);
      gigaRockBody(isl, depth);
      gigaAddRocks(isl, jobs);
      /* coastal_cliff 외곽 암벽 띠 (LOD1 · 인스턴싱) — 상단이 항상 섬 상판 아래(y-0.55) */
      if (!isl.main && isl.id !== 'G') {
        var n = isl.big ? 3 : (isl.boost ? 2 : 1);
        var rnd = gigaMulberry32(Math.round((isl.cx + 500) * 13 + (isl.cz + 500) * 29));
        for (var c = 0; c < n; c++) {
          var a = (isl.rockA0 || 0.4) + 1.05 + c * (2 * Math.PI / n) + (rnd() - 0.5) * 0.3;
          var sc = isl.big ? 0.19 + rnd() * 0.04 : (isl.boost ? 0.135 : 0.10) + rnd() * 0.03;
          var ssy = sc * 1.55;
          gigaInst('vendor/scene/coastal_cliff_04_lod1.glb', {
            x: isl.cx + Math.cos(a) * isl.r * 0.84, y: isl.y - 0.55 - 10.24 * ssy, z: isl.cz + Math.sin(a) * isl.r * 0.84,
            ry: -a - Math.PI / 2, rx: 0, rz: 0, s: sc, sx: sc, sy: ssy, sz: sc
          });
        }
      }
    });
  }

  function gigaBuildRecipeDefs() {
    var keepBase = [];
    gigaBridges.forEach(function (b) { keepBase.push([b.x1, b.z1, 1.9]); keepBase.push([b.x2, b.z2, 1.9]); });
    (C.portals || []).forEach(function (p) { keepBase.push([p.x, p.z, 2.7]); });
    var info = GIGA.assetInfo || {};
    GIGA.recipes.forEach(function (rc) {
      var isl = GIGA.islandById(rc.d);
      if (!isl) return;
      var url = 'vendor/scene/' + rc.asset + '_lod1.glb';
      var rnd = gigaMulberry32(rc.seed || 1);
      var ai = info[rc.asset] || { r: 0.4, h: 1.5 };
      var keep = keepBase.slice();
      (rc.keep || []).forEach(function (k) { keep.push([isl.cx + k[0], isl.cz + k[1], k[2]]); });
      (rc.ckeep || []).forEach(function (k) { keep.push([isl.cx + k[0], isl.cz + k[1], k[2]]); });
      var collision = rc.collide && ai.r > 0;
      function ok(x, z) {
        if (!rc.noKeep) { for (var i = 0; i < keep.length; i++) { var k = keep[i], dx = x - k[0], dz = z - k[1]; if (dx * dx + dz * dz < k[2] * k[2]) return false; } }
        if (rc.crossSkip) { var lx = x - isl.cx, lz = z - isl.cz; if (Math.abs(lx) < rc.crossSkip || Math.abs(lz) < rc.crossSkip) return false; }
        var dx2 = x - isl.cx, dz2 = z - isl.cz;
        if (dx2 * dx2 + dz2 * dz2 > (isl.walkR + 0.4) * (isl.walkR + 0.4)) return false;
        return true;
      }
      function place(x, z) {
        var s = rc.s0 === rc.s1 ? rc.s0 : rc.s0 + rnd() * (rc.s1 - rc.s0);
        var d = { x: x, y: isl.y + (rc.y || 0), z: z, ry: rnd() * 6.2832, s: s };
        gigaInst(url, d);
        if (collision) registerCollider(x, z, ai.r * s, ai.r * s, d.y + ai.h * s, 'giga:' + rc.asset, d.y, true);
      }
      if (rc.type === 'point') {
        (rc.pts || []).forEach(function (p) { gigaInst(url, { x: p[0], y: p[1], z: p[2], ry: rnd() * 6.2832, s: rc.s0 === rc.s1 ? rc.s0 : rc.s0 + rnd() * (rc.s1 - rc.s0) }); });
      } else if (rc.type === 'ring') {
        for (var i = 0; i < rc.n; i++) {
          var ang = rc.fixedAng ? rc.fixedAng[i % rc.fixedAng.length] * Math.PI / 180 : (i / rc.n) * 6.2832 + (rnd() - 0.5) * (6.2832 / rc.n) * 0.55;
          var rad = rc.fixedAng ? rc.r0 : rc.r0 + (rc.r1 - rc.r0) * rnd();
          for (var tr = 0; tr < 7; tr++) {
            var x = isl.cx + Math.cos(ang) * rad, z = isl.cz + Math.sin(ang) * rad;
            if (ok(x, z)) { place(x, z); break; }
            ang += (rnd() - 0.5) * 0.5; rad = rc.r0 + (rc.r1 - rc.r0) * rnd();
          }
        }
      } else if (rc.type === 'hedge') {
        (rc.rings || []).forEach(function (hs, ri) {
          var step = rc.step || 0.85, n = Math.max(2, Math.round(2 * hs / step));
          var gap = ri * 1.7 + 0.4;
          for (var side = 0; side < 4; side++) for (var k = 0; k < n; k++) {
            var t = -hs + (k + 0.5) * (2 * hs / n);
            if (Math.abs(t - gap) < 0.5) continue;
            var hx, hz;
            if (side === 0) { hx = rc.cx + t; hz = rc.cz - hs; }
            else if (side === 1) { hx = rc.cx + hs; hz = rc.cz + t; }
            else if (side === 2) { hx = rc.cx - t; hz = rc.cz + hs; }
            else { hx = rc.cx - hs; hz = rc.cz + t; }
            var s = rc.s0 + rnd() * (rc.s1 - rc.s0);
            gigaInst(url, { x: hx + (rnd() - 0.5) * 0.12, y: isl.y, z: hz + (rnd() - 0.5) * 0.12, ry: rnd() * 6.2832, s: s });
          }
        });
      }
    });
  }

  function gigaBuildInstancedMeshes() {
    var urls = Object.keys(gigaInstDefs);
    return Promise.all(urls.map(function (url) {
      var defs = gigaInstDefs[url];
      if (!defs.length) return Promise.resolve();
      return loadGLB(url).then(function (gltf) {
        gltf.scene.updateMatrixWorld(true);
        var subs = [];
        gltf.scene.traverse(function (o) {
          if (o.isMesh && o.geometry && o.material) {
            var m = o.material;
            ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach(function (k) { if (m[k]) tuneTex(m[k]); });
            if (m.envMapIntensity === undefined || m.envMapIntensity === 1) m.envMapIntensity = 0.85;
            if (/cliff|rock/i.test(url)) m.side = THREE.DoubleSide;
            if (PA && /cliff|rock|boulder/i.test(url)) PA.rock(m);
            subs.push({ geo: o.geometry, mat: m, local: o.matrixWorld.clone() });
          }
        });
        var cnt = defs.length;
        var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), tmp = new THREE.Matrix4();
        subs.forEach(function (sub) {
          var im = new THREE.InstancedMesh(sub.geo, sub.mat, cnt);
          for (var i = 0; i < cnt; i++) {
            var d = defs[i];
            e.set(d.rx || 0, d.ry || 0, d.rz || 0); q.setFromEuler(e);
            v.set(d.x, d.y, d.z);
            if (d.sy) sc.set(d.sx || d.s, d.sy, d.sz || d.s); else sc.set(d.s, d.s, d.s);
            m4.compose(v, q, sc);
            tmp.multiplyMatrices(m4, sub.local);
            im.setMatrixAt(i, tmp);
          }
          im.instanceMatrix.needsUpdate = true;
          im.castShadow = !IS_MOBILE;
          im.receiveShadow = true;
          im.frustumCulled = false;
          im.name = 'giga-inst:' + url.split('/').pop();
          scene.add(im);
          gigaInstMeshes++;
        });
      }).catch(function (e) { console.warn('[giga] inst', url, e); });
    })).then(function () { return true; });
  }

  function gigaCyl(matKey, rTop, rBot, h, segs, x, y, z, cast) {
    var g = new THREE.CylinderGeometry(rTop, rBot, h, segs || 24, 1);
    var uv = g.attributes.uv, t = tileOf(matKey);
    var ru = Math.max(2, Math.round(2 * Math.PI * ((rTop + rBot) / 2) / t)), rv = Math.max(1, Math.round(h / t));
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
    var m = new THREE.Mesh(g, matOf(matKey));
    m.position.set(x, y + h / 2, z); m.castShadow = cast !== false; m.receiveShadow = true;
    scene.add(m); return m;
  }

  function gigaBuildObservatory() {
    var T = GIGA.tower, x = T.x, z = T.z, y = T.y;
    gigaCyl('oldwall', 2.55, 3.35, 16.0, 30, x, y, z);
    gigaCyl('block', 3.75, 3.95, 0.7, 30, x, y, z);
    gigaCyl('marble', 3.15, 3.15, 0.42, 30, x, y + 16.0, z);
    gigaCyl('floor', 3.05, 3.05, 0.28, 30, x, y + 16.42, z);
    for (var k = 0; k < 16; k++) {
      var a = k * Math.PI / 8;
      addBox(scene, 'block', 0.12, 0.92, 0.12, x + Math.cos(a) * 2.9, y + 17.16, z + Math.sin(a) * 2.9);
    }
    var rail = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.075, 6, 40), matOf('block'));
    rail.rotation.x = Math.PI / 2; rail.position.set(x, y + 17.62, z); scene.add(rail);
    var arm = new THREE.Group(); arm.position.set(x, y + 18.1, z);
    var r1 = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.075, 8, 40), gigaBrassMat); arm.add(r1);
    var r2 = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.065, 8, 40), gigaBrassMat); r2.rotation.x = Math.PI / 2; arm.add(r2);
    var r3 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.055, 8, 40), gigaBrassMat); r3.rotation.y = Math.PI / 2; arm.add(r3);
    var core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), gigaGlowMat); arm.add(core);
    scene.add(arm);
    gigaAnim.push({ kind: 'armillary', obj: arm, r1: r1, r2: r2, r3: r3 });
    for (k = 0; k < 8; k++) {
      var wa = k * Math.PI / 4 + 0.2, wh = k % 2 === 0 ? 11.2 : 7.2;
      var wr = 3.35 - (wh / 16) * 0.8 + 0.06;
      var win = addBox(scene, 'marble', 0.52, 1.5, 0.14, x + Math.cos(wa) * wr, y + wh, z + Math.sin(wa) * wr, [0, Math.PI / 2 - wa, 0]);
      win.material = gigaGlowMat;
    }
    registerCollider(x, z, 3.3, 3.3, y + 15.5, 'observatory', y, true);
  }

  function gigaBuildBellTower() {
    var B = GIGA.bellTower, x = B.x, z = B.z, y = B.y;
    addBox(scene, 'oldwall', 5.8, 16.4, 5.8, x, y + 8.2, z);
    addBox(scene, 'block', 6.5, 0.45, 6.5, x, y + 16.62, z);
    [[-2.35, -2.35], [2.35, -2.35], [-2.35, 2.35], [2.35, 2.35]].forEach(function (p) {
      addBox(scene, 'block', 0.75, 3.5, 0.75, x + p[0], y + 16.85 + 1.75, z + p[1]);
    });
    addBox(scene, 'block', 5.9, 0.5, 5.9, x, y + 20.6, z);
    var bell = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 1.05, 18, 1), gigaBrassMat);
    bell.position.set(x, y + 19.35, z); scene.add(bell);
    var spire = new THREE.Mesh(new THREE.ConeGeometry(4.1, 4.9, 4, 1), matOf('clayroof'));
    spire.rotation.y = Math.PI / 4; spire.position.set(x, y + 20.85 + 2.45, z); spire.castShadow = true; scene.add(spire);
    for (var k = 0; k < 4; k++) {
      var a = k * Math.PI / 2;
      var face = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), gigaWarmMat);
      face.position.set(x + Math.sin(a) * 2.92, y + 14.6, z + Math.cos(a) * 2.92);
      face.rotation.y = a; scene.add(face);
    }
    for (k = 0; k < 8; k++) {
      var ang = (k % 4) * Math.PI / 2, hh = k < 4 ? 8.2 : 4.2;
      var win = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.55, 0.12), gigaGlowMat);
      win.position.set(x + Math.sin(ang) * 2.9, y + hh, z + Math.cos(ang) * 2.9); win.rotation.y = ang; scene.add(win);
    }
    registerCollider(x, z, 3.1, 3.1, y + 20.0, 'belltower', y, true);
  }

  function gigaBuildPavilion() {
    var P = GIGA.pavilion, x = P.x, z = P.z, y = P.y;
    addBox(scene, 'block', 3.8, 0.26, 3.8, x, y + 0.13, z);
    [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].forEach(function (p) {
      addBox(scene, 'planks', 0.24, 2.6, 0.24, x + p[0], y + 0.26 + 1.3, z + p[1]);
      registerCollider(x + p[0], z + p[1], 0.17, 0.17, y + 2.9, 'pav-post', y, true);
    });
    addBox(scene, 'planks', 3.5, 0.16, 3.5, x, y + 2.92, z);
    var roof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.7, 4, 1), matOf('clayroof'));
    roof.rotation.y = Math.PI / 4; roof.position.set(x, y + 3.0 + 0.85, z); roof.castShadow = true; scene.add(roof);
    var fin = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), gigaBrassMat); fin.position.set(x, y + 4.78, z); scene.add(fin);
  }

  function gigaWaterfallMat() {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: [
        'uniform float uTime; varying vec2 vUv;',
        'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1.0,0.0)), f.x), mix(h(i+vec2(0.0,1.0)), h(i+vec2(1.0,1.0)), f.x), f.y); }',
        'void main(){',
        '  vec2 uv = vUv;',
        '  float flow = uv.y * 2.2 + uTime * 0.85;',
        '  float n = vn(vec2(uv.x * 14.0, flow * 5.0)) * 0.55 + vn(vec2(uv.x * 30.0 + 3.0, flow * 11.0)) * 0.30 + vn(vec2(uv.x * 6.0, flow * 2.0)) * 0.15;',
        '  float streak = smoothstep(0.30, 0.78, n);',
        '  float edge = smoothstep(0.0, 0.12, uv.x) * (1.0 - smoothstep(0.88, 1.0, uv.x));',
        '  float botFade = smoothstep(0.0, 0.25, uv.y);',
        '  float a = (0.32 + 0.52 * streak) * edge * botFade;',
        '  vec3 col = mix(vec3(0.72, 0.86, 1.0), vec3(1.0), streak);',
        '  gl_FragColor = vec4(col * 1.15, clamp(a, 0.0, 0.95));',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false
    });
  }

  function gigaBuildWater() {
    GIGA.water.forEach(function (w) {
      var g = new THREE.CircleGeometry(w.r, 64); g.rotateX(-Math.PI / 2);
      var m = new THREE.Mesh(g, gigaWaterMat); m.position.set(w.x, w.y, w.z); m.receiveShadow = true; scene.add(m);
    });
    var Wf = GIGA.waterfall;
    var dirx = Wf.dir[0], dirz = Wf.dir[1], dl = Math.sqrt(dirx * dirx + dirz * dirz); dirx /= dl; dirz /= dl;
    var edgeX = Wf.x + dirx * (Wf.r + 0.15), edgeZ = Wf.z + dirz * (Wf.r + 0.15);
    var pond = Wf.pond;
    var pdx = edgeX - pond[0], pdz = edgeZ - pond[1], pl = Math.sqrt(pdx * pdx + pdz * pdz);
    var sLen = Math.max(0.5, pl - 5.0);
    var sg = new THREE.PlaneGeometry(1.7, sLen); sg.rotateX(-Math.PI / 2);
    var stream = new THREE.Mesh(sg, gigaWaterMat);
    stream.position.set(pond[0] + pdx / pl * (5.0 + sLen / 2), Wf.pond[3] || 0, 0);
    stream.position.set(pond[0] + pdx / pl * (5.0 + sLen / 2), 4.0 + 0.04, pond[1] + pdz / pl * (5.0 + sLen / 2));
    stream.rotation.y = Math.atan2(pdx, pdz); scene.add(stream);
    var fg = new THREE.PlaneGeometry(Wf.width, Wf.drop, 1, 1);
    var fm = new THREE.Mesh(fg, gigaWFMat);
    fm.position.set(edgeX + dirx * 0.6, 4.0 - Wf.drop / 2 + 0.06, edgeZ + dirz * 0.6);
    fm.rotation.y = Math.atan2(dirx, dirz);
    scene.add(fm);
    if (vfxTex.smoke) createDriftField({ count: 40, box: { x: [edgeX - 4, edgeX + 4], y: [4.0 - Wf.drop, 4.0 - Wf.drop + 3.5], z: [edgeZ - 4, edgeZ + 4] }, tex: 'smoke', atlas: [2, 4], size: 1.6, opacity: 0.35, color: 0xffffff, additive: false, hdr: 0.9, twinkle: false, wind: [dirx * 0.6, -0.5, dirz * 0.6], swirl: 0.7, freq: 0.5, maxPx: 140 });
    if (vfxTex.glow) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: vfxTex.glow, color: 0xcfeeff, transparent: true, opacity: 0.30, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.position.set(edgeX + dirx * 0.7, 4.0 - 1.6, edgeZ + dirz * 0.7); sp.scale.set(7, 9, 1); scene.add(sp);
    }
  }

  function gigaBuildDragon(jobs) {
    var D = GIGA.dragon;
    jobs.push(loadGLB('vendor/scene/golden_dragon.glb').then(function (gl) {
      var obj = gl.scene.clone(true);
      obj.position.set(D.x, D.y, D.z);
      obj.rotation.order = 'YXZ'; obj.rotation.y = D.rotY; obj.scale.setScalar(D.scale);
      obj.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { var ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(function (m) { ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach(function (k) { if (m[k]) tuneTex(m[k]); }); m.envMapIntensity = 1.0; /* Pass A · Pillar 2: 브러시드 골드 PBR */ if (PA) PA.dragon(m); }); } } });
      scene.add(obj);
      gigaDragon = obj;
      if (GFX) gfxRim.dragon = GFX.applyRimLight(obj, 0xffd27a, 0.30, { power: 3.0 });   // 금룡 수호자 Rim Light 0.30
      gigaAnim.push({ kind: 'dragon', obj: obj, baseY: D.y, baseRot: D.rotY });
      registerCollider(D.x, D.z, 1.0 * D.scale, 1.0 * D.scale, D.y + 0.9 * D.scale, 'dragon', D.y - 0.726 * D.scale, true);
    }).catch(function (e) { console.warn('[giga] dragon', e); }));
  }

  function gigaUpdate(dt, t) {
    if (!GIGA) return;
    if (gigaWFMat) gigaWFMat.uniforms.uTime.value = t;
    for (var i = 0; i < gigaAnim.length; i++) {
      var a = gigaAnim[i];
      if (a.kind === 'armillary') {
        a.r1.rotation.x = t * 0.42; a.r1.rotation.y = t * 0.20;
        a.r2.rotation.z = t * 0.31;
        a.r3.rotation.x = -t * 0.5;
      } else if (a.kind === 'dragon') {
        a.obj.position.y = a.baseY + Math.sin(t * 0.8) * 0.16;
        a.obj.rotation.y = a.baseRot + Math.sin(t * 0.33) * 0.22;
      }
    }
  }

  function buildGigaWorld() {
    gigaRockMat = matOf('gigarock');
    if (gigaRockMat) { gigaRockMat.side = THREE.DoubleSide; gigaRockMat.envMapIntensity = 0.42; }
    gigaWaterMat = new THREE.MeshStandardMaterial({ color: 0x5fa8d8, roughness: 0.05, metalness: 0.55, envMapIntensity: 1.7, transparent: true, opacity: 0.94 });
    gigaWaterMat.name = 'giga:water';
    gigaBrassMat = new THREE.MeshStandardMaterial({ color: 0xd9a94a, metalness: 1.0, roughness: 0.28, envMapIntensity: 1.3 });
    gigaGlowMat = new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0x9fc4ff, emissiveIntensity: 1.35, roughness: 0.35 });
    gigaWarmMat = new THREE.MeshStandardMaterial({ color: 0x332a12, emissive: 0xffeec2, emissiveIntensity: 1.1, roughness: 0.4, side: THREE.DoubleSide });
    gigaWFMat = gigaWaterfallMat();
    var jobs = [];
    gigaBuildIslands(jobs);
    gigaBuildObservatory();
    gigaBuildBellTower();
    gigaBuildPavilion();
    gigaBuildWater();
    gigaBuildDragon(jobs);
    GIGA.colliders.forEach(function (c) { registerCollider(c.x, c.z, c.hx, c.hz, c.top, c.label, c.baseY, true); });
    gigaBuildRecipeDefs();
    jobs.push(gigaBuildInstancedMeshes());
    return Promise.all(jobs).then(function () { return true; });
  }
  var gigaReady = GIGA ? texReady.then(buildGigaWorld).catch(function (e) { console.warn('[giga] build', e); return false; }) : Promise.resolve(true);

  /* =====================================================================
     BOOT
     ===================================================================== */
  /* =====================================================================
     After 전용 — Contact Shadow Decal (주인공·보물상자·기둥 발밑) + Anisotropy Max
     ===================================================================== */
  function buildGfxStage() {
    if (!GFX) return;
    // 1) 주인공 발밑 (매 프레임 추적)
    gfxHeroContact = GFX.createContactShadow({ size: 1.55, opacity: 0.66, softness: 0.46, y: 0.02 });
    gfxHeroContact.visible = false;
    scene.add(gfxHeroContact); gfxContacts.push(gfxHeroContact);
    // 2) 보물상자 발밑 (C.props 의 chest_treasure)
    C.props.forEach(function (def) {
      if (!/chest_treasure/.test(def.url || '') || !def.pos) return;
      var cs = GFX.createContactShadow({ size: 2.35, opacity: 0.58, softness: 0.42, y: 0.018 });
      cs.position.set(def.pos[0], def.pos[1] + 0.018, def.pos[2]);
      scene.add(cs); gfxContacts.push(cs);
    });
    // 3) 기둥 발밑 (대리석 열주·회랑 열주·폐허 열주)
    var colN = 0;
    for (var i = 0; i < colliders.length && colN < 64; i++) {
      var c = colliders[i];
      if (c.label !== 'col' && c.label !== 'gcol' && c.label !== 'ruin-col') continue;
      var sz = Math.max(1.5, c.hx * 2 * 3.1);
      var dec = GFX.createContactShadow({ size: sz, opacity: 0.50, softness: 0.40, y: 0.018 });
      dec.position.set(c.cx, (c.baseY || 0) + 0.018, c.cz);
      scene.add(dec); gfxContacts.push(dec); colN++;
    }
    // 기존 주인공 텍스처 블롭은 After의 곱연산 접지 데칼로 대체
    if (contactShadow) contactShadow.visible = false;
  }

  function islandBaseAt(x, z) {
    if (GIGA) {
      for (var i = 0; i < gigaIslands.length; i++) {
        var s = gigaIslands[i], dx = x - s.cx, dz = z - s.cz, rr = s.r + 4;
        if (dx * dx + dz * dz <= rr * rr) return s.y;
      }
    }
    return 0;
  }

  /* Pass A: 엔타블라처 프리즈 띠(박공 부조 텍스처 하단 띠 재활용) + 제단/광장 천체 마법진 데칼 */
  var paSpinners = [];
  function buildPassADecals() {
    if (!PA) return;
    if (PA_TEX.pediment.diff) {
      var fgeo = new THREE.PlaneGeometry(10.28, 0.235);
      var mk = function (ttex) {
        if (!ttex) return null;
        var c = ttex.clone(); c.needsUpdate = true;
        c.wrapS = THREE.RepeatWrapping; c.wrapT = THREE.ClampToEdgeWrapping;
        c.repeat.set(1, 0.085); c.offset.set(0, 0.004);
        return c;
      };
      var fm = new THREE.MeshPhysicalMaterial({
        map: mk(PA_TEX.pediment.diff), normalMap: mk(PA_TEX.pediment.nor), roughnessMap: mk(PA_TEX.pediment.arm),
        roughness: 1.0, metalness: 0.0, color: 0xd9cfba, envMapIntensity: 0.75, clearcoat: 1.0, clearcoatRoughness: 0.42
      });
      fm.normalScale.set(1.5, 1.5);
      PA.stone(fm, { key: 'frieze', clearcoat: 1.0, clearcoatRough: 0.42, bottomAmt: 0, topAmt: 0.22, topTint: [1.12, 1.04, 0.86], noiseAmt: 0.04, noiseScale: 1.1, jointAmt: 0, cavityAmt: 0.25, rimAmt: 0.10, rimPow: 3.0, bounceAmt: 0.045, roughVar: 0.03, fallbackY: [4.4, 4.7] });
      var ffront = new THREE.Mesh(fgeo, fm); ffront.position.set(0, 4.56, -4.552); ffront.receiveShadow = true; scene.add(ffront);
      var fback = new THREE.Mesh(fgeo, fm); fback.position.set(0, 4.56, -5.448); fback.rotation.y = Math.PI; fback.receiveShadow = true; scene.add(fback);
    }
    if (PA_TEX.astrolabe) {
      var amat = new THREE.MeshBasicMaterial({ map: PA_TEX.astrolabe, color: 0xd9b268, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      var addDecal = function (r, x, y, z, spin) {
        var g = new THREE.CircleGeometry(r, 96); g.rotateX(-Math.PI / 2);
        var m = new THREE.Mesh(g, amat); m.position.set(x, y, z); m.renderOrder = 2; scene.add(m);
        if (spin) paSpinners.push(m);
        return m;
      };
      addDecal(2.66, 0, 0.026, 0, 0.035);        // 성역 광장 중앙 모자이크 위 천체 마법진
      addDecal(1.50, 0, 0.548, -6.72, 0);        // 신전 제단 앞 바닥 마법진
    }
  }

  var boot = Promise.all([skyReady, archReady, propsReady, artifactsReady, heroReady, vfxReady, portalReady, gigaReady]).then(function () {
    buildPassADecals();
    if (PA) { scene.updateMatrixWorld(true); PA.bakeHeights(scene, islandBaseAt); PA.setSun(sunDirV); PA.tick(simTime); }
    /* Pass B: 높이 안개 적용 + 신의 빛줄기 4장 + 3단 깊이 파티클 + 스플릿 토닝 미세 튜닝 */
    if (PB) { PB.init({ scene: scene, camera: camera, renderer: renderer, sunDir: sunDirV, gfx: gfxPipeline, isMobile: IS_MOBILE }); PB.applyHaze(scene); }
    if (GFX) { GFX.applyMaxAnisotropy(scene, renderer); buildGfxStage(); }
    initVfx();
    for (var ak in artifactRefs) { if (artifactRefs[ak].beacon && vfxTex.glow) { artifactRefs[ak].beacon.material.map = vfxTex.glow; artifactRefs[ak].beacon.material.needsUpdate = true; } }
    bindUI();
    updateZone();
    if (window.innerWidth < 640) { cam.dist = C.camera.mobileDist || 8.8; cam.cur = cam.dist; cam.pitch = 0.22; }
    updateHero(1 / 60, { f: false, b: false, l: false, r: false, run: false });
    updateCamera(1);
    return skyReady.then(function () {
      renderFrame();
      started = true;
      root.classList.add('ready');
      if (ui.load) ui.load.classList.add('done');
      window.__world.ready = true;
      return true;
    });
  }).catch(function (e) {
    console.warn('[world] boot failed', e);
    window.__world.error = String(e);
    started = true;
    if (ui.load) ui.load.classList.add('done');
  });

  /* =====================================================================
     VERIFICATION API (window.__world)
     ===================================================================== */
  window.__world = {
    ready: false, error: null,
    cfg: C,
    gfx: GFX ? {
      on: true,
      pipe: function () { return gfxPipeline; },
      info: function () { return GFX.info(); },
      pipeline: function () { return gfxPipeline ? gfxPipeline.info() : null; },
      tight: function () { return tightShadow ? tightShadow.info() : null; },
      rims: function () { var o = {}; for (var k in gfxRim) if (gfxRim[k]) o[k] = gfxRim[k].info(); return o; },
      contacts: function () { return gfxContacts.length; },
      heroContact: function () { return gfxHeroContact ? { pos: gfxHeroContact.position.toArray(), opacity: gfxHeroContact.material.uniforms.uOpacity.value } : null; },
      islandsBoost: function () { return (GIGA && GIGA.islands ? GIGA.islands : []).filter(function (i) { return !!i.boost; }).map(function (i) { return i.id; }); },
      exposure: function () { return gfxExposure; },
      setExposure: function (v) { gfxExposure = v; renderFrame(); return gfxExposure; }
    } : null,
    state: function () {
      return {
        pos: [+hero.pos.x.toFixed(2), +hero.pos.y.toFixed(2), +hero.pos.z.toFixed(2)], yaw: +hero.yaw.toFixed(3), speed: +hero.speedSm.toFixed(2),
        weights: { idle: +hero.weights.idle.toFixed(4), walk: +hero.weights.walk.toFixed(4), run: +hero.weights.run.toFixed(4) },
        cam: { yaw: +cam.yaw.toFixed(3), pitch: +cam.pitch.toFixed(3), dist: cam.dist, cur: +cam.cur.toFixed(2), pos: camera.position.toArray().map(function (v) { return +v.toFixed(2); }) },
        colliders: colliders.length, artifacts: hitMeshes.length, found: Object.keys(foundSet).length,
        hero: heroInfo, software: IS_SOFTWARE, mobile: IS_MOBILE, dpr: renderer.getPixelRatio(), skyReady: skyInfo.ready,
        gfxMode: !!GFX,
        camLimits: { min: C.camera.minDist, max: C.camera.maxDist, maxPitch: C.camera.maxPitch },
        sun: skyInfo.sun ? { el: +skyInfo.sun.elevation.toFixed(1), az: +skyInfo.sun.azimuth.toFixed(1) } : null
      };
    },
    setHero: function (x, z, yaw) {
      var cw = clampWalk(x, z); x = cw[0]; z = cw[1];
      hero.pos.x = x; hero.pos.z = z; hero.pos.y = terrainH(x, z); hero.speed = 0; hero.speedSm = 0; hero.target = null;
      dirSm.x = 0; dirSm.z = 0; hero.stallT = 0;
      if (yaw !== undefined) hero.yaw = yaw;
      if (hero.root) { hero.root.position.set(hero.pos.x, hero.pos.y, hero.pos.z); hero.root.rotation.y = hero.yaw; }
      updateCamera(0.016); renderFrame(); updateZone();
      return true;
    },
    setOrbit: function (yaw, pitch, dist) {
      camFly = null;
      if (yaw !== undefined) cam.yaw = yaw;
      if (pitch !== undefined) cam.pitch = clamp(pitch, C.camera.minPitch, C.camera.maxPitch);
      if (dist !== undefined) cam.dist = clamp(dist, C.camera.minDist, C.camera.maxDist);
      cam.cur = cam.dist;
      updateCamera(0.016); renderFrame();
      return true;
    },
    flyTo: flyTo,
    zoomBy: function (f) { camFly = null; var v = zoomBy(f); updateCamera(0.016); renderFrame(); return v; },
    overview: function (snap) {
      var o = C.camera.overview;
      if (snap) return window.__world.setOrbit(o.yaw, o.pitch, o.dist);
      return flyTo(o.yaw, o.pitch, o.dist, 1.1);
    },
    renderOnce: function () { updateCamera(0.016); renderFrame(); return true; },
    sim: function (kin, seconds, opts) {
      opts = opts || {};
      var dt = 1 / 60, n = Math.round(seconds / dt);
      stats.minDotMoving = 1; stats.lastDot = 1; stats.dotSamples = 0; stats.weightErrMax = 0; stats.footErrMax = 0; stats.blocked = 0; stats.slid = 0; stats.clamps = 0; stats.maxSpeed = 0; stats.speedSamples = 0;
      var start = hero.pos.clone();
      var pen = 0, movingFrames = 0, idleFrames = 0, minIdleW = 1, dots = [], wsumErr = 0;
      for (var i = 0; i < n; i++) {
        updateHero(dt, kin);
        if (hero.moving) { movingFrames++; if (dots.length < 400) dots.push({ t: +(i * dt).toFixed(2), speed: +hero.speedSm.toFixed(2), dot: +hero.lastDot.toFixed(4) }); }
        else { idleFrames++; minIdleW = Math.min(minIdleW, hero.weights.idle); }
        wsumErr = Math.max(wsumErr, Math.abs(hero.weights.idle + hero.weights.walk + hero.weights.run - 1));
        if (pointInAnyCollider(hero.pos.x, hero.pos.z, H.radius - 0.02)) pen++;
      }
      var end = hero.pos.clone();
      stats.penetration = pen;
      return {
        start: [+start.x.toFixed(2), +start.z.toFixed(2)], end: [+end.x.toFixed(2), +end.z.toFixed(2)],
        dist: +start.distanceTo(end).toFixed(2), movingFrames: movingFrames, idleFrames: idleFrames,
        minDot: +stats.minDotMoving.toFixed(4), dotSamples: stats.dotSamples, blocked: stats.blocked, slid: stats.slid, clamps: stats.clamps,
        penetration: pen, weightSumErrMax: wsumErr, footErrMax: +stats.footErrMax.toFixed(5), maxSpeed: +stats.maxSpeed.toFixed(2),
        minIdleWeight: +minIdleW.toFixed(3)
      };
    },
    collisionAudit: function () {
      var r = H.radius, tested = 0, pen = 0, blockedMoves = 0, slideMoves = 0, clamps = 0, penSamples = [];
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]];
      var step = 0.14;
      for (var x = -24.0; x <= 11.2; x += 0.5) for (var z = -9.6; z <= 11.2; z += 0.5) {
        if (!inWalkable(x, z)) continue;
        if (heroHits(x, z, r)) continue;
        for (var d = 0; d < dirs.length; d++) {
          var res = resolveBody(x, z, dirs[d][0] * step, dirs[d][1] * step, r);
          tested++;
          if (res[2].blocked) blockedMoves++;
          if (res[2].slid) slideMoves++;
          if (res[2].clamped) clamps++;
          var nx = res[0], nz = res[1];
          if (heroHits(nx, nz, r - 0.001)) { pen++; if (penSamples.length < 6) { var pc = heroHits(nx, nz, r - 0.001); penSamples.push([+x.toFixed(2), +z.toFixed(2), d, +nx.toFixed(2), +nz.toFixed(2), pc.label]); } }
        }
      }
      window.__penSamples = penSamples;
      var labels = [];
      for (var i = 0; i < colliders.length; i++) if (labels.indexOf(colliders[i].label) < 0) labels.push(colliders[i].label);
      return { colliders: colliders.length, labels: labels, freeCellMoves: tested, movedBlocked: blockedMoves, slid: slideMoves, boundaryClamps: clamps, penetrationAfterResolve: pen, penSamples: penSamples };
    },
    cameraAudit: function () {
      camFly = null;
      var res = { samples: 0, blocked: 0, minClear: 99, maxPull: 0, minCur: 99 };
      var pts = [[0, 6.4], [0, 2.0], [0, 0], [-3.5, 2.5], [3.5, 4.5], [-6.4, 0], [-10.55, 0], [-13.3, 0], [-15.4, 0], [-16.6, 0], [-18.6, 0.4], [-20.0, -1.5], [0, -6.2], [2.4, -6.2], [5.3, 4.2], [8.0, 0]];
      var yaws = [0, 0.8, 1.57, 2.4, 3.14, 3.9, 4.7, 5.5];
      var save = { pos: hero.pos.clone(), yaw: hero.yaw, camYaw: cam.yaw, camPitch: cam.pitch, camDist: cam.dist };
      for (var i = 0; i < pts.length; i++) for (var j = 0; j < yaws.length; j++) {
        hero.pos.x = pts[i][0]; hero.pos.z = pts[i][1]; hero.pos.y = terrainH(hero.pos.x, hero.pos.z);
        cam.yaw = yaws[j]; cam.pitch = C.camera.pitch; cam.dist = C.camera.dist; cam.cur = cam.dist;
        updateHero(0, { f: false, b: false, l: false, r: false, run: false });
        updateCamera(0.016); updateCamera(0.016);
        res.samples++;
        if (camAuditLast.blocked) res.blocked++;
        var clr = camera.position.y - terrainH(camera.position.x, camera.position.z);
        if (clr < res.minClear) res.minClear = clr;
        if (camAuditLast.want - cam.cur > res.maxPull) res.maxPull = camAuditLast.want - cam.cur;
        if (cam.cur < res.minCur) res.minCur = cam.cur;
      }
      hero.pos.copy(save.pos); hero.yaw = save.yaw; cam.yaw = save.camYaw; cam.pitch = save.camPitch; cam.dist = save.camDist; cam.cur = cam.dist;
      updateHero(0, { f: false, b: false, l: false, r: false, run: false });
      updateCamera(0.016);
      res.minClear = +res.minClear.toFixed(3); res.maxPull = +res.maxPull.toFixed(3); res.minCur = +res.minCur.toFixed(3);
      return res;
    },
    springProbe: function (heroX, heroZ, yaw) {
      hero.pos.x = heroX; hero.pos.z = heroZ; hero.pos.y = terrainH(heroX, heroZ);
      cam.yaw = yaw; cam.pitch = C.camera.pitch; cam.dist = C.camera.dist; cam.cur = cam.dist;
      updateHero(0, { f: false, b: false, l: false, r: false, run: false });
      updateCamera(0.016);
      var before = { want: camAuditLast.want, got: +camAuditLast.got.toFixed(3), pos: camera.position.toArray().map(function (v) { return +v.toFixed(2); }) };
      var cp = Math.cos(cam.pitch);
      var dir = new THREE.Vector3(Math.sin(cam.yaw) * cp, 0, Math.cos(cam.yaw) * cp);
      var bx = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.2, 0.8), proxyMat);
      bx.position.set(heroX + dir.x * 2.4, terrainH(heroX, heroZ) + 1.5, heroZ + dir.z * 2.4);
      proxyGroup.add(bx);
      bx.updateMatrixWorld(true);
      scene.updateMatrixWorld(true);
      updateCamera(0.016);
      var after = { want: camAuditLast.want, got: +camAuditLast.got.toFixed(3), blocked: camAuditLast.blocked, pos: camera.position.toArray().map(function (v) { return +v.toFixed(2); }) };
      proxyGroup.remove(bx);
      cam.cur = cam.dist; updateCamera(0.016);
      return { before: before, after: after, pulled: +(before.got - after.got).toFixed(3) };
    },
    openArtifact: openArtifact, closeDrawer: closeDrawer,
    moveTo: setMoveTarget,
    giga: GIGA ? {
      islands: gigaIslands.length, bridges: gigaBridges.length,
      instCount: function () { return gigaInstCount; }, instMeshes: function () { return gigaInstMeshes; },
      maxSlope: +Math.max.apply(null, gigaBridges.map(function (b) { return b.slope; })).toFixed(3),
      dragon: function () { return gigaDragon ? gigaDragon.position.toArray().map(function (v) { return +v.toFixed(2); }) : null; },
      islandAt: function (x, z) { var i = gigaIslandAt(x, z); return i ? i.id : null; },
      bridgeAt: function (x, z) { var b = gigaBridgeAt(x, z); return b ? b.b.id : null; },
      zone: function (x, z) { return gigaZoneName(x, z); }
    } : null,
    markerState: function () { return { target: hero.target ? [+hero.target.x.toFixed(2), +hero.target.z.toFixed(2)] : null, pop: +markerPop.toFixed(2), visible: !!(moveMarker && moveMarker.group.visible), pos: moveMarker ? moveMarker.group.position.toArray().map(function (v) { return +v.toFixed(2); }) : null }; },
    clickArtifactAt: function (id) {
      var ref = artifactRefs[id]; if (!ref || !ref.hit) return null;
      var v = ref.hit.position.clone().project(camera);
      var r = canvas.getBoundingClientRect();
      return { x: Math.round((v.x * 0.5 + 0.5) * r.width + r.left), y: Math.round((-v.y * 0.5 + 0.5) * r.height + r.top), behind: v.z > 1 };
    },
    ctxLost: function () { return ctxLost; },
    passA: PA ? {
      info: function () { return PA.info(); },
      setTime: function (t) { simTime = t; PA.tick(t); renderFrame(); return simTime; },
      sun: function () { return { dir: sunDirV.toArray().map(function (v) { return +v.toFixed(3); }), el: +(Math.asin(sunDirV.y) * 180 / Math.PI).toFixed(1) }; }
    } : null,
    passB: PB ? {
      info: function () { return PB.info(); },
      setTime: function (t) { simTime = t; if (PA) PA.tick(t); PB.tick(t); renderFrame(); return simTime; },
      sun: function () { return PB.sunInfo(); }
    } : null,
    info: function () { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; },
    sceneStats: function () {
      var meshes = 0, tris = 0;
      scene.traverse(function (o) {
        if (!o.isMesh || !o.visible) return;
        meshes++;
        var g = o.geometry; if (!g) return;
        var t = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
        if (o.isInstancedMesh) t *= o.count;
        tris += t;
      });
      return { meshes: meshes, tris: Math.round(tris) };
    },
    pickScreen: function (px, py) {
      var r = canvas.getBoundingClientRect();
      _ndc.set(((px - r.left) / r.width) * 2 - 1, -(((py - r.top) / r.height) * 2 - 1));
      raycaster.setFromCamera(_ndc, camera);
      var hits = raycaster.intersectObjects(scene.children, true);
      var out = [];
      for (var i = 0; i < hits.length && out.length < 4; i++) {
        var o = hits[i].object;
        if (!o.visible) continue;
        if (!o.isMesh || o.isSprite || o.isPoints || (o.material && o.material.visible === false)) continue;
        out.push({ d: +hits[i].distance.toFixed(2), pt: hits[i].point.toArray().map(function (v) { return +v.toFixed(2); }), geo: o.geometry ? o.geometry.type : '', mat: o.material ? (o.material.name || '') : '', pos: o.parent ? o.parent.position.toArray().map(function (v) { return +v.toFixed(1); }) : [], op: o.position.toArray().map(function (v) { return +v.toFixed(1); }) });
      }
      return out;
    },
    pause: function (v) { paused = !!v; },
    resume: function () { paused = false; },
    stepFrames: function (n, dt) { dt = dt || 1 / 60; for (var i = 0; i < n; i++) update(dt); renderFrame(); return true; },
    /* 검수용 자유 카메라(일시정지 상태에서 아래에서 올려다보기 등) */
    freeCam: function (px, py, pz, tx, ty, tz) {
      paused = true; camFly = null;
      camera.position.set(px, py, pz); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(true);
      renderFrame(); return true;
    },
    portals: portalSystem ? {
      state: function () { return portalSystem.state(); },
      enter: function () { return portalSystem.tryEnter(); },
      click: function (idx) { return portalSystem.clickPortal(idx); },
      anchor: function (id) { return portalSystem.anchorOf(id); },
      screenOf: function (id) {
        var a = portalSystem.anchorOf(id); if (!a) return null;
        var v = new THREE.Vector3(a.x, a.y + 1.2 * a.scale, a.z).project(camera);
        var r = canvas.getBoundingClientRect();
        return { x: Math.round((v.x * 0.5 + 0.5) * r.width + r.left), y: Math.round((-v.y * 0.5 + 0.5) * r.height + r.top), behind: v.z > 1 };
      }
    } : null
  };

  /* =====================================================================
     HOST API — 꾸미기 스튜디오(vendor/w02.editor.js) 전용 엔진 훅
     ===================================================================== */
  window.__world.attachEditor = function (hooks) { EHOOKS = hooks || null; return true; };
  window.__world.host = {
    THREE: THREE, cfg: C, scene: scene, camera: camera, renderer: renderer, canvas: canvas, cam: cam,
    W: W, T: T, BRI: BRI, GAR: GAR,
    terrainH: terrainH, inWalkable: inWalkable, clampWalk: clampWalk,
    obstaclesHit: function (x, z, r) { return !!heroHits(x, z, r); },
    pickGround: function (ev) { var p = pickGround(ev); return p ? { x: p.x, y: p.y, z: p.z } : null; },
    cloneModel: cloneModel,
    material: function (k) { return matOf(k); },
    tileOf: tileOf,
    makeColumn: makeColumn, makePlinth: makePlinth, boxMesh: boxMesh,
    addCollider: addColliderBox, removeCollider: removeCollider, clearDynamicColliders: removeDynamicColliders,
    nudgeHero: nudgeHeroOutOfColliders, heroState: function () { return hero; },
    updateCamera: updateCamera, renderOnce: function () { updateCamera(0.016); renderFrame(); },
    whenReady: function (cb) { boot.then(function () { try { cb(); } catch (e) { console.warn('[host] ready cb', e); } }, function () { try { cb(); } catch (e) {} }); },
    isMobile: IS_MOBILE, isSoftware: IS_SOFTWARE
  };

  bindUI();
  requestAnimationFrame(frame);
  boot.then(function () { return true; });
})();
