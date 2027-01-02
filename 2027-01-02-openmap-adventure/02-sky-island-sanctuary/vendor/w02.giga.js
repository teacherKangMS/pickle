/* =====================================================================
   w02.giga.js — GIGA-02 부유 하늘섬 신전 대확장 (반경 140 m · 8구역 E1~E8 · 솔리드 하부 · 금룡)
   world.engine.js 보다 먼저 로드되어 window.WORLD_CONFIG 에 C.giga 데이터와
   신규 arch 항목 · props · 포털 · 재질을 추가한다. (기존 Round 5.5 / 6 데이터는 불변)
   ===================================================================== */
(function () {
  'use strict';
  var C = window.WORLD_CONFIG;
  var A = C.arch, PI = Math.PI, D = PI / 180;
  var cos = Math.cos, sin = Math.sin;
  function R(d) { return d * D; }

  /* ---------- 신규 PBR 재질 (vendor/tex · Poly Haven CC0) ---------- */
  C.mats.oldwall = { diff: 'old_stone_wall_02_diff.jpg', nor: 'old_stone_wall_02_nor.jpg', arm: 'old_stone_wall_02_arm.jpg', tile: 2.4, rough: 1.0, nScale: 1.05, env: 0.6, tint: 0xdcd6c6 };
  C.mats.mosswall = { diff: 'mossy_stone_wall_diff.jpg', nor: 'mossy_stone_wall_nor.jpg', arm: 'mossy_stone_wall_arm.jpg', tile: 2.2, rough: 1.0, nScale: 1.05, env: 0.55, tint: 0xd4dcc2 };
  C.mats.clayroof = { diff: 'clay_roof_tiles_02_diff.jpg', nor: 'clay_roof_tiles_02_nor.jpg', arm: 'clay_roof_tiles_02_arm.jpg', tile: 2.0, rough: 1.0, nScale: 1.05, env: 0.7, tint: 0xe2c2a8 };
  C.mats.planks = { diff: 'wood_planks_diff.jpg', nor: 'wood_planks_nor.jpg', arm: 'wood_planks_arm.jpg', tile: 1.2, rough: 1.0, nScale: 0.9, env: 0.5, tint: 0xd8c0a0 };
  C.mats.cobble2 = { diff: 'cobblestone_floor_01_diff.jpg', nor: 'cobblestone_floor_01_nor.jpg', arm: 'cobblestone_floor_01_arm.jpg', tile: 2.0, rough: 1.0, nScale: 1.1, env: 0.7, tint: 0xe6eaf2 };
  /* 폐쇄형 암반 rock_face_03 에서 추출한 실사 암석 PBR — 섬 하부 속심(돔)용 */
  C.mats.gigarock = { diff: 'rock_diff.jpg', nor: 'rock_nor.jpg', arm: 'rock_arm.jpg', tile: 4.2, rough: 1.0, nScale: 1.15, env: 0.42, tint: 0xc9c2b6 };

  /* ---------- 부유섬 16곳 (신규 7구역 + 연결 디딤섬 9) ---------- */
  var islands = [
    { id: 'E2', name: '[거울 연못 회랑]', cx: -46, cz: 0, r: 18, y: 0.6, walkR: 17.1, top: 'grass', rim: 'block', big: true, rockA0: 0.5 },
    { id: 'E3', name: '[별의 관측대]', cx: 0, cz: -66, r: 16, y: 7.4, walkR: 15.0, top: 'grass', rim: 'marble', big: true, rockA0: 1.1 },
    { id: 'E4', name: '[조각상 정원]', cx: 58, cz: -52, r: 18, y: 6.5, walkR: 17.1, top: 'grass', rim: 'block', big: true, rockA0: 0.2 },
    { id: 'E5', name: '[회랑 수도원]', cx: 72, cz: 2, r: 22, y: 2.6, walkR: 21.2, top: 'grass', rim: 'block', big: true, rockA0: 0.9 },
    { id: 'E6', name: '[하늘 대아치문]', cx: 56, cz: 64, r: 17, y: -2.0, walkR: 16.2, top: 'grass', rim: 'block', big: true, rockA0: 1.5 },
    { id: 'E7', name: '[거상 유적]', cx: -68, cz: 52, r: 20, y: -4.0, walkR: 19.1, top: 'grass', rim: 'mosswall', big: true, rockA0: 0.4 },
    { id: 'E8', name: '[구름 폭포]', cx: -74, cz: -46, r: 19, y: 4.0, walkR: 18.1, top: 'grass', rim: 'block', big: true, rockA0: 1.0 },
    { id: 'A', name: '[관측대 입구섬]', cx: 0, cz: -27, r: 5.0, y: 2.4, walkR: 4.4, top: 'grass', rim: 'block' },
    { id: 'B', name: '[별빛 징검섬]', cx: 28, cz: -59, r: 4.0, y: 7.0, walkR: 3.4, top: 'grass', rim: 'block' },
    { id: 'I1', name: '[동쪽 하늘길 1]', cx: 24, cz: 0, r: 4.5, y: 0.5, walkR: 3.9, top: 'cobble2', rim: 'block' },
    { id: 'I2', name: '[동쪽 하늘길 2]', cx: 38, cz: 1, r: 4.0, y: 1.4, walkR: 3.4, top: 'cobble2', rim: 'block' },
    { id: 'J1', name: '[남서 하늘길 1]', cx: -69.5, cz: 12, r: 4.5, y: 0.0, walkR: 3.9, top: 'grass', rim: 'block', boost: true },
    { id: 'J2', name: '[남서 하늘길 2]', cx: -71, cz: -2, r: 4.0, y: 1.4, walkR: 3.4, top: 'grass', rim: 'block', boost: true },
    { id: 'J3', name: '[남서 하늘길 3]', cx: -73, cz: -16, r: 3.5, y: 3.2, walkR: 2.9, top: 'grass', rim: 'block', boost: true },
    { id: 'L', name: '[별빛 다리 섬]', cx: -37, cz: -56, r: 4.5, y: 6.0, walkR: 3.9, top: 'grass', rim: 'block' },
    { id: 'M1', name: '[관문 대교 섬]', cx: 63.4, cz: 35.7, r: 3.2, y: 0.4, walkR: 2.6, top: 'cobble2', rim: 'block' }
  ];

  /* ---------- 구름다리 18경간 (설계 |rise|/span ≤ 0.28) ---------- */
  var bridges = [
    { id: 'B0', from: 'G', to: 'E2', name: '[달빛 정원 다리]', p1: [-23.95, 0, 0.0], p2: [-28.0, 0, 0.6], w: 2.4 },
    { id: 'B1', from: 'M', to: 'A', name: '[관측대 구름다리]', p1: [0.0, -12.0, 0.0], p2: [0.0, -22.0, 2.4], w: 2.2 },
    { id: 'B2', from: 'A', to: 'E3', name: '[하늘 오르는 다리]', p1: [0.0, -32.0, 2.4], p2: [0.0, -50.0, 7.4], w: 2.2 },
    { id: 'B3', from: 'E3', to: 'B', name: '[별빛 오솔길 1]', p1: [15.52, -62.12, 7.4], p2: [24.12, -59.97, 7.0], w: 2.2 },
    { id: 'B4', from: 'B', to: 'E4', name: '[별빛 오솔길 2]', p1: [31.9, -58.09, 7.0], p2: [40.47, -56.09, 6.5], w: 2.2 },
    { id: 'B5', from: 'E4', to: 'E5', name: '[정원 회랑 다리]', p1: [62.52, -34.58, 6.5], p2: [66.48, -19.3, 2.6], w: 2.4 },
    { id: 'B6', from: 'E5', to: 'M1', name: '[수도원 남교]', p1: [66.56, 23.32, 2.6], p2: [64.19, 32.6, 0.4], w: 2.4 },
    { id: 'B7', from: 'M1', to: 'E6', name: '[관문 대교]', p1: [62.59, 38.8, 0.4], p2: [60.3, 47.55, -2.0], w: 2.4 },
    { id: 'B8', from: 'M', to: 'I1', name: '[동쪽 하늘길 1]', p1: [12.0, 0.0, 0.0], p2: [19.5, 0.0, 0.5], w: 2.2 },
    { id: 'B9', from: 'I1', to: 'I2', name: '[동쪽 하늘길 2]', p1: [28.49, 0.32, 0.5], p2: [34.01, 0.72, 1.4], w: 2.2 },
    { id: 'B10', from: 'I2', to: 'E5', name: '[동쪽 하늘길 3]', p1: [42.0, 1.12, 1.4], p2: [50.01, 1.35, 2.6], w: 2.4 },
    { id: 'B11', from: 'E2', to: 'E7', name: '[연못 유적 다리]', p1: [-53.01, 16.58, 0.6], p2: [-60.21, 33.58, -4.0], w: 2.4 },
    { id: 'B12', from: 'E7', to: 'J1', name: '[유적 남교]', p1: [-68.75, 32.01, -4.0], p2: [-69.33, 16.5, 0.0], w: 2.2 },
    { id: 'B13', from: 'J1', to: 'J2', name: '[남서 하늘길 1]', p1: [-69.98, 7.53, 0.0], p2: [-70.57, 1.98, 1.4], w: 2.2 },
    { id: 'B14', from: 'J2', to: 'J3', name: '[남서 하늘길 2]', p1: [-71.57, -5.96, 1.4], p2: [-72.51, -12.54, 3.2], w: 2.2 },
    { id: 'B15', from: 'J3', to: 'E8', name: '[남서 하늘길 3]', p1: [-73.12, -19.5, 3.2], p2: [-73.37, -27.01, 4.0], w: 2.2 },
    { id: 'B16', from: 'E3', to: 'L', name: '[별빛 대교 1]', p1: [-15.45, -61.83, 7.4], p2: [-32.66, -57.17, 6.0], w: 2.4 },
    { id: 'B17', from: 'L', to: 'E8', name: '[별빛 대교 2]', p1: [-41.34, -54.83, 6.0], p2: [-55.66, -50.96, 4.0], w: 2.4 }
  ];

  var G = C.giga = {
    islands: islands, bridges: bridges,
    colliders: [],       // 수동 원형 콜라이더 {x,z,hx,hz,top,baseY,label}
    recipes: [],         // InstancedMesh 레시피
    portalDefs: [],      // 구역 포털 (허브 귀환)
    dragon: { x: -68, y: -4.0 + 0.726 * 3.0, z: 52, scale: 3.0, rotY: 2.3 },
    water: [{ x: -46, z: 0, r: 8.5, y: 0.6 + 0.055 }, { x: -77.5, z: -48.5, r: 5.5, y: 4.0 + 0.045 }],
    waterfall: { x: -74, z: -46, r: 19, dir: [-0.825, -0.565], pond: [-77.5, -48.5], width: 4.2, drop: 14 },
    pavilion: { x: -70.5, z: -48, y: 4.0 },
    tower: { x: 0, z: -70, y: 7.4 },
    bellTower: { x: 82, z: 2, y: 2.6 }
  };

  var byId = {}; islands.forEach(function (i) { byId[i.id] = i; });
  G.islandById = function (id) { return byId[id]; };
  function bridgeAnglesOn(id) {
    var out = [], isl = byId[id];
    bridges.forEach(function (b) {
      [b.p1, b.p2].forEach(function (p) {
        var d = Math.hypot(p[0] - isl.cx, p[1] - isl.cz);
        if (Math.abs(d - isl.r) < 0.6) { var a = Math.atan2(p[1] - isl.cz, p[0] - isl.cx) * 180 / PI; if (a < 0) a += 360; out.push(a); }
      });
    });
    return out;
  }
  function angDiff(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  function nearAny(a, list, tol) { for (var i = 0; i < list.length; i++) if (angDiff(a, list[i]) < tol) return true; return false; }

  /* =====================================================================
     구조물 (arch 항목 추가 — 기존 arch 빌더가 그대로 시공)
     ===================================================================== */
  function colXZ(mat, x, z, y, h, r, collide, label) {
    var e = { t: 'column', mat: mat, x: x, y: y, z: z, h: h, r: r, flutes: 20 };
    if (collide) e.collide = { hx: r + 0.10, hz: r + 0.10, top: y + h + 0.1, baseY: y, walk: true, label: label || 'gcol' };
    A.push(e);
  }
  function boxXZ(mat, x, y, z, w, h, d, rotY, collide) {
    var e = { t: 'box', mat: mat, x: x, y: y, z: z, w: w, h: h, d: d };
    if (rotY) e.rotY = rotY;
    if (collide) e.collide = collide;
    A.push(e);
  }
  function plinthXZ(mat, x, z, y, w, h, d, collide) {
    var e = { t: 'plinth', mat: mat, x: x, z: z, y: y, w: w, h: h, d: d };
    if (collide) e.collide = collide;
    A.push(e);
  }
  function ringCollider(cx, cz, rad, n, hx, top, baseY, label) {
    for (var k = 0; k < n; k++) {
      var a = k * 2 * PI / n;
      G.colliders.push({ x: cx + cos(a) * rad, z: cz + sin(a) * rad, hx: hx, hz: hx, top: top, baseY: baseY, label: label });
    }
  }
  function chestProp(x, z, y, ry, label) {
    C.props.push({ url: 'vendor/scene/chest_treasure.glb', pos: [x, y, z], scale: 1.3, rotY: ry || 0,
      collider: { hx: 0.69, hz: 0.52, top: y + 0.84, baseY: y, walk: true, label: 'chest:' + (label || 'giga') } });
  }
  function statueProp(kind, x, y, z, scale, ry, collider) {
    var url = kind === 'gothic' ? 'vendor/scene/gothic_statue.glb' : kind === 'bust' ? 'vendor/scene/marble_bust_01.glb' : 'vendor/scene/horse_statue_01.glb';
    var def = { url: url, pos: [x, y, z], scale: scale, rotY: ry || 0 };
    if (collider) def.collider = collider;
    C.props.push(def);
  }

  /* ---------- E2 · 거울 연못 · 대리석 회랑섬 (-46, 0, y 0.6) ---------- */
  (function () {
    var cx = -46, cz = 0, y = 0.6, R0 = 11.5;
    var skipCols = [0, 3]; // 0°=B0 다리 입구, 90°=포털 입구
    for (var k = 0; k < 12; k++) {
      var a = k * 30;
      if (skipCols.indexOf(k) >= 0) continue;
      colXZ('marble', cx + cos(R(a)) * R0, cz + sin(R(a)) * R0, y, 3.62, 0.32, true, 'gcol');
    }
    for (k = 0; k < 12; k++) {
      var ac = (k * 30 + 15);
      boxXZ('marble', cx + cos(R(ac)) * R0, y + 3.62 + 0.25, cz + sin(R(ac)) * R0, 6.04, 0.5, 0.78, -R(ac) - PI / 2);
    }
    // 연못 테두리 (대리석 링) + 수면 진입 차단 콜라이더 24
    A.push({ t: 'ring', mat: 'marble', r0: 8.5, r1: 9.42, x: cx, z: cz, y: y + 0.17 });
    ringCollider(cx, cz, 8.95, 24, 1.0, y + 0.95, y, 'pondrim');
    // 조각상 4좌 (회랑 안쪽 링 r 10.4 · 각도 165/195/255/285)
    var sAng = [165, 195, 255, 285];
    for (k = 0; k < 4; k++) {
      var sx = cx + cos(R(sAng[k])) * 10.4, sz = cz + sin(R(sAng[k])) * 10.4;
      plinthXZ('marble', sx, sz, y, 1.55, 1.0, 1.55, { hx: 0.86, hz: 0.86, top: y + 1.0, baseY: y, walk: true, label: 'gplinth' });
      var ry = Math.atan2(cx - sx, cz - sz);
      if (k % 2 === 0) statueProp('gothic', sx, y + 1.0, sz, 1.15, ry, { hx: 0.5, hz: 0.5, top: y + 3.0, baseY: y + 1.0, walk: true, label: 'statue' });
      else statueProp('bust', sx, y + 1.0, sz, 2.0, ry, { hx: 0.36, hz: 0.36, top: y + 2.2, baseY: y + 1.0, walk: true, label: 'statue' });
    }
    chestProp(-57.4, 5.6, y, -0.8, 'E2');
  })();

  /* ---------- E3 · 별의 관측대섬 (0, -66, y 7.4) ---------- */
  (function () {
    var cx = 0, cz = -66, y = 7.4;
    A.push({ t: 'disc', mat: 'mosaic', r: 4.5, x: 0, z: -62.5, y: y + 0.022 });
    A.push({ t: 'ring', mat: 'marble', r0: 4.5, r1: 4.85, x: 0, z: -62.5, y: y + 0.026 });
    // 석조 난간 ring r 15.2 · 36분할 · 다리 3곳(B2/B3/B16) 개구부
    var brAng = bridgeAnglesOn('E3');
    var nSeg = 36, rr = 15.2;
    for (var k = 0; k < nSeg; k++) {
      var a = k * 360 / nSeg + 5;
      if (nearAny(a, brAng, 13)) continue;
      boxXZ('block', cx + cos(R(a)) * rr, y + 0.475, cz + sin(R(a)) * rr, 2.5, 0.95, 0.28, -R(a) - PI / 2);
      boxXZ('marble', cx + cos(R(a)) * rr, y + 1.0, cz + sin(R(a)) * rr, 2.56, 0.08, 0.36, -R(a) - PI / 2);
    }
    chestProp(1.8, -78.6, y, 0.2, 'E3');
  })();

  /* ---------- E4 · 조각상 정원섬 (58, -52, y 6.5) ---------- */
  (function () {
    var cx = 58, cz = -52, y = 6.5;
    // 원형 페르골라 12주 + 상부 링 + 목재 격자
    for (var k = 0; k < 12; k++) {
      var a = k * 30;
      colXZ('marble', cx + cos(R(a)) * 5, cz + sin(R(a)) * 5, y, 3.6, 0.30, true, 'gcol');
      boxXZ('marble', cx + cos(R(a + 15)) * 5, y + 3.6 + 0.21, cz + sin(R(a + 15)) * 5, 2.76, 0.42, 0.66, -R(a + 15) - PI / 2);
    }
    A.push({ t: 'ring', mat: 'planks', r0: 4.85, r1: 5.55, x: cx, z: cz, y: y + 4.05 });
    A.push({ t: 'ring', mat: 'planks', r0: 2.05, r1: 2.6, x: cx, z: cz, y: y + 4.05 });
    for (k = 0; k < 12; k++) {
      var a2 = k * 30 + 15;
      boxXZ('planks', cx + cos(R(a2)) * 2.8, y + 4.06, cz + sin(R(a2)) * 2.8, 5.4, 0.13, 0.16, -R(a2));
    }
    // 조각상 10좌 (페르골라 둘레 r 9 링)
    var sp = [[58, -43.0], [63.5, -45.5], [66.5, -50.5], [66.0, -56.5], [62.0, -60.5], [55.5, -61.0], [50.5, -58.5], [48.5, -53.0], [50.0, -47.5], [53.5, -43.5]];
    for (k = 0; k < sp.length; k++) {
      var px = sp[k][0], pz = sp[k][1];
      plinthXZ('marble', px, pz, y, 1.4, 0.9, 1.4, { hx: 0.79, hz: 0.79, top: y + 0.9, baseY: y, walk: true, label: 'gplinth' });
      var ry = Math.atan2(cx - px, cz - pz);
      if (k === 0 || k === 5) statueProp('gothic', px, y + 0.9, pz, 1.15, ry, { hx: 0.5, hz: 0.5, top: y + 2.9, baseY: y + 0.9, walk: true, label: 'statue' });
      else if (k % 2 === 1) statueProp('bust', px, y + 0.9, pz, 2.0, ry, { hx: 0.36, hz: 0.36, top: y + 2.1, baseY: y + 0.9, walk: true, label: 'statue' });
      else statueProp('horse', px, y + 0.9, pz, 7.0, ry, { hx: 0.5, hz: 0.5, top: y + 2.4, baseY: y + 0.9, walk: true, label: 'statue' });
    }
    chestProp(66.8, -58.4, y, -0.4, 'E4');
  })();

  /* ---------- E5 · 회랑 수도원섬 (72, 2, y 2.6) ---------- */
  (function () {
    var cx = 72, cz = 2, y = 2.6, R0 = 11;
    var skip = [0, 3, 6, 9]; // 종탑(0°) + 다리 3곳(90/180/270°)
    for (var k = 0; k < 12; k++) {
      var a = k * 30;
      if (skip.indexOf(k) >= 0) continue;
      colXZ('oldwall', cx + cos(R(a)) * R0, cz + sin(R(a)) * R0, y, 4.2, 0.34, true, 'gcol');
    }
    for (k = 0; k < 12; k++) {
      var ac = k * 30 + 15;
      boxXZ('oldwall', cx + cos(R(ac)) * R0, y + 4.2 + 0.25, cz + sin(R(ac)) * R0, 5.85, 0.5, 0.78, -R(ac) - PI / 2);
      boxXZ('clayroof', cx + cos(R(ac)) * (R0 + 0.12), y + 4.9, cz + sin(R(ac)) * (R0 + 0.12), 5.98, 0.16, 2.9, -R(ac) - PI / 2);
    }
    // 중정 십자 산책로 (대리석) + 제대
    boxXZ('marble', cx, y + 0.035, cz, 14.6, 0.07, 2.2);
    boxXZ('marble', cx, y + 0.035, cz, 2.2, 0.07, 14.6);
    chestProp(83.4, 6.4, y, 2.2, 'E5');
  })();

  /* ---------- E6 · 하늘 대아치문섬 (56, 64, y -2.0) ---------- */
  (function () {
    var cx = 56, cz = 64, y = -2.0;
    A.push({ t: 'disc', mat: 'floor', r: 13.5, x: cx, z: cz, y: y + 0.018 });
    A.push({ t: 'arch', mat: 'block', trim: 'marble', x: 56, z: 60, y: y, rotY: 0, W: 14, H: 15, openW: 6, pierH: 9, thick: 2.4,
      collide: [{ dx: 5, dz: 0, hx: 2.0, hz: 1.25, top: y + 13.5, baseY: y, walk: true, label: 'arch' }, { dx: -5, dz: 0, hx: 2.0, hz: 1.25, top: y + 13.5, baseY: y, walk: true, label: 'arch' }] });
    A.push({ t: 'step', mat: 'block', x: 56, zPodium: 64.2, y: y, w: 7, run: 0.4, rise: 0.175, n: 8 });
    boxXZ('marble', 56, y + 0.05, 59.4, 13.6, 0.08, 11.6);
    // 좌우 기단 + 수호 석상
    [-1, 1].forEach(function (s) {
      var px = 56 + s * 4.9, pz = 57.2;
      plinthXZ('marble', px, pz, y, 1.5, 1.2, 1.5, { hx: 0.84, hz: 0.84, top: y + 1.2, baseY: y, walk: true, label: 'gplinth' });
      statueProp('gothic', px, y + 1.2, pz, 1.6, s > 0 ? -0.25 : 0.25, { hx: 0.55, hz: 0.55, top: y + 4.0, baseY: y + 1.2, walk: true, label: 'statue' });
    });
    chestProp(62.4, 70.2, y, 1.2, 'E6');
  })();

  /* ---------- E7 · 거상 유적섬 (-68, 52, y -4.0) ---------- */
  (function () {
    var cx = -68, cz = 52, y = -4.0;
    // 거상 2좌 + 기단
    [[-72.6, 54, PI / 2], [-63.4, 54, -PI / 2]].forEach(function (g) {
      plinthXZ('oldwall', g[0], g[1], y, 2.4, 1.4, 2.4, { hx: 1.3, hz: 1.3, top: y + 1.4, baseY: y, walk: true, label: 'gplinth' });
      statueProp('gothic', g[0], y + 1.4, g[1], 4.2, g[2], { hx: 1.1, hz: 1.1, top: y + 8.2, baseY: y + 1.4, walk: true, label: 'giant' });
    });
    // 무너진 열주 6주 (높이 혼합)
    var cols = [[-74, 46, 4.2], [-62, 46, 2.6], [-78, 60, 1.5], [-58, 60, 2.6], [-68, 42, 1.5], [-68, 64, 4.2]];
    cols.forEach(function (c) { colXZ('oldwall', c[0], c[1], y, c[2], 0.36, true, 'ruin-col'); });
    // 폐허 담 (r 14.2 · 16분할 · 다리/포털 개구부)
    var brAng = bridgeAnglesOn('E7'); // B11/B12
    var portalAng = Math.atan2(43.2 - cz, 9.6 - 0) * 180 / PI; // P-E7 각도(-42.5°)
    var segs = 16, rr = 14.2;
    for (var k = 0; k < segs; k++) {
      var a = k * 360 / segs + 11.25;
      if (nearAny(a, brAng, 26) || angDiff(a, (portalAng + 360) % 360) < 20) continue;
      if (k % 5 === 3) continue; // 일부 부러짐
      boxXZ('mosswall', cx + cos(R(a)) * rr, y + 1.1, cz + sin(R(a)) * rr, 4.6, 2.2, 0.8, -R(a) - PI / 2);
    }
    chestProp(-72.4, 58.6, y, 0.7, 'E7');
  })();

  /* ---------- E8 · 구름 폭포섬 (-74, -46, y 4.0) ---------- */
  (function () {
    var cx = -74, cz = -46, y = 4.0;
    A.push({ t: 'ring', mat: 'block', r0: 5.5, r1: 6.15, x: -77.5, z: -48.5, y: y + 0.05 });
    ringCollider(-77.5, -48.5, 5.82, 20, 0.72, y + 0.9, y, 'pondrim');
    chestProp(-83.2, -52.6, y, -1.2, 'E8');
  })();

  /* =====================================================================
     구역 포털 7기 (구역 → 성소 본섬 귀환 · href '#hub')
     ===================================================================== */
  (function () {
    var defs = [
      { id: 'P-E2', x: -44.6, z: 8.6, accent: 0x9fe8ff, name: '[성소 본섬]' },
      { id: 'P-E3', x: 5.4, z: -57.4, accent: 0xbfd4ff, name: '[성소 본섬]' },
      { id: 'P-E4', x: 45.4, z: -45.6, accent: 0xffe0a8, name: '[성소 본섬]' },
      { id: 'P-E5', x: 55.4, z: 1.4, accent: 0xa9f0c4, name: '[성소 본섬]' },
      { id: 'P-E6', x: 45.6, z: 56.4, accent: 0xffc27a, name: '[성소 본섬]' },
      { id: 'P-E7', x: -58.4, z: 43.2, accent: 0xffb0a0, name: '[성소 본섬]' },
      { id: 'P-E8', x: -62.4, z: -40.4, accent: 0x9fe8ff, name: '[성소 본섬]' }
    ];
    defs.forEach(function (d) {
      var isl = null;
      for (var i = 0; i < islands.length; i++) { var s = islands[i]; if (Math.hypot(d.x - s.cx, d.z - s.cz) < s.r) { isl = s; break; } }
      var ry = isl ? Math.atan2(isl.cx - d.x, isl.cz - d.z) : 0;
      C.portals.push({ id: d.id, x: d.x, z: d.z, rotY: ry, scale: 0.9, radius: 2.2, href: '#hub',
        target: d.name, label: d.name + ' 귀환', accent: d.accent, glowOpacity: 0.15, glowScale: 2.4,
        lightIntensity: 6, lightDist: 8, emissive: 0.72 });
    });
  })();

  /* =====================================================================
     InstancedMesh 레시피 (시드 고정 · 1,000+ 인스턴스)
     s0/s1 = 스케일 범위, collide = 콜라이더 등록, keep = [dx,dz,r] 제외 원(구역 중심 기준)
     ===================================================================== */
  function rc(d, asset, type, o) { o = o || {}; o.d = d; o.asset = asset; o.type = type; G.recipes.push(o); return o; }
  function seeds(d, n) { return d * 1000 + 1 + (n || 0); }

  /* E2 */
  rc('E2', 'shrub_04', 'ring', { n: 64, r0: 13.0, r1: 17.0, s0: 1.8, s1: 2.8, seed: seeds(2, 1) });
  rc('E2', 'potted_plant_01', 'ring', { n: 8, r0: 10.15, r1: 10.75, s0: 1.0, s1: 1.25, collide: true, noKeep: true, seed: seeds(2, 2) });
  rc('E2', 'brass_vase_01', 'ring', { n: 6, r0: 10.1, r1: 10.9, s0: 1.3, s1: 1.6, collide: true, noKeep: true, seed: seeds(2, 3) });
  rc('E2', 'ceramic_vase_02', 'ring', { n: 8, r0: 10.1, r1: 10.9, s0: 1.5, s1: 2.0, collide: true, noKeep: true, seed: seeds(2, 4) });
  rc('E2', 'island_tree_02', 'ring', { n: 6, r0: 13.4, r1: 16.4, s0: 1.15, s1: 1.45, collide: true, seed: seeds(2, 5) });
  rc('E2', 'island_tree_01', 'ring', { n: 3, r0: 13.6, r1: 16.2, s0: 1.0, s1: 1.25, collide: true, seed: seeds(2, 6) });
  rc('E2', 'boulder_01', 'ring', { n: 12, r0: 14.4, r1: 17.2, s0: 0.7, s1: 1.5, collide: true, seed: seeds(2, 7) });
  rc('E2', 'rock_moss_set_02', 'ring', { n: 14, r0: 12.9, r1: 17.2, s0: 0.5, s1: 1.0, collide: true, seed: seeds(2, 8) });
  rc('E2', 'root_cluster_01', 'ring', { n: 4, r0: 14.8, r1: 17.2, s0: 0.9, s1: 1.3, collide: true, seed: seeds(2, 9) });
  rc('E2', 'brass_candleholders', 'ring', { n: 2, r0: 9.7, r1: 10.2, s0: 0.9, s1: 1.0, noKeep: true, seed: seeds(2, 10) });
  rc('E2', 'Chandelier_02', 'point', { pts: [[-46, 0.6 + 3.72, 0]], s0: 1.3, s1: 1.3, seed: seeds(2, 11) });

  /* E3 */
  rc('E3', 'shrub_04', 'ring', { n: 32, r0: 7.0, r1: 14.4, s0: 1.6, s1: 2.6, seed: seeds(3, 1), keep: [[0, 0, 5.3]] });
  rc('E3', 'island_tree_01', 'ring', { n: 4, r0: 9.0, r1: 13.8, s0: 1.05, s1: 1.3, collide: true, seed: seeds(3, 2) });
  rc('E3', 'island_tree_02', 'ring', { n: 3, r0: 10.5, r1: 13.8, s0: 1.1, s1: 1.35, collide: true, seed: seeds(3, 3) });
  rc('E3', 'boulder_01', 'ring', { n: 10, r0: 10.5, r1: 14.6, s0: 0.7, s1: 1.4, collide: true, seed: seeds(3, 4) });
  rc('E3', 'rock_moss_set_02', 'ring', { n: 10, r0: 8.5, r1: 14.6, s0: 0.5, s1: 0.9, collide: true, seed: seeds(3, 5) });
  rc('E3', 'brass_vase_01', 'ring', { n: 4, r0: 4.9, r1: 5.6, s0: 1.3, s1: 1.6, collide: true, noKeep: true, seed: seeds(3, 6), ckeep: [[0, -4, 2.4]] });
  rc('E3', 'potted_plant_01', 'ring', { n: 4, r0: 4.1, r1: 4.9, s0: 1.0, s1: 1.2, collide: true, noKeep: true, seed: seeds(3, 7), ckeep: [[0, 3.5, 1.6]] });
  rc('E3', 'street_lamp_02', 'ring', { n: 6, r0: 5.3, r1: 6.0, s0: 1.4, s1: 1.5, noKeep: true, seed: seeds(3, 8), ckeep: [[0, 3.5, 1.4]] });
  rc('E3', 'Chandelier_02', 'point', { pts: [[0, 7.4 + 12.4, -70]], s0: 1.2, s1: 1.2, seed: seeds(3, 9) });
  rc('E3', 'root_cluster_01', 'ring', { n: 3, r0: 11.5, r1: 14.6, s0: 0.8, s1: 1.1, collide: true, seed: seeds(3, 10) });

  /* E4 */
  rc('E4', 'shrub_04', 'hedge', { cx: 64, cz: -56, rings: [1.5, 2.8, 4.1], step: 0.82, s0: 1.9, s1: 2.5, seed: seeds(4, 1) });
  rc('E4', 'shrub_04', 'ring', { n: 58, r0: 12.6, r1: 17.2, s0: 1.8, s1: 2.8, seed: seeds(4, 2), keep: [[6, -4, 6.2]] });
  rc('E4', 'island_tree_02', 'ring', { n: 5, r0: 12.0, r1: 16.4, s0: 1.1, s1: 1.35, collide: true, seed: seeds(4, 3) });
  rc('E4', 'potted_plant_01', 'ring', { n: 10, r0: 6.2, r1: 6.8, s0: 1.0, s1: 1.25, collide: true, noKeep: true, seed: seeds(4, 4) });
  rc('E4', 'brass_vase_01', 'ring', { n: 6, r0: 9.9, r1: 10.4, s0: 1.2, s1: 1.5, collide: true, noKeep: true, seed: seeds(4, 5) });
  rc('E4', 'ceramic_vase_02', 'ring', { n: 6, r0: 9.9, r1: 10.5, s0: 1.4, s1: 1.8, collide: true, noKeep: true, seed: seeds(4, 6) });
  rc('E4', 'boulder_01', 'ring', { n: 8, r0: 13.8, r1: 17.2, s0: 0.7, s1: 1.4, collide: true, seed: seeds(4, 7) });
  rc('E4', 'rock_moss_set_02', 'ring', { n: 8, r0: 12.8, r1: 17.2, s0: 0.5, s1: 0.9, collide: true, seed: seeds(4, 8) });
  rc('E4', 'brass_candleholders', 'ring', { n: 2, r0: 5.7, r1: 6.0, s0: 0.9, s1: 1.0, noKeep: true, seed: seeds(4, 9) });
  rc('E4', 'Chandelier_02', 'point', { pts: [[58, 6.5 + 3.5, -52]], s0: 1.4, s1: 1.4, seed: seeds(4, 10) });

  /* E5 */
  rc('E5', 'shrub_04', 'ring', { n: 70, r0: 13.4, r1: 21.2, s0: 1.7, s1: 2.7, seed: seeds(5, 1), keep: [[10, 0, 4.4]] });
  rc('E5', 'shrub_04', 'ring', { n: 20, r0: 3.7, r1: 6.4, s0: 1.5, s1: 2.0, noKeep: true, seed: seeds(5, 2), crossSkip: 1.7 });
  rc('E5', 'potted_plant_01', 'ring', { n: 14, r0: 9.95, r1: 10.5, s0: 1.0, s1: 1.25, collide: true, noKeep: true, seed: seeds(5, 3) });
  rc('E5', 'brass_vase_01', 'ring', { n: 8, r0: 10.0, r1: 10.6, s0: 1.3, s1: 1.6, collide: true, noKeep: true, seed: seeds(5, 4) });
  rc('E5', 'ceramic_vase_02', 'ring', { n: 8, r0: 10.0, r1: 10.6, s0: 1.4, s1: 1.8, collide: true, noKeep: true, seed: seeds(5, 5) });
  rc('E5', 'island_tree_02', 'ring', { n: 5, r0: 14.0, r1: 20.2, s0: 1.15, s1: 1.4, collide: true, seed: seeds(5, 6) });
  rc('E5', 'island_tree_01', 'ring', { n: 3, r0: 15.0, r1: 20.0, s0: 1.0, s1: 1.2, collide: true, seed: seeds(5, 7) });
  rc('E5', 'boulder_01', 'ring', { n: 10, r0: 15.0, r1: 21.2, s0: 0.7, s1: 1.4, collide: true, seed: seeds(5, 8) });
  rc('E5', 'street_lamp_02', 'ring', { n: 6, r0: 8.4, r1: 8.8, s0: 1.4, s1: 1.5, noKeep: true, seed: seeds(5, 9) });
  rc('E5', 'Chandelier_02', 'ring', { n: 4, r0: 9.5, r1: 9.5, s0: 1.2, s1: 1.3, noKeep: true, y: 4.05, seed: seeds(5, 10), fixedAng: [45, 135, 225, 315] });
  rc('E5', 'brass_candleholders', 'ring', { n: 2, r0: 1.6, r1: 2.2, s0: 0.9, s1: 1.0, noKeep: true, seed: seeds(5, 11) });

  /* E6 */
  rc('E6', 'shrub_04', 'ring', { n: 48, r0: 10.6, r1: 16.2, s0: 1.7, s1: 2.6, seed: seeds(6, 1), keep: [[0, -4, 7.5]] });
  rc('E6', 'potted_plant_01', 'ring', { n: 6, r0: 4.2, r1: 5.0, s0: 1.0, s1: 1.25, collide: true, noKeep: true, seed: seeds(6, 2), ckeep: [[0, -4, 3.0]] });
  rc('E6', 'brass_vase_01', 'ring', { n: 4, r0: 7.6, r1: 8.4, s0: 1.3, s1: 1.6, collide: true, noKeep: true, seed: seeds(6, 3), ckeep: [[0, -4, 2.6]] });
  rc('E6', 'ceramic_vase_02', 'ring', { n: 6, r0: 7.4, r1: 8.6, s0: 1.4, s1: 1.8, collide: true, noKeep: true, seed: seeds(6, 4), ckeep: [[0, -4, 2.6]] });
  rc('E6', 'island_tree_02', 'ring', { n: 4, r0: 11.5, r1: 15.6, s0: 1.1, s1: 1.35, collide: true, seed: seeds(6, 5) });
  rc('E6', 'boulder_01', 'ring', { n: 10, r0: 11.5, r1: 16.2, s0: 0.7, s1: 1.4, collide: true, seed: seeds(6, 6) });
  rc('E6', 'rock_moss_set_02', 'ring', { n: 8, r0: 11.0, r1: 16.2, s0: 0.5, s1: 0.9, collide: true, seed: seeds(6, 7) });
  rc('E6', 'street_lamp_02', 'ring', { n: 6, r0: 7.0, r1: 8.0, s0: 1.5, s1: 1.6, noKeep: true, seed: seeds(6, 8) });

  /* E7 */
  rc('E7', 'shrub_04', 'ring', { n: 56, r0: 12.0, r1: 19.2, s0: 1.8, s1: 2.8, seed: seeds(7, 1), keep: [[0, 2, 6.5]] });
  rc('E7', 'boulder_01', 'ring', { n: 16, r0: 11.0, r1: 19.0, s0: 0.8, s1: 1.8, collide: true, seed: seeds(7, 2) });
  rc('E7', 'rock_moss_set_02', 'ring', { n: 16, r0: 9.5, r1: 19.0, s0: 0.5, s1: 1.1, collide: true, seed: seeds(7, 3) });
  rc('E7', 'root_cluster_01', 'ring', { n: 6, r0: 9.0, r1: 17.5, s0: 1.0, s1: 1.5, collide: true, seed: seeds(7, 4) });
  rc('E7', 'dead_tree_trunk', 'ring', { n: 4, r0: 10.0, r1: 17.0, s0: 1.2, s1: 1.7, collide: true, seed: seeds(7, 5) });
  rc('E7', 'tree_stump_02', 'ring', { n: 4, r0: 9.0, r1: 17.5, s0: 0.9, s1: 1.3, collide: true, seed: seeds(7, 6) });
  rc('E7', 'quiver_tree_01', 'ring', { n: 8, r0: 10.5, r1: 18.3, s0: 1.4, s1: 1.9, collide: true, seed: seeds(7, 7) });
  rc('E7', 'island_tree_01', 'ring', { n: 3, r0: 12.0, r1: 17.5, s0: 1.0, s1: 1.2, collide: true, seed: seeds(7, 8) });
  rc('E7', 'potted_plant_01', 'ring', { n: 4, r0: 9.4, r1: 10.6, s0: 1.0, s1: 1.2, collide: true, noKeep: true, seed: seeds(7, 9) });
  rc('E7', 'single_root', 'ring', { n: 8, r0: 9.0, r1: 18.5, s0: 1.4, s1: 2.0, collide: true, seed: seeds(7, 10) });

  /* E8 */
  rc('E8', 'island_tree_02', 'ring', { n: 8, r0: 11.5, r1: 17.4, s0: 1.1, s1: 1.4, collide: true, seed: seeds(8, 1) });
  rc('E8', 'island_tree_01', 'ring', { n: 4, r0: 11.0, r1: 17.4, s0: 1.0, s1: 1.25, collide: true, seed: seeds(8, 2) });
  rc('E8', 'shrub_04', 'ring', { n: 64, r0: 12.6, r1: 18.2, s0: 1.7, s1: 2.7, seed: seeds(8, 3), keep: [[-3.5, -2.5, 6.6], [3.5, -2, 2.6]] });
  rc('E8', 'potted_plant_01', 'ring', { n: 6, r0: 3.2, r1: 4.2, s0: 1.0, s1: 1.25, collide: true, noKeep: true, seed: seeds(8, 4), ckeep: [[3.5, -2, 2.0]] });
  rc('E8', 'boulder_01', 'ring', { n: 12, r0: 10.5, r1: 18.2, s0: 0.8, s1: 1.7, collide: true, seed: seeds(8, 5) });
  rc('E8', 'rock_moss_set_02', 'ring', { n: 12, r0: 10.0, r1: 18.2, s0: 0.5, s1: 1.0, collide: true, seed: seeds(8, 6) });
  rc('E8', 'root_cluster_01', 'ring', { n: 5, r0: 9.5, r1: 17.5, s0: 0.9, s1: 1.4, collide: true, seed: seeds(8, 7) });
  rc('E8', 'brass_vase_01', 'ring', { n: 2, r0: 3.3, r1: 3.8, s0: 1.3, s1: 1.5, collide: true, noKeep: true, seed: seeds(8, 8), ckeep: [[3.5, -2, 1.9]] });
  rc('E8', 'street_lamp_02', 'ring', { n: 6, r0: 6.6, r1: 7.4, s0: 1.4, s1: 1.5, noKeep: true, seed: seeds(8, 9), ckeep: [[-3.5, -2.5, 0.0]] });

  /* 연결 디딤섬 9곳 */
  ['A', 'B', 'I1', 'I2', 'J1', 'J2', 'J3', 'L', 'M1'].forEach(function (id, idx) {
    var isl = byId[id];
    rc(id, 'shrub_04', 'ring', { n: 6, r0: isl.r * 0.62, r1: isl.r * 0.92, s0: 1.4, s1: 2.1, seed: seeds(50 + idx, 1) });
    rc(id, 'boulder_01', 'ring', { n: 4, r0: isl.r * 0.55, r1: isl.r * 0.9, s0: 0.5, s1: 1.0, collide: true, seed: seeds(50 + idx, 2) });
    rc(id, 'street_lamp_02', 'ring', { n: 2, r0: isl.r * 0.45, r1: isl.r * 0.6, s0: 1.3, s1: 1.4, seed: seeds(50 + idx, 3) });
    rc(id, 'potted_plant_01', 'ring', { n: 2, r0: isl.r * 0.4, r1: isl.r * 0.6, s0: 0.9, s1: 1.2, collide: true, seed: seeds(50 + idx, 4) });
  });

  /* 인스턴스 자산별 콜라이더 반지름/높이 (모델 원본 크기 × 스케일) */
  G.assetInfo = {
    shrub_04: { r: 0.0, h: 0 }, potted_plant_01: { r: 0.32, h: 1.4 }, brass_vase_01: { r: 0.24, h: 1.0 },
    ceramic_vase_02: { r: 0.22, h: 0.9 }, island_tree_01: { r: 0.5, h: 4.5 }, island_tree_02: { r: 0.55, h: 5.5 },
    boulder_01: { r: 0.85, h: 1.8 }, rock_moss_set_02: { r: 0.6, h: 1.2 }, root_cluster_01: { r: 0.7, h: 1.0 },
    single_root: { r: 0.5, h: 0.9 }, dead_tree_trunk: { r: 0.8, h: 1.2 }, tree_stump_02: { r: 0.5, h: 1.0 },
    quiver_tree_01: { r: 0.35, h: 3.2 }, street_lamp_02: { r: 0.0, h: 0 }, Chandelier_02: { r: 0.0, h: 0 }, brass_candleholders: { r: 0.0, h: 0 },
    coastal_cliff_04: { r: 0.0, h: 0 }
  };
})();
