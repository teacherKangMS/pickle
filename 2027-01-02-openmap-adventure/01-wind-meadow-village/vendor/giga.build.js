/* =====================================================================
   giga.build.js — 🌍 GIGA 확장 8구역 절차적 구조물 (실사 PBR 텍스처 · THREE 기본 지오메트리)
   · giga.world.js 의 확장 지형·좌표 위에 우물 · 시장 종루 · 여관 · 대장장 · 제과점 · 노점 10채 ·
     풍차(회전 날개) · 농가 · 곳간 · 울타리 · 밀밭(바람 흔들림) · 고대 폐허 열주 · 성채 병영 · 깃발 ·
     전망탑 · 호수 부두 를 짓는다.
   · 콜라이더는 엔진의 pushBox/pushCyl 로 등록 → 감사(관통 0)에 그대로 반영.
   · 텍스처는 이 월드 vendor/tex 의 신규 PBR 세트(diff/nor)만 사용. 화면에 출처 표기는 없음.
   ===================================================================== */
(function () {
  'use strict';
  var V = window.VILLAGE; if (!V) return;
  var T = window.THREE; if (!T) return;
  var PI = Math.PI, cos = Math.cos, sin = Math.sin, sqrt = Math.sqrt;
  var G = window.GIGA = window.GIGA || {};

  G.build = function (ctx) {
    var TH = ctx.terrainH;
    var root = new T.Group(); root.name = 'giga-structures'; ctx.scene.add(root);
    var windU = { value: 0 };
    var anim = [];

    /* ---------- 텍스처 ---------- */
    /* GIGA P2 · 로드한 512px PBR 텍스처를 캔버스에서 대비·밝기·채도 보정 (신규 파일 0 — 지붕 타일 결·회벽 질감 강화) */
    function gradeTex(t, o) {
      if (!t || !o || !t.image) return t;
      try {
        var img = t.image, w = img.width, h = img.height;
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var g2 = cv.getContext('2d'); g2.drawImage(img, 0, 0, w, h);
        var id = g2.getImageData(0, 0, w, h), d = id.data, n = w * h, i2;
        var mr = 0, mg = 0, mb = 0;
        for (i2 = 0; i2 < d.length; i2 += 4) { mr += d[i2]; mg += d[i2 + 1]; mb += d[i2 + 2]; }
        mr /= n; mg /= n; mb /= n;
        var c = o.contrast === undefined ? 1 : o.contrast, b = o.brightness === undefined ? 1 : o.brightness;
        var s = o.sat === undefined ? 1 : o.sat, lift = o.lift || 0;
        for (i2 = 0; i2 < d.length; i2 += 4) {
          var r = ((d[i2] - mr) * c + mr + lift) * b;
          var g3 = ((d[i2 + 1] - mg) * c + mg + lift) * b;
          var b3 = ((d[i2 + 2] - mb) * c + mb + lift) * b;
          if (s !== 1) { var lum = 0.299 * r + 0.587 * g3 + 0.114 * b3; r = lum + (r - lum) * s; g3 = lum + (g3 - lum) * s; b3 = lum + (b3 - lum) * s; }
          d[i2] = r < 0 ? 0 : r > 255 ? 255 : r;
          d[i2 + 1] = g3 < 0 ? 0 : g3 > 255 ? 255 : g3;
          d[i2 + 2] = b3 < 0 ? 0 : b3 > 255 ? 255 : b3;
        }
        g2.putImageData(id, 0, 0);
        var nt = new T.CanvasTexture(cv);
        nt.wrapS = nt.wrapT = T.RepeatWrapping; nt.anisotropy = ctx.maxAniso || 8;
        nt.colorSpace = t.colorSpace; nt.needsUpdate = true;
        return nt;
      } catch (e) { console.warn('[giga] tex grade skipped', e && e.message); return t; }
    }
    function loadTex(url, srgb, grade) {
      return new Promise(function (res) {
        new T.TextureLoader().load(url, function (t) {
          t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = ctx.maxAniso || 8;
          t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
          if (srgb && grade) t = gradeTex(t, grade);
          res(t);
        }, undefined, function () { console.warn('[giga] tex missing', url); res(null); });
      });
    }
    var TEX = {};
    var texJobs = [
      ['plaster', 'plastered_stone_wall', { contrast: 1.26, lift: 46, brightness: 1.06, sat: 1.06 }],
      ['stone', 'old_stone_wall_02', { contrast: 1.22, brightness: 1.04, sat: 1.05 }],
      ['mossy', 'mossy_stone_wall', { contrast: 1.18, lift: 10, brightness: 1.08 }],
      ['wood', 'wood_planks', { contrast: 1.24, brightness: 1.06, sat: 1.05 }],
      ['thatch', 'thatch_roof_angled', { contrast: 1.55, lift: 54, brightness: 1.05, sat: 1.12 }],
      ['tile', 'clay_roof_tiles_02', { contrast: 1.48, brightness: 1.12, sat: 1.14 }],
      ['soil', 'path', null]
    ];

    /* ---------- 재질 ---------- */
    var MATS = {};
    function pbr(key, o) {
      o = o || {};
      var id = key + '|' + JSON.stringify(o);
      if (MATS[id]) return MATS[id];
      var t = TEX[key] || {};
      var m = new T.MeshStandardMaterial({
        map: t.diff || null, normalMap: t.nor || null,
        roughness: o.rough === undefined ? 0.93 : o.rough, metalness: o.metal || 0,
        color: o.color === undefined ? 0xffffff : o.color,
        side: o.double ? T.DoubleSide : T.FrontSide,
        transparent: !!o.transparent, opacity: o.opacity === undefined ? 1 : o.opacity,
        emissive: o.emissive || 0x000000, emissiveIntensity: o.emissiveIntensity || 0
      });
      if (t.nor) m.normalScale = new T.Vector2(o.nscale || 1.0, o.nscale || 1.0);
      if (o.env !== undefined) m.envMapIntensity = o.env;
      MATS[id] = m; return m;
    }
    function flat(color, o) {
      o = o || {};
      var id = 'flat' + color + '|' + JSON.stringify(o);
      if (MATS[id]) return MATS[id];
      var m = new T.MeshStandardMaterial({
        color: color, roughness: o.rough === undefined ? 0.85 : o.rough, metalness: o.metal || 0,
        side: o.double ? T.DoubleSide : T.FrontSide, transparent: !!o.transparent, opacity: o.opacity === undefined ? 1 : o.opacity,
        emissive: o.emissive || 0x000000, emissiveIntensity: o.emissiveIntensity || 0, envMapIntensity: o.env === undefined ? 0.8 : o.env
      });
      MATS[id] = m; return m;
    }

    /* ---------- 지오메트리 UV 타일링 ---------- */
    function tileBox(geo, w, h, d, tile) {
      var uv = geo.attributes.uv, T0 = tile || 2.2;
      var dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (var f = 0; f < 6; f++) for (var k = 0; k < 4; k++) {
        var i = f * 4 + k;
        uv.setXY(i, uv.getX(i) * dims[f][0] / T0, uv.getY(i) * dims[f][1] / T0);
      }
      uv.needsUpdate = true; return geo;
    }
    function tileCyl(geo, rTop, rBot, h, tile) {
      var uv = geo.attributes.uv, T0 = tile || 2.2;
      var nu = Math.max(1, Math.round(PI * (rTop + rBot) / T0));
      for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nu, uv.getY(i) * h / T0);
      uv.needsUpdate = true; return geo;
    }

    function mesh(geo, mat, x, y, z, ry, rx, rz, shadow, parent) {
      var m = new T.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.order = 'YXZ';
      if (ry) m.rotation.y = ry; if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz;
      m.castShadow = !!shadow; m.receiveShadow = true;
      (parent || root).add(m); return m;
    }
    function box(mat, w, h, d, x, y, z, ry, tile, shadow, rx, rz, parent) {
      var g = tileBox(new T.BoxGeometry(w, h, d), w, h, d, tile);
      return mesh(g, mat, x, y, z, ry || 0, rx || 0, rz || 0, shadow, parent);
    }
    function cyl(mat, rTop, rBot, h, x, y, z, seg, tile, shadow, parent) {
      var g = tileCyl(new T.CylinderGeometry(rTop, rBot, h, seg || 14, 1, false), rTop, rBot, h, tile);
      return mesh(g, mat, x, y, z, 0, 0, 0, shadow, parent);
    }
    function cone(mat, r, h, x, y, z, seg, ry, tile, shadow, parent) {
      var g = new T.ConeGeometry(r, h, seg || 14, 1, true);
      var uv = g.attributes.uv, T0 = tile || 2.2;
      var nu = Math.max(1, Math.round(PI * r / T0));
      for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nu, uv.getY(i) * h / T0);
      uv.needsUpdate = true;
      return mesh(g, mat, x, y, z, ry || 0, 0, 0, shadow, parent);
    }
    /* 회전 벽(박스)의 AABB 콜라이더 등록 */
    function colBox(cx, cz, w, d, y0, y1, ry, label) {
      var c = Math.abs(cos(ry || 0)), s = Math.abs(sin(ry || 0));
      var hx = (c * w + s * d) * 0.5, hz = (s * w + c * d) * 0.5;
      ctx.colBox(cx - hx, cz - hz, cx + hx, cz + hz, y0, y1, label);
    }
    var GABLE_MATS = new Map();
    /* 삼각 박공 벽 (지붕 단면 마감) */
    function gable(mat, w, h, x, yBase, z, ry, thick, parent) {
      var hw = w / 2, t = (thick || 0.16) / 2;
      var g1 = new T.BufferGeometry();
      var v = new Float32Array([
        -hw, 0, t, hw, 0, t, 0, h, t,
        hw, 0, -t, -hw, 0, -t, 0, h, -t
      ]);
      g1.setAttribute('position', new T.BufferAttribute(v, 3));
      g1.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, w / 2.2, 0, w / 4.4, h / 2.2, 0, 0, w / 2.2, 0, w / 4.4, h / 2.2]), 2));
      g1.computeVertexNormals();
      var mm = GABLE_MATS.get(mat);
      if (!mm) { mm = mat.clone(); mm.side = T.DoubleSide; mm.needsUpdate = true; GABLE_MATS.set(mat, mm); }
      return mesh(g1, mm, x, yBase, z, ry || 0, 0, 0, false, parent);
    }
    /* 인스턴스 키트 : 단위 박스/원통 지오메트리를 행렬로 반복 */
    var UNIT_BOX = new T.BoxGeometry(1, 1, 1);
    var UNIT_CYL = new T.CylinderGeometry(0.5, 0.5, 1, 8, 1, false);
    function kit(geo, mat, list, shadow) {
      if (!list.length) return null;
      var im = new T.InstancedMesh(geo, mat, list.length);
      var d = new T.Object3D(); d.rotation.order = 'YXZ';
      for (var i = 0; i < list.length; i++) {
        var o = list[i];
        d.position.set(o.p[0], o.p[1], o.p[2]);
        d.rotation.set(o.r ? o.r[0] : 0, o.r ? o.r[1] : 0, o.r ? o.r[2] : 0);
        var s = o.s || [1, 1, 1]; d.scale.set(s[0], s[1], s[2]);
        d.updateMatrix(); im.setMatrixAt(i, d.matrix);
      }
      im.instanceMatrix.needsUpdate = true; im.castShadow = !!shadow; im.receiveShadow = true;
      im.frustumCulled = false; root.add(im); return im;
    }

    /* =================================================================
       구조물
       ================================================================= */
    var matStone = function () { return pbr('stone', { color: 0xcfc9ba, nscale: 1.5 }); };
    var matWood = function () { return pbr('wood', { color: 0xd8c4a4, rough: 0.86, nscale: 1.3 }); };
    /* GIGA P2 · 지붕 PBR 질감 보강 — 대비 보정 텍스처 + 강한 노멀 + 낮아진 러프니스로 타일 결·초가 결이 살아나게 */
    var matTileRoof = function () { return pbr('tile', { color: 0xf2ded2, rough: 0.76, nscale: 2.0, env: 0.55 }); };
    var matTileCone = function () { return pbr('tile', { color: 0xf2ded2, double: true, rough: 0.76, nscale: 2.0, env: 0.55 }); };
    var matThatchCone = function () { return pbr('thatch', { color: 0xe9c68a, double: true, rough: 0.94, nscale: 1.9, env: 0.32 }); };
    var matThatch = function () { return pbr('thatch', { color: 0xe9c68a, rough: 0.94, nscale: 1.9, env: 0.32 }); };
    var matPlaster = function () { return pbr('plaster', { color: 0xffecd2, rough: 0.92, nscale: 1.5 }); };
    var matMossy = function () { return pbr('mossy', { color: 0xb9c2a4, nscale: 1.5 }); };
    /* 기존 PBR 재질 계열(map+normal)을 색조만 바꿔 재사용 — 셰이더 프로그램 수를 늘리지 않는다 */
    var matDark = function () { return pbr('wood', { color: 0x35281c, rough: 0.92 }); };
    var matLinen = function () { return pbr('plaster', { color: 0xf1e4c8, rough: 0.96, double: true }); };
    var matWater = function () { return pbr('plaster', { color: 0x2b6684, rough: 0.07, metal: 0.12, env: 1.5 }); };
    var matBrass = function () { return pbr('wood', { color: 0xd9b25c, rough: 0.24, metal: 0.88, env: 1.5 }); };

    /* ---- D1 우물 「바람의 샘」 ---- */
    function well(x, z) {
      var gy = TH(x, z);
      cyl(matStone(), 1.16, 1.24, 0.86, x, gy + 0.43, z, 16, 1.5, true);
      cyl(matStone(), 1.27, 1.27, 0.12, x, gy + 0.9, z, 16, 1.5, true);
      var wg = new T.CircleGeometry(0.97, 20); wg.rotateX(-PI / 2);
      mesh(wg, matWater(), x, gy + 0.74, z, 0, 0, 0, false);
      box(matWood(), 0.15, 2.55, 0.15, x - 0.96, gy + 1.27, z, 0, 1.2, true);
      box(matWood(), 0.15, 2.55, 0.15, x + 0.96, gy + 1.27, z, 0, 1.2, true);
      box(matWood(), 2.3, 0.14, 0.14, x, gy + 2.5, z, 0, 1.2, true);
      box(matTileRoof(), 0.92, 0.09, 2.7, x - 0.66, gy + 2.36, z, 0, 1.6, true, 0, 0.62);
      box(matTileRoof(), 0.92, 0.09, 2.7, x + 0.66, gy + 2.36, z, 0, 1.6, true, 0, -0.62);
      box(matWood(), 0.12, 0.3, 0.12, x, gy + 2.74, z + 1.3, 0, 1.0, false);
      box(matWood(), 0.12, 0.3, 0.12, x, gy + 2.74, z - 1.3, 0, 1.0, false);
      cyl(matBrass(), 0.14, 0.14, 0.08, x, gy + 2.34, z, 10, 1.0, false).rotation.z = PI / 2;
      cyl(matWood(), 0.17, 0.15, 0.26, x + 0.3, gy + 1.55, z + 0.1, 10, 1.0, false);
      ctx.colCyl(x, z, 1.3, gy, gy + 1.0, 'giga-well');
    }
    /* ---- D1 시장 안내판 ---- */
    function signboard(x, z, ry) {
      var gy = TH(x, z);
      box(matWood(), 0.11, 1.55, 0.11, x, gy + 0.78, z, ry, 1.0, true);
      box(matWood(), 1.32, 0.74, 0.07, x, gy + 1.56, z, ry, 1.2, true);
      box(matDark(), 1.08, 0.5, 0.02, x + sin(ry) * 0.045, gy + 1.56, z + cos(ry) * 0.045, ry, 1.0, false);
      colBox(x, z, 1.4, 0.3, gy, gy + 1.9, ry, 'giga-sign');
    }
    /* ---- D2 시장 종루 「바람의 시계탑」 ---- */
    function belltower(x, z) {
      var gy = TH(x, z);
      box(matStone(), 4.1, 0.5, 4.1, x, gy + 0.25, z, 0, 2.0, true);
      box(matStone(), 3.6, 4.4, 3.6, x, gy + 2.7, z, 0, 2.0, true);
      box(matWood(), 3.15, 3.0, 3.15, x, gy + 6.4, z, 0, 1.8, true);
      [[-1.45, -1.45], [1.45, -1.45], [-1.45, 1.45], [1.45, 1.45]].forEach(function (p) {
        box(matWood(), 0.24, 3.1, 0.24, x + p[0], gy + 6.4, z + p[1], 0, 1.2, true);
      });
      var roof = cone(matTileCone(), 2.85, 3.0, x, gy + 9.4, z, 4, PI / 4, 1.8, true);
      roof.rotation.y = PI / 4;
      cyl(matBrass(), 0.44, 0.3, 0.72, x, gy + 6.6, z, 12, 1.0, false);
      cyl(matDark(), 0.05, 0.05, 1.1, x, gy + 5.95, z, 6, 1.0, false);
      box(matDark(), 0.14, 2.2, 1.5, x + 1.83, gy + 1.35, z, 0, 1.0, false);
      box(matWood(), 1.6, 0.18, 0.6, x + 2.0, gy + 2.75, z, 0, 1.4, true);
      box(matPlaster(), 0.1, 2.8, 0.5, x + 1.79, gy + 5.4, z, 0, 1.4, false);
      ctx.colBox(x - 1.85, z - 1.85, x + 1.85, z + 1.85, gy, gy + 10.6, 'giga-belltower');
    }
    /* ---- D2 바람잡이 여관 (-20, 34) 8×12 · 정면 +X ---- */
    function inn(x, z) {
      var gy = TH(x, z);
      box(matStone(), 8.4, 0.6, 12.4, x, gy + 0.3, z, 0, 2.2, true);
      box(matPlaster(), 8.0, 2.7, 12.0, x, gy + 1.35 + 0.3, z, 0, 2.4, true);
      box(matWood(), 8.15, 2.3, 12.15, x, gy + 3.0 + 1.15 + 0.3, z, 0, 2.2, true);
      var eave = gy + 5.6;
      box(matTileRoof(), 5.2, 0.24, 13.0, x - 2.07, eave + 1.28, z, 0, 2.2, true, 0, 0.506);
      box(matTileRoof(), 5.2, 0.24, 13.0, x + 2.07, eave + 1.28, z, 0, 2.2, true, 0, -0.506);
      gable(matWood(), 8.0, 2.25, x, gy + 5.6, z + 6.08, 0, 0.2);
      gable(matWood(), 8.0, 2.25, x, gy + 5.6, z - 6.08, 0, 0.2);
      /* 현관 포치 (+X) */
      box(matWood(), 1.9, 0.16, 3.4, x + 4.9, gy + 2.95, z, 0, 1.6, true, 0, 0.12);
      box(matWood(), 0.16, 2.75, 0.16, x + 5.7, gy + 1.4, z - 1.5, 0, 1.2, true);
      box(matWood(), 0.16, 2.75, 0.16, x + 5.7, gy + 1.4, z + 1.5, 0, 1.2, true);
      box(matDark(), 0.14, 2.15, 1.35, x + 4.04, gy + 1.42, z, 0, 1.2, false);
      box(matDark(), 0.12, 1.15, 1.1, x + 4.06, gy + 4.1, z - 3.4, 0, 1.2, false);
      box(matDark(), 0.12, 1.15, 1.1, x + 4.06, gy + 4.1, z + 3.4, 0, 1.2, false);
      box(matWood(), 0.14, 1.35, 1.3, x + 4.06, gy + 4.1, z - 3.4, 0, 1.2, false);
      box(matWood(), 0.14, 1.35, 1.3, x + 4.06, gy + 4.1, z + 3.4, 0, 1.2, false);
      box(matStone(), 0.95, 2.9, 0.95, x - 2.4, gy + 5.6, z - 3.6, 0, 1.6, true);   /* 굴뚝 */
      box(matWood(), 1.7, 0.14, 0.14, x + 4.9, gy + 3.02, z - 1.5, 0, 1.2, false);
      box(matWood(), 1.7, 0.14, 0.14, x + 4.9, gy + 3.02, z + 1.5, 0, 1.2, false);
      ctx.colBox(x - 4.0, z - 6.0, x + 4.0, z + 6.0, gy, gy + 7.6, 'giga-inn');
      ctx.colBox(x + 4.0, z - 1.6, x + 5.75, z + 1.6, gy, gy + 3.0, 'giga-inn-porch');
    }
    /* ---- D2 불꽃 대장간 (15.4, 30.4) 8×7 · 정면 -X ---- */
    function smithy(x, z) {
      var gy = TH(x, z);
      box(matStone(), 8.6, 0.5, 7.6, x, gy + 0.25, z, 0, 2.0, true);
      box(matStone(), 8.0, 3.4, 7.0, x, gy + 1.95, z, 0, 2.0, true);
      box(matWood(), 8.2, 0.45, 7.2, x, gy + 3.85, z, 0, 1.8, true);
      var eave = gy + 4.05;
      box(matThatch(), 4.5, 0.3, 7.7, x - 1.85, eave + 1.0, z, 0, 1.8, true, 0, 0.561);
      box(matThatch(), 4.5, 0.3, 7.7, x + 1.85, eave + 1.0, z, 0, 1.8, true, 0, -0.561);
      gable(matWood(), 7.0, 2.15, x, eave, z + 3.55, 0, 0.2);
      gable(matWood(), 7.0, 2.15, x, eave, z - 3.55, 0, 0.2);
      box(matStone(), 0.95, 3.6, 0.95, x + 2.6, gy + 5.0, z - 1.6, 0, 1.6, true);   /* 굴뚝 */
      /* 화덕 입구 (주황 발광) + 문 */
      box(pbr('wood', { color: 0xff7a2a, emissive: 0xff6a18, emissiveIntensity: 2.4, rough: 0.6 }), 0.12, 1.15, 1.5, x - 4.03, gy + 1.35, z + 1.5, 0, 1.0, false);
      box(matDark(), 0.12, 2.05, 1.4, x - 4.03, gy + 1.3, z - 1.5, 0, 1.0, false);
      /* 모루 · 도끼 걸이 */
      box(matDark(), 0.5, 0.62, 0.28, x - 4.75, gy + 0.31, z + 2.4, 0.2, 1.0, false);
      box(matWood(), 0.14, 0.14, 1.9, x - 4.1, gy + 2.75, z - 2.4, 0, 1.0, false);
      ctx.colBox(x - 4.0, z - 3.5, x + 4.0, z + 3.5, gy, gy + 5.6, 'giga-smithy');
    }
    /* ---- D2 밀과 소금 (15.0, 42.6) 7×6 · 정면 -X ---- */
    function bakery(x, z) {
      var gy = TH(x, z);
      box(matStone(), 7.4, 0.45, 6.4, x, gy + 0.22, z, 0, 2.0, true);
      box(matPlaster(), 7.0, 3.0, 6.0, x, gy + 1.95, z, 0, 2.2, true);
      box(matWood(), 7.15, 0.4, 6.15, x, gy + 3.65, z, 0, 1.8, true);
      var eave = gy + 3.85;
      box(matTileRoof(), 4.0, 0.24, 6.7, x - 1.62, eave + 0.86, z, 0, 1.8, true, 0, 0.53);
      box(matTileRoof(), 4.0, 0.24, 6.7, x + 1.62, eave + 0.86, z, 0, 1.8, true, 0, -0.53);
      gable(matPlaster(), 6.0, 1.85, x, eave, z + 3.05, 0, 0.2);
      gable(matPlaster(), 6.0, 1.85, x, eave, z - 3.05, 0, 0.2);
      /* 처마 차양 진열대 (-X) */
      box(matWood(), 1.7, 0.14, 4.2, x - 4.3, gy + 2.72, z, 0, 1.4, true, 0, 0.1);
      box(matWood(), 0.14, 2.6, 0.14, x - 5.0, gy + 1.3, z - 1.9, 0, 1.2, true);
      box(matWood(), 0.14, 2.6, 0.14, x - 5.0, gy + 1.3, z + 1.9, 0, 1.2, true);
      box(matWood(), 0.8, 0.9, 3.6, x - 4.2, gy + 0.45, z, 0, 1.4, true);
      box(matDark(), 0.12, 2.05, 1.2, x - 3.53, gy + 1.3, z - 0.4, 0, 1.0, false);
      box(matStone(), 0.9, 2.6, 0.9, x + 2.2, gy + 4.4, z + 1.4, 0, 1.6, true);
      ctx.colBox(x - 3.5, z - 3.0, x + 3.5, z + 3.0, gy, gy + 5.0, 'giga-bakery');
      ctx.colBox(x - 4.6, z - 2.1, x - 3.5, z + 2.1, gy, gy + 1.0, 'giga-bakery-stall');
    }
    /* ---- D2 시장 노점 10채 (인스턴스 키트) ---- */
    function stalls() {
      var LZ = [20.5, 26.0, 31.5, 37.0, 42.5], RZ = [22.8, 28.3, 33.8, 39.3, 44.8];
      var posts = [], counters = [], shelves = [], awnings = [], bars = [];
      function addStall(x, z, ry) {
        var gy = TH(x, z), c = cos(ry), s = sin(ry);
        function wp(lx, lz) { return [x + lx * c + lz * s, z - lx * s + lz * c]; }
        [[-1.42, -0.72], [1.42, -0.72], [-1.42, 0.72], [1.42, 0.72]].forEach(function (p) {
          var w = wp(p[0], p[1]); posts.push({ p: [w[0], gy + 1.25, w[1]], r: [0, ry, 0], s: [0.1, 2.5, 0.1] });
        });
        var wc = wp(0, 0.42); counters.push({ p: [wc[0], gy + 0.475, wc[1]], r: [0, ry, 0], s: [2.72, 0.95, 0.78] });
        var ws = wp(0, -0.68); shelves.push({ p: [ws[0], gy + 0.92, ws[1]], r: [0, ry, 0], s: [2.72, 0.52, 0.34] });
        var wa = wp(0, 0.12); awnings.push({ p: [wa[0], gy + 2.44, wa[1]], r: [0.26, ry, 0], s: [3.3, 0.08, 2.35] });
        var wb = wp(0, 0.86); bars.push({ p: [wb[0], gy + 2.12, wb[1]], r: [0, ry, 0], s: [3.0, 0.1, 0.1] });
        colBox(x, z, 3.05, 1.85, gy, gy + 2.55, ry, 'giga-stall');
      }
      LZ.forEach(function (z) { addStall(-7.0, z, PI / 2); });
      RZ.forEach(function (z) { addStall(7.0, z, -PI / 2); });
      kit(UNIT_BOX, matWood(), posts.concat(bars), true);
      kit(UNIT_BOX, matWood(), counters.concat(shelves), true);
      kit(UNIT_BOX, matLinen(), awnings, true);
    }
    /* ---- D3 천년 고목 「길의 어머니」 기단 ---- */
    function greatTreeBase(x, z) {
      var gy = TH(x, z);
      cyl(matStone(), 2.72, 2.92, 0.42, x, gy + 0.21, z, 22, 1.6, true);
      cyl(matStone(), 2.3, 2.4, 0.62, x, gy + 0.31, z, 22, 1.6, true);
      var sg = new T.CircleGeometry(2.28, 22); sg.rotateX(-PI / 2);
      mesh(sg, pbr('soil', { color: 0x6e5c46, rough: 1.0 }), x, gy + 0.63, z, 0, 0, 0, false);
      ctx.colCyl(x, z, 2.9, gy, gy + 0.7, 'giga-greattree');
    }
    /* ---- D4 풍차 「하늘 밀방아」 (-82, 53) — 회전 날개 ---- */
    function windmill(x, z) {
      var gy = TH(x, z);
      cyl(matStone(), 3.15, 3.35, 0.7, x, gy + 0.35, z, 16, 2.0, true);
      cyl(matPlaster(), 1.82, 2.82, 11.0, x, gy + 0.7 + 5.5, z, 16, 2.2, true);
      cyl(matWood(), 2.0, 2.0, 0.35, x, gy + 11.75, z, 16, 1.6, true);
      var cap = cone(matThatchCone(), 2.35, 2.7, x, gy + 11.9 + 1.35, z, 16, 0, 2.2, true);
      box(matDark(), 0.15, 2.0, 1.05, x + 1.62, gy + 5.4, z + 0.9, 0, 1.2, false, 0, 0);
      cyl(matBrass(), 0.2, 0.2, 0.32, x, gy + 1.05, z + 2.35, 10, 1.0, false);
      /* 날개 회전축 — 농장 길·계곡 쪽(동남)을 향함 */
      var ry = 1.35;
      var hub = new T.Group();
      hub.position.set(x + sin(ry) * 2.55, gy + 10.4, z + cos(ry) * 2.55);
      hub.rotation.y = ry; root.add(hub);
      cyl(matWood(), 0.26, 0.3, 0.8, 0, 0, 0, 10, 1.0, false, hub).rotation.x = PI / 2;
      var rotor = new T.Group(); hub.add(rotor);
      var sparM = matWood(), sailM = matLinen();
      for (var k = 0; k < 4; k++) {
        var arm = new T.Group(); arm.rotation.z = k * PI / 2; rotor.add(arm);
        var sp = new T.Mesh(tileBox(new T.BoxGeometry(0.2, 8.6, 0.14), 0.2, 8.6, 0.14, 2.0), sparM);
        sp.position.set(0, 4.3, 0); sp.castShadow = true; arm.add(sp);
        var sl = new T.Mesh(new T.BoxGeometry(1.5, 6.4, 0.06), sailM);
        sl.position.set(0.86, 4.6, 0.03); sl.castShadow = true; arm.add(sl);
        for (var b = 0; b < 4; b++) {
          var bar = new T.Mesh(tileBox(new T.BoxGeometry(1.55, 0.09, 0.09), 1.55, 0.09, 0.09, 1.5), sparM);
          bar.position.set(0.86, 1.6 + b * 2.0, 0.07); arm.add(bar);
        }
      }
      anim.push(function (dt) { rotor.rotation.z -= 0.42 * dt; });
      ctx.colCyl(x, z, 3.0, gy, gy + 11.4, 'giga-windmill');
    }
    /* ---- D4 농가 「이삭의 집」 (-66, 64) 9×6.5 ---- */
    function farmhouse(x, z) {
      var gy = TH(x, z);
      box(matStone(), 9.4, 0.5, 6.9, x, gy + 0.25, z, 0, 2.0, true);
      box(matPlaster(), 9.0, 2.6, 6.5, x, gy + 1.55, z, 0, 2.2, true);
      box(matWood(), 9.15, 0.42, 6.65, x, gy + 3.05, z, 0, 1.8, true);
      var eave = gy + 3.25;
      box(matThatch(), 9.7, 0.3, 4.1, x, eave + 1.05, z - 1.68, 0, 1.8, true, -0.53, 0);
      box(matThatch(), 9.7, 0.3, 4.1, x, eave + 1.05, z + 1.68, 0, 1.8, true, 0.53, 0);
      gable(matPlaster(), 6.5, 1.95, x + 4.58, eave, z, PI / 2, 0.2);
      gable(matPlaster(), 6.5, 1.95, x - 4.58, eave, z, PI / 2, 0.2);
      /* 현관 포치 (+Z) */
      box(matThatch(), 3.6, 0.18, 2.1, x + 0.2, gy + 2.9, z + 4.15, 0, 1.6, true, 0.16, 0);
      box(matWood(), 0.15, 2.7, 0.15, x - 1.4, gy + 1.35, z + 4.9, 0, 1.2, true);
      box(matWood(), 0.15, 2.7, 0.15, x + 1.8, gy + 1.35, z + 4.9, 0, 1.2, true);
      box(matDark(), 1.2, 2.05, 0.12, x + 0.2, gy + 1.32, z + 3.3, 0, 1.0, false);
      box(matStone(), 0.9, 3.0, 0.9, x + 2.9, gy + 4.7, z - 1.6, 0, 1.6, true);
      ctx.colBox(x - 4.5, z - 3.25, x + 4.5, z + 3.25, gy, gy + 5.0, 'giga-farmhouse');
      ctx.colBox(x - 1.6, z + 3.25, x + 2.0, z + 5.0, gy, gy + 2.9, 'giga-farmhouse-porch');
    }
    /* ---- D4 곡물 창고 「큰 곳간」 (-78, 71) 10×7 ---- */
    function barn(x, z) {
      var gy = TH(x, z);
      box(matStone(), 10.5, 0.6, 7.5, x, gy + 0.3, z, 0, 2.2, true);
      box(matWood(), 10.0, 3.9, 7.0, x, gy + 2.55, z, 0, 2.2, true);
      var eave = gy + 4.5;
      box(matTileRoof(), 10.8, 0.28, 4.55, x, eave + 1.18, z - 1.86, 0, 2.0, true, -0.56, 0);
      box(matTileRoof(), 10.8, 0.28, 4.55, x, eave + 1.18, z + 1.86, 0, 2.0, true, 0.56, 0);
      gable(matWood(), 7.0, 2.2, x + 5.05, eave, z, PI / 2, 0.22);
      gable(matWood(), 7.0, 2.2, x - 5.05, eave, z, PI / 2, 0.22);
      /* 큰 문 (+Z) + 문틀 */
      box(matDark(), 3.2, 3.1, 0.14, x, gy + 1.75, z + 3.52, 0, 1.6, false);
      box(matWood(), 0.2, 3.3, 0.22, x - 1.66, gy + 1.85, z + 3.55, 0, 1.2, true);
      box(matWood(), 0.2, 3.3, 0.22, x + 1.66, gy + 1.85, z + 3.55, 0, 1.2, true);
      box(matWood(), 3.5, 0.22, 0.22, x, gy + 3.52, z + 3.55, 0, 1.2, true);
      ctx.colBox(x - 5.0, z - 3.5, x + 5.0, z + 3.5, gy, gy + 6.0, 'giga-barn');
    }
    /* ---- 범용 오두막/병영/보트창고 ---- */
    function hut(x, z, w, d, h, wallKey, roofKey, opts) {
      opts = opts || {};
      var gy = TH(x, z);
      var wallM = wallKey === 'wood' ? matWood() : wallKey === 'plaster' ? matPlaster() : wallKey === 'stone' ? matStone() : matWood();
      var roofM = roofKey === 'tile' ? matTileRoof() : roofKey === 'thatch' ? matThatch() : matWood();
      box(matStone(), w + 0.4, 0.4, d + 0.4, x, gy + 0.2, z, 0, 2.0, true);
      box(wallM, w, h - 0.4, d, x, gy + 0.4 + (h - 0.4) / 2, z, 0, 2.1, true);
      var eave = gy + h;
      var half = d / 2, rise = (opts.rise || 1.7), sl = Math.atan2(rise, half), slLen = sqrt(half * half + rise * rise) + 0.5;
      box(roofM, w + 0.7, 0.26, slLen, x, eave + rise / 2 + 0.08, z - half / 2, 0, 1.8, true, -sl, 0);
      box(roofM, w + 0.7, 0.26, slLen, x, eave + rise / 2 + 0.08, z + half / 2, 0, 1.8, true, sl, 0);
      gable(wallM, d, rise - 0.05, x + w / 2 + 0.02, eave, z, PI / 2, 0.18);
      gable(wallM, d, rise - 0.05, x - w / 2 - 0.02, eave, z, PI / 2, 0.18);
      var dir = opts.front === 'x' ? 0 : 1;   /* 1: +Z 문, 0: +X 문 */
      if (dir) { box(matDark(), Math.min(1.4, w * 0.36), 2.0, 0.12, x, gy + 1.2, z + d / 2 + 0.02, 0, 1.0, false); }
      else { box(matDark(), 0.12, 2.0, Math.min(1.4, d * 0.36), x + w / 2 + 0.02, gy + 1.2, z, 0, 1.0, false); }
      colBox(x, z, w, d, gy, gy + h + rise * 0.8, 0, 'giga-hut');
    }
    /* ---- D5 잊힌 원형 제단 「달의 반지」 ---- */
    function ruins(x, z) {
      var gy = TH(x, z);
      var hs = [4.4, 4.4, 1.7, 4.4, 4.4, 2.3, 4.4, 4.4];
      for (var k = 0; k < 8; k++) {
        var a = k * PI / 4 + PI / 8;
        var px = x + cos(a) * 6.5, pz = z + sin(a) * 6.5, h = hs[k];
        box(matStone(), 1.05, 0.34, 1.05, px, gy + 0.17, pz, a, 1.4, true);
        cyl(matStone(), 0.4, 0.47, h, px, gy + 0.34 + h / 2, pz, 12, 1.6, true);
        if (h > 4) box(matStone(), 1.05, 0.28, 1.05, px, gy + 0.34 + h + 0.14, pz, a, 1.4, true);
        ctx.colCyl(px, pz, 0.58, gy, gy + 0.34 + h, 'giga-ruin-col');
      }
      cyl(matStone(), 2.15, 2.3, 0.52, x, gy + 0.26, z, 20, 1.6, true);
      var sg = new T.CircleGeometry(1.6, 20); sg.rotateX(-PI / 2);
      mesh(sg, matMossy(), x, gy + 0.53, z, 0, 0, 0, false);
      ctx.colCyl(x, z, 2.35, gy, gy + 0.6, 'giga-ruin-altar');
      /* 룬 석판 6 */
      for (var r = 0; r < 6; r++) {
        var ra = r * PI / 3 + 0.3, rx = x + cos(ra) * 4.2, rz = z + sin(ra) * 4.2;
        box(matMossy(), 1.15, 0.95, 0.24, rx, gy + 0.48, rz, PI / 2 - ra, 1.2, true, 0.06, 0);
        ctx.colCyl(rx, rz, 0.5, gy, gy + 0.95, 'giga-rune');
      }
      /* 무너진 담 3면 (동쪽은 길로 열림) */
      box(matMossy(), 11.0, 2.7, 0.95, x, gy + 1.35, z - 7.6, 0, 1.8, true);
      box(matMossy(), 0.95, 1.7, 11.0, x - 7.6, gy + 0.85, z, 0, 1.8, true);
      box(matMossy(), 11.0, 1.55, 0.95, x, gy + 0.78, z + 7.4, 0, 1.8, true);
      box(matMossy(), 0.95, 2.3, 4.2, x + 7.6, gy + 1.15, z - 3.4, 0, 1.8, true);
      ctx.colBox(x - 5.5, z - 8.1, x + 5.5, z - 7.1, gy, gy + 2.7, 'giga-ruinwall');
      ctx.colBox(x - 8.1, z - 5.5, x - 7.1, z + 5.5, gy, gy + 1.7, 'giga-ruinwall');
      ctx.colBox(x - 5.5, z + 6.9, x + 5.5, z + 7.9, gy, gy + 1.55, 'giga-ruinwall');
      ctx.colBox(x + 7.1, z - 5.5, x + 8.1, z - 1.3, gy, gy + 2.3, 'giga-ruinwall');
    }
    /* ---- D6 성채 병영 · 깃발 ---- */
    function castleBits() {
      hut(-12.5, -92, 7.0, 5.0, 4.0, 'wood', 'thatch', { front: 'x', rise: 1.6 });
      hut(12.5, -92, 7.0, 5.0, 4.0, 'wood', 'thatch', { front: 'x', rise: 1.6 });
      var flags = [[-5.2, -71.5], [-9, -82], [9, -82], [-9, -97], [9, -97], [-17, -86], [17, -86], [5.4, -103.4]];
      var cols = [0x2f5fb0, 0xd9a53a];
      flags.forEach(function (p, i) {
        var gy = TH(p[0], p[1]);
        cyl(matWood(), 0.07, 0.09, 4.4, p[0], gy + 2.2, p[1], 8, 1.0, true);
        var fg = new T.PlaneGeometry(1.15, 0.62, 1, 1);
        fg.translate(0.58, 0, 0);
        var fm = pbr('thatch', { color: cols[i % 2], rough: 0.88, double: true });
        var fl = new T.Mesh(fg, fm); fl.position.set(p[0], gy + 4.05, p[1]); fl.rotation.y = 0.5 + i * 0.3;
        root.add(fl);
        (function (m, ph) { anim.push(function (dt, t) { m.rotation.y = ph + sin(t * 1.7 + ph * 3) * 0.22; }); })(fl, 0.5 + i * 0.3);
      });
    }
    /* ---- D8 하늘 거울 전망탑 「바람의 눈」 (78, 40) ---- */
    function watchtower(x, z) {
      var gy = TH(x, z);
      cyl(matStone(), 3.7, 3.95, 0.85, x, gy + 0.42, z, 18, 2.0, true);
      cyl(matStone(), 2.15, 3.25, 11.3, x, gy + 0.85 + 5.65, z, 18, 2.2, true);
      cyl(matWood(), 4.5, 4.5, 0.36, x, gy + 12.35, z, 20, 1.8, true);
      /* 난간 기둥 14 + 두 줄 고리 */
      var posts = [];
      for (var k = 0; k < 14; k++) {
        var a = k / 14 * PI * 2;
        posts.push({ p: [x + cos(a) * 4.25, gy + 13.0, z + sin(a) * 4.25], r: [0, a, 0], s: [0.11, 0.95, 0.11] });
      }
      kit(UNIT_BOX, matWood(), posts, false);
      [13.46, 13.02].forEach(function (yy) {
        var tg = new T.TorusGeometry(4.25, 0.05, 5, 28); tg.rotateX(PI / 2);
        mesh(tg, matWood(), x, gy + yy, z, 0, 0, 0, false);
      });
      /* 지붕 + 6기둥 */
      var p2 = [];
      for (var j = 0; j < 6; j++) { var b = j / 6 * PI * 2; p2.push({ p: [x + cos(b) * 2.5, gy + 14.6, z + sin(b) * 2.5], r: [0, b, 0], s: [0.14, 2.5, 0.14] }); }
      kit(UNIT_BOX, matWood(), p2, false);
      cone(matThatchCone(), 3.3, 2.3, x, gy + 15.9 + 1.15, z, 18, 0, 2.0, true);
      /* 청동 거울 원판 */
      var mg = new T.CylinderGeometry(1.1, 1.1, 0.14, 22); mg.rotateX(PI / 2);
      var mm = mesh(mg, matBrass(), x - 0.9, gy + 13.6, z + 1.0, 0, 0, 0, false);
      mm.rotation.order = 'YXZ'; mm.rotation.set(-0.85, -0.6, 0);
      ctx.colCyl(x, z, 3.35, gy, gy + 12.5, 'giga-watchtower');
    }
    /* ---- D8 호수 부두 3런 + 건조대 ---- */
    function piers() {
      var LAKE = V.gigaLake || { x: 104, z: 62, r: 18.4 };
      var planks = [], posts = [], rails = [];
      var planksM = pbr('wood', { color: 0xb69a74, rough: 0.9 });
      [53.5, 57.5, 61.5].forEach(function (z) {
        var dz = z - LAKE.z;
        var dx = sqrt(Math.max(1, LAKE.r * LAKE.r - dz * dz));
        var x0 = LAKE.x - dx;              /* 서쪽 물가 */
        var xc = x0 + 3.4;
        for (var i = 0; i < 17; i++) {
          var px = xc - 4.3 + i * 0.535;
          planks.push({ p: [px, 1.0, z], r: [0, 0, 0], s: [0.49, 0.13, 2.05] });
        }
        for (var j = 0; j < 4; j++) {
          var qx = x0 + 0.4 + j * 2.35;
          posts.push({ p: [qx, 0.72, z - 0.86], r: [0, 0, 0], s: [0.17, 1.9, 0.17] });
          posts.push({ p: [qx, 0.72, z + 0.86], r: [0, 0, 0], s: [0.17, 1.9, 0.17] });
        }
        rails.push({ p: [xc, 1.35, z - 0.86], r: [0, 0, 0], s: [8.9, 0.11, 0.11] });
        rails.push({ p: [xc, 1.35, z + 0.86], r: [0, 0, 0], s: [8.9, 0.11, 0.11] });
      });
      kit(UNIT_BOX, planksM, planks, false);
      kit(UNIT_BOX, matWood(), posts.concat(rails), false);
      /* 물고기 건조대 2 */
      [[83.0, 52.4, 0.5], [82.2, 56.2, 1.2]].forEach(function (r) {
        var gy = TH(r[0], r[1]), c = cos(r[2]), s = sin(r[2]);
        [-0.9, 0.9].forEach(function (o) {
          var px = r[0] - o * s, pz = r[1] + o * c;
          box(matWood(), 0.12, 1.9, 0.12, px, gy + 0.95, pz, 0, 1.0, false);
        });
        [1.15, 1.6, 1.82].forEach(function (yy) { box(matWood(), 2.1, 0.08, 0.08, r[0], gy + yy, r[1], r[2], 1.0, false); });
        colBox(r[0], r[1], 2.1, 0.5, gy, gy + 1.9, r[2], 'giga-rack');
      });
    }
    /* ---- D4 울타리 (목초지 링 + 농장 길 양편) ---- */
    function fences() {
      var posts = [], rails = [];
      function ringFence(cx, cz, rr, n) {
        var pts = [];
        for (var k = 0; k < n; k++) { var a = k / n * PI * 2; pts.push([cx + cos(a) * rr, cz + sin(a) * rr]); }
        for (var i = 0; i < n; i++) {
          var p = pts[i], q = pts[(i + 1) % n];
          var gy = TH(p[0], p[1]);
          posts.push({ p: [p[0], gy + 0.6, p[1]], r: [0, 0, 0], s: [0.17, 1.2, 0.17] });
          var mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          var ry = Math.atan2(q[0] - p[0], q[1] - p[1]);
          var gy2 = TH(mx, mz);
          rails.push({ p: [mx, gy2 + 0.98, mz], r: [0, ry, 0], s: [0.09, 0.12, len] });
          rails.push({ p: [mx, gy2 + 0.55, mz], r: [0, ry, 0], s: [0.09, 0.11, len] });
        }
      }
      ringFence(-64, 74, 10.5, 32);
      /* 농장 길 양편 : g-farm 후반부 폴리라인을 따라 */
      var fp = [[-50, 21], [-56, 31], [-62, 40.5], [-66, 46.6], [-68, 54]];
      for (var s = 0; s < fp.length - 1; s++) {
        var ax = fp[s][0], az = fp[s][1], bx = fp[s + 1][0], bz = fp[s + 1][1];
        var L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
        var steps = Math.max(2, Math.round(L / 2.6));
        for (var side = -1; side <= 1; side += 2) {
          var prev = null;
          for (var i = 0; i <= steps; i++) {
            var tt = i / steps, px = ax + (bx - ax) * tt + nx * 2.5 * side, pz = az + (bz - az) * tt + nz * 2.5 * side;
            var gy = TH(px, pz);
            posts.push({ p: [px, gy + 0.55, pz], r: [0, 0, 0], s: [0.15, 1.1, 0.15] });
            if (prev) {
              var mx2 = (px + prev[0]) / 2, mz2 = (pz + prev[1]) / 2, l2 = Math.hypot(px - prev[0], pz - prev[1]);
              rails.push({ p: [mx2, gy + 0.86, mz2], r: [0, Math.atan2(px - prev[0], pz - prev[1]), 0], s: [0.08, 0.1, l2] });
            }
            prev = [px, pz];
          }
        }
      }
      kit(UNIT_BOX, matWood(), posts, false);
      kit(UNIT_BOX, matWood(), rails, false);
    }
    /* ---- D4 밀밭 3구획 (바람에 흔들리는 인스턴스) ---- */
    function wheat() {
      var FIELDS = [[-56, 70, 7.2, 4.7, 300], [-84, 76, 6.2, 4.0, 250], [-90, 66, 5.2, 3.6, 200]];
      var pos = [], col = [], uv = [], idx = [];
      var angs = [0, PI / 3, 2 * PI / 3];
      for (var a = 0; a < 3; a++) {
        var c = cos(angs[a]), s = sin(angs[a]);
        var bt = 0.055, tp = 0.028, hgt = 1.05;
        var corners = [[-bt, 0], [bt, 0], [tp, hgt], [-tp, hgt]];
        for (var k = 0; k < 4; k++) {
          var cx = corners[k][0], cy = corners[k][1];
          pos.push(cx * c, cy, cx * s);
          col.push(cy > 0.5 ? 0.74 : 0.36, cy > 0.5 ? 0.58 : 0.46, cy > 0.5 ? 0.22 : 0.15);
          uv.push(k === 0 || k === 3 ? 0 : 1, cy > 0.5 ? 1 : 0);
        }
        var b = a * 4;
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      var wm = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.88, metalness: 0.0, side: T.DoubleSide });
      try {
        wm.onBeforeCompile = function (sh) {
          sh.uniforms.uWindT = windU;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWindT;');
          sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float wph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;\n float wamp = pow(clamp(position.y / 1.05, 0.0, 1.0), 1.45);\n transformed.x += (sin(uWindT * 1.8 + wph) + 0.35 * sin(uWindT * 3.4 + wph * 1.7)) * 0.14 * wamp;\n transformed.z += cos(uWindT * 1.35 + wph * 0.8) * 0.055 * wamp;\n#endif');
        };
        wm.customProgramCacheKey = function () { return 'giga-wheat-wind'; };
      } catch (e) { console.warn('[giga] wheat wind disabled', e); }
      var all = [];
      FIELDS.forEach(function (F, fi) {
        var gy = TH(F[0], F[1]);
        var sg = new T.BoxGeometry(F[2] * 2, 0.07, F[3] * 2);
        var soil = pbr('soil', { color: 0x8a7458, rough: 1.0 });
        var sm = mesh(tileBox(sg, F[2] * 2, 0.07, F[3] * 2, 3.0), soil, F[0], gy + 0.035, F[1], 0, 0, 0, false);
        var rnd = gigaRnd(4400 + fi);
        for (var i = 0; i < F[4]; i++) {
          var x = F[0] + (rnd() * 2 - 1) * (F[2] - 0.25), z = F[1] + (rnd() * 2 - 1) * (F[3] - 0.25);
          all.push({ p: [x, gy + 0.05, z], r: [0, rnd() * PI * 2, (rnd() - 0.5) * 0.12], s: [0.9, 0.86 + rnd() * 0.32, 0.9] });
        }
      });
      var im = kit(geo, wm, all, false);
      if (im) im.receiveShadow = false;
    }
    function gigaRnd(seed) { var a = seed | 0; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

    /* ---- D7 신목 「쌍둥이 자카란다」 분홍 꽃 canopy ---- */
    function blossoms() {
      var rnd = gigaRnd(7700);
      var list = [];
      var trees = [[70.5, -62.5, 2.25, 0.4], [82.0, -53.5, 2.05, 2.9]];
      trees.forEach(function (tr) {
        var gy = TH(tr[0], tr[1]), sc = tr[2], ry = tr[3];
        for (var i = 0; i < 64; i++) {
          /* 돔형 수관 : 위쪽은 좁고 아래쪽은 넓게 */
          var a = rnd() * PI * 2, u = rnd();
          var rr = Math.sqrt(u) * 3.5, dome = Math.sqrt(Math.max(0.05, 1 - u * 0.82));
          var ox = Math.cos(a) * rr, oz = Math.sin(a) * rr;
          var oy = 7.0 + dome * 3.4;
          var px = tr[0] + (ox * cos(ry) + oz * sin(ry)) * sc * 0.5;
          var pz = tr[1] + (-ox * sin(ry) + oz * cos(ry)) * sc * 0.5;
          var s = (0.6 + rnd() * 0.6) * sc * 0.52;
          list.push({ p: [px, gy + oy, pz], r: [rnd(), rnd() * 3, rnd()], s: [s, s * 0.7, s] });
        }
      });
      var g = new T.IcosahedronGeometry(1, 1);
      var m = pbr('plaster', { color: 0xffb4d2, rough: 0.9, env: 0.7, emissive: 0x3a0f1e, emissiveIntensity: 0.35 });
      kit(g, m, list, false);
      /* 제단 중앙 석상（기존 gothic_statue 재사용 안 함 — 룬돌） */
    }

    function lake() {
      var lk = V.gigaLake || { x: 104, z: 62, r: 17.2, y: 0.46 };
      var g = new T.CircleGeometry(lk.r + 0.6, 56); g.rotateX(-PI / 2);
      var m = mesh(g, pbr('plaster', { color: 0x2a6482, rough: 0.06, metal: 0.14, env: 1.5 }), lk.x, lk.y, lk.z, 0, 0, 0, false);
      m.receiveShadow = false; m.renderOrder = 1;
      return m;
    }
    function buildAll() {
      lake();
      well(4.5, -2.6);
      signboard(5.8, 10.2, -0.5);
      belltower(9.6, 19.4);
      inn(-20, 34);
      smithy(15.4, 30.4);
      bakery(15.0, 42.6);
      stalls();
      greatTreeBase(0, 112);
      windmill(-82, 53);
      farmhouse(-66, 64);
      barn(-78, 71);
      hut(-60, 56, 4.0, 3.0, 2.4, 'wood', 'thatch', { front: 'x', rise: 1.15 });
      hut(88.5, -70, 5.0, 4.0, 3.2, 'wood', 'thatch', { front: 'x', rise: 1.35 });
      hut(82.0, 45.0, 5.0, 4.0, 3.6, 'wood', 'thatch', { front: 'x', rise: 1.5 });
      hut(79.5, 49.5, 5.0, 4.0, 3.6, 'wood', 'thatch', { front: 'z', rise: 1.5 });
      ruins(-78, -62);
      castleBits();
      watchtower(78, 40);
      piers();
      fences();
      wheat();
      blossoms();
    }

    ctx.onTick(function (dt, t) {
      windU.value = t;
      for (var i = 0; i < anim.length; i++) anim[i](dt, t);
    });

    return Promise.all(texJobs.map(function (j) {
      return Promise.all([loadTex('vendor/tex/' + j[1] + '_diff.jpg', true, j[2]), loadTex('vendor/tex/' + j[1] + '_nor.jpg', false)]).then(function (t) {
        TEX[j[0]] = { diff: t[0], nor: t[1] };
      });
    })).then(function () { buildAll(); });
  };
})();
