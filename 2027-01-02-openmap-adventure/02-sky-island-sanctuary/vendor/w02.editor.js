/* =====================================================================
   w02.editor.js — 02 부유 하늘섬 신전 · 꾸미기 스튜디오 (DECORATE STUDIO)
   - vendor/scene/ 의 실제 번들 PBR GLB + 같은 대리석 PBR 재질로 빚은 건축 소품 팔레트
   - 바닥 자동 스냅 배치 · 끌어서 이동 · 회전 고리(15° 스냅) · 높이 손잡이 · 크기(0.5~2.5×)
   - Undo/Redo(Ctrl+Z/Y) · 복제(Ctrl+D) · 삭제(Delete) · 그리드 스냅(G)
   - 탐험 모드 복귀 시 Box3 콜라이더 자동 갱신 · localStorage 자동 저장 · layout.json 내보내기/불러오기/초기화
   - 화면 문구는 모두 w02.config.js editor.texts ( [대괄호] 공양식 )
   ===================================================================== */
(function () {
  'use strict';
  var W = window.__world;
  if (!W || !W.host) return;
  var H = W.host, THREE = H.THREE, C = H.cfg;
  var EC = C.editor, T = EC.texts;
  var doc = document, root = doc.documentElement;
  var canvas = H.canvas, camera = H.camera, scene = H.scene;

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function fmt(str, o) { return String(str).replace(/\{(\w+)\}/g, function (m, k) { return o && o[k] !== undefined ? o[k] : m; }); }
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function qs(s, r) { return (r || doc).querySelector(s); }
  function qsa(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }

  var PAL = {};
  EC.palette.forEach(function (p) { PAL[p.id] = p; });

  /* ------------------------------------------------------------------ */
  var state = {
    active: false, armed: null, sel: null, snap: true, cat: 'all',
    items: [], uidSeq: 1, drag: null, resetArmed: 0, thumbsBuilt: false
  };
  var templates = {};
  var undoStack = [], redoStack = [], committedSnap = '[]';
  var ui = {};

  /* ------------------------------------------------------------------ */
  /*  기준 모델(템플릿)                                                   */
  /* ------------------------------------------------------------------ */
  function buildProto(def) {
    var grp = new THREE.Group();
    if (def.built === 'column') {
      grp.add(H.makeColumn('marble', 3.0, 0.30, 20));
    } else if (def.built === 'bench') {
      var seat = H.boxMesh('marble', 1.9, 0.16, 0.62); seat.position.set(0, 0.46, 0); grp.add(seat);
      var legL = H.boxMesh('marble', 0.24, 0.46, 0.56); legL.position.set(-0.70, 0.23, 0); grp.add(legL);
      var legR = H.boxMesh('marble', 0.24, 0.46, 0.56); legR.position.set(0.70, 0.23, 0); grp.add(legR);
      var back = H.boxMesh('marble', 1.9, 0.40, 0.11); back.position.set(0, 0.76, -0.30); grp.add(back);
      var postL = H.boxMesh('marble', 0.16, 0.52, 0.16); postL.position.set(-0.70, 0.66, -0.30); grp.add(postL);
      var postR = H.boxMesh('marble', 0.16, 0.52, 0.16); postR.position.set(0.70, 0.66, -0.30); grp.add(postR);
      var trim = H.boxMesh('marble', 1.98, 0.07, 0.70); trim.position.set(0, 0.575, 0); grp.add(trim);
    }
    return grp;
  }

  function loadTemplates() {
    var jobs = EC.palette.map(function (def) {
      if (def.built) {
        templates[def.id] = { def: def, proto: buildProto(def), fit: def.fit || 1 };
        return Promise.resolve();
      }
      return H.cloneModel(def.url).then(function (obj) {
        var wrap = new THREE.Group();
        obj.scale.setScalar(def.fit || 1);
        wrap.add(obj);
        wrap.updateMatrixWorld(true);
        templates[def.id] = { def: def, proto: wrap, fit: def.fit || 1 };
      }).catch(function (e) { console.warn('[studio] template', def.id, e); });
    });
    return Promise.all(jobs);
  }

  /* ------------------------------------------------------------------ */
  /*  아이템 생성 · 스냅샷 · 히스토리                                      */
  /* ------------------------------------------------------------------ */
  function makeObject(kind, s) {
    var tmpl = templates[kind]; if (!tmpl) return null;
    var obj = tmpl.proto.clone(true);
    obj.scale.setScalar(tmpl.fit * s);
    return obj;
  }
  function itemByUid(uid) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].uid === uid) return state.items[i];
    return null;
  }
  function recordOf(it) { return { kind: it.kind, x: r3(it.x), y: r3(it.y), z: r3(it.z), rot: r2(it.rot), scale: r3(it.scale) }; }
  function snapshot() { return JSON.stringify(state.items.map(recordOf)); }

  function addItemObject(rec) {
    var obj = makeObject(rec.kind, rec.scale);
    if (!obj) return null;
    obj.position.set(rec.x, rec.y, rec.z);
    obj.rotation.order = 'YXZ';
    obj.rotation.y = rec.rot * Math.PI / 180;
    obj.userData.__studioItem = true;
    scene.add(obj);
    var it = { uid: state.uidSeq++, kind: rec.kind, x: rec.x, y: rec.y, z: rec.z, rot: rec.rot, scale: rec.scale, obj: obj, collider: null };
    obj.userData.__uid = it.uid;
    obj.traverse(function (o) { o.userData.__uid = it.uid; });
    state.items.push(it);
    return it;
  }
  function removeItemObject(it) {
    if (it.obj) { scene.remove(it.obj); it.obj = null; }
    var i = state.items.indexOf(it); if (i >= 0) state.items.splice(i, 1);
  }
  function applySnapshot(json, keepSel) {
    var arr = []; try { arr = JSON.parse(json) || []; } catch (e) { arr = []; }
    // 선택 항목은 같은 순번으로 이어 유지 (Undo/Redo 뒤에도 기즈모 유지)
    var prevIdx = -1;
    if (state.sel) for (var k = 0; k < state.items.length; k++) if (state.items[k].uid === state.sel) prevIdx = k;
    state.items.slice().forEach(removeItemObject);
    state.items = []; state.uidSeq = 1;
    arr.forEach(function (rec) {
      if (!rec || !PAL[rec.kind]) return;
      addItemObject({ kind: rec.kind, x: +rec.x || 0, y: +rec.y || 0, z: +rec.z || 0, rot: +rec.rot || 0, scale: clamp(+rec.scale || 1, EC.scaleMin, EC.scaleMax) });
    });
    state.sel = (keepSel !== false && prevIdx >= 0 && state.items[prevIdx]) ? state.items[prevIdx].uid : null;
    refreshColliders(); updateGizmo(); updateUI();
  }

  function saveLocal() {
    try {
      if (!state.items.length) localStorage.removeItem(EC.storageKey);
      else localStorage.setItem(EC.storageKey, JSON.stringify({ v: 1, world: C.id, items: state.items.map(recordOf) }));
    } catch (e) {}
  }
  function loadLocal() {
    try {
      var raw = localStorage.getItem(EC.storageKey); if (!raw) return false;
      var data = JSON.parse(raw);
      var arr = (data && data.items) || [];
      if (!arr.length) return false;
      arr.forEach(function (rec) { if (PAL[rec.kind]) addItemObject({ kind: rec.kind, x: +rec.x || 0, y: +rec.y || 0, z: +rec.z || 0, rot: +rec.rot || 0, scale: clamp(+rec.scale || 1, EC.scaleMin, EC.scaleMax) }); });
      committedSnap = snapshot();
      return state.items.length > 0;
    } catch (e) { return false; }
  }

  /* 커밋: 히스토리 1칸 + 자동 저장 + 콜라이더 갱신 */
  function commit() {
    var s = snapshot();
    if (s !== committedSnap) {
      undoStack.push(committedSnap); if (undoStack.length > 80) undoStack.shift();
      redoStack.length = 0; committedSnap = s;
    }
    saveLocal(); refreshColliders(); updateUI();
  }
  function undo() {
    if (!undoStack.length) return false;
    redoStack.push(committedSnap); committedSnap = undoStack.pop();
    applySnapshot(committedSnap); saveLocal();
    toast(T.undoMsg); return true;
  }
  function redo() {
    if (!redoStack.length) return false;
    undoStack.push(committedSnap); committedSnap = redoStack.pop();
    applySnapshot(committedSnap); saveLocal();
    toast(T.redoMsg); return true;
  }

  /* ------------------------------------------------------------------ */
  /*  Box3 콜라이더 (탐험 모드 복귀 시 자동 갱신)                          */
  /* ------------------------------------------------------------------ */
  function refreshColliders() {
    H.clearDynamicColliders();
    var box = new THREE.Box3();
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i]; if (!it.obj) continue;
      box.setFromObject(it.obj);
      if (!isFinite(box.min.x) || box.isEmpty()) { it.collider = null; continue; }
      var shrink = box.clone().expandByScalar(-0.06);
      if (shrink.isEmpty()) shrink = box.clone();
      it.collider = H.addCollider(shrink, 'placed:' + it.kind);
    }
    if (!state.active) H.nudgeHero();
  }

  /* ------------------------------------------------------------------ */
  /*  화면 → 바닥 좌표                                                     */
  /* ------------------------------------------------------------------ */
  var _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
  function toNdc(ev) {
    var r = canvas.getBoundingClientRect();
    _ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
    return _ndc;
  }
  function planePoint(ev, y) {
    _ray.setFromCamera(toNdc(ev), camera);
    var pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y || 0));
    var pt = new THREE.Vector3();
    if (!_ray.ray.intersectPlane(pl, pt)) return null;
    return pt;
  }
  function snapV(v) { return state.snap ? Math.round(v / EC.grid) * EC.grid : Math.round(v * 100) / 100; }
  function snapRot(deg) { return state.snap ? Math.round(deg / EC.rotSnapDeg) * EC.rotSnapDeg : Math.round(deg); }
  function normRot(deg) { var d = deg % 360; if (d < 0) d += 360; return r2(d); }

  /* 배치 지점: 바닥 평면 → 그리드 스냅 → 걸을 수 있는 땅으로 보정 */
  function groundSpot(ev) {
    var pt = planePoint(ev, C.world ? C.world.surfaceY : 0);
    if (!pt) return null;
    var x = snapV(pt.x), z = snapV(pt.z);
    var cw = H.clampWalk(x, z);
    var dx = cw[0] - x, dz = cw[1] - z;
    var off = Math.sqrt(dx * dx + dz * dz);
    if (off > 0.02) { x = state.snap ? snapV(cw[0]) : r2(cw[0]); z = state.snap ? snapV(cw[1]) : r2(cw[1]); }
    var cw2 = H.clampWalk(x, z);
    x = cw2[0]; z = cw2[1];
    var valid = off <= 2.2 && !H.obstaclesHit(x, z, 0.22);
    return { x: r3(x), z: r3(z), y: H.terrainH(x, z), valid: valid };
  }

  /* ------------------------------------------------------------------ */
  /*  고스트(배치 미리보기) + 배치 커서                                      */
  /* ------------------------------------------------------------------ */
  var ghost = { obj: null, kind: null, ring: null, cell: null, last: null };
  (function initGhost() {
    var rm = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
    var ringG = new THREE.RingGeometry(0.88, 1.0, 48);
    ghost.ringMat = rm;
    ghost.ring = new THREE.Mesh(ringG, rm); ghost.ring.rotation.x = -Math.PI / 2; ghost.ring.renderOrder = 28; ghost.ring.visible = false;
    scene.add(ghost.ring);
    var pts = [new THREE.Vector3(-0.25, 0, -0.25), new THREE.Vector3(0.25, 0, -0.25), new THREE.Vector3(0.25, 0, 0.25), new THREE.Vector3(-0.25, 0, 0.25), new THREE.Vector3(-0.25, 0, -0.25)];
    var g = new THREE.BufferGeometry().setFromPoints(pts);
    ghost.cellMat = new THREE.LineBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false });
    ghost.cell = new THREE.Line(g, ghost.cellMat); ghost.cell.renderOrder = 28; ghost.cell.visible = false;
    scene.add(ghost.cell);
  })();
  function disposeGhostObj() {
    if (!ghost.obj) return;
    scene.remove(ghost.obj);
    ghost.obj.traverse(function (o) {
      if (o.isMesh && o.material) {
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (m) { if (m && m.__ghostClone) m.dispose(); });
      }
    });
    ghost.obj = null; ghost.kind = null;
  }
  function isNarrow() { try { return window.matchMedia && window.matchMedia('(max-width:640px)').matches; } catch (e) { return false; } }
  function arm(kind) {
    if (!PAL[kind] || !templates[kind]) return;
    if (state.armed === kind) { disarm(); return; }
    disarm();
    state.armed = kind;
    if (isNarrow() && ui.studio) ui.studio.classList.add('compact');   // 모바일: 배치하는 동안 시트를 접어 바닥이 보이게
    var obj = templates[kind].proto.clone(true);
    obj.scale.setScalar(templates[kind].fit * 1.0);
    obj.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = false; o.receiveShadow = false;
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        var cl = ms.map(function (m) { var c = m.clone(); c.__ghostClone = true; c.transparent = true; c.opacity = 0.55; c.depthWrite = false; return c; });
        o.material = Array.isArray(o.material) ? cl : cl[0];
      }
    });
    obj.visible = false;
    scene.add(obj);
    ghost.obj = obj; ghost.kind = kind; ghost.last = null;
    ghost.ring.visible = false; ghost.cell.visible = false;
    canvas.style.cursor = 'crosshair';
    updateUI();
  }
  function disarm() {
    state.armed = null;
    if (ui.studio) ui.studio.classList.remove('compact');
    disposeGhostObj();
    ghost.ring.visible = false; ghost.cell.visible = false;
    if (canvas.style.cursor === 'crosshair') canvas.style.cursor = 'grab';
    updateUI();
  }
  function updateGhost(ev) {
    if (!state.armed || !ghost.obj) return;
    var g = groundSpot(ev);
    ghost.last = g;
    if (!g) { ghost.obj.visible = false; ghost.ring.visible = false; ghost.cell.visible = false; return; }
    ghost.obj.visible = true;
    ghost.obj.position.set(g.x, g.y, g.z);
    ghost.obj.rotation.y = 0;
    var box = new THREE.Box3().setFromObject(ghost.obj);
    var sz = box.getSize(new THREE.Vector3());
    var R = Math.max(0.35, Math.max(sz.x, sz.z) * 0.5 + 0.18);
    ghost.ring.position.set(g.x, g.y + 0.05, g.z);
    ghost.ring.scale.setScalar(R);
    ghost.ring.visible = true;
    ghost.cell.position.set(g.x, g.y + 0.055, g.z);
    ghost.cell.visible = state.snap;
    var col = g.valid ? 0xffd27a : 0xff7a6a;
    ghost.ringMat.color.setHex(col);
    ghost.obj.visible = g.valid;
  }

  /* ------------------------------------------------------------------ */
  /*  선택 기즈모 (회전 고리 · 높이 손잡이 · 박스 외곽)                      */
  /* ------------------------------------------------------------------ */
  var gizmo = { group: new THREE.Group(), base: null, rot: null, lift: null, stem: null, box: null };
  (function initGizmo() {
    gizmo.group.visible = false;
    scene.add(gizmo.group);
    function mat(c, o) { return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o === undefined ? 0.95 : o, depthTest: false, side: THREE.DoubleSide, toneMapped: false }); }
    gizmo.baseMat = mat(0xffc14d, 0.9);
    gizmo.rotMat = mat(0x4fc6ff, 0.95);
    gizmo.liftMat = mat(0xffe08a, 0.98);
    gizmo.base = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.0, 56), gizmo.baseMat);
    gizmo.base.rotation.x = -Math.PI / 2; gizmo.base.renderOrder = 30; gizmo.group.add(gizmo.base);
    gizmo.rot = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 72), gizmo.rotMat);
    gizmo.rot.rotation.x = -Math.PI / 2; gizmo.rot.renderOrder = 31; gizmo.group.add(gizmo.rot);
    // 회전 고리 눈금 (15°)
    gizmo.ticks = new THREE.Group();
    for (var i = 0; i < 24; i++) {
      var tk = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.12), gizmo.rotMat);
      tk.rotation.x = -Math.PI / 2;
      tk.rotation.z = -i * Math.PI / 12;
      var a = i * Math.PI / 12;
      tk.position.set(Math.sin(a) * 0.905, 0, Math.cos(a) * 0.905);
      tk.renderOrder = 31; gizmo.ticks.add(tk);
    }
    gizmo.rot.add(gizmo.ticks);
    gizmo.lift = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), gizmo.liftMat);
    gizmo.lift.renderOrder = 32; gizmo.group.add(gizmo.lift);
    gizmo.stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 8), gizmo.liftMat);
    gizmo.stem.renderOrder = 32; gizmo.group.add(gizmo.stem);
    // 박스 외곽 (Box3Helper)
    gizmo.box = new THREE.Box3Helper(new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1)), 0xffd98a);
    gizmo.box.material.depthTest = false; gizmo.box.material.transparent = true; gizmo.box.material.opacity = 0.9; gizmo.box.material.toneMapped = false;
    gizmo.box.renderOrder = 29; gizmo.group.add(gizmo.box);
  })();
  function updateGizmo() {
    var it = itemByUid(state.sel);
    if (!state.active || !it || !it.obj) { gizmo.group.visible = false; return; }
    gizmo.group.visible = true;
    var box = new THREE.Box3().setFromObject(it.obj);
    var sz = box.getSize(new THREE.Vector3());
    var ctr = box.getCenter(new THREE.Vector3());
    var R = Math.max(0.5, Math.max(sz.x, sz.z) * 0.5 + 0.32);
    var RR = R + 0.55;
    var gy = H.terrainH(it.x, it.z) + 0.05;
    gizmo.base.position.set(it.x, gy, it.z); gizmo.base.scale.setScalar(R);
    gizmo.rot.position.set(it.x, gy + 0.01, it.z); gizmo.rot.scale.setScalar(RR);
    var topY = box.max.y;
    gizmo.lift.position.set(ctr.x, topY + 0.52, ctr.z);
    gizmo.stem.position.set(ctr.x, topY + 0.26, ctr.z);
    gizmo.stem.scale.set(1, 0.52, 1);
    gizmo.box.box.copy(box);
    gizmo.group.updateMatrixWorld(true);   // 일시정지(헤드리스) 상태에서도 손잡이 피킹이 최신 위치를 쓰도록
  }
  function select(uid) {
    if (state.sel === uid) { updateUI(); return; }
    state.sel = uid; updateGizmo(); updateUI();
  }

  /* ------------------------------------------------------------------ */
  /*  피킹                                                                */
  /* ------------------------------------------------------------------ */
  function pickItem(ev) {
    _ray.setFromCamera(toNdc(ev), camera);
    var objs = [];
    state.items.forEach(function (it) { if (it.obj) { it.obj.updateMatrixWorld(true); objs.push(it.obj); } });
    if (!objs.length) return null;
    var hits = _ray.intersectObjects(objs, true);
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object, uid = o.userData && o.userData.__uid;
      if (uid === undefined) continue;
      var it = itemByUid(uid); if (it) return it;
    }
    // 보조 피킹: 잔가지·작은 꽃처럼 메시가 가는 소품도 화면상 Box3 안을 누르면 선택
    var nd = toNdc(ev), px = nd.x, py = nd.y;
    var best = null, bestD = 1e9, v = new THREE.Vector3();
    for (var k = 0; k < state.items.length; k++) {
      var it2 = state.items[k]; if (!it2.obj) continue;
      var box = new THREE.Box3().setFromObject(it2.obj);
      if (box.isEmpty()) continue;
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9, behind = false;
      for (var c = 0; c < 8; c++) {
        v.set((c & 1) ? box.max.x : box.min.x, (c & 2) ? box.max.y : box.min.y, (c & 4) ? box.max.z : box.min.z).project(camera);
        if (v.z > 1) behind = true;
        if (v.x < minx) minx = v.x; if (v.x > maxx) maxx = v.x;
        if (v.y < miny) miny = v.y; if (v.y > maxy) maxy = v.y;
      }
      if (behind) continue;
      if (px < minx - 0.004 || px > maxx + 0.004 || py < miny - 0.004 || py > maxy + 0.004) continue;
      v.copy(box.getCenter(new THREE.Vector3())).project(camera);
      var d = Math.sqrt((v.x - px) * (v.x - px) + (v.y - py) * (v.y - py));
      if (d < bestD) { bestD = d; best = it2; }
    }
    return best;
  }
  function hitMesh(ev, mesh) {
    if (!mesh) return null;
    _ray.setFromCamera(toNdc(ev), camera);
    mesh.updateWorldMatrix(true, false);
    var h = _ray.intersectObject(mesh, false);
    return h.length ? h[0] : null;
  }

  /* ------------------------------------------------------------------ */
  /*  포인터 상호작용 (엔진이 위임)                                         */
  /* ------------------------------------------------------------------ */
  function onDown(ev) {
    if (!state.active) return false;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return false;
    if (state.armed) {
      var g = groundSpot(ev);
      if (g && g.valid) {
        var kind = state.armed, name = PAL[kind].name;
        disarm();
        var it = placeAt(kind, g.x, g.z);
        if (it) { select(it.uid); toast(fmt(T.placed, { name: name })); }
      } else {
        toast(T.invalid);
      }
      return true;
    }
    // 기즈모 손잡이 우선
    if (state.sel) {
      if (hitMesh(ev, gizmo.rot)) { startDrag('rotate', itemByUid(state.sel), ev); return true; }
      var lh = hitMesh(ev, gizmo.lift);
      if (lh) { startDrag('lift', itemByUid(state.sel), ev); return true; }
    }
    var hit = pickItem(ev);
    if (hit) {
      select(hit.uid);
      startDrag('move', hit, ev);
      return true;
    }
    return false;   // 빈 바닥 → 엔진 궤도 드래그, 클릭이면 emptyClick
  }

  function onMove(ev) {
    if (!state.active) return;
    if (state.drag) { dragMove(ev); return; }
    if (state.armed) {
      updateGhost(ev);
      return;
    }
    // 호버 커서
    if (state.sel) {
      if (hitMesh(ev, gizmo.rot)) { canvas.style.cursor = 'alias'; return; }
      if (hitMesh(ev, gizmo.lift)) { canvas.style.cursor = 'ns-resize'; return; }
    }
    var hit = pickItem(ev);
    canvas.style.cursor = hit ? 'move' : 'grab';
  }

  function onUp(ev) { if (state.drag) dragEnd(ev); }

  function startDrag(mode, it, ev) {
    if (!it) return;
    state.drag = { mode: mode, uid: it.uid, t: 0 };
    var d = state.drag;
    if (mode === 'move') {
      var p = planePoint(ev, it.y);
      d.offX = p ? it.x - p.x : 0; d.offZ = p ? it.z - p.z : 0;
      d.lift0 = it.y - H.terrainH(it.x, it.z);
      d.x0 = it.x; d.z0 = it.z; d.x = it.x; d.z = it.z;
    } else if (mode === 'rotate') {
      var p2 = planePoint(ev, H.terrainH(it.x, it.z) + 0.05);
      d.cx = it.x; d.cz = it.z; d.rot0 = it.rot;
      d.a0 = p2 ? Math.atan2(p2.x - it.x, p2.z - it.z) : 0;
      d.rot = it.rot;
    } else if (mode === 'lift') {
      d.y0 = it.y; d.lift0 = it.y - H.terrainH(it.x, it.z); d.sy = ev.clientY; d.y = it.y;
    }
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
    canvas.style.cursor = mode === 'rotate' ? 'grabbing' : (mode === 'lift' ? 'ns-resize' : 'grabbing');
  }

  function dragMove(ev) {
    var d = state.drag; if (!d) return;
    var it = itemByUid(d.uid); if (!it || !it.obj) return;
    if (d.mode === 'move') {
      var p = planePoint(ev, it.y);
      if (!p) return;
      var x = snapV(p.x + d.offX), z = snapV(p.z + d.offZ);
      var cw = H.clampWalk(x, z); x = cw[0]; z = cw[1];
      x = state.snap ? snapV(x) : r2(x); z = state.snap ? snapV(z) : r2(z);
      var cw2 = H.clampWalk(x, z); x = cw2[0]; z = cw2[1];
      it.x = r3(x); it.z = r3(z); it.y = r3(H.terrainH(x, z) + d.lift0);
      it.obj.position.set(it.x, it.y, it.z);
    } else if (d.mode === 'rotate') {
      var p2 = planePoint(ev, H.terrainH(it.x, it.z) + 0.05);
      if (!p2) return;
      var a = Math.atan2(p2.x - d.cx, p2.z - d.cz);
      var deg = d.rot0 + (a - d.a0) * 180 / Math.PI;
      it.rot = normRot(snapRot(deg));
      it.obj.rotation.y = it.rot * Math.PI / 180;
      d.rot = it.rot;
    } else if (d.mode === 'lift') {
      var y = d.lift0 + (d.sy - ev.clientY) * 0.02;
      y = clamp(y, EC.liftRange[0], EC.liftRange[1]);
      if (state.snap) y = Math.round(y * 10) / 10; else y = r2(y);
      it.y = r3(H.terrainH(it.x, it.z) + y);
      it.obj.position.y = it.y;
    }
    updateGizmo(); syncInspector();
  }

  function dragEnd(ev) {
    var d = state.drag; if (!d) return;
    state.drag = null;
    var it = itemByUid(d.uid);
    var moved = false;
    if (it) {
      if (d.mode === 'move') moved = Math.abs(it.x - d.x0) + Math.abs(it.z - d.z0) > 1e-3;
      else if (d.mode === 'rotate') moved = Math.abs(normRot(it.rot) - normRot(d.rot0)) > 1e-3;
      else if (d.mode === 'lift') moved = Math.abs(it.y - d.y0) > 1e-3;
    }
    canvas.style.cursor = state.armed ? 'crosshair' : 'grab';
    if (moved && it) {
      commit();
      var name = PAL[it.kind].name;
      toast(fmt(d.mode === 'move' ? T.moved : (d.mode === 'rotate' ? T.rotated : T.moved), { name: name }));
    }
    updateGizmo(); updateUI();
  }
  function onCancel() { state.drag = null; updateGizmo(); updateUI(); }

  /* 엔진 handleClick → 편집 모드에서 빈 바닥 클릭 */
  function onEmptyClick(ev) {
    if (!state.active) return;
    if (state.armed) { onDown(ev); return; }
    if (state.sel) { select(null); return; }
  }

  /* ------------------------------------------------------------------ */
  /*  키보드                                                              */
  /* ------------------------------------------------------------------ */
  function onKey(e) {
    if (!state.active) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (e.code === 'Escape') { e.target.blur(); }
      return;
    }
    var mod = e.ctrlKey || e.metaKey;
    var code = e.code;
    if (mod && code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && code === 'KeyY') { e.preventDefault(); redo(); return; }
    if (mod && code === 'KeyD') { e.preventDefault(); duplicate(); return; }
    if (code === 'Escape') {
      e.preventDefault();
      if (state.armed) disarm();
      else if (state.sel) select(null);
      else closeEditor();
      return;
    }
    if (code === 'Delete' || code === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
    if (code === 'KeyG') { e.preventDefault(); setSnap(!state.snap); return; }
    var it = itemByUid(state.sel);
    if (!it) return;
    var step = state.snap ? EC.grid : 0.1;
    if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown') {
      e.preventDefault();
      var dx = code === 'ArrowLeft' ? -step : code === 'ArrowRight' ? step : 0;
      var dz = code === 'ArrowUp' ? -step : code === 'ArrowDown' ? step : 0;
      var lift0 = it.y - H.terrainH(it.x, it.z);
      var cw = H.clampWalk(it.x + dx, it.z + dz);
      it.x = r3(cw[0]); it.z = r3(cw[1]); it.y = r3(H.terrainH(it.x, it.z) + lift0);
      it.obj.position.set(it.x, it.y, it.z);
      updateGizmo(); syncInspector(); commit(); return;
    }
    if (code === 'PageUp' || code === 'PageDown') {
      e.preventDefault();
      var dy = code === 'PageUp' ? 0.25 : -0.25;
      it.y = r3(clamp(it.y + dy, H.terrainH(it.x, it.z) + EC.liftRange[0], H.terrainH(it.x, it.z) + EC.liftRange[1]));
      it.obj.position.y = it.y; updateGizmo(); syncInspector(); commit(); return;
    }
    if (code === 'KeyQ' || code === 'KeyE') {
      e.preventDefault();
      it.rot = normRot(it.rot + (code === 'KeyE' ? EC.rotSnapDeg : -EC.rotSnapDeg));
      it.obj.rotation.y = it.rot * Math.PI / 180; updateGizmo(); syncInspector(); commit(); return;
    }
  }

  /* ------------------------------------------------------------------ */
  /*  편집 동작                                                            */
  /* ------------------------------------------------------------------ */
  function placeAt(kind, x, z, opts) {
    if (!PAL[kind] || !templates[kind]) return null;
    opts = opts || {};
    var y = opts.y !== undefined ? opts.y : H.terrainH(x, z);
    var it = addItemObject({ kind: kind, x: x, y: y, z: z, rot: opts.rot || 0, scale: clamp(opts.scale || 1, EC.scaleMin, EC.scaleMax) });
    if (it && !opts.silent) commit();
    return it;
  }
  function duplicate() {
    var it = itemByUid(state.sel); if (!it) return null;
    var off = state.snap ? EC.grid : 0.3;
    var cw = H.clampWalk(it.x + off, it.z + off);
    var nx = cw[0], nz = cw[1];
    var lift = it.y - H.terrainH(it.x, it.z);
    var dup = addItemObject({ kind: it.kind, x: r3(nx), y: r3(H.terrainH(nx, nz) + lift), z: r3(nz), rot: it.rot, scale: it.scale });
    if (dup) { select(dup.uid); commit(); toast(fmt(T.duped, { name: PAL[it.kind].name })); }
    return dup;
  }
  function deleteSelected() {
    var it = itemByUid(state.sel); if (!it) return false;
    var name = PAL[it.kind].name;
    removeItemObject(it); state.sel = null;
    commit(); updateGizmo(); toast(fmt(T.deleted, { name: name }));
    return true;
  }
  function setSnap(v) { state.snap = !!v; updateUI(); return state.snap; }

  function updateItemTransform(uid, patch, doCommit) {
    var it = itemByUid(uid); if (!it) return null;
    if (patch.x !== undefined && isFinite(patch.x)) it.x = r3(patch.x);
    if (patch.z !== undefined && isFinite(patch.z)) it.z = r3(patch.z);
    if (patch.y !== undefined && isFinite(patch.y)) it.y = r3(clamp(patch.y, -2, 20));
    if (patch.rot !== undefined && isFinite(patch.rot)) it.rot = normRot(patch.rot);
    if (patch.scale !== undefined && isFinite(patch.scale)) it.scale = r3(clamp(patch.scale, EC.scaleMin, EC.scaleMax));
    it.obj.position.set(it.x, it.y, it.z);
    it.obj.rotation.y = it.rot * Math.PI / 180;
    it.obj.scale.setScalar(templates[it.kind].fit * it.scale);
    updateGizmo();
    if (doCommit) commit(); else updateUI();
    return it;
  }

  function clearAll() {
    state.items.slice().forEach(removeItemObject);
    state.sel = null; undoStack.length = 0; redoStack.length = 0; committedSnap = '[]';
    commit(); updateGizmo(); saveLocal();
    toast(T.resetDone);
    return true;
  }

  /* ------------------------------------------------------------------ */
  /*  layout.json 내보내기 / 불러오기                                       */
  /* ------------------------------------------------------------------ */
  function layoutObject() {
    return { version: 1, world: C.id, generator: 'sky-island-sanctuary studio', savedAt: new Date().toISOString(), items: state.items.map(recordOf) };
  }
  function layoutJSON() { return JSON.stringify(layoutObject(), null, 2); }
  function exportLayout() {
    var text = layoutJSON();
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url; a.download = 'layout.json'; a.style.display = 'none';
      doc.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 1500);
    } catch (e) {}
    toast(T.exported);
    return text;
  }
  function importLayoutText(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { toast(T.invalid); return false; }
    var arr = Array.isArray(data) ? data : (data && data.items);
    if (!Array.isArray(arr)) { toast(T.invalid); return false; }
    var clean = [];
    for (var i = 0; i < arr.length && clean.length < 200; i++) {
      var r = arr[i]; if (!r || !PAL[r.kind]) continue;
      clean.push({
        kind: r.kind,
        x: clamp(+r.x || 0, -60, 60), y: clamp(+r.y || 0, -2, 20), z: clamp(+r.z || 0, -60, 60),
        rot: normRot(+r.rot || 0), scale: clamp(+r.scale || 1, EC.scaleMin, EC.scaleMax)
      });
    }
    state.items.slice().forEach(removeItemObject);
    state.sel = null;
    clean.forEach(function (rec) { addItemObject(rec); });
    commit(); updateGizmo(); updateUI();
    toast(fmt(T.imported, { n: state.items.length }));
    return true;
  }

  /* ------------------------------------------------------------------ */
  /*  편집기 열기 / 닫기                                                   */
  /* ------------------------------------------------------------------ */
  function openEditor() {
    if (state.active) return;
    state.active = true;
    if (W.closeDrawer) W.closeDrawer();
    root.classList.add('editor-open');
    if (ui.studio) { ui.studio.classList.add('open'); ui.studio.setAttribute('aria-hidden', 'false'); }
    if (ui.toggle) ui.toggle.setAttribute('aria-pressed', 'true');
    ensureThumbs();
    refreshColliders();
    updateGizmo(); updateUI();
  }
  function closeEditor() {
    if (!state.active) return;
    disarm();
    state.sel = null; state.drag = null;
    state.active = false;
    root.classList.remove('editor-open');
    if (ui.studio) { ui.studio.classList.remove('open'); ui.studio.setAttribute('aria-hidden', 'true'); }
    if (ui.toggle) ui.toggle.setAttribute('aria-pressed', 'false');
    gizmo.group.visible = false;
    refreshColliders();          // Box3 콜라이더 최종 갱신
    H.nudgeHero();               // 새 소품 안에 서 있으면 밖으로
    canvas.style.cursor = 'grab';
    if (W.renderOnce) W.renderOnce();
    updateUI();
  }
  function toggleEditor() { if (state.active) closeEditor(); else openEditor(); }

  /* ------------------------------------------------------------------ */
  /*  팔레트 썸네일 (실제 3D 모델을 작은 캔버스로 렌더)                      */
  /* ------------------------------------------------------------------ */
  function ensureThumbs() {
    if (state.thumbsBuilt) return;
    state.thumbsBuilt = true;
    try { renderThumbs(); } catch (e) { console.warn('[studio] thumbs', e); }
  }
  function renderThumbs() {
    var renderer = H.renderer;
    var tScene = new THREE.Scene();
    tScene.background = new THREE.Color(0xdbe8f8);
    if (scene.environment) tScene.environment = scene.environment;
    var hemi = new THREE.HemisphereLight(0xe6f3ff, 0xfff0d8, 1.25); tScene.add(hemi);
    var sun = new THREE.DirectionalLight(0xfff6e8, 2.4); sun.position.set(2.2, 3.4, 2.8); tScene.add(sun);
    var fill = new THREE.DirectionalLight(0xbfe0ff, 0.7); fill.position.set(-2.5, 1.2, -1.5); tScene.add(fill);
    var tCam = new THREE.PerspectiveCamera(28, 1, 0.01, 40);
    var prevSize = renderer.getSize(new THREE.Vector2());
    var prevPR = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(168, 168, false);
    tCam.position.set(0, 0.42, 2.35); tCam.lookAt(0, 0.02, 0);
    EC.palette.forEach(function (def) {
      var tmpl = templates[def.id]; if (!tmpl) return;
      var obj = tmpl.proto.clone(true);
      obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0);
      var box = new THREE.Box3().setFromObject(obj);
      var size = box.getSize(new THREE.Vector3());
      var ctr = box.getCenter(new THREE.Vector3());
      var maxd = Math.max(size.x, size.y, size.z) || 1;
      var wrap = new THREE.Group();
      obj.position.set(-ctr.x, -ctr.y, -ctr.z);
      wrap.add(obj);
      wrap.scale.setScalar(1 / maxd);
      tScene.add(wrap);
      renderer.setRenderTarget(null);
      renderer.render(tScene, tCam);
      var tc = doc.createElement('canvas'); tc.width = 104; tc.height = 104;
      var g = tc.getContext('2d');
      g.fillStyle = '#dbe8f8'; g.fillRect(0, 0, 104, 104);
      g.drawImage(renderer.domElement, 0, 0, 168, 168, 0, 0, 104, 104);
      tmpl.thumb = tc;
      tScene.remove(wrap);
    });
    renderer.setPixelRatio(prevPR);
    renderer.setSize(prevSize.x, prevSize.y, false);
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
    if (W.renderOnce) W.renderOnce();
    buildPaletteCards();
  }

  /* ------------------------------------------------------------------ */
  /*  UI 구성                                                             */
  /* ------------------------------------------------------------------ */
  var ICON = {
    undo: '<svg viewBox="0 0 24 24"><path d="M9 7 4 12l5 5"/><path d="M4 12h10a5 5 0 0 1 0 10h-3"/></svg>',
    redo: '<svg viewBox="0 0 24 24"><path d="m15 7 5 5-5 5"/><path d="M20 12H10a5 5 0 0 0 0 10h3"/></svg>',
    dup: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    snap: '<svg viewBox="0 0 24 24"><path d="M4 9h16M4 15h16M9 4v16M15 4v16"/></svg>',
    exp: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
    imp: '<svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M4 20h16"/></svg>',
    rst: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/></svg>'
  };

  function buildStudio() {
    var st = doc.getElementById('studio');
    if (!st) return;
    ui.studio = st;
    st.setAttribute('aria-label', T.title);
    st.innerHTML =
      '<div class="st-head">' +
        '<p class="st-kick">' + T.kick + '</p>' +
        '<h2 class="st-title">' + T.title + '</h2>' +
        '<button class="st-close" type="button">' + T.close + '</button>' +
      '</div>' +
      '<div class="st-armhint"></div>' +
      '<div class="st-tools">' +
        '<button class="tb" type="button" data-act="undo" title="Ctrl+Z">' + ICON.undo + '<span>' + T.undo + '</span></button>' +
        '<button class="tb" type="button" data-act="redo" title="Ctrl+Y">' + ICON.redo + '<span>' + T.redo + '</span></button>' +
        '<button class="tb" type="button" data-act="dup" title="Ctrl+D">' + ICON.dup + '<span>' + T.dup + '</span></button>' +
        '<button class="tb danger" type="button" data-act="del" title="Delete">' + ICON.del + '<span>' + T.del + '</span></button>' +
        '<button class="tb toggle" type="button" data-act="snap" aria-pressed="true" title="G">' + ICON.snap + '<span>' + T.snap + '</span><i></i></button>' +
      '</div>' +
      '<div class="st-scroll">' +
        '<section class="st-sec">' +
          '<div class="st-sec-h"><h3>' + T.paletteTitle + '</h3><span class="st-count"></span></div>' +
          '<div class="st-tabs" role="tablist"></div>' +
          '<div class="st-grid" role="list"></div>' +
        '</section>' +
        '<section class="st-sec st-insp">' +
          '<div class="st-sec-h"><h3>' + T.inspectorTitle + '</h3><span class="st-selname"></span></div>' +
          '<p class="st-empty">' + T.emptyHint + '</p>' +
          '<div class="st-fields">' +
            '<label class="st-f"><span>' + T.x + '</span><input type="number" inputmode="decimal" step="0.1" data-f="x"></label>' +
            '<label class="st-f"><span>' + T.y + '</span><input type="number" inputmode="decimal" step="0.1" data-f="y"></label>' +
            '<label class="st-f"><span>' + T.z + '</span><input type="number" inputmode="decimal" step="0.1" data-f="z"></label>' +
          '</div>' +
          '<div class="st-slide"><div class="st-slide-h"><span>' + T.rot + '</span><output data-o="rot">0°</output></div><input type="range" min="0" max="345" step="15" data-f="rot"></div>' +
          '<div class="st-slide"><div class="st-slide-h"><span>' + T.scale + '</span><output data-o="scale">1.00×</output></div><input type="range" min="0.5" max="2.5" step="0.05" data-f="scale"></div>' +
        '</section>' +
      '</div>' +
      '<div class="st-foot">' +
        '<button class="fb" type="button" data-act="export">' + ICON.exp + '<span>' + T.exportBtn + '</span></button>' +
        '<button class="fb" type="button" data-act="import">' + ICON.imp + '<span>' + T.importBtn + '</span></button>' +
        '<button class="fb danger" type="button" data-act="reset">' + ICON.rst + '<span>' + T.resetBtn + '</span></button>' +
        '<input class="st-file" type="file" accept=".json,application/json" hidden>' +
      '</div>' +
      '<div class="st-save"><i></i><span>' + T.autosave + '</span></div>' +
      '<div class="st-toast" role="status"></div>';

    ui.tabs = qs('.st-tabs', st); ui.grid = qs('.st-grid', st); ui.count = qs('.st-count', st);
    ui.selName = qs('.st-selname', st); ui.empty = qs('.st-empty', st); ui.fields = qs('.st-fields', st);
    ui.slides = qsa('.st-slide', st); ui.file = qs('.st-file', st); ui.toast = qs('.st-toast', st); ui.armHint = qs('.st-armhint', st);
    ui.actions = {}; qsa('[data-act]', st).forEach(function (b) { ui.actions[b.dataset.act] = b; });
    ui.inputs = {}; qsa('[data-f]', st).forEach(function (inp) { ui.inputs[inp.dataset.f] = inp; });
    ui.outs = {}; qsa('output[data-o]', st).forEach(function (o) { ui.outs[o.dataset.o] = o; });

    // 카테고리 탭
    EC.categories.forEach(function (c) {
      var b = el('button', 'stab' + (c.id === state.cat ? ' active' : ''), c.name);
      b.type = 'button'; b.dataset.cat = c.id;
      b.addEventListener('click', function () {
        state.cat = c.id;
        qsa('.stab', ui.tabs).forEach(function (x) { x.classList.toggle('active', x.dataset.cat === c.id); });
        filterPalette();
      });
      ui.tabs.appendChild(b);
    });

    // 버튼 배선
    qs('.st-close', st).addEventListener('click', closeEditor);
    ui.actions.undo.addEventListener('click', undo);
    ui.actions.redo.addEventListener('click', redo);
    ui.actions.dup.addEventListener('click', duplicate);
    ui.actions.del.addEventListener('click', deleteSelected);
    ui.actions.snap.addEventListener('click', function () { setSnap(!state.snap); });
    ui.actions.export.addEventListener('click', exportLayout);
    ui.actions.import.addEventListener('click', function () { ui.file.value = ''; ui.file.click(); });
    ui.actions.reset.addEventListener('click', function () {
      var now = Date.now();
      if (state.resetArmed && now - state.resetArmed < 3200) { state.resetArmed = 0; ui.actions.reset.classList.remove('arm'); ui.actions.reset.querySelector('span').textContent = T.resetBtn; clearAll(); }
      else { state.resetArmed = now; ui.actions.reset.classList.add('arm'); ui.actions.reset.querySelector('span').textContent = T.resetConfirm; setTimeout(function () { if (state.resetArmed && Date.now() - state.resetArmed >= 3100) { state.resetArmed = 0; ui.actions.reset.classList.remove('arm'); ui.actions.reset.querySelector('span').textContent = T.resetBtn; } }, 3200); }
    });
    ui.file.addEventListener('change', function () {
      var f = ui.file.files && ui.file.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () { importLayoutText(String(rd.result || '')); };
      rd.onerror = function () { toast(T.invalid); };
      rd.readAsText(f);
    });

    // 입력 필드
    ['x', 'y', 'z', 'rot', 'scale'].forEach(function (f) {
      var inp = ui.inputs[f]; if (!inp) return;
      var live = function (doCommit) {
        var it = itemByUid(state.sel); if (!it) return;
        var v = parseFloat(inp.value); if (!isFinite(v)) return;
        var patch = {}; patch[f] = v;
        updateItemTransform(it.uid, patch, false);
        if (doCommit) commit();
      };
      inp.addEventListener('input', function () { live(false); });
      inp.addEventListener('change', function () { live(true); });
    });
    buildPaletteCards();
    updateUI();
  }

  function buildPaletteCards() {
    if (!ui.grid) return;
    ui.grid.innerHTML = '';
    EC.palette.forEach(function (def) {
      var tmpl = templates[def.id];
      var card = el('button', 'pcard');
      card.type = 'button'; card.dataset.kind = def.id; card.setAttribute('role', 'listitem');
      var th = el('span', 'pthumb');
      if (tmpl && tmpl.thumb) th.appendChild(tmpl.thumb);
      else th.innerHTML = '<i class="pdot"></i>';
      card.appendChild(th);
      card.appendChild(el('span', 'pname', def.name));
      card.addEventListener('click', function () { arm(def.id); });
      ui.grid.appendChild(card);
    });
    filterPalette();
  }
  function filterPalette() {
    if (!ui.grid) return;
    qsa('.pcard', ui.grid).forEach(function (c) {
      var def = PAL[c.dataset.kind];
      c.style.display = (state.cat === 'all' || (def && def.cat === state.cat)) ? '' : 'none';
    });
  }

  function syncInspector() {
    var it = itemByUid(state.sel);
    if (!ui.inputs) return;
    var dis = !it;
    ['x', 'y', 'z', 'rot', 'scale'].forEach(function (f) { if (ui.inputs[f]) ui.inputs[f].disabled = dis; });
    if (it) {
      if (doc.activeElement !== ui.inputs.x) ui.inputs.x.value = r2(it.x);
      if (doc.activeElement !== ui.inputs.y) ui.inputs.y.value = r2(it.y);
      if (doc.activeElement !== ui.inputs.z) ui.inputs.z.value = r2(it.z);
      ui.inputs.rot.value = Math.round(it.rot / EC.rotSnapDeg) * EC.rotSnapDeg;
      ui.inputs.scale.value = it.scale;
      ui.outs.rot.textContent = Math.round(it.rot) + '°';
      ui.outs.scale.textContent = (+it.scale).toFixed(2) + '×';
      ui.selName.textContent = fmt(T.selected, { name: PAL[it.kind].name });
    } else {
      ui.selName.textContent = '—';
    }
  }

  function updateUI() {
    if (!ui.studio) return;
    if (ui.count) ui.count.textContent = fmt(T.items, { n: state.items.length });
    if (ui.actions) {
      ui.actions.undo.disabled = !undoStack.length;
      ui.actions.redo.disabled = !redoStack.length;
      ui.actions.del.disabled = !state.sel;
      ui.actions.dup.disabled = !state.sel;
      ui.actions.snap.setAttribute('aria-pressed', state.snap ? 'true' : 'false');
      ui.actions.snap.classList.toggle('on', state.snap);
    }
    if (ui.fields) {
      var it = itemByUid(state.sel);
      ui.empty.style.display = it ? 'none' : '';
      ui.fields.style.display = it ? '' : 'none';
      if (ui.slides) ui.slides.forEach(function (s) { s.style.display = it ? '' : 'none'; });
    }
    if (ui.grid) qsa('.pcard', ui.grid).forEach(function (c) { c.classList.toggle('armed', c.dataset.kind === state.armed); });
    if (ui.armHint) ui.armHint.textContent = state.armed ? fmt(T.armed, { name: PAL[state.armed].name }) : '';
    if (ui.toggle) ui.toggle.setAttribute('aria-pressed', state.active ? 'true' : 'false');
    syncInspector();
  }

  var toastTimer = 0;
  function toast(msg) {
    if (!ui.toast) return;
    ui.toast.textContent = msg;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast.classList.remove('show'); }, 1900);
  }

  /* ------------------------------------------------------------------ */
  /*  레일(시점 도구) 배선                                                  */
  /* ------------------------------------------------------------------ */
  function bindRail() {
    ui.toggle = doc.getElementById('editToggle');
    if (ui.toggle) {
      ui.toggle.addEventListener('click', toggleEditor);
    }
    var zi = doc.getElementById('zoomIn'); if (zi) zi.addEventListener('click', function () { W.zoomBy(0.8); });
    var zo = doc.getElementById('zoomOut'); if (zo) zo.addEventListener('click', function () { W.zoomBy(1.25); });
    var ov = doc.getElementById('viewOverview'); if (ov) ov.addEventListener('click', function () { W.overview(); });
  }

  /* ------------------------------------------------------------------ */
  /*  엔진 훅 등록                                                         */
  /* ------------------------------------------------------------------ */
  var hooks = {
    active: function () { return state.active; },
    down: onDown,
    key: onKey,
    emptyClick: onEmptyClick,
    cancel: onCancel
  };
  window.addEventListener('pointermove', function (ev) { if (!state.active) return; onMove(ev); }, true);
  window.addEventListener('pointerup', function (ev) { if (state.drag) onUp(ev); else if (state.active && state.armed) updateGhost(ev); }, true);
  window.addEventListener('pointercancel', function () { if (state.drag) onCancel(); }, true);

  /* ------------------------------------------------------------------ */
  /*  검증 API + 부트                                                      */
  /* ------------------------------------------------------------------ */
  W.editor = {
    ready: false,
    active: function () { return state.active; },
    open: openEditor, close: closeEditor, toggle: toggleEditor,
    arm: arm, disarm: disarm,
    palette: function () { return EC.palette.map(function (p) { return { id: p.id, name: p.name, cat: p.cat, hasThumb: !!(templates[p.id] && templates[p.id].thumb) }; }); },
    items: function () {
      return state.items.map(function (it) { return { uid: it.uid, kind: it.kind, x: it.x, y: it.y, z: it.z, rot: it.rot, scale: it.scale, collider: it.collider ? { minx: r2(it.collider.minx), maxx: r2(it.collider.maxx), minz: r2(it.collider.minz), maxz: r2(it.collider.maxz), top: r2(it.collider.top), baseY: r2(it.collider.baseY), walk: it.collider.walk } : null }; });
    },
    selected: function () { return state.sel; },
    select: function (uid) { select(uid || null); return state.sel; },
    uidAt: function (i) { return state.items[i] ? state.items[i].uid : null; },
    place: function (kind, x, z, opts) { opts = opts || {}; var it = placeAt(kind, x, z, opts); if (it && opts.select !== false) select(it.uid); return it ? it.uid : null; },
    transform: function (uid, patch, noCommit) { var it = updateItemTransform(uid, patch, !noCommit); if (noCommit) commit(); return it ? { uid: it.uid, x: it.x, y: it.y, z: it.z, rot: it.rot, scale: it.scale } : null; },
    duplicate: duplicate, deleteSelected: deleteSelected,
    undo: undo, redo: redo,
    history: function () { return { undo: undoStack.length, redo: redoStack.length }; },
    snap: function (v) { if (v === undefined) return state.snap; return setSnap(v); },
    exportJSON: layoutJSON, exportLayout: exportLayout, importJSON: importLayoutText, reset: clearAll,
    storageKey: EC.storageKey,
    pinned: function () { return { armed: state.armed, sel: state.sel, drag: state.drag ? state.drag.mode : null, snap: state.snap, cat: state.cat }; },
    ringPoint: function (angle) {
      if (!gizmo.group.visible || !gizmo.rot) return null;
      var pos = new THREE.Vector3(gizmo.rot.position.x, gizmo.rot.position.y, gizmo.rot.position.z);
      var R = gizmo.rot.scale.x;
      var a = angle === undefined ? 0.6 : angle;
      pos.set(pos.x + Math.sin(a) * R * 0.92, pos.y, pos.z + Math.cos(a) * R * 0.92);
      pos.project(camera);
      var r = canvas.getBoundingClientRect();
      return { x: Math.round((pos.x * 0.5 + 0.5) * r.width + r.left), y: Math.round((-pos.y * 0.5 + 0.5) * r.height + r.top), R: R };
    },
    liftPoint: function () {
      if (!gizmo.group.visible) return null;
      var pos = gizmo.lift.position.clone().project(camera);
      var r = canvas.getBoundingClientRect();
      return { x: Math.round((pos.x * 0.5 + 0.5) * r.width + r.left), y: Math.round((-pos.y * 0.5 + 0.5) * r.height + r.top) };
    },
    itemScreen: function (uid) {
      var it = itemByUid(uid); if (!it || !it.obj) return null;
      var box = new THREE.Box3().setFromObject(it.obj); var c = box.getCenter(new THREE.Vector3());
      c.project(camera); var r = canvas.getBoundingClientRect();
      return { x: Math.round((c.x * 0.5 + 0.5) * r.width + r.left), y: Math.round((-c.y * 0.5 + 0.5) * r.height + r.top) };
    },
    bounds: function () { var b = new THREE.Box3(); state.items.forEach(function (it) { if (it.obj) { var bb = new THREE.Box3().setFromObject(it.obj); b.union(bb); } }); return b.isEmpty() ? null : { min: b.min.toArray().map(r2), max: b.max.toArray().map(r2) }; }
  };

  W.attachEditor(hooks);
  bindRail();
  buildStudio();

  H.whenReady(function () {
    loadTemplates().then(function () {
      var loaded = loadLocal();
      if (loaded) refreshColliders();
      committedSnap = snapshot();
      if (ui.grid) buildPaletteCards();
      updateUI();
      W.editor.ready = true;
      if (loaded) toast(fmt(T.imported, { n: state.items.length }));
    });
  });
})();
