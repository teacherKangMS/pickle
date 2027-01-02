/* =====================================================================
   World 03 — 🏮 야간 등불 축제 거리  ·  Lantern Night Market (v3.4 · Round 5)
   Track B · 게임형 탐험 (WASD / 클릭 이동 / 드래그 궤도 카메라 / Raycaster 기록)
   Round 5: 맵 전체 조감 카메라 줌아웃 + [꾸미기 모드] 스튜디오 에디터 +
   현대적이고 선명한 야간 조명 밸런스(청람빛 하늘 바운스 × 호박색 등불 대비).
   ALL assets are bundled locally under vendor/ — asset credits & licenses:
   see README.md and CREDITS.txt (never shown in the in-world UI).
   ===================================================================== */
(function () {
  var T = THREE;
  var W = window.WORLD_CONFIG = {};
  var PI = Math.PI;

  W.id = 'w03';
  W.title = '[야간 등불 축제 거리]';
  W.exposure = 1.18;
  W.fov = 46;
  W.near = 0.08;
  W.far = 520;
  W.dprMax = 1.75;
  W.fog = { color: 0x0b1430, density: 0.0110, overviewMul: 0.24 };

  /* ---------- post pass (ACES + film grade + IGN dither) ---------- */
  W.post = {
    dither: 1.35, contrast: 1.055, saturation: 1.13,
    lift: [0.005, 0.007, 0.016], gain: [1.025, 1.01, 0.99], vignette: 0.16
  };

  /* ---------- modern night lighting balance (Round 5) ---------- */
  W.lighting = {
    hemiSky: 0x4b6cd4, hemiGround: 0x2a221c, hemiIntensity: 0.92,
    moonColor: 0xbdd2ff, moonIntensity: 1.42,
    warmColor: 0xffb274, warmIntensity: 0.42
  };

  /* ---------- sky: real night HDRI -> PMREMGenerator IBL ---------- */
  W.sky = {
    url: 'vendor/sky/sky_night_1k.hdr',
    backgroundIntensity: 0.92,
    grade: { horizonMul: 0.82, gain: [0.84, 0.92, 1.12] },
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
    tint: 0x9aa5cc, roughness: 0.86, metalness: 0.0, normalScale: 1.32, envIntensity: 1.14,
    /* wet-stone contrast: roughness gamma-curve + slow puddle mask (wetter stones go mirror-slick) */
    wet: { pow: 1.85, mul: 0.92, puddle: 0.85, scale: 0.085 }
  };
  W.plazaFloor = {
    map: 'vendor/textures/plaza_diff.jpg', normalMap: 'vendor/textures/plaza_nor.jpg', roughnessMap: 'vendor/textures/plaza_arm.jpg',
    tile: 4.4, tint: 0xc3b8a8, roughness: 0.86, metalness: 0.0, normalScale: 1.2, envIntensity: 1.16,
    wet: { pow: 1.6, mul: 0.95, puddle: 0.5, scale: 0.11 }
  };

  /* ---------- heroine (Silver Mage — 은발 마법사, CC0 1.0 · 65본 · 59,046 tris · 클립 10종) ---------- */
  W.hero = {
    url: 'vendor/models/hero.glb',
    height: 1.80,
    /* GLB faces +Z (measured: Mouth mesh at +Z, face visible from +Z camera, bbox 1.030 x 0.500, y 0..1.80) */
    facingAxis: '+Z',
    clipIdle: 'Idle', clipWalk: 'Walk', clipRun: 'Jog',
    walkSpeed: 1.55, runSpeed: 4.70,
    /* natural ground speeds measured from the clips (stance-foot travel): Walk 1.00 m/s, Jog 5.90 m/s */
    walkNatural: 1.00, runNatural: 5.90,
    /* Round 2 feel pass: base speeds +17% / +16%, snappier accel/decel + turn, ease-in arrival */
    turnRate: 12.0, radius: 0.34, accel: 19, decel: 25, arriveDist: 0.16, arriveEase: 0.62
  };

  W.spawn = { x: 0, z: 12.4, yaw: PI };
  /* Round 3: bounds widened east/west for the moonlit garden (−x) and the stone cloister rest court (+x) */
  W.bounds = { xMin: -35.2, xMax: 35.2, zMin: -28.1, zMax: 22.6 };
  /* Round 5 zoom-out: maxDist 11.5 -> 66m (portrait auto-scales to 2.05x), beyond ~11.5m the camera
     blends to a whole-map quarter/top overview: focus glides to the map centre (0, -4.5) and the
     elevation rises toward 1.02 rad (58 deg) so the market, west garden and east cloister all fit. */
  W.camera = {
    dist: 7.1, minDist: 3.6, maxDist: 72, theta: 0.10, phi: 0.065, minPhi: 0.045, maxPhi: 1.12,
    focusH: 1.28, pull: 0.40, minClear: 0.85, damp: 9.5,
    overview: { from: 11.5, toFrac: 0.9, phi: 1.02, cx: 0, cz: -5.0, focusY: 0.8, portraitScale: 2.05 }
  };

  /* =====================================================================
     SCATTER — bundled GLB models (all instances get THREE.Box3 colliders)
     kind: 'stone' (vertex-colour stone kit, restyled), 'tex' (textured glTF props)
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
    /* Round-1 real-PBR: stone PBR texture sets (world-space triplanar, UV-less kit) + leaded stained glass */
    stoneSet: 'ashlar', stoneColor: 0xc0d0fb, triScale: 0.40, norStrength: 1.05, roughMin: 0.56, roughMax: 0.97, stoneSat: 0.55, vcGain: 1.74,
    slateColor: 0xa6b4e2, slateScale: 0.85, ivyTint: 0x52654b, envIntensity: 0.85,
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
  /* gateway walls behind the two arches — Round 3 opened the middle into a 2.4m gateway
     (z −16.6‥−14.2) that leads through to the west moonlit garden and the east cloister rest court */
  kit('w_lancets', { stoneColor: 0x9aabde }, [inst(-16.7, -11.5, PI / 2, 1.35), inst(-16.7, -19.3, PI / 2, 1.35)]);
  kit('w_lancets', { stoneColor: 0x9aabde }, [inst(16.7, -11.5, -PI / 2, 1.35), inst(16.7, -19.3, -PI / 2, 1.35)]);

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
    instances: [inst(-15.2, -37.5, 0, 1.9, { noCol: true }), inst(-7.6, -37.5, 0, 1.9, { noCol: true }), inst(0, -37.8, 0, 1.95, { noCol: true }), inst(7.6, -37.5, 0, 1.9, { noCol: true }), inst(15.2, -37.5, 0, 1.9, { noCol: true })] });

  /* ---------- 7. Rubble accents ---------- */
  kit('w_rubble', { stoneSet: 'roughstone', triScale: 0.42, stoneColor: 0xa2b3e7 }, [inst(-11.5, -5.3, 0.6, 1.15), inst(11.3, -26.0, 1.9, 1.05), inst(-4.9, 19.6, 2.4, 0.75)]);

  /* =====================================================================
     MARKET PROPS (texture-optimized GLB props)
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

  /* ---- West & east arch lantern alcoves (Round 3: 통행로 가장자리로 비켜 세워 관문 통행 확보) ---- */
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-15.0, -16.25, 0.3, 2.75), P(15.0, -16.25, -0.3, 2.75)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-15.72, -13.5, 0.7, 2.0), P(15.72, -13.5, -0.7, 2.0)]);
  prop('wooden_crate_01', {}, [P(-15.25, -16.95, 0.4, 0.9), P(15.25, -16.95, -0.4, 0.9)]);
  prop('wine_barrel_01', {}, [P(-15.4, -17.6, 0.3, 0.9), P(15.4, -17.6, -0.3, 0.9)]);

  /* ---- North gate lanterns (hung on the portal face) ---- */
  prop('brass_diya_lantern', { tint: 0xffe2b8 }, [P(-3.0, -28.5, 0, 2.8, 5.45, true), P(3.0, -28.5, 0, 2.8, 5.45, true), P(-1.35, -28.5, 0, 2.5, 5.0, true), P(1.35, -28.5, 0, 2.5, 5.0, true)]);
  M[M.length - 1].instances.forEach(function (o) { o.hang = true; });

  /* =====================================================================
     ROUND 3 — 확장 구역 ① WEST 달빛 정원 ② EAST 석조 회랑 쉼터
     구조물은 번들된 석조 키트(PBR 트리플래너·스테인드글라스), 소품은 전부
     로컬 번들 실사 PBR GLB 배치만으로 구성한다.
     ===================================================================== */

  /* ---- 8a. West 달빛 정원 외곽: 창이 빛나는 석조 벽이 정원을 감싼다 ---- */
  /* GIGA-03: z -12.7..-8.9 구간은 서쪽 관문(달빛 정원 → 서쪽 정원길)으로 개방 (세 번째 패널 제거) */
  kit('w_lancets', { stoneColor: 0x9fb0e4 }, [inst(-33.2, -20.8, PI / 2, 1.35), inst(-33.2, -15.4, PI / 2, 1.35)]);
  kit('w_lancets', { stoneColor: 0x96a7db }, [inst(-30.5, -22.5, 0, 1.35), inst(-25.1, -22.5, 0, 1.35), inst(-19.7, -22.5, 0, 1.35)]);
  kit('w_lancets', { stoneColor: 0x96a7db }, [inst(-30.5, -8.3, 0, 1.35), inst(-25.1, -8.3, 0, 1.35), inst(-19.7, -8.3, 0, 1.35)]);
  /* 담쟁이 아치 → 정원 서쪽 벽 앞의 달빛 니치 (통행구 없는 장식) */
  kit('w_ruin_arch', { stoneColor: 0xb4c6f9, ivyTint: 0x6a7d54 }, [inst(-31.5, -15.4, PI / 2, 1.0)]);

  /* ---- 8b. East 석조 회랑 쉼터: 3면 회랑 아치 + 그 뒤 창벽 ---- */
  kit('w_cloister_arcade', { stoneColor: 0xa6b7eb }, [inst(19.4, -21.4, 0, 1.05), inst(23.6, -21.4, 0, 1.05)]);
  kit('w_cloister_arcade', { stoneColor: 0xa6b7eb }, [inst(19.4, -9.4, PI, 1.05), inst(23.6, -9.4, PI, 1.05)]);
  /* GIGA-03: z -13.7..-9.5 구간은 동쪽 관문(회랑 쉼터 → 동쪽 회랑길)으로 개방 (첫 패널 2장 제거) */
  kit('w_cloister_arcade', { stoneColor: 0xa6b7eb }, [inst(26.1, -15.8, -PI / 2, 1.05), inst(26.1, -20.0, -PI / 2, 1.05)]);
  kit('w_lancets', { stoneColor: 0x93a5da }, [inst(28.3, -17.2, -PI / 2, 1.35), inst(28.3, -22.6, -PI / 2, 1.35)]);
  kit('w_lancets', { stoneColor: 0x96a7db }, [inst(19.9, -23.4, 0, 1.35), inst(25.3, -23.4, 0, 1.35)]);
  kit('w_lancets', { stoneColor: 0x96a7db }, [inst(19.9, -7.4, 0, 1.35), inst(25.3, -7.4, 0, 1.35)]);

  /* ---- 8c. West 달빛 정원 소품: 중앙 은빛 말 조각상 · 코린트 기둥 4주 · 벤치 · 화단 · 고사리 ---- */
  prop('horse_statue_01', { tint: 0xdfe8ff, rough: 0.66, env: 0.9 }, [P(-24.95, -15.4, 0, 13.0)]);
  prop('corinthian_column', { tint: 0xc4cde9, rough: 0.86, env: 0.6 },
    [P(-27.8, -18.3, 0.25, 1.0), P(-27.8, -12.5, -0.15, 1.0), P(-22.1, -18.3, 0.1, 1.0), P(-22.1, -12.5, -0.2, 1.0)]);
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-27.8, -18.3, 0.3, 2.0, 3.37, true), P(-22.1, -12.5, -0.2, 2.0, 3.37, true)]);
  prop('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 },
    [P(-24.95, -9.75, 0, 1.05), P(-24.95, -21.05, PI, 1.05), P(-31.6, -19.0, -PI / 2, 1.05)]);
  prop('planter_box_03', {}, [P(-29.0, -21.25, 0, 1.0), P(-20.6, -21.25, 0, 1.0), P(-29.0, -9.55, 0, 1.0), P(-20.6, -9.55, 0, 1.0)]);
  prop('planter_box_01', {}, [P(-19.15, -19.55, PI / 2, 1.0), P(-19.15, -11.25, PI / 2, 1.0), P(-30.55, -11.05, 0, 1.0), P(-30.55, -19.75, 0, 1.0)]);
  prop('fern_02', { tint: 0xdfe9d0 }, [
    P(-29.0, -21.25, 0.3, 0.62, 0.62, true), P(-20.6, -21.25, 1.1, 0.66, 0.62, true), P(-29.0, -9.55, 2.0, 0.6, 0.62, true), P(-20.6, -9.55, 0.8, 0.64, 0.62, true),
    P(-19.15, -19.55, 0.5, 0.6, 0.30, true), P(-19.15, -11.25, 1.4, 0.58, 0.30, true), P(-30.55, -11.05, 0.2, 0.62, 0.30, true), P(-30.55, -19.75, 1.8, 0.6, 0.30, true),
    P(-31.4, -10.0, 0.4, 0.7, 0, true), P(-18.3, -20.6, 1.2, 0.68, 0, true), P(-18.3, -9.9, 2.4, 0.72, 0, true),
    P(-26.6, -18.9, 0.9, 0.6, 0, true), P(-23.3, -18.7, 1.7, 0.62, 0, true), P(-23.4, -12.1, 0.2, 0.6, 0, true)]);
  prop('potted_plant_04', {}, [P(-26.05, -10.05, 0.3, 1.35, 0, true), P(-23.0, -20.9, 1.5, 1.3, 0, true), P(-31.45, -19.95, 0.8, 1.25, 0, true), P(-18.5, -13.3, 2.2, 1.25, 0, true)]);
  prop('planter_pot_clay', { tint: 0xe8d6c6 }, [P(-26.6, -10.0, 0.5, 1.3, 0, true), P(-23.35, -21.15, 1.3, 1.25, 0, true), P(-30.7, -21.15, 0.2, 1.25, 0, true), P(-31.7, -11.5, 2.1, 1.2, 0, true)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-28.75, -21.2, 0.4, 1.5, 0.86, true), P(-26.9, -9.95, 0.2, 1.7, 0, true), P(-18.0, -19.2, 0.6, 1.8, 0, true)]);
  prop('vintage_oil_lamp', { emissive: 0xff9a3a, emissiveIntensity: 1.1 }, [P(-22.5, -13.2, 0.3, 1.05, 0, true)]);
  /* Round 6: 달빛 정원 남서쪽 알코브의 보물상자 (보상·탐험 소품) · 옆에 작은 촛불 글로우 */
  prop('chest_treasure', { tint: 0xffffff, rough: 1.0, env: 0.55 }, [P(-31.65, -9.65, 0.8, 1.25)]);

  /* ---- 8d. East 석조 회랑 쉼터 소품: 원탁·의자·대리석 흉상·화단·장독 ---- */
  prop('wooden_table_02', {}, [P(21.54, -15.4, 0.15, 1.0)]);
  prop('antique_ceramic_vase_01', { tint: 0xf0f0ff }, [P(21.05, -15.55, 0.4, 1.25, 0.80, true)]);
  prop('brass_goblets', { tint: 0xffe8c4 }, [P(21.9, -15.3, 0.4, 1.0, 0.80, true)]);
  prop('jug_01', {}, [P(21.3, -15.12, 0.6, 1.2, 0.80, true)]);
  prop('wine_bottles_01', {}, [P(21.92, -15.08, 0.25, 0.9, 0.80, true)]);
  prop('lemon', {}, [P(21.18, -15.32, 0.3, 1.5, 0.815, true), P(21.5, -15.08, 1.3, 1.45, 0.815, true)]);
  prop('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 }, [P(21.54, -12.55, 0, 1.05), P(21.54, -18.25, PI, 1.05)]);
  prop('planter_box_03', {}, [P(23.7, -20.65, 0, 1.0)]);
  prop('marble_bust_01', { tint: 0xdfe6ff, rough: 0.62, env: 0.85 }, [P(23.7, -20.65, PI, 1.25, 0.86, true)]);
  prop('planter_box_01', {}, [P(18.15, -17.25, PI / 2, 1.0), P(18.15, -13.55, PI / 2, 1.0)]);
  prop('fern_02', { tint: 0xdfe9d0 }, [
    P(18.15, -17.25, 0.4, 0.6, 0.30, true), P(18.15, -13.55, 1.6, 0.6, 0.30, true),
    P(25.3, -11.9, 0.4, 0.7, 0, true), P(25.2, -19.4, 1.3, 0.68, 0, true), P(17.75, -11.9, 2.1, 0.66, 0, true)]);
  prop('wine_barrel_01', {}, [P(17.85, -20.5, 0.4, 1.0), P(18.65, -20.62, 1.0, 0.92)]);
  prop('wooden_crate_02', {}, [P(18.2, -10.7, PI / 2, 0.95)]);
  prop('lemon', {}, [P(17.95, -10.62, 0.2, 1.5, 0.445, true), P(18.15, -10.82, 1.2, 1.45, 0.445, true), P(18.4, -10.6, 2.2, 1.4, 0.445, true)]);
  prop('yellow_onion', {}, [P(18.32, -10.78, 0.5, 1.5, 0.445, true), P(18.05, -10.55, 1.6, 1.45, 0.445, true)]);
  prop('wooden_bucket_01', {}, [P(24.75, -20.3, 0.4, 1.15)]);
  prop('wicker_basket_01', {}, [P(24.85, -10.7, 0.4, 1.3)]);
  prop('food_pomegranate_01', {}, [P(24.85, -10.7, 0.3, 1.5, 0.17, true), P(24.92, -10.63, 1.2, 1.4, 0.17, true)]);
  prop('ceramic_pot', {}, [P(25.15, -17.6, 0.4, 0.95)]);
  prop('planter_pot_clay', { tint: 0xe8d6c6 }, [P(24.9, -13.1, 0.4, 1.25, 0, true), P(19.0, -11.1, 0.3, 1.2, 0, true), P(19.05, -19.85, 0.7, 1.2, 0, true)]);
  prop('potted_plant_04', {}, [P(24.55, -13.4, 0.3, 1.3, 0, true), P(19.35, -11.35, 1.2, 1.25, 0, true), P(24.4, -20.75, 2.0, 1.25, 0, true)]);
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(25.45, -15.4, 0.3, 2.1), P(19.6, -10.35, 0.4, 2.0), P(20.0, -20.55, -0.3, 2.0)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(21.55, -15.72, 0.3, 1.35, 0.80, true), P(24.2, -12.1, 0.5, 1.75, 0, true), P(18.9, -17.4, 0.2, 1.7, 0, true)]);

  /* ---- 8e. 거리 벽면 노점 보강 (Round 3): 양옆 벽을 따라 긴 상·벤치·바구니·오크통·과일·안내판 ---- */
  /* L1 — 왼편 z 17.25: 술과 도자기 좌판 */
  prop('WoodenTable_01', {}, [P(-5.55, 17.25, PI / 2, 1.05)]);
  prop('antique_ceramic_vase_01', { tint: 0xf0f0ff }, [P(-5.55, 16.72, 0.4, 1.3, 0.578, true)]);
  prop('brass_goblets', { tint: 0xffe8c4 }, [P(-5.5, 17.5, 0.5, 1.1, 0.578, true)]);
  prop('lemon', {}, [P(-5.35, 16.98, 0.2, 1.5, 0.585, true), P(-5.32, 17.08, 1.1, 1.45, 0.585, true)]);
  prop('wooden_bucket_01', {}, [P(-5.85, 15.75, 0.4, 1.15)]);
  /* L2 — 왼편 z 14.0: 벤치 · 상자 · 등불 */
  prop('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 }, [P(-5.8, 14.05, -PI / 2, 1.0)]);
  prop('wooden_crate_01', {}, [P(-5.85, 13.15, 0.2, 0.88)]);
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-5.95, 14.9, 0.4, 2.1)]);
  /* L3 — 왼편 z 8.3: 긴 상 + 잔 · 레몬 · 등롱, 옆에 물통 */
  prop('WoodenTable_01', {}, [P(-5.55, 8.3, PI / 2, 1.0)]);
  prop('antique_ceramic_vase_01', { tint: 0xf0f0ff }, [P(-5.55, 7.78, 0.3, 1.25, 0.55, true)]);
  prop('brass_goblets', { tint: 0xffe8c4 }, [P(-5.5, 8.5, 0.9, 1.05, 0.55, true)]);
  prop('lemon', {}, [P(-5.35, 8.05, 0.2, 1.5, 0.555, true), P(-5.33, 8.15, 1.3, 1.45, 0.555, true), P(-5.4, 8.12, 2.2, 1.4, 0.555, true)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-5.6, 8.95, 0.2, 1.3, 0.55, true)]);
  prop('wooden_bucket_01', {}, [P(-5.88, 9.55, 1.1, 1.05)]);
  /* L3b — 왼편 z 6.4: 오크통 두 개 + 양파 상자 */
  prop('wine_barrel_01', {}, [P(-5.85, 6.5, 0.3, 1.05), P(-5.8, 5.55, 1.2, 0.92)]);
  prop('wooden_crate_02', {}, [P(-5.85, 4.72, PI / 2, 0.8)]);
  prop('yellow_onion', {}, [P(-5.9, 4.68, 0.3, 1.6, 0.37, true), P(-5.78, 4.76, 1.4, 1.5, 0.37, true)]);
  /* L4 — 왼편 z 0.6: 벤치 · 바구니 · 큰 등롱 */
  prop('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 }, [P(-5.85, 0.6, -PI / 2, 1.0)]);
  prop('wicker_basket_01', {}, [P(-5.3, 0.3, 0.4, 1.2)]);
  prop('food_apple_01', {}, [P(-5.3, 0.3, 0.2, 1.5, 0.16, true), P(-5.23, 0.37, 1.2, 1.4, 0.16, true)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(-5.95, 1.55, 0.2, 1.75)]);
  /* R1 — 오른편 z 17.4: 양파·레몬 상자, 배 상자, 석류 바구니, 칠판 안내판 */
  prop('wooden_crate_02', {}, [P(5.6, 17.55, PI / 2, 1.0), P(5.8, 10.3, 0.05, 0.95), P(5.7, 0.68, PI / 2, 0.85), P(5.85, 19.15, PI / 2, 0.9)]);
  prop('yellow_onion', {}, [P(5.35, 17.5, 0.3, 1.6, 0.47, true), P(5.55, 17.62, 1.2, 1.5, 0.47, true), P(5.75, 17.48, 2.1, 1.55, 0.47, true),
    P(5.78, 10.22, 0.4, 1.55, 0.445, true), P(5.88, 10.4, 1.5, 1.5, 0.445, true),
    P(5.62, 0.62, 0.5, 1.55, 0.39, true), P(5.8, 0.72, 1.7, 1.5, 0.39, true),
    P(5.8, 19.1, 0.3, 1.55, 0.42, true), P(5.92, 19.22, 1.3, 1.5, 0.42, true)]);
  prop('lemon', {}, [P(5.95, 17.62, 0.6, 1.5, 0.47, true), P(6.0, 17.45, 1.7, 1.45, 0.47, true),
    P(5.55, 10.15, 0.3, 1.5, 0.445, true), P(5.7, 10.35, 1.2, 1.45, 0.445, true), P(6.0, 10.28, 2.1, 1.4, 0.445, true),
    P(5.55, 0.72, 0.2, 1.5, 0.39, true), P(5.88, 0.6, 1.1, 1.45, 0.39, true)]);
  prop('wooden_crate_01', {}, [P(5.9, 16.6, 0.15, 0.95)]);
  prop('food_pears_asian_01', {}, [P(5.85, 16.62, 0.4, 1.5, 0.34, true), P(5.95, 16.55, 1.3, 1.4, 0.34, true)]);
  prop('wicker_basket_01', {}, [P(5.35, 16.0, 0.3, 1.3), P(5.15, 12.4, 0.5, 1.15)]);
  prop('food_pomegranate_01', {}, [P(5.35, 16.0, 0.3, 1.5, 0.17, true), P(5.42, 15.93, 1.2, 1.4, 0.17, true)]);
  prop('food_apple_01', {}, [P(5.15, 12.4, 0.3, 1.45, 0.16, true), P(5.22, 12.33, 1.3, 1.4, 0.16, true)]);
  prop('standing_chalkboard_01', {}, [P(5.05, 15.35, -0.55, 0.95), P(5.3, 11.65, -1.45, 0.95)]);
  /* R2 — 오른편 z 14.0: 벤치 · 오크통 · 물통 */
  prop('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 }, [P(5.85, 14.05, PI / 2, 1.0)]);
  prop('wine_barrel_01', {}, [P(5.85, 12.95, 0.4, 1.0)]);
  prop('wooden_bucket_01', {}, [P(5.9, 15.05, 0.3, 1.1), P(5.85, 2.75, 0.3, 1.1)]);
  /* R3 — 오른편 z 3.6: 작은 탁자 + 도자기 · 등롱, 옆에 오크통 */
  prop('small_wooden_table_01', {}, [P(5.7, 3.6, PI / 2, 1.1)]);
  prop('antique_ceramic_vase_01', { tint: 0xf0f0ff }, [P(5.7, 3.25, 0.4, 1.15, 0.583, true)]);
  prop('lemon', {}, [P(5.6, 3.55, 0.3, 1.5, 0.59, true), P(5.66, 3.62, 1.4, 1.45, 0.59, true)]);
  prop('wooden_lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(5.72, 3.95, 0.2, 1.25, 0.583, true)]);
  prop('wine_barrel_01', {}, [P(5.9, 5.65, 0.5, 0.95)]);
  /* R4 — 오른편 z 0.6: 상자 + 등불 + 장독대 */
  prop('Lantern_01', { emissive: 0xff8a32, emissiveIntensity: 1.22 }, [P(4.85, 0.35, 0.2, 2.0)]);
  prop('ceramic_pot', {}, [P(5.9, 1.4, 0.4, 0.9)]);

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
    { pos: [0, 4.6, -26.6], color: 0xff9a4a, intensity: 40, dist: 24, decay: 2.0, flicker: 0.3, key: 'gate' },
    /* Round 3: 달빛 정원 · 석조 회랑 쉼터 */
    { pos: [-24.95, 3.3, -15.4], color: 0xffa050, intensity: 14, dist: 18, decay: 2.0, flicker: 0.4, key: 'garden' },
    { pos: [-30.3, 2.2, -11.2], color: 0xffa050, intensity: 7, dist: 11, decay: 2.0, flicker: 0.5, key: 'gardenW' },
    { pos: [21.54, 2.5, -15.4], color: 0xffa050, intensity: 14, dist: 14, decay: 2.0, flicker: 0.5, key: 'cloister' }
  ];

  /* warm additive glow sprites (glow.png) at lanterns — restrained halos, no cones */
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
  glow(-15.0, 0.6, -16.25, 1.0, 0xffa850, 0.5, 'archW'); glow(-15.72, 0.78, -13.5, 1.15, 0xffa850, 0.55, 'archW');
  glow(15.0, 0.6, -16.25, 1.0, 0xffa850, 0.5, 'archE'); glow(15.72, 0.78, -13.5, 1.15, 0xffa850, 0.55, 'archE');
  /* gate lanterns */
  glow(-3.0, 4.9, -28.5, 1.5, 0xffa850, 0.55, 'gate'); glow(3.0, 4.9, -28.5, 1.5, 0xffa850, 0.55, 'gate');
  glow(-1.35, 4.5, -28.5, 1.35, 0xffa850, 0.55, 'gate'); glow(1.35, 4.5, -28.5, 1.35, 0xffa850, 0.55, 'gate');
  /* Round 3 — 달빛 정원 (서쪽): 기둥 위 등불 · 화단/바닥 등롱 · 기름 램프 · 조각상 옅은 달빛 */
  glow(-27.8, 3.76, -18.3, 1.35, 0xffa850, 0.52, 'garden'); glow(-22.1, 3.76, -12.5, 1.35, 0xffa850, 0.52, 'garden');
  glow(-28.75, 1.22, -21.2, 1.2, 0xffa850, 0.55, 'garden'); glow(-26.9, 0.64, -9.95, 1.2, 0xffa850, 0.55, 'garden'); glow(-18.0, 0.68, -19.2, 1.25, 0xffa850, 0.55, 'garden');
  glow(-22.5, 0.9, -13.2, 0.72, 0xffa850, 0.44, 'garden');
  glow(-24.95, 2.25, -15.4, 2.3, 0x9db4ff, 0.2, 'garden');
  /* Round 6 — 달빛 정원 보물상자 옆 작은 촛불 글로우 */
  glow(-31.15, 0.82, -10.2, 0.95, 0xffc070, 0.52, 'garden');
  /* Round 3 — 석조 회랑 쉼터 (동쪽) */
  glow(21.55, 1.16, -15.72, 1.25, 0xffa850, 0.58, 'cloister');
  glow(25.45, 0.6, -15.4, 1.1, 0xffa850, 0.55, 'cloister'); glow(19.6, 0.6, -10.35, 1.15, 0xffa850, 0.55, 'cloister'); glow(20.0, 0.6, -20.55, 1.15, 0xffa850, 0.55, 'cloister');
  glow(24.2, 0.68, -12.1, 1.2, 0xffa850, 0.55, 'cloister'); glow(18.9, 0.66, -17.4, 1.15, 0xffa850, 0.55, 'cloister');
  /* Round 3 — 거리 벽면 보강 노점 등불 */
  glow(-5.58, 0.94, 17.9, 1.1, 0xffa850, 0.55, 'stallL1'); glow(-5.95, 0.5, 14.9, 1.15, 0xffa850, 0.55, 'stallL2');
  glow(-5.6, 0.91, 8.95, 1.1, 0xffa850, 0.55, 'stallL3'); glow(-5.95, 0.5, 1.55, 1.2, 0xffa850, 0.55, 'stallL4');
  glow(5.72, 0.94, 3.95, 1.05, 0xffa850, 0.55, 'stallR3'); glow(4.85, 0.5, 0.35, 1.05, 0xffa850, 0.55, 'stallR4');

  /* =====================================================================
     RECORDS — 5 clickable festival records (Raycaster) → slide drawer
     eduZone: 공용 학습 스테이션(edu.station.js · vendor/edu.station.units.json)의
     구역 id — 기록 드로어의 [학습 단원 열기] 버튼이 이 구역 단원을 연다.
     (F1 성문 안 축제 광장 · F3 서쪽 달빛 정원 · F4 동쪽 회랑 수도원)
     ===================================================================== */
  W.records = [
    {
      id: 'bonfire', num: '01', area: '[광장 중앙]', short: '[꺼지지 않는 화덕]',
      eduZone: 'F1',
      tag: '[기록 01 · 불]', title: '[꺼지지 않는 화덕]',
      anchor: [0, 2.5, -16], halo: [0, 1.25, -16], haloScale: 3.6, haloColor: 0xff9a4a,
      proxy: { x: 0, y: 1.2, z: -16, w: 3.4, h: 2.6, d: 3.4 },
      desc: '[광장 한가운데 놓인 둥근 돌 화덕. 축제 첫날 밤 불을 붙인 뒤 마지막 날 새벽까지 불씨가 한 번도 꺼진 적이 없다고 전해집니다.]',
      points: [
        '[화덕 둘레는 어른 두 사람이 팔을 벌려도 닿지 않을 만큼 넓습니다.]',
        '[불티는 바람을 타고 위로 떠올라 광장의 등불 줄기 사이를 스칩니다.]',
        '[다섯 기록이 이 화덕을 중심으로 원을 그리며 놓여 있습니다.]'
      ],
      lore: '[세계관 기록] [불씨를 나눠 가진 집은 그해 겨울 눈이 얕게 온다고 믿어, 사람들은 작은 등불에 불을 옮겨 집으로 돌아갑니다.]'
    },
    {
      id: 'lamp', num: '02', area: '[거리 왼편]', short: '[등공방 노점]',
      eduZone: 'F1',
      tag: '[기록 02 · 등]', title: '[등공방 노점]',
      anchor: [-4.5, 2.35, 12.2], halo: [-4.6, 1.3, 12.2], haloScale: 2.4, haloColor: 0xffb45c,
      proxy: { x: -4.5, y: 1.2, z: 12.2, w: 2.6, h: 2.4, d: 2.9 },
      desc: '[거리 왼편 첫 번째 노점. 놋쇠 등잔과 나무 등롱, 기름 램프가 가지런히 놓여 있고 해 질 무렵이면 이곳에서 가장 먼저 불을 붙입니다.]',
      points: [
        '[나무 등롱 안의 유리잔은 해가 진 뒤에도 한밤까지 온기를 머금습니다.]',
        '[놋쇠 등잔은 줄에 매달려 거리 위로 이어지고, 바람이 불면 낮게 흔들립니다.]',
        '[등을 사 간 사람은 한 해 동안 어두운 길에서 길을 잃지 않는다고 합니다.]'
      ],
      lore: '[세계관 기록] [등공은 해마다 같은 자리에 앉아 첫 손님에게 가장 작은 등잔을 건넵니다. 그 불씨가 온 거리의 등불로 번진다고 합니다.]'
    },
    {
      id: 'arch', num: '03', area: '[광장 서쪽]', short: '[달빛 아치]',
      eduZone: 'F1',
      tag: '[기록 03 · 문]', title: '[달빛 아치]',
      anchor: [-13.4, 4.3, -15.4], halo: [-13.2, 3.1, -15.4], haloScale: 3.0, haloColor: 0xffc070,
      /* Round 3: 프록시를 아치 상부(아치권·마커 높이 y 3.3‥5.9)로 올려, 아래 통행구 바닥을 클릭하면 기록 대신 정원으로 걸어 들어갈 수 있게 함 */
      proxy: { x: -13.9, y: 4.6, z: -15.4, w: 3.0, h: 2.6, d: 5.6 },
      desc: '[광장 서쪽을 지키는 낡은 석조 아치. 아치 틈으로 달이 정확히 걸리는 밤이면 축제의 막이 오른다고 전해집니다.]',
      points: [
        '[아치 안쪽은 돌 하나로 깎아 올린 듯 이음매가 거의 보이지 않습니다.]',
        '[아치를 지나면 달빛이 내려앉은 작은 정원이 나옵니다.]',
        '[담쟁이 잎은 해마다 겨울에도 마르지 않아 사람들은 이를 축복의 표식이라 부릅니다.]'
      ],
      lore: '[세계관 기록] [축제의 시작을 알리는 깃발은 언제나 이 아치 아래에서 먼저 펄럭입니다.]'
    },
    {
      id: 'feast', num: '04', area: '[광장 동쪽]', short: '[밤의 만찬 노점]',
      eduZone: 'F1',
      tag: '[기록 04 · 상]', title: '[밤의 만찬 노점]',
      anchor: [10.0, 2.15, -12.0], halo: [10.0, 1.35, -12.0], haloScale: 2.5, haloColor: 0xffb45c,
      proxy: { x: 10.0, y: 1.2, z: -12.0, w: 3.0, h: 2.4, d: 3.2 },
      desc: '[체크무늬 식탁보가 덮인 긴 상. 포도주 병과 구운 빵, 석류와 배가 놓여 있고 지나가는 이에게 작은 잔을 건넵니다.]',
      points: [
        '[빵은 해가 진 뒤 한 번 더 구워 껍질이 바삭합니다.]',
        '[석류와 배는 광장 뒤편 과수원에서 그날 아침에 실어 옵니다.]',
        '[긴 상 끝자리는 늘 비워 두는데, 축제를 찾아온 손님의 자리라고 합니다.]'
      ],
      lore: '[세계관 기록] [한 잔을 나눈 두 사람은 다음 축제에서 다시 만나 인사하기로 약속한다고 합니다.]'
    },
    {
      id: 'guardian', num: '05', area: '[광장 남서]', short: '[길을 지키는 석상]',
      eduZone: 'F1',
      tag: '[기록 05 · 수호]', title: '[길을 지키는 석상]',
      anchor: [-9.6, 2.85, -9.6], halo: [-9.6, 1.55, -9.6], haloScale: 2.3, haloColor: 0xffb45c,
      proxy: { x: -9.6, y: 1.4, z: -9.6, w: 2.5, h: 2.8, d: 2.5 },
      desc: '[광장 남서쪽 모퉁이에 선 갑옷 입은 석상. 손에 쥔 등불 하나로 축제가 끝난 뒤에도 어두운 골목을 밝힌다고 전해집니다.]',
      points: [
        '[갑옷 표면은 오랜 비바람에 매끈하게 닳아 달빛을 그대로 되비춥니다.]',
        '[석상 발치의 등불은 축제가 끝나도 함께 거두지 않습니다.]',
        '[광장을 한 바퀴 돌면 이 석상을 마지막으로 다섯 기록이 모두 모입니다.]'
      ],
      lore: '[세계관 기록] [사람들은 석상의 등불이 흔들리는 밤이면 다음 날 아침 축제에 새로운 손님이 온다고 이야기합니다.]'
    },
    {
      id: 'garden', num: '06', area: '[서쪽 정원]', short: '[달빛 정원]',
      eduZone: 'F3',
      tag: '[기록 06 · 정원]', title: '[달빛 정원]',
      anchor: [-24.95, 3.45, -15.4], halo: [-24.95, 1.75, -15.4], haloScale: 3.1, haloColor: 0xb8c8ff,
      proxy: { x: -24.95, y: 1.5, z: -15.4, w: 3.2, h: 3.1, d: 3.2 },
      desc: '[서쪽 아치를 지나 다다르는, 빛나는 창이 둘러싼 작은 정원. 하늘의 달빛이 가장 먼저 내려앉는 곳이라 사람들은 이곳을 달빛 정원이라 부릅니다.]',
      points: [
        '[정원 한가운데에는 달빛을 닮은 은빛 말 조각상이 두 발을 들어 올린 채 서 있습니다.]',
        '[조각상을 둘러싼 네 모퉁이의 높은 돌기둥 위에는 밤이 되면 등불이 놓입니다.]',
        '[담을 따라 놓인 나무 화단에는 겨울에도 잎이 마르지 않는 풀이 자랍니다.]'
      ],
      lore: '[세계관 기록] [이 정원은 축제 기간에만 문을 엽니다. 달이 기울기 전에 이곳을 나오면 한 해의 근심도 함께 두고 나온다고 전해집니다.]'
    },
    {
      id: 'cloister', num: '07', area: '[동쪽 회랑]', short: '[회랑 쉼터]',
      eduZone: 'F4',
      tag: '[기록 07 · 회랑]', title: '[회랑 쉼터]',
      anchor: [21.54, 2.35, -15.4], halo: [21.54, 1.3, -15.4], haloScale: 2.7, haloColor: 0xffb45c,
      proxy: { x: 21.54, y: 1.25, z: -15.4, w: 3.2, h: 2.6, d: 3.2 },
      desc: '[동쪽 아치 너머, 낮은 돌 회랑이 긴 의자와 작은 탁자를 감싸 안은 쉼터. 축제를 걷다 지친 이들이 잠시 앉아 차를 나누는 자리입니다.]',
      points: [
        '[회랑 기둥 사이로 온기가 새어 나와, 밤바람이 차가워도 발밑은 따뜻합니다.]',
        '[탁자 위 놋잔은 누군가 왔다 간 자리처럼 늘 조금씩 비어 있습니다.]',
        '[회랑 북쪽 끝에는 흰 돌 흉상이 놓여 있고, 지나가는 이들은 조용히 고개를 숙입니다.]'
      ],
      lore: '[세계관 기록] [이 회랑에서 한 번 쉬어 간 사람은 다음 해 축제에 반드시 다시 돌아온다고 합니다. 그래서 회랑의 등불은 해마다 같은 자리에 그대로 달아 둡니다.]'
    }
  ];

  /* =====================================================================
     ROUND 6 · 마법 포털 (03 ↔ 01 ↔ 02)
     - 서쪽 달빛 정원 입구 → 01 초원 바람 마을 / 동쪽 회랑 쉼터 → 02 부유 하늘섬 신전
     - 포털 중심 2.2 m 안에서 [E] / 클릭 → [대상 월드] 이동 버튼 · 자동 텔레포트 없음
     ===================================================================== */
  W.portals = [
    { id: 'to01', x: -19.0, z: -17.75, rotY: 0, scale: 0.85, radius: 2.2,
      target: '[초원 바람 마을]', label: '[초원 바람 마을] 이동', href: '../01-wind-meadow-village/',
      accent: 0xa9f0c4, glowOpacity: 0.26, glowScale: 2.4, lightIntensity: 12, lightDist: 8, emissive: 0.82 },
    { id: 'to02', x: 22.0, z: -17.0, rotY: 0, scale: 0.85, radius: 2.2,
      target: '[부유 하늘섬 신전]', label: '[부유 하늘섬 신전] 이동', href: '../02-sky-island-sanctuary/',
      accent: 0x8fe3ff, glowOpacity: 0.26, glowScale: 2.4, lightIntensity: 12, lightDist: 8, emissive: 0.82 }
  ];

  /* =====================================================================
     ROUND 5 — [꾸미기 모드] 스튜디오 에디터 팔레트 (20종 · 전부 로컬 번들 실사 PBR GLB)
     - id/name은 UI·layout.json에 쓰이는 깨끗한 식별자·한국어 이름입니다.
       url은 엔진 내부에서만 사용하며 화면/DOM/내보내기 파일에 노출하지 않습니다.
     - s: 월드 스케일에 맞는 기본 배치 배율(1.0 기준 실측 사이즈)
     ===================================================================== */
  W.editor = {
    storageKey: 'w03.decor.layout.v1',
    maxItems: 300,
    historyMax: 80,
    defaultGrid: 0.25,
    defaultRotSnap: true,
    palette: [
      /* 가구 */
      { id: 'long_counter', name: '긴 나무 상', cat: '가구', url: 'vendor/scene/WoodenTable_01.glb', s: 1.0 },
      { id: 'wood_table', name: '나무 탁자', cat: '가구', url: 'vendor/scene/wooden_table_02.glb', s: 1.0 },
      { id: 'round_table', name: '원형 탁자', cat: '가구', url: 'vendor/scene/round_wooden_table_01.glb', s: 0.85 },
      { id: 'long_bench', name: '긴 벤치', cat: '가구', url: 'vendor/scene/painted_wooden_bench.glb', s: 1.05 },
      { id: 'stool', name: '나무 의자', cat: '가구', url: 'vendor/scene/wooden_stool_01.glb', s: 1.0 },
      /* 수납·상점 */
      { id: 'oak_barrel', name: '오크통', cat: '수납·상점', url: 'vendor/scene/wine_barrel_01.glb', s: 1.0 },
      { id: 'crate', name: '나무 상자', cat: '수납·상점', url: 'vendor/scene/wooden_crate_01.glb', s: 0.95 },
      { id: 'basket', name: '바구니', cat: '수납·상점', url: 'vendor/scene/wicker_basket_01.glb', s: 1.2 },
      /* 조명·화덕 */
      { id: 'fire_pit', name: '화덕', cat: '조명·화덕', url: 'vendor/scene/stone_fire_pit.glb', s: 1.6 },
      { id: 'lantern', name: '등롱', cat: '조명·화덕', url: 'vendor/scene/Lantern_01.glb', s: 2.2 },
      { id: 'wood_lantern', name: '나무 등롱', cat: '조명·화덕', url: 'vendor/scene/wooden_lantern_01.glb', s: 1.5 },
      { id: 'street_lamp', name: '가로등', cat: '조명·화덕', url: 'vendor/scene/street_lamp_01.glb', s: 1.0 },
      /* 장식·조각 */
      { id: 'vase', name: '도자기 화병', cat: '장식·조각', url: 'vendor/scene/antique_ceramic_vase_01.glb', s: 1.3 },
      { id: 'goblets', name: '놋잔', cat: '장식·조각', url: 'vendor/scene/brass_goblets.glb', s: 1.1 },
      { id: 'bust', name: '대리석 흉상', cat: '장식·조각', url: 'vendor/scene/marble_bust_01.glb', s: 1.4 },
      { id: 'horse_statue', name: '말 조각상', cat: '장식·조각', url: 'vendor/scene/horse_statue_01.glb', s: 13.0 },
      /* 정원·구조 */
      { id: 'column', name: '코린트 기둥', cat: '정원·구조', url: 'vendor/scene/corinthian_column.glb', s: 1.0 },
      { id: 'flower_planter', name: '꽃 화단', cat: '정원·구조', url: 'vendor/scene/planter_box_03.glb', s: 1.0 },
      { id: 'fern', name: '고사리', cat: '정원·구조', url: 'vendor/scene/fern_02.glb', s: 0.7 },
      { id: 'chalkboard', name: '칠판 안내판', cat: '정원·구조', url: 'vendor/scene/standing_chalkboard_01.glb', s: 0.95 }
    ]
  };

  /* ---------- VFX (particle sprites, local vendor/vfx) ---------- */
  W.vfx = {
    base: 'vendor/vfx/',
    files: { glow: 'glow.png', spark: 'spark.png', smoke: 'smoke_atlas.png', flame: 'flame_atlas.png' }
  };
  W.bonfire = { x: 0, y: 0.45, z: -16 };
})();
