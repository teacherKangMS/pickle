/* =====================================================================
   World 01 — 🌾 초원 바람 마을 · GIGA 확장 (반경 130 m · 지름 260 m · 8구역)
   ─────────────────────────────────────────────────────────────
   · 기존 Round 1~6 코어(r ≤ 51 m)는 그대로 보존하고, 바깥 초원에 7개 테마 구역을 신설한다.
       D1 성벽 마을 광장·시장 터(코어 보강) · D2 남쪽 시장 거리(여관·대장장·제과점·노점)
       D3 남쪽 가로수 대로·천년 고목 원형 광장 · D4 서쪽 농장·풍차 언덕
       D5 서북 고대 폐허·채석장 · D6 북쪽 요새 성채 · D7 동북 고목 숲·신목 성소
       D8 동쪽 전망탑·호수/부두
   · 이 파일은 village.config.js 뒤, village.engine.js 앞에서 로드되어 V(VILLAGE)를 확장한다.
   · 모든 외곽 배치는 mulberry32 고정 시드 → 새로고침·재방문에도 동일.
   · 예약 구역(기존 포털 to02/to03 · 꽃언덕 사슴 · 감사 웨이포인트 통로)은 건드리지 않는다.
   · 4K 스카이박스는 scene.background 전용(선명), scene.environment PMREM IBL 은 기존 HDR 유지.
   ===================================================================== */
