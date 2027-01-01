/* =====================================================================
   World 03 — 🏮 야간 등불 축제 거리  ·  Lantern Night Market (v3.0)
   Track B · 게임형 탐험 (WASD / 클릭 이동 / 드래그 궤도 카메라 / Raycaster 기록)
   Art direction: deep indigo starry night sky (Poly Haven HDRI, PMREM IBL),
   cool moonlight rim against warm amber lantern pools on wet cobblestone,
   stone arcade street opening into a bonfire plaza, far lantern gate.
   ALL scenery is downloaded CC0 / CC-BY assets bundled locally:
     - Sky + IBL   : kloppenheim_02_puresky (Poly Haven, CC0) 1k HDRI
     - Ground PBR  : cobblestone_floor_08 + monastery_stone_floor (Poly Haven, CC0)
     - Stone kit   : Wrenholt Gothic Abbey kit (Carve, CC0) + roman_arch, aqueduct (Grab3D, CC0)
     - Market props: Lantern_01, wooden_lantern_01, brass_diya_lantern, lantern_chandelier_01,
                     vintage_oil_lamp, wine_barrel_01, wooden_crate_01, wicker_basket_01,
                     round_wooden_table_01, wooden_stool_01, dining_table, wine_bottles_01,
                     jug_01, wooden_bowl_01, ceramic_pot, food_* , street_lamp_01,
                     large_iron_gate, gothic_statue, stone_fire_pit (Poly Haven, CC0)
     - Heroine     : anime girl, rigged, 20 clips (mintdotgg/free-animated-3d-characters, CC0)
     - VFX         : Kenney Particle Pack (CC0) glow / spark / flame_atlas / smoke_atlas
   ===================================================================== */
