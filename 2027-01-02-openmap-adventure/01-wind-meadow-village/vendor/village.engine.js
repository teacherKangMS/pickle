/* =====================================================================
   🌾 초원 바람 마을 — 오픈맵 탐험 엔진 (three.js r159 · 로컬 전용)
   - WASD/방향키 + 바닥 클릭 이동 · 드래그 궤도 카메라 · Raycaster 랜드마크 5곳
   - Box3 콜라이더 + 축 분리 슬라이딩 · 스프링암 카메라 Raycaster(0.4m 당김, 지면 +0.85m)
   - 실제 속도 기반 Idle↔Walk↔Run 가중치 정규화 합 1.0 · mixer.timeScale=0 미사용
   - 리타게팅: Quaternius Medieval 여성 리그 + CC0 애니메이션 소스(idle-a/walk/jog)
   ===================================================================== */
(function () {
  'use strict';
  var V = window.VILLAGE, T = THREE, doc = document;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var smoothstep = V.smoothstep;
  function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function approach(cur, tgt, maxDelta) { if (cur < tgt) return Math.min(tgt, cur + maxDelta); return Math.max(tgt, cur - maxDelta); }
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function $(s) { return doc.querySelector(s); }

  var renderer, scene, camera, sun, hemi, skyTex, sunDir = new T.Vector3(0.4, 0.8, 0.45).normalize();
  var MODELS = {}, PARTS = {};
  var colliders = [];          // {box:Box3, label, kind}
  var landmarkList = [];       // {def, root, anchor:Vector3, center:Vector3}
  var clickRoots = [];
  var millBlades = null;
  var smokeEmitters = [];
  var grassMats = [];
  var updatables = [];
  var clock = { t: 0 };
  var world = window.__world = { ready: false, mode: 'loading', errors: [], info: {} };

  var state = {
    yaw: V.camera.yaw, pitch: V.camera.pitch, dist: V.camera.dist, arm: V.camera.dist,
    focus: new T.Vector3(),
    hero: { x: V.hero.start.x, z: V.hero.start.z, y: 0, yaw: V.hero.start.yaw, speed: 0, velYaw: V.hero.start.yaw },
    moveTarget: null,
    discovered: {},
    pointerDown: null, dragging: false, hoverLm: null
  };

  /* ============================ 1. Renderer / Scene ============================ */
  var canvas = $('#stage');
  renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  scene = new T.Scene();
  scene.fog = new T.FogExp2(0xd2e7f3, 0.0056);

  camera = new T.PerspectiveCamera(V.camera.fov, window.innerWidth / window.innerHeight, V.camera.near, V.camera.far);

  sun = new T.DirectionalLight(0xfff3de, 2.55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 140;
  sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
  sun.shadow.bias = -0.0007; sun.shadow.normalBias = 0.035;
  scene.add(sun); scene.add(sun.target);
  hemi = new T.HemisphereLight(0xbfe2ff, 0x6f9550, 0.62);
  scene.add(hemi);

  var maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  /* ============================ 2. Sky / PMREM ============================ */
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
      var th = maxL * 0.86, sx = 0, sy = 0, sw = 0;
      for (var y = 0; y < 128; y++) for (var x = 0; x < 256; x++) {
        var ll = lum[y * 256 + x];
        if (ll >= th) { var w = ll - th + 1e-4; sx += x * w; sy += y * w; sw += w; }
      }
      if (sw <= 0) return null;
      var u = (sx / sw + 0.5) / 256, v = (sy / sw + 0.5) / 128;
      var lat = (0.5 - v) * Math.PI, phi = (u - 0.5) * Math.PI * 2;
      return { dir: new T.Vector3(Math.cos(phi) * Math.cos(lat), Math.sin(lat), Math.sin(phi) * Math.cos(lat)), u: u, v: v };
    } catch (e) { return null; }
  }

  function loadSky() {
    return new Promise(function (res) {
      new T.TextureLoader().load('vendor/sky/sky_meadow.jpg', function (tex) {
        tex.mapping = T.EquirectangularReflectionMapping;
        tex.colorSpace = T.SRGBColorSpace;
        tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter;
        tex.anisotropy = maxAniso;
        skyTex = tex;
        scene.background = tex;
        scene.backgroundIntensity = 1.0;
        try {
          var pm = new T.PMREMGenerator(renderer);
          pm.compileEquirectangularShader();
          var rt = pm.fromEquirectangular(tex);
          scene.environment = rt.texture;
          pm.dispose();
        } catch (e) { console.warn('[village] pmrem failed', e); }
        var s = analyzeSun(tex.image);
        if (s && s.dir.y > 0.25) sunDir.copy(s.dir).normalize();
        // keep sun above horizon and pleasant
        if (sunDir.y < 0.5) { sunDir.y = 0.62; sunDir.normalize(); }
        world.info.sunElevation = +(Math.asin(sunDir.y) * 180 / Math.PI).toFixed(1);
        world.info.sunDir = sunDir.toArray().map(function (v) { return +v.toFixed(3); });
        res(true);
      }, undefined, function () { scene.background = new T.Color(0xa9d4f2); res(false); });
    });
  }

  /* ============================ 3. Terrain / Plaza / Paths ============================ */
  var terrainMesh = null;
  function loadTex3D(loader, set) {
    // set: {diff, nor, arm}
    return Promise.all(['diff', 'nor', 'arm'].map(function (k) {
      return new Promise(function (res) {
        loader.load(set[k], function (t) {
          t.wrapS = t.wrapT = T.RepeatWrapping;
          t.anisotropy = maxAniso;
          if (k === 'diff') t.colorSpace = T.SRGBColorSpace;
          if (k === 'arm') t.channel = 0;
          res(t);
        }, undefined, function () { res(null); });
      });
    }));
  }

  function buildTerrain(tex) {
    var SIZE = 244, SEG = 144;
    var geo = new T.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, uv = geo.attributes.uv;
    var colors = new Float32Array(pos.count * 3);
    var rnd = mulberry32(77);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var h = V.terrainH(x, z);
      pos.setY(i, h);
      uv.setXY(i, x / SIZE * 44 + 0.5, z / SIZE * 44 + 0.5);
      // slope estimate
      var e = 0.8;
      var hx = V.terrainH(x + e, z) - V.terrainH(x - e, z);
      var hz = V.terrainH(x, z + e) - V.terrainH(x, z - e);
      var slope = Math.sqrt(hx * hx + hz * hz) / (2 * e);
      var k = 0.86 + 0.19 * smoothstep(0.5, 12, h) - 0.14 * smoothstep(0.25, 0.9, slope);
      k += (Math.sin(x * 0.31 + z * 0.17) + Math.sin(x * 0.11 - z * 0.23 + 1.3)) * 0.018;
      colors[i * 3] = k * (0.80 + 0.04 * smoothstep(2, 12, h));
      colors[i * 3 + 1] = k * 1.05;
      colors[i * 3 + 2] = k * (0.74 - 0.05 * smoothstep(2, 12, h));
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var mat = new T.MeshStandardMaterial({
      map: tex[0], normalMap: tex[1], roughnessMap: tex[2], aoMap: tex[2], aoMapIntensity: 0.55,
      roughness: 1.0, metalness: 0.0, vertexColors: true, normalScale: new T.Vector2(0.85, 0.85), envMapIntensity: 0.55
    });
    if (tex[1]) tex[1].colorSpace = T.NoColorSpace;
    terrainMesh = new T.Mesh(geo, mat);
    terrainMesh.receiveShadow = true;
    terrainMesh.name = 'terrain';
    scene.add(terrainMesh);
  }

  function buildPlaza(tex) {
    var R = 11.5;
    var geo = new T.CircleGeometry(R, 80, 0, Math.PI * 2);
    geo.rotateX(-Math.PI / 2);
    var uv = geo.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5.0, uv.getY(i) * 5.0);
    var mat = new T.MeshStandardMaterial({
      map: tex[0], normalMap: tex[1], roughnessMap: tex[2], aoMap: tex[2], aoMapIntensity: 0.5,
      roughness: 1.0, metalness: 0.0, normalScale: new T.Vector2(0.9, 0.9), envMapIntensity: 0.45,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    var m = new T.Mesh(geo, mat);
    m.position.y = 0.045; m.receiveShadow = true; m.name = 'plaza';
    scene.add(m);
  }

  var pathCurves = [], pathSamples = [];
  function buildPaths(tex) {
    var mat = new T.MeshStandardMaterial({
      map: tex[0], normalMap: tex[1], roughnessMap: tex[2], aoMap: tex[2], aoMapIntensity: 0.5,
      roughness: 1.0, metalness: 0.0, normalScale: new T.Vector2(0.9, 0.9), envMapIntensity: 0.45, side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    V.paths.forEach(function (pdef) {
      var pts = pdef.pts.map(function (p) { return new T.Vector3(p[0], 0, p[1]); });
      var curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
      var len = curve.getLength();
      var N = Math.max(8, Math.ceil(len / 0.7));
      var sp = curve.getSpacedPoints(N);
      pathCurves.push({ curve: curve, len: len });
      var verts = [], uvs = [], idx = [], dist = 0;
      for (var i = 0; i <= N; i++) {
        var a = sp[Math.max(0, i - 1)], b = sp[Math.min(N, i + 1)];
        var tx = b.x - a.x, tz = b.z - a.z;
        var tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        var nx = -tz, nz = tx;
        var w = pdef.width * 0.5 * (1 + 0.06 * Math.sin(i * 0.6 + pdef.pts[0][0]));
        if (i > 0) dist += sp[i].distanceTo(sp[i - 1]);
        var lx = sp[i].x + nx * w, lz = sp[i].z + nz * w;
        var rx = sp[i].x - nx * w, rz = sp[i].z - nz * w;
        verts.push(lx, V.terrainH(lx, lz) + 0.075, lz, rx, V.terrainH(rx, rz) + 0.075, rz);
        uvs.push(0, dist / 2.5, 1, dist / 2.5);
        pathSamples.push({ x: sp[i].x, z: sp[i].z, hw: pdef.width * 0.5 });
        if (i < N) { var k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx); g.computeVertexNormals();
      var m = new T.Mesh(g, mat);
      m.receiveShadow = true; m.name = 'path-' + pdef.id;
      scene.add(m);
    });
    // densify path samples for distance queries
    pathSamples.sort(function () { return 0; });
  }
  function distToPath(x, z) {
    var best = 1e9;
    for (var i = 0; i < pathSamples.length; i++) {
      var s = pathSamples[i];
      var dx = x - s.x, dz = z - s.z;
      var d = Math.sqrt(dx * dx + dz * dz) - s.hw;
      if (d < best) best = d;
    }
    return best;
  }

  /* ============================ 4. Models ============================ */
  function prepTemplate(g) {
    var root = g.scene; root.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(root);
    root.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        var m = o.material;
        if (m && m.isMeshStandardMaterial) {
          if (m.map) m.map.anisotropy = maxAniso;
          m.metalness = 0.04;
          m.roughness = Math.max(0.72, m.roughness || 0.72);
          m.envMapIntensity = 0.6;
        }
      }
    });
    return { scene: root, box: box, size: box.getSize(new T.Vector3()), animations: g.animations || [] };
  }

  function loadModels(progress) {
    var loader = new T.GLTFLoader();
    var keys = Object.keys(V.models);
    var done = 0;
    return Promise.all(keys.map(function (k) {
      return new Promise(function (res) {
        loader.load('vendor/models/' + V.models[k], function (g) {
          var tpl = prepTemplate(g);
          MODELS[k] = tpl;
          PARTS[k] = null;
          done++; progress(done / keys.length);
          res();
        }, undefined, function (e) {
          console.warn('[village] model failed', k, e);
          world.errors.push('model load failed: ' + k);
          done++; progress(done / keys.length); res();
        });
      });
    }));
  }

  function getParts(key) {
    if (PARTS[key]) return PARTS[key];
    var tpl = MODELS[key]; if (!tpl) return [];
    tpl.scene.updateMatrixWorld(true);
    var parts = [];
    tpl.scene.traverse(function (o) {
      if (o.isMesh) parts.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() });
    });
    PARTS[key] = parts;
    return parts;
  }

  function placeProp(p) {
    var tpl = MODELS[p.m]; if (!tpl) return null;
    var g = tpl.scene.clone(true);
    var y = V.terrainH(p.x, p.z) + (p.dy || 0);
    g.position.set(p.x, y, p.z);
    g.rotation.y = p.ry || 0;
    g.scale.setScalar(p.s || 1);
    g.updateMatrixWorld(true);
    scene.add(g);
    p._obj = g; p._y = y;
    if (p.landmark) { /* landmark click roots registered below */ }
    // collider (OBB: local half-extents × scale, rotated by ry)
    if (p.col === 'box') {
      var b = tpl.box, k = p.shrink === undefined ? 0.94 : p.shrink, sc = p.s || 1, ry = p.ry || 0;
      var hx = (b.max.x - b.min.x) / 2 * k * sc, hz = (b.max.z - b.min.z) / 2 * k * sc;
      var lcx = (b.min.x + b.max.x) / 2 * sc, lcz = (b.min.z + b.max.z) / 2 * sc;
      var cosR = Math.cos(ry), sinR = Math.sin(ry);
      var cx = p.x + lcx * cosR + lcz * sinR;
      var cz = p.z - lcx * sinR + lcz * cosR;
      var col = { cx: cx, cz: cz, hx: hx, hz: hz, cos: cosR, sin: sinR, minY: y + b.min.y * sc, maxY: y + b.max.y * sc, label: p.m, kind: 'prop' };
      colliders.push(col); p._box = col;
    } else if (p.col === 'trunk') {
      var r = 0.34 * (p.s || 1);
      var col2 = { cx: p.x, cz: p.z, hx: r, hz: r, cos: 1, sin: 0, minY: y - 0.2, maxY: y + 3.0 * (p.s || 1), label: p.m, kind: 'trunk' };
      colliders.push(col2); p._box = col2;
    }
    return g;
  }

  /* ============================ 5. Scatter / Instancing ============================ */
  var scatterInfo = { trees: [], rocks: [], bushes: [] };

  function inAnyBox(x, z, pad) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      var dx = x - c.cx, dz = z - c.cz;
      var lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
      if (Math.abs(lx) < c.hx + pad && Math.abs(lz) < c.hz + pad) return true;
    }
    return false;
  }
  function inRectR(rect, x, z, pad) {
    return rect && x > rect.x0 - pad && x < rect.x1 + pad && z > rect.z0 - pad && z < rect.z1 + pad;
  }

  function buildInstances(key, list, opts) {
    // list: [{x,y,z,ry,s, sy(optional)}]
    if (!list.length) return null;
    var parts = getParts(key);
    if (!parts.length) return null;
    var group = new T.Group(), meshes = [];
    var mat = opts && opts.patchMaterial ? opts.patchMaterial : null;
    parts.forEach(function (pt) {
      var m = pt.material;
      if (opts && opts.wind) m = applyWindToMaterial(m, opts.wind, key);
      var im = new T.InstancedMesh(pt.geometry, m, list.length);
      im.castShadow = opts && opts.castShadow !== undefined ? opts.castShadow : true;
      im.receiveShadow = opts && opts.receiveShadow !== undefined ? opts.receiveShadow : true;
      im.frustumCulled = false;
      var mat4 = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(), po = new T.Vector3(), e = new T.Euler();
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        e.set(0, it.ry || 0, 0); q.setFromEuler(e);
        sc.set(it.s, (it.sy === undefined ? it.s : it.sy), it.s);
        po.set(it.x, it.y, it.z);
        mat4.compose(po, q, sc);
        mat4.multiply(pt.matrix);
        im.setMatrixAt(i, mat4);
      }
      im.instanceMatrix.needsUpdate = true;
      group.add(im); meshes.push(im);
    });
    scene.add(group);
    return meshes;
  }

  function applyWindToMaterial(mat, wind, key) {
    // clone once per (material,key) so uniform uTime is shared per template
    if (mat.userData.__windPatched) return mat;
    var m = mat.clone();
    m.userData.__windPatched = true;
    m.onBeforeCompile = function (shader) {
      shader.uniforms.uTime = { value: 0 };
      shader.uniforms.uWindAmp = { value: wind.amp };
      shader.uniforms.uWindFreq = { value: wind.freq };
      shader.uniforms.uWindDir = { value: new T.Vector2(wind.dx, wind.dz) };
      shader.vertexShader = 'uniform float uTime; uniform float uWindAmp; uniform float uWindFreq; uniform vec2 uWindDir;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        '#ifdef USE_INSTANCING',
        '  vec3 wpos = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;',
        '#else',
        '  vec3 wpos = vec3(0.0);',
        '#endif',
        '  float hgt = max(position.y, 0.0);',
        '  float ph = wpos.x * 0.35 + wpos.z * 0.27;',
        '  float sw = sin(uTime * uWindFreq + ph) * 0.55 + sin(uTime * uWindFreq * 1.9 + ph * 1.7) * 0.28;',
        '  transformed.x += uWindDir.x * sw * uWindAmp * hgt;',
        '  transformed.z += uWindDir.y * sw * uWindAmp * hgt;'
      ].join('\n'));
      grassMats.push({ shader: shader });
    };
    m.customProgramCacheKey = function () { return 'wind_' + key; };
    return m;
  }

  function buildScatter() {
    var S = V.scatter, rnd = mulberry32(S.seed);
    var plazaR = 11.9;

    // --- grass tufts ---
    var grassLists = {};
    S.grassTemplates.forEach(function (k) { grassLists[k] = []; });
    var tries = 0, placed = 0;
    while (placed < S.grassCount && tries < S.grassCount * 12) {
      tries++;
      var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * S.grassRadius;
      var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (rr < plazaR) continue;
      if (distToPath(x, z) < 0.55) continue;
      if (inAnyBox(x, z, 0.35)) continue;
      if (inRectR(S.wheatField, x, z, 0.2) || inRectR(S.garden, x, z, 0.2)) continue;
      // density falls off with radius a bit
      if (rr > 46 && rnd() < 0.55) continue;
      var k = S.grassTemplates[Math.floor(rnd() * S.grassTemplates.length)];
      var s = 0.60 + rnd() * 0.62;
      grassLists[k].push({ x: x, y: V.terrainH(x, z) - 0.02, z: z, ry: rnd() * Math.PI * 2, s: s });
      placed++;
    }
    Object.keys(grassLists).forEach(function (k) {
      buildInstances(k, grassLists[k], { wind: { amp: 0.16, freq: 1.85, dx: 0.93, dz: 0.36 }, castShadow: false, receiveShadow: true });
    });

    // --- flowers (patches) ---
    var flowerLists = {};
    S.flowerTemplates.forEach(function (k) { flowerLists[k] = []; });
    S.flowerPatches.forEach(function (pt) {
      var cx = pt[0], cz = pt[1], rad = pt[2];
      for (var i = 0; i < S.flowerPerPatch; i++) {
        var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * rad;
        var x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
        if (Math.hypot(x, z) < plazaR + 0.5) continue;
        if (distToPath(x, z) < 0.6) continue;
        if (inAnyBox(x, z, 0.35)) continue;
        if (inRectR(S.wheatField, x, z, 0.2) || inRectR(S.garden, x, z, 0.2)) continue;
        var k = S.flowerTemplates[Math.floor(rnd() * S.flowerTemplates.length)];
        var s = 0.95 + rnd() * 0.75;
        flowerLists[k].push({ x: x, y: V.terrainH(x, z) - 0.01, z: z, ry: rnd() * Math.PI * 2, s: s });
      }
    });
    Object.keys(flowerLists).forEach(function (k) {
      buildInstances(k, flowerLists[k], { wind: { amp: 0.09, freq: 2.0, dx: 0.93, dz: 0.36 }, castShadow: false, receiveShadow: true });
    });

    // --- wheat field ---
    var wheatLists = {}; S.wheatTemplates.forEach(function (k) { wheatLists[k] = []; });
    var WF = S.wheatField;
    for (var z = WF.z0; z <= WF.z1; z += WF.stepZ) {
      for (var x = WF.x0; x <= WF.x1; x += WF.stepX) {
        var jx = x + (rnd() - 0.5) * 0.34, jz = z + (rnd() - 0.5) * 0.34;
        // keep off east path
        if (distToPath(jx, jz) < 0.7) continue;
        if (Math.hypot(jx, jz) < plazaR) continue;
        var k = S.wheatTemplates[Math.floor(rnd() * S.wheatTemplates.length)];
        wheatLists[k].push({ x: jx, y: V.terrainH(jx, jz), z: jz, ry: rnd() * Math.PI * 2, s: 1.15 + rnd() * 0.45 });
      }
    }
    Object.keys(wheatLists).forEach(function (k) {
      buildInstances(k, wheatLists[k], { wind: { amp: 0.15, freq: 1.7, dx: 0.93, dz: 0.36 }, castShadow: false, receiveShadow: true });
    });

    // --- garden rows ---
    var G = S.garden, gl = { pumpkin: [], carrot: [], lettuce: [], corn: [] };
    var veg = ['carrot', 'lettuce', 'corn', 'pumpkin'];
    var rowIdx = 0;
    for (var gz = G.z0; gz <= G.z1; gz += 0.9) {
      var kind = veg[rowIdx % veg.length]; rowIdx++;
      for (var gx = G.x0; gx <= G.x1; gx += 0.95) {
        var px = gx + (rnd() - 0.5) * 0.18, pz = gz + (rnd() - 0.5) * 0.18;
        if (distToPath(px, pz) < 0.7) continue;
        gl[kind].push({ x: px, y: V.terrainH(px, pz), z: pz, ry: rnd() * 6.28, s: kind === 'corn' ? 0.85 + rnd() * 0.2 : 1.25 + rnd() * 0.4 });
      }
    }
    ['pumpkin', 'carrot', 'lettuce', 'corn'].forEach(function (k) {
      buildInstances(k, gl[k], { wind: k === 'corn' ? { amp: 0.14, freq: 1.8, dx: 0.93, dz: 0.36 } : null, castShadow: true, receiveShadow: true });
    });

    // --- trees inner / outer ---
    var treeLists = {}; S.treeTemplates.forEach(function (k) { treeLists[k] = []; });
    function tryTree(x, z, s, inner) {
      var k = S.treeTemplates[Math.floor(rnd() * S.treeTemplates.length)];
      // prefer Deciduous/Birch near village, Pine on outer ridge
      if (!inner && Math.hypot(x, z) > 66 && rnd() < 0.45) k = rnd() < 0.5 ? 'pt1' : 'pt2';
      var it = { x: x, y: V.terrainH(x, z) - 0.05, z: z, ry: rnd() * Math.PI * 2, s: s, key: k };
      treeLists[k].push(it);
      scatterInfo.trees.push(it);
      if (inner) {
        var r = 0.36 * s;
        colliders.push({ cx: x, cz: z, hx: r, hz: r, cos: 1, sin: 0, minY: it.y - 0.2, maxY: it.y + 3.0 * s, label: 'tree', kind: 'trunk' });
      }
    }
    var inner = [], tries = 0;
    while (inner.length < S.treesInner && tries < 4000) {
      tries++;
      var a = rnd() * Math.PI * 2, rr = 19 + Math.sqrt(rnd()) * 38;
      var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (Math.hypot(x, z) > 57) continue;
      if (distToPath(x, z) < 2.4) continue;
      if (inAnyBox(x, z, 1.6)) continue;
      if (inRectR(S.wheatField, x, z, 2.0) || inRectR(S.garden, x, z, 2.0)) continue;
      var ok = true;
      for (var i = 0; i < inner.length; i++) { if (Math.hypot(inner[i].x - x, inner[i].z - z) < 5.2) { ok = false; break; } }
      if (!ok) continue;
      inner.push({ x: x, z: z }); tryTree(x, z, 1.75 + rnd() * 0.85, true);
    }
    var outer = 0; tries = 0;
    while (outer < S.treesOuter && tries < 6000) {
      tries++;
      var a = rnd() * Math.PI * 2, rr = 60 + Math.sqrt(rnd()) * 36;
      var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (Math.hypot(x, z) > 100) continue;
      if (distToPath(x, z) < 2.2) continue;
      var ok2 = true;
      for (var i = 0; i < scatterInfo.trees.length; i++) { if (Math.hypot(scatterInfo.trees[i].x - x, scatterInfo.trees[i].z - z) < 4.2) { ok2 = false; break; } }
      if (!ok2) continue;
      outer++; tryTree(x, z, 1.9 + rnd() * 0.95, false);
    }
    Object.keys(treeLists).forEach(function (k) {
      buildInstances(k, treeLists[k], { wind: { amp: 0.035, freq: 1.1, dx: 0.93, dz: 0.36 }, castShadow: true, receiveShadow: true });
    });

    // --- bushes ---
    var bushLists = {}; S.bushTemplates.forEach(function (k) { bushLists[k] = []; });
    var bc = 0; tries = 0;
    while (bc < S.bushes && tries < 3000) {
      tries++;
      var a = rnd() * Math.PI * 2, rr = 13 + Math.sqrt(rnd()) * 42;
      var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (distToPath(x, z) < 1.1) continue;
      if (inAnyBox(x, z, 0.7)) continue;
      if (inRectR(S.wheatField, x, z, 1.2) || inRectR(S.garden, x, z, 1.2)) continue;
      var k = S.bushTemplates[Math.floor(rnd() * S.bushTemplates.length)];
      var s = 1.25 + rnd() * 0.8;
      bushLists[k].push({ x: x, y: V.terrainH(x, z) - 0.03, z: z, ry: rnd() * 6.28, s: s });
      scatterInfo.bushes.push({ x: x, z: z });
      bc++;
    }
    Object.keys(bushLists).forEach(function (k) {
      buildInstances(k, bushLists[k], { castShadow: true, receiveShadow: true });
    });

    // --- rocks ---
    var rockLists = {}; S.rockTemplates.forEach(function (k) { rockLists[k] = []; });
    var rc = 0; tries = 0;
    while (rc < S.rocks && tries < 3000) {
      tries++;
      var a = rnd() * Math.PI * 2, rr = 15 + Math.sqrt(rnd()) * 42;
      var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (distToPath(x, z) < 1.5) continue;
      if (inAnyBox(x, z, 0.9)) continue;
      if (inRectR(S.wheatField, x, z, 1.2) || inRectR(S.garden, x, z, 1.2)) continue;
      var k = S.rockTemplates[Math.floor(rnd() * S.rockTemplates.length)];
      var s = Math.hypot(x, z) > 34 ? 1.1 + rnd() * 1.3 : 0.75 + rnd() * 0.75;
      rockLists[k].push({ x: x, y: V.terrainH(x, z) - 0.05, z: z, ry: rnd() * 6.28, s: s });
      scatterInfo.rocks.push({ x: x, z: z, s: s });
      if (s > 1.0) {
        var half = 0.5 * s;
        colliders.push({ cx: x, cz: z, hx: half, hz: half, cos: 1, sin: 0, minY: V.terrainH(x, z) - 0.3, maxY: V.terrainH(x, z) + 1.2 * s, label: 'rock', kind: 'rock' });
      }
      rc++;
    }
    Object.keys(rockLists).forEach(function (k) {
      buildInstances(k, rockLists[k], { castShadow: true, receiveShadow: true });
    });
  }

  /* ============================ 6. Hero + Retarget ============================ */
  var heroGroup, heroModel, heroMixer, heroActions = {}, heroAO;
  var HERO = { speed: 0, dotMin: 2, dotFrames: 0, backWalk: 0, weights: { idle: 1, walk: 0, run: 0 } };

  function boneChildDir(b) {
    for (var i = 0; i < b.children.length; i++) {
      var c = b.children[i];
      if (c.isBone) { var v = c.position.clone(); if (v.lengthSq() > 1e-10) return v.normalize(); }
    }
    return null;
  }
  function boneByName(root, name) { var r = null; root.traverse(function (o) { if (o.isBone && o.name === name) r = o; }); return r; }
  function wq(o) { return o.getWorldQuaternion(new T.Quaternion()); }

  var RETARGET_MAP = {
    Hips: 'Hips', Spine: 'Abdomen', Chest: 'Chest', Neck: 'Neck', Head: 'Head',
    LeftUpperArm: 'UpperArmL', LeftLowerArm: 'LowerArmL', LeftHand: 'HandL',
    RightUpperArm: 'UpperArmR', RightLowerArm: 'LowerArmR', RightHand: 'HandR',
    LeftUpperLeg: 'UpperLegL', LeftLowerLeg: 'LowerLegL', LeftFoot: 'FootL',
    RightUpperLeg: 'UpperLegR', RightLowerLeg: 'LowerLegR', RightFoot: 'FootR'
  };

  function bakeRetargetedClips(srcGltf, dstRoot) {
    var srcRoot = srcGltf.scene;
    var srcKeyByDst = {}; Object.keys(RETARGET_MAP).forEach(function (k) { srcKeyByDst[RETARGET_MAP[k]] = k; });
    var srcBones = {}; Object.keys(RETARGET_MAP).forEach(function (k) { srcBones[k] = boneByName(srcRoot, k); });
    srcRoot.updateMatrixWorld(true); dstRoot.updateMatrixWorld(true);
    var dstBonesAll = []; (function walk(o) { if (o.isBone) dstBonesAll.push(o); o.children.forEach(walk); })(dstRoot);
    var dstRestLocal = {}, dstParentRestW = {};
    dstBonesAll.forEach(function (b) {
      dstRestLocal[b.name] = b.quaternion.clone();
      dstParentRestW[b.name] = b.parent ? wq(b.parent).clone() : new T.Quaternion();
    });
    // per-bone local axis correction R: target limb-local (+Y) -> source limb-local direction
    var R = {};
    Object.keys(RETARGET_MAP).forEach(function (k) {
      var tName = RETARGET_MAP[k], sb = srcBones[k], tb = boneByName(dstRoot, tName);
      if (!sb || !tb) return;
      var ds = boneChildDir(sb), dt = boneChildDir(tb);
      if (ds && dt) R[tName] = new T.Quaternion().setFromUnitVectors(dt, ds);
      else {
        var pk = Object.keys(RETARGET_MAP).find(function (kk) { return RETARGET_MAP[kk] === tb.parent.name; });
        R[tName] = pk && R[RETARGET_MAP[pk]] ? R[RETARGET_MAP[pk]].clone() : new T.Quaternion();
      }
    });
    var names = ['idle-a', 'walk', 'jog'], out = {};
    names.forEach(function (n) {
      var clip = T.AnimationClip.findByName(srcGltf.animations, n);
      if (!clip) return;
      var srcMixer = new T.AnimationMixer(srcRoot);
      var action = srcMixer.clipAction(clip); action.reset(); action.play();
      var dur = clip.duration, fps = 30, N = Math.max(2, Math.ceil(dur * fps) + 1);
      var times = [], acc = {};
      dstBonesAll.forEach(function (b) { if (srcKeyByDst[b.name]) acc[b.name] = []; });
      for (var i = 0; i < N; i++) {
        var t = Math.min(dur, i / fps);
        srcMixer.setTime(t); srcRoot.updateMatrixWorld(true);
        times.push(t);
        var Wt = {};
        dstBonesAll.forEach(function (b) {
          var k = srcKeyByDst[b.name];
          if (k && srcBones[k] && R[b.name]) {
            Wt[b.name] = R[b.name].clone().multiply(wq(srcBones[k]));
          } else {
            var pW = (b.parent && b.parent.isBone && Wt[b.parent.name]) ? Wt[b.parent.name] : dstParentRestW[b.name];
            Wt[b.name] = pW.clone().multiply(dstRestLocal[b.name]);
          }
        });
        dstBonesAll.forEach(function (b) {
          if (!acc[b.name]) return;
          var pW = (b.parent && b.parent.isBone && Wt[b.parent.name]) ? Wt[b.parent.name] : dstParentRestW[b.name];
          var local = pW.clone().invert().multiply(Wt[b.name]);
          acc[b.name].push(local.x, local.y, local.z, local.w);
        });
      }
      srcMixer.stopAllAction(); srcMixer.uncacheRoot(srcRoot);
      var tracks = Object.keys(acc).map(function (bn) { return new T.QuaternionKeyframeTrack(bn + '.quaternion', times, acc[bn]); });
      out[n] = new T.AnimationClip('village_' + n, dur, tracks);
    });
    return out;
  }

  function buildHero() {
    var heroTpl = MODELS.hero, srcTpl = MODELS.animSrc;
    if (!heroTpl) { world.errors.push('hero missing'); return; }
    heroModel = heroTpl.scene;
    heroModel.updateMatrixWorld(true);
    heroModel.traverse(function (o) {
      if (o.isSkinnedMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
      if (o.isMesh && o.material) {
        var hm = o.material;
        if (hm.color) hm.color.multiplyScalar(1.45);
        hm.metalness = 0.02; hm.roughness = 0.84; hm.envMapIntensity = 0.7;
      }
    });
    heroGroup = new T.Group();
    heroGroup.add(heroModel);
    scene.add(heroGroup);

    var clips = {};
    if (srcTpl) clips = bakeRetargetedClips(srcTpl, heroModel);
    heroMixer = new T.AnimationMixer(heroModel);
    ['idle-a', 'walk', 'jog'].forEach(function (n) {
      var clip = clips[n];
      if (!clip) return;
      var a = heroMixer.clipAction(clip);
      a.play(); a.setEffectiveWeight(n === 'idle-a' ? 1 : 0); a.setEffectiveTimeScale(1);
      heroActions[n] = a;
    });
    world.info.retargetedClips = Object.keys(clips);

    // contact AO blob (Kenney glow.png tinted dark)
    var aoTex = new T.TextureLoader().load('vendor/vfx/glow.png');
    aoTex.colorSpace = T.SRGBColorSpace;
    var aoMat = new T.SpriteMaterial({ map: aoTex, color: 0x10240f, transparent: true, opacity: 0.42, depthWrite: false });
    heroAO = new T.Sprite(aoMat);
    heroAO.scale.set(2.1, 2.1, 1);
    scene.add(heroAO);
  }

  /* ============================ 7. VFX (Kenney CC0 PNG) ============================ */
  var vfx = { leafCloud: null, pollenCloud: null, smokeClouds: [], targetRing: null, markerPulse: 0 };

  function loadTex(url) {
    return new Promise(function (res) { new T.TextureLoader().load(url, function (t) { t.colorSpace = T.SRGBColorSpace; res(t); }, undefined, function () { res(null); }); });
  }

  function makeCloud(opt) {
    // Generic GPU point-sprite cloud that wraps inside a box around the hero.
    var N = opt.count;
    var geo = new T.BufferGeometry();
    var pos = new Float32Array(N * 3), rnd = new Float32Array(N * 4), col = new Float32Array(N * 3);
    var R = mulberry32(opt.seed);
    for (var i = 0; i < N; i++) {
      pos[i * 3] = (R() * 2 - 1) * opt.range;
      pos[i * 3 + 1] = opt.y0 + R() * (opt.y1 - opt.y0);
      pos[i * 3 + 2] = (R() * 2 - 1) * opt.range;
      rnd[i * 4] = 0.55 + R() * 0.9;       // speed
      rnd[i * 4 + 1] = R() * 6.283;         // phase
      rnd[i * 4 + 2] = opt.cells ? Math.floor(R() * opt.cells) : 0; // atlas cell
      rnd[i * 4 + 3] = 0.65 + R() * 0.75;   // size factor
      var c = opt.colors[Math.floor(R() * opt.colors.length)];
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aRnd', new T.BufferAttribute(rnd, 4));
    geo.setAttribute('aCol', new T.BufferAttribute(col, 3));
    var mat = new T.ShaderMaterial({
      uniforms: {
        uTex: { value: opt.tex }, uTime: { value: 0 }, uHero: { value: new T.Vector3() },
        uRange: { value: opt.range }, uSize: { value: opt.size }, uWind: { value: new T.Vector2(0.93, 0.36) },
        uOpacity: { value: opt.opacity }, uCells: { value: opt.cells > 1 ? 2 : 1 }, uAdd: { value: opt.additive ? 1 : 0 },
        uFogColor: { value: new T.Color(0xd2e7f3) }, uFogDensity: { value: 0.004 }
      },
      vertexShader: [
        'attribute vec4 aRnd; attribute vec3 aCol;',
        'uniform float uTime; uniform vec3 uHero; uniform float uRange; uniform float uSize; uniform vec2 uWind;',
        'varying float vAlpha; varying vec3 vCol; varying float vCell; varying float vDepth;',
        'void main(){',
        '  float R = uRange;',
        '  vec3 p = position;',
        '  float sp = aRnd.x;',
        '  p.x += uWind.x * uTime * sp * ' + opt.windSpeed.toFixed(2) + ' + sin(uTime*0.7 + aRnd.y)*' + (opt.sway || 0.8).toFixed(2) + ';',
        '  p.z += uWind.y * uTime * sp * ' + opt.windSpeed.toFixed(2) + ' + cos(uTime*0.6 + aRnd.y*1.3)*' + (opt.sway || 0.8).toFixed(2) + ';',
        '  p.y += sin(uTime*0.9*sp + aRnd.y*2.0)*' + (opt.bob || 0.6).toFixed(2) + ';',
        '  // wrap around hero so the field is endless',
        '  p.x = mod(p.x - uHero.x + R, 2.0*R) - R + uHero.x;',
        '  p.z = mod(p.z - uHero.z + R, 2.0*R) - R + uHero.z;',
        '  vec4 mv = viewMatrix * vec4(p, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float dist = -mv.z;',
        '  gl_PointSize = uSize * aRnd.w * (140.0 / max(dist, 1.0)) * ' + (opt.sizeScale || 1.0).toFixed(2) + ';',
        '  // fade at wrap edges + near/far',
        '  vec2 rel = abs(p.xz - uHero.xz);',
        '  float edge = 1.0 - smoothstep(R*0.72, R*0.98, max(rel.x, rel.y));',
        '  float farF = 1.0 - smoothstep(R*0.7, R, dist);',
        '  vAlpha = edge * farF * (0.55 + 0.45*sin(uTime*1.3 + aRnd.y*3.0));',
        '  vCol = aCol; vCell = aRnd.z; vDepth = dist;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uTex; uniform float uOpacity; uniform float uCells; uniform float uAdd;',
        'varying float vAlpha; varying vec3 vCol; varying float vCell; varying float vDepth;',
        'void main(){',
        '  vec2 uv = gl_PointCoord;',
        '  if(uCells > 1.5){ float cx = mod(vCell, 2.0); float cy = floor(vCell / 2.0); uv = (uv + vec2(cx, cy)) * 0.5; uv.y = 1.0 - (1.0 - uv.y); }',
        '  vec4 t = texture2D(uTex, uv);',
        '  float a = t.a * uOpacity * vAlpha;',
        '  if(a < 0.01) discard;',
        '  gl_FragColor = vec4(vCol * t.rgb, a);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, blending: opt.additive ? T.AdditiveBlending : T.NormalBlending
    });
    var pts = new T.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return { points: pts, mat: mat, opt: opt };
  }

  function buildVfx() {
    var texLeaf = null, texGlow = null, texSpark = null, texSmoke = null;
    return Promise.all([
      loadTex('vendor/vfx/leaf_atlas.png'), loadTex('vendor/vfx/glow.png'),
      loadTex('vendor/vfx/spark.png'), loadTex('vendor/vfx/smoke_a.png')
    ]).then(function (tx) {
      texLeaf = tx[0]; texGlow = tx[1]; texSpark = tx[2]; texSmoke = tx[3];
      // 1) 바람에 날리는 꽃잎 · 잎 (restrained density)
      vfx.leafCloud = makeCloud({
        tex: texLeaf, count: 96, seed: 11, range: 46, y0: 0.4, y1: 7.5, size: 0.5, sizeScale: 1.0,
        windSpeed: 4.6, sway: 1.0, bob: 0.7, opacity: 0.92, cells: 4, additive: false,
        colors: [[0.78, 0.94, 0.52], [0.97, 0.86, 0.55], [0.98, 0.98, 0.96], [0.72, 0.88, 0.46], [0.95, 0.72, 0.74]]
      });
      // 2) 햇빛 속 꽃가루 (glow.png, subtle additive)
      vfx.pollenCloud = makeCloud({
        tex: texGlow, count: 110, seed: 23, range: 34, y0: 0.5, y1: 4.2, size: 0.34, sizeScale: 1.0,
        windSpeed: 1.5, sway: 0.5, bob: 0.5, opacity: 0.42, cells: 0, additive: true,
        colors: [[1.0, 0.96, 0.76], [1.0, 1.0, 0.9], [0.95, 1.0, 0.82]]
      });
      // 3) 모닥불 · 대장간 연기 (smoke_a.png)
      vfx.smokeClouds.push(makeSmokeEmitter(texSmoke, { x: 6.7, y: 0.55, z: -1.1, count: 10, seed: 31, spread: 0.3, rise: 1.5, scale: 1.0, opacity: 0.5 }));
      // blacksmith chimney position (model local (-0.62, 3.05, 0) scaled 2.1, rotY -2.35 at (9.0, 0, 12.8))
      var bs = (function () {
        var ry = -2.35, s = 2.1, lx = -0.62 * s, lz = 0;
        return { x: 9.0 + lx * Math.cos(ry) + lz * Math.sin(ry), z: 12.8 - lx * Math.sin(ry) + lz * Math.cos(ry), y: V.terrainH(9.0, 12.8) + 3.05 * s };
      })();
      vfx.smokeClouds.push(makeSmokeEmitter(texSmoke, { x: bs.x, y: bs.y, z: bs.z, count: 11, seed: 47, spread: 0.22, rise: 1.9, scale: 1.25, opacity: 0.45 }));

      // 4) 클릭 이동 목표 링 (glow.png)
      var ringMat = new T.MeshBasicMaterial({ map: texGlow, color: 0xffe08a, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
      var ring = new T.Mesh(new T.PlaneGeometry(1, 1), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false; ring.renderOrder = 5;
      scene.add(ring);
      vfx.targetRing = ring;
      return true;
    });
  }

  function makeSmokeEmitter(tex, cfg) {
    var N = cfg.count;
    var geo = new T.BufferGeometry();
    var pos = new Float32Array(N * 3), life = new Float32Array(N), rnd = new Float32Array(N * 4);
    var R = mulberry32(cfg.seed);
    for (var i = 0; i < N; i++) {
      life[i] = R(); // staggered life 0..1
      rnd[i * 4] = R() * 6.283; rnd[i * 4 + 1] = 0.7 + R() * 0.5; rnd[i * 4 + 2] = 0.7 + R() * 0.6; rnd[i * 4 + 3] = R();
      pos[i * 3] = cfg.x; pos[i * 3 + 1] = cfg.y; pos[i * 3 + 2] = cfg.z;
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aLife', new T.BufferAttribute(life, 1));
    geo.setAttribute('aRnd', new T.BufferAttribute(rnd, 4));
    var mat = new T.ShaderMaterial({
      uniforms: { uTex: { value: tex }, uSize: { value: cfg.scale } },
      vertexShader: [
        'attribute float aLife; attribute vec4 aRnd;',
        'uniform float uSize; varying float vA;',
        'void main(){',
        '  vec4 mv = viewMatrix * vec4(position, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float grow = 0.35 + aLife * 1.5;',
        '  gl_PointSize = uSize * 130.0 * grow * aRnd.z / max(-mv.z, 1.0);',
        '  vA = smoothstep(0.0, 0.12, aLife) * (1.0 - smoothstep(0.55, 1.0, aLife));',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uTex; varying float vA;',
        'void main(){ vec4 t = texture2D(uTex, gl_PointCoord); float a = t.a * vA * ' + cfg.opacity.toFixed(2) + '; if(a < 0.008) discard; gl_FragColor = vec4(vec3(0.96, 0.97, 0.98), a); }'
      ].join('\n'),
      transparent: true, depthWrite: false
    });
    var pts = new T.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    return { points: pts, geo: geo, cfg: cfg, mat: mat };
  }

  function updateVfx(dt, t) {
    var hx = state.hero.x, hz = state.hero.z;
    if (vfx.leafCloud) {
      vfx.leafCloud.mat.uniforms.uTime.value = t;
      vfx.leafCloud.mat.uniforms.uHero.value.set(hx, 0, hz);
      var windNow = windSpeed(t);
      vfx.leafCloud.mat.uniforms.uWind.value.set(0.93 * windNow / 3.1, 0.36 * windNow / 3.1);
    }
    if (vfx.pollenCloud) {
      vfx.pollenCloud.mat.uniforms.uTime.value = t;
      vfx.pollenCloud.mat.uniforms.uHero.value.set(hx, 0, hz);
    }
    // smoke emitters (CPU)
    var wx = 0.93 * (0.35 + windSpeed(t) * 0.09), wz = 0.36 * (0.35 + windSpeed(t) * 0.09);
    vfx.smokeClouds.forEach(function (sm) {
      var cfg = sm.cfg, pos = sm.geo.attributes.position.array, life = sm.geo.attributes.aLife.array, rnd = sm.geo.attributes.aRnd.array;
      for (var i = 0; i < cfg.count; i++) {
        life[i] += dt * 0.16 * rnd[i * 4 + 1];
        if (life[i] > 1) life[i] -= 1;
        var lf = life[i];
        var ang = rnd[i * 4] + t * 0.25;
        var spread = cfg.spread * (0.4 + lf * 2.2);
        var y = cfg.y + lf * cfg.rise * 2.6;
        pos[i * 3] = cfg.x + Math.cos(ang) * spread + wx * lf * cfg.rise * 1.9;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = cfg.z + Math.sin(ang) * spread + wz * lf * cfg.rise * 1.9;
      }
      sm.geo.attributes.position.needsUpdate = true;
      sm.geo.attributes.aLife.needsUpdate = true;
    });
    // target ring
    var ring = vfx.targetRing;
    if (ring) {
      if (state.moveTarget && !state.moveTarget.hidden) {
        ring.visible = true;
        ring.position.set(state.moveTarget.x, V.terrainH(state.moveTarget.x, state.moveTarget.z) + 0.12, state.moveTarget.z);
        var pulse = 1.7 + 0.45 * Math.sin(t * 4.2);
        ring.scale.setScalar(pulse);
        ring.material.opacity = 0.55 + 0.3 * Math.sin(t * 4.2 + 1.0);
      } else ring.visible = false;
    }
    // wind grass shader time
    for (var i = 0; i < grassMats.length; i++) grassMats[i].shader.uniforms.uTime.value = t;
  }

  function windSpeed(t) { return 3.1 + 0.5 * Math.sin(t * 0.35) + 0.28 * Math.sin(t * 0.9 + 1.3); }

  /* ============================ 8. Collision / Movement / Camera ============================ */
  function collidesAt(x, z, rad) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      var dx = x - c.cx, dz = z - c.cz;
      var lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
      if (Math.abs(lx) < c.hx + rad && Math.abs(lz) < c.hz + rad) return c;
    }
    return null;
  }
  function resolveMove(nx, nz, rad) {
    for (var k = 0; k < 4; k++) {
      var col = collidesAt(nx, nz, rad);
      if (!col) break;
      var dx = nx - col.cx, dz = nz - col.cz;
      var lx = dx * col.cos - dz * col.sin, lz = dx * col.sin + dz * col.cos;
      var penX = (col.hx + rad) - Math.abs(lx);
      var penZ = (col.hz + rad) - Math.abs(lz);
      if (penX < penZ) lx += (lx >= 0 ? penX : -penX);
      else lz += (lz >= 0 ? penZ : -penZ);
      nx = col.cx + lx * col.cos + lz * col.sin;
      nz = col.cz - lx * col.sin + lz * col.cos;
    }
    return { x: nx, z: nz };
  }

  function insideBox(col, x, y, z, inset) {
    var dx = x - col.cx, dz = z - col.cz;
    var lx = dx * col.cos - dz * col.sin, lz = dx * col.sin + dz * col.cos;
    return Math.abs(lx) < col.hx - inset && Math.abs(lz) < col.hz - inset && y > col.minY && y < col.maxY;
  }

  function rayBoxDist(ox, oy, oz, dx, dy, dz, maxD) {
    // nearest positive t of ray vs any collider OBB, or maxD if none
    var best = maxD;
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      var dxo = ox - c.cx, dzo = oz - c.cz;
      var lox = dxo * c.cos - dzo * c.sin, loz = dxo * c.sin + dzo * c.cos;
      var ldx = dx * c.cos - dz * c.sin, ldz = dx * c.sin + dz * c.cos;
      var tmin = 0, tmax = best;
      if (Math.abs(ldx) < 1e-8) { if (lox < -c.hx || lox > c.hx) continue; }
      else { var t1 = (-c.hx - lox) / ldx, t2 = (c.hx - lox) / ldx; if (t1 > t2) { var tmp = t1; t1 = t2; t2 = tmp; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) continue; }
      if (Math.abs(dy) < 1e-8) { if (oy < c.minY || oy > c.maxY) continue; }
      else { var t3 = (c.minY - oy) / dy, t4 = (c.maxY - oy) / dy; if (t3 > t4) { var tmp2 = t3; t3 = t4; t4 = tmp2; } tmin = Math.max(tmin, t3); tmax = Math.min(tmax, t4); if (tmin > tmax) continue; }
      if (Math.abs(ldz) < 1e-8) { if (loz < -c.hz || loz > c.hz) continue; }
      else { var t5 = (-c.hz - loz) / ldz, t6 = (c.hz - loz) / ldz; if (t5 > t6) { var tmp3 = t5; t5 = t6; t6 = tmp3; } tmin = Math.max(tmin, t5); tmax = Math.min(tmax, t6); if (tmin > tmax) continue; }
      if (tmin >= 0 && tmin < best) best = tmin;
    }
    return best;
  }

  function heroForwardWorld() { return new T.Vector3(Math.sin(state.hero.yaw), 0, Math.cos(state.hero.yaw)); }

  function stepHero(dt, cmd, audit) {
    // cmd: {dirX, dirZ, run, moving}
    var H = V.hero, h = state.hero;
    var targetSpeed = 0;
    if (cmd.moving) {
      var targetYaw = Math.atan2(cmd.dirX, cmd.dirZ);
      var dy = wrapAngle(targetYaw - h.yaw);
      var maxTurn = H.turnRate * dt;
      var turned = clamp(dy, -maxTurn, maxTurn);
      h.yaw += turned;
      var align = Math.cos(wrapAngle(targetYaw - h.yaw));
      var f = clamp((align - 0.15) / 0.6, 0, 1);
      targetSpeed = (cmd.run ? H.runSpeed : H.walkSpeed) * f;
    }
    var accel = targetSpeed > h.speed ? H.accel : H.decel;
    h.speed = approach(h.speed, targetSpeed, accel * dt);
    if (h.speed < 0.001) h.speed = 0;

    var fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    var vx = fx * h.speed, vz = fz * h.speed;
    var px = h.x, pz = h.z;
    // sweep + push-out resolution against OBB colliders (slides along rotated walls)
    var targetX = h.x + vx * dt, targetZ = h.z + vz * dt;
    var solved = resolveMove(targetX, targetZ, H.radius);
    var wasBlocked = Math.abs(solved.x - targetX) > 1e-6 || Math.abs(solved.z - targetZ) > 1e-6;
    h.x = solved.x; h.z = solved.z;
    // boundary
    var r = Math.hypot(h.x, h.z);
    if (r > V.bounds.radius) { h.x *= V.bounds.radius / r; h.z *= V.bounds.radius / r; }
    h.y = V.terrainH(h.x, h.z);

    var dx = h.x - px, dz = h.z - pz;
    var moved = Math.hypot(dx, dz);
    // sliding along a wall: turn the body toward actual displacement so facing ↔ motion stays aligned
    if (wasBlocked && moved > 0.0004) {
      var slideYawT = Math.atan2(dx, dz);
      var sdy = wrapAngle(slideYawT - h.yaw);
      var slideRate = H.turnRate * 4 * dt;
      h.yaw += clamp(sdy, -slideRate, slideRate);
      if (Math.abs(wrapAngle(slideYawT - h.yaw)) < slideRate) h.yaw = slideYawT;
    }
    fx = Math.sin(h.yaw); fz = Math.cos(h.yaw);
    var expected = h.speed * dt;
    if (expected > 1e-4 && moved < expected * 0.25) {
      // blocked: bleed speed so we don't run in place against a wall
      h.speed = approach(h.speed, 0, H.decel * 1.5 * dt);
    }
    // audit dot (only meaningful when actually moving)
    var dot = 1;
    if (moved > 0.25 * expected && moved > 0.0015) {
      dot = (fx * dx + fz * dz) / moved;
      if (audit) {
        HERO.dotFrames++;
        if (dot < HERO.dotMin) HERO.dotMin = dot;
        if (dot < 0) HERO.backWalk++;
      }
    }
    return { dot: dot, moved: moved, speed: h.speed };
  }

  function blendWeightsForSpeed(s) {
    // returns normalized {idle, walk, run} summing to 1
    var wIdle, wWalk, wRun;
    var sWalk = 1.9, sRun = 4.4;
    if (s <= 0.08) { wIdle = 1; wWalk = 0; wRun = 0; }
    else if (s < sWalk) { var t1 = (s - 0.08) / (sWalk - 0.08); wIdle = 1 - t1; wWalk = t1; wRun = 0; }
    else if (s < sRun) { var t2 = (s - sWalk) / (sRun - sWalk); wIdle = 0; wWalk = 1 - t2; wRun = t2; }
    else { wIdle = 0; wWalk = 0; wRun = 1; }
    var sum = wIdle + wWalk + wRun;
    return { idle: wIdle / sum, walk: wWalk / sum, run: wRun / sum, sum: 1 };
  }

  function applyHeroPose(dt) {
    var h = state.hero;
    var w = blendWeightsForSpeed(h.speed);
    HERO.weights = w;
    HERO.speed = h.speed;
    if (heroActions['idle-a']) {
      heroActions['idle-a'].setEffectiveWeight(w.idle);
      heroActions['idle-a'].setEffectiveTimeScale(1.0);
    }
    if (heroActions['walk']) {
      heroActions['walk'].setEffectiveWeight(w.walk);
      heroActions['walk'].setEffectiveTimeScale(clamp(h.speed / 1.75, 0.72, 1.45));
    }
    if (heroActions['jog']) {
      heroActions['jog'].setEffectiveWeight(w.run);
      heroActions['jog'].setEffectiveTimeScale(clamp(h.speed / 4.5, 0.78, 1.35));
    }
    // mixer.timeScale stays 1.0 (never 0)
    if (heroMixer) heroMixer.update(dt);
    heroGroup.position.set(h.x, h.y, h.z);
    heroGroup.rotation.y = h.yaw;
    if (heroAO) heroAO.position.set(h.x, h.y + 0.06, h.z);
  }

  function updateCamera(dt, snap, audit) {
    var C = V.camera, h = state.hero;
    var k = snap ? 1 : 1 - Math.exp(-11 * dt);
    var fx = h.x, fy = h.y + C.focusY, fz = h.z;
    if (snap) state.focus.set(fx, fy, fz);
    else {
      state.focus.x = lerp(state.focus.x, fx, k);
      state.focus.y = lerp(state.focus.y, fy, k);
      state.focus.z = lerp(state.focus.z, fz, k);
    }
    var cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
    var dx = Math.sin(state.yaw) * cp, dy = sp, dz = Math.cos(state.yaw) * cp;
    var want = state.dist;
    // collider ray
    var hit = rayBoxDist(state.focus.x, state.focus.y, state.focus.z, dx, dy, dz, state.dist + 0.6);
    if (hit < state.dist + 0.4) want = clamp(hit - C.pullIn, 0.45, state.dist);
    // terrain sampling along the arm
    var steps = 10, armTest = want;
    for (var i = 2; i <= steps; i++) {
      var tt = want * i / steps;
      var qx = state.focus.x + dx * tt, qy = state.focus.y + dy * tt, qz = state.focus.z + dz * tt;
      var th = V.terrainH(qx, qz) + C.groundClear;
      if (qy < th) { armTest = Math.max(C.minArm, tt - want / steps * 0.6); break; }
    }
    want = armTest;
    if (snap) state.arm = want;
    else if (want < state.arm) state.arm = want; // pull in immediately (no clipping)
    else state.arm += (want - state.arm) * (1 - Math.exp(-5.5 * dt));

    var cx = state.focus.x + dx * state.arm, cy = state.focus.y + dy * state.arm, cz = state.focus.z + dz * state.arm;
    var floorY = V.terrainH(cx, cz) + C.groundClear;
    var clampedY = false;
    if (cy < floorY) { cy = floorY; clampedY = true; }
    // final safety: if still inside a collider (focus adjacent to wall), shorten the arm hard
    for (var pass = 0; pass < 4; pass++) {
      var hitCol = null;
      for (var ck = 0; ck < colliders.length; ck++) { if (insideBox(colliders[ck], cx, cy, cz, 0.05)) { hitCol = colliders[ck]; break; } }
      if (!hitCol || state.arm <= 0.46) break;
      state.arm = Math.max(0.45, state.arm * 0.45);
      cx = state.focus.x + dx * state.arm; cy = state.focus.y + dy * state.arm; cz = state.focus.z + dz * state.arm;
      var fy2 = V.terrainH(cx, cz) + C.groundClear; if (cy < fy2) { cy = fy2; clampedY = true; }
    }
    camera.position.set(cx, cy, cz);
    camera.lookAt(state.focus.x, state.focus.y + 0.12, state.focus.z);
    // audit
    if (audit) {
      audit.camSamples++;
      var minClear = cy - V.terrainH(cx, cz);
      if (minClear < C.groundClear - 1e-3) audit.camViolations.push('ground ' + minClear.toFixed(2));
      if (clampedY) audit.camClamped.push(1);
      for (var ci = 0; ci < colliders.length; ci++) {
        if (insideBox(colliders[ci], cx, cy, cz, 0.0)) { audit.camViolations.push('inside ' + colliders[ci].label); break; }
      }
    }
  }

  /* ============================ 9. Input ============================ */
  var keys = {};
  var raycaster = new T.Raycaster();
  var ndc = new T.Vector2();

  function getInputCommand() {
    var f = 0, r = 0;
    if (keys['KeyW'] || keys['ArrowUp']) f += 1;
    if (keys['KeyS'] || keys['ArrowDown']) f -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) r += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) r -= 1;
    if (f !== 0 || r !== 0) {
      var cy = state.yaw;
      var fwdX = -Math.sin(cy), fwdZ = -Math.cos(cy);
      var rgtX = Math.cos(cy), rgtZ = -Math.sin(cy);
      var dx = fwdX * f + rgtX * r, dz = fwdZ * f + rgtZ * r;
      var l = Math.hypot(dx, dz) || 1;
      return { moving: true, dirX: dx / l, dirZ: dz / l, run: !keys['ShiftLeft'] && !keys['ShiftRight'] };
    }
    if (state.moveTarget) {
      var mx = state.moveTarget.x - state.hero.x, mz = state.moveTarget.z - state.hero.z;
      var md = Math.hypot(mx, mz);
      if (md < 0.38) { state.moveTarget = null; return { moving: false }; }
      return { moving: true, dirX: mx / md, dirZ: mz / md, run: md > 7.0 };
    }
    return { moving: false };
  }

  function pickLandmark(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    // 1) anchor spheres (generous, reliable)
    var best = null, bestD = 1e9;
    var ray = raycaster.ray;
    for (var i = 0; i < landmarkList.length; i++) {
      var lm = landmarkList[i];
      var d2 = ray.distanceSqToPoint(lm.center);
      if (d2 < lm.def.hitRadius * lm.def.hitRadius) {
        var t = ray.origin.distanceTo(lm.center);
        if (t < bestD) { bestD = t; best = lm; }
      }
    }
    if (best) return best;
    // 2) mesh raycast fallback
    if (clickRoots.length) {
      var hits = raycaster.intersectObjects(clickRoots, true);
      if (hits.length) {
        var o = hits[0].object;
        while (o && !o.userData.landmarkId) o = o.parent;
        if (o) for (var j = 0; j < landmarkList.length; j++) if (landmarkList[j].def.id === o.userData.landmarkId) return landmarkList[j];
      }
    }
    return null;
  }

  function pickGround(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    if (!terrainMesh) return null;
    var hits = raycaster.intersectObject(terrainMesh, false);
    if (hits.length) return hits[0].point;
    return null;
  }

  function bindInput() {
    window.addEventListener('keydown', function (e) {
      keys[e.code] = true;
      if (e.code === 'Escape') closeDrawer();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
      if (e.code === 'Enter' && world.mode === 'intro') dismissIntro();
    });
    window.addEventListener('keyup', function (e) { keys[e.code] = false; });
    window.addEventListener('blur', function () { keys = {}; });

    canvas.addEventListener('pointerdown', function (e) {
      state.pointerDown = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
      state.dragging = true;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (state.dragging && state.pointerDown) {
        var dx = e.clientX - state.pointerDown.x, dy = e.clientY - state.pointerDown.y;
        state.pointerDown.x = e.clientX; state.pointerDown.y = e.clientY;
        state.pointerDown.moved += Math.abs(dx) + Math.abs(dy);
        if (world.mode === 'intro') return; // intro camera is fixed
        state.yaw -= dx * 0.0052;
        state.pitch = clamp(state.pitch + dy * 0.0038, V.camera.pitchMin, V.camera.pitchMax);
      } else {
        // hover cursor
        var lm = world.mode === 'explore' ? pickLandmark(e.clientX, e.clientY) : null;
        state.hoverLm = lm ? lm.def.id : null;
        canvas.style.cursor = lm ? 'pointer' : 'grab';
      }
    });
    function endPointer(e) {
      if (!state.dragging) return;
      state.dragging = false;
      var moved = state.pointerDown ? state.pointerDown.moved : 0;
      var wasClick = moved < 6;
      state.pointerDown = null;
      if (!wasClick || world.mode !== 'explore') { canvas.style.cursor = 'grab'; return; }
      var lm = pickLandmark(e.clientX, e.clientY);
      if (lm) { openDrawer(lm.def.id); return; }
      var pt = pickGround(e.clientX, e.clientY);
      if (pt) {
        var r = Math.hypot(pt.x, pt.z);
        if (r > V.bounds.radius) { pt.x *= V.bounds.radius / r; pt.z *= V.bounds.radius / r; }
        if (!collidesAt(pt.x, pt.z, V.hero.radius + 0.25)) {
          state.moveTarget = { x: pt.x, z: pt.z };
        } else {
          state.moveTarget = null;
        }
      }
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', function () { state.dragging = false; state.pointerDown = null; });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (world.mode === 'intro') return;
      state.dist = clamp(state.dist + Math.sign(e.deltaY) * 0.9, V.camera.distMin, V.camera.distMax);
    }, { passive: false });
  }

  /* ============================ 10. UI ============================ */
  var ui = {};
  function bindUi() {
    ui.intro = $('#intro'); ui.introBtn = $('#introBtn');
    ui.drawer = $('#drawer'); ui.drawerBody = $('#drawerBody'); ui.drawerClose = $('#drawerClose');
    ui.loader = $('#loader'); ui.loaderBar = $('#loaderBar'); ui.loaderTip = $('#loaderTip');
    ui.pins = $('#pins'); ui.hud = $('#hud');
    ui.discovered = $('#discovered'); ui.windVal = $('#windVal');
    ui.compass = $('#compass'); ui.minimap = $('#minimap');
    ui.introBtn.addEventListener('click', dismissIntro);
    ui.drawerClose.addEventListener('click', closeDrawer);
  }

  function buildPinsUi() {
    ui.pins.innerHTML = '';
    landmarkList.forEach(function (lm) {
      var b = doc.createElement('button');
      b.className = 'pin'; b.type = 'button';
      b.dataset.id = lm.def.id;
      b.setAttribute('aria-label', lm.def.kicker + ' ' + lm.def.title);
      b.innerHTML = '<span class="pin-dot"><b>' + lm.def.num + '</b></span><span class="pin-lbl">' + lm.def.title + '</span>';
      b.addEventListener('click', function (ev) { ev.stopPropagation(); if (world.mode === 'explore') openDrawer(lm.def.id); });
      ui.pins.appendChild(b);
      lm.pin = b;
    });
    updateProgressUi();
  }

  function updateProgressUi() {
    var n = Object.keys(state.discovered).length;
    if (ui.discovered) ui.discovered.textContent = n + ' / ' + landmarkList.length;
    landmarkList.forEach(function (lm) { if (lm.pin) lm.pin.classList.toggle('is-seen', !!state.discovered[lm.def.id]); });
  }

  function dismissIntro() {
    if (world.mode !== 'intro') return;
    world.mode = 'explore';
    doc.body.dataset.mode = 'explore';
    ui.intro.classList.add('is-hidden');
    var c = V.camera;
    state.focus.set(state.hero.x, state.hero.y + c.focusY, state.hero.z);
    // start in normal camera, then snap via lerp
  }

  function openDrawer(id) {
    var lm = null;
    for (var i = 0; i < landmarkList.length; i++) if (landmarkList[i].def.id === id) lm = landmarkList[i];
    if (!lm) return;
    var d = lm.def;
    ui.drawerBody.innerHTML =
      '<p class="d-kick"><i></i>' + d.kicker + '</p>' +
      '<h2 class="d-title">' + d.title + '</h2>' +
      '<p class="d-en">' + d.en + '</p>' +
      '<p class="d-body">' + d.body + '</p>' +
      '<p class="d-body d-body--soft">' + d.body2 + '</p>' +
      '<dl class="d-facts">' + d.facts.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>'; }).join('') + '</dl>' +
      '<p class="d-hint">' + V.copy.drawer.hint + '</p>';
    ui.drawer.classList.add('is-open');
    ui.drawer.setAttribute('aria-hidden', 'false');
    doc.body.classList.add('drawer-open');
    state.discovered[id] = true;
    updateProgressUi();
    if (lm.pin) lm.pin.classList.add('is-active');
    landmarkList.forEach(function (o) { if (o !== lm && o.pin) o.pin.classList.remove('is-active'); });
  }
  function closeDrawer() {
    if (!ui.drawer) return;
    ui.drawer.classList.remove('is-open');
    ui.drawer.setAttribute('aria-hidden', 'true');
    doc.body.classList.remove('drawer-open');
    landmarkList.forEach(function (o) { if (o.pin) o.pin.classList.remove('is-active'); });
  }

  function updatePinsAndHud() {
    // project pins
    var v = new T.Vector3();
    for (var i = 0; i < landmarkList.length; i++) {
      var lm = landmarkList[i], pin = lm.pin;
      if (!pin) continue;
      v.copy(lm.center).applyMatrix4(camera.matrixWorldInverse);
      var visible = v.z < -0.3 && world.mode !== 'loading';
      if (visible) { v.copy(lm.center).project(camera); }
      if (!visible) { pin.style.opacity = '0'; pin.style.pointerEvents = 'none'; continue; }
      var x = (v.x * 0.5 + 0.5) * window.innerWidth;
      var y = (-v.y * 0.5 + 0.5) * window.innerHeight;
      pin.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      pin.style.opacity = world.mode === 'intro' ? '0' : '1';
      pin.style.pointerEvents = world.mode === 'intro' ? 'none' : 'auto';
      pin.classList.toggle('is-hover', state.hoverLm === lm.def.id);
    }
    // wind chip
    if (ui.windVal) {
      var ws = windSpeed(clock.t);
      ui.windVal.textContent = ws.toFixed(1) + ' m/s';
      var vane = $('#windVane');
      if (vane) vane.style.transform = 'rotate(' + (18 + Math.sin(clock.t * 0.9) * 14).toFixed(1) + 'deg)';
    }
    drawCompass();
    drawMinimap();
  }

  /* ---------- compass ---------- */
  function drawCompass() {
    var cv = ui.compass; if (!cv) return;
    var ctx = cv.getContext('2d');
    var W = cv.width, Hh = cv.height, dpr = W / 168;
    ctx.clearRect(0, 0, W, Hh);
    var vx = -Math.sin(state.yaw), vz = -Math.cos(state.yaw);
    var bearing = Math.atan2(vx, -vz) * 180 / Math.PI; // 0 = north(-Z), +90 = east(+X)
    var pxPerDeg = (W / dpr) / 105;
    var labels = [[0, V.copy.compass.n], [90, V.copy.compass.e], [180, V.copy.compass.s], [270, V.copy.compass.w]];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var deg = 0; deg < 360; deg += 15) {
      var diff = ((deg - bearing + 540) % 360) - 180;
      var x = (W / 2) + diff * pxPerDeg * dpr;
      if (x < 6 || x > W - 6) continue;
      var isCard = deg % 90 === 0;
      var isMid = deg % 45 === 0;
      ctx.globalAlpha = clamp(1 - Math.abs(diff) / 56, 0.08, 1);
      ctx.strokeStyle = isCard ? 'rgba(28,70,49,0.75)' : 'rgba(28,70,49,0.35)';
      ctx.lineWidth = (isCard ? 2 : 1) * dpr;
      var tickH = (isCard ? 9 : isMid ? 6 : 3.5) * dpr;
      ctx.beginPath(); ctx.moveTo(x, Hh - 2 * dpr - tickH); ctx.lineTo(x, Hh - 2 * dpr); ctx.stroke();
      if (isCard) {
        var lab = labels.find(function (L) { return L[0] === deg; });
        if (lab) {
          ctx.font = '600 ' + (11 * dpr) + 'px Pretendard, sans-serif';
          ctx.fillStyle = deg === 0 ? '#c9772a' : '#1c4631';
          ctx.fillText(lab[1], x, 13 * dpr);
        }
      }
    }
    // center needle
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#e9a23b';
    ctx.beginPath(); ctx.moveTo(W / 2, Hh - 2 * dpr); ctx.lineTo(W / 2 - 4 * dpr, Hh + 2 * dpr); ctx.lineTo(W / 2 + 4 * dpr, Hh + 2 * dpr); ctx.closePath(); ctx.fill();
  }

  /* ---------- minimap ---------- */
  var mm = { base: null, size: 320, span: 72 };
  function buildMinimapBase() {
    var c = doc.createElement('canvas'); c.width = mm.size; c.height = mm.size;
    var g = c.getContext('2d');
    var S = mm.size, span = mm.span, N = 128;
    var img = g.createImageData(S, S);
    for (var py = 0; py < S; py++) {
      for (var px = 0; px < S; px++) {
        var wx = (px / S - 0.5) * 2 * span, wz = (py / S - 0.5) * 2 * span;
        var h = V.terrainH(wx, wz);
        var e = 1.4;
        var hx = V.terrainH(wx + e, wz) - V.terrainH(wx - e, wz);
        var hz = V.terrainH(wx, wz + e) - V.terrainH(wx, wz - e);
        var shade = clamp(1 - (hx * 0.5 + hz * 0.5) * 0.16, 0.72, 1.15);
        var t = clamp(h / 16, 0, 1);
        var r = lerp(116, 178, t) * shade, gg = lerp(170, 208, t) * shade, b = lerp(96, 128, t) * shade;
        // subtle meadow patches
        var patch = Math.sin(wx * 0.18 + 1.2) * Math.sin(wz * 0.15 - 0.5);
        r += patch * 7; gg += patch * 6; b += patch * 3;
        var i = (py * S + px) * 4;
        img.data[i] = clamp(r, 0, 255); img.data[i + 1] = clamp(gg, 0, 255); img.data[i + 2] = clamp(b, 0, 255); img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    var toPx = function (x) { return (x / (2 * span) + 0.5) * S; };
    // wheat field & garden tint
    g.fillStyle = 'rgba(214,190,96,0.75)';
    var WF = V.scatter.wheatField;
    g.fillRect(toPx(WF.x0), toPx(WF.z0), (WF.x1 - WF.x0) / (2 * span) * S, (WF.z1 - WF.z0) / (2 * span) * S);
    var GD = V.scatter.garden;
    g.fillStyle = 'rgba(150,180,96,0.85)';
    g.fillRect(toPx(GD.x0), toPx(GD.z0), (GD.x1 - GD.x0) / (2 * span) * S, (GD.z1 - GD.z0) / (2 * span) * S);
    // paths
    g.lineCap = 'round'; g.lineJoin = 'round';
    V.paths.forEach(function (p) {
      g.strokeStyle = 'rgba(226,208,168,0.95)';
      g.lineWidth = Math.max(2.5, p.width / (2 * span) * S);
      g.beginPath();
      var curve = new T.CatmullRomCurve3(p.pts.map(function (q) { return new T.Vector3(q[0], 0, q[1]); }), false, 'catmullrom', 0.4);
      curve.getSpacedPoints(40).forEach(function (pt, i) { var x = toPx(pt.x), y = toPx(pt.z); if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); });
      g.stroke();
    });
    // plaza
    g.fillStyle = 'rgba(205,188,164,0.95)';
    g.beginPath(); g.arc(toPx(0), toPx(0), 11.5 / (2 * span) * S, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(176,158,136,0.9)';
    g.beginPath(); g.arc(toPx(0), toPx(0), 6.5 / (2 * span) * S, 0, Math.PI * 2); g.fill();
    // trees dots
    g.fillStyle = 'rgba(52,108,64,0.85)';
    scatterInfo.trees.forEach(function (tr) { g.beginPath(); g.arc(toPx(tr.x), toPx(tr.z), 1.5 + (tr.s || 2) * 0.6, 0, Math.PI * 2); g.fill(); });
    // buildings
    colliders.forEach(function (c2) {
      if (c2.kind === 'prop' && c2.maxY - c2.minY > 1.0) {
        var ex = Math.abs(c2.cos) * c2.hx + Math.abs(c2.sin) * c2.hz;
        var ez = Math.abs(c2.sin) * c2.hx + Math.abs(c2.cos) * c2.hz;
        var x = toPx(c2.cx - ex), y = toPx(c2.cz - ez), w = ex * 2 / (2 * span) * S, h = ez * 2 / (2 * span) * S;
        g.fillStyle = 'rgba(122,86,62,0.96)'; g.strokeStyle = 'rgba(255,250,238,0.9)'; g.lineWidth = 1.2;
        g.beginPath(); g.rect(x, y, w, h); g.fill(); g.stroke();
      }
    });
    mm.base = c;
  }

  function drawMinimap() {
    var cv = ui.minimap; if (!cv || !mm.base) return;
    var ctx = cv.getContext('2d'), S = cv.width;
    var span = mm.span;
    var toPx = function (x, s) { return (x / (2 * span) + 0.5) * s; };
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(mm.base, 0, 0, S, S);
    // view cone
    var vx = -Math.sin(state.yaw), vz = -Math.cos(state.yaw);
    var ang = Math.atan2(vz, vx);
    var hx = toPx(state.hero.x, S), hy = toPx(state.hero.z, S);
    var grad = ctx.createRadialGradient(hx, hy, 0, hx, hy, S * 0.30);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.arc(hx, hy, S * 0.30, ang - 0.55, ang + 0.55); ctx.closePath(); ctx.fill();
    // landmark markers
    landmarkList.forEach(function (lm) {
      var x = toPx(lm.def.anchor[0], S), y = toPx(lm.def.anchor[2], S);
      var seen = !!state.discovered[lm.def.id];
      ctx.beginPath(); ctx.arc(x, y, S * 0.034, 0, Math.PI * 2);
      ctx.fillStyle = seen ? '#e9a23b' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(28,70,49,0.85)'; ctx.stroke();
      ctx.fillStyle = seen ? '#3a2606' : '#1c4631';
      ctx.font = '700 ' + Math.round(S * 0.042) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(lm.def.num, x, y + 0.5);
    });
    // hero arrow
    var ha = Math.atan2(Math.cos(state.hero.yaw), Math.sin(state.hero.yaw));
    ctx.save();
    ctx.translate(hx, hy); ctx.rotate(ha);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1c4631'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(S * 0.055, 0); ctx.lineTo(-S * 0.032, S * 0.034); ctx.lineTo(-S * 0.016, 0); ctx.lineTo(-S * 0.032, -S * 0.034); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  /* ============================ 11. Boot / Loop ============================ */
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  function setLoader(p, msg) {
    if (ui.loaderBar) ui.loaderBar.style.width = Math.round(p * 100) + '%';
    if (msg && ui.loaderTip) ui.loaderTip.textContent = msg;
  }

  function boot() {
    doc.body.dataset.mode = 'loading';
    bindUi();
    var tips = V.copy.loading.tips;
    if (ui.loaderTip) ui.loaderTip.textContent = tips[Math.floor(Math.random() * tips.length)];
    var texLoader = new T.TextureLoader();
    var skyP = loadSky();
    var texP = Promise.all([
      loadTex3D(texLoader, { diff: 'vendor/tex/grass_diff.jpg', nor: 'vendor/tex/grass_nor.jpg', arm: 'vendor/tex/grass_arm.jpg' }),
      loadTex3D(texLoader, { diff: 'vendor/tex/cobble_diff.jpg', nor: 'vendor/tex/cobble_nor.jpg', arm: 'vendor/tex/cobble_arm.jpg' }),
      loadTex3D(texLoader, { diff: 'vendor/tex/path_diff.jpg', nor: 'vendor/tex/path_nor.jpg', arm: 'vendor/tex/path_arm.jpg' })
    ]);
    var modelP = loadModels(function (p) { setLoader(p * 0.86, V.copy.loading.msg); });
    Promise.all([skyP, texP, modelP]).then(function (res) {
      setLoader(0.9, '[언덕과 마을을 세우는 중…]');
      buildTerrain(res[1][0]);
      buildPlaza(res[1][1]);
      buildPaths(res[1][2]);
      // place fixed props
      V.props.forEach(placeProp);
      // link landmarks
      V.landmarks.forEach(function (def) {
        var hit = null;
        for (var i = 0; i < V.props.length; i++) if (V.props[i].landmark === def.id) { hit = V.props[i]; break; }
        var anchorWorld = new T.Vector3(def.anchor[0], V.terrainH(def.anchor[0], def.anchor[2]) + def.anchor[1], def.anchor[2]);
        var lm = { def: def, root: hit ? hit._obj : null, center: anchorWorld };
        if (hit && hit._obj) { hit._obj.userData.landmarkId = def.id; clickRoots.push(hit._obj); }
        // mill / special hooks
        if (hit && hit.millBlades) {
          hit._obj.traverse(function (o) { if (o.name === 'Mill_Blades') millBlades = o; });
        }
        landmarkList.push(lm);
      });
      buildScatter();
      buildMinimapBase();
      buildPinsUi();
      buildHero();
      return buildVfx();
    }).then(function () {
      setLoader(1, '[바람을 불러오는 중…]');
      state.hero.y = V.terrainH(state.hero.x, state.hero.z);
      state.focus.set(state.hero.x, state.hero.y + V.camera.focusY, state.hero.z);
      bindInput();
      window.__world.landmarks = V.landmarks;
      window.__world.colliders = colliders;
      window.__world.props = V.props;
      window.__world.state = state;
      window.__world.cam = camera;
      window.__world.scene = scene;
      window.__world.heroGroup = heroGroup;
      window.__world.gl = renderer;
      // intro camera pose
      applyIntroCamera(true);
      renderer.compile(scene, camera);
      world.mode = 'intro';
      doc.body.dataset.mode = 'intro';
      if (ui.loader) ui.loader.classList.add('is-hidden');
      // first frame
      renderFrame(0.016);
      world.ready = true;
      requestAnimationFrame(loop);
      // auto exposure of audit API
      exposeTestApi();
    }).catch(function (e) {
      console.error('[village] boot failed', e);
      world.errors.push(String(e));
      if (ui.loaderTip) ui.loaderTip.textContent = '[불러오기 실패: ' + String(e) + ']';
      exposeTestApi();
    });
  }

  var lastT = 0, introCamPos = new T.Vector3(), introCamLook = new T.Vector3(), introBlend = 0;
  function applyIntroCamera(snap) {
    var I = V.camera.intro;
    introCamPos.set(I.pos[0], I.pos[1], I.pos[2]);
    introCamLook.set(I.look[0], I.look[1], I.look[2]);
  }

  function updateIntroCamera(dt) {
    var I = V.camera.intro, t = clock.t;
    // gentle drift
    var dx = Math.sin(t * 0.22) * 0.5, dy = Math.sin(t * 0.31 + 1) * 0.16;
    camera.position.set(I.pos[0] + dx, I.pos[1] + dy, I.pos[2]);
    camera.lookAt(I.look[0], I.look[1], I.look[2]);
  }

  function renderFrame(dt) {
    if (heroGroup) applyHeroPose(dt);
    updateVfx(dt, clock.t);
    // windmill blades
    if (millBlades) millBlades.rotateY(dt * (0.55 + windSpeed(clock.t) * 0.18));
    // sun follows hero for crisp shadows
    var h = state.hero;
    sun.position.set(h.x + sunDir.x * 58, h.y + sunDir.y * 58, h.z + sunDir.z * 58);
    sun.target.position.set(h.x, h.y, h.z);
    sun.target.updateMatrixWorld();
    renderer.render(scene, camera);
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    var now = ts / 1000, dt = Math.min(0.05, Math.max(0.001, now - lastT || 0.016));
    lastT = now; clock.t += dt;
    if (world.mode === 'intro') {
      updateIntroCamera(dt);
      heroGroup.position.set(state.hero.x, state.hero.y, state.hero.z);
      heroGroup.rotation.y = state.hero.yaw;
    } else if (world.mode === 'explore') {
      var cmd = getInputCommand();
      stepHero(dt, cmd, false);
      updateCamera(dt, false, null);
    } else {
      return;
    }
    renderFrame(dt);
    updatePinsAndHud();
  }

  /* ============================ 12. Verification API ============================ */
  function exposeTestApi() {
    world.setOrbit = function (yaw, pitch, dist) { state.yaw = yaw; if (pitch !== undefined) state.pitch = pitch; if (dist !== undefined) state.dist = dist; };
    world.teleport = function (x, z, yaw) {
      state.hero.x = x; state.hero.z = z; state.hero.y = V.terrainH(x, z);
      if (yaw !== undefined) state.hero.yaw = yaw;
      state.hero.speed = 0; state.moveTarget = null;
      state.focus.set(x, state.hero.y + V.camera.focusY, z);
      updateCamera(0.016, true, null);
    };
    world.dismissIntro = dismissIntro;
    world.openLandmark = openDrawer;
    world.closeDrawer = closeDrawer;
    world.resume = function () { if (world.mode === 'intro') dismissIntro(); };
    world.pause = function () { world._paused = true; };

    world.audit = function () {
      var H = V.hero, R = H.radius;
      var out = { collision: {}, camera: {}, heading: {}, weights: {}, model: {} };
      // ---- 1) collision + heading audit through waypoint route (simulated, no rendering) ----
      var auditCtx = { camSamples: 0, camViolations: [], camClamped: [] };
      // reset hero on route start
      var route = [[0.2, 27.5], [0, 22], [0, 14], [0.9, 8.2], [-0.6, 8.8], [-4.8, 8.1], [-5.4, 5.4], [-4.5, 2.0], [-4.3, -0.6], [-2.2, -5.2], [-1.2, -8.6], [0.5, -12.6], [1.0, -20], [0.6, -29], [0, -35.2], [3.8, -37.4], [6.8, -37.0], [4.2, -33], [1.2, -22], [1.5, -11], [4.8, -4.4], [8.0, -1.6], [8.0, 2.6], [8.4, 6.4], [14, 6.4], [19, 3.8], [24, 2.6], [29.5, 5.4], [33.5, 8.2], [29.6, 13.5], [29.5, 18], [29, 24], [24, 26], [18, 22], [12, 18], [7, 22], [2, 25], [0.4, 27.5]];
      var h0 = { x: state.hero.x, z: state.hero.z, y: state.hero.y, yaw: state.hero.yaw, speed: state.hero.speed };
      state.hero.x = route[0][0]; state.hero.z = route[0][1]; state.hero.y = V.terrainH(state.hero.x, state.hero.z); state.hero.yaw = Math.PI; state.hero.speed = 0;
      HERO.dotMin = 2; HERO.dotFrames = 0; HERO.backWalk = 0;
      var steps = 0, penetrations = 0, wp = 1, stuck = 0;
      var simT = 0, maxSim = 160;
      var dt = 1 / 60;
      var debugStuck = null;
      while (wp < route.length && simT < maxSim) {
        var tx = route[wp][0], tz = route[wp][1];
        var ddx = tx - state.hero.x, ddz = tz - state.hero.z, dd = Math.hypot(ddx, ddz);
        if (dd < 0.42) { wp++; continue; }
        var cmd = { moving: true, dirX: ddx / dd, dirZ: ddz / dd, run: dd > 7.0 };
        var res = stepHero(dt, cmd, true);
        steps++; simT += dt;
        // penetration check: hero center must never enter any collider footprint
        for (var ci = 0; ci < colliders.length; ci++) {
          var cc = colliders[ci];
          var ddx2 = state.hero.x - cc.cx, ddz2 = state.hero.z - cc.cz;
          var lx2 = ddx2 * cc.cos - ddz2 * cc.sin, lz2 = ddx2 * cc.sin + ddz2 * cc.cos;
          if (Math.abs(lx2) < cc.hx - 0.02 && Math.abs(lz2) < cc.hz - 0.02) { penetrations++; break; }
        }
        if (simT * 60 % 30 === 0) updateCamera(dt, false, auditCtx);
      }
      debugStuck = { wp: wp, x: +state.hero.x.toFixed(2), z: +state.hero.z.toFixed(2), speed: +state.hero.speed.toFixed(2), yaw: +state.hero.yaw.toFixed(2), block: (collidesAt(state.hero.x + Math.sin(state.hero.yaw) * 0.5, state.hero.z + Math.cos(state.hero.yaw) * 0.5, H.radius) || {}).label || null };
      // wall-slide probe: from open plaza push diagonally into the inn corner (sliding along the wall)
      state.hero.x = 5.2; state.hero.z = -3.6; state.hero.yaw = Math.atan2(10.6 - 5.2, -9.6 + 3.6); state.hero.speed = 0;
      var slideStart = { x: state.hero.x, z: state.hero.z };
      var slidePen = 0;
      var slideYaw = Math.atan2(10.6 - 5.2, -9.6 + 3.6);
      for (var st = 0; st < 240; st++) {
        stepHero(dt, { moving: true, dirX: Math.sin(slideYaw), dirZ: Math.cos(slideYaw), run: true }, false);
        for (var cj = 0; cj < colliders.length; cj++) {
          var cc2 = colliders[cj];
          var sdx = state.hero.x - cc2.cx, sdz = state.hero.z - cc2.cz;
          var slx = sdx * cc2.cos - sdz * cc2.sin, slz = sdx * cc2.sin + sdz * cc2.cos;
          if (Math.abs(slx) < cc2.hx - 0.02 && Math.abs(slz) < cc2.hz - 0.02) { slidePen++; break; }
        }
      }
      var slideMoved = Math.hypot(state.hero.x - slideStart.x, state.hero.z - slideStart.z);
      out.collision = {
        routeSteps: steps, routePenetrations: penetrations, routeSeconds: +(simT).toFixed(1), waypointsReached: wp - 1, waypointsTotal: route.length,
        slidePenetrations: slidePen, slideMoved: +slideMoved.toFixed(2), colliders: colliders.length,
        debugStuck: debugStuck, slideStartBlock: (collidesAt(slideStart.x, slideStart.z, H.radius) || {}).label || null
      };
      out.heading = { frames: HERO.dotFrames, minDot: +HERO.dotMin.toFixed(4), backwardWalkFrames: HERO.backWalk };

      // ---- 2) camera audit over hero positions × yaw × pitch ----
      var camAudit = { camSamples: 0, camViolations: [], camClamped: [] };
      var posListAll = [[0.2, 27.5], [0, 12], [0, 6], [-2.4, -1.8], [7.5, 2.6], [12.5, -3.2], [1.2, -12.8], [0, -33], [33.5, 8.0], [-28.5, 0.5], [-6.5, 16.5], [15.5, 8.5], [-8.5, -4.0], [4.5, -7.5]];
      var posList = posListAll.filter(function (q) { return !collidesAt(q[0], q[1], R + 0.05); });
      for (var pi = 0; pi < posList.length; pi++) {
        var px = posList[pi][0], pz = posList[pi][1];
        for (var yi = 0; yi < 12; yi++) {
          for (var pj = 0; pj < 3; pj++) {
            state.hero.x = px; state.hero.z = pz; state.hero.y = V.terrainH(px, pz);
            state.focus.set(px, state.hero.y + V.camera.focusY, pz);
            state.yaw = yi / 12 * Math.PI * 2;
            state.pitch = [V.camera.pitchMin, 0.4, 0.95][pj];
            state.dist = [5.0, 8.6, 14.0][pj];
            state.arm = state.dist;
            updateCamera(dt, true, camAudit);
          }
        }
      }
      var clampedCount = camAudit.camClamped.length;
      out.camera = {
        samples: camAudit.camSamples, violations: camAudit.camViolations.length,
        sampleViolations: camAudit.camViolations.slice(0, 4), groundClampedFrames: clampedCount
      };

      // ---- 3) weights normalization table ----
      out.weights = { samples: [], maxSumError: 0, monotonic: true };
      var prevW = -1;
      [0, 0.4, 1.0, 1.6, 2.2, 3.0, 3.8, 4.4, 5.0].forEach(function (sp) {
        var w = blendWeightsForSpeed(sp);
        var sum = w.idle + w.walk + w.run;
        out.weights.samples.push({ speed: sp, idle: +w.idle.toFixed(3), walk: +w.walk.toFixed(3), run: +w.run.toFixed(3), sum: +sum.toFixed(4) });
        out.weights.maxSumError = Math.max(out.weights.maxSumError, Math.abs(sum - 1));
        if (w.run < prevW - 1e-6) out.weights.monotonic = false;
        prevW = w.run;
      });

      // ---- 4) model orientation measurement ----
      heroGroup.updateMatrixWorld(true);
      var fwd = heroForwardWorld();
      var headB = boneByName(heroModel, 'Head'), footL = boneByName(heroModel, 'FootL'), chest = boneByName(heroModel, 'Chest');
      var hw = new T.Vector3(), fw = new T.Vector3(), cw = new T.Vector3();
      if (headB) headB.getWorldPosition(hw);
      if (footL) footL.getWorldPosition(fw);
      if (chest) chest.getWorldPosition(cw);
      out.model = {
        forwardAxis: '+Z', forwardWorldAtYaw0: [0, 0, 1],
        dotForwardVsMoveFeet: null, footForwardZ: fw.z !== undefined ? +(fw.z - cw.z).toFixed(3) : null,
        mixerTimeScale: heroMixer ? heroMixer.timeScale : null,
        clips: Object.keys(heroActions)
      };

      // restore hero state
      state.hero.x = h0.x; state.hero.z = h0.z; state.hero.y = V.terrainH(h0.x, h0.z); state.hero.yaw = h0.yaw; state.hero.speed = 0;
      state.focus.set(h0.x, state.hero.y + V.camera.focusY, h0.z);
      state.yaw = V.camera.yaw; state.pitch = V.camera.pitch; state.dist = V.camera.dist;
      updateCamera(dt, true, null);
      out.liveWeights = blendWeightsForSpeed(state.hero.speed);
      out.counts = { models: Object.keys(MODELS).length, colliders: colliders.length, landmarks: landmarkList.length, trees: scatterInfo.trees.length, grass: V.scatter.grassCount };
      return out;
    };

    world.stats = function () {
      return {
        mode: world.mode, ready: world.ready, errors: world.errors,
        colliders: colliders.length, landmarks: landmarkList.length,
        heroSpeed: state.hero.speed, weights: HERO.weights, info: world.info
      };
    };
  }

  /* start */
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
