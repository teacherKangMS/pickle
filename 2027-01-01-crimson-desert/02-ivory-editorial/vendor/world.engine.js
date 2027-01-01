/* =====================================================================
   world.engine.js — scroll-driven Z-axis 3D world engine (three.js r159) · v2.0
   - Real GLB hero (rigged humanoid), CC0 ram-skull mask rigged to head bone,
     flowing ribbon, run / walk / idle / jump / glide choreography on a CatmullRom Z track
   - v2.0 rendering stack (10 techniques, all native three.js r159, zero external requests):
       1) HDRI sun analysis + graded equirect -> PMREMGenerator precise IBL bake
       2) 2048 PCFSoftShadowMap + tuned bias/normalBias (configured per world)
       3) max anisotropy on every texture + PBR clearcoat/roughness/metalness upgrades
       4) onBeforeCompile Fresnel rim-scatter shader injection
       5) FogExp2 + layered height mist planes (drifting procedural mist)
       6) terrain / stone micro PBR detail injection (roughness + normal variation)
       7) GPU drift particle fields (curl / sin-wave flow + fire vortex), ShaderMaterial points
       8) HDRI-sun aligned volumetric god-ray cones
       9) ACESFilmic tone mapping + IGN dithering + micro color grade (post pass, RT)
      10) flickering fire / bounce lights + contact AO decals (hero + ruins)
   - Clickable Raycaster exhibits with hover halo + detail drawer (+ world lore slot)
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
  if (C.shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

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
  var warmGlowTex = radialTexture('rgba(255,170,90,0.95)', 'rgba(255,90,30,0)');

  var _spriteCache = {};
  function makeSpriteTexture(kind) {
    if (_spriteCache[kind]) return _spriteCache[kind];
    var cv = doc.createElement('canvas'); cv.width = cv.height = 128;
    var g = cv.getContext('2d');
    var grd;
    function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
    if (kind === 'ember') {
      grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.18, 'rgba(255,240,200,0.98)');
      grd.addColorStop(0.42, 'rgba(255,160,70,0.72)'); grd.addColorStop(0.75, 'rgba(255,90,25,0.22)'); grd.addColorStop(1, 'rgba(255,60,10,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    } else if (kind === 'emberCore') {
      grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,220,150,0.9)');
      grd.addColorStop(0.6, 'rgba(255,120,40,0.35)'); grd.addColorStop(1, 'rgba(255,80,20,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    } else if (kind === 'ash') {
      // irregular jagged ash flake
      var r = rnd(713);
      g.translate(64, 64);
      for (var k = 0; k < 3; k++) {
        g.save(); g.rotate(k * 1.1); g.beginPath();
        var n = 9, rad = 30 - k * 6;
        for (var i = 0; i < n; i++) {
          var a = i / n * Math.PI * 2, rr = rad * (0.55 + r() * 0.55);
          var px = Math.cos(a) * rr * 1.25, py = Math.sin(a) * rr * 0.72;
          if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath(); g.fillStyle = 'rgba(255,255,255,' + (0.5 + k * 0.14) + ')'; g.fill();
        g.restore();
      }
    } else if (kind === 'smoke') {
      var rr = rnd(4211);
      for (var b = 0; b < 26; b++) {
        var ang = rr() * 6.283, dist = rr() * 30, rad2 = 16 + rr() * 26;
        var cx = 64 + Math.cos(ang) * dist, cy = 64 + Math.sin(ang) * dist * 0.8;
        var g2 = g.createRadialGradient(cx, cy, 0, cx, cy, rad2);
        g2.addColorStop(0, 'rgba(255,255,255,' + (0.06 + rr() * 0.06) + ')'); g2.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = g2; g.beginPath(); g.arc(cx, cy, rad2, 0, 6.283); g.fill();
      }
      // fade edges
      var edgeG = g.createRadialGradient(64, 64, 30, 64, 64, 64);
      edgeG.addColorStop(0, 'rgba(0,0,0,0)'); edgeG.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = edgeG; g.fillRect(0, 0, 128, 128);
      g.globalCompositeOperation = 'source-over';
    } else if (kind === 'dust') {
      grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.22, 'rgba(255,248,225,0.9)');
      grd.addColorStop(0.55, 'rgba(255,230,180,0.32)'); grd.addColorStop(1, 'rgba(255,220,160,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    } else if (kind === 'spark') {
      grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.16, 'rgba(255,250,235,0.95)');
      grd.addColorStop(0.4, 'rgba(255,235,200,0.25)'); grd.addColorStop(1, 'rgba(255,230,190,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
      // 4-point star glint
      g.globalCompositeOperation = 'lighter';
      for (var s2 = 0; s2 < 2; s2++) {
        g.save(); g.translate(64, 64); g.rotate(s2 * Math.PI / 2);
        var lg = g.createLinearGradient(-62, 0, 62, 0);
        lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.9)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = lg; g.fillRect(-62, -1.6, 124, 3.2); g.restore();
      }
    } else if (kind === 'petal') {
      // dry leaf / petal: warm terracotta-ivory leaf silhouette
      g.translate(64, 64); g.rotate(-0.5);
      g.beginPath();
      g.moveTo(0, -46);
      g.bezierCurveTo(30, -30, 30, 12, 0, 46);
      g.bezierCurveTo(-30, 12, -30, -30, 0, -46);
      g.closePath();
      var pg = g.createLinearGradient(0, -40, 0, 40);
      pg.addColorStop(0, 'rgba(255,226,186,1)'); pg.addColorStop(0.55, 'rgba(232,170,112,0.95)'); pg.addColorStop(1, 'rgba(180,112,66,0.9)');
      g.fillStyle = pg; g.fill();
      // central vein
      g.strokeStyle = 'rgba(120,70,36,0.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -38); g.lineTo(0, 40); g.stroke();
      // soften edges slightly
      g.globalCompositeOperation = 'destination-in';
      var pg2 = g.createRadialGradient(64 - 64 + 0, 0, 8, 0, 0, 52);
      pg2.addColorStop(0, 'rgba(0,0,0,1)'); pg2.addColorStop(0.75, 'rgba(0,0,0,1)'); pg2.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = pg2; g.fillRect(-64, -64, 128, 128);
    } else if (kind === 'leaf') {
      g.translate(64, 64); g.rotate(0.4);
      g.beginPath();
      g.moveTo(-40, 0); g.bezierCurveTo(-14, -30, 26, -26, 46, 0); g.bezierCurveTo(26, 26, -14, 30, -40, 0); g.closePath();
      var lg2 = g.createLinearGradient(-40, 0, 46, 0);
      lg2.addColorStop(0, 'rgba(206,150,86,0.95)'); lg2.addColorStop(0.6, 'rgba(236,192,120,0.95)'); lg2.addColorStop(1, 'rgba(160,104,54,0.92)');
      g.fillStyle = lg2; g.fill();
      g.strokeStyle = 'rgba(110,64,30,0.45)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-36, 0); g.lineTo(42, 0); g.stroke();
    } else {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
    }
    var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    _spriteCache[kind] = t;
    return t;
  }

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
    makeSpriteTexture: makeSpriteTexture, maxAniso: MAX_ANISO, updatables: [],
    softShadowTex: aoTex, warmGlowTex: warmGlowTex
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

    var tex = makeSpriteTexture(cfg.texture || 'dust');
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
        'uniform sampler2D uTex; uniform vec3 uColor; uniform float uOpacity, uTwinkle, uTime, uHDR;',
        'varying vec4 vSeed; varying float vFade;',
        'void main(){',
        '  vec2 uv = gl_PointCoord - 0.5;',
        '  float c = cos(vSeed.z), s = sin(vSeed.z);',
        '  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;',
        '  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;',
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

  /* =====================================================================
     (8) VOLUMETRIC GOD RAYS — cones aligned to the HDRI sun direction
     ===================================================================== */
  function createGodRays(cfg) {
    var group = new THREE.Group();
    group.name = 'god-rays';
    var dir = V3(cfg.dir ? cfg.dir[0] : 0.35, cfg.dir ? cfg.dir[1] : 0.65, cfg.dir ? cfg.dir[2] : -0.67).normalize();
    // artistic elevation: same azimuth as the HDRI sun, lifted so shafts read through the ruins
    var lift = cfg.lift === undefined ? 0.95 : cfg.lift;
    var axis = V3(dir.x, lift, dir.z).normalize();
    var q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), axis);
    var mats = [];
    var beams = cfg.beams || [];
    for (var i = 0; i < beams.length; i++) {
      var bDef = beams[i];
      var len = bDef.len || cfg.len || 16;
      var rTop = bDef.rTop || cfg.rTop || 0.22;
      var rBot = bDef.rBot || cfg.rBot || (rTop * 5.5);
      var geo = new THREE.CylinderGeometry(rTop, rBot, len, 28, 6, true);
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          uLen: { value: len }, uColor: { value: new THREE.Color(bDef.color === undefined ? (cfg.color === undefined ? 0xffe2b0 : cfg.color) : bDef.color) },
          uOpacity: { value: bDef.opacity === undefined ? (cfg.opacity === undefined ? 0.16 : cfg.opacity) : bDef.opacity },
          uTime: { value: 0 }, uSeed: { value: i * 2.37 + 0.7 }, uHDR: { value: cfg.hdr || 1.8 },
          uStreak: { value: cfg.streak === undefined ? 0.28 : cfg.streak }
        },
        vertexShader: [
          'uniform float uLen;',
          'varying vec3 vN; varying vec3 vV; varying float vT; varying vec2 vUv2;',
          'void main(){',
          '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
          '  vN = normalize(normalMatrix * normal);',
          '  vV = normalize(-mv.xyz);',
          '  vT = clamp(position.y / uLen + 0.5, 0.0, 1.0);',
          '  vUv2 = uv;',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uColor; uniform float uOpacity, uTime, uSeed, uHDR, uStreak;',
          'varying vec3 vN; varying vec3 vV; varying float vT; varying vec2 vUv2;',
          'void main(){',
          '  float view = pow(abs(dot(normalize(vN), normalize(vV))), 1.35);',
          '  float vFall = smoothstep(0.0, 0.38, vT) * (1.0 - smoothstep(0.80, 1.0, vT));',
          '  float ang = vUv2.x * 6.28318;',
          '  float streak = 1.0 - uStreak + uStreak * (0.5 + 0.5 * sin(ang * 7.0 + uSeed) * sin(ang * 13.0 - uSeed * 0.6));',
          '  float flick = 0.92 + 0.08 * sin(uTime * 0.8 + uSeed);',
          '  float a = view * vFall * streak * uOpacity * flick;',
          '  if (a < 0.002) discard;',
          '  gl_FragColor = vec4(uColor * uHDR, a);',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, toneMapped: false,
        blending: THREE.AdditiveBlending
      });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.quaternion.copy(q);
      mesh.position.set(bDef.x, bDef.y, bDef.z);
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      group.add(mesh); mats.push(mat);
    }
    (cfg.parent || scene).add(group);
    ctx.updatables.push(function (t) { for (var m = 0; m < mats.length; m++) mats[m].uniforms.uTime.value = t; });
    return group;
  }

  /* =====================================================================
     (5b) GOLDEN SAND RIBBON MESH (flowing dust stream — world 02)
     ===================================================================== */
  function createDustRibbons(cfg) {
    if (!mistTex) mistTex = makeMistTexture();
    var group = new THREE.Group(); group.name = 'dust-ribbons';
    var mats = [];
    (cfg.ribbons || []).forEach(function (rb, idx) {
      var N = 64;
      var geo = new THREE.BufferGeometry();
      var pos = new Float32Array((N + 1) * 2 * 3), uv = new Float32Array((N + 1) * 2 * 2), idxs = [];
      for (var i = 0; i <= N; i++) {
        var t = i / N;
        var z = lerp(rb.z0, rb.z1, t);
        var xC = rb.x + Math.sin(t * 6.283 * (rb.waves || 1.2) + (rb.phase || 0)) * (rb.ampX || 1.2);
        var yC = rb.y + Math.sin(t * 6.283 * (rb.waves || 1.2) * 0.8 + (rb.phase || 0) * 1.7) * (rb.ampY || 0.5);
        var w = (rb.width || 0.6) * Math.pow(Math.sin(Math.PI * clamp(t, 0.02, 0.98)), 0.55) * (0.7 + 0.3 * Math.sin(t * 9 + idx));
        var o = i * 6;
        pos[o] = xC - w; pos[o + 1] = yC; pos[o + 2] = z;
        pos[o + 3] = xC + w; pos[o + 4] = yC + 0.08; pos[o + 5] = z;
        uv[i * 4] = 0; uv[i * 4 + 1] = t; uv[i * 4 + 2] = 1; uv[i * 4 + 3] = t;
        if (i < N) { var a = i * 2, b = a + 1, c = a + 2, d = a + 3; idxs.push(a, c, b, b, c, d); }
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idxs);
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: mistTex }, uTime: { value: 0 },
          uColor: { value: new THREE.Color(rb.color === undefined ? (cfg.color === undefined ? 0xffd79a : cfg.color) : rb.color) },
          uOpacity: { value: rb.opacity === undefined ? (cfg.opacity === undefined ? 0.5 : cfg.opacity) : rb.opacity },
          uSpeed: { value: rb.speed === undefined ? 0.22 : rb.speed }, uSeed: { value: idx * 1.7 }, uHDR: { value: cfg.hdr || 1.5 }
        },
        vertexShader: [
          'varying vec2 vUv;',
          'void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D uMap; uniform vec3 uColor; uniform float uTime, uOpacity, uSpeed, uSeed, uHDR;',
          'varying vec2 vUv;',
          'void main(){',
          '  vec2 uv1 = vec2(vUv.x * 1.5 + uSeed, vUv.y * 5.0 - uTime * uSpeed);',
          '  float n1 = texture2D(uMap, uv1).r;',
          '  float n2 = texture2D(uMap, vec2(vUv.x * 2.3 + 0.4 + uSeed * 0.6, vUv.y * 8.0 - uTime * uSpeed * 1.35)).r;',
          '  float n = n1 * 0.6 + n2 * 0.4;',
          '  float edge = smoothstep(0.0, 0.42, vUv.x) * (1.0 - smoothstep(0.58, 1.0, vUv.x));',
          '  edge *= smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));',
          '  float a = pow(n, 1.7) * edge * uOpacity;',
          '  if (a < 0.002) discard;',
          '  gl_FragColor = vec4(uColor * uHDR, a);',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending
      });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.renderOrder = 2;
      group.add(mesh); mats.push(mat);
    });
    (cfg.parent || scene).add(group);
    ctx.updatables.push(function (t) { for (var m = 0; m < mats.length; m++) mats[m].uniforms.uTime.value = t; });
    return group;
  }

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
  ctx.createGodRays = createGodRays;
  ctx.createDustRibbons = createDustRibbons;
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
    if (g.detail) {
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
    applyDetail(mat, {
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
          scatterRoot.add(wrap);
          scatterCount++;
        });
        return true;
      });
    }));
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

  /* --- procedural air poses (layered after mixer.update) --- */
  function poseJump(w) {
    rot('mixamorigLeftUpLeg', 1, 0, 0, -1.15, w);
    rot('mixamorigLeftLeg', 1, 0, 0, 1.35, w);
    rot('mixamorigRightUpLeg', 1, 0, 0, -0.15, w);
    rot('mixamorigRightLeg', 1, 0, 0, 0.55, w);
    rot('mixamorigLeftArm', 0, 0, 1, 0.95, w); rot('mixamorigLeftArm', 1, 0, 0, -0.55, w);
    rot('mixamorigRightArm', 0, 0, 1, -1.05, w); rot('mixamorigRightArm', 1, 0, 0, 0.35, w);
    rot('mixamorigLeftForeArm', 0, 0, 1, 0.45, w); rot('mixamorigRightForeArm', 0, 0, 1, -0.55, w);
    rot('mixamorigSpine', 1, 0, 0, 0.30, w); rot('mixamorigSpine2', 1, 0, 0, 0.12, w);
    rot('mixamorigHead', 1, 0, 0, -0.30, w);
  }
  function poseGlide(w) {
    rot('mixamorigLeftArm', 1, 0, 0, 1.05, w); rot('mixamorigRightArm', 1, 0, 0, 1.05, w);
    rot('mixamorigLeftArm', 0, 0, 1, 0.42, w); rot('mixamorigRightArm', 0, 0, 1, -0.42, w);
    rot('mixamorigLeftForeArm', 1, 0, 0, -0.25, w); rot('mixamorigRightForeArm', 1, 0, 0, -0.25, w);
    rot('mixamorigLeftUpLeg', 1, 0, 0, 0.20, w); rot('mixamorigRightUpLeg', 1, 0, 0, 0.10, w);
    rot('mixamorigLeftLeg', 1, 0, 0, -0.10, w); rot('mixamorigRightLeg', 1, 0, 0, -0.22, w);
    rot('mixamorigHead', 1, 0, 0, -0.85, w); rot('mixamorigNeck', 1, 0, 0, -0.25, w);
    rot('mixamorigSpine', 1, 0, 0, -0.10, w);
  }
  function poseRunLean(w) {
    rot('mixamorigSpine', 1, 0, 0, 0.13, w);
    rot('mixamorigHead', 1, 0, 0, -0.16, w);
    rot('mixamorigLeftArm', 1, 0, 0, 0.25, w);
    rot('mixamorigRightArm', 1, 0, 0, 0.25, w);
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
          var wave = Math.sin(s * cfg.freq - t * cfg.speed * (0.8 + 0.5 * speed) + phase);
          var wave2 = Math.sin(s * cfg.freq * 0.55 - t * cfg.speed * 0.6 + phase * 1.7);
          var back = L * s;
          var droop = cfg.droop * (1 - 0.72 * speed) * s * s;
          var x2 = cfg.side + yawOff * s + (wave * flutter + wave2 * flutter * 0.45) * Math.cos(yawOff) + (cfg.flare || 0) * s * (cfg.sideSign || 1);
          var y2 = cfg.lift * s - droop + wave2 * flutter * 0.55 + (cfg.rise || 0) * s;
          var z2 = -back * Math.cos(yawOff) + wave * flutter * 0.25;
          var hw = lerp(w0, w1, s) * 0.5;
          var tw = wave * 0.35 * s;
          var nx = Math.cos(tw), ny = Math.sin(tw) * 0.8;
          var o = i2 * 6;
          p[o] = x2 - nx * hw; p[o + 1] = y2 - ny * hw; p[o + 2] = z2 - Math.abs(Math.sin(tw)) * hw * 0.4;
          p[o + 3] = x2 + nx * hw; p[o + 4] = y2 + ny * hw; p[o + 5] = z2 + Math.abs(Math.sin(tw)) * hw * 0.4;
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
    return Promise.all(EX.map(function (ex) {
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
          map: haloTex, color: ex.cfg.haloColor || 0x9fc8ff, transparent: true, opacity: 0.0,
          blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false
        }));
        hal.scale.setScalar((ex.cfg.size || 1.4) * (ex.cfg.haloScale || 1.9));
        ex.root.add(hal); ex.halo = hal;
        ex.loaded = true;
        scene.add(ex.root);
        ctx.solidTargets.push(ex.root);
        return ex;
      });
    }));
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
     FRAME LOOP
     ===================================================================== */
  var clock = new THREE.Clock();
  var tmpV = V3(0, 0, 0), tmpQ = new THREE.Quaternion();
  var worldUpdate = C.buildWorld ? C.buildWorld(ctx) : null;
  var tGlobal = 0;
  var frameCount = 0;
  var prevHeroPos = heroCurve.getPoint(0);
  var prevP = 0, prevYaw = 0, prevPTime = 0;
  var moveVel = 0;            // smoothed actual world speed (units / second)
  var camLookSm = null;       // smoothed look target
  var camFwd = V3(0, 0, -1), camRight = V3(1, 0, 0), camUp = V3(0, 1, 0);
  var parallaxX = 0, parallaxY = 0, camBank = 0;
  var animDbg = { idle: 1, walk: 0, run: 0, speed: 0, grounded: true };

  function project(v) {
    var w = v.clone().project(camera);
    return { x: (w.x * 0.5 + 0.5) * window.innerWidth, y: (-w.y * 0.5 + 0.5) * window.innerHeight, z: w.z };
  }

  var HERO_STRIDE_RUN = (C.hero && C.hero.strideRun) || 8.2;
  var HERO_STRIDE_WALK = (C.hero && C.hero.strideWalk) || 1.7;

  function frame() {
    var dt = Math.min(0.05, clock.getDelta() || 0.016);
    tGlobal += dt;
    var kk = 1 - Math.exp(-dt * (C.scrollDamp || 5.5));
    pCur += (pTarget - pCur) * kk;
    if (Math.abs(pTarget - pCur) < 0.0002) pCur = pTarget;
    var p = clamp(pCur, 0, 1);
    if (progressBar) progressBar.style.width = (p * 100).toFixed(2) + '%';

    var A = C.actions(p, dt, pCur - pTarget);

    /* ---- actual world travel speed (drives Idle/Walk/Run blend + timeScale) ---- */
    var hp = heroCurve.getPoint(p);
    var instSpeed = 0;
    if (dt > 0.0001) instSpeed = clamp(hp.distanceTo(prevHeroPos) / dt, 0, 80);
    prevHeroPos.copy(hp);
    moveVel += (instSpeed - moveVel) * (1 - Math.exp(-dt * 9.0));
    if (moveVel < 0.02) moveVel = 0;

    var airW = clamp(Math.max(A.jumpW || 0, A.glideW || 0), 0, 1);
    var grounded = airW < 0.55;
    var walkT = smooth(0.10, 1.9, moveVel);
    var runT = smooth(2.2, 7.2, moveVel);
    var wIdle = (1 - walkT) * (1 - airW);
    var wWalk = walkT * (1 - runT) * (1 - airW);
    var wRun = runT * (1 - airW);
    // when airborne, freeze the locomotion weights at 0 (pose layers take over)
    actIdle.setEffectiveWeight(wIdle);
    actWalk.setEffectiveWeight(wWalk);
    actRun.setEffectiveWeight(wRun);
    actWalk.timeScale = clamp(moveVel / HERO_STRIDE_WALK, 0.45, 1.9);
    actRun.timeScale = clamp(moveVel / HERO_STRIDE_RUN, 0.55, 2.1) * (C.hero.runSpeed || 1.25) / 1.25;
    animDbg.idle = wIdle; animDbg.walk = wWalk; animDbg.run = wRun; animDbg.speed = moveVel; animDbg.grounded = grounded;

    /* --- hero pose --- */
    if (heroModel && mixer) {
      mixer.update(dt);
      heroModel.updateMatrixWorld(true);
      if (wRun > 0.01) poseRunLean(wRun * 0.9 * (A.lean === undefined ? 1 : A.lean));
      if (A.jumpW > 0.001) poseJump(A.jumpW);
      if (A.glideW > 0.001) poseGlide(A.glideW);
    }

    /* --- hero transform: rotation.y exactly follows spline tangent (+ reveal turn at cover) --- */
    var tan = heroCurve.getTangent(p).normalize();
    var yaw = Math.atan2(tan.x, tan.z);
    if (A.turn !== undefined) yaw += Math.PI * (1 - A.turn);
    var bob = (A.bob || 0) * Math.sin(tGlobal * (A.bobFreq || 2.6)) * clamp(moveVel / 3.0, 0, 1);
    var heroY = Math.max(0, hp.y) + heroState.hipY + bob + (A.dip || 0);
    heroRoot.position.set(hp.x, heroY, hp.z);
    heroRoot.rotation.set(A.pitch || 0, yaw, A.roll || 0);
    heroRoot.updateMatrixWorld(true);

    /* --- visual speed for ribbons / wind streaks / wisps: actual motion + air phases --- */
    var speedN = clamp(Math.max(airW * 0.9, moveVel / 11.0), 0, 1);
    A.speed = speedN;
    for (var ri = 0; ri < ribbons.length; ri++) ribbons[ri].update(tGlobal, speedN, ri * 1.7);

    /* --- camera: damped look target, pointer parallax, subtle bank + FOV kick --- */
    var cp = camCurve.getPoint(p);
    var lk = lookCurve.getPoint(p);
    // pointer parallax (damped)
    var pk = 1 - Math.exp(-dt * 3.2);
    parallaxX += ((pointer.inside ? pointer.nx : 0) * 0.42 - parallaxX) * pk;
    parallaxY += ((pointer.inside ? -pointer.ny : 0) * 0.22 - parallaxY) * pk;
    // travel-speed bank
    var dYaw = Math.abs(yaw - prevYaw); if (dYaw > Math.PI) dYaw = 2 * Math.PI - dYaw;
    prevYaw = yaw;
    var bankTarget = clamp(-dYaw / Math.max(dt, 0.001) * 0.012, -0.028, 0.028) * (p > 0.19 ? 1 : 0);
    camBank += (bankTarget - camBank) * (1 - Math.exp(-dt * 4.0));

    var targetLook = tmpV.set(hp.x + lk.x, Math.max(0, hp.y) + lk.y, hp.z + lk.z);
    if (!camLookSm) camLookSm = targetLook.clone();
    camLookSm.lerp(targetLook, 1 - Math.exp(-dt * 7.5));

    camera.position.set(cp.x + Math.sin(tGlobal * 0.31) * 0.04, cp.y + Math.sin(tGlobal * 0.47) * 0.03, cp.z);
    camera.lookAt(camLookSm);
    // apply damped pointer parallax in camera-local space
    camFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(camRight, parallaxX).addScaledVector(camUp, parallaxY);
    camera.lookAt(camLookSm);
    if (Math.abs(camBank) > 0.0005) camera.rotateZ(camBank);

    var fv = A.fov || C.fov || 36;
    fv += clamp(moveVel / 14.0, 0, 1) * (C.cam && C.cam.fovKick !== undefined ? C.cam.fovKick : 1.2);
    if (Math.abs(camera.fov - fv) > 0.01) { camera.fov = fv; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(true);

    /* --- engine updatables (mist, god rays, drift fields, contact AO) --- */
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

    renderFrame();
    frameCount++;
    requestAnimationFrame(frame);
  }

  sections.forEach(function (s) { s.classList.add('is-active'); });

  /* boot */
  measureScroll(); onScroll(); pCur = pTarget;
  Promise.all([readyPromise, loadExhibits(), skyReady, groundReady, scatterReady]).then(function () {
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
          prevHeroPos.copy(heroCurve.getPoint(pCur));
          moveVel = 0;
          if (progressBar) progressBar.style.width = (pCur * 100) + '%';
          setChapter(Math.round(pTarget * 7));
        }
      },
      setScroll: function (v) { pTarget = clamp(v, 0, 1); setChapter(Math.round(pTarget * 7)); },
      getP: function () { return pCur; },
      targetP: function () { return pTarget; },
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
          p: pCur, pTarget: pTarget, hero: heroRoot.position.toArray(), cam: camera.position.toArray(), fov: camera.fov,
          scatter: scatterCount, sky: !!scene.background && !!scene.background.isTexture, env: !!scene.environment,
          anim: { idle: +animDbg.idle.toFixed(3), walk: +animDbg.walk.toFixed(3), run: +animDbg.run.toFixed(3), speed: +animDbg.speed.toFixed(3), grounded: animDbg.grounded },
          yaw: +heroRoot.rotation.y.toFixed(3),
          sun: skyInfo.sun ? { u: +skyInfo.sun.u.toFixed(3), v: +skyInfo.sun.v.toFixed(3), dir: [+skyInfo.sun.dir.x.toFixed(3), +skyInfo.sun.dir.y.toFixed(3), +skyInfo.sun.dir.z.toFixed(3)] } : null,
          post: !!post, postSamples: post ? post.rt.samples : 0, maxAniso: MAX_ANISO, driftFields: driftFields.length, softwareGL: IS_SOFTWARE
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
