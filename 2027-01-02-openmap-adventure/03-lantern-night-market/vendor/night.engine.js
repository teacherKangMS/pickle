/* =====================================================================
   night.engine.js — Track B · 게임형 오픈맵 탐험 엔진 (three.js r159)
   야간 등불 축제 거리 · 03-lantern-night-market · v3.3 (Round 3 확장: 달빛 정원 · 석조 회랑 쉼터)

   - WASD / 방향키 이동 + 바닥 클릭 이동 + 마우스 드래그 궤도 카메라(Wheel zoom)
   - Round 2: 클릭 투 무브 목표 링(지면 링 + 퍼짐 펄스), 도착 감속,
     장애물 옆 측면 슬라이딩 조향, 드래그/클릭 판정 slop 통일(마우스 10px·터치 14px),
     기본 이동 속도 +17% / 달리기 +16%
   - Round 3: 서쪽 달빛 정원(−x) · 동쪽 석조 회랑 쉼터(+x) 구역 확장,
     기록물 5 → 7곳, 미니맵 범위 확대, 0.4m BFS 도달 가능 맵 캐시
   - 7개 기록물(Raycaster) → 슬라이드 드로어 (배경 비차단 · 에셋 출처 미표시)
   - 모든 배경/소품은 로컬 번들 GLB · HDRI(PMREM) · PBR 텍스처 · VFX PNG
   - THREE.Box3 콜라이더 + 축 분리 슬라이딩 충돌(관통 0)
   - 카메라 heroFocus→desiredCameraPos 스프링암 Raycaster(0.4m 앞 당김,
     camera.y >= terrainH + 0.85)
   - 이동 방향 = 모델 정면(+Z) 정렬(dot > 0.85, 뒤로 걷기 0)
   - 실제 이동 속도 기반 Idle↔Walk↔Run 정규화 가중치 (sum === 1.0)
   - 기본 도형 배경 금지 · 가짜 캔버스 점/과한 갓레이 콘 금지
   ===================================================================== */