(function () {
  'use strict';
  var V = window.VILLAGE; if (!V) return;
  var PI = Math.PI;
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function smoothstep(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- 스케일 · 원경 · 카메라 ---------- */
  V.far = 900;
  V.fog = { color: 0xd8e9f8, near: 72, far: 360, overviewNear: 220, overviewFar: 820 };
  V.terrain = { size: 560, seg: 288, center: [0, 0], tile: 2.6 };
  V.bounds = { radius: 132 };
  V.mapSpan = 136; V.mapBaseSize = 512;
  V.camera.maxDist = 270;
  V.camera.overview = { from: 30, toFrac: 0.93, phi: 1.02, cx: 2.0, cz: 8.0, focusY: 2.0, portraitScale: 1.75 };

  /* 4K 선명 스카이박스 — scene.background 전용 / IBL(PMREM)은 기존 sky_meadow_1k.hdr 유지 */
  V.sky.bgUrl = 'vendor/sky/kloofendal_48d_partly_cloudy_puresky_4k.jpg';
  V.sky.bgIntensity = 1.06;

  /* ---------- 구역 정의 ---------- */
  var DIST = V.gigaDistricts = [
    { id: 'D1', name: '성벽 마을 광장 · 시장 터', cx: 0, cz: 0, r: 34, pad: 0.0 },
    { id: 'D2', name: '남쪽 시장 거리 · 여관 · 대장간', cx: 0, cz: 31, r: 20, blend: 13, pad: 0.0 },
    { id: 'D3', name: '남쪽 가로수 대로 · 천년 고목', cx: 0, cz: 82, r: 34, blend: 14, pad: 0.0 },
    { id: 'D4', name: '서쪽 농장 · 풍차 언덕', cx: -72, cz: 62, r: 28, blend: 16, pad: 2.2 },
    { id: 'D5', name: '서북 고대 폐허 · 채석장', cx: -78, cz: -62, r: 26, blend: 16, pad: 1.2 },
    { id: 'D6', name: '북쪽 요새 성채 「바람의 성채」', cx: 0, cz: -86, r: 28, blend: 17, pad: 5.6 },
    { id: 'D7', name: '동북 고목 숲 · 신목 성소', cx: 76, cz: -58, r: 30, blend: 15, pad: 3.4 },
    { id: 'D8', name: '동쪽 전망탑 · 호수/부두', cx: 78, cz: 40, r: 32, blend: 15, pad: 1.6 }
  ];
  var LAKE = V.gigaLake = { x: 104, z: 62, r: 17.2, y: 0.46 };

  /* 건물·랜드마크 평탄 대지 (blend = 가장자리 완충 거리) */
  var PADS = V.gigaPads = [
    { x: 9.6, z: 19.4, hx: 2.6, hz: 2.6, y: 0.0, blend: 3.0 },      /* D2 종루 */
    { x: -20, z: 34, hx: 5.0, hz: 7.0, y: 0.0, blend: 4.0 },        /* D2 여관 */
    { x: 15.4, z: 30.4, hx: 4.9, hz: 4.2, y: 0.0, blend: 3.5 },     /* D2 대장간 */
    { x: 15.0, z: 42.6, hx: 4.2, hz: 3.6, y: 0.0, blend: 3.5 },     /* D2 제과점 */
    { x: -82, z: 53, hx: 3.9, hz: 3.9, y: 2.2, blend: 4.0 },        /* D4 풍차 */
    { x: -66, z: 64, hx: 5.6, hz: 4.3, y: 2.2, blend: 4.0 },        /* D4 농가 */
    { x: -78, z: 71, hx: 6.0, hz: 4.5, y: 2.2, blend: 4.0 },        /* D4 곳간 */
    { x: -60, z: 56, hx: 3.0, hz: 2.4, y: 2.2, blend: 3.0 },        /* D4 헛간 */
    { x: 0, z: -96, hx: 5.6, hz: 5.6, y: 5.6, blend: 3.0 },         /* D6 주탑 */
    { x: -12.5, z: -92, hx: 4.2, hz: 3.2, y: 5.6, blend: 3.0 },     /* D6 병영 W */
    { x: 12.5, z: -92, hx: 4.2, hz: 3.2, y: 5.6, blend: 3.0 },      /* D6 병영 E */
    { x: 88.5, z: -70, hx: 3.2, hz: 2.6, y: 3.4, blend: 3.0 },      /* D7 오두막 */
    { x: 78, z: 40, hx: 4.4, hz: 4.4, y: 1.6, blend: 4.0 },         /* D8 전망탑 */
    { x: 82, z: 45, hx: 3.2, hz: 2.8, y: 1.6, blend: 3.0 },         /* D8 보트 창고 A */
    { x: 79.5, z: 49.5, hx: 3.2, hz: 2.8, y: 1.6, blend: 3.0 }      /* D8 보트 창고 B */
  ];

  /* ---------- 지형 높이 확장 : 코어(기존) + 외곽 구역 패드 + 호수 ---------- */
  var coreH = V.terrainH;
  function oldRidge(x, z) {
    var r = Math.hypot(x, z), a = Math.atan2(z, x);
    return 9.5 * smoothstep(44, 78, r) + 2.8 * smoothstep(50, 82, r) * Math.sin(a * 5 + 0.7) + 1.3 * smoothstep(52, 80, r) * Math.sin(a * 11 + 2.2);
  }
  function rectPadW(x, z, p) {
    var dx = Math.max(0, Math.abs(x - p.x) - p.hx), dz = Math.max(0, Math.abs(z - p.z) - p.hz);
    return 1 - smoothstep(0, p.blend, Math.hypot(dx, dz));
  }
  V.terrainH = function (x, z) {
    /* 기존 코어 (외곽 능선 항만 제거) */
    var hc = coreH(x, z) - oldRidge(x, z);
    /* D2 남쪽 시장 거리 회랑 완만 평탄화 */
    var w2 = 1 - smoothstep(18, 31, Math.hypot(x, z - 31));
    hc = hc * (1 - 0.86 * w2);
    var r = Math.hypot(x, z), a = Math.atan2(z, x);
    var wOut = smoothstep(44, 62, r);
    var h = hc + wOut * (
      1.9 * Math.sin(x * 0.026 + 0.5) * Math.cos(z * 0.023 - 0.4)
      + 0.9 * Math.sin(x * 0.011 - z * 0.014 + 1.1)
      + 2.2 * Math.exp(-Math.pow((r - 66) / 11, 2)) * (0.6 + 0.4 * Math.sin(a * 4 + 0.9))
      + 44.0 * smoothstep(112, 172, r) * (0.82 + 0.18 * Math.sin(a * 5 + 0.7))
    );
    /* 구역별 평탄 대지 (D2~D8) */
    for (var i = 1; i < DIST.length; i++) {
      var d = DIST[i];
      var dd = Math.hypot(x - d.cx, z - d.cz);
      var wd = 1 - smoothstep(d.r, d.r + d.blend, dd);
      if (wd > 0.0005) h += (d.pad - h) * wd;
    }
    /* 건물·랜드마크 대지 */
    for (var j = 0; j < PADS.length; j++) {
      var wp = rectPadW(x, z, PADS[j]);
      if (wp > 0.001) h += (PADS[j].y - h) * wp;
    }
    /* 호수 「바람 호수」 — 수면 아래로 완만한 분지 */
    var dl = Math.hypot(x - LAKE.x, z - LAKE.z);
    if (dl < 19.5) h += (-1.85 - h) * (1 - smoothstep(13, 19.5, dl));
    return h;
  };

  /* ---------- 길 (기존 5개 코어 경로 유지 + 외곽 신규 대로 7개) ---------- */
  var NEW_PATHS = [
    { id: 'g-south', width: 3.6, pts: [[0, 46.4], [0, 54], [0, 66], [0, 80], [0, 94], [0, 104], [0, 112]] },
    { id: 'g-farm', width: 2.8, pts: [[-22.6, 3.3], [-26.5, 0.3], [-32, -2.4], [-38, 3.2], [-44, 10.6], [-50, 21], [-56, 31], [-62, 40.5], [-66, 46.6], [-68, 54], [-67, 58.5]] },
    { id: 'g-ruins', width: 2.4, pts: [[-20.5, -5.0], [-27, -11], [-35, -18], [-44, -27], [-52, -36], [-59, -45], [-65.8, -53.4]] },
    { id: 'g-castle', width: 3.0, pts: [[0.5, -17.8], [3.5, -21.5], [5.4, -27], [4.6, -34.5], [2.6, -43.5], [0.8, -52], [0, -61.6], [0, -65]] },
    { id: 'g-forest', width: 2.6, pts: [[34.5, -6.0], [39, -9.6], [45, -15.5], [51.5, -24.5], [57, -36], [60.5, -43], [62.4, -48.2], [68, -54]] },
    { id: 'g-east', width: 2.8, pts: [[45, -15.5], [52, -9], [60, -2], [68, 8], [74, 17], [79.4, 24.4], [80, 34]] },
    { id: 'g-lake', width: 2.6, pts: [[80, 34], [83, 39], [86, 44], [88, 48.5], [87.6, 52], [86.5, 56], [86.0, 61]] }
  ];
  NEW_PATHS.forEach(function (p) { V.paths.push(p); });

  /* 코블 데칼 원반 : D3 고목 광장 · D6 성채 중정 · D5 제단 터 · D8 전망탑 터 */
  V.plazaExtras = (V.plazaExtras || []).concat([
    { x: 0, z: 112, r: 10.6, tile: 2.7 },
    { x: 0, z: -86, r: 15.5, tile: 2.9 },
    { x: -78, z: -62, r: 7.2, tile: 2.6 },
    { x: 78, z: 40, r: 5.2, tile: 2.6 }
  ]);

  /* =====================================================================
     외곽 배치 도우미
     ===================================================================== */
  function pathDist(x, z) {
    var best = 99;
    for (var p = 0; p < V.paths.length; p++) {
      var pts = V.paths[p].pts, w = V.paths[p].width * 0.5 + 0.25;
      for (var i = 0; i < pts.length - 1; i++) {
        var ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
        var vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
        var t = clamp(((x - ax) * vx + (z - az) * vz) / L2, 0, 1);
        var d = Math.hypot(x - (ax + vx * t), z - (az + vz * t)) - w;
        if (d < best) best = d;
      }
    }
    return best;
  }
  /* 둘레 금지 구역 (건물·랜드마크·밭) */
  var KEEP = [
    [9.6, 19.4, 4.0], [-20, 34, 8.4], [15.4, 30.4, 6.2], [15.0, 42.6, 5.4],
    [0, 112, 12.2],
    [-82, 53, 5.2], [-66, 64, 6.6], [-78, 71, 7.0], [-60, 56, 3.8], [-64, 74, 10.6],
    [-78, -62, 8.2], [-92, -70, 9.5], [-66, -76, 8.0], [-94, -52, 7.0],
    [0, -86, 23.0],
    [76, -58, 7.2], [88.5, -70, 4.4],
    [78, 40, 5.6], [82, 45, 4.2], [79.5, 49.5, 4.0], [83.5, 53.5, 2.6]
  ];
  var FIELD = [[-56, 70, 7.2, 4.7], [-84, 76, 6.2, 4.0], [-90, 66, 5.2, 3.6]];   /* D4 밀밭 A/B/C 반폭 */
  function okOuter(x, z, pad, minR) {
    pad = pad || 0;
    var r = Math.hypot(x, z);
    if (r < (minR === undefined ? 52.5 : minR) || r > 128.5) return false;
    if (pathDist(x, z) < pad + 0.5) return false;
    if (Math.hypot(x - LAKE.x + 0, z - LAKE.z) < 19.8) return false;
    if (Math.hypot(x - 36.5, z + 1.2) < 6.0) return false;
    if (Math.hypot(x + 16.5, z + 2.6) < 5.0) return false;
    if (Math.hypot(x + 27.5, z - 7.5) < 8.0) return false;
    for (var i = 0; i < KEEP.length; i++) if (Math.hypot(x - KEEP[i][0], z - KEEP[i][1]) < KEEP[i][2] + pad * 0.4) return false;
    for (var f = 0; f < FIELD.length; f++) if (Math.abs(x - FIELD[f][0]) < FIELD[f][2] && Math.abs(z - FIELD[f][1]) < FIELD[f][3]) return false;
    return true;
  }
  function I(x, z, ry, s, y) { var o = { x: +x.toFixed(2), z: +z.toFixed(2), ry: +(ry || 0).toFixed(3), s: +(s === undefined ? 1 : s).toFixed(3) }; if (y) o.y = y; return o; }
  var SL = V.scatter;
  var LITE_SKIP = { shrub_04_lod1: 1, wicker_basket_02_lod1: 1, wooden_stool_02_lod1: 1, painted_wooden_chair_01_lod1: 1, painted_wooden_table_lod1: 1, wooden_candlestick_lod1: 1, rock_09_lod1: 1, root_cluster_01_lod1: 1, rock_moss_set_02_lod1: 1, potted_plant_01_lod1: 1, CheeseBox_01_lod1: 1, brass_pot_02_lod1: 1, wooden_axe_lod1: 1, wooden_cutting_board_lod1: 1, brass_vase_01_lod1: 1, wooden_crate_01: 1, wine_barrel_01: 1 };
  function addS(url, inst, extra) {
    if (!inst || !inst.length) return null;
    var o = { url: 'vendor/scene/' + url + '.glb', instances: inst, instanced: true };
    if (extra) for (var k in extra) o[k] = extra[k];
    if (LITE_SKIP[url] && o.showFar !== true) o.liteSkip = true;
    delete o.showFar;
    SL.push(o); return o;
  }
  /* 구역 링/원판 안에서 조건에 맞는 점을 고정 시드로 뽑는다 */
  function sample(n, seed, cx, cz, rMin, rMax, pad, minR, filter) {
    var rnd = mulberry32(seed), out = [], guard = 0;
    while (out.length < n && guard < n * 60) {
      guard++;
      var a = rnd() * PI * 2, rr = Math.sqrt(rnd()) * (rMax - rMin) + rMin;
      var x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      if (!okOuter(x, z, pad, minR)) continue;
      if (filter && !filter(x, z)) continue;
      out.push({ x: x, z: z, q: rnd(), q2: rnd(), q3: rnd() });
    }
    return out;
  }
  function plant(url, pts, s0, s1, extra) {
    var inst = pts.map(function (p) { return I(p.x, p.z, p.q * PI * 2, s0 + (s1 - s0) * p.q2); });
    return addS(url, inst, extra);
  }

  /* =====================================================================
     D1 · 성벽 마을 광장 보강 (우물·안내판 주변 소품 + 성벽 밖 화단)
     ===================================================================== */
  (function D1() {
    var rnd = mulberry32(1001);
    /* 성벽 안 화단·소품 (검증된 빈 자리만 수동 좌표) */
    addS('potted_plant_01_lod1', [I(-10.3, 3.45, 0.4, 1.05), I(10.4, 3.4, 1.1, 1.0), I(-10.4, -6.4, 2.0, 1.1), I(10.5, -9.9, 0.8, 1.0)], { zone: 'D1', noCol: true, noCast: false, cast: true, liteSkip: true });
    addS('wooden_stool_02_lod1', [I(-4.2, 3.2, 0.5, 2.1), I(-5.9, 1.4, 1.9, 2.0), I(5.8, -1.2, 0.7, 2.1), I(3.4, -3.4, 1.2, 2.0), I(-5.6, -2.2, 2.6, 1.95)], { zone: 'D1', cast: true, noCol: true });
    addS('painted_wooden_chair_01_lod1', [I(2.4, 8.9, 2.6, 1.05), I(4.9, 8.6, -2.7, 1.0), I(-4.0, 8.6, 2.4, 1.0), I(-8.0, -5.2, 0.6, 1.0)], { zone: 'D1', cast: true, noCol: true });
    addS('wicker_basket_02_lod1', [I(-6.5, 1.35, 0.4, 1.35), I(-7.9, 2.75, 1.2, 1.3), I(-6.2, -2.55, 2.1, 1.3), I(6.6, -1.9, 1.5, 1.25), I(-1.2, 3.6, 0.9, 1.3)], { zone: 'D1', noCol: true, noCast: true, cast: true });
    addS('wooden_candlestick_lod1', [I(-7.0, 2.35, 0.2, 1.0, 0.95), I(-7.55, -3.05, 0.5, 1.0, 0.92), I(2.4, 0.2, 0.1, 1.0, 0.55), I(7.0, 1.25, 0.6, 1.0, 0.62)], { zone: 'D1', noCol: true, noCast: true, cast: true });
    addS('brass_pot_02_lod1', [I(-6.4, 1.05, 0.3, 1.0), I(-2.2, 8.0, 1.1, 1.0)], { zone: 'D1', noCol: true, noCast: true });
    addS('CheeseBox_01_lod1', [I(-7.15, -3.35, 0.3, 1.3, 0.94), I(7.52, -4.42, 1.1, 1.25, 0.68)], { zone: 'D1', noCol: true, noCast: true });
    addS('wooden_cutting_board_lod1', [I(-7.42, 1.78, 0.2, 1.0, 0.985)], { zone: 'D1', noCol: true, noCast: true });
    /* 성벽 밖 잔디 암석·관목 (r 13~16 링, 길·기존 소품 회피) */
    var rocks = [], shrubs = [];
    var seeds = ['rock07', 'rock08', 'rock09', 'rock10', 'rock11', 'rock12', 'rock13'];
    var guard = 0;
    while (rocks.length < 4 && guard < 200) {
      guard++;
      var a = rnd() * PI * 2, rr = 13.2 + rnd() * 3.2;
      var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (pathDist(x, z) < 0.9) continue;
      if (Math.hypot(x - 36.5, z + 1.2) < 6 || Math.hypot(x + 16.5, z + 2.6) < 5 || Math.hypot(x + 27.5, z - 7.5) < 8) continue;
      if (Math.abs(x) < 1.0 && z > 12) continue;
      rocks.push(I(x, z, rnd() * PI * 2, 0.42 + rnd() * 0.3));
    }
    var bySeed = {}; seeds.forEach(function (n) { bySeed[n] = []; });
    rocks.forEach(function (r, i) { bySeed[seeds[i % seeds.length]].push(r); });
    seeds.forEach(function (n) { if (bySeed[n].length) addS('rock_moss_set_02_lod1', bySeed[n], { pick: 'rock_moss_set_02_' + n, zone: 'D1', cast: true, noCol: true, colInst: { cyl: true, f: 0.42, h: 0.7 } }); });
    shrubs = sample(8, 1011, 0, 0, 13.4, 16.6, 0.6, 13.2, function (x, z) { return Math.hypot(x - 36.5, z + 1.2) > 6 && Math.hypot(x + 16.5, z + 2.6) > 5 && Math.hypot(x + 27.5, z - 7.5) > 8 && !(Math.abs(x) < 2.4 && z > 12); });
    plant('shrub_04_lod1', shrubs, 1.5, 2.3, { zone: 'D1', noCol: true, noCast: true, cast: true, double: true });
  })();

  /* =====================================================================
     D2 · 남쪽 시장 거리 (노점 10채는 giga.build.js에서 절차적 시공) 주변 가로수·화분·램프
     ===================================================================== */
  (function D2() {
    /* 노점 10채는 giga.build.js에서 절차적 시공 (좌측 x=-7.0 · 우측 x=+7.0, z 20.5~44.8) */
    var LZ = [20.5, 26.0, 31.5, 37.0, 42.5], RZ = [22.8, 28.3, 33.8, 39.3, 44.8];
    var baskets = [], candles = [], pots = [];
    LZ.forEach(function (z, i) {
      baskets.push(I(-6.42, z - 0.82, 0.4 + i, 1.35, 0.94)); baskets.push(I(-6.42, z + 0.78, 1.4 + i, 1.3, 0.94));
      candles.push(I(-6.55, z - 0.1, 0.3, 1.0, 0.96));
      pots.push(I(-4.75, z - 1.35, 0.5 + i, 1.12));
    });
    RZ.forEach(function (z, i) {
      baskets.push(I(6.42, z - 0.8, 2.1 + i, 1.35, 0.94)); baskets.push(I(6.42, z + 0.8, 0.7 + i, 1.3, 0.94));
      candles.push(I(6.55, z + 0.15, 1.2, 1.0, 0.96));
      pots.push(I(4.75, z + 1.3, 1.7 + i, 1.08));
    });
    baskets.push(I(-9.1, 19.4, 0.3, 1.3), I(9.2, 46.6, 1.1, 1.3));
    addS('wicker_basket_02_lod1', baskets, { zone: 'D2', noCol: true, noCast: true, cast: false });
    addS('wooden_candlestick_lod1', candles, { zone: 'D2', noCol: true, noCast: true });
    addS('potted_plant_01_lod1', [pots[0], pots[2], pots[4], pots[6], pots[8], pots[1], pots[3], pots[5], pots[7], pots[9], I(-12.4, 31.0, 0.4, 1.2), I(11.2, 29.6, 2.2, 1.15)], { zone: 'D2', colInst: { cyl: true, f: 0.28, h: 0.55 } });
    addS('street_lamp_02_lod1', [I(-3.9, 24.4, 0.3, 1.5), I(3.9, 27.2, -0.3, 1.5), I(-3.9, 31.0, 0.2, 1.5), I(3.9, 35.6, -0.2, 1.5), I(-3.9, 39.6, 0.4, 1.5), I(3.9, 43.4, -0.4, 1.5), I(-10.2, 27.6, 1.2, 1.55), I(10.6, 38.8, -1.2, 1.55)], { zone: 'D2', cast: true, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    addS('painted_wooden_chair_01_lod1', [I(-9.4, 21.4, 1.2, 1.05), I(-9.4, 27.2, 0.6, 1.0), I(-9.3, 33.4, 1.9, 1.05), I(-9.4, 39.2, 0.9, 1.0), I(9.4, 24.4, -1.4, 1.05), I(9.3, 30.4, -0.5, 1.0), I(9.4, 36.4, -1.9, 1.05), I(9.4, 42.4, -1.1, 1.0)], { zone: 'D2', cast: false, noCol: true });
    addS('painted_wooden_table_lod1', [I(-9.8, 22.4, 0, 0.7), I(-9.8, 28.2, 0, 0.7), I(9.8, 25.4, 0, 0.7), I(9.8, 37.4, 0, 0.7)], { zone: 'D2', cast: true, noCol: true });
    addS('wooden_axe_lod1', [I(11.5, 28.2, 1.2, 1.25), I(11.8, 27.6, 0.4, 1.15)], { zone: 'D2', noCol: true, noCast: true });
    addS('wooden_cutting_board_lod1', [I(12.6, 44.2, 0.5, 1.1, 0.86), I(13.2, 28.0, 1.0, 1.05, 0.84)], { zone: 'D2', noCol: true, noCast: true });
    addS('brass_pot_02_lod1', [I(12.2, 43.6, 0.5, 1.0), I(11.8, 31.2, 1.4, 1.0)], { zone: 'D2', noCol: true, noCast: true });
    addS('CheeseBox_01_lod1', [I(12.9, 44.05, 0.3, 1.3, 0.9), I(13.0, 44.5, 1.2, 1.3, 0.9)], { zone: 'D2', noCol: true, noCast: true });
    var sh = sample(8, 2001, 0, 31, 16, 26, 0.7, 15.5, function (x, z) { return Math.abs(x) > 10.9 && z > 14 && z < 50; });
    plant('shrub_04_lod1', sh, 1.5, 2.4, { zone: 'D2', noCol: true, noCast: true, cast: false, double: true });
  })();

  /* =====================================================================
     D3 · 남쪽 가로수 대로 · 천년 고목 원형 광장
     ===================================================================== */
  (function D3() {
    var trees = [];
    [-6.2, 6.2].forEach(function (x, ci) { [54, 63, 72, 81, 90, 99].forEach(function (z, i) { trees.push(I(x, z, (ci * 1.7 + i * 0.9) % 6.28, 2.05 + ((i + ci) % 3) * 0.1)); }); });
    addS('searsia_lucida_lod1', trees, { tint: 0xa6c983, zone: 'D3', cast: true, colInst: { cyl: true, f: 0.055, h: 0.75 } });
    /* 대로 휴게소 3곳 + 등주 */
    addS('painted_wooden_bench', [I(-3.5, 58.5, PI / 2, 1.05), I(3.5, 76.5, -PI / 2, 1.05), I(-3.5, 94.5, PI / 2, 1.05), I(-4.6, 108.4, 0.7, 1.05), I(4.6, 108.4, -0.7, 1.05), I(-4.9, 115.2, 2.3, 1.05), I(4.9, 115.2, -2.3, 1.05)], { zone: 'D3', cast: true, colInst: { cyl: true, f: 0.5, h: 1.2 } });
    addS('street_lamp_02_lod1', [I(-3.9, 57.2, 0.2, 1.5), I(3.9, 75.2, -0.2, 1.5), I(-3.9, 93.2, 0.3, 1.5), I(3.9, 51.8, -0.3, 1.5), I(-3.9, 69.2, 0.2, 1.5), I(3.9, 87.2, -0.2, 1.5), I(-3.9, 104.6, 0.3, 1.5), I(3.9, 108.6, -0.3, 1.5)], { zone: 'D3', cast: true, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    addS('potted_plant_01_lod1', [I(-3.9, 59.8, 0.3, 1.15), I(3.9, 77.8, 1.4, 1.1), I(-3.9, 95.8, 2.2, 1.15), I(6.6, 107.6, 0.8, 1.2)], { zone: 'D3', noCol: true, cast: true, colInst: { cyl: true, f: 0.28, h: 0.55 } });
    addS('rock_moss_set_02_lod1', [I(-9.2, 52.4, 0.3, 0.62), I(9.6, 56.4, 1.4, 0.55), I(-8.8, 66.6, 2.2, 0.6), I(9.2, 84.6, 2.6, 0.56)], { pick: 'rock_moss_set_02_rock10', zone: 'D3', cast: true, noCol: true, colInst: { cyl: true, f: 0.42, h: 0.7 } });
    addS('quiver_tree_01_lod1', [I(-11.6, 60.4, 0.4, 1.5), I(11.8, 66.4, 1.5, 1.4), I(-12.2, 76.2, 2.4, 1.55), I(11.4, 82.6, 0.8, 1.45), I(-11.8, 89.6, 1.9, 1.5), I(12.4, 95.6, 2.9, 1.4)], { zone: 'D3', cast: true, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    addS('root_cluster_01_lod1', [I(-2.6, 108.9, 0.4, 0.85), I(4.4, 114.2, 3.0, 0.8)], { zone: 'D3', cast: true, noCol: true, colInst: { cyl: true, f: 0.3, h: 0.6 } });
    SL.push({ url: 'vendor/scene/island_tree_01_lod1.glb', instances: [I(0, 112, 0.6, 2.75)], cast: true, trunk: 0.13, zone: 'D3' });   /* 천년 고목 「길의 어머니」 */
    /* 대로 양쪽 잔디 띠 관목 + 잔디 포기 */
    var sh = sample(18, 3001, 0, 79, 3.2, 17, 0.6, 49, function (x, z) { return Math.abs(x) > 4.9 && z > 49 && z < 118; });
    plant('shrub_04_lod1', sh, 1.45, 2.4, { zone: 'D3', noCol: true, noCast: true, cast: true, double: true });
  })();

  /* =====================================================================
     D4 · 서쪽 농장 · 풍차 언덕
     ===================================================================== */
  (function D4() {
    var C = [-72, 62];
    var orchard = [[-74, 52], [-70, 48], [-77, 48.5], [-68, 54.5], [-80, 58], [-62, 48]];
    addS('island_tree_01_lod1', orchard.map(function (p, i) { return I(p[0], p[1], i * 1.1, 1.0 + (i % 3) * 0.07); }).concat([I(-70.4, 68.6, 0.5, 1.1), I(-73.6, 69.4, 1.7, 1.05), I(-84.6, 63.2, 2.4, 1.15), I(-58.6, 66.4, 0.9, 1.0), I(-52.4, 60.2, 1.4, 1.05), I(-88.4, 57.6, 0.3, 1.1)]),
      { zone: 'D4', cast: false, colInst: { cyl: true, f: 0.07, h: 0.5 } });
    addS('tree_small_02_lod1', [I(-88.6, 69.6, 0.4, 1.15), I(-56.8, 52.6, 1.6, 1.1)], { zone: 'D4', cast: false, colInst: { cyl: true, f: 0.05, h: 0.45 } });
    addS('potted_plant_01_lod1', [I(-64.6, 60.9, 0.4, 1.2), I(-77.4, 67.4, 2.1, 1.15), I(-58.8, 58.4, 1.2, 1.05), I(-83.6, 55.2, 2.6, 1.2)], { zone: 'D4', noCol: true, cast: false, colInst: { cyl: true, f: 0.28, h: 0.55 } });
    addS('wicker_basket_02_lod1', [I(-75.8, 66.9, 0.4, 1.5), I(-79.0, 67.2, 1.3, 1.45), I(-64.6, 61.6, 2.0, 1.4), I(-67.0, 61.4, 0.8, 1.45), I(-81.4, 70.2, 2.4, 1.55), I(-74.4, 67.6, 0.3, 1.5), I(-62.0, 58.4, 1.1, 1.4), I(-84.0, 52.2, 0.6, 1.45)], { zone: 'D4', noCol: true, noCast: true });
    addS('wooden_stool_02_lod1', [I(-63.4, 62.2, 0.4, 2.1), I(-68.2, 62.4, 1.6, 2.05), I(-71.8, 60.4, 2.4, 2.1), I(-61.4, 61.6, 0.9, 2.0)], { zone: 'D4', noCol: true, cast: false });
    addS('boulder_01_lod1', [I(-96.4, 70.2, 0.4, 1.1), I(-95.8, 56.4, 1.7, 0.9), I(-88.6, 78.4, 2.3, 1.2), I(-55.4, 76.4, 2.7, 0.95), I(-49.6, 68.6, 0.2, 1.1), I(-60.4, 46.4, 0.6, 1.0), I(-72.6, 44.2, 2.2, 1.15)], { zone: 'D4', cast: false, colInst: { cyl: true, f: 0.46, h: 0.8 } });
    addS('rock_09_lod1', (function () {
      var rnd = mulberry32(4001), out = [], g = 0;
      while (out.length < 10 && g < 300) { g++; var a = rnd() * PI * 2, rr = Math.sqrt(rnd()) * 24; var x = C[0] + Math.cos(a) * rr, z = C[1] + Math.sin(a) * rr; if (!okOuter(x, z, 0.2, 50)) continue; out.push(I(x, z, rnd() * PI * 2, 6 + rnd() * 6)); }
      return out;
    })(), { zone: 'D4', noCol: true, noCast: true });
    addS('root_cluster_01_lod1', [I(-70.8, 52.4, 0.4, 0.8), I(-86.4, 75.6, 0.9, 0.85)], { zone: 'D4', cast: false, noCol: true, colInst: { cyl: true, f: 0.3, h: 0.6 } });
    addS('rock_moss_set_02_lod1', [I(-90.4, 60.6, 0.4, 0.7), I(-85.4, 79.6, 1.3, 0.65), I(-63.4, 82.4, 2.1, 0.62), I(-53.4, 70.2, 1.1, 0.72)], { pick: 'rock_moss_set_02_rock11', zone: 'D4', cast: false, noCol: true, colInst: { cyl: true, f: 0.42, h: 0.7 } });
    var sh = sample(16, 4002, C[0], C[1], 4, 30, 0.6, 50);
    plant('shrub_04_lod1', sh, 1.5, 2.5, { zone: 'D4', noCol: true, noCast: true, cast: false, double: true });
  })();

  /* =====================================================================
     D5 · 서북 고대 폐허 · 채석장
     ===================================================================== */
  (function D5() {
    var C = [-78, -62];
    addS('root_cluster_01_lod1', [I(-72.4, -56.4, 0.5, 1.0), I(-84.8, -66.6, 0.9, 1.05), I(-73.2, -68.6, 2.6, 0.95)], { zone: 'D5', cast: false, colInst: { cyl: true, f: 0.3, h: 0.6 } });
    addS('boulder_01_lod1', [I(-91.6, -70.4, 0.5, 1.6), I(-66.4, -75.6, 2.2, 1.5), I(-94.2, -52.6, 1.2, 1.35), I(-63.4, -66.4, 0.3, 0.9), I(-88.4, -58.4, 1.9, 0.85), I(-85.6, -75.4, 2.4, 1.1), I(-58.6, -60.4, 1.1, 0.8), I(-93.4, -60.6, 0.4, 1.05), I(-76.4, -86.4, 0.2, 1.2)], { zone: 'D5', cast: false, colInst: { cyl: true, f: 0.46, h: 0.8 } });
    addS('rock_moss_set_02_lod1', [I(-81.4, -54.2, 0.4, 0.75), I(-70.4, -58.4, 2.4, 0.7), I(-85.4, -62.4, 0.9, 0.72), I(-74.4, -72.4, 2.9, 0.74), I(-68.4, -66.4, 0.6, 0.64), I(-92.4, -57.4, 2.7, 0.68)], { pick: 'rock_moss_set_02_rock12', zone: 'D5', cast: false, noCol: true, colInst: { cyl: true, f: 0.42, h: 0.7 } });
    addS('rock_09_lod1', (function () {
      var rnd = mulberry32(5001), out = [], g = 0;
      while (out.length < 8 && g < 300) { g++; var a = rnd() * PI * 2, rr = Math.sqrt(rnd()) * 24; var x = C[0] + Math.cos(a) * rr, z = C[1] + Math.sin(a) * rr; if (!okOuter(x, z, 0.2, 52)) continue; out.push(I(x, z, rnd() * PI * 2, 7 + rnd() * 8)); }
      return out;
    })(), { zone: 'D5', noCol: true, noCast: true });
    addS('quiver_tree_01_lod1', [I(-69.4, -49.4, 0.4, 1.5), I(-91.4, -63.4, 2.5, 1.6), I(-64.4, -70.4, 0.8, 1.45), I(-80.4, -80.4, 1.9, 1.5), I(-87.4, -73.4, 0.3, 1.55)], { zone: 'D5', cast: false, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    addS('island_tree_01_lod1', [I(-97.4, -44.4, 0.4, 1.0), I(-47.6, -41.4, 1.4, 0.95)], { zone: 'D5', cast: false, colInst: { cyl: true, f: 0.07, h: 0.5 } });
    addS('coastal_cliff_04_lod1', [I(-92.4, -71.4, 0.7, 0.16), I(-66.4, -77.4, 2.1, 0.155), I(-95.4, -53.4, -0.5, 0.15), I(-98.4, -64.4, 1.2, 0.14)], { zone: 'D5', cast: false, colInst: { cyl: true, f: 0.5, h: 0.9 } });
    SL.push({ url: 'vendor/scene/stone_fire_pit.glb', instances: [I(-78, -62, 0.4, 1.12, 0.52)], cast: false, noCol: true, zone: 'D5' });
    var sh = sample(10, 5002, C[0], C[1], 8, 28, 0.6, 52);
    plant('shrub_04_lod1', sh, 1.5, 2.6, { zone: 'D5', noCol: true, noCast: true, cast: false, double: true });
  })();

  /* =====================================================================
     D6 · 북쪽 요새 성채 「바람의 성채」 — 성벽 링·주탑은 기존 vendor/scene/modular_fort_01 재사용
     ===================================================================== */
  (function D6() {
    var FX = 0, FZ = -86, R = 21;
    var WALL = 'modular_fort_01';
    var walls = [], gate = [], towers = [];
    for (var k = 0; k < 16; k++) {
      var th = k / 16 * PI * 2;
      var x = FX + R * Math.sin(th), z = FZ + R * Math.cos(th);
      var ry = PI / 2 + th;
      if (k === 0) { gate.push(I(x, z, ry, 1.105)); continue; }
      if (k === 4 || k === 8 || k === 12) { towers.push(I(x, z, th, 0.545)); continue; }
      walls.push(I(x, z, ry, 0.553));
    }
    SL.push({ url: 'vendor/scene/' + WALL + '.glb', instances: gate, pick: WALL + '_wall_thin_gate_01', cast: true, carve: { halfW: 0.215, top: 0.6 }, zone: 'D6' });
    SL.push({ url: 'vendor/scene/' + WALL + '.glb', instances: walls, pick: WALL + '_wall_thin_straight_01', cast: true, zone: 'D6' });
    SL.push({ url: 'vendor/scene/' + WALL + '.glb', instances: towers, pick: WALL + '_tower_round', cast: true, cyl: true, zone: 'D6' });
    /* 성채 주탑 「바람 지기」 — 2단 적층 */
    SL.push({ url: 'vendor/scene/' + WALL + '.glb', instances: [I(0, -96, 0.4, 0.685)], pick: WALL + '_tower_round', cast: true, cyl: true, zone: 'D6' });
    SL.push({ url: 'vendor/scene/' + WALL + '.glb', instances: [{ x: 0, z: -96, ry: 1.1, s: 0.50, y: 8.6 }], pick: WALL + '_tower_round', cast: true, noCol: true, zone: 'D6' });
    var rnd = mulberry32(6001);
    /* 중정·성벽 밖 소품 */
    addS('potted_plant_01_lod1', [I(-2.4, -70.4, 0.4, 1.2), I(2.4, -70.4, 1.3, 1.2), I(-5.2, -78.4, 1.1, 1.1), I(5.4, -75.2, 1.9, 1.15)], { zone: 'D6', noCol: true, cast: false, colInst: { cyl: true, f: 0.28, h: 0.55 } });
    addS('wooden_stool_02_lod1', [I(-8.4, -89.2, 0.4, 2.1), I(-10.2, -90.6, 1.6, 2.0), I(8.6, -89.4, 2.4, 2.1), I(10.4, -90.8, 0.9, 2.0), I(-4.2, -73.4, 1.2, 2.05), I(4.4, -73.6, 2.6, 2.05)], { zone: 'D6', noCol: true, cast: false });
    addS('wooden_crate_01', [I(-8.6, -94.4, 0.3, 1.1), I(-9.4, -95.6, 1.1, 0.95), I(-8.1, -96.2, 2.0, 0.9, 0.5), I(8.6, -94.6, 0.8, 1.05), I(9.6, -95.8, 0.2, 0.95), I(-14.4, -87.4, 1.5, 1.0), I(14.4, -87.6, 0.4, 1.0), I(-15.6, -88.4, 2.4, 0.9), I(15.8, -88.6, 1.9, 0.92), I(-7.4, -71.4, 0.7, 1.0)], { zone: 'D6', cast: false, colInst: { cyl: true, f: 0.42, h: 0.9 } });
    addS('wine_barrel_01', [I(-11.4, -87.6, 0.4, 1.0), I(11.6, -87.8, 1.2, 0.95), I(-16.4, -84.4, 2.1, 0.9), I(16.4, -84.6, 0.6, 0.92), I(6.4, -71.4, 1.4, 0.9), I(-13.6, -96.4, 2.7, 0.95)], { zone: 'D6', cast: false, colInst: { cyl: true, f: 0.5, h: 0.9 } });
    addS('street_lamp_02_lod1', [I(-2.6, -67.4, 0.3, 1.55), I(2.6, -67.4, -0.3, 1.55), I(-3.2, -79.4, 0.2, 1.55), I(3.2, -79.4, -0.2, 1.55), I(-7.4, -84.4, 0.4, 1.55), I(7.4, -84.4, -0.4, 1.55), I(-4.6, -91.4, 0.3, 1.5), I(4.6, -91.4, -0.3, 1.5)], { zone: 'D6', cast: false, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    addS('boulder_01_lod1', (function () { var o = [], g = 0; while (o.length < 10 && g < 400) { g++; var a = rnd() * PI * 2, rr = 24.6 + rnd() * 15; var x = FX + Math.cos(a) * rr, z = FZ + Math.sin(a) * rr; if (!okOuter(x, z, 0.4, 52)) continue; o.push(I(x, z, rnd() * PI * 2, 0.8 + rnd() * 0.9)); } return o; })(), { zone: 'D6', cast: false, colInst: { cyl: true, f: 0.46, h: 0.8 } });
    addS('rock_moss_set_02_lod1', [I(-16.4, -66.4, 0.4, 0.72), I(16.4, -66.4, 1.6, 0.68), I(-19.4, -97.4, 1.2, 0.72), I(19.4, -97.4, 2.9, 0.68)], { pick: 'rock_moss_set_02_rock13', zone: 'D6', cast: false, noCol: true, colInst: { cyl: true, f: 0.42, h: 0.7 } });
    addS('island_tree_01_lod1', [I(-12.4, -112.4, 0.4, 1.15), I(9.4, -113.4, 1.6, 1.1), I(-26.4, -101.4, 2.5, 1.1), I(27.4, -100.4, 0.8, 1.05), I(16.4, -109.4, 1.9, 1.2), I(-28.4, -72.4, 2.8, 1.05), I(29.4, -71.4, 0.3, 1.1)], { zone: 'D6', cast: false, colInst: { cyl: true, f: 0.07, h: 0.5 } });
    var sh = sample(12, 6002, FX, FZ, 23.4, 32, 0.6, 52);
    plant('shrub_04_lod1', sh, 1.5, 2.6, { zone: 'D6', noCol: true, noCast: true, cast: false, double: true });
    /* 성벽 안쪽 바닥 관목 틈 (중정 가장자리) */
    addS('shrub_04_lod1', [I(-15.4, -76.4, 0.4, 1.8), I(15.4, -77.4, 1.5, 1.7), I(-17.4, -95.4, 2.3, 1.9), I(17.4, -94.4, 0.8, 1.8), I(-8.4, -69.4, 1.1, 1.7), I(8.6, -69.6, 2.7, 1.75)], { zone: 'D6', noCol: true, noCast: true, cast: false, double: true });
  })();

  /* =====================================================================
     D7 · 동북 고목 숲 · 신목 성소 「쌍둥이 자카란다」
     ===================================================================== */
  (function D7() {
    var C = [76, -58];
    /* 신목 2그루 (개별 메시 · 그림자) */
    SL.push({ url: 'vendor/scene/island_tree_01_lod1.glb', instances: [I(70.5, -62.5, 0.4, 2.25), I(82.0, -53.5, 2.9, 2.05)], cast: true, trunk: 0.12, zone: 'D7' });
    addS('island_tree_01_lod1', [I(78.6, -64.6, 0.6, 1.7), I(66.4, -56.4, 1.4, 1.6), I(85.4, -63.4, 2.2, 1.75), I(70.4, -52.4, 0.9, 1.65), I(84.6, -46.4, 1.7, 1.55), I(75.4, -42.4, 2.6, 1.6), I(62.4, -63.4, 0.3, 1.8), I(88.4, -57.4, 1.2, 1.7), I(64.6, -72.4, 2.0, 1.75), I(81.4, -75.4, 0.8, 1.7), I(93.4, -66.4, 1.9, 1.6), I(91.4, -48.4, 2.7, 1.55), I(56.4, -54.4, 0.5, 1.6), I(68.4, -34.4, 1.1, 1.5), I(92.4, -79.4, 0.2, 1.65)], { zone: 'D7', cast: false, colInst: { cyl: true, f: 0.07, h: 0.5 } });
    addS('tree_small_02_lod1', [I(68.4, -47.6, 0.4, 1.35), I(74.4, -47.4, 1.5, 1.25), I(80.4, -48.4, 2.4, 1.3), I(86.4, -52.4, 0.8, 1.4), I(88.4, -60.4, 1.9, 1.3), I(78.4, -70.4, 2.9, 1.35), I(70.4, -70.6, 0.2, 1.3), I(64.4, -66.4, 1.2, 1.4), I(62.4, -58.6, 2.2, 1.25), I(66.4, -40.4, 0.7, 1.45), I(86.4, -40.4, 1.6, 1.4), I(78.4, -36.4, 2.5, 1.35), I(94.4, -56.4, 1.3, 1.3), I(58.4, -70.4, 0.9, 1.35)], { zone: 'D7', cast: false, colInst: { cyl: true, f: 0.05, h: 0.45 } });
    addS('searsia_lucida_lod1', [I(72.4, -49.4, 0.4, 1.3), I(85.4, -50.4, 2.5, 1.35), I(66.4, -60.4, 0.8, 1.3), I(74.4, -64.4, 2.8, 1.35), I(84.4, -68.4, 0.3, 1.3), I(90.4, -54.4, 2.1, 1.35), I(56.4, -62.4, 0.6, 1.3), I(88.4, -44.4, 1.8, 1.25)], { tint: 0xa6c983, zone: 'D7', cast: false, colInst: { cyl: true, f: 0.055, h: 0.75 } });
    addS('quiver_tree_01_lod1', [I(64.4, -50.4, 0.4, 1.5), I(86.4, -72.4, 1.5, 1.55), I(94.4, -60.4, 0.9, 1.6), I(58.4, -66.4, 1.8, 1.5), I(84.4, -36.4, 0.2, 1.45), I(72.4, -38.4, 1.3, 1.5)], { zone: 'D7', cast: false, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    addS('root_cluster_01_lod1', [I(72.4, -64.4, 0.4, 1.3), I(83.4, -55.4, 2.4, 1.25), I(78.4, -60.4, 2.9, 1.2), I(86.4, -58.4, 1.2, 1.15)], { zone: 'D7', cast: false, colInst: { cyl: true, f: 0.3, h: 0.6 } });
    addS('rock_moss_set_02_lod1', [I(66.4, -54.4, 0.4, 0.72), I(84.4, -50.4, 1.6, 0.7), I(72.4, -70.4, 2.4, 0.76), I(88.4, -66.4, 0.9, 0.72), I(78.4, -44.4, 1.3, 0.68), I(60.4, -58.4, 2.2, 0.72)], { pick: 'rock_moss_set_02_rock07', zone: 'D7', cast: false, noCol: true, colInst: { cyl: true, f: 0.42, h: 0.7 } });
    addS('boulder_01_lod1', [I(90.4, -70.4, 0.4, 1.2), I(70.4, -78.4, 1.6, 1.1), I(96.4, -50.4, 0.8, 1.05), I(54.4, -50.4, 1.9, 1.1), I(88.4, -38.4, 0.2, 1.15)], { zone: 'D7', cast: false, colInst: { cyl: true, f: 0.46, h: 0.8 } });
    addS('potted_plant_01_lod1', [I(72.4, -54.4, 0.4, 1.2), I(80.4, -57.4, 1.4, 1.15), I(86.4, -68.4, 2.3, 1.15), I(84.4, -44.4, 0.9, 1.1)], { zone: 'D7', noCol: true, cast: false, colInst: { cyl: true, f: 0.28, h: 0.55 } });
    SL.push({ url: 'vendor/scene/stone_fire_pit.glb', instances: [I(76, -58, 0.2, 1.08)], cast: false, zone: 'D7' });
    var sh = sample(12, 7001, C[0], C[1], 6, 31, 0.7, 53);
    plant('shrub_04_lod1', sh, 1.5, 2.6, { zone: 'D7', noCol: true, noCast: true, cast: false, double: true });
  })();

  /* =====================================================================
     D8 · 동쪽 바람 언덕 · 전망탑 & 호숫가 항구
     ===================================================================== */
  (function D8() {
    var C = [78, 40];
    addS('searsia_lucida_lod1', [I(72.4, 32.4, 0.4, 1.35), I(88.4, 40.4, 2.5, 1.35), I(72.4, 44.4, 1.9, 1.3), I(74.4, 51.4, 2.8, 1.35), I(68.4, 38.4, 0.3, 1.3), I(82.4, 56.4, 1.2, 1.25), I(88.4, 30.4, 2.1, 1.3)], { tint: 0xa6c983, zone: 'D8', cast: false, colInst: { cyl: true, f: 0.055, h: 0.75 } });
    addS('island_tree_01_lod1', [I(70.4, 52.4, 0.4, 1.15), I(80.4, 60.4, 1.6, 1.1), I(92.4, 70.4, 2.5, 1.15), I(72.4, 66.4, 0.8, 1.05), I(88.4, 78.4, 1.9, 1.1), I(98.4, 84.4, 2.8, 1.1)], { zone: 'D8', cast: false, colInst: { cyl: true, f: 0.07, h: 0.5 } });
    addS('boulder_01_lod1', [I(76.4, 64.4, 0.4, 1.0), I(84.4, 66.4, 1.6, 0.9), I(90.4, 74.4, 2.4, 1.05), I(70.4, 70.4, 0.8, 0.85), I(96.4, 46.4, 1.9, 0.95), I(68.4, 24.4, 0.2, 0.85), I(86.4, 18.4, 1.3, 0.95), I(76.4, 76.4, 2.0, 0.95)], { zone: 'D8', cast: false, colInst: { cyl: true, f: 0.46, h: 0.8 } });
    addS('rock_moss_set_02_lod1', [I(74.4, 30.4, 0.4, 0.65), I(86.4, 34.4, 1.6, 0.62), I(72.4, 40.4, 0.9, 0.64), I(78.4, 66.4, 2.2, 0.62)], { pick: 'rock_moss_set_02_rock08', zone: 'D8', cast: false, noCol: true, colInst: { cyl: true, f: 0.42, h: 0.7 } });
    addS('potted_plant_01_lod1', [I(74.8, 37.4, 0.4, 1.2), I(81.2, 37.4, 1.5, 1.2), I(78.4, 43.4, 2.2, 1.15), I(84.4, 43.4, 0.8, 1.1), I(80.4, 47.4, 1.1, 1.1)], { zone: 'D8', noCol: true, cast: false, colInst: { cyl: true, f: 0.28, h: 0.55 } });
    addS('brass_vase_01_lod1', [I(75.6, 39.6, 0.3, 1.25), I(80.4, 39.6, 1.4, 1.25)], { zone: 'D8', noCol: true, noCast: true });
    addS('painted_wooden_bench', [I(73.4, 43.4, PI / 2, 1.05), I(82.6, 36.4, -PI / 2, 1.05), I(84.4, 36.4, -PI / 2, 1.02), I(70.4, 36.4, PI / 2, 1.05)], { zone: 'D8', cast: false, colInst: { cyl: true, f: 0.5, h: 1.2 } });
    addS('street_lamp_02_lod1', [I(79.4, 26.4, 0.3, 1.55), I(80.6, 31.4, -0.3, 1.55), I(82.4, 37.4, 0.2, 1.55), I(85.4, 42.4, -0.2, 1.55), I(86.4, 50.4, 0.4, 1.55), I(84.4, 59.4, -0.4, 1.55)], { zone: 'D8', cast: false, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    addS('wicker_basket_02_lod1', [I(83.4, 46.4, 0.4, 1.45), I(81.4, 47.6, 1.6, 1.4), I(84.6, 54.4, 2.4, 1.45), I(83.4, 57.4, 0.8, 1.4), I(85.4, 62.4, 1.9, 1.45), I(80.4, 51.4, 2.8, 1.4), I(84.4, 48.4, 0.3, 1.5), I(83.4, 60.4, 1.2, 1.4)], { zone: 'D8', noCol: true, noCast: true });
    var sh = sample(12, 8001, C[0], C[1], 6, 31, 0.6, 53);
    plant('shrub_04_lod1', sh, 1.5, 2.5, { zone: 'D8', noCol: true, noCast: true, cast: false, double: true });
  })();

  /* =====================================================================
     초원 연결 띠 (코어 r 52 ~ 구역 사이 완충 초원) — 나무·바위·관목·잔디
     ===================================================================== */
  (function MEADOW() {
    var all = function (n, seed, rMin, rMax, pad) { return sample(n, seed, 0, 0, rMin, rMax, pad, 52.5, function (x, z) { return true; }); };
    /* 구역 안쪽은 각 구역 블록에서 채우므로, 초원 띠는 구역 원 밖 위주로 */
    var outsideZones = function (x, z) {
      for (var i = 2; i < DIST.length; i++) { var d = DIST[i]; if (Math.hypot(x - d.cx, z - d.cz) < d.r + 4) return false; }
      return true;
    };
    var mq = sample(14, 9001, 0, 0, 52, 78, 1.0, 52.5, outsideZones);
    plant('quiver_tree_01_lod1', mq, 1.4, 2.0, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    var ms = sample(8, 9002, 0, 0, 54, 86, 1.0, 52.5, outsideZones);
    plant('searsia_lucida_lod1', ms, 1.2, 1.6, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.055, h: 0.75 } });
    var mi = sample(6, 9003, 0, 0, 58, 104, 1.4, 52.5, outsideZones);
    plant('island_tree_01_lod1', mi, 1.1, 1.6, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.07, h: 0.5 } });
    var mb = sample(10, 9004, 0, 0, 52, 104, 0.8, 52.5, outsideZones);
    plant('boulder_01_lod1', mb, 0.7, 1.3, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.46, h: 0.8 } });
    var msh = sample(20, 9005, 0, 0, 52, 104, 0.6, 52.5, outsideZones);
    plant('shrub_04_lod1', msh, 1.5, 2.6, { zone: 'M', noCol: true, noCast: true, cast: false, double: true });
    /* 잔디 포기 (이미 번들된 grass_bermuda_01 재사용 — 추가 용량 0) */
    var gNames = ['medium_a', 'medium_b', 'medium_c', 'medium_d', 'medium_e', 'medium_f'];
    var gpts = sample(520, 9006, 0, 0, 52, 108, 0.3, 52.2, outsideZones);
    gNames.forEach(function (n, gi) {
      var arr = gpts.filter(function (p, i) { return i % gNames.length === gi; }).map(function (p) { return I(p.x, p.z, p.q * PI * 2, 4.6 + p.q2 * 2.6); });
      if (arr.length) addS('grass_bermuda_01', arr, { pick: 'grass_bermuda_01_' + n, zone: 'M', noCol: true, noCast: true, double: true, tint: 0xa8d47e });
    });
  })();

  /* =====================================================================
     P2 · 빈 초원 숲 군락 · 바위 띠 · 들꽃 클러스터 · 잔디 밀도 보강
     (구역 사이 넓게 비어 보이던 잔디밭을 고정 시드로 채운다 — 신규 GLB 0 · 전부 기존 번들 재사용)
     ===================================================================== */
  (function MEADOW_P2() {
    var rnd = mulberry32(12001);
    function R(a, b) { return a + (b - a) * rnd(); }
    function gauss() { var u = 0, v = 0; while (u < 1e-6) u = rnd(); while (v < 1e-6) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(PI * 2 * v); }
    /* 식생끼리 겹치지 않게 최소 간격 유지 */
    var reg = [];
    function spaced(x, z, minD) {
      for (var i = 0; i < reg.length; i++) { var t = reg[i]; if (Math.hypot(x - t.x, z - t.z) < minD + t.r) return false; }
      return true;
    }
    function regAdd(x, z, r) { reg.push({ x: x, z: z, r: r }); }

    var B = {
      island: [], small: [], quiver: [], searsia: [],
      bushFar: [], bush: [], rockBig: [], cliff: [],
      moss: { rock07: [], rock08: [], rock09: [], rock10: [], rock11: [], rock12: [], rock13: [] },
      gaz: { a: [], b: [], c: [], d: [] }, urs: { a: [], b: [], c: [] }, peri: { '01': [], '02': [] },
      empo: { a: [], b: [], c: [] }, weed: { a: [], b: [] }, fern: { a: [], b: [] },
      grass: {}
    };
    var G_NAMES = ['medium_a', 'medium_b', 'medium_c', 'medium_d', 'medium_e', 'medium_f'];
    G_NAMES.forEach(function (n) { B.grass[n] = []; });

    /* 구역 사이 빈 초원 숲 군락 [cx, cz, 반경, 교목 수] — 서쪽 / 동쪽 / 북서(D5↔D6) / 북동(D6↔D7) / 남서(D1↔D4) / 남동(D2↔D8) */
    var GROVES = [
      [-86, 4, 17, 17], [-71, -21, 13, 9], [-58, 20, 9, 5], [-107, -24, 13, 9], [-111, 17, 12, 8], [-108, 46, 11, 7],
      [94, 5, 15, 13], [111, -14, 13, 9], [100, 27, 12, 7], [88, -28, 11, 7], [51, 20, 9, 5],
      [-42, -72, 14, 10], [-40, -100, 12, 7], [0, -117, 9, 5],
      [40, -72, 14, 10], [44, -100, 11, 6], [38, -52, 10, 6],
      [-40, 50, 11, 7], [-99, 42, 12, 7], [-116, 0, 11, 7],
      [42, 46, 12, 8], [40, 72, 11, 7], [52, 96, 11, 6], [30, 114, 10, 6], [-30, 114, 10, 6], [118, 8, 11, 6]
    ];

    GROVES.forEach(function (g) {
      var cx = g[0], cz = g[1], rad = g[2], n = g[3];
      /* ① 교목 군락 — 참나무섬나무 · 작은잎나무 · 고목 · 시어시아 혼합 */
      var got = 0, guard = 0;
      while (got < n && guard < n * 80) {
        guard++;
        var dd = Math.min(rad * 1.22, Math.abs(gauss()) * rad * 0.46), a = rnd() * PI * 2;
        var x = cx + Math.cos(a) * dd, z = cz + Math.sin(a) * dd;
        if (!okOuter(x, z, 0.9, 52.5)) continue;
        if (!spaced(x, z, 2.6)) continue;
        var t = rnd(), kind, sc;
        if (t < 0.42) { kind = 'island'; sc = R(1.5, 2.25); }
        else if (t < 0.70) { kind = 'small'; sc = R(1.4, 2.05); }
        else if (t < 0.82) { kind = 'quiver'; sc = R(1.4, 2.0); }
        else { kind = 'searsia'; sc = R(1.35, 1.9); }
        B[kind].push(I(x, z, rnd() * PI * 2, sc));
        regAdd(x, z, kind === 'island' ? 1.7 : 1.25);
        got++;
      }
      /* ② 덤불 — 60%는 조감(LITE)에서도 보이게 */
      var nb = Math.max(3, Math.round(n * 0.95)), gb = 0, gd = 0;
      while (gb < nb && gd < nb * 70) {
        gd++;
        var bd = Math.min(rad * 1.3, Math.abs(gauss()) * rad * 0.55), ba = rnd() * PI * 2;
        var bx = cx + Math.cos(ba) * bd, bz = cz + Math.sin(ba) * bd;
        if (!okOuter(bx, bz, 0.5, 52.5)) continue;
        if (!spaced(bx, bz, 1.15)) continue;
        (rnd() < 0.56 ? B.bushFar : B.bush).push(I(bx, bz, rnd() * PI * 2, R(1.7, 2.8)));
        regAdd(bx, bz, 0.8);
        gb++;
      }
      /* ③ 바위 띠 — 군락 가장자리에 2~6개 바위 무리 */
      var nr = Math.max(2, Math.round(rad * 0.32)), gr = 0, gg = 0;
      var na = rnd() * PI * 2, nd = rad * R(0.35, 0.8);
      var ax = cx + Math.cos(na) * nd, az = cz + Math.sin(na) * nd;
      while (gr < nr && gg < nr * 80) {
        gg++;
        var rx = ax + gauss() * 1.9, rz = az + gauss() * 1.9;
        if (!okOuter(rx, rz, 0.7, 52.5)) continue;
        if (!spaced(rx, rz, 1.0)) continue;
        var rt = rnd();
        if (rt < 0.28 && rad >= 13) { B.cliff.push(I(rx, rz, rnd() * PI * 2, R(0.13, 0.2))); regAdd(rx, rz, 1.6); }
        else if (rt < 0.66) { B.rockBig.push(I(rx, rz, rnd() * PI * 2, R(0.55, 1.2))); regAdd(rx, rz, 0.95); }
        else { var mn2 = 7 + Math.floor(rnd() * 7), mk = 'rock' + (mn2 < 10 ? '0' : '') + mn2; B.moss[mk].push(I(rx, rz, rnd() * PI * 2, R(0.58, 0.82))); regAdd(rx, rz, 0.7); }
        gr++;
      }
      /* ④ 군락 둘레 잔디 포기 */
      var gn = Math.round(n * 4.0), gt = 0, gq = 0;
      while (gt < gn && gq < gn * 20) {
        gq++;
        var qa = rnd() * PI * 2, qd = Math.min(rad * 1.35, Math.sqrt(rnd()) * rad * 1.2);
        var qx = cx + Math.cos(qa) * qd, qz = cz + Math.sin(qa) * qd;
        if (!okOuter(qx, qz, 0.25, 52.5)) continue;
        B.grass[G_NAMES[Math.floor(rnd() * G_NAMES.length)]].push(I(qx, qz, rnd() * PI * 2, R(4.4, 7.0)));
        gt++;
      }
    });

    /* ⑤ 군락 사이 빈 초원에 흩어진 덤불·바위 */
    (function scatterRing() {
      var sh = sample(36, 12002, 0, 0, 55, 124, 0.5, 52.5, function (x, z) { return spaced(x, z, 1.6); });
      sh.forEach(function (p, i) { (i % 3 === 0 ? B.bush : B.bushFar).push(I(p.x, p.z, p.q * PI * 2, 1.6 + p.q2 * 1.3)); regAdd(p.x, p.z, 0.8); });
      var rk = sample(14, 12003, 0, 0, 56, 122, 0.7, 52.5, function (x, z) { return spaced(x, z, 1.2); });
      rk.forEach(function (p, i) {
        if (i % 2) B.rockBig.push(I(p.x, p.z, p.q * PI * 2, 0.6 + p.q2 * 0.5));
        else { var mn = 7 + (i % 7); B.moss['rock' + (mn < 10 ? '0' : '') + mn].push(I(p.x, p.z, p.q * PI * 2, 0.6 + p.q2 * 0.2)); }
      });
    })();

    /* 들꽃 클러스터 — 외곽 길 가장자리와 구역 둘레 (가벼운 가자니아·엠포디움 위주 + 우르시니아·위드·페리윙클 섞음) */
    function fGaz(x, z, s) { B.gaz[['a', 'b', 'c', 'd'][Math.floor(rnd() * 4)]].push(I(x, z, rnd() * PI * 2, R(1.0, 1.32) * s)); }
    function fUrs(x, z, s) { B.urs[['a', 'b', 'c'][Math.floor(rnd() * 3)]].push(I(x, z, rnd() * PI * 2, R(1.6, 2.05) * s)); }
    function fEmpo(x, z, s) { B.empo[['a', 'b', 'c'][Math.floor(rnd() * 3)]].push(I(x, z, rnd() * PI * 2, R(2.3, 2.9) * s)); }
    function fWeed(x, z, s) { B.weed[['a', 'b'][Math.floor(rnd() * 2)]].push(I(x, z, rnd() * PI * 2, R(2.4, 3.0) * s)); }
    function fPeri(x, z, s) { B.peri[['01', '02'][Math.floor(rnd() * 2)]].push(I(x, z, rnd() * PI * 2, R(1.3, 1.65) * s)); }
    var FSPECIES = [fGaz, fEmpo, fGaz, fEmpo, fUrs, fWeed, fPeri];
    function flowerCluster(cx, cz, cr, n, dom) {
      for (var i = 0; i < n; i++) {
        var a = rnd() * PI * 2, d = Math.sqrt(rnd()) * cr;
        var x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (!okOuter(x, z, 0.3, 52.4)) continue;
        var sp = (rnd() < 0.55) ? dom : Math.floor(rnd() * FSPECIES.length);
        FSPECIES[sp](x, z, 0.85 + rnd() * 0.3);
      }
    }
    NEW_PATHS.forEach(function (p) {
      var pts = p.pts, cN = Math.max(1, Math.round(pts.length / 2));
      for (var k = 0; k < cN; k++) {
        var si = Math.floor(rnd() * (pts.length - 1));
        var ax = pts[si][0], az = pts[si][1], bx = pts[si + 1][0], bz = pts[si + 1][1];
        var tt = 0.2 + rnd() * 0.6, mx = ax + (bx - ax) * tt, mz = az + (bz - az) * tt;
        var L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L;
        var sd = rnd() < 0.5 ? -1 : 1, off = p.width * 0.5 + 1.8 + rnd() * 2.6;
        var cxx = mx + nx * off * sd, czz = mz + nz * off * sd;
        var rr = Math.hypot(cxx, czz);
        if (rr < 53 || rr > 127) continue;
        if (Math.hypot(cxx - LAKE.x, czz - LAKE.z) < 20.5) continue;
        if (!okOuter(cxx, czz, 1.0, 52.4)) continue;
        flowerCluster(cxx, czz, 2.4 + rnd() * 1.3, 9 + Math.floor(rnd() * 6), Math.floor(rnd() * FSPECIES.length));
      }
    });
    var ZC = [[-96, 6], [-64, 8], [-58, -30], [-104, -40], [86, 14], [104, 44], [58, 34], [52, -18], [-34, -64], [34, -64], [26, -108], [-24, -108], [-36, 68], [30, 62], [66, 108], [96, 84], [-90, 88], [-112, 66]];
    ZC.forEach(function (c) {
      var rr = Math.hypot(c[0], c[1]);
      if (rr < 53 || rr > 127) return;
      if (Math.hypot(c[0] - LAKE.x, c[1] - LAKE.z) < 20.5) return;
      if (!okOuter(c[0], c[1], 1.0, 52.4)) return;
      flowerCluster(c[0], c[1], 2.8 + rnd() * 1.3, 10 + Math.floor(rnd() * 6), Math.floor(rnd() * FSPECIES.length));
    });

    /* ⑦ 군락 둘레 양치식물 */
    [['a', -86, 4], ['b', -42, -72], ['a', 40, -72], ['b', 94, 5], ['a', 42, 46], ['b', -40, 50], ['a', -40, -100], ['b', 40, 72]].forEach(function (f) {
      var got = 0, g = 0;
      while (got < 5 && g < 60) {
        g++;
        var a = rnd() * PI * 2, d = 2.5 + rnd() * 7.5;
        var x = f[1] + Math.cos(a) * d, z = f[2] + Math.sin(a) * d;
        if (!okOuter(x, z, 0.4, 52.4)) continue;
        B.fern[f[0]].push(I(x, z, rnd() * PI * 2, R(0.95, 1.4)));
        got++;
      }
    });

    /* ==== scatter 등록 (에셋별 InstancedMesh 1개 — 추가 용량 0) ==== */
    function put(url, arr, extra) { if (arr && arr.length) addS(url, arr, extra); }
    put('island_tree_01_lod1', B.island, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.07, h: 0.5 } });
    put('tree_small_02_lod1', B.small, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.05, h: 0.45 } });
    put('quiver_tree_01_lod1', B.quiver, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.16, h: 0.55 } });
    put('searsia_lucida_lod1', B.searsia, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.055, h: 0.75 } });
    put('shrub_04_lod1', B.bushFar, { zone: 'M', noCol: true, noCast: true, cast: false, double: true, showFar: true });
    put('shrub_04_lod1', B.bush, { zone: 'M', noCol: true, noCast: true, cast: false, double: true });
    put('boulder_01_lod1', B.rockBig, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.46, h: 0.8 } });
    put('coastal_cliff_04_lod1', B.cliff, { zone: 'M', cast: false, colInst: { cyl: true, f: 0.5, h: 0.9 } });
    Object.keys(B.moss).forEach(function (n) { put('rock_moss_set_02_lod1', B.moss[n], { pick: 'rock_moss_set_02_' + n, zone: 'M', cast: false, noCol: true, colInst: { cyl: true, f: 0.42, h: 0.7 } }); });
    ['a', 'b', 'c', 'd'].forEach(function (k) { put('flower_gazania', B.gaz[k], { pick: 'flower_gazania_' + k + '_LOD0', zone: 'M', noCol: true, noCast: true, cast: false, double: true, liteSkip: true }); });
    ['a', 'b', 'c'].forEach(function (k) { put('flower_ursinia', B.urs[k], { pick: 'flower_ursinia_' + k + '_LOD0', zone: 'M', noCol: true, noCast: true, cast: false, double: true, liteSkip: true }); });
    ['a', 'b', 'c'].forEach(function (k) { put('flower_empodium', B.empo[k], { pick: 'flower_empodium_' + k + '_LOD0', zone: 'M', noCol: true, noCast: true, cast: false, double: true, liteSkip: true }); });
    ['a', 'b'].forEach(function (k) { put('weed_plant_02', B.weed[k], { pick: 'weed_plant_02_' + k + '_LOD0', zone: 'M', noCol: true, noCast: true, cast: false, double: true, liteSkip: true }); });
    ['01', '02'].forEach(function (k) { put('periwinkle_plant', B.peri[k], { pick: 'periwinkle_plant_' + k + '_LOD0', zone: 'M', noCol: true, noCast: true, cast: false, double: true, liteSkip: true }); });
    ['a', 'b'].forEach(function (k) { put('fern_02', B.fern[k], { pick: 'fern_02_' + k, zone: 'M', noCol: true, noCast: true, cast: false, double: true, liteSkip: true }); });
    G_NAMES.forEach(function (n) { put('grass_bermuda_01', B.grass[n], { pick: 'grass_bermuda_01_' + n, zone: 'M', noCol: true, noCast: true, double: true, tint: 0xa8d47e }); });
  })();

  /* 안내 팁 한 줄 추가 */
  if (V.copy && V.copy.loading && V.copy.loading.tips) V.copy.loading.tips.push('[초원 너머 여덟 구역 — 시장 거리 · 가로수 대로 · 풍차 농장 · 고대 폐허 · 바람의 성채 · 신목 숲 · 호수 전망탑까지 이어집니다.]');
})();
