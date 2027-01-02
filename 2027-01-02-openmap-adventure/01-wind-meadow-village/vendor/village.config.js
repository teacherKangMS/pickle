/* =====================================================================
   World 01 — 🌾 초원 바람 마을  ·  01-wind-meadow-village
   밝은 낮 · 바람 부는 초원 언덕 · 옛 석조 관문과 망루가 선 마을 광장
   Round 3: 북쪽 너머 '고대 석조 쉼터 · 화덕 캠프' + 동쪽 구릉 '망루 전망대' 확장 · 기록 7곳
   출처·라이선스는 README.md · vendor/vfx/CREDITS.txt 참고 (화면에는 표기하지 않음).
   문구는 모두 [대괄호] 공양식 — COPY / RECORDS 의 [ ] 안 내용만 바꾸면 됩니다.
   ===================================================================== */
(function () {
  var V = window.VILLAGE = {};
  var PI = Math.PI;

  V.id = 'wind-meadow-village';
  V.title = '[초원 바람 마을]';
  V.exposure = 0.93;
  V.fov = 46;
  V.near = 0.1;
  V.far = 420;
  V.dprMax = 1.75;
  V.fog = { color: 0xcfe2f2, near: 60, far: 230 };

  /* ---------- 공용 수학 ---------- */
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function smoothstep(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  V.smoothstep = smoothstep;
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ---------- post pass (ACES + day film grade + IGN dither) ---------- */
  V.post = {
    dither: 1.25, contrast: 1.035, saturation: 1.07,
    lift: [0.004, 0.005, 0.007], gain: [1.015, 1.0, 0.972], vignette: 0.13
  };

  /* ---------- sky: HDRI → PMREM IBL, sun measured from the HDR ---------- */
  V.sky = {
    url: 'vendor/sky/sky_meadow_1k.hdr',
    backgroundIntensity: 0.95,
    envIntensity: 1.0,
    /* measured on the 1024x512 RGBE: brightest texel u=0.5949 v(top)=0.2328
       → az 34.2°, elevation 48.1° → dir (x east, y up, z south) */
    sunDir: [0.553, 0.744, 0.375]
  };
  V.sun = { color: 0xfff1da, intensity: 2.4, shadowSize: 2048, shadowRange: 34, bias: -0.0008, normalBias: 0.035, radius: 2.0 };
  V.hemi = { sky: 0xbcd8ff, ground: 0x5c7038, intensity: 0.36 };
  V.bounce = { color: 0xfff0c8, intensity: 0.20 };

  /* ---------- 지형 높이 (m) — 마을 광장 r<16.5 평탄(y=0), 북쪽 망루 언덕, 외곽 구릉 ---------- */
  V.terrainH = function (x, z) {
    var r = Math.sqrt(x * x + z * z);
    var h = 0.55 * Math.sin(x * 0.055 + 0.6) * Math.cos(z * 0.048 - 0.3)
          + 0.28 * Math.sin((x * 0.6 + z) * 0.07 + 1.9);
    /* 북쪽 망루 언덕 (0, -30.5) — 정상은 망루 기단용 평탄 지대 */
    var dn = Math.sqrt(x * x + (z + 30.5) * (z + 30.5));
    h += 5.2 * Math.exp(-(dn * dn) / (2 * 13.5 * 13.5));
    h = h + (5.05 - h) * (1 - smoothstep(5.6, 9.4, dn));
    /* 서쪽 꽃언덕 (-29, 8) */
    var dw = Math.sqrt((x + 29) * (x + 29) + (z - 8) * (z - 8));
    h += 2.1 * Math.exp(-(dw * dw) / (2 * 11.5 * 11.5));
    /* 동쪽 들언덕 (29, 2) */
    var de = Math.sqrt((x - 29) * (x - 29) + (z - 2) * (z - 2));
    h += 1.5 * Math.exp(-(de * de) / (2 * 11 * 11));
    /* Round 3: 북쪽 너머 '고대 석조 쉼터 · 화덕 캠프' 평탄 대지 (-11, -42) — 국소 창(window)을 씌워 기존 언덕 높이를 건드리지 않음 */
    var dsh = Math.sqrt((x + 11) * (x + 11) + (z + 42) * (z + 42));
    h += 1.6 * Math.exp(-(dsh * dsh) / (2 * 9.5 * 9.5)) * (1 - smoothstep(8.5, 14.5, dsh));
    h = h + (3.35 - h) * (1 - smoothstep(4.4, 10.5, dsh));
    /* Round 3: 동쪽 구릉 '망루 전망대' 평탄 대지 (36.4, -1.6) */
    var dov = Math.sqrt((x - 36.4) * (x - 36.4) + (z + 1.6) * (z + 1.6));
    h += 2.2 * Math.exp(-(dov * dov) / (2 * 9.5 * 9.5)) * (1 - smoothstep(9.5, 16.0, dov));
    h = h + (3.85 - h) * (1 - smoothstep(4.8, 12.5, dov));
    /* 외곽 구릉 능선 (자연 경계) */
    var a = Math.atan2(z, x);
    h += 9.5 * smoothstep(44, 78, r)
       + 2.8 * smoothstep(50, 82, r) * Math.sin(a * 5 + 0.7)
       + 1.3 * smoothstep(52, 80, r) * Math.sin(a * 11 + 2.2);
    /* 마을 평탄 구역 */
    var flat = smoothstep(16.5, 30, r);
    return h * flat;
  };
  V.bounds = { radius: 50 };

  /* ---------- 지형 메쉬 · 바닥 PBR ---------- */
  V.terrain = { size: 172, seg: 172, center: [0, 0], tile: 2.6 };
  V.ground = {
    grass: { map: 'vendor/tex/grass_diff.jpg', normalMap: 'vendor/tex/grass_nor.jpg', roughnessMap: 'vendor/tex/grass_arm.jpg' },
    path: { map: 'vendor/tex/path_diff.jpg', normalMap: 'vendor/tex/path_nor.jpg', roughnessMap: 'vendor/tex/path_arm.jpg' },
    cobble: { map: 'vendor/tex/cobble_diff.jpg', normalMap: 'vendor/tex/cobble_nor.jpg', roughnessMap: 'vendor/tex/cobble_arm.jpg' }
  };
  V.plaza = { x: 0, z: 0.2, r: 10.6, tile: 2.7 };
  /* Round 3: 새 구역 돌바닥 데칼 (쉼터 마당 · 전망대 터) */
  V.plazaExtras = [
    { x: -11.0, z: -42.0, r: 3.9, tile: 2.4 },
    { x: 36.2, z: -1.2, r: 4.5, tile: 2.5 }
  ];

  /* ---------- 길 (고양이 곡선, 지형 위 데칼 리본) ---------- */
  V.paths = [
    { id: 'south', width: 3.4, pts: [[0, 47], [0.9, 39], [-0.7, 31], [0.5, 23.5], [0, 17.0], [0, 12.4], [0, 9.6]] },
    { id: 'north', width: 2.5, pts: [[0, -9.6], [0, -12.4], [0.5, -17.5], [-0.6, -23.0], [0.2, -27.5], [-0.2, -30.2]] },
    { id: 'west', width: 2.4, pts: [[-9.6, -2.1], [-11.6, -2.55], [-13.6, -2.5], [-16.4, -0.6], [-19.5, 1.6], [-23.5, 4.8], [-26.5, 7.2], [-29.2, 8.0]] },
    { id: 'east', width: 2.4, pts: [[10.0, -2.6], [12.0, -2.59], [14.4, -2.9], [17.0, -3.4], [21.5, -1.8], [25.5, 1.0], [29.0, 2.0], [30.9, 1.6], [32.6, 0.9], [34.0, 0.15]] },
    /* Round 3: 망루 언덕 서쪽 사면을 돌아 북쪽 너머 쉼터로 내려가는 길 */
    { id: 'camp', width: 2.2, pts: [[-0.6, -24.2], [-3.8, -24.9], [-6.6, -26.6], [-8.6, -29.6], [-9.6, -33.4], [-10.3, -37.0], [-11.0, -40.2]] }
  ];

  /* ---------- 주인공 (자체 내장 클립 idle-a / walk / jog, 정면 +Z) ---------- */
  V.hero = {
    url: 'vendor/models/hero.glb',
    height: 1.62, facingAxis: '+Z',
    clipIdle: 'idle-a', clipWalk: 'walk', clipRun: 'jog',
    /* Round 2: 기본 이동 +17% · 회전·가속 반응성 · 클릭 이동 도착 감속 */
    walkSpeed: 1.55, runSpeed: 4.74,
    walkNatural: 0.648, runNatural: 3.76,
    turnRate: 12.5, radius: 0.34,
    accel: 24, decel: 26, runAccel: 34,
    arriveRadius: 1.85, stopRadius: 0.22, maxFacingErr: 0.47
  };
  V.spawn = { x: 0.2, z: 23.5, yaw: PI };
  V.camera = {
    dist: 8.2, minDist: 3.8, maxDist: 12.5,
    theta: 0.0, phi: 0.20, minPhi: 0.05, maxPhi: 1.1,
    focusH: 1.28, pull: 0.40, minClear: 0.85, damp: 9.5,
    intro: { pos: [7.4, 4.9, 31.5], look: [-2.6, 3.0, 5.0] }
  };

  /* =====================================================================
     SCATTER — PBR GLB (vendor/scene). 모든 인스턴스 Box3 콜라이더.
     pick: 다중 키트 GLB 안에서 이름으로 조각을 골라 씀
     ===================================================================== */
  var S = [];
  function add(o) { S.push(o); return o; }
  function I(x, z, ry, s, extra) {
    var o = { x: x, z: z, ry: ry || 0, s: s === undefined ? 1 : s };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  function scatter(url, instances, extra) {
    var o = { url: 'vendor/scene/' + url + '.glb', instances: instances };
    if (extra) for (var k in extra) o[k] = extra[k];
    S.push(o); return o;
  }

  var WALL = 'modular_fort_01';
  var WS = 0.70;            /* 성벽 스케일: 높이 6.03 m · 구간 10.37 m · 관문 폭 5.19 m */
  var GATE = { halfW: 0.215, top: 0.60 };   /* 관문 통로 2.23 m 폭 */

  /* ---- 1. 옛 석조 성벽 마을 (정사각 24 m, 관문 남쪽 · 북쪽은 무너진 틈) ---- */
  scatter('modular_fort_01', [I(0, 12.0, PI / 2, WS)], { pick: WALL + '_wall_thin_gate_01', cast: true, carve: GATE });
  scatter('modular_fort_01', [I(-7.78, 12.0, PI / 2, WS), I(7.78, 12.0, PI / 2, WS), I(-7.78, -12.0, PI / 2, WS), I(7.78, -12.0, PI / 2, WS)],
    { pick: WALL + '_wall_thin_straight_01', cast: true });
  scatter('modular_fort_01', [I(-12.0, 5.185, 0, WS), I(12.0, 5.185, 0, WS)],
    { pick: WALL + '_wall_thin_straight_02', cast: true });
  /* Round 3: 동·서 성벽에 작은 아치 관문을 내어 초원 들언덕·꽃언덕으로 통행로 개방 */
  scatter('modular_fort_01', [I(12.0, -2.59, 0, WS), I(-12.0, -2.59, 0, WS)],
    { pick: WALL + '_wall_thin_gate_01', cast: true, carve: GATE });
  scatter('modular_fort_01', [I(12.0, -7.78, 0, WS), I(-12.0, -7.78, 0, WS)],
    { pick: WALL + '_wall_thin_straight_04', cast: true });
  scatter('modular_fort_01', [I(-12.0, 12.0, 0, WS), I(12.0, 12.0, PI / 2, WS), I(12.0, -12.0, PI, WS), I(-12.0, -12.0, -PI / 2, WS)],
    { pick: WALL + '_wall_thin_corner_01', cast: true });
  /* 북쪽 망루 언덕 */
  scatter('modular_fort_01', [I(-0.4, -30.6, 0, 0.62)], { pick: WALL + '_tower_round', cast: true });

  /* ---- 2. 관문 문 (large_castle_door) — 문틀만 세우고 문짝은 활짝 열어 안쪽 벽에 붙임 ---- */
  scatter('large_castle_door', [I(0, 11.86, 0, 1.06)], { pick: 'large_castle_door_frame', cast: true, noCol: true });
  scatter('large_castle_door', [I(1.22, 11.02, -PI / 2 - 0.05, 1.06)], { pick: 'large_castle_door_right', cast: true, noCol: true });
  scatter('large_castle_door', [I(-1.22, 11.02, PI / 2 + 0.05, 1.06)], { pick: 'large_castle_door_left', cast: true, noCol: true });

  /* ---- 3. 광장 중심 화덕 · 석상 · 램프 ---- */
  scatter('stone_fire_pit', [I(0.3, -0.5, 0.4, 1.12)], { cast: true });
  scatter('gothic_statue', [I(-7.7, -8.5, 0.62, 1.0)], { cast: true });
  scatter('street_lamp_01', [I(-8.3, 7.7, 1.2, 0.82), I(8.3, 7.7, -1.2, 0.82), I(-8.3, -6.6, 2.0, 0.82), I(8.3, -6.6, -2.0, 0.82)], { cast: true });

  /* ---- 4. 들장 노점 (서편) ---- */
  scatter('round_wooden_table_01', [I(-7.3, 2.0, 0.3, 1.0), I(-7.4, -3.2, 1.1, 0.92)], { cast: true });
  scatter('wicker_basket_01', [I(-6.5, 2.6, 0.5, 1.55), I(-6.75, -2.62, 2.0, 1.4), I(7.2, 2.6, 0.8, 1.5)], { cast: true });
  scatter('food_apple_01', [I(-6.52, 2.56, 0.3, 2.0, { y: 0.155 }), I(-6.42, 2.68, 1.2, 1.9, { y: 0.155 }), I(-6.6, 2.66, 2.2, 1.85, { y: 0.155 }), I(-7.26, 2.12, 0.4, 1.7, { y: 0.975 }), I(-7.4, 1.98, 1.6, 1.65, { y: 0.975 }), I(-7.2, 1.84, 2.4, 1.6, { y: 0.975 })], { noCol: true, noCast: true });
  scatter('food_pears_asian_01', [I(-7.52, 2.16, 0.8, 1.6, { y: 0.975 }), I(-7.38, 2.2, 1.9, 1.5, { y: 0.975 }), I(7.48, 1.5, 0.8, 1.5, { y: 0.635 })], { noCol: true, noCast: true });
  scatter('wooden_bowl_01', [I(-7.34, -3.18, 0.3, 1.0, { y: 0.9 })], { noCol: true, noCast: true });
  scatter('croissant', [I(-7.31, -3.15, 0.4, 1.8, { y: 0.955 }), I(-7.44, -3.24, 1.5, 1.7, { y: 0.955 })], { noCol: true, noCast: true });
  scatter('jug_01', [I(-7.62, -3.05, 0.6, 1.1, { y: 0.9 })], { noCol: true, noCast: true });
  scatter('wooden_crate_01', [I(-9.1, 2.9, 0.4, 1.0), I(-9.05, 3.55, -0.2, 0.9), I(-8.95, 3.2, 0.15, 0.85, { y: 0.31 })], { cast: true });
  scatter('wine_barrel_01', [I(-9.3, 0.8, 0.4, 0.92), I(-9.25, -0.1, 1.1, 0.9), I(-8.5, 3.9, 0.7, 0.86)], { cast: true });

  /* ---- 5. 노점 (동편) · 소품 ---- */
  scatter('wooden_picnic_table', [I(7.5, 1.7, PI / 2, 0.78)], { cast: true });
  scatter('dining_table', [I(7.4, -4.6, -PI / 2, 0.8)], { cast: true });
  scatter('wooden_bowl_01', [I(7.45, 1.15, 0.4, 1.0, { y: 0.595 }), I(7.42, -4.4, 0.5, 0.95, { y: 0.7 })], { noCol: true, noCast: true });
  scatter('food_pomegranate_01', [I(7.55, 1.3, 0.4, 1.6, { y: 0.635 }), I(7.58, 2.15, 0.9, 1.5, { y: 0.635 }), I(7.54, -4.72, 0.3, 1.5, { y: 0.71 }), I(7.36, -4.54, 1.1, 1.45, { y: 0.71 })], { noCol: true, noCast: true });
  scatter('wine_bottles_01', [I(7.36, 2.3, 0.9, 1.3, { y: 0.595 }), I(7.56, -4.75, 0.2, 1.3, { y: 0.7 })], { noCol: true, noCast: true });
  scatter('ceramic_pot', [I(-9.6, 5.3, 0.4, 1.0), I(9.55, 5.9, 1.2, 0.9), I(2.9, 9.6, 0.7, 1.0)], { cast: true });
  scatter('wooden_barrels_01', [I(9.3, -8.3, 0.5, 0.82)], { cast: true });
  scatter('wooden_crate_02', [I(9.0, 6.1, 0.3, 0.9), I(1.9, 16.9, 0.5, 0.85)], { cast: true });
  scatter('wooden_bucket_02', [I(-9.6, 6.4, 0.6, 1.0), I(2.5, 16.4, 0.2, 1.0)], { cast: true });
  scatter('wooden_ladder', [I(-10.62, 5.4, PI / 2 + 0.06, 1.0, { rx: -0.22 })], { cast: true });
  scatter('planter_box_02', [I(3.3, 10.55, 0, 1.0), I(-3.3, 10.55, 0, 1.0)], { cast: true });
  scatter('wooden_stool_01', [I(-1.65, 0.15, 0.4, 1.0), I(2.25, 0.2, 1.3, 1.0), I(0.9, -2.25, 2.2, 1.0), I(-0.55, -2.4, 0.7, 1.0)], { cast: true });
  scatter('planter_box_02', [I(-6.85, 6.4, PI / 2, 0.9)], { cast: true });

  /* ---- 6. 자연: 고목 · 바위 · 절벽 ---- */
  scatter('quiver_tree_02', [I(-18.6, -16.2, 0.4, 3.1), I(20.4, -9.6, 1.7, 2.7), I(-22.2, 13.4, 2.6, 2.4), I(17.2, 20.6, 0.9, 2.2), I(-10.2, -21.4, 3.4, 2.9), I(9.8, -22.2, 1.1, 2.5), I(30.4, 11.8, 0.3, 2.3), I(-31.5, -6.2, 1.9, 2.6),
    /* Round 2: 성벽 뒤 북쪽 언덕 능선 · 서/동 들언덕 식생 보강 (길·통행로에서 5 m 이상 이격) */
    I(5.6, -21.8, 0.8, 2.6), I(-6.2, -23.2, 2.1, 2.4), I(11.8, -25.5, 0.3, 2.5), I(-11.8, -24.5, 1.4, 2.5), I(-15.2, -28.5, 2.8, 2.3), I(15.4, -29.0, 0.5, 2.6), I(-34.0, 10.5, 0.7, 2.4),
    /* Round 3: 동쪽 구릉 전망대 터에서 동쪽 능선으로 옮긴 고목 + 쉼터·전망대 주변 고목 */
    I(42.0, 5.6, 2.3, 2.4), I(-18.9, -45.2, 0.9, 2.7), I(-3.2, -46.0, 2.4, 2.2),
    I(-2.1, -20.6, 1.2, 2.3), I(-45.0, -44.0, 0.6, 3.2), I(-54.0, -31.0, 1.7, 3.0), I(15.0, -55.0, 0.4, 3.0), I(25.0, -44.0, 1.5, 2.9)], { cast: true, trunk: 0.26 });
  scatter('namaqualand_cliff_01', [I(25.5, -21.0, 0.5, 1.15), I(-26.5, -13.5, -0.8, 1.0), I(-13.0, 27.0, 2.3, 0.85), I(13.5, -22.0, 0.9, 0.95), I(-50.0, -47.0, 0.8, 1.2)], { cast: true });
  scatter('rock_face_01', [I(-15.5, 24.5, 2.2, 1.15), I(31.0, -9.0, -1.1, 1.0), I(16.2, -15.6, 2.0, 0.9)], { cast: true });
  scatter('rock_face_02', [I(26.5, 6.5, 0.6, 1.25), I(-30.0, 16.5, 2.7, 1.1), I(-15.0, -15.8, -0.9, 0.95)], { cast: true });
  scatter('namaqualand_boulder_02', [I(14.4, -18.4, 0.5, 1.15), I(-16.2, 18.2, 2.1, 1.0), I(22.6, 11.4, 1.2, 0.95), I(4.6, -19.8, 0.9, 1.05), I(-5.2, -21.6, 2.4, 0.95), I(-33.0, 1.5, 1.4, 0.9)], { cast: true });
  scatter('namaqualand_boulder_04', [I(-6.2, 30.2, 0.8, 0.95), I(5.2, 37.5, 2.0, 0.8), I(-20.5, 6.5, 1.1, 0.75), I(-9.6, -20.2, 0.4, 0.85), I(2.9, -26.2, 1.3, 0.8), I(35.0, 8.8, 0.6, 0.85)], { cast: true });
  scatter('rock_moss_set_01', [I(-13.6, 6.0, 0, 0.85), I(-3.8, -16.8, 1.9, 0.9)], { pick: 'rock_moss_set_01_rock02', cast: true });
  scatter('rock_moss_set_01', [I(13.9, -5.5, 1.2, 0.8), I(7.6, -25.4, 0.3, 0.85)], { pick: 'rock_moss_set_01_rock05', cast: true });
  scatter('rock_moss_set_01', [I(-4.8, 20.6, 2.4, 0.7), I(3.4, -15.6, 0.9, 0.9)], { pick: 'rock_moss_set_01_rock04', cast: true });
  scatter('rock_07', [I(11.5, 15.5, 0.4, 2.2), I(-12.4, -16.8, 1.2, 2.0), I(18.5, 3.0, 2.2, 1.8), I(43.8, -2.6, 0.8, 1.5), I(-19.4, -44.6, 1.5, 1.6)], { cast: true, noCol: true });

  /* =====================================================================
     Round 3 · 새 탐험 구역 1 — 북쪽 너머 '고대 석조 쉼터 · 화덕 캠프' (-11, -42)
     기존 성벽 키트의 회랑 석벽 3면(양각 아치 장식)으로 ㄷ자 쉼터를 만들고
     한가운데 돌 화덕과 길손의 살림 소품을 배치.
     ===================================================================== */
  var CAMP_S = 0.44;                                    /* 벽 높이 3.39 m · 길이 6.41 m */
  scatter('modular_fort_01', [I(-11.0, -44.6, -PI / 2, CAMP_S)], { pick: WALL + '_wall_walkway_straight_01', cast: true });
  scatter('modular_fort_01', [I(-14.1, -42.0, 0, CAMP_S)], { pick: WALL + '_wall_walkway_straight_01', cast: true });
  scatter('modular_fort_01', [I(-7.9, -42.0, PI, CAMP_S)], { pick: WALL + '_wall_walkway_straight_01', cast: true });
  scatter('modular_fort_01', [I(-14.1, -37.6, 0, CAMP_S)], { pick: WALL + '_wall_walkway_end_01', cast: true });
  scatter('stone_fire_pit', [I(-11.0, -41.75, 0.6, 0.92)], { cast: true });
  scatter('wooden_stool_01', [I(-12.45, -41.15, 0.5, 1.05), I(-9.65, -41.1, 1.4, 1.0)], { cast: true });
  scatter('wooden_crate_01', [I(-9.3, -43.25, 0.22, 0.95)], { cast: true });
  scatter('wooden_bowl_01', [I(-9.3, -43.25, 0.4, 0.95, { y: 0.35 })], { noCol: true, noCast: true });
  scatter('food_apple_01', [I(-9.33, -43.22, 0.4, 1.6, { y: 0.375 }), I(-9.25, -43.28, 1.6, 1.55, { y: 0.375 })], { noCol: true, noCast: true });
  scatter('wicker_basket_01', [I(-12.85, -43.3, 0.5, 1.35)], { cast: true });
  scatter('food_pears_asian_01', [I(-12.85, -43.3, 0.8, 1.45, { y: 0.135 }), I(-12.75, -43.36, 1.9, 1.4, { y: 0.135 })], { noCol: true, noCast: true });
  scatter('wine_barrel_01', [I(-12.85, -39.3, 0.4, 0.86)], { cast: true });
  scatter('wooden_bucket_02', [I(-9.2, -39.25, 0.3, 0.95)], { cast: true });
  scatter('ceramic_pot', [I(-12.15, -43.55, 0.7, 0.92)], { cast: true });

  /* =====================================================================
     Round 3 · 새 탐험 구역 2 — 동쪽 구릉 '망루 전망대' (37.8, -2.9)
     작은 원형 석탑 + 폐허 석벽 조각 + 마을을 내려다보는 벤치·화분·램프
     ===================================================================== */
  scatter('modular_fort_01', [I(37.8, -2.9, 0, 0.44)], { pick: WALL + '_tower_round', cast: true });
  scatter('modular_fort_01', [I(33.25, -4.85, 1.18, 0.38)], { pick: WALL + '_wall_walkway_end_01', cast: true });
  scatter('modular_fort_01', [I(40.2, 2.6, PI / 2, 0.36)], { pick: WALL + '_wall_walkway_straight_01', cast: true });
  scatter('painted_wooden_bench', [I(32.0, -1.4, -PI / 2, 1.0)], { cast: true });
  scatter('planter_box_01', [I(33.4, 1.9, 0.35, 1.0)], { cast: true });
  scatter('street_lamp_01', [I(34.6, 1.6, -1.0, 0.8)], { cast: true });
  scatter('namaqualand_boulder_03', [I(41.6, -7.0, 1.2, 0.72), I(-16.6, -46.0, 0.4, 0.82), I(29.4, 5.6, 2.0, 0.68)], { cast: true });
  scatter('rock_moss_set_01', [I(-15.9, -40.4, 0.4, 0.82), I(32.6, -5.6, 1.4, 0.72), I(41.4, 1.2, 2.2, 0.78)], { pick: 'rock_moss_set_01_rock01', cast: true });
  scatter('rock_moss_set_01', [I(-6.6, -44.2, 1.8, 0.78), I(40.8, -5.8, 0.6, 0.7), I(-16.2, -43.8, 2.6, 0.7)], { pick: 'rock_moss_set_01_rock03', cast: true });
  scatter('shrub_01', [I(34.4, 2.9, 0.4, 1.15), I(32.6, 2.6, 1.7, 0.95), I(-15.4, -38.6, 0.9, 1.05), I(-6.4, -40.2, 2.2, 0.95), I(30.6, 3.4, 2.6, 0.9)], { cast: true, noCol: true, double: true });

  /* =====================================================================
     Round 3 · 광장 생활 소품 보강 — 벤치 · 배럴 · 바구니 · 화분 · 상자
     ===================================================================== */
  scatter('painted_wooden_bench', [I(-5.0, 6.8, 2.51, 1.0), I(4.8, -6.2, -0.67, 1.0), I(6.2, 4.4, -2.26, 1.0)], { cast: true });
  scatter('wooden_barrels_01', [I(-4.5, -10.8, 0.5, 0.9), I(-5.4, -10.55, 1.4, 0.86)], { pick: 'wooden_barrels_01_barrel01', cast: true });
  scatter('wooden_barrels_01', [I(-3.72, -11.0, 0.2, 0.88)], { pick: 'wooden_barrels_01_barrel02', cast: true });
  scatter('wicker_basket_01', [I(1.6, 7.2, 0.6, 1.5)], { cast: true });
  scatter('food_apple_01', [I(1.58, 7.16, 0.3, 2.0, { y: 0.15 }), I(1.69, 7.26, 1.2, 1.9, { y: 0.15 }), I(1.5, 7.27, 2.2, 1.85, { y: 0.15 })], { noCol: true, noCast: true });
  scatter('planter_box_01', [I(-3.0, 15.2, 0.1, 1.0), I(9.35, 9.45, -0.6, 1.0)], { cast: true });
  scatter('wooden_crate_01', [I(-2.5, 16.8, 0.35, 0.95), I(-2.45, 17.42, 0.1, 0.85)], { cast: true });
  scatter('wooden_bucket_02', [I(-2.65, 15.85, 0.4, 0.95)], { cast: true });
  scatter('wine_barrel_01', [I(-2.35, 8.35, 0.4, 0.9), I(-2.55, 7.6, 1.2, 0.86)], { cast: true });
  scatter('wooden_stool_01', [I(-2.0, -1.7, 0.9, 1.0)], { cast: true });

  /* =====================================================================
     초목 흩뿌리기 (시드 고정) — 꽃 · 풀 · 관목
     ===================================================================== */
  (function buildFoliage() {
    var rnd = mulberry32(20270102);
    function R(a, b) { return a + (b - a) * rnd(); }
    function inPlaza(x, z, pad) { return Math.hypot(x - V.plaza.x, z - V.plaza.z) < V.plaza.r + (pad || 0); }
    function distToPath(x, z) {
      var best = 99;
      for (var p = 0; p < V.paths.length; p++) {
        var pts = V.paths[p].pts, w = V.paths[p].width * 0.5 + 0.25;
        for (var i = 0; i < pts.length - 1; i++) {
          var ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
          var vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz;
          var t = clamp(((x - ax) * vx + (z - az) * vz) / L2, 0, 1);
          var d = Math.hypot(x - (ax + vx * t), z - (az + vz * t)) - w;
          if (d < best) best = d;
        }
      }
      return best;
    }
    function insideWalls(x, z, pad) { return Math.abs(x) < 12.6 + (pad || 0) && Math.abs(z) < 12.6 + (pad || 0); }
    function okMeadow(x, z, pad) {
      var r = Math.hypot(x, z);
      if (r > 47) return false;
      if (inPlaza(x, z, pad)) return false;
      if (distToPath(x, z) < pad) return false;
      if (insideWalls(x, z, 0.4)) return false;      /* 성벽 안 잔디는 낮게 유지 */
      if (Math.hypot(x, z + 30.6) < 5.8) return false; /* 망루 기단 */
      if (Math.hypot(x + 11, z + 42) < 8.2) return false;   /* Round 3: 쉼터·화덕 캠프 터 */
      if (Math.hypot(x - 36.4, z + 1.6) < 7.0) return false; /* Round 3: 전망대 터 */
      return true;
    }

    /* --- 잔디 포기 (grass_bermuda_01, 21 변종) --- */
    var gNodes = ['medium_a', 'medium_b', 'medium_c', 'medium_d', 'medium_e', 'medium_f', 'small_a', 'small_b', 'small_c', 'small_d', 'small_e', 'small_f', 'single_a', 'single_b', 'seedling_a', 'seedling_b', 'seedling_c', 'seedling_d', 'flattened_a'];
    var gInst = {};
    gNodes.forEach(function (n) { gInst[n] = []; });
    var count = 0, guard = 0;
    while (count < 1250 && guard < 17000) {
      guard++;
      var x = R(-44, 44), z = R(-44, 44);
      if (!okMeadow(x, z, 0.4)) continue;
      if (rnd() > 0.62 && Math.hypot(x, z) > 34) continue;
      var nm = gNodes[Math.floor(rnd() * gNodes.length)];
      gInst[nm].push(I(+x.toFixed(2), +z.toFixed(2), R(0, PI * 2), R(4.6, 7.2)));
      count++;
    }
    /* Round 2: 성벽 뒤 북쪽 언덕 능선 잔디 밀도 보강 */
    var hillCount = 0, hillGuard = 0;
    while (hillCount < 300 && hillGuard < 8000) {
      hillGuard++;
      var hx = R(-19, 19), hz = R(-36, -13);
      if (!okMeadow(hx, hz, 0.5)) continue;
      if (Math.hypot(hx, hz) < 14) continue;
      var hnm = gNodes[Math.floor(rnd() * gNodes.length)];
      gInst[hnm].push(I(+hx.toFixed(2), +hz.toFixed(2), R(0, PI * 2), R(4.8, 7.4)));
      hillCount++;
    }
    gNodes.forEach(function (n) {
      if (!gInst[n].length) return;
      scatter('grass_bermuda_01', gInst[n], { pick: 'grass_bermuda_01_' + n, noCol: true, noCast: true, double: true, instanced: true, tint: 0xa8d47e });
    });

    /* Round 3: 북쪽 너머 쉼터·전망대 주변 잔디 보강 */
    var ringSpots = [[-11, -42, 11.5, 130], [36.4, -1.6, 11.5, 130]];
    ringSpots.forEach(function (rs) {
      var rgInst = {}, placedN = 0, guardN = 0;
      gNodes.forEach(function (n) { rgInst[n] = []; });
      while (placedN < rs[3] && guardN < 6000) {
        guardN++;
        var rx = rs[0] + R(-rs[2], rs[2]), rz = rs[1] + R(-rs[2], rs[2]);
        if (!okMeadow(rx, rz, 0.45)) continue;
        var rnm = gNodes[Math.floor(rnd() * gNodes.length)];
        rgInst[rnm].push(I(+rx.toFixed(2), +rz.toFixed(2), R(0, PI * 2), R(4.6, 7.2)));
        placedN++;
      }
      gNodes.forEach(function (n) {
        if (!rgInst[n].length) return;
        scatter('grass_bermuda_01', rgInst[n], { pick: 'grass_bermuda_01_' + n, noCol: true, noCast: true, double: true, instanced: true, tint: 0xa8d47e });
      });
    });

    /* --- 초본 꽃 (flower_gazania 8 · periwinkle 6 · flower_empodium 5 · weed_plant_02 5) --- */
    function patchFlowers(url, prefix, names, patches, per, scale, pad) {
      var lists = {}; names.forEach(function (n) { lists[n] = []; });
      for (var p = 0; p < patches.length; p++) {
        var cx = patches[p][0], cz = patches[p][1], rr = patches[p][2];
        var placed = 0, g2 = 0;
        while (placed < per && g2 < 200) {
          g2++;
          var a = R(0, PI * 2), d = Math.sqrt(rnd()) * rr;
          var x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
          if (!okMeadow(x, z, pad)) continue;
          var nm = names[Math.floor(rnd() * names.length)];
          lists[nm].push(I(+x.toFixed(2), +z.toFixed(2), R(0, PI * 2), scale * R(0.85, 1.25)));
          placed++;
        }
      }
      names.forEach(function (n) { if (lists[n].length) scatter(url, lists[n], { pick: prefix + n, noCol: true, noCast: true, double: true, instanced: true }); });
    }
    patchFlowers('flower_gazania', 'flower_gazania_', ['a_LOD0', 'b_LOD0', 'c_LOD0', 'd_LOD0', 'e_LOD0', 'f_LOD0', 'g_LOD0', 'h_LOD0'],
      [[-29, 8, 6.5], [-25, 3, 4.5], [-32, 12, 5], [-21, 10, 4], [14, 20, 4.5], [22, 14, 4.5], [-14, 18, 4.5], [18, -15, 4.5], [0, 33, 4.5], [34, -3, 4.5], [-16.5, 9.5, 3.6], [15.5, 12.0, 3.4], [8.5, 19.5, 3.4], [-9.0, 26.0, 3.4], [17.5, -12.5, 3.4], [-15.5, -12.5, 3.4], [7.2, -18.5, 4.0], [-7.8, -19.2, 4.0], [9.5, -24.5, 3.6], [-10.0, -23.5, 3.6],
      /* Round 3: 쉼터·전망대 둘레 꽃 패치 */
      [-19.5, -43.5, 3.2], [-2.6, -42.8, 3.0], [-11.0, -32.2, 3.4], [29.6, -4.8, 3.2], [30.6, 4.6, 3.2], [42.8, 2.6, 3.0]], 4, 1.05, 0.5);
    patchFlowers('flower_ursinia', 'flower_ursinia_', ['a_LOD0', 'b_LOD0', 'c_LOD0', 'd_LOD0', 'e_LOD0'],
      [[-18.4, -44.2, 2.8], [-3.6, -43.4, 2.8], [31.0, -4.2, 2.8], [31.6, 4.0, 2.8], [-11.4, -31.8, 2.8], [42.2, 2.0, 2.6]], 3, 1.7, 0.4);
    patchFlowers('periwinkle_plant', 'periwinkle_plant_', ['01_LOD0', '02_LOD0', '03_LOD0', '04_LOD0', '05_LOD0', '06_LOD0'],
      [[-28, 6, 5], [-24, 11, 4], [-31, 9, 4.5], [16, 18, 3.5], [20, -13, 3.5], [8, 26, 3.5], [-15, 12, 3.2], [14.5, 16.0, 3.2], [5.8, -14.8, 3.0], [-6.2, -15.5, 3.0], [4.8, -20.6, 3.0]], 3, 1.3, 0.4);
    patchFlowers('flower_empodium', 'flower_empodium_', ['a_LOD0', 'b_LOD0', 'c_LOD0', 'd_LOD0', 'e_LOD0'],
      [[-29, 8, 7], [-22, 5, 5], [15, 22, 5], [26, 8, 5], [-18, -18, 5], [0, 36, 5], [24, -12, 5], [-30, -8, 5], [34, 4, 5], [7.5, -21.5, 4.5], [-8.5, -22.0, 4.5], [12.0, -27.5, 4.0]], 5, 2.6, 0.4);
    patchFlowers('weed_plant_02', 'weed_plant_02_', ['a_LOD0', 'b_LOD0', 'c_LOD0', 'd_LOD0', 'e_LOD0'],
      [[-27, 9, 8], [-20, 12, 6], [15, 18, 6], [24, 12, 6], [-15, -16, 6], [4, 34, 6], [20, -14, 6], [-32, 2, 6], [6.5, -17.0, 5.0], [-7.2, -18.4, 5.0], [10.5, -26.0, 5.0]], 3, 2.8, 0.35);

    /* --- 양치식물 (fern_02 4 변종) --- */
    var fNames = ['a', 'b', 'c', 'd'], fL = { a: [], b: [], c: [], d: [] };
    for (var fi = 0; fi < 18; fi++) {
      var fx = R(-40, 40), fz = R(-40, 40);
      if (!okMeadow(fx, fz, 0.6)) continue;
      var fn = fNames[Math.floor(rnd() * 4)];
      fL[fn].push(I(+fx.toFixed(2), +fz.toFixed(2), R(0, PI * 2), R(0.9, 1.3)));
    }
    fNames.forEach(function (n) { if (fL[n].length) scatter('fern_02', fL[n], { pick: 'fern_02_' + n, noCol: true, noCast: true, double: true, instanced: true }); });

    /* --- 관목 (shrub_02 4 변종, ~2 m) --- */
    var sNames = ['shrub_02_a', 'shrub_02_b', 'shrub_02_c', 'shrub_02_d'], sL = { a: [], b: [], c: [], d: [] };
    var shrubSpots = [[-15.5, 8.2, 0.95], [-17.2, 1.8, 1.05], [15.8, 6.4, 0.95], [16.4, -7.4, 1.0], [-15.8, -9.6, 1.0], [8.4, 18.5, 0.9], [-7.8, 19.2, 0.95], [4.4, -24.5, 0.9], [-6.5, -25.5, 0.95], [22.5, 3.5, 0.9], [-23.2, 1.5, 0.95], [13.2, 27.0, 0.85], [-20.5, -22.0, 0.95], [26.0, -16.0, 0.9], [-33.0, 4.5, 0.9], [33.5, 8.0, 0.9],
      /* Round 2: 북쪽 언덕 능선 관목 */
      [4.9, -13.8, 0.95], [-5.4, -13.5, 0.9], [3.6, -18.2, 0.95], [-3.8, -19.4, 0.95], [6.6, -22.4, 1.0], [-6.4, -23.8, 0.95], [9.8, -20.2, 0.95], [-10.2, -27.0, 0.9], [1.9, -16.9, 0.85]];
    shrubSpots.forEach(function (sp, i) { sL[sNames[i % 4].slice(-1)].push(I(sp[0], sp[1], R(0, PI * 2), sp[2])); });
    sNames.forEach(function (n) { var k = n.slice(-1); scatter('shrub_02', sL[k], { pick: n, cast: true, trunk: 0.28 }); });

    /* Round 3: 성벽 안 광장 화단·모서리 꽃 (작은 노란 꽃 군락 22포기) — 잔디 제외 구역이라 직접 배치 */
    var urNames = ['a_LOD0', 'b_LOD0', 'c_LOD0', 'd_LOD0', 'e_LOD0'], urL = { a: [], b: [], c: [], d: [], e: [] };
    var urSpots = [[-3.3, 11.3, 4], [3.3, 11.2, 4], [-7.15, 6.85, 3], [10.0, 9.75, 3], [-10.2, 10.1, 3], [-10.3, -10.2, 3], [4.5, -10.0, 3], [-3.0, 15.95, 3]];
    urSpots.forEach(function (sp) {
      for (var q = 0; q < sp[2]; q++) {
        var a2 = R(0, PI * 2), d2 = Math.sqrt(rnd()) * 0.55;
        var ux = sp[0] + Math.cos(a2) * d2, uz = sp[1] + Math.sin(a2) * d2;
        var un = urNames[Math.floor(rnd() * urNames.length)].slice(0, 1);
        urL[un].push(I(+ux.toFixed(2), +uz.toFixed(2), R(0, PI * 2), R(1.6, 2.1)));
      }
    });
    urNames.forEach(function (n) { var k = n.slice(0, 1); if (urL[k].length) scatter('flower_ursinia', urL[k], { pick: 'flower_ursinia_' + n, noCol: true, noCast: true, double: true, instanced: true }); });

  })();
  V.scatter = S;

  /* =====================================================================
     RECORDS — 5 clickable PBR records (Raycaster) → slide drawer
     ===================================================================== */
  V.records = [
    {
      id: 'gate', num: '01', area: '[남쪽 입구]', short: '[바람의 관문]',
      tag: '[기록 01 · 관문]', title: '[바람의 관문]', en: '[The Wind Gate]',
      anchor: [0, 4.55, 12.0], halo: [0, 2.6, 11.2], haloScale: 3.0, haloColor: 0xffe2a8,
      proxy: { x: 0, y: 2.2, z: 12.0, w: 4.8, h: 4.4, d: 2.0 },
      desc: '[마을 남쪽을 지키는 석조 관문. 바람이 언덕을 넘어올 때마다 오래된 참나무 문짝이 낮게 삐걱입니다.]',
      points: [
        '[문설주는 돌을 그대로 깎아 올려 이음매가 거의 보이지 않습니다.]',
        '[관문 위 흉벽 사이로 초원의 바람이 지나가며 풀 냄새를 실어 옵니다.]',
        '[해 질 무렵 길을 나서는 사람은 반드시 이 문 아래에서 잠시 뒤를 돌아봅니다.]'
      ],
      lore: '[세계관 기록] [관문의 문지기는 낯선 길손에게도 먼저 물 한 잔을 건넨 뒤에야 길을 묻습니다.]'
    },
    {
      id: 'tower', num: '02', area: '[북쪽 언덕]', short: '[바람 언덕의 망루]',
      tag: '[기록 02 · 망루]', title: '[바람 언덕의 망루]', en: '[The Hill Watchtower]',
      anchor: [-0.4, 12.4, -30.6], halo: [-0.4, 7.6, -30.6], haloScale: 4.2, haloColor: 0xffe2a8,
      proxy: { x: -0.4, y: 8.6, z: -30.6, w: 7.4, h: 8.2, d: 7.4 },
      desc: '[북쪽 언덕에 홀로 선 둥근 돌망루. 풀과 이끼가 낀 벽면에는 수백 년의 바람결이 그을음처럼 남아 있습니다.]',
      points: [
        '[탑 둘레에는 한 번에 네 사람이 올라설 수 있는 좁은 길이 돌아 있습니다.]',
        '[꼭대기 흉벽 너머로 마을 광장과 서쪽 꽃언덕이 한눈에 내려다보입니다.]',
        '[바람이 거세게 부는 날이면 탑 안에서 낮은 울림이 들린다고 합니다.]'
      ],
      lore: '[세계관 기록] [옛날 마을 사람들은 이 망루의 깃발로 내일의 바람을 읽었다고 전해집니다.]'
    },
    {
      id: 'fire', num: '03', area: '[광장 중심]', short: '[광장의 화덕]',
      tag: '[기록 03 · 화덕]', title: '[광장의 화덕]', en: '[The Plaza Hearth]',
      anchor: [0.3, 1.5, -0.5], halo: [0.3, 0.85, -0.5], haloScale: 2.6, haloColor: 0xffc070,
      proxy: { x: 0.3, y: 0.75, z: -0.5, w: 2.4, h: 1.5, d: 2.4 },
      desc: '[광장 한가운데 놓인 둥근 돌 화덕. 축제가 있는 날이면 이곳에서 밤새 불이 꺼지지 않습니다.]',
      points: [
        '[화덕 둘레의 납작한 돌은 오랜 세월 사람들이 앉아 닳고 반들거립니다.]',
        '[장작 연기가 바람을 타고 성벽 너머 초원으로 길게 뻗어 나갑니다.]',
        '[다섯 기록이 모두 이 화덕을 중심으로 둥글게 놓여 있습니다.]'
      ],
      lore: '[세계관 기록] [불씨를 나눠 가진 집은 그해 겨울 춥지 않다는 말이 전해집니다.]'
    },
    {
      id: 'market', num: '04', area: '[서편 노점]', short: '[들장 노점]',
      tag: '[기록 04 · 시장]', title: '[들장 노점]', en: '[The Meadow Stall]',
      anchor: [-7.3, 2.5, 2.0], halo: [-7.3, 1.15, 2.0], haloScale: 2.2, haloColor: 0xffd28a,
      proxy: { x: -7.3, y: 1.15, z: 2.0, w: 2.3, h: 2.0, d: 2.3 },
      desc: '[성벽 안쪽 서편에 선 들장 노점. 바구니에는 아침에 딴 사과와 배, 갓 구운 빵이 가지런히 놓여 있습니다.]',
      points: [
        '[나무 상 위에는 햇빛을 피하려 굵은 천을 덮어 두었습니다.]',
        '[값을 정할 때마다 나무저울 대신 손에 올려 무게를 어림잡는 것이 이 고장의 풍습입니다.]',
        '[해가 기울면 노점은 마차에 실려 다음 장이 서는 이웃 마을로 향합니다.]'
      ],
      lore: '[세계관 기록] [장이 서는 날 가장 먼저 열리는 것은 늘 이 서편 노점의 사과 바구니였습니다.]'
    },
    {
      id: 'statue', num: '05', area: '[광장 북서쪽]', short: '[길을 지키는 석상]',
      tag: '[기록 05 · 수호]', title: '[길을 지키는 석상]', en: '[The Guardian Statue]',
      anchor: [-7.7, 2.85, -8.5], halo: [-7.7, 1.45, -8.5], haloScale: 2.0, haloColor: 0xffd28a,
      proxy: { x: -7.7, y: 1.25, z: -8.5, w: 2.2, h: 2.5, d: 2.2 },
      desc: '[광장 북서쪽 모퉁이에 선 청동빛 석상. 한 손에 등불을 쥔 채 마을로 들어오는 길을 오래도록 지켜 왔습니다.]',
      points: [
        '[어깨에 걸친 목걸이는 해마다 마을 사람들이 작은 꽃을 올려 두는 자리입니다.]',
        '[표면은 비바람에 매끈하게 닳아 낮 햇빛을 그대로 되비춥니다.]',
        '[광장을 한 바퀴 돌면 이 석상을 마지막으로 다섯 기록이 모두 모입니다.]'
      ],
      lore: '[세계관 기록] [석상의 등불이 바람에 꺼지지 않는 날이면 마을에 반가운 손님이 온다고 합니다.]'
    },
    {
      id: 'shelter', num: '06', area: '[북쪽 너머]', short: '[바람을 피하는 석조 쉼터]',
      tag: '[기록 06 · 쉼터]', title: '[바람을 피하는 석조 쉼터]', en: '[The Wind-Shelter]',
      anchor: [-11.0, 6.45, -42.0], halo: [-11.0, 4.7, -42.0], haloScale: 3.4, haloColor: 0xffc070,
      proxy: { x: -11.0, y: 4.9, z: -42.2, w: 5.8, h: 3.0, d: 5.8 },
      desc: '[북쪽 망루 너머 등성이에 옛 돌벽이 ㄷ자로 둘러선 쉼터. 한가운데 놓인 돌 화덕에는 길손이 피워 놓은 불씨가 아직 꺼지지 않았습니다.]',
      points: [
        '[벽면의 아치 무늬 사이로 바람이 스치며, 화덕의 불꽃을 한쪽으로 천천히 기울입니다.]',
        '[돌벽 모서리는 오랜 세월 손때가 닳아 매끈하고, 안쪽에는 비를 피해 앉았던 자리가 남아 있습니다.]',
        '[쉼터를 나서면 북쪽 능선 너머로 끝없이 이어지는 풀바다가 펼쳐집니다.]'
      ],
      lore: '[세계관 기록] [이 쉼터의 불씨는 길을 떠나는 사람이 다음 사람을 위해 남기고 가는 것이라고 전해집니다.]'
    },
    {
      id: 'overlook', num: '07', area: '[동쪽 구릉]', short: '[구릉 위의 망루 전망대]',
      tag: '[기록 07 · 전망대]', title: '[구릉 위의 망루 전망대]', en: '[The Ridge Watch]',
      anchor: [37.8, 11.15, -2.9], halo: [37.8, 7.5, -2.9], haloScale: 3.3, haloColor: 0xffe2a8,
      proxy: { x: 37.8, y: 6.1, z: -2.9, w: 5.6, h: 4.4, d: 5.6 },
      desc: '[마을 동쪽 구릉 꼭대기에 선 작은 돌망루. 북쪽의 큰 망루와 마주 보며 초원으로 이어지는 먼 길을 살핍니다.]',
      points: [
        '[탑 아래 평평한 돌터에는 먼 길을 오가던 사람들이 잠시 앉아 쉬던 나무 벤치가 놓여 있습니다.]',
        '[서쪽을 바라보면 성벽과 광장의 화덕, 북쪽 언덕의 망루가 한눈에 들어옵니다.]',
        '[두 망루 사이로 바람이 길게 부는 날이면, 탑 꼭대기의 깃발이 서로 같은 방향으로 나부낍니다.]'
      ],
      lore: '[세계관 기록] [동쪽 망루는 마을로 돌아오는 사람을 가장 먼저 알아보는 자리였다고 합니다.]'
    }
  ];

  /* =====================================================================
     LIGHTS + VFX — 절제 배치 (Round 2: 모닥불 화염·온기·불티 보강 / Round 3: 쉼터 화덕 추가)
     ===================================================================== */
  V.pointLights = [
    { pos: [0.3, 0.95, -0.5], color: 0xff9440, intensity: 9.5, dist: 11, decay: 2.0, flicker: 0.85, key: 'fire' },
    { pos: [-11.0, 4.27, -41.75], color: 0xff9440, intensity: 8.2, dist: 10.5, decay: 2.0, flicker: 0.85, key: 'campfire' }
  ];
  V.glows = [
    { pos: [0.3, 0.62, -0.5], scale: 2.35, color: 0xff8a3c, opacity: 0.20, key: 'fire' },
    { pos: [0.3, 0.44, -0.5], scale: 1.05, color: 0xffc878, opacity: 0.34, key: 'fire' },
    { pos: [-11.0, 3.97, -41.75], scale: 2.05, color: 0xff8a3c, opacity: 0.20, key: 'campfire' },
    { pos: [-11.0, 3.80, -41.75], scale: 0.92, color: 0xffc878, opacity: 0.34, key: 'campfire' }
  ];
  V.fire = { x: 0.3, y: 0.30, z: -0.5, flameH: 0.95 };
  V.campFire = { x: -11.0, y: 3.65, z: -41.75, flameH: 0.88 };
  V.vfx = {
    base: 'vendor/vfx/',
    files: { glow: 'glow.png', spark: 'spark.png', smoke: 'smoke_a.png', leaf: 'leaf_atlas.png', flame: 'flame_atlas.png' }
  };

  /* ---------- 문구 (전부 [대괄호] 공양식) ---------- */
  V.copy = {
    drawer: { hint: '[지도를 보며 다른 기록도 찾아보세요.]' },
    loading: {
      msg: '[초원과 마을을 불러오는 중…]',
      tips: [
        '[바닥을 클릭하면 주인공이 그곳으로 걸어갑니다.]',
        '[마우스를 드래그하면 시점을 자유롭게 돌릴 수 있습니다.]',
        '[관문 · 망루 · 화덕 · 노점 · 석상 · 쉼터 · 전망대는 직접 클릭해 열어 볼 수 있습니다.]'
      ]
    }
  };
})();
