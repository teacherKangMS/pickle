/* =====================================================================
   World 02 — 🤍 아이보리 에디토리얼  ·  Sunlit Crimson Plateau & Travertine Ruins
   Art direction: Crimson Desert (Pearl Abyss) — golden-hour plateau, red
   sandstone cliffs, ancient travertine arches & arcades, desert quiver trees,
   sunlit dust haze, ivory / terracotta / bronze palette.
   ALL scenery is real downloaded CC0 assets:
     - Sky + IBL : table_mountain_2_puresky (Poly Haven, CC0) equirect HDRI
     - Terrain   : cracked_red_ground PBR (Poly Haven, CC0) + displaced mesh
     - Cliffs    : namaqualand_cliff_01/02, namaqualand_boulder_03~06,
                   quiver_tree_01/02, dead_quiver_trunk (Poly Haven, CC0)
     - Ruins     : Roman Arch / Ruin Archway / Sand Buried Archway / Aqueduct /
                   Corinthian column set etc (Grab3D, CC0) + Wrenholt arcade (Carve, CC0)
   ===================================================================== */
(function () {
  var T = THREE;
  var W = window.WORLD_CONFIG = {};

  W.id = 'w02';
  W.theme = 'ivory';
  W.background = 0xe8d2b0;
  W.exposure = 1.0;
  W.fov = 34;
  W.far = 900;
  W.dprMax = 1.75;
  W.shadows = true;
  W.fog = { color: 0xd8b388, density: 0.0066 };
  W.scrollDamp = 5.0;

  /* ---------- REAL sky HDRI: high-contrast golden hour (Poly Haven CC0) ---------- */
  W.sky = {
    url: 'vendor/sky/sky02_alt_roll.jpg',
    backgroundIntensity: 0.96
  };

  /* ---------- REAL ground: cracked red plateau clay PBR set on displaced terrain ---------- */
  W.ground = {
    map: 'vendor/textures/g02_diff.jpg',
    normalMap: 'vendor/textures/g02_nor.jpg',
    roughnessMap: 'vendor/textures/g02_arm.jpg',
    size: [440, 600], center: [0, -52], segs: [150, 190],
    repeat: [36, 48], tint: 0xf2e2cd, roughness: 1.0, metalness: 0.0, envIntensity: 0.28, normalScale: 1.15,
    height: function (x, z) {
      var ax = Math.abs(x);
      var s = function (a, b, v) { var t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      var side = s(3.6, 22, ax);
      var n = Math.sin(x * 0.10 + 0.7) * Math.cos(z * 0.065 + 1.1) * 1.5 + Math.sin(x * 0.23 - z * 0.08) * 0.7 + Math.sin(z * 0.14) * 0.7 + Math.cos(x * 0.05 + z * 0.04) * 1.1;
      var y = side * (1.6 + n * 1.05);
      y += s(82, 132, -z) * (4.5 + Math.sin(x * 0.08 + 0.6) * 1.8);
      y += side * Math.sin(x * 0.55 + z * 0.35) * 0.09;
      return Math.max(0, y);
    }
  };

  /* ---------- hero: ivory porcelain automaton + gilded ram skull ---------- */
  W.hero = {
    url: 'vendor/models/hero.glb', maskUrl: 'vendor/models/mask.glb', height: 1.8, runSpeed: 1.28,
    materials: function (ctx, sc) {
      return {
        body: new T.MeshPhysicalMaterial({ color: 0xe9e1d1, roughness: 0.4, metalness: 0.04, clearcoat: 0.72, clearcoatRoughness: 0.3, envMapIntensity: 0.7 }),
        joints: new T.MeshStandardMaterial({ color: 0x7d5330, roughness: 0.34, metalness: 0.9, envMapIntensity: 1.15 })
      };
    },
    maskMaterials: function (ctx, gltf) {
      var nm = null;
      gltf.scene.traverse(function (o) { if (o.isMesh && o.material && o.material.normalMap) nm = o.material.normalMap; });
      if (nm) nm.colorSpace = T.NoColorSpace;
      return {
        material: new T.MeshPhysicalMaterial({
          color: 0xb98a52, metalness: 0.9, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.35,
          envMapIntensity: 1.45, normalMap: nm, normalScale: new T.Vector2(0.9, 0.9)
        })
      };
    },
    maskPlace: { h: 0.335, x: 0, y: 0.115, z: 0.115, rx: 0.0, ry: 0, rz: 0 },
    ribbons: [
      /* terracotta silk scarf */
      { anchor: [0.06, 0.40, -0.12], side: 0.09, length: 1.45, width0: 0.115, width1: 0.022, droop: 0.42, lift: 0.10, amp: 0.15, freq: 8.5, speed: 6.0, color: 0xb0512c, roughness: 0.62, metalness: 0.08, opacity: 0.95, yawOffset: 0.40 },
      { anchor: [0.11, 0.37, -0.12], side: 0.16, length: 1.1, width0: 0.075, width1: 0.02, droop: 0.30, lift: 0.04, amp: 0.13, freq: 9.5, speed: 7.2, color: 0xd8c8a8, roughness: 0.6, metalness: 0.05, opacity: 0.92, yawOffset: 0.62 },
      /* warm light wings (additive) */
      { anchor: [-0.17, 0.50, -0.13], side: -0.04, length: 2.2, width0: 0.18, width1: 0.015, droop: 0.35, lift: 0.22, amp: 0.10, freq: 6.5, speed: 8.5, color: 0xffd9a0, emissive: 0xffb86b, emissiveIntensity: 0.9, additive: true, opacity: 0.0, sideSign: -1, flare: 0.40, depthWrite: false, renderOrder: 4 },
      { anchor: [0.17, 0.50, -0.13], side: 0.04, length: 2.2, width0: 0.18, width1: 0.015, droop: 0.35, lift: 0.22, amp: 0.10, freq: 6.5, speed: 8.5, color: 0xffd9a0, emissive: 0xffb86b, emissiveIntensity: 0.9, additive: true, opacity: 0.0, sideSign: 1, flare: 0.40, depthWrite: false, renderOrder: 4 }
    ]
  };

  /* ---------- 8-stop promenade choreography ---------- */
  W.stops = [
    /* 00 cover  */ { hero: [0.0, 0.00, 6.0],    cam: [-2.35, 1.22, 10.9],   look: [-1.02, 1.04, 0.0], fov: 32 },
    /* 01 ask    */ { hero: [-0.4, 0.00, 1.2],   cam: [-2.20, 1.55, 6.5],    look: [1.10, 0.95, -2.2], fov: 35 },
    /* 02 proof  */ { hero: [0.3, 0.00, -8.4],   cam: [-2.50, 1.72, -2.0],   look: [-1.20, 0.95, -4.2], fov: 37 },
    /* 03 turn   */ { hero: [0.8, 0.00, -19.0],  cam: [2.90, 1.88, -13.8],   look: [1.35, 0.92, -4.4], fov: 38 },
    /* 04 leap   */ { hero: [-0.3, 3.35, -29.6], cam: [-2.25, 1.08, -25.2],  look: [0.72, 0.92, -0.4], fov: 41 },
    /* 05 glide  */ { hero: [0.4, 4.55, -41.5],  cam: [2.30, 5.05, -37.4],   look: [-1.25, 0.82, -4.4], fov: 38 },
    /* 06 fly    */ { hero: [-0.2, 4.85, -54.0], cam: [-2.30, 5.10, -49.6],  look: [1.30, 0.82, -4.4], fov: 40 },
    /* 07 finale */ { hero: [0.0, 0.00, -68.0],  cam: [2.10, 1.28, -61.4],   look: [2.35, 1.10, 0.0], fov: 34 }
  ];

  W.actions = function (p, dt, dP) {
    var s = function (a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    var bump = function (x, a, b, c, d) { return s(a, b, x) * (1 - s(c, d, x)); };
    var turn = s(0.05, 0.15, p);
    var runW = s(0.10, 0.175, p) * (1 - s(0.42, 0.48, p));
    var jumpW = bump(p, 0.44, 0.51, 0.60, 0.67);
    var glideW = s(0.61, 0.69, p) * (1 - s(0.86, 0.95, p));
    var landW = bump(p, 0.93, 0.968, 0.992, 1.02);
    var idx = p * 7, i0 = Math.min(6, Math.floor(idx)), fr = idx - i0;
    var fov = W.stops[i0].fov + (W.stops[i0 + 1].fov - W.stops[i0].fov) * (s(0, 1, fr));
    return {
      turn: turn, runW: runW, jumpW: jumpW, glideW: glideW,
      pitch: jumpW * 0.2 + glideW * 1.24, roll: -0.09 * glideW * Math.sin((p - 0.61) * 13),
      speed: runW * 0.76 + jumpW * 0.55 + glideW * 1.0,
      lean: runW, fov: fov,
      dip: -0.13 * landW, bob: 0.025 * runW, bobFreq: 10.2
    };
  };

  /* =====================================================================
     SCENERY — every mesh below is a real downloaded CC0 GLB
     ===================================================================== */
  function rep(list) { return list.map(function (d) { return { x: d[0], z: d[1], ry: d[2], s: d[3], y: d[4] || 0 }; }); }

  /* travertine cloister arcade along both sides of the promenade */
  var ARC_X = 5.55, ARC_S = 1.5, ARC_STEP = 4 * ARC_S;
  var arcL = [], arcR = [];
  for (var i = 0; i < 13; i++) {
    var z = 4.0 - i * ARC_STEP;
    arcL.push([-ARC_X, z, Math.PI / 2, ARC_S]);
    if (i === 2 || i === 6 || i === 10) continue;
    arcR.push([ARC_X, z, -Math.PI / 2, ARC_S]);
  }

  W.scatter = [
    /* ---- red sandstone cliffs & boulders (Poly Haven namaqualand scans, CC0) ---- */
    { url: 'vendor/scene/namaqualand_cliff_02.glb', tint: 0xfff0de, roughness: 0.94, metalness: 0.0, envIntensity: 0.45,
      instances: rep([[-24.0, -18, 0.55, 1.55], [24.5, -34, -0.55, 1.55], [-25.0, -52, 0.5, 1.65], [25.0, -70, -0.6, 1.55], [-9, -104, 0.15, 2.2], [12, -108, -0.2, 2.0]]) },
    { url: 'vendor/scene/namaqualand_cliff_01.glb', tint: 0xfff2e4, roughness: 0.94, metalness: 0.0, envIntensity: 0.45,
      instances: rep([[-16.2, -6, 0.7, 1.9], [16.4, -20, -0.7, 2.0], [-16.6, -38, 0.65, 2.1], [16.8, -52, -0.7, 1.9], [-16.4, -66, 0.7, 2.0], [17.0, -84, -0.6, 2.0]]) },
    { url: 'vendor/scene/namaqualand_boulder_03.glb', tint: 0xfff1e2, roughness: 0.93, metalness: 0.0, envIntensity: 0.45, castShadow: true, receiveShadow: true,
      instances: rep([[5.7, -14, 0.5, 1.1], [-6.3, -30, 1.2, 1.25], [6.0, -46, 2.1, 1.15], [-5.9, -60, 0.3, 1.2]]) },
    { url: 'vendor/scene/namaqualand_boulder_04.glb', tint: 0xfff1e2, roughness: 0.93, metalness: 0.0, envIntensity: 0.45, castShadow: true, receiveShadow: true,
      instances: rep([[-5.7, -9, 0.8, 1.3], [6.4, -24, 1.9, 1.2], [-6.1, -44, 2.6, 1.25], [6.1, -70, 0.6, 1.3]]) },
    { url: 'vendor/scene/namaqualand_boulder_05.glb', tint: 0xfff1e2, roughness: 0.93, metalness: 0.0, envIntensity: 0.45, castShadow: true, receiveShadow: true,
      instances: rep([[4.6, -19, 0.2, 1.5], [-4.8, -36, 1.1, 1.6], [4.8, -54, 2.0, 1.5], [-4.7, -72, 0.7, 1.6]]) },
    { url: 'vendor/scene/namaqualand_boulder_06.glb', tint: 0xfff1e2, roughness: 0.93, metalness: 0.0, envIntensity: 0.45, castShadow: true, receiveShadow: true,
      instances: rep([[5.0, -8, 0.4, 1.4], [-5.1, -24, 1.5, 1.3], [5.1, -40, 2.2, 1.5], [-5.0, -52, 0.9, 1.4], [5.2, -64, 1.8, 1.5]]) },

    /* ---- desert quiver trees & dead trunks (Poly Haven, CC0) ---- */
    { url: 'vendor/scene/quiver_tree_01.glb', tint: 0xfff4e4, roughness: 0.9, metalness: 0.0, envIntensity: 0.5, castShadow: true, receiveShadow: true,
      instances: rep([[-4.7, -12, 0.3, 1.65], [5.8, -29, 1.2, 1.5], [-5.8, -47, 2.1, 1.75], [5.6, -63, 0.6, 1.55]]) },
    { url: 'vendor/scene/quiver_tree_02.glb', tint: 0xfff4e4, roughness: 0.9, metalness: 0.0, envIntensity: 0.5, castShadow: true, receiveShadow: true,
      instances: rep([[4.5, -4, 0.8, 1.9], [-4.5, -21, 1.7, 1.8], [4.9, -38, 0.2, 1.7], [-4.7, -55, 2.4, 1.9], [4.8, -73, 1.1, 1.8]]) },
    { url: 'vendor/scene/dead_quiver_trunk.glb', tint: 0xd9c3a6, roughness: 0.92, metalness: 0.0, envIntensity: 0.4, castShadow: true,
      instances: rep([[-3.9, -28, 0.5, 1.6], [4.1, -50, 1.4, 1.7], [-4.0, -66, 2.2, 1.6]]) },

    /* ---- travertine cloister arcade (Carve Wrenholt kit, CC0) ---- */
    { url: 'vendor/scene/w_cloister_arcade.glb', tint: 0xdcc5a2, flat: true, roughness: 0.86, metalness: 0.0, envIntensity: 0.38, castShadow: true, receiveShadow: true,
      instances: arcL.concat(arcR).map(function (d) { return { x: d[0], z: d[1], ry: d[2], s: d[3] }; }) },

    /* ---- ancient sandstone ruins (Grab3D Cozy Ancient Ruins kit, CC0 2K PBR) ---- */
    { url: 'vendor/scene/roman_arch.glb', castShadow: true, receiveShadow: true, envIntensity: 0.55,
      instances: rep([[0, -9.6, 0, 1.55]]) },
    { url: 'vendor/scene/aqueduct.glb', castShadow: true, receiveShadow: true, envIntensity: 0.55,
      instances: rep([[-9.6, -50, Math.PI / 2, 1.6], [-9.6, -56.4, Math.PI / 2, 1.6], [-9.6, -62.8, Math.PI / 2, 1.6], [-9.6, -69.2, Math.PI / 2, 1.6], [-9.6, -75.6, Math.PI / 2, 1.6], [9.8, -3, -Math.PI / 2, 1.6], [9.8, -9.4, -Math.PI / 2, 1.6], [9.8, -15.8, -Math.PI / 2, 1.6]]) },
    { url: 'vendor/scene/corinthian_column.glb', castShadow: true, receiveShadow: true, envIntensity: 0.55,
      instances: rep([[-3.9, -15.5, 0.3, 1.45], [3.9, -15.5, 1.9, 1.45], [-3.9, -41, 0.8, 1.45], [3.9, -41, 2.5, 1.45], [-3.9, -58, 1.3, 1.45], [3.9, -58, 0.2, 1.45], [-4.0, -73, 0.6, 1.45], [4.0, -73, 2.2, 1.45]]) },
    { url: 'vendor/scene/broken_column_stump.glb', castShadow: true, receiveShadow: true, envIntensity: 0.55,
      instances: rep([[4.2, -30, 0.9, 1.3], [-4.2, -48, 2.1, 1.2], [4.3, -66, 0.4, 1.3]]) },
    { url: 'vendor/scene/greek_column_set.glb', castShadow: true, receiveShadow: true, envIntensity: 0.55,
      instances: rep([[-7.8, -33, 0.5, 2.6], [7.7, -57, -0.4, 2.6]]) },
    { url: 'vendor/scene/ruin_stairs.glb', castShadow: true, receiveShadow: true, envIntensity: 0.55,
      instances: rep([[-7.8, -25, 0.4, 1.6], [7.7, -46, 2.2, 1.6]]) },

    /* ---- clean travertine ruined arches (Carve Wrenholt kit, CC0) ---- */
    { url: 'vendor/scene/w_ruin_arch.glb', tint: 0xdfc9a6, flat: true, roughness: 0.86, metalness: 0.0, envIntensity: 0.38, castShadow: true, receiveShadow: true,
      instances: rep([[0, 2.0, 0, 1.95], [0, -30, 0, 1.65], [0, -74, 0, 2.0], [0, -88, 0, 2.3]]) }
  ];

  /* =====================================================================
     WORLD RUNTIME: lights, sunlit dust motes, wind streaks (minimal code)
     ===================================================================== */
  W.buildWorld = function (ctx) {
    var scene = ctx.scene;
    var grp = new T.Group(); scene.add(grp);

    /* ---- lights: warm golden sun + sky fill + terracotta bounce ---- */
    var hemi = new T.HemisphereLight(0xfff2de, 0xa8774e, 0.62); scene.add(hemi);
    var sun = new T.DirectionalLight(0xffd9a4, 3.3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 48;
    sun.shadow.camera.left = -7.5; sun.shadow.camera.right = 7.5; sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -4;
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
    scene.add(sun); scene.add(sun.target);
    var bounce = new T.PointLight(0xffdcae, 8, 24, 2); scene.add(bounce);
    var rimWarm = new T.DirectionalLight(0xffc384, 1.4); scene.add(rimWarm); scene.add(rimWarm.target);

    /* ---- sunlit dust motes ---- */
    var pg = new T.BufferGeometry(); var pn = 420, arr = new Float32Array(pn * 3);
    for (var i = 0; i < pn; i++) { arr[i * 3] = (Math.random() - 0.5) * 16; arr[i * 3 + 1] = 0.3 + Math.random() * 7.5; arr[i * 3 + 2] = 8 - Math.random() * 100; }
    pg.setAttribute('position', new T.BufferAttribute(arr, 3));
    var motes = new T.Points(pg, new T.PointsMaterial({ color: 0xffe6bd, size: 0.065, transparent: true, opacity: 0.62, depthWrite: false, sizeAttenuation: true }));
    grp.add(motes);

    /* ---- wind streaks (warm-white) ---- */
    var streakMat = new T.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    var streaks = [];
    for (var k = 0; k < 34; k++) {
      var m = new T.Mesh(new T.BoxGeometry(1, 1, 1), streakMat);
      var len = 1.2 + Math.random() * 2.4;
      m.scale.set(0.012, 0.012, len);
      m.position.set((Math.random() - 0.5) * 10, 0.5 + Math.random() * 6, -Math.random() * 46);
      m.userData.len = len; grp.add(m); streaks.push(m);
    }

    return {
      update: function (t, dt, p, hp, A) {
        sun.position.set(hp.x - 8.5, hp.y + 13.5, hp.z + 7.0); sun.target.position.set(hp.x + 0.4, hp.y + 1.0, hp.z - 0.6);
        bounce.position.set(hp.x + 1.8, hp.y + 1.4, hp.z + 2.4);
        rimWarm.position.set(hp.x + 5.0, hp.y + 3.0, hp.z - 7.0); rimWarm.target.position.set(hp.x, hp.y + 1.1, hp.z);
        motes.position.y = Math.sin(t * 0.15) * 0.35;
        var sp = Math.max(0, Math.min(1, A.speed || 0));
        streakMat.opacity = sp * 0.2 * (0.7 + 0.3 * Math.sin(t * 19));
        for (var s2 = 0; s2 < streaks.length; s2++) {
          var st = streaks[s2];
          st.position.z += sp * dt * (24 + st.userData.len * 7);
          if (st.position.z > hp.z + 8) { st.position.z = hp.z - 50 - Math.random() * 8; st.position.x = hp.x + (Math.random() - 0.5) * 10; st.position.y = 0.4 + Math.random() * 6.5; }
        }
        if (ctx.ribbons) for (var r = 0; r < ctx.ribbons.length; r++) { var rb = ctx.ribbons[r]; if (rb.cfg.additive) rb.mesh.material.opacity = Math.pow(sp, 1.8) * 0.3; }
      }
    };
  };

  /* ---------- raycast-clickable exhibits (Poly Haven CC0 museum artifacts) ---------- */
  W.exhibits = [
    {
      key: 'bust', glb: 'vendor/models/bust.glb', name: '선조의 초상',
      position: [-3.6, 1.9, -17.2], size: 1.5, spin: 0.14, range: [0.06, 0.30], haloColor: 0xffd9a0, haloOpacity: 0.5, haloScale: 2.0, labelY: 1.0, animate: false, rotation: [0, 0.5, 0],
      material: function (m, ctx) { m.envMapIntensity = 0.65; return m; },
      detail: {
        tag: '[EXHIBIT 01 · 초상]',
        title: '[선조의 초상]',
        desc: '[이 유물이 이 세계에서 무엇을 증명하는지 한두 문장으로 적습니다. 실제 에셋: marble_bust_01 (Poly Haven, CC0)]',
        points: ['[포인트 1 — 여기서만 볼 수 있는 디테일]', '[포인트 2 — 숫자나 사건으로 보강]', '[포인트 3 — 다음 장면으로 이어지는 한 줄]'],
        meta: 'marble_bust_01 · Poly Haven · CC0'
      }
    },
    {
      key: 'vase', glb: 'vendor/models/vase.glb', name: '이름 없는 항아리',
      position: [3.5, 1.44, -26.8], size: 1.05, spin: 0.18, range: [0.18, 0.44], haloColor: 0xffd9a0, haloOpacity: 0.5, haloScale: 2.1, labelY: 0.78, animate: false, rotation: [0, 0.2, 0],
      material: function (m, ctx) { m.envMapIntensity = 0.7; return m; },
      detail: {
        tag: '[EXHIBIT 02 · 그릇]',
        title: '[이름 없는 항아리]',
        desc: '[실제 에셋: antique_ceramic_vase_01 (Poly Haven, CC0)] — [유물 설명]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        meta: 'antique_ceramic_vase_01 · Poly Haven · CC0'
      }
    },
    {
      key: 'horse', glb: 'vendor/models/horse.glb', name: '질주하는 청동마',
      position: [-3.6, 1.42, -41.8], size: 1.85, spin: 0.1, range: [0.42, 0.66], haloColor: 0xffd9a0, haloOpacity: 0.52, haloScale: 2.0, labelY: 1.05, animate: false, rotation: [0, -0.5, 0],
      material: function (m, ctx) { m.envMapIntensity = 0.75; return m; },
      detail: {
        tag: '[EXHIBIT 03 · 질주]',
        title: '[질주하는 청동마]',
        desc: '[실제 에셋: horse_statue_01 (Poly Haven, CC0)] — [유물 설명]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        meta: 'horse_statue_01 · Poly Haven · CC0'
      }
    },
    {
      key: 'mirror', glb: 'vendor/models/mirror.glb', name: '거울의 기억',
      position: [3.6, 1.72, -53.2], size: 1.32, spin: 0.12, range: [0.58, 0.86], haloColor: 0xffd9a0, haloOpacity: 0.5, haloScale: 2.1, labelY: 0.95, animate: false, rotation: [0, -0.45, 0],
      material: function (m, ctx) { m.envMapIntensity = 0.85; return m; },
      detail: {
        tag: '[EXHIBIT 04 · 거울]',
        title: '[거울의 기억]',
        desc: '[실제 에셋: ornate_mirror_01 (Poly Haven, CC0)] — [유물 설명]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        meta: 'ornate_mirror_01 · Poly Haven · CC0'
      }
    }
  ];
})();