(function () {
  'use strict';
  var C = window.WORLD_CONFIG;
  var doc = document, root = doc.documentElement;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var damp = function (cur, target, lambda, dt) { return cur + (target - cur) * (1 - Math.exp(-lambda * dt)); };
  var V3 = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  var angDiff = function (a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  var qs = function (s) { return doc.querySelector(s); };

  /* ---------- public API object ---------- */
  var W03 = window.__w03 = { ready: false, error: null };

  /* ---------- WebGL probe ---------- */
  function webglOK() {
    try {
      var cv = doc.createElement('canvas');
      var gl = cv.getContext('webgl2') || cv.getContext('webgl');
      if (!gl) return false;
      var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
      return true;
    } catch (e) { return false; }
  }
  if (!webglOK()) { root.classList.add('no3d'); W03.error = 'no-webgl'; return; }

  var canvas = doc.getElementById('stage');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch (e) { root.classList.add('no3d'); W03.error = 'renderer-failed'; return; }

  var IS_SOFTWARE = false;
  try {
    var _gl = renderer.getContext();
    var _dbg = _gl.getExtension('WEBGL_debug_renderer_info');
    if (_dbg) { var _rn = String(_gl.getParameter(_dbg.UNMASKED_RENDERER_WEBGL) || ''); IS_SOFTWARE = /swiftshader|llvmpipe|software/i.test(_rn); }
  } catch (e) {}

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, C.dprMax || 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = C.exposure || 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (!IS_SOFTWARE) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  var MAX_ANISO = 8;
  try { MAX_ANISO = renderer.capabilities.getMaxAnisotropy() || 8; } catch (e) {}
  function tuneMat(m) {
    if (!m) return;
    var keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
    for (var i = 0; i < keys.length; i++) {
      var t = m[keys[i]];
      if (t && t.isTexture) {
        t.anisotropy = MAX_ANISO;
        if (keys[i] === 'map' || keys[i] === 'emissiveMap') { if (t.colorSpace !== THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; }
        else if (t.colorSpace !== THREE.NoColorSpace) t.colorSpace = THREE.NoColorSpace;
        t.needsUpdate = true;
      }
    }
  }

  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); console.warn('[w03] webgl context lost'); }, false);

  /* ---------- scene / camera ---------- */
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060a18);
  if (C.fog) scene.fog = new THREE.FogExp2(C.fog.color, C.fog.density);
  var camera = new THREE.PerspectiveCamera(C.fov || 46, window.innerWidth / window.innerHeight, C.near || 0.08, C.far || 260);
  function applyFov() { camera.fov = (window.innerWidth < window.innerHeight ? 58 : (C.fov || 46)); camera.updateProjectionMatrix(); }
  applyFov();

  /* ---------- post pass: ACES + grade + IGN dither (r159 core has no EffectComposer) ---------- */
  var post = null;
  (function initPost() {
    if (!C.post || !renderer.capabilities.isWebGL2) return;
    try {
      var rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false });
      try { rt.samples = IS_SOFTWARE ? 0 : 2; } catch (e) {}
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: rt.texture }, uExposure: { value: C.exposure || 1.0 },
          uDither: { value: C.post.dither === undefined ? 1.4 : C.post.dither },
          uContrast: { value: C.post.contrast === undefined ? 1.04 : C.post.contrast },
          uSaturation: { value: C.post.saturation === undefined ? 1.06 : C.post.saturation },
          uLift: { value: new THREE.Vector3().fromArray(C.post.lift || [0, 0, 0]) },
          uGain: { value: new THREE.Vector3().fromArray(C.post.gain || [1, 1, 1]) },
          uVignette: { value: C.post.vignette === undefined ? 0.16 : C.post.vignette },
          uRes: { value: new THREE.Vector2(2, 2) }
        },
        vertexShader: ['varying vec2 vUv;', 'void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'].join('\n'),
        fragmentShader: [
          'uniform sampler2D tDiffuse;',
          'uniform float uExposure, uDither, uContrast, uSaturation, uVignette;',
          'uniform vec3 uLift, uGain;',
          'uniform vec2 uRes;',
          'varying vec2 vUv;',
          'vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }',
          'vec3 ACESFilmic(vec3 color){',
          '  const mat3 ACESInputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));',
          '  const mat3 ACESOutputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));',
          '  color *= uExposure / 0.6;',
          '  color = ACESInputMat * color;',
          '  color = RRTAndODTFit(color);',
          '  color = ACESOutputMat * color;',
          '  return clamp(color, 0.0, 1.0);',
          '}',
          'vec3 linToSRGB(vec3 c){ return mix(pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, step(c, vec3(0.0031308))); }',
          'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }',
          'void main(){',
          '  vec3 col = texture2D(tDiffuse, vUv).rgb;',
          '  col = ACESFilmic(col);',
          '  col = linToSRGB(col);',
          '  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));',
          '  col = mix(vec3(l), col, uSaturation);',
          '  col = (col - 0.5) * uContrast + 0.5;',
          '  col = col * uGain + uLift;',
          '  vec2 q = vUv - 0.5;',
          '  float vig = 1.0 - dot(q, q) * uVignette * 2.6;',
          '  col *= clamp(vig, 0.0, 1.0);',
          '  float n = ign(gl_FragCoord.xy) + ign(gl_FragCoord.xy + vec2(17.0, 31.0)) - 1.0;',
          '  col += n * (uDither / 255.0);',
          '  col = clamp(col, 0.0, 254.0 / 255.0);',
          '  gl_FragColor = vec4(col, 1.0);',
          '}'
        ].join('\n'),
        depthTest: false, depthWrite: false, toneMapped: false
      });
      var qScene = new THREE.Scene();
      var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      quad.frustumCulled = false; qScene.add(quad);
      post = { rt: rt, mat: mat, scene: qScene, cam: new THREE.Camera() };
      sizePost();
    } catch (e) { console.warn('[w03] post disabled', e); post = null; }
  })();
  function sizePost() {
    if (!post) return;
    var s = renderer.getDrawingBufferSize(new THREE.Vector2());
    post.rt.setSize(s.x, s.y); post.mat.uniforms.uRes.value.set(s.x, s.y);
  }
  function renderFrame() {
    if (post) {
      renderer.setRenderTarget(post.rt); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.render(post.scene, post.cam);
    } else renderer.render(scene, camera);
  }

  /* =====================================================================
     SKY — real night HDRI → half-float equirect rotation → PMREMGenerator IBL
     ===================================================================== */
  var skyReady = new Promise(function (res) {
    if (!THREE.RGBELoader) { res(false); return; }
    var ld = new THREE.RGBELoader();
    ld.load(C.sky.url, function (tex) {
      try {
        var img = tex.image, W = img.width, H = img.height, old = img.data;
        var sx = C.sky.shiftX || 0, sy = C.sky.shiftY || 0; // rows/cols shift in the source equirect
        if ((sx || sy) && old && old.length === W * H * 4) {
          /* half-float helpers: the raw night HDRI has a very wide moon halo (values up to 42240 in the
             single moon texel). A smooth saturating roll-off above 0.34 compresses the whole moon bloom
             (peak texel + 30 px halo) to a uniform soft ceiling (CAP 0.66) so the HDRI can never render
             a blocky bright square; the crisp round moon disc is drawn by the procedural moon shader. */
          var h2f = function (h) { var sg = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff; if (e === 0) return sg * 6.103515625e-5 * (f / 1024); if (e === 31) return f ? NaN : sg * Infinity; return sg * Math.pow(2, e - 15) * (1 + f / 1024); };
          var f2h = function (v) { if (v < 0) return f2h(-v) | 0x8000; if (v > 65504) return 0x7bff; if (v < 6.103515625e-5) return Math.round(v * 16777216); var e = Math.floor(Math.log2(v)); if (e < -14) return Math.round(v * 16777216); var m = v / Math.pow(2, e) - 1; return ((e + 15) << 10) | Math.round(m * 1024); };
          var TH = 0.34, CAP = 0.66, KS = 0.75, GR = 0.72, GG = 0.80, GB = 1.12;
          var nu = new Uint16Array(W * H * 4);
          for (var y = 0; y < H; y++) {
            var ys = y - sy; // feature moves down when sy>0
            var srcY = (ys >= 0 && ys < H) ? ys : (ys >= H ? H - 1 : 0);
            var srcRow = srcY * W * 4, dstRow = y * W * 4;
            for (var x = 0; x < W; x++) {
              var xs = x + sx; // new[x] = old[x + sx]
              xs = ((xs % W) + W) % W;
              var s = srcRow + xs * 4, d = dstRow + x * 4;
              var r = h2f(old[s]), g = h2f(old[s + 1]), b = h2f(old[s + 2]), mx = Math.max(r, g, b);
              if (mx > TH) { var sc = (TH + (CAP - TH) * (1 - Math.exp(-(mx - TH) / KS))) / mx; r *= sc; g *= sc; b *= sc; }
              else if (mx < 0.30) { r *= 0.62; g *= 0.62; b *= 0.62; } /* darken the horizon haze so the night stays deep indigo */
              /* night grade: push the sky toward deep indigo (cool gain), keep stars/moon hot */
              nu[d] = f2h(r * GR); nu[d + 1] = f2h(g * GG); nu[d + 2] = f2h(b * GB); nu[d + 3] = old[s + 3];
            }
          }
          var nt = new THREE.DataTexture(nu, W, H, img.format || THREE.RGBAFormat, img.type || THREE.HalfFloatType);
          nt.mapping = THREE.EquirectangularReflectionMapping;
          nt.colorSpace = tex.colorSpace || THREE.LinearSRGBColorSpace;
          nt.minFilter = THREE.LinearFilter; nt.magFilter = THREE.LinearFilter;
          nt.flipY = true;
          nt.needsUpdate = true;
          tex.dispose(); tex = nt;
        }
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
        tuneMatTexSky(tex);
        scene.background = tex;
        scene.backgroundIntensity = C.sky.backgroundIntensity === undefined ? 1 : C.sky.backgroundIntensity;
        try {
          var pm = new THREE.PMREMGenerator(renderer);
          pm.compileEquirectangularShader();
          var rt = pm.fromEquirectangular(tex);
          rt.texture.name = 'PMREM_w03';
          scene.environment = rt.texture;
          pm.dispose();
        } catch (e) { console.warn('[w03] pmrem failed', e); }
        W03.sky = { ok: true, rotated: !!(sx || sy) };
      } catch (e) { console.warn('[w03] sky grade failed', e); }
      res(true);
    }, undefined, function () { console.warn('[w03] sky load failed'); res(false); });
  });
  function tuneMatTexSky(t) { try { t.needsUpdate = true; } catch (e) {} }

  /* =====================================================================
     TERRAIN — wet cobblestone street + raised monastery-stone plaza disc
     ===================================================================== */
  var groundReady = (function () {
    var G = C.ground, P = C.plazaFloor, Tn = C.terrain;
    var geo = new THREE.PlaneGeometry(G.size[0], G.size[1], 1, 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(G.center[0], 0, G.center[1]);
    var mat = new THREE.MeshStandardMaterial({ color: G.tint || 0xffffff, roughness: G.roughness, metalness: G.metalness || 0, envMapIntensity: G.envIntensity });
    if (G.wet) enhanceWetFloor(mat, G.wet);
    var mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.name = 'cobble-street'; scene.add(mesh);

    /* plaza dais disc (radial geo, vertex height = terrainH) */
    var rings = 14, segs = 72, rMax = Tn.rOut + 2.4;
    var pgeo = new THREE.CircleGeometry(rMax, segs, 0, Math.PI * 2);
    pgeo.rotateX(-Math.PI / 2);
    var pp = pgeo.attributes.position, uv = pgeo.attributes.uv;
    for (var i = 0; i < pp.count; i++) {
      var x = pp.getX(i) + Tn.cx, z = pp.getZ(i) + Tn.cz;
      var y = C.terrainH(x, z) + 0.006;
      pp.setY(i, y);
      pp.setX(i, x); pp.setZ(i, z);
    }
    pgeo.computeVertexNormals();
    /* world-space planar UVs so the slab pattern keeps a constant texel density */
    var puv = new Float32Array(pp.count * 2);
    for (var u = 0; u < pp.count; u++) { puv[u * 2] = pp.getX(u) / P.tile; puv[u * 2 + 1] = pp.getZ(u) / P.tile; }
    pgeo.setAttribute('uv', new THREE.BufferAttribute(puv, 2));
    var pmat = new THREE.MeshStandardMaterial({ color: P.tint || 0xffffff, roughness: P.roughness, metalness: P.metalness || 0, envMapIntensity: P.envIntensity });
    if (P.wet) enhanceWetFloor(pmat, P.wet);
    var pmesh = new THREE.Mesh(pgeo, pmat); pmesh.receiveShadow = true; pmesh.name = 'plaza-disc'; scene.add(pmesh);

    var tl = new THREE.TextureLoader();
    function loadTex(url, srgb, rx, ry) {
      return new Promise(function (res) {
        tl.load(url, function (t) {
          t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
          t.anisotropy = MAX_ANISO; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; res(t);
        }, undefined, function () { res(null); });
      });
    }
    return Promise.all([
      loadTex(G.map, true, G.repeat[0], G.repeat[1]), loadTex(G.normalMap, false, G.repeat[0], G.repeat[1]), loadTex(G.roughnessMap, false, G.repeat[0], G.repeat[1]),
      loadTex(P.map, true, 1, 1), loadTex(P.normalMap, false, 1, 1), loadTex(P.roughnessMap, false, 1, 1)
    ]).then(function (t) {
      if (t[0]) mat.map = t[0];
      if (t[1]) { mat.normalMap = t[1]; mat.normalScale = new THREE.Vector2(G.normalScale, G.normalScale); }
      if (t[2]) mat.roughnessMap = t[2];
      mat.needsUpdate = true;
      if (t[3]) pmat.map = t[3];
      if (t[4]) { pmat.normalMap = t[4]; pmat.normalScale = new THREE.Vector2(P.normalScale, P.normalScale); }
      if (t[5]) pmat.roughnessMap = t[5];
      pmat.needsUpdate = true;
    });
  })();

  /* =====================================================================
     REAL PBR STONE + LEADED STAINED GLASS (Round-1 real-PBR upgrade)
     - Stone kit meshes carry vertex colours only (no UVs) -> the wall
       material samples bundled stone PBR sets (diff/nor/ARM/disp) with a
       world-space triplanar projection (planar per dominant axis, 4 taps).
     - Varnish window panes now carry baked per-window UVs -> procedural
       leaded stained glass (map + emissive + roughness) instead of a flat
       orange emissive fill.
     ===================================================================== */
  var stoneTex = {}, glassTex = {}, glassMats = [];
  var stoneTexReady = (function () {
    var tl = new THREE.TextureLoader();
    var base = 'vendor/textures/';
    function load(url, srgb) {
      return new Promise(function (res) {
        tl.load(url, function (t) {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = MAX_ANISO;
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.needsUpdate = true;
          res(t);
        }, undefined, function () { console.warn('[w03] texture missing', url); res(null); });
      });
    }
    var jobs = [];
    ['ashlar', 'roughstone', 'slate'].forEach(function (k) {
      jobs.push(Promise.all([
        load(base + k + '_diff.jpg', true), load(base + k + '_nor.jpg', false),
        load(base + k + '_arm.jpg', false), load(base + k + '_disp.jpg', false)
      ]).then(function (t) { stoneTex[k] = { map: t[0], nor: t[1], arm: t[2], disp: t[3] }; }));
    });
    jobs.push(Promise.all([
      load(base + 'glass_lancet_map.jpg', true), load(base + 'glass_lancet_emit.jpg', true), load(base + 'glass_lancet_rough.jpg', false),
      load(base + 'glass_rose_map.jpg', true), load(base + 'glass_rose_emit.jpg', true), load(base + 'glass_rose_rough.jpg', false)
    ]).then(function (t) {
      glassTex.lancet = { map: t[0], emit: t[1], rough: t[2] };
      glassTex.rose = { map: t[3], emit: t[4], rough: t[5] };
    }));
    return Promise.all(jobs).then(function () { return true; });
  })();

  function makeGlassMaterial(g) {
    var gt = glassTex[g.glassSet === 'rose' ? 'rose' : 'lancet'];
    if (!gt || !gt.map) {
      return new THREE.MeshStandardMaterial({ color: g.glassColor, emissive: g.glassEmissive, emissiveIntensity: g.glassIntensity, roughness: 0.35, metalness: 0.0, envMapIntensity: 0.5 });
    }
    var base = g.glassIntensity === undefined ? 1.30 : g.glassIntensity;
    var seed = glassMats.length * 1.91;
    var mm = new THREE.MeshStandardMaterial({
      map: gt.map, emissiveMap: gt.emit, emissive: new THREE.Color(0xffffff), emissiveIntensity: base,
      roughness: 1.0, roughnessMap: gt.rough, metalness: 0.0, envMapIntensity: 0.85,
      color: new THREE.Color(g.glassTint === undefined ? 0xffffff : g.glassTint)
    });
    mm.name = 'glass';
    glassMats.push({ m: mm, base: base, seed: seed });
    return mm;
  }

  function makeStoneMaterial(g, set, opt) {
    opt = opt || {};
    var color = opt.color !== undefined ? opt.color : (g.stoneColor === undefined ? 0xffffff : g.stoneColor);
    var envI = opt.envIntensity !== undefined ? opt.envIntensity : (g.envIntensity === undefined ? 0.5 : g.envIntensity);
    var mm = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 1.0, metalness: 0.0, vertexColors: false, envMapIntensity: envI });
    if (!set || !set.map) { mm.roughness = 0.86; mm.vertexColors = true; return mm; }
    var sc = opt.triScale !== undefined ? opt.triScale : (g.triScale === undefined ? 0.40 : g.triScale);
    var ns = opt.norStrength !== undefined ? opt.norStrength : (g.norStrength === undefined ? 1.0 : g.norStrength);
    var rmin = opt.roughMin !== undefined ? opt.roughMin : (g.roughMin === undefined ? 0.58 : g.roughMin);
    var rmax = opt.roughMax !== undefined ? opt.roughMax : (g.roughMax === undefined ? 0.97 : g.roughMax);
    var sat = opt.sat !== undefined ? opt.sat : (g.stoneSat === undefined ? 0.62 : g.stoneSat);
    var vc = opt.vcGain !== undefined ? opt.vcGain : (g.vcGain === undefined ? 1.55 : g.vcGain);
    var u = {
      uTriMap: { value: set.map }, uTriNor: { value: set.nor }, uTriArm: { value: set.arm }, uTriDisp: { value: set.disp },
      uTriScale: { value: sc }, uTriNorStrength: { value: ns }, uTriRoughMin: { value: rmin }, uTriRoughMax: { value: rmax },
      uTriSat: { value: sat }, uTriVcGain: { value: vc }
    };
    mm.onBeforeCompile = function (shader) {
      for (var k in u) shader.uniforms[k] = u[k];
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTriP;\nvarying vec3 vTriN;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvTriP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvTriN = normalize( mat3( modelMatrix ) * objectNormal );');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', [
          '#include <common>',
          'varying vec3 vTriP; varying vec3 vTriN;',
          'uniform sampler2D uTriMap, uTriNor, uTriArm, uTriDisp;',
          'uniform float uTriScale, uTriNorStrength, uTriRoughMin, uTriRoughMax, uTriSat, uTriVcGain;'
        ].join('\n'))
        .replace('#include <map_fragment>', [
          'vec3 w03triP = vTriP * uTriScale;',
          'vec3 w03triN = normalize( vTriN );',
          'vec3 w03an = abs( w03triN );',
          'float w03proj = 0.0;',
          'vec3 w03alb; vec3 w03arm; vec3 w03tn; float w03disp;',
          'if ( w03an.y > w03an.x && w03an.y > w03an.z ) {',
          '  w03alb = texture2D( uTriMap, w03triP.xz ).rgb; w03arm = texture2D( uTriArm, w03triP.xz ).rgb; w03tn = texture2D( uTriNor, w03triP.xz ).xyz * 2.0 - 1.0; w03disp = texture2D( uTriDisp, w03triP.xz ).r; w03proj = 1.0;',
          '} else if ( w03an.x > w03an.z ) {',
          '  w03alb = texture2D( uTriMap, w03triP.zy ).rgb; w03arm = texture2D( uTriArm, w03triP.zy ).rgb; w03tn = texture2D( uTriNor, w03triP.zy ).xyz * 2.0 - 1.0; w03disp = texture2D( uTriDisp, w03triP.zy ).r; w03proj = 2.0;',
          '} else {',
          '  w03alb = texture2D( uTriMap, w03triP.xy ).rgb; w03arm = texture2D( uTriArm, w03triP.xy ).rgb; w03tn = texture2D( uTriNor, w03triP.xy ).xyz * 2.0 - 1.0; w03disp = texture2D( uTriDisp, w03triP.xy ).r; w03proj = 3.0;',
          '}',
          'float w03lum = dot( w03alb, vec3( 0.2126, 0.7152, 0.0722 ) );',
          'w03alb = mix( vec3( w03lum ), w03alb, uTriSat );',
          'diffuseColor.rgb *= w03alb * mix( 0.80, 1.0, w03disp ) * mix( 0.72, 1.0, w03arm.r );'
        ].join('\n'))
        .replace('#include <color_fragment>', [
          '#ifdef USE_COLOR',
          '  float w03vL = dot( vColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );',
          '  diffuseColor.rgb *= mix( vec3( w03vL ), vColor.rgb, 0.16 ) * uTriVcGain;',
          '#endif'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( uTriRoughMin, uTriRoughMax, w03arm.g );')
        .replace('#include <normal_fragment_maps>', [
          '#include <normal_fragment_maps>',
          '{',
          '  vec3 w03wn;',
          '  if ( w03proj > 2.5 ) { w03wn = vec3( w03tn.x, w03tn.y, w03tn.z * sign( w03triN.z ) ); }',
          '  else if ( w03proj > 1.5 ) { w03wn = vec3( w03tn.z * sign( w03triN.x ), w03tn.y, w03tn.x ); }',
          '  else { w03wn = vec3( w03tn.x, w03tn.z * sign( w03triN.y ), w03tn.y ); }',
          '  w03wn = normalize( w03wn );',
          '  normal = normalize( normal + ( viewMatrix * vec4( ( w03wn - w03triN ) * uTriNorStrength, 0.0 ) ).xyz );',
          '}'
        ].join('\n'));
    };
    mm.customProgramCacheKey = function () { return 'w03tri'; };
    mm.vertexColors = true;
    return mm;
  }

  /* wet-street contrast: low-frequency puddle field modulates roughness + albedo */
  function enhanceWetFloor(mat, opts) {
    var u = {
      uWetPow: { value: opts.pow }, uWetMul: { value: opts.mul }, uWetPuddle: { value: opts.puddle }, uWetScale: { value: opts.scale || 0.09 }
    };
    mat.onBeforeCompile = function (shader) {
      for (var k in u) shader.uniforms[k] = u[k];
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWetP;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWetP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', [
          '#include <common>',
          'varying vec3 vWetP;',
          'uniform float uWetPow, uWetMul, uWetPuddle, uWetScale;',
          'float w03h21( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }',
          'float w03n2( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( w03h21( i ), w03h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( w03h21( i + vec2( 0.0, 1.0 ) ), w03h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }',
          'float w03pud( vec2 p ){ return smoothstep( 0.42, 0.72, w03n2( p ) * 0.68 + w03n2( p * 2.7 + 11.0 ) * 0.32 ); }'
        ].join('\n'))
        .replace('#include <map_fragment>', [
          '#include <map_fragment>',
          'float w03wet = w03pud( vWetP.xz * uWetScale ) * uWetPuddle;',
          'diffuseColor.rgb *= mix( 1.0, 0.62, w03wet );'
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', [
          '#include <roughnessmap_fragment>',
          'roughnessFactor = clamp( pow( roughnessFactor, uWetPow ) * uWetMul, 0.035, 1.0 );',
          'roughnessFactor *= mix( 1.0, 0.34, w03wet );'
        ].join('\n'));
    };
    mat.customProgramCacheKey = function () { return 'w03wet'; };
    mat.needsUpdate = true;
    return mat;
  }

  /* =====================================================================
     SCATTER — bundled GLBs, restyle, clones, Box3 colliders
     ===================================================================== */
  var scatterRoot = new THREE.Group(); scatterRoot.name = 'scenery'; scene.add(scatterRoot);
  var collisionRoot = new THREE.Group(); collisionRoot.name = 'colliders'; scene.add(collisionRoot);
  var unitBox = new THREE.BoxGeometry(1, 1, 1);
  var colliderMat = new THREE.MeshBasicMaterial({ visible: false });
  var colliders = [];       // {minX..maxZ, kind, label}
  var colliderMeshes = [];  // invisible box proxies for the camera spring-arm Raycaster
  var scatterPlaced = 0;

  function pushBox(box, kind, label) {
    var c = { minX: box.min.x, minY: box.min.y, minZ: box.min.z, maxX: box.max.x, maxY: box.max.y, maxZ: box.max.z, kind: kind, label: label };
    colliders.push(c);
    var sx = Math.max(0.03, c.maxX - c.minX), sy = Math.max(0.03, c.maxY - c.minY), sz = Math.max(0.03, c.maxZ - c.minZ);
    var m = new THREE.Mesh(unitBox, colliderMat);
    m.position.set((c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, (c.minZ + c.maxZ) / 2);
    m.scale.set(sx, sy, sz); m.visible = false; m.matrixAutoUpdate = false;
    m.updateMatrix(); m.updateMatrixWorld(true);
    m.userData.collider = c;
    collisionRoot.add(m); colliderMeshes.push(m);
    return c;
  }
  function addCarvedCollider(box, spec, ry, label) {
    var min = box.min, max = box.max, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2, h = max.y - min.y;
    var spanZ = Math.abs(Math.sin(ry)) > 0.7;
    if (!spanZ) {
      var hw = (max.x - min.x) * spec.halfW, topY = min.y + h * spec.top;
      pushBox(new THREE.Box3(V3(min.x, min.y, min.z), V3(cx - hw, max.y, max.z)), 'arch-leg', label);
      pushBox(new THREE.Box3(V3(cx + hw, min.y, min.z), V3(max.x, max.y, max.z)), 'arch-leg', label);
      pushBox(new THREE.Box3(V3(cx - hw, topY, min.z), V3(cx + hw, max.y, max.z)), 'arch-lintel', label);
    } else {
      var hwz = (max.z - min.z) * spec.halfW, topYz = min.y + h * spec.top;
      pushBox(new THREE.Box3(V3(min.x, min.y, min.z), V3(max.x, max.y, cz - hwz)), 'arch-leg', label);
      pushBox(new THREE.Box3(V3(min.x, min.y, cz + hwz), V3(max.x, max.y, max.z)), 'arch-leg', label);
      pushBox(new THREE.Box3(V3(min.x, topYz, cz - hwz), V3(max.x, max.y, cz + hwz)), 'arch-lintel', label);
    }
  }

  function restyleMesh(mesh, mat, g) {
    if (!mat) return mat;
    var nm = (mat.name || '') + ' ' + (mesh.name || '');
    if (g.kind === 'stone') {
      var mm;
      if (/Pane|Varnish/i.test(nm)) {
        mm = makeGlassMaterial(g);
      } else if (/Slate/i.test(nm)) {
        mm = makeStoneMaterial(g, stoneTex.slate, {
          triScale: g.slateScale === undefined ? 0.85 : g.slateScale,
          color: g.slateColor === undefined ? 0x7b86b4 : g.slateColor,
          norStrength: 0.8, roughMin: 0.52, roughMax: 0.95, envIntensity: 0.6, sat: 0.85, vcGain: 1.25
        });
      } else if (/Ivy/i.test(nm)) {
        mm = new THREE.MeshStandardMaterial({ color: g.ivyTint, roughness: 0.88, metalness: 0.0, vertexColors: !!mat.vertexColors, envMapIntensity: 0.42 });
      } else if (/^(Door|door)/.test(mesh.name || '')) {
        mm = new THREE.MeshStandardMaterial({ color: 0x6a5440, roughness: 0.84, metalness: 0.0, vertexColors: !!mat.vertexColors, envMapIntensity: 0.35 });
      } else {
        mm = makeStoneMaterial(g, stoneTex[g.stoneSet || 'ashlar']);
      }
      mm.name = mat.name || '';
      return mm;
    }
    /* textured glTF asset: tune in place (source material shared with clones) */
    if (mat.userData && mat.userData.__w03styled) return mat;
    if (mat.userData) mat.userData.__w03styled = true;
    mat.color = new THREE.Color(g.tint === undefined ? 0xffffff : g.tint);
    if (g.rough !== undefined) mat.roughness = (mat.roughness === undefined ? 1 : mat.roughness) * g.rough;
    if (g.metalness !== undefined) mat.metalness = g.metalness;
    mat.envMapIntensity = g.env === undefined ? 0.6 : g.env;
    if (g.emissive !== undefined && /glass|flame|bulb|lamp/i.test(nm)) {
      mat.emissive = new THREE.Color(g.emissive);
      mat.emissiveIntensity = g.emissiveIntensity || 1.6;
      mat.roughness = 0.35; mat.metalness = 0.0; mat.transparent = true; mat.opacity = 0.95;
    }
    tuneMat(mat);
    return mat;
  }

  function loadGLTF(url) {
    return new Promise(function (res, rej) {
      var ld = new THREE.GLTFLoader();
      ld.load(url, res, undefined, function (e) { rej(e || new Error('gltf load failed: ' + url)); });
    });
  }

  function placeGroup(g, src) {
    src.updateMatrixWorld(true);
    var styled = new Set();
    src.traverse(function (o) {
      if (!o.isMesh) return;
      var m = o.material;
      if (g.kind === 'stone') { o.material = restyleMesh(o, m, g); }
      else if (!styled.has(m)) { restyleMesh(o, m, g); styled.add(m); }
      o.castShadow = !!g.cast; o.receiveShadow = true;
      o.frustumCulled = true;
    });
    var bb = new THREE.Box3().setFromObject(src);
    if (bb.isEmpty()) return;
    var c = bb.getCenter(V3(0, 0, 0)), size = bb.getSize(V3(0, 0, 0));
    g.instances.forEach(function (it) {
      var wrap = new THREE.Group();
      var inner = src.clone(true);
      inner.position.set(-c.x, -bb.min.y, -c.z);
      wrap.add(inner);
      var s = it.s === undefined ? 1 : it.s;
      var sy = Array.isArray(s) ? s[1] : s;
      if (Array.isArray(s)) wrap.scale.set(s[0], s[1], s[2]); else wrap.scale.setScalar(s);
      wrap.rotation.order = 'YXZ';
      wrap.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      var gy = C.terrainH(it.x || 0, it.z || 0);
      var baseY = gy + (it.y || 0);
      if (it.hang) baseY -= size.y * sy; // top of the model at the rope point (it.y)
      wrap.position.set(it.x || 0, baseY, it.z || 0);
      wrap.name = 'sc|' + (g.url || '') + '|' + scatterPlaced;
      wrap.updateMatrixWorld(true);
      scatterRoot.add(wrap);
      scatterPlaced++;
      if (!it.noCol) {
        var box = new THREE.Box3().setFromObject(wrap);
        if (!box.isEmpty()) {
          if (g.carve) addCarvedCollider(box, g.carve, it.ry || 0, g.url); else pushBox(box, g.kind, g.url);
        }
      }
    });
  }

  var scatterReady = stoneTexReady.then(function () {
    var list = C.scatter || [];
    var cache = {};
    return Promise.all(list.map(function (g) {
      var p = cache[g.url] || (cache[g.url] = loadGLTF(g.url));
      return p.then(function (gltf) { placeGroup(g, gltf.scene); });
    }));
  }).then(function () { return true; });

  /* ---------- bunting ropes for lantern strings + chandelier suspension cables ---------- */
  (function buildRopes() {
    var mat = new THREE.LineBasicMaterial({ color: 0x1b1512, transparent: true, opacity: 0.95 });
    (C.strings || []).forEach(function (st) {
      var pts = [];
      for (var i = 0; i <= 24; i++) {
        var x = -st.half + (2 * st.half) * i / 24;
        var y = st.yEdge - st.sag * (1 - Math.pow(x / st.half, 2));
        pts.push(V3(x, y, st.z));
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
    });
    /* chandelier cables: from the chandelier top to the north gate and both plaza arches */
    var top = V3(0, 6.55, -16);
    [[0, 8.4, -28.9], [-13.4, 7.3, -15.4], [13.4, 7.3, -15.4]].forEach(function (a) {
      var p = V3(a[0], a[1], a[2]);
      var pts = [];
      for (var k = 0; k <= 12; k++) { var t = k / 12; var q = top.clone().lerp(p, t); q.y -= Math.sin(t * Math.PI) * 0.35; pts.push(q); }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
    });
  })();

  /* =====================================================================
     LIGHTS + GLOW SPRITES
     ===================================================================== */
  var hemi = new THREE.HemisphereLight(0x35529e, 0x18130f, 0.62); scene.add(hemi);
  var moonLight = new THREE.DirectionalLight(0xb0c7ff, 1.26); scene.add(moonLight); scene.add(moonLight.target);
  var moonDir = V3(C.sky.moonDir[0], C.sky.moonDir[1], C.sky.moonDir[2]).normalize();
  moonLight.target.position.set(0, 1, -8);
  if (!IS_SOFTWARE) {
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(2048, 2048);
    moonLight.shadow.camera.near = 4; moonLight.shadow.camera.far = 90;
    moonLight.shadow.camera.left = -16; moonLight.shadow.camera.right = 16; moonLight.shadow.camera.top = 16; moonLight.shadow.camera.bottom = -16;
    moonLight.shadow.bias = -0.0007; moonLight.shadow.normalBias = 0.03; moonLight.shadow.radius = 2.2;
  }
  /* warm bounce fill from the lantern street toward the camera side */
  var warmFill = new THREE.DirectionalLight(0xffae74, 0.27); warmFill.position.set(4, 6, 18); warmFill.target.position.set(0, 1, -4); scene.add(warmFill); scene.add(warmFill.target);

  var pointLights = [];
  (C.pointLights || []).forEach(function (pl) {
    var l = new THREE.PointLight(pl.color, pl.intensity, pl.dist, pl.decay);
    l.position.set(pl.pos[0], pl.pos[1], pl.pos[2]);
    var c0 = new THREE.Color(pl.color), ch = c0.clone().lerp(new THREE.Color(0xffd9a0), 0.55);
    l.userData = { base: pl.intensity, flicker: pl.flicker || 0, seed: pointLights.length * 1.73, key: pl.key, col: c0, hot: ch };
    scene.add(l); pointLights.push(l);
  });

  var vfxTex = {};
  var vfxReady = (function () {
    var files = (C.vfx && C.vfx.files) || {};
    var tl = new THREE.TextureLoader();
    var keys = Object.keys(files);
    return Promise.all(keys.map(function (k) {
      return new Promise(function (res) {
        tl.load(C.vfx.base + files[k], function (t) {
          t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, MAX_ANISO); t.needsUpdate = true;
          vfxTex[k] = t; res(true);
        }, undefined, function () { console.warn('[w03] vfx texture missing:', k); res(false); });
      });
    })).then(function () { return true; });
  })();

  var glows = [];
  function buildGlows() {
    var gmat0 = { map: vfxTex.glow || null, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
    (C.glows || []).forEach(function (g, i) {
      var m = new THREE.SpriteMaterial({ map: vfxTex.glow || null, color: g.color, transparent: true, opacity: g.opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      var s = new THREE.Sprite(m);
      s.position.set(g.pos[0], g.pos[1], g.pos[2]); s.scale.setScalar(g.scale);
      s.userData = { baseScale: g.scale, baseOp: g.opacity, seed: i * 1.37, key: g.key };
      s.renderOrder = 6;
      scene.add(s); glows.push(s);
    });
  }

  /* =====================================================================
     VFX — bundled particle PNGs (GPU drift fields; stateless)
     ===================================================================== */
  var driftFields = [];
  function createDriftField(cfg) {
    var count = cfg.count || 100;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(count * 3), seed = new Float32Array(count * 4), size = new Float32Array(count);
    var b = cfg.box, srcs = cfg.sources || [[0, 0]];
    for (var i = 0; i < count; i++) {
      if (cfg.mode === 'vortex') {
        var s = srcs[Math.floor(Math.random() * srcs.length)];
        pos[i * 3] = s[0] + (Math.random() - 0.5) * 0.5;
        pos[i * 3 + 1] = b.y[0] + Math.random() * (b.y[1] - b.y[0]);
        pos[i * 3 + 2] = s[1] + (Math.random() - 0.5) * 0.5;
      } else {
        pos[i * 3] = lerp(b.x[0], b.x[1], Math.random());
        pos[i * 3 + 1] = lerp(b.y[0], b.y[1], Math.random());
        pos[i * 3 + 2] = lerp(b.z[0], b.z[1], Math.random());
      }
      seed[i * 4] = Math.random(); seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = Math.random();
      size[i] = 0.65 + Math.random() * 0.7;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.boundingSphere = new THREE.Sphere(V3(0, 3, -12), 90);
    var atlas = cfg.atlas || [1, 0];
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uProjScale: { value: 900 }, uSize: { value: cfg.size || 0.1 }, uMaxPx: { value: cfg.maxPx || 180 },
        uMode: { value: cfg.mode === 'vortex' ? 1 : 0 }, uSwirl: { value: cfg.swirl === undefined ? 0.25 : cfg.swirl },
        uFreq: { value: cfg.freq === undefined ? 1.2 : cfg.freq }, uSpin: { value: cfg.spin === undefined ? 1.3 : cfg.spin },
        uRise: { value: cfg.rise === undefined ? 1.4 : cfg.rise }, uWind: { value: new THREE.Vector3().fromArray(cfg.wind || [0, 0, 0]) },
        uBoxMin: { value: new THREE.Vector3(b.x[0], b.y[0], b.z[0]) }, uBoxSize: { value: new THREE.Vector3(b.x[1] - b.x[0], b.y[1] - b.y[0], b.z[1] - b.z[0]) },
        uTex: { value: vfxTex[cfg.tex] || null }, uColor: { value: new THREE.Color(cfg.color === undefined ? 0xffffff : cfg.color) },
        uAtlas: { value: new THREE.Vector2(atlas[0] || 1, atlas[1] || 0) },
        uOpacity: { value: cfg.opacity === undefined ? 0.7 : cfg.opacity }, uTwinkle: { value: cfg.twinkle ? 1 : 0 }, uHDR: { value: cfg.hdr || 1.0 }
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
        '    q.y += sin(t * sp * 0.83 + ph * 1.7 + p.x * 0.27) * uSwirl * 0.60;',
        '    q.z += cos(t * sp * 0.71 + ph * 0.6 + p.y * 0.23) * uSwirl * 0.7;',
        '    fade = smoothstep(0.0, 0.06, f.x) * (1.0 - smoothstep(0.94, 1.0, f.x))',
        '         * smoothstep(0.0, 0.08, f.y) * (1.0 - smoothstep(0.92, 1.0, f.y))',
        '         * smoothstep(0.0, 0.06, f.z) * (1.0 - smoothstep(0.94, 1.0, f.z));',
        '    p = q;',
        '  } else {',
        '    float ang = sd.y * 6.28318 + t * uSpin * (0.55 + sd.z * 0.9);',
        '    float h = fract(p.y / uBoxSize.y + t * uRise * (0.45 + sd.w * 0.9) / uBoxSize.y);',
        '    float yy = h * uBoxSize.y;',
        '    float rad = (0.10 + sd.z * 0.90) * uSwirl * (0.42 + 0.78 * h);',
        '    p.x = position.x + cos(ang) * rad + sin(yy * 1.3 + sd.y * 12.0) * 0.14;',
        '    p.z = position.z + sin(ang) * rad + cos(yy * 1.1 + sd.z * 9.0) * 0.14;',
        '    p.y = uBoxMin.y + yy;',
        '    fade = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.62, 1.0, h));',
        '  }',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float dist = max(0.2, -mv.z);',
        '  float rot = sd.w * 6.28318 + t * (sd.z - 0.5) * 1.7;',
        '  vSeed = vec4(sd.x, sd.y, rot, sd.z);',
        '  vFade = fade;',
        '  gl_PointSize = clamp(uSize * aSize * uProjScale / dist, 1.0, uMaxPx);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uTex; uniform vec3 uColor; uniform float uOpacity, uTwinkle, uTime, uHDR; uniform vec2 uAtlas;',
        'varying vec4 vSeed; varying float vFade;',
        'void main(){',
        '  vec2 uv = gl_PointCoord - 0.5;',
        '  float c = cos(vSeed.z), s = sin(vSeed.z);',
        '  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;',
        '  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;',
        '  if (uAtlas.x > 1.5) { float fr = floor(mod(vSeed.w * 13.0 + vSeed.x * 5.0 + uTime * uAtlas.y, uAtlas.x)); uv.x = (uv.x + fr) / uAtlas.x; }',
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
    var pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = cfg.renderOrder || 6;
    scene.add(pts); driftFields.push({ pts: pts, mat: mat, cfg: cfg });
  }
  function buildVfx() {
    var bx = C.bonfire.x, bz = C.bonfire.z;
    /* flames: 14 real flame sprites rising from the stone fire pit */
    createDriftField({ mode: 'vortex', sources: [[bx, bz]], box: { x: [0, 0], y: [0.52, 2.15], z: [0, 0] }, count: 16, size: 0.78, swirl: 0.36, spin: 0.5, rise: 0.58, tex: 'flame', atlas: [2, 4.6], color: 0xff983e, opacity: 0.84, hdr: 1.7, additive: true, maxPx: 180, renderOrder: 9 });
    /* embers: 58 sparks drifting up and around the plaza centre */
    createDriftField({ mode: 'vortex', sources: [[bx, bz]], box: { x: [0, 0], y: [0.55, 5.8], z: [0, 0] }, count: 58, size: 0.060, swirl: 0.62, spin: 1.15, rise: 1.0, tex: 'spark', color: 0xffa451, opacity: 0.85, hdr: 2.4, additive: true, twinkle: true, maxPx: 32, renderOrder: 10 });
    /* smoke: 20 slow puffs */
    createDriftField({ mode: 'vortex', sources: [[bx, bz]], box: { x: [0, 0], y: [0.95, 6.8], z: [0, 0] }, count: 20, size: 2.35, swirl: 0.5, spin: 0.32, rise: 0.5, tex: 'smoke', atlas: [4, 1.5], color: 0x7d6a64, opacity: 0.20, hdr: 0.95, additive: false, maxPx: 270, renderOrder: 5 });
    /* fireflies / lantern dust over the whole plaza (wrap-box drift, restrained) */
    createDriftField({ mode: 'wrap', box: { x: [-13.5, 13.5], y: [0.35, 5.2], z: [-29, -3] }, count: 44, size: 0.085, swirl: 0.42, freq: 0.5, wind: [0.02, 0.05, 0.03], tex: 'glow', color: 0xffc074, opacity: 0.5, hdr: 1.7, additive: true, twinkle: true, maxPx: 26, renderOrder: 10 });
    /* Round 3: 반딧불 같은 등불 티끌 — 달빛 정원(서쪽) · 석조 회랑 쉼터(동쪽) */
    createDriftField({ mode: 'wrap', box: { x: [-32.4, -17.5], y: [0.35, 4.4], z: [-21.7, -9.1] }, count: 20, size: 0.085, swirl: 0.4, freq: 0.5, wind: [0.02, 0.045, 0.03], tex: 'glow', color: 0xcfd0ff, opacity: 0.46, hdr: 1.6, additive: true, twinkle: true, maxPx: 24, renderOrder: 10 });
    createDriftField({ mode: 'wrap', box: { x: [17.5, 25.6], y: [0.35, 3.6], z: [-20.9, -9.9] }, count: 12, size: 0.085, swirl: 0.4, freq: 0.5, wind: [0.02, 0.045, 0.03], tex: 'glow', color: 0xffc074, opacity: 0.48, hdr: 1.6, additive: true, twinkle: true, maxPx: 24, renderOrder: 10 });
  }

  /* =====================================================================
     HEROINE — rigged female GLB (facing +Z), Idle↔Walk↔Run velocity blend
     ===================================================================== */
  var H = C.hero;
  var heroRoot = new THREE.Group(); heroRoot.rotation.order = 'YXZ'; scene.add(heroRoot);
  var heroModel = null, mixer = null, actIdle = null, actWalk = null, actRun = null;
  var heroPos = { x: C.spawn.x, z: C.spawn.z };
  var heroY = C.terrainH(heroPos.x, heroPos.z);
  var heroYaw = C.spawn.yaw, curSpeed = 0, animSpeed = 0;
  var wI = 1, wW = 0, wR = 0;
  var heroInfo = { clips: [], height: 1.62, facing: H.facingAxis };
  var heroReady = loadGLTF(H.url).then(function (gltf) {
    heroModel = gltf.scene;
    heroModel.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
      if (o.material) { o.material.envMapIntensity = 1.05; tuneMat(o.material); }
    });
    heroRoot.add(heroModel);
    heroRoot.position.set(heroPos.x, heroY, heroPos.z); heroRoot.rotation.y = heroYaw;
    heroModel.updateMatrixWorld(true);
    var bb = new THREE.Box3().setFromObject(heroModel);
    heroInfo.height = +(bb.max.y - bb.min.y).toFixed(3);
    heroInfo.width = +(bb.max.x - bb.min.x).toFixed(3);
    heroInfo.depth = +(bb.max.z - bb.min.z).toFixed(3);
    heroInfo.minY = +bb.min.y.toFixed(3);
    mixer = new THREE.AnimationMixer(heroModel);
    var map = {};
    gltf.animations.forEach(function (c) { map[c.name.toLowerCase()] = c; heroInfo.clips.push(c.name); });
    var pick = function (n) { return map[String(n).toLowerCase()] || null; };
    var cI = pick(H.clipIdle), cW = pick(H.clipWalk), cR = pick(H.clipRun);
    actIdle = cI ? mixer.clipAction(cI) : null;
    actWalk = cW ? mixer.clipAction(cW) : null;
    actRun = cR ? mixer.clipAction(cR) : null;
    [actIdle, actWalk, actRun].forEach(function (a) { if (a) { a.play(); a.setEffectiveWeight(0); a.setEffectiveTimeScale(1); } });
    if (actIdle) actIdle.setEffectiveWeight(1);
    wI = 1; wW = 0; wR = 0;
    return true;
  });

  /* =====================================================================
     RECORDS — invisible Raycaster proxies, glow halos, DOM markers, drawer
     ===================================================================== */
  var recordProxies = [], recordHalos = [], recordMarkers = [], legendBtns = [];
  var recordRoot = new THREE.Group(); recordRoot.name = 'records'; scene.add(recordRoot);
  var hoverIdx = -1, activeIdx = -1;
  var drawer = qs('#drawer'), dTag = qs('#dTag'), dTitle = qs('#dTitle'), dDesc = qs('#dDesc'), dPoints = qs('#dPoints'), dLore = qs('#dLore');
  var markersEl = qs('#markers'), legendEl = qs('#legendList');

  function buildRecords() {
    (C.records || []).forEach(function (r, i) {
      var pr = r.proxy;
      var pm = new THREE.Mesh(unitBox, new THREE.MeshBasicMaterial({ visible: false }));
      pm.position.set(pr.x, pr.y, pr.z); pm.scale.set(pr.w, pr.h, pr.d);
      pm.updateMatrixWorld(true); pm.userData.recordIndex = i;
      recordRoot.add(pm); recordProxies.push(pm);

      var hmat = new THREE.SpriteMaterial({ map: vfxTex.glow || null, color: r.haloColor || 0xffb060, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      var hs = new THREE.Sprite(hmat);
      hs.position.set(r.halo[0], r.halo[1], r.halo[2]); hs.scale.setScalar(r.haloScale || 2.4); hs.renderOrder = 7;
      hs.userData = { baseScale: r.haloScale || 2.4, seed: i * 1.9 };
      scene.add(hs); recordHalos.push(hs);

      /* DOM marker (floating above the record) */
      var b = doc.createElement('button');
      b.type = 'button'; b.className = 'mk'; b.setAttribute('data-rec', String(i));
      b.innerHTML = '<span class="mk-num">[' + r.num + ']</span><span class="mk-name">' + r.short + '</span>';
      b.addEventListener('click', function (ev) { ev.stopPropagation(); openRecord(i); });
      b.addEventListener('pointerenter', function () { hoverIdx = i; });
      b.addEventListener('pointerleave', function () { if (hoverIdx === i) hoverIdx = -1; });
      markersEl.appendChild(b); recordMarkers.push(b);

      /* legend entry */
      if (legendEl) {
        var li = doc.createElement('li');
        var lb = doc.createElement('button');
        lb.type = 'button'; lb.setAttribute('data-rec', String(i));
        lb.innerHTML = '<span class="num">[' + r.num + ']</span><span class="nm">' + r.short + '</span><span class="area">' + r.area + '</span>';
        lb.addEventListener('click', function () { openRecord(i); });
        li.appendChild(lb); legendEl.appendChild(li); legendBtns.push(lb);
      }
    });
  }

  function openRecord(i) {
    var r = C.records[i]; if (!r) return;
    activeIdx = i; hoverIdx = i;
    if (dTag) dTag.textContent = r.tag;
    if (dTitle) dTitle.textContent = r.title;
    if (dDesc) dDesc.textContent = r.desc;
    if (dPoints) { dPoints.innerHTML = ''; r.points.forEach(function (p) { var li = doc.createElement('li'); li.textContent = p; dPoints.appendChild(li); }); }
    if (dLore) dLore.textContent = r.lore;
    if (drawer) { drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); }
    root.classList.add('drawer-open');
    recordMarkers.forEach(function (m, k) { m.classList.toggle('is-active', k === i); });
    legendBtns.forEach(function (m, k) { if (k === i) m.setAttribute('aria-current', 'true'); else m.removeAttribute('aria-current'); });
    setDest(null);
  }
  function closeRecord() {
    activeIdx = -1;
    if (drawer) { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); }
    root.classList.remove('drawer-open');
    recordMarkers.forEach(function (m) { m.classList.remove('is-active'); });
    legendBtns.forEach(function (m) { m.removeAttribute('aria-current'); });
  }
  (function bindDrawer() {
    var btn = qs('#drawerClose'); if (btn) btn.addEventListener('click', closeRecord);
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeRecord();
      if (e.key >= '1' && e.key <= '9' && !e.metaKey && !e.ctrlKey && !e.altKey) { var i = parseInt(e.key, 10) - 1; if (C.records[i]) openRecord(i); }
    });
  })();

  /* =====================================================================
     INPUT — keys, pointer orbit, hover Raycaster, floor click-to-move, wheel
     ===================================================================== */
  var keys = { w: 0, a: 0, s: 0, d: 0, run: 0 };
  var orbit = { theta: C.camera.theta, phi: C.camera.phi, dist: C.camera.dist };
  var dest = null; // {x,z}
  var destRing = null; // ground target ring (built in afterReady)
  var destSteer = 0, destSide = 0, destStuck = 0; // click-to-move obstacle sliding state
  var DRAG_SLOP_MOUSE = 10, DRAG_SLOP_TOUCH = 14;
  var raycaster = new THREE.Raycaster();
  var pointer = { x: 0, y: 0, down: false, dragging: false, id: -1, startX: 0, startY: 0, lastX: 0, lastY: 0, type: 'mouse' };
  var ndc = new THREE.Vector2();

  function setDest(p) {
    dest = p;
    if (!p) { destSteer = 0; destSide = 0; destStuck = 0; }
    if (destRing) {
      destRing.visible = !!p;
      if (p) {
        destRing.position.set(p.x, C.terrainH(p.x, p.z) + 0.05, p.z);
        destRing.userData.t0 = time;
      }
    }
  }

  /* --- reachability flood fill (0.4m grid from the heroine) so a click never targets a spot
     across a wall or inside an obstacle — used only when a click needs nudging --- */
  var _reach = null;
  function reachIndexIn(r, x0, z0, st, nx, nz) {
    var si = Math.round((heroPos.x - x0) / st), sj = Math.round((heroPos.z - z0) / st);
    for (var rad = 0; rad <= 2; rad++) for (var dj = -rad; dj <= rad; dj++) for (var di = -rad; di <= rad; di++) {
      var ci = si + di, cj = sj + dj;
      if (ci < 0 || cj < 0 || ci >= nx || cj >= nz) continue;
      var idx = cj * nx + ci;
      if (r.seen[idx]) return idx;
    }
    return -1;
  }
  function buildReach() {
    var st = 0.4, x0 = C.bounds.xMin, z0 = C.bounds.zMin;
    var nx = Math.floor((C.bounds.xMax - x0) / st) + 1, nz = Math.floor((C.bounds.zMax - z0) / st) + 1;
    /* colliders are static, so the flood fills the heroine's whole connected component:
       a cached flood that already holds the current cell is still exact — reuse it */
    if (_reach && _reach.x0 === x0 && _reach.z0 === z0 && _reach.nx === nx && _reach.nz === nz && reachIndexIn(_reach, x0, z0, st, nx, nz) >= 0) return _reach;
    var free = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);
    for (var j = 0; j < nz; j++) for (var i = 0; i < nx; i++) {
      free[j * nx + i] = blockedAt(x0 + i * st, z0 + j * st, H.radius + 0.02) ? 0 : 1;
    }
    var si = Math.round((heroPos.x - x0) / st), sj = Math.round((heroPos.z - z0) / st), start = -1;
    for (var rad = 0; rad <= 2 && start < 0; rad++) {
      for (var dj = -rad; dj <= rad && start < 0; dj++) for (var di = -rad; di <= rad && start < 0; di++) {
        var ci = si + di, cj = sj + dj;
        if (ci < 0 || cj < 0 || ci >= nx || cj >= nz) continue;
        if (free[cj * nx + ci]) start = cj * nx + ci;
      }
    }
    if (start < 0) return null;
    var q = [start]; seen[start] = 1; var head = 0;
    while (head < q.length) {
      var cur = q[head++], qi = cur % nx, qj = (cur - qi) / nx;
      if (qi > 0 && free[cur - 1] && !seen[cur - 1]) { seen[cur - 1] = 1; q.push(cur - 1); }
      if (qi < nx - 1 && free[cur + 1] && !seen[cur + 1]) { seen[cur + 1] = 1; q.push(cur + 1); }
      if (qj > 0 && free[cur - nx] && !seen[cur - nx]) { seen[cur - nx] = 1; q.push(cur - nx); }
      if (qj < nz - 1 && free[cur + nx] && !seen[cur + nx]) { seen[cur + nx] = 1; q.push(cur + nx); }
    }
    return { x0: x0, z0: z0, st: st, nx: nx, nz: nz, seen: seen };
  }
  function reachable(px, pz) {
    if (!_reach) return true;
    var i = Math.round((px - _reach.x0) / _reach.st), j = Math.round((pz - _reach.z0) / _reach.st);
    if (i < 0 || j < 0 || i >= _reach.nx || j >= _reach.nz) return false;
    return !!_reach.seen[j * _reach.nx + i];
  }

  function setPointerFromEvent(e) {
    var r = canvas.getBoundingClientRect();
    pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
    ndc.x = (pointer.x / r.width) * 2 - 1; ndc.y = -(pointer.y / r.height) * 2 + 1;
  }
  function pickRecord() {
    if (!recordProxies.length) return -1;
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = 120;
    var hits = raycaster.intersectObjects(recordProxies, false);
    return hits.length ? hits[0].object.userData.recordIndex : -1;
  }
  function pickGround() {
    raycaster.setFromCamera(ndc, camera);
    var o = raycaster.ray.origin, d = raycaster.ray.direction;
    if (d.y > -0.02) return null;
    /* 2-step ray/terrain intersection — the plaza dais is raised 0.075m */
    var t = -o.y / d.y; if (t < 0 || t > 90) return null;
    var h0 = C.terrainH(o.x + d.x * t, o.z + d.z * t);
    t = (o.y - h0) / -d.y; if (t < 0 || t > 90) return null;
    var px = o.x + d.x * t, pz = o.z + d.z * t;
    px = clamp(px, C.bounds.xMin, C.bounds.xMax); pz = clamp(pz, C.bounds.zMin, C.bounds.zMax);
    var R = H.radius + 0.08;
    if (!blockedAt(px, pz, R)) {
      _reach = buildReach();
      if (reachable(px, pz)) return { x: px, z: pz };
    } else _reach = buildReach();
    /* nudge to the nearest reachable free ground point (bonfire pit, stalls, walls) */
    for (var rr = 0.3; rr <= 3.4; rr += 0.25) {
      var n = Math.max(8, Math.round(rr * 12)), best = null, bestD = 1e9;
      for (var k = 0; k < n; k++) {
        var a = k / n * Math.PI * 2;
        var qx = clamp(px + Math.cos(a) * rr, C.bounds.xMin, C.bounds.xMax), qz = clamp(pz + Math.sin(a) * rr, C.bounds.zMin, C.bounds.zMax);
        if (blockedAt(qx, qz, R) || !reachable(qx, qz)) continue;
        var d = Math.hypot(qx - px, qz - pz);
        if (d < bestD) { bestD = d; best = { x: qx, z: qz }; }
      }
      if (best) return best;
    }
    return null;
  }

  function pointerSlop(e) { return (pointer.type === 'touch' || (e && e.pointerType === 'touch')) ? DRAG_SLOP_TOUCH : DRAG_SLOP_MOUSE; }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2) return;
    setPointerFromEvent(e);
    pointer.down = true; pointer.dragging = false; pointer.id = e.pointerId; pointer.type = e.pointerType || 'mouse';
    pointer.startX = pointer.lastX = e.clientX; pointer.startY = pointer.lastY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    setPointerFromEvent(e);
    if (pointer.down && e.pointerId === pointer.id) {
      var dx = e.clientX - pointer.lastX, dy = e.clientY - pointer.lastY;
      pointer.lastX = e.clientX; pointer.lastY = e.clientY;
      if (!pointer.dragging && Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) > pointerSlop(e)) pointer.dragging = true;
      if (pointer.dragging) {
        orbit.theta -= dx * 0.0052;
        orbit.phi = clamp(orbit.phi + dy * 0.0036, C.camera.minPhi, C.camera.maxPhi);
      }
    } else if (pointer.type === 'mouse' || e.pointerType === 'mouse') {
      var idx = pickRecord();
      hoverIdx = idx;
      canvas.style.cursor = idx >= 0 ? 'pointer' : (pointer.down ? 'grabbing' : 'default');
    }
  });
  function endPointer(e) {
    if (!pointer.down || e.pointerId !== pointer.id) return;
    var moved = Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY);
    /* one slop value decides both: drag never rotates below it, click never fires above it */
    var wasDrag = pointer.dragging || moved > pointerSlop(e);
    pointer.down = false; pointer.dragging = false; pointer.id = -1;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    if (wasDrag) return;
    setPointerFromEvent(e);
    var idx = pickRecord();
    if (idx >= 0) { openRecord(idx); return; }
    if (activeIdx >= 0) { closeRecord(); return; } /* a click on the backdrop only closes the drawer */
    var g = pickGround();
    if (g) { setDest(g); }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', function () { pointer.down = false; pointer.dragging = false; pointer.id = -1; });
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    orbit.dist = clamp(orbit.dist + e.deltaY * 0.0026, C.camera.minDist, C.camera.maxDist);
  }, { passive: false });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') { keys.w = 1; e.preventDefault(); }
    else if (k === 's' || k === 'arrowdown') { keys.s = 1; e.preventDefault(); }
    else if (k === 'a' || k === 'arrowleft') { keys.a = 1; e.preventDefault(); }
    else if (k === 'd' || k === 'arrowright') { keys.d = 1; e.preventDefault(); }
    else if (k === 'shift') keys.run = 1;
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') keys.w = 0;
    else if (k === 's' || k === 'arrowdown') keys.s = 0;
    else if (k === 'a' || k === 'arrowleft') keys.a = 0;
    else if (k === 'd' || k === 'arrowright') keys.d = 0;
    else if (k === 'shift') keys.run = 0;
  });
  window.addEventListener('blur', function () { keys.w = keys.s = keys.a = keys.d = keys.run = 0; });

  /* =====================================================================
     PHYSICS — sliding Box3 collision, facing-aligned movement, anim blend
     ===================================================================== */
  function blockedAt(px, pz, rad) {
    var r = rad === undefined ? H.radius : rad;
    var yLo = heroY + 0.05, yHi = heroY + 1.55;
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (c.maxY < yLo || c.minY > yHi) continue;
      if (px > c.minX - r && px < c.maxX + r && pz > c.minZ - r && pz < c.maxZ + r) return true;
    }
    return false;
  }
  function penetrationOf(px, pz, rad) {
    var r = rad === undefined ? H.radius : rad, best = 0;
    var yLo = heroY + 0.05, yHi = heroY + 1.55;
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (c.maxY < yLo || c.minY > yHi) continue;
      var ox = Math.min(px + r, c.maxX) - Math.max(px - r, c.minX);
      var oz = Math.min(pz + r, c.maxZ) - Math.max(pz - r, c.minZ);
      if (ox > 0 && oz > 0) { var d = Math.min(ox, oz); if (d > best) best = d; }
    }
    return best;
  }

  /* live metrics (audit fills these; reset before audit) */
  var metrics = { active: false, penPlaces: [], camPlaces: [], steps: 0, dotMin: 1, dotCount: 0, backCount: 0, penCount: 0, penMax: 0, clearMin: 99, penSamples: 0, weightDevMax: 0, weightMin: 9, weightMax: 0, camInside: 0, camMinClear: 99, camPullFrames: 0, camMinArm: 99, travel: 0, maxSpeed: 0, blockedFrames: 0 };

  /* one axis-separated sliding step: full move if free, otherwise slide along whichever axis is open */
  function slideMove(ox, oz, dirX, dirZ, step) {
    var nx = ox + dirX * step, nz = oz + dirZ * step;
    var rx = ox, rz = oz;
    if (!blockedAt(nx, nz)) { rx = nx; rz = nz; }
    else {
      if (!blockedAt(nx, oz)) rx = nx;
      if (!blockedAt(rx, nz)) rz = nz;
    }
    return { x: clamp(rx, C.bounds.xMin, C.bounds.xMax), z: clamp(rz, C.bounds.zMin, C.bounds.zMax) };
  }
  function simulate(dt, wishX, wishZ, wantRun) {
    var wl = Math.hypot(wishX, wishZ);
    var hasWish = wl > 1e-4;
    if (hasWish) { wishX /= wl; wishZ /= wl; }

    var targetSpeed = hasWish ? (wantRun ? H.runSpeed : H.walkSpeed) : 0;
    var ox = heroPos.x, oz = heroPos.z;
    var baseYaw = hasWish ? Math.atan2(wishX, wishZ) : heroYaw;

    /* click-to-move obstacle steering: while the look-ahead along the direct line is blocked,
       commit to one side and glide around the obstacle (±30°..±90° offset from the wish line) */
    if (dest && hasWish) {
      var probe = Math.max(0.24, Math.abs(curSpeed) * 0.16);
      var pr = H.radius - 0.03;
      var directClear = !blockedAt(ox + Math.sin(baseYaw) * probe, oz + Math.cos(baseYaw) * probe, pr);
      if (directClear) { destSteer = 0; destSide = 0; }
      else if (destSide === 0) {
        var a0 = [Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3, Math.PI / 2, -Math.PI / 2];
        for (var ai = 0; ai < a0.length; ai++) {
          if (!blockedAt(ox + Math.sin(baseYaw + a0[ai]) * probe, oz + Math.cos(baseYaw + a0[ai]) * probe, pr)) { destSide = a0[ai] > 0 ? 1 : -1; destSteer = a0[ai]; break; }
        }
        if (destSide === 0) destSteer = 0;
      } else {
        var a1 = [Math.PI / 6, Math.PI / 3, Math.PI / 2, Math.PI * 2 / 3], found = null;
        for (var aj = 0; aj < a1.length; aj++) {
          var oo = a1[aj] * destSide;
          if (!blockedAt(ox + Math.sin(baseYaw + oo) * probe, oz + Math.cos(baseYaw + oo) * probe, pr)) { found = oo; break; }
        }
        if (found === null) { destSide = -destSide; found = -Math.PI / 2 * destSide; }
        destSteer = found;
      }
      if (Math.abs(destSteer) < 0.02) destSteer = 0;
    } else { destSteer = 0; destSide = 0; }
    var steer = (dest && hasWish) ? destSteer : 0;

    if (hasWish) {
      var targetYaw = angDiff(baseYaw + steer);
      var diff = angDiff(targetYaw - heroYaw);
      var maxStep = H.turnRate * dt;
      heroYaw += clamp(diff, -maxStep, maxStep);
      heroYaw = angDiff(heroYaw);
      var alignAfter = Math.cos(angDiff(targetYaw - heroYaw));
      targetSpeed *= THREE.MathUtils.smoothstep(alignAfter, 0.30, 0.92);
    }

    var toD = 1e9;
    if (dest && hasWish) {
      toD = Math.hypot(dest.x - ox, dest.z - oz);
      if (toD < H.arriveDist) { setDest(null); targetSpeed = 0; }
      else targetSpeed *= clamp(toD / H.arriveEase, 0.10, 1.0); /* ease-in on arrival */
    }
    var rate = targetSpeed > curSpeed ? H.accel : H.decel;
    curSpeed = damp(curSpeed, targetSpeed, rate, dt);
    if (curSpeed < 0.005 && targetSpeed === 0) curSpeed = 0;

    var step = curSpeed * dt;
    if (dest && hasWish && step > toD) step = toD;
    var fx = Math.sin(heroYaw), fz = Math.cos(heroYaw);
    var res = slideMove(ox, oz, fx, fz, step);
    var rx = res.x, rz = res.z;
    var moved = Math.hypot(rx - ox, rz - oz);
    if (step > 1e-4 && moved < step * 0.15 && curSpeed > 0.4) curSpeed *= 0.85;
    heroPos.x = rx; heroPos.z = rz;
    heroY = C.terrainH(rx, rz);

    var mdx = rx - ox, mdz = rz - oz;
    /* when sliding along a wall the actual motion direction differs from the input:
       the heroine immediately re-aims toward the direction she is truly moving (never backwards) */
    if (moved > 1e-5) {
      var moveYaw = Math.atan2(mdx, mdz);
      if (Math.cos(angDiff(moveYaw - heroYaw)) < 0.985) { heroYaw = angDiff(moveYaw); }
    }
    var realSpeed = dt > 0 ? moved / dt : 0;
    animSpeed = damp(animSpeed, realSpeed, 12, dt);
    if (animSpeed < 0.015) animSpeed = 0;

    heroRoot.position.set(heroPos.x, heroY, heroPos.z);
    heroRoot.rotation.y = heroYaw;

    /* cancel click destination if the route stays fully blocked (no progress for ~0.42s) */
    if (dest) {
      var intended = curSpeed * dt;
      if (intended > 1e-4 && moved < intended * 0.18) destStuck += dt; else destStuck = 0;
      if (destStuck > 0.42) { setDest(null); destStuck = 0; curSpeed = 0; }
    } else destStuck = 0;

    /* ---- Idle ↔ Walk ↔ Run normalized weights (sum === 1.0) ---- */
    var tI = 0, tW = 0, tR = 0;
    var s = animSpeed;
    if (s < 0.07) { tI = 1; }
    else if (s <= H.walkSpeed) { tW = Math.min(1, s / H.walkSpeed); tI = 1 - tW; }
    else { var k = Math.min(1, (s - H.walkSpeed) / Math.max(0.01, H.runSpeed - H.walkSpeed)); tR = k; tW = 1 - k; }
    var kk = IS_SOFTWARE ? 0.5 : 0.42;
    wI = damp(wI, tI, 10, dt); wW = damp(wW, tW, 10, dt); wR = damp(wR, tR, 10, dt);
    var sum = wI + wW + wR; if (!(sum > 1e-6)) { wI = 1; wW = 0; wR = 0; sum = 1; }
    wI /= sum; wW /= sum; wR = Math.max(0, 1 - wI - wW);
    /* exact normalization: last weight is the complement so the three always sum to exactly 1.0 */
    if (actIdle) actIdle.setEffectiveWeight(wI);
    if (actWalk) { actWalk.setEffectiveWeight(wW); actWalk.setEffectiveTimeScale(clamp(s / H.walkNatural, 0.55, 2.6)); }
    if (actRun) { actRun.setEffectiveWeight(wR); actRun.setEffectiveTimeScale(clamp(s / H.runNatural, 0.60, 1.55)); }
    if (actIdle) actIdle.setEffectiveTimeScale(1);
    if (mixer) mixer.update(dt); // mixer.timeScale stays 1 — never frozen / manually rotated

    /* ---- audit metrics ---- */
    if (metrics.active) {
      metrics.steps++;
      if (moved > 1e-5) {
        var dot = (Math.sin(heroYaw) * mdx + Math.cos(heroYaw) * mdz) / moved;
        if (dot < metrics.dotMin) metrics.dotMin = dot;
        metrics.dotCount++;
        if (dot <= 0.85) metrics.backCount++;
        metrics.travel += moved;
      }
      if (realSpeed > metrics.maxSpeed) metrics.maxSpeed = realSpeed;
      var pen = penetrationOf(heroPos.x, heroPos.z);
      metrics.penSamples++;
      if (pen > 0.01) { metrics.penCount++; if (pen > metrics.penMax) { metrics.penMax = pen; } if (metrics.penPlaces.length < 24) metrics.penPlaces.push([+heroPos.x.toFixed(2), +heroPos.z.toFixed(2), +pen.toFixed(2)]); }
      var ws = (actIdle ? actIdle.getEffectiveWeight() : 0) + (actWalk ? actWalk.getEffectiveWeight() : 0) + (actRun ? actRun.getEffectiveWeight() : 0);
      var dev = Math.abs(ws - 1);
      if (dev > metrics.weightDevMax) metrics.weightDevMax = dev;
      if (ws < metrics.weightMin) metrics.weightMin = ws;
      if (ws > metrics.weightMax) metrics.weightMax = ws;
    }
  }

  /* =====================================================================
     CAMERA — heroFocus → desiredCameraPos spring arm + Raycaster (0.4m pull)
     ===================================================================== */
  var camPos = new THREE.Vector3(), camFocus = new THREE.Vector3(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3();
  var camRay = new THREE.Raycaster();
  var camState = { armLen: 0, desiredLen: 0, pulled: false, clearance: 99 };
  var camInit = false;

  function camBlocked(px, py, pz) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (px > c.minX + 0.02 && px < c.maxX - 0.02 && py > c.minY + 0.02 && py < c.maxY - 0.02 && pz > c.minZ + 0.02 && pz < c.maxZ - 0.02) return true;
    }
    return false;
  }

  function updateCamera(dt, snap) {
    var cam = C.camera;
    camFocus.set(heroPos.x, heroY + cam.focusH, heroPos.z);
    var cp = Math.cos(orbit.phi), sp = Math.sin(orbit.phi);
    _v1.set(camFocus.x + Math.sin(orbit.theta) * cp * orbit.dist, camFocus.y + sp * orbit.dist, camFocus.z + Math.cos(orbit.theta) * cp * orbit.dist);

    /* spring arm: Raycaster heroFocus → desiredCameraPos against every collider box */
    _dir.copy(_v1).sub(camFocus);
    var len = _dir.length(); _dir.divideScalar(len);
    camRay.set(camFocus, _dir); camRay.near = 0.05; camRay.far = len;
    var allowed = len, pulled = false;
    var hits = camRay.intersectObjects(colliderMeshes, false);
    if (hits.length) {
      allowed = Math.max(0.18, hits[0].distance - cam.pull);
      pulled = allowed < len - 0.02;
    }
    _v1.copy(camFocus).addScaledVector(_dir, allowed);
    var minY = C.terrainH(_v1.x, _v1.z) + cam.minClear;
    if (_v1.y < minY) _v1.y = minY;
    /* safety: if the pulled-in point still falls inside a collider (e.g. ray grazed a corner), keep pulling toward the focus */
    for (var tryI = 0; tryI < 16 && allowed > 0.19 && camBlocked(_v1.x, _v1.y, _v1.z); tryI++) {
      allowed = Math.max(0.16, allowed - 0.20);
      _v1.copy(camFocus).addScaledVector(_dir, allowed);
      var minYt = C.terrainH(_v1.x, _v1.z) + cam.minClear;
      if (_v1.y < minYt) _v1.y = minYt;
    }

    if (snap || !camInit) { camPos.copy(_v1); camInit = true; }
    else {
      var k = 1 - Math.exp(-dt * cam.damp);
      camPos.lerp(_v1, k);
      /* never let smoothing leave the camera inside a wall or below clearance */
      if (camBlocked(camPos.x, camPos.y, camPos.z)) camPos.copy(_v1);
      var minY2 = C.terrainH(camPos.x, camPos.z) + cam.minClear;
      if (camPos.y < minY2) camPos.y = minY2;
    }
    camera.position.copy(camPos);
    camera.lookAt(camFocus.x, camFocus.y + 0.10, camFocus.z);

    camState.armLen = camPos.distanceTo(camFocus);
    camState.desiredLen = len;
    camState.pulled = pulled;
    camState.clearance = camPos.y - C.terrainH(camPos.x, camPos.z);
    if (heroRoot) heroRoot.visible = camState.armLen > 0.62;

    if (metrics.active) {
      if (pulled) metrics.camPullFrames++;
      if (allowed < metrics.camMinArm) metrics.camMinArm = allowed;
      if (camBlocked(camPos.x, camPos.y, camPos.z)) { metrics.camInside++; if (metrics.camPlaces.length < 8) metrics.camPlaces.push([+heroPos.x.toFixed(1), +heroPos.z.toFixed(1), +orbit.theta.toFixed(2), +orbit.phi.toFixed(2), +orbit.dist.toFixed(1), +camPos.x.toFixed(2), +camPos.y.toFixed(2), +camPos.z.toFixed(2), +camState.armLen.toFixed(2)]); }
      if (camState.clearance < metrics.camMinClear) metrics.camMinClear = camState.clearance;
    }
  }

  /* =====================================================================
     DOM overlay — markers, legend count, minimap, hover tip
     ===================================================================== */
  var mmCanvas = qs('#minimap'), mmCtx = mmCanvas ? mmCanvas.getContext('2d') : null;
  var mmTimer = 0;
  function drawMinimap() {
    if (!mmCtx) return;
    var S = mmCanvas.width, R = S / 2;
    mmCtx.clearRect(0, 0, S, S);
    mmCtx.save();
    mmCtx.beginPath(); mmCtx.arc(R, R, R - 2, 0, Math.PI * 2); mmCtx.clip();
    /* bg */
    var grd = mmCtx.createRadialGradient(R, R, 10, R, R, R);
    grd.addColorStop(0, 'rgba(22,32,66,0.92)'); grd.addColorStop(1, 'rgba(7,10,22,0.94)');
    mmCtx.fillStyle = grd; mmCtx.fillRect(0, 0, S, S);
    var sc = S / 76; // world 76m → map (Round 3: bounds ±35.2 east/west)
    var wx = function (x) { return R + x * sc; }, wz = function (z) { return R + (z + 3) * sc; };
    /* plaza disc */
    mmCtx.beginPath(); mmCtx.arc(wx(0), wz(-16), 12.2 * sc, 0, Math.PI * 2);
    mmCtx.fillStyle = 'rgba(255,180,95,0.10)'; mmCtx.fill();
    mmCtx.strokeStyle = 'rgba(255,190,120,0.35)'; mmCtx.lineWidth = 2; mmCtx.stroke();
    /* colliders */
    mmCtx.fillStyle = 'rgba(150,165,215,0.22)';
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      var w = c.maxX - c.minX, d = c.maxZ - c.minZ;
      if (c.maxY - c.minY < 0.45 || w < 0.5 || d < 0.5) continue;
      if (w > 28 || d > 28) continue;
      mmCtx.fillRect(wx(c.minX), wz(c.minZ), Math.max(2, w * sc), Math.max(2, d * sc));
    }
    /* records */
    for (var r = 0; r < C.records.length; r++) {
      var rc = C.records[r], px = wx(rc.anchor[0]), py = wz(rc.anchor[2]);
      mmCtx.beginPath(); mmCtx.arc(px, py, (r === hoverIdx || r === activeIdx) ? 6.5 : 4.6, 0, Math.PI * 2);
      mmCtx.fillStyle = (r === activeIdx) ? '#ffd9a0' : 'rgba(255,180,90,0.92)'; mmCtx.fill();
    }
    /* destination */
    if (dest) { mmCtx.beginPath(); mmCtx.arc(wx(dest.x), wz(dest.z), 4, 0, Math.PI * 2); mmCtx.strokeStyle = '#8fe6db'; mmCtx.lineWidth = 2; mmCtx.stroke(); }
    /* hero arrow */
    var hx = wx(heroPos.x), hy = wz(heroPos.z);
    mmCtx.save(); mmCtx.translate(hx, hy); mmCtx.rotate(Math.atan2(Math.sin(heroYaw), -Math.cos(heroYaw)));
    mmCtx.beginPath(); mmCtx.moveTo(0, -10); mmCtx.lineTo(7, 8); mmCtx.lineTo(0, 4); mmCtx.lineTo(-7, 8); mmCtx.closePath();
    mmCtx.fillStyle = '#8fe6db'; mmCtx.strokeStyle = 'rgba(6,10,22,0.9)'; mmCtx.lineWidth = 2; mmCtx.fill(); mmCtx.stroke();
    mmCtx.restore();
    mmCtx.restore();
    /* rim + north tick */
    mmCtx.beginPath(); mmCtx.arc(R, R, R - 2, 0, Math.PI * 2); mmCtx.strokeStyle = 'rgba(255,190,120,0.3)'; mmCtx.lineWidth = 2; mmCtx.stroke();
    mmCtx.fillStyle = 'rgba(255,220,170,0.85)'; mmCtx.font = '600 ' + Math.round(S * 0.072) + 'px JetBrains Mono, monospace'; mmCtx.textAlign = 'center';
    mmCtx.fillText('[N]', R, S * 0.115);
  }

  var _pv = new THREE.Vector3(), _camDir = new THREE.Vector3();
  function updateMarkers() {
    var Wv = window.innerWidth, Hv = window.innerHeight;
    camera.getWorldDirection(_camDir);
    var narrow = Wv < 760;
    for (var i = 0; i < C.records.length; i++) {
      var r = C.records[i], el = recordMarkers[i]; if (!el) continue;
      _pv.set(r.anchor[0], r.anchor[1], r.anchor[2]);
      var dx = _pv.x - camera.position.x, dy = _pv.y - camera.position.y, dz = _pv.z - camera.position.z;
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var front = (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) > 0.5;
      _pv.project(camera);
      var heroDist = Math.hypot(heroPos.x - r.anchor[0], heroPos.z - r.anchor[2]);
      var vis = front && _pv.z < 1 && _pv.z > -1 && dist < 31 && dist > 1.2 && heroDist < 17.5;
      var edge = false;
      if (vis) {
        var sx = (_pv.x * 0.5 + 0.5) * Wv, sy = (-_pv.y * 0.5 + 0.5) * Hv;
        /* desktop: number medallion centred on the anchor, expanding to the right on hover
           mobile: full pill above the anchor (name always visible) */
        var mnX = narrow ? 66 : 24, mxX = narrow ? Wv - 66 : Wv - 132, mnY = narrow ? 34 : 38, mxY = narrow ? Hv - 132 : Hv - 124;
        var hClamp = false;
        if (sx < mnX) { sx = mnX; hClamp = true; }
        if (sx > mxX) { sx = mxX; hClamp = true; }
        if (hClamp) { edge = true; sy = (narrow ? 96 : 104) + (i % 4) * 36; }
        else {
          if (sy < mnY) { sy = mnY; edge = true; }
          if (sy > mxY) { sy = mxY; edge = true; }
        }
        var anchor = narrow ? 'translate(-50%,-100%)' : 'translate(-14px,-50%)';
        el.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) ' + anchor;
        el.style.opacity = String(clamp(1.28 - heroDist / 28, 0.5, 1));
      }
      el.classList.toggle('is-hidden', !vis);
      el.classList.toggle('is-edge', vis && edge);
      el.classList.toggle('is-hover', hoverIdx === i);
    }
  }

  /* =====================================================================
     MAIN LOOP
     ===================================================================== */
  var time = 0, frameCount = 0, lastNow = 0;
  var projScaleDirty = true;

  function frame(now) {
    requestAnimationFrame(frame);
    if (!W03.ready) return;
    var dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
    lastNow = now;
    time += dt;
    tick(dt);
    renderFrame();
    frameCount++;
    W03.frames = frameCount;
  }

  function tick(dt) {
    /* keyboard → camera-relative world wish */
    var wx = 0, wz = 0;
    var f = (keys.w ? 1 : 0) - (keys.s ? 1 : 0), rgt = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    if (f || rgt) {
      if (dest) setDest(null);
      var fx = -Math.sin(orbit.theta), fz = -Math.cos(orbit.theta);
      var rx = Math.cos(orbit.theta), rz = -Math.sin(orbit.theta);
      wx = fx * f + rx * rgt; wz = fz * f + rz * rgt;
    } else if (dest) {
      var ddx = dest.x - heroPos.x, ddz = dest.z - heroPos.z, dl = Math.hypot(ddx, ddz);
      if (dl > 0.02) { wx = ddx / dl; wz = ddz / dl; }
    }
    simulate(dt, wx, wz, !!keys.run);
    updateCamera(dt, false);

    /* cinematic lantern / bonfire flicker: layered noise + slow gust swell + warm colour drift */
    for (var i = 0; i < pointLights.length; i++) {
      var l = pointLights[i], u = l.userData, sh = u.seed;
      var fa = Math.sin(time * 5.1 + sh) * 0.55 + Math.sin(time * 9.3 + sh * 2.3) * 0.28 + Math.sin(time * 17.9 + sh * 0.7) * 0.17;
      var gust = Math.max(0, Math.sin(time * 0.73 + sh * 1.4));
      var fk = u.flicker * (0.085 * fa + 0.07 * gust * Math.sin(time * 2.9 + sh * 0.9) + 0.018 * gust);
      l.intensity = u.base * (1 + fk);
      l.color.copy(u.col).lerp(u.hot, clamp(fk * 2.4, 0, 1));
      if (u.key === 'fire') { l.position.x = C.bonfire.x + Math.sin(time * 7.1) * 0.07; l.position.y = 1.55 + Math.sin(time * 9.3) * 0.06; l.position.z = C.bonfire.z + Math.cos(time * 6.3) * 0.06; }
    }
    /* moon light follows the hero for crisp GPU shadows */
    moonLight.position.set(heroPos.x + moonDir.x * 42, heroY + moonDir.y * 42 + 4, heroPos.z + moonDir.z * 42);
    moonLight.target.position.set(heroPos.x, heroY + 1.0, heroPos.z);
    moonLight.target.updateMatrixWorld();

    /* glows breathing */
    for (var g = 0; g < glows.length; g++) {
      var sp = glows[g], ud = sp.userData;
      var puls = 0.86 + 0.10 * Math.sin(time * 4.1 + ud.seed) + 0.05 * Math.sin(time * 9.7 + ud.seed * 1.7);
      sp.material.opacity = clamp(ud.baseOp * puls, 0, 1);
      sp.scale.setScalar(ud.baseScale * (0.96 + 0.06 * Math.sin(time * 3.3 + ud.seed)));
    }
    /* record halos */
    for (var h = 0; h < recordHalos.length; h++) {
      var hs = recordHalos[h], hud = hs.userData;
      var act = (h === hoverIdx || h === activeIdx);
      var pulse = 1 + 0.05 * Math.sin(time * 2.1 + hud.seed);
      hs.scale.setScalar(hud.baseScale * pulse * (act ? 1.16 : 1));
      hs.material.opacity = (act ? 0.56 : 0.30) * (0.9 + 0.1 * Math.sin(time * 2.7 + hud.seed));
    }
    /* particle fields */
    var bufSize = renderer.getDrawingBufferSize(_tmpSize);
    for (var d = 0; d < driftFields.length; d++) {
      var df = driftFields[d];
      df.mat.uniforms.uTime.value = time;
      df.mat.uniforms.uProjScale.value = bufSize.y * 0.5 / Math.tan((camera.fov || 46) * Math.PI / 360);
    }
    /* destination ring pulse (subtle teal ground ring + expanding halo) */
    if (destRing && destRing.visible) {
      var dru = destRing.userData, age = time - dru.t0;
      var inS = 1 - Math.exp(-Math.max(0, age) * 16);
      var pulse = (time * 0.85) % 1;
      dru.ring.scale.setScalar(0.55 + 0.45 * inS + 0.03 * Math.sin(time * 4.4));
      dru.core.scale.setScalar(0.55 + 0.45 * inS);
      dru.pulse.scale.setScalar(0.6 + 0.4 * inS + pulse * 1.25);
      dru.ring.material.opacity = (0.58 + 0.14 * Math.sin(time * 4.4)) * inS;
      dru.core.material.opacity = (0.46 + 0.16 * Math.sin(time * 6.2)) * inS;
      dru.pulse.material.opacity = 0.42 * (1 - pulse) * inS;
    }
    if (contactShadow) { contactShadow.position.set(heroPos.x, heroY + 0.02, heroPos.z); }
    if (moonMesh) {
      moonMesh.position.set(camera.position.x + moonDir.x * 150, camera.position.y + moonDir.y * 150, camera.position.z + moonDir.z * 150);
      moonMesh.quaternion.copy(camera.quaternion);
      moonMesh.material.uniforms.uTime.value = time;
    }
    /* stained-glass candle glow breathing (per material group) */
    for (var gm = 0; gm < glassMats.length; gm++) {
      var gmm = glassMats[gm];
      gmm.m.emissiveIntensity = gmm.base * (0.94 + 0.045 * Math.sin(time * 1.9 + gmm.seed) + 0.025 * Math.sin(time * 4.7 + gmm.seed * 1.7));
    }
    /* overlay */
    updateMarkers();
    mmTimer -= dt;
    if (mmTimer <= 0) { mmTimer = 0.08; drawMinimap(); }
  }
  var _tmpSize = new THREE.Vector2();

  /* =====================================================================
     BOOT & API
     ===================================================================== */
  var contactShadow = null, moonMesh = null;
  function afterReady() {
    /* destination ring — subtle teal ground ring + inner core + expanding pulse (click-to-move feedback) */
    destRing = new THREE.Group(); destRing.visible = false;
    var dRingGeo = new THREE.RingGeometry(0.37, 0.48, 64); dRingGeo.rotateX(-Math.PI / 2);
    var dRing = new THREE.Mesh(dRingGeo, new THREE.MeshBasicMaterial({ color: 0xa6f2e6, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    dRing.renderOrder = 3;
    var dCoreGeo = new THREE.CircleGeometry(0.085, 24); dCoreGeo.rotateX(-Math.PI / 2);
    var dCore = new THREE.Mesh(dCoreGeo, new THREE.MeshBasicMaterial({ color: 0xe4fffb, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    dCore.position.y = 0.002; dCore.renderOrder = 3;
    var dPulseGeo = new THREE.RingGeometry(0.36, 0.43, 48); dPulseGeo.rotateX(-Math.PI / 2);
    var dPulse = new THREE.Mesh(dPulseGeo, new THREE.MeshBasicMaterial({ color: 0x8fe6db, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    dPulse.renderOrder = 3;
    destRing.add(dRing); destRing.add(dCore); destRing.add(dPulse);
    destRing.userData = { ring: dRing, core: dCore, pulse: dPulse, t0: -10 };
    scene.add(destRing);
    /* soft contact shadow under the heroine (glow.png alpha, normal blend — grounds her even without shadow maps) */
    if (vfxTex.glow) {
      var sg = new THREE.PlaneGeometry(1.55, 1.25); sg.rotateX(-Math.PI / 2);
      var sm = new THREE.MeshBasicMaterial({ map: vfxTex.glow, color: 0x000000, transparent: true, opacity: 0.52, depthWrite: false, toneMapped: false });
      contactShadow = new THREE.Mesh(sg, sm); contactShadow.renderOrder = 2; contactShadow.frustumCulled = false; scene.add(contactShadow);
    }
    /* crisp round moon + analytic circular halo at infinity along moonDir.
       The quad fades to exactly zero before its edge (smoothstep on radius) so nothing
       can bleed into a square; the disc itself is a limb-darkened sphere with maria noise. */
    (function buildMoon() {
      var mMat = new THREE.ShaderMaterial({
        uniforms: {
          uDiscCol: { value: new THREE.Vector3(1.85, 1.95, 2.25) },
          uHaloCol: { value: new THREE.Vector3(0.30, 0.42, 0.78) },
          uDiscR: { value: 0.195 }, uTime: { value: 0 }
        },
        vertexShader: ['varying vec2 vUv;', 'void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }'].join('\n'),
        fragmentShader: [
          'uniform vec3 uDiscCol; uniform vec3 uHaloCol; uniform float uDiscR; uniform float uTime;',
          'varying vec2 vUv;',
          'float h21( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }',
          'float vn( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h21( i + vec2( 0.0, 1.0 ) ), h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }',
          'float fb( vec2 p ){ float a = 0.5, s = 0.0; for ( int i = 0; i < 4; i++ ) { s += a * vn( p ); p = p * 2.03 + 7.1; a *= 0.5; } return s; }',
          'void main(){',
          '  vec2 p = vUv * 2.0 - 1.0;',
          '  float r = length( p );',
          '  float edge = smoothstep( 1.0, 0.80, r );',
          '  float disc = smoothstep( uDiscR + 0.0035, uDiscR - 0.0035, r );',
          '  float rn = clamp( r / uDiscR, 0.0, 1.0 );',
          '  float z = sqrt( max( 0.0, 1.0 - rn * rn ) );',
          '  float maria = fb( p / uDiscR * 2.7 + 2.3 );',
          '  float alb = 0.58 + 0.42 * smoothstep( 0.36, 0.66, maria ) * ( 0.86 + 0.14 * vn( p * 46.0 ) );',
          '  float shade = 0.60 + 0.40 * pow( z, 0.62 );',
          '  vec3 dc = uDiscCol * shade * alb;',
          '  float d = max( r - uDiscR, 0.0 );',
          '  float halo = ( exp( - d * 30.0 ) * 0.50 + exp( - d * 5.6 ) * 0.115 ) * edge;',
          '  vec3 col = dc * disc + uHaloCol * halo;',
          '  gl_FragColor = vec4( col, 1.0 );',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false
      });
      moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), mMat);
      moonMesh.renderOrder = 1; moonMesh.frustumCulled = false; moonMesh.name = 'moon';
      scene.add(moonMesh);
    })();
    buildGlows(); buildRecords(); buildVfx();

    updateCamera(0.016, true);
    drawMinimap();
    tick(0.016);
    renderFrame();

    W03.ready = true; W03.frames = 0; W03.world = { colliders: colliders.length, scatter: scatterPlaced, glows: glows.length, fields: driftFields.length, pointLights: pointLights.length, glassMats: glassMats.length, stoneSets: Object.keys(stoneTex).length };
    root.classList.add('is-ready');
    var boot = qs('#boot'); if (boot) { boot.classList.add('is-done'); setTimeout(function () { boot.style.display = 'none'; }, 900); }
    lastNow = 0;
    requestAnimationFrame(frame);
  }

  Promise.all([skyReady, groundReady, scatterReady, vfxReady, heroReady]).then(function () {
    afterReady();
  }).catch(function (e) {
    console.error('[w03] boot failed', e);
    W03.error = String(e && e.message || e);
    var boot = qs('#boot'); if (boot) { var p = boot.querySelector('p'); if (p) p.textContent = '[불러오기 오류: ' + W03.error + ']'; }
  });

  window.addEventListener('resize', function () {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, C.dprMax || 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight; applyFov();
    sizePost();
  });

  /* ---------- verification / scripting API ---------- */
  W03.camera = camera; W03.scene = scene;
  W03.teleport = function (x, z, yaw) {
    heroPos.x = clamp(x, C.bounds.xMin, C.bounds.xMax); heroPos.z = clamp(z, C.bounds.zMin, C.bounds.zMax);
    if (yaw !== undefined) heroYaw = yaw;
    heroY = C.terrainH(heroPos.x, heroPos.z); curSpeed = 0; animSpeed = 0;
    heroRoot.position.set(heroPos.x, heroY, heroPos.z); heroRoot.rotation.y = heroYaw;
    updateCamera(0.016, true); tick(0.016);
  };
  W03.setOrbit = function (theta, phi, dist) {
    if (theta !== undefined) orbit.theta = theta;
    if (phi !== undefined) orbit.phi = clamp(phi, C.camera.minPhi, C.camera.maxPhi);
    if (dist !== undefined) orbit.dist = clamp(dist, C.camera.minDist, C.camera.maxDist);
    updateCamera(0.016, true); tick(0.016);
  };
  W03.openRecord = openRecord; W03.closeRecord = closeRecord;
  W03.finishDrawer = function () { if (!drawer) return; var tr = drawer.style.transition; drawer.style.transition = 'none'; drawer.classList.add('open'); void drawer.offsetWidth; drawer.style.transition = tr; };
  W03.state = function () {
    return { x: heroPos.x, y: heroY, z: heroPos.z, yaw: heroYaw, speed: curSpeed, animSpeed: animSpeed, orbit: { theta: orbit.theta, phi: orbit.phi, dist: orbit.dist }, cam: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, weights: [wI, wW, wR], activeIdx: activeIdx, hoverIdx: hoverIdx, dest: dest ? { x: dest.x, z: dest.z } : null };
  };
  W03.heroInfo = function () { return heroInfo; };
  W03.skyCheck = function () {
    try {
      var bg = scene.background; if (!bg || !bg.image || !bg.image.data) return null;
      var d = bg.image.data, Wv = bg.image.width, Hv = bg.image.height, best = -1, bx = 0, by = 0;
      for (var y = 0; y < Hv; y += 2) for (var x = 0; x < Wv; x += 2) {
        var v = d[(y * Wv + x) * 4]; // half-float bits: larger bits ~ larger magnitude (sign 0)
        if (v > best) { best = v; bx = x; by = y; }
      }
      var u = bx / Wv, vv = by / Hv, lat = (0.5 - vv) * Math.PI, phi = (u - 0.5) * Math.PI * 2;
      return { w: Wv, h: Hv, bx: bx, by: by, u: +u.toFixed(3), v: +vv.toFixed(3), az: +(phi * 180 / Math.PI).toFixed(1), elev: +(lat * 180 / Math.PI).toFixed(1), bits: best, flipY: bg.flipY, mapping: bg.mapping, intensity: scene.backgroundIntensity, camTopElev: (function () { camera.getWorldDirection(_pv); return +(Math.asin(_pv.y) * 180 / Math.PI + (C.fov || 46) / 2).toFixed(1); })() };
    } catch (e) { return String(e); }
  };
  W03.screenOf = function (i) {
    var r = C.records[i]; _pv.set(r.anchor[0], r.anchor[1], r.anchor[2]); _pv.project(camera);
    return { x: (_pv.x * 0.5 + 0.5) * window.innerWidth, y: (-_pv.y * 0.5 + 0.5) * window.innerHeight, z: _pv.z };
  };
  W03.hoverAt = function (clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    ndc.x = ((clientX - r.left) / r.width) * 2 - 1; ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    return pickRecord();
  };
  W03.simulateInput = function (wishX, wishZ, run, seconds) {
    var steps = Math.round(seconds * 60), dt = 1 / 60;
    for (var i = 0; i < steps; i++) { simulate(dt, wishX, wishZ, run); updateCamera(dt, false); }
    tick(0.016); renderFrame();
  };
  /* advance the full tick pipeline (keys / click destination / ring / camera) deterministically for checks */
  W03.advance = function (seconds, dt) {
    dt = dt || 1 / 60;
    var n = Math.max(1, Math.round(seconds / dt));
    for (var i = 0; i < n; i++) { time += dt; tick(dt); }
    renderFrame();
  };
  W03.audit = function () {
    var saved = { x: heroPos.x, z: heroPos.z, yaw: heroYaw, theta: orbit.theta, phi: orbit.phi, dist: orbit.dist };
    W03.teleport(C.spawn.x, C.spawn.z, C.spawn.yaw); orbit.theta = C.camera.theta; orbit.phi = C.camera.phi; orbit.dist = C.camera.dist;
    updateCamera(0.016, true);
    for (var k in metrics) if (k !== 'active') metrics[k] = typeof metrics[k] === 'number' ? (k === 'dotMin' ? 1 : k === 'penMax' || k === 'penCount' || k === 'backCount' || k === 'camInside' || k === 'camPullFrames' ? 0 : k === 'clearMin' || k === 'camMinClear' || k === 'camMinArm' ? 99 : k === 'weightMin' ? 9 : 0) : metrics[k];
    metrics.steps = 0; metrics.dotMin = 1; metrics.clearMin = 99; metrics.camMinArm = 99; metrics.camMinClear = 99; metrics.weightMin = 9; metrics.penPlaces = []; metrics.camPlaces = [];
    metrics.active = true;

    var dt = 1 / 60;
    var waypointMisses = [];
    var waypoints = [
      [0, 5.0], [0, -6.0], [-3.0, -9.5], [-9.0, -13.5], [-12.0, -15.4], [-16.0, -15.4], // line up with the west arch → gateway
      [-18.6, -15.4], [-21.2, -15.4], [-21.2, -20.0], [-25.0, -20.0], [-29.3, -20.0], // west gateway → 달빛 정원 north lane
      [-29.3, -15.4], [-29.3, -11.0], [-25.0, -11.0], [-21.2, -11.0], [-19.0, -15.4], [-18.6, -15.4], [-16.0, -15.4], [-12.0, -15.4], // west lane → south lane → back out
      [-9.0, -12.0], [-7.4, -10.8], [0, -12.4], [3.0, -13.2], [8.2, -11.8], [7.4, -14.8], [12.0, -15.4], [14.6, -15.4], // east arch
      [17.2, -15.4], [19.3, -15.4], [19.6, -19.4], [22.2, -19.5], [24.2, -18.8], // east gateway → 회랑 쉼터 north-east
      [24.2, -12.8], [22.6, -11.5], [19.6, -11.6], [19.2, -15.4], [17.2, -15.4], [14.6, -15.4], [12.0, -15.4], // south-west loop → back out
      [7.4, -14.8], [6.6, -10.2], [1.5, -8.5], [1.0, -4.5], [1.0, 2.0], [4.6, 7.2], [0, 10.0], [-2.6, 12.6], [-3.6, 15.6], [0, 17.0], [0, 12.4]
    ];
    function goto(tx, tz, run, maxSteps) {
      for (var i = 0; i < maxSteps; i++) {
        var dx = tx - heroPos.x, dz = tz - heroPos.z, dl = Math.hypot(dx, dz);
        if (dl < 0.45) break;
        simulate(dt, dx / dl, dz / dl, run);
        updateCamera(dt, false);
      }
      if (Math.hypot(tx - heroPos.x, tz - heroPos.z) > 0.7) waypointMisses.push([tx, tz, +heroPos.x.toFixed(2), +heroPos.z.toFixed(2)]);
    }
    waypoints.forEach(function (w) { goto(w[0], w[1], Math.hypot(w[0], w[1]) > 8, 520); });
    /* explicit wall pushes (must never penetrate): arcade wall, table, bonfire, stall, gate, arch leg */
    var pushes = [
      { from: [-4.9, 6.0], to: [-6.65, 6.0] },   // left arcade wall (barrels in front)
      { from: [4.8, 6.0], to: [6.65, 6.0] },    // right arcade wall (barrel in front)
      { from: [0, -12.0], to: [0, -16.0] },     // bonfire
      { from: [-2.4, 12.2], to: [-4.55, 12.2] }, // lamp stall table
      { from: [2.4, 8.0], to: [4.65, 8.0] },    // wine stall table
      { from: [7.4, -11.0], to: [10.0, -12.0] }, // feast table
      { from: [0, -24.0], to: [0, -29.6] },     // north gate
      { from: [-13.6, -10.2], to: [-13.6, -15.4] }, // west arch north leg
      { from: [13.6, -10.2], to: [13.6, -15.4] },   // east arch north leg
      { from: [-30.2, -20.5], to: [-33.2, -20.5] }, // 달빛 정원 west wall
      { from: [-29.0, -15.4], to: [-32.5, -15.4] }, // 달빛 정원 ivy arch niche
      { from: [-25.0, -18.3], to: [-27.8, -18.3] }, // 달빛 정원 column
      { from: [-25.0, -12.6], to: [-25.0, -15.4] }, // 달빛 정원 horse statue
      { from: [23.2, -15.4], to: [26.1, -15.4] },   // 회랑 east arcade
      { from: [19.4, -19.5], to: [19.4, -21.4] },   // 회랑 north arcade
      { from: [17.8, -19.3], to: [16.7, -19.3] }    // 동쪽 gateway wall panel
    ];
    pushes.forEach(function (p) {
      W03.teleport(p.from[0], p.from[1], 0);
      for (var i = 0; i < 240; i++) {
        var dx = p.to[0] - heroPos.x, dz = p.to[1] - heroPos.z, dl = Math.hypot(dx, dz) || 1;
        simulate(dt, dx / dl, dz / dl, true); updateCamera(dt, false);
      }
    });
    /* orbit sweep near walls: camera must never clip or drop under terrain+0.85 */
    var spots = [[0, 12.4, 0, 1.8], [-2.2, 11.4, 0, 2.2], [0, -13.0, 0, 3.0], [7.4, -11.0, 0.6, 2.2], [-12.4, -15.4, 0, 3.2], [0, -25.6, 0, 3.0], [2.6, 5.4, 0, 1.8], [-7.0, -11.0, 0.4, 2.2],
      [-21.5, -15.4, 0, 3.0], [-29.5, -19.6, 0.6, 2.2], [-19.5, -15.4, 0, 2.2], [20.2, -15.4, 0, 3.0], [24.6, -15.4, 0.5, 2.2], [19.6, -19.3, 0.3, 2.4]];
    spots.forEach(function (s) {
      W03.teleport(s[0], s[1], s[2]);
      for (var a = 0; a < 24; a++) {
        orbit.theta = a / 24 * Math.PI * 2; orbit.phi = (a % 2 ? 0.16 : 0.55); orbit.dist = s[3] > 2.5 ? 9.5 : 6.8;
        updateCamera(dt, true);
      }
    });

    metrics.active = false;
    var out = {
      steps: metrics.steps, dotMin: +metrics.dotMin.toFixed(4), dotSamples: metrics.dotCount, backWalkSamples: metrics.backCount,
      penetrationSamples: metrics.penCount, penetrationMax: +metrics.penMax.toFixed(4),
      weightSumMin: +metrics.weightMin.toFixed(5), weightSumMax: +metrics.weightMax.toFixed(5), weightSumMaxDev: +metrics.weightDevMax.toFixed(6),
      camInsideCollider: metrics.camInside, camMinClearance: +metrics.camMinClear.toFixed(3), camPullFrames: metrics.camPullFrames, camMinArm: +metrics.camMinArm.toFixed(2),
      travel: +metrics.travel.toFixed(1), maxSpeed: +metrics.maxSpeed.toFixed(2), colliders: colliders.length, scatter: scatterPlaced, mixerTimeScale: mixer ? mixer.timeScale : null,
      waypointMisses: waypointMisses, penPlaces: metrics.penPlaces, camPlaces: metrics.camPlaces
    };
    /* restore */
    W03.teleport(saved.x, saved.z, saved.yaw); orbit.theta = saved.theta; orbit.phi = saved.phi; orbit.dist = saved.dist; updateCamera(0.016, true); tick(0.016); renderFrame();
    W03.lastAudit = out;
    return out;
  };
})();