(function () {
  var T = THREE;
  var W = window.WORLD_CONFIG = {};
  var PI = Math.PI;

  W.id = 'w03';
  W.title = '[야간 등불 축제 거리]';
  W.exposure = 1.02;
  W.fov = 46;
  W.near = 0.08;
  W.far = 260;
  W.dprMax = 1.75;
  W.fog = { color: 0x070b1b, density: 0.0145 };

  /* ---------- post pass (ACES + film grade + IGN dither) ---------- */
  W.post = {
    dither: 1.45, contrast: 1.08, saturation: 1.10,
    lift: [0.002, 0.003, 0.010], gain: [1.02, 1.00, 0.985], vignette: 0.30
  };

  /* ---------- sky: real night HDRI -> PMREMGenerator IBL ---------- */
  W.sky = {
    url: 'vendor/sky/sky_night_1k.hdr',
    backgroundIntensity: 0.70,
    /* The 1024x512 RGBE was measured: moon at u=0.598, v=0.402 (elev 17.6 deg, az 35.2 deg).
       The engine rotates the half-float equirect rows/cols (r159 has no backgroundRotation):
       shiftX +356 px moves the moon to u=0.25 (az -90 deg, straight behind the north gate);
       shiftY +3 px settles it at elev ~16.5 deg, just above the gable apex as seen from the street. */
    shiftX: 356, shiftY: 3,
    moonDir: [0.0, 0.279, -0.960]
  };

  /* ---------- terrain (flat street + gentle raised plaza dais) ---------- */
  W.terrain = { cx: 0, cz: -16, rIn: 11.2, rOut: 12.9, h: 0.075 };
  W.smooth = function (a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  W.terrainH = function (x, z) {
    var Tn = W.terrain, dx = x - Tn.cx, dz = z - Tn.cz, d = Math.sqrt(dx * dx + dz * dz);
    return Tn.h * (1 - W.smooth(Tn.rIn, Tn.rOut, d));
  };

  /* ---------- ground PBR ---------- */
  W.ground = {
    size: [150, 150], center: [0, -8], repeat: [37, 37],
    map: 'vendor/textures/cobble_diff.jpg', normalMap: 'vendor/textures/cobble_nor.jpg', roughnessMap: 'vendor/textures/cobble_arm.jpg',
    tint: 0x8a94b8, roughness: 0.86, metalness: 0.0, normalScale: 1.32, envIntensity: 0.95,
    /* wet-stone contrast: roughness gamma-curve + slow puddle mask (wetter stones go mirror-slick) */
    wet: { pow: 1.85, mul: 0.92, puddle: 0.85, scale: 0.085 }
  };
  W.plazaFloor = {
    map: 'vendor/textures/plaza_diff.jpg', normalMap: 'vendor/textures/plaza_nor.jpg', roughnessMap: 'vendor/textures/plaza_arm.jpg',
    tile: 4.4, tint: 0xb3a99c, roughness: 0.86, metalness: 0.0, normalScale: 1.2, envIntensity: 1.0,
    wet: { pow: 1.6, mul: 0.95, puddle: 0.5, scale: 0.11 }
  };

  /* ---------- heroine ---------- */
  W.hero = {
    url: 'vendor/models/hero.glb',
    height: 1.62,
    /* GLB faces +Z (measured: face visible from +Z camera, symmetric X/Z bbox 0.644 x 0.702) */
    facingAxis: '+Z',
    clipIdle: 'idle-a', clipWalk: 'walk', clipRun: 'jog',
    walkSpeed: 1.32, runSpeed: 4.05,
    /* natural ground speeds measured from the clips: walk 0.81*hipH(0.80)=0.648 m/s, jog 4.7*0.80=3.76 m/s */
    walkNatural: 0.648, runNatural: 3.76,
    turnRate: 10.5, radius: 0.34, accel: 16, decel: 20
  };

  W.spawn = { x: 0, z: 12.4, yaw: PI };
  W.bounds = { xMin: -17.2, xMax: 17.2, zMin: -28.1, zMax: 22.6 };
  W.camera = { dist: 7.1, minDist: 3.6, maxDist: 11.5, theta: 0.10, phi: 0.065, minPhi: 0.045, maxPhi: 1.12, focusH: 1.28, pull: 0.40, minClear: 0.85, damp: 9.5 };

  /* =====================================================================
     SCATTER — real CC0 GLBs (all instances get THREE.Box3 colliders)
     kind: 'stone' (Wrenholt vertex-colour kit, restyled), 'tex' (Poly Haven PBR)
     carve: arch passage (legs + lintel boxes)  ·  arch spec measured from geometry
     ===================================================================== */
  var S = [];
  function add(o) { S.push(o); return o; }
  function inst(x, z, ry, s, extra) {
    var o = { x: x, z: z, ry: ry || 0, s: s === undefined ? 1 : s };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }

  /* ---- stone kit shared material recipe ---- */
  var KIT = {
    kind: 'stone',
    /* Round-1 real-PBR: Poly Haven CC0 stone (triplanar, UV-less Wrenholt kit) + leaded stained glass */
    stoneSet: 'ashlar', stoneColor: 0xb4c4f6, triScale: 0.40, norStrength: 1.05, roughMin: 0.56, roughMax: 0.97, stoneSat: 0.55, vcGain: 1.74,
    slateColor: 0x8f9bc6, slateScale: 0.85, ivyTint: 0x52654b, envIntensity: 0.85,
    glassSet: 'lancet', glassIntensity: 1.24, glassTint: 0xffffff, glassColor: 0x2a1a0e, glassEmissive: 0xff7a22
  };
  function kit(url, extra, instances) {
    var o = {}; for (var k in KIT) o[k] = KIT[k];
    for (var k2 in extra) o[k2] = extra[k2];
    o.url = 'vendor/scene/' + url + '.glb';
    o.instances = instances;
    S.push(o); return o;
  }

  /* ---------- 1. South entrance: roman arch + glowing lancet walls + corner towers ---------- */
  add({ kind: 'tex', url: 'vendor/scene/roman_arch.glb', tint: 0x97a0c0, rough: 0.86, env: 0.55, carve: { halfW: 0.16, top: 0.60 },
    instances: [inst(0, 21.4, 0, 1.35)] });
  kit('w_lancets', {}, [inst(-6.3, 21.8, 0, 1.25), inst(6.3, 21.8, 0, 1.25)]);
  kit('w_tower', {}, [inst(-9.9, 22.6, 0.1, 1.3), inst(9.9, 22.6, -0.1, 1.3)]);
  kit('w_spire', {}, [inst(-9.9, 22.6, 0.1, 1.3, { y: 7.8 }), inst(9.9, 22.6, -0.1, 1.3, { y: 7.8 })]);
  add({ kind: 'tex', url: 'vendor/scene/large_castle_door.glb', tint: 0x9a8f84, rough: 0.72, env: 0.5,
    instances: [inst(-2.55, 20.95, 1.18, 1.25), inst(2.55, 20.95, -1.18, 1.25)] });

  /* ---------- 2. Street canyon: cloister arcades (4.2m) + staggered glowing lancet gables above ---------- */
  var streetZ = [18.3, 14.1, 9.9, 5.7, 1.5, -2.7];
  kit('w_cloister_arcade', { stoneColor: 0xaabbf0 }, streetZ.map(function (z) { return inst(-6.65, z, PI / 2, 1.05); }));
  kit('w_cloister_arcade', { stoneColor: 0xaabbf0 }, streetZ.map(function (z) { return inst(6.65, z, -PI / 2, 1.05); }));
  /* staggered upper lancet walls (3 per side) — gaps between them open the starry sky over the street */
  kit('w_lancets', { stoneColor: 0xa2b3e7 }, [inst(-6.92, 18.3, PI / 2, 0.86, { y: 3.78 }), inst(-6.92, 9.9, PI / 2, 0.86, { y: 3.78 }), inst(-6.92, 1.5, PI / 2, 0.86, { y: 3.78 })]);
  kit('w_lancets', { stoneColor: 0xa2b3e7 }, [inst(6.92, 14.1, -PI / 2, 0.86, { y: 3.78 }), inst(6.92, 5.7, -PI / 2, 0.86, { y: 3.78 }), inst(6.92, -2.7, -PI / 2, 0.86, { y: 3.78 })]);
  /* backing walls right behind the arcades: warm lancet panes glow through the arches and close the void */
  var backZ = [18.3, 14.9, 11.5, 8.1, 4.7, 1.3, -2.1];
  kit('w_lancets', { stoneColor: 0x93a5da }, backZ.map(function (z) { return inst(-8.95, z, PI / 2, 0.86); }));
  kit('w_lancets', { stoneColor: 0x93a5da }, backZ.map(function (z) { return inst(8.95, z, -PI / 2, 0.86); }));

  /* ---------- 3. Street→plaza corner towers + south plaza walls ---------- */
  kit('w_tower', {}, [inst(-6.9, -3.8, 0.15, 1.35), inst(6.9, -3.8, -0.15, 1.35)]);
  kit('w_spire', {}, [inst(-6.9, -3.8, 0.15, 1.35, { y: 8.1 }), inst(6.9, -3.8, -0.15, 1.35, { y: 8.1 })]);
  kit('w_cloister_arcade', { stoneColor: 0xa6b7eb }, [inst(-9.9, -3.5, 0, 1.35), inst(9.9, -3.5, 0, 1.35)]);
  kit('w_lancets', { stoneColor: 0xa0b1e2 }, [inst(-9.9, -3.78, 0, 1.35, { y: 4.86 }), inst(9.9, -3.78, 0, 1.35, { y: 4.86 })]);

  /* ---------- 4. Plaza east/west arcades + lantern arches (carved passages) ---------- */
  kit('w_cloister_arcade', { stoneColor: 0xaabbf0 }, [inst(-13.2, -7.0, PI / 2, 1.35), inst(-13.2, -23.4, PI / 2, 1.35)]);
  kit('w_cloister_arcade', { stoneColor: 0xaabbf0 }, [inst(13.2, -7.0, -PI / 2, 1.35), inst(13.2, -23.4, -PI / 2, 1.35)]);
  /* backing walls behind the plaza arcades (also close the HDRI horizon seen through the arches) */
  kit('w_lancets', { stoneColor: 0x93a5da }, [inst(-16.7, -6.4, PI / 2, 1.35), inst(-16.7, -24.0, PI / 2, 1.35), inst(16.7, -6.4, -PI / 2, 1.35), inst(16.7, -24.0, -PI / 2, 1.35)]);
  kit('w_ruin_arch', { stoneColor: 0xb4c6f9, ivyTint: 0x6a7d54 }, [inst(-13.6, -15.4, PI / 2, 1.45)]);
  kit('w_ruin_arch', { stoneColor: 0xb4c6f9, ivyTint: 0x6a7d54 }, [inst(13.6, -15.4, -PI / 2, 1.45)]);
  S[S.length - 2].carve = { halfW: 0.16, top: 0.76 };
  S[S.length - 1].carve = { halfW: 0.16, top: 0.76 };
  /* alcove back walls behind the two arches */
  kit('w_lancets', { stoneColor: 0x9aabde }, [inst(-16.7, -12.0, PI / 2, 1.35), inst(-16.7, -18.8, PI / 2, 1.35)]);
  kit('w_lancets', { stoneColor: 0x9aabde }, [inst(16.7, -12.0, -PI / 2, 1.35), inst(16.7, -18.8, -PI / 2, 1.35)]);

  /* ---------- 5. Far north lantern gate: portal + gable + towers + spires + iron gate ---------- */
  kit('w_portal', { stoneColor: 0xacbef0 }, [inst(0, -29.6, 0, 1.2)]);
  kit('w_gable', { stoneColor: 0xacbef0, glassSet: 'rose' }, [inst(0, -29.82, 0, 1.2, { y: 6.0 })]);
  kit('w_tower', { stoneColor: 0xa4b5e9 }, [inst(-8.5, -30.1, 0.08, 1.3), inst(8.5, -30.1, -0.08, 1.3)]);
  kit('w_spire', { stoneColor: 0x9eafe3 }, [inst(-8.5, -30.1, 0.08, 1.3, { y: 7.8 }), inst(8.5, -30.1, -0.08, 1.3, { y: 7.8 })]);
  add({ kind: 'tex', url: 'vendor/scene/large_iron_gate.glb', tint: 0x8a8f9f, rough: 0.55, metalness: 0.6, env: 0.9,
    instances: [inst(0, -28.75, 0, 1.35)] });
  kit('w_buttress', { stoneSet: 'roughstone', triScale: 0.36, stoneColor: 0x9fafe5 }, [inst(-5.05, -28.5, 0, 1.15), inst(5.05, -28.5, 0, 1.15)]);
  /* north-east / north-west corner towers + arcade returns: close the plaza corners to the outer night */
  kit('w_tower', { stoneColor: 0x9fafdf }, [inst(-11.95, -28.6, 0.05, 1.15), inst(11.95, -28.6, -0.05, 1.15)]);
  kit('w_cloister_arcade', { stoneColor: 0xaabbf0 }, [inst(-13.2, -28.1, PI / 2, 1.35), inst(13.2, -28.1, -PI / 2, 1.35)]);
  kit('w_lancets', { stoneColor: 0x93a5da }, [inst(-16.7, -28.4, PI / 2, 1.35), inst(16.7, -28.4, -PI / 2, 1.35)]);

  /* ---------- 6. Distant aqueduct arcade skyline behind the gate ---------- */
  add({ kind: 'tex', url: 'vendor/scene/aqueduct.glb', tint: 0x5e6888, rough: 0.9, env: 0.35,
    instances: [inst(-15.2, -37.5, 0, 1.9), inst(-7.6, -37.5, 0, 1.9), inst(0, -37.8, 0, 1.95), inst(7.6, -37.5, 0, 1.9), inst(15.2, -37.5, 0, 1.9)] });

  /* ---------- 7. Rubble accents ---------- */
  kit('w_rubble', { stoneSet: 'roughstone', triScale: 0.42, stoneColor: 0xa2b3e7 }, [inst(-11.5, -5.3, 0.6, 1.15), inst(11.3, -26.0, 1.9, 1.05), inst(-4.9, 19.6, 2.4, 0.75)]);

  /* =====================================================================
     MARKET PROPS (Poly Haven CC0, texture-optimized GLBs)
     ===================================================================== */
  var M = [];
  function prop(url, extra, instances) {
    var o = { kind: 'tex', url: 'vendor/scene/' + url + '.glb', tint: 0xfff1e0, rough: 0.9, env: 0.6 };
    for (var k in extra) o[k] = extra[k];
    o.instances = instances; M.push(o); return o;
  }
  function P(x, z, ry, s, y, noCol) { var o = { x: x, z: z, ry: ry || 0, s: s === undefined ? 1 : s }; if (y) o.y = y; if (noCol) o.noCol = true; return o; }

  /* ---- 7a. Street lantern strings hardware (brass diya lanterns hung on catenary ropes) ---- */
  W.strings = [
    { z: 16.0, yEdge: 4.28, sag: 0.70, half: 5.25 },
    { z: 11.4, yEdge: 4.28, sag: 0.78, half: 5.25 },
    { z: 6.6, yEdge: 4.28, sag: 0.70, half: 5.25 },
    { z: 1.8, yEdge: 4.28, sag: 0.80, half: 5.25 }
  ];
  var stringLanterns = [];
  W.strings.forEach(function (st) {
    [-4.15, -2.08, 0, 2.08, 4.15].forEach(function (x) {
      var y = st.yEdge - st.sag * (1 - Math.pow(x / st.half, 2));
      stringLanterns.push(P(x, st.z, 0, 2.15, y, true)); // y = rope point (hang)
    });
  });
  stringLanterns.forEach(function (o) { o.hang = true; });
  prop('brass_diya_lantern', { tint: 0xffe2b8, glass: false }, stringLanterns);

  /* ---- 7b. Street lamp posts ---- */
  prop('street_lamp_01', { tint: 0x8d90a6, rough: 0.6, metalness: 0.45, env: 0.9 },
    [P(-5.3, 15.25, 0.35, 1.0), P(5.3, 4.7, -0.35, 1.0), P(-4.5, -27.2, 0.2, 1.15), P(4.5, -27.2, -0.2, 1.15)]);

  /* ---- Stall A (left, z 12.2) : lantern maker's stall — RECORD 02 ---- */
  prop('round_wooden_table_01', {}, [P(-4.55, 12.2, 0.3, 0.85)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-4.78, 12.32, 0.5, 1.5, 0.86, true)]);
  prop('vintage_oil_lamp', { emissive: 0xff9a3a, emissiveIntensity: 1.1 }, [P(-4.28, 12.02, 0.2, 0.82, 0.86, true)]);
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-4.98, 13.08, 0.6, 2.6), P(-3.98, 11.52, -0.4, 1.95), P(-5.86, 12.2, 0, 2.4, 3.02, true)]);
  M[M.length - 1].instances[2].hang = true; M[M.length - 1].instances[2].ry = 0.2;
  prop('wicker_basket_01', {}, [P(-3.92, 12.78, 0.4, 1.2)]);
  prop('food_apple_01', {}, [P(-3.98, 12.72, 0.2, 1.5, 0.125, true), P(-3.86, 12.8, 1.1, 1.4, 0.13, true), P(-3.92, 12.85, 2.2, 1.35, 0.125, true)]);
  prop('wooden_crate_01', {}, [P(-4.6, 10.82, 0.2, 0.9)]);
  prop('food_pomegranate_01', {}, [P(-4.68, 10.75, 0.3, 1.5, 0.33, true), P(-4.52, 10.9, 1.2, 1.45, 0.33, true)]);
  prop('wooden_stool_01', {}, [P(-3.72, 12.18, 0.5, 1.0)]);

  /* ---- Stall B (right, z 8.0) : wine & bread stall ---- */
  prop('dining_table', {}, [P(4.65, 8.0, -0.12, 0.72)]);
  prop('wine_bottles_01', {}, [P(4.65, 8.0, 0.5, 1.5, 0.635, true)]);
  prop('jug_01', {}, [P(4.3, 8.18, 0.3, 1.4, 0.635, true)]);
  prop('wooden_bowl_01', {}, [P(4.95, 7.86, 0.2, 1.3, 0.635, true)]);
  prop('croissant', {}, [P(4.95, 7.86, 0.4, 1.5, 0.71, true)]);
  prop('hamburger_buns', {}, [P(4.36, 7.72, 0.4, 1.4, 0.635, true)]);
  prop('food_pomegranate_01', {}, [P(4.95, 8.24, 0.3, 1.45, 0.635, true), P(4.84, 8.33, 1.2, 1.35, 0.635, true)]);
  prop('wooden_stool_01', {}, [P(3.95, 7.35, 0.9, 1.0)]);
  prop('wine_barrel_01', {}, [P(5.35, 9.15, 0.4, 0.9)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(5.0, 8.22, -0.3, 1.25, 0.635, true)]);
  prop('ceramic_pot', {}, [P(5.22, 6.86, 0.4, 0.9)]);

  /* ---- Stall C (left, z 3.2) : orchard produce stall ---- */
  prop('wooden_crate_01', {}, [P(-4.65, 3.2, 0.15, 0.95), P(-4.72, 3.12, -0.3, 0.82, 0.33, true)]);
  prop('wicker_basket_01', {}, [P(-4.12, 2.65, 0.3, 1.25), P(-4.6, 3.12, 0.6, 1.05, 0.61, true)]);
  prop('food_pears_asian_01', {}, [P(-4.14, 2.63, 0.2, 1.5, 0.135, true), P(-4.02, 2.72, 1.3, 1.4, 0.135, true)]);
  prop('food_apple_01', {}, [P(-4.68, 3.08, 0.4, 1.4, 0.705, true), P(-4.55, 3.16, 1.5, 1.35, 0.705, true)]);
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-4.78, 3.02, 0.9, 2.05, 0.68, true), P(-3.86, 3.72, -0.5, 1.85)]);
  prop('ceramic_pot', {}, [P(-5.02, 4.05, 0.2, 0.95)]);
  prop('wooden_stool_01', {}, [P(-3.85, 3.74, 0.3, 1.0)]);

  /* ---- Stall D (right, z 1.6) : sweets & fruit table ---- */
  prop('round_wooden_table_01', {}, [P(4.7, 1.6, -0.4, 0.8)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(4.86, 1.7, 0.2, 1.3, 0.81, true)]);
  prop('food_apple_01', {}, [P(4.55, 1.5, 0.2, 1.45, 0.815, true), P(4.65, 1.42, 1.2, 1.4, 0.815, true), P(4.48, 1.62, 2.1, 1.35, 0.815, true)]);
  prop('food_pomegranate_01', {}, [P(4.62, 1.84, 0.4, 1.45, 0.815, true)]);
  prop('croissant', {}, [P(4.9, 1.38, 0.7, 1.55, 0.815, true), P(4.78, 1.33, 2.0, 1.45, 0.815, true)]);
  prop('wicker_basket_01', {}, [P(5.25, 2.25, 0.2, 1.2)]);
  prop('food_pears_asian_01', {}, [P(5.24, 2.25, 0.5, 1.4, 0.13, true), P(5.32, 2.18, 1.6, 1.35, 0.13, true)]);
  prop('wooden_stool_01', {}, [P(4.1, 1.02, 0.7, 1.0)]);

  /* ---- Plaza center: bonfire — RECORD 01 ---- */
  prop('stone_fire_pit', { tint: 0xb8b3c2, rough: 0.88, env: 0.5 }, [P(0, -16, 0.3, 2.0)]);
  prop('wooden_stool_01', {}, [P(-2.55, -14.55, 1.2, 1.05), P(2.65, -14.85, -0.9, 1.05), P(-1.95, -18.3, 2.5, 1.0), P(2.15, -17.95, 0.6, 1.0)]);
  prop('wicker_basket_01', {}, [P(3.25, -17.7, 0.5, 1.3)]);
  prop('food_apple_01', {}, [P(3.2, -17.72, 0.3, 1.5, 0.1, true), P(3.32, -17.66, 1.4, 1.45, 0.1, true)]);
  prop('wine_barrel_01', {}, [P(-7.2, -20.6, 0.4, 1.0), P(-8.05, -20.95, 1.1, 0.9)]);
  /* overhead lantern chandelier above the bonfire */
  prop('lantern_chandelier_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(0, -16, 0.2, 3.2, 6.55, true)]);
  M[M.length - 1].instances[0].hang = true;

  /* ---- Plaza east: feast stall — RECORD 04 ---- */
  prop('dining_table', {}, [P(10.0, -12.0, -0.55, 0.95)]);
  prop('wine_bottles_01', {}, [P(10.0, -12.0, 0.7, 1.8, 0.845, true)]);
  prop('jug_01', {}, [P(9.58, -11.72, 0.4, 1.6, 0.845, true)]);
  prop('wooden_bowl_01', {}, [P(10.5, -12.28, 0.2, 1.5, 0.845, true)]);
  prop('croissant', {}, [P(10.5, -12.28, 0.5, 1.7, 0.93, true), P(10.44, -12.2, 1.7, 1.55, 0.93, true)]);
  prop('hamburger_buns', {}, [P(9.72, -12.42, 0.7, 1.7, 0.845, true)]);
  prop('food_pomegranate_01', {}, [P(10.3, -11.66, 0.4, 1.6, 0.845, true), P(10.42, -11.58, 1.3, 1.5, 0.845, true)]);
  prop('food_apple_01', {}, [P(10.62, -11.92, 0.2, 1.55, 0.845, true), P(10.52, -11.84, 1.1, 1.5, 0.845, true), P(10.72, -12.0, 2.0, 1.45, 0.845, true)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(10.78, -12.4, -0.2, 1.5, 0.845, true)]);
  prop('vintage_oil_lamp', { emissive: 0xff9a3a, emissiveIntensity: 1.1 }, [P(9.32, -12.02, 0.4, 1.0, 0.845, true)]);
  prop('wine_barrel_01', {}, [P(11.5, -11.15, 0.7, 1.0), P(8.78, -13.0, 0.2, 0.9)]);
  prop('wooden_crate_01', {}, [P(11.42, -13.42, 0.3, 1.0)]);
  prop('food_pears_asian_01', {}, [P(11.4, -13.42, 0.4, 1.6, 0.37, true)]);
  prop('wooden_stool_01', {}, [P(9.18, -11.0, 0.4, 1.05), P(10.86, -13.12, 1.4, 1.05)]);
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(11.2, -12.4, 0.5, 2.55), P(8.88, -11.15, -0.6, 2.2)]);

  /* ---- Plaza SW: guardian statue — RECORD 05 ---- */
  prop('gothic_statue', { tint: 0xb8b4c4, rough: 0.62, metalness: 0.25, env: 0.8 }, [P(-9.6, -9.6, 2.16, 1.35)]);
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-8.35, -9.25, 0.4, 2.3)]);
  prop('wooden_crate_01', {}, [P(-10.65, -8.35, 0.6, 0.8)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-10.6, -8.3, 0.5, 1.4, 0.3, true)]);

  /* ---- West & east arch lantern alcoves ---- */
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-15.0, -15.4, 0.3, 2.75), P(15.0, -15.4, -0.3, 2.75)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-15.55, -14.2, 0.7, 2.1), P(15.55, -14.2, -0.7, 2.1)]);
  prop('wooden_crate_01', {}, [P(-15.25, -16.95, 0.4, 0.9), P(15.25, -16.95, -0.4, 0.9)]);
  prop('wine_barrel_01', {}, [P(-15.4, -17.6, 0.3, 0.9), P(15.4, -17.6, -0.3, 0.9)]);

  /* ---- North gate lanterns (hung on the portal face) ---- */
  prop('brass_diya_lantern', { tint: 0xffe2b8 }, [P(-3.0, -28.5, 0, 2.8, 5.45, true), P(3.0, -28.5, 0, 2.8, 5.45, true), P(-1.35, -28.5, 0, 2.5, 5.0, true), P(1.35, -28.5, 0, 2.5, 5.0, true)]);
  M[M.length - 1].instances.forEach(function (o) { o.hang = true; });

  W.scatter = S.concat(M);

  /* =====================================================================
     LIGHTS (warm lantern pools + flickering bonfire) & GLOW SPRITES
     ===================================================================== */
  W.pointLights = [
    { pos: [0, 1.55, -16], color: 0xff8a3a, intensity: 34, dist: 24, decay: 2.0, flicker: 1, key: 'fire' },
    { pos: [0, 4.8, -16], color: 0xffb060, intensity: 12, dist: 16, decay: 2.0, flicker: 0.25, key: 'chandelier' },
    { pos: [-3.7, 2.7, 12.2], color: 0xffa050, intensity: 13, dist: 13, decay: 2.0, flicker: 0.5, key: 'stallA' },
    { pos: [3.9, 2.6, 8.0], color: 0xffa050, intensity: 11, dist: 12, decay: 2.0, flicker: 0.5, key: 'stallB' },
    { pos: [-3.7, 2.7, 3.2], color: 0xffa050, intensity: 11, dist: 12, decay: 2.0, flicker: 0.5, key: 'stallC' },
    { pos: [3.9, 2.8, 1.6], color: 0xffa050, intensity: 10, dist: 11, decay: 2.0, flicker: 0.5, key: 'stallD' },
    { pos: [-9.4, 1.9, -9.9], color: 0xffb060, intensity: 9, dist: 10, decay: 2.0, flicker: 0.6, key: 'guardian' },
    { pos: [9.9, 2.1, -12.0], color: 0xffa050, intensity: 11, dist: 11, decay: 2.0, flicker: 0.5, key: 'feast' },
    { pos: [-13.3, 2.6, -15.4], color: 0xffa050, intensity: 9, dist: 10, decay: 2.0, flicker: 0.55, key: 'archW' },
    { pos: [13.3, 2.6, -15.4], color: 0xffa050, intensity: 8, dist: 10, decay: 2.0, flicker: 0.55, key: 'archE' },
    { pos: [0, 4.6, -26.6], color: 0xff9a4a, intensity: 40, dist: 24, decay: 2.0, flicker: 0.3, key: 'gate' }
  ];

  /* warm additive glow sprites (Kenney glow.png) at lanterns — restrained halos, no cones */
  W.glows = [];
  function glow(x, y, z, scale, color, opacity, key) { W.glows.push({ pos: [x, y, z], scale: scale, color: color === undefined ? 0xffa850 : color, opacity: opacity === undefined ? 0.5 : opacity, key: key || '' }); }
  /* street string lanterns */
  W.strings.forEach(function (st) {
    [-4.15, -2.08, 0, 2.08, 4.15].forEach(function (x) {
      var y = st.yEdge - st.sag * (1 - Math.pow(x / st.half, 2)) - 0.42;
      glow(x, y, st.z, 1.15, 0xffa850, 0.55, 'string');
    });
  });
  /* stalls */
  glow(-4.78, 1.28, 12.32, 1.55, 0xffa850, 0.6, 'stallA'); glow(-4.28, 1.45, 12.02, 1.0, 0xffa850, 0.55, 'stallA');
  glow(-4.98, 0.52, 13.08, 0.95, 0xffa850, 0.5, 'stallA'); glow(-3.98, 0.42, 11.52, 0.8, 0xffa850, 0.5, 'stallA');
  glow(-5.86, 2.72, 12.2, 1.15, 0xffa850, 0.55, 'stallA');
  glow(5.0, 1.02, 8.22, 1.25, 0xffa850, 0.55, 'stallB');
  glow(-4.78, 1.16, 3.02, 1.15, 0xffa850, 0.55, 'stallC'); glow(-3.86, 0.42, 3.72, 0.8, 0xffa850, 0.48, 'stallC');
  glow(4.86, 1.24, 1.7, 1.25, 0xffa850, 0.55, 'stallD');
  /* street lamps bulbs */
  glow(-5.3, 3.42, 15.25, 1.2, 0xffb060, 0.5, 'lamp'); glow(5.3, 3.42, 4.7, 1.2, 0xffb060, 0.5, 'lamp');
  glow(-4.5, 3.95, -27.2, 1.35, 0xffb060, 0.55, 'gate'); glow(4.5, 3.95, -27.2, 1.35, 0xffb060, 0.55, 'gate');
  /* chandelier + bonfire core */
  glow(0, 5.05, -16, 2.6, 0xffb060, 0.45, 'chandelier');
  glow(0, 0.95, -16, 3.4, 0xff9040, 0.62, 'fire');
  /* statue, feast, arches */
  glow(-9.4, 1.55, -9.7, 1.2, 0xffa850, 0.5, 'guardian'); glow(-8.35, 0.46, -9.25, 0.85, 0xffa850, 0.45, 'guardian');
  glow(10.78, 1.34, -12.4, 1.3, 0xffa850, 0.55, 'feast'); glow(9.32, 1.35, -12.02, 0.9, 0xffa850, 0.5, 'feast');
  glow(11.2, 0.46, -12.4, 0.9, 0xffa850, 0.5, 'feast'); glow(8.88, 0.4, -11.15, 0.8, 0xffa850, 0.48, 'feast');
  glow(-15.0, 0.6, -15.4, 1.0, 0xffa850, 0.5, 'archW'); glow(-15.55, 0.78, -14.2, 1.15, 0xffa850, 0.55, 'archW');
  glow(15.0, 0.6, -15.4, 1.0, 0xffa850, 0.5, 'archE'); glow(15.55, 0.78, -14.2, 1.15, 0xffa850, 0.55, 'archE');
  /* gate lanterns */
  glow(-3.0, 4.9, -28.5, 1.5, 0xffa850, 0.55, 'gate'); glow(3.0, 4.9, -28.5, 1.5, 0xffa850, 0.55, 'gate');
  glow(-1.35, 4.5, -28.5, 1.35, 0xffa850, 0.55, 'gate'); glow(1.35, 4.5, -28.5, 1.35, 0xffa850, 0.55, 'gate');

  /* =====================================================================
     RECORDS — 5 clickable festival records (Raycaster) → slide drawer
     ===================================================================== */
  W.records = [
    {
      id: 'bonfire', num: '01', area: '[광장 중앙]', short: '[꺼지지 않는 화덕]',
      tag: '[기록 01 · 불]', title: '[꺼지지 않는 화덕]',
      anchor: [0, 2.5, -16], halo: [0, 1.25, -16], haloScale: 3.6, haloColor: 0xff9a4a,
      proxy: { x: 0, y: 1.2, z: -16, w: 3.4, h: 2.6, d: 3.4 },
      desc: '[광장 한가운데 놓인 둥근 돌 화덕. 축제 첫날 밤 불을 붙인 뒤 마지막 날 새벽까지 불씨가 한 번도 꺼진 적이 없다고 전해집니다.]',
      points: [
        '[화덕 둘레는 어른 두 사람이 팔을 벌려도 닿지 않을 만큼 넓습니다.]',
        '[불티는 바람을 타고 위로 떠올라 광장의 등불 줄기 사이를 스칩니다.]',
        '[다섯 기록이 이 화덕을 중심으로 원을 그리며 놓여 있습니다.]'
      ],
      lore: '[세계관 기록] [불씨를 나눠 가진 집은 그해 겨울 눈이 얕게 온다고 믿어, 사람들은 작은 등불에 불을 옮겨 집으로 돌아갑니다.]',
      meta: 'stone_fire_pit — Poly Haven · CC0 1.0'
    },
    {
      id: 'lamp', num: '02', area: '[거리 왼편]', short: '[등공방 노점]',
      tag: '[기록 02 · 등]', title: '[등공방 노점]',
      anchor: [-4.5, 2.35, 12.2], halo: [-4.6, 1.3, 12.2], haloScale: 2.4, haloColor: 0xffb45c,
      proxy: { x: -4.5, y: 1.2, z: 12.2, w: 2.6, h: 2.4, d: 2.9 },
      desc: '[거리 왼편 첫 번째 노점. 놋쇠 등잔과 나무 등롱, 기름 램프가 가지런히 놓여 있고 해 질 무렵이면 이곳에서 가장 먼저 불을 붙입니다.]',
      points: [
        '[나무 등롱 안의 유리잔은 해가 진 뒤에도 한밤까지 온기를 머금습니다.]',
        '[놋쇠 등잔은 줄에 매달려 거리 위로 이어지고, 바람이 불면 낮게 흔들립니다.]',
        '[등을 사 간 사람은 한 해 동안 어두운 길에서 길을 잃지 않는다고 합니다.]'
      ],
      lore: '[세계관 기록] [등공은 해마다 같은 자리에 앉아 첫 손님에게 가장 작은 등잔을 건넵니다. 그 불씨가 온 거리의 등불로 번진다고 합니다.]',
      meta: 'Lantern_01 · wooden_lantern_01 · vintage_oil_lamp · brass_diya_lantern — Poly Haven · CC0 1.0'
    },
    {
      id: 'arch', num: '03', area: '[광장 서쪽]', short: '[달빛 아치]',
      tag: '[기록 03 · 문]', title: '[달빛 아치]',
      anchor: [-13.4, 4.3, -15.4], halo: [-13.2, 3.1, -15.4], haloScale: 3.0, haloColor: 0xffc070,
      proxy: { x: -13.9, y: 1.4, z: -15.4, w: 3.0, h: 2.8, d: 5.6 },
      desc: '[광장 서쪽을 지키는 낡은 석조 아치. 아치 틈으로 달이 정확히 걸리는 밤이면 축제의 막이 오른다고 전해집니다.]',
      points: [
        '[아치 안쪽은 돌 하나로 깎아 올린 듯 이음매가 거의 보이지 않습니다.]',
        '[아치를 지나면 등불 몇 기가 놓인 작은 안뜰이 나옵니다.]',
        '[담쟁이 잎은 해마다 겨울에도 마르지 않아 사람들은 이를 축복의 표식이라 부릅니다.]'
      ],
      lore: '[세계관 기록] [축제의 시작을 알리는 깃발은 언제나 이 아치 아래에서 먼저 펄럭입니다.]',
      meta: 'w_ruin_arch — Wrenholt Gothic Abbey kit (Carve) · CC0 1.0'
    },
    {
      id: 'feast', num: '04', area: '[광장 동쪽]', short: '[밤의 만찬 노점]',
      tag: '[기록 04 · 상]', title: '[밤의 만찬 노점]',
      anchor: [10.0, 2.15, -12.0], halo: [10.0, 1.35, -12.0], haloScale: 2.5, haloColor: 0xffb45c,
      proxy: { x: 10.0, y: 1.2, z: -12.0, w: 3.0, h: 2.4, d: 3.2 },
      desc: '[체크무늬 식탁보가 덮인 긴 상. 포도주 병과 구운 빵, 석류와 배가 놓여 있고 지나가는 이에게 작은 잔을 건넵니다.]',
      points: [
        '[빵은 해가 진 뒤 한 번 더 구워 껍질이 바삭합니다.]',
        '[석류와 배는 광장 뒤편 과수원에서 그날 아침에 실어 옵니다.]',
        '[긴 상 끝자리는 늘 비워 두는데, 축제를 찾아온 손님의 자리라고 합니다.]'
      ],
      lore: '[세계관 기록] [한 잔을 나눈 두 사람은 다음 축제에서 다시 만나 인사하기로 약속한다고 합니다.]',
      meta: 'dining_table · wine_bottles_01 · jug_01 · wooden_bowl_01 · food_* — Poly Haven · CC0 1.0'
    },
    {
      id: 'guardian', num: '05', area: '[광장 남서]', short: '[길을 지키는 석상]',
      tag: '[기록 05 · 수호]', title: '[길을 지키는 석상]',
      anchor: [-9.6, 2.85, -9.6], halo: [-9.6, 1.55, -9.6], haloScale: 2.3, haloColor: 0xffb45c,
      proxy: { x: -9.6, y: 1.4, z: -9.6, w: 2.5, h: 2.8, d: 2.5 },
      desc: '[광장 남서쪽 모퉁이에 선 갑옷 입은 석상. 손에 쥔 등불 하나로 축제가 끝난 뒤에도 어두운 골목을 밝힌다고 전해집니다.]',
      points: [
        '[갑옷 표면은 오랜 비바람에 매끈하게 닳아 달빛을 그대로 되비춥니다.]',
        '[석상 발치의 등불은 축제가 끝나도 함께 거두지 않습니다.]',
        '[광장을 한 바퀴 돌면 이 석상을 마지막으로 다섯 기록이 모두 모입니다.]'
      ],
      lore: '[세계관 기록] [사람들은 석상의 등불이 흔들리는 밤이면 다음 날 아침 축제에 새로운 손님이 온다고 이야기합니다.]',
      meta: 'gothic_statue — Poly Haven · CC0 1.0'
    }
  ];

  /* ---------- VFX (Kenney Particle Pack CC0 sprites, local vendor/vfx) ---------- */
  W.vfx = {
    base: 'vendor/vfx/',
    files: { glow: 'glow.png', spark: 'spark.png', smoke: 'smoke_atlas.png', flame: 'flame_atlas.png' }
  };
  W.bonfire = { x: 0, y: 0.45, z: -16 };
})();
