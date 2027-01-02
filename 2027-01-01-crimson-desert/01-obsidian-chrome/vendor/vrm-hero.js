/* =====================================================================
   VRM hero rig — 2027 New Year sheep girl (VRM 0.x, 85 joints)
   Self-contained runtime on top of three.js r159 global build + GLTFLoader:
     · humanoid bone map from gltf json (extensions.VRM.humanoid)
     · expression (blendshape) groups from extensions.VRM.blendShapeMaster
     · spring bones (secondary animation) from extensions.VRM.secondaryAnimation
     · idle: real VRM Animation clip vendor/neutral1.vrma (CC0 1.0, Almighty
       VRM animation writer — 52 humanoid bones incl. all 30 finger bones,
       2.5 s Idle_Loop) retargeted onto this rig by the lightweight built-in
       VRMA loader below (VRM 1.0 +Z → VRM 0.x −Z 180° conjugation)
     · walk / run / jump / glide / land: procedural skeleton layers authored
       for this rig; fingers always use the clip's relaxed 5-finger hand pose
   ===================================================================== */
(function (global) {
  'use strict';
  var T = global.THREE;
  var PI = Math.PI;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function sanitizeName(n) { return String(n || '').replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, ''); }

  var _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion();
  var _v1 = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _v4 = new T.Vector3();
  var _m1 = new T.Matrix4();
  var _e1 = new T.Euler();
  var _e2 = new T.Euler();

  function qx(a) { return _q1.setFromAxisAngle(_v1.set(1, 0, 0), a); }
  function qy(a) { return _q1.setFromAxisAngle(_v1.set(0, 1, 0), a); }
  function qz(a) { return _q1.setFromAxisAngle(_v1.set(0, 0, 1), a); }

  /* =====================================================================
     VRMA — lightweight loader for the CC0 idle clip neutral1.vrma
     · binary glTF 2.0 (JSON chunk + BIN chunk) + VRMC_vrm_animation
     · 52 humanoid rotation tracks + hips translation; the 30 finger tracks are
       constant in neutral1 (a softly closed hand, eased to a relaxed hand by
       TUNE.vrma.fingerRelax so all five digits read clearly on this rig)
     · VRM 1.0 normalized rest pose faces +Z with left = +X; this VRM 0.x rig
       rests facing −Z with left = −X and identity rest rotations, so every
       local rotation is conjugated by the 180° Y turn:  (x,y,z,w) → (−x,y,−z,w)
       and the hips translation delta flips x/z: (dx,dy,dz) → (−dx,dy,−dz)
     · sampled directly with THREE.Quaternion (no ESM / three-vrm-animation)
     ===================================================================== */
  var VRMA_SCRIPT_DIR = (function () {
    try {
      var s = typeof document !== 'undefined' ? document.currentScript : null;
      if (s && s.src) return s.src.replace(/[?#].*$/, '').replace(/\/[^\/]*$/, '/');
    } catch (e) {}
    return '';
  })();
  var VRMA_DEFAULT_URL = VRMA_SCRIPT_DIR + 'neutral1.vrma';

  /* VRM 1.0 humanoid bone name → VRM 0.x humanoid key (our rig's map) */
  function vrmaBoneToVrm0(n) {
    if (/ThumbMetacarpal$/.test(n)) return n.replace(/ThumbMetacarpal$/, 'ThumbProximal');
    if (/ThumbProximal$/.test(n)) return n.replace(/ThumbProximal$/, 'ThumbIntermediate');
    return n;   /* ThumbDistal + Index/Middle/Ring/Little + body bones share names */
  }

  function parseVRMA(buf) {
    var dv = new DataView(buf);
    if (dv.byteLength < 20 || dv.getUint32(0, true) !== 0x46546C67) return null;  /* 'glTF' */
    var off = 12, json = null, binStart = -1, binLen = 0;
    while (off + 8 <= dv.byteLength) {
      var clen = dv.getUint32(off, true), ctype = dv.getUint32(off + 4, true);
      off += 8;
      if (ctype === 0x4E4F534A) {                                                 /* 'JSON' */
        var u8 = new Uint8Array(buf, off, clen);
        var txt = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8').decode(u8) : String.fromCharCode.apply(null, u8);
        json = JSON.parse(txt);
      } else if (ctype === 0x004E4942) {                                           /* 'BIN\0' */
        binStart = off; binLen = clen;
      }
      off += clen;
      if (json && binStart >= 0) break;
    }
    if (!json || binStart < 0) return null;
    var ext = json.extensions && json.extensions.VRMC_vrm_animation;
    var hb = ext && ext.humanoid && ext.humanoid.humanBones;
    var anim = json.animations && json.animations[0];
    if (!hb || !anim) return null;
    var nodes = json.nodes || [];

    function readAcc(idx) {
      var a = json.accessors[idx], bv = json.bufferViews[a.bufferView];
      var comps = a.type === 'SCALAR' ? 1 : a.type === 'VEC3' ? 3 : a.type === 'VEC4' ? 4 : 0;
      if (!comps || a.componentType !== 5126) return null;                        /* float32 only */
      var base = binStart + (bv.byteOffset || 0) + (a.byteOffset || 0);
      var stride = bv.byteStride || comps * 4;
      var out = new Float32Array(a.count * comps);
      for (var i = 0; i < a.count; i++) {
        for (var c = 0; c < comps; c++) out[i * comps + c] = dv.getFloat32(base + i * stride + c * 4, true);
      }
      return out;
    }

    var nodeBone = {};
    for (var k in hb) { if (Object.prototype.hasOwnProperty.call(hb, k)) nodeBone[hb[k].node] = vrmaBoneToVrm0(k); }

    var clip = { duration: 0, tracks: {}, hipsTrans: null, hipsRestY: 0 };
    var chs = anim.channels || [], smps = anim.samplers || [];
    for (var ci = 0; ci < chs.length; ci++) {
      var ch = chs[ci];
      var boneKey = nodeBone[ch.target.node];
      if (!boneKey) continue;
      var sp = smps[ch.sampler];
      var times = readAcc(sp.input), vals = readAcc(sp.output);
      if (!times || !vals) continue;
      var cnt = times.length;
      var tt = times[cnt - 1];
      if (tt > clip.duration) clip.duration = tt;
      if (ch.target.path === 'rotation') {
        var q = new Float32Array(cnt * 4);
        for (var i = 0; i < cnt; i++) {
          q[i * 4] = -vals[i * 4]; q[i * 4 + 1] = vals[i * 4 + 1]; q[i * 4 + 2] = -vals[i * 4 + 2]; q[i * 4 + 3] = vals[i * 4 + 3];
        }
        clip.tracks[boneKey] = { t: times, q: q, n: cnt };
      } else if (ch.target.path === 'translation' && boneKey === 'hips') {
        var nd = nodes[ch.target.node];
        var rest = nd && nd.translation ? nd.translation : [0, 0, 0];
        clip.hipsRestY = rest[1] || 0;
        var d = new Float32Array(cnt * 3);
        for (var j = 0; j < cnt; j++) {
          d[j * 3] = -(vals[j * 3] - rest[0]);
          d[j * 3 + 1] = (vals[j * 3 + 1] - rest[1]);
          d[j * 3 + 2] = -(vals[j * 3 + 2] - rest[2]);
        }
        clip.hipsTrans = { t: times, d: d, n: cnt };
      }
    }
    if (!clip.tracks.hips || !(clip.duration > 0)) return null;
    return clip;
  }

  var _vrmaCache = {};
  var _vvId = new T.Quaternion(0, 0, 0, 1);
  function loadVRMA(url, cb) {
    if (!url || typeof XMLHttpRequest === 'undefined') { cb(null); return; }
    var ent = _vrmaCache[url];
    if (ent) {
      if (ent.clip || ent.failed) { cb(ent.clip); return; }
      ent.cbs.push(cb); return;
    }
    ent = _vrmaCache[url] = { clip: null, failed: false, cbs: [cb] };
    function finish(clip) {
      ent.clip = clip || null; ent.failed = !clip;
      var cbs = ent.cbs; ent.cbs = [];
      for (var i = 0; i < cbs.length; i++) { try { cbs[i](ent.clip); } catch (e) {} }
    }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.onload = function () {
        var ok = xhr.response && (xhr.status === 200 || xhr.status === 206 || xhr.status === 0);
        var clip = null;
        if (ok) { try { clip = parseVRMA(xhr.response); } catch (e) { clip = null; } }
        finish(clip);
      };
      xhr.onerror = function () { finish(null); };
      xhr.send();
    } catch (e) { finish(null); }
  }

  function VRMHero(gltf, opts) {
    opts = opts || {};
    var self = this;
    this.opts = opts;
    this.gltf = gltf;
    this.json = gltf.parser && gltf.parser.json ? gltf.parser.json : null;
    this.vrm = (this.json && this.json.extensions && this.json.extensions.VRM) || null;
    this.group = new T.Group();
    this.group.name = 'heroRig';
    this.model = gltf.scene;
    this.group.add(this.model);
    if (opts.yawOffset) this.model.rotation.y = opts.yawOffset;

    this.bones = {};
    this.restQ = {};
    this.restP = {};
    this.meshes = [];
    this.morphMesh = null;
    var boneList = [];
    this.model.traverse(function (o) {
      if (o.isBone) { self.bones[o.name] = o; boneList.push(o); self.restQ[o.name] = o.quaternion.clone(); self.restP[o.name] = o.position.clone(); }
      if (o.isMesh || o.isSkinnedMesh) {
        self.meshes.push(o);
        if (o.morphTargetInfluences && o.morphTargetInfluences.length) self.morphMesh = o;
      }
    });

    /* ---- humanoid map from VRM json (node index → sanitized node name) ---- */
    this.h = {};
    if (this.vrm && this.vrm.humanoid) {
      var hb = this.vrm.humanoid.humanBones || [];
      for (var i = 0; i < hb.length; i++) {
        var nd = this.json.nodes[hb[i].node];
        var nm = sanitizeName(nd && nd.name);
        if (this.bones[nm]) this.h[hb[i].bone] = this.bones[nm];
      }
    }
    /* friendly aliases used by the pose code */
    var H = this.h;
    this.b = {
      hips: H.hips, spine: H.spine, chest: H.chest, upperChest: H.upperChest, neck: H.neck, head: H.head,
      lShoulder: H.leftShoulder, lArm: H.leftUpperArm, lFore: H.leftLowerArm, lHand: H.leftHand,
      rShoulder: H.rightShoulder, rArm: H.rightUpperArm, rFore: H.rightLowerArm, rHand: H.rightHand,
      lUpLeg: H.leftUpperLeg, lLowLeg: H.leftLowerLeg, lFoot: H.leftFoot, lToes: H.leftToes,
      rUpLeg: H.rightUpperLeg, rLowLeg: H.rightLowerLeg, rFoot: H.rightFoot, rToes: H.rightToes
    };
    /* fingers — the VRM humanoid map carries Thumb/Index/Middle/Ring/Little
       (Proximal·Intermediate·Distal); node names are mixamorig<Side>Hand<Digit><1..3>.
       Keep the per-digit 3-joint chains so each digit can curl and fan on its own. */
    var DIGITS_INIT = ['Index', 'Middle', 'Ring', 'Pinky'];
    this.fingers = { l: [], r: [] };
    this.fingerSets = { l: {}, r: {} };
    ['l', 'r'].forEach(function (sd) {
      var side = sd === 'l' ? 'Left' : 'Right';
      DIGITS_INIT.forEach(function (f) {
        var chain = [];
        for (var k = 1; k <= 3; k++) {
          var bone = self.bones['mixamorig' + side + 'Hand' + f + k];
          if (bone) chain.push(bone);
        }
        if (chain.length) { self.fingerSets[sd][f] = chain; self.fingers[sd].push(chain[0]); }
      });
    });
    this.thumbSets = { l: [], r: [] };
    ['l', 'r'].forEach(function (sd) {
      var tside = sd === 'l' ? 'Left' : 'Right';
      for (var k = 1; k <= 3; k++) {
        var tb = self.bones['mixamorig' + tside + 'HandThumb' + k];
        if (tb) self.thumbSets[sd].push(tb);
      }
    });

    /* ---- expressions ---- */
    this.blend = {};
    if (this.vrm && this.vrm.blendShapeMaster) {
      var groups = this.vrm.blendShapeMaster.blendShapeGroups || [];
      for (var g = 0; g < groups.length; g++) {
        var grp = groups[g];
        var key = grp.presetName || grp.name;
        var binds = [];
        (grp.binds || []).forEach(function (bd) { binds.push({ index: bd.index, weight: (bd.weight === undefined ? 100 : bd.weight) / 100 }); });
        self.blend[key] = binds;
      }
    }
    this._morphTouched = [];
    this._blinkNext = 1.6 + Math.random() * 2.4;
    this._blinkT = -1;
    this._blinkVal = 0;
    this._joyNext = 4.0 + Math.random() * 3.0;
    this._joyT = -1;
    this._joyVal = 0;

    /* ---- spring bones ---- */
    this.springs = [];
    this._initSprings();

    /* ---- measurements ---- */
    this.model.updateMatrixWorld(true);
    this.group.updateMatrixWorld(true);
    var hipW = this.b.hips ? this.b.hips.getWorldPosition(new T.Vector3()) : new T.Vector3(0, 0.85, 0);
    this.hipY = this.group.worldToLocal(hipW.clone()).y;     // hips height in rig-local space (rest)
    this.restHip = this.restP[this.b.hips.name] ? this.restP[this.b.hips.name].clone() : new T.Vector3();
    this.height = (opts.height || 1.5);
    this.scale = this.height / 1.503;   // native mesh height 1.503 m
    this.group.scale.setScalar(this.scale);

    /* ---- materials ---- */
    this.applyMaterials(opts.material);

    /* ---- state ---- */
    this.t = 0;
    this.walkPhase = 0;
    this.runPhase = 0;
    this.lastState = { idle: 1, walk: 0, run: 0, jump: 0, glide: 0, land: 0, air: 0, speed: 0 };
    this.footOffset = 0;
    this.sole = 0;
    this._frame = 0;

    /* ---- VRMA idle clip (vendor/neutral1.vrma, CC0) ---- */
    this.vrma = null;           // parsed clip once loaded
    this.vrmaReady = false;
    this.vrmaFailed = false;
    this.vrmaTracks = [];       // rotation tracks bound to our bones
    this.vrmaFingers = null;    // byte-frozen relaxed hand pose (node name → local quat)
    this.vrmaHips = null;
    this.vrmaHipsPos = new T.Vector3();
    this.vrmaHipScale = 1;
    var vrmaUrl = opts.vrmaUrl === undefined ? VRMA_DEFAULT_URL : opts.vrmaUrl;
    if (vrmaUrl) {
      loadVRMA(vrmaUrl, function (clip) { self._bindVRMA(clip); });
    }
  }

  VRMHero.prototype._bindVRMA = function (clip) {
    if (!clip || !clip.tracks) { this.vrmaFailed = true; return; }
    var trs = [], fingers = {};
    for (var key in clip.tracks) {
      if (!Object.prototype.hasOwnProperty.call(clip.tracks, key)) continue;
      var bone = this.h[key];
      if (!bone) continue;
      var tk = clip.tracks[key];
      var isFinger = /^(left|right)(Thumb|Index|Middle|Ring|Little)/.test(key);
      var restQ = this.restQ[bone.name] || null;
      if (isFinger) {
        /* finger channels are constant in neutral1.vrma → bake the natural relaxed
           5-finger pose (3 joints per digit, thumb included) as the hand base pose.
           fingerRelax < 1 eases each joint's curl angle toward rest (the raw clip
           closes the fingers into a soft fist at ~77° per joint). */
        var fq = new T.Quaternion(tk.q[0], tk.q[1], tk.q[2], tk.q[3]);
        var fr = TUNE.vrma && TUNE.vrma.fingerRelax !== undefined ? TUNE.vrma.fingerRelax : 1;
        if (fr < 1) fq.slerp(_vvId, 1 - fr);
        if (restQ) fq.premultiply(restQ);
        fingers[bone.name] = fq;
      }
      var armSign = key === 'leftUpperArm' ? -1 : (key === 'rightUpperArm' ? 1 : 0);
      var isUpLeg = key === 'leftUpperLeg' || key === 'rightUpperLeg';
      trs.push({ key: key, bone: bone, t: tk.t, q: tk.q, n: tk.n, out: new T.Quaternion(), restQ: restQ, isFinger: isFinger, armSign: armSign, isUpLeg: isUpLeg });
    }
    if (!trs.length) { this.vrmaFailed = true; return; }
    this.vrma = clip;
    this.vrmaTracks = trs;
    this.vrmaFingers = fingers;
    this.vrmaHips = clip.hipsTrans || null;
    this.vrmaHipScale = clip.hipsRestY > 0 ? this.hipY / clip.hipsRestY : 1;
    this.vrmaReady = true;
  };

  var _vv1 = new T.Quaternion(), _vv2 = new T.Quaternion(), _vv3 = new T.Quaternion(), _vvAx = new T.Vector3(0, 0, 1);
  VRMHero.prototype._sampleVRMA = function (t) {
    var clip = this.vrma;
    if (!clip) return;
    var dur = clip.duration || 1e-3;
    var tt = t % dur; if (tt < 0) tt += dur;
    var trs = this.vrmaTracks;
    for (var i = 0; i < trs.length; i++) {
      var tr = trs[i];
      if (tr.isFinger) continue;
      var ts = tr.t, n = tr.n, i0 = 0, i1 = 0, u = 0;
      if (tt <= ts[0]) { i0 = i1 = 0; }
      else if (tt >= ts[n - 1]) { i0 = i1 = n - 1; }
      else {
        var lo = 0, hi = n - 1;
        while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (ts[mid] <= tt) lo = mid; else hi = mid; }
        i0 = lo; i1 = hi; u = (tt - ts[i0]) / (ts[i1] - ts[i0]);
      }
      var q = tr.q;
      _vv1.set(q[i0 * 4], q[i0 * 4 + 1], q[i0 * 4 + 2], q[i0 * 4 + 3]);
      if (i1 === i0) tr.out.copy(_vv1);
      else {
        _vv2.set(q[i1 * 4], q[i1 * 4 + 1], q[i1 * 4 + 2], q[i1 * 4 + 3]);
        if (_vv1.dot(_vv2) < 0) _vv2.set(-_vv2.x, -_vv2.y, -_vv2.z, -_vv2.w);
        tr.out.copy(_vv1).slerp(_vv2, u);
      }
      if (tr.restQ) tr.out.premultiply(tr.restQ);
      if (tr.isUpLeg) {
        var la = TUNE.vrma && TUNE.vrma.legAbd !== undefined ? TUNE.vrma.legAbd : 1;
        if (la !== 1) {
          _e2.setFromQuaternion(tr.out, 'YXZ');
          _e2.z *= la;
          tr.out.setFromEuler(_e2);
        }
      }
      if (tr.armSign) {
        /* proportion fix: abduct the upper arms outward so the hands hang clear of
           this rig's wider skirt (rotation about the model-space Z axis at the shoulder) */
        var ao = TUNE.vrma && TUNE.vrma.armOut ? TUNE.vrma.armOut : 0;
        if (ao) tr.out.premultiply(_vv3.setFromAxisAngle(_vvAx, tr.armSign * ao));
        var af = TUNE.vrma && TUNE.vrma.armFwd ? TUNE.vrma.armFwd : 0;
        if (af) tr.out.premultiply(_vv3.setFromAxisAngle(_vvAx.set(1, 0, 0), af));
        _vvAx.set(0, 0, 1);
      }
    }
    if (this.vrmaHips && this.b.hips) {
      var h = this.vrmaHips, d = h.d, th = h.t, nh = h.n, j0 = 0, j1 = 0, uh = 0;
      if (tt <= th[0]) { j0 = j1 = 0; }
      else if (tt >= th[nh - 1]) { j0 = j1 = nh - 1; }
      else {
        var lo2 = 0, hi2 = nh - 1;
        while (hi2 - lo2 > 1) { var mid2 = (lo2 + hi2) >> 1; if (th[mid2] <= tt) lo2 = mid2; else hi2 = mid2; }
        j0 = lo2; j1 = hi2; uh = (tt - th[j0]) / (th[j1] - th[j0]);
      }
      var sc = this.vrmaHipScale;
      this.vrmaHipsPos.copy(this.restHip);
      this.vrmaHipsPos.x += (d[j0 * 3] + (d[j1 * 3] - d[j0 * 3]) * uh) * sc;
      this.vrmaHipsPos.y += (d[j0 * 3 + 1] + (d[j1 * 3 + 1] - d[j0 * 3 + 1]) * uh) * sc;
      this.vrmaHipsPos.z += (d[j0 * 3 + 2] + (d[j1 * 3 + 2] - d[j0 * 3 + 2]) * uh) * sc;
    }
  };

  VRMHero.prototype.applyMaterials = function (opt) {
    var self = this, o = opt || {};
    this.meshes.forEach(function (m) {
      m.frustumCulled = false;
      m.castShadow = o.castShadow !== false;
      m.receiveShadow = !!o.receiveShadow;
      m.renderOrder = o.renderOrder === undefined ? 1 : o.renderOrder;
      var mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach(function (mt) {
        if (!mt) return;
        if (mt.map) { mt.map.anisotropy = o.aniso || 4; }
        if (mt.isMeshStandardMaterial) {
          mt.roughness = o.roughness === undefined ? 0.86 : o.roughness;
          mt.metalness = o.metalness === undefined ? 0.0 : o.metalness;
          mt.envMapIntensity = o.envMapIntensity === undefined ? 0.55 : o.envMapIntensity;
          mt.side = o.doubleSide === false ? T.FrontSide : T.DoubleSide;
          mt.toneMapped = true;
        }
        /* the "Mouth" mesh gets an alpha-ish boost so the interior never shows as a dark hole */
        if (m.name === 'Mouth') {
          mt.depthWrite = true;
          mt.side = T.DoubleSide;
        }
      });
    });
  };

  /* =====================================================================
     SPRING BONES (secondary animation)
     ===================================================================== */
  VRMHero.prototype._initSprings = function () {
    if (!this.vrm || !this.vrm.secondaryAnimation) return;
    var sa = this.vrm.secondaryAnimation;
    var groups = sa.boneGroups || [];
    var self = this;
    var byName = this.bones;
    var nodeName = function (idx) { var n = self.json.nodes[idx]; return n ? sanitizeName(n.name) : null; };
    var chains = [];
    for (var gi = 0; gi < groups.length; gi++) {
      var g = groups[gi];
      var roots = g.bones || [];
      for (var ri = 0; ri < roots.length; ri++) {
        var chain = [];
        var idx = roots[ri];
        var guard = 0;
        while (idx !== undefined && guard++ < 8) {
          var nm = nodeName(idx);
          var bone = byName[nm];
          if (!bone) break;
          /* tail: the child in the hierarchy that is a bone (not an *_end helper) */
          var childBone = null, childEnd = null;
          for (var ci = 0; ci < bone.children.length; ci++) {
            var c = bone.children[ci];
            if (c.isBone && /_end$/i.test(c.name)) childEnd = c;
            else if (c.isBone) childBone = c;
          }
          var tail = childBone || childEnd;
          if (!tail) break;
          chain.push({
            bone: bone,
            restQ: bone.quaternion.clone(),
            v: tail.position.clone(),          // rest local offset to tail
            L: tail.position.length()
          });
          /* follow the child bone in the same group list if it's listed as a spring root too (it isn't here) */
          if (!childBone) break;
          var childName = childBone.name;
          /* chain continues only while the next node is in the json hierarchy under this root */
          if (/_end$/i.test(childName)) break;
          /* map child bone back to its node index */
          var nextIdx = -1;
          for (var k = 0; k < self.json.nodes.length; k++) { if (sanitizeName(self.json.nodes[k].name) === childName) { nextIdx = k; break; } }
          if (nextIdx < 0) break;
          /* stop when the child has no bone child either */
          var nextBone = null;
          for (var ci2 = 0; ci2 < childBone.children.length; ci2++) if (childBone.children[ci2].isBone) nextBone = childBone.children[ci2];
          if (!nextBone) break;
          idx = nextIdx;
        }
        if (!chain.length) continue;
        /* side / frontness must be read in MODEL space: the rig may be yawed
           (yawOffset π in worlds 01·02), which would otherwise flip left/right
           and front/back for the cloth drive */
        var rpW = chain[0].bone.getWorldPosition(new T.Vector3());
        var rp = this.model.worldToLocal(rpW.clone());
        var isSleeve = /Sleeve/i.test(chain[0].bone.name);
        chains.push({
          bones: chain,
          stiffness: clamp(g.stiffiness === undefined ? 0.6 : g.stiffiness, 0.05, 1),
          gravity: g.gravityPower === undefined ? 0.3 : g.gravityPower,
          drag: g.dragForce === undefined ? 0.4 : g.dragForce,
          kind: isSleeve ? 'sleeve' : 'cloth',
          side: rp.x < 0 ? -1 : 1,
          frontness: Math.max(0, -rp.z) / 0.09,    // 1 = front panel, ~0.5 = side, 0 = back
          lateral: (rp.x * rp.x) / Math.max(1e-6, rp.x * rp.x + rp.z * rp.z),  // 1 = side panel, 0 = front/back centre
          driveQ: new T.Quaternion()
        });
      }
    }
    for (var i = 0; i < chains.length; i++) {
      var ch = chains[i];
      for (var j = 0; j < ch.bones.length; j++) {
        ch.bones[j].tail = new T.Vector3();
        ch.bones[j].prev = new T.Vector3();
        ch.bones[j].init = false;
        ch.bones[j].lastP = new T.Vector3();
      }
    }
    this.springs = chains;
  };

  var _sP = new T.Vector3(), _sRestDir = new T.Vector3(), _sRestTail = new T.Vector3(), _sCurDir = new T.Vector3(), _sNext = new T.Vector3(), _sVel = new T.Vector3();
  var _sQP = new T.Quaternion(), _sQW0 = new T.Quaternion(), _sQD = new T.Quaternion(), _sQL = new T.Quaternion(), _sQT = new T.Quaternion();

  VRMHero.prototype._updateSprings = function (dt, t) {
    if (!this.springs.length) return;
    dt = Math.min(dt, 1 / 30);
    var step = Math.min(1, dt * 60);
    for (var ci = 0; ci < this.springs.length; ci++) {
      var ch = this.springs[ci];
      var stiff = ch.stiffness, grav = ch.gravity, drag = ch.drag;
      for (var bi = 0; bi < ch.bones.length; bi++) {
        var sb = ch.bones[bi], bone = sb.bone;
        bone.parent.updateWorldMatrix(true, false);
        bone.getWorldPosition(_sP);                       // pivot (parent-driven)
        bone.parent.getWorldQuaternion(_sQP);             // P: parent world quat
        /* W0 = P * driveQ * restQ : world rest orientation of this joint */
        _sQW0.copy(_sQP).multiply(ch.driveQ).multiply(sb.restQ);
        _sRestDir.copy(sb.v).normalize().applyQuaternion(_sQW0);
        _sRestTail.copy(_sP).addScaledVector(_sRestDir, sb.L);

        if (!sb.init || sb.lastP.distanceToSquared(_sP) > 4.0 || sb.tail.distanceToSquared(_sRestTail) > 4.0) {
          sb.tail.copy(_sRestTail); sb.prev.copy(_sRestTail); sb.init = true;
        }
        sb.lastP.copy(_sP);

        /* verlet integration: inertia + gravity + wind, pulled back to the rest tail */
        _sVel.copy(sb.tail).sub(sb.prev);
        var damp = 1 - clamp(drag * 0.55, 0.05, 0.85);
        _sNext.copy(sb.tail).addScaledVector(_sVel, damp);
        _sNext.y -= grav * 0.55 * dt * dt * 60 * step;
        var wind = (ch.kind === 'sleeve' ? 0.30 : 0.45) * Math.sin(t * 1.7 + ci * 1.3 + bi * 0.8);
        _sNext.x += wind * dt * 0.012;
        _sNext.lerp(_sRestTail, clamp(stiff * 0.10 * step, 0, 0.5));
        /* keep bone length */
        _sCurDir.copy(_sNext).sub(_sP);
        if (_sCurDir.lengthSq() < 1e-10) _sCurDir.copy(_sRestDir);
        _sCurDir.normalize();
        _sNext.copy(_sP).addScaledVector(_sCurDir, sb.L);
        sb.prev.copy(sb.tail); sb.tail.copy(_sNext);

        /* clamp swing cone against the animated rest direction */
        var maxA = ch.kind === 'sleeve' ? 0.55 : 0.60;
        if (_sRestDir.dot(_sCurDir) < Math.cos(maxA)) {
          _sCurDir.lerp(_sRestDir, 0.6).normalize();
          _sNext.copy(_sP).addScaledVector(_sCurDir, sb.L);
          sb.tail.copy(_sNext);
        }
        /* qD: restDir → curDir (world); local = P^-1 * qD * W0 */
        _sQD.setFromUnitVectors(_sRestDir, _sCurDir);
        _sQL.copy(_sQD).multiply(_sQW0);
        _sQT.copy(_sQP).invert();
        bone.quaternion.copy(_sQT.multiply(_sQL));
        bone.updateMatrixWorld(true);
      }
    }
  };

  /* =====================================================================
     POSE — procedural keyframe layers (angles in radians)
     ===================================================================== */
  /* TUNE is the single tuning table for the natural silhouette. All values
     were measured on this rig (sheepgirl.vrm, 85 joints, rest pose = T-pose
     with identity rest rotations):
       · arms hang ~72.8° down from the T-pose (≈15-16° off vertical) instead
         of the stiff ~61° A-pose; elbows stay softly bent (~19°); wrists neutral
       · fingers rotate about their local Z (curl) and Y (splay); thumb
         adduction needs the opposite Z sign, its curl lives on local Y
       · idle = quiet breathing (chest, shoulders, hips) + slow contrapposto
         weight shift; the legs counter-rotate so both feet stay planted */
  var TUNE = {
    idle: {
      armLower: 1.270, armLowerBr: 0.013,     // 72.8° down from horizontal (+ breath)
      armSwing: 0.160, armSwingBr: 0.016,     // hands rest a touch in front of the hip line
      armSway: 0.050,                         // the arm on the weighted side drifts a hair forward
      armTwist: 0.460,                        // palm turns softly toward the thigh
      elbow: 0.340, elbowBr: 0.028,           // ~19.5° soft elbow flexion
      shoulderDrop: 0.050, shoulderBr: 0.020, // shoulder girdle relaxes, lifts on inhale
      wristFlex: 0.050,                       // hand hangs neutral, slight palmar flexion
      curl: 0.95, curlBr: 0.018,              // fallback hand only (neutral1.vrma supplies the real relaxed hand)
      thumb: 0.32, thumbAdd: 0.0,             // no sideways thumb break (spider-hand fix)
      splay: 2.5,                             // fallback only: closes the T-pose finger fan
      breath: 1.75, breathBob: 0.0030,
      sway: 0.50,                             // slow weight shift (~12.5 s cycle)
      shift: 0.013, roll: 0.028, yaw: 0.020,  // pelvis glide / tilt / turn
      spineCounter: 0.023, chestCounter: 0.007, upperCounter: 0.004, headCounter: -0.006,
      legLen: 0.70,
      stance: 0.028, thighBase: 0.018, kneeBase: 0.04, kneeSway: 0.035,
      headDrift: 0.075
    },
    walk: {
      armLower: 1.270, armSwing: 0.22, armSwingBias: 0.42, armTwist: 0.46,
      armOut: 0.42, elbowBack: 1.0,           // as an arm drifts back the elbow bends and lifts it off the skirt
      shoulderDrop: 0.05, elbowBase: 0.36, elbowSwing: 0.22, wristFlex: 0.05,
      curl: 0.95, thumb: 0.32, thumbAdd: 0.0, splay: 2.5
    },
    run: {
      armLower: 1.250, armSwing: 0.60, armSwingBias: 0.16, armTwist: 0.46,
      shoulderDrop: 0.05, elbowBase: 1.16, elbowSwing: 0.26, wristFlex: 0.05,
      curl: 1.05, thumb: 0.35, thumbAdd: 0.0, splay: 2.5
    },
    jump: { armLower: 0.80, elbow: 0.62, curl: 0.95, thumb: 0.32, thumbAdd: 0.0 },
    glide: { armLower: 0.52, elbow: 0.24, curl: 0.85, thumb: 0.28, thumbAdd: 0.0 },
    land: { armLower: 0.92, elbow: 0.48, curl: 0.95, thumb: 0.32, thumbAdd: 0.0 },
    /* skirt cloth drive: panels follow their same-side thigh (kBase + kFront·frontness),
       forward-thigh panels also lift with the knee (same response as the v3.0 rig);
       kAbd adds the thigh's sideways (abduction) angle so a wide idle stance keeps the
       thigh inside its panel */
    cloth: { kBase: 0.95, kFront: 0.04, knee: 0.10, kAbd: 1.35, abdMin: 0.90 },
    /* neutral1.vrma retarget proportion fix: this rig's shoulders are narrower and its
       skirt wider than the clip's authoring skeleton, so the hanging arms abduct a
       little outward to clear the skirt (radians), the stance's thigh abduction is
       scaled (legAbd) to fit the skirt, and the clip's closed-hand finger curl (77°
       per joint → a fist on these shorter fingers) is eased to a natural relaxed hand
       (fingerRelax 0.40 → ~31° per joint, all 5 digits clearly readable, no thumb pinch) */
    vrma: { armOut: 0.295, armFwd: 0.0, legAbd: 0.85, fingerRelax: 0.40 },
    /* per-digit curl multipliers [proximal, middle, distal] — fallback path only:
       with neutral1.vrma loaded the 30 finger bones take the clip's relaxed hand pose */
    fingers: {
      seg: {
        Index: [0.80, 1.00, 0.72],
        Middle: [0.92, 1.10, 0.80],
        Ring: [1.00, 1.16, 0.84],
        Pinky: [1.10, 1.22, 0.90]
      },
      close: { Index: 0.11, Middle: 0.0, Ring: 0.05, Pinky: 0.12 },
      /* thumb joint factors [adduction, curl] on proximal / middle / distal */
      thumbAddF: [0.55, 0.45, 0.0],
      thumbCurlF: [0.30, 0.55, 0.55]
    }
  };

  function makeAcc() {
    return {
      hips: { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 },
      spine: { x: 0, y: 0, z: 0 }, chest: { x: 0, y: 0, z: 0 }, upperChest: { x: 0, y: 0, z: 0 },
      neck: { x: 0, y: 0, z: 0 }, head: { x: 0, y: 0, z: 0 },
      lShoulder: { x: 0, y: 0, z: 0 }, rShoulder: { x: 0, y: 0, z: 0 },
      lArm: { lower: 0, swing: 0, twist: 0 }, rArm: { lower: 0, swing: 0, twist: 0 },
      lFore: { bend: 0 }, rFore: { bend: 0 },
      lHand: { x: 0, y: 0, z: 0 }, rHand: { x: 0, y: 0, z: 0 },
      lUpLeg: { x: 0, y: 0, z: 0 }, rUpLeg: { x: 0, y: 0, z: 0 },
      lLowLeg: { bend: 0 }, rLowLeg: { bend: 0 },
      lFoot: { x: 0, y: 0, z: 0 }, rFoot: { x: 0, y: 0, z: 0 },
      lToes: { x: 0 }, rToes: { x: 0 },
      curl: 0, curlL: 0, curlR: 0, thumb: 0, thumbAdd: 0, splay: 0
    };
  }

  /* --- IDLE: relaxed standing — arms at the sides, soft elbows, fingers
         loosely curled; quiet breathing + slow contrapposto weight shift --- */
  function addIdle(A, t, w) {
    var K = TUNE.idle;
    var br = Math.sin(t * K.breath);                // breathing (inhale = +)
    var br2 = Math.sin(t * K.breath - 0.55);
    var sw = Math.sin(t * K.sway);                  // +1 = weight settles over the LEFT leg
    var swH = Math.sin(t * K.sway * 0.6 + 1.05);    // slower drift for the head

    /* contrapposto: pelvis glides over the standing leg, free hip drops, torso counters */
    var hz = -K.roll * sw;                          // pelvis roll: right (free) hip drops when sw > 0
    var hx = -K.shift * sw;                         // lateral glide toward the standing leg
    var hy = -K.yaw * sw;                           // slight pelvis turn
    var lean = -hx / K.legLen;                      // leg tilt that keeps both ankles planted
    A.hips.dx += hx * w; A.hips.z += hz * w; A.hips.y += hy * w;
    A.hips.dy += (K.breathBob * br) * w;
    A.spine.z += (K.spineCounter * sw) * w;
    A.spine.y += (-hy * 0.55) * w;
    A.spine.x += (0.020 + 0.006 * br) * w;
    A.chest.z += (K.chestCounter * sw) * w;
    A.chest.x += (-0.006 * br2) * w;               // inhale opens the chest
    A.upperChest.z += (K.upperCounter * sw) * w;
    A.upperChest.x += (-0.006 * br2) * w;
    A.neck.x += (-0.010 + 0.005 * br2) * w;
    A.head.x += (-0.010 - 0.008 * br2) * w;
    A.head.y += (K.headDrift * swH + 0.02 * sw) * w;
    A.head.z += (K.headCounter * sw) * w;

    /* legs: stance + counter-rotation so the feet neither slide nor tilt.
       The free-side knee softens; thigh swings forward by half the knee angle
       (keeps the ankle over its spot) and the ankle compensates the rest so
       the sole stays flat. */
    A.lUpLeg.z += (K.stance + hz - lean) * w;
    A.rUpLeg.z += (K.stance + lean - hz) * w;
    A.lUpLeg.y += (-hy) * w; A.rUpLeg.y += (-hy) * w;
    A.lFoot.z += (-lean) * w; A.rFoot.z += (lean) * w;
    var knL = K.kneeBase - K.kneeSway * sw, knR = K.kneeBase + K.kneeSway * sw;
    var thL = K.thighBase + 0.5 * knL, thR = K.thighBase + 0.5 * knR;
    A.lUpLeg.x += thL * w; A.rUpLeg.x += thR * w;
    A.lLowLeg.bend += knL * w; A.rLowLeg.bend += knR * w;
    A.lFoot.x += (knL - thL) * w; A.rFoot.x += (knR - thR) * w;
    A.lToes.x += 0.02 * w; A.rToes.x += 0.02 * w;

    /* arms hang close, elbows softly bent, palms toward the thighs */
    A.lShoulder.z += (K.shoulderDrop - K.shoulderBr * br2) * w;
    A.rShoulder.z += (K.shoulderDrop - K.shoulderBr * br2) * w;
    var low = K.armLower + K.armLowerBr * br;
    A.lArm.lower += low * w; A.rArm.lower += low * w;
    A.lArm.swing += (K.armSwing + K.armSwingBr * br + K.armSway * Math.max(0, sw)) * w;
    A.rArm.swing += (K.armSwing + K.armSwingBr * br + K.armSway * Math.max(0, -sw)) * w;
    A.lArm.twist += K.armTwist * w; A.rArm.twist += K.armTwist * w;
    A.lFore.bend += (K.elbow + K.elbowBr * br) * w;
    A.rFore.bend += (K.elbow + K.elbowBr * br) * w;
    A.lHand.z += K.wristFlex * w; A.rHand.z += K.wristFlex * w;

    /* relaxed hand */
    A.curl += (K.curl + K.curlBr * br2) * w;
    A.thumb += K.thumb * w; A.thumbAdd += K.thumbAdd * w;
    A.splay += K.splay * w;
  }

  /* --- WALK: grounded stroll, contra-lateral arm swing close to the body --- */
  function addWalk(A, ph, w) {
    var K = TUNE.walk;
    var s = Math.sin(ph), c = Math.cos(ph);
    var A_t = 0.30, K_ = 0.52;
    var lTh = A_t * s + 0.03, rTh = -A_t * s + 0.03;
    var lKn = 0.07 + K_ * Math.pow(Math.max(0, c), 1.35) + 0.14 * Math.max(0, -s);
    var rKn = 0.07 + K_ * Math.pow(Math.max(0, -c), 1.35) + 0.14 * Math.max(0, s);
    A.lUpLeg.x += lTh * w; A.rUpLeg.x += rTh * w;
    A.lLowLeg.bend += lKn * w; A.rLowLeg.bend += rKn * w;
    A.lFoot.x += (lKn - lTh) * 0.85 * w; A.rFoot.x += (rKn - rTh) * 0.85 * w;
    A.lToes.x += (0.30 * Math.max(0, -s)) * w; A.rToes.x += (0.30 * Math.max(0, s)) * w;

    A.hips.dy += 0.014 * Math.cos(2 * ph) * w;
    A.hips.y += -0.070 * s * w;
    A.hips.z += 0.024 * s * w;
    A.hips.x += 0.030 * w;
    A.spine.y += 0.050 * s * w;
    A.spine.z += -0.018 * s * w;
    A.spine.x += 0.040 * w;
    A.chest.y += 0.060 * s * w;
    A.upperChest.y += 0.03 * s * w;
    A.neck.y += -0.05 * s * w;
    A.head.y += -0.04 * s * w;
    A.head.x += -0.025 * w;

    A.lShoulder.z += K.shoulderDrop * w; A.rShoulder.z += K.shoulderDrop * w;
    A.lArm.lower += K.armLower * w; A.rArm.lower += K.armLower * w;
    A.lArm.swing += (-K.armSwing * s + K.armSwingBias) * w;
    A.rArm.swing += (K.armSwing * s + K.armSwingBias) * w;
    A.lArm.twist += K.armTwist * w; A.rArm.twist += K.armTwist * w;
    var backL = Math.max(0, K.armSwing * s - K.armSwingBias), backR = Math.max(0, -K.armSwing * s - K.armSwingBias);
    A.lArm.lower -= K.armOut * backL * w; A.rArm.lower -= K.armOut * backR * w;
    A.lFore.bend += (K.elbowBase + K.elbowSwing * Math.max(0, -s) + K.elbowBack * backL) * w;
    A.rFore.bend += (K.elbowBase + K.elbowSwing * Math.max(0, s) + K.elbowBack * backR) * w;
    A.lHand.z += K.wristFlex * w; A.rHand.z += K.wristFlex * w;
    A.curl += K.curl * w; A.thumb += K.thumb * w; A.thumbAdd += K.thumbAdd * w; A.splay += K.splay * w;
  }

  /* --- RUN: forward drive, high knees, pumping bent arms --- */
  function addRun(A, ph, w) {
    var K = TUNE.run;
    var s = Math.sin(ph), c = Math.cos(ph);
    var A_t = 0.56, K_ = 1.02;
    var lTh = clamp(A_t * s + 0.10, -0.40, 0.64), rTh = clamp(-A_t * s + 0.10, -0.40, 0.64);
    var lKn = 0.22 + K_ * Math.pow(Math.max(0, c), 1.15) + 0.30 * Math.max(0, -s);
    var rKn = 0.22 + K_ * Math.pow(Math.max(0, -c), 1.15) + 0.30 * Math.max(0, s);
    A.lUpLeg.x += lTh * w; A.rUpLeg.x += rTh * w;
    A.lLowLeg.bend += lKn * w; A.rLowLeg.bend += rKn * w;
    A.lFoot.x += (lKn * 0.72 - lTh * 0.55 + 0.18) * w; A.rFoot.x += (rKn * 0.72 - rTh * 0.55 + 0.18) * w;
    A.lToes.x += (0.45 * Math.max(0, -s)) * w; A.rToes.x += (0.45 * Math.max(0, s)) * w;

    A.hips.dy += 0.030 * Math.cos(2 * ph) * w;
    A.hips.y += -0.10 * s * w;
    A.hips.z += 0.04 * s * w;
    A.hips.x += 0.11 * w;
    A.spine.x += 0.10 * w; A.chest.x += 0.06 * w;
    A.spine.y += 0.11 * s * w; A.chest.y += 0.10 * s * w;
    A.upperChest.y += 0.04 * s * w;
    A.spine.z += -0.03 * s * w;
    A.neck.x += -0.08 * w; A.head.x += -0.08 * w;
    A.neck.y += -0.08 * s * w; A.head.y += -0.05 * s * w;

    A.lShoulder.z += K.shoulderDrop * w; A.rShoulder.z += K.shoulderDrop * w;
    A.lArm.lower += K.armLower * w; A.rArm.lower += K.armLower * w;
    A.lArm.swing += (-K.armSwing * s + K.armSwingBias) * w;
    A.rArm.swing += (K.armSwing * s + K.armSwingBias) * w;
    A.lArm.twist += K.armTwist * w; A.rArm.twist += K.armTwist * w;
    A.lFore.bend += (K.elbowBase + K.elbowSwing * Math.max(0, -s)) * w;
    A.rFore.bend += (K.elbowBase + K.elbowSwing * Math.max(0, s)) * w;
    A.lHand.z += K.wristFlex * w; A.rHand.z += K.wristFlex * w;
    A.curl += K.curl * w; A.thumb += K.thumb * w; A.thumbAdd += K.thumbAdd * w; A.splay += K.splay * w;
  }

  /* --- JUMP (airborne, rising) --- */
  function addJump(A, w) {
    var K = TUNE.jump;
    A.hips.x += 0.06 * w;
    A.spine.x += -0.03 * w;
    A.lUpLeg.x += 0.30 * w; A.rUpLeg.x += 0.14 * w;
    A.lLowLeg.bend += 0.58 * w; A.rLowLeg.bend += 0.46 * w;
    A.lFoot.x += -0.20 * w; A.rFoot.x += -0.12 * w;
    A.lArm.lower += K.armLower * w; A.rArm.lower += K.armLower * w;
    A.lArm.swing += -0.18 * w; A.rArm.swing += -0.18 * w;
    A.lArm.twist += -0.10 * w; A.rArm.twist += 0.10 * w;
    A.lFore.bend += K.elbow * w; A.rFore.bend += K.elbow * w;
    A.head.x += -0.06 * w;
    A.curl += K.curl * w; A.thumb += K.thumb * w; A.thumbAdd += K.thumbAdd * w; A.splay += 2.5 * w;
  }

  /* --- GLIDE (body tilted forward by the engine; arms swept like wings, legs trailing) --- */
  function addGlide(A, t, w) {
    var K = TUNE.glide;
    var fl = Math.sin(t * 1.6);
    A.hips.x += 0.10 * w;
    A.spine.x += -0.06 * w; A.chest.x += -0.04 * w;
    A.neck.x += -0.16 * w; A.head.x += -0.20 * w;
    A.lUpLeg.x += -0.10 * w; A.rUpLeg.x += -0.02 * w;
    A.lLowLeg.bend += 0.20 * w; A.rLowLeg.bend += 0.34 * w;
    A.lFoot.x += -0.32 * w; A.rFoot.x += -0.36 * w;
    A.lArm.lower += K.armLower * w + 0.03 * fl * w; A.rArm.lower += K.armLower * w + 0.03 * fl * w;
    A.lArm.swing += -0.34 * w; A.rArm.swing += -0.34 * w;
    A.lArm.twist += -0.30 * w; A.rArm.twist += 0.30 * w;
    A.lFore.bend += K.elbow * w; A.rFore.bend += K.elbow * w;
    A.curl += K.curl * w; A.thumb += K.thumb * w; A.thumbAdd += K.thumbAdd * w; A.splay += 2.5 * w;
  }

  /* --- LAND (soft knee absorb) --- */
  function addLand(A, w) {
    var K = TUNE.land;
    A.hips.dy += -0.02 * w;
    A.hips.x += 0.10 * w;
    A.spine.x += 0.08 * w;
    A.lUpLeg.x += 0.34 * w; A.rUpLeg.x += 0.34 * w;
    A.lLowLeg.bend += 0.62 * w; A.rLowLeg.bend += 0.62 * w;
    A.lFoot.x += -0.24 * w; A.rFoot.x += -0.24 * w;
    A.lArm.lower += K.armLower * w; A.rArm.lower += K.armLower * w;
    A.lArm.swing += 0.20 * w; A.rArm.swing += 0.20 * w;
    A.lFore.bend += K.elbow * w; A.rFore.bend += K.elbow * w;
    A.head.x += 0.04 * w;
    A.curl += K.curl * w; A.thumb += K.thumb * w; A.thumbAdd += K.thumbAdd * w; A.splay += 2.5 * w;
  }

  /* --- apply accumulated pose to the skeleton --- */
  var DIGITS = ['Index', 'Middle', 'Ring', 'Pinky'];
  var SPLAY_SIGN = { Index: 1, Middle: 0, Ring: -1, Pinky: -1 };

  VRMHero.prototype._applyPose = function (A) {
    var b = this.b;
    var self = this;
    function restQ(bone) { return self.restQ[bone.name] || _q1.identity(); }

    /* torso chain (positive x = lean forward) */
    if (b.hips) {
      _e1.set(-A.hips.x, A.hips.y, A.hips.z, 'YXZ'); b.hips.quaternion.setFromEuler(_e1);
      b.hips.position.copy(this.restHip);
      b.hips.position.x += A.hips.dx || 0;
      b.hips.position.y += A.hips.dy || 0;
      b.hips.position.z += A.hips.dz || 0;
    }
    if (b.spine) { _e1.set(-A.spine.x, A.spine.y, A.spine.z, 'YXZ'); b.spine.quaternion.setFromEuler(_e1); }
    if (b.chest) { _e1.set(-A.chest.x, A.chest.y, A.chest.z, 'YXZ'); b.chest.quaternion.setFromEuler(_e1); }
    if (b.upperChest) { _e1.set(-A.upperChest.x, A.upperChest.y, A.upperChest.z, 'YXZ'); b.upperChest.quaternion.setFromEuler(_e1); }
    if (b.neck) { _e1.set(-A.neck.x, A.neck.y, A.neck.z, 'YXZ'); b.neck.quaternion.setFromEuler(_e1); }
    if (b.head) { _e1.set(-A.head.x, A.head.y, A.head.z, 'YXZ'); b.head.quaternion.setFromEuler(_e1); }

    /* shoulders (z: + = drop the shoulder tip on either side) */
    if (b.lShoulder) { _e1.set(0, 0, A.lShoulder.z, 'XYZ'); b.lShoulder.quaternion.setFromEuler(_e1); }
    if (b.rShoulder) { _e1.set(0, 0, -A.rShoulder.z, 'XYZ'); b.rShoulder.quaternion.setFromEuler(_e1); }

    /* arms: q = Rx(swing) * Rz(±lower) * Rx(twist) */
    if (b.lArm) {
      b.lArm.quaternion.copy(restQ(b.lArm)).multiply(_q3.setFromAxisAngle(_v1.set(1, 0, 0), A.lArm.swing))
        .multiply(_q2.setFromAxisAngle(_v1.set(0, 0, 1), A.lArm.lower))
        .multiply(_q1.setFromAxisAngle(_v1.set(1, 0, 0), A.lArm.twist));
    }
    if (b.rArm) {
      b.rArm.quaternion.copy(restQ(b.rArm)).multiply(_q3.setFromAxisAngle(_v1.set(1, 0, 0), A.rArm.swing))
        .multiply(_q2.setFromAxisAngle(_v1.set(0, 0, 1), -A.rArm.lower))
        .multiply(_q1.setFromAxisAngle(_v1.set(1, 0, 0), A.rArm.twist));
    }
    /* elbows: hinge about local Y (left −, right + bends the forearm forward) */
    if (b.lFore) { _e1.set(0, -A.lFore.bend, 0, 'XYZ'); b.lFore.quaternion.setFromEuler(_e1); }
    if (b.rFore) { _e1.set(0, A.rFore.bend, 0, 'XYZ'); b.rFore.quaternion.setFromEuler(_e1); }
    if (b.lHand) { _e1.set(A.lHand.x, A.lHand.y, A.lHand.z, 'XYZ'); b.lHand.quaternion.setFromEuler(_e1); }
    if (b.rHand) { _e1.set(-A.rHand.x, -A.rHand.y, -A.rHand.z, 'XYZ'); b.rHand.quaternion.setFromEuler(_e1); }

    /* fingers: relaxed 5-finger hand pose baked from neutral1.vrma (30 finger
       bones · thumb metacarpal/proximal/distal + 4 digits × 3 joints) — used in
       every state so walk/run keep the same natural hand. Procedural curl only
       runs as a fallback when the clip could not be loaded (no splay/thumbAdd
       sideways breaking any more). */
    if (this.vrmaFingers) {
      for (var fn in this.vrmaFingers) {
        if (!Object.prototype.hasOwnProperty.call(this.vrmaFingers, fn)) continue;
        var fb = this.bones[fn];
        if (fb) fb.quaternion.copy(this.vrmaFingers[fn]);
      }
    } else {
      var FS = TUNE.fingers;
      for (var sd = 0; sd < 2; sd++) {
        var side = sd === 0 ? 'l' : 'r';
        var sign = sd === 0 ? 1 : -1;
        var sets = this.fingerSets[side];
        var ampCurl = A.curl + (sd === 0 ? A.curlL : A.curlR);
        for (var d = 0; d < DIGITS.length; d++) {
          var dg = DIGITS[d], chain = sets[dg];
          if (!chain) continue;
          var segs = FS.seg[dg];
          for (var k = 0; k < chain.length && k < 3; k++) {
            var q = chain[k].quaternion.copy(restQ(chain[k]));
            if (k === 0 && A.splay) q.multiply(_q2.setFromAxisAngle(_v1.set(0, 1, 0), sign * SPLAY_SIGN[dg] * FS.close[dg] * A.splay));
            q.multiply(_q1.setFromAxisAngle(_v1.set(0, 0, 1), sign * ampCurl * segs[k]));
          }
        }
        /* thumb: adduction about Z (mirrored sign), curl about Y (same side sign) */
        var th = this.thumbSets[side];
        for (var m = 0; m < th.length && m < 3; m++) {
          var qt = th[m].quaternion.copy(restQ(th[m]));
          if (FS.thumbAddF[m] && A.thumbAdd) qt.multiply(_q2.setFromAxisAngle(_v1.set(0, 0, 1), -sign * A.thumbAdd * FS.thumbAddF[m]));
          if (FS.thumbCurlF[m]) qt.multiply(_q1.setFromAxisAngle(_v1.set(0, 1, 0), sign * A.thumb * FS.thumbCurlF[m]));
        }
      }
    }

    /* legs: upLeg q = Rx(swing) * Ry(twist) * Rz(out) ; knee bend = Rx(−bend) ; foot = Rx(pitch) * Rz(roll) */
    if (b.lUpLeg) { _e1.set(A.lUpLeg.x, A.lUpLeg.y, -A.lUpLeg.z, 'YXZ'); b.lUpLeg.quaternion.setFromEuler(_e1); }
    if (b.rUpLeg) { _e1.set(A.rUpLeg.x, A.rUpLeg.y, A.rUpLeg.z, 'YXZ'); b.rUpLeg.quaternion.setFromEuler(_e1); }
    if (b.lLowLeg) { _e1.set(-A.lLowLeg.bend, 0, 0, 'XYZ'); b.lLowLeg.quaternion.setFromEuler(_e1); }
    if (b.rLowLeg) { _e1.set(-A.rLowLeg.bend, 0, 0, 'XYZ'); b.rLowLeg.quaternion.setFromEuler(_e1); }
    if (b.lFoot) { _e1.set(A.lFoot.x, A.lFoot.y || 0, A.lFoot.z, 'XYZ'); b.lFoot.quaternion.setFromEuler(_e1); }
    if (b.rFoot) { _e1.set(A.rFoot.x, -(A.rFoot.y || 0), -A.rFoot.z, 'XYZ'); b.rFoot.quaternion.setFromEuler(_e1); }
    if (b.lToes) { _e1.set(A.lToes.x, 0, 0, 'XYZ'); b.lToes.quaternion.setFromEuler(_e1); }
    if (b.rToes) { _e1.set(A.rToes.x, 0, 0, 'XYZ'); b.rToes.quaternion.setFromEuler(_e1); }
  };

  /* ---- sole probe points in foot-bone local space (rest: sole at y = −0.144 under ankle) ---- */
  var SOLE_PTS = [
    new T.Vector3(0, -0.144, 0.045),     // heel
    new T.Vector3(0, -0.144, -0.050),    // ball
    new T.Vector3(0, -0.132, -0.115)     // toe tip
  ];
  VRMHero.prototype._soleMinY = function () {
    var b = this.b, minY = 1e9;
    var f = [b.lFoot, b.rFoot];
    for (var i = 0; i < f.length; i++) {
      if (!f[i]) continue;
      for (var k = 0; k < SOLE_PTS.length; k++) {
        _v1.copy(SOLE_PTS[k]).applyMatrix4(f[i].matrixWorld);
        this.group.worldToLocal(_v1);
        if (_v1.y < minY) minY = _v1.y;
      }
    }
    return minY;
  };

  /* =====================================================================
     UPDATE — call every frame with the engine's blend weights
     st = { idle, walk, run, jump, glide, land, air, speed }
     ===================================================================== */
  VRMHero.prototype._syncWorld = function () {
    /* refresh world matrices from the top of this rig down (the engine moves the
       parent group each frame; feet/bones must share one consistent frame) */
    var top = this.group;
    while (top.parent && !top.parent.isScene) top = top.parent;
    top.updateMatrixWorld(true);
  };

  VRMHero.prototype.update = function (dt, t, st) {
    st = st || {};
    var wI = st.idle === undefined ? 1 : st.idle;
    var wW = st.walk || 0, wR = st.run || 0, wJ = st.jump || 0, wG = st.glide || 0, wL = st.land || 0;
    var air = st.air || 0, speed = st.speed || 0;
    var sum = wI + wW + wR + wJ + wG + wL;
    if (sum < 1e-5) { wI = 1; sum = 1; }
    wI /= sum; wW /= sum; wR /= sum; wJ /= sum; wG /= sum; wL /= sum;

    /* phase integrators (stride length scaled to the 1.5 m character) */
    if (wW > 0.01 && speed > 0.05) this.walkPhase += dt * (speed / 1.02) * PI * 2;
    if (wR > 0.01 && speed > 0.05) this.runPhase += dt * (speed / 2.15) * PI * 2;
    this.walkPhase %= PI * 2 * 1000; this.runPhase %= PI * 2 * 1000;

    var A = makeAcc();
    var vrmaOn = !!(this.vrma && this.vrmaTracks && this.vrmaTracks.length);
    if (vrmaOn) {
      /* idle comes from neutral1.vrma; the procedural layers only carry the
         locomotion states (renormalised so a half-walk/half-idle transition
         slerps pure walk → pure clip pose) */
      var wNon = wW + wR + wJ + wG + wL;
      if (wNon > 1e-4) {
        var kw = 1 / wNon;
        if (wW > 0.001) addWalk(A, this.walkPhase, wW * kw);
        if (wR > 0.001) addRun(A, this.runPhase, wR * kw);
        if (wJ > 0.001) addJump(A, wJ * kw);
        if (wG > 0.001) addGlide(A, t, wG * kw);
        if (wL > 0.001) addLand(A, wL * kw);
      }
    } else {
      /* fallback when the clip is unavailable: procedural idle as before */
      if (wI > 0.001) addIdle(A, t, wI);
      if (wW > 0.001) addWalk(A, this.walkPhase, wW);
      if (wR > 0.001) addRun(A, this.runPhase, wR);
      if (wJ > 0.001) addJump(A, wJ);
      if (wG > 0.001) addGlide(A, t, wG);
      if (wL > 0.001) addLand(A, wL);
    }

    this._applyPose(A);

    /* --- neutral1.vrma idle layer: retargeted clip slerped over the procedural
           pose by the idle weight (wI = 1 while standing → pure clip) --- */
    if (vrmaOn && wI > 0.0005) {
      this._sampleVRMA(t);
      for (var vi = 0; vi < this.vrmaTracks.length; vi++) {
        var vtr = this.vrmaTracks[vi];
        if (vtr.isFinger) continue;                 /* fingers already hold the clip's hand pose */
        vtr.bone.quaternion.slerp(vtr.out, wI);
      }
      if (this.vrmaHips && this.vrmaHipsPos && this.b.hips) {
        this.b.hips.position.lerp(this.vrmaHipsPos, wI);
      }
    }

    /* --- foot planting: lowest sole point sits exactly on the rig floor (local y = 0) --- */
    this._syncWorld();
    if (this.b.hips) {
      var sole = this._soleMinY();
      var plantW = 1 - clamp(air, 0, 1);
      if (plantW > 0.001) {
        this.b.hips.position.y -= sole * plantW;
        this._syncWorld();
      }
      this.sole = this._soleMinY();
      this.footOffset = this.sole;
    }

    /* --- skirt panels follow the same-side thigh (keeps the leg from clipping the cloth).
           Thigh swing / knee bend are read back from the FINAL bone rotations so the
           cloth follows the neutral1.vrma idle thigh as well as the procedural walk/run. --- */
    var CK = TUNE.cloth;
    for (var si = 0; si < this.springs.length; si++) {
      var ch = this.springs[si];
      if (ch.kind !== 'cloth') { ch.driveQ.identity(); continue; }
      var upB = ch.side < 0 ? this.b.lUpLeg : this.b.rUpLeg;
      var loB = ch.side < 0 ? this.b.lLowLeg : this.b.rLowLeg;
      var legSw = 0, legKn = 0, legZ = 0;
      if (upB) { _e2.setFromQuaternion(upB.quaternion, 'YXZ'); legSw = _e2.x; legZ = _e2.z; }
      if (loB) { _e2.setFromQuaternion(loB.quaternion, 'YXZ'); legKn = -_e2.x; }
      var f = ch.frontness;                                   // 0..1
      var k = CK.kBase + CK.kFront * f;                       // every panel follows its same-side thigh
      var th = legSw * k + Math.max(0, legSw) * legKn * CK.knee * f;
      ch.driveQ.setFromAxisAngle(_v1.set(1, 0, 0), th);
      var kAbd = CK.kAbd === undefined ? 0 : CK.kAbd;
      if (kAbd) {
        var lat = ch.lateral === undefined ? 1 : ch.lateral;
        var aMin = CK.abdMin === undefined ? 0 : CK.abdMin;
        ch.driveQ.multiply(_q2.setFromAxisAngle(_v1.set(0, 0, 1), legZ * kAbd * (aMin + (1 - aMin) * lat)));
      }
    }

    /* --- spring bones (cloth + sleeves) --- */
    this._updateSprings(dt, t);

    /* --- expressions: blink + faint joy --- */
    this._updateFace(dt, t, wI, wL);

    this._syncWorld();
    this.t = t;
    this.lastState = { idle: wI, walk: wW, run: wR, jump: wJ, glide: wG, land: wL, air: air, speed: speed };
    this._frame++;
  };

  VRMHero.prototype._updateFace = function (dt, t, wIdle, wLand) {
    if (!this.morphMesh) return;
    var infl = this.morphMesh.morphTargetInfluences;
    /* blink scheduling */
    this._blinkNext -= dt;
    if (this._blinkNext <= 0 && this._blinkT < 0) {
      this._blinkT = 0;
      this._blinkNext = 2.2 + Math.random() * 3.2;
      if (Math.random() < 0.22) this._blinkNext = Math.min(this._blinkNext, 0.42); // occasional double blink
    }
    var blink = 0;
    if (this._blinkT >= 0) {
      this._blinkT += dt;
      var DUR = 0.19;
      var u = this._blinkT / DUR;
      if (u >= 1) { this._blinkT = -1; }
      else { blink = Math.sin(u * PI); }
    }
    /* joy: subtle smile bloom on idle, bigger on landing */
    this._joyNext -= dt;
    if (this._joyNext <= 0 && this._joyT < 0) { this._joyT = 0; this._joyNext = 5.5 + Math.random() * 4.5; }
    var joy = 0.10;
    if (this._joyT >= 0) {
      this._joyT += dt;
      var DURJ = 1.8;
      var uj = this._joyT / DURJ;
      if (uj >= 1) { this._joyT = -1; }
      else { joy += 0.34 * Math.sin(uj * PI); }
    }
    joy += wLand * 0.28;
    this._setBlend('blink', blink);
    if (this._setBlend('joy', clamp(joy, 0, 1))) { /* ok */ }
    this._blinkVal = blink; this._joyVal = joy;
  };

  VRMHero.prototype._setBlend = function (preset, value) {
    if (!this.morphMesh) return false;
    var binds = this.blend[preset];
    if (!binds || !binds.length) return false;
    var infl = this.morphMesh.morphTargetInfluences;
    /* reset any other preset targets we might collide with (we only ever drive blink/joy/neutral) */
    for (var i = 0; i < binds.length; i++) {
      var idx = binds[i].index;
      if (idx === undefined || idx < 0 || idx >= infl.length) continue;
      infl[idx] = clamp(value * binds[i].weight, 0, 1);
    }
    return true;
  };

  /* =====================================================================
     AUDIT helpers
     ===================================================================== */
  VRMHero.prototype.metrics = function () {
    var b = this.b, self = this;
    var out = { footOffset: +(this.footOffset || 0).toFixed(4), sole: +(this.sole || 0).toFixed(4), hipY: +(this.hipY || 0).toFixed(4) };
    if (b.lFoot && b.rFoot) {
      var lp = this.group.worldToLocal(b.lFoot.getWorldPosition(_v1));
      var rp = this.group.worldToLocal(b.rFoot.getWorldPosition(_v2));
      var lt = b.lToes ? this.group.worldToLocal(b.lToes.getWorldPosition(_v3)) : lp;
      var rt = b.rToes ? this.group.worldToLocal(b.rToes.getWorldPosition(_v4)) : rp;
      out.lAnkle = [+lp.x.toFixed(3), +lp.y.toFixed(3), +lp.z.toFixed(3)];
      out.rAnkle = [+rp.x.toFixed(3), +rp.y.toFixed(3), +rp.z.toFixed(3)];
      out.lToeY = +lt.y.toFixed(3); out.rToeY = +rt.y.toFixed(3);
      out.stepSpread = +(Math.abs(lp.z - rp.z)).toFixed(3);
    }
    if (b.head) {
      var hp = this.group.worldToLocal(b.head.getWorldPosition(_v1));
      out.head = [+hp.x.toFixed(3), +hp.y.toFixed(3), +hp.z.toFixed(3)];
    }
    return out;
  };

  VRMHero.prototype.jointAudit = function () {
    var b = this.b, out = {};
    var deg = function (bone) {
      if (!bone) return null;
      var e = new T.Euler().setFromQuaternion(bone.quaternion, 'YXZ');
      return { x: +(e.x * 180 / PI).toFixed(1), y: +(e.y * 180 / PI).toFixed(1), z: +(e.z * 180 / PI).toFixed(1) };
    };
    ['hips', 'spine', 'chest', 'neck', 'head', 'lArm', 'rArm', 'lFore', 'rFore', 'lUpLeg', 'rUpLeg', 'lLowLeg', 'rLowLeg', 'lFoot', 'rFoot'].forEach(function (k) { out[k] = deg(b[k]); });
    /* forearm flexion angle measured from the real joint positions (upperArm→foreArm vs foreArm→hand) */
    function jointAngle(a, c, d) {
      if (!a || !c || !d) return null;
      var pa = a.getWorldPosition(new T.Vector3()), pc = c.getWorldPosition(new T.Vector3()), pd = d.getWorldPosition(new T.Vector3());
      return +(pa.sub(pc).angleTo(pd.sub(pc)) * 180 / PI).toFixed(1);
    }
    out.lArmDeg = jointAngle(b.lArm, b.lFore, b.lHand); out.rArmDeg = jointAngle(b.rArm, b.rFore, b.rHand);
    out.lElbowDeg = jointAngle(b.lArm, b.lFore, b.lHand);
    out.rElbowDeg = jointAngle(b.rArm, b.rFore, b.rHand);
    out.lKneeDeg = jointAngle(b.lUpLeg, b.lLowLeg, b.lFoot); out.rKneeDeg = jointAngle(b.rUpLeg, b.rLowLeg, b.rFoot);
    out.lShoulderDeg = jointAngle(b.lShoulder, b.lArm, b.lFore); out.rShoulderDeg = jointAngle(b.rShoulder, b.rArm, b.rFore);
    out.lHipDeg = jointAngle(b.hips, b.lUpLeg, b.lLowLeg); out.rHipDeg = jointAngle(b.hips, b.rUpLeg, b.rLowLeg);
    out.blink = +(this._blinkVal || 0).toFixed(2); out.joy = +(this._joyVal || 0).toFixed(2);
    out.springs = this.springs.length;
    out.morph = this.morphMesh ? this.morphMesh.morphTargetInfluences.length : 0;
    out.vrma = this.vrmaReady ? (this.vrmaTracks ? this.vrmaTracks.length : 0) : (this.vrmaFailed ? 'failed' : 'pending');
    out.state = this.lastState;
    return out;
  };

  /* factory */
  global.VRMHero = {
    create: function (gltf, opts) { return new VRMHero(gltf, opts); },
    TUNE: TUNE
  };
})(window);
