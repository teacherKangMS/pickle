/* =====================================================================
   World 01 — 🌾 초원 바람 마을  ·  01-wind-meadow-village  (Day 2 · Track B · 오픈맵 탐험)
   밝은 낮 · 바람 부는 푸른 언덕 · 반목조 석조 마을 · 들판
   로컬 전용 에셋 (런타임 외부 요청 0):
     - 하늘/IBL : Poly Haven HDRI kloofendal_48d_partly_cloudy_puresky (CC0) → vendor/sky/sky_meadow.jpg
     - 지형 PBR : Poly Haven leafy_grass · grassy_cobblestone · grass_path_2 (CC0) → vendor/tex/
     - 건물·자연 : Quaternius Medieval Village Pack / Nature Pack / Crops Pack (CC0) → vendor/models/
     - 주인공   : Quaternius Ultimate Modular Women — Medieval (CC0) + 리타게팅 클립 (mint.gg CC0 애니메이션 소스)
     - VFX      : Kenney Particle Pack / Foliage Sprites (CC0) → vendor/vfx/
   문구는 모두 [대괄호] 공양식 — 아래 COPY / LANDMARKS 의 [ ] 안 내용만 바꾸면 됩니다.
   ===================================================================== */
(function () {
  var V = window.VILLAGE = {};

  V.id = 'wind-meadow-village';
  V.title = '[초원 바람 마을]';

  /* ---------- 공용 수학 ---------- */
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function smoothstep(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  V.smoothstep = smoothstep;

  /* ---------- 지형 높이 (m) — 마을 중심 r<20 평탄, 북쪽 풍차 언덕, 외곽 능선 ---------- */
  V.terrainH = function (x, z) {
    var r = Math.sqrt(x * x + z * z);
    var h = 1.15 * Math.sin(x * 0.052 + 0.6) * Math.cos(z * 0.045 - 0.35)
          + 0.52 * Math.sin((x * 0.65 + z) * 0.075 + 1.9);
    // 북쪽 풍차 언덕 (0, -42)
    var dn = Math.sqrt(x * x + (z + 42) * (z + 42));
    h += 6.4 * Math.exp(-(dn * dn) / (2 * 14.5 * 14.5));
    // 동쪽 목장 언덕 (41, 8)
    var de = Math.sqrt((x - 41) * (x - 41) + (z - 8) * (z - 8));
    h += 2.9 * Math.exp(-(de * de) / (2 * 13.5 * 13.5));
    // 서쪽 꽃언덕 (-36, 0)
    var dw = Math.sqrt((x + 36) * (x + 36) + z * z);
    h += 2.8 * Math.exp(-(dw * dw) / (2 * 14 * 14));
    // 남쪽 입구 완만한 오르막 (0, 54)
    var ds = Math.sqrt(x * x + (z - 54) * (z - 54));
    h += 2.4 * Math.exp(-(ds * ds) / (2 * 15 * 15));
    // 외곽 구릉 능선 (자연 경계)
    var a = Math.atan2(z, x);
    h += 17 * smoothstep(58, 108, r)
       + 3.6 * smoothstep(70, 104, r) * Math.sin(a * 6 + 0.8)
       + 2.2 * smoothstep(72, 104, r) * Math.sin(a * 13 + 2.1);
    // 마을 평탄 구역
    var flat = smoothstep(21, 42, r);
    return h * flat;
  };

  /* ---------- 이동 경계 ---------- */
  V.bounds = { radius: 58 };

  /* ---------- 길 (고양이 곡선) ---------- */
  V.paths = [
    { id: 'south', width: 3.2, pts: [[0, 66], [0.6, 52], [-0.6, 40], [0.4, 28], [0, 16], [0, 10]] },
    { id: 'north', width: 2.5, pts: [[1.4, -8], [1.6, -14], [1.4, -21], [0.8, -28], [0.2, -34], [0, -38.6]] },
    { id: 'east', width: 2.3, pts: [[8.5, -1.5], [15, -2.2], [22, 0.8], [29.5, 4.4], [35, 7.4]] },
    { id: 'west', width: 2.3, pts: [[-9.5, 0.4], [-16, 0.8], [-23, 1.6], [-29.5, 1.8], [-34.5, 0.4]] }
  ];

  /* ---------- 모델 매니페스트 (vendor/models/) ---------- */
  V.models = {
    house1: 'medieval_village_pack_House_1.glb',
    house2: 'medieval_village_pack_House_2.glb',
    house3: 'medieval_village_pack_House_3.glb',
    house4: 'medieval_village_pack_House_4.glb',
    inn: 'medieval_village_pack_Inn.glb',
    blacksmith: 'medieval_village_pack_Blacksmith.glb',
    stable: 'medieval_village_pack_Stable.glb',
    mill: 'medieval_village_pack_Mill.glb',
    well: 'medieval_village_pack_Well.glb',
    bell: 'medieval_village_pack_Bell_Tower.glb',
    gazebo: 'medieval_village_pack_Gazebo.glb',
    stall1: 'medieval_village_pack_MarketStand_1.glb',
    stall2: 'medieval_village_pack_MarketStand_2.glb',
    fence: 'medieval_village_pack_Fence.glb',
    cart: 'medieval_village_pack_Cart.glb',
    hay: 'medieval_village_pack_Hay.glb',
    bonfire: 'medieval_village_pack_Bonfire_Lit.glb',
    barrel: 'medieval_village_pack_Barrel.glb',
    crate: 'medieval_village_pack_Crate.glb',
    bench1: 'medieval_village_pack_Bench_1.glb',
    bench2: 'medieval_village_pack_Bench_2.glb',
    bags: 'medieval_village_pack_Bags.glb',
    cauldron: 'medieval_village_pack_Cauldron.glb',
    rockA: 'medieval_village_pack_Rock_1.glb',
    rockB: 'medieval_village_pack_Rock_2.glb',
    ct1: 'nature_pack_CommonTree_1.glb',
    ct2: 'nature_pack_CommonTree_2.glb',
    ct3: 'nature_pack_CommonTree_3.glb',
    ct4: 'nature_pack_CommonTree_4.glb',
    ct5: 'nature_pack_CommonTree_5.glb',
    bt1: 'nature_pack_BirchTree_1.glb',
    bt2: 'nature_pack_BirchTree_2.glb',
    bt3: 'nature_pack_BirchTree_3.glb',
    pt1: 'nature_pack_PineTree_1.glb',
    pt2: 'nature_pack_PineTree_2.glb',
    bush1: 'nature_pack_Bush_1.glb',
    bush2: 'nature_pack_Bush_2.glb',
    bushb1: 'nature_pack_BushBerries_1.glb',
    stump: 'nature_pack_TreeStump.glb',
    r1: 'nature_pack_Rock_1.glb',
    r2: 'nature_pack_Rock_2.glb',
    r3: 'nature_pack_Rock_3.glb',
    r4: 'nature_pack_Rock_4.glb',
    r5: 'nature_pack_Rock_5.glb',
    r6: 'nature_pack_Rock_6.glb',
    r7: 'nature_pack_Rock_7.glb',
    rm1: 'nature_pack_Rock_Moss_1.glb',
    rm2: 'nature_pack_Rock_Moss_2.glb',
    rm3: 'nature_pack_Rock_Moss_3.glb',
    rm4: 'nature_pack_Rock_Moss_4.glb',
    gshort: 'nature_pack_Grass_Short.glb',
    g1: 'nature_pack_Grass.glb',
    g2: 'nature_pack_Grass_2.glb',
    cg1: 'crops_pack_Grass_1.glb',
    cg2: 'crops_pack_Grass_2.glb',
    f1: 'crops_pack_Flower_1.glb',
    f2: 'crops_pack_Flower_2.glb',
    f3: 'crops_pack_Flower_3.glb',
    f4: 'crops_pack_Flower_4.glb',
    nf: 'nature_pack_Flowers.glb',
    w1: 'crops_pack_Wheat_1.glb',
    w2: 'crops_pack_Wheat_2.glb',
    w3: 'crops_pack_Wheat_3.glb',
    w4: 'crops_pack_Wheat_4.glb',
    corn: 'crops_pack_Corn_4.glb',
    pumpkin: 'crops_pack_Pumpkin_3.glb',
    carrot: 'crops_pack_Carrot_3.glb',
    lettuce: 'crops_pack_Lettuce_3.glb',
    hero: 'modular_women_Medieval.glb',
    animSrc: 'anim_source.glb'
  };

  /* ---------- 고정 배치 (마을 · 언덕 · 들판) ---------- */
  /* col: 'box'(모델 Box3) | 'trunk'(나무 줄기 반경) | 'none' */
  var P = V.props = [];
  function prop(m, x, z, ry, s, col, extra) {
    var p = { m: m, x: x, z: z, ry: ry, s: s, col: col || 'box' };
    if (extra) for (var k in extra) p[k] = extra[k];
    P.push(p);
  }

  /* 광장 중심 — 우물 · 천막 · 모닥불 · 벤치 */
  prop('well', 0.4, 0.2, 0.35, 2.3, 'box', { landmark: 'well', shrink: 0.92 });
  prop('gazebo', -5.2, -4.6, 0.5, 2.4, 'box', { shrink: 0.9 });
  prop('stall1', 4.6, 3.4, -2.2, 2.1, 'box', { landmark: 'market', shrink: 0.92 });
  prop('stall2', 2.4, 6.4, -2.7, 2.0, 'box', { shrink: 0.92 });
  prop('stall1', -2.6, 5.9, 2.75, 1.95, 'box', { shrink: 0.92 });
  prop('bonfire', 6.7, -1.1, 0, 2.4, 'none', { smoke: true });
  prop('bench2', 2.3, -4.0, 2.5, 2.0, 'box', { shrink: 0.85 });
  prop('bench1', -1.9, 3.0, 0.6, 2.0, 'box', { shrink: 0.85 });
  prop('bench1', -6.6, 0.9, 1.35, 2.0, 'box', { shrink: 0.85 });
  prop('cart', -6.1, 3.4, 0.9, 2.0, 'box', { shrink: 0.85 });
  prop('barrel', 5.6, 5.2, 0.4, 2.2, 'box');
  prop('barrel', 2.2, 8.6, 1.1, 2.2, 'box');
  prop('crate', 3.5, 5.7, 0.5, 2.2, 'box');
  prop('bags', -3.9, 4.6, 0.8, 2.2, 'none');
  prop('bags', 4.0, 2.0, 2.1, 2.0, 'none');
  prop('cauldron', 7.4, 0.3, 0, 2.2, 'none');
  prop('rockA', -4.6, -1.4, 0.3, 2.4, 'none');
  prop('rockB', 1.6, -5.4, 1.2, 2.2, 'none');
  prop('hay', 3.1, -2.4, 0.5, 2.2, 'none');
  prop('hay', -1.0, -3.4, 1.4, 2.0, 'none');

  /* 마을 건물 — 모두 광장(+Z 정면)을 향해 배치 */
  prop('house1', -10.6, -9.4, 0.62, 2.2, 'box', { shrink: 0.94 });
  prop('inn', 10.6, -9.6, -0.66, 2.2, 'box', { landmark: 'inn', shrink: 0.94 });
  prop('house3', -12.6, 1.6, 1.42, 2.3, 'box', { shrink: 0.94 });
  prop('house2', 12.9, 1.2, -1.45, 2.2, 'box', { shrink: 0.94 });
  prop('house4', -7.8, 12.8, 2.45, 2.3, 'box', { shrink: 0.94 });
  prop('blacksmith', 9.0, 12.8, -2.35, 2.1, 'box', { shrink: 0.94, smoke: true });
  prop('bell', -3.6, -14.6, 0.15, 2.6, 'box', { landmark: 'bell', shrink: 0.95 });

  /* 북쪽 풍차 언덕 */
  prop('mill', 0, -42, 0, 2.35, 'box', { landmark: 'mill', shrink: 0.9, millBlades: true });
  prop('fence', 5.6, -39.6, 0.55, 2.2, 'box');
  prop('fence', 6.9, -38.4, 0.55, 2.2, 'box');
  prop('fence', -5.6, -39.6, -0.55, 2.2, 'box');
  prop('fence', -6.9, -38.4, -0.55, 2.2, 'box');
  prop('hay', 3.0, -39.2, 0.4, 2.3, 'none');
  prop('hay', 3.8, -38.2, 1.3, 2.0, 'none');
  prop('cart', -3.0, -39.4, 0.6, 2.0, 'box', { shrink: 0.85 });
  prop('barrel', 1.8, -40.6, 0.2, 2.2, 'box');

  /* 동쪽 목장 — 마구간 · 우리 · 밀밭 · 텃밭 */
  prop('stable', 40.5, 8.0, -1.57, 1.95, 'box', { shrink: 0.94 });
  prop('hay', 35.2, 14.8, 0.6, 2.4, 'none');
  prop('hay', 36.3, 14.2, 1.8, 2.1, 'none');
  prop('cart', 37.0, 10.6, 1.2, 2.0, 'box', { shrink: 0.85 });
  prop('barrel', 38.4, 11.6, 0.5, 2.2, 'box');
  prop('crate', 39.4, 11.2, 0.2, 2.0, 'box');
  (function () {
    // 목장 울타리: 북 z=12.2 (x 31.6~39.2), 서 x=31.6 (z 12.2~19.6), 남 z=19.6 (x 31.6~37.0)
    var i, x, z;
    for (x = 31.6; x <= 39.4; x += 1.86) prop('fence', x, 12.2, Math.PI / 2, 2.35, 'box');
    for (z = 14.0; z <= 19.4; z += 1.86) prop('fence', 31.6, z, 0, 2.35, 'box');
    for (x = 31.6; x <= 36.6; x += 1.86) prop('fence', x, 19.8, Math.PI / 2, 2.35, 'box');
    for (z = 14.0; z <= 19.4; z += 1.86) prop('fence', 39.4, z, 0, 2.35, 'box');
  })();

  /* 서쪽 꽃언덕 — 큰 고목 · 그루터기 · 바위 */
  prop('ct3', -33.0, -3.0, 0.4, 3.2, 'trunk', { landmarkDeco: true });
  prop('stump', -29.4, -1.2, 0.7, 2.2, 'box', { shrink: 0.8 });
  prop('bench1', -30.8, 0.8, 1.5, 2.0, 'box', { shrink: 0.85 });
  prop('rm2', -31.6, -5.4, 0.6, 2.0, 'box', { shrink: 0.85 });
  prop('rm3', -35.4, 1.2, 1.2, 1.8, 'box', { shrink: 0.85 });

  /* 남쪽 입구 길가 */
  prop('fence', -3.4, 30, 0, 2.2, 'box');
  prop('fence', -3.4, 31.9, 0, 2.2, 'box');
  prop('fence', -3.4, 33.8, 0, 2.2, 'box');
  prop('fence', 3.4, 30, 0, 2.2, 'box');
  prop('fence', 3.4, 31.9, 0, 2.2, 'box');
  prop('fence', 3.4, 33.8, 0, 2.2, 'box');
  prop('ct1', 5.6, 34.5, 0.3, 2.2, 'trunk');
  prop('ct5', -6.0, 37.0, 1.1, 2.0, 'trunk');
  prop('bt1', 8.2, 42.0, 0.7, 2.0, 'trunk');
  prop('bt3', -8.0, 44.5, 2.0, 2.1, 'trunk');
  prop('rm1', 4.4, 38.6, 0.9, 1.6, 'box', { shrink: 0.85 });
  prop('rm4', -4.8, 41.2, 2.2, 1.5, 'box', { shrink: 0.85 });

  /* ---------- 랜드마크(클릭형 월드 오브젝트 5곳) ---------- */
  V.landmarks = [
    {
      id: 'well', num: '01', pin: '[우물]',
      model: 'well', anchor: [0.4, 2.9, 0.2], hitRadius: 2.1,
      kicker: '[기록 01 · 마을 중심]',
      title: '[마을 우물]', en: '[The Village Well]',
      body: '[광장 한가운데 선 돌우물은 바람이 실어 온 샘물을 마을에 나눠 줍니다. 아침이면 양동이를 든 사람들이 가장 먼저 이곳에 모입니다.]',
      body2: '[우물 위 작은 기와지붕은 비를 막고, 돌레에는 수레바퀴가 닳은 자국이 남아 있습니다.]',
      facts: [['위치', '[광장 중심]'], ['높이', '[약 2.8 m]'], ['물길', '[북쪽 샘터에서 40 m]']]
    },
    {
      id: 'mill', num: '02', pin: '[풍차]',
      model: 'mill', anchor: [0, 12.2, -42], hitRadius: 5.4,
      kicker: '[기록 02 · 북쪽 언덕]',
      title: '[바람의 풍차]', en: '[The Windmill on the Hill]',
      body: '[북쪽 언덕 꼭대기의 풍차는 서풍이 불 때마다 네 장의 날개를 천천히 돌려 마을의 밀을 빻습니다.]',
      body2: '[날개가 가장 빠르게 도는 날은 다음 날 빵집의 불이 가장 먼저 켜지는 날이라고 합니다.]',
      facts: [['위치', '[북쪽 언덕 정상]'], ['높이', '[약 11.3 m]'], ['날개', '[4장 · 바람에 연동]']]
    },
    {
      id: 'bell', num: '03', pin: '[종루]',
      model: 'bell', anchor: [-3.6, 12.6, -14.6], hitRadius: 3.0,
      kicker: '[기록 03 · 광장 북서쪽]',
      title: '[종루]', en: '[The Bell Tower]',
      body: '[돌을 층층이 쌓아 올린 종루는 장이 서는 날과 축제의 시작을 마을 전체에 알립니다. 종소리는 언덕 너머 풍차까지 들린다고 합니다.]',
      body2: '[탑 꼭대기에는 작은 창이 있어, 오르면 마을과 들판이 한눈에 내려다보입니다.]',
      facts: [['위치', '[광장 북서쪽]'], ['높이', '[약 12.4 m]'], ['종', '[황동 종 1개]']]
    },
    {
      id: 'market', num: '04', pin: '[시장]',
      model: 'stall1', anchor: [4.6, 2.8, 3.4], hitRadius: 2.2,
      kicker: '[기록 04 · 광장 동쪽]',
      title: '[시장 천막]', en: '[The Market Stall]',
      body: '[줄무늬 천막 아래에는 갓 구운 빵과 꿀, 들판에서 딴 베리가 가지런히 놓여 있습니다.]',
      body2: '[바람이 불 때마다 천막 끝이 가볍게 흔들려, 멀리서도 장이 서는 곳을 알 수 있습니다.]',
      facts: [['위치', '[광장 동쪽]'], ['면적', '[약 2.6 m²]'], ['물건', '[빵 · 꿀 · 베리]']]
    },
    {
      id: 'inn', num: '05', pin: '[여관]',
      model: 'inn', anchor: [10.6, 8.4, -9.6], hitRadius: 3.6,
      kicker: '[기록 05 · 광장 북동쪽]',
      title: '[여관]', en: '[The Wayside Inn]',
      body: '[붉은 지붕의 여관은 먼 길을 걸어온 나그네가 쉬어 가는 집입니다. 저녁이면 창마다 등불이 켜지고 따뜻한 스튜 냄새가 광장까지 퍼집니다.]',
      body2: '[2층 다락방 창에서는 마을 지붕과 북쪽 풍차가 나란히 보입니다.]',
      facts: [['위치', '[광장 북동쪽]'], ['구조', '[2층 · 다락]'], ['객실', '[4칸]']]
    }
  ];

  /* ---------- 흩뿌리기 설정 ---------- */
  V.scatter = {
    seed: 20270102,
    grassCount: 3400, grassRadius: 60,
    flowerPatches: [
      [-33, 2, 8.5], [-27, -6, 5.5], [-30, 8, 6.0], [-38, -8, 6.0],
      [24, 8, 5.0], [27, -4, 5.0], [44, 16, 5.0],
      [10, 22, 5.0], [-12, 24, 5.5], [-20, 14, 5.0], [14, -20, 5.0], [-14, -24, 5.0],
      [0, 46, 5.0], [12, 36, 4.5], [-14, 40, 5.0], [30, -18, 5.0], [-28, -20, 5.0]
    ],
    flowerPerPatch: 26,
    wheatField: { x0: 25.0, x1: 34.2, z0: 21.0, z1: 30.5, stepX: 0.62, stepZ: 0.72 },
    garden: { x0: 36.2, x1: 39.6, z0: 21.6, z1: 25.2 },
    treesInner: 26, treesOuter: 64,
    bushes: 44, rocks: 30,
    grassTemplates: ['gshort', 'g1', 'g2', 'cg1', 'cg2'],
    flowerTemplates: ['f1', 'f2', 'f3', 'f4', 'nf'],
    treeTemplates: ['ct1', 'ct2', 'ct3', 'ct4', 'ct5', 'bt1', 'bt2', 'bt3', 'pt1', 'pt2'],
    bushTemplates: ['bush1', 'bush2', 'bushb1'],
    rockTemplates: ['rm1', 'rm2', 'rm3', 'rm4', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'],
    wheatTemplates: ['w1', 'w2', 'w3', 'w4']
  };

  /* ---------- 주인공 ---------- */
  V.hero = {
    start: { x: 0.2, z: 27.5, yaw: Math.PI },   // 남쪽 입구에서 북쪽 마을을 바라봄 (모델 정면 +Z)
    radius: 0.42,
    walkSpeed: 1.85, runSpeed: 4.7,
    accel: 16, decel: 20,
    turnRate: 15,
    height: 1.88,
    scale: 1.0
  };

  /* ---------- 카메라 ---------- */
  V.camera = {
    fov: 50, near: 0.12, far: 1200,
    yaw: 0.0, pitch: 0.24, dist: 11.0,
    distMin: 4.5, distMax: 16.0,
    pitchMin: 0.13, pitchMax: 0.82,
    focusY: 1.45, pullIn: 0.4, minArm: 1.5, groundClear: 0.85,
    intro: { pos: [0.8, 5.3, 40.2], look: [-3.6, 3.3, -5.0] }
  };

  /* ---------- 문구 (전부 [대괄호] 공양식) ---------- */
  V.copy = {
    brandTag: '[공양식 01]',
    brandTitle: '[초원 바람 마을]',
    brandSub: '[오픈맵 01 · 바람 부는 푸른 언덕]',
    compass: { n: '[북]', e: '[동]', s: '[남]', w: '[서]' },
    windLabel: '[서풍]',
    progressLabel: '[기록]',
    minimapTitle: '[마을 지도]',
    hints: [
      ['[W A S D] · [방향키]', '[이동]'],
      ['[Shift]', '[걷기]'],
      ['[바닥 클릭]', '[클릭 이동]'],
      ['[드래그]', '[카메라]'],
      ['[휠]', '[거리]']
    ],
    hintsMobile: '[두 손가락 드래그 · 카메라]  [탭 · 이동]',
    intro: {
      kicker: '[오픈맵 탐험 · 01]',
      title: '[초원 바람 마을]',
      sub: '[바람이 부는 푸른 언덕, 돌로 쌓은 작은 마을]',
      body: '[WASD 또는 바닥을 클릭해 걸어 다니며, 마을 곳곳에 숨은 다섯 곳의 기록을 열어 보세요.]',
      btn: '[탐험 시작하기]',
      foot: '[기록 0 / 5 · 바람 서풍]'
    },
    drawer: {
      close: '[닫기]',
      hint: '[지도를 보며 다른 기록도 찾아보세요.]',
      closeKey: '[ESC]'
    },
    loading: {
      title: '[초원 바람 마을]',
      msg: '[마을을 불러오는 중…]',
      tips: [
        '[바닥을 클릭하면 주인공이 그곳으로 걸어갑니다.]',
        '[마우스를 드래그하면 시점을 자유롭게 돌릴 수 있습니다.]',
        '[우물 · 풍차 · 종루 · 시장 · 여관은 직접 클릭해 열어 볼 수 있습니다.]'
      ]
    },
    pinHint: '[클릭해 열기]'
  };
})();
