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
          var GRD = C.sky.grade || {};
          var TH = 0.34, CAP = 0.66, KS = 0.75, GR = GRD.gain ? GRD.gain[0] : 0.72, GG = GRD.gain ? GRD.gain[1] : 0.80, GB = GRD.gain ? GRD.gain[2] : 1.12;
          var HM = GRD.horizonMul === undefined ? 0.62 : GRD.horizonMul;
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
              else if (mx < 0.30) { r *= HM; g *= HM; b *= HM; } /* horizon haze keeps deep indigo without crushing it */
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

  var gltfSources = {};
  var scatterReady = stoneTexReady.then(function () {
    var list = C.scatter || [];
    var cache = {};
    return Promise.all(list.map(function (g) {
      var p = cache[g.url] || (cache[g.url] = loadGLTF(g.url));
      return p.then(function (gltf) { if (!gltfSources[g.url]) gltfSources[g.url] = gltf.scene; placeGroup(g, gltf.scene); });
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
  var LI = C.lighting || {};
  var hemi = new THREE.HemisphereLight(LI.hemiSky || 0x35529e, LI.hemiGround || 0x18130f, LI.hemiIntensity === undefined ? 0.62 : LI.hemiIntensity); scene.add(hemi);
  var moonLight = new THREE.DirectionalLight(LI.moonColor || 0xb0c7ff, LI.moonIntensity === undefined ? 1.26 : LI.moonIntensity); scene.add(moonLight); scene.add(moonLight.target);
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
  var warmFill = new THREE.DirectionalLight(LI.warmColor || 0xffae74, LI.warmIntensity === undefined ? 0.27 : LI.warmIntensity); warmFill.position.set(4, 6, 18); warmFill.target.position.set(0, 1, -4); scene.add(warmFill); scene.add(warmFill.target);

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
     ROUND 6 — 마법 포털 (03 ↔ 01 ↔ 02) · 서쪽 달빛 정원 / 동쪽 회랑 쉼터
     ===================================================================== */
  var portalSystem = (window.WorldPortal && C.portals && C.portals.length) ? window.WorldPortal.create({
    THREE: THREE, scene: scene, portals: C.portals, url: 'vendor/scene/portal_magic.glb',
    terrainH: function (x, z) { return C.terrainH(x, z); },
    getHero: function () { return heroPos; },
    getGlowTex: function () { return vfxTex.glow; },
    maxAniso: MAX_ANISO,
    addCollider: function (x0, y0, z0, x1, y1, z1, label) { pushBox(new THREE.Box3(V3(x0, y0, z0), V3(x1, y1, z1)), 'portal', label); },
    canPrompt: function () { return W03.ready && !editorActive() && activeIdx < 0 && !(drawer && drawer.classList.contains('open')); },
    canEnter: function () { return W03.ready && !editorActive() && activeIdx < 0 && !(drawer && drawer.classList.contains('open')); },
    walkTo: function (x, z) {
      if (x < C.bounds.xMin || x > C.bounds.xMax || z < C.bounds.zMin || z > C.bounds.zMax) return false;
      if (blockedAt(x, z, H.radius + 0.08)) return false;
      _reach = buildReach();
      if (!reachable(x, z)) return false;
      setDest({ x: x, z: z });
      return true;
    }
  }) : null;
  var portalReady = portalSystem ? vfxReady.then(function () { return portalSystem.init(); }) : Promise.resolve(false);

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
      if (editorActive()) return;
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
  function editorActive() { return !!(ED && ED.ready && ED.active); }

  /* multi-touch pinch zoom — two fingers widen or narrow the orbit distance */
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
      if (pointer.dragging) {
        orbit.theta -= dx * 0.0052;
        orbit.phi = clamp(orbit.phi + dy * 0.0036, C.camera.minPhi, C.camera.maxPhi);
      }
    } else if (!editorActive() && (pointer.type === 'mouse' || e.pointerType === 'mouse')) {
      var idx = pickRecord();
      hoverIdx = idx;
      canvas.style.cursor = idx >= 0 ? 'pointer' : (pointer.down ? 'grabbing' : 'default');
    }
  });
  function endPointer(e) {
    if (touches.has(e.pointerId)) touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (!pointer.down || e.pointerId !== pointer.id) return;
    var moved = Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY);
    /* one slop value decides both: drag never rotates below it, click never fires above it */
    var wasDrag = pointer.dragging || moved > pointerSlop(e);
    pointer.down = false; pointer.dragging = false; pointer.id = -1;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    if (pointer.editorConsumed) {
      pointer.editorConsumed = false;
      setPointerFromEvent(e);
      editorPointerUp(e, wasDrag);
      return;
    }
    if (wasDrag) return;
    setPointerFromEvent(e);
    if (editorActive()) { editorCanvasClick(e); return; }
    if (activeIdx >= 0) { closeRecord(); return; } /* a click on the backdrop only closes the drawer */
    if (portalSystem) {
      var pi = portalSystem.pick(ndc, camera);
      if (pi >= 0 && portalSystem.clickPortal(pi) !== 'none') return;
    }
    var idx = pickRecord();
    if (idx >= 0) { openRecord(idx); return; }
    var g = pickGround();
    if (g) { setDest(g); }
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
    var dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    orbit.dist = clampDist(orbit.dist * Math.exp(dy * 0.00085));
  }, { passive: false });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('keydown', function (e) {
    if (editorActive()) return;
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
  var ED = {
    ready: false, active: false, placing: null, palDown: false,
    defs: {}, defList: [], cats: [],
    items: [], byId: {}, uid: 1, selected: null,
    grid: 0.25, gridOn: true, rotSnap: true,
    history: [], future: [],
    drag: null, collidersDirty: false, ghostWrap: null, ghostPos: null, statusTimer: 0
  };
  var editorRoot = new THREE.Group(); editorRoot.name = 'editor-items'; scene.add(editorRoot);
  var selRoot = new THREE.Group(); selRoot.visible = false; scene.add(selRoot);
  var axisRoot = new THREE.Group(); axisRoot.visible = false; scene.add(axisRoot);
  var ghostGroup = new THREE.Group(); ghostGroup.visible = false; scene.add(ghostGroup);
  var ghostRing = null;
  var selBox = null, selRing = null, axisDefs = [], axisMeshes = [];
  var edMaxItems = function () { return (C.editor && C.editor.maxItems) || 300; };

  function initEditorDefs() {
    var pal = (C.editor && C.editor.palette) || [];
    pal.forEach(function (p) {
      var src = gltfSources[p.url]; if (!src) return;
      var bb = new THREE.Box3().setFromObject(src);
      if (bb.isEmpty()) return;
      var c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      var def = { id: p.id, name: p.name, cat: p.cat || '소품', url: p.url, s: p.s || 1, src: src, cx: c.x, cz: c.z, minY: bb.min.y, size: sz };
      ED.defs[p.id] = def; ED.defList.push(def);
      if (ED.cats.indexOf(def.cat) < 0) ED.cats.push(def.cat);
    });
  }

  function initGizmo() {
    var boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    selBox = new THREE.LineSegments(boxGeo, new THREE.LineBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }));
    selBox.renderOrder = 30; selRoot.add(selBox);
    var ringGeo = new THREE.RingGeometry(0.92, 1.0, 64); ringGeo.rotateX(-Math.PI / 2);
    selRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x8fe6db, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    selRing.renderOrder = 29; selRoot.add(selRing);
    var ring2 = new THREE.RingGeometry(0.22, 0.30, 32); ring2.rotateX(-Math.PI / 2);
    ghostRing = new THREE.Mesh(ring2, new THREE.MeshBasicMaterial({ color: 0x8fe6db, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    ghostRing.renderOrder = 29; ghostRing.visible = false; ghostGroup.add(ghostRing);
    var axes = [
      { key: 'x', color: 0xff7d6e, dir: new THREE.Vector3(1, 0, 0) },
      { key: 'y', color: 0x8fe6db, dir: new THREE.Vector3(0, 1, 0) },
      { key: 'z', color: 0x8aa8ff, dir: new THREE.Vector3(0, 0, 1) }
    ];
    axes.forEach(function (a) {
      var mat = new THREE.MeshBasicMaterial({ color: a.color, depthTest: false, transparent: true, opacity: 0.96, toneMapped: false });
      var grp = new THREE.Group();
      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.72, 10), mat);
      shaft.position.y = 0.54; shaft.renderOrder = 32; shaft.userData.gizmoAxis = a.key; grp.add(shaft);
      var head = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 14), mat);
      head.position.y = 1.0; head.renderOrder = 32; head.userData.gizmoAxis = a.key; grp.add(head);
      grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.dir);
      grp.visible = false; axisRoot.add(grp); axisDefs.push(grp); axisMeshes.push(shaft, head);
    });
  }

  function buildWrap(it) {
    var def = ED.defs[it.type]; if (!def) return null;
    var wrap = new THREE.Group();
    var inner = def.src.clone(true);
    inner.position.set(-def.cx, -def.minY, -def.cz);
    wrap.add(inner);
    wrap.rotation.order = 'YXZ';
    wrap.rotation.y = it.ry;
    wrap.scale.setScalar(def.s * it.s);
    wrap.position.set(it.x, C.terrainH(it.x, it.z) + it.y, it.z);
    wrap.name = 'decor';
    wrap.userData.editorId = it.id;
    wrap.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true; } });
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
    var it = {
      id: 'd' + (ED.uid++), type: type, name: def.name,
      x: clamp(Number(x) || 0, C.bounds.xMin, C.bounds.xMax),
      y: clamp(Number(y) || 0, 0, 9),
      z: clamp(Number(z) || 0, C.bounds.zMin, C.bounds.zMax),
      ry: Number(ry) || 0, s: clamp(s === undefined ? 1 : (Number(s) || 1), 0.5, 2.5),
      wrap: null, colMesh: null, collider: null
    };
    it.wrap = buildWrap(it); if (!it.wrap) return null;
    editorRoot.add(it.wrap);
    ED.items.push(it); ED.byId[it.id] = it;
    ED.collidersDirty = true; _reach = null;
    return it;
  }

  function rebuildEditorColliders() {
    colliders = colliders.filter(function (c) { return !c.editor; });
    colliderMeshes = colliderMeshes.filter(function (m) { return !m.userData.editorCollider; });
    ED.items.forEach(function (it) {
      if (it.colMesh) { collisionRoot.remove(it.colMesh); it.colMesh = null; }
      it.collider = null;
    });
    ED.items.forEach(function (it) {
      if (!it.wrap) return;
      it.wrap.updateMatrixWorld(true);
      var box = new THREE.Box3().setFromObject(it.wrap); if (box.isEmpty()) return;
      var c = { minX: box.min.x, minY: box.min.y, minZ: box.min.z, maxX: box.max.x, maxY: box.max.y, maxZ: box.max.z, kind: 'editor', label: it.type, editor: true };
      colliders.push(c); it.collider = c;
      var sx = Math.max(0.03, c.maxX - c.minX), sy = Math.max(0.03, c.maxY - c.minY), sz = Math.max(0.03, c.maxZ - c.minZ);
      var m = new THREE.Mesh(unitBox, colliderMat);
      m.position.set((c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, (c.minZ + c.maxZ) / 2);
      m.scale.set(sx, sy, sz); m.visible = false; m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true);
      m.userData.collider = c; m.userData.editorCollider = true;
      collisionRoot.add(m); colliderMeshes.push(m); it.colMesh = m;
    });
    ED.collidersDirty = false; _reach = null;
  }

  /* ---------- selection highlight + axis gizmo ---------- */
  function updateGizmo() {
    var it = ED.selected;
    if (!editorActive() || !it || !it.wrap) { selRoot.visible = false; axisRoot.visible = false; return; }
    it.wrap.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(it.wrap);
    var c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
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
    colliders = colliders.filter(function (c) { return !c.editor; });
    colliderMeshes = colliderMeshes.filter(function (m) { return !m.userData.editorCollider; });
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
  function edKey() { return (C.editor && C.editor.storageKey) || 'w03.decor.layout.v1'; }
  function saveLayout() {
    try {
      var data = { format: 'w03-decor-layout', version: 1, world: 'w03', savedAt: new Date().toISOString(), items: snapshot() };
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
      format: 'w03-decor-layout', version: 1, world: 'w03', savedAt: new Date().toISOString(),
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
      clean.push({ type: d.type, x: clamp(x, C.bounds.xMin, C.bounds.xMax), y: clamp(isFinite(y) ? y : 0, 0, 9), z: clamp(z, C.bounds.zMin, C.bounds.zMax), ry: isFinite(ry) ? ry : 0, s: clamp(isFinite(s) ? s : 1, 0.5, 2.5) });
    }
    if (!clean.length) { setEdStatus('[불러올 소품이 없습니다]'); return false; }
    pushHistory();
    var base = mode === 'replace' ? [] : snapshot();
    restoreLayout(base.concat(clean));
    if (mode !== 'replace') { ED.items.forEach(function (it) { }); }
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
    var wrap = new THREE.Group();
    var inner = def.src.clone(true);
    inner.position.set(-def.cx, -def.minY, -def.cz);
    inner.traverse(function (o) {
      if (!o.isMesh) return;
      var cloneMat = function (m) {
        var c = m.clone(); c.transparent = true; c.opacity = 0.52; c.depthWrite = false;
        if (c.emissive) { c.emissive = new THREE.Color(0x7fe0d6); c.emissiveIntensity = 0.28; }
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
        var hx = clamp(h.point.x, C.bounds.xMin, C.bounds.xMax), hz = clamp(h.point.z, C.bounds.zMin, C.bounds.zMax);
        if (h.point.y > C.terrainH(hx, hz) + 0.03) return { x: hx, z: hz, surfaceY: h.point.y, onSurface: true };
      }
    }
    /* 2) terrain (flat street + raised plaza dais) */
    var o = raycaster.ray.origin, d = raycaster.ray.direction;
    if (d.y > -0.02) return null;
    var t = -o.y / d.y; if (t < 0 || t > 340) return null;
    var h0 = C.terrainH(o.x + d.x * t, o.z + d.z * t);
    t = (o.y - h0) / -d.y; if (t < 0 || t > 340) return null;
    var px = clamp(o.x + d.x * t, C.bounds.xMin, C.bounds.xMax), pz = clamp(o.z + d.z * t, C.bounds.zMin, C.bounds.zMax);
    return { x: px, z: pz, surfaceY: C.terrainH(px, pz), onSurface: false };
  }
  function updateGhost() {
    if (!ED.placing || !ED.ghostWrap) { ghostGroup.visible = false; return; }
    var g = editorPickGroundEx(null);
    if (!g) { ghostGroup.visible = false; return; }
    var x = clamp(snapVal(g.x), C.bounds.xMin, C.bounds.xMax), z = clamp(snapVal(g.z), C.bounds.zMin, C.bounds.zMax);
    var gy = C.terrainH(x, z);
    var off = g.onSurface ? clamp(g.surfaceY - gy, 0, 9) : 0;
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
      var box = new THREE.Box3().setFromObject(itA.wrap);
      var c = box.getCenter(new THREE.Vector3());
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
        it.y = clamp(Math.round((d.start.y + delta) * 20) / 20, 0, 9);
      } else {
        var mvPx = (e.clientX - d.sx) * d.ux + (e.clientY - d.sy) * d.uy;
        delta = mvPx / d.pxPerUnit;
        if (d.axis === 'x') it.x = clamp(snapVal(d.start.x + delta), C.bounds.xMin, C.bounds.xMax);
        else it.z = clamp(snapVal(d.start.z + delta), C.bounds.zMin, C.bounds.zMax);
      }
      applyItemTransform(it); syncInspectorValues();
    } else if (d.mode === 'item') {
      if (!pointer.dragging) return;
      if (!d.histPushed) { pushHistory(); d.histPushed = true; }
      var g = editorPickGroundEx(d.item.id); if (!g) return;
      var x = clamp(snapVal(g.x), C.bounds.xMin, C.bounds.xMax), z = clamp(snapVal(g.z), C.bounds.zMin, C.bounds.zMax);
      var gy = C.terrainH(x, z);
      d.item.x = x; d.item.z = z; d.item.y = g.onSurface ? clamp(g.surfaceY - gy, 0, 9) : 0;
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
    ED.items = ED.items.filter(function (x) { return x !== it; });
    delete ED.byId[it.id];
    ED.selected = null; ED.collidersDirty = true; _reach = null;
    rebuildEditorColliders(); selectItem(null); saveLayout(); refreshUndoUI();
    setEdStatus('[삭제 · 배치 ' + ED.items.length + '개]');
  }
  function duplicateSelected() {
    var it = ED.selected; if (!it) return;
    pushHistory();
    var g = ED.gridOn ? ED.grid : 0.5;
    var copy = addItem(it.type, clamp(it.x + g, C.bounds.xMin, C.bounds.xMax), it.y, clamp(it.z + g, C.bounds.zMin, C.bounds.zMax), it.ry, it.s);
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
    bindRange('edX', function (it, v) { it.x = clamp(ED.gridOn ? snapVal(v) : v, C.bounds.xMin, C.bounds.xMax); });
    bindRange('edY', function (it, v) { it.y = clamp(v, 0, 9); });
    bindRange('edZ', function (it, v) { it.z = clamp(ED.gridOn ? snapVal(v) : v, C.bounds.zMin, C.bounds.zMax); });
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
        thumbRT = new THREE.WebGLRenderTarget(S, S, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false });
        thumbRT.texture.colorSpace = THREE.SRGBColorSpace;
        thumbScene = new THREE.Scene();
        if (scene.environment) thumbScene.environment = scene.environment;
        thumbScene.add(new THREE.HemisphereLight(0xd8e6ff, 0x4b3829, 1.55));
        var k1 = new THREE.DirectionalLight(0xfff1de, 2.7); k1.position.set(2.4, 3.4, 3.0); thumbScene.add(k1);
        var k2 = new THREE.DirectionalLight(0x9db8ff, 1.35); k2.position.set(-3.0, 1.2, -2.2); thumbScene.add(k2);
        thumbCam = new THREE.PerspectiveCamera(30, 1, 0.001, 300);
      }
      while (thumbScene.children.length > 3) thumbScene.remove(thumbScene.children[thumbScene.children.length - 1]);
      var inner = def.src.clone(true);
      inner.position.set(-def.cx, -def.minY, -def.cz);
      var holder = new THREE.Group(); holder.add(inner); thumbScene.add(holder);
      var sx = Math.max(def.size.x, 1e-3), sy = Math.max(def.size.y, 1e-3), sz = Math.max(def.size.z, 1e-3);
      var r = Math.sqrt(sx * sx + sy * sy + sz * sz) * 0.5;
      var dist = r / Math.sin(15 * Math.PI / 180) * 0.86;
      var cyw = sy * 0.5;
      thumbCam.position.set(dist * 0.62, cyw + dist * 0.40, dist * 0.72);
      thumbCam.lookAt(0, cyw, 0);
      thumbCam.near = Math.max(0.001, dist * 0.02); thumbCam.far = dist * 5; thumbCam.updateProjectionMatrix();
      var prevRT = renderer.getRenderTarget();
      var prevAlpha = renderer.getClearAlpha();
      renderer.setRenderTarget(thumbRT);
      renderer.setClearColor(0x0d142a, 0);
      renderer.clear(true, true, true);
      renderer.render(thumbScene, thumbCam);
      var buf = new Uint8Array(S * S * 4);
      renderer.readRenderTargetPixels(thumbRT, 0, 0, S, S, buf);
      renderer.setRenderTarget(prevRT);
      renderer.setClearColor(0x060a18, prevAlpha);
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
    ED.active = true;
    root.classList.add('editor-on');
    var tg = qs('#editorToggle'); if (tg) tg.setAttribute('aria-pressed', 'true');
    var panel = qs('#editorPanel'); if (panel) { panel.classList.add('open'); panel.setAttribute('aria-hidden', 'false'); }
    startThumbs();
    closeRecord(); setDest(null);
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
    canvas.style.cursor = 'default';
    /* if decor was dropped on the heroine, ease her to the nearest free spot */
    if (penetrationOf(heroPos.x, heroPos.z, H.radius) > 0.01) {
      outer: for (var rr = 0.35; rr <= 6; rr += 0.35) {
        for (var k = 0; k < 16; k++) {
          var a = k / 16 * Math.PI * 2;
          var qx = clamp(heroPos.x + Math.cos(a) * rr, C.bounds.xMin, C.bounds.xMax), qz = clamp(heroPos.z + Math.sin(a) * rr, C.bounds.zMin, C.bounds.zMax);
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

  function maxDistNow() {
    var cam = C.camera, ov = cam.overview || {};
    var aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 1 && ov.portraitScale) return cam.maxDist * clamp(1.35 / aspect, 1, ov.portraitScale);
    return cam.maxDist;
  }
  function clampDist(d) { return clamp(d, C.camera.minDist, maxDistNow()); }
  var _camNear = C.near || 0.08;

  function updateCamera(dt, snap) {
    var cam = C.camera, ov = cam.overview || {};
    orbit.dist = clampDist(orbit.dist);
    var maxD = maxDistNow();
    var zoomT = 0;
    if (ov.from && maxD > ov.from + 0.5) {
      var toD = Math.max(ov.from + 1, maxD * (ov.toFrac === undefined ? 0.88 : ov.toFrac));
      zoomT = THREE.MathUtils.smoothstep(orbit.dist, ov.from, toD);
    }
    /* Round 5 overview blend: focus glides from the heroine to the map centre and the camera rises to a quarter/top view */
    var fx = lerp(heroPos.x, ov.cx === undefined ? 0 : ov.cx, zoomT);
    var fy = lerp(heroY + cam.focusH, ov.focusY === undefined ? 0.8 : ov.focusY, zoomT);
    var fz = lerp(heroPos.z, ov.cz === undefined ? -4.5 : ov.cz, zoomT);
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
    /* keep depth precision healthy while zoomed far out (near plane eases back as the arm grows) */
    var wantNear = zoomT > 0.002 ? clamp(orbit.dist * 0.004, C.near || 0.08, 0.8) : (C.near || 0.08);
    if (Math.abs(wantNear - _camNear) > 1e-4) { _camNear = wantNear; camera.near = wantNear; camera.updateProjectionMatrix(); }
    camera.position.copy(camPos);
    camera.lookAt(camFocus.x, camFocus.y + (1 - zoomT) * 0.10, camFocus.z);
    /* clean aerial perspective: fog thins out as the camera pulls away */
    if (scene.fog && scene.fog.isFogExp2 && C.fog) {
      var fm = C.fog.overviewMul === undefined ? 0.25 : C.fog.overviewMul;
      scene.fog.density = C.fog.density * (1 - (1 - fm) * zoomT);
    }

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
    if (W03.renderEnabled !== false) renderFrame();
    frameCount++;
    W03.frames = frameCount;
  }

  function tick(dt) {
    if (editorActive()) {
      /* decorate mode: exploration controls rest, the heroine idles in place */
      simulate(dt, 0, 0, false);
    } else {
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
    }
    updateCamera(dt, false);
    if (ED && ED.ready) editorTick(dt);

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
    if (portalSystem) portalSystem.update(dt, time);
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
    initEditor();

    updateCamera(0.016, true);
    drawMinimap();
    tick(0.016);
    renderFrame();

    W03.ready = true; W03.frames = 0; W03.world = { colliders: colliders.length, scatter: scatterPlaced, glows: glows.length, fields: driftFields.length, pointLights: pointLights.length, glassMats: glassMats.length, stoneSets: Object.keys(stoneTex).length, palette: ED.defList.length };
    root.classList.add('is-ready');
    var boot = qs('#boot'); if (boot) { boot.classList.add('is-done'); setTimeout(function () { boot.style.display = 'none'; }, 900); }
    lastNow = 0;
    requestAnimationFrame(frame);
  }

  Promise.all([skyReady, groundReady, scatterReady, vfxReady, heroReady, portalReady]).then(function () {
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
  W03.setRenderEnabled = function (v) { W03.renderEnabled = v !== false; };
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
    if (dist !== undefined) orbit.dist = clampDist(dist);
    updateCamera(0.016, true); tick(0.016);
  };
  W03.openRecord = openRecord; W03.closeRecord = closeRecord;
  W03.portals = portalSystem ? {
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
  W03.colliderList = function () {
    return colliders.map(function (c) { return { minX: +c.minX.toFixed(2), maxX: +c.maxX.toFixed(2), minZ: +c.minZ.toFixed(2), maxZ: +c.maxZ.toFixed(2), minY: +c.minY.toFixed(2), maxY: +c.maxY.toFixed(2), kind: c.kind, label: String(c.label || '').split('/').pop() }; });
  };
  W03.editor = {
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
