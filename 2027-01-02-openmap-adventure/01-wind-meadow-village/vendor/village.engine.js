/* =====================================================================
   village.engine.js — 🌾 초원 바람 마을 · 오픈맵 탐험 엔진 (three.js r159)

   - HDRI → PMREMGenerator IBL + 실측 태양 방향 DirectionalLight + 2048 PCFSoftShadowMap
   - 지형: 높이맵 PBR + 길 데칼 + 광장
   - 건축/자연/소품: 전부 텍스처 PBR GLB (vendor/scene) · Box3 콜라이더 · 슬라이딩 충돌(관통 0)
   - 주인공: Silver Mage (CC0 1.0) 리깅 GLB, 내장 클립 Idle / Walk / Jog, 정면 +Z, mixer.timeScale = 1
   - 카메라: 궤도 + 스프링암 Raycaster(0.4 m 앞 당김, y >= terrainH + 0.85)
   - 이동 방향 = 모델 정면 정렬(dot > 0.85, 뒤로 걷기 0), 속도 기반 Idle↔Walk↔Run 가중치 합 1.0
   - 기록 7곳 Raycaster 클릭 → 슬라이드 드로어(배경 유지) · 미니맵 · 목표 링
   - Round 3: 동쪽 구릉 전망대 구역 확장
   - Round 4: 북쪽 너머 '석조 요새형 쉼터' 2배 스케일업 (원형 콜라이더 · 대형 모닥불 VFX · 시점 최대 거리 21 m)
   - Round 5: 맵 전체 조감 카메라 줌아웃(maxDist 85m · overview 글라이드 · 핀치) +
              [꾸미기 모드] 스튜디오 에디터 (팔레트 20종 · 배치/이동/회전/스케일 · Undo/Redo ·
              layout.json · localStorage · Box3 콜라이더 자동 갱신)
   ===================================================================== */
