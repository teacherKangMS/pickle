/* =====================================================================
   World 01 — 🖤 옵시디언 크롬  ·  Ashen Citadel v2
   Art direction: Crimson Desert (Pearl Abyss) — storm-before-dusk sky,
   ashen twilight, volcanic cliff faces, weathered black-stone gothic ruins,
   a far ember/crimson horizon glow against cold obsidian & steel.
   v2.0 expansion: far citadel skyline (great keep + flanking spires behind the
   portal), extended cloister nave to z=-101, wider volcanic cliff walls and
   fire-pit courts on both flanks, GPU ember/ash/smoke artifact fields, god rays
   aligned to the HDRI sun, layered ground mist and contact AO.
   ALL scenery is real downloaded CC0 assets:
     - Sky + IBL : the_sky_is_on_fire (Poly Haven, CC0) equirect HDRI
     - Terrain   : burned_ground_01 PBR (Poly Haven, CC0) + displaced mesh
     - Cliffs    : mountainside, rock_face_01/02, boulder_01, rock_07 (Poly Haven, CC0)
     - Citadel   : Wrenholt Gothic Abbey kit (Carve, CC0), large_castle_door (Poly Haven, CC0)
   ===================================================================== */
(function () {
  var T = THREE;
  var W = window.WORLD_CONFIG = {};

  W.id = 'w01';
  W.theme = 'obsidian';
  W.background = 0x0c0a10;
  W.exposure = 1.06;
  W.fov = 34;
  W.far = 900;
  W.dprMax = 1.75;
  W.shadows = true;
  W.fog = { color: 0x3a2028, density: 0.0070 };
  W.scrollDamp = 5.2;

  /* ---------- v2 post pass: ACES + micro grade + IGN dithering ---------- */
  W.post = {
    dither: 1.45, contrast: 1.085, saturation: 1.08,
    lift: [0.002, 0.002, 0.005], gain: [1.015, 0.995, 0.985], vignette: 0.22
  };

  /* ---------- v2 camera feel ---------- */
  W.cam = { fovKick: 1.5 };

  /* ---------- REAL sky HDRI: crimson/ember dusk (Poly Haven CC0) → graded + PMREM ---------- */
  W.sky = {
    url: 'vendor/sky/sky01_roll.jpg',
    backgroundIntensity: 1.04,
    grade: {
      contrast: 1.16, saturation: 1.24, exposure: 1.0, gain: [1.015, 0.975, 0.965],
      coolShadows: 0.42, warmHighlights: 0.85,
      sunBloom: 0.5, bloomColor: [1.0, 0.5, 0.18], bloomRadius: 0.14,
      horizonGlow: { v: 0.445, rgb: [255, 140, 60], alpha: 0.09 }
    }
  };

  /* ---------- REAL ground: scorched ash PBR texture set on displaced terrain ---------- */
  W.ground = {
    map: 'vendor/textures/g01_diff.jpg',
    normalMap: 'vendor/textures/g01_nor.jpg',
    roughnessMap: 'vendor/textures/g01_arm.jpg',
    size: [440, 600], center: [0, -52], segs: [150, 190],
    repeat: [40, 54], tint: 0x706a72, roughness: 1.0, metalness: 0.0, envIntensity: 0.24, normalScale: 1.45,
    detailFreq: 1.35, detailRough: 0.36, detailNormal: 0.8,
    height: function (x, z) {
      var ax = Math.abs(x);
      var s = function (a, b, v) { var t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      var side = s(3.4, 25, ax);
      var n = Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.07 + 0.5) * 2.0 + Math.sin(x * 0.25 - z * 0.09) * 1.0 + Math.sin(z * 0.15 + 1.7) * 0.9 + Math.cos(x * 0.06 + z * 0.05) * 1.2;
      var y = side * (3.4 + n * 1.2);
      y += s(84, 132, -z) * (6.0 + Math.sin(x * 0.09) * 2.0);
      y += side * Math.sin(x * 0.6 + z * 0.4) * 0.12;
      return Math.max(0, y);
    }
  };

  /* ---------- hero: obsidian porcelain android + blackened chrome ram skull ---------- */
  W.hero = {
    url: 'vendor/models/hero.glb', maskUrl: 'vendor/models/mask.glb', height: 1.8, runSpeed: 1.32,
    strideRun: 8.2, strideWalk: 1.7,
    materials: function (ctx, sc) {
      var body = new T.MeshPhysicalMaterial({ color: 0x101319, roughness: 0.27, metalness: 0.5, clearcoat: 1.0, clearcoatRoughness: 0.09, envMapIntensity: 1.95 });
      ctx.addFresnel(body, { color: 0xbcd8ff, power: 2.3, intensity: 0.68 });
      var joints = new T.MeshStandardMaterial({ color: 0x2c313b, roughness: 0.22, metalness: 0.97, envMapIntensity: 1.95 });
      ctx.addFresnel(joints, { color: 0xa5c2ff, power: 2.6, intensity: 0.48 });
      return { body: body, joints: joints };
    },
    maskMaterials: function (ctx, gltf) {
      var nm = null;
      gltf.scene.traverse(function (o) { if (o.isMesh && o.material && o.material.normalMap) nm = o.material.normalMap; });
      if (nm) nm.colorSpace = T.NoColorSpace;
      var mat = new T.MeshPhysicalMaterial({
        color: 0x252a34, metalness: 0.95, roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.2,
        envMapIntensity: 2.15, normalMap: nm, normalScale: new T.Vector2(0.9, 0.9)
      });
      ctx.addFresnel(mat, { color: 0xffb170, power: 2.1, intensity: 0.72 });
      return { material: mat };
    },
    maskPlace: { h: 0.335, x: 0, y: 0.115, z: 0.115, rx: 0.0, ry: 0, rz: 0 },
    ribbons: [
      { anchor: [0.06, 0.40, -0.12], side: 0.09, length: 1.35, width0: 0.11, width1: 0.022, droop: 0.42, lift: 0.10, amp: 0.15, freq: 8.5, speed: 6.2, color: 0x6d7588, roughness: 0.55, metalness: 0.25, opacity: 0.78, yawOffset: 0.40 },
      { anchor: [0.11, 0.37, -0.12], side: 0.16, length: 1.05, width0: 0.075, width1: 0.02, droop: 0.30, lift: 0.04, amp: 0.13, freq: 9.5, speed: 7.4, color: 0x575e70, roughness: 0.5, metalness: 0.3, opacity: 0.74, yawOffset: 0.62 },
      { anchor: [-0.17, 0.50, -0.13], side: -0.04, length: 2.3, width0: 0.2, width1: 0.015, droop: 0.35, lift: 0.22, amp: 0.10, freq: 6.5, speed: 8.5, color: 0xff9b5e, emissive: 0xff6a2a, emissiveIntensity: 1.2, additive: true, opacity: 0.0, sideSign: -1, flare: 0.42, depthWrite: false, renderOrder: 4 },
      { anchor: [0.17, 0.50, -0.13], side: 0.04, length: 2.3, width0: 0.2, width1: 0.015, droop: 0.35, lift: 0.22, amp: 0.10, freq: 6.5, speed: 8.5, color: 0xff9b5e, emissive: 0xff6a2a, emissiveIntensity: 1.2, additive: true, opacity: 0.0, sideSign: 1, flare: 0.42, depthWrite: false, renderOrder: 4 }
    ]
  };

  /* ---------- 8-stop choreography (v2: grander reveal → chase → low-angle leap → wide glide → finale) ---------- */
  W.stops = [
    /* 00 cover  */ { hero: [0.0, 0.00, 6.0],    cam: [2.85, 1.26, 11.5],   look: [-0.58, 1.34, -3.2], fov: 32 },
    /* 01 ask    */ { hero: [0.5, 0.00, 1.2],    cam: [2.10, 1.50, 6.3],    look: [-1.15, 0.85, -2.2], fov: 35 },
    /* 02 proof  */ { hero: [0.0, 0.00, -8.5],   cam: [2.30, 1.72, -1.6],   look: [1.15, 0.98, -4.6], fov: 37 },
    /* 03 turn   */ { hero: [-0.8, 0.00, -19.5], cam: [-3.05, 1.90, -14.2], look: [-1.35, 0.92, -4.4], fov: 38 },
    /* 04 leap   */ { hero: [0.5, 3.30, -30.0],  cam: [1.78, 0.90, -26.0],  look: [-0.55, 1.02, -0.2], fov: 43 },
    /* 05 glide  */ { hero: [-0.4, 4.55, -43.0], cam: [-2.04, 5.42, -38.6], look: [1.30, 0.84, -4.5], fov: 40 },
    /* 06 fly    */ { hero: [0.3, 4.85, -56.5],  cam: [2.40, 5.46, -50.4],  look: [-1.45, 0.95, -4.5], fov: 42 },
    /* 07 finale */ { hero: [0.0, 0.00, -70.0],  cam: [-2.10, 1.34, -63.4], look: [-2.55, 1.22, 0.0], fov: 34 }
  ];

  W.actions = function (p, dt, dP) {
    var s = function (a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    var bump = function (x, a, b, c, d) { return s(a, b, x) * (1 - s(c, d, x)); };
    var turn = s(0.048, 0.145, p);
    var runW = s(0.105, 0.175, p) * (1 - s(0.415, 0.475, p));
    var jumpW = bump(p, 0.435, 0.505, 0.595, 0.665);
    var glideW = s(0.60, 0.685, p) * (1 - s(0.855, 0.945, p));
    var landW = bump(p, 0.925, 0.965, 0.99, 1.02);
    var idx = p * 7, i0 = Math.min(6, Math.floor(idx)), fr = idx - i0;
    var fov = W.stops[i0].fov + (W.stops[i0 + 1].fov - W.stops[i0].fov) * (s(0, 1, fr));
    var glidePitch = glideW * 1.26;
    var jumpPitch = jumpW * 0.22;
    return {
      turn: turn, runW: runW, jumpW: jumpW, glideW: glideW,
      pitch: jumpPitch + glidePitch, roll: 0.10 * glideW * Math.sin((p - 0.6) * 14),
      speed: runW * 0.78 + jumpW * 0.55 + glideW * 1.0,
      lean: runW, fov: fov,
      dip: -0.14 * landW, bob: 0.03 * runW, bobFreq: 10.5
    };
  };

  /* =====================================================================
     SCENERY — every mesh below is a real downloaded CC0 GLB
     ===================================================================== */
  function rep(prefix, list) { return list.map(function (d) { return { x: d[0], z: d[1], ry: d[2], s: d[3], y: d[4] || 0 }; }); }

  /* gothic cloister colonnade segments along both sides of the nave (v2: extended to z≈-101) */
  var COL_X = 6.15, COL_S = 1.25, COL_STEP = 4 * COL_S;
  var colL = [], colR = [];
  for (var i = 0; i < 20; i++) {
    var z = -6.0 - i * COL_STEP;
    if (i % 4 !== 2) colL.push([-COL_X, z, Math.PI / 2, COL_S]);
    if (i % 3 !== 0) colR.push([COL_X, z, -Math.PI / 2, COL_S]);
  }

  /* fire-pit courts: 4 along the processional path + 5 flanking braziers (v2) */
  W.fires = [
    [-4.2, -10.5], [4.25, -32.0], [-4.2, -54.5], [4.2, -66.5],
    [9.0, -16.0], [-9.2, -30.0], [9.4, -46.0], [-9.0, -62.0], [8.8, -76.0]
  ];
  var fireInstances = W.fires.map(function (f, k) { return { x: f[0], z: f[1], ry: k * 0.7, s: k < 4 ? 1.2 : 1.55, y: 0 }; });

  W.scatter = [
    /* ---- volcanic/ashen cliffs (Poly Haven, photoreal CC0) — v2: wider amphitheatre walls ---- */
    { url: 'vendor/scene/mountainside.glb', tint: 0x55566a, roughness: 0.92, metalness: 0.04, envIntensity: 0.4, detail: { freq: 0.8, roughAmp: 0.3, normalAmp: 0.9 },
      instances: rep('m', [[-25.0, -10, 1.3, 2.2], [25.5, -22, -1.25, 2.4], [-26.5, -44, 1.2, 2.5], [26.5, -58, -1.3, 2.4], [-26.5, -78, 1.25, 2.6], [26.5, -94, -1.2, 2.6], [-6.0, -126, 0.15, 3.0], [16.0, -130, -0.2, 2.8], [-28.0, -118, 1.1, 2.6], [28.0, -4, -1.35, 2.3],
        [-38.0, -96, 1.15, 3.0], [38.0, -108, -1.2, 3.1], [-36.0, -124, 1.1, 3.2], [36.0, -138, -1.15, 3.3], [-34.0, -150, 1.05, 3.4], [34.0, -162, -1.1, 3.4], [-14.0, -158, 0.2, 3.2], [18.0, -166, -0.25, 3.2]]) },
    { url: 'vendor/scene/rock_face_01.glb', tint: 0x5c5d6a, roughness: 0.92, metalness: 0.04, envIntensity: 0.4, detail: { freq: 1.0, roughAmp: 0.32, normalAmp: 0.85 },
      instances: rep('r1', [[-15.5, -2, 0.9, 2.1], [15.2, -12, -0.95, 2.2], [-15.0, -26, 0.8, 2.4], [15.0, -38, -0.85, 2.0], [-15.4, -50, 0.9, 2.6], [15.8, -62, -0.9, 2.3], [-16.2, -80, 0.85, 2.8], [16.4, -92, -0.8, 2.4],
        [-24.0, -104, 0.9, 3.0], [24.0, -114, -0.9, 3.0], [-24.0, -136, 0.85, 3.1], [24.0, -146, -0.85, 3.1], [-13.0, -124, 0.4, 2.4], [13.0, -136, -0.4, 2.4]]) },
    { url: 'vendor/scene/rock_face_02.glb', tint: 0x666672, roughness: 0.93, metalness: 0.03, envIntensity: 0.36, detail: { freq: 1.1, roughAmp: 0.3, normalAmp: 0.8 },
      instances: rep('r2', [[-11.5, -13, 0.5, 1.6], [11.6, -23, -0.6, 1.7], [-11.8, -44, 0.4, 1.9], [12.0, -66, -0.5, 1.8], [-11.6, -84, 0.5, 2.0],
        [-14.0, -100, 0.5, 2.2], [14.0, -108, -0.5, 2.2], [-12.0, -132, 0.45, 2.3], [12.0, -140, -0.45, 2.3]]) },
    { url: 'vendor/scene/boulder_01.glb', tint: 0x4f4f5c, roughness: 0.9, metalness: 0.05, envIntensity: 0.45, castShadow: true, receiveShadow: true, detail: { freq: 1.6, roughAmp: 0.26, normalAmp: 0.7 },
      instances: rep('b', [[-4.35, -6.5, 0.4, 0.95], [4.35, -18.5, 1.2, 1.0], [-4.4, -32.5, 2.0, 0.95], [4.35, -44.5, 0.2, 1.05], [-4.35, -58.5, 1.7, 1.0], [4.4, -71, 2.4, 0.9],
        [-4.4, -82, 0.6, 1.0], [4.35, -88, 1.5, 0.95], [-4.3, -94, 2.3, 1.0], [11.2, -38, 0.3, 1.5], [-11.4, -56, 1.1, 1.6], [11.6, -70, 2.2, 1.5]]) },
    { url: 'vendor/scene/rock_07.glb', tint: 0x3d3d48, roughness: 0.88, metalness: 0.05, envIntensity: 0.45, castShadow: true, detail: { freq: 1.8, roughAmp: 0.25, normalAmp: 0.65 },
      instances: rep('k', [[-3.8, -3.5, 0.3, 5.5], [4.0, -5.5, 1.9, 6.2], [-4.6, -11.2, 2.6, 7.0], [3.7, -13.8, 0.8, 5.6], [-4.1, -21.5, 1.4, 6.4], [4.5, -25.0, 2.9, 7.2], [-3.9, -37.0, 0.2, 6.0], [4.2, -39.5, 1.1, 6.8], [-4.5, -51.0, 2.2, 7.4], [3.8, -53.5, 0.5, 6.2], [-4.0, -62.5, 1.6, 6.6], [4.4, -65.5, 2.7, 7.0], [-3.7, -74.0, 0.9, 5.8], [4.1, -78.0, 2.1, 6.5],
        [-3.9, -84.0, 0.4, 6.2], [4.1, -88.0, 1.2, 6.5], [-4.0, -92.0, 2.3, 6.0], [4.2, -96.0, 0.6, 6.4]]) },

    /* ---- weathered black-stone gothic citadel (Carve Wrenholt kit, CC0) ---- */
    { url: 'vendor/scene/w_cloister_arcade.glb', tint: 0x38302d, flat: true, roughness: 0.7, metalness: 0.12, envIntensity: 0.3, castShadow: true, receiveShadow: true, detail: { freq: 1.9, roughAmp: 0.3, normalAmp: 0.55 },
      instances: colL.concat(colR).map(function (d) { return { x: d[0], z: d[1], ry: d[2], s: d[3] }; }) },
    { url: 'vendor/scene/w_lancets.glb', tint: 0x2c2624, flat: true, roughness: 0.74, metalness: 0.1, envIntensity: 0.26,
      instances: rep('wl', [[-8.6, -4, Math.PI / 2, 1.0], [-8.6, -21, Math.PI / 2, 1.0], [-8.6, -44, Math.PI / 2, 1.0], [-8.6, -66, Math.PI / 2, 1.0], [-8.6, -88, Math.PI / 2, 1.05], [8.6, -11, -Math.PI / 2, 1.0], [8.6, -34, -Math.PI / 2, 1.0], [8.6, -58, -Math.PI / 2, 1.0], [8.6, -76, -Math.PI / 2, 1.05], [8.6, -98, -Math.PI / 2, 1.1]]) },
    { url: 'vendor/scene/w_ruin_arch.glb', tint: 0x3d3330, flat: true, roughness: 0.68, metalness: 0.12, envIntensity: 0.32, castShadow: true, receiveShadow: true, detail: { freq: 2.1, roughAmp: 0.3, normalAmp: 0.6 },
      instances: rep('wa', [[0, -22, 0, 1.5], [0, -40, 0, 1.64], [0, -58, 0, 1.8], [0, -76, 0, 1.86], [-12.5, -56, Math.PI / 2, 1.3], [12.5, -68, -Math.PI / 2, 1.3], [-12.0, -84, Math.PI / 2, 1.4], [12.0, -98, -Math.PI / 2, 1.5]]) },
    { url: 'vendor/scene/w_buttress.glb', tint: 0x2e2725, flat: true, roughness: 0.74, metalness: 0.1, envIntensity: 0.26,
      instances: rep('wb', [[-7.15, 1.3, Math.PI / 2, 1.15], [-7.15, -14.2, Math.PI / 2, 1.15], [-7.15, -29.8, Math.PI / 2, 1.15], [-7.15, -45.4, Math.PI / 2, 1.15], [-7.15, -61.0, Math.PI / 2, 1.15], [-7.15, -76.6, Math.PI / 2, 1.15], [-7.15, -92.2, Math.PI / 2, 1.2], [7.15, -7.2, -Math.PI / 2, 1.15], [7.15, -22.8, -Math.PI / 2, 1.15], [7.15, -38.4, -Math.PI / 2, 1.15], [7.15, -54.0, -Math.PI / 2, 1.15], [7.15, -69.6, -Math.PI / 2, 1.15], [7.15, -85.2, -Math.PI / 2, 1.2]]) },
    { url: 'vendor/scene/w_tower.glb', tint: 0x201a1a, flat: true, roughness: 0.7, metalness: 0.1, envIntensity: 0.24, detail: { freq: 2.4, roughAmp: 0.26, normalAmp: 0.45 },
      instances: [
        /* nave towers (original) */
        { x: -14.2, z: 2, ry: 0.2, s: 1.5, y: 0 }, { x: -14.2, z: 2, ry: 0.2, s: 1.5, y: 9.0 },
        { x: 14.6, z: -6, ry: -0.3, s: 1.4, y: 0 }, { x: 14.6, z: -6, ry: -0.3, s: 1.4, y: 8.4 },
        { x: -14.4, z: -40, ry: 0.15, s: 1.5, y: 0 }, { x: -14.4, z: -40, ry: 0.15, s: 1.5, y: 9.0 },
        { x: 14.8, z: -48, ry: -0.2, s: 1.45, y: 0 }, { x: 14.8, z: -48, ry: -0.2, s: 1.45, y: 8.7 },
        { x: -15.4, z: -78, ry: 0.2, s: 1.6, y: 0 }, { x: -15.4, z: -78, ry: 0.2, s: 1.6, y: 9.6 },
        { x: 15.8, z: -84, ry: -0.15, s: 1.6, y: 0 }, { x: 15.8, z: -84, ry: -0.15, s: 1.6, y: 9.6 },
        /* v2 far citadel skyline behind the great portal */
        { x: -24, z: -124, ry: 0.2, s: 3.0, y: 0 }, { x: -24, z: -124, ry: 0.2, s: 3.0, y: 18.0 },
        { x: 26, z: -132, ry: -0.2, s: 3.2, y: 0 }, { x: 26, z: -132, ry: -0.2, s: 3.2, y: 19.2 },
        { x: 0, z: -154, ry: 0.05, s: 3.7, y: 0 }, { x: 0, z: -154, ry: 0.05, s: 3.7, y: 22.2 },
        { x: -35, z: -142, ry: 0.25, s: 2.8, y: 0 }, { x: -35, z: -142, ry: 0.25, s: 2.8, y: 16.8 },
        { x: 37, z: -150, ry: -0.25, s: 3.0, y: 0 }, { x: 37, z: -150, ry: -0.25, s: 3.0, y: 18.0 },
        { x: -11, z: -164, ry: 0.1, s: 2.7, y: 0 }, { x: -11, z: -164, ry: 0.1, s: 2.7, y: 16.2 },
        { x: 13, z: -170, ry: -0.1, s: 2.8, y: 0 }, { x: 13, z: -170, ry: -0.1, s: 2.8, y: 16.8 }
      ] },
    { url: 'vendor/scene/w_spire.glb', tint: 0x2a2322, flat: true, roughness: 0.72, metalness: 0.1, envIntensity: 0.26,
      instances: [
        { x: -14.2, z: 2, ry: 0.2, s: 1.5, y: 18.0 }, { x: 14.6, z: -6, ry: -0.3, s: 1.4, y: 16.8 },
        { x: -14.4, z: -40, ry: 0.15, s: 1.5, y: 18.0 }, { x: -15.4, z: -78, ry: 0.2, s: 1.6, y: 19.2 }, { x: 15.8, z: -84, ry: -0.15, s: 1.6, y: 19.2 },
        /* v2 far citadel spires */
        { x: -24, z: -124, ry: 0.2, s: 3.0, y: 36.0 }, { x: 26, z: -132, ry: -0.2, s: 3.2, y: 38.4 },
        { x: 0, z: -154, ry: 0.05, s: 3.7, y: 44.4 }, { x: -35, z: -142, ry: 0.25, s: 2.8, y: 33.6 },
        { x: 37, z: -150, ry: -0.25, s: 3.0, y: 36.0 }, { x: -11, z: -164, ry: 0.1, s: 2.7, y: 32.4 },
        { x: 13, z: -170, ry: -0.1, s: 2.8, y: 33.6 }
      ] },
    { url: 'vendor/scene/w_portal.glb', tint: 0x362d2a, flat: true, roughness: 0.72, metalness: 0.12, envIntensity: 0.3, detail: { freq: 2.2, roughAmp: 0.28, normalAmp: 0.55 },
      instances: [{ x: 0, z: -93, ry: 0, s: 2.75 }] },
    { url: 'vendor/scene/w_gable.glb', tint: 0x38302d, flat: true, roughness: 0.7, metalness: 0.12, envIntensity: 0.3,
      instances: [{ x: 0, z: -93, ry: 0, s: 2.5, y: 13.6 }] },
    { url: 'vendor/scene/large_castle_door.glb', tint: 0x8a827a, roughness: 0.68, metalness: 0.2, envIntensity: 0.9,
      instances: [{ x: -6.15, z: -50.2, ry: Math.PI / 2, s: 1.25 }] },
    { url: 'vendor/scene/w_rubble.glb', tint: 0x3a312e, flat: true, roughness: 0.85, metalness: 0.05, envIntensity: 0.24, castShadow: true, receiveShadow: true,
      instances: rep('wr', [[-4.2, -16.2, 0.4, 1.1], [4.3, -27.5, 1.6, 1.0], [-4.25, -47.5, 2.4, 1.2], [4.2, -62.5, 0.8, 1.0], [-4.2, -78, 1.9, 1.15], [4.2, -84, 2.8, 1.0], [-4.2, -90, 0.6, 1.15], [4.2, -95, 1.9, 1.1]]) },
    { url: 'vendor/scene/stone_fire_pit.glb', roughness: 0.88, metalness: 0.0, envIntensity: 0.4, detail: { freq: 2.0, roughAmp: 0.3, normalAmp: 0.6 },
      instances: fireInstances }
  ];

  /* =====================================================================
     v2 WORLD RUNTIME: lights, fire flicker, GPU artifact fields, mist, god rays, AO
     ===================================================================== */
  W.buildWorld = function (ctx) {
    var scene = ctx.scene;
    var grp = new T.Group(); scene.add(grp);

    /* ---- lights: warm ember key + cold steel-blue rim + HDRI-aligned sun ---- */
    var hemi = new T.HemisphereLight(0xbd9384, 0x140d0d, 0.5); scene.add(hemi);
    var sunset = new T.DirectionalLight(0xff7a38, 2.5); scene.add(sunset); scene.add(sunset.target);
    var key = new T.DirectionalLight(0xffd2a4, 3.7);
    key.castShadow = true;
    /* (2) 2048×2048 PCFSoft shadow map with fine-tuned bias / normalBias */
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 40;
    key.shadow.camera.left = -6.0; key.shadow.camera.right = 6.0; key.shadow.camera.top = 7.0; key.shadow.camera.bottom = -4.0;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.025; key.shadow.radius = 2.4;
    scene.add(key); scene.add(key.target);
    var rim = new T.DirectionalLight(0x8fa2c8, 1.65); scene.add(rim); scene.add(rim.target);
    var fill = new T.PointLight(0xff9b5e, 18, 26, 2); scene.add(fill);

    /* ---- fire pits: flickering warm point lights + glow sprites ---- */
    var fires = W.fires || [[-4.2, -10.5], [4.25, -32.0], [-4.2, -54.5], [4.2, -66.5]];
    var fireLights = [];
    var fireLightBase = [];
    var glowTex = ctx.radialTexture('rgba(255,150,70,0.95)', 'rgba(255,90,30,0)');
    var glows = [];
    for (var fi = 0; fi < fires.length; fi++) {
      var f = fires[fi];
      // point lights on the 4 main path fires + the 2 nearest flanking braziers (perf budget)
      if (fi < 6) {
        var l = new T.PointLight(0xff8a3c, 26, 16, 2.2); l.position.set(f[0], 0.85, f[1]); grp.add(l);
        fireLights.push(l); fireLightBase.push(fi < 4 ? 26 : 20);
      }
      var sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffa055, transparent: true, opacity: 0.78, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
      sp.position.set(f[0], 0.62, f[1]); sp.scale.setScalar(fi < 4 ? 2.1 : 2.9); grp.add(sp);
      glows.push(sp);
    }

    /* ---- (7) GPU drift artifact fields: swirling embers, ash flakes, smoke wisps ---- */
    var mainFireSources = fires.slice(0, 4);
    ctx.createDriftField({
      mode: 'vortex', sources: fires, box: { x: [0, 0], y: [0.15, 8.6], z: [0, 0] },
      count: 400, size: 0.098, swirl: 1.25, spin: 1.45, rise: 1.55,
      texture: 'ember', color: 0xff8a3a, opacity: 0.95, hdr: 2.3, additive: true, maxPx: 96, renderOrder: 6
    });
    ctx.createDriftField({
      mode: 'vortex', sources: fires, box: { x: [0, 0], y: [0.1, 7.4], z: [0, 0] },
      count: 120, size: 0.055, swirl: 0.78, spin: 1.9, rise: 2.05,
      texture: 'emberCore', color: 0xffd28a, opacity: 1.0, hdr: 3.0, additive: true, maxPx: 64, renderOrder: 7
    });
    ctx.createDriftField({
      mode: 'flow', box: { x: [-14, 14], y: [0.2, 10.5], z: [-88, 16] },
      count: 560, size: 0.105, swirl: 0.6, freq: 0.95, wind: [0.55, 0.12, -1.55],
      ribbonWave: 0.85, waveAmp: 0.42,
      texture: 'ash', color: 0xe8d0c2, opacity: 0.9, hdr: 1.0, additive: false, maxPx: 46, renderOrder: 5
    });
    ctx.createDriftField({
      mode: 'vortex', sources: fires.slice(0, 6), box: { x: [0, 0], y: [0.45, 9.6], z: [0, 0] },
      count: 52, size: 2.0, swirl: 0.62, spin: 0.5, rise: 0.9,
      texture: 'smoke', color: 0x8a5a4a, opacity: 0.32, hdr: 0.9, additive: false, maxPx: 185, renderOrder: 4
    });

    /* ---- (5) layered height mist (horizontal drifting mist planes + FogExp2) ---- */
    ctx.createMist({
      color: 0x5e3a44, near: 5, far: 26,
      layers: [
        { y: 0.24, opacity: 0.14, w: 72, d: 132, z: -34, repeatX: 3.0, repeatZ: 3.0, speedX: 0.012, speedZ: 0.024 },
        { y: 0.62, opacity: 0.085, w: 80, d: 140, z: -40, repeatX: 2.6, repeatZ: 2.8, speedX: -0.009, speedZ: 0.019 },
        { y: 1.05, opacity: 0.05, w: 86, d: 150, z: -46, repeatX: 2.2, repeatZ: 2.4, speedX: 0.007, speedZ: 0.015 },
        { y: 1.62, opacity: 0.028, w: 92, d: 160, z: -52, repeatX: 1.9, repeatZ: 2.1, speedX: -0.005, speedZ: 0.011 }
      ]
    });

    /* ---- (10) contact AO under ruins, fire pits and the great portal ---- */
    var aoSpots = [];
    for (var ci = 0; ci < 20; ci += 2) {
      var zz = -6.0 - ci * COL_STEP;
      if (ci % 4 !== 2) aoSpots.push({ x: -COL_X, z: zz, w: 2.6, d: 3.8, opacity: 0.3 });
      aoSpots.push({ x: COL_X, z: zz, w: 2.6, d: 3.8, opacity: 0.26 });
    }
    for (var a = 0; a < fires.length; a++) aoSpots.push({ x: fires[a][0], z: fires[a][1], w: 3.4, d: 3.4, opacity: 0.5 });
    aoSpots.push({ x: 0, z: -89.5, w: 11, d: 6, opacity: 0.42 });
    aoSpots.push({ x: 0, z: -20.5, w: 5.5, d: 3.4, opacity: 0.3 });
    aoSpots.push({ x: 0, z: -38.5, w: 5.5, d: 3.4, opacity: 0.3 });
    aoSpots.push({ x: 0, z: -56.5, w: 6.0, d: 3.4, opacity: 0.3 });
    aoSpots.push({ x: 0, z: -74.5, w: 6.0, d: 3.4, opacity: 0.3 });
    ctx.createContactAO({ heroOpacity: 0.62, heroW: 2.25, heroD: 1.75, spots: aoSpots });

    /* ---- (8) god rays: created after the HDRI sun angle is measured (setSun) ---- */
    var godRays = null;
    var sunVec = new T.Vector3(0.58, 0.11, -0.81).normalize();

    return {
      update: function (t, dt, p, hp, A) {
        /* key light follows the hero for crisp 2048 shadow detail */
        key.position.set(hp.x - 5.5, hp.y + 7.6, hp.z + 5.2); key.target.position.set(hp.x, hp.y + 1.0, hp.z);
        /* HDRI sun direction drives the warm sunset backlight (1) */
        sunset.position.set(hp.x + sunVec.x * 15.0, hp.y + Math.max(2.2, sunVec.y * 15.0 + 2.0), hp.z + sunVec.z * 15.0);
        sunset.target.position.set(hp.x, hp.y + 1.9, hp.z);
        rim.position.set(hp.x + 4.6, hp.y + 3.0, hp.z - 7.2); rim.target.position.set(hp.x, hp.y + 1.1, hp.z);
        fill.position.set(hp.x + 1.6, hp.y + 1.5, hp.z + 2.4);

        /* (10) flickering fire lights + breathing glow sprites */
        for (var k = 0; k < fireLights.length; k++) {
          var base = fireLightBase[k];
          var fl = 0.78 + 0.14 * Math.sin(t * 5.1 + k * 1.7) + 0.08 * Math.sin(t * 11.3 + k * 2.3) + 0.05 * Math.sin(t * 23.7 + k * 3.1);
          fireLights[k].intensity = base * fl;
          fireLights[k].position.x = fires[k][0] + Math.sin(t * 7.3 + k) * 0.06;
          fireLights[k].position.y = 0.85 + Math.sin(t * 9.1 + k * 0.8) * 0.05;
        }
        for (var g2 = 0; g2 < glows.length; g2++) {
          glows[g2].material.opacity = 0.56 + 0.16 * Math.sin(t * 6.3 + g2 * 1.3) + 0.07 * Math.sin(t * 13.7 + g2);
          var gs = (g2 < 4 ? 2.1 : 2.9) * (1 + 0.06 * Math.sin(t * 8.2 + g2 * 2.1));
          glows[g2].scale.setScalar(gs);
        }
        /* ribbons' additive wing opacity follows travel speed */
        var sp = Math.max(0, Math.min(1, A.speed || 0));
        if (ctx.ribbons) for (var r = 0; r < ctx.ribbons.length; r++) { var rb = ctx.ribbons[r]; if (rb.cfg.additive) rb.mesh.material.opacity = Math.pow(sp, 1.8) * 0.34; }
      },
      setSun: function (sun) {
        if (sun && sun.dir) sunVec.set(sun.dir.x, sun.dir.y, sun.dir.z).normalize();
        if (godRays) return;
        godRays = ctx.createGodRays({
          dir: [sunVec.x, sunVec.y, sunVec.z], lift: 0.95,
          color: 0xff9b5a, hdr: 2.0, streak: 0.3,
          beams: [
            { x: -3.0, y: 5.5, z: -8, len: 13, rTop: 0.19, rBot: 1.22, opacity: 0.21 },
            { x: 2.6, y: 5.7, z: -20, len: 13, rTop: 0.19, rBot: 1.26, opacity: 0.2 },
            { x: -2.4, y: 5.6, z: -36, len: 14, rTop: 0.19, rBot: 1.28, opacity: 0.18 },
            { x: 2.4, y: 5.8, z: -52, len: 14, rTop: 0.2, rBot: 1.32, opacity: 0.16 },
            { x: -2.4, y: 5.4, z: -68, len: 13, rTop: 0.19, rBot: 1.24, opacity: 0.13 }
          ]
        });
      }
    };
  };

  /* ---------- raycast-clickable exhibits (real CC0 / CC-BY GLB artifacts) ---------- */
  W.exhibits = [
    {
      key: 'watch', glb: 'vendor/models/watch.glb', name: '기억의 크로노그래프',
      position: [-3.5, 3.25, -18.4], size: 2.5, spin: 0.22, float: 0.12, floatFreq: 0.55,
      range: [0.10, 0.36], haloColor: 0xffc59a, haloOpacity: 0.55, haloScale: 2.1, labelY: 1.9, animate: false,
      material: function (m, ctx) {
        var p = ctx.upgradePhysical(m, { clearcoat: 0.85, clearcoatRoughness: 0.12, roughness: 0.26, metalness: Math.max(0.85, m.metalness || 0), envMapIntensity: 1.75 });
        ctx.addFresnel(p, { color: 0xffcf9a, power: 2.6, intensity: 0.42 });
        return p;
      },
      detail: {
        tag: '[EXHIBIT 01 · 시간]',
        title: '[기억의 크로노그래프]',
        desc: '[이 유물이 이 세계에서 무엇을 증명하는지 한두 문장으로 적습니다. 실제 에셋: ChronographWatch (Khronos glTF Sample Assets, CC BY 4.0)]',
        points: ['[포인트 1 — 여기서만 볼 수 있는 디테일]', '[포인트 2 — 숫자나 사건으로 보강]', '[포인트 3 — 다음 장면으로 이어지는 한 줄]'],
        lore: '[세계관 기록] [불타는 지평선이 세 번 져야 성채의 시곗바늘이 한 칸 움직인다고 전해진다.]',
        meta: 'ChronographWatch · CC BY 4.0 · Khronos glTF Sample Assets'
      }
    },
    {
      key: 'shades', glb: 'vendor/models/shades.glb', name: '흑요의 렌즈',
      position: [4.15, 4.35, -31.0], size: 2.1, spin: -0.2, float: 0.1, floatFreq: 0.7,
      range: [0.22, 0.50], haloColor: 0xffc59a, haloOpacity: 0.55, haloScale: 2.1, labelY: 1.25, animate: false,
      material: function (m, ctx) {
        var p = ctx.upgradePhysical(m, { clearcoat: 0.95, clearcoatRoughness: 0.08, roughness: 0.2, metalness: 0.85, envMapIntensity: 1.9 });
        ctx.addFresnel(p, { color: 0xffc890, power: 2.5, intensity: 0.4 });
        return p;
      },
      detail: {
        tag: '[EXHIBIT 02 · 시선]',
        title: '[흑요의 렌즈]',
        desc: '[이 유물이 이 세계에서 무엇을 증명하는지 한두 문장으로 적습니다. 실제 에셋: SunglassesKhronos (Khronos glTF Sample Assets, CC BY 4.0)]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        lore: '[세계관 기록] [잿가루가 눈을 덮는 날에만 렌즈 너머로 옛 성채의 첨탑이 보인다.]',
        meta: 'SunglassesKhronos · CC BY 4.0 · Khronos glTF Sample Assets'
      }
    },
    {
      key: 'lantern', glb: 'vendor/models/lantern.glb', name: '마지막 등불',
      position: [-4.05, 4.8, -44.6], size: 2.1, spin: 0.0, float: 0.08, floatFreq: 0.5,
      range: [0.42, 0.72], haloColor: 0xffc78a, haloOpacity: 0.62, haloScale: 2.2, labelY: 1.7, animate: false,
      material: function (m, ctx) {
        m.envMapIntensity = 1.4; if (m.emissive) m.emissiveIntensity = Math.max(m.emissiveIntensity || 1, 1.25);
        ctx.addFresnel(m, { color: 0xffb673, power: 2.2, intensity: 0.5 });
        return m;
      },
      detail: {
        tag: '[EXHIBIT 03 · 빛]',
        title: '[마지막 등불]',
        desc: '[차가운 흑요 성채에 남은 유일한 온기. 실제 에셋: Lantern (Khronos glTF Sample Assets, CC0)]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        lore: '[세계관 기록] [화덕의 불이 꺼진 밤, 이 등불만이 회랑의 길을 기억했다.]',
        meta: 'Lantern · CC0 · Khronos glTF Sample Assets'
      }
    },
    {
      key: 'boombox', glb: 'vendor/models/boombox.glb', name: '신호의 잔해',
      position: [4.15, 6.2, -62.0], size: 2.1, spin: -0.16, float: 0.14, floatFreq: 0.6,
      range: [0.58, 0.88], haloColor: 0xffc59a, haloOpacity: 0.55, haloScale: 2.1, labelY: 1.55, animate: false,
      material: function (m, ctx) {
        var p = ctx.upgradePhysical(m, { clearcoat: 0.55, clearcoatRoughness: 0.22, roughness: 0.34, envMapIntensity: 1.55 });
        ctx.addFresnel(p, { color: 0xffbf88, power: 2.7, intensity: 0.38 });
        return p;
      },
      detail: {
        tag: '[EXHIBIT 04 · 신호]',
        title: '[신호의 잔해]',
        desc: '[하늘을 가로지르는 동안 스쳐 가는 마지막 송신기. 실제 에셋: BoomBox (Khronos glTF Sample Assets, CC0)]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        lore: '[세계관 기록] [폭풍이 잦아들 때마다 하늘 너머로 한 줄의 신호가 되돌아온다.]',
        meta: 'BoomBox · CC0 · Khronos glTF Sample Assets'
      }
    }
  ];
})();
