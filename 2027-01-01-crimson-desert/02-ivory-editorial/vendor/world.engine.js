/* =====================================================================
   world.engine.js — scroll-driven Z-axis 3D world engine (three.js r159)
   - Real GLB hero (rigged humanoid), CC0 ram-skull mask rigged to head bone,
     flowing ribbon, run / jump / glide choreography on a CatmullRom Z track
   - Clickable Raycaster exhibits with hover halo + detail drawer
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

  var scene = new THREE.Scene();
  if (C.background !== undefined) scene.background = new THREE.Color(C.background);
  if (C.fog) scene.fog = new THREE.FogExp2(C.fog.color, C.fog.density);
  var camera = new THREE.PerspectiveCamera(C.fov || 36, window.innerWidth / window.innerHeight, 0.08, C.far || 900);

  /* ---------- sky: real equirect HDRI (Poly Haven CC0) -> background + PMREM IBL ---------- */
  var skyReady = (function () {
    var S = C.sky;
    if (!S) { if (C.background !== undefined) scene.background = new THREE.Color(C.background); return Promise.resolve(false); }
    return new Promise(function (res) {
      new THREE.TextureLoader().load(S.url, function (tex) {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
        scene.background = tex;
        scene.backgroundIntensity = S.backgroundIntensity === undefined ? 1 : S.backgroundIntensity;
        try {
          var pm = new THREE.PMREMGenerator(renderer);
          var rt = pm.fromEquirectangular(tex);
          scene.environment = rt.texture;
          pm.dispose();
        } catch (e) { console.warn('[world] pmrem failed', e); }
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

  /* ---------- shared soft textures ---------- */
  function radialTexture(inner, outer, power) {
    var cv = doc.createElement('canvas'); cv.width = cv.height = 128;
    var g = cv.getContext('2d'); var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(0.35, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  var haloTex = radialTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)', 2);

  var ctx = {
    THREE: THREE, scene: scene, camera: camera, renderer: renderer, C: C,
    haloTex: haloTex, radialTexture: radialTexture, smooth: smooth, clamp: clamp, lerp: lerp, bump: bump,
    groundY: groundHeight, exhibits: [], solidTargets: []
  };

  /* =====================================================================
     REAL ASSET WORLD: PBR ground + scattered CC0 GLB scenery
     ===================================================================== */
  function restyle(m, g) {
    var nm = new THREE.MeshStandardMaterial();
    var flat = !!g.flat;
    if (!flat) {
      if (m.map) { nm.map = m.map; nm.map.colorSpace = THREE.SRGBColorSpace; }
      if (m.normalMap) { nm.normalMap = m.normalMap; nm.normalMap.colorSpace = THREE.NoColorSpace; nm.normalScale = new THREE.Vector2(g.normalScale || 1, g.normalScale || 1); }
      if (m.roughnessMap) nm.roughnessMap = m.roughnessMap;
      if (m.metalnessMap) nm.metalnessMap = m.metalnessMap;
    }
    nm.vertexColors = flat ? false : !!m.vertexColors;
    nm.color.set(g.tint !== undefined ? g.tint : (m.color ? m.color.getHex() : 0xffffff));
    nm.roughness = g.roughness !== undefined ? g.roughness : (m.roughness === undefined ? 0.9 : m.roughness);
    nm.metalness = g.metalness !== undefined ? g.metalness : (m.metalness === undefined ? 0 : m.metalness);
    nm.emissive.set(g.emissive || 0x000000); nm.emissiveIntensity = g.emissiveIntensity || 0;
    nm.envMapIntensity = g.envIntensity === undefined ? 0.9 : g.envIntensity;
    nm.side = g.doubleSide ? THREE.DoubleSide : (m.side === undefined ? THREE.FrontSide : m.side);
    nm.name = m.name || '';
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
    var mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'terrain'; scene.add(mesh);
    var tl = new THREE.TextureLoader();
    function loadMap(url, srgb) {
      if (!url) return Promise.resolve(null);
      return new Promise(function (res) {
        tl.load(url, function (t) {
          t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(G.repeat[0], G.repeat[1]);
          t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          res(t);
        }, undefined, function () { res(null); });
      });
    }
    return Promise.all([loadMap(G.map, true), loadMap(G.normalMap, false), loadMap(G.roughnessMap, false)]).then(function (t) {
      if (t[0]) mat.map = t[0];
      if (t[1]) { mat.normalMap = t[1]; mat.normalScale = new THREE.Vector2(G.normalScale || 1, G.normalScale || 1); }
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
    // tucked knee drive + open arms: a hero leaping over a chasm
    rot('mixamorigLeftUpLeg', 1, 0, 0, -1.15, w);
    rot('mixamorigLeftLeg', 1, 0, 0, 1.35, w);
    rot('mixamorigRightUpLeg', 1, 0, 0, -0.15, w);
    rot('mixamorigRightLeg', 1, 0, 0, 0.55, w);
    rot('mixamorigLeftArm', 0, 0, 1, 0.95, w);
    rot('mixamorigLeftArm', 1, 0, 0, -0.55, w);
    rot('mixamorigRightArm', 0, 0, 1, -1.05, w);
    rot('mixamorigRightArm', 1, 0, 0, 0.35, w);
    rot('mixamorigLeftForeArm', 0, 0, 1, 0.45, w);
    rot('mixamorigRightForeArm', 0, 0, 1, -0.55, w);
    rot('mixamorigSpine', 1, 0, 0, 0.30, w);
    rot('mixamorigSpine2', 1, 0, 0, 0.12, w);
    rot('mixamorigHead', 1, 0, 0, -0.30, w); // keep mask looking at the horizon
  }
  function poseGlide(w) {
    // superman-soar: arms swept back like folded wings, legs trailing, head up
    rot('mixamorigLeftArm', 1, 0, 0, 1.05, w);
    rot('mixamorigRightArm', 1, 0, 0, 1.05, w);
    rot('mixamorigLeftArm', 0, 0, 1, 0.42, w);
    rot('mixamorigRightArm', 0, 0, 1, -0.42, w);
    rot('mixamorigLeftForeArm', 1, 0, 0, -0.25, w);
    rot('mixamorigRightForeArm', 1, 0, 0, -0.25, w);
    rot('mixamorigLeftUpLeg', 1, 0, 0, 0.20, w);
    rot('mixamorigRightUpLeg', 1, 0, 0, 0.10, w);
    rot('mixamorigLeftLeg', 1, 0, 0, -0.10, w);
    rot('mixamorigRightLeg', 1, 0, 0, -0.22, w);
    rot('mixamorigHead', 1, 0, 0, -0.85, w);
    rot('mixamorigNeck', 1, 0, 0, -0.25, w);
    rot('mixamorigSpine', 1, 0, 0, -0.10, w);
  }
  function poseRunLean(w) { // extra forward drive while sprinting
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
        for (var i = 0; i <= N; i++) {
          var s = i / N;
          // base spine: back along -Z with droop + wind waves
          var flutter = cfg.amp * Math.pow(s, 0.9) * (0.55 + 0.45 * speed);
          var wave = Math.sin(s * cfg.freq - t * cfg.speed * (0.8 + 0.5 * speed) + phase);
          var wave2 = Math.sin(s * cfg.freq * 0.55 - t * cfg.speed * 0.6 + phase * 1.7);
          var back = L * s;
          var droop = cfg.droop * (1 - 0.72 * speed) * s * s;
          var x = cfg.side + yawOff * s + Math.sin(yawOff) * 0 + (wave * flutter + wave2 * flutter * 0.45) * Math.cos(yawOff) + (cfg.flare || 0) * s * (cfg.sideSign || 1);
          var y = cfg.lift * s - droop + wave2 * flutter * 0.55 + (cfg.rise || 0) * s;
          var z = -back * Math.cos(yawOff) + wave * flutter * 0.25;
          // ribbon width runs mostly along X, twisted a little by the wave
          var hw = lerp(w0, w1, s) * 0.5;
          var tw = wave * 0.35 * s;
          var nx = Math.cos(tw) * 1, ny = Math.sin(tw) * 0.8;
          var o = i * 6;
          p[o] = x - nx * hw; p[o + 1] = y - ny * hw; p[o + 2] = z - Math.abs(Math.sin(tw)) * hw * 0.4;
          p[o + 3] = x + nx * hw; p[o + 4] = y + ny * hw; p[o + 5] = z + Math.abs(Math.sin(tw)) * hw * 0.4;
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

      /* scale hero to H.height using posed skeleton */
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
      // move hero so that hips sit at heroRoot origin
      heroModel.position.y -= heroState.hipY;
      heroModel.updateMatrixWorld(true);

      /* restyle materials */
      var styles = H.style;
      var mats = H.materials(ctx, sc);
      heroModel.traverse(function (o) {
        if (!o.isMesh) return;
        var n = (o.name || '') + '|' + ((o.material && o.material.name) || '');
        o.material = /joint/i.test(n) ? mats.joints : mats.body;
        o.frustumCulled = false; o.castShadow = !!C.shadows; o.receiveShadow = false;
        o.renderOrder = 1;
      });

      /* mask */
      var maskScene = mg.scene;
      var mb = new THREE.Box3().setFromObject(maskScene);
      var msz = mb.getSize(V3(0, 0, 0)), mc = mb.getCenter(V3(0, 0, 0));
      var maskMats = H.maskMaterials ? H.maskMaterials(ctx, mg) : {};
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
      // local position: convert desired world offset (in hero frame) into head-bone local space
      var offW = V3(P.x || 0, P.y || 0, P.z || 0).applyQuaternion(new THREE.Quaternion());
      var targetW = headW.clone().add(offW);
      var localVec = targetW.sub(headW).applyQuaternion(headQ.clone().invert());
      wrap.position.copy(localVec);

      /* ribbons */
      (H.ribbons || []).forEach(function (rc, i) { ribbons.push(makeRibbon(rc)); });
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
        var matOverride = ex.cfg.style === 'glass' ? null : null;
        s.traverse(function (o) {
          if (o.isMesh) {
            o.frustumCulled = false;
            o.castShadow = !!C.shadows;
            if (ex.cfg.material) o.material = ex.cfg.material(o.material, ctx);
            if (o.material) {
              o.material.envMapIntensity = ex.cfg.envIntensity !== undefined ? ex.cfg.envIntensity : 1.2;
            }
          }
        });
        // animations (e.g. watch)
        if (g.animations && g.animations.length && ex.cfg.animate !== false) {
          var mx2 = new THREE.AnimationMixer(s);
          var act = mx2.clipAction(g.animations[0]); act.play(); ex.mixer = mx2;
        }
        ex.root.add(ex.pivot);
        ex.root.position.set(ex.cfg.position[0], ex.cfg.position[1], ex.cfg.position[2]);
        if (ex.cfg.rotation) ex.root.rotation.set(ex.cfg.rotation[0], ex.cfg.rotation[1], ex.cfg.rotation[2]);
        // halo sprite (always a child of root)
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
     UI: progress, nav, drawer, hotspots, detail panel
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
  var ndc = new THREE.Vector2(0, 0), pointer = { x: 0, y: 0, inside: false, downX: 0, downY: 0, downT: 0 };
  var raycaster = new THREE.Raycaster();
  var hovered = null;
  if (canvas) {
    canvas.addEventListener('pointermove', function (e) {
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true;
    });
    canvas.addEventListener('pointerleave', function () { pointer.inside = false; });
    canvas.addEventListener('pointerdown', function (e) { pointer.downX = e.clientX; pointer.downY = e.clientY; pointer.downT = performance.now(); });
    canvas.addEventListener('pointerup', function (e) {
      var dx = e.clientX - pointer.downX, dy = e.clientY - pointer.downY;
      if (dx * dx + dy * dy > 64) return; // drag, not click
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
  var screens = {}; // key -> {x,y,vis}
  var frameCount = 0;

  function project(v) {
    var w = v.clone().project(camera);
    return { x: (w.x * 0.5 + 0.5) * window.innerWidth, y: (-w.y * 0.5 + 0.5) * window.innerHeight, z: w.z };
  }

  function frame() {
    var dt = Math.min(0.05, clock.getDelta() || 0.016);
    tGlobal += dt;
    // smooth scroll progress
    var kk = 1 - Math.exp(-dt * (C.scrollDamp || 5.5));
    pCur += (pTarget - pCur) * kk;
    if (Math.abs(pTarget - pCur) < 0.0002) pCur = pTarget;
    var p = clamp(pCur, 0, 1);
    if (progressBar) progressBar.style.width = (p * 100).toFixed(2) + '%';

    var A = C.actions(p, dt, pCur - pTarget);

    // --- hero pose ---
    if (heroModel && mixer) {
      actIdle.setEffectiveWeight(clamp(1 - A.runW, 0, 1));
      actRun.setEffectiveWeight(clamp(A.runW, 0, 1));
      actWalk.setEffectiveWeight(0);
      actRun.timeScale = A.runTimeScale || (C.hero.runSpeed || 1.25);
      mixer.update(dt);
      heroModel.updateMatrixWorld(true);
      if (A.runW > 0.01) poseRunLean(A.runW * 0.9 * (A.lean || 0));
      if (A.jumpW > 0.001) poseJump(A.jumpW);
      if (A.glideW > 0.001) poseGlide(A.glideW);
    }

    // --- hero transform ---
    var hp = heroCurve.getPoint(p);
    var tan = heroCurve.getTangent(p).normalize();
    var yaw = Math.atan2(tan.x, tan.z);
    if (A.turn !== undefined) yaw += Math.PI * (1 - A.turn);
    var bob = (A.bob || 0) * Math.sin(tGlobal * (A.bobFreq || 2.6));
    heroRoot.position.set(hp.x, Math.max(0, hp.y) + heroState.hipY + bob + (A.dip || 0), hp.z);
    heroRoot.rotation.set(A.pitch || 0, yaw, A.roll || 0);
    heroRoot.updateMatrixWorld(true);

    // ribbons
    var speedN = clamp(A.speed || 0, 0, 1);
    for (var ri = 0; ri < ribbons.length; ri++) ribbons[ri].update(tGlobal, speedN, ri * 1.7);

    // --- camera ---
    var cp = camCurve.getPoint(p);
    var lk = lookCurve.getPoint(p);
    camera.position.set(cp.x + Math.sin(tGlobal * 0.31) * 0.04, cp.y + Math.sin(tGlobal * 0.47) * 0.03, cp.z);
    tmpV.set(hp.x + lk.x, Math.max(0, hp.y) + lk.y, hp.z + lk.z);
    camera.lookAt(tmpV);
    var fv = A.fov || C.fov || 36;
    if (Math.abs(camera.fov - fv) > 0.01) { camera.fov = fv; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(true);

    // --- world / architecture ---
    if (worldUpdate && worldUpdate.update) worldUpdate.update(tGlobal, dt, p, hp, A);

    // --- exhibits ---
    for (var i = 0; i < EX.length; i++) {
      var ex = EX[i]; if (!ex.loaded) continue;
      if (ex.cfg.spin) ex.pivot.rotation.y += ex.cfg.spin * dt;
      if (ex.cfg.float) ex.root.position.y = ex.cfg.position[1] + Math.sin(tGlobal * (ex.cfg.floatFreq || 0.6) + i) * ex.cfg.float;
      if (ex.mixer) ex.mixer.update(dt);
      // visibility by scene range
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
      // label chip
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

    renderer.render(scene, camera);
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
      setP: function (v) { pTarget = clamp(v, 0, 1); pCur = pTarget; if (progressBar) progressBar.style.width = (pCur * 100) + '%'; setChapter(Math.round(pTarget * 7)); },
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
      info: function () { return { p: pCur, pTarget: pTarget, hero: heroRoot.position.toArray(), cam: camera.position.toArray(), fov: camera.fov, scatter: scatterCount, sky: !!scene.background && !!scene.background.isTexture, env: !!scene.environment }; }
    };
  }).catch(function (err) {
    console.error('[world] boot failed', err);
    root.classList.add('no3d');
    var boot = doc.getElementById('boot'); if (boot) boot.textContent = '3D 로드 실패';
    window.__world = { ready: false, error: String(err) };
  });
})();