(function () {
  'use strict';
  var C = window.VILLAGE;
  if (!C || !window.THREE) return;
  var T = window.THREE;
  var doc = document, root = doc.documentElement;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var damp = function (cur, target, lambda, dt) { return cur + (target - cur) * (1 - Math.exp(-lambda * dt)); };
  var V3 = function (x, y, z) { return new T.Vector3(x, y, z); };
  var angDiff = function (a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  var qs = function (s) { return doc.querySelector(s); };
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- public API object ---------- */
  var W = window.__world = { ready: false, error: null, mode: 'loading', errors: [], info: {} };
  var QS = {}; try { var _q = new URLSearchParams(location.search); QS.get = function (k) { return _q.get(k); }; } catch (e) { QS.get = function () { return null; }; }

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
  if (!webglOK()) { root.classList.add('no3d'); W.error = 'no-webgl'; return; }

  var canvas = doc.getElementById('stage');
  var renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch (e) { root.classList.add('no3d'); W.error = 'renderer-failed'; return; }

  var IS_SOFTWARE = false;
  try {
    var _gl = renderer.getContext();
    var _dbg = _gl.getExtension('WEBGL_debug_renderer_info');
    if (_dbg) { var _rn = String(_gl.getParameter(_dbg.UNMASKED_RENDERER_WEBGL) || ''); IS_SOFTWARE = /swiftshader|llvmpipe|software/i.test(_rn); }
  } catch (e) {}
  /* GIGA: 모바일·소프트웨어 렌더러 = LITE (그림자 해상도·DPR·구역 컬링 자동 절감) */
  var LITE = IS_SOFTWARE || (window.innerWidth < 760 && window.innerHeight > window.innerWidth);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, (LITE ? Math.min(1, C.dprMax || 1.75) : (C.dprMax || 1.75))));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = C.exposure || 1.0;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = !QS.get('noshadow');
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  var MAX_ANISO = 8;
  try { MAX_ANISO = renderer.capabilities.getMaxAnisotropy() || 8; } catch (e) {}

  function tuneMat(m) {
    if (!m) return;
    var keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
    for (var i = 0; i < keys.length; i++) {
      var t = m[keys[i]];
      if (t && t.isTexture) {
        t.anisotropy = MAX_ANISO;
        if (keys[i] === 'map' || keys[i] === 'emissiveMap') { if (t.colorSpace !== T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; }
        else if (t.colorSpace !== T.NoColorSpace) t.colorSpace = T.NoColorSpace;
        t.needsUpdate = true;
      }
    }
    m.needsUpdate = true;
  }
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); console.warn('[meadow] webgl context lost'); }, false);

  /* ---------- scene / camera ---------- */
  var scene = new T.Scene();
  scene.background = new T.Color(0xbdd9ee);
  if (C.fog) scene.fog = new T.Fog(C.fog.color, C.fog.near, C.fog.far);
  var camera = new T.PerspectiveCamera(C.fov || 46, window.innerWidth / window.innerHeight, C.near || 0.1, C.far || 420);
  function applyFov() { camera.fov = (window.innerWidth < window.innerHeight ? 60 : (C.fov || 46)); camera.updateProjectionMatrix(); }
  applyFov();

  /* =====================================================================
     AAA 그래픽 코어 v1.0 연결 — 기본 ON(After) · ?gfx=0 이면 기존 파이프라인(Before)
     AgX+Grade · Selective HDR Bloom · RCAS+IGN · Tight Shadow · Contact Shadow · Rim Light · Anisotropy Max
     ===================================================================== */
  var GFX_QUERY = window.location.search || '';
  var GFX = (window.GraphicsCore && !/[?&]gfx=0(?:&|$)/.test(GFX_QUERY))
    ? window.GraphicsCore.create({ renderer: renderer, scene: scene, camera: camera, search: GFX_QUERY, pipeline: false })
    : null;
  var gfxPipeline = null, tightShadow = null;
  var gfxContacts = [], gfxHeroContact = null;
  var gfxRim = { hero: null };
  var gfxExposure = 1.24;       /* AgX 파이프라인 노출 — Before(ACES uExposure 0.99) 와 같은 밝기·화사함으로 실측 보정(클리핑 0%) */
  if (GFX) {
    renderer.shadowMap.enabled = !QS.get('noshadow'); renderer.shadowMap.type = T.PCFSoftShadowMap;
    /* 픽셀비 상한을 graphics.core 티어(dprMax)에도 맞춤 (모바일 balanced 1.5 · lite 1.0) */
    var _gfxBasePrCap = LITE ? Math.min(1, C.dprMax || 1.75) : (C.dprMax || 1.75);
    var _gfxPrCap = Math.min(_gfxBasePrCap, GFX.tier.dprMax);
    if (_gfxPrCap !== _gfxBasePrCap) { renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, _gfxPrCap)); renderer.setSize(window.innerWidth, window.innerHeight, false); }
  }
  function dprCapNow() { return Math.min((LITE ? Math.min(1, C.dprMax || 1.75) : (C.dprMax || 1.75)), GFX ? GFX.tier.dprMax : 99); }

  /* ---------- post pass: ACES + day grade + IGN dither ---------- */
  var post = null;
  (function initPost() {
    if (GFX || !C.post || !renderer.capabilities.isWebGL2) return;
    try {
      var rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: true, stencilBuffer: false });
      try { rt.samples = IS_SOFTWARE ? 0 : 4; } catch (e) {}
      var mat = new T.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: rt.texture }, uExposure: { value: C.exposure || 1.0 },
          uDither: { value: C.post.dither === undefined ? 1.2 : C.post.dither },
          uContrast: { value: C.post.contrast === undefined ? 1.03 : C.post.contrast },
          uSaturation: { value: C.post.saturation === undefined ? 1.05 : C.post.saturation },
          uLift: { value: new T.Vector3().fromArray(C.post.lift || [0, 0, 0]) },
          uGain: { value: new T.Vector3().fromArray(C.post.gain || [1, 1, 1]) },
          uVignette: { value: C.post.vignette === undefined ? 0.12 : C.post.vignette },
          uRes: { value: new T.Vector2(2, 2) }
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
      var qScene = new T.Scene();
      var quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
      quad.frustumCulled = false; qScene.add(quad);
      post = { rt: rt, mat: mat, scene: qScene, cam: new T.Camera() };
      sizePost();
    } catch (e) { console.warn('[meadow] post disabled', e); post = null; }
  })();
  if (QS.get('nopost')) post = null;
  if (GFX) {
    gfxPipeline = GFX.createPipeline({
      tone: 'agx',                  // AgX + 쉐도우 쿨블루 × 하이라이트 웜골드 그레이딩 (초원 낮 주광)
      threshold: 1.28, knee: 0.45,  // Selective HDR Bloom: 화덕·포털 발광만 — 낮 잔디·돌바닥(≤1.28) 번짐 0
      sharpness: 0.34,              // RCAS 샤프닝(0.34) + IGN 디더링
      vignetteStrength: 0.24,
      look: { contrast: 1.08, slope: 1.05, saturation: 1.30 },
      grading: { saturation: 1.12, split: 1.0, shadowCool: [0.90, 0.97, 1.13], highlightWarm: [1.10, 1.02, 0.86] }
    });
    sizePost();
  }
  function sizePost() {
    if (gfxPipeline) {
      var bs = renderer.getDrawingBufferSize(new T.Vector2());
      gfxPipeline.setSize(window.innerWidth, window.innerHeight, bs.x, bs.y);
    }
    if (!post) return;
    var s = renderer.getDrawingBufferSize(new T.Vector2());
    post.rt.setSize(s.x, s.y); post.mat.uniforms.uRes.value.set(s.x, s.y);
  }
  function renderFrame() {
    if (gfxPipeline) {
      syncGfxFrame();
      gfxPipeline.render({ exposure: gfxExposure, bloom: 0.16, threshold: 1.28, knee: 0.45, time: time || 0 });
      return;
    }
    if (post) {
      renderer.setRenderTarget(post.rt); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.render(post.scene, post.cam);
    } else renderer.render(scene, camera);
  }

  /* After 전용 매 프레임 동기화 — Tight Shadow(플레이어 추적) · 주인공 Contact Decal(지형 법선 정렬) */
  var _gfxUp = new T.Vector3(0, 1, 0), _gfxNrm = new T.Vector3(), _gfxQ = new T.Quaternion(), _gfxQBase = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0));
  function terrainNormalAt(x, z, out) {
    var e = 0.3;
    var hx = C.terrainH(x + e, z) - C.terrainH(x - e, z), hz = C.terrainH(x, z + e) - C.terrainH(x, z - e);
    return out.set(-hx / (2 * e), 1, -hz / (2 * e)).normalize();
  }
  function alignContact(mesh, x, z) {
    terrainNormalAt(x, z, _gfxNrm);
    _gfxQ.setFromUnitVectors(_gfxUp, _gfxNrm);
    mesh.quaternion.copy(_gfxQ).multiply(_gfxQBase);
  }
  function syncGfxFrame() {
    if (tightShadow) tightShadow.update([heroPos.x, heroY, heroPos.z], { dir: sunDir });
    if (gfxHeroContact) {
      gfxHeroContact.visible = true;
      gfxHeroContact.setGround(heroPos.x, heroY + 0.085, heroPos.z);   /* 길 데칼(+0.073)·광장 코블(+0.03) 위로 떠서 접지 */
      alignContact(gfxHeroContact, heroPos.x, heroPos.z);
    }
  }

  /* =====================================================================
     SKY — HDRI → PMREMGenerator IBL (no rotation: sun measured)
     ===================================================================== */
  var lastHdrTex = null;
  var skyReady = new Promise(function (res) {
    if (!T.RGBELoader) { res(false); return; }
    var ld = new T.RGBELoader();
    ld.load(C.sky.url, function (tex) {
      try {
        tex.mapping = T.EquirectangularReflectionMapping;
        tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter;
        lastHdrTex = tex;
        if (!C.sky.bgUrl) {
          scene.background = tex;
          scene.backgroundIntensity = C.sky.backgroundIntensity === undefined ? 1 : C.sky.backgroundIntensity;
        }
        try {
          var pm = new T.PMREMGenerator(renderer);
          pm.compileEquirectangularShader();
          var rt = pm.fromEquirectangular(tex);
          rt.texture.name = 'PMREM_meadow';
          scene.environment = rt.texture;
          pm.dispose();
        } catch (e) { console.warn('[meadow] pmrem failed', e); }
        W.info.sky = { ok: true, w: tex.image && tex.image.width, h: tex.image && tex.image.height };
      } catch (e) { console.warn('[meadow] sky setup failed', e); }
      res(true);
    }, undefined, function () { console.warn('[meadow] sky load failed'); res(false); });
  });

  /* GIGA: 4K 선명 스카이박스 → scene.background 전용 (IBL/PMREM 은 기존 HDR 유지) */
  var skyBgReady = new Promise(function (res) {
    if (!C.sky.bgUrl || !T.TextureLoader) { res(false); return; }
    new T.TextureLoader().load(C.sky.bgUrl, function (tex) {
      try {
        tex.mapping = T.EquirectangularReflectionMapping;
        tex.colorSpace = T.SRGBColorSpace;
        tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter; tex.generateMipmaps = false;
        tex.needsUpdate = true;
        scene.background = tex;
        scene.backgroundIntensity = C.sky.bgIntensity === undefined ? 1 : C.sky.bgIntensity;
        W.info.skyBg = { ok: true, w: tex.image && tex.image.width, h: tex.image && tex.image.height };
      } catch (e) { console.warn('[meadow] sky bg failed', e); }
      res(true);
    }, undefined, function () {
      console.warn('[meadow] sky bg failed to load — HDR background fallback');
      if (lastHdrTex) { scene.background = lastHdrTex; scene.backgroundIntensity = C.sky.backgroundIntensity === undefined ? 1 : C.sky.backgroundIntensity; }
      res(false);
    });
  });

  /* =====================================================================
     GROUND — heightmap terrain (leafy_grass PBR) + path decals + cobble plaza
     ===================================================================== */
  function loadTex(url, srgb) {
    return new Promise(function (res) {
      new T.TextureLoader().load(url, function (t) { t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = MAX_ANISO; res(t); }, undefined, function () { console.warn('[meadow] tex missing', url); res(null); });
    });
  }
  function alphaCanvas(draw) {
    var c = doc.createElement('canvas'); c.width = 128; c.height = 128;
    var g = c.getContext('2d'); var img = g.createImageData(128, 128);
    for (var y = 0; y < 128; y++) for (var x = 0; x < 128; x++) {
      var a = draw(x / 127, y / 127);
      var i = (y * 128 + x) * 4;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = Math.round(clamp(a, 0, 1) * 255);
    }
    g.putImageData(img, 0, 0);
    var t = new T.CanvasTexture(c);
    t.wrapS = T.ClampToEdgeWrapping; t.wrapT = T.ClampToEdgeWrapping; t.colorSpace = T.NoColorSpace; t.needsUpdate = true;
    return t;
  }
  function hash2(x, y) { var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  var pathAlphaTex = null, plazaAlphaTex = null;
  var groundReady = (function () {
    var TL = new T.TextureLoader();
    var texP = Promise.all([
      loadTexTL(C.ground.grass.map, true, 1, 1), loadTexTL(C.ground.grass.normalMap, false, 1, 1), loadTexTL(C.ground.grass.roughnessMap, false, 1, 1),
      loadTexTL(C.ground.path.map, true, 1, 1), loadTexTL(C.ground.path.normalMap, false, 1, 1), loadTexTL(C.ground.path.roughnessMap, false, 1, 1),
      loadTexTL(C.ground.cobble.map, true, 1, 1), loadTexTL(C.ground.cobble.normalMap, false, 1, 1), loadTexTL(C.ground.cobble.roughnessMap, false, 1, 1)
    ]);
    function loadTexTL(url, srgb, rx, ry) {
      return new Promise(function (res) {
        TL.load(url, function (t) {
          t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry);
          t.anisotropy = MAX_ANISO; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; res(t);
        }, undefined, function () { console.warn('[meadow] ground tex missing', url); res(null); });
      });
    }
    return texP.then(function (t) {
      /* ---- terrain mesh ---- */
      var Tm = C.terrain, size = Tm.size, seg = Tm.seg;
      var geo = new T.PlaneGeometry(size, size, seg, seg);
      geo.rotateX(-Math.PI / 2);
      geo.translate(Tm.center[0], 0, Tm.center[1]);
      var pos = geo.attributes.position, uv = geo.attributes.uv, cnt = pos.count;
      var col = new Float32Array(cnt * 3);
      for (var i = 0; i < cnt; i++) {
        var x = pos.getX(i), z = pos.getZ(i);
        var y = C.terrainH(x, z);
        pos.setY(i, y);
        uv.setXY(i, x / Tm.tile, z / Tm.tile);
        /* 잔디 색조 변화: 큰 스케일 음영 + 미세 얼룩 */
        var n1 = vnoise(x * 0.085 + 11.3, z * 0.085 + 4.1);
        var n2 = vnoise(x * 0.31 + 2.7, z * 0.31 + 9.4);
        var hx = C.terrainH(x + 1.2, z) - C.terrainH(x - 1.2, z);
        var hz = C.terrainH(x, z + 1.2) - C.terrainH(x, z - 1.2);
        var slope = Math.min(1, Math.hypot(hx, hz) / 3.0);
        var n0 = vnoise(x * 0.018 + 3.7, z * 0.016 + 8.2);
        var k = (0.80 + 0.18 * n1 + 0.08 * n2 - 0.12 * slope) * (0.84 + 0.30 * n0);
        var cr = k * (0.965 + 0.05 * n1 + 0.07 * n0);
        var cg = k * 1.0;
        var cb = k * (0.88 + 0.03 * n2 - 0.03 * n0);
        /* GIGA P2 · 지형 매크로 색 패치: 진초록 풀숲 / 볕에 바랜 연초록 / 흙 패치 / 외곽 능선 숲빛 */
        var dr1 = vnoise(x * 0.0115 + 21.7, z * 0.0115 + 5.3);
        var dr2 = vnoise(x * 0.031 + 7.9, z * 0.031 + 17.1);
        var drift = dr1 * 0.62 + dr2 * 0.38;
        var wLush = 1 - C.smoothstep(0.30, 0.50, drift);
        var wDry = C.smoothstep(0.53, 0.77, drift);
        var sp1 = vnoise(x * 0.052 + 31.3, z * 0.052 + 12.8);
        var sp2 = vnoise(x * 0.115 + 3.1, z * 0.115 + 7.7);
        var wSoil = C.smoothstep(0.63, 0.79, sp1 * 0.6 + sp2 * 0.4) * (0.38 + 0.62 * dr2);
        var rrG = Math.hypot(x, z);
        var wRidge = C.smoothstep(118, 168, rrG);
        cr *= 1.05 + 0.11 * wDry - 0.18 * wLush + 0.21 * wSoil - 0.24 * wRidge;
        cg *= 1.02 + 0.035 * wDry - 0.06 * wLush - 0.22 * wSoil + 0.02 * wRidge;
        cb *= 1.0 - 0.19 * wDry - 0.12 * wLush - 0.30 * wSoil + 0.10 * wRidge;
        col[i * 3] = cr; col[i * 3 + 1] = cg; col[i * 3 + 2] = cb;
      }
      geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      var gmat = new T.MeshStandardMaterial({
        map: t[0], normalMap: t[1], roughnessMap: t[2], roughness: 1.0, metalness: 0.0,
        vertexColors: true, envMapIntensity: 0.42, color: 0xffffff
      });
      if (gmat.normalMap) gmat.normalScale = new T.Vector2(1.35, 1.35);
      tuneMat(gmat);
      /* GIGA P2 · 월드 좌표 절차 노이즈로 잔디 텍스처 타일 반복감 완화 + 미세 얼룩 */
      gmat.onBeforeCompile = function (sh) {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGxz;');
        sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGxz = (modelMatrix * vec4(position, 1.0)).xz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGxz;\nfloat gHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat gNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), u.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), u.x), u.y); }');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float gm1 = gNoise(vGxz * 0.055 + vec2(3.1, 7.7));\n float gm2 = gNoise(vGxz * 0.15 + vec2(11.3, 2.9));\n float gm3 = gNoise(vGxz * 0.43 + vec2(5.5, 19.1));\n float gm4 = gNoise(vGxz * 1.15 + vec2(2.0, 9.0));\n float gMott = gm1 * 0.36 + gm2 * 0.24 + gm3 * 0.22 + gm4 * 0.18;\n diffuseColor.rgb *= (0.77 + 0.46 * gMott);\n float gTone = gNoise(vGxz * 0.022 + vec2(41.0, 13.0));\n float gTone2 = gNoise(vGxz * 0.071 + vec2(7.0, 29.0));\n diffuseColor.rgb *= 0.84 + 0.16 * gTone + 0.16 * gTone2;\n diffuseColor.r *= 1.0 + 0.10 * (gTone - 0.5);\n diffuseColor.b *= 1.0 - 0.14 * (gTone - 0.5);');
      };
      gmat.customProgramCacheKey = function () { return 'giga-terrain-p2'; };
      var gmesh = new T.Mesh(geo, gmat); gmesh.receiveShadow = true; gmesh.name = 'terrain'; scene.add(gmesh);

      /* ---- path ribbons (grass_path_2 decal) ---- */
      pathAlphaTex = alphaCanvas(function (u, v) {
        var e = Math.min(u, 1 - u);
        var n = 0.10 * (vnoise(u * 9.0 + 3.1, v * 9.0 + 7.7) - 0.5) + 0.06 * (vnoise(u * 23.0, v * 23.0) - 0.5);
        var w = 0.24 + n;
        return C.smoothstep(0.0, w, e);
      });
      var pmat = new T.MeshStandardMaterial({
        map: t[3], normalMap: t[4], roughnessMap: t[5], roughness: 1.0, metalness: 0.0,
        transparent: true, alphaMap: pathAlphaTex, envMapIntensity: 0.5, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: 0xf2ead8
      });
      if (pmat.normalMap) pmat.normalScale = new T.Vector2(1.0, 1.0);
      pathAlphaTex.channel = 1;
      tuneMat(pmat);
      (C.paths || []).forEach(function (pd) {
        var cps = pd.pts.map(function (q) { return V3(q[0], 0, q[1]); });
        var curve = new T.CatmullRomCurve3(cps, false, 'catmullrom', 0.35);
        var len = curve.getLength();
        var N = Math.max(10, Math.round(len / 0.9));
        var pts = curve.getSpacedPoints(N);
        var verts = [], uvs = [], uv1s = [], idx = [];
        var half = pd.width * 0.5;
        for (var k = 0; k <= N; k++) {
          var p = pts[k];
          var pa = pts[Math.max(0, k - 1)], pb = pts[Math.min(N, k + 1)];
          var tx = pb.x - pa.x, tz = pb.z - pa.z, tl = Math.hypot(tx, tz) || 1;
          var nx = -tz / tl, nz = tx / tl;
          var s = k / N;
          for (var j = 0; j < 3; j++) {
            var off = (j - 1) * half;
            var vx = p.x + nx * off, vz = p.z + nz * off;
            var crown = (j === 1 ? 0.045 : 0.0);
            verts.push(vx, C.terrainH(vx, vz) + 0.028 + crown, vz);
            uvs.push((off + half) / (pd.width) * (pd.width / 2.6), s * len / 2.6);
            uv1s.push((off + half) / pd.width, s);
          }
          if (k < N) {
            var a0 = k * 3, b0 = (k + 1) * 3;
            idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
            idx.push(a0 + 1, a0 + 2, b0 + 1, a0 + 2, b0 + 2, b0 + 1);
          }
        }
        var pg = new T.BufferGeometry();
        pg.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
        pg.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        pg.setAttribute('uv1', new T.Float32BufferAttribute(uv1s, 2));
        pg.setIndex(idx); pg.computeVertexNormals();
        var pm = new T.Mesh(pg, pmat); pm.receiveShadow = true; pm.renderOrder = 2; pm.frustumCulled = false; pm.name = 'path-' + pd.id;
        scene.add(pm);
      });

      /* ---- cobble plaza disc + Round 3 extension terraces (plazaExtras) ---- */
      plazaAlphaTex = alphaCanvas(function (u, v) {
        var dx = u - 0.5, dy = v - 0.5, d = Math.sqrt(dx * dx + dy * dy) * 2.0; /* 0 center .. 1 edge */
        var n = 0.10 * (vnoise(u * 8.0 + 5.2, v * 8.0 + 1.4) - 0.5) + 0.045 * (vnoise(u * 21.0, v * 21.0) - 0.5);
        return 1.0 - C.smoothstep(0.885 + n, 0.995 + n, d);
      });
      var cmat = new T.MeshStandardMaterial({
        map: t[6], normalMap: t[7], roughnessMap: t[8], roughness: 1.0, metalness: 0.0,
        transparent: true, alphaMap: plazaAlphaTex, envMapIntensity: 0.42, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, color: 0xd6cec0
      });
      if (cmat.normalMap) cmat.normalScale = new T.Vector2(1.1, 1.1);
      plazaAlphaTex.channel = 1;
      tuneMat(cmat);
      var discs = [C.plaza].concat(C.plazaExtras || []);
      discs.forEach(function (PZ, di) {
        var r = PZ.r, rings = 12;
        var cgeo = new T.RingGeometry(0.0001, r, 72, rings);
        cgeo.rotateX(-Math.PI / 2);
        var cpos = cgeo.attributes.position;
        var cuv = new Float32Array(cpos.count * 2), cuv1 = new Float32Array(cpos.count * 2);
        for (var c2 = 0; c2 < cpos.count; c2++) {
          var px = cpos.getX(c2) + PZ.x, pz = cpos.getZ(c2) + PZ.z, py = C.terrainH(px, pz) + (PZ.y || 0.03);
          cpos.setY(c2, py);
          cuv[c2 * 2] = px / PZ.tile; cuv[c2 * 2 + 1] = pz / PZ.tile;
          cuv1[c2 * 2] = (cpos.getX(c2) / r) * 0.5 + 0.5; cuv1[c2 * 2 + 1] = (cpos.getZ(c2) / r) * 0.5 + 0.5;
        }
        cgeo.setAttribute('uv', new T.BufferAttribute(cuv, 2));
        cgeo.setAttribute('uv1', new T.BufferAttribute(cuv1, 2));
        cgeo.computeVertexNormals();
        var cmesh = new T.Mesh(cgeo, cmat); cmesh.position.set(PZ.x, 0, PZ.z); cmesh.receiveShadow = true; cmesh.renderOrder = 3; cmesh.name = di === 0 ? 'plaza' : ('plaza-extra-' + di);
        scene.add(cmesh);
      });
      return true;
    });
  })();

  /* =====================================================================
     SCATTER — PBR GLBs, pick-able kit pieces, Box3 colliders
     ===================================================================== */
  var scatterRoot = new T.Group(); scatterRoot.name = 'scenery'; scene.add(scatterRoot);
  var collisionRoot = new T.Group(); collisionRoot.name = 'colliders'; scene.add(collisionRoot);
  var unitBox = new T.BoxGeometry(1, 1, 1);
  var colliderMat = new T.MeshBasicMaterial({ visible: false });
  var colliders = [];
  var colliderMeshes = [];
  var scatterPlaced = 0;
  var scatterStats = { tris: 0 };

  function pushBox(box, kind, label) {
    var c = { minX: box.min.x, minY: box.min.y, minZ: box.min.z, maxX: box.max.x, maxY: box.max.y, maxZ: box.max.z, kind: kind, label: label };
    colliders.push(c);
    var sx = Math.max(0.03, c.maxX - c.minX), sy = Math.max(0.03, c.maxY - c.minY), sz = Math.max(0.03, c.maxZ - c.minZ);
    var m = new T.Mesh(unitBox, colliderMat);
    m.position.set((c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, (c.minZ + c.maxZ) / 2);
    m.scale.set(sx, sy, sz); m.visible = false; m.matrixAutoUpdate = false;
    m.updateMatrix(); m.updateMatrixWorld(true);
    m.userData.collider = c;
    collisionRoot.add(m); colliderMeshes.push(m);
    return c;
  }
  function pushCyl(cx, cz, y0, y1, r, label) {
    var c = { cyl: true, cx: cx, cz: cz, r: r, minX: cx - r, maxX: cx + r, minZ: cz - r, maxZ: cz + r, minY: y0, maxY: y1, kind: 'cyl', label: label };
    colliders.push(c);
    var m = new T.Mesh(unitBox, colliderMat);
    m.position.set(cx, (y0 + y1) / 2, cz); m.scale.set(r * 2, Math.max(0.03, y1 - y0), r * 2);
    m.visible = false; m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true);
    m.userData.collider = c; collisionRoot.add(m); colliderMeshes.push(m);
    return c;
  }
  function pushTrunkBox(cx, cz, gy, r, h, label) {
    pushBox(new T.Box3(V3(cx - r, gy, cz - r), V3(cx + r, gy + h, cz + r)), 'trunk', label);
  }
  function addCarvedCollider(box, spec, ry, label) {
    var min = box.min, max = box.max, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2, h = max.y - min.y;
    /* this kit's arch pieces run along their local Z axis (long axis = Z);
       after rotation ry the long axis lies along world Z when |cos ry| is large */
    var spanZ = Math.abs(Math.cos(ry)) > 0.7;
    if (!spanZ) {
      var hw = (max.x - min.x) * spec.halfW, topY = min.y + h * spec.top;
      pushBox(new T.Box3(V3(min.x, min.y, min.z), V3(cx - hw, max.y, max.z)), 'arch-leg', label);
      pushBox(new T.Box3(V3(cx + hw, min.y, min.z), V3(max.x, max.y, max.z)), 'arch-leg', label);
      pushBox(new T.Box3(V3(cx - hw, topY, min.z), V3(cx + hw, max.y, max.z)), 'arch-lintel', label);
    } else {
      var hwz = (max.z - min.z) * spec.halfW, topYz = min.y + h * spec.top;
      pushBox(new T.Box3(V3(min.x, min.y, min.z), V3(max.x, max.y, cz - hwz)), 'arch-leg', label);
      pushBox(new T.Box3(V3(min.x, min.y, cz + hwz), V3(max.x, max.y, max.z)), 'arch-leg', label);
      pushBox(new T.Box3(V3(min.x, topYz, cz - hwz), V3(max.x, max.y, cz + hwz)), 'arch-lintel', label);
    }
  }

  function loadGLTF(url) {
    return new Promise(function (res, rej) {
      var ld = new T.GLTFLoader();
      ld.load(url, res, undefined, function (e) { rej(e || new Error('gltf load failed: ' + url)); });
    });
  }

  function placeGroup(g, gltfScene) {
    var src = gltfScene;
    if (g.pick) {
      var n = gltfScene.getObjectByName(g.pick);
      if (!n) { console.warn('[meadow] pick missing', g.pick); return; }
      src = n;
    }
    /* measure in clean local space */
    var probe = new T.Group();
    var inner0 = src.clone(true);
    inner0.position.set(0, 0, 0); inner0.quaternion.identity(); inner0.scale.set(1, 1, 1);
    probe.add(inner0); probe.updateMatrixWorld(true);
    var bb = new T.Box3().setFromObject(probe);
    if (bb.isEmpty()) return;
    var c = bb.getCenter(V3(0, 0, 0)), size = bb.getSize(V3(0, 0, 0));

    /* style once per material */
    var styled = new Set();
    src.traverse(function (o) {
      if (!o.isMesh) return;
      var m = o.material;
      if (!m || styled.has(m)) return;
      styled.add(m);
      var meshMats = Array.isArray(m) ? m : [m];
      meshMats.forEach(function (mm) {
        if (g.tint !== undefined) mm.color = new T.Color(g.tint);
        if (g.rough !== undefined) mm.roughness = clamp((mm.roughness === undefined ? 1 : mm.roughness) * g.rough, 0.05, 1.4);
        if (g.env !== undefined) mm.envMapIntensity = g.env;
        if (g.double) mm.side = T.DoubleSide;
        tuneMat(mm);
      });
    });
    var castOn = !!(g.cast && !g.noCast);
    src.traverse(function (o) { if (o.isMesh) { o.castShadow = castOn; o.receiveShadow = true; o.frustumCulled = true; } });

    /* ---- InstancedMesh path (dense foliage): one draw call per mesh ---- */
    if (g.instanced) {
      var probeI = new T.Group();
      var innerI = src.clone(true);
      innerI.position.set(-c.x, -bb.min.y, -c.z); innerI.quaternion.identity(); innerI.scale.set(1, 1, 1);
      probeI.add(innerI); probeI.updateMatrixWorld(true);
      var meshList = [];
      innerI.traverse(function (o) { if (o.isMesh) meshList.push(o); });
      var dummy = new T.Object3D(); dummy.rotation.order = 'YXZ';
      var mtx = new T.Matrix4();
      var live = g.instances.filter(function (it) { return (it.s === undefined ? 1 : it.s) > 0.001; });
      meshList.forEach(function (mo) {
        var rel = mo.matrixWorld.clone();
        var im = new T.InstancedMesh(mo.geometry, mo.material, live.length);
        im.castShadow = castOn; im.receiveShadow = true; im.frustumCulled = false;
        var tm = 0; if (mo.geometry.index) tm = mo.geometry.index.count / 3; else tm = mo.geometry.attributes.position.count / 3;
        for (var k = 0; k < live.length; k++) {
          var it = live[k], sc = it.s === undefined ? 1 : it.s;
          var gy = C.terrainH(it.x || 0, it.z || 0);
          dummy.position.set(it.x || 0, gy + (it.y || 0), it.z || 0);
          dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          mtx.multiplyMatrices(dummy.matrix, rel);
          im.setMatrixAt(k, mtx);
        }
        im.instanceMatrix.needsUpdate = true;
        im.name = 'inst|' + (g.pick || g.url) + '|' + scatterPlaced;
        scatterRoot.add(im); scatterPlaced++;
        scatterStats.tris += tm * live.length;
        tagZone(im, g.zone);
        if (g.liteSkip) im.userData.liteSkip = true;
        if (g.zone && im.computeBoundingSphere) { try { im.computeBoundingSphere(); im.frustumCulled = true; } catch (e) {} }
      });
      /* GIGA: 인스턴스별 충돌체 (trunk/rock 등) — g.colInst { cyl, f, h } */
      if (g.colInst) {
        var cs = g.colInst, maxXZ = Math.max(size.x, size.z);
        for (var ci = 0; ci < live.length; ci++) {
          var cit = live[ci], cs2 = cit.s === undefined ? 1 : cit.s;
          var cgy = C.terrainH(cit.x || 0, cit.z || 0) + (cit.y || 0);
          if (cs.cyl) pushCyl(cit.x || 0, cit.z || 0, cgy, cgy + size.y * cs.h * cs2, Math.max(0.16, maxXZ * cs.f * cs2), 'giga-inst');
          else pushBox(new T.Box3(V3((cit.x || 0) - size.x * cs.fx * cs2, cgy, (cit.z || 0) - size.z * cs.fz * cs2), V3((cit.x || 0) + size.x * cs.fx * cs2, cgy + size.y * cs.h * cs2, (cit.z || 0) + size.z * cs.fz * cs2)), 'prop', 'giga-inst');
        }
      }
      return;
    }

    g.instances.forEach(function (it) {
      var s = it.s === undefined ? 1 : it.s;
      if (!(s > 0.001)) return;
      var wrap = new T.Group();
      var inner = src.clone(true);
      inner.position.set(-c.x, -bb.min.y, -c.z);
      inner.quaternion.identity(); inner.scale.set(1, 1, 1);
      wrap.add(inner);
      wrap.scale.setScalar(s);
      wrap.rotation.order = 'YXZ';
      wrap.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      var gy = C.terrainH(it.x || 0, it.z || 0);
      wrap.position.set(it.x || 0, gy + (it.y || 0), it.z || 0);
      wrap.name = 'sc|' + (g.url || '') + '|' + scatterPlaced;
      wrap.updateMatrixWorld(true);
      scatterRoot.add(wrap);
      scatterPlaced++;
      tagZone(wrap, g.zone);
      if (g.liteSkip) wrap.userData.liteSkip = true;
      if (!it.noCol && !g.noCol) {
        if (g.trunk !== undefined) {
          var hy = Math.min(size.y * s, 2.4);
          pushTrunkBox(wrap.position.x, wrap.position.z, gy, Math.max(0.22, g.trunk * s), hy, g.url);
        } else if (g.cyl) {
          pushCyl(wrap.position.x, wrap.position.z, gy, gy + size.y * s, Math.max(size.x, size.z) * s * 0.5, g.url);
        } else {
          var box = new T.Box3().setFromObject(wrap);
          if (!box.isEmpty()) {
            if (g.carve) addCarvedCollider(box, g.carve, it.ry || 0, g.url); else pushBox(box, 'prop', g.url);
          }
        }
      }
      /* triangle count bookkeeping */
      var tris = 0;
      inner.traverse(function (o) { if (o.isMesh && o.geometry && o.geometry.index) tris += o.geometry.index.count / 3; else if (o.isMesh && o.geometry) tris += o.geometry.attributes.position.count / 3; });
      scatterStats.tris += tris * s * s * 0 + tris;
    });
  }

  /* GIGA: 구역별 노드 묶음 (모바일 자동 컬링 · 감사 통계용) */
  var zoneNodes = {};
  function tagZone(obj, zone) {
    if (!zone) return;
    obj.userData.zone = zone;
    (zoneNodes[zone] = zoneNodes[zone] || []).push(obj);
  }

  var gltfSources = {};   /* Round 5: clean source scenes kept for the decorate palette */
  var scatterReady = (function () {
    var list = C.scatter || [];
    var cache = {};
    return Promise.all(list.map(function (g) {
      var p = cache[g.url] || (cache[g.url] = loadGLTF(g.url));
      return p.then(function (gltf) { if (!gltfSources[g.url]) gltfSources[g.url] = gltf.scene; placeGroup(g, gltf.scene); }).catch(function (e) { console.warn('[meadow] scatter fail', g.url, e); });
    })).then(function () { return true; });
  })();

  /* =====================================================================
     GIGA 확장 — 절차적 구조물(giga.build.js) · 구역 자동 컬링 · 프레임 틱
     ===================================================================== */
  var gigaTick = null;
  var gigaReady = Promise.resolve(true);
  if (window.GIGA && window.GIGA.build) {
    try {
      gigaReady = window.GIGA.build({
        scene: scene, terrainH: C.terrainH, maxAniso: MAX_ANISO,
        colBox: function (minX, minZ, maxX, maxZ, y0, y1, label) { pushBox(new T.Box3(V3(minX, y0, minZ), V3(maxX, y1, maxZ)), 'prop', label || 'giga'); },
        colCyl: function (cx, cz, r, y0, y1, label) { pushCyl(cx, cz, y0, y1, r, label || 'giga'); },
        onTick: function (fn) { gigaTick = fn; }
      });
    } catch (e) { console.warn('[meadow] giga build failed', e); }
  }
  var FORCE_FULL = QS.get('full') === '1';
  var zoneDefs = null, zoneVis = {}, cullTick = 0;
  function initZoneDefs() {
    zoneDefs = {};
    var D = C.gigaDistricts || [];
    for (var i = 0; i < D.length; i++) zoneDefs[D[i].id] = { cx: D[i].cx, cz: D[i].cz, r: D[i].r };
    zoneDefs.M = { cx: 0, cz: 0, r: 132 };
  }
  var zoneMode = -1;
  function updateZoneCulling(force) {
    if (!zoneDefs || !C.gigaDistricts || FORCE_FULL) return;
    var camX = camera.position.x, camZ = camera.position.z;
    var ov = C.camera.overview || {};
    var zoomedOut = orbit.dist > (ov.from === undefined ? 30 : ov.from) + 4;
    /* 0 = 전체 표시 / 1 = 모바일·저사양: 카메라 주변 구역만 / 2 = 모바일·저사양 조감: 소품 레이어 숨김 */
    var mode = LITE ? (zoomedOut ? 2 : 1) : 0;
    for (var id in zoneNodes) {
      var z = zoneDefs[id]; if (!z) continue;
      var d = Math.hypot(camX - z.cx, camZ - z.cz);
      var arr = zoneNodes[id];
      for (var i = 0; i < arr.length; i++) {
        var o = arr[i], vis = true;
        if (mode === 1) vis = d < z.r + 48;
        else if (mode === 2) vis = !o.userData.liteSkip;
        if (o.visible !== vis) o.visible = vis;
      }
    }
    zoneMode = mode;
  }

  /* =====================================================================
     LIGHTS — sun aligned to HDRI sun + hemi + bounce + point lights
     ===================================================================== */
  var sunDir = V3(C.sky.sunDir[0], C.sky.sunDir[1], C.sky.sunDir[2]).normalize();
  var hemi = new T.HemisphereLight(C.hemi.sky, C.hemi.ground, C.hemi.intensity); scene.add(hemi);
  var sunLight = new T.DirectionalLight(C.sun.color, C.sun.intensity); scene.add(sunLight); scene.add(sunLight.target);
  sunLight.castShadow = true;
  var SHADOW_SIZE = LITE ? Math.min(1024, C.sun.shadowSize || 2048) : (C.sun.shadowSize || 2048);
  sunLight.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  var SR = C.sun.shadowRange || 32;
  sunLight.shadow.camera.near = 4; sunLight.shadow.camera.far = 120;
  sunLight.shadow.camera.left = -SR; sunLight.shadow.camera.right = SR; sunLight.shadow.camera.top = SR; sunLight.shadow.camera.bottom = -SR;
  sunLight.shadow.bias = C.sun.bias || -0.0008; sunLight.shadow.normalBias = C.sun.normalBias || 0.035; sunLight.shadow.radius = C.sun.radius || 2.0;
  /* After: 같은 태양 라이트를 24~28m Tight Player-Following Shadow(texel-snap)로 전환 */
  if (GFX) {
    tightShadow = GFX.createTightShadow({
      light: sunLight, scene: scene,
      size: Math.min(28, GFX.tier.shadowBox), mapSize: GFX.tier.shadowSize,
      softness: GFX.tier.softness, near: 2, far: 150, distance: 70,
      bias: C.sun.bias || -0.0008, normalBias: C.sun.normalBias || 0.035
    });
  }
  var bounceLight = new T.DirectionalLight(C.bounce.color, C.bounce.intensity); bounceLight.position.set(-sunDir.x * 20, 8, -sunDir.z * 20); scene.add(bounceLight); scene.add(bounceLight.target);

  var pointLights = [];
  (C.pointLights || []).forEach(function (pl, i) {
    var l = new T.PointLight(pl.color, pl.intensity, pl.dist, pl.decay);
    l.position.set(pl.pos[0], pl.pos[1], pl.pos[2]); l.userData = { base: pl.intensity, flicker: pl.flicker || 0, seed: i * 1.73, key: pl.key };
    scene.add(l); pointLights.push(l);
  });

  /* =====================================================================
     VFX — sprite drift fields (glow · spark · smoke · flame_atlas · leaf_atlas)
     ===================================================================== */
  var vfxTex = {};
  var vfxReady = (function () {
    var files = (C.vfx && C.vfx.files) || {};
    var tl = new T.TextureLoader();
    return Promise.all(Object.keys(files).map(function (k) {
      return new Promise(function (res) {
        tl.load(C.vfx.base + files[k], function (t) { t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(4, MAX_ANISO); t.needsUpdate = true; vfxTex[k] = t; res(true); }, undefined, function () { console.warn('[meadow] vfx missing', k); res(false); });
      });
    })).then(function () { return true; });
  })();

  var glows = [];
  function buildGlows() {
    (C.glows || []).forEach(function (g, i) {
      var m = new T.SpriteMaterial({ map: vfxTex.glow || null, color: g.color, transparent: true, opacity: g.opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
      var s = new T.Sprite(m);
      s.position.set(g.pos[0], g.pos[1], g.pos[2]); s.scale.setScalar(g.scale);
      s.userData = { baseScale: g.scale, baseOp: g.opacity, seed: i * 1.37, key: g.key };
      s.renderOrder = 6; scene.add(s); glows.push(s);
    });
  }

  /* generic sprite-point drift field (smoke plume / motes / hearth flames) */
  var driftFields = [];
  function createDriftField(cfg) {
    var count = cfg.count || 40;
    var geo = new T.BufferGeometry();
    var pos = new Float32Array(count * 3), seed = new Float32Array(count * 4), size = new Float32Array(count);
    var b = cfg.box, vortex = cfg.mode === 'vortex', srcs = cfg.sources || [[0, 0]];
    for (var i = 0; i < count; i++) {
      if (vortex) {
        var src = srcs[Math.floor(Math.random() * srcs.length)];
        pos[i * 3] = src[0] + (Math.random() - 0.5) * 0.34;
        pos[i * 3 + 1] = b.y[0] + Math.random() * (b.y[1] - b.y[0]);
        pos[i * 3 + 2] = src[1] + (Math.random() - 0.5) * 0.34;
      } else {
        pos[i * 3] = lerp(b.x[0], b.x[1], Math.random());
        pos[i * 3 + 1] = lerp(b.y[0], b.y[1], Math.random());
        pos[i * 3 + 2] = lerp(b.z[0], b.z[1], Math.random());
      }
      seed[i * 4] = Math.random(); seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = Math.random();
      size[i] = 0.6 + Math.random() * 0.8;
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
    geo.setAttribute('aSize', new T.BufferAttribute(size, 1));
    geo.boundingSphere = new T.Sphere(V3(0, 2, 0), 200);
    var atlas = cfg.atlas || [1, 0];
    var mat = new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uProjScale: { value: 900 }, uSize: { value: cfg.size || 0.1 }, uMaxPx: { value: cfg.maxPx || 180 },
        uSwirl: { value: cfg.swirl === undefined ? 0.25 : cfg.swirl }, uFreq: { value: cfg.freq === undefined ? 1.2 : cfg.freq },
        uMode: { value: vortex ? 1 : 0 }, uSpin: { value: cfg.spin === undefined ? 1.1 : cfg.spin }, uRise: { value: cfg.rise === undefined ? 1.4 : cfg.rise },
        uAtlas: { value: new T.Vector2(atlas[0] || 1, atlas[1] || 0) },
        uWind: { value: new T.Vector3().fromArray(cfg.wind || [0, 0, 0]) },
        uBoxMin: { value: new T.Vector3(b.x[0], b.y[0], b.z[0]) }, uBoxSize: { value: new T.Vector3(Math.max(0.01, b.x[1] - b.x[0]), Math.max(0.01, b.y[1] - b.y[0]), Math.max(0.01, b.z[1] - b.z[0])) },
        uTex: { value: vfxTex[cfg.tex] || null }, uColor: { value: new T.Color(cfg.color === undefined ? 0xffffff : cfg.color) },
        uOpacity: { value: cfg.opacity === undefined ? 0.6 : cfg.opacity }, uTwinkle: { value: cfg.twinkle ? 1 : 0 }, uHDR: { value: cfg.hdr || 1.0 }
      },
      vertexShader: [
        'uniform float uTime, uProjScale, uSize, uMaxPx, uSwirl, uFreq, uMode, uSpin, uRise;',
        'uniform vec3 uWind, uBoxMin, uBoxSize;',
        'attribute vec4 aSeed; attribute float aSize;',
        'varying vec4 vSeed; varying float vFade; varying float vMode;',
        'void main(){',
        '  vec3 p = position; float t = uTime; vec4 sd = aSeed; float fade = 1.0;',
        '  if (uMode < 0.5) {',
        '    vec3 q = p + uWind * t * (0.65 + sd.y * 0.7);',
        '    vec3 f = (q - uBoxMin) / uBoxSize; f = fract(f); q = uBoxMin + f * uBoxSize;',
        '    float ph = sd.x * 6.28318; float sp = uFreq * (0.55 + sd.y * 0.9);',
        '    q.x += sin(t * sp + ph + p.z * 0.33) * uSwirl;',
        '    q.y += sin(t * sp * 0.83 + ph * 1.7 + p.x * 0.27) * uSwirl * 0.6;',
        '    q.z += cos(t * sp * 0.71 + ph * 0.6 + p.y * 0.23) * uSwirl * 0.7;',
        '    fade = smoothstep(0.0, 0.10, f.y) * (1.0 - smoothstep(0.72, 1.0, f.y))',
        '         * smoothstep(0.0, 0.08, f.x) * (1.0 - smoothstep(0.92, 1.0, f.x))',
        '         * smoothstep(0.0, 0.08, f.z) * (1.0 - smoothstep(0.92, 1.0, f.z));',
        '    p = q;',
        '  } else {',
        '    float ang = sd.y * 6.28318 + t * uSpin * (0.55 + sd.z * 0.9);',
        '    float h = fract((p.y - uBoxMin.y) / uBoxSize.y + t * uRise * (0.45 + sd.w * 0.9) / uBoxSize.y);',
        '    float yy = h * uBoxSize.y;',
        '    float rad = (0.10 + sd.z * 0.80) * uSwirl * (0.45 + 0.65 * h);',
        '    p.x = position.x + cos(ang) * rad + sin(yy * 5.0 + sd.y * 12.0) * 0.035;',
        '    p.z = position.z + sin(ang) * rad + cos(yy * 4.2 + sd.z * 9.0) * 0.035;',
        '    p.y = uBoxMin.y + yy;',
        '    fade = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.50, 1.0, h));',
        '  }',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float dist = max(0.3, -mv.z);',
        '  float rot = sd.w * 6.28318 + t * (sd.z - 0.5) * 0.9;',
        '  if (uMode > 0.5) rot = (sd.w - 0.5) * 0.42 + sin(t * (1.6 + sd.x * 2.2) + sd.y * 6.28318) * 0.24;',
        '  vSeed = vec4(sd.x, sd.y, rot, sd.z); vFade = fade; vMode = uMode;',
        '  gl_PointSize = clamp(uSize * aSize * uProjScale / dist, 1.0, uMaxPx);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uTex; uniform vec3 uColor; uniform float uOpacity, uTwinkle, uTime, uHDR; uniform vec2 uAtlas;',
        'varying vec4 vSeed; varying float vFade; varying float vMode;',
        'void main(){',
        '  vec2 uv = gl_PointCoord - 0.5;',
        '  float c = cos(vSeed.z), s = sin(vSeed.z);',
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
      blending: cfg.additive ? T.AdditiveBlending : T.NormalBlending
    });
    var pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = cfg.renderOrder || 6;
    scene.add(pts); driftFields.push({ pts: pts, mat: mat });
  }

  /* leaf_atlas (2x2 leaves) — wind-blown leaves across the meadow */
  var leafFields = [];
  function createLeafField(cfg) {
    var count = cfg.count || 40, b = cfg.box;
    var geo = new T.BufferGeometry();
    var pos = new Float32Array(count * 3), seed = new Float32Array(count * 4), size = new Float32Array(count);
    for (var i = 0; i < count; i++) {
      pos[i * 3] = lerp(b.x[0], b.x[1], Math.random()); pos[i * 3 + 1] = lerp(b.y[0], b.y[1], Math.random()); pos[i * 3 + 2] = lerp(b.z[0], b.z[1], Math.random());
      seed[i * 4] = Math.random(); seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = Math.random();
      size[i] = 0.7 + Math.random() * 0.7;
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
    geo.setAttribute('aSize', new T.BufferAttribute(size, 1));
    geo.boundingSphere = new T.Sphere(V3(0, 2, 0), 200);
    var mat = new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uProjScale: { value: 900 }, uSize: { value: cfg.size || 0.12 }, uMaxPx: { value: 64 },
        uWind: { value: new T.Vector3().fromArray(cfg.wind || [1.2, 0.06, 0.3]) },
        uBoxMin: { value: new T.Vector3(b.x[0], b.y[0], b.z[0]) }, uBoxSize: { value: new T.Vector3(b.x[1] - b.x[0], b.y[1] - b.y[0], b.z[1] - b.z[0]) },
        uTex: { value: vfxTex.leaf || null }, uOpacity: { value: cfg.opacity === undefined ? 0.85 : cfg.opacity },
        uColorA: { value: new T.Color(0xc7d06a) }, uColorB: { value: new T.Color(0xe0a94a) }
      },
      vertexShader: [
        'uniform float uTime, uProjScale, uSize; uniform vec3 uWind, uBoxMin, uBoxSize;',
        'attribute vec4 aSeed; attribute float aSize;',
        'varying vec4 vSeed; varying float vFade; varying float vMix;',
        'void main(){',
        '  float t = uTime; vec4 sd = aSeed; vec3 p = position;',
        '  vec3 q = p + uWind * t * (0.6 + sd.y * 0.8);',
        '  vec3 f = (q - uBoxMin) / uBoxSize; f = fract(f); q = uBoxMin + f * uBoxSize;',
        '  float ph = sd.x * 6.28318; float sp = 1.1 * (0.6 + sd.w * 0.8);',
        '  q.x += sin(t * sp + ph) * 0.42; q.y += sin(t * sp * 1.3 + ph * 1.7) * 0.30 - f.y * 0.0; q.z += cos(t * sp * 0.9 + ph) * 0.34;',
        '  vFade = smoothstep(0.0, 0.06, f.x) * (1.0 - smoothstep(0.94, 1.0, f.x)) * smoothstep(0.0, 0.12, f.y) * (1.0 - smoothstep(0.75, 1.0, f.y)) * smoothstep(0.0, 0.06, f.z) * (1.0 - smoothstep(0.94, 1.0, f.z));',
        '  float dist = max(0.5, -(modelViewMatrix * vec4(q, 1.0)).z);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);',
        '  vSeed = vec4(sd.x, sd.y, sd.w * 6.28318 + t * (sd.z - 0.5) * 2.4, floor(sd.w * 3.999));',
        '  vMix = fract(sd.z * 7.13);',
        '  gl_PointSize = clamp(uSize * aSize * uProjScale / dist, 2.0, 44.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uTex; uniform float uOpacity; uniform vec3 uColorA, uColorB;',
        'varying vec4 vSeed; varying float vFade; varying float vMix;',
        'void main(){',
        '  vec2 uv = gl_PointCoord - 0.5; float c = cos(vSeed.z), s = sin(vSeed.z);',
        '  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;',
        '  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;',
        '  float idx = vSeed.w; float col = mod(idx, 2.0); float row = floor(idx / 2.0);',
        '  vec2 auv = (uv + vec2(col, 1.0 - row)) * 0.5;',
        '  vec4 tx = texture2D(uTex, auv);',
        '  float a = tx.a * uOpacity * vFade;',
        '  if (a < 0.01) discard;',
        '  vec3 col3 = mix(uColorA, uColorB, vMix);',
        '  gl_FragColor = vec4(tx.rgb * col3 * 1.35, a);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, depthTest: true, toneMapped: false, blending: T.NormalBlending, side: T.DoubleSide
    });
    var pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 8;
    scene.add(pts); leafFields.push({ pts: pts, mat: mat });
  }

  function addHearthFire(F, k) {
    var fx = F.x, fy = F.y, fz = F.z;
    var fh = F.flameH || 0.95, K = F.k || 1;
    /* hearth flames — flame atlas rising out of the stone fire pit */
    if (vfxTex.flame) {
      createDriftField({
        mode: 'vortex', count: k.count, sources: [[fx, fz]],
        box: { x: [fx, fx], y: [fy + 0.04, fy + fh], z: [fz, fz] },
        tex: 'flame', atlas: [2, 4.6], size: 0.66 * K, opacity: 0.94, color: 0xff983e,
        additive: true, hdr: 1.8, swirl: 0.34 * K, spin: 0.8, rise: 1.65, maxPx: 190, renderOrder: 9
      });
    }
    /* rising smoke wisp from the hearth (restrained, starts above the flame tip) */
    createDriftField({ box: { x: [fx - 0.10 * K, fx + 0.10 * K], y: [fy + fh - 0.10, fy + 3.2 + (K - 1) * 1.6], z: [fz - 0.10 * K, fz + 0.10 * K] }, count: k.smoke, size: 0.62 * K, swirl: 0.08 * K, freq: 0.5, wind: [0.32, 0.55, 0.07], tex: 'smoke', color: 0xe9e6e0, opacity: 0.09, hdr: 0.95, additive: false, maxPx: 150, renderOrder: 5 });
    /* embers */
    createDriftField({ box: { x: [fx - 0.12 * K, fx + 0.12 * K], y: [fy + 0.20, fy + 2.05 * K], z: [fz - 0.12 * K, fz + 0.12 * K] }, count: k.embers, size: 0.05 * K, swirl: 0.17 * K, freq: 1.5, wind: [0.16, 0.52, 0.04], tex: 'spark', color: 0xffb066, opacity: 0.9, hdr: 2.6, additive: true, twinkle: true, maxPx: 30, renderOrder: 9 });
  }
  function buildVfx() {
    addHearthFire(C.fire, { count: 22, smoke: 6, embers: 18 });
    if (C.campFire) addHearthFire(C.campFire, { count: 30, smoke: 8, embers: 24 });
    /* pollen / seed motes drifting over the plaza & meadow */
    createDriftField({ box: { x: [-22, 22], y: [0.35, 2.6], z: [-22, 22] }, count: 36, size: 0.055, swirl: 0.30, freq: 0.55, wind: [0.32, 0.04, 0.1], tex: 'glow', color: 0xfff2c4, opacity: 0.5, hdr: 1.5, additive: true, twinkle: true, maxPx: 22, renderOrder: 9 });
    /* wind-blown leaves from the west */
    createLeafField({ box: { x: [-24, 24], y: [0.25, 4.2], z: [-20, 24] }, count: 30, size: 0.075, wind: [1.25, 0.05, 0.28], opacity: 0.62 });
  }

  /* =====================================================================
     HEROINE — Silver Mage rigged GLB (facing +Z), built-in clips Idle / Walk / Jog
     ===================================================================== */
  var H = C.hero;
  var heroRoot = new T.Group(); heroRoot.rotation.order = 'YXZ'; scene.add(heroRoot);
  var heroModel = null, mixer = null, actIdle = null, actWalk = null, actRun = null;
  var heroPos = { x: C.spawn.x, z: C.spawn.z };
  var heroY = C.terrainH(heroPos.x, heroPos.z);
  var heroYaw = C.spawn.yaw, curSpeed = 0, animSpeed = 0;
  var wI = 1, wW = 0, wR = 0;
  var heroInfo = { clips: [], height: H.height || 1.80, facing: H.facingAxis, footOffset: H.footOffset || 0 };
  var heroReady = loadGLTF(H.url).then(function (gltf) {
    heroModel = gltf.scene;
    heroModel.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
      if (o.material) { o.material.envMapIntensity = 1.0; tuneMat(o.material); }
      if (o.geometry && !o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    });
    /* 발바닥 접지 보정: Idle에서 밑창이 지면 아래로 1.86 cm 파묻히므로 모델만 +0.019 m 올림 */
    heroModel.position.y = H.footOffset || 0;
    heroRoot.add(heroModel);
    if (GFX) gfxRim.hero = GFX.applyRimLight(heroModel, 0xcfe6ff, 0.20, { power: 3.0 });   // Silver Mage Rim Light 0.20 (코트 색감 유지)
    heroRoot.position.set(heroPos.x, heroY, heroPos.z); heroRoot.rotation.y = heroYaw;
    heroModel.updateMatrixWorld(true);
    var bb = new T.Box3().setFromObject(heroModel);
    heroInfo.height = +(bb.max.y - bb.min.y).toFixed(3);
    heroInfo.width = +(bb.max.x - bb.min.x).toFixed(3);
    heroInfo.depth = +(bb.max.z - bb.min.z).toFixed(3);
    heroInfo.minY = +bb.min.y.toFixed(3);
    mixer = new T.AnimationMixer(heroModel);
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
     ROUND 6 — 살아 움직이는 사슴 2마리 (꽃언덕) + 마법 포털 (01 ↔ 02 ↔ 03)
     ===================================================================== */
  var deers = [];
  var deerReady = (function () {
    var list = C.deers || [];
    if (!list.length) return Promise.resolve(false);
    var jobs = list.map(function (d, i) {
      /* 같은 GLB를 개체마다 따로 파싱해 스켈레톤·믹서를 완전히 독립시킨다 */
      return loadGLTF(d.url).then(function (gltf) {
        var model = gltf.scene;
        var gy = C.terrainH(d.x, d.z);
        var wrap = new T.Group(); wrap.name = 'deer:' + i;
        wrap.position.set(d.x, gy, d.z); wrap.rotation.y = d.rotY || 0;
        wrap.scale.setScalar(d.scale || 1);
        model.traverse(function (o) {
          if (!o.isMesh) return;
          o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true;
          if (o.material) { o.material.envMapIntensity = 1.0; tuneMat(o.material); }
          if (o.geometry && !o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        });
        wrap.add(model); scene.add(wrap); wrap.updateMatrixWorld(true);
        var mixer = new T.AnimationMixer(model);
        var clipMap = {};
        gltf.animations.forEach(function (c) { clipMap[c.name.toLowerCase()] = c; });
        var seq = (d.clips && d.clips.length ? d.clips : ['Idle', 'LookAround', 'Eat']);
        var acts = [];
        seq.forEach(function (nm) {
          var c = clipMap[String(nm).toLowerCase()];
          if (!c) return;
          var a = mixer.clipAction(c); a.enabled = true; a.setLoop(T.LoopRepeat, Infinity);
          acts.push({ a: a, dur: c.duration || 3 });
        });
        if (!acts.length) return false;
        acts.forEach(function (x) { x.a.play(); x.a.setEffectiveWeight(0); });
        var startAt = (d.startAt || 0) % acts.length;
        var wts = acts.map(function () { return 0; });
        wts[startAt] = 1; acts[startAt].a.setEffectiveWeight(1);
        var st = { wrap: wrap, mixer: mixer, acts: acts, wts: wts, cur: startAt, t: 0, dur: acts[startAt].dur * 0.9, x: d.x, z: d.z, y: gy, scale: d.scale || 1 };
        deers.push(st);
        /* 위치 고정 · 몸통 앞뒤 2원 콜라이더 → 주인공 관통 0 */
        var fx = Math.sin(d.rotY || 0), fz = Math.cos(d.rotY || 0), sc = d.scale || 1;
        pushCyl(d.x + fx * 0.34 * sc, d.z + fz * 0.34 * sc, gy, gy + 1.55 * sc, 0.40 * sc, 'deer');
        pushCyl(d.x - fx * 0.34 * sc, d.z - fz * 0.34 * sc, gy, gy + 1.55 * sc, 0.40 * sc, 'deer');
        return true;
      }).catch(function (e) { console.warn('[meadow] deer fail', e); return false; });
    });
    return Promise.all(jobs).then(function () { return true; });
  })();
  function updateDeers(dt) {
    for (var i = 0; i < deers.length; i++) {
      var d = deers[i];
      d.t += dt;
      if (d.t >= d.dur) {
        var ni = (d.cur + 1) % d.acts.length, next = d.acts[ni];
        next.a.reset().play();
        d.cur = ni; d.t = 0;
        d.dur = next.dur * (0.9 + 0.2 * (((i * 3 + ni) % 3) / 3));
      }
      /* 수동 크로스페이드: 현재 클립 1, 나머지 0 으로 가중치를 부드럽게 보간 */
      for (var k = 0; k < d.acts.length; k++) {
        var target = (k === d.cur) ? 1 : 0;
        d.wts[k] = damp(d.wts[k], target, 5.5, dt);
        if (d.wts[k] < 0.002) d.wts[k] = 0;
        d.acts[k].a.setEffectiveWeight(d.wts[k]);
      }
      d.mixer.update(dt);
    }
  }

  var portalSystem = (window.WorldPortal && C.portals && C.portals.length) ? window.WorldPortal.create({
    THREE: T, scene: scene, portals: C.portals, url: 'vendor/scene/portal_magic.glb',
    terrainH: function (x, z) { return C.terrainH(x, z); },
    getHero: function () { return heroPos; },
    getGlowTex: function () { return vfxTex.glow; },
    maxAniso: MAX_ANISO,
    addCollider: function (x0, y0, z0, x1, y1, z1, label) { pushBox(new T.Box3(V3(x0, y0, z0), V3(x1, y1, z1)), 'portal', label); },
    canPrompt: function () { return W.mode === 'explore' && !editorActive() && activeIdx < 0; },
    canEnter: function () { return W.mode === 'explore' && !editorActive() && activeIdx < 0; },
    walkTo: function (x, z) {
      if (!inBounds(x, z)) return false;
      if (blockedAt(x, z, 0.42)) return false;
      setDest({ x: x, z: z });
      return true;
    }
  }) : null;
  var portalReady = portalSystem ? vfxReady.then(function () { return portalSystem.init(); }) : Promise.resolve(false);

  /* =====================================================================
     RECORDS — Raycaster proxy boxes, halo sprites, floating pins, drawer
     ===================================================================== */
  var recordProxies = [], recordHalos = [], recordMarkers = [];
  var recordRoot = new T.Group(); recordRoot.name = 'records'; scene.add(recordRoot);
  var hoverIdx = -1, activeIdx = -1;
  var ui = {};
  var discovered = {};
  var state = { hoverLm: null, discovered: discovered };

  function buildRecords() {
    (C.records || []).forEach(function (r, i) {
      var pr = r.proxy;
      var pm = new T.Mesh(unitBox, new T.MeshBasicMaterial({ visible: false }));
      pm.position.set(pr.x, pr.y, pr.z); pm.scale.set(pr.w, pr.h, pr.d);
      pm.updateMatrixWorld(true); pm.userData.recordIndex = i;
      recordRoot.add(pm); recordProxies.push(pm);

      var hmat = new T.SpriteMaterial({ map: vfxTex.glow || null, color: r.haloColor || 0xffd28a, transparent: true, opacity: 0.22, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
      var hs = new T.Sprite(hmat);
      hs.position.set(r.halo[0], r.halo[1], r.halo[2]); hs.scale.setScalar(r.haloScale || 2.4); hs.renderOrder = 7;
      hs.userData = { baseScale: r.haloScale || 2.4, seed: i * 1.9 };
      scene.add(hs); recordHalos.push(hs);

      var b = doc.createElement('button');
      b.type = 'button'; b.className = 'pin'; b.dataset.id = r.id;
      b.setAttribute('aria-label', r.tag + ' ' + r.title);
      b.innerHTML = '<span class="pin-dot"><b>' + r.num + '</b></span><span class="pin-lbl">' + r.title + '</span>';
      b.addEventListener('click', function (ev) { ev.stopPropagation(); if (W.mode === 'explore' || W.mode === 'intro') openDrawer(i); });
      b.addEventListener('pointerenter', function () { hoverIdx = i; });
      b.addEventListener('pointerleave', function () { if (hoverIdx === i) hoverIdx = -1; });
      ui.pins.appendChild(b); recordMarkers.push(b);
    });
  }

  function openDrawer(idx) {
    var i = typeof idx === 'number' ? idx : -1;
    if (i < 0) { for (var k = 0; k < C.records.length; k++) if (C.records[k].id === idx) i = k; }
    var r = C.records[i]; if (!r) return;
    activeIdx = i; hoverIdx = i;
    var facts = [['[위치]', r.area], ['[번호]', '[기록 ' + r.num + ' · ' + C.records.length + '곳 중]']];
    /* 학습 스테이션(edu.station.js) 연동 — 이 기록이 속한 구역의 학습 단원을 바로 연다 */
    var eduZid = r.eduZone || null, eduHtml = '';
    if (eduZid && window.EduStation) {
      var dz = null, dl = C.gigaDistricts || [];
      for (var q = 0; q < dl.length; q++) { if (dl[q].id === eduZid) { dz = dl[q]; break; } }
      var eduDone = false;
      try { var es = window.EduStation.getState(); eduDone = !!(es && es.completed && es.completed[eduZid]); } catch (e) {}
      eduHtml = '<button type="button" class="drawer-edu' + (eduDone ? ' is-done' : '') + '" data-edu-zone="' + eduZid + '" aria-label="' + (dz ? dz.name : eduZid) + ' 구역 학습 단원 열기">' +
        '<span class="de-ico" aria-hidden="true">' + (eduDone ? '✓' : '📚') + '</span>' +
        '<span class="de-tx"><b>' + (eduDone ? '[학습 완료 · 다시 보기]' : '[학습 단원 열기]') + '</b><em>' + (dz ? dz.name : eduZid) + ' 구역 ' + eduZid + '</em></span>' +
        '<span class="de-arrow" aria-hidden="true">→</span></button>';
    }
    ui.drawerBody.innerHTML =
      '<p class="d-kick"><i></i>' + r.tag + '</p>' +
      '<h2 class="d-title">' + r.title + '</h2>' +
      '<p class="d-en">' + (r.en || r.area) + '</p>' +
      '<p class="d-body">' + r.desc + '</p>' +
      (r.points || []).map(function (p) { return '<p class="d-body d-body--soft">' + p + '</p>'; }).join('') +
      '<dl class="d-facts">' + facts.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>'; }).join('') + '</dl>' +
      eduHtml +
      '<p class="d-hint">' + (r.lore || '') + '</p>' +
      '<p class="d-hint">' + C.copy.drawer.hint + '</p>';
    ui.drawer.classList.add('is-open');
    ui.drawer.setAttribute('aria-hidden', 'false');
    doc.body.classList.add('drawer-open');
    discovered[r.id] = true;
    updateProgress();
    recordMarkers.forEach(function (m, k) { m.classList.toggle('is-active', k === i); m.classList.toggle('is-seen', !!discovered[m.dataset.id]); });
  }
  function closeDrawer() {
    activeIdx = -1;
    if (ui.drawer) { ui.drawer.classList.remove('is-open'); ui.drawer.setAttribute('aria-hidden', 'true'); }
    doc.body.classList.remove('drawer-open');
    recordMarkers.forEach(function (m) { m.classList.remove('is-active'); });
  }
  function updateProgress() {
    var n = Object.keys(discovered).length;
    if (ui.discovered) ui.discovered.textContent = n + ' / ' + C.records.length;
  }

  /* =====================================================================
     INPUT — keys, pointer orbit, hover Raycaster, floor click-to-move, wheel
     ===================================================================== */
  var keys = { w: 0, a: 0, s: 0, d: 0, run: 0 };
  var orbit = { theta: C.camera.theta, phi: C.camera.phi, dist: C.camera.dist };
  var dest = null;
  var destMarker = null;
  var raycaster = new T.Raycaster();
  var pointer = { x: 0, y: 0, down: false, dragging: false, id: -1, startX: 0, startY: 0, lastX: 0, lastY: 0, type: 'mouse' };
  var ndc = new T.Vector2();

  function setDest(p) {
    dest = p;
    if (destMarker) {
      destMarker.visible = !!p;
      if (p) destMarker.position.set(p.x, C.terrainH(p.x, p.z) + 0.07, p.z);
    }
  }
  function inBounds(x, z) { return x * x + z * z <= (C.bounds.radius) * (C.bounds.radius); }
  function clampBounds(x, z) {
    var r = Math.sqrt(x * x + z * z), R = C.bounds.radius;
    if (r > R) { x = x / r * R; z = z / r * R; }
    return { x: x, z: z };
  }
  function setPointerFromEvent(e) {
    var r = canvas.getBoundingClientRect();
    pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
    ndc.x = (pointer.x / r.width) * 2 - 1; ndc.y = -(pointer.y / r.height) * 2 + 1;
  }
  function pickRecord() {
    if (!recordProxies.length) return -1;
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = 140;
    var hits = raycaster.intersectObjects(recordProxies, false);
    return hits.length ? hits[0].object.userData.recordIndex : -1;
  }
  function pickGround() {
    raycaster.setFromCamera(ndc, camera);
    var o = raycaster.ray.origin, d = raycaster.ray.direction;
    if (d.y > -0.02) return null;
    var t = -o.y / d.y; if (t < 0 || t > 140) return null;
    /* 눌린 지점의 지형 높이를 4회 반복해 보정 (언덕 위 클릭 오차 제거) */
    for (var it = 0; it < 4; it++) {
      var hx0 = o.x + d.x * t, hz0 = o.z + d.z * t;
      var hy0 = C.terrainH(hx0, hz0);
      var t2 = (hy0 - o.y) / d.y;
      if (t2 > 0 && t2 < 140) t = t2; else break;
    }
    var px = o.x + d.x * t, pz = o.z + d.z * t;
    var cb = clampBounds(px, pz); px = cb.x; pz = cb.z;
    if (!blockedAt(px, pz, 0.42)) return { x: px, z: pz };
    for (var rr = 0.6; rr <= 2.4; rr += 0.35) {
      for (var k = 0; k < 12; k++) {
        var a = k / 12 * Math.PI * 2;
        var qx = px + Math.cos(a) * rr, qz = pz + Math.sin(a) * rr;
        if (inBounds(qx, qz) && !blockedAt(qx, qz, 0.42)) return { x: qx, z: qz };
      }
    }
    return null;
  }

  function pointerSlop(e) { return (pointer.type === 'touch' || (e && e.pointerType === 'touch')) ? 12 : 8; }
  function editorActive() { return !!(ED && ED.ready && ED.active); }

  /* multi-touch pinch zoom — two fingers widen or narrow the orbit distance (Round 5) */
  var touches = new Map();
  var pinch = null;
  function touchDist() {
    var a = [], it = touches.values(), r; while (!(r = it.next()).done) a.push(r.value);
    if (a.length < 2) return 0;
    return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
  }
  function beginPinch() {
    var d = touchDist(); if (d < 4) return;
    pinch = { d: d, dist: orbit.dist };
    pointer.down = false; pointer.dragging = false; pointer.id = -1; pointer.editorConsumed = false;
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2) return;
    if (W.mode === 'loading') return;
    setPointerFromEvent(e);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { beginPinch(); return; }
    if (touches.size > 2) return;
    pointer.down = true; pointer.dragging = false; pointer.editorConsumed = false; pointer.id = e.pointerId; pointer.type = e.pointerType || 'mouse';
    pointer.startX = pointer.lastX = e.clientX; pointer.startY = pointer.lastY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (editorActive()) pointer.editorConsumed = editorPointerDown(e);
  });
  canvas.addEventListener('pointermove', function (e) {
    setPointerFromEvent(e);
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) {
      if (touches.size >= 2) {
        var pd = touchDist();
        if (pd > 4 && pinch.d > 4) orbit.dist = clampDist(pinch.dist * (pinch.d / pd));
      }
      return;
    }
    if (editorActive()) {
      if (pointer.down && e.pointerId === pointer.id && pointer.editorConsumed) {
        var edx = e.clientX - pointer.lastX, edy = e.clientY - pointer.lastY;
        pointer.lastX = e.clientX; pointer.lastY = e.clientY;
        if (!pointer.dragging && Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) > pointerSlop(e)) pointer.dragging = true;
        editorPointerMove(e, edx, edy);
        return;
      }
      if (!pointer.down) { editorHover(e); return; }
    }
    if (pointer.down && e.pointerId === pointer.id) {
      var dx = e.clientX - pointer.lastX, dy = e.clientY - pointer.lastY;
      pointer.lastX = e.clientX; pointer.lastY = e.clientY;
      if (!pointer.dragging && Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) > pointerSlop(e)) pointer.dragging = true;
      if (pointer.dragging && W.mode === 'explore') {
        orbit.theta -= dx * 0.0052;
        orbit.phi = clamp(orbit.phi + dy * 0.0036, C.camera.minPhi, C.camera.maxPhi);
      }
    } else if (!editorActive() && W.mode === 'explore') {
      var idx = pickRecord();
      hoverIdx = idx;
      canvas.style.cursor = idx >= 0 ? 'pointer' : (pointer.down ? 'grabbing' : 'grab');
    }
  });
  function endPointer(e) {
    if (touches.has(e.pointerId)) touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (!pointer.down || e.pointerId !== pointer.id) return;
    var moved = Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY);
    /* 클릭 판정 오차 완화: 손가락·마우스 미세 흔들림은 클릭, 뚜렷한 회전만 드래그 */
    var isTouch = pointer.type === 'touch' || e.pointerType === 'touch';
    var clickSlop = isTouch ? 18 : 12;
    var wasDrag = pointer.dragging || moved > clickSlop;
    pointer.down = false; pointer.dragging = false; pointer.id = -1;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    if (pointer.editorConsumed) {
      pointer.editorConsumed = false;
      setPointerFromEvent(e);
      editorPointerUp(e, wasDrag);
      return;
    }
    if (wasDrag || W.mode !== 'explore') return;
    setPointerFromEvent(e);
    if (editorActive()) { editorCanvasClick(e); return; }
    if (portalSystem && activeIdx < 0) {
      var pi = portalSystem.pick(ndc, camera);
      if (pi >= 0 && portalSystem.clickPortal(pi) !== 'none') return;
    }
    var idx = pickRecord();
    if (idx >= 0) { openDrawer(idx); return; }
    if (activeIdx >= 0) { closeDrawer(); }
    var g = pickGround();
    if (g) setDest(g);
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', function (e) {
    if (e && touches.has(e.pointerId)) touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (pointer.editorConsumed) { try { editorPointerCancel(); } catch (err) {} }
    pointer.down = false; pointer.dragging = false; pointer.id = -1; pointer.editorConsumed = false;
  });
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (W.mode !== 'explore') return;
    var dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    orbit.dist = clampDist(orbit.dist * Math.exp(dy * 0.00085));
  }, { passive: false });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('keydown', function (e) {
    if (editorActive()) return;
    var k = e.key.toLowerCase();
    if (W.mode !== 'explore') return;
    if (k === 'w' || k === 'arrowup') { keys.w = 1; e.preventDefault(); }
    else if (k === 's' || k === 'arrowdown') { keys.s = 1; e.preventDefault(); }
    else if (k === 'a' || k === 'arrowleft') { keys.a = 1; e.preventDefault(); }
    else if (k === 'd' || k === 'arrowright') { keys.d = 1; e.preventDefault(); }
    else if (k === 'shift') keys.run = 1;
    else if (k === 'escape') closeDrawer();
    else if (k >= '1' && k <= '9' && !e.metaKey && !e.ctrlKey && !e.altKey) { var i = parseInt(k, 10) - 1; if (C.records[i]) openDrawer(i); }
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
     ROUND 5 — [꾸미기 모드] STUDIO DECOR EDITOR
     - completely separate from exploration: WASD / click-to-move / records pause while open
     - palette of bundled real-PBR props (clean Korean names only — no asset paths in UI)
     - place: pick palette → click or drag onto ground/surface (auto height snap)
     - select: bounding highlight + floor ring + X/Y/Z arrow gizmo + precision sliders
     - grid snap 0.25m / 0.5m / off · 15° rotation snap · scale 0.5–2.5×
     - Undo/Redo (Ctrl+Z / Ctrl+Y) · duplicate (D) · delete (Del) · localStorage autosave
     - layout.json export (download / copy) · import (merge / replace) · reset
     - Box3 colliders rebuilt on every change so new decor blocks the heroine in explore mode
     ===================================================================== */
  var ED_MAX_Y = 9;
  var ED = {
    ready: false, active: false, placing: null, palDown: false,
    defs: {}, defList: [], cats: [],
    items: [], byId: {}, uid: 1, selected: null,
    grid: 0.25, gridOn: true, rotSnap: true,
    history: [], future: [],
    drag: null, collidersDirty: false, ghostWrap: null, ghostPos: null, statusTimer: 0, thumbsStarted: false
  };
  var editorRoot = new T.Group(); editorRoot.name = 'editor-items'; scene.add(editorRoot);
  var selRoot = new T.Group(); selRoot.visible = false; scene.add(selRoot);
  var axisRoot = new T.Group(); axisRoot.visible = false; scene.add(axisRoot);
  var ghostGroup = new T.Group(); ghostGroup.visible = false; scene.add(ghostGroup);
  var ghostRing = null;
  var selBox = null, selRing = null, axisDefs = [], axisMeshes = [];
  var edMaxItems = function () { return (C.editor && C.editor.maxItems) || 300; };

  function initEditorDefs() {
    var pal = (C.editor && C.editor.palette) || [];
    pal.forEach(function (p) {
      var sceneSrc = gltfSources[p.url]; if (!sceneSrc) return;
      var node = p.pick ? sceneSrc.getObjectByName(p.pick) : sceneSrc;
      if (!node) return;
      var probe = new T.Group();
      var inner0 = node.clone(true);
      inner0.position.set(0, 0, 0); inner0.quaternion.identity(); inner0.scale.set(1, 1, 1);
      probe.add(inner0); probe.updateMatrixWorld(true);
      var bb = new T.Box3().setFromObject(probe);
      if (bb.isEmpty()) return;
      var c = bb.getCenter(V3(0, 0, 0)), sz = bb.getSize(V3(0, 0, 0));
      var def = { id: p.id, name: p.name, cat: p.cat || '소품', url: p.url, pick: p.pick || null, s: p.s || 1, double: !!p.double, node: node, cx: c.x, cz: c.z, minY: bb.min.y, size: sz };
      ED.defs[p.id] = def; ED.defList.push(def);
      if (ED.cats.indexOf(def.cat) < 0) ED.cats.push(def.cat);
    });
  }

  function initGizmo() {
    var boxGeo = new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1));
    selBox = new T.LineSegments(boxGeo, new T.LineBasicMaterial({ color: 0xe9a23b, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }));
    selBox.renderOrder = 30; selRoot.add(selBox);
    var ringGeo = new T.RingGeometry(0.92, 1.0, 64); ringGeo.rotateX(-Math.PI / 2);
    selRing = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: 0x4aa3df, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
    selRing.renderOrder = 29; selRoot.add(selRing);
    var ring2 = new T.RingGeometry(0.22, 0.30, 32); ring2.rotateX(-Math.PI / 2);
    ghostRing = new T.Mesh(ring2, new T.MeshBasicMaterial({ color: 0x4aa3df, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
    ghostRing.renderOrder = 29; ghostRing.visible = false; ghostGroup.add(ghostRing);
    var axes = [
      { key: 'x', color: 0xe05a4a, dir: new T.Vector3(1, 0, 0) },
      { key: 'y', color: 0x3f9e6a, dir: new T.Vector3(0, 1, 0) },
      { key: 'z', color: 0x3f7ed8, dir: new T.Vector3(0, 0, 1) }
    ];
    axes.forEach(function (a) {
      var mat = new T.MeshBasicMaterial({ color: a.color, depthTest: false, transparent: true, opacity: 0.96, toneMapped: false });
      var grp = new T.Group();
      var shaft = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 0.72, 10), mat);
      shaft.position.y = 0.54; shaft.renderOrder = 32; shaft.userData.gizmoAxis = a.key; grp.add(shaft);
      var head = new T.Mesh(new T.ConeGeometry(0.08, 0.22, 14), mat);
      head.position.y = 1.0; head.renderOrder = 32; head.userData.gizmoAxis = a.key; grp.add(head);
      grp.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), a.dir);
      grp.visible = false; axisRoot.add(grp); axisDefs.push(grp); axisMeshes.push(shaft, head);
    });
  }

  function buildWrap(it) {
    var def = ED.defs[it.type]; if (!def) return null;
    var wrap = new T.Group();
    var inner = def.node.clone(true);
    inner.position.set(-def.cx, -def.minY, -def.cz);
    inner.quaternion.identity(); inner.scale.set(1, 1, 1);
    wrap.add(inner);
    wrap.rotation.order = 'YXZ';
    wrap.rotation.y = it.ry;
    wrap.scale.setScalar(def.s * it.s);
    wrap.position.set(it.x, C.terrainH(it.x, it.z) + it.y, it.z);
    wrap.name = 'decor';
    wrap.userData.editorId = it.id;
    wrap.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true;
      if (def.double && o.material) {
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (mm) { mm.side = T.DoubleSide; });
      }
    });
    wrap.updateMatrixWorld(true);
    return wrap;
  }

  function applyItemTransform(it) {
    if (!it.wrap) return;
    var def = ED.defs[it.type];
    it.wrap.position.set(it.x, C.terrainH(it.x, it.z) + it.y, it.z);
    it.wrap.rotation.y = it.ry;
    it.wrap.scale.setScalar((def ? def.s : 1) * it.s);
    it.wrap.updateMatrixWorld(true);
    ED.collidersDirty = true;
  }

  function addItem(type, x, y, z, ry, s) {
    var def = ED.defs[type]; if (!def) return null;
    if (ED.items.length >= edMaxItems()) return null;
    var cb = clampBounds(Number(x) || 0, Number(z) || 0);
    var it = {
      id: 'd' + (ED.uid++), type: type, name: def.name,
      x: cb.x, y: clamp(Number(y) || 0, 0, ED_MAX_Y), z: cb.z,
      ry: Number(ry) || 0, s: clamp(s === undefined ? 1 : (Number(s) || 1), 0.5, 2.5),
      wrap: null, colMesh: null, collider: null
    };
    it.wrap = buildWrap(it); if (!it.wrap) return null;
    editorRoot.add(it.wrap);
    ED.items.push(it); ED.byId[it.id] = it;
    ED.collidersDirty = true;
    return it;
  }

  function stripEditorColliders() {
    for (var i = colliders.length - 1; i >= 0; i--) if (colliders[i].editor) colliders.splice(i, 1);
    for (var j = colliderMeshes.length - 1; j >= 0; j--) if (colliderMeshes[j].userData.editorCollider) colliderMeshes.splice(j, 1);
  }
  function rebuildEditorColliders() {
    stripEditorColliders();
    ED.items.forEach(function (it) {
      if (it.colMesh) { collisionRoot.remove(it.colMesh); it.colMesh = null; }
      it.collider = null;
    });
    ED.items.forEach(function (it) {
      if (!it.wrap) return;
      it.wrap.updateMatrixWorld(true);
      var box = new T.Box3().setFromObject(it.wrap); if (box.isEmpty()) return;
      var c = { minX: box.min.x, minY: box.min.y, minZ: box.min.z, maxX: box.max.x, maxY: box.max.y, maxZ: box.max.z, kind: 'editor', label: it.type, editor: true };
      colliders.push(c); it.collider = c;
      var sx = Math.max(0.03, c.maxX - c.minX), sy = Math.max(0.03, c.maxY - c.minY), sz = Math.max(0.03, c.maxZ - c.minZ);
      var m = new T.Mesh(unitBox, colliderMat);
      m.position.set((c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, (c.minZ + c.maxZ) / 2);
      m.scale.set(sx, sy, sz); m.visible = false; m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true);
      m.userData.collider = c; m.userData.editorCollider = true;
      collisionRoot.add(m); colliderMeshes.push(m); it.colMesh = m;
    });
    ED.collidersDirty = false;
  }

  /* ---------- selection highlight + axis gizmo ---------- */
  function updateGizmo() {
    var it = ED.selected;
    if (!editorActive() || !it || !it.wrap) { selRoot.visible = false; axisRoot.visible = false; return; }
    it.wrap.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(it.wrap);
    var c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
    selRoot.visible = true; axisRoot.visible = true;
    selBox.position.copy(c);
    selBox.scale.set(Math.max(0.12, size.x) * 1.04, Math.max(0.12, size.y) * 1.04, Math.max(0.12, size.z) * 1.04);
    var gy = C.terrainH(it.x, it.z) + 0.055;
    var rr = Math.max(0.34, Math.max(size.x, size.z) * 0.62);
    selRing.position.set(it.x, gy, it.z); selRing.scale.setScalar(rr);
    axisRoot.position.copy(c);
    var gl = clamp(camState.armLen * 0.08 + 0.32, 0.5, 3.4);
    for (var i = 0; i < axisDefs.length; i++) { axisDefs[i].scale.setScalar(gl); axisDefs[i].visible = true; }
  }
  function hideGizmo() { selRoot.visible = false; axisRoot.visible = false; }

  function selectItem(it) {
    ED.selected = it || null;
    syncInspector();
    if (!it) hideGizmo();
  }

  /* ---------- snap + history ---------- */
  function snapVal(v) { return ED.gridOn && ED.grid > 0 ? Math.round(v / ED.grid) * ED.grid : v; }
  function snapshot() {
    return ED.items.map(function (it) {
      return { type: it.type, x: +it.x.toFixed(3), y: +it.y.toFixed(3), z: +it.z.toFixed(3), ry: +it.ry.toFixed(4), s: +it.s.toFixed(3) };
    });
  }
  function pushHistory() {
    ED.history.push(snapshot());
    var hm = (C.editor && C.editor.historyMax) || 80;
    if (ED.history.length > hm) ED.history.shift();
    ED.future = []; refreshUndoUI();
  }
  function restoreLayout(snap) {
    var keepIdx = ED.selected ? ED.items.indexOf(ED.selected) : -1;
    ED.items.forEach(function (it) { if (it.wrap) editorRoot.remove(it.wrap); if (it.colMesh) collisionRoot.remove(it.colMesh); });
    stripEditorColliders();
    ED.items = []; ED.byId = {}; ED.selected = null; ED.drag = null;
    (snap || []).forEach(function (d) { if (ED.defs[d.type]) addItem(d.type, d.x, d.y, d.z, d.ry, d.s); });
    rebuildEditorColliders();
    var keep = (keepIdx >= 0 && ED.items[keepIdx]) ? ED.items[keepIdx] : null;
    selectItem(keep); saveLayout(); refreshUndoUI();
  }
  function undo() {
    if (!ED.ready || !ED.history.length) return false;
    ED.future.push(snapshot());
    var s = ED.history.pop();
    restoreLayout(s); setEdStatus('[되돌리기]');
    return true;
  }
  function redo() {
    if (!ED.ready || !ED.future.length) return false;
    ED.history.push(snapshot());
    var s = ED.future.pop();
    restoreLayout(s); setEdStatus('[다시하기]');
    return true;
  }

  /* ---------- persistence ---------- */
  function edKey() { return (C.editor && C.editor.storageKey) || 'w01.decor.layout.v1'; }
  function saveLayout() {
    try {
      var data = { format: 'w01-decor-layout', version: 1, world: 'w01', savedAt: new Date().toISOString(), items: snapshot() };
      localStorage.setItem(edKey(), JSON.stringify(data));
    } catch (e) {}
  }
  function loadSavedLayout() {
    try {
      var raw = localStorage.getItem(edKey()); if (!raw) return;
      var data = JSON.parse(raw); var arr = data && Array.isArray(data.items) ? data.items : [];
      arr.slice(0, edMaxItems()).forEach(function (d) {
        if (!d || !ED.defs[d.type]) return;
        addItem(d.type, d.x, d.y, d.z, d.ry, d.s);
      });
      if (ED.items.length) rebuildEditorColliders();
    } catch (e) {}
  }
  function exportObj() {
    return {
      format: 'w01-decor-layout', version: 1, world: 'w01', savedAt: new Date().toISOString(),
      grid: ED.gridOn ? ED.grid : 0, rotationSnapDeg: ED.rotSnap ? 15 : 0,
      items: ED.items.map(function (it) {
        return { type: it.type, name: it.name, x: +it.x.toFixed(3), y: +it.y.toFixed(3), z: +it.z.toFixed(3), ry: +it.ry.toFixed(4), ryDeg: Math.round((it.ry * 180 / Math.PI + 360) % 360), s: +it.s.toFixed(3) };
      })
    };
  }
  function exportJSON() { return JSON.stringify(exportObj(), null, 2); }
  function downloadJSON() {
    try {
      var blob = new Blob([exportJSON()], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = doc.createElement('a'); a.href = url; a.download = 'layout.json'; doc.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 600);
      setEdStatus('[layout.json 내보내기 완료]');
    } catch (e) { setEdStatus('[내보내기 실패]'); }
  }
  function legacyCopy(txt) {
    try {
      var ta = doc.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; doc.body.appendChild(ta); ta.select();
      var ok = doc.execCommand('copy'); doc.body.removeChild(ta); return ok;
    } catch (e) { return false; }
  }
  function copyJSON() {
    var txt = exportJSON();
    function ok() { setEdStatus('[layout.json 내용을 복사했습니다]'); }
    function fail() { setEdStatus('[복사 권한이 없습니다 · 내보내기 파일을 사용하세요]'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { legacyCopy(txt) ? ok() : fail(); });
    else legacyCopy(txt) ? ok() : fail();
  }
  function importData(data, mode) {
    var arr = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
    if (!arr) { setEdStatus('[파일 형식이 올바르지 않습니다]'); return false; }
    var clean = [];
    for (var i = 0; i < arr.length && clean.length < edMaxItems(); i++) {
      var d = arr[i]; if (!d || typeof d.type !== 'string' || !ED.defs[d.type]) continue;
      var x = Number(d.x), y = Number(d.y), z = Number(d.z), ry = Number(d.ry), s = Number(d.s);
      if (!isFinite(x) || !isFinite(z)) continue;
      var ryDeg = Number(d.ryDeg);
      if (!isFinite(ry) && isFinite(ryDeg)) ry = ryDeg * Math.PI / 180;
      var cb = clampBounds(x, z);
      clean.push({ type: d.type, x: cb.x, y: clamp(isFinite(y) ? y : 0, 0, ED_MAX_Y), z: cb.z, ry: isFinite(ry) ? ry : 0, s: clamp(isFinite(s) ? s : 1, 0.5, 2.5) });
    }
    if (!clean.length) { setEdStatus('[불러올 소품이 없습니다]'); return false; }
    pushHistory();
    var base = mode === 'replace' ? [] : snapshot();
    restoreLayout(base.concat(clean));
    setEdStatus((mode === 'replace' ? '[덮어쓰기 완료 · ' : '[병합 완료 · ') + ED.items.length + '개]');
    return true;
  }
  function resetAll() {
    if (!ED.items.length) { setEdStatus('[비어 있습니다]'); return; }
    pushHistory(); restoreLayout([]);
    setEdStatus('[초기화 · 되돌리기로 복구할 수 있습니다]');
  }

  /* ---------- ghost placement preview ---------- */
  function clearGhost() {
    if (ED.ghostWrap) {
      ED.ghostWrap.traverse(function (o) {
        if (o.isMesh) {
          if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose && m.dispose(); });
          else if (o.material && o.material.dispose) o.material.dispose();
        }
      });
      ghostGroup.remove(ED.ghostWrap); ED.ghostWrap = null;
    }
    ghostGroup.visible = false; ghostRing.visible = false; ED.ghostPos = null;
  }
  function buildGhost(def) {
    clearGhost();
    var wrap = new T.Group();
    var inner = def.node.clone(true);
    inner.position.set(-def.cx, -def.minY, -def.cz);
    inner.quaternion.identity(); inner.scale.set(1, 1, 1);
    inner.traverse(function (o) {
      if (!o.isMesh) return;
      var cloneMat = function (m) {
        var c = m.clone(); c.transparent = true; c.opacity = 0.52; c.depthWrite = false;
        if (c.emissive) { c.emissive = new T.Color(0x4aa3df); c.emissiveIntensity = 0.22; }
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(cloneMat) : cloneMat(o.material);
      o.castShadow = false; o.receiveShadow = false; o.renderOrder = 20;
    });
    wrap.add(inner); wrap.scale.setScalar(def.s);
    ghostGroup.add(wrap); ED.ghostWrap = wrap;
  }
  function startPlacing(pid) {
    var def = ED.defs[pid]; if (!def) return;
    ED.placing = pid; ED.palDown = true;
    buildGhost(def);
    var cards = doc.querySelectorAll('#edPalette .ed-card');
    Array.prototype.forEach.call(cards, function (c) { c.classList.toggle('is-sel', c.getAttribute('data-pid') === pid); });
    setEdStatus('[바닥을 클릭하거나 끌어다 놓으세요 · Esc 취소]');
  }
  function cancelPlacing() {
    ED.placing = null; ED.palDown = false; clearGhost();
    var cards = doc.querySelectorAll('#edPalette .ed-card');
    Array.prototype.forEach.call(cards, function (c) { c.classList.remove('is-sel'); });
  }
  function editorPickGroundEx(excludeId) {
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = 340;
    /* 1) top/side surfaces of already placed decor (tables, crates…) — click to stack on them */
    var targets = [];
    for (var i = 0; i < ED.items.length; i++) {
      var it = ED.items[i]; if (!it.wrap || it.id === excludeId) continue;
      it.wrap.traverse(function (o) { if (o.isMesh) targets.push(o); });
    }
    if (targets.length) {
      var hits = raycaster.intersectObjects(targets, false);
      if (hits.length) {
        var h = hits[0];
        var cb = clampBounds(h.point.x, h.point.z);
        if (h.point.y > C.terrainH(cb.x, cb.z) + 0.03) return { x: cb.x, z: cb.z, surfaceY: h.point.y, onSurface: true };
      }
    }
    /* 2) terrain */
    var o = raycaster.ray.origin, d = raycaster.ray.direction;
    if (d.y > -0.02) return null;
    var t = -o.y / d.y; if (t < 0 || t > 340) return null;
    var h0 = C.terrainH(o.x + d.x * t, o.z + d.z * t);
    t = (o.y - h0) / -d.y; if (t < 0 || t > 340) return null;
    var cb2 = clampBounds(o.x + d.x * t, o.z + d.z * t);
    return { x: cb2.x, z: cb2.z, surfaceY: C.terrainH(cb2.x, cb2.z), onSurface: false };
  }
  function updateGhost() {
    if (!ED.placing || !ED.ghostWrap) { ghostGroup.visible = false; return; }
    var g = editorPickGroundEx(null);
    if (!g) { ghostGroup.visible = false; return; }
    var cb = clampBounds(snapVal(g.x), snapVal(g.z));
    var x = cb.x, z = cb.z;
    var gy = C.terrainH(x, z);
    var off = g.onSurface ? clamp(g.surfaceY - gy, 0, ED_MAX_Y) : 0;
    ED.ghostPos = { x: x, y: +off.toFixed(3), z: z };
    ED.ghostWrap.position.set(x, gy + off, z);
    ED.ghostWrap.rotation.y = 0;
    ghostGroup.visible = true;
    ghostRing.position.set(x, gy + off + 0.05, z);
    ghostRing.scale.setScalar(1);
    ghostRing.visible = true;
  }
  function commitPlace() {
    if (!ED.placing || !ED.ghostPos) return;
    var pid = ED.placing, p = ED.ghostPos;
    pushHistory();
    var it = addItem(pid, p.x, p.y, p.z, 0, 1);
    cancelPlacing();
    if (it) {
      rebuildEditorColliders(); selectItem(it); saveLayout();
      setEdStatus('[배치 ' + ED.items.length + '개 · 자동 저장됨]');
    }
  }

  /* ---------- picking + drag manipulation ---------- */
  function pickEditorItemAt() {
    raycaster.setFromCamera(ndc, camera); raycaster.far = 260;
    var wraps = ED.items.map(function (it) { return it.wrap; });
    var hits = raycaster.intersectObjects(wraps, true);
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object;
      while (o && !(o.userData && o.userData.editorId)) o = o.parent;
      if (o && o.userData.editorId && ED.byId[o.userData.editorId]) return ED.byId[o.userData.editorId];
    }
    return null;
  }
  function pickAxisAt() {
    if (!ED.selected || !axisRoot.visible) return null;
    raycaster.setFromCamera(ndc, camera); raycaster.far = 500;
    var hits = raycaster.intersectObjects(axisMeshes, false);
    return hits.length ? hits[0].object.userData.gizmoAxis : null;
  }
  function editorPointerDown(e) {
    if (ED.placing) { updateGhost(); return false; }
    var axis = pickAxisAt();
    if (axis && ED.selected) {
      var itA = ED.selected;
      var box = new T.Box3().setFromObject(itA.wrap);
      var c = box.getCenter(new T.Vector3());
      var dir = axis === 'x' ? V3(1, 0, 0) : axis === 'y' ? V3(0, 1, 0) : V3(0, 0, 1);
      var p0 = c.clone().project(camera), p1 = c.clone().addScaledVector(dir, 1).project(camera);
      var sdx = (p1.x - p0.x) * window.innerWidth * 0.5, sdy = -(p1.y - p0.y) * window.innerHeight * 0.5;
      var plen = Math.hypot(sdx, sdy) || 0.001;
      ED.drag = { mode: 'axis', axis: axis, ux: sdx / plen, uy: sdy / plen, pxPerUnit: plen, sx: e.clientX, sy: e.clientY, histPushed: false,
        start: { x: itA.x, y: itA.y, z: itA.z } };
      canvas.style.cursor = 'grabbing';
      return true;
    }
    var hit = pickEditorItemAt();
    if (hit) {
      selectItem(hit);
      ED.drag = { mode: 'item', item: hit, sx: e.clientX, sy: e.clientY, histPushed: false, start: { x: hit.x, y: hit.y, z: hit.z } };
      return true;
    }
    return false; /* empty canvas → orbit camera drag, click deselects */
  }
  function editorPointerMove(e, dx, dy) {
    if (ED.placing) { updateGhost(); return; }
    var d = ED.drag; if (!d) return;
    if (d.mode === 'axis') {
      var it = ED.selected; if (!it) return;
      if (!pointer.dragging && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 2) return;
      if (!d.histPushed) { pushHistory(); d.histPushed = true; }
      var delta;
      if (d.axis === 'y') {
        var wpp = 2 * Math.max(camState.armLen, 1) * Math.tan((camera.fov || 46) * Math.PI / 360) / Math.max(1, window.innerHeight);
        delta = -(e.clientY - d.sy) * wpp;
        it.y = clamp(Math.round((d.start.y + delta) * 20) / 20, 0, ED_MAX_Y);
      } else {
        var mvPx = (e.clientX - d.sx) * d.ux + (e.clientY - d.sy) * d.uy;
        delta = mvPx / d.pxPerUnit;
        if (d.axis === 'x') { var cbx = clampBounds(snapVal(d.start.x + delta), it.z); it.x = cbx.x; it.z = cbx.z; }
        else { var cbz = clampBounds(it.x, snapVal(d.start.z + delta)); it.x = cbz.x; it.z = cbz.z; }
      }
      applyItemTransform(it); syncInspectorValues();
    } else if (d.mode === 'item') {
      if (!pointer.dragging) return;
      if (!d.histPushed) { pushHistory(); d.histPushed = true; }
      var g = editorPickGroundEx(d.item.id); if (!g) return;
      var cb = clampBounds(snapVal(g.x), snapVal(g.z));
      var x = cb.x, z = cb.z;
      var gy = C.terrainH(x, z);
      d.item.x = x; d.item.z = z; d.item.y = g.onSurface ? clamp(g.surfaceY - gy, 0, ED_MAX_Y) : 0;
      applyItemTransform(d.item); syncInspectorValues();
    }
  }
  function editorPointerUp(e, wasDrag) {
    var d = ED.drag; ED.drag = null;
    if (!d) return;
    if (d.mode === 'axis' || d.mode === 'item') {
      if (d.histPushed) {
        rebuildEditorColliders(); saveLayout(); refreshUndoUI(); syncInspector();
        setEdStatus('[배치 ' + ED.items.length + '개 · 자동 저장됨]');
      }
      canvas.style.cursor = 'default';
    }
  }
  function editorPointerCancel() { ED.drag = null; }
  function editorHover(e) {
    if (ED.drag) return;
    if (ED.placing) { updateGhost(); canvas.style.cursor = 'crosshair'; return; }
    var ax = pickAxisAt();
    if (ax) { canvas.style.cursor = ax === 'y' ? 'ns-resize' : 'ew-resize'; return; }
    var hit = pickEditorItemAt();
    canvas.style.cursor = hit ? 'move' : 'default';
  }
  function editorCanvasClick(e) {
    if (ED.placing) { updateGhost(); commitPlace(); return; }
    var hit = pickEditorItemAt();
    if (hit) { selectItem(hit); return; }
    selectItem(null);
  }

  /* ---------- item actions ---------- */
  function deleteSelected() {
    var it = ED.selected; if (!it) return;
    pushHistory();
    if (it.wrap) editorRoot.remove(it.wrap);
    if (it.colMesh) collisionRoot.remove(it.colMesh);
    ED.items = ED.items.filter(function (x) { return x !== it; });
    delete ED.byId[it.id];
    ED.selected = null; ED.collidersDirty = true;
    rebuildEditorColliders(); selectItem(null); saveLayout(); refreshUndoUI();
    setEdStatus('[삭제 · 배치 ' + ED.items.length + '개]');
  }
  function duplicateSelected() {
    var it = ED.selected; if (!it) return;
    pushHistory();
    var g = ED.gridOn ? ED.grid : 0.5;
    var cb = clampBounds(it.x + g, it.z + g);
    var copy = addItem(it.type, cb.x, it.y, cb.z, it.ry, it.s);
    if (copy) {
      rebuildEditorColliders(); selectItem(copy); saveLayout(); refreshUndoUI();
      setEdStatus('[복제 · 배치 ' + ED.items.length + '개]');
    }
  }
  function rotateSelected(rad) {
    var it = ED.selected; if (!it) return;
    pushHistory();
    it.ry += rad;
    if (ED.rotSnap) { var step = Math.PI / 12; it.ry = Math.round(it.ry / step) * step; }
    applyItemTransform(it); rebuildEditorColliders(); syncInspectorValues(); saveLayout(); refreshUndoUI();
  }

  /* ---------- inspector + panel UI ---------- */
  function fmt(v, d) { return (v >= 0 ? '' : '−') + Math.abs(v).toFixed(d === undefined ? 2 : d); }
  function syncInspectorValues() {
    var it = ED.selected, sec = qs('#edInspector'); if (!sec) return;
    if (!it) return;
    var set = function (id, v, out, txt) { var el = qs('#' + id); if (el) el.value = String(v); var o = qs('#' + out); if (o) o.textContent = txt; };
    set('edX', it.x.toFixed(2), 'edXv', fmt(it.x, 2) + 'm');
    set('edY', it.y.toFixed(2), 'edYv', fmt(it.y, 2) + 'm');
    set('edZ', it.z.toFixed(2), 'edZv', fmt(it.z, 2) + 'm');
    var deg = ((it.ry * 180 / Math.PI) % 360 + 360) % 360;
    set('edR', Math.round(deg), 'edRv', Math.round(deg) + '°');
    set('edS', it.s.toFixed(2), 'edSv', it.s.toFixed(2) + '×');
    var meta = qs('#edSelMeta'); if (meta) meta.textContent = 'x ' + fmt(it.x, 2) + ' · z ' + fmt(it.z, 2) + ' · ' + it.s.toFixed(2) + '배';
  }
  function syncInspector() {
    var it = ED.selected;
    var sec = qs('#edInspector'); if (!sec) return;
    if (!it) { sec.classList.remove('is-on'); sec.setAttribute('aria-hidden', 'true'); return; }
    sec.classList.add('is-on'); sec.setAttribute('aria-hidden', 'false');
    var nm = qs('#edSelName'); if (nm) nm.textContent = it.name;
    syncInspectorValues();
  }
  function refreshUndoUI() {
    var u = qs('#edUndo'), r = qs('#edRedo');
    if (u) u.classList.toggle('is-dim', !ED.history.length);
    if (r) r.classList.toggle('is-dim', !ED.future.length);
  }
  function refreshSnapUI() {
    var seg = qs('#edSnapSeg'); if (!seg) return;
    Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
      var g = parseFloat(b.getAttribute('data-grid'));
      b.classList.toggle('is-on', (g > 0 && ED.gridOn && Math.abs(g - ED.grid) < 1e-6) || (g === 0 && !ED.gridOn));
    });
    var rs = qs('#edRotSnap'); if (rs) rs.classList.toggle('is-on', !!ED.rotSnap);
  }
  function setEdStatus(msg, keep) {
    var el = qs('#edStatus'); if (!el) return;
    el.textContent = msg;
    ED.statusTimer++;
    if (!keep) {
      var tok = ED.statusTimer;
      setTimeout(function () { if (ED.statusTimer === tok && ED.active) { var e = qs('#edStatus'); if (e) e.textContent = '[배치 ' + ED.items.length + '개 · 자동 저장됨]'; } }, 3600);
    }
  }
  function bindRange(id, handler) {
    var el = qs('#' + id); if (!el) return;
    var pushed = false;
    el.addEventListener('pointerdown', function () { pushed = false; });
    el.addEventListener('input', function () {
      var it = ED.selected; if (!it) return;
      if (!pushed) { pushHistory(); pushed = true; }
      handler(it, Number(el.value));
      applyItemTransform(it); syncInspectorValues(); saveLayout();
    });
    el.addEventListener('change', function () { pushed = false; refreshUndoUI(); });
  }
  function bindEditorDom() {
    var bindClick = function (id, fn) { var el = qs('#' + id); if (el) el.addEventListener('click', fn); };
    bindClick('editorToggle', toggleEditor);
    bindClick('editorClose', closeEditor);
    bindClick('edUndo', function () { undo(); });
    bindClick('edRedo', function () { redo(); });
    bindClick('edExport', downloadJSON);
    bindClick('edCopy', copyJSON);
    bindClick('edReset', resetAll);
    bindClick('edDup', duplicateSelected);
    bindClick('edDel', deleteSelected);
    bindClick('edDeselect', function () { selectItem(null); });
    var seg = qs('#edSnapSeg');
    if (seg) Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () {
        var g = parseFloat(b.getAttribute('data-grid'));
        if (g > 0) { ED.gridOn = true; ED.grid = g; } else ED.gridOn = false;
        refreshSnapUI();
        setEdStatus(ED.gridOn ? '[그리드 스냅 ' + ED.grid + 'm]' : '[그리드 스냅 끔]');
      });
    });
    var rs = qs('#edRotSnap');
    if (rs) rs.addEventListener('click', function () { ED.rotSnap = !ED.rotSnap; refreshSnapUI(); setEdStatus(ED.rotSnap ? '[회전 15° 스냅 켬]' : '[회전 자유]'); });
    var file = qs('#edImportFile');
    if (file) file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      var modeEl = qs('#edImportMode'); var mode = modeEl ? modeEl.value : 'merge';
      var rd = new FileReader();
      rd.onload = function () {
        try { var data = JSON.parse(String(rd.result)); importData(data, mode); }
        catch (e) { setEdStatus('[JSON을 읽을 수 없습니다]'); }
        file.value = '';
      };
      rd.onerror = function () { setEdStatus('[파일을 읽지 못했습니다]'); file.value = ''; };
      rd.readAsText(f);
    });
    bindRange('edX', function (it, v) { var cb = clampBounds(clamp(ED.gridOn ? snapVal(v) : v, -C.bounds.radius, C.bounds.radius), it.z); it.x = cb.x; it.z = cb.z; });
    bindRange('edY', function (it, v) { it.y = clamp(v, 0, ED_MAX_Y); });
    bindRange('edZ', function (it, v) { var cb = clampBounds(it.x, clamp(ED.gridOn ? snapVal(v) : v, -C.bounds.radius, C.bounds.radius)); it.x = cb.x; it.z = cb.z; });
    bindRange('edR', function (it, v) { var d = ED.rotSnap ? Math.round(v / 15) * 15 : v; it.ry = d * Math.PI / 180; });
    bindRange('edS', function (it, v) { it.s = clamp(v, 0.5, 2.5); });
    /* palette drag → drop on canvas (also plain click arms placement on the next canvas click) */
    window.addEventListener('pointermove', function (e) {
      if (!ED.placing || !ED.palDown) return;
      if (e.target === canvas) { setPointerFromEvent(e); updateGhost(); }
    }, true);
    window.addEventListener('pointerup', function (e) {
      if (!ED.placing || !ED.palDown) return;
      ED.palDown = false;
      if (e.target === canvas) { setPointerFromEvent(e); updateGhost(); commitPlace(); }
    });
    window.addEventListener('keydown', function (e) {
      if (!editorActive()) return;
      var tgt = e.target; var typing = tgt && /^(INPUT|SELECT|TEXTAREA)$/.test(tgt.tagName || '');
      var k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
      if (typing) return;
      if (k === 'delete' || k === 'backspace') { if (ED.selected) { e.preventDefault(); deleteSelected(); } return; }
      if (k === 'd' && !e.ctrlKey && !e.metaKey) { if (ED.selected) { e.preventDefault(); duplicateSelected(); } return; }
      if (k === 'escape') {
        if (ED.placing) { e.preventDefault(); cancelPlacing(); setEdStatus('[배치 취소]'); }
        else if (ED.selected) { e.preventDefault(); selectItem(null); }
        else { e.preventDefault(); closeEditor(); }
        return;
      }
      if (k === 'r' && ED.selected) { e.preventDefault(); rotateSelected(ED.rotSnap ? Math.PI / 12 : Math.PI / 36); return; }
      if (k === 'q' && ED.selected) { e.preventDefault(); rotateSelected(-(ED.rotSnap ? Math.PI / 12 : Math.PI / 36)); return; }
    });
  }

  /* ---------- palette thumbnails (rendered from the bundled props with the main renderer) ---------- */
  var thumbRT = null, thumbScene = null, thumbCam = null;
  function renderThumb(def) {
    try {
      var S = 128;
      if (!thumbRT) {
        thumbRT = new T.WebGLRenderTarget(S, S, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: true, stencilBuffer: false });
        thumbRT.texture.colorSpace = T.SRGBColorSpace;
        thumbScene = new T.Scene();
        if (scene.environment) thumbScene.environment = scene.environment;
        thumbScene.add(new T.HemisphereLight(0xfff6e2, 0x6f8a5a, 1.55));
        var k1 = new T.DirectionalLight(0xfff1de, 2.5); k1.position.set(2.4, 3.4, 3.0); thumbScene.add(k1);
        var k2 = new T.DirectionalLight(0xbfd8ff, 1.1); k2.position.set(-3.0, 1.2, -2.2); thumbScene.add(k2);
        thumbCam = new T.PerspectiveCamera(30, 1, 0.001, 300);
      }
      while (thumbScene.children.length > 3) thumbScene.remove(thumbScene.children[thumbScene.children.length - 1]);
      var inner = def.node.clone(true);
      inner.position.set(-def.cx, -def.minY, -def.cz);
      inner.quaternion.identity(); inner.scale.set(1, 1, 1);
      var holder = new T.Group(); holder.add(inner); thumbScene.add(holder);
      var sx = Math.max(def.size.x, 1e-3), sy = Math.max(def.size.y, 1e-3), sz = Math.max(def.size.z, 1e-3);
      var r = Math.sqrt(sx * sx + sy * sy + sz * sz) * 0.5;
      var dist = r / Math.sin(15 * Math.PI / 180) * 0.86;
      var cyw = sy * 0.5;
      thumbCam.position.set(dist * 0.62, cyw + dist * 0.40, dist * 0.72);
      thumbCam.lookAt(0, cyw, 0);
      thumbCam.near = Math.max(0.001, dist * 0.02); thumbCam.far = dist * 5; thumbCam.updateProjectionMatrix();
      var prevRT = renderer.getRenderTarget();
      var prevAlpha = renderer.getClearAlpha();
      var prevColor = renderer.getClearColor(new T.Color());
      renderer.setRenderTarget(thumbRT);
      renderer.setClearColor(0xe8f2e2, 0);
      renderer.clear(true, true, true);
      renderer.render(thumbScene, thumbCam);
      var buf = new Uint8Array(S * S * 4);
      renderer.readRenderTargetPixels(thumbRT, 0, 0, S, S, buf);
      renderer.setRenderTarget(prevRT);
      renderer.setClearColor(prevColor, prevAlpha);
      var cv = doc.createElement('canvas'); cv.width = S; cv.height = S;
      var ctx = cv.getContext('2d'); var img = ctx.createImageData(S, S);
      for (var y = 0; y < S; y++) {
        var srcRow = (S - 1 - y) * S * 4, dstRow = y * S * 4;
        for (var x = 0; x < S * 4; x++) img.data[dstRow + x] = buf[srcRow + x];
      }
      ctx.putImageData(img, 0, 0);
      return cv.toDataURL('image/png');
    } catch (e) { return ''; }
  }
  function buildPaletteUI() {
    var el = qs('#edPalette'); if (!el) return;
    el.innerHTML = '';
    ED.cats.forEach(function (cat) {
      var h = doc.createElement('p'); h.className = 'ed-cat'; h.textContent = '[' + cat + ']'; el.appendChild(h);
      var grid = doc.createElement('div'); grid.className = 'ed-grid'; el.appendChild(grid);
      ED.defList.filter(function (d) { return d.cat === cat; }).forEach(function (def) {
        var b = doc.createElement('button'); b.type = 'button'; b.className = 'ed-card'; b.setAttribute('data-pid', def.id);
        b.setAttribute('aria-label', def.name);
        var th = doc.createElement('span'); th.className = 'ed-thumb'; th.setAttribute('data-thumb', def.id);
        var nm = doc.createElement('span'); nm.className = 'ed-name'; nm.textContent = def.name;
        b.appendChild(th); b.appendChild(nm);
        b.addEventListener('pointerdown', function (ev) {
          ev.preventDefault();
          if (ED.placing === def.id) return;
          startPlacing(def.id);
        });
        grid.appendChild(b);
      });
    });
  }
  function startThumbs() {
    if (ED.thumbsStarted || !ED.defList.length) return;
    ED.thumbsStarted = true;
    var el = qs('#edPalette'); if (!el) return;
    var queue = ED.defList.slice();
    (function next() {
      if (!queue.length) return;
      var def = queue.shift();
      setTimeout(function () {
        var url = renderThumb(def);
        var slot = el.querySelector('[data-thumb="' + def.id + '"]');
        if (slot && url) { var img = doc.createElement('img'); img.alt = ''; img.src = url; slot.appendChild(img); }
        next();
      }, 24);
    })();
  }

  /* ---------- open / close / tick ---------- */
  function openEditor() {
    if (!ED.ready) return;
    if (W.mode === 'intro') dismissIntro();
    ED.active = true;
    root.classList.add('editor-on');
    var tg = qs('#editorToggle'); if (tg) tg.setAttribute('aria-pressed', 'true');
    var panel = qs('#editorPanel'); if (panel) { panel.classList.add('open'); panel.setAttribute('aria-hidden', 'false'); }
    startThumbs();
    closeDrawer(); setDest(null);
    keys.w = keys.s = keys.a = keys.d = keys.run = 0; hoverIdx = -1;
    syncInspector(); refreshUndoUI(); refreshSnapUI();
    setEdStatus(ED.items.length ? ('[배치 ' + ED.items.length + '개 · 자동 저장됨]') : '[팔레트에서 소품을 골라 배치하세요]', true);
  }
  function closeEditor() {
    if (!ED.active) return;
    ED.active = false; cancelPlacing(); selectItem(null); ED.drag = null;
    rebuildEditorColliders();
    root.classList.remove('editor-on');
    var tg = qs('#editorToggle'); if (tg) tg.setAttribute('aria-pressed', 'false');
    var panel = qs('#editorPanel'); if (panel) { panel.classList.remove('open'); panel.setAttribute('aria-hidden', 'true'); }
    canvas.style.cursor = 'grab';
    buildMinimapBase();
    /* if decor was dropped on the heroine, ease her to the nearest free spot */
    if (penetrationOf(heroPos.x, heroPos.z, H.radius) > 0.01) {
      outer: for (var rr = 0.35; rr <= 6; rr += 0.35) {
        for (var k = 0; k < 16; k++) {
          var a = k / 16 * Math.PI * 2;
          var qx = heroPos.x + Math.cos(a) * rr, qz = heroPos.z + Math.sin(a) * rr;
          var cb = clampBounds(qx, qz); qx = cb.x; qz = cb.z;
          if (!blockedAt(qx, qz, H.radius + 0.02)) { heroPos.x = qx; heroPos.z = qz; heroY = C.terrainH(qx, qz); heroRoot.position.set(qx, heroY, qz); break outer; }
        }
      }
    }
  }
  function toggleEditor() { if (ED.active) closeEditor(); else openEditor(); }
  function initEditor() {
    if (ED.ready) return;
    initEditorDefs();
    initGizmo();
    bindEditorDom();
    loadSavedLayout();
    buildPaletteUI();
    refreshSnapUI(); refreshUndoUI();
    ED.ready = true;
  }
  function editorTick(dt) {
    if (ED.collidersDirty) rebuildEditorColliders();
    if (ED.active) {
      updateGizmo();
      if (ED.placing) updateGhost();
    } else if (selRoot.visible || axisRoot.visible) hideGizmo();
  }

  /* =====================================================================
     PHYSICS — sliding Box3 collision, facing-aligned movement, anim blend
     ===================================================================== */
  function blockedAt(px, pz, rad) {
    var r = rad === undefined ? H.radius : rad;
    var yLo = heroY + 0.05, yHi = heroY + 1.55;
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (c.maxY < yLo || c.minY > yHi) continue;
      if (c.cyl) { var ddx = px - c.cx, ddz = pz - c.cz, rr = c.r + r; if (ddx * ddx + ddz * ddz < rr * rr) return true; continue; }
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
      if (c.cyl) { var cdx = px - c.cx, cdz = pz - c.cz, cd = Math.sqrt(cdx * cdx + cdz * cdz), cp = c.r + r - cd; if (cp > 0 && cp > best) best = Math.min(cp, c.r); continue; }
      var ox = Math.min(px + r, c.maxX) - Math.max(px - r, c.minX);
      var oz = Math.min(pz + r, c.maxZ) - Math.max(pz - r, c.minZ);
      if (ox > 0 && oz > 0) { var d = Math.min(ox, oz); if (d > best) best = d; }
    }
    return best;
  }

  var metrics = { active: false, penPlaces: [], camPlaces: [], steps: 0, dotMin: 1, dotCount: 0, backCount: 0, penCount: 0, penMax: 0, weightDevMax: 0, weightMin: 9, weightMax: 0, camInside: 0, camMinClear: 99, camPullFrames: 0, camMinArm: 99, travel: 0, maxSpeed: 0, groundClamp: 0 };

  var destStuckT = 0;
  function simulate(dt, wishX, wishZ, wantRun) {
    var wl = Math.hypot(wishX, wishZ);
    var hasWish = wl > 1e-4;
    if (hasWish) { wishX /= wl; wishZ /= wl; }
    var targetSpeed = hasWish ? (wantRun ? H.runSpeed : H.walkSpeed) : 0;
    if (hasWish && dest) {
      /* 클릭 이동: 목표 근처에서 부드럽게 감속해 도착 */
      var toD0 = Math.hypot(dest.x - heroPos.x, dest.z - heroPos.z);
      targetSpeed *= 0.10 + 0.90 * C.smoothstep(0.05, H.arriveRadius || 1.85, toD0);
    }
    if (hasWish) {
      var targetYaw = Math.atan2(wishX, wishZ);
      var diff = angDiff(targetYaw - heroYaw);
      var maxStep = H.turnRate * dt;
      heroYaw = angDiff(heroYaw + clamp(diff, -maxStep, maxStep));
      var alignAfter = Math.cos(angDiff(targetYaw - heroYaw));
      /* 방향 전환 중에도 기세를 유지해 반응을 즉각적으로 */
      targetSpeed *= 0.22 + 0.78 * T.MathUtils.smoothstep(alignAfter, 0.05, 0.86);
    }
    var rate = targetSpeed > curSpeed ? ((wantRun && hasWish) ? (H.runAccel || H.accel * 1.5) : H.accel) : H.decel;
    curSpeed = damp(curSpeed, targetSpeed, rate, dt);
    if (curSpeed < 0.005 && targetSpeed === 0) curSpeed = 0;

    var fx = Math.sin(heroYaw), fz = Math.cos(heroYaw);
    var ox = heroPos.x, oz = heroPos.z;
    var step = curSpeed * dt;
    if (dest) {
      var toD = Math.hypot(dest.x - ox, dest.z - oz);
      if (toD < (H.stopRadius || 0.22)) { setDest(null); step = 0; curSpeed = 0; }
      else if (step > toD) step = toD;
    }
    var nx = ox + fx * step, nz = oz + fz * step;
    var rx = ox, rz = oz;
    if (step > 0) {
      if (!blockedAt(nx, nz)) { rx = nx; rz = nz; }
      else {
        /* 장애물 앞 자동 슬라이딩: 축 분리 후, 막히면 접선 방향으로 미끄러짐 */
        var okX = !blockedAt(nx, oz), okZ = !blockedAt(ox, nz);
        if (okX) rx = nx;
        if (okZ) rz = nz;
        if (!okX && !okZ) {
          var defl = [0.55, -0.55, 1.0, -1.0];
          for (var di = 0; di < defl.length; di++) {
            var da = heroYaw + defl[di];
            var tx = ox + Math.sin(da) * step, tz = oz + Math.cos(da) * step;
            if (!blockedAt(tx, tz)) { rx = tx; rz = tz; break; }
          }
        }
        if ((rx === ox && rz === oz) && curSpeed > 0.4) curSpeed *= 0.82;
      }
    }
    var cb = clampBounds(rx, rz); rx = cb.x; rz = cb.z;
    heroPos.x = rx; heroPos.z = rz;
    heroY = C.terrainH(rx, rz);

    var mdx = rx - ox, mdz = rz - oz, moved = Math.hypot(mdx, mdz);
    if (moved > 1e-5) {
      /* 이동 방향을 향해 자연스럽게 보간하되 정면 오차를 0.50 rad(cos ≈ 0.878) 이내로 제한 → dot > 0.85 보장 */
      var moveYaw = Math.atan2(mdx, mdz);
      var errYaw = angDiff(moveYaw - heroYaw);
      var maxErr = H.maxFacingErr || 0.50;
      if (errYaw > maxErr) heroYaw = angDiff(moveYaw - maxErr);
      else if (errYaw < -maxErr) heroYaw = angDiff(moveYaw + maxErr);
      else heroYaw = angDiff(heroYaw + errYaw * (1 - Math.exp(-(H.turnRate * 1.5) * dt)));
    }
    var realSpeed = dt > 0 ? moved / dt : 0;
    animSpeed = damp(animSpeed, realSpeed, 12, dt);
    if (animSpeed < 0.015) animSpeed = 0;

    heroRoot.position.set(heroPos.x, heroY, heroPos.z);
    heroRoot.rotation.y = heroYaw;

    if (dest) {
      if (realSpeed < 0.08 && toD > 0.5) destStuckT += dt; else destStuckT = 0;
      if (destStuckT > 0.9 && blockedAt(heroPos.x + Math.sin(heroYaw) * 0.35, heroPos.z + Math.cos(heroYaw) * 0.35, H.radius)) { setDest(null); destStuckT = 0; }
    } else destStuckT = 0;

    /* ---- Idle ↔ Walk ↔ Run normalized weights (sum === 1.0) ---- */
    var tI = 0, tW = 0, tR = 0;
    var s = animSpeed;
    if (s < 0.07) { tI = 1; }
    else if (s <= H.walkSpeed) { tW = Math.min(1, s / H.walkSpeed); tI = 1 - tW; }
    else { var k = Math.min(1, (s - H.walkSpeed) / Math.max(0.01, H.runSpeed - H.walkSpeed)); tR = k; tW = 1 - k; }
    wI = damp(wI, tI, 10, dt); wW = damp(wW, tW, 10, dt); wR = damp(wR, tR, 10, dt);
    var sum = wI + wW + wR; if (!(sum > 1e-6)) { wI = 1; wW = 0; wR = 0; sum = 1; }
    wI /= sum; wW /= sum; wR = Math.max(0, 1 - wI - wW);
    if (actIdle) actIdle.setEffectiveWeight(wI);
    if (actWalk) { actWalk.setEffectiveWeight(wW); actWalk.setEffectiveTimeScale(clamp(s / H.walkNatural, 0.55, 2.5)); }
    if (actRun) { actRun.setEffectiveWeight(wR); actRun.setEffectiveTimeScale(clamp(s / H.runNatural, 0.60, 1.45)); }
    if (actIdle) actIdle.setEffectiveTimeScale(1);
    if (mixer) mixer.update(dt);   /* mixer.timeScale stays 1 */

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
      if (pen > 0.01) { metrics.penCount++; if (pen > metrics.penMax) metrics.penMax = pen; if (metrics.penPlaces.length < 12) metrics.penPlaces.push([+heroPos.x.toFixed(2), +heroPos.z.toFixed(2), +pen.toFixed(2), metrics.phase || '']); }
      var ws = (actIdle ? actIdle.getEffectiveWeight() : 0) + (actWalk ? actWalk.getEffectiveWeight() : 0) + (actRun ? actRun.getEffectiveWeight() : 0);
      var dev = Math.abs(ws - 1);
      if (dev > metrics.weightDevMax) metrics.weightDevMax = dev;
      if (ws < metrics.weightMin) metrics.weightMin = ws;
      if (ws > metrics.weightMax) metrics.weightMax = ws;
    }
  }

  /* =====================================================================
     CAMERA — orbit + spring arm Raycaster (0.4 m pull, y >= terrainH + 0.85)
     ===================================================================== */
  var camPos = new T.Vector3(), camFocus = new T.Vector3(), _v1 = new T.Vector3(), _dir = new T.Vector3();
  var camRay = new T.Raycaster();
  var camState = { armLen: 0, desiredLen: 0, pulled: false, clearance: 99 };
  var camInit = false;
  var introT = 0;          /* 0 = intro pose, 1 = follow camera */
  var introPos = new T.Vector3().fromArray(C.camera.intro.pos), introLook = new T.Vector3().fromArray(C.camera.intro.look);
  var introCamPos = new T.Vector3().copy(introPos), introCamLook = new T.Vector3().copy(introLook);
  var followLook = new T.Vector3();

  function camBlocked(px, py, pz) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (c.cyl) {
        var cdx = px - c.cx, cdz = pz - c.cz;
        if (py > c.minY + 0.02 && py < c.maxY - 0.02 && cdx * cdx + cdz * cdz < (c.r - 0.02) * (c.r - 0.02)) return true;
        continue;
      }
      if (px > c.minX + 0.02 && px < c.maxX - 0.02 && py > c.minY + 0.02 && py < c.maxY - 0.02 && pz > c.minZ + 0.02 && pz < c.maxZ - 0.02) return true;
    }
    return false;
  }

  function maxDistNow() {
    var cam = C.camera, ov = cam.overview || {};
    var aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 1 && ov.portraitScale) return cam.maxDist * clamp(1.35 / aspect, 1, ov.portraitScale);
    return cam.maxDist;
  }
  function clampDist(d) { return clamp(d, C.camera.minDist, maxDistNow()); }
  var _camNear = C.near || 0.1;

  function updateCamera(dt, snap) {
    var cam = C.camera, ov = cam.overview || {};
    orbit.dist = clampDist(orbit.dist);
    var maxD = maxDistNow();
    var zoomT = 0;
    if (ov.from && maxD > ov.from + 0.5) {
      var toD = Math.max(ov.from + 1, maxD * (ov.toFrac === undefined ? 0.9 : ov.toFrac));
      zoomT = T.MathUtils.smoothstep(orbit.dist, ov.from, toD);
    }
    /* Round 5 overview blend: focus glides from the heroine to the map centre and the camera rises to a quarter/top view */
    var fx = lerp(heroPos.x, ov.cx === undefined ? 0 : ov.cx, zoomT);
    var fy = lerp(heroY + cam.focusH, ov.focusY === undefined ? 1.0 : ov.focusY, zoomT);
    var fz = lerp(heroPos.z, ov.cz === undefined ? -9.5 : ov.cz, zoomT);
    camFocus.set(fx, fy, fz);
    var effPhi = orbit.phi + Math.max(0, (ov.phi === undefined ? 1.02 : ov.phi) - orbit.phi) * zoomT;
    var cp = Math.cos(effPhi), sp = Math.sin(effPhi);
    _v1.set(camFocus.x + Math.sin(orbit.theta) * cp * orbit.dist, camFocus.y + sp * orbit.dist, camFocus.z + Math.cos(orbit.theta) * cp * orbit.dist);

    _dir.copy(_v1).sub(camFocus);
    var len = _dir.length(); _dir.divideScalar(len || 1);
    var allowed = len, pulled = false;
    if (zoomT <= 0.001) {
      /* spring arm: Raycaster heroFocus → desiredCameraPos against every collider box */
      camRay.set(camFocus, _dir); camRay.near = 0.05; camRay.far = len;
      var hits = camRay.intersectObjects(colliderMeshes, false);
      if (hits.length) {
        allowed = Math.max(0.18, hits[0].distance - cam.pull);
        pulled = allowed < len - 0.02;
      }
      _v1.copy(camFocus).addScaledVector(_dir, allowed);
    } else {
      /* zoomed-out overview: fly free of the spring arm, lifting above any roof at the camera spot */
      for (var ci = 0; ci < colliders.length; ci++) {
        var cc = colliders[ci];
        if (_v1.x > cc.minX - 0.35 && _v1.x < cc.maxX + 0.35 && _v1.z > cc.minZ - 0.35 && _v1.z < cc.maxZ + 0.35) {
          var roof = cc.maxY + 0.6 + zoomT * 1.6;
          if (_v1.y < roof) _v1.y = roof;
        }
      }
    }
    var minY = C.terrainH(_v1.x, _v1.z) + cam.minClear;
    if (_v1.y < minY) { _v1.y = minY; if (metrics.active) metrics.groundClamp++; }
    /* safety: if the pulled-in point still falls inside a collider (e.g. ray grazed a corner), keep pulling toward the focus */
    for (var tryI = 0; tryI < 16 && allowed > 0.19 && camBlocked(_v1.x, _v1.y, _v1.z); tryI++) {
      allowed = Math.max(0.16, allowed - 0.20);
      _v1.copy(camFocus).addScaledVector(_dir, allowed);
      var minYt = C.terrainH(_v1.x, _v1.z) + cam.minClear;
      if (_v1.y < minYt) _v1.y = minYt;
    }
    followLook.set(camFocus.x, camFocus.y + (1 - zoomT) * 0.10, camFocus.z);

    if (W.mode === 'intro') {
      /* slow breathing drift of the intro camera */
      var tt = time * 0.06;
      introCamPos.set(introPos.x + Math.sin(tt) * 0.9, introPos.y + Math.sin(tt * 0.7) * 0.12, introPos.z + Math.cos(tt) * 0.5);
      introCamLook.copy(introLook);
      camera.position.copy(introCamPos);
      camera.lookAt(introCamLook);
      camState.armLen = camera.position.distanceTo(camFocus);
      camState.clearance = camera.position.y - C.terrainH(camera.position.x, camera.position.z);
      if (heroRoot) heroRoot.visible = true;
      return;
    }

    if (snap || !camInit) { camPos.copy(_v1); camInit = true; }
    else {
      var k = 1 - Math.exp(-dt * cam.damp);
      camPos.lerp(_v1, k);
      if (camBlocked(camPos.x, camPos.y, camPos.z)) camPos.copy(_v1);
      var minY2 = C.terrainH(camPos.x, camPos.z) + cam.minClear;
      if (camPos.y < minY2) camPos.y = minY2;
    }
    /* keep depth precision healthy while zoomed far out (near plane eases back as the arm grows) */
    var wantNear = zoomT > 0.002 ? clamp(orbit.dist * 0.004, C.near || 0.1, 0.8) : (C.near || 0.1);
    if (Math.abs(wantNear - _camNear) > 1e-4) { _camNear = wantNear; camera.near = wantNear; camera.updateProjectionMatrix(); }
    /* aerial perspective: the linear fog opens up as the camera pulls away */
    if (scene.fog && C.fog) {
      var fogNear0 = C.fog.near, fogFar0 = C.fog.far;
      scene.fog.near = lerp(fogNear0, C.fog.overviewNear === undefined ? fogFar0 * 0.7 : C.fog.overviewNear, zoomT);
      scene.fog.far = lerp(fogFar0, C.fog.overviewFar === undefined ? fogFar0 * 2.2 : C.fog.overviewFar, zoomT);
    }
    if (introT < 1) {
      introT = Math.min(1, introT + dt / 1.1);
      var e = introT * introT * (3 - 2 * introT);
      camera.position.set(lerp(introCamPos.x, camPos.x, e), lerp(introCamPos.y, camPos.y, e), lerp(introCamPos.z, camPos.z, e));
      camera.lookAt(lerp(introCamLook.x, followLook.x, e), lerp(introCamLook.y, followLook.y, e), lerp(introCamLook.z, followLook.z, e));
    } else {
      camera.position.copy(camPos);
      camera.lookAt(followLook.x, followLook.y, followLook.z);
    }

    camState.armLen = camPos.distanceTo(camFocus);
    camState.desiredLen = len;
    camState.pulled = pulled;
    camState.clearance = camPos.y - C.terrainH(camPos.x, camPos.z);
    if (heroRoot) heroRoot.visible = camState.armLen > 0.62;

    if (metrics.active) {
      if (pulled) metrics.camPullFrames++;
      if (allowed < metrics.camMinArm) metrics.camMinArm = allowed;
      if (camBlocked(camera.position.x, camera.position.y, camera.position.z)) { metrics.camInside++; if (metrics.camPlaces.length < 8) metrics.camPlaces.push([+heroPos.x.toFixed(1), +heroPos.z.toFixed(1), +orbit.theta.toFixed(2), +orbit.phi.toFixed(2), +orbit.dist.toFixed(1), +camera.position.x.toFixed(2), +camera.position.y.toFixed(2), +camera.position.z.toFixed(2), +camState.armLen.toFixed(2)]); }
      if (camState.clearance < metrics.camMinClear) metrics.camMinClear = camState.clearance;
    }
  }


  /* =====================================================================
     UI — pins, minimap, intro/loader
     ===================================================================== */
  var mm = { base: null, size: 320, span: (C.mapSpan || 59), baseSize: (C.mapBaseSize || 320) };
  var _pv = new T.Vector3(), _camDir = new T.Vector3();

  function buildMinimapBase() {
    var c = doc.createElement('canvas'); c.width = mm.baseSize; c.height = mm.baseSize;
    var g = c.getContext('2d');
    var S = mm.baseSize, span = mm.span;
    var img = g.createImageData(S, S);
    for (var py = 0; py < S; py++) {
      for (var px = 0; px < S; px++) {
        var wx = (px / S - 0.5) * 2 * span, wz = (py / S - 0.5) * 2 * span;
        var h = C.terrainH(wx, wz);
        var e = 1.4;
        var hx = C.terrainH(wx + e, wz) - C.terrainH(wx - e, wz);
        var hz = C.terrainH(wx, wz + e) - C.terrainH(wx, wz - e);
        var shade = clamp(1 - (hx * 0.5 + hz * 0.5) * 0.16, 0.72, 1.15);
        var t = clamp(h / 14, 0, 1);
        var r = lerp(120, 176, t) * shade, gg = lerp(168, 206, t) * shade, b = lerp(96, 126, t) * shade;
        var patch = Math.sin(wx * 0.18 + 1.2) * Math.sin(wz * 0.15 - 0.5);
        r += patch * 7; gg += patch * 6; b += patch * 3;
        var i = (py * S + px) * 4;
        img.data[i] = clamp(r, 0, 255); img.data[i + 1] = clamp(gg, 0, 255); img.data[i + 2] = clamp(b, 0, 255); img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    var toPx = function (x) { return (x / (2 * span) + 0.5) * S; };
    /* paths */
    g.lineCap = 'round'; g.lineJoin = 'round';
    (C.paths || []).forEach(function (p) {
      g.strokeStyle = 'rgba(226,208,168,0.92)';
      g.lineWidth = Math.max(2.5, p.width / (2 * span) * S);
      g.beginPath();
      var curve = new T.CatmullRomCurve3(p.pts.map(function (q) { return new T.Vector3(q[0], 0, q[1]); }), false, 'catmullrom', 0.35);
      curve.getSpacedPoints(40).forEach(function (pt, i) { var x = toPx(pt.x), y = toPx(pt.z); if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); });
      g.stroke();
    });
    /* plaza + Round 3 terraces */
    g.fillStyle = 'rgba(210,196,172,0.94)';
    [C.plaza].concat(C.plazaExtras || []).forEach(function (PZ) {
      g.beginPath(); g.arc(toPx(PZ.x), toPx(PZ.z), PZ.r / (2 * span) * S, 0, Math.PI * 2); g.fill();
    });
    /* colliders (walls / tower / props) */
    g.fillStyle = 'rgba(140,96,66,0.95)'; g.strokeStyle = 'rgba(255,250,238,0.85)'; g.lineWidth = 1;
    for (var k = 0; k < colliders.length; k++) {
      var cc = colliders[k];
      var w = cc.maxX - cc.minX, d = cc.maxZ - cc.minZ;
      if (cc.maxY - cc.minY < 1.1 || w < 0.35 || d < 0.35) continue;
      if (w > 16 || d > 16) continue;
      if (cc.cyl) { g.beginPath(); g.arc(toPx(cc.cx), toPx(cc.cz), Math.max(2, cc.r / (2 * span) * S), 0, Math.PI * 2); g.fill(); continue; }
      g.beginPath(); g.rect(toPx(cc.minX), toPx(cc.minZ), Math.max(2, w / (2 * span) * S), Math.max(2, d / (2 * span) * S)); g.fill();
    }
    mm.base = c;
  }

  function drawMinimap() {
    var cv = ui.minimap; if (!cv || !mm.base) return;
    var ctx = cv.getContext('2d'), S = cv.width, span = mm.span;
    var toPx = function (x, s) { return (x / (2 * span) + 0.5) * s; };
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(mm.base, 0, 0, S, S);
    /* view cone */
    var yaw = orbit.theta;
    var vx = -Math.sin(yaw), vz = -Math.cos(yaw);
    var ang = Math.atan2(vz, vx);
    var hx = toPx(heroPos.x, S), hy = toPx(heroPos.z, S);
    var grad = ctx.createRadialGradient(hx, hy, 0, hx, hy, S * 0.30);
    grad.addColorStop(0, 'rgba(255,255,255,0.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.arc(hx, hy, S * 0.30, ang - 0.55, ang + 0.55); ctx.closePath(); ctx.fill();
    /* records */
    C.records.forEach(function (r, i) {
      var x = toPx(r.anchor[0], S), y = toPx(r.anchor[2], S);
      var seen = !!discovered[r.id];
      ctx.beginPath(); ctx.arc(x, y, S * 0.034, 0, Math.PI * 2);
      ctx.fillStyle = seen ? '#e9a23b' : '#ffffff'; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(28,70,49,0.85)'; ctx.stroke();
      ctx.fillStyle = seen ? '#3a2606' : '#1c4631';
      ctx.font = '700 ' + Math.round(S * 0.040) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(r.num, x, y + 0.5);
    });
    /* hero arrow */
    var ha = Math.atan2(Math.cos(heroYaw), Math.sin(heroYaw));
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ha);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1c4631'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(S * 0.055, 0); ctx.lineTo(-S * 0.032, S * 0.034); ctx.lineTo(-S * 0.016, 0); ctx.lineTo(-S * 0.032, -S * 0.034); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  var pinRay = new T.Raycaster();
  var _pinDir = new T.Vector3();
  function pinOccluded(ax, ay, az) {
    _pinDir.set(ax - camera.position.x, ay - camera.position.y, az - camera.position.z);
    var len = _pinDir.length();
    if (len < 0.5) return false;
    _pinDir.divideScalar(len);
    pinRay.set(camera.position, _pinDir); pinRay.near = 0.05; pinRay.far = len - 0.9;
    var hits = pinRay.intersectObjects(colliderMeshes, false);
    return hits.length > 0;
  }
  function updatePins() {
    var Wv = window.innerWidth, Hv = window.innerHeight;
    camera.getWorldDirection(_camDir);
    for (var i = 0; i < C.records.length; i++) {
      var r = C.records[i], el = recordMarkers[i]; if (!el) continue;
      _pv.set(r.anchor[0], r.anchor[1], r.anchor[2]);
      var dx = _pv.x - camera.position.x, dy = _pv.y - camera.position.y, dz = _pv.z - camera.position.z;
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var front = (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) > 0.5;
      _pv.project(camera);
      var hd = Math.hypot(heroPos.x - r.anchor[0], heroPos.z - r.anchor[2]);
      var vis = front && _pv.z < 1 && _pv.z > -1 && dist < 46 && dist > 1.0 && hd < 26 && W.mode === 'explore' && !pinOccluded(r.anchor[0], r.anchor[1], r.anchor[2]);
      if (vis) {
        var sx = (_pv.x * 0.5 + 0.5) * Wv, sy = (-_pv.y * 0.5 + 0.5) * Hv;
        el.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0)';
        el.style.opacity = String(clamp(1.35 - hd / 30, 0.45, 1));
      } else el.style.opacity = '0';
      el.classList.toggle('is-visible', vis);
      el.classList.toggle('is-hover', hoverIdx === i || activeIdx === i);
      el.classList.toggle('is-active', activeIdx === i);
      el.classList.toggle('is-seen', !!discovered[r.id]);
      el.style.pointerEvents = vis ? 'auto' : 'none';
    }
    drawMinimap();
  }

  function dismissIntro() {
    if (W.mode !== 'intro') return;
    W.mode = 'explore';
    doc.body.dataset.mode = 'explore';
    if (ui.intro) ui.intro.classList.add('is-hidden');
    introT = 0;
    updateCamera(0.016, false);
  }

  /* =====================================================================
     MAIN LOOP
     ===================================================================== */
  var time = 0, frameCount = 0, lastNow = 0;
  var _tmpSize = new T.Vector2();

  function frame(now) {
    requestAnimationFrame(frame);
    if (!W.ready) return;
    var dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
    lastNow = now;
    time += dt;
    tick(dt);
    if (renderEnabled) renderFrame();
    frameCount++; W.frames = frameCount;
  }
  var renderEnabled = true;

  function tick(dt) {
    var wx = 0, wz = 0;
    if (W.mode === 'explore' && !editorActive()) {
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
    } else { curSpeed = 0; }
    simulate(dt, wx, wz, !!keys.run);
    updateCamera(dt, false);
    if (ED && ED.ready) editorTick(dt);

    /* lights: sun follows hero for crisp shadows (After: Tight Shadow texel-snap 이 대신 추적) */
    if (!tightShadow) {
      sunLight.position.set(heroPos.x + sunDir.x * 60, heroY + sunDir.y * 60, heroPos.z + sunDir.z * 60);
      sunLight.target.position.set(heroPos.x, heroY, heroPos.z);
      sunLight.target.updateMatrixWorld();
    }
    bounceLight.target.position.set(heroPos.x, heroY + 1, heroPos.z); bounceLight.target.updateMatrixWorld();

    for (var i = 0; i < pointLights.length; i++) {
      var l = pointLights[i], u = l.userData;
      var fl = 1 + u.flicker * (0.16 * Math.sin(time * 5.3 + u.seed) + 0.09 * Math.sin(time * 11.7 + u.seed * 2.1) + 0.05 * Math.sin(time * 19.1 + u.seed * 3.3));
      l.intensity = u.base * fl;
      if (u.key === 'fire') { l.position.x = C.fire.x + Math.sin(time * 7.1) * 0.05; l.position.y = C.fire.y + 0.62 + Math.sin(time * 9.3) * 0.05; l.position.z = C.fire.z + Math.cos(time * 6.3) * 0.04; }
      else if (u.key === 'campfire' && C.campFire) { l.position.x = C.campFire.x + Math.sin(time * 6.7) * 0.05; l.position.y = C.campFire.y + 0.62 + Math.sin(time * 8.9) * 0.06; l.position.z = C.campFire.z + Math.cos(time * 6.1) * 0.05; }
    }
    for (var g = 0; g < glows.length; g++) {
      var sp = glows[g], ud = sp.userData;
      var puls = 0.86 + 0.10 * Math.sin(time * 4.1 + ud.seed) + 0.05 * Math.sin(time * 9.7 + ud.seed * 1.7);
      sp.material.opacity = clamp(ud.baseOp * puls, 0, 1);
      sp.scale.setScalar(ud.baseScale * (0.96 + 0.06 * Math.sin(time * 3.3 + ud.seed)));
    }
    for (var h = 0; h < recordHalos.length; h++) {
      var hs = recordHalos[h], hud = hs.userData;
      var act = (h === hoverIdx || h === activeIdx);
      var pulse = 1 + 0.05 * Math.sin(time * 2.1 + hud.seed);
      hs.scale.setScalar(hud.baseScale * pulse * (act ? 1.16 : 1));
      hs.material.opacity = (act ? 0.36 : 0.15) * (0.9 + 0.1 * Math.sin(time * 2.7 + hud.seed));
    }
    var bufSize = renderer.getDrawingBufferSize(_tmpSize);
    for (var d = 0; d < driftFields.length; d++) {
      var df = driftFields[d]; df.mat.uniforms.uTime.value = time;
      df.mat.uniforms.uProjScale.value = bufSize.y * 0.5 / Math.tan((camera.fov || 46) * Math.PI / 360);
    }
    for (var lf = 0; lf < leafFields.length; lf++) {
      var lfm = leafFields[lf].mat; lfm.uniforms.uTime.value = time;
      lfm.uniforms.uProjScale.value = bufSize.y * 0.5 / Math.tan((camera.fov || 46) * Math.PI / 360);
    }
    if (destMarker && destMarker.visible) {
      var dm = destMarker.userData;
      var dp = 0.5 + 0.5 * Math.sin(time * 4.6);
      if (dm.glow) { dm.glow.material.opacity = 0.22 + 0.14 * dp; dm.glow.scale.setScalar(1.45 + 0.2 * dp); }
      if (dm.ring) { dm.ring.scale.setScalar(0.94 + 0.08 * dp); dm.ring.material.opacity = 0.78 + 0.2 * dp; }
      if (dm.ring2) { dm.ring2.scale.setScalar(1.04 - 0.18 * dp); dm.ring2.material.opacity = 0.25 + 0.35 * dp; }
      if (dm.dot) { dm.dot.scale.setScalar(0.85 + 0.25 * dp); dm.dot.material.opacity = 0.65 + 0.3 * dp; }
    }
    updatePins();
    if (portalSystem) portalSystem.update(dt, time);
    updateDeers(dt);
    if (gigaTick) gigaTick(dt, time);
    updateZoneCulling(false);
  }

  /* =====================================================================
     BOOT & API
     ===================================================================== */
  function buildDestMarker() {
    var g = new T.Group();
    var glowMat = new T.SpriteMaterial({ map: vfxTex.glow || null, color: 0x7fe8d8, transparent: true, opacity: 0.32, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
    var glow = new T.Sprite(glowMat); glow.scale.setScalar(1.55); glow.position.y = 0.16; glow.renderOrder = 4;
    var ring = new T.Mesh(new T.RingGeometry(0.40, 0.50, 56), new T.MeshBasicMaterial({ color: 0x9ff3e6, transparent: true, opacity: 0.92, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.renderOrder = 6;
    var ring2 = new T.Mesh(new T.RingGeometry(0.235, 0.275, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.032; ring2.renderOrder = 6;
    var dot = new T.Mesh(new T.CircleGeometry(0.085, 24), new T.MeshBasicMaterial({ color: 0xf2fffb, transparent: true, opacity: 0.95, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    dot.rotation.x = -Math.PI / 2; dot.position.y = 0.034; dot.renderOrder = 6;
    g.add(glow); g.add(ring); g.add(ring2); g.add(dot);
    g.visible = false; g.userData = { ring: ring, ring2: ring2, dot: dot, glow: glow };
    scene.add(g);
    return g;
  }
  /* =====================================================================
     After 전용 — Contact Shadow Decal (주인공·사슴 2마리·포털 2기 발밑) + Anisotropy Max
     ===================================================================== */
  function buildGfxStage() {
    if (!GFX) return;
    // 1) 주인공 발밑 (매 프레임 추적 — syncGfxFrame)
    gfxHeroContact = GFX.createContactShadow({ size: 1.8, opacity: 0.66, softness: 0.44, y: 0.02 });
    gfxHeroContact.visible = false;
    scene.add(gfxHeroContact); gfxContacts.push(gfxHeroContact);
    // 2) 사슴 2마리 발밑
    deers.forEach(function (d) {
      var cs = GFX.createContactShadow({ size: 1.85 * d.scale, opacity: 0.52, softness: 0.44, y: 0.05 });
      cs.position.set(d.x, d.y + 0.05, d.z);
      alignContact(cs, d.x, d.z);
      scene.add(cs); gfxContacts.push(cs);
    });
    // 3) 마법 포탈 2기 발밑
    (C.portals || []).forEach(function (p) {
      var gy = C.terrainH(p.x, p.z);
      var cs = GFX.createContactShadow({ size: 3.9 * (p.scale || 1), opacity: 0.44, softness: 0.46, y: 0.045 });
      cs.position.set(p.x, gy + 0.045, p.z);
      alignContact(cs, p.x, p.z);
      scene.add(cs); gfxContacts.push(cs);
    });
  }

  function afterReady() {
    if (GFX) { GFX.applyMaxAnisotropy(scene, renderer); buildGfxStage(); }
    destMarker = buildDestMarker();
    buildGlows(); buildRecords(); buildVfx();
    initEditor();
    buildMinimapBase();
    initZoneDefs();

    updateCamera(0.016, true);
    tick(0.016);
    updateZoneCulling(true);
    renderFrame();

    W.ready = true; W.frames = 0;
    W.info.world = { colliders: colliders.length, scatter: scatterPlaced, glows: glows.length, pointLights: pointLights.length, tris: Math.round(scatterStats.tris), palette: ED.defList.length };
    W.info.lite = LITE; W.info.software = IS_SOFTWARE; W.info.bounds = C.bounds.radius;
    W.info.gfx = !!GFX; W.info.gfxTier = GFX ? GFX.tier.tier : null;
    W.mode = 'intro';
    doc.body.dataset.mode = 'intro';
    if (ui.loader) ui.loader.classList.add('is-hidden');
    if (ui.intro) ui.intro.classList.remove('is-hidden');
    lastNow = 0;
    requestAnimationFrame(frame);
  }

  function bindUi() {
    ui.intro = qs('#intro'); ui.introBtn = qs('#introBtn');
    ui.drawer = qs('#drawer'); ui.drawerBody = qs('#drawerBody'); ui.drawerClose = qs('#drawerClose');
    ui.loader = qs('#loader'); ui.loaderBar = qs('#loaderBar'); ui.loaderTip = qs('#loaderTip');
    ui.pins = qs('#pins'); ui.hud = qs('#hud'); ui.discovered = qs('#discovered');
    ui.minimap = qs('#minimap');
    if (ui.introBtn) ui.introBtn.addEventListener('click', dismissIntro);
    if (ui.drawerClose) ui.drawerClose.addEventListener('click', closeDrawer);
    if (ui.intro) {
      var tips = C.copy.loading.tips;
      if (ui.loaderTip) ui.loaderTip.textContent = tips[Math.floor(Math.random() * tips.length)];
    }
    updateProgress();
  }

  bindUi();
  Promise.all([skyReady, skyBgReady, groundReady, scatterReady, vfxReady, heroReady, deerReady, portalReady, gigaReady]).then(function () {
    afterReady();
  }).catch(function (e) {
    console.error('[meadow] boot failed', e);
    W.error = String(e && e.message || e);
    if (ui.loaderTip) ui.loaderTip.textContent = '[불러오기 오류: ' + W.error + ']';
  });

  window.addEventListener('resize', function () {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCapNow()));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight; applyFov();
    sizePost();
  });

  /* ---------- verification / scripting API ---------- */
  W.camera = camera; W.scene = scene; W.gl = renderer; W.colliders = colliders;
  W.setRenderEnabled = function (v) { renderEnabled = v !== false; };
  W.teleport = function (x, z, yaw) {
    var cb = clampBounds(x, z);
    heroPos.x = cb.x; heroPos.z = cb.z;
    if (yaw !== undefined) heroYaw = yaw;
    heroY = C.terrainH(heroPos.x, heroPos.z); curSpeed = 0; animSpeed = 0;
    heroRoot.position.set(heroPos.x, heroY, heroPos.z); heroRoot.rotation.y = heroYaw;
    updateCamera(0.016, true); tick(0.016);
  };
  W.setOrbit = function (theta, phi, dist) {
    if (theta !== undefined) orbit.theta = theta;
    if (phi !== undefined) orbit.phi = clamp(phi, C.camera.minPhi, C.camera.maxPhi);
    if (dist !== undefined) orbit.dist = clampDist(dist);
    updateCamera(0.016, true); tick(0.016);
  };
  W.dismissIntro = dismissIntro;
  W.finishIntro = function () {
    if (W.mode === 'intro') { W.mode = 'explore'; doc.body.dataset.mode = 'explore'; if (ui.intro) ui.intro.classList.add('is-hidden'); }
    introT = 1; updateCamera(0.016, true); tick(0.016); renderFrame();
  };
  W.triStats = function () {
    var out = {}; var sn = scatterRoot.children;
    for (var i = 0; i < sn.length; i++) {
      var o = sn[i], nm = (o.name || '').split('|')[1] || '?'; var t = 0, m = 1;
      if (o.isInstancedMesh) { m = o.count; t = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }
      else o.traverse(function (q) { if (q.isMesh && q.geometry) t += (q.geometry.index ? q.geometry.index.count : q.geometry.attributes.position.count) / 3; });
      out[nm] = (out[nm] || 0) + t * m;
    }
    return out;
  };
  W.openDrawer = openDrawer; W.openRecord = openDrawer; W.closeDrawer = closeDrawer; W.closeRecord = closeDrawer;
  W.finishDrawer = function () { if (!ui.drawer) return; var tr = ui.drawer.style.transition; ui.drawer.style.transition = 'none'; ui.drawer.classList.add('is-open'); void ui.drawer.offsetWidth; ui.drawer.style.transition = tr; };
  W.state = function () {
    return { x: heroPos.x, y: heroY, z: heroPos.z, yaw: heroYaw, speed: curSpeed, animSpeed: animSpeed, orbit: { theta: orbit.theta, phi: orbit.phi, dist: orbit.dist }, cam: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, weights: [wI, wW, wR], activeIdx: activeIdx, hoverIdx: hoverIdx, dest: dest ? { x: dest.x, z: dest.z } : null, mode: W.mode, gfxMode: !!GFX };
  };
  /* AAA 그래픽 코어 v1.0 검수 API — Before(?gfx=0)에서는 null */
  W.gfx = GFX ? {
    on: true,
    pipe: function () { return gfxPipeline; },
    info: function () { return GFX.info(); },
    pipeline: function () { return gfxPipeline ? gfxPipeline.info() : null; },
    tight: function () { return tightShadow ? tightShadow.info() : null; },
    rims: function () { var o = {}; for (var k in gfxRim) if (gfxRim[k]) o[k] = gfxRim[k].info(); return o; },
    contacts: function () { return gfxContacts.length; },
    contactHandle: function (i) { return gfxContacts[i] || null; },
    contactList: function () {
      return gfxContacts.map(function (c) {
        return { pos: c.position.toArray().map(function (v) { return +v.toFixed(3); }), visible: c.visible,
          size: c.userData.contactShadow ? [c.userData.contactShadow.sizeW, c.userData.contactShadow.sizeH] : null,
          opacity: c.material.uniforms.uOpacity.value };
      });
    },
    heroContact: function () { return gfxHeroContact ? { pos: gfxHeroContact.position.toArray().map(function (v) { return +v.toFixed(3); }), opacity: gfxHeroContact.material.uniforms.uOpacity.value, visible: gfxHeroContact.visible } : null; },
    exposure: function () { return gfxExposure; },
    setExposure: function (v) { gfxExposure = v; renderFrame(); return gfxExposure; },
    rim: function () { return gfxRim.hero; },
    heroContactHandle: function () { return gfxHeroContact; },
    set: function (k, v) { if (gfxPipeline) gfxPipeline.set(k, v); return gfxPipeline ? gfxPipeline.get(k) : null; },
    renderNow: function () { renderFrame(); return true; }
  } : null;
  W.heroInfo = function () { return heroInfo; };
  W.portals = portalSystem ? {
    state: function () { return portalSystem.state(); },
    enter: function () { return portalSystem.tryEnter(); },
    click: function (idx) { return portalSystem.clickPortal(idx); },
    anchor: function (id) { return portalSystem.anchorOf(id); },
    screenOf: function (id) {
      var a = portalSystem.anchorOf(id); if (!a) return null;
      _pv.set(a.x, a.y + 1.2 * a.scale, a.z); _pv.project(camera);
      return { x: (_pv.x * 0.5 + 0.5) * window.innerWidth, y: (-_pv.y * 0.5 + 0.5) * window.innerHeight, z: _pv.z };
    }
  } : null;
  W.deers = function () {
    return deers.map(function (d) {
      return { x: d.x, z: d.z, y: +d.y.toFixed(3), scale: d.scale, clip: d.acts[d.cur].a.getClip().name, clipTime: +d.acts[d.cur].a.time.toFixed(2), weight: +d.acts[d.cur].a.getEffectiveWeight().toFixed(3), weights: d.wts.map(function (w) { return +w.toFixed(3); }), weightSum: +d.wts.reduce(function (a, b) { return a + b; }, 0).toFixed(3), clips: d.acts.map(function (a) { return a.a.getClip().name; }), mixerTime: +d.mixer.time.toFixed(2) };
    });
  };
  W.screenOf = function (i) {
    var r = C.records[i]; _pv.set(r.anchor[0], r.anchor[1], r.anchor[2]); _pv.project(camera);
    return { x: (_pv.x * 0.5 + 0.5) * window.innerWidth, y: (-_pv.y * 0.5 + 0.5) * window.innerHeight, z: _pv.z };
  };
  W.hoverAt = function (clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    ndc.x = ((clientX - r.left) / r.width) * 2 - 1; ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    return pickRecord();
  };
  W.simulateInput = function (wishX, wishZ, run, seconds) {
    var steps = Math.round(seconds * 60), dt = 1 / 60;
    for (var i = 0; i < steps; i++) { simulate(dt, wishX, wishZ, run); updateCamera(dt, false); }
    tick(0.016); renderFrame();
  };
  /* advance the full tick pipeline deterministically for checks / previews */
  W.advance = function (seconds, dt) {
    dt = dt || 1 / 60;
    var n = Math.max(1, Math.round(seconds / dt));
    for (var i = 0; i < n; i++) { time += dt; tick(dt); }
    renderFrame();
  };
  W.editor = {
    open: function () { openEditor(); }, close: function () { closeEditor(); }, toggle: function () { toggleEditor(); },
    state: function () {
      return {
        active: ED.active, ready: ED.ready, placing: ED.placing, selected: ED.selected ? ED.selected.id : null,
        ghost: ED.ghostPos ? { x: ED.ghostPos.x, y: ED.ghostPos.y, z: ED.ghostPos.z, visible: ghostGroup.visible } : null,
        drag: ED.drag ? ED.drag.mode : null,
        grid: ED.grid, gridOn: ED.gridOn, rotSnap: ED.rotSnap, count: ED.items.length,
        history: ED.history.length, future: ED.future.length,
        items: ED.items.map(function (it) { return { id: it.id, type: it.type, name: it.name, x: +it.x.toFixed(3), y: +it.y.toFixed(3), z: +it.z.toFixed(3), ry: +it.ry.toFixed(4), s: +it.s.toFixed(3) }; }),
        palette: ED.defList.map(function (d) { return { id: d.id, name: d.name, cat: d.cat }; }),
        colliders: colliders.length, editorColliders: colliders.filter(function (c) { return c.editor; }).length
      };
    },
    select: function (id) { selectItem(ED.byId[id] || null); },
    undo: undo, redo: redo, exportJSON: exportJSON, exportObject: exportObj,
    importJSON: function (txt, mode) { try { return importData(JSON.parse(txt), mode || 'merge'); } catch (e) { return false; } },
    clear: resetAll, cancel: cancelPlacing,
    placeAt: function (type, x, y, z, ry, s) { if (!ED.defs[type]) return null; pushHistory(); var it = addItem(type, x, y, z, ry, s); if (it) { rebuildEditorColliders(); selectItem(it); saveLayout(); } return it ? it.id : null; }
  };
  W.audit = function () {
    var saved = { x: heroPos.x, z: heroPos.z, yaw: heroYaw, theta: orbit.theta, phi: orbit.phi, dist: orbit.dist, mode: W.mode };
    var wasMode = W.mode; W.mode = 'explore';
    W.teleport(C.spawn.x, C.spawn.z, C.spawn.yaw); orbit.theta = C.camera.theta; orbit.phi = C.camera.phi; orbit.dist = C.camera.dist;
    updateCamera(0.016, true); introT = 1;
    metrics.steps = 0; metrics.dotMin = 1; metrics.dotCount = 0; metrics.backCount = 0; metrics.penCount = 0; metrics.penMax = 0;
    metrics.weightDevMax = 0; metrics.weightMin = 9; metrics.weightMax = 0; metrics.camInside = 0; metrics.camMinClear = 99; metrics.camPullFrames = 0; metrics.camMinArm = 99; metrics.travel = 0; metrics.maxSpeed = 0; metrics.groundClamp = 0; metrics.penPlaces = []; metrics.camPlaces = [];
    metrics.active = true;
    var dt = 1 / 60;
    var waypoints = [
      [0.2, 20.0], [0.0, 16.5], [0.0, 12.0], [0.0, 8.0], [-2.6, 5.2], [-4.6, 2.8], [-4.4, -1.8], [-3.6, -5.2], [-4.4, -8.6], [-1.4, -10.2], [0.0, -12.0],
      [0.0, -16.0], [0.2, -21.0], [0.0, -24.6],
      /* Round 4: 북쪽 너머 석조 요새 쉼터 (서쪽 사면 우회 → 대형 아치 관문 통과 → 안뜰) */
      [-3.8, -24.9], [-6.6, -26.6], [-8.6, -29.6], [-9.9, -32.0], [-11.4, -33.9], [-12.6, -35.1], [-13.0, -36.8], [-13.0, -38.3], [-13.0, -39.9],
      [-13.0, -38.3], [-13.0, -36.8], [-12.6, -35.1], [-11.4, -33.9], [-9.9, -32.0], [-8.6, -29.6], [-6.6, -26.6], [-3.8, -24.9], [0.0, -24.6],
      [0.0, -18.0], [0.0, -12.2],
      /* Round 3: 동쪽 관문 → 구릉 전망대 */
      [6.4, -7.2], [8.9, -4.9], [10.0, -2.6], [12.0, -2.59], [14.4, -2.9], [17.0, -3.4], [21.5, -1.8], [25.5, 1.0], [29.0, 2.0], [30.9, 1.6], [32.6, 0.9],
      [30.9, 1.6], [29.0, 2.0], [25.5, 1.0], [21.5, -1.8], [17.0, -3.4], [14.4, -2.9], [12.0, -2.59], [10.0, -2.6], [8.9, -4.9],
      [5.4, 0.4], [3.6, 0.6],
      /* Round 3: 서쪽 관문 → 꽃언덕 */
      [-4.6, 2.8], [-6.6, 0.6], [-8.2, -0.4], [-9.6, -2.1], [-11.6, -2.55], [-13.6, -2.5], [-18.5, 0.6], [-23.5, 4.8], [-27.5, 7.6],
      [-23.5, 4.8], [-18.5, 0.6], [-13.6, -2.5], [-11.6, -2.55], [-9.6, -2.1], [-8.2, -0.4], [-6.6, 0.6], [-4.6, 2.8],
      [4.2, 4.6], [4.3, 7.8], [0.9, 10.4], [0.0, 12.0], [0.0, 16.0], [0.2, 20.5], [0.2, 23.5]
    ];
    function goto(tx, tz, run, maxSteps) {
      for (var i = 0; i < maxSteps; i++) {
        var dx = tx - heroPos.x, dz = tz - heroPos.z, dl = Math.hypot(dx, dz);
        if (dl < 0.42) return true;
        simulate(dt, dx / dl, dz / dl, run);
        updateCamera(dt, false);
      }
      return false;
    }
    var wpReached = 0, wpTotal = waypoints.length, stuck = null;
    metrics.phase = 'route';
    waypoints.forEach(function (w, wi) {
      var ok = goto(w[0], w[1], Math.hypot(w[0], w[1]) > 18, 900);
      if (ok) wpReached++; else if (!stuck) stuck = { index: wi, x: +heroPos.x.toFixed(2), z: +heroPos.z.toFixed(2) };
    });
    /* explicit wall pushes (must never penetrate) */
    var pushes = [
      { from: [-1.8, 15.2], to: [-1.8, 12.0] },
      { from: [1.8, 15.2], to: [1.8, 12.0] },
      { from: [-10.4, 8.4], to: [-12.0, 8.4] },
      { from: [10.4, 6.0], to: [12.0, 6.0] },
      { from: [0.2, 1.8], to: [0.3, -0.5] },
      { from: [-5.6, 2.0], to: [-7.3, 2.0] },
      { from: [5.8, 1.7], to: [7.5, 1.7] },
      { from: [-5.6, -8.5], to: [-7.7, -8.5] },
      { from: [0.2, -24.4], to: [-0.4, -30.6] },
      /* Round 4: 요새 쉼터(관문 문설주 · 뒤 원형 망루 · 좌우 성벽) + 동쪽 망루 · 동·서 관문 문설주 */
      { from: [-13.0, -39.9], to: [-13.0, -45.5] },
      { from: [-17.4, -33.4], to: [-17.4, -36.9] },
      { from: [-15.0, -42.8], to: [-18.9, -42.8] },
      { from: [-13.0, -39.9], to: [-19.0, -46.0] },
      { from: [-13.0, -39.9], to: [-7.0, -46.0] },
      { from: [32.2, -2.9], to: [37.8, -2.9] },
      { from: [10.4, -4.4], to: [12.0, -4.4] },
      { from: [10.4, -0.7], to: [12.0, -0.7] },
      { from: [-10.4, -4.4], to: [-12.0, -4.4] },
      { from: [-10.4, -0.7], to: [-12.0, -0.7] },
      { from: [-15.6, -42.0], to: [-18.9, -42.0] },
      { from: [-10.4, -41.8], to: [-7.1, -41.8] }
    ];
    var slideMoved = 0, slidePen = 0;
    metrics.phase = 'push';
    pushes.forEach(function (p, pi) {
      metrics.phase = 'push' + pi;
      W.teleport(p.from[0], p.from[1], 0);
      for (var i = 0; i < 240; i++) {
        var dx = p.to[0] - heroPos.x, dz = p.to[1] - heroPos.z, dl = Math.hypot(dx, dz) || 1;
        if (dl < 0.28) break;
        simulate(dt, dx / dl, dz / dl, true); updateCamera(dt, false);
        var pn = penetrationOf(heroPos.x, heroPos.z); if (pn > 0.01) slidePen++;
      }
    });
    /* slide along the west wall: push diagonally into the wall */
    metrics.phase = 'slide';
    W.teleport(10.3, 2.0, 0);
    var sx0 = heroPos.x, sz0 = heroPos.z;
    for (var s = 0; s < 300; s++) { simulate(dt, 0.8, 0.6, false); updateCamera(dt, false); var pn2 = penetrationOf(heroPos.x, heroPos.z); if (pn2 > 0.01) slidePen++; }
    slideMoved = Math.hypot(heroPos.x - sx0, heroPos.z - sz0);
    /* orbit sweep near walls: camera never clips or drops under terrain + 0.85 */
    var spots = [[0.0, 11.4, 0, 2.0], [0.0, 8.6, 0, 2.5], [-3.6, 8.2, 0, 2.2], [1.6, 8.6, 0, 2.2], [-8.2, 8.6, 0, 2.4], [8.4, 8.4, 0, 2.4], [-4.8, -8.6, 0, 2.4], [0.0, -10.6, 0, 2.4], [0.0, -24.0, 0, 2.6], [4.6, 0.0, 0, 2.0], [-5.0, -0.5, 0, 2.0],
      /* Round 4: 요새 쉼터 안뜰·관문 앞·뒤 카메라 스프링암 점검 */
      [-13.0, -38.8, 0, 2.6], [-13.0, -39.6, 0, 2.4], [-13.0, -34.6, 0, 2.6], [33.0, 0.6, 0, 2.6], [33.0, -2.4, 0, 2.4]];
    spots.forEach(function (sp) {
      W.teleport(sp[0], sp[1], sp[2]);
      for (var a = 0; a < 24; a++) {
        orbit.theta = a / 24 * Math.PI * 2; orbit.phi = (a % 2 ? 0.10 : 0.42); orbit.dist = sp[3] > 2.2 ? 4.6 : 3.9;
        updateCamera(dt, true);
      }
    });
    metrics.active = false;
    var out = {
      routeSteps: metrics.steps, waypointsReached: wpReached, waypointsTotal: wpTotal, stuck: stuck,
      dotMin: +metrics.dotMin.toFixed(4), dotSamples: metrics.dotCount, backWalkSamples: metrics.backCount,
      routePenetrations: metrics.penCount, penetrationMax: +metrics.penMax.toFixed(4), slidePenetrations: slidePen, slideMoved: +slideMoved.toFixed(2),
      weightSumMin: +metrics.weightMin.toFixed(5), weightSumMax: +metrics.weightMax.toFixed(5), weightSumMaxDev: +metrics.weightDevMax.toFixed(6),
      camInsideCollider: metrics.camInside, camMinClearance: +metrics.camMinClear.toFixed(3), camPullFrames: metrics.camPullFrames, camMinArm: +metrics.camMinArm.toFixed(2), groundClampedFrames: metrics.groundClamp,
      travel: +metrics.travel.toFixed(1), maxSpeed: +metrics.maxSpeed.toFixed(2), colliders: colliders.length, scatter: scatterPlaced, mixerTimeScale: mixer ? mixer.timeScale : null,
      tris: Math.round(scatterStats.tris), penPlaces: metrics.penPlaces, camPlaces: metrics.camPlaces
    };
    W.lastAudit = out;
    W.mode = wasMode;
    W.teleport(saved.x, saved.z, saved.yaw); orbit.theta = saved.theta; orbit.phi = saved.phi; orbit.dist = saved.dist; introT = 1; updateCamera(0.016, true); tick(0.016); renderFrame();
    return out;
  };
})();
