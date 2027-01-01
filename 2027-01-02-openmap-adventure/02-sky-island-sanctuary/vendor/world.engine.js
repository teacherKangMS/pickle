/* =====================================================================
   world.engine.js — Track B 오픈맵 탐험 엔진 (three.js r159) · v3.0
   02 부유 하늘섬 신전 (02-sky-island-sanctuary)
   - WASD/방향키 + 바닥 클릭 이동, 마우스 드래그 궤도 카메라, 휠 줌
   - 부유섬 경계 안전 클램프(추락 방지) + 모든 기둥/벽/제단/조각상 Box3 슬라이딩 충돌
   - 카메라 스프링암 Raycaster(장애물 0.4m 앞 당김, camera.y >= terrain + 0.85)
   - 실제 이동 속도 기반 Idle↔Walk↔Run 정규화 가중치(합 1.0) · 정면 게이트 dot>0.9
   - 클릭형 유물 5점 Raycaster → 슬라이드 드로어
   - Poly Haven CC0 HDRI(equirect) → grade → PMREM IBL, Grab3D/Carve CC0 GLB, Kenney CC0 VFX PNG
   - 외부 요청 0 (vendor/ 로컬 파일만 사용)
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

  /* ---------- WebGL probe ---------- */
  function webglOK() {
    try {
      var cv = doc.createElement('canvas');
      var gl = cv.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) || cv.getContext('webgl', { failIfMajorPerformanceCaveat: false });
      if (!gl) return false;
      return true;
    } catch (e) { return false; }
  }
  if (!webglOK()) { root.classList.add('no3d'); window.__world = { ready: false, error: 'no-webgl' }; return; }

  /* ---------- renderer ---------- */
  var canvas = doc.getElementById('stage');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch (e) { root.classList.add('no3d'); window.__world = { ready: false, error: 'no-renderer' }; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, C.dprMax || 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = C.exposure || 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  var IS_SOFTWARE = false;
  try {
    var _gl = renderer.getContext();
    var _dbg = _gl.getExtension('WEBGL_debug_renderer_info');
    if (_dbg) { var _rn = String(_gl.getParameter(_dbg.UNMASKED_RENDERER_WEBGL) || ''); IS_SOFTWARE = /swiftshader|llvmpipe|software/i.test(_rn); }
  } catch (e) {}
  if (C.shadows !== false && !IS_SOFTWARE) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  var MAX_ANISO = 8;
  try { MAX_ANISO = renderer.capabilities.getMaxAnisotropy() || 8; } catch (e) {}
  function tuneTex(t) { if (t && t.isTexture) { t.anisotropy = MAX_ANISO; if (t.generateMipmaps) t.needsUpdate = true; } return t; }

  var scene = new THREE.Scene();
  if (C.background !== undefined) scene.background = new THREE.Color(C.background);
  if (C.fog) scene.fog = new THREE.FogExp2(C.fog.color, C.fog.density);
  var camera = new THREE.PerspectiveCamera(C.fov || 42, window.innerWidth / window.innerHeight, 0.1, C.far || 700);
  camera.position.set(0, 3, 12);

  /* =====================================================================
     POST PASS — half-float HDR RT → ACESFilmic + grade + IGN dithering
     ===================================================================== */
  var post = null;
  (function initPost() {
    if (!C.post || !renderer.capabilities.isWebGL2) return;
    try {
      var rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false });
      try { rt.samples = C.post.samples === undefined ? (IS_SOFTWARE ? 0 : 2) : C.post.samples; } catch (e) {}
      var mat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: rt.texture }, uExposure: { value: C.exposure || 1.0 },
          uDither: { value: C.post.dither === undefined ? 1.5 : C.post.dither },
          uContrast: { value: C.post.contrast === undefined ? 1.04 : C.post.contrast },
          uSaturation: { value: C.post.saturation === undefined ? 1.06 : C.post.saturation },
          uLift: { value: new THREE.Vector3().fromArray(C.post.lift || [0, 0, 0]) },
          uGain: { value: new THREE.Vector3().fromArray(C.post.gain || [1, 1, 1]) },
          uVignette: { value: C.post.vignette === undefined ? 0.14 : C.post.vignette },
          uRes: { value: new THREE.Vector2(2, 2) }
        },
        vertexShader: ['varying vec2 vUv;', 'void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'].join('\n'),
        fragmentShader: [
          'uniform sampler2D tDiffuse;', 'uniform float uExposure, uDither, uContrast, uSaturation, uVignette;',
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
     SKY — equirect HDRI grade → PMREM IBL → sun direction analysis
     ===================================================================== */
  var skyInfo = { ready: false, sun: null };
  var sunDirV = V3(0.35, 0.62, 0.5).normalize();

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
      var th = maxL * 0.86, sx = 0, sy = 0, sw = 0;
      for (var y = 0; y < 128; y++) for (var x = 0; x < 256; x++) {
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

  function gradeSky(img, grade, sunHint) {
    if (!grade) return img;
    try {
      var W = 2048, H = 1024;
      var c = doc.createElement('canvas'); c.width = W; c.height = H;
      var g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H);
      var id = g.getImageData(0, 0, W, H), d = id.data;
      var contrast = grade.contrast === undefined ? 1 : grade.contrast;
      var sat = grade.saturation === undefined ? 1 : grade.saturation;
      var expo = grade.exposure === undefined ? 1 : grade.exposure;
      var gain = grade.gain || [1, 1, 1];
      var bloom = grade.sunBloom || 0, bloomCol = grade.bloomColor || [1, 0.9, 0.75], bloomR = grade.bloomRadius || 0.12;
      var sunU = sunHint ? sunHint.u : 0.57, sunV = sunHint ? sunHint.v : 0.26;
      var coolShadow = grade.coolShadows || 0, warmHi = grade.warmHighlights || 0;
      for (var y = 0; y < H; y++) {
        var vImg = y / H;
        for (var x = 0; x < W; x++) {
          var px = (y * W + x) * 4;
          var r = d[px] / 255, gg = d[px + 1] / 255, bb = d[px + 2] / 255;
          r = (r - 0.5) * contrast + 0.5; gg = (gg - 0.5) * contrast + 0.5; bb = (bb - 0.5) * contrast + 0.5;
          var l = 0.2126 * r + 0.7152 * gg + 0.0722 * bb;
          r = l + (r - l) * sat; gg = l + (gg - l) * sat; bb = l + (bb - l) * sat;
          r *= gain[0] * expo; gg *= gain[1] * expo; bb *= gain[2] * expo;
          var hiW = Math.max(0, l - 0.55) * 1.6;
          if (warmHi) { r += hiW * warmHi * 0.06; gg += hiW * warmHi * 0.03; bb -= hiW * warmHi * 0.02; }
          if (coolShadow) { var shW = Math.max(0, 0.45 - l) * 1.4; bb += shW * coolShadow * 0.07; r -= shW * coolShadow * 0.01; }
          if (bloom > 0) {
            var dxn = (x / W - sunU); if (dxn > 0.5) dxn -= 1; if (dxn < -0.5) dxn += 1;
            var dyn = (vImg - sunV) * 0.5;
            var dd = Math.sqrt(dxn * dxn * 2.2 + dyn * dyn) / bloomR;
            var bl = Math.exp(-dd * dd) * bloom;
            r += bl * bloomCol[0] * 0.5; gg += bl * bloomCol[1] * 0.5; bb += bl * bloomCol[2] * 0.5;
          }
          // below the horizon: replace the HDRI mirror ground with an endless cloud-sea layer
          if (vImg > 0.502) {
            var hy = (vImg - 0.502) / 0.498;
            var ca = smooth(0.0, 0.085, hy);
            var wav = Math.sin(x * 0.021 + Math.sin(vImg * 46.0) * 1.7) * 0.016 + Math.sin(x * 0.0075 + 1.3) * 0.012 + Math.sin(vImg * 130.0 + x * 0.004) * 0.006;
            var cr = lerp(0.945, 0.760, hy) + wav, cg = lerp(0.965, 0.845, hy) + wav, cb = lerp(1.000, 0.945, hy) + wav * 0.6;
            r = lerp(r, cr, ca); gg = lerp(gg, cg, ca); bb = lerp(bb, cb, ca);
          }
          d[px] = clamp(r, 0, 1) * 255; d[px + 1] = clamp(gg, 0, 1) * 255; d[px + 2] = clamp(bb, 0, 1) * 255;
        }
      }
      g.putImageData(id, 0, 0);
      if (grade.horizonGlow) {
        var hg = grade.horizonGlow;
        var grad = g.createLinearGradient(0, H * (hg.v - 0.10), 0, H * (hg.v + 0.06));
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.5, 'rgba(' + hg.rgb[0] + ',' + hg.rgb[1] + ',' + hg.rgb[2] + ',' + hg.alpha + ')');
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
    return new Promise(function (res) {
      new THREE.TextureLoader().load(S.url, function (tex) {
        var img = tex.image;
        var sunHint = analyzeSun(img);
        var graded = gradeSky(img, S.grade, sunHint);
        var outTex;
        if (graded !== img) {
          outTex = new THREE.CanvasTexture(graded);
          tex.dispose();
        } else outTex = tex;
        outTex.mapping = THREE.EquirectangularReflectionMapping;
        outTex.colorSpace = THREE.SRGBColorSpace;
        outTex.minFilter = THREE.LinearFilter; outTex.magFilter = THREE.LinearFilter;
        tuneTex(outTex);
        scene.background = outTex;
        scene.backgroundIntensity = S.backgroundIntensity === undefined ? 1 : S.backgroundIntensity;
        try {
          var pm = new THREE.PMREMGenerator(renderer);
          pm.compileEquirectangularShader();
          var rt = pm.fromEquirectangular(outTex);
          rt.texture.name = 'PMREM_sky-island-sanctuary';
          scene.environment = rt.texture;
          pm.dispose();
        } catch (e) { console.warn('[world] pmrem failed', e); }
        if (sunHint && sunHint.dir && sunHint.dir.y > 0.05) {
          sunDirV = V3(sunHint.dir.x, Math.max(0.35, sunHint.dir.y), sunHint.dir.z).normalize();
          skyInfo.sun = sunHint;
        }
        skyInfo.ready = true;
        res(true);
      }, undefined, function () { res(false); });
    });
  })();

  /* ---------- lights ---------- */
  var L = C.light;
  var hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiIntensity);
  scene.add(hemi);
  var amb = new THREE.AmbientLight(L.ambientColor, L.ambientIntensity);
  scene.add(amb);
  var sun = new THREE.DirectionalLight(L.sunColor, L.sunIntensity);
  sun.position.copy(sunDirV).multiplyScalar(60);
  sun.target.position.set(0, 0, 0);
  scene.add(sun); scene.add(sun.target);
  if (renderer.shadowMap && renderer.shadowMap.enabled) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -24; sun.shadow.camera.right = 24; sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -24;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  }
  skyReady.then(function (ok) {
    if (ok) { sun.position.copy(sunDirV).multiplyScalar(60); sun.target.position.set(0, 0, 0); }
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
  var colliders = [];       // {minx,maxx,minz,maxz,top,label}
  var proxyGroup = new THREE.Group(); proxyGroup.name = 'camera-proxies';
  scene.add(proxyGroup);
  var proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  var mixers = [];
  var animatedInstances = [];

  function registerCollider(cx, cz, hx, hz, top, label, baseY) {
    var c = { minx: cx - hx, maxx: cx + hx, minz: cz - hz, maxz: cz + hz, top: top, label: label || 'solid', baseY: baseY === undefined ? C.world.terraceY : baseY };
    colliders.push(c);
    // soft contact-AO blob under the solid (grounding in every renderer)
    if (top > 0.5 && aoTex) {
      var ao = new THREE.Mesh(new THREE.PlaneGeometry(hx * 3.2, hz * 3.2), new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false }));
      ao.rotation.x = -Math.PI / 2;
      ao.position.set(cx, c.baseY + 0.022 + (colliders.length % 7) * 0.0012, cz);
      ao.renderOrder = 1;
      scene.add(ao);
    }
    var bh = Math.max(0.2, c.top);
    var box = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, bh, hz * 2), proxyMat);
    box.position.set(cx, c.baseY + bh * 0.5, cz);
    proxyGroup.add(box);
    return c;
  }

  function applyTransform(obj, def) {
    if (def.pos) obj.position.set(def.pos[0], def.pos[1], def.pos[2]);
    if (def.rotY !== undefined) obj.rotation.y = def.rotY;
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
            if (m.envMapIntensity === undefined || m.envMapIntensity === 1) m.envMapIntensity = 0.82;
            m.needsUpdate = true;
          });
        }
        if (renderer.shadowMap && renderer.shadowMap.enabled) { o.castShadow = true; o.receiveShadow = true; }
      }
    });
  }

  function coolFloor(rootObj) {
    rootObj.traverse(function (o) {
      if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.color && !o.geometry.userData.__cool) {
        var col = o.geometry.attributes.color;
        for (var i = 0; i < col.count; i++) {
          var r = col.getX(i), g = col.getY(i), b = col.getZ(i);
          var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          r = l + (r - l) * 0.30; g = l + (g - l) * 0.30; b = l + (b - l) * 0.30;
          r = clamp(r * 0.90 + 0.045, 0, 1); g = clamp(g * 0.955 + 0.05, 0, 1); b = clamp(b * 1.02 + 0.06, 0, 1);
          col.setXYZ(i, r, g, b);
        }
        col.needsUpdate = true;
        o.geometry.userData.__cool = true;
      }
    });
  }

  function recolorVerts(rootObj, fn) {
    rootObj.traverse(function (o) {
      if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.color && !o.geometry.userData.__rec) {
        var col = o.geometry.attributes.color;
        for (var i = 0; i < col.count; i++) {
          var c = fn(col.getX(i), col.getY(i), col.getZ(i));
          col.setXYZ(i, clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1));
        }
        col.needsUpdate = true;
        o.geometry.userData.__rec = true;
      }
    });
  }

  function instantiate(gltf, def) {
    var obj = gltf.scene.clone(true);
    applyTransform(obj, def);
    prepScene(obj);
    var u = def.url || '';
    if (u.indexOf('floor_marble') >= 0) coolFloor(obj);
    else if (u.indexOf('cloud_') >= 0) {
      obj.traverse(function (o) {
        if (o.isMesh && o.material) {
          var ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(function (m) { if (m.emissive) { m.emissive.setHex(0x8fb3dd); m.emissiveIntensity = 0.16; } m.roughness = 0.95; m.envMapIntensity = 0.65; });
        }
      });
    }
    else if (u.indexOf('statue_athlete') >= 0) {
      obj.traverse(function (o) {
        if (o.isMesh && o.material && o.material.name === 'Metal' && o.geometry && o.geometry.attributes.color && !o.geometry.userData.__rec) {
          var col = o.geometry.attributes.color;
          for (var i = 0; i < col.count; i++) {
            var l = 0.2126 * col.getX(i) + 0.7152 * col.getY(i) + 0.0722 * col.getZ(i);
            col.setXYZ(i, clamp(l * 1.18 + 0.10, 0, 1), clamp(l * 0.92 + 0.07, 0, 1), clamp(l * 0.60 + 0.03, 0, 1));
          }
          col.needsUpdate = true; o.geometry.userData.__rec = true;
          o.material.metalness = 0.35; o.material.roughness = 0.42;
        }
      });
    }
    else if (u.indexOf('stone_head') >= 0) {
      recolorVerts(obj, function (r, g, b) {
        var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        var r2 = l + (r - l) * 0.22, g2 = l + (g - l) * 0.22, b2 = l + (b - l) * 0.22;
        return [r2 * 0.99 + 0.09, g2 * 0.98 + 0.085, b2 * 0.94 + 0.075];
      });
    }
    else if (u.indexOf('pool') >= 0) {
      obj.traverse(function (o) {
        if (o.isMesh && o.material && o.material.name === 'Water' && !o.material.userData.__water) {
          o.material.color.setHex(0xbfe8ff);
          o.material.emissive.setHex(0x2f7fb8); o.material.emissiveIntensity = 0.55;
          o.material.roughness = 0.06; o.material.metalness = 0.05; o.material.envMapIntensity = 1.7;
          o.material.userData.__water = true;
        }
      });
    }
    else if (u.indexOf('sky_arch') >= 0) {
      recolorVerts(obj, function (r, g, b) {
        var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return [l * 0.92 + 0.085, l * 0.94 + 0.09, l * 0.97 + 0.10];
      });
    }
    else if (u.indexOf('temple') >= 0 || u.indexOf('column_marble') >= 0) {
      obj.traverse(function (o) {
        if (o.isMesh && o.material) {
          var ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(function (m) { if (m.color && !m.userData.__tint) { m.color.setHex(0xe9dfca); m.userData.__tint = true; } });
        }
      });
    }
    scene.add(obj);
    if (def.anim && gltf.animations && gltf.animations.length) {
      var clip = null;
      for (var i = 0; i < gltf.animations.length; i++) if (gltf.animations[i].name === def.anim) clip = gltf.animations[i];
      if (clip) {
        var mx = new THREE.AnimationMixer(obj);
        mx.clipAction(clip).play();
        var rec = { mixer: mx, obj: obj, def: def };
        mixers.push(mx); animatedInstances.push(rec);
      }
    }
    return obj;
  }

  var sceneryReady = (function () {
    var W = C.world;
    var list = [];
    list.push(loadGLB(W.islandMain.url).then(function (g) { instantiate(g, W.islandMain); }));
    list.push(loadGLB(W.islandGarden.url).then(function (g) { instantiate(g, W.islandGarden); }));
    list.push(loadGLB(W.bridgeModel.url).then(function (g) { instantiate(g, W.bridgeModel); }));
    W.far.forEach(function (d) { list.push(loadGLB(d.url).then(function (g) { instantiate(g, d); })); });
    W.clouds.forEach(function (d) { list.push(loadGLB(d.url).then(function (g) { instantiate(g, d); })); });

    // props (grouped by url for cloning)
    C.props.forEach(function (def) {
      list.push(loadGLB(def.url).then(function (g) {
        instantiate(g, def);
        if (def.collider) {
          var cx = def.pos[0], cz = def.pos[2];
          registerCollider(cx, cz, def.collider.hx, def.collider.hz, def.collider.top, def.label, def.collider.baseY);
        }
        if (def.colliders) {
          def.colliders.forEach(function (c) { registerCollider(def.pos[0] + (c.dx || 0), def.pos[2] + (c.dz || 0), c.hx, c.hz, c.top, def.label, c.baseY); });
        }
      }));
    });
    return Promise.all(list).then(function () { return true; }).catch(function (e) { console.warn('[world] scenery', e); return false; });
  })();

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
      var baseDef = a.base ? { url: a.base.glb, pos: a.base.pos, rotY: a.base.rotY } : null;
      var baseP = baseDef ? loadGLB(a.base.glb).then(function (g) { instantiate(g, baseDef); }) : Promise.resolve();
      list.push(baseP);
      list.push(loadGLB(a.glb).then(function (g) {
        var def = { url: a.glb, pos: a.pos, rotY: a.rotY, scale: a.scale, anim: a.anim };
        var obj = instantiate(g, def);
        var ref = artifactRefs[a.id] = ref || {};
        ref.obj = obj;
        if (a.collider) registerCollider(a.pos[0], a.pos[2], a.collider.hx, a.collider.hz, a.collider.top, a.label, C.world.terraceY);
        // clickable sphere
        var gy = C.world.terraceY;
        var hx0 = (a.pos[0] + (a.base ? a.base.pos[0] : a.pos[0])) * 0.5;
        var hz0 = (a.pos[2] + (a.base ? a.base.pos[2] : a.pos[2])) * 0.5;
        var sphere = new THREE.Mesh(new THREE.SphereGeometry(a.hit.r, 14, 10), hitMat);
        sphere.position.set(a.base ? a.base.pos[0] : a.pos[0], gy + a.hit.y, a.base ? a.base.pos[2] : a.pos[2]);
        sphere.userData.artifact = a.id;
        sphere.name = 'hit:' + a.id;
        scene.add(sphere);
        hitMeshes.push(sphere);
        ref.hit = sphere;
        // beacon glow sprite (Kenney glow.png)
        var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSpriteTexture('glow'), color: new THREE.Color(a.accent || '#ffe6a8'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        sp.position.set(sphere.position.x, gy + a.hit.y + a.hit.r * 0.42, sphere.position.z);
        sp.scale.setScalar(0.01);
        sp.userData.beacon = true;
        scene.add(sp);
        ref.beacon = sp;
      }));
    });
    return Promise.all(list).then(function () { return true; }).catch(function (e) { console.warn('[world] artifacts', e); return false; });
  })();

  /* =====================================================================
     HERO — Carve CC0 리깅 여성 캐릭터 (arcana-sun-priestess) · 정면 +Z
     Idle / Walk / Run 클립 + 실제 이동 속도 동기화
     ===================================================================== */
  var H = C.hero;
  var hero = {
    root: null, model: null, mixer: null, actions: {},
    pos: new THREE.Vector3(H.start[0], C.world.terraceY, H.start[1]),
    yaw: H.startYaw, speed: 0, speedSm: 0, vel: new THREE.Vector3(),
    target: null, moving: false, lastDot: 1, weights: { idle: 1, walk: 0, run: 0 }
  };
  var WALK_NOMINAL = 1.55, RUN_NOMINAL = 4.4;

  var heroReady = (function () {
    return loadGLB(H.url).then(function (g) {
      var obj = g.scene;
      obj.scale.setScalar(H.scale);
      obj.traverse(function (o) {
        if (o.isMesh || o.isSkinnedMesh) {
          o.frustumCulled = false;
          if (o.material) {
            var ms = Array.isArray(o.material) ? o.material : [o.material];
            ms.forEach(function (m) {
              m.envMapIntensity = 0.9;
              if (m.map) tuneTex(m.map);
              if (renderer.shadowMap && renderer.shadowMap.enabled) o.castShadow = true;
            });
          }
        }
      });
      var rootG = new THREE.Group();
      rootG.add(obj);
      scene.add(rootG);
      hero.root = rootG; hero.model = obj;
      var mx = new THREE.AnimationMixer(obj);
      hero.mixer = mx;
      var map = {};
      g.animations.forEach(function (a) { map[a.name] = a; });
      ['Idle', 'Walk', 'Run'].forEach(function (n) {
        if (map[n]) { var act = mx.clipAction(map[n]); act.play(); act.enabled = true; act.setEffectiveWeight(n === 'Idle' ? 1 : 0); hero.actions[n.toLowerCase()] = act; }
      });
      hero.root.position.copy(hero.pos);
      hero.root.rotation.y = hero.yaw;
      return true;
    }).catch(function (e) { console.warn('[world] hero', e); return false; });
  })();

  /* contact shadow blob */
  var contactShadow = null, aoTex = null;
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

  /* move-target marker */
  var moveMarker = null;
  (function initMarker() {
    var m = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.36, 32), new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = C.world.terraceY + 0.03; m.renderOrder = 3;
    moveMarker = m; scene.add(m);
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

  var braziersRefs = [];
  function initVfx() {
    var V = C.vfx;
    if (vfxTex.glow) {
      createDriftField({ count: V.motes.count, box: V.motes.box, tex: 'glow', size: V.motes.size, opacity: V.motes.opacity, color: V.motes.color, additive: true, hdr: V.motes.hdr, twinkle: true, wind: [0.16, 0.05, 0.08], swirl: 0.5, freq: 0.7, maxPx: 70 });
      createDriftField({ count: V.sparkles.count, box: V.sparkles.box, tex: 'spark', size: V.sparkles.size, opacity: V.sparkles.opacity, color: V.sparkles.color, additive: true, hdr: V.sparkles.hdr, twinkle: true, wind: [0.10, 0.10, 0.04], swirl: 0.6, freq: 0.9, maxPx: 90 });
    }
    // brazier flames (Kenney flame_atlas 2 frames) + glow sprite
    if (vfxTex.flame) {
      C.props.forEach(function (def) {
        if (!def.flame) return;
        var fx = def.pos[0], fz = def.pos[2], fy = def.pos[1] + 0.92;
        createDriftField({ mode: 'vortex', count: 11, sources: [[fx, fz]], box: { x: [fx, fx], y: [fy, fy + 0.6], z: [fz, fz] }, tex: 'flame', atlas: [2, 5], size: 0.46, opacity: 0.82, color: 0xff9a3e, additive: true, hdr: 1.35, swirl: 0.15, spin: 1.1, rise: 1.5, maxPx: 120 });
        if (vfxTex.glow) {
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: vfxTex.glow, color: 0xffc47a, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
          sp.position.set(fx, fy + 0.28, fz); sp.scale.setScalar(1.7); sp.renderOrder = 4;
          scene.add(sp);
          braziersRefs.push(sp);
        }
      });
    }
  }

  /* =====================================================================
     COLLISION / BOUNDS / TERRAIN
     ===================================================================== */
  var W = C.world;
  var bri = W.bridge, gar = W.garden, terY = W.terraceY;

  function inMain(x, z) { return Math.abs(x) <= W.mainHalf && Math.abs(z) <= W.mainHalf; }
  function inBridge(x, z) { return x <= bri.x1 && x >= bri.x0 && Math.abs(z) <= bri.halfW; }
  function inGarden(x, z) { return x <= gar.x1 && x >= gar.x0 && Math.abs(z) <= gar.halfW; }
  function inWalkable(x, z) { return inMain(x, z) || inBridge(x, z) || inGarden(x, z); }

  function clampWalk(x, z) {
    if (inWalkable(x, z)) return [x, z];
    var cands = [
      [clamp(x, -W.mainHalf, W.mainHalf), clamp(z, -W.mainHalf, W.mainHalf)],
      [clamp(x, bri.x0, bri.x1), clamp(z, -bri.halfW, bri.halfW)],
      [clamp(x, gar.x0, gar.x1), clamp(z, -gar.halfW, gar.halfW)]
    ];
    var best = null, bd = 1e9;
    for (var i = 0; i < cands.length; i++) {
      var dx = cands[i][0] - x, dz = cands[i][1] - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = cands[i]; }
    }
    return best;
  }

  function terrainH(x, z) {
    if (x < bri.x1 && x > bri.x0) {
      var t = clamp((x - bri.xc) / bri.halfSpan, -1, 1);
      return terY + bri.hump * (1 - t * t);
    }
    return terY;
  }

  function heroHits(x, z, r) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (x > c.minx - r && x < c.maxx + r && z > c.minz - r && z < c.maxz + r) return c;
    }
    return null;
  }
  function pointInAnyCollider(x, z, r) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (x > c.minx - r && x < c.maxx + r && z > c.minz - r && z < c.maxz + r) return c;
    }
    return null;
  }

  /* =====================================================================
     INPUT
     ===================================================================== */
  var keys = { f: false, b: false, l: false, r: false, run: false };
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
    if (e.code === 'Escape') { closeDrawer(); return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].indexOf(e.code) >= 0) {
      setKey(e.code, true); hero.target = null;
      if (e.code.indexOf('Arrow') === 0) e.preventDefault();
    }
  });
  window.addEventListener('keyup', function (e) { setKey(e.code, false); });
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
    var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -terY);
    var pt = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, pt)) return null;
    return pt;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    pointer.down = true; pointer.id = ev.pointerId; pointer.sx = ev.clientX; pointer.sy = ev.clientY;
    pointer.x = ev.clientX; pointer.y = ev.clientY; pointer.t = performance.now(); pointer.drag = false;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  });
  canvas.addEventListener('pointermove', function (ev) {
    if (pointer.down) {
      var dx = ev.clientX - pointer.x, dy = ev.clientY - pointer.y;
      if (!pointer.drag && Math.abs(ev.clientX - pointer.sx) + Math.abs(ev.clientY - pointer.sy) > 5) pointer.drag = true;
      if (pointer.drag) {
        cam.yaw -= dx * 0.0052;
        cam.pitch = clamp(cam.pitch + dy * 0.0042, C.camera.minPitch, C.camera.maxPitch);
      }
      pointer.x = ev.clientX; pointer.y = ev.clientY;
    } else {
      var id = pickArtifact(ev);
      if (id !== pointer.hoverId) { pointer.hoverId = id; canvas.style.cursor = id ? 'pointer' : 'grab'; }
    }
  });
  function endPointer(ev) {
    if (!pointer.down) return;
    pointer.down = false;
    var moved = Math.abs(ev.clientX - pointer.sx) + Math.abs(ev.clientY - pointer.sy);
    var dt = performance.now() - pointer.t;
    if (!pointer.drag && moved <= 6 && dt < 650) handleClick(ev);
    pointer.drag = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', function () { pointer.down = false; pointer.drag = false; });
  canvas.addEventListener('wheel', function (ev) {
    ev.preventDefault();
    cam.dist = clamp(cam.dist + ev.deltaY * 0.0032, C.camera.minDist, C.camera.maxDist);
  }, { passive: false });

  function handleClick(ev) {
    var id = pickArtifact(ev);
    if (id) { openArtifact(id); return; }
    var pt = pickGround(ev);
    if (!pt) return;
    var cl = clampWalk(pt.x, pt.z);
    if (Math.abs(cl[0] - pt.x) + Math.abs(cl[1] - pt.z) > 2.2) return; // too far outside → ignore
    hero.target = { x: cl[0], z: cl[1] };
    moveMarker.position.set(cl[0], terrainH(cl[0], cl[1]) + 0.035, cl[1]);
  }

  /* =====================================================================
     HERO UPDATE — movement, facing gate, collision, speed-based animation
     ===================================================================== */
  var _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _dir = new THREE.Vector3();
  var stats = { lastDot: 1, minDotMoving: 1, dotSamples: 0, weightErrMax: 0, footErrMax: 0, blocked: 0, clamps: 0, penetration: 0, speedSamples: 0, maxSpeed: 0 };

  function updateHero(dt, kin) {
    kin = kin || keys;
    // camera-relative basis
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
    var targetSpeed = 0, dirX = 0, dirZ = 0;
    if (hasDir) {
      var dl = Math.sqrt(dx * dx + dz * dz); dirX = dx / dl; dirZ = dz / dl;
      var desiredYaw = Math.atan2(dirX, dirZ);
      var delta = wrapAngle(desiredYaw - hero.yaw);
      var maxTurn = H.turnRate * dt;
      hero.yaw = wrapAngle(hero.yaw + clamp(delta, -maxTurn, maxTurn));
      _fwd.set(Math.sin(hero.yaw), 0, Math.cos(hero.yaw));
      var gate = _fwd.x * dirX + _fwd.z * dirZ;
      if (gate >= H.faceGateDot) targetSpeed = useClick ? H.clickSpeed : (kin.run ? H.runSpeed : H.walkSpeed);
      else targetSpeed = 0;
    }
    // accelerate / decelerate
    var acc = targetSpeed > hero.speed ? 16 : 20;
    hero.speed += clamp(targetSpeed - hero.speed, -acc * dt, acc * dt);
    if (!hasDir && hero.speed < 0.02) hero.speed = 0;

    var ox = hero.pos.x, oz = hero.pos.z;
    var stepLen = hero.speed * dt;
    var nx = ox + dirX * stepLen, nz = oz + dirZ * stepLen;
    var radius = H.radius;
    if (hasDir && stepLen > 0) {
      if (heroHits(nx, oz, radius)) { nx = ox; stats.blocked++; }
      if (heroHits(nx, nz, radius)) { nz = oz; stats.blocked++; }
    }
    var cl = clampWalk(nx, nz);
    if (cl[0] !== nx || cl[1] !== nz) stats.clamps++;
    nx = cl[0]; nz = cl[1];
    hero.pos.x = nx; hero.pos.z = nz;
    hero.pos.y = terrainH(nx, nz);

    var mdx = nx - ox, mdz = nz - oz;
    var md = Math.sqrt(mdx * mdx + mdz * mdz);
    var realSpeed = dt > 0 ? md / dt : 0;
    // actual displacement direction dot facing — when sliding along a collider the body turns to the real slide direction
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
    wIdle /= sum; wWalk /= sum; wRun /= sum;
    hero.weights.idle = wIdle; hero.weights.walk = wWalk; hero.weights.run = wRun;
    stats.weightErrMax = Math.max(stats.weightErrMax, Math.abs((wIdle + wWalk + wRun) - 1));
    if (hero.actions.idle) {
      hero.actions.idle.setEffectiveWeight(wIdle); hero.actions.idle.timeScale = 1;
      hero.actions.walk.setEffectiveWeight(wWalk); hero.actions.walk.timeScale = clamp(sp / WALK_NOMINAL, 0.55, 1.8);
      hero.actions.run.setEffectiveWeight(wRun); hero.actions.run.timeScale = clamp(sp / RUN_NOMINAL, 0.6, 1.6);
    }
    // vertical: exact ground contact
    if (hero.root) { hero.root.position.set(hero.pos.x, hero.pos.y, hero.pos.z); hero.root.rotation.y = hero.yaw; }
    stats.footErrMax = Math.max(stats.footErrMax, Math.abs((hero.root ? hero.root.position.y : hero.pos.y) - terrainH(hero.pos.x, hero.pos.z)));
    if (contactShadow) { contactShadow.position.set(hero.pos.x, terrainH(hero.pos.x, hero.pos.z) + 0.02, hero.pos.z); }
  }

  /* =====================================================================
     CAMERA — orbit spring-arm with Raycaster pull-in
     ===================================================================== */
  var camAuditLast = { blocked: 0, want: 0, got: 0, minClear: 99 };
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
    // pull in immediately, ease out slowly
    if (maxD < cam.cur) cam.cur = maxD; else cam.cur += (maxD - cam.cur) * Math.min(1, dt * 3.2);
    var pos = focus.clone().addScaledVector(dir, cam.cur);
    var minY = terrainH(pos.x, pos.z) + C.camera.minClearance;
    var clampedY = false;
    if (pos.y < minY) { pos.y = minY; clampedY = true; }
    camera.position.copy(pos);
    camera.lookAt(focus.x, focus.y + 0.05, focus.z);
    camAuditLast = { blocked: blocked ? 1 : 0, want: want, got: cam.cur, minClear: pos.y - terrainH(pos.x, pos.z) };
    return camAuditLast;
  }

  /* =====================================================================
     UI — HUD, drawer, chips, loading
     ===================================================================== */
  var T = C.texts;
  var ui = { zone: null, found: null, drawer: null, veil: null, load: null, chips: null };
  var currentArtifact = null;

  function fmt(str, obj) { return String(str).replace(/\{(\w+)\}/g, function (m, k) { return obj && obj[k] !== undefined ? obj[k] : m; }); }

  function zoneName(x) {
    if (x <= gar.x1) return T.zoneGarden;
    if (x <= bri.x1) return T.zoneBridge;
    return T.zoneMain;
  }
  function updateZone() {
    if (!ui.zone) return;
    var z = zoneName(hero.pos.x);
    if (ui.zone.textContent !== z) ui.zone.textContent = z;
  }
  function updateFound() {
    if (!ui.found) return;
    var n = Object.keys(foundSet).length;
    ui.found.textContent = fmt(T.found, { n: n, total: C.artifacts.length });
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
    qs('.dr-no', ui.drawer).textContent = a.no + '　' + fmt(T.drawerFoundTag, {});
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
    qs('.dr-index', ui.drawer).textContent = fmt(T.drawerIndex, { i: idx + 1, n: C.artifacts.length });
    qs('.dr-prev', ui.drawer).textContent = T.drawerPrev;
    qs('.dr-next', ui.drawer).textContent = T.drawerNext;
    qs('.dr-close', ui.drawer).textContent = T.drawerClose;
    ui.drawer.style.setProperty('--accent', a.accent || '#d99a2b');
    ui.drawer.classList.add('open');
    ui.drawer.setAttribute('aria-hidden', 'false');
    if (ui.veil) ui.veil.classList.add('show');
    root.classList.add('drawer-open');
    updateFound(); refreshChips();
    if (a.collider && !a.decorative) { /* reserved */ }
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
      qs('.ld-main', ui.load).textContent = T.loading;
      qs('.ld-sub', ui.load).textContent = T.loadingSub;
    }
    var hint = qs('#hint');
    if (hint) hint.textContent = (window.matchMedia && window.matchMedia('(max-width:640px)').matches) ? T.hintMobile : T.hint;
    var foot = qs('#foot'); if (foot) foot.textContent = T.foot;
  }

  /* =====================================================================
     MAIN LOOP + RESIZE
     ===================================================================== */
  var clockLast = performance.now(), simTime = 0, started = false, paused = false;
  var beaconPulse = 0;

  function update(dt) {
    simTime += dt;
    updateHero(dt, null);
    for (var i = 0; i < mixers.length; i++) mixers[i].update(dt);
    var ca = updateCamera(dt);
    // VFX uniforms
    for (var j = 0; j < driftFields.length; j++) {
      var f = driftFields[j];
      f.mat.uniforms.uTime.value = simTime;
      renderer.getDrawingBufferSize(_tmpSize);
      f.mat.uniforms.uProjScale.value = _tmpSize.y * 0.5 / Math.tan((camera.fov || 42) * Math.PI / 360);
    }
    // brazier glow flicker
    for (var k = 0; k < braziersRefs.length; k++) {
      var s = braziersRefs[k];
      s.material.opacity = 0.34 + 0.10 * Math.sin(simTime * 9.0 + k * 1.7) + 0.05 * Math.sin(simTime * 23.0 + k);
    }
    // artifact beacons: gentle pulse; hover grows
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
    // move marker fade
    if (moveMarker) {
      var mo = moveMarker.material.opacity;
      var mt = hero.target ? 0.85 : 0;
      moveMarker.material.opacity = mo + (mt - mo) * Math.min(1, dt * 8);
      moveMarker.rotation.z += dt * 1.2;
      var ms = hero.target ? (1 + 0.08 * Math.sin(simTime * 6)) : 1;
      moveMarker.scale.setScalar(ms);
    }
    if (ui.zone && ((simTime * 10) | 0) % 3 === 0) updateZone();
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
     BOOT
     ===================================================================== */
  var boot = Promise.all([skyReady, sceneryReady, artifactsReady, heroReady, vfxReady]).then(function () {
    initVfx();
    for (var ak in artifactRefs) { if (artifactRefs[ak].beacon && vfxTex.glow) { artifactRefs[ak].beacon.material.map = vfxTex.glow; artifactRefs[ak].beacon.material.needsUpdate = true; } }
    bindUI();
    updateZone();
    // narrower screens: pull the orbit camera back a little
    if (window.innerWidth < 640) { cam.dist = 8.6; cam.cur = cam.dist; cam.pitch = 0.23; }
    // place camera & hero initial frame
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
    state: function () {
      return {
        pos: [hero.pos.x, hero.pos.y, hero.pos.z], yaw: hero.yaw, speed: hero.speedSm,
        weights: { idle: hero.weights.idle, walk: hero.weights.walk, run: hero.weights.run },
        cam: { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, cur: cam.cur, pos: camera.position.toArray() },
        colliders: colliders.length, artifacts: hitMeshes.length, found: Object.keys(foundSet).length,
        software: IS_SOFTWARE, skyReady: skyInfo.ready, sun: skyInfo.sun ? { el: skyInfo.sun.elevation, az: skyInfo.sun.azimuth } : null
      };
    },
    setHero: function (x, z, yaw) {
      var cw = clampWalk(x, z); x = cw[0]; z = cw[1];
      hero.pos.x = x; hero.pos.z = z; hero.pos.y = terrainH(x, z); hero.speed = 0; hero.speedSm = 0; hero.target = null;
      if (yaw !== undefined) hero.yaw = yaw;
      hero.root.position.set(hero.pos.x, hero.pos.y, hero.pos.z); hero.root.rotation.y = hero.yaw;
      updateCamera(0.016); renderFrame(); updateZone();
      return true;
    },
    setOrbit: function (yaw, pitch, dist) {
      if (yaw !== undefined) cam.yaw = yaw;
      if (pitch !== undefined) cam.pitch = clamp(pitch, C.camera.minPitch, C.camera.maxPitch);
      if (dist !== undefined) cam.dist = clamp(dist, C.camera.minDist, C.camera.maxDist);
      cam.cur = cam.dist;
      updateCamera(0.016); renderFrame();
      return true;
    },
    renderOnce: function () { updateCamera(0.016); renderFrame(); return true; },
    sim: function (kin, seconds, opts) {
      opts = opts || {};
      var dt = 1 / 60, n = Math.round(seconds / dt);
      stats.minDotMoving = 1; stats.lastDot = 1; stats.dotSamples = 0; stats.weightErrMax = 0; stats.footErrMax = 0; stats.blocked = 0; stats.clamps = 0; stats.maxSpeed = 0; stats.speedSamples = 0;
      var start = hero.pos.clone();
      var pen = 0, movingFrames = 0, idleFrames = 0, minIdleW = 1, dots = [], wsumErr = 0;
      for (var i = 0; i < n; i++) {
        updateHero(dt, kin);
        if (hero.moving) { movingFrames++; if (dots.length < 400) dots.push({ t: +(i * dt).toFixed(2), speed: +hero.speedSm.toFixed(2), dot: +hero.lastDot.toFixed(4), w: [hero.weights.idle, hero.weights.walk, hero.weights.run].map(function (v) { return +v.toFixed(3); }) }); }
        else { idleFrames++; minIdleW = Math.min(minIdleW, hero.weights.idle); }
        wsumErr = Math.max(wsumErr, Math.abs(hero.weights.idle + hero.weights.walk + hero.weights.run - 1));
        if (pointInAnyCollider(hero.pos.x, hero.pos.z, H.radius - 0.02)) pen++;
      }
      var end = hero.pos.clone();
      stats.penetration = pen;
      return {
        start: [+start.x.toFixed(2), +start.z.toFixed(2)], end: [+end.x.toFixed(2), +end.z.toFixed(2)],
        dist: +start.distanceTo(end).toFixed(2), movingFrames: movingFrames, idleFrames: idleFrames,
        minDot: +stats.minDotMoving.toFixed(4), dotSamples: stats.dotSamples, blocked: stats.blocked, clamps: stats.clamps,
        penetration: pen, weightSumErrMax: wsumErr, footErrMax: +stats.footErrMax.toFixed(5), maxSpeed: +stats.maxSpeed.toFixed(2),
        minIdleWeight: +minIdleW.toFixed(3), sample: dots.filter(function (_, k) { return k % Math.max(1, Math.floor(dots.length / 10)) === 0; }).slice(0, 10)
      };
    },
    collisionAudit: function () {
      // free-space grid × 8 push directions: after one collision-resolved step the hero must never end inside any collider (r = hero radius)
      var r = H.radius, tested = 0, pen = 0, blockedMoves = 0, slideMoves = 0, clamps = 0;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]];
      var step = 0.14;
      for (var x = -23.0; x <= 7.55; x += 0.5) for (var z = -7.55; z <= 7.55; z += 0.5) {
        if (!inWalkable(x, z)) continue;
        if (heroHits(x, z, r)) continue; // inside expanded collider → not a free start cell
        for (var d = 0; d < dirs.length; d++) {
          var nx = x + dirs[d][0] * step, nz = z + dirs[d][1] * step;
          var hx = heroHits(nx, z, r), hz = heroHits(nx, nz, r), slid = 0;
          if (hx) { nx = x; blockedMoves++; slid++; }
          if (hz) { nz = z; blockedMoves++; slid++; }
          if (slid === 1) slideMoves++;
          var cl = clampWalk(nx, nz); if (cl[0] !== nx || cl[1] !== nz) clamps++;
          nx = cl[0]; nz = cl[1]; tested++;
          if (heroHits(nx, nz, r - 0.001)) pen++;
        }
      }
      var labels = [];
      for (var i = 0; i < colliders.length; i++) if (labels.indexOf(colliders[i].label) < 0) labels.push(colliders[i].label);
      return { colliders: colliders.length, labels: labels, freeCellMoves: tested, movedBlocked: blockedMoves, slid: slideMoves, boundaryClamps: clamps, penetrationAfterResolve: pen };
    },
    cameraAudit: function () {
      var res = { samples: 0, blocked: 0, minClear: 99, maxPull: 0, minCur: 99 };
      var pts = [[0, 5.6], [0, 1.5], [-3.5, 2.5], [3.5, 4.5], [-6.4, 0], [-9.5, 0], [-13, 0], [-17.4, 0], [-21.4, 1.2]];
      var yaws = [0, 0.8, 1.57, 2.4, 3.14, 3.9, 4.7, 5.5];
      var save = { pos: hero.pos.clone(), yaw: hero.yaw, camYaw: cam.yaw, camPitch: cam.pitch, camDist: cam.dist };
      for (var i = 0; i < pts.length; i++) for (var j = 0; j < yaws.length; j++) {
        hero.pos.x = pts[i][0]; hero.pos.z = pts[i][1]; hero.pos.y = terrainH(hero.pos.x, hero.pos.z);
        cam.yaw = yaws[j]; cam.pitch = C.camera.pitch; cam.dist = C.camera.dist; cam.cur = cam.dist;
        // settle: run updateCamera twice so pull-in applies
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
      // inject a temporary camera proxy box between hero and camera to prove the spring-arm pulls in
      hero.pos.x = heroX; hero.pos.z = heroZ; hero.pos.y = terrainH(heroX, heroZ);
      cam.yaw = yaw; cam.pitch = C.camera.pitch; cam.dist = C.camera.dist; cam.cur = cam.dist;
      updateHero(0, { f: false, b: false, l: false, r: false, run: false });
      updateCamera(0.016);
      var before = { want: camAuditLast.want, got: +camAuditLast.got.toFixed(3), pos: camera.position.toArray().map(function (v) { return +v.toFixed(2); }) };
      var cp = Math.cos(cam.pitch);
      var dir = new THREE.Vector3(Math.sin(cam.yaw) * cp, 0, Math.cos(cam.yaw) * cp);
      var bx = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.2, 0.8), proxyMat);
      bx.position.set(heroX + dir.x * 2.4, terY + 1.5, heroZ + dir.z * 2.4);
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
    clickArtifactAt: function (id) {
      // screen-space verify: project the artifact hit sphere center to pixels
      var ref = artifactRefs[id]; if (!ref || !ref.hit) return null;
      var v = ref.hit.position.clone().project(camera);
      var r = canvas.getBoundingClientRect();
      return { x: (v.x * 0.5 + 0.5) * r.width + r.left, y: (-v.y * 0.5 + 0.5) * r.height + r.top, behind: v.z > 1 };
    },
    pause: function (v) { paused = !!v; },
    resume: function () { paused = false; },
    stepFrames: function (n, dt) { dt = dt || 1 / 60; for (var i = 0; i < n; i++) update(dt); renderFrame(); return true; }
  };

  bindUI();
  requestAnimationFrame(frame);
  boot.then(function () { return true; });
})();
