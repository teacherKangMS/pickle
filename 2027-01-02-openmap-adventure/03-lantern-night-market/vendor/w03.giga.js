/* =====================================================================
   w03.giga.js — GIGA-03 야간 등불 축제 거리 대확장 (반경 130 m · 8구역 · 4K 밤하늘)
   night.engine.js 보다 먼저 로드되어 window.WORLD_CONFIG 에 C.giga 데이터와
   월드 확장 파라미터(경계·안개·카메라·하늘·지면)를 추가한다.
   - 기존 Round 3 / 5 / 6 데이터(C.scatter·C.records·C.portals·C.editor)는 그대로 보존하고
     신규 구역 구조물·인스턴스·포털·조명 데이터만 덧붙인다.
   - 모든 무작위 배치는 mulberry32 고정 시드 — 새로고침·재방문에도 동일.
   ===================================================================== */
(function () {
  'use strict';
  var C = window.WORLD_CONFIG, PI = Math.PI, TAU = PI * 2;
  var cos = Math.cos, sin = Math.sin, sqrt = Math.sqrt, abs = Math.abs, atan2 = Math.atan2;
  var hypot = function (x, z) { return Math.sqrt(x * x + z * z); };

  /* =====================================================================
     1) 월드 확장 파라미터 (반경 130 m · 지름 260 m)
     ===================================================================== */
  C.far = 980;
  C.fog = { color: 0x080d1e, density: 0.0052, overviewMul: 0.42 };
  C.ground.size = [344, 344];
  C.ground.center = [0, 10];
  C.ground.tile = 4.06; /* 기존 150 m / repeat 37 과 같은 텍셀 밀도 유지 (월드 좌표 UV) */
  C.bounds = { xMin: -104, xMax: 104, zMin: -112, zMax: 134 };
  C.camera.maxDist = 285;
  C.camera.overview = { from: 26, toFrac: 0.94, phi: 0.70, cx: 0, cz: 10, focusY: 0.8, portraitScale: 1.80 };
  /* 4K 밤하늘 전용 스카이 돔 (4096×2048 · 대비 ×6.29) — PMREM IBL 은 기존 1K HDR 유지 */
  C.sky.bgUrl = 'vendor/sky/sky_night_4k.jpg';
  C.sky.backgroundIntensity = 1.0;
  C.sky.backgroundContrast = 1.0;
  C.sky.domeShift = 0.348;          /* 4K 원본의 달(u 0.598)을 기존 1K 등급과 같은 북쪽(u 0.25)으로 회전 */
  /* 심야 인디고 베이스 + 저주파 헤이즈 제거 후 별 디테일 부스트(4K) — 눈발처럼 뭉치지 않도록 임계값(0.105)·부스트(4.6)를 은은하게 조정 */
  C.sky.domeNight = { gain: [0.024, 0.032, 0.062], gamma: 1.0, high: 4.6, thr: 0.105, haze: 0.94, horizonMul: 0.85 };
  C.ground.wet = { pow: 1.85, mul: 0.92, puddle: 0.85, scale: 0.085 };
  /* 원경 지면 방사형 페이드 — 사각 지면 가장자리(r 172 m)가 밤하늘 지평선과 매끈하게 녹아들도록 */
  C.ground.fade = { cx: 0, cz: 10, inner: 116, outer: 174 };

  /* =====================================================================
     2) 8개 구역 (교육 학습·복습 스테이션으로 확장할 수 있는 구역 단위 구조)
     ===================================================================== */
  var districts = [
    { id: 'F1', name: '[성문 안 축제 광장]', cx: 0, cz: -4, r: 40, unit: '핵심 · 축제 화덕과 등불 아치' },
    { id: 'F2', name: '[남문 대로 · 상가 거리]', cx: 0, cz: 47, r: 26, unit: '대로 · 달의 시계탑과 상가 12채' },
    { id: 'F3', name: '[서쪽 달빛 정원 · 테라스 광장]', cx: -70, cz: -8, r: 26, unit: '정원 · 거울 연못과 은빛 테라스' },
    { id: 'F4', name: '[동쪽 회랑 수도원 · 종루 거리]', cx: 68, cz: -12, r: 24, unit: '수도원 · 자정의 종과 12각 회랑' },
    { id: 'F5', name: '[북쪽 수도교 · 운하 다리 거리]', cx: 0, cz: -78, r: 28, unit: '운하 · 달빛 수문과 석교 3기' },
    { id: 'F6', name: '[남동 만등 천장 광장]', cx: 72, cz: 62, r: 26, unit: '시장 · 만등(萬燈) 천장과 노점 링' },
    { id: 'F7', name: '[남서 축제 화덕 극장]', cx: -72, cz: 60, r: 26, unit: '극장 · 불의 원 야외 원형극장' },
    { id: 'F8', name: '[남쪽 별빛 전망대 · 별의 종루]', cx: 0, cz: 106, r: 22, unit: '전망대 · 별의 종루와 외성문' }
  ];
  C.giga = {
    radius: 130,
    districts: districts,
    tex: {
      oldwall: 'old_stone_wall_02', mosswall: 'mossy_stone_wall', clayroof: 'clay_roof_tiles_02',
      planks: 'wood_planks', cobble1: 'cobblestone_floor_01', cobble8: 'cobblestone_floor_08',
      thatch: 'thatch_roof_angled', plaster: 'plastered_stone_wall', marble: 'marble_tiles'
    },
    matOpts: {
      oldwall: { tile: 2.4, tint: 0xd8d2c8, nScale: 1.05, env: 0.62, rMin: 0.55, rMax: 0.95 },
      mosswall: { tile: 2.2, tint: 0xcbd4bc, nScale: 1.05, env: 0.55, rMin: 0.58, rMax: 0.96 },
      clayroof: { tile: 2.0, tint: 0xcbb2a4, nScale: 1.05, env: 0.70, rMin: 0.52, rMax: 0.92 },
      planks: { tile: 1.25, tint: 0xcdb497, nScale: 0.9, env: 0.48, rMin: 0.55, rMax: 0.92 },
      cobble1: { tile: 2.0, tint: 0xd9dfec, nScale: 1.1, env: 0.72, rMin: 0.30, rMax: 0.92 },
      cobble8: { tile: 2.0, tint: 0xd0d4dd, nScale: 1.1, env: 0.72, rMin: 0.30, rMax: 0.92 },
      thatch: { tile: 1.6, tint: 0xc9b58e, nScale: 1.0, env: 0.42, rMin: 0.60, rMax: 0.96 },
      plaster: { tile: 2.0, tint: 0xd9d2c6, nScale: 0.9, env: 0.55, rMin: 0.55, rMax: 0.95 },
      marble: { tile: 2.2, tint: 0xe4e8f6, nScale: 0.8, env: 0.86, rMin: 0.24, rMax: 0.70 }
    },
    /* 지면 PBR 도로 리본 (105↔ width, tex 키) */
    roads: [
      { id: 'R-S', w: 7.0, tex: 'cobble1', pts: [[0, 21.6], [0, 30], [0, 50], [0, 72], [0, 90], [0, 100], [0, 112]] },
      { id: 'R-W', w: 3.6, tex: 'cobble8', pts: [[-32.6, -10.8], [-36.5, -10.0], [-40, -9.0], [-44, -8.0], [-49.4, -6.6], [-54.0, -4.8], [-57.2, -3.6], [-61.8, -2.5]] },
      { id: 'R-E', w: 3.6, tex: 'cobble8', pts: [[27.4, -11.6], [31, -11.5], [36, -10.9], [44, -10.0], [50, -10.4], [54, -12.4], [58, -11.6], [62.5, -10.5]] },
      { id: 'R-N', w: 2.2, tex: 'cobble1', pts: [[17.8, -30.5], [12, -34.5], [6.5, -39.5], [4.7, -45], [4.7, -56], [4.7, -70], [4.7, -84], [4.7, -104]] },
      { id: 'R-NW', w: 2.0, tex: 'cobble1', pts: [[-4.7, -47], [-4.7, -56], [-4.7, -70], [-4.7, -84], [-4.7, -104]] },
      { id: 'R-N0', w: 3.4, tex: 'cobble1', pts: [[0, -31.4], [0, -35], [0, -41], [3.4, -45.5]] },
      { id: 'R-SE', w: 4.0, tex: 'cobble1', pts: [[0, 72], [14, 74], [30, 72], [46, 68], [52, 65], [56.5, 63.2], [60.2, 62.2]] },
      { id: 'R-SW', w: 4.0, tex: 'cobble1', pts: [[0, 72], [-14, 74], [-30, 72], [-46, 66], [-52, 62.8], [-56.6, 56.4]] }
    ]
  };
  var G = C.giga;

  /* =====================================================================
     3) 배치 계산 도우미 — 고정 시드 + 통행로/예약구역 자동 제외
     ===================================================================== */
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function distSeg(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
    var t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2)) : 0;
    var dx = px - (ax + vx * t), dz = pz - (az + vz * t);
    return sqrt(dx * dx + dz * dz);
  }
  var keeps = [], keepRects = [], keepRings = [];
  function keep(x, z, r) { keeps.push({ x: x, z: z, r: r }); }
  function keepRect(x0, x1, z0, z1) { keepRects.push({ x0: x0, x1: x1, z0: z0, z1: z1 }); }
  function keepRing(cx, cz, r, half) { keepRings.push({ cx: cx, cz: cz, r: r, half: half }); }

  function isClear(x, z, m) {
    m = m === undefined ? 0.4 : m;
    if (x < -101 || x > 101 || z < -109 || z > 131) return false;
    if (abs(x) < 4.7 && z > -112 && z < -42.6) return false; /* 운하 */
    var i, r, rd, s;
    for (i = 0; i < G.roads.length; i++) {
      rd = G.roads[i]; var half = rd.w / 2 + m + 0.25;
      for (s = 0; s < rd.pts.length - 1; s++) {
        if (distSeg(x, z, rd.pts[s][0], rd.pts[s][1], rd.pts[s + 1][0], rd.pts[s + 1][1]) < half) return false;
      }
    }
    for (i = 0; i < keeps.length; i++) { var k = keeps[i]; var dx = x - k.x, dz = z - k.z; if (dx * dx + dz * dz < (k.r + m) * (k.r + m)) return false; }
    for (i = 0; i < keepRects.length; i++) { var q = keepRects[i]; if (x > q.x0 - m && x < q.x1 + m && z > q.z0 - m && z < q.z1 + m) return false; }
    for (i = 0; i < keepRings.length; i++) { var kr = keepRings[i]; var d = hypot(x - kr.cx, z - kr.cz); if (abs(d - kr.r) < kr.half + m) return false; }
    return true;
  }

  var L = {}; /* asset → [{x,z,s,ry,...}] */
  function put(asset, x, z, s, ry, extra) {
    (L[asset] = L[asset] || []).push(Object.assign({ x: x, z: z, s: s === undefined ? 1 : s, ry: ry || 0 }, extra || {}));
  }
  function ring(asset, cx, cz, r0, r1, n, s0, s1, seed, opt) {
    opt = opt || {};
    var rnd = mulberry32(seed), placed = 0, tries = 0, m = opt.margin === undefined ? 0.4 : opt.margin, minD = opt.minD || 0;
    var list = L[asset] || (L[asset] = []);
    while (placed < n && tries < n * 16) {
      tries++;
      var a = rnd() * TAU, rr = sqrt(r0 * r0 + rnd() * (r1 * r1 - r0 * r0));
      var x = cx + cos(a) * rr, z = cz + sin(a) * rr;
      if (!isClear(x, z, m)) continue;
      if (minD > 0) {
        var ok = true;
        for (var j = Math.max(0, list.length - 400); j < list.length; j++) { var p = list[j]; if (hypot(p.x - x, p.z - z) < minD) { ok = false; break; } }
        if (!ok) continue;
      }
      var s = s0 + rnd() * (s1 - s0);
      put(asset, x, z, s, rnd() * TAU, opt.extra);
      placed++;
    }
    return placed;
  }
  function alongRoad(rd, step) {
    var out = [];
    for (var s = 0; s < rd.pts.length - 1; s++) {
      var a = rd.pts[s], b = rd.pts[s + 1], len = hypot(b[0] - a[0], b[1] - a[1]);
      var n = Math.max(1, Math.round(len / step));
      for (var i = 0; i < n; i++) { var t = i / n; out.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, ang: atan2(b[1] - a[1], b[0] - a[0]) }); }
    }
    return out;
  }

  /* =====================================================================
     4) 구역별 신규 구조물 좌표 (엔진 GB 빌더가 시공)
     ===================================================================== */
  /* ---- F2 · 남문 대로 상가 거리 ---- */
  G.f2 = {
    shops: [
      { x: -10.5, z: 27, side: 1 }, { x: -10.5, z: 35, side: 1 }, { x: -10.5, z: 43, side: 1 },
      { x: -10.5, z: 51, side: 1 }, { x: -10.5, z: 59, side: 1 }, { x: -10.5, z: 67, side: 1 },
      { x: 10.5, z: 31.0, side: -1 }, { x: 10.5, z: 38.5, side: -1 }, { x: 10.5, z: 46.0, side: -1 },
      { x: 10.5, z: 53.5, side: -1 }, { x: 10.5, z: 61.0, side: -1 }, { x: 10.5, z: 67.8, side: -1 }
    ],
    shopDepth: 6.2, shopWidth: 5.4, shopH: 5.0,
    clock: { x: 15.6, z: 25.0, h: 16.2 },
    tables: [
      { x: -5.8, z: 31, ry: PI / 2 }, { x: -5.8, z: 47, ry: PI / 2 }, { x: -5.8, z: 63, ry: PI / 2 },
      { x: 5.8, z: 33.5, ry: -PI / 2 }, { x: 5.8, z: 49.5, ry: -PI / 2 }, { x: 5.8, z: 65.5, ry: -PI / 2 }
    ],
    strings: [30, 42, 54, 66], stringEdge: 5.30, stringSag: 0.62, stringHalf: 7.42, /* 등줄 +0.75 m 상향(시야 중앙 가림 방지) */
    chest: { x: 15.4, z: 53.5, ry: -0.9 },
    portal: { id: 'P-F2', x: 5.6, z: 70.8, rotY: -PI / 2, accent: 0xffd08a }
  };
  G.f2.shops.forEach(function (s) { keepRect(s.x - 3.5, s.x + 3.5, s.z - 3.0, s.z + 3.0); });
  keep(G.f2.clock.x, G.f2.clock.z, 3.3);
  G.f2.tables.forEach(function (t) { keep(t.x, t.z, 2.4); });
  keep(G.f2.chest.x, G.f2.chest.z, 1.7);
  keep(G.f2.portal.x, G.f2.portal.z, 4.3);
  keepRect(3.8, 24.0, 24.4, 28.2); /* 남문 밖 동편 우회 통로 (남문 탑 ↔ 첫 상가) */

  /* ---- F3 · 서쪽 달빛 정원 · 테라스 광장 ---- */
  G.f3 = {
    garden: { cx: -70, cz: -8, wallR: 20, gateAng: 3.9 * PI / 180, gateHalf: 13 * PI / 180 },
    terrace: { x: -62, z: -2.5, r: 7.6, colR: 6.9, colH: 3.36 },
    pond: { x: -76.5, z: -13, r: 6.8, rimR: 7.6 },
    tableN: 8, tableR: 4.55,
    chest: { x: -84.4, z: -16.2, ry: 0.4 },
    portal: { id: 'P-F3', x: -47.2, z: -2.6, rotY: PI, accent: 0xbfd4ff }
  };
  keep(G.f3.terrace.x, G.f3.terrace.z, 8.7);
  keep(G.f3.pond.x, G.f3.pond.z, 11.0);
  keepRing(G.f3.garden.cx, G.f3.garden.cz, G.f3.garden.wallR, 1.35);
  keep(G.f3.chest.x, G.f3.chest.z, 1.7);
  keep(G.f3.portal.x, G.f3.portal.z, 4.3);

  /* ---- F4 · 동쪽 회랑 수도원 · 종루 거리 ---- */
  G.f4 = {
    wall: { x0: 52, x1: 84, z0: -28, z1: 4, h: 5.0, pan: 4.0 },
    wallGapsW: [-14, -10], /* 서쪽 벽 입구 (z -16..-8) */
    cloister: { x: 62.5, z: -10.5, r: 8.8, n: 12, skip: [15, 195] },
    tower: { x: 74.6, z: -19.4 },
    chest: { x: 77.8, z: -4.6, ry: 2.6 },
    portal: { id: 'P-F4', x: 49.6, z: -15.2, rotY: 0, accent: 0xffe0a8 }
  };
  keepRect(50.6, 53.4, -29.4, 5.4); /* 서쪽 벽 라인 — 입구 통행로는 별도 도로 제외로 확보 */
  keepRect(82.6, 85.4, -29.4, 5.4);
  keepRect(51.0, 85.0, -29.4, -26.6);
  keepRect(51.0, 85.0, 2.6, 5.4);
  keepRect(51.2, 84.8, -28.8, 4.8); /* 수도원 중정 내부는 산개 배치 금지(회랑 안뜰 소품만 별도) */
  keep(G.f4.cloister.x, G.f4.cloister.z, 6.5); /* 12각 회랑 안쪽(중앙 조각상 주변)은 별도 배치 */
  keepRing(G.f4.cloister.x, G.f4.cloister.z, G.f4.cloister.r, 2.0);
  keep(G.f4.tower.x, G.f4.tower.z, 4.2);
  keep(G.f4.chest.x, G.f4.chest.z, 1.7);
  keep(G.f4.portal.x, G.f4.portal.z, 4.3);

  /* ---- F5 · 북쪽 수도교 · 운하 다리 거리 ---- */
  G.f5 = {
    canal: { x0: -3, x1: 3, z0: -110, z1: -44, waterY: -1.15 },
    bridges: [-56, -74, -92],
    sluice: { z: -84 },
    stalls: [
      { x: -6.9, z: -50, side: 1 }, { x: -6.9, z: -58, side: 1 }, { x: -6.9, z: -66, side: 1 },
      { x: -6.9, z: -78, side: 1 }, { x: -6.9, z: -86, side: 1 }, { x: -6.9, z: -96, side: 1 },
      { x: 6.9, z: -48, side: -1 }, { x: 6.9, z: -62, side: -1 }, { x: 6.9, z: -70, side: -1 },
      { x: 6.9, z: -82, side: -1 }, { x: 6.9, z: -90, side: -1 }, { x: 6.9, z: -100, side: -1 }
    ],
    aqueduct: [-50, -57.6, -65.2, -72.8, -80.4],
    chest: { x: -8.6, z: -88.4, ry: 1.0 },
    portal: { id: 'P-F5', x: 16.4, z: -60.4, rotY: -PI / 2, accent: 0x9fe8ff }
  };
  G.f5.stalls.forEach(function (s) { keep(s.x, s.z, 2.35); });
  G.f5.bridges.forEach(function (z) { keep(4.7, z, 2.6); keep(-4.7, z, 2.6); });
  keepRect(-4.2, 4.2, G.f5.sluice.z - 1.4, G.f5.sluice.z + 1.4);
  keep(G.f5.chest.x, G.f5.chest.z, 1.9);
  keep(G.f5.portal.x, G.f5.portal.z, 4.3);

  /* ---- F6 · 남동 만등 천장 광장 ---- */
  (function () {
    var st = []; var skip = [171, 189, 261, 279, 63, 81];
    for (var k = 0; k < 20; k++) { var a = 9 + k * 18; if (skip.indexOf(a) >= 0) continue; st.push(a * PI / 180); }
    G.f6 = {
      plaza: { x: 72, z: 62, r: 14 },
      ring: { cx: 72, cz: 62, r: 12.5, n: 14 },
      stallAng: st, stallW: 3.2, stallD: 1.9, stallH: 2.6,
      posts: [0, 45, 90, 135, 180, 225, 270, 315].map(function (d) { return { a: d * PI / 180, r: 13.6, h: 6.5 }; }),
      stage: { x: 72, z: 48.6, w: 7.0, d: 3.8, h: 0.75 },
      fire: { x: 72, z: 62 },
      chest: { x: 76.8, z: 70.4, ry: -0.5 },
      portal: { id: 'P-F6', x: 54.4, z: 54.2, rotY: 1.15, accent: 0xffc27a }
    };
    st.forEach(function (a) { keep(72 + cos(a) * 12.5, 62 + sin(a) * 12.5, 2.15); });
    keep(72, 62, 3.2);
    keepRect(67.9, 76.1, 46.2, 51.2);
    keep(60.2, 62.0, 4.6); keep(76.0, 74.4, 4.6); /* 서쪽 입구 · 남동 출구 */
    keep(G.f6.chest.x, G.f6.chest.z, 1.8);
    keep(G.f6.portal.x, G.f6.portal.z, 4.3);
  })();

  /* ---- F7 · 남서 축제 화덕 극장 ---- */
  (function () {
    var posts = [30, 62, 96, 130, 164, 214, 246, 300];
    G.f7 = {
      cx: -72, cz: 60, tiers: [8, 10, 12, 14], tierH: 0.42, openAng: -15 * PI / 180, openHalf: 24 * PI / 180,
      stage: { x: -72, z: 54.9, w: 8.0, d: 3.4, h: 0.7 },
      fire: { x: -72, z: 60, s: 1.6 },
      posts: posts.map(function (d) { return { a: d * PI / 180, r: 16.9 } }),
      chest: { x: -84.4, z: 73.2, ry: 2.4 },
      portal: { id: 'P-F7', x: -54.6, z: 52.4, rotY: -1.16, accent: 0xffb0a0 }
    };
    keep(-72, 60, 20.2);
    G.f7.posts.forEach(function (p) { keep(-72 + cos(p.a) * p.r, 60 + sin(p.a) * p.r, 1.0); });
    keep(G.f7.chest.x, G.f7.chest.z, 1.9);
    keep(G.f7.portal.x, G.f7.portal.z, 4.3);
  })();

  /* ---- F8 · 남쪽 별빛 전망대 · 별의 종루 ---- */
  G.f8 = {
    wall: { z: 96, halfW: 16, openHalf: 2.4, h: 7.0 },
    plaza: { x: 0, z: 108, r: 11 },
    tower: { x: 0, z: 112, rBase: 4.2, h: 24 },
    r: 12.2,
    posts: [0, 45, 90, 135, 180, 225, 315].map(function (d) { return { a: d * PI / 180, r: 12.2 }; }),
    chest: { x: 5.4, z: 115.2, ry: 0.9 },
    portal: { id: 'P-F8', x: 8.4, z: 90.4, rotY: -PI / 2, accent: 0xbfd4ff }
  };
  keepRect(-17.2, 17.2, 94.4, 97.6);
  keep(G.f8.tower.x, G.f8.tower.z, 5.4);
  keep(G.f8.plaza.x, G.f8.plaza.z, 12.6);
  G.f8.posts.forEach(function (p) { keep(cos(p.a) * p.r, 108 + sin(p.a) * p.r, 1.1); });
  keep(G.f8.chest.x, G.f8.chest.z, 1.9);
  keep(G.f8.portal.x, G.f8.portal.z, 4.3);

  /* =====================================================================
     5) 인스턴스 자산 정보 & 생성
     ===================================================================== */
  /* col: 충돌체(원/박스), h: 높이(m, 원본 기준) — 스케일 곱해서 등록 */
  G.assetInfo = {
    shrub_04: { url: 'vendor/models/inst/shrub_04.glb' },
    potted_plant_01: { url: 'vendor/models/inst/potted_plant_01.glb', col: { r: 0.30, h: 1.30 } },
    island_tree_02: { url: 'vendor/models/inst/island_tree_02.glb', col: { r: 0.40, h: 4.2 } },
    boulder_01: { url: 'vendor/models/inst/boulder_01.glb', col: { r: 0.66, h: 1.0 } },
    rock_moss_set_02: { url: 'vendor/models/inst/rock_moss_set_02.glb', col: { r: 0.78, h: 1.0 } },
    ceramic_vase_02: { url: 'vendor/models/inst/ceramic_vase_02.glb', col: { r: 0.13, h: 0.33 } },
    brass_vase_01: { url: 'vendor/models/inst/brass_vase_01.glb', col: { r: 0.13, h: 0.72 } },
    wicker_basket_02: { url: 'vendor/models/inst/wicker_basket_02.glb', col: { r: 0.14, h: 0.22 } },
    painted_wooden_chair_01: { url: 'vendor/models/inst/painted_wooden_chair_01.glb', col: { r: 0.18, h: 0.95 } },
    painted_wooden_table: { url: 'vendor/models/inst/painted_wooden_table.glb', col: { hx: 0.80, hz: 0.28, h: 0.96 } },
    tea_set_01: { url: 'vendor/models/inst/tea_set_01.glb', noBase: true },
    wooden_candlestick: { url: 'vendor/models/inst/wooden_candlestick.glb', noBase: true },
    street_lamp_02: { url: 'vendor/models/inst/street_lamp_02.glb', col: { r: 0.11, h: 2.4 } },
    chinese_chandelier: { url: 'vendor/models/inst/chinese_chandelier.glb', hang: true },
    wooden_lantern_01: { url: 'vendor/scene/wooden_lantern_01.glb', emissive: 0xff8a32, emissiveIntensity: 1.22, hang: true },
    brass_diya_lantern: { url: 'vendor/scene/brass_diya_lantern.glb', emissive: 0xffe2b8, hang: true }
  };

  /* ---------- F1 코어 외곽 보강 (기존 동선·감사 경로 밖) ---------- */
  [[-33.4, 14], [-34.0, 7.5], [-32.6, 19.4], [-27.5, 21.4], [-21.5, 21.6], [-17.0, 21.4], [17.2, 21.5], [22.0, 21.4], [27.5, 21.2], [32.4, 18.6], [33.8, 12.5], [33.2, 5.5], [34.0, -1.5], [-34.0, -1.5], [30.5, 23.4], [-30.5, 23.4]].forEach(function (p, i) {
    put('shrub_04', p[0], p[1], 1.7 + (i % 4) * 0.18, i * 1.3);
  });

  /* ---------- F2 · 남문 대로 상가 거리 ---------- */
  ring('shrub_04', 0, 47, 16.4, 25.0, 52, 1.6, 2.5, 2101, { margin: 0.35 });
  ring('island_tree_02', 0, 47, 17.5, 25.5, 6, 1.1, 1.4, 2102, { margin: 1.0, minD: 4.5 });
  ring('boulder_01', 0, 47, 17.0, 25.5, 6, 0.7, 1.4, 2103, { margin: 0.9 });
  ring('rock_moss_set_02', 0, 47, 17.0, 25.5, 8, 0.5, 0.9, 2104, { margin: 0.8 });
  ring('potted_plant_01', 0, 47, 16.0, 19.5, 10, 1.0, 1.25, 2105, { margin: 0.9 });
  ring('ceramic_vase_02', 0, 47, 15.8, 20.0, 8, 1.5, 1.9, 2106, { margin: 0.8 });
  ring('brass_vase_01', 0, 47, 15.8, 20.0, 4, 1.3, 1.5, 2107, { margin: 0.8 });
  ring('wicker_basket_02', 0, 47, 15.6, 18.0, 16, 1.3, 1.7, 2108, { margin: 0.7 });
  ring('street_lamp_02', 0, 47, 15.4, 17.0, 8, 0.95, 1.05, 2109, { margin: 0.8 });
  /* 테라스 6곳: 탁자·의자 4·다기·촛대·놋등잔 */
  G.f2.tables.forEach(function (t, ti) {
    var yaw = t.ry;
    put('painted_wooden_table', t.x, t.z, 1.0, yaw);
    [[-0.62, -0.86], [0.62, -0.86], [-0.62, 0.86], [0.62, 0.86]].forEach(function (o) {
      var c = cos(yaw), s = sin(yaw);
      var wx = t.x + o[0] * c + o[1] * s, wz = t.z - o[0] * s + o[1] * c;
      put('painted_wooden_chair_01', wx, wz, 1.0, yaw + (o[1] > 0 ? PI : 0));
    });
    var lc = [[-0.85, 0.18], [0.85, -0.18]];
    lc.forEach(function (o) {
      var cx2 = t.x + o[0] * Math.cos(yaw) + o[1] * Math.sin(yaw), cz2 = t.z - o[0] * Math.sin(yaw) + o[1] * Math.cos(yaw);
      put('tea_set_01', t.x, t.z, 1.0, yaw, { y: 0.965 });
      put('wooden_candlestick', cx2, cz2, 1.15, 0, { y: 0.965 });
    });
    put('brass_diya_lantern', t.x - 0.5 * Math.cos(yaw), t.z + 0.5 * Math.sin(yaw), 2.0, 0, { y: 2.02, hang: true });
    put('brass_diya_lantern', t.x + 0.5 * Math.cos(yaw), t.z - 0.5 * Math.sin(yaw), 2.0, 0, { y: 2.02, hang: true });
  });
  /* 상가 처마 나무 등롱 20·대로 등줄 종이 등롱 52·중앙 샹들리에 4 */
  G.f2.shops.forEach(function (s, i) {
    var fx = s.x + s.side * 3.1, ex = s.x + s.side * 4.55;
    put('wooden_lantern_01', ex, s.z - 1.75, 1.55, 0, { y: 2.86 });
    if (i % 2 === 0) put('wooden_lantern_01', ex, s.z + 1.75, 1.55, 0, { y: 2.86 });
  });
  G.f2.strings.forEach(function (z, si) {
    for (var k = -7; k <= 7; k++) {
      var x = k * 0.62; if (abs(x) > 4.3) continue;
      var y = G.f2.stringEdge - G.f2.stringSag * (1 - Math.pow(x / G.f2.stringHalf, 2));
      put('paper_lantern', x, z, 0.9 + (k % 3) * 0.06, 0, { y: y - 0.02, hang: true, c: (k % 4 === 0) ? 1 : 0 });
    }
    put('chinese_chandelier', 0, z, 1.5, si * 0.7, { y: G.f2.stringEdge - G.f2.stringSag - 0.06 });
  });

  /* ---------- F3 · 서쪽 달빛 정원 · 테라스 광장 ---------- */
  ring('shrub_04', -70, -8, 8.6, 19.2, 78, 1.6, 2.7, 3101, { margin: 0.3 });
  ring('island_tree_02', -70, -8, 9.6, 18.8, 11, 1.1, 1.4, 3102, { margin: 1.0, minD: 4.2 });
  ring('boulder_01', -70, -8, 9.0, 19.0, 10, 0.7, 1.5, 3103, { margin: 0.9 });
  ring('rock_moss_set_02', -70, -8, 8.8, 19.0, 12, 0.5, 1.0, 3104, { margin: 0.8 });
  ring('potted_plant_01', -70, -8, 8.5, 10.8, 10, 1.0, 1.25, 3105, { margin: 1.0 });
  ring('ceramic_vase_02', -70, -8, 8.4, 11.0, 8, 1.5, 1.9, 3106, { margin: 0.8 });
  ring('brass_vase_01', -70, -8, 8.4, 11.0, 4, 1.3, 1.5, 3107, { margin: 0.8 });
  ring('street_lamp_02', -70, -8, 9.0, 12.0, 6, 0.95, 1.05, 3108, { margin: 0.9 });
  /* 입구 밖 수목 터널 5점 (대로·포털·정원 담 제외 확인 좌표) */
  [[-50.5, 1.5, 1.25], [-52.5, 4.8, 1.3], [-47.5, -13.5, 1.2], [-41.5, 4.2, 1.25], [-44.5, -13.2, 1.3]].forEach(function (p, i) {
    put('island_tree_02', p[0], p[1], p[2], i * 1.1);
  });
  /* 테라스: 기둥 8(코린트 GLB)·원탁 8·의자 32·다기·촛대·촛대2·놋등잔 16·샹들리에 5 */
  (function () {
    var T = G.f3.terrace;
    for (var k = 0; k < 8; k++) {
      var a = (22.5 + k * 45) * PI / 180;
      var tx = T.x + cos(a) * G.f3.tableR, tz = T.z + sin(a) * G.f3.tableR;
      put('painted_wooden_table', tx, tz, 1.05, -a + PI / 2);
      put('tea_set_01', tx, tz, 1.05, 0, { y: 1.0 });
      put('wooden_candlestick', tx, tz, 1.2, 0, { y: 1.0 });
      put('brass_diya_lantern', tx + cos(a) * 0.0, tz, 2.1, 0, { y: 2.08, hang: true });
      for (var c = 0; c < 4; c++) {
        var sgn = c < 2 ? 1 : -1, off = c % 2 ? 0.62 : -0.62;
        /* 연못 쪽 출구(225°)와 맞닿은 두 탁자(k=4,5)는 안쪽 의자를 비워 통행로 확보 */
        if (sgn < 0 && (k === 4 || k === 5)) continue;
        var cx = tx + (-sin(a)) * off + cos(a) * sgn * 0.95;
        var cz = tz + (cos(a)) * off + sin(a) * sgn * 0.95;
        put('painted_wooden_chair_01', cx, cz, 1.03, -a + (sgn > 0 ? 0 : PI));
      }
      /* 기둥 위 등롱 8 */
      var ca = (22.5 + k * 45) * PI / 180;
      put('paper_lantern', T.x + cos(ca) * T.colR, T.z + sin(ca) * T.colR, 1.15, 0, { y: T.colH + 0.05, c: k % 2 });
    }
    /* 지붕 보 가운데 샹들리에 4 + 중앙 1 */
    for (k = 0; k < 4; k++) {
      var ma = (45 + k * 90) * PI / 180;
      put('chinese_chandelier', T.x + cos(ma) * 5.1, T.z + sin(ma) * 5.1, 1.7, k * 0.8, { y: 3.38 });
    }
    put('chinese_chandelier', T.x, T.z, 1.9, 0.4, { y: 4.3 });
  })();
  /* 연못가 달빛 등롱 8 (림 위) */
  (function () {
    var P0 = G.f3.pond;
    for (var k = 0; k < 8; k++) {
      var a = (k * 45 + 22.5) * PI / 180;
      put('paper_lantern', P0.x + cos(a) * (P0.rimR - 0.25), P0.z + sin(a) * (P0.rimR - 0.25), 0.95, 0, { y: 0.55, c: 2 });
    }
  })();

  /* ---------- F4 · 동쪽 회랑 수도원 · 종루 거리 ---------- */
  ring('shrub_04', 68, -12, 17.6, 23.0, 56, 1.6, 2.6, 4101, { margin: 0.3 });
  ring('island_tree_02', 68, -12, 18.2, 23.0, 6, 1.1, 1.4, 4102, { margin: 1.2, minD: 4.5 });
  ring('boulder_01', 68, -12, 17.8, 23.0, 8, 0.7, 1.4, 4103, { margin: 1.0 });
  ring('rock_moss_set_02', 68, -12, 17.6, 23.0, 8, 0.5, 0.9, 4104, { margin: 0.9 });
  ring('ceramic_vase_02', 68, -12, 17.4, 19.5, 8, 1.5, 1.9, 4106, { margin: 0.7 });
  ring('street_lamp_02', 68, -12, 17.8, 20.0, 6, 0.95, 1.05, 4107, { margin: 0.7 });
  /* 회랑 안뜰 장식: 화분 4·도자기 4·관목 8 (통행 띠 r 6.4‥8.1 비움) */
  ring('potted_plant_01', 62.5, -10.5, 4.4, 5.1, 4, 1.0, 1.2, 4115, { margin: 0.2 });
  ring('ceramic_vase_02', 62.5, -10.5, 4.4, 5.1, 4, 1.5, 1.8, 4116, { margin: 0.2 });
  ring('shrub_04', 62.5, -10.5, 3.0, 5.2, 8, 1.5, 2.0, 4117, { margin: 0.2 });
  /* 회랑 아치 안쪽 샹들리에 6 · 종루 창가 나무 등롱 24 · 회랑 종이 등롱 32 */
  for (var f4k = 0; f4k < 6; f4k++) {
    var f4a = (f4k * 60 + 20) * PI / 180;
    put('chinese_chandelier', 62.5 + cos(f4a) * 5.6, -10.5 + sin(f4a) * 5.6, 1.55, f4k, { y: 4.05 });
  }
  (function () {
    var C4 = G.f4.cloister;
    for (var k = 0; k < 12; k++) {
      if (C4.skip.indexOf(k * 30 + 15) >= 0) continue;
      var a = (k * 30 + 15) * PI / 180, px = C4.x + cos(a) * 7.95, pz = C4.z + sin(a) * 7.95;
      put('wooden_lantern_01', px, pz, 1.55, 0, { y: 3.5 });
      var a2 = (k * 30 + 3) * PI / 180, px2 = C4.x + cos(a2) * 7.95, pz2 = C4.z + sin(a2) * 7.95;
      if (k % 2 === 0) put('wooden_lantern_01', px2, pz2, 1.5, 0, { y: 3.5 });
    }
    /* 입구 4곳 등줄 종이 등롱 24 */
    [[52.6, -12, 0], [54.5, -12.4, 0], [71, -8.2, 0], [84, -12, PI / 2]].forEach(function (g) {
      for (var q = -2; q <= 2; q++) {
        var ox = g[2] ? 0 : q * 0.75, oz = g[2] ? q * 0.75 : 0;
        put('paper_lantern', g[0] + ox, g[1] + oz, 0.95, 0, { y: 3.7, c: q % 2 });
      }
    });
  })();
  /* 수도원 바깥 벽면 등롱 8 */
  [[54, -28.9], [62, -28.9], [70, -28.9], [78, -28.9], [54, 4.9], [62, 4.9], [70, 4.9], [78, 4.9]].forEach(function (p, i) {
    put('paper_lantern', p[0], p[1], 1.0, 0, { y: 3.3, c: i % 2 });
  });

  /* ---------- F5 · 북쪽 수도교 · 운하 다리 거리 ---------- */
  ring('shrub_04', 0, -78, 8.6, 26.5, 66, 1.6, 2.6, 5101, { margin: 0.3 });
  ring('island_tree_02', 0, -78, 10.5, 26.0, 8, 1.1, 1.4, 5102, { margin: 1.2, minD: 4.5 });
  ring('boulder_01', 0, -78, 8.8, 26.0, 10, 0.7, 1.5, 5103, { margin: 1.0 });
  ring('rock_moss_set_02', 0, -78, 8.6, 26.0, 10, 0.5, 1.0, 5104, { margin: 0.9 });
  ring('potted_plant_01', 0, -78, 8.4, 13.0, 8, 1.0, 1.25, 5105, { margin: 0.9 });
  ring('street_lamp_02', 0, -78, 8.0, 13.0, 8, 0.95, 1.05, 5106, { margin: 0.9 });
  ring('wicker_basket_02', 0, -78, 7.8, 11.0, 12, 1.3, 1.7, 5107, { margin: 0.6 });
  /* 수변 노점 12채: 처마 등롱 24·지붕 나무 등롱 20·바구니 */
  G.f5.stalls.forEach(function (s, i) {
    var ry = s.side > 0 ? PI / 2 : -PI / 2;
    var fx = s.x + s.side * 0.85;
    put('paper_lantern', fx, s.z - 0.95, 0.95, 0, { y: 2.55, c: i % 2 });
    put('paper_lantern', fx, s.z + 0.95, 0.95, 0, { y: 2.55, c: (i + 1) % 2 });
    if (i % 3 !== 2) put('wooden_lantern_01', s.x, s.z, 1.6, 0, { y: 3.22 });
    put('wicker_basket_02', s.x - s.side * 0.1, s.z + (i % 2 ? 1.35 : -1.35), 1.45, i, { y: 0 });
  });
  /* 석교 3기 위 등줄 종이 등롱 12 */
  G.f5.bridges.forEach(function (z, bi) {
    for (var q = -2; q <= 2; q++) {
      if (q === 0) continue;
      put('paper_lantern', q * 1.5, z, 0.92, 0, { y: 4.05 - Math.abs(q) * 0.12, c: (q + bi) % 2 });
    }
  });
  /* 수문 달빛 등롱 4 */
  [[-2.2, -84], [-0.8, -84], [0.8, -84], [2.2, -84]].forEach(function (p, i) {
    put('paper_lantern', p[0], p[1] + 0.8, 1.1, 0, { y: 5.2, c: 2 });
  });

  /* ---------- F6 · 남동 만등 천장 광장 ---------- */
  (function () {
    var F = G.f6;
    ring('shrub_04', F.plaza.x, F.plaza.z, 15.4, 22.5, 34, 1.6, 2.5, 6101, { margin: 0.35 });
    ring('island_tree_02', F.plaza.x, F.plaza.z, 16.5, 22.5, 6, 1.1, 1.4, 6102, { margin: 1.2, minD: 4.5 });
    ring('boulder_01', F.plaza.x, F.plaza.z, 15.6, 22.5, 6, 0.7, 1.4, 6103, { margin: 1.0 });
    ring('rock_moss_set_02', F.plaza.x, F.plaza.z, 15.6, 22.5, 6, 0.5, 0.9, 6104, { margin: 0.9 });
    ring('potted_plant_01', F.plaza.x, F.plaza.z, 14.4, 15.2, 12, 1.0, 1.25, 6105, { margin: 0.35 });
    ring('street_lamp_02', F.plaza.x, F.plaza.z, 15.4, 16.4, 8, 0.95, 1.05, 6106, { margin: 0.4 });
    /* 노점 카운터 위 놋등잔 8·촛대 14·바구니 20 */
    F.stallAng.forEach(function (a, i) {
      var nx = F.plaza.x + cos(a) * 11.7, nz = F.plaza.z + sin(a) * 11.7;
      var tx = -sin(a), tz = cos(a);
      put('brass_diya_lantern', nx + tx * 0.8, nz + tz * 0.8, 2.0, 0, { y: 1.86, hang: true });
      if (i % 2 === 0) put('brass_diya_lantern', nx - tx * 0.8, nz - tz * 0.8, 2.0, 0, { y: 1.86, hang: true });
      put('wooden_candlestick', nx + tx * 0.35, nz + tz * 0.35, 1.15, 0, { y: 0.98 });
      if (i % 2 === 0) put('wooden_candlestick', nx - tx * 0.5, nz - tz * 0.5, 1.15, 0, { y: 0.98 });
      put('wicker_basket_02', nx + tx * 1.1, nz + tz * 1.1, 1.5, i, { y: 0.0 });
      if (i % 3 === 0) put('wicker_basket_02', nx - tx * 1.15, nz - tz * 1.15, 1.4, i * 0.7, { y: 0.0 });
    });
    /* 만등 천장 — 바깥 링(r 13.6)·중간 링(r 9.2)·안쪽 링(r 4.9) + 방사형 줄 */
    var outerR = 13.6, midR = 9.2, inR = 4.9;
    var i, k;
    /* 바깥 링: 8변형 코드마다 종이 등롱 12점 = 96점 (y 5.55) */
    for (i = 0; i < 8; i++) {
      var a0 = (i * 45) * PI / 180, a1 = ((i + 1) * 45) * PI / 180;
      var p0 = [F.plaza.x + cos(a0) * outerR, F.plaza.z + sin(a0) * outerR], p1 = [F.plaza.x + cos(a1) * outerR, F.plaza.z + sin(a1) * outerR];
      for (k = 1; k <= 7; k++) {
        var t = k / 8;
        put('paper_lantern', p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, 0.95 + ((i + k) % 3) * 0.06, 0, { y: 6.0, c: (i + k) % 3 === 0 ? 1 : 0 });
      }
    }
    /* 중간 링: 8변형 코드마다 종이 등롱 7점 = 56점 (y 5.05) + 꼭짓점 8곳 중국 샹들리에 */
    for (i = 0; i < 8; i++) {
      var b0 = (i * 45 + 22.5) * PI / 180, b1 = ((i + 1) * 45 + 22.5) * PI / 180;
      var q0 = [F.plaza.x + cos(b0) * midR, F.plaza.z + sin(b0) * midR], q1 = [F.plaza.x + cos(b1) * midR, F.plaza.z + sin(b1) * midR];
      for (k = 1; k <= 6; k++) {
        var u = k / 7;
        put('paper_lantern', q0[0] + (q1[0] - q0[0]) * u, q0[1] + (q1[1] - q0[1]) * u, 0.95 + ((i + k) % 2) * 0.08, 0, { y: 5.44, c: (i + k) % 3 === 1 ? 1 : 0 });
      }
      put('chinese_chandelier', F.plaza.x + cos(b1) * midR, F.plaza.z + sin(b1) * midR, 1.55, i * 0.6, { y: 5.4 });
    }
    /* 안쪽 링: 8변형 코드마다 종이 등롱 4점 = 32점 (y 4.55) + 나무 등롱 10 */
    for (i = 0; i < 8; i++) {
      var c0 = (i * 45 + 22.5) * PI / 180, c1 = ((i + 1) * 45 + 22.5) * PI / 180;
      var r0 = [F.plaza.x + cos(c0) * inR, F.plaza.z + sin(c0) * inR], r1 = [F.plaza.x + cos(c1) * inR, F.plaza.z + sin(c1) * inR];
      for (k = 1; k <= 3; k++) {
        var v = k / 4;
        put('paper_lantern', r0[0] + (r1[0] - r0[0]) * v, r0[1] + (r1[1] - r0[1]) * v, 0.9 + ((i + k) % 2) * 0.06, 0, { y: 4.92, c: (i + k) % 2 });
      }
    }
    for (i = 0; i < 10; i++) {
      var d = (i * 36 + 10) * PI / 180;
      put('wooden_lantern_01', F.plaza.x + cos(d) * 7.2, F.plaza.z + sin(d) * 7.2, 1.55, 0, { y: 4.85 });
    }
    /* 무대 위 샹들리에 2·앞 종이 등롱 8 */
    put('chinese_chandelier', F.stage.x - 1.7, F.stage.z, 1.5, 0.3, { y: 4.35 });
    put('chinese_chandelier', F.stage.x + 1.7, F.stage.z, 1.5, 1.1, { y: 4.35 });
    for (i = -3; i <= 3; i++) {
      put('paper_lantern', F.stage.x + i * 1.05, F.stage.z + 2.15, 0.98, 0, { y: 3.5, c: (i + 3) % 2 });
    }
  })();

  /* ---------- F7 · 남서 축제 화덕 극장 ---------- */
  (function () {
    var F = G.f7;
    ring('shrub_04', F.cx, F.cz, 20.8, 26.5, 46, 1.6, 2.6, 7101, { margin: 0.35 });
    ring('island_tree_02', F.cx, F.cz, 21.2, 26.5, 8, 1.1, 1.4, 7102, { margin: 1.2, minD: 4.2 });
    ring('boulder_01', F.cx, F.cz, 20.8, 26.5, 10, 0.7, 1.4, 7103, { margin: 1.0 });
    ring('rock_moss_set_02', F.cx, F.cz, 20.8, 26.5, 8, 0.5, 0.9, 7104, { margin: 0.9 });
    ring('potted_plant_01', F.cx, F.cz, 20.8, 21.8, 8, 1.0, 1.25, 7105, { margin: 0.3 });
    ring('street_lamp_02', F.cx, F.cz, 20.8, 22.5, 6, 0.95, 1.05, 7106, { margin: 0.5 });
    ring('wicker_basket_02', F.cx, F.cz, 20.6, 22.5, 6, 1.3, 1.6, 7107, { margin: 0.5 });
    /* 등롱 기둥 8 위 나무 등롱 + 기둥 옆 종이 등롱 8 */
    F.posts.forEach(function (p, i) {
      var px = F.cx + cos(p.a) * p.r, pz = F.cz + sin(p.a) * p.r;
      put('wooden_lantern_01', px, pz, 1.7, 0, { y: 4.25 });
      put('paper_lantern', px + cos(p.a) * 0.5, pz + sin(p.a) * 0.5, 1.0, 0, { y: 3.55, c: i % 2 });
      put('paper_lantern', px - sin(p.a) * 0.55, pz + cos(p.a) * 0.55, 1.0, 0, { y: 3.55, c: (i + 1) % 2 });
    });
    /* 입구 등줄 종이 등롱 12 (입구 양쪽 가장자리 선) */
    for (var q = 0; q < 6; q++) {
      var rr = 9.2 + q * 1.35;
      var aL = F.openAng - F.openHalf, aR = F.openAng + F.openHalf;
      put('paper_lantern', F.cx + cos(aL) * rr, F.cz + sin(aL) * rr, 0.95, 0, { y: 4.3, c: q % 2 });
      put('paper_lantern', F.cx + cos(aR) * rr, F.cz + sin(aR) * rr, 0.95, 0, { y: 4.3, c: (q + 1) % 2 });
    }
    /* 무대 앞 종이 등롱 6 */
    for (q = -2; q <= 2; q++) put('paper_lantern', F.stage.x + q * 1.55, F.stage.z + 1.95, 0.95, 0, { y: 3.6, c: q % 2 });
  })();

  /* ---------- F8 · 남쪽 별빛 전망대 · 별의 종루 ---------- */
  (function () {
    var F = G.f8;
    ring('shrub_04', 0, 108, 13.4, 22.0, 44, 1.6, 2.6, 8101, { margin: 0.35 });
    ring('island_tree_02', 0, 108, 14.5, 22.0, 8, 1.1, 1.4, 8102, { margin: 1.2, minD: 4.2 });
    ring('boulder_01', 0, 108, 13.6, 22.0, 10, 0.7, 1.4, 8103, { margin: 1.0 });
    ring('rock_moss_set_02', 0, 108, 13.6, 22.0, 8, 0.5, 0.9, 8104, { margin: 0.9 });
    ring('potted_plant_01', 0, 108, 13.2, 14.2, 8, 1.0, 1.25, 8105, { margin: 0.3 });
    ring('street_lamp_02', 0, 108, 13.2, 15.0, 6, 0.95, 1.05, 8106, { margin: 0.4 });
    /* 광장 둘레 기둥 7곳 나무 등롱 */
    F.posts.forEach(function (p) {
      var px = cos(p.a) * p.r, pz = 108 + sin(p.a) * p.r;
      put('wooden_lantern_01', px, pz, 1.65, 0, { y: 4.3 });
    });
    /* 이웃한 기둥 사이 등줄 종이 등롱 5점씩 */
    var seq = [0, 45, 90, 135, 180, 225, 315];
    for (var i = 0; i < seq.length; i++) {
      var a0 = seq[i] * PI / 180, a1 = seq[(i + 1) % seq.length] * PI / 180;
      var x0 = cos(a0) * F.r, z0 = 108 + sin(a0) * F.r, x1 = cos(a1) * F.r, z1 = 108 + sin(a1) * F.r;
      for (var k = 1; k <= 4; k++) {
        var t = k / 5;
        put('paper_lantern', x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.95, 0, { y: 4.18, c: (i + k) % 2 });
      }
    }
  })();

  /* =====================================================================
     6) C.scatter 에 덧붙일 GLB 구조물 (기존 placeGroup 재사용 · 신규만 add)
     ===================================================================== */
  function kitAdd(url, extra, instances) {
    var o = { kind: 'stone', stoneSet: 'ashlar', stoneColor: 0xc0d0fb, triScale: 0.40, norStrength: 1.05, roughMin: 0.56, roughMax: 0.97, stoneSat: 0.55, vcGain: 1.74,
      slateColor: 0xa6b4e2, slateScale: 0.85, ivyTint: 0x52654b, envIntensity: 0.85,
      glassSet: 'lancet', glassIntensity: 1.24, glassTint: 0xffffff, glassColor: 0x2a1a0e, glassEmissive: 0xff7a22 };
    for (var k in extra) o[k] = extra[k];
    o.url = 'vendor/scene/' + url + '.glb'; o.instances = instances; C.scatter.push(o); return o;
  }
  function propAdd(url, extra, instances) {
    var o = { kind: 'tex', url: 'vendor/scene/' + url + '.glb', tint: 0xfff1e0, rough: 0.9, env: 0.6 };
    for (var k in extra) o[k] = extra[k];
    o.instances = instances; C.scatter.push(o); return o;
  }
  function pi(x, z, ry, s, extra) { var o = { x: x, z: z, ry: ry || 0, s: s === undefined ? 1 : s }; if (extra) for (var k in extra) o[k] = extra[k]; return o; }

  /* ---- F3 정원: 입구 관문 프레임 · 거울 연못 · 테라스 반투명 단 · 코린트 기둥 8 ---- */
  (function () {
    var T = G.f3.terrace, cols = [];
    for (var k = 0; k < 8; k++) {
      var a = (22.5 + k * 45) * PI / 180;
      cols.push(pi(T.x + cos(a) * T.colR, T.z + sin(a) * T.colR, 0.2 + k * 0.3, 1.0));
    }
    propAdd('corinthian_column', { tint: 0xc4cde9, rough: 0.72, env: 0.75 }, cols);
    /* 정원 바깥 12각 회랑 쉼터: 서쪽 문 안내 */
  })();

  /* ---- F4 수도원: 외벽 w_lancets 30판 · 12각 회랑 10판 · 종루(w_tower 2단 + w_spire) · 중정 조각상 ---- */
  (function () {
    var W = G.f4.wall, ns = [], we = [];
    for (var i = 0; i < 8; i++) {
      var xc = 54 + i * 4;
      ns.push(pi(xc, W.z0, 0, 1.0));
      ns.push(pi(xc, W.z1, 0, 1.0));
    }
    for (var j = 0; j < 8; j++) {
      var zc = -26 + j * 4;
      if (G.f4.wallGapsW.indexOf(zc) < 0) we.push(pi(W.x0, zc, PI / 2, 1.0));
      we.push(pi(W.x1, zc, PI / 2, 1.0));
    }
    kitAdd('w_lancets', { stoneColor: 0x9fb0e4 }, ns);
    kitAdd('w_lancets', { stoneColor: 0x9ab0e6 }, we);
    var C4 = G.f4.cloister, ringSegs = [];
    for (var k = 0; k < 12; k++) {
      var deg = k * 30 + 15; if (C4.skip.indexOf(deg) >= 0) continue;
      var a = deg * PI / 180;
      /* 대각 패널의 비대한 AABB 콜라이더를 피하려고 noCol 후 엔진에서 3분할 얇은 콜라이더 등록 */
      ringSegs.push(pi(C4.x + cos(a) * C4.r, C4.z + sin(a) * C4.r, -a - PI / 2, 1.14, { noCol: true }));
    }
    kitAdd('w_cloister_arcade', { stoneColor: 0xa6b7eb }, ringSegs);
    var tw = G.f4.tower;
    kitAdd('w_tower', { stoneColor: 0xa4b5e9 }, [pi(tw.x, tw.z, 0, 1.15), pi(tw.x, tw.z, 0, 1.15, { y: 6.9 })]);
    kitAdd('w_spire', { stoneColor: 0x9eafe3 }, [pi(tw.x, tw.z, 0, 0.95, { y: 13.8 })]);
    propAdd('gothic_statue', { tint: 0xb8b4c4, rough: 0.62, metalness: 0.25, env: 0.8 }, [pi(62.5, -10.5, 0.6, 1.15)]);
  })();

  /* ---- F5 수도교 연장 10구간 (스카이라인 · 통행 방해 0) ---- */
  (function () {
    var arr = [];
    G.f5.aqueduct.forEach(function (z) { arr.push(pi(-13.2, z, PI / 2, 1.9, { noCol: true })); arr.push(pi(13.2, z, PI / 2, 1.9, { noCol: true })); });
    propAdd('aqueduct', { tint: 0x5e6888, rough: 0.9, env: 0.35 }, arr);
  })();

  /* ---- F6 만등 천장 중앙 화덕 / F7 불의 원 화덕 · F8 은하수? ---- */
  propAdd('stone_fire_pit', { tint: 0xb8b3c2, rough: 0.88, env: 0.5 }, [pi(72, 62, 0.3, 1.5)]);
  propAdd('stone_fire_pit', { tint: 0xb8b3c2, rough: 0.88, env: 0.5 }, [pi(-72, 60, 0.7, 1.6)]);

  /* ---- 보물상자 7곳 (F2~F8 · 기존 F1 보물상자 유지) ---- */
  (function () {
    var chests = [G.f2.chest, G.f3.chest, G.f4.chest, G.f5.chest, G.f6.chest, G.f7.chest, G.f8.chest];
    chests.forEach(function (c) { keep(c.x, c.z, 1.7); });
    propAdd('chest_treasure', { tint: 0xfff4e2, rough: 0.95, env: 0.7 }, chests.map(function (c) { return pi(c.x, c.z, c.ry || 0, 1.25); }));
  })();

  /* ---- F4 회랑 안뜰 벤치 8 · F6 광장 벤치 8 · F7 계단석 벤치 10 · F8 광장 벤치 8 ---- */
  (function () {
    var benches = [];
    [[63.2, 53.6, 0.9], [63.2, 70.4, -0.9], [80.8, 68.6, 2.3], [80.8, 55.4, -2.3]].forEach(function (b) { benches.push(pi(b[0], b[1], b[2], 1.05)); });
    propAdd('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 }, benches);
    var benches2 = [];
    [22.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].forEach(function (d) { var a2 = d * PI / 180; benches2.push(pi(72 + cos(a2) * 9.3, 62 + sin(a2) * 9.3, -a2 + PI / 2, 1.08)); });
    propAdd('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 }, benches2);
    var benches3 = [];
    [32, 57, 82, 107, 132, 157, 182, 207, 232, 257].forEach(function (d) {
      var a3 = d * PI / 180;
      benches3.push(pi(-72 + cos(a3) * 10.1, 60 + sin(a3) * 10.1, -a3 - PI / 2, 1.08, { y: 0.84 }));
    });
    propAdd('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 }, benches3);
    var benches4 = [];
    [15, 75, 100, 125, 195, 230, 300, 340].forEach(function (d) {
      var a4 = d * PI / 180; benches4.push(pi(cos(a4) * 9.6, 108 + sin(a4) * 9.6, -a4 - PI / 2, 1.08));
    });
    propAdd('painted_wooden_bench', { tint: 0xd9c9c0, rough: 0.9, env: 0.5 }, benches4);
  })();

  /* ---- F5 노점 옆 오크통 8 · 칠판 안내판 4 ---- */
  (function () {
    var br = [], cb = [];
    G.f5.stalls.forEach(function (s, i) {
      if (i % 3 === 0) br.push(pi(s.x + s.side * 1.25, s.z + 2.0, 0.4, 0.95));
      if (i % 4 === 1) cb.push(pi(s.x + s.side * 1.05, s.z - 2.0, s.side > 0 ? -PI / 2 : PI / 2, 0.95));
    });
    propAdd('wine_barrel_01', {}, br);
    propAdd('standing_chalkboard_01', {}, cb);
    var cb6 = [[58.6, 58.2, 0.7], [76.2, 78.6, -2.3], [66.5, 50.2, 0.2], [77.2, 60.8, 1.8]];
    propAdd('standing_chalkboard_01', {}, cb6.map(function (c) { return pi(c[0], c[1], c[2], 0.95); }));
  })();

  /* =====================================================================
     7) 포털 7기 (구역 → 성문 안 축제 광장 허브 귀환 · href '#hub')
     ===================================================================== */
  G.portalDefs = [G.f2.portal, G.f3.portal, G.f4.portal, G.f5.portal, G.f6.portal, G.f7.portal, G.f8.portal];
  G.portalDefs.forEach(function (d) {
    C.portals.push({ id: d.id, x: d.x, z: d.z, rotY: d.rotY, scale: 0.9, radius: 2.2, href: '#hub',
      target: '[성문 안 축제 광장]', label: '[성문 안 축제 광장] 귀환', accent: d.accent,
      glowOpacity: 0.16, glowScale: 2.4, lightIntensity: 6, lightDist: 8, emissive: 0.72 });
  });

  /* =====================================================================
     8) 조명·발광·입자 (신규 구역)
     ===================================================================== */
  G.lights = [
    { pos: [15.6, 9.6, 25.0], color: 0xffb060, intensity: 12, dist: 18, decay: 2.0, flicker: 0.3, key: 'f2clock' },
    { pos: [-62, 2.7, -2.5], color: 0xffb060, intensity: 16, dist: 20, decay: 2.0, flicker: 0.4, key: 'f3terrace' },
    { pos: [73.5, 9.5, -16.4], color: 0xffb060, intensity: 12, dist: 19, decay: 2.0, flicker: 0.3, key: 'f4tower' },
    { pos: [72, 1.8, 62], color: 0xff8a3a, intensity: 34, dist: 28, decay: 2.0, flicker: 1.0, key: 'f6fire' },
    { pos: [-72, 1.8, 60], color: 0xff8a3a, intensity: 34, dist: 28, decay: 2.0, flicker: 1.0, key: 'f7fire' },
    { pos: [0, 6.4, 97.6], color: 0xffb060, intensity: 14, dist: 24, decay: 2.0, flicker: 0.3, key: 'f8gate' }
  ];
  G.glows = [
    { pos: [15.6, 10.8, 23.0], scale: 2.2, color: 0xffc070, opacity: 0.5, key: 'f2' },
    { pos: [-62, 4.25, -2.5], scale: 1.5, color: 0xffb060, opacity: 0.3, key: 'f3' },
    { pos: [-75, 0.8, -12], scale: 3.6, color: 0x9db4ff, opacity: 0.22, key: 'f3pond' },
    { pos: [73.5, 12.4, -16.0], scale: 2.6, color: 0xffc070, opacity: 0.5, key: 'f4' },
    { pos: [0, 7.4, -84.6], scale: 3.0, color: 0x9fc8ff, opacity: 0.34, key: 'f5' },
    { pos: [72, 1.1, 62], scale: 4.2, color: 0xff9040, opacity: 0.6, key: 'f6fire' },
    { pos: [72, 5.1, 62], scale: 4.0, color: 0xffb060, opacity: 0.34, key: 'f6' },
    { pos: [72, 4.6, 48.6], scale: 2.6, color: 0xffb060, opacity: 0.4, key: 'f6' },
    { pos: [-72, 1.1, 60], scale: 4.4, color: 0xff9040, opacity: 0.62, key: 'f7fire' },
    { pos: [-72, 4.3, 54.9], scale: 2.8, color: 0xffb060, opacity: 0.4, key: 'f7' },
    { pos: [0, 19.6, 112], scale: 3.0, color: 0xcfe0ff, opacity: 0.34, key: 'f8' },
    { pos: [0, 5.6, 95.9], scale: 2.8, color: 0xffb060, opacity: 0.44, key: 'f8' },
    { pos: [5.8, 2.0, 70.8], scale: 1.6, color: 0xffc070, opacity: 0.44, key: 'f2' }
  ];
  G.fires = [{ x: 72, z: 62, y: 0.45, s: 1.15 }, { x: -72, z: 60, y: 0.45, s: 1.2 }];
  G.fields = [
    { mode: 'wrap', box: { x: [-87, -53], y: [0.35, 4.2], z: [-25, 9] }, count: 26, size: 0.085, swirl: 0.4, freq: 0.5, wind: [0.02, 0.04, 0.03], tex: 'glow', color: 0xcfd8ff, opacity: 0.45, hdr: 1.6, additive: true, twinkle: true, maxPx: 24, renderOrder: 10 },
    { mode: 'wrap', box: { x: [56, 88], y: [0.35, 5.2], z: [46, 78] }, count: 34, size: 0.085, swirl: 0.42, freq: 0.5, wind: [0.02, 0.05, 0.03], tex: 'glow', color: 0xffc074, opacity: 0.5, hdr: 1.7, additive: true, twinkle: true, maxPx: 26, renderOrder: 10 },
    { mode: 'wrap', box: { x: [-56, 12], y: [0.35, 4.5], z: [-108, -44] }, count: 26, size: 0.085, swirl: 0.4, freq: 0.5, wind: [0.01, 0.03, 0.05], tex: 'glow', color: 0x9fd0ff, opacity: 0.46, hdr: 1.6, additive: true, twinkle: true, maxPx: 24, renderOrder: 10 }
  ];

  /* 신규 조명·글로우를 기존 엔진 배열에 합류 (기존 flicker·breathing 로직 재사용) */
  G.lights.forEach(function (l) { C.pointLights.push(l); });
  G.glows.forEach(function (g) { C.glows.push(g); });

  /* =====================================================================
     9) 인스턴스 목록 확정 · 진단용 요약
     ===================================================================== */
  G.lists = L;
  G.counts = {};
  var total = 0;
  Object.keys(L).forEach(function (k) { G.counts[k] = L[k].length; total += L[k].length; });
  G.instanceTotal = total;
  G.stations = districts.map(function (d) { return { id: d.id, name: d.name, cx: d.cx, cz: d.cz, r: d.r, unit: d.unit }; });
})();
