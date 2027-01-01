/* =====================================================================
   world.engine.js — scroll-driven Z-axis 3D world engine (three.js r159) · v3.0
   - Real GLB hero (rigged humanoid), CC0 ram-skull mask rigged to head bone,
     restrained cloth scarf, run / idle / jump / glide progression on a CatmullRom Z track
   - v3.0 quality pass (fixes reported defects):
       A) REAL CC0 VFX TEXTURES: all canvas-drawn sprites removed. Kenney Particle Pack
          (CC0) PNGs bundled in vendor/vfx/ (glow, spark, flare, smoke_atlas, flame_atlas)
          with alphaTest/soft blending and atlas UV frame scrolling. Sparse, cinematic density.
       B) COLLISION: THREE.Box3 colliders for every placed structure/cliff/boulder/fire pit
          (arches carved into legs + lintel so the central opening stays passable), full
          101-sample spline path audit with automatic corridor nudge, and a Raycaster
          spring-arm that pulls the camera 0.4 m in front of any obstacle + terrain clearance.
       C) MOTION: Idle/Walk/Run weights normalised to exactly 1.0 (Idle=1 at rest), hero
          turns in place before moving so backward/moonwalk is impossible, rotation.y locked
          to the spline tangent, gentle clamped air poses, ribbons clamped above ground.
       D) Grounding: hero feet sit exactly on terrainH(x,z) outside jump/glide arcs.
   - Zero external requests. Depends on vendor/three.min.js, vendor/gltf-loader.js
   ===================================================================== */
