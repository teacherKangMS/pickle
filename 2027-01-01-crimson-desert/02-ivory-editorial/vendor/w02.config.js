/* =====================================================================
   World 02 — 🤍 아이보리 에디토리얼  ·  Sunlit Crimson Plateau v2
   Art direction: Crimson Desert (Pearl Abyss) — golden-hour plateau, red
   sandstone cliffs, ancient travertine arches & arcades, desert quiver trees,
   sunlit dust haze, ivory / terracotta / bronze palette.
   v2.0 expansion: arcade stretched to the horizon (z≈-104), distant aqueduct
   colonnades + sandstone canyon walls to z≈-170, quiver-tree groves, golden
   sand-dust ribbons, sunlit sparkles, drifting petals/leaves, HDRI-aligned
   golden god rays, height mist and contact AO.
   ALL scenery is real downloaded CC0 assets:
     - Sky + IBL : evening_road_01_puresky (Poly Haven, CC0) equirect HDRI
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
  W.exposure = 0.975;
  W.fov = 34;
  W.far = 900;
  W.dprMax = 1.75;
  W.shadows = true;
  W.fog = { color: 0xd4ae80, density: 0.0062 };
  W.scrollDamp = 5.0;

  /* ---------- v2 post pass: ACES + micro grade + IGN dithering ---------- */
  W.post = {
    dither: 1.35, contrast: 1.1, saturation: 1.1,
    lift: [0.0, 0.0, 0.0], gain: [1.01, 1.0, 0.98], vignette: 0.22
  };

  /* ---------- v2 camera feel ---------- */
  W.cam = { fovKick: 1.4 };

  /* ---------- REAL sky HDRI: high-contrast golden hour (Poly Haven CC0) → graded + PMREM ---------- */
  W.sky = {
    url: 'vendor/sky/sky02_alt_roll.jpg',
    backgroundIntensity: 0.98,
    grade: {
      contrast: 1.15, saturation: 1.24, exposure: 0.985, gain: [1.025, 1.0, 0.955],
      coolShadows: 0.0, warmHighlights: 0.6,
      sunBloom: 0.32, bloomColor: [1.0, 0.82, 0.55], bloomRadius: 0.17,
      horizonGlow: { v: 0.47, rgb: [255, 210, 150], alpha: 0.06 }
    }
  };

  /* ---------- REAL ground: cracked red plateau clay PBR set on displaced terrain ---------- */
  W.ground = {
    map: 'vendor/textures/g02_diff.jpg',
    normalMap: 'vendor/textures/g02_nor.jpg',
    roughnessMap: 'vendor/textures/g02_arm.jpg',
    size: [440, 600], center: [0, -52], segs: [150, 190],
    repeat: [36, 48], tint: 0xf2e2cd, roughness: 1.0, metalness: 0.0, envIntensity: 0.3, normalScale: 1.35,
    detailFreq: 1.2, detailRough: 0.3, detailNormal: 0.6,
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
    strideRun: 8.0, strideWalk: 1.7,
    materials: function (ctx, sc) {
      var body = new T.MeshPhysicalMaterial({ color: 0xe9e1d1, roughness: 0.36, metalness: 0.04, clearcoat: 0.8, clearcoatRoughness: 0.24, envMapIntensity: 0.88 });
      ctx.addFresnel(body, { color: 0xffd2a0, power: 2.8, intensity: 0.5 });
      var joints = new T.MeshStandardMaterial({ color: 0x7d5330, roughness: 0.3, metalness: 0.92, envMapIntensity: 1.35 });
      ctx.addFresnel(joints, { color: 0xffc27a, power: 2.65, intensity: 0.45 });
      return { body: body, joints: joints };
    },
    maskMaterials: function (ctx, gltf) {
      var nm = null;
      gltf.scene.traverse(function (o) { if (o.isMesh && o.material && o.material.normalMap) nm = o.material.normalMap; });
      if (nm) nm.colorSpace = T.NoColorSpace;
      var mat = new T.MeshPhysicalMaterial({
        color: 0xb98a52, metalness: 0.92, roughness: 0.27, clearcoat: 0.5, clearcoatRoughness: 0.28,
        envMapIntensity: 1.65, normalMap: nm, normalScale: new T.Vector2(0.9, 0.9)
      });
      ctx.addFresnel(mat, { color: 0xffd093, power: 2.25, intensity: 0.6 });
      return { material: mat };
    },
    maskPlace: { h: 0.335, x: 0, y: 0.115, z: 0.115, rx: 0.0, ry: 0, rz: 0 },
    ribbons: [
      { anchor: [0.06, 0.40, -0.12], side: 0.09, length: 1.45, width0: 0.115, width1: 0.022, droop: 0.42, lift: 0.10, amp: 0.15, freq: 8.5, speed: 6.0, color: 0xb0512c, roughness: 0.62, metalness: 0.08, opacity: 0.95, yawOffset: 0.40 },
      { anchor: [0.11, 0.37, -0.12], side: 0.16, length: 1.1, width0: 0.075, width1: 0.02, droop: 0.30, lift: 0.04, amp: 0.13, freq: 9.5, speed: 7.2, color: 0xd8c8a8, roughness: 0.6, metalness: 0.05, opacity: 0.92, yawOffset: 0.62 },
      { anchor: [-0.17, 0.50, -0.13], side: -0.04, length: 2.2, width0: 0.18, width1: 0.015, droop: 0.35, lift: 0.22, amp: 0.10, freq: 6.5, speed: 8.5, color: 0xffd9a0, emissive: 0xffb86b, emissiveIntensity: 0.9, additive: true, opacity: 0.0, sideSign: -1, flare: 0.40, depthWrite: false, renderOrder: 4 },
      { anchor: [0.17, 0.50, -0.13], side: 0.04, length: 2.2, width0: 0.18, width1: 0.015, droop: 0.35, lift: 0.22, amp: 0.10, freq: 6.5, speed: 8.5, color: 0xffd9a0, emissive: 0xffb86b, emissiveIntensity: 0.9, additive: true, opacity: 0.0, sideSign: 1, flare: 0.40, depthWrite: false, renderOrder: 4 }
    ]
  };

  /* ---------- 8-stop promenade choreography (v2: golden reveal → chase → low-angle leap → wide horizon glide → finale) ---------- */
  W.stops = [
    /* 00 cover  */ { hero: [0.0, 0.00, 6.0],    cam: [-2.36, 1.23, 10.9],   look: [-1.02, 1.05, 0.0], fov: 32 },
    /* 01 ask    */ { hero: [-0.4, 0.00, 1.2],   cam: [-2.20, 1.55, 6.5],    look: [1.10, 0.95, -2.2], fov: 35 },
    /* 02 proof  */ { hero: [0.3, 0.00, -8.4],   cam: [-2.50, 1.72, -2.0],   look: [-1.20, 0.95, -4.2], fov: 37 },
    /* 03 turn   */ { hero: [0.8, 0.00, -19.0],  cam: [2.90, 1.88, -13.8],   look: [1.35, 0.92, -4.4], fov: 38 },
    /* 04 leap   */ { hero: [-0.3, 3.35, -29.6], cam: [-2.04, 0.94, -25.5],  look: [0.70, 1.02, -0.4], fov: 42 },
    /* 05 glide  */ { hero: [0.4, 4.55, -41.5],  cam: [2.34, 5.40, -37.2],   look: [-1.25, 0.84, -4.4], fov: 40 },
    /* 06 fly    */ { hero: [-0.2, 4.85, -54.0], cam: [-2.38, 5.44, -49.4],  look: [1.30, 0.84, -4.4], fov: 42 },
    /* 07 finale */ { hero: [0.0, 0.00, -68.0],  cam: [2.24, 1.30, -62.4],   look: [2.35, 1.14, 0.0], fov: 34 }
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

  /* travertine cloister arcade along both sides of the promenade (v2: 19 bays to z≈-104) */
  var ARC_X = 5.55, ARC_S = 1.5, ARC_STEP = 4 * ARC_S;
  var arcL = [], arcR = [];
  for (var i = 0; i < 19; i++) {
    var z = 4.0 - i * ARC_STEP;
    arcL.push([-ARC_X, z, Math.PI / 2, ARC_S]);
    if (i % 4 === 2) continue;
    arcR.push([ARC_X, z, -Math.PI / 2, ARC_S]);
  }

  /* distant aqueduct rows (v2) */
  var aqInst = [];
  for (var aq = 0; aq < 6; aq++) aqInst.push([-9.6, -82.0 - aq * 6.4, Math.PI / 2, 1.75]);
  for (var ar = 0; ar < 5; ar++) aqInst.push([9.8, -21.8 - ar * 6.4, -Math.PI / 2, 1.7]);
  for (var af = 0; af < 4; af++) aqInst.push([-9.8, -118.0 - af * 7.0, Math.PI / 2, 2.1]);

  W.scatter = [
    /* ---- red sandstone cliffs & boulders (Poly Haven namaqualand scans, CC0) ---- */
    { url: 'vendor/scene/namaqualand_cliff_02.glb', tint: 0xfff0de, roughness: 0.94, metalness: 0.0, envIntensity: 0.5, detail: { freq: 0.9, roughAmp: 0.3, normalAmp: 0.85 },
      instances: rep([[-24.0, -18, 0.55, 1.55], [24.5, -34, -0.55, 1.55], [-25.0, -52, 0.5, 1.65], [25.0, -70, -0.6, 1.55], [-9, -104, 0.15, 2.2], [12, -108, -0.2, 2.0],
        [-30, -94, 0.5, 2.3], [31, -108, -0.55, 2.4], [-31, -126, 0.5, 2.6], [32, -140, -0.55, 2.7], [-30, -156, 0.45, 2.9], [31, -166, -0.5, 3.0], [-14, -148, 0.15, 2.8], [17, -154, -0.2, 2.8]]) },
    { url: 'vendor/scene/namaqualand_cliff_01.glb', tint: 0xfff2e4, roughness: 0.94, metalness: 0.0, envIntensity: 0.5, detail: { freq: 1.0, roughAmp: 0.3, normalAmp: 0.85 },
      instances: rep([[-16.2, -6, 0.7, 1.9], [16.4, -20, -0.7, 2.0], [-16.6, -38, 0.65, 2.1], [16.8, -52, -0.7, 1.9], [-16.4, -66, 0.7, 2.0], [17.0, -84, -0.6, 2.0],
        [-20, -100, 0.6, 2.4], [20.5, -112, -0.65, 2.5], [-20, -134, 0.6, 2.7], [21, -146, -0.6, 2.8], [-20.5, -162, 0.55, 3.0], [20.5, -168, -0.6, 3.0]]) },
    { url: 'vendor/scene/namaqualand_boulder_03.glb', tint: 0xfff1e2, roughness: 0.93, metalness: 0.0, envIntensity: 0.48, castShadow: true, receiveShadow: true, detail: { freq: 1.5, roughAmp: 0.28, normalAmp: 0.7 },
      instances: rep([[5.7, -14, 0.5, 1.1], [-6.3, -30, 1.2, 1.25], [6.0, -46, 2.1, 1.15], [-5.9, -60, 0.3, 1.2], [6.1, -78, 1.3, 1.2], [-6.0, -88, 2.0, 1.25], [11.4, -40, 0.4, 1.5]]) },
    { url: 'vendor/scene/namaqualand_boulder_04.glb', tint: 0xfff1e2, roughness: 0.93, metalness: 0.0, envIntensity: 0.48, castShadow: true, receiveShadow: true, detail: { freq: 1.6, roughAmp: 0.28, normalAmp: 0.7 },
      instances: rep([[-5.7, -9, 0.8, 1.3], [6.4, -24, 1.9, 1.2], [-6.1, -44, 2.6, 1.25], [6.1, -70, 0.6, 1.3], [-6.2, -82, 1.5, 1.3], [11.8, -62, 2.4, 1.5], [-11.6, -52, 0.7, 1.5]]) },
    { url: 'vendor/scene/namaqualand_boulder_05.glb', tint: 0xfff1e2, roughness: 0.93, metalness: 0.0, envIntensity: 0.48, castShadow: true, receiveShadow: true, detail: { freq: 1.5, roughAmp: 0.28, normalAmp: 0.7 },
      instances: rep([[4.6, -19, 0.2, 1.5], [-4.8, -36, 1.1, 1.6], [4.8, -54, 2.0, 1.5], [-4.7, -72, 0.7, 1.6], [4.9, -84, 1.6, 1.55], [-12.0, -46, 0.3, 1.8], [12.2, -72, 1.9, 1.7]]) },
    { url: 'vendor/scene/namaqualand_boulder_06.glb', tint: 0xfff1e2, roughness: 0.93, metalness: 0.0, envIntensity: 0.48, castShadow: true, receiveShadow: true, detail: { freq: 1.6, roughAmp: 0.28, normalAmp: 0.7 },
      instances: rep([[5.0, -8, 0.4, 1.4], [-5.1, -24, 1.5, 1.3], [5.1, -40, 2.2, 1.5], [-5.0, -52, 0.9, 1.4], [5.2, -64, 1.8, 1.5], [-5.1, -80, 0.2, 1.4], [5.3, -90, 2.5, 1.5]]) },

    /* ---- desert quiver trees & dead trunks (Poly Haven, CC0) — v2: outer groves ---- */
    { url: 'vendor/scene/quiver_tree_01.glb', tint: 0xfff4e4, roughness: 0.9, metalness: 0.0, envIntensity: 0.52, castShadow: true, receiveShadow: true,
      instances: rep([[-4.7, -12, 0.3, 1.65], [5.8, -29, 1.2, 1.5], [-5.8, -47, 2.1, 1.75], [5.6, -63, 0.6, 1.55], [-5.7, -79, 1.4, 1.65], [9.6, -20, 0.9, 1.9], [-9.8, -36, 2.3, 2.0], [10.2, -56, 0.2, 1.95], [-10.0, -72, 1.2, 2.0], [10.4, -88, 0.5, 2.0]]) },
    { url: 'vendor/scene/quiver_tree_02.glb', tint: 0xfff4e4, roughness: 0.9, metalness: 0.0, envIntensity: 0.52, castShadow: true, receiveShadow: true,
      instances: rep([[4.5, -4, 0.8, 1.9], [-4.5, -21, 1.7, 1.8], [4.9, -38, 0.2, 1.7], [-4.7, -55, 2.4, 1.9], [4.8, -73, 1.1, 1.8], [-4.9, -86, 0.4, 1.85], [-9.4, -28, 0.5, 2.1], [9.8, -44, 1.8, 2.05], [-10.2, -64, 2.6, 2.1], [9.9, -80, 0.7, 2.05]]) },
    { url: 'vendor/scene/dead_quiver_trunk.glb', tint: 0xd9c3a6, roughness: 0.92, metalness: 0.0, envIntensity: 0.42, castShadow: true,
      instances: rep([[-3.9, -28, 0.5, 1.6], [4.1, -50, 1.4, 1.7], [-4.0, -66, 2.2, 1.6], [4.0, -80, 0.9, 1.7], [-8.8, -44, 1.9, 1.8], [9.2, -68, 0.3, 1.8]]) },

    /* ---- travertine cloister arcade (Carve Wrenholt kit, CC0) ---- */
    { url: 'vendor/scene/w_cloister_arcade.glb', tint: 0xdcc5a2, flat: true, roughness: 0.86, metalness: 0.0, envIntensity: 0.42, castShadow: true, receiveShadow: true, detail: { freq: 1.8, roughAmp: 0.28, normalAmp: 0.55 },
      instances: arcL.concat(arcR).map(function (d) { return { x: d[0], z: d[1], ry: d[2], s: d[3] }; }) },

    /* ---- ancient sandstone ruins (Grab3D Cozy Ancient Ruins kit, CC0 2K PBR) ---- */
    { url: 'vendor/scene/roman_arch.glb', castShadow: true, receiveShadow: true, envIntensity: 0.58, detail: { freq: 1.4, roughAmp: 0.28, normalAmp: 0.65 },
      instances: rep([[0, -9.6, 0, 1.55], [0, -108, 0, 2.3]]) },
    { url: 'vendor/scene/aqueduct.glb', castShadow: true, receiveShadow: true, envIntensity: 0.58, detail: { freq: 1.2, roughAmp: 0.26, normalAmp: 0.6 },
      instances: rep(aqInst) },
    { url: 'vendor/scene/corinthian_column.glb', castShadow: true, receiveShadow: true, envIntensity: 0.58, detail: { freq: 1.9, roughAmp: 0.28, normalAmp: 0.6 },
      instances: rep([[-3.9, -15.5, 0.3, 1.45], [3.9, -15.5, 1.9, 1.45], [-3.9, -41, 0.8, 1.45], [3.9, -41, 2.5, 1.45], [-3.9, -58, 1.3, 1.45], [3.9, -58, 0.2, 1.45], [-4.0, -73, 0.6, 1.45], [4.0, -73, 2.2, 1.45],
        [-4.0, -86, 0.9, 1.5], [4.0, -86, 1.7, 1.5], [-11.5, -34, 0.2, 1.9], [11.5, -50, 1.4, 1.9], [-11.8, -70, 2.0, 2.0], [11.8, -86, 0.8, 2.0], [-12.0, -104, 0.5, 2.2], [12.0, -112, 1.8, 2.2]]) },
    { url: 'vendor/scene/broken_column_stump.glb', castShadow: true, receiveShadow: true, envIntensity: 0.58, detail: { freq: 2.0, roughAmp: 0.28, normalAmp: 0.6 },
      instances: rep([[4.2, -30, 0.9, 1.3], [-4.2, -48, 2.1, 1.2], [4.3, -66, 0.4, 1.3], [-4.2, -78, 1.6, 1.3], [4.1, -88, 2.4, 1.3]]) },
    { url: 'vendor/scene/greek_column_set.glb', castShadow: true, receiveShadow: true, envIntensity: 0.58, detail: { freq: 1.5, roughAmp: 0.26, normalAmp: 0.6 },
      instances: rep([[-7.8, -33, 0.5, 2.6], [7.7, -57, -0.4, 2.6], [-8.4, -82, 0.3, 2.9], [8.2, -96, -0.5, 2.9], [-13.5, -120, 0.2, 3.3], [13.8, -130, -0.3, 3.4]]) },
    { url: 'vendor/scene/ruin_stairs.glb', castShadow: true, receiveShadow: true, envIntensity: 0.58, detail: { freq: 1.6, roughAmp: 0.26, normalAmp: 0.6 },
      instances: rep([[-7.8, -25, 0.4, 1.6], [7.7, -46, 2.2, 1.6], [-7.9, -70, 1.0, 1.7], [7.8, -84, 2.6, 1.7]]) },

    /* ---- clean travertine ruined arches (Carve Wrenholt kit, CC0) ---- */
    { url: 'vendor/scene/w_ruin_arch.glb', tint: 0xdfc9a6, flat: true, roughness: 0.86, metalness: 0.0, envIntensity: 0.42, castShadow: true, receiveShadow: true, detail: { freq: 2.0, roughAmp: 0.28, normalAmp: 0.55 },
      instances: rep([[0, 2.0, 0, 1.95], [0, -30, 0, 1.65], [0, -74, 0, 2.0], [0, -88, 0, 2.3], [0, -122, 0, 2.6], [-14, -92, Math.PI / 2, 2.0], [14, -104, -Math.PI / 2, 2.1], [-15, -112, Math.PI / 2, 2.2], [15, -124, -Math.PI / 2, 2.3]]) }
  ];

  /* =====================================================================
     v2 WORLD RUNTIME: lights, sunlit dust ribbon + sparkles + petals,
     layered warm mist, golden god rays and contact AO
     ===================================================================== */
  W.buildWorld = function (ctx) {
    var scene = ctx.scene;
    var grp = new T.Group(); scene.add(grp);

    /* ---- lights: warm golden sun + sky fill + terracotta bounce + HDRI-aligned rim ---- */
    var hemi = new T.HemisphereLight(0xfff2de, 0x9c6a42, 0.38); scene.add(hemi);
    var sun = new T.DirectionalLight(0xffd9a4, 3.6);
    sun.castShadow = true;
    /* (2) 2048×2048 PCFSoft shadow map with fine-tuned bias / normalBias */
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 56;
    sun.shadow.camera.left = -8.5; sun.shadow.camera.right = 8.5; sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -4.5;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.2;
    scene.add(sun); scene.add(sun.target);
    var bounce = new T.PointLight(0xffdcae, 8, 26, 2); scene.add(bounce);
    var rimWarm = new T.DirectionalLight(0xffc384, 1.25); scene.add(rimWarm); scene.add(rimWarm.target);
    var sunRim = new T.DirectionalLight(0xffc27a, 1.25); scene.add(sunRim); scene.add(sunRim.target);

    /* ---- (7) GPU drift artifact fields ---- */
    /* 1) golden sand-dust ribbon streams (coherent ribbon seeding + wave flow) */
    var ribbonDefs = [
      { x: -2.6, x0: -3.4, x1: -1.8, y: 1.55, spreadX: 1.5, spreadY: 0.7, ampY: 0.55, waves: 2.2, phase: 0.4, z0: 6, z1: -80, width: 0.62, speed: 0.18, opacity: 0.27 },
      { x: 2.2, x0: 1.2, x1: 3.2, y: 2.25, spreadX: 1.7, spreadY: 0.85, ampY: 0.7, waves: 1.8, phase: 2.1, z0: 2, z1: -84, width: 0.78, speed: 0.15, opacity: 0.26 },
      { x: -1.0, x0: -1.9, x1: -0.2, y: 0.95, spreadX: 1.25, spreadY: 0.55, ampY: 0.45, waves: 2.6, phase: 4.0, z0: -6, z1: -88, width: 0.5, speed: 0.22, opacity: 0.22 },
      { x: 3.3, x0: 2.2, x1: 4.4, y: 3.15, spreadX: 2.0, spreadY: 1.0, ampY: 0.8, waves: 1.5, phase: 1.2, z0: -14, z1: -90, width: 0.88, speed: 0.13, opacity: 0.2 }
    ];
    ctx.createDustRibbons({ color: 0xffd08a, hdr: 1.45, ribbons: ribbonDefs });
    ctx.createDriftField({
      mode: 'flow', ribbons: ribbonDefs, box: { x: [-9, 9], y: [0.3, 6.5], z: [-90, 10] },
      count: 700, size: 0.08, swirl: 0.32, freq: 1.05, wind: [0.0, 0.035, -2.6],
      ribbonWave: 1.35, waveAmp: 0.5,
      texture: 'dust', color: 0xffc878, opacity: 0.78, hdr: 1.65, additive: true, maxPx: 48, renderOrder: 6
    });
    /* 2) sunlit reflective dust / sparkle motes */
    ctx.createDriftField({
      mode: 'flow', box: { x: [-13, 13], y: [0.3, 8.5], z: [-88, 14] },
      count: 300, size: 0.054, swirl: 0.55, freq: 1.3, wind: [0.35, 0.08, -0.55],
      ribbonWave: 0.4, waveAmp: 0.25,
      texture: 'spark', color: 0xffe9bc, opacity: 0.78, hdr: 1.85, additive: true, twinkle: true, maxPx: 48, renderOrder: 7
    });
    /* 3) drifting dry petals + leaves */
    ctx.createDriftField({
      mode: 'flow', box: { x: [-10, 10], y: [0.35, 6.8], z: [-82, 12] },
      count: 190, size: 0.2, swirl: 0.9, freq: 0.8, wind: [1.15, -0.2, -0.85],
      ribbonWave: 0.7, waveAmp: 0.4,
      texture: 'petal', color: 0xffffff, opacity: 0.96, hdr: 0.95, additive: false, maxPx: 92, renderOrder: 5
    });
    ctx.createDriftField({
      mode: 'flow', box: { x: [-11, 11], y: [0.5, 7.2], z: [-78, 10] },
      count: 70, size: 0.24, swirl: 1.0, freq: 0.7, wind: [1.3, -0.26, -0.7],
      ribbonWave: 0.8, waveAmp: 0.45,
      texture: 'leaf', color: 0xffffff, opacity: 0.94, hdr: 0.9, additive: false, maxPx: 96, renderOrder: 5
    });

    /* ---- (5) layered warm height mist ---- */
    ctx.createMist({
      color: 0xffe3bd, near: 11, far: 34,
      layers: [
        { y: 0.14, opacity: 0.13, w: 76, d: 136, z: -34, repeatX: 3.0, repeatZ: 3.0, speedX: 0.014, speedZ: 0.022, color: 0xf3d8ae },
        { y: 0.36, opacity: 0.085, w: 84, d: 144, z: -40, repeatX: 2.5, repeatZ: 2.7, speedX: -0.01, speedZ: 0.018, color: 0xf5dcb8 },
        { y: 0.68, opacity: 0.05, w: 90, d: 152, z: -48, repeatX: 2.1, repeatZ: 2.3, speedX: 0.008, speedZ: 0.014, color: 0xf7e0c0 },
        { y: 1.05, opacity: 0.028, w: 96, d: 160, z: -54, repeatX: 1.8, repeatZ: 2.0, speedX: -0.006, speedZ: 0.01, color: 0xfae8cc }
      ]
    });

    /* ---- (10) contact AO under arcades, arches, trees, columns ---- */
    var aoSpots = [];
    for (var ci = 0; ci < 19; ci += 2) {
      var zz = 4.0 - ci * ARC_STEP;
      aoSpots.push({ x: -ARC_X, z: zz, w: 2.8, d: 4.4, opacity: 0.24 });
      if (ci % 4 !== 2) aoSpots.push({ x: ARC_X, z: zz, w: 2.8, d: 4.4, opacity: 0.22 });
    }
    var archZ = [2.0, -9.6, -30, -74, -88, -108];
    for (var ai = 0; ai < archZ.length; ai++) aoSpots.push({ x: 0, z: archZ[ai], w: 6.2, d: 4.0, opacity: 0.3 });
    var treePos = [[-4.7, -12], [4.5, -4], [-4.5, -21], [5.8, -29], [-5.8, -47], [5.6, -63], [-4.7, -55], [4.9, -38], [4.8, -73], [-9.8, -36], [10.2, -56]];
    for (var ti = 0; ti < treePos.length; ti++) aoSpots.push({ x: treePos[ti][0], z: treePos[ti][1], w: 2.6, d: 2.6, opacity: 0.34 });
    var colPos = [[-3.9, -15.5], [3.9, -15.5], [-3.9, -41], [3.9, -41], [-3.9, -58], [3.9, -58], [-4.0, -73], [4.0, -73], [7.7, -57], [-7.8, -33]];
    for (var cp = 0; cp < colPos.length; cp++) aoSpots.push({ x: colPos[cp][0], z: colPos[cp][1], w: 1.7, d: 1.7, opacity: 0.3 });
    ctx.createContactAO({ heroOpacity: 0.55, heroColor: 0x2a1a10, heroW: 2.15, heroD: 1.65, spots: aoSpots });

    /* ---- (8) HDRI-sun aligned golden god rays, built once the sun angle is measured ---- */
    var godRays = null;
    var sunVec = new T.Vector3(0.36, 0.27, -0.9).normalize();

    return {
      update: function (t, dt, p, hp, A) {
        /* warm key light (shadow caster) stays slightly camera-side for sculpting */
        sun.position.set(hp.x - 7.4, hp.y + 12.4, hp.z + 8.2); sun.target.position.set(hp.x + 0.4, hp.y + 1.0, hp.z - 0.6);
        bounce.position.set(hp.x + 1.8, hp.y + 1.4, hp.z + 2.4);
        rimWarm.position.set(hp.x + 5.0, hp.y + 3.0, hp.z - 7.2); rimWarm.target.position.set(hp.x, hp.y + 1.1, hp.z);
        /* HDRI-aligned sun rim (1): low golden-hour backlight from the real sun azimuth */
        sunRim.position.set(hp.x + sunVec.x * 17.0, hp.y + Math.max(3.2, sunVec.y * 17.0 + 2.2), hp.z + sunVec.z * 17.0);
        sunRim.target.position.set(hp.x, hp.y + 1.5, hp.z);
        /* gentle sun-bounce shimmer */
        bounce.intensity = 8 + Math.sin(t * 1.7) * 0.45;
        var sp = Math.max(0, Math.min(1, A.speed || 0));
        if (ctx.ribbons) for (var r = 0; r < ctx.ribbons.length; r++) { var rb = ctx.ribbons[r]; if (rb.cfg.additive) rb.mesh.material.opacity = Math.pow(sp, 1.8) * 0.3; }
      },
      setSun: function (sunInfo) {
        if (sunInfo && sunInfo.dir) sunVec.set(sunInfo.dir.x, sunInfo.dir.y, sunInfo.dir.z).normalize();
        if (godRays) return;
        godRays = ctx.createGodRays({
          dir: [sunVec.x, sunVec.y, sunVec.z], lift: 0.9,
          color: 0xffdfa6, hdr: 1.5, streak: 0.26,
          beams: [
            { x: -2.0, y: 6.1, z: -6, len: 12, rTop: 0.22, rBot: 1.18, opacity: 0.14 },
            { x: 2.6, y: 6.2, z: -22, len: 12, rTop: 0.22, rBot: 1.2, opacity: 0.13 },
            { x: -2.6, y: 6.4, z: -40, len: 13, rTop: 0.22, rBot: 1.22, opacity: 0.12 },
            { x: 2.2, y: 6.4, z: -56, len: 13, rTop: 0.22, rBot: 1.22, opacity: 0.11 },
            { x: -1.8, y: 6.1, z: -70, len: 12, rTop: 0.2, rBot: 1.15, opacity: 0.09 }
          ]
        });
      }
    };
  };

  /* ---------- raycast-clickable exhibits (Poly Haven CC0 museum artifacts) ---------- */
  W.exhibits = [
    {
      key: 'bust', glb: 'vendor/models/bust.glb', name: '선조의 초상',
      position: [-3.6, 1.9, -17.2], size: 1.5, spin: 0.14, range: [0.06, 0.30], haloColor: 0xffd9a0, haloOpacity: 0.5, haloScale: 2.0, labelY: 1.0, animate: false, rotation: [0, 0.5, 0],
      material: function (m, ctx) {
        var p = ctx.upgradePhysical(m, { clearcoat: 0.4, clearcoatRoughness: 0.3, roughness: 0.44, envMapIntensity: 0.72 });
        ctx.addFresnel(p, { color: 0xffe2b8, power: 2.9, intensity: 0.36 });
        return p;
      },
      detail: {
        tag: '[EXHIBIT 01 · 초상]',
        title: '[선조의 초상]',
        desc: '[이 유물이 이 세계에서 무엇을 증명하는지 한두 문장으로 적습니다. 실제 에셋: marble_bust_01 (Poly Haven, CC0)]',
        points: ['[포인트 1 — 여기서만 볼 수 있는 디테일]', '[포인트 2 — 숫자나 사건으로 보강]', '[포인트 3 — 다음 장면으로 이어지는 한 줄]'],
        lore: '[세계관 기록] [햇빛이 가장 오래 머무는 회랑에 세워진, 이름을 잃은 선조의 얼굴.]',
        meta: 'marble_bust_01 · Poly Haven · CC0'
      }
    },
    {
      key: 'vase', glb: 'vendor/models/vase.glb', name: '이름 없는 항아리',
      position: [3.5, 1.44, -26.8], size: 1.05, spin: 0.18, range: [0.18, 0.44], haloColor: 0xffd9a0, haloOpacity: 0.5, haloScale: 2.1, labelY: 0.78, animate: false, rotation: [0, 0.2, 0],
      material: function (m, ctx) {
        var p = ctx.upgradePhysical(m, { clearcoat: 0.72, clearcoatRoughness: 0.22, envMapIntensity: 0.78 });
        ctx.addFresnel(p, { color: 0xffd3a0, power: 2.8, intensity: 0.36 });
        return p;
      },
      detail: {
        tag: '[EXHIBIT 02 · 그릇]',
        title: '[이름 없는 항아리]',
        desc: '[실제 에셋: antique_ceramic_vase_01 (Poly Haven, CC0)] — [유물 설명]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        lore: '[세계관 기록] [대홍수 이전의 붉은 흙으로 빚어졌다고 전해지는 항아리.]',
        meta: 'antique_ceramic_vase_01 · Poly Haven · CC0'
      }
    },
    {
      key: 'horse', glb: 'vendor/models/horse.glb', name: '질주하는 청동마',
      position: [-3.6, 1.42, -41.8], size: 1.85, spin: 0.1, range: [0.42, 0.66], haloColor: 0xffd9a0, haloOpacity: 0.52, haloScale: 2.0, labelY: 1.05, animate: false, rotation: [0, -0.5, 0],
      material: function (m, ctx) {
        var p = ctx.upgradePhysical(m, { clearcoat: 0.45, clearcoatRoughness: 0.22, metalness: Math.max(0.75, m.metalness || 0), envMapIntensity: 0.85 });
        ctx.addFresnel(p, { color: 0xffd9a6, power: 2.6, intensity: 0.42 });
        return p;
      },
      detail: {
        tag: '[EXHIBIT 03 · 질주]',
        title: '[질주하는 청동마]',
        desc: '[실제 에셋: horse_statue_01 (Poly Haven, CC0)] — [유물 설명]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        lore: '[세계관 기록] [황금 시간이 시작될 때마다 사막 너머를 향해 고개를 든다.]',
        meta: 'horse_statue_01 · Poly Haven · CC0'
      }
    },
    {
      key: 'mirror', glb: 'vendor/models/mirror.glb', name: '거울의 기억',
      position: [3.6, 1.72, -53.2], size: 1.32, spin: 0.12, range: [0.58, 0.86], haloColor: 0xffd9a0, haloOpacity: 0.5, haloScale: 2.1, labelY: 0.95, animate: false, rotation: [0, -0.45, 0],
      material: function (m, ctx) {
        var p = ctx.upgradePhysical(m, { clearcoat: 0.92, clearcoatRoughness: 0.1, roughness: 0.18, metalness: Math.max(0.7, m.metalness || 0), envMapIntensity: 0.95 });
        ctx.addFresnel(p, { color: 0xffe1b4, power: 2.4, intensity: 0.46 });
        return p;
      },
      detail: {
        tag: '[EXHIBIT 04 · 거울]',
        title: '[거울의 기억]',
        desc: '[실제 에셋: ornate_mirror_01 (Poly Haven, CC0)] — [유물 설명]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        lore: '[세계관 기록] [거울에 비친 노을은 실제 노을보다 한 시진 늦게 진다.]',
        meta: 'ornate_mirror_01 · Poly Haven · CC0'
      }
    }
  ];
})();
