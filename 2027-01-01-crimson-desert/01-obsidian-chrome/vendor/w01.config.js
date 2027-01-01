/* =====================================================================
   World 01 — 🖤 옵시디언 크롬  ·  Crimson-Obsidian Ashen Citadel
   Art direction: Crimson Desert (Pearl Abyss) — storm-before-dusk sky,
   ashen twilight, volcanic cliff faces, weathered black-stone gothic ruins,
   a far ember/crimson horizon glow against cold obsidian & steel.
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
  W.exposure = 1.16;
  W.fov = 34;
  W.far = 900;
  W.dprMax = 1.75;
  W.shadows = true;
  W.fog = { color: 0x35212a, density: 0.0072 };
  W.scrollDamp = 5.2;

  /* ---------- REAL sky HDRI: crimson/ember dusk (Poly Haven CC0) ---------- */
  W.sky = {
    url: 'vendor/sky/sky01_roll.jpg',
    backgroundIntensity: 1.06
  };

  /* ---------- REAL ground: scorched ash PBR texture set on displaced terrain ---------- */
  W.ground = {
    map: 'vendor/textures/g01_diff.jpg',
    normalMap: 'vendor/textures/g01_nor.jpg',
    roughnessMap: 'vendor/textures/g01_arm.jpg',
    size: [440, 600], center: [0, -52], segs: [150, 190],
    repeat: [40, 54], tint: 0x706a72, roughness: 1.0, metalness: 0.0, envIntensity: 0.22, normalScale: 1.25,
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
    materials: function (ctx, sc) {
      return {
        body: new T.MeshPhysicalMaterial({ color: 0x12151d, roughness: 0.30, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.12, envMapIntensity: 1.7 }),
        joints: new T.MeshStandardMaterial({ color: 0x30343d, roughness: 0.24, metalness: 0.96, envMapIntensity: 1.75 })
      };
    },
    maskMaterials: function (ctx, gltf) {
      var nm = null;
      gltf.scene.traverse(function (o) { if (o.isMesh && o.material && o.material.normalMap) nm = o.material.normalMap; });
      if (nm) nm.colorSpace = T.NoColorSpace;
      return {
        material: new T.MeshPhysicalMaterial({
          color: 0x2a2e38, metalness: 0.94, roughness: 0.27, clearcoat: 0.6, clearcoatRoughness: 0.25,
          envMapIntensity: 2.0, normalMap: nm, normalScale: new T.Vector2(0.9, 0.9)
        })
      };
    },
    maskPlace: { h: 0.335, x: 0, y: 0.115, z: 0.115, rx: 0.0, ry: 0, rz: 0 },
    ribbons: [
      /* long ash-silk scarf — two tails */
      { anchor: [0.06, 0.40, -0.12], side: 0.09, length: 1.35, width0: 0.11, width1: 0.022, droop: 0.42, lift: 0.10, amp: 0.15, freq: 8.5, speed: 6.2, color: 0x6d7588, roughness: 0.55, metalness: 0.25, opacity: 0.78, yawOffset: 0.40 },
      { anchor: [0.11, 0.37, -0.12], side: 0.16, length: 1.05, width0: 0.075, width1: 0.02, droop: 0.30, lift: 0.04, amp: 0.13, freq: 9.5, speed: 7.4, color: 0x575e70, roughness: 0.5, metalness: 0.3, opacity: 0.74, yawOffset: 0.62 },
      /* light wings — additive ember/crimson, flare while running / gliding */
      { anchor: [-0.17, 0.50, -0.13], side: -0.04, length: 2.3, width0: 0.2, width1: 0.015, droop: 0.35, lift: 0.22, amp: 0.10, freq: 6.5, speed: 8.5, color: 0xff9b5e, emissive: 0xff6a2a, emissiveIntensity: 1.2, additive: true, opacity: 0.0, sideSign: -1, flare: 0.42, depthWrite: false, renderOrder: 4 },
      { anchor: [0.17, 0.50, -0.13], side: 0.04, length: 2.3, width0: 0.2, width1: 0.015, droop: 0.35, lift: 0.22, amp: 0.10, freq: 6.5, speed: 8.5, color: 0xff9b5e, emissive: 0xff6a2a, emissiveIntensity: 1.2, additive: true, opacity: 0.0, sideSign: 1, flare: 0.42, depthWrite: false, renderOrder: 4 }
    ]
  };

  /* ---------- 8-stop choreography: hero glides along a CatmullRom Z-track ---------- */
  W.stops = [
    /* 00 cover  */ { hero: [0.0, 0.00, 6.0],   cam: [2.50, 1.12, 10.6],  look: [-0.42, 1.20, -3.0], fov: 32 },
    /* 01 ask    */ { hero: [0.5, 0.00, 1.2],   cam: [2.10, 1.50, 6.3],   look: [-1.15, 0.85, -2.2], fov: 35 },
    /* 02 proof  */ { hero: [0.0, 0.00, -8.5],  cam: [2.30, 1.72, -1.6],  look: [1.15, 0.98, -4.6], fov: 37 },
    /* 03 turn   */ { hero: [-0.8, 0.00, -19.5], cam: [-3.05, 1.90, -14.2], look: [-1.35, 0.92, -4.4], fov: 38 },
    /* 04 leap   */ { hero: [0.5, 3.30, -30.0], cam: [1.55, 1.02, -25.7], look: [-0.62, 0.92, -0.5], fov: 42 },
    /* 05 glide  */ { hero: [-0.4, 4.55, -43.0], cam: [-2.05, 5.15, -38.8], look: [1.30, 0.80, -4.5], fov: 38 },
    /* 06 fly    */ { hero: [0.3, 4.85, -56.5], cam: [2.35, 5.15, -50.6], look: [-1.45, 0.95, -4.5], fov: 40 },
    /* 07 finale */ { hero: [0.0, 0.00, -70.0], cam: [-1.90, 1.32, -62.6], look: [-2.55, 1.18, 0.0], fov: 34 }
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

  /* gothic cloister colonnade segments along both sides of the nave */
  var COL_X = 6.15, COL_S = 1.25, COL_STEP = 4 * COL_S;
  var colL = [], colR = [];
  for (var i = 0; i < 13; i++) {
    var z = -6.0 - i * COL_STEP;
    if (i !== 2 && i !== 6 && i !== 10) colL.push([-COL_X, z, Math.PI / 2, COL_S]);
    if (i === 1 || i === 2 || i === 4 || i === 5 || i === 8 || i === 11) colR.push([COL_X, z, -Math.PI / 2, COL_S]);
  }

  W.scatter = [
    /* ---- volcanic/ashen cliffs (Poly Haven, photoreal CC0) ---- */
    { url: 'vendor/scene/mountainside.glb', tint: 0x55566a, roughness: 0.92, metalness: 0.04, envIntensity: 0.35,
      instances: rep('m', [[-25.0, -10, 1.3, 2.2], [25.5, -22, -1.25, 2.4], [-26.5, -44, 1.2, 2.5], [26.5, -58, -1.3, 2.4], [-26.5, -78, 1.25, 2.6], [26.5, -94, -1.2, 2.6], [-6.0, -126, 0.15, 3.0], [16.0, -130, -0.2, 2.8], [-28.0, -118, 1.1, 2.6], [28.0, -4, -1.35, 2.3]]) },
    { url: 'vendor/scene/rock_face_01.glb', tint: 0x5c5d6a, roughness: 0.92, metalness: 0.04, envIntensity: 0.35,
      instances: rep('r1', [[-15.5, -2, 0.9, 2.1], [15.2, -12, -0.95, 2.2], [-15.0, -26, 0.8, 2.4], [15.0, -38, -0.85, 2.0], [-15.4, -50, 0.9, 2.6], [15.8, -62, -0.9, 2.3], [-16.2, -80, 0.85, 2.8], [16.4, -92, -0.8, 2.4]]) },
    { url: 'vendor/scene/rock_face_02.glb', tint: 0x666672, roughness: 0.93, metalness: 0.03, envIntensity: 0.32,
      instances: rep('r2', [[-11.5, -13, 0.5, 1.6], [11.6, -23, -0.6, 1.7], [-11.8, -44, 0.4, 1.9], [12.0, -66, -0.5, 1.8], [-11.6, -84, 0.5, 2.0]]) },
    { url: 'vendor/scene/boulder_01.glb', tint: 0x4f4f5c, roughness: 0.9, metalness: 0.05, envIntensity: 0.4, castShadow: true, receiveShadow: true,
      instances: rep('b', [[-4.35, -6.5, 0.4, 0.95], [4.35, -18.5, 1.2, 1.0], [-4.4, -32.5, 2.0, 0.95], [4.35, -44.5, 0.2, 1.05], [-4.35, -58.5, 1.7, 1.0], [4.4, -71, 2.4, 0.9]]) },
    { url: 'vendor/scene/rock_07.glb', tint: 0x3d3d48, roughness: 0.88, metalness: 0.05, envIntensity: 0.4, castShadow: true,
      instances: rep('k', [[-3.8, -3.5, 0.3, 5.5], [4.0, -5.5, 1.9, 6.2], [-4.6, -11.2, 2.6, 7.0], [3.7, -13.8, 0.8, 5.6], [-4.1, -21.5, 1.4, 6.4], [4.5, -25.0, 2.9, 7.2], [-3.9, -37.0, 0.2, 6.0], [4.2, -39.5, 1.1, 6.8], [-4.5, -51.0, 2.2, 7.4], [3.8, -53.5, 0.5, 6.2], [-4.0, -62.5, 1.6, 6.6], [4.4, -65.5, 2.7, 7.0], [-3.7, -74.0, 0.9, 5.8], [4.1, -78.0, 2.1, 6.5]]) },

    /* ---- weathered black-stone gothic citadel (Carve Wrenholt kit, CC0) ---- */
    { url: 'vendor/scene/w_cloister_arcade.glb', tint: 0x38302d, flat: true, roughness: 0.7, metalness: 0.12, envIntensity: 0.26, castShadow: true, receiveShadow: true,
      instances: colL.concat(colR).map(function (d) { return { x: d[0], z: d[1], ry: d[2], s: d[3] }; }) },
    { url: 'vendor/scene/w_lancets.glb', tint: 0x2c2624, flat: true, roughness: 0.74, metalness: 0.1, envIntensity: 0.22,
      instances: rep('wl', [[-8.6, -4, Math.PI / 2, 1.0], [-8.6, -21, Math.PI / 2, 1.0], [-8.6, -44, Math.PI / 2, 1.0], [-8.6, -66, Math.PI / 2, 1.0], [8.6, -11, -Math.PI / 2, 1.0], [8.6, -34, -Math.PI / 2, 1.0], [8.6, -58, -Math.PI / 2, 1.0], [8.6, -76, -Math.PI / 2, 1.05]]) },
    { url: 'vendor/scene/w_ruin_arch.glb', tint: 0x3d3330, flat: true, roughness: 0.68, metalness: 0.12, envIntensity: 0.28, castShadow: true, receiveShadow: true,
      instances: rep('wa', [[0, -22, 0, 1.5], [0, -40, 0, 1.64], [0, -58, 0, 1.8], [0, -76, 0, 1.86]]) },
    { url: 'vendor/scene/w_buttress.glb', tint: 0x2e2725, flat: true, roughness: 0.74, metalness: 0.1, envIntensity: 0.22,
      instances: rep('wb', [[-7.15, 1.3, Math.PI / 2, 1.15], [-7.15, -14.2, Math.PI / 2, 1.15], [-7.15, -29.8, Math.PI / 2, 1.15], [-7.15, -45.4, Math.PI / 2, 1.15], [-7.15, -61.0, Math.PI / 2, 1.15], [7.15, -7.2, -Math.PI / 2, 1.15], [7.15, -22.8, -Math.PI / 2, 1.15], [7.15, -38.4, -Math.PI / 2, 1.15], [7.15, -54.0, -Math.PI / 2, 1.15]]) },
    { url: 'vendor/scene/w_tower.glb', tint: 0x201a1a, flat: true, roughness: 0.7, metalness: 0.1, envIntensity: 0.2,
      instances: [
        { x: -14.2, z: 2, ry: 0.2, s: 1.5, y: 0 }, { x: -14.2, z: 2, ry: 0.2, s: 1.5, y: 9.0 },
        { x: 14.6, z: -6, ry: -0.3, s: 1.4, y: 0 }, { x: 14.6, z: -6, ry: -0.3, s: 1.4, y: 8.4 },
        { x: -14.4, z: -40, ry: 0.15, s: 1.5, y: 0 }, { x: -14.4, z: -40, ry: 0.15, s: 1.5, y: 9.0 },
        { x: 14.8, z: -48, ry: -0.2, s: 1.45, y: 0 }, { x: 14.8, z: -48, ry: -0.2, s: 1.45, y: 8.7 },
        { x: -15.4, z: -78, ry: 0.2, s: 1.6, y: 0 }, { x: -15.4, z: -78, ry: 0.2, s: 1.6, y: 9.6 },
        { x: 15.8, z: -84, ry: -0.15, s: 1.6, y: 0 }, { x: 15.8, z: -84, ry: -0.15, s: 1.6, y: 9.6 }
      ] },
    { url: 'vendor/scene/w_spire.glb', tint: 0x2a2322, flat: true, roughness: 0.72, metalness: 0.1, envIntensity: 0.22,
      instances: [
        { x: -14.2, z: 2, ry: 0.2, s: 1.5, y: 18.0 }, { x: 14.6, z: -6, ry: -0.3, s: 1.4, y: 16.8 },
        { x: -14.4, z: -40, ry: 0.15, s: 1.5, y: 18.0 }, { x: -15.4, z: -78, ry: 0.2, s: 1.6, y: 19.2 }, { x: 15.8, z: -84, ry: -0.15, s: 1.6, y: 19.2 }
      ] },
    { url: 'vendor/scene/w_portal.glb', tint: 0x362d2a, flat: true, roughness: 0.72, metalness: 0.12, envIntensity: 0.26,
      instances: [{ x: 0, z: -93, ry: 0, s: 2.75 }] },
    { url: 'vendor/scene/w_gable.glb', tint: 0x38302d, flat: true, roughness: 0.7, metalness: 0.12, envIntensity: 0.26,
      instances: [{ x: 0, z: -93, ry: 0, s: 2.5, y: 13.6 }] },
    { url: 'vendor/scene/large_castle_door.glb', tint: 0x8a827a, roughness: 0.72, metalness: 0.15, envIntensity: 0.8,
      instances: [{ x: -6.15, z: -50.2, ry: Math.PI / 2, s: 1.25 }] },
    { url: 'vendor/scene/w_rubble.glb', tint: 0x3a312e, flat: true, roughness: 0.85, metalness: 0.05, envIntensity: 0.2, castShadow: true, receiveShadow: true,
      instances: rep('wr', [[-4.2, -16.2, 0.4, 1.1], [4.3, -27.5, 1.6, 1.0], [-4.25, -47.5, 2.4, 1.2], [4.2, -62.5, 0.8, 1.0], [-4.2, -78, 1.9, 1.15], [4.2, -84, 2.8, 1.0]]) },
    { url: 'vendor/scene/stone_fire_pit.glb', roughness: 0.9, metalness: 0.0, envIntensity: 0.35,
      instances: rep('fp', [[-4.2, -10.5, 0.3, 1.15], [4.25, -32.0, 1.4, 1.15], [-4.2, -54.5, 2.5, 1.25], [4.2, -66.5, 0.9, 1.15]]) }
  ];

  /* =====================================================================
     WORLD RUNTIME: lights, ember particles, wind streaks (minimal code)
     ===================================================================== */
  W.buildWorld = function (ctx) {
    var scene = ctx.scene;
    var grp = new T.Group(); scene.add(grp);

    /* ---- lights: warm ember key + cold steel-blue rim ---- */
    var hemi = new T.HemisphereLight(0xbd9384, 0x181010, 0.68); scene.add(hemi);
    var sunset = new T.DirectionalLight(0xff7c3c, 2.3); scene.add(sunset); scene.add(sunset.target);
    var key = new T.DirectionalLight(0xffd2a4, 3.3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 36;
    key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 6; key.shadow.camera.bottom = -3;
    key.shadow.bias = -0.0012; key.shadow.radius = 3;
    scene.add(key); scene.add(key.target);
    var rim = new T.DirectionalLight(0x8fa2c8, 1.05); scene.add(rim); scene.add(rim.target);
    var fill = new T.PointLight(0xff9b5e, 16, 24, 2); scene.add(fill);

    /* ---- embers rising from the fire pits ---- */
    var fires = [[-4.2, -10.5], [4.25, -32.0], [-4.2, -54.5], [4.2, -66.5]];
    var fireLights = fires.map(function (f) { var l = new T.PointLight(0xff8a3c, 24, 13, 2.2); l.position.set(f[0], 0.8, f[1]); grp.add(l); return l; });
    var glowTex = ctx.radialTexture('rgba(255,150,70,0.95)', 'rgba(255,90,30,0)', 2);
    var glows = fires.map(function (f) { var sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffa055, transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); sp.position.set(f[0], 0.55, f[1]); sp.scale.setScalar(1.9); grp.add(sp); return sp; });

    var pGeo = new T.BufferGeometry();
    var pn = 260, parr = new Float32Array(pn * 3), pSpd = new Float32Array(pn), pSeed = new Float32Array(pn);
    for (var i = 0; i < pn; i++) { var fi = i % fires.length; parr[i * 3] = fires[fi][0] + (Math.random() - 0.5) * 1.1; parr[i * 3 + 1] = Math.random() * 7.5; parr[i * 3 + 2] = fires[fi][1] + (Math.random() - 0.5) * 1.1; pSpd[i] = 0.25 + Math.random() * 0.65; pSeed[i] = Math.random() * 6.28; }
    pGeo.setAttribute('position', new T.BufferAttribute(parr, 3));
    var embers = new T.Points(pGeo, new T.PointsMaterial({ color: 0xff8a45, size: 0.09, map: glowTex, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false }));
    grp.add(embers);

    /* ---- ash motes drifting through the nave ---- */
    var aGeo = new T.BufferGeometry(); var an = 380, aarr = new Float32Array(an * 3);
    for (var j = 0; j < an; j++) { aarr[j * 3] = (Math.random() - 0.5) * 26; aarr[j * 3 + 1] = Math.random() * 11 + 0.1; aarr[j * 3 + 2] = 10 - Math.random() * 105; }
    aGeo.setAttribute('position', new T.BufferAttribute(aarr, 3));
    var motes = new T.Points(aGeo, new T.PointsMaterial({ color: 0xd9b89a, size: 0.05, transparent: true, opacity: 0.45, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false }));
    grp.add(motes);

    /* ---- wind streaks (visible when running / leaping / gliding) ---- */
    var streakMat = new T.MeshBasicMaterial({ color: 0xffc49a, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    var streaks = [];
    for (var si = 0; si < 42; si++) {
      var m = new T.Mesh(new T.BoxGeometry(1, 1, 1), streakMat);
      var len = 1.2 + Math.random() * 2.6;
      m.scale.set(0.02 + Math.random() * 0.02, 0.02, len);
      m.position.set((Math.random() - 0.5) * 11, 0.4 + Math.random() * 6.2, -Math.random() * 46);
      m.userData.len = len; grp.add(m); streaks.push(m);
    }

    return {
      update: function (t, dt, p, hp, A) {
        key.position.set(hp.x - 5.5, hp.y + 7.5, hp.z + 5.5); key.target.position.set(hp.x, hp.y + 1.0, hp.z);
        sunset.position.set(hp.x - 5.0, hp.y + 2.6, hp.z - 12.0); sunset.target.position.set(hp.x, hp.y + 2.2, hp.z);
        rim.position.set(hp.x + 4.5, hp.y + 3.0, hp.z - 7.0); rim.target.position.set(hp.x, hp.y + 1.1, hp.z);
        fill.position.set(hp.x + 1.6, hp.y + 1.5, hp.z + 2.4);
        for (var k = 0; k < fireLights.length; k++) {
          fireLights[k].intensity = 22 + Math.sin(t * 5.1 + k) * 4 + Math.sin(t * 11.3 + k * 2) * 2;
          glows[k].material.opacity = 0.62 + 0.16 * Math.sin(t * 6.3 + k);
        }
        var pa = pGeo.attributes.position.array;
        for (var e = 0; e < pn; e++) {
          pa[e * 3 + 1] += pSpd[e] * dt * 0.9;
          pa[e * 3] += Math.sin(t * 1.3 + pSeed[e]) * dt * 0.18;
          if (pa[e * 3 + 1] > 7.8) pa[e * 3 + 1] = 0.05;
        }
        pGeo.attributes.position.needsUpdate = true;
        motes.position.y = Math.sin(t * 0.12) * 0.5;
        motes.rotation.y = Math.sin(t * 0.05) * 0.02;
        var sp = Math.max(0, Math.min(1, A.speed || 0));
        streakMat.opacity = sp * 0.38 * (0.7 + 0.3 * Math.sin(t * 20));
        for (var s = 0; s < streaks.length; s++) {
          var st = streaks[s];
          st.position.z += sp * dt * (26 + st.userData.len * 8);
          if (st.position.z > hp.z + 8) { st.position.z = hp.z - 52 - Math.random() * 10; st.position.x = hp.x + (Math.random() - 0.5) * 12; st.position.y = 0.3 + Math.random() * 6.5; }
        }
        if (ctx.ribbons) for (var r = 0; r < ctx.ribbons.length; r++) { var rb = ctx.ribbons[r]; if (rb.cfg.additive) rb.mesh.material.opacity = Math.pow(sp, 1.8) * 0.32; }
      }
    };
  };

  /* ---------- raycast-clickable exhibits (real CC0 / CC-BY GLB artifacts) ---------- */
  W.exhibits = [
    {
      key: 'watch', glb: 'vendor/models/watch.glb', name: '기억의 크로노그래프',
      position: [-3.5, 3.25, -18.4], size: 2.5, spin: 0.22, float: 0.12, floatFreq: 0.55,
      range: [0.10, 0.36], haloColor: 0xffc59a, haloOpacity: 0.55, haloScale: 2.1, labelY: 1.9, animate: false,
      material: function (m, ctx) { m.envMapIntensity = 1.6; return m; },
      detail: {
        tag: '[EXHIBIT 01 · 시간]',
        title: '[기억의 크로노그래프]',
        desc: '[이 유물이 이 세계에서 무엇을 증명하는지 한두 문장으로 적습니다. 실제 에셋: ChronographWatch (Khronos glTF Sample Assets, CC BY 4.0)]',
        points: ['[포인트 1 — 여기서만 볼 수 있는 디테일]', '[포인트 2 — 숫자나 사건으로 보강]', '[포인트 3 — 다음 장면으로 이어지는 한 줄]'],
        meta: 'ChronographWatch · CC BY 4.0 · Khronos glTF Sample Assets'
      }
    },
    {
      key: 'shades', glb: 'vendor/models/shades.glb', name: '흑요의 렌즈',
      position: [4.15, 4.35, -31.0], size: 2.1, spin: -0.2, float: 0.1, floatFreq: 0.7,
      range: [0.22, 0.50], haloColor: 0xffc59a, haloOpacity: 0.55, haloScale: 2.1, labelY: 1.25, animate: false,
      material: function (m, ctx) { m.envMapIntensity = 1.8; return m; },
      detail: {
        tag: '[EXHIBIT 02 · 시선]',
        title: '[흑요의 렌즈]',
        desc: '[이 유물이 이 세계에서 무엇을 증명하는지 한두 문장으로 적습니다. 실제 에셋: SunglassesKhronos (Khronos glTF Sample Assets, CC BY 4.0)]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        meta: 'SunglassesKhronos · CC BY 4.0 · Khronos glTF Sample Assets'
      }
    },
    {
      key: 'lantern', glb: 'vendor/models/lantern.glb', name: '마지막 등불',
      position: [-4.05, 4.8, -44.6], size: 2.1, spin: 0.0, float: 0.08, floatFreq: 0.5,
      range: [0.42, 0.72], haloColor: 0xffc78a, haloOpacity: 0.62, haloScale: 2.2, labelY: 1.7, animate: false,
      material: function (m, ctx) { m.envMapIntensity = 1.3; if (m.emissive) m.emissiveIntensity = Math.max(m.emissiveIntensity || 1, 1.2); return m; },
      detail: {
        tag: '[EXHIBIT 03 · 빛]',
        title: '[마지막 등불]',
        desc: '[차가운 흑요 성채에 남은 유일한 온기. 실제 에셋: Lantern (Khronos glTF Sample Assets, CC0)]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        meta: 'Lantern · CC0 · Khronos glTF Sample Assets'
      }
    },
    {
      key: 'boombox', glb: 'vendor/models/boombox.glb', name: '신호의 잔해',
      position: [4.15, 6.2, -62.0], size: 2.1, spin: -0.16, float: 0.14, floatFreq: 0.6,
      range: [0.58, 0.88], haloColor: 0xffc59a, haloOpacity: 0.55, haloScale: 2.1, labelY: 1.55, animate: false,
      material: function (m, ctx) { m.envMapIntensity = 1.5; return m; },
      detail: {
        tag: '[EXHIBIT 04 · 신호]',
        title: '[신호의 잔해]',
        desc: '[하늘을 가로지르는 동안 스쳐 가는 마지막 송신기. 실제 에셋: BoomBox (Khronos glTF Sample Assets, CC0)]',
        points: ['[포인트 1]', '[포인트 2]', '[포인트 3]'],
        meta: 'BoomBox · CC0 · Khronos glTF Sample Assets'
      }
    }
  ];
})();