(function () {
  'use strict';
  var C = window.WORLD_CONFIG;
  var doc = document, root = doc.documentElement;
  var RV = 159;
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function bump(x, a, b, c, d) { return smooth(a, b, x) * (1 - smooth(c, d, x)); }
  function V3(x, y, z) { return new THREE.Vector3(x, y, z); }
  function qs(s, r) { return (r || doc).querySelector(s); }
  function qsa(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }

  /* ---------- WebGL probe (fast, before any three.js work) ---------- */
  function webglOK() {
    try {
      var cv = doc.createElement('canvas');
      var gl = cv.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
               cv.getContext('webgl', { failIfMajorPerformanceCaveat: false });
      if (!gl) return false;
      var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
      return true;
    } catch (e) { return false; }
  }
  if (!webglOK()) { root.classList.add('no3d'); return; }

  /* ---------- renderer / scene / camera ---------- */
  var canvas = doc.getElementById('stage');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch (e) { root.classList.add('no3d'); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, C.dprMax || 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = C.exposure || 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  /* real GPUs: 2048 PCFSoft shadows. Headless SwiftShader software GL: skip the shadow-map pass so a
     single frame stays under Chrome's GPU watchdog (verification only — no effect on devices with a GPU). */
  if (C.shadows && !IS_SOFTWARE) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  /* detect software GL (SwiftShader/llvmpipe) so optional MSAA stays off in headless verification */
  var IS_SOFTWARE = false;
  try {
    var _gl = renderer.getContext();
    var _dbg = _gl.getExtension('WEBGL_debug_renderer_info');
    if (_dbg) { var _rn = String(_gl.getParameter(_dbg.UNMASKED_RENDERER_WEBGL) || ''); IS_SOFTWARE = /swiftshader|llvmpipe|software/i.test(_rn); }
  } catch (e) {}

  /* (3) maximum texture anisotropy available on this GPU/driver */
  var MAX_ANISO = 8;
  try { MAX_ANISO = renderer.capabilities.getMaxAnisotropy() || 8; } catch (e) {}
  function tuneTex(t) {
    if (t && t.isTexture) { t.anisotropy = MAX_ANISO; if (t.generateMipmaps) t.needsUpdate = true; }
    return t;
  }
  function tuneMatTextures(m) {
    if (!m) return;
    var keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'specularMap'];
    for (var i = 0; i < keys.length; i++) if (m[keys[i]]) tuneTex(m[keys[i]]);
  }

  var scene = new THREE.Scene();
  if (C.background !== undefined) scene.background = new THREE.Color(C.background);
  if (C.fog) scene.fog = new THREE.FogExp2(C.fog.color, C.fog.density);
  var camera = new THREE.PerspectiveCamera(C.fov || 36, window.innerWidth / window.innerHeight, 0.08, C.far || 900);

  /* =====================================================================
     (9) POST PASS — ACESFilmic tonemapping + micro grade + IGN dithering
     Renders the scene to a half-float RT (linear HDR) and resolves it to
     screen with three.js' exact ACES curve, a gentle film grade, and
     Interleaved Gradient Noise triangular dithering (kills sky banding).
     ===================================================================== */
  var post = null;
  (function initPost() {
    if (!C.post || !renderer.capabilities.isWebGL2) return;
    try {
      var rt = new THREE.WebGLRenderTarget(2, 2, {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        depthBuffer: true, stencilBuffer: false
      });
      try { rt.samples = C.post.samples === undefined ? (IS_SOFTWARE ? 0 : 2) : C.post.samples; } catch (e) {}
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: rt.texture },
          uExposure: { value: C.exposure || 1.0 },
          uDither: { value: C.post.dither === undefined ? 1.4 : C.post.dither },
          uContrast: { value: C.post.contrast === undefined ? 1.04 : C.post.contrast },
          uSaturation: { value: C.post.saturation === undefined ? 1.06 : C.post.saturation },
          uLift: { value: new THREE.Vector3().fromArray(C.post.lift || [0, 0, 0]) },
          uGain: { value: new THREE.Vector3().fromArray(C.post.gain || [1, 1, 1]) },
          uVignette: { value: C.post.vignette === undefined ? 0.16 : C.post.vignette },
          uRes: { value: new THREE.Vector2(2, 2) }
        },
        vertexShader: [
          'varying vec2 vUv;',
          'void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
        ].join('\n'),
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
      quad.frustumCulled = false;
      qScene.add(quad);
      post = { rt: rt, mat: mat, scene: qScene, cam: new THREE.Camera() };
      sizePost();
    } catch (e) { console.warn('[world] post pass disabled', e); post = null; }
  })();
  function sizePost() {
    if (!post) return;
    var size = renderer.getDrawingBufferSize(new THREE.Vector2());
    post.rt.setSize(size.x, size.y);
    post.mat.uniforms.uRes.value.set(size.x, size.y);
  }
  function renderFrame() {
    if (post) {
      renderer.setRenderTarget(post.rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(post.scene, post.cam);
    } else {
      renderer.render(scene, camera);
    }
  }

  /* =====================================================================
     SKY: graded equirect HDRI -> sun-direction analysis -> PMREM IBL bake
     ===================================================================== */
  var skyInfo = { ready: false, graded: false, sun: null };

  function analyzeSun(img) {
    try {
      var c = doc.createElement('canvas'); c.width = 256; c.height = 128;
      var g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 256, 128);
      var d = g.getImageData(0, 0, 256, 128).data;
      var lum = new Float32Array(256 * 128), maxL = 0, i;
      for (i = 0; i < lum.length; i++) {
        var r = d[i * 4] / 255, gg = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255;
        var l = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
        lum[i] = l; if (l > maxL) maxL = l;
      }
      var th = maxL * 0.80;
      var sx = 0, sy = 0, sw = 0;
      for (var y = 0; y < 128; y++) {
        for (var x = 0; x < 256; x++) {
          var ll = lum[y * 256 + x];
          if (ll >= th) { var w = ll - th + 1e-4; sx += x * w; sy += y * w; sw += w; }
        }
      }
      if (sw <= 0) return null;
      var u = (sx / sw + 0.5) / 256, v = (sy / sw + 0.5) / 128;
      // equirect (three.js): u = atan2(z, x)/2PI + 0.5, v_tex = asin(y)/PI + 0.5 ; image row 0 = top
      var lat = (0.5 - v) * Math.PI, phi = (u - 0.5) * Math.PI * 2;
      var dx = Math.cos(phi) * Math.cos(lat), dy = Math.sin(lat), dz = Math.sin(phi) * Math.cos(lat);
      return { u: u, v: v, dir: { x: dx, y: dy, z: dz }, elevation: lat * 180 / Math.PI, azimuth: phi * 180 / Math.PI };
    } catch (e) { return null; }
  }

  function gradeSky(img, grade, sunHint) {
    if (!grade) return img;
    try {
      var W = 2048, H = 1024;
      var c = doc.createElement('canvas'); c.width = W; c.height = H;
      var g = c.getContext('2d');
      g.drawImage(img, 0, 0, W, H);
      var id = g.getImageData(0, 0, W, H), d = id.data;
      var contrast = grade.contrast === undefined ? 1 : grade.contrast;
      var sat = grade.saturation === undefined ? 1 : grade.saturation;
      var expo = grade.exposure === undefined ? 1 : grade.exposure;
      var gain = grade.gain || [1, 1, 1];
      var bloom = grade.sunBloom || 0;
      var bloomCol = grade.bloomColor || [1, 0.55, 0.25];
      var bloomR = grade.bloomRadius || 0.15;
      var sunU = sunHint ? sunHint.u : (grade.sunU === undefined ? 0.33 : grade.sunU);
      var sunV = sunHint ? sunHint.v : (grade.sunV === undefined ? 0.45 : grade.sunV);
      var coolShadow = grade.coolShadows || 0; // lifts blue in dark pixels
      var warmHi = grade.warmHighlights || 0;  // warms up bright pixels
      var i, px, x, y;
      for (y = 0; y < H; y++) {
        var vImg = y / H;
        for (x = 0; x < W; x++) {
          px = (y * W + x) * 4;
          var r = d[px] / 255, gg = d[px + 1] / 255, bb = d[px + 2] / 255;
          // contrast around 0.5
          r = (r - 0.5) * contrast + 0.5; gg = (gg - 0.5) * contrast + 0.5; bb = (bb - 0.5) * contrast + 0.5;
          // saturation
          var l = 0.2126 * r + 0.7152 * gg + 0.0722 * bb;
          r = l + (r - l) * sat; gg = l + (gg - l) * sat; bb = l + (bb - l) * sat;
          // channel gain + exposure
          r *= gain[0] * expo; gg *= gain[1] * expo; bb *= gain[2] * expo;
          // split tone
          var hiW = Math.max(0, l - 0.55) * 1.6;
          if (warmHi) { r += hiW * warmHi * 0.10; gg += hiW * warmHi * 0.04; bb -= hiW * warmHi * 0.03; }
          if (coolShadow) { var shW = Math.max(0, 0.45 - l) * 1.4; bb += shW * coolShadow * 0.08; r -= shW * coolShadow * 0.015; }
          // sun bloom (soft radial additive glow around the HDRI sun)
          if (bloom > 0) {
            var dxn = (x / W - sunU); if (dxn > 0.5) dxn -= 1; if (dxn < -0.5) dxn += 1;
            var dyn = (vImg - sunV) * 0.5;
            var dd = Math.sqrt(dxn * dxn * 2.2 + dyn * dyn) / bloomR;
            var bl = Math.exp(-dd * dd) * bloom;
            r += bl * bloomCol[0] * 0.55; gg += bl * bloomCol[1] * 0.55; bb += bl * bloomCol[2] * 0.55;
          }
          d[px] = clamp(r, 0, 1) * 255; d[px + 1] = clamp(gg, 0, 1) * 255; d[px + 2] = clamp(bb, 0, 1) * 255;
        }
      }
      g.putImageData(id, 0, 0);
      // extra horizon warm haze strip (screen blend) for depth
      if (grade.horizonGlow) {
        var hg = grade.horizonGlow;
        var grad = g.createLinearGradient(0, H * (hg.v - 0.09), 0, H * (hg.v + 0.05));
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.55, 'rgba(' + hg.rgb[0] + ',' + hg.rgb[1] + ',' + hg.rgb[2] + ',' + hg.alpha + ')');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'source-over';
      }
      return c;
    } catch (e) { return img; }
  }

  var skyReady = (function () {
    var S = C.sky;
    if (!S) { if (C.background !== undefined) scene.background = new THREE.Color(C.background); return Promise.resolve(false); }
    return new Promise(function (res) {
      new THREE.TextureLoader().load(S.url, function (tex) {
        var img = tex.image;
        var sunHint = analyzeSun(img);
        if (S.sunDir) {
          var sd = S.sunDir;
          sunHint = { u: S.sunU === undefined ? 0.33 : S.sunU, v: S.sunV === undefined ? 0.45 : S.sunV, dir: { x: sd[0], y: sd[1], z: sd[2] }, elevation: Math.asin(sd[1]) * 180 / Math.PI, azimuth: Math.atan2(sd[2], sd[0]) * 180 / Math.PI };
        }
        var graded = gradeSky(img, S.grade, sunHint);
        var outTex;
        if (graded !== img) {
          outTex = new THREE.CanvasTexture(graded);
          outTex.mapping = THREE.EquirectangularReflectionMapping;
          outTex.colorSpace = THREE.SRGBColorSpace;
          outTex.minFilter = THREE.LinearFilter; outTex.magFilter = THREE.LinearFilter;
          tex.dispose();
          skyInfo.graded = true;
        } else {
          outTex = tex;
          outTex.mapping = THREE.EquirectangularReflectionMapping;
          outTex.colorSpace = THREE.SRGBColorSpace;
          outTex.minFilter = THREE.LinearFilter; outTex.magFilter = THREE.LinearFilter;
        }
        tuneTex(outTex);
        scene.background = outTex;
        scene.backgroundIntensity = S.backgroundIntensity === undefined ? 1 : S.backgroundIntensity;

        /* (1) precise PMREM IBL bake from the graded equirect HDRI */
        try {
          var pm = new THREE.PMREMGenerator(renderer);
          pm.compileEquirectangularShader();
          var rt = pm.fromEquirectangular(outTex);
          rt.texture.name = 'PMREM_' + (C.id || 'world');
          scene.environment = rt.texture;
          pm.dispose();
        } catch (e) { console.warn('[world] pmrem failed', e); }

        /* (1) sun angle from the HDRI drives directional sun + god rays */
        if (sunHint) {
          sunHint.dirV = V3(sunHint.dir.x, sunHint.dir.y, sunHint.dir.z).normalize();
          skyInfo.sun = sunHint;
          ctx.sun = sunHint;
          if (worldUpdate && worldUpdate.setSun) { try { worldUpdate.setSun(sunHint); } catch (e) { console.warn('[world] setSun failed', e); } }
        }
        skyInfo.ready = true;
        res(true);
      }, undefined, function () {
        if (C.background !== undefined) scene.background = new THREE.Color(C.background);
        res(false);
      });
    });
  })();

  /* ---------- terrain height (walkable corridor stays at y=0) ---------- */
  function groundHeight(x, z) {
    var G = C.ground;
    return (G && G.height) ? G.height(x, z) : 0;
  }

  /* =====================================================================
     SHARED PROCEDURAL TEXTURES (canvas only — zero downloads)
     ===================================================================== */
  function radialTexture(inner, outer) {
    var cv = doc.createElement('canvas'); cv.width = cv.height = 128;
    var g = cv.getContext('2d'); var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(0.35, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  var haloTex = radialTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');
  var aoTex = radialTexture('rgba(0,0,0,0.92)', 'rgba(0,0,0,0)');
  var aoTex = radialTexture('rgba(0,0,0,0.92)', 'rgba(0,0,0,0)');
  var haloTex = radialTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');

  /* =====================================================================
     A) REAL CC0 VFX TEXTURES — Kenney Particle Pack (CC0), bundled in vendor/vfx/
     No canvas-drawn fake sprites: every particle, flame, smoke and glow below
     samples a real CC0 alpha PNG (with atlas frame scrolling where animated).
     ===================================================================== */
  var VFX = C.vfx || { base: 'vendor/vfx/', files: {} };
  var vfxTex = {};
  var vfxPending = [];
  function bindVfx(apply, key) {
    if (key && vfxTex[key]) { try { apply(vfxTex[key]); } catch (e) {} }
    else vfxPending.push([apply, key]);
  }
  var vfxReady = (function () {
    var files = VFX.files || {}, keys = Object.keys(files);
    if (!keys.length) return Promise.resolve(false);
    var tl = new THREE.TextureLoader();
    return Promise.all(keys.map(function (k) {
      return new Promise(function (res) {
        tl.load(VFX.base + files[k], function (t) {
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
          t.generateMipmaps = false;
          vfxTex[k] = t; res(true);
        }, undefined, function () { console.warn('[world] vfx texture failed:', k); res(false); });
      });
    })).then(function () {
      for (var i = 0; i < vfxPending.length; i++) {
        var it = vfxPending[i];
        if (vfxTex[it[1]]) { try { it[0](vfxTex[it[1]]); } catch (e) {} }
      }
      vfxPending.length = 0;
      return true;
    });
  })();

  function makeMistTexture() {
    var S = 256, cv = doc.createElement('canvas'); cv.width = cv.height = S;
    var g = cv.getContext('2d'); var id = g.createImageData(S, S), d = id.data;
    // tileable value-noise fbm
    function hash(ix, iy) { var n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453; return n - Math.floor(n); }
    function vnoise(x, y, period) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      var x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
      var y0 = ((yi % period) + period) % period, y1 = (y0 + 1) % period;
      var a = hash(x0, y0), b = hash(x1, y0), c = hash(x0, y1), e = hash(x1, y1);
      return lerp(lerp(a, b, u), lerp(c, e, u), v);
    }
    for (var y = 0; y < S; y++) {
      for (var x = 0; x < S; x++) {
        var n = 0, amp = 0.55, freq = 4;
        for (var o = 0; o < 4; o++) { n += vnoise(x / S * freq, y / S * freq, freq) * amp; amp *= 0.5; freq *= 2; }
        var val = clamp((n - 0.18) * 1.75, 0, 1);
        var i = (y * S + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = val * 255; d[i + 3] = 255;
      }
    }
    g.putImageData(id, 0, 0);
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    return t;
  }
  var mistTex = null;

  /* =====================================================================
     (4) FRESNEL RIM-SCATTER SHADER INJECTION (onBeforeCompile)
     ===================================================================== */
  function addFresnel(mat, opt) {
    if (!mat || !opt) return mat;
    if (mat.userData && mat.userData.__fresnel) return mat;
    opt = opt || {};
    var col = new THREE.Color(opt.color === undefined ? 0xffffff : opt.color);
    var power = opt.power === undefined ? 2.6 : opt.power;
    var intensity = opt.intensity === undefined ? 0.45 : opt.intensity;
    if (mat.userData) mat.userData.__fresnel = opt;
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (shader) {
      if (prev && prev !== THREE.Material.prototype.onBeforeCompile) { try { prev.call(this, shader); } catch (e) {} }
      shader.uniforms.uFresnelColor = { value: col };
      shader.uniforms.uFresnelPower = { value: power };
      shader.uniforms.uFresnelIntensity = { value: intensity };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uFresnelColor;\nuniform float uFresnelPower;\nuniform float uFresnelIntensity;')
        .replace('#include <emissivemap_fragment>', [
          '#include <emissivemap_fragment>',
          '{',
          '  vec3 fV = normalize(vViewPosition);',
          '  vec3 fN = normalize(normal);',
          '  float fNdotV = clamp(dot(fN, fV), 0.0, 1.0);',
          '  float fRim = pow(1.0 - fNdotV, uFresnelPower);',
          '  totalEmissiveRadiance += uFresnelColor * fRim * uFresnelIntensity;',
          '}'
        ].join('\n'));
    };
    mat.customProgramCacheKey = function () { return 'fresnel_' + power.toFixed(2) + '_' + intensity.toFixed(2); };
    mat.needsUpdate = true;
    return mat;
  }

  /* (3) upgrade a standard GLB material to MeshPhysicalMaterial with clearcoat */
  function upgradePhysical(m, opt) {
    if (!m) return m;
    opt = opt || {};
    var p = new THREE.MeshPhysicalMaterial({
      color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
      map: m.map || null, normalMap: m.normalMap || null, roughnessMap: m.roughnessMap || null,
      metalnessMap: m.metalnessMap || null, emissiveMap: m.emissiveMap || null, aoMap: m.aoMap || null,
      alphaMap: m.alphaMap || null,
      emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
      emissiveIntensity: m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity,
      roughness: opt.roughness === undefined ? (m.roughness === undefined ? 0.5 : m.roughness) : opt.roughness,
      metalness: opt.metalness === undefined ? (m.metalness === undefined ? 0 : m.metalness) : opt.metalness,
      transparent: m.transparent, opacity: m.opacity === undefined ? 1 : m.opacity, side: m.side,
      envMapIntensity: m.envMapIntensity === undefined ? 1 : m.envMapIntensity,
      clearcoat: opt.clearcoat === undefined ? 0.6 : opt.clearcoat,
      clearcoatRoughness: opt.clearcoatRoughness === undefined ? 0.18 : opt.clearcoatRoughness
    });
    if (m.normalMap) { p.normalMap = m.normalMap; p.normalScale = m.normalScale ? m.normalScale.clone() : new THREE.Vector2(1, 1); }
    tuneMatTextures(p);
    if (opt.roughness !== undefined) p.roughness = opt.roughness;
    if (opt.metalness !== undefined) p.metalness = opt.metalness;
    p.name = m.name || '';
    return p;
  }

  /* =====================================================================
     (6) MICRO PBR DETAIL (roughness + normal variation injection)
     ===================================================================== */
  function applyDetail(mat, opt) {
    if (!mat || !opt) return mat;
    if (mat.userData && mat.userData.__detail) return mat;
    if (mat.userData) mat.userData.__detail = opt;
    var f = opt.freq || 1.3, rAmp = opt.roughAmp === undefined ? 0.3 : opt.roughAmp, nAmp = opt.normalAmp === undefined ? 0.6 : opt.normalAmp;
    var rLo = opt.roughFloor === undefined ? 0.72 : opt.roughFloor;
    mat.onBeforeCompile = (function (prev) {
      return function (shader) {
        if (prev && prev !== THREE.Material.prototype.onBeforeCompile) { try { prev.call(this, shader); } catch (e) {} }
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vDetailWPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDetailWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'varying vec3 vDetailWPos;',
            'float dtHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
            'float dtNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = dtHash(i), b = dtHash(i + vec2(1.0, 0.0)), c = dtHash(i + vec2(0.0, 1.0)), d = dtHash(i + vec2(1.0, 1.0)); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }',
            'float dtFbm(vec2 p){ return dtNoise(p) * 0.55 + dtNoise(p * 2.13 + 7.1) * 0.28 + dtNoise(p * 4.31 - 3.7) * 0.17; }'
          ].join('\n'))
          .replace('#include <roughnessmap_fragment>', [
            '#include <roughnessmap_fragment>',
            '{ float dtM = dtFbm(vDetailWPos.xz * ' + f.toFixed(2) + ' + vDetailWPos.y * 0.7); float dtF = dtFbm(vDetailWPos.xz * ' + (f * 4.1).toFixed(2) + ' + 11.0);',
            '  roughnessFactor = clamp(roughnessFactor * (' + rLo.toFixed(2) + ' + dtM * ' + (rAmp * 1.05).toFixed(2) + ' + dtF * ' + (rAmp * 0.45).toFixed(2) + '), 0.04, 1.0); }'
          ].join('\n'))
          .replace('#include <normal_fragment_maps>', [
            '#include <normal_fragment_maps>',
            '{ float dtE = 0.09; float dtH0 = dtFbm(vDetailWPos.xz * ' + (f * 1.7).toFixed(2) + ');',
            '  float dtHx = dtFbm((vDetailWPos.xz + vec2(dtE, 0.0)) * ' + (f * 1.7).toFixed(2) + ');',
            '  float dtHz = dtFbm((vDetailWPos.xz + vec2(0.0, dtE)) * ' + (f * 1.7).toFixed(2) + ');',
            '  normal = normalize(normal + vec3(dtHx - dtH0, dtHz - dtH0, dtHx - dtH0) * ' + nAmp.toFixed(2) + '); }'
          ].join('\n'));
      };
    })(mat.onBeforeCompile);
    mat.customProgramCacheKey = function () { return 'detail_' + f.toFixed(2) + '_' + rAmp.toFixed(2) + '_' + nAmp.toFixed(2); };
    mat.needsUpdate = true;
    return mat;
  }

  /* =====================================================================
     (7) GPU DRIFT PARTICLE FIELD — ShaderMaterial points
     modes: flow (sin-wave / curl drift inside a wrapping box) and vortex (fire swirl)
     ===================================================================== */
  var driftFields = [];
  var ctx = {
    THREE: THREE, scene: scene, camera: camera, renderer: renderer, C: C,
    haloTex: haloTex, radialTexture: radialTexture, smooth: smooth, clamp: clamp, lerp: lerp, bump: bump,
    groundY: groundHeight, exhibits: [], solidTargets: [], sun: null, sunDir: V3(0.3, 0.5, -0.8),
    addFresnel: addFresnel, upgradePhysical: upgradePhysical, applyDetail: applyDetail,
    maxAniso: MAX_ANISO, updatables: [], softwareGL: IS_SOFTWARE, highQualityShadow: IS_SOFTWARE ? 1024 : 2048,
    softShadowTex: aoTex, vfxTex: vfxTex, bindVfx: bindVfx, vfxReady: vfxReady
  };

  function createDriftField(cfg) {
    var count = cfg.count || 200;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(count * 3);
    var seed = new Float32Array(count * 4);
    var size = new Float32Array(count);
    var b = cfg.box || { x: [-12, 12], y: [0.1, 8], z: [-80, 12] };
    var srcs = cfg.sources || [[0, 0]];
    for (var i = 0; i < count; i++) {
      var r1 = Math.random(), r2 = Math.random(), r3 = Math.random(), r4 = Math.random();
      if (cfg.mode === 'vortex') {
        var s = srcs[Math.floor(Math.random() * srcs.length)];
        pos[i * 3] = s[0] + (Math.random() - 0.5) * 0.5;
        pos[i * 3 + 1] = b.y[0] + Math.random() * (b.y[1] - b.y[0]);
        pos[i * 3 + 2] = s[1] + (Math.random() - 0.5) * 0.5;
      } else if (cfg.ribbons) {
        // seed along flowing ribbon bands (x, y offset from ribbon centers)
        var rb = cfg.ribbons[Math.floor(Math.random() * cfg.ribbons.length)];
        var tt = Math.random();
        pos[i * 3] = lerp(rb.x0, rb.x1, tt) + (Math.random() - 0.5) * rb.spreadX;
        pos[i * 3 + 1] = rb.y + Math.sin(tt * 6.283 * rb.waves + rb.phase) * rb.ampY + (Math.random() - 0.5) * rb.spreadY;
        pos[i * 3 + 2] = lerp(b.z[0], b.z[1], Math.random());
      } else {
        pos[i * 3] = lerp(b.x[0], b.x[1], r1);
        pos[i * 3 + 1] = lerp(b.y[0], b.y[1], r2);
        pos[i * 3 + 2] = lerp(b.z[0], b.z[1], r3);
      }
      seed[i * 4] = Math.random(); seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = Math.random();
      size[i] = 0.65 + Math.random() * 0.7;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, -35), 150);

    var tex = vfxTex[cfg.tex] || null;
    var atlas = cfg.atlas || [1, 0];   // [frameColumns, framesPerSecond] — horizontal frame atlas scrolled in the fragment shader
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uProjScale: { value: 900 }, uSize: { value: cfg.size || 0.1 }, uMaxPx: { value: cfg.maxPx || 180 },
        uMode: { value: cfg.mode === 'vortex' ? 1 : 0 }, uSwirl: { value: cfg.swirl === undefined ? 0.25 : cfg.swirl },
        uFreq: { value: cfg.freq === undefined ? 1.2 : cfg.freq }, uSpin: { value: cfg.spin === undefined ? 1.3 : cfg.spin },
        uRise: { value: cfg.rise === undefined ? 1.4 : cfg.rise }, uWaveAmp: { value: cfg.waveAmp || 0 }, uRibbonWave: { value: cfg.ribbonWave || 0 },
        uWind: { value: new THREE.Vector3().fromArray(cfg.wind || [0, 0, 0]) },
        uBoxMin: { value: new THREE.Vector3(b.x[0], b.y[0], b.z[0]) },
        uBoxSize: { value: new THREE.Vector3(b.x[1] - b.x[0], b.y[1] - b.y[0], b.z[1] - b.z[0]) },
        uTex: { value: tex }, uColor: { value: new THREE.Color(cfg.color === undefined ? 0xffffff : cfg.color) },
        uAtlas: { value: new THREE.Vector2(atlas[0] || 1, atlas[1] || 0) },
        uOpacity: { value: cfg.opacity === undefined ? 0.7 : cfg.opacity },
        uTwinkle: { value: cfg.twinkle ? 1 : 0 }, uHDR: { value: cfg.hdr || 1.0 }
      },
      vertexShader: [
        'uniform float uTime, uProjScale, uSize, uMaxPx, uMode, uSwirl, uFreq, uSpin, uRise, uWaveAmp, uRibbonWave;',
        'uniform vec3 uWind, uBoxMin, uBoxSize;',
        'attribute vec4 aSeed; attribute float aSize;',
        'varying vec4 vSeed; varying float vFade;',
        'void main(){',
        '  vec3 p = position; float t = uTime; vec4 sd = aSeed; float fade = 1.0;',
        '  if (uMode < 0.5) {',
        '    vec3 q = p + uWind * t;',
        '    vec3 f = (q - uBoxMin) / uBoxSize; f = fract(f); q = uBoxMin + f * uBoxSize;',
        '    float ph = sd.x * 6.28318;',
        '    float sp = uFreq * (0.55 + sd.y * 0.9);',
        '    q.x += sin(t * sp + ph + p.z * 0.33) * uSwirl + sin(p.z * 0.16 + t * 0.7 + p.y * 0.5) * uRibbonWave;',
        '    q.y += sin(t * sp * 0.83 + ph * 1.7 + p.x * 0.27) * uSwirl * 0.60 + sin(p.z * 0.21 + t * 0.9 + p.x * 0.1) * uWaveAmp;',
        '    q.z += cos(t * sp * 0.71 + ph * 0.6 + p.y * 0.23) * uSwirl * 0.7;',
        '    fade = smoothstep(0.0, 0.05, f.x) * (1.0 - smoothstep(0.95, 1.0, f.x))',
        '         * smoothstep(0.0, 0.07, f.y) * (1.0 - smoothstep(0.93, 1.0, f.y))',
        '         * smoothstep(0.0, 0.05, f.z) * (1.0 - smoothstep(0.95, 1.0, f.z));',
        '    p = q;',
        '  } else {',
        '    float ang = sd.y * 6.28318 + t * uSpin * (0.55 + sd.z * 0.9);',
        '    float h = fract(p.y / uBoxSize.y + t * uRise * (0.45 + sd.w * 0.9) / uBoxSize.y);',
        '    float yy = h * uBoxSize.y;',
        '    float rad = (0.12 + sd.z * 0.88) * uSwirl * (0.45 + 0.75 * h);',
        '    p.x = position.x + cos(ang) * rad + sin(yy * 1.3 + sd.y * 12.0) * 0.16;',
        '    p.z = position.z + sin(ang) * rad + cos(yy * 1.1 + sd.z * 9.0) * 0.16;',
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
    bindVfx(function (t) { mat.uniforms.uTex.value = t; mat.needsUpdate = true; }, cfg.tex);
    var pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = cfg.renderOrder || 5;
    (cfg.parent || scene).add(pts);
    var field = { points: pts, mat: mat, cfg: cfg };
    driftFields.push(field);
    ctx.updatables.push(function (t, dt) {
      mat.uniforms.uTime.value = t;
      var size = renderer.getDrawingBufferSize(_tmpSize);
      mat.uniforms.uProjScale.value = size.y * 0.5 / Math.tan((camera.fov || 36) * Math.PI / 360);
    });
    return field;
  }
  var _tmpSize = new THREE.Vector2();

  /* =====================================================================
     (5) LAYERED HEIGHT MIST — drifting horizontal mist planes + FogExp2
     ===================================================================== */
  function createMist(cfg) {
    if (!mistTex) mistTex = makeMistTexture();
    var group = new THREE.Group();
    group.name = 'mist-layers';
    cfg = cfg || {};
    var layers = cfg.layers || [];
    var mats = [];
    for (var i = 0; i < layers.length; i++) {
      var L = layers[i];
      var w = L.w || cfg.w || 90, d = L.d || cfg.d || 150;
      var geo = new THREE.PlaneGeometry(w, d, 1, 1);
      geo.rotateX(-Math.PI / 2);
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: mistTex }, uTime: { value: 0 },
          uColor: { value: new THREE.Color(L.color === undefined ? (cfg.color === undefined ? 0xffffff : cfg.color) : L.color) },
          uOpacity: { value: L.opacity === undefined ? 0.14 : L.opacity },
          uRepeat: { value: new THREE.Vector2(L.repeatX || 3, L.repeatZ || 3) },
          uSpeed: { value: new THREE.Vector2(L.speedX === undefined ? 0.012 : L.speedX, L.speedZ === undefined ? 0.02 : L.speedZ) },
          uNear: { value: L.near === undefined ? (cfg.near === undefined ? 7 : cfg.near) : L.near },
          uFar: { value: L.far === undefined ? (cfg.far === undefined ? 28 : cfg.far) : L.far }
        },
        vertexShader: [
          'varying vec2 vUv; varying float vDepth;',
          'void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }'
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D uMap; uniform float uTime, uOpacity, uNear, uFar; uniform vec3 uColor; uniform vec2 uRepeat, uSpeed;',
          'varying vec2 vUv; varying float vDepth;',
          'void main(){',
          '  vec2 uv1 = vUv * uRepeat + uSpeed * uTime;',
          '  vec2 uv2 = vUv * uRepeat * 1.63 + vec2(-uSpeed.x * 0.7, uSpeed.y * 0.45) * uTime + 0.37;',
          '  float n = texture2D(uMap, uv1).r * 0.62 + texture2D(uMap, uv2).r * 0.38;',
          '  vec2 dd = abs(vUv - 0.5) * 2.0;',
          '  float edge = (1.0 - smoothstep(0.5, 1.0, dd.x)) * (1.0 - smoothstep(0.5, 1.0, dd.y));',
          '  float dfade = smoothstep(uNear, uFar, vDepth);',
          '  float a = smoothstep(0.30, 0.86, n) * uOpacity * edge * dfade;',
          '  if (a < 0.002) discard;',
          '  gl_FragColor = vec4(uColor, a);',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, toneMapped: false,
        blending: L.additive ? THREE.AdditiveBlending : THREE.NormalBlending
      });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(L.x || 0, L.y === undefined ? 0.4 : L.y, L.z === undefined ? -38 : L.z);
      mesh.renderOrder = 3;
      mesh.frustumCulled = false;
      group.add(mesh); mats.push(mat);
    }
    (cfg.parent || scene).add(group);
    ctx.updatables.push(function (t) { for (var m = 0; m < mats.length; m++) mats[m].uniforms.uTime.value = t; });
    return group;
  }

  /* (8) god-ray cones removed in v3.0 — they caused huge additive cones; the graded HDRI sky + PMREM IBL now carries the sun mood. */
  /* (5b) canvas dust-ribbon meshes removed in v3.0 — replaced by sparse real-texture dust motes. */


  /* =====================================================================
     (10) CONTACT AO — soft dark decals under hero + ruins / props
     ===================================================================== */
  function createContactAO(cfg) {
    cfg = cfg || {};
    var group = new THREE.Group(); group.name = 'contact-ao';
    var spots = cfg.spots || [];
    var mat = new THREE.MeshBasicMaterial({ map: aoTex, color: 0x000000, transparent: true, opacity: 1, depthWrite: false, toneMapped: false });
    for (var i = 0; i < spots.length; i++) {
      var s = spots[i];
      var m = new THREE.Mesh(new THREE.PlaneGeometry(s.w || 2, s.d || s.w || 2), mat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = s.rot || 0;
      m.position.set(s.x, groundHeight(s.x, s.z) + 0.03 + i * 0.0004, s.z);
      m.material = mat.clone();
      m.material.opacity = s.opacity === undefined ? (cfg.opacity === undefined ? 0.5 : cfg.opacity) : s.opacity;
      m.renderOrder = 1;
      group.add(m);
    }
    (cfg.parent || scene).add(group);

    /* hero contact AO: follows the hero, fades with height above ground */
    var heroMat = new THREE.MeshBasicMaterial({ map: aoTex, color: cfg.heroColor === undefined ? 0x000000 : cfg.heroColor, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false });
    var heroAO = new THREE.Mesh(new THREE.PlaneGeometry(cfg.heroW || 2.0, cfg.heroD || 1.5), heroMat);
    heroAO.rotation.x = -Math.PI / 2; heroAO.renderOrder = 1;
    scene.add(heroAO);
    var baseOp = cfg.heroOpacity === undefined ? 0.55 : cfg.heroOpacity;
    ctx.updatables.push(function (t, dt, hp, A, heroY, heroYaw) {
      var gy = groundHeight(hp.x, hp.z);
      var h = Math.max(0, (heroY || gy) - gy);
      heroAO.position.set(hp.x, gy + 0.028, hp.z);
      heroAO.rotation.z = -(heroYaw || 0);
      heroMat.opacity = baseOp * clamp(1 - h / 2.4, 0, 1);
    });
    return { group: group, heroAO: heroAO };
  }

  ctx.createDriftField = createDriftField;
  ctx.createMist = createMist;
  ctx.createContactAO = createContactAO;

  /* =====================================================================
     REAL ASSET WORLD: PBR ground + scattered CC0 GLB scenery
     ===================================================================== */
  function restyle(m, g) {
    var nm = new THREE.MeshStandardMaterial();
    var flat = !!g.flat;
    if (!flat) {
      if (m.map) { nm.map = m.map; nm.map.colorSpace = THREE.SRGBColorSpace; tuneTex(nm.map); }
      if (m.normalMap) { nm.normalMap = m.normalMap; nm.normalMap.colorSpace = THREE.NoColorSpace; nm.normalScale = new THREE.Vector2(g.normalScale || 1.15, g.normalScale || 1.15); tuneTex(nm.normalMap); }
      if (m.roughnessMap) { nm.roughnessMap = m.roughnessMap; tuneTex(nm.roughnessMap); }
      if (m.metalnessMap) { nm.metalnessMap = m.metalnessMap; tuneTex(nm.metalnessMap); }
    }
    nm.vertexColors = flat ? false : !!m.vertexColors;
    nm.color.set(g.tint !== undefined ? g.tint : (m.color ? m.color.getHex() : 0xffffff));
    nm.roughness = g.roughness !== undefined ? g.roughness : (m.roughness === undefined ? 0.9 : m.roughness);
    nm.metalness = g.metalness !== undefined ? g.metalness : (m.metalness === undefined ? 0 : m.metalness);
    nm.emissive.set(g.emissive || 0x000000); nm.emissiveIntensity = g.emissiveIntensity || 0;
    nm.envMapIntensity = g.envIntensity === undefined ? 0.9 : g.envIntensity;
    nm.side = g.doubleSide ? THREE.DoubleSide : (m.side === undefined ? THREE.FrontSide : m.side);
    nm.name = m.name || '';
    if (g.detail && !IS_SOFTWARE) {   // software GL (verification) skips the per-fragment fbm detail to stay under the GPU watchdog
      var d = g.detail === true ? {} : g.detail;
      applyDetail(nm, { freq: d.freq || 1.1, roughAmp: d.roughAmp === undefined ? 0.32 : d.roughAmp, normalAmp: d.normalAmp === undefined ? 0.7 : d.normalAmp, roughFloor: d.roughFloor === undefined ? 0.72 : d.roughFloor });
    }
    if (g.fresnel) addFresnel(nm, g.fresnel);
    tuneMatTextures(nm);
    return nm;
  }

  var groundReady = (function () {
    var G = C.ground;
    if (!G) return Promise.resolve();
    var geo = new THREE.PlaneGeometry(G.size[0], G.size[1], G.segs[0], G.segs[1]);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i) + G.center[0], z = pos.getZ(i) + G.center[1];
      pos.setY(i, G.height ? G.height(x, z) : 0);
    }
    geo.computeVertexNormals();
    geo.translate(G.center[0], 0, G.center[1]);
    var mat = new THREE.MeshStandardMaterial({
      color: G.tint || 0xffffff, roughness: G.roughness === undefined ? 0.96 : G.roughness, metalness: G.metalness || 0,
      envMapIntensity: G.envIntensity === undefined ? 0.35 : G.envIntensity
    });
    if (!IS_SOFTWARE) applyDetail(mat, {
      freq: G.detailFreq || 1.35, roughAmp: G.detailRough === undefined ? 0.34 : G.detailRough,
      normalAmp: G.detailNormal === undefined ? 0.65 : G.detailNormal, roughFloor: 0.70
    });
    var mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'terrain'; scene.add(mesh);
    var tl = new THREE.TextureLoader();
    function loadMap(url, srgb) {
      if (!url) return Promise.resolve(null);
      return new Promise(function (res) {
        tl.load(url, function (t) {
          t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(G.repeat[0], G.repeat[1]);
          t.anisotropy = MAX_ANISO;
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          res(t);
        }, undefined, function () { res(null); });
      });
    }
    return Promise.all([loadMap(G.map, true), loadMap(G.normalMap, false), loadMap(G.roughnessMap, false)]).then(function (t) {
      if (t[0]) mat.map = t[0];
      if (t[1]) { mat.normalMap = t[1]; mat.normalScale = new THREE.Vector2(G.normalScale || 1.15, G.normalScale || 1.15); }
      if (t[2]) mat.roughnessMap = t[2];
      mat.needsUpdate = true;
    });
  })();

  var scatterRoot = new THREE.Group(); scatterRoot.name = 'scenery'; scene.add(scatterRoot);
  var scatterCount = 0;
  var scWraps = [];                // { wrap, url }
  var colliders = [];              // { box: THREE.Box3, kind, label, wrap }
  var colliderMeshes = [];         // invisible box proxies raycast by the camera spring-arm
  var collisionRoot = new THREE.Group(); collisionRoot.name = 'colliders'; scene.add(collisionRoot);
  var unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  var colliderMat = new THREE.MeshBasicMaterial({ visible: false });

  /* B) COLLISION COLLIDERS — THREE.Box3 per placed structure / cliff / boulder / fire pit.
     Arch-type assets are carved into two legs + a lintel box so the central opening stays
     passable for the hero (measured from the real CC0 geometry: ruin arch opening ≈ 0.16W × 0.72H,
     roman arch ≈ 0.16W × 0.60H). */
  function archSpec(url) {
    if (/roman_arch/i.test(url)) return { halfW: 0.16, top: 0.60 };
    if (/ruin_arch/i.test(url)) return { halfW: 0.16, top: 0.76 };
    return null;
  }
  function pushColliderBox(box, kind, label, wrap) {
    var c = { box: box.clone(), kind: kind, label: label, wrap: wrap || null };
    colliders.push(c);
    var sz = box.getSize(V3(0, 0, 0)), ct = box.getCenter(V3(0, 0, 0));
    var m = new THREE.Mesh(unitBoxGeo, colliderMat);
    m.position.copy(ct); m.scale.set(Math.max(0.01, sz.x), Math.max(0.01, sz.y), Math.max(0.01, sz.z));
    m.visible = false; m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true);
    m.userData.collider = c;
    collisionRoot.add(m); colliderMeshes.push(m);
  }
  function addWrapCollider(wrap, url) {
    wrap.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(wrap);
    if (box.isEmpty()) return;
    var spec = archSpec(url);
    if (spec) {
      var w = box.max.x - box.min.x, h = box.max.y - box.min.y;
      var cx = (box.min.x + box.max.x) * 0.5;
      var hw = w * spec.halfW, topY = box.min.y + h * spec.top;
      pushColliderBox(new THREE.Box3(V3(box.min.x, box.min.y, box.min.z), V3(cx - hw, box.max.y, box.max.z)), 'arch-leg', url, wrap);
      pushColliderBox(new THREE.Box3(V3(cx + hw, box.min.y, box.min.z), V3(box.max.x, box.max.y, box.max.z)), 'arch-leg', url, wrap);
      pushColliderBox(new THREE.Box3(V3(cx - hw, topY, box.min.z), V3(cx + hw, box.max.y, box.max.z)), 'arch-lintel', url, wrap);
    } else {
      pushColliderBox(box, 'solid', url, wrap);
    }
  }
  function rebuildColliders() {
    colliders.length = 0;
    for (var i = colliderMeshes.length - 1; i >= 0; i--) collisionRoot.remove(colliderMeshes[i]);
    colliderMeshes.length = 0;
    for (var wi = 0; wi < scWraps.length; wi++) addWrapCollider(scWraps[wi].wrap, scWraps[wi].url);
  }

  var scatterReady = (function () {
    var list = C.scatter || [];
    if (!list.length) return Promise.resolve();
    var cache = {};
    return Promise.all(list.map(function (g) {
      var p = cache[g.url] || (cache[g.url] = loadGLTF(g.url));
      return p.then(function (gltf) {
        var src = gltf.scene;
        src.updateMatrixWorld(true);
        var bb = new THREE.Box3().setFromObject(src);
        var c = bb.getCenter(V3(0, 0, 0));
        src.traverse(function (o) {
          if (!o.isMesh) return;
          var origs = Array.isArray(o.material) ? o.material : [o.material];
          var made = origs.map(function (m) { return restyle(m, g); });
          o.material = Array.isArray(o.material) ? made : made[0];
          o.castShadow = !!g.castShadow; o.receiveShadow = !!g.receiveShadow;
          o.frustumCulled = false;
        });
        (g.instances || []).forEach(function (it) {
          var wrap = new THREE.Group();
          var inner = src.clone(true);
          inner.position.set(-c.x, -bb.min.y, -c.z);
          wrap.add(inner);
          var s = it.s === undefined ? 1 : it.s;
          if (Array.isArray(s)) wrap.scale.set(s[0], s[1], s[2]); else wrap.scale.setScalar(s);
          wrap.rotation.order = 'YXZ';
          wrap.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
          var gy = groundHeight(it.x || 0, it.z || 0);
          wrap.position.set(it.x || 0, gy + (it.y || 0), it.z || 0);
          wrap.name = 'sc|' + (g.url || '') + '|' + scatterCount;
          wrap.updateMatrixWorld(true);
          scatterRoot.add(wrap);
          scWraps.push({ wrap: wrap, url: g.url || '' });
          scatterCount++;
        });
        return true;
      });
    })).then(function () { rebuildColliders(); return true; });
  })();

  /* =====================================================================
     HERO RIG
     ===================================================================== */
  var heroRoot = new THREE.Group();
  heroRoot.rotation.order = 'YXZ';
  scene.add(heroRoot);
  var heroModel = null, headBone = null, bonesByName = {};
  var mixer = null, actIdle = null, actRun = null, actWalk = null;
  var heroState = { k: 1, hipY: 0.98, headWorld: V3(0, 1.6, 0) };
  var ribbons = [];

  function loadGLTF(url) {
    return new Promise(function (res, rej) {
      var ld = new THREE.GLTFLoader();
      ld.load(url, res, undefined, function (e) { rej(e || new Error('gltf fail ' + url)); });
    });
  }

  function rotateBoneWorld(bone, axisLocal, angle) {
    if (!bone || !angle) return;
    var hq = heroRoot.getWorldQuaternion(new THREE.Quaternion());
    var axis = axisLocal.clone().normalize().applyQuaternion(hq);
    var qW = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    var pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    var lq = pq.clone().invert().multiply(qW).multiply(pq);
    bone.quaternion.premultiply(lq);
  }
  function rot(name, ax, ay, az, ang, w) {
    if (!w) return;
    rotateBoneWorld(bonesByName[name], V3(ax, ay, az), ang * w);
  }
  var AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1);

  /* --- gentle air poses (clamped to safe anatomical ranges; layered after mixer.update) --- */
  function poseJump(w) {
    w = clamp(w, 0, 1) * 0.85;
    rot('mixamorigLeftUpLeg', 1, 0, 0, -0.42, w);
    rot('mixamorigLeftLeg', 1, 0, 0, 0.55, w);
    rot('mixamorigRightUpLeg', 1, 0, 0, -0.10, w);
    rot('mixamorigRightLeg', 1, 0, 0, 0.28, w);
    rot('mixamorigLeftArm', 0, 0, 1, 0.30, w); rot('mixamorigLeftArm', 1, 0, 0, -0.18, w);
    rot('mixamorigRightArm', 0, 0, 1, -0.30, w); rot('mixamorigRightArm', 1, 0, 0, -0.18, w);
    rot('mixamorigLeftForeArm', 0, 0, 1, 0.22, w); rot('mixamorigRightForeArm', 0, 0, 1, -0.22, w);
    rot('mixamorigSpine', 1, 0, 0, 0.10, w);
    rot('mixamorigHead', 1, 0, 0, -0.10, w);
  }
  function poseGlide(w) {
    w = clamp(w, 0, 1) * 0.8;
    rot('mixamorigLeftArm', 1, 0, 0, 0.28, w); rot('mixamorigRightArm', 1, 0, 0, 0.28, w);
    rot('mixamorigLeftArm', 0, 0, 1, 0.34, w); rot('mixamorigRightArm', 0, 0, 1, -0.34, w);
    rot('mixamorigLeftForeArm', 1, 0, 0, -0.14, w); rot('mixamorigRightForeArm', 1, 0, 0, -0.14, w);
    rot('mixamorigLeftUpLeg', 1, 0, 0, 0.10, w); rot('mixamorigRightUpLeg', 1, 0, 0, 0.04, w);
    rot('mixamorigLeftLeg', 1, 0, 0, 0.16, w); rot('mixamorigRightLeg', 1, 0, 0, 0.22, w);
    rot('mixamorigHead', 1, 0, 0, -0.22, w); rot('mixamorigNeck', 1, 0, 0, -0.08, w);
    rot('mixamorigSpine', 1, 0, 0, -0.04, w);
  }
  function poseRunLean(w) {
    w = clamp(w, 0, 1);
    rot('mixamorigSpine', 1, 0, 0, 0.08, w);
    rot('mixamorigHead', 1, 0, 0, -0.08, w);
  }

  /* --- ribbon (flowing scarf / wings of light) --- */
  function makeRibbon(cfg) {
    var N = cfg.segments || 26;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array((N + 1) * 2 * 3);
    var uv = new Float32Array((N + 1) * 2 * 2);
    var idx = [];
    for (var i = 0; i <= N; i++) {
      uv[i * 4] = 0; uv[i * 4 + 1] = i / N; uv[i * 4 + 2] = 1; uv[i * 4 + 3] = i / N;
      if (i < N) { var a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    var mat = new THREE.MeshStandardMaterial({
      color: cfg.color, roughness: cfg.roughness || 0.45, metalness: cfg.metalness || 0.1,
      side: THREE.DoubleSide, transparent: true, opacity: cfg.opacity === undefined ? 1 : cfg.opacity,
      emissive: cfg.emissive || 0x000000, emissiveIntensity: cfg.emissiveIntensity || 0,
      depthWrite: cfg.depthWrite !== false
    });
    if (cfg.additive) { mat.blending = THREE.AdditiveBlending; mat.depthWrite = false; mat.transparent = true; mat.toneMapped = false; }
    var mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.position.set(cfg.anchor[0], cfg.anchor[1], cfg.anchor[2]);
    mesh.renderOrder = cfg.renderOrder || 2;
    heroRoot.add(mesh);
    return {
      mesh: mesh, N: N, cfg: cfg,
      update: function (t, speed, phase) {
        var p = geo.attributes.position.array;
        var L = cfg.length, w0 = cfg.width0, w1 = cfg.width1;
        var yawOff = cfg.yawOffset || 0;
        for (var i2 = 0; i2 <= N; i2++) {
          var s = i2 / N;
          var flutter = cfg.amp * Math.pow(s, 0.9) * (0.55 + 0.45 * speed);
          var nyFix = 0;
          var wave = Math.sin(s * cfg.freq - t * cfg.speed * (0.8 + 0.5 * speed) + phase);
          var wave2 = Math.sin(s * cfg.freq * 0.55 - t * cfg.speed * 0.6 + phase * 1.7);
          var back = L * s;
          var droop = cfg.droop * (1 - 0.72 * speed) * s * s;
          var x2 = cfg.side + yawOff * s + (wave * flutter + wave2 * flutter * 0.45) * Math.cos(yawOff) + (cfg.flare || 0) * s * (cfg.sideSign || 1);
          var y2 = cfg.lift * s - droop + wave2 * flutter * 0.55 + (cfg.rise || 0) * s;
          var z2 = -back * Math.cos(yawOff) + wave * flutter * 0.25;
          /* keep the cloth behind the back plane and above the ground (no body / floor clipping) */
          if (z2 > -0.03) z2 = -0.03;
          var minY = 0.10 - cfg.anchor[1];
          if (y2 < minY) { y2 = minY; nyFix = 1; }
          var hw = lerp(w0, w1, s) * 0.5;
          var tw = wave * 0.35 * s;
          var nx = Math.cos(tw), ny = Math.min(Math.abs(Math.sin(tw) * 0.8), nyFix ? 0.15 : 1);
          var o = i2 * 6;
          p[o] = x2 - nx * hw; p[o + 1] = Math.max(0.10 - cfg.anchor[1], y2 - ny * hw); p[o + 2] = z2 - Math.abs(Math.sin(tw)) * hw * 0.4;
          p[o + 3] = x2 + nx * hw; p[o + 4] = Math.max(0.10 - cfg.anchor[1], y2 + ny * hw); p[o + 5] = z2 + Math.abs(Math.sin(tw)) * hw * 0.4;
        }
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
      }
    };
  }

  /* ---------- load hero + mask ---------- */
  var readyPromise = (function () {
    var H = C.hero;
    return Promise.all([loadGLTF(H.url), loadGLTF(H.maskUrl)]).then(function (res) {
      var hg = res[0], mg = res[1];
      heroModel = hg.scene;
      heroRoot.add(heroModel);
      heroModel.traverse(function (o) {
        if (o.isBone) { bonesByName[o.name] = o; if (o.name === (H.headBone || 'mixamorigHead')) headBone = o; }
      });
      mixer = new THREE.AnimationMixer(heroModel);
      var clips = {};
      hg.animations.forEach(function (a) { clips[a.name.toLowerCase()] = a; });
      var pick = function (n) { return clips[n] || clips[(n + '').toLowerCase()]; };
      actIdle = mixer.clipAction(pick('idle') || hg.animations[0]);
      actRun = mixer.clipAction(pick('run') || pick('walk') || hg.animations[0]);
      actWalk = mixer.clipAction(pick('walk') || hg.animations[0]);
      actIdle.play(); actRun.play(); actWalk.play();
      actIdle.setEffectiveWeight(1); actRun.setEffectiveWeight(0); actWalk.setEffectiveWeight(0);
      actRun.timeScale = H.runSpeed || 1.25; actIdle.timeScale = 1.0; actWalk.timeScale = 1.0;
      mixer.update(0); heroModel.updateMatrixWorld(true);

      var minY = 1e9, maxY = -1e9;
      for (var k in bonesByName) {
        var p = bonesByName[k].getWorldPosition(V3(0, 0, 0));
        if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      }
      var sc = H.height / (maxY - minY);
      heroModel.scale.setScalar(sc);
      heroModel.position.y = -minY * sc;
      heroModel.updateMatrixWorld(true);
      var hips = bonesByName['mixamorigHips'] || headBone;
      heroState.hipY = hips.getWorldPosition(V3(0, 0, 0)).y;
      heroState.k = sc;
      heroModel.position.y -= heroState.hipY;
      heroModel.updateMatrixWorld(true);

      var mats = H.materials(ctx, sc);
      tuneMatTextures(mats.body); tuneMatTextures(mats.joints);
      heroModel.traverse(function (o) {
        if (!o.isMesh) return;
        var n = (o.name || '') + '|' + ((o.material && o.material.name) || '');
        o.material = /joint/i.test(n) ? mats.joints : mats.body;
        o.frustumCulled = false; o.castShadow = !!C.shadows; o.receiveShadow = false;
        o.renderOrder = 1;
      });

      var maskScene = mg.scene;
      var mb = new THREE.Box3().setFromObject(maskScene);
      var msz = mb.getSize(V3(0, 0, 0)), mc = mb.getCenter(V3(0, 0, 0));
      var maskMats = H.maskMaterials ? H.maskMaterials(ctx, mg) : {};
      if (maskMats.material) tuneMatTextures(maskMats.material);
      maskScene.traverse(function (o) {
        if (o.isMesh) {
          o.material = maskMats.material || o.material;
          o.castShadow = !!C.shadows; o.frustumCulled = false; o.renderOrder = 1;
        }
      });
      var wrap = new THREE.Group();
      maskScene.position.sub(mc);
      wrap.add(maskScene);
      var P = H.maskPlace;
      var headW = headBone.getWorldPosition(V3(0, 0, 0));
      var headQ = headBone.getWorldQuaternion(new THREE.Quaternion());
      var headS = headBone.getWorldScale(V3(0, 0, 0));
      headBone.add(wrap);
      var wantH = P.h;
      var ms = wantH / msz.y;
      var rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(P.rx || 0, P.ry || 0, P.rz || 0));
      var rootQ = heroRoot.getWorldQuaternion(new THREE.Quaternion());
      var targetQ = rootQ.clone().multiply(rq);
      wrap.quaternion.copy(headQ.clone().invert().multiply(targetQ));
      wrap.scale.setScalar(ms / headS.x);
      var offW = V3(P.x || 0, P.y || 0, P.z || 0);
      var targetW = headW.clone().add(offW);
      var localVec = targetW.sub(headW).applyQuaternion(headQ.clone().invert());
      wrap.position.copy(localVec);

      (H.ribbons || []).forEach(function (rc) { ribbons.push(makeRibbon(rc)); });
      ctx.ribbons = ribbons;
      return true;
    });
  })();

  /* =====================================================================
     EXHIBITS (real GLB artifacts, raycast-clickable)
     ===================================================================== */
  var EX = C.exhibits.map(function (e) {
    return {
      cfg: e, root: new THREE.Group(), pivot: new THREE.Group(), loaded: false,
      halo: null, hover: 0, hoverT: 0, label: null, anchorWorld: V3(0, 0, 0)
    };
  });
  function loadExhibits() {
    return vfxReady.then(function () { return Promise.all(EX.map(function (ex) {
      return loadGLTF(ex.cfg.glb).then(function (g) {
        var s = g.scene;
        var bb = new THREE.Box3().setFromObject(s); var sz = bb.getSize(V3(0, 0, 0)), c = bb.getCenter(V3(0, 0, 0));
        s.position.sub(c);
        var mx = Math.max(sz.x, sz.y, sz.z);
        var sc = (ex.cfg.size || 1.4) / mx;
        ex.pivot.add(s);
        ex.pivot.scale.setScalar(sc);
        if (ex.cfg.rot) ex.pivot.rotation.set(ex.cfg.rot[0], ex.cfg.rot[1], ex.cfg.rot[2]);
        s.traverse(function (o) {
          if (o.isMesh) {
            o.frustumCulled = false;
            o.castShadow = !!C.shadows;
            if (ex.cfg.material) o.material = ex.cfg.material(o.material, ctx);
            if (o.material) {
              o.material.envMapIntensity = ex.cfg.envIntensity !== undefined ? ex.cfg.envIntensity : 1.2;
              tuneMatTextures(o.material);
            }
          }
        });
        if (g.animations && g.animations.length && ex.cfg.animate !== false) {
          var mx2 = new THREE.AnimationMixer(s);
          var act = mx2.clipAction(g.animations[0]); act.play(); ex.mixer = mx2;
        }
        ex.root.add(ex.pivot);
        ex.root.position.set(ex.cfg.position[0], ex.cfg.position[1], ex.cfg.position[2]);
        if (ex.cfg.rotation) ex.root.rotation.set(ex.cfg.rotation[0], ex.cfg.rotation[1], ex.cfg.rotation[2]);
        var hal = new THREE.Sprite(new THREE.SpriteMaterial({
          map: vfxTex.glow || haloTex, color: ex.cfg.haloColor || 0x9fc8ff, transparent: true, opacity: 0.0,
          blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false
        }));
        hal.scale.setScalar((ex.cfg.size || 1.4) * (ex.cfg.haloScale || 1.9));
        ex.root.add(hal); ex.halo = hal;
        ex.loaded = true;
        scene.add(ex.root);
        ctx.solidTargets.push(ex.root);
        return ex;
      });
    })); });
  }

  /* =====================================================================
     CHOREOGRAPHY CURVES
     ===================================================================== */
  var ST = C.stops;
  var heroCurve = new THREE.CatmullRomCurve3(ST.map(function (s) { return V3(s.hero[0], s.hero[1], s.hero[2]); }), false, 'centripetal', 0.5);
  var camCurve = new THREE.CatmullRomCurve3(ST.map(function (s) { return V3(s.cam[0], s.cam[1], s.cam[2]); }), false, 'centripetal', 0.5);
  var lookCurve = new THREE.CatmullRomCurve3(ST.map(function (s) { return V3(s.look[0], s.look[1], s.look[2]); }), false, 'centripetal', 0.5);

  /* =====================================================================
     UI: progress, nav, drawer, hotspots, detail panel (+ lore slot)
     ===================================================================== */
  var pTarget = 0, pCur = 0, scrollMax = 1;
  var sections = qsa('.scene');
  var navBtns = qsa('[data-go]');
  var progressBar = doc.getElementById('progressBar');
  var chapNum = doc.getElementById('chapNum'), chapName = doc.getElementById('chapName');
  var hotspotsEl = doc.getElementById('hotspots');
  var detail = doc.getElementById('detail');
  var openKey = null;

  EX.forEach(function (ex) {
    var b = doc.createElement('button');
    b.type = 'button'; b.className = 'hotspot'; b.setAttribute('data-key', ex.cfg.key);
    b.innerHTML = '<i></i><span>' + ex.cfg.name + '</span>';
    b.addEventListener('click', function (ev) { ev.stopPropagation(); openDetail(ex); });
    hotspotsEl.appendChild(b);
    ex.label = b;
  });

  function measureScroll() {
    scrollMax = Math.max(1, doc.documentElement.scrollHeight - window.innerHeight);
  }
  function setChapter(idx) {
    idx = clamp(idx, 0, 7);
    if (chapNum) chapNum.textContent = ('0' + idx).slice(-2);
    if (chapName) chapName.textContent = (sections[idx] && sections[idx].getAttribute('data-name')) || '';
    for (var bi = 0; bi < navBtns.length; bi++) { if (parseInt(navBtns[bi].getAttribute('data-go'), 10) === idx) navBtns[bi].setAttribute('aria-current', 'true'); else navBtns[bi].removeAttribute('aria-current'); }
    sections.forEach(function (sec, i) { sec.classList.toggle('is-active', i === idx); });
  }
  function onScroll() {
    var y = window.scrollY || doc.documentElement.scrollTop || 0;
    pTarget = clamp(y / scrollMax, 0, 1);
    setChapter(Math.round(pTarget * 7));
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    sizePost();
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); measureScroll(); onScroll();
  });
  navBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var i = parseInt(b.getAttribute('data-go'), 10);
      gotoScene(i, true); closeToc();
    });
  });
  function gotoScene(i, instant) {
    var sec = sections[i]; if (!sec) return;
    var y = i / 7 * scrollMax;
    window.scrollTo({ top: y, behavior: instant ? 'auto' : 'smooth' });
    pTarget = i / 7;
  }

  /* TOC drawer */
  var tocBtn = doc.getElementById('tocBtn'), tocPanel = doc.getElementById('tocPanel'), scrim = doc.getElementById('scrim');
  function openToc() { if (!tocPanel) return; tocPanel.classList.add('open'); tocPanel.setAttribute('aria-hidden', 'false'); if (scrim) scrim.hidden = false; if (tocBtn) tocBtn.setAttribute('aria-expanded', 'true'); root.classList.add('toc-open'); }
  function closeToc() { if (!tocPanel) return; tocPanel.classList.remove('open'); tocPanel.setAttribute('aria-hidden', 'true'); if (scrim) scrim.hidden = true; if (tocBtn) tocBtn.setAttribute('aria-expanded', 'false'); root.classList.remove('toc-open'); }
  if (tocBtn) tocBtn.addEventListener('click', function () { tocPanel.classList.contains('open') ? closeToc() : openToc(); });
  var tocClose = doc.getElementById('tocClose'); if (tocClose) tocClose.addEventListener('click', closeToc);
  if (scrim) scrim.addEventListener('click', function () { closeToc(); closeDetail(); });

  /* Detail drawer */
  function openDetail(ex) {
    if (!detail) return;
    openKey = ex.cfg.key;
    var d = ex.cfg.detail;
    qs('.d-tag', detail).textContent = d.tag;
    qs('.d-title', detail).textContent = d.title;
    qs('.d-desc', detail).textContent = d.desc;
    var ul = qs('.d-points', detail); ul.innerHTML = '';
    d.points.forEach(function (t) { var li = doc.createElement('li'); li.textContent = t; ul.appendChild(li); });
    var loreEl = qs('.d-lore', detail);
    if (loreEl) {
      if (d.lore) { loreEl.textContent = d.lore; loreEl.style.display = ''; }
      else { loreEl.textContent = ''; loreEl.style.display = 'none'; }
    }
    var meta = qs('.d-meta', detail); if (meta) meta.textContent = d.meta || '';
    detail.classList.add('open'); detail.setAttribute('aria-hidden', 'false');
    root.classList.add('detail-open');
  }
  function closeDetail() {
    if (!detail) return; detail.classList.remove('open'); detail.setAttribute('aria-hidden', 'true');
    root.classList.remove('detail-open'); openKey = null;
  }
  var dClose = doc.getElementById('detailClose'); if (dClose) dClose.addEventListener('click', function (e) { e.stopPropagation(); closeDetail(); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeDetail(); closeToc(); } });

  /* =====================================================================
     POINTER / RAYCASTER
     ===================================================================== */
  var ndc = new THREE.Vector2(0, 0), pointer = { x: 0, y: 0, inside: false, nx: 0, ny: 0, downX: 0, downY: 0, downT: 0 };
  var raycaster = new THREE.Raycaster();
  var hovered = null;
  if (canvas) {
    canvas.addEventListener('pointermove', function (e) {
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true;
      pointer.nx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ny = (e.clientY / window.innerHeight - 0.5) * 2;
    });
    canvas.addEventListener('pointerleave', function () { pointer.inside = false; pointer.nx = 0; pointer.ny = 0; });
    canvas.addEventListener('pointerdown', function (e) { pointer.downX = e.clientX; pointer.downY = e.clientY; pointer.downT = performance.now(); });
    canvas.addEventListener('pointerup', function (e) {
      var dx = e.clientX - pointer.downX, dy = e.clientY - pointer.downY;
      if (dx * dx + dy * dy > 64) return;
      var hit = pickExhibit(e.clientX, e.clientY);
      if (hit) { openDetail(hit); }
    });
  }
  function pickExhibit(cx, cy) {
    if (!ctx.solidTargets.length) return null;
    var r = canvas.getBoundingClientRect();
    ndc.x = ((cx - r.left) / r.width) * 2 - 1;
    ndc.y = -((cy - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    var visTargets = [];
    for (var vi = 0; vi < EX.length; vi++) if (EX[vi].loaded && EX[vi].root.visible) visTargets.push(EX[vi].root);
    if (!visTargets.length) return null;
    var hits = raycaster.intersectObjects(visTargets, true);
    if (!hits.length) return null;
    for (var h = 0; h < hits.length; h++) {
      var o = hits[h].object;
      while (o) {
        for (var i = 0; i < EX.length; i++) if (EX[i].root === o) return EX[i];
        o = o.parent;
      }
    }
    return null;
  }

  /* =====================================================================
     v3.0 COLLISION AUDIT · PATH/SPRING-ARM HELPERS
     ===================================================================== */
  var HERO_HOLD_P = 0.05;          // hero turns in place until here → backward walking impossible
  var FIRST_STOP_P = 1 / 7;        // first choreography stop (p = 0.1429)
  function pathP(p) {
    if (p <= HERO_HOLD_P) return 0;
    if (p < FIRST_STOP_P) return (p - HERO_HOLD_P) / (FIRST_STOP_P - HERO_HOLD_P) * FIRST_STOP_P;
    return p;
  }
  function heroPointAt(p) {
    var pp = pathP(p);
    var q = heroCurve.getPoint(pp);
    return { pathP: pp, pos: q, lift: Math.max(0, q.y) };
  }
  function heroYawAt(p) {
    var pp = pathP(p);
    var tan = heroCurve.getTangent(pp);
    if (tan.lengthSq() < 1e-9) tan.set(0, 0, -1);
    tan.normalize();
    var yaw = Math.atan2(tan.x, tan.z);
    var A = C.actions ? C.actions(p, 0, 0) : null;
    if (A && A.turn !== undefined) yaw += Math.PI * (1 - A.turn);
    return yaw;
  }
  /* three body spheres (belly / legs / head) against every Box3 collider */
  var HERO_TEST_SPHERES = [[0.30, 0.40], [-0.50, 0.30], [0.74, 0.26]];
  function heroBodyRootY(x, z, lift) { return groundHeight(x, z) + (heroState.hipY || 0.98) + (lift || 0); }
  function heroHitColliders(x, z, lift) {
    var rootY = heroBodyRootY(x, z, lift);
    var hits = [];
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i], b = c.box;
      if (x < b.min.x - 0.6 || x > b.max.x + 0.6 || z < b.min.z - 0.6 || z > b.max.z + 0.6) continue;
      for (var k = 0; k < HERO_TEST_SPHERES.length; k++) {
        var cy = rootY + HERO_TEST_SPHERES[k][0], rr = HERO_TEST_SPHERES[k][1];
        if (cy + rr < b.min.y || cy - rr > b.max.y) continue;
        var dx = Math.max(b.min.x - x, 0, x - b.max.x);
        var dy = Math.max(b.min.y - cy, 0, cy - b.max.y);
        var dz = Math.max(b.min.z - z, 0, z - b.max.z);
        if (dx * dx + dy * dy + dz * dz < rr * rr - 1e-6) { hits.push(c); break; }
      }
    }
    return hits;
  }
  function validateHeroPath() {
    var bad = [];
    for (var i = 0; i <= 100; i++) {
      var p = i / 100, q = heroPointAt(p);
      var hits = heroHitColliders(q.pos.x, q.pos.z, q.lift);
      if (hits.length) bad.push({
        p: +p.toFixed(2), x: +q.pos.x.toFixed(2), z: +q.pos.z.toFixed(2), lift: +q.lift.toFixed(2),
        hits: hits.map(function (c) { return c.label + ':' + c.kind; })
      });
    }
    return bad;
  }
  var nudgeLog = [];
  function wrapStillHits(wrap) {
    for (var i = 0; i <= 100; i++) {
      var q = heroPointAt(i / 100);
      var hits = heroHitColliders(q.pos.x, q.pos.z, q.lift);
      for (var h = 0; h < hits.length; h++) if (hits[h].wrap === wrap) return true;
    }
    return false;
  }
  function nudgePathObstacles() {
    nudgeLog = [];
    for (var pass = 0; pass < 25; pass++) {
      var bad = validateHeroPath();
      if (!bad.length) break;
      var todo = [];
      for (var b = 0; b < bad.length; b++) {
        var q = heroPointAt(bad[b].p);
        var hits = heroHitColliders(q.pos.x, q.pos.z, q.lift);
        for (var h = 0; h < hits.length; h++) {
          var c = hits[h];
          if (c.kind !== 'solid' || !c.wrap) continue;
          if (/tower|spire|portal|gable|cloister|lancets|castle_door/i.test(c.label)) continue;
          if (todo.indexOf(c.wrap) < 0) todo.push({ wrap: c.wrap, heroX: q.pos.x, label: c.label });
        }
      }
      if (!todo.length) break;
      for (var t = 0; t < todo.length; t++) {
        var tw = todo[t], wrap = tw.wrap;
        var dir = (wrap.position.x < tw.heroX) ? -1 : 1;
        var moved = 0;
        for (var step = 0; step < 14; step++) {
          wrap.position.x += dir * 0.35; moved += dir * 0.35;
          wrap.updateMatrixWorld(true);
          rebuildColliders();
          if (!wrapStillHits(wrap)) break;
        }
        nudgeLog.push({ wrap: wrap.name, dx: +moved.toFixed(2) });
      }
    }
    rebuildColliders();
  }
  var collisionSummary = { pathSamples: 101, penetrations: [], nudged: [] };

  /* B) CAMERA SPRING-ARM — THREE.Raycaster from heroFocus to the desired camera position.
     Any wall / column / cliff hit pulls the camera to 0.4 m in front of the obstacle;
     camera.y is always kept ≥ terrainH(x,z) + 0.85. */
  var springRay = new THREE.Raycaster();
  var springState = { clamped: false, hit: null, groundClamped: false, desiredDist: 0, actualDist: 0, clearance: 99 };
  var _sv1 = V3(0, 0, 0), _sv2 = V3(0, 0, 0);
  function applySpringArm(focus, desired, out) {
    out.copy(desired);
    _sv1.copy(desired).sub(focus);
    var len = _sv1.length();
    springState.clamped = false; springState.hit = null; springState.groundClamped = false;
    springState.desiredDist = +len.toFixed(3);
    if (len > 0.02 && colliderMeshes.length) {
      _sv2.copy(_sv1).multiplyScalar(1 / len);
      springRay.set(focus, _sv2);
      springRay.near = 0; springRay.far = len;
      var hits = springRay.intersectObjects(colliderMeshes, false);
      if (hits.length) {
        var hd = hits[0].distance;
        var d = Math.max(0.55, hd - 0.40);
        out.copy(focus).addScaledVector(_sv2, d);
        springState.clamped = true;
        var hc = hits[0].object.userData.collider;
        springState.hit = hc ? (hc.label + ':' + hc.kind) : 'collider';
      }
    }
    var gz = groundHeight(out.x, out.z);
    if (out.y < gz + 0.85) { out.y = gz + 0.85; springState.groundClamped = true; }
    springState.actualDist = +out.distanceTo(focus).toFixed(3);
    springState.clearance = +(out.y - groundHeight(out.x, out.z)).toFixed(3);
    return out;
  }
  function cameraAudit() {
    var rows = [], blocked = 0, ground = 0, minClear = 999;
    var out = V3(0, 0, 0);
    for (var i = 0; i <= 100; i++) {
      var p = i / 100, q = heroPointAt(p);
      var cp = camCurve.getPoint(p);
      var focus = V3(q.pos.x, heroBodyRootY(q.pos.x, q.pos.z, q.lift) + 0.45, q.pos.z);
      applySpringArm(focus, cp, out);
      if (springState.clamped) blocked++;
      if (springState.groundClamped) ground++;
      if (springState.clearance < minClear) minClear = springState.clearance;
      if (springState.clamped || springState.groundClamped) rows.push({ p: +p.toFixed(2), clamped: springState.clamped, hit: springState.hit, clearance: springState.clearance });
    }
    return { samples: 101, desiredBlocked: blocked, groundClamped: ground, minClearance: +minClear.toFixed(3), rows: rows };
  }

  /* =====================================================================
     FRAME LOOP (updateWorld is also callable manually through __world.step for exact audits)
     ===================================================================== */
  var clock = new THREE.Clock();
  var tmpV = V3(0, 0, 0);
  var worldUpdate = C.buildWorld ? C.buildWorld(ctx) : null;
  var tGlobal = 0;
  var frameCount = 0;
  var manualMode = false;
  var freeCam = null;
  var prevHeroPos = heroCurve.getPoint(0);
  var prevYaw = 0;
  var moveVel = 0;            // smoothed actual world speed (units / second)
  var wIdle = 1, wWalk = 0, wRun = 0;   // smoothed clip weights, always normalised to 1.0
  var camLookSm = null;       // smoothed look target
  var camFwd = V3(0, 0, -1), camRight = V3(1, 0, 0), camUp = V3(0, 1, 0);
  var parallaxX = 0, parallaxY = 0, camBank = 0;
  var animDbg = { idle: 1, walk: 0, run: 0, sum: 1, speed: 0, grounded: true, lift: 0, foot: 0 };

  function project(v) {
    var w = v.clone().project(camera);
    return { x: (w.x * 0.5 + 0.5) * window.innerWidth, y: (-w.y * 0.5 + 0.5) * window.innerHeight, z: w.z };
  }

  var HERO_STRIDE_RUN = (C.hero && C.hero.strideRun) || 8.2;
  var HERO_STRIDE_WALK = (C.hero && C.hero.strideWalk) || 1.7;
  var _focusV = V3(0, 0, 0), _desiredV = V3(0, 0, 0);

  function updateWorld(dt) {
    tGlobal += dt;
    var kk = 1 - Math.exp(-dt * (C.scrollDamp || 5.5));
    pCur += (pTarget - pCur) * kk;
    if (Math.abs(pTarget - pCur) < 0.0002) pCur = pTarget;
    var p = clamp(pCur, 0, 1);
    if (progressBar) progressBar.style.width = (p * 100).toFixed(2) + '%';

    var A = C.actions(p, dt, pCur - pTarget);

    /* ---- actual world travel speed (drives Idle/Walk/Run blend + timeScale) ---- */
    var q = heroPointAt(p);
    var hp = q.pos, lift = q.lift;
    var instSpeed = 0;
    if (dt > 0.0001) instSpeed = clamp(hp.distanceTo(prevHeroPos) / dt, 0, 80);
    prevHeroPos.copy(hp);
    moveVel += (instSpeed - moveVel) * (1 - Math.exp(-dt * 9.0));
    if (moveVel < 0.02) moveVel = 0;

    /* ---- Idle ↔ Walk ↔ Run weights: sum normalised to exactly 1.0, Idle = 1.0 at rest ---- */
    var airW = clamp(Math.max(A.jumpW || 0, A.glideW || 0), 0, 1);
    var airFrozen = airW >= 0.5;
    var grounded = !airFrozen && lift < 0.02;
    var walkT = smooth(0.10, 1.9, moveVel);
    var runT = smooth(2.2, 7.2, moveVel);
    var tIdle, tWalk, tRun;
    if (airFrozen) { tIdle = 1; tWalk = 0; tRun = 0; }
    else { tIdle = 1 - walkT; tWalk = walkT * (1 - runT); tRun = walkT * runT; }
    if (moveVel <= 0.02 && !airFrozen) { wIdle = 1; wWalk = 0; wRun = 0; }
    else {
      var wk = 1 - Math.exp(-dt * 10.0);
      wIdle += (tIdle - wIdle) * wk; wWalk += (tWalk - wWalk) * wk; wRun += (tRun - wRun) * wk;
    }
    var wsum = wIdle + wWalk + wRun;
    if (!(wsum > 1e-6)) { wIdle = 1; wWalk = 0; wRun = 0; wsum = 1; }
    wIdle /= wsum; wWalk /= wsum; wRun /= wsum;
    actIdle.setEffectiveWeight(wIdle);
    actWalk.setEffectiveWeight(wWalk);
    actRun.setEffectiveWeight(wRun);
    actWalk.timeScale = clamp(moveVel / HERO_STRIDE_WALK, 0.45, 1.9);
    actRun.timeScale = clamp(moveVel / HERO_STRIDE_RUN, 0.55, 2.1) * (C.hero.runSpeed || 1.25) / 1.25;
    if (mixer) mixer.timeScale = 1;   // keep the mixer writing a fresh clip pose every frame (a frozen mixer would let pose layers accumulate)
    animDbg.idle = wIdle; animDbg.walk = wWalk; animDbg.run = wRun; animDbg.sum = wIdle + wWalk + wRun;
    animDbg.speed = moveVel; animDbg.grounded = grounded; animDbg.lift = lift;

    /* --- hero pose (gentle clamped air poses layered over frozen locomotion) --- */
    if (heroModel && mixer) {
      mixer.update(dt);
      heroModel.updateMatrixWorld(true);
      if (wRun > 0.01) poseRunLean(wRun * 0.9 * (A.lean === undefined ? 1 : A.lean));
      if (A.jumpW > 0.001) poseJump(A.jumpW);
      if (A.glideW > 0.001) poseGlide(A.glideW);
    }

    /* --- hero transform: rotation.y strictly follows the spline tangent (+ in-place turn at cover) --- */
    var yaw = heroYawAt(p);
    var heroGnd = groundHeight(hp.x, hp.z);
    /* grounding: outside jump/glide arcs the hero sits exactly on terrainH(x,z) (no floating, no sinking) */
    var airDip = (lift > 0.002) ? (A.dip || 0) : 0;
    var heroY = heroGnd + heroState.hipY + lift + airDip;
    var minHeroY = heroGnd + heroState.hipY + lift;
    if (heroY < minHeroY) heroY = minHeroY;
    heroRoot.position.set(hp.x, heroY, hp.z);
    heroRoot.rotation.set(A.pitch || 0, yaw, A.roll || 0);
    heroRoot.updateMatrixWorld(true);
    animDbg.foot = +(heroRoot.position.y - heroState.hipY - heroGnd).toFixed(3);

    /* --- visual speed for ribbons / wind streaks / wisps: actual motion + air phases --- */
    var speedN = clamp(Math.max(airW * 0.9, moveVel / 11.0), 0, 1);
    A.speed = speedN;
    for (var ri = 0; ri < ribbons.length; ri++) ribbons[ri].update(tGlobal, speedN, ri * 1.7);

    /* --- camera: damped look target, pointer parallax, subtle bank + FOV kick --- */
    var cp = camCurve.getPoint(p);
    var lk = lookCurve.getPoint(p);
    var pk = 1 - Math.exp(-dt * 3.2);
    parallaxX += ((pointer.inside ? pointer.nx : 0) * 0.42 - parallaxX) * pk;
    parallaxY += ((pointer.inside ? -pointer.ny : 0) * 0.22 - parallaxY) * pk;
    var dYaw = Math.abs(yaw - prevYaw); if (dYaw > Math.PI) dYaw = 2 * Math.PI - dYaw;
    prevYaw = yaw;
    var bankTarget = clamp(-dYaw / Math.max(dt, 0.001) * 0.012, -0.028, 0.028) * (p > 0.19 ? 1 : 0);
    camBank += (bankTarget - camBank) * (1 - Math.exp(-dt * 4.0));

    var targetLook = tmpV.set(hp.x + lk.x, heroGnd + lift + lk.y, hp.z + lk.z);
    if (!camLookSm) camLookSm = targetLook.clone();
    camLookSm.lerp(targetLook, 1 - Math.exp(-dt * 7.5));

    _desiredV.set(cp.x + Math.sin(tGlobal * 0.31) * 0.04, cp.y + Math.sin(tGlobal * 0.47) * 0.03, cp.z);
    camera.position.copy(_desiredV);
    camera.lookAt(camLookSm);
    camFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _desiredV.addScaledVector(camRight, parallaxX).addScaledVector(camUp, parallaxY);

    /* camera spring-arm: raycast heroFocus → desired camera; pull to 0.4 m before any obstruction */
    _focusV.set(hp.x, heroRoot.position.y + 0.45, hp.z);
    applySpringArm(_focusV, _desiredV, camera.position);
    camera.lookAt(camLookSm);
    if (Math.abs(camBank) > 0.0005) camera.rotateZ(camBank);

    var fv = A.fov || C.fov || 36;
    fv += clamp(moveVel / 14.0, 0, 1) * (C.cam && C.cam.fovKick !== undefined ? C.cam.fovKick : 1.2);
    if (Math.abs(camera.fov - fv) > 0.01) { camera.fov = fv; camera.updateProjectionMatrix(); }
    if (freeCam) {
      camera.position.copy(freeCam.pos);
      camera.lookAt(freeCam.target);
      if (freeCam.fov) { camera.fov = freeCam.fov; camera.updateProjectionMatrix(); }
    }
    camera.updateMatrixWorld(true);

    /* --- engine updatables (mist, drift fields, contact AO) --- */
    for (var ui = 0; ui < ctx.updatables.length; ui++) ctx.updatables[ui](tGlobal, dt, hp, A, heroY, yaw);

    /* --- world / architecture --- */
    if (worldUpdate && worldUpdate.update) worldUpdate.update(tGlobal, dt, p, hp, A);

    /* --- exhibits --- */
    for (var i = 0; i < EX.length; i++) {
      var ex = EX[i]; if (!ex.loaded) continue;
      if (ex.cfg.spin) ex.pivot.rotation.y += ex.cfg.spin * dt;
      if (ex.cfg.float) ex.root.position.y = ex.cfg.position[1] + Math.sin(tGlobal * (ex.cfg.floatFreq || 0.6) + i) * ex.cfg.float;
      if (ex.mixer) ex.mixer.update(dt);
      var vis = true;
      if (ex.cfg.range) vis = (p > ex.cfg.range[0] - 0.045 && p < ex.cfg.range[1] + 0.045);
      ex.root.visible = vis;
      var want = vis && pointer.inside ? 1 : 0;
      if (vis) {
        var h = pickExhibit(pointer.x, pointer.y);
        want = (h === ex) ? 1 : (openKey === ex.cfg.key ? 0.55 : 0.0);
        if (ex.cfg.haloAlways) want = Math.max(want, 0.22);
      }
      ex.hover += (want - ex.hover) * (1 - Math.exp(-dt * 12));
      if (ex.halo) {
        ex.halo.material.opacity = ex.hover * (ex.cfg.haloOpacity || 0.75);
        var hs = (ex.cfg.size || 1.4) * (ex.cfg.haloScale || 1.9) * (1 + ex.hover * 0.12);
        ex.halo.scale.setScalar(hs);
      }
      if (ex.cfg.hoverMaterial && ex.cfg.onHover) ex.cfg.onHover(ex, ex.hover);
      if (ex.label) {
        ex.anchorWorld.set(ex.cfg.position[0], ex.cfg.position[1] + (ex.cfg.labelY || 0), ex.cfg.position[2]);
        var sp = project(ex.anchorWorld);
        var on = sp.z < 1 && sp.x > 30 && sp.x < window.innerWidth - 30 && sp.y > 60 && sp.y < window.innerHeight - 60;
        ex.label.style.transform = 'translate3d(' + sp.x.toFixed(1) + 'px,' + sp.y.toFixed(1) + 'px,0) translate(-50%,-50%)';
        ex.label.classList.toggle('on', !!on && vis);
        ex.label.classList.toggle('hot', ex.hover > 0.5);
      }
    }
    if (hovered) { canvas.style.cursor = hovered.hover > 0.45 ? 'pointer' : 'default'; }
    else canvas.style.cursor = 'default';
  }

  function frame() {
    var dt = Math.min(0.05, clock.getDelta() || 0.016);
    updateWorld(dt);
    renderFrame();
    frameCount++;
    if (!manualMode) requestAnimationFrame(frame);
  }

  function motionSnapshot() {
    return {
      p: +pCur.toFixed(4), pTarget: +pTarget.toFixed(4), pathP: +pathP(pCur).toFixed(4),
      hero: heroRoot.position.toArray().map(function (v) { return +v.toFixed(4); }),
      yaw: +heroRoot.rotation.y.toFixed(4), speed: +moveVel.toFixed(4),
      weights: { idle: +wIdle.toFixed(4), walk: +wWalk.toFixed(4), run: +wRun.toFixed(4), sum: +(wIdle + wWalk + wRun).toFixed(4) },
      lift: +animDbg.lift.toFixed(3), foot: animDbg.foot, grounded: animDbg.grounded,
      spring: { clamped: springState.clamped, hit: springState.hit, clearance: springState.clearance }
    };
  }

  sections.forEach(function (s) { s.classList.add('is-active'); });

  /* boot */
  measureScroll(); onScroll(); pCur = pTarget;
  Promise.all([readyPromise, loadExhibits(), skyReady, groundReady, scatterReady, vfxReady]).then(function () {
    /* B) full 101-sample hero path audit + automatic corridor nudge + final proof */
    rebuildColliders();
    nudgePathObstacles();
    collisionSummary = {
      pathSamples: 101, penetrations: validateHeroPath(), nudged: nudgeLog.slice(),
      colliders: colliders.length, archColliders: colliders.filter(function (c) { return c.kind !== 'solid'; }).length
    };
    root.classList.add('is-ready');
    var boot = doc.getElementById('boot'); if (boot) boot.classList.add('gone');
    if (C.onReady) C.onReady(ctx);
    requestAnimationFrame(frame);
    window.__world = {
      ready: true,
      scene: scene, camera: camera, renderer: renderer,
      frames: function () { return frameCount; },
      setP: function (v, instant) {
        pTarget = clamp(v, 0, 1);
        if (instant !== false) {
          pCur = pTarget;
          prevHeroPos.copy(heroPointAt(pCur).pos);
          moveVel = 0; wIdle = 1; wWalk = 0; wRun = 0;
          camLookSm = null;
          if (progressBar) progressBar.style.width = (pCur * 100) + '%';
          setChapter(Math.round(pTarget * 7));
        }
      },
      setScroll: function (v) { pTarget = clamp(v, 0, 1); setChapter(Math.round(pTarget * 7)); },
      getP: function () { return pCur; },
      targetP: function () { return pTarget; },
      manual: function (on) { manualMode = !!on; },
      step: function (dt) { updateWorld(dt || 1 / 60); return motionSnapshot(); },
      snapshot: motionSnapshot,
      setFreeCam: function (pos, target, fov) {
        freeCam = pos ? { pos: V3(pos[0], pos[1], pos[2]), target: V3(target[0], target[1], target[2]), fov: fov || 0 } : null;
      },
      collisionReport: function () { return collisionSummary; },
      cameraAudit: cameraAudit,
      springProbe: function (p, bmin, bmax) {
        var q = heroPointAt(p);
        var cp = camCurve.getPoint(p);
        var focus = V3(q.pos.x, heroBodyRootY(q.pos.x, q.pos.z, q.lift) + 0.45, q.pos.z);
        pushColliderBox(new THREE.Box3(V3(bmin[0], bmin[1], bmin[2]), V3(bmax[0], bmax[1], bmax[2])), 'probe', 'probe-box', null);
        var out = V3(0, 0, 0);
        applySpringArm(focus, cp, out);
        var res = {
          p: p, desired: cp.toArray().map(function (v) { return +v.toFixed(3); }),
          actual: out.toArray().map(function (v) { return +v.toFixed(3); }),
          clamped: springState.clamped, hit: springState.hit,
          desiredDist: springState.desiredDist, actualDist: springState.actualDist,
          pullMargin: +(springState.desiredDist - springState.actualDist).toFixed(3), clearance: springState.clearance
        };
        colliderMeshes.pop(); colliders.pop(); collisionRoot.remove(collisionRoot.children[collisionRoot.children.length - 1]);
        return res;
      },
      motionTable: function (list) {
        list = list || [0, 0.01, 0.02, 0.04, 0.06, 0.08, 0.10, 0.15, 0.25, 0.50];
        var rows = [], dp = 0.004;
        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          var a = heroPointAt(p), b = heroPointAt(Math.min(1, p + dp));
          var dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dd = Math.sqrt(dx * dx + dz * dz);
          var yaw = heroYawAt(p);
          var fx = Math.sin(yaw), fz = Math.cos(yaw);
          var moving = dd > 0.008;
          var dot = dd > 1e-9 ? (fx * dx + fz * dz) / dd : null;
          var dpp = pathP(Math.min(1, p + dp)) - pathP(p);
          rows.push({
            p: p, moving: moving,
            speedMperP: +((dpp > 1e-9 ? dd / dpp : 0)).toFixed(2),
            yaw: +yaw.toFixed(3),
            forward: [+fx.toFixed(3), 0, +fz.toFixed(3)],
            vel: dd > 1e-9 ? [+(dx / dd).toFixed(3), 0, +(dz / dd).toFixed(3)] : null,
            dot: dot === null ? null : +dot.toFixed(3)
          });
        }
        return rows;
      },
      exhibitScreen: function (key) {
        for (var i = 0; i < EX.length; i++) if (EX[i].cfg.key === key) {
          var ex = EX[i]; var sp = project(ex.root.position);
          return { x: sp.x, y: sp.y, visible: sp.z < 1 };
        }
        return null;
      },
      exhibitKeys: function () { return EX.map(function (e) { return e.cfg.key; }); },
      openDetail: function (key) { for (var i = 0; i < EX.length; i++) if (EX[i].cfg.key === key) openDetail(EX[i]); },
      closeDetail: closeDetail,
      sceneCount: sections.length,
      info: function () {
        return {
          p: +pCur.toFixed(4), pTarget: +pTarget.toFixed(4), pathP: +pathP(pCur).toFixed(4),
          hero: heroRoot.position.toArray().map(function (v) { return +v.toFixed(3); }), cam: camera.position.toArray().map(function (v) { return +v.toFixed(3); }), fov: +camera.fov.toFixed(1),
          scatter: scatterCount, sky: !!scene.background && !!scene.background.isTexture, env: !!scene.environment,
          anim: { idle: +wIdle.toFixed(3), walk: +wWalk.toFixed(3), run: +wRun.toFixed(3), sum: +(wIdle + wWalk + wRun).toFixed(4), speed: +moveVel.toFixed(3), grounded: animDbg.grounded, lift: +animDbg.lift.toFixed(3), foot: animDbg.foot },
          yaw: +heroRoot.rotation.y.toFixed(3),
          spring: { clamped: springState.clamped, hit: springState.hit, clearance: springState.clearance },
          colliders: colliders.length, pathPenetrations: collisionSummary.penetrations.length, nudged: collisionSummary.nudged.length,
          vfx: Object.keys(vfxTex).length, driftFields: driftFields.length, softwareGL: IS_SOFTWARE,
          post: !!post, postSamples: post ? post.rt.samples : 0, maxAniso: MAX_ANISO,
          sun: skyInfo.sun ? { u: +skyInfo.sun.u.toFixed(3), v: +skyInfo.sun.v.toFixed(3), dir: [+skyInfo.sun.dir.x.toFixed(3), +skyInfo.sun.dir.y.toFixed(3), +skyInfo.sun.dir.z.toFixed(3)] } : null
        };
      }
    };
  }).catch(function (err) {
    console.error('[world] boot failed', err);
    root.classList.add('no3d');
    var boot = doc.getElementById('boot'); if (boot) boot.textContent = '3D 로드 실패';
    window.__world = { ready: false, error: String(err) };
  });
})();
