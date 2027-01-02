/* =====================================================================
   VRM hero rig — 2027 New Year sheep girl (VRM 0.x, 85 joints)
   Self-contained runtime on top of three.js r159 global build + GLTFLoader:
     · humanoid bone map from gltf json (extensions.VRM.humanoid)
     · expression (blendshape) groups from extensions.VRM.blendShapeMaster
     · spring bones (secondary animation) from extensions.VRM.secondaryAnimation
     · procedural skeleton animation authored for this rig (idle / walk / run /
       jump / glide / land) — no cross-skeleton retargeting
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

  function qx(a) { return _q1.setFromAxisAngle(_v1.set(1, 0, 0), a); }
  function qy(a) { return _q1.setFromAxisAngle(_v1.set(0, 1, 0), a); }
  function qz(a) { return _q1.setFromAxisAngle(_v1.set(0, 0, 1), a); }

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
    /* fingers */
    this.fingers = { l: [], r: [] };
    ['Index', 'Middle', 'Ring', 'Pinky'].forEach(function (f) {
      for (var k = 1; k <= 3; k++) {
        var bl = self.bones['mixamorigLeftHand' + f + k];
        var br = self.bones['mixamorigRightHand' + f + k];
        if (bl) self.fingers.l.push(bl);
        if (br) self.fingers.r.push(br);
      }
    });
    this.thumbL = [this.bones['mixamorigLeftHandThumb1'], this.bones['mixamorigLeftHandThumb2'], this.bones['mixamorigLeftHandThumb3']].filter(Boolean);
    this.thumbR = [this.bones['mixamorigRightHandThumb1'], this.bones['mixamorigRightHandThumb2'], this.bones['mixamorigRightHandThumb3']].filter(Boolean);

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
  }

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
        var rp = chain[0].bone.getWorldPosition(new T.Vector3());
        var isSleeve = /Sleeve/i.test(chain[0].bone.name);
        chains.push({
          bones: chain,
          stiffness: clamp(g.stiffiness === undefined ? 0.6 : g.stiffiness, 0.05, 1),
          gravity: g.gravityPower === undefined ? 0.3 : g.gravityPower,
          drag: g.dragForce === undefined ? 0.4 : g.dragForce,
          kind: isSleeve ? 'sleeve' : 'cloth',
          side: rp.x < 0 ? -1 : 1,
          frontness: Math.max(0, -rp.z) / 0.09,    // 1 = front panel, ~0.5 = side, 0 = back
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
  function makeAcc() {
    return {
      hips: { x: 0, y: 0, z: 0, dy: 0 },
      spine: { x: 0, y: 0, z: 0 }, chest: { x: 0, y: 0, z: 0 }, upperChest: { x: 0, y: 0, z: 0 },
      neck: { x: 0, y: 0, z: 0 }, head: { x: 0, y: 0, z: 0 },
      lShoulder: { x: 0, z: 0 }, rShoulder: { x: 0, z: 0 },
      lArm: { lower: 0, swing: 0, twist: 0 }, rArm: { lower: 0, swing: 0, twist: 0 },
      lFore: { bend: 0 }, rFore: { bend: 0 },
      lHand: { x: 0, z: 0 }, rHand: { x: 0, z: 0 },
      lUpLeg: { x: 0, y: 0, z: 0 }, rUpLeg: { x: 0, y: 0, z: 0 },
      lLowLeg: { bend: 0 }, rLowLeg: { bend: 0 },
      lFoot: { x: 0, z: 0 }, rFoot: { x: 0, z: 0 },
      lToes: { x: 0 }, rToes: { x: 0 },
      curl: 0, thumb: 0, chestUp: 0
    };
  }

  /* --- IDLE: relaxed standing, arms at sides, soft breathing & weight shift --- */
  function addIdle(A, t, w) {
    var br = Math.sin(t * 1.75);
    var br2 = Math.sin(t * 1.75 - 0.6);
    var sw = Math.sin(t * 0.55);
    var sw2 = Math.sin(t * 0.42 + 1.1);

    A.hips.dy += (0.0035 * br) * w;
    A.hips.z += (0.018 * sw) * w;
    A.hips.y += (-0.030 * sw) * w;

    A.spine.z += (-0.012 * sw) * w;
    A.spine.x += (0.022 + 0.008 * br) * w;        // (pitchForward)
    A.chest.x += (0.012 * br2) * w;
    A.upperChest.x += (0.010 * br2) * w;
    A.neck.x += (-0.012 + 0.006 * br2) * w;
    A.head.x += (-0.012 - 0.010 * br2) * w;
    A.head.y += (0.085 * sw2 + 0.02 * sw) * w;
    A.head.z += (0.020 * Math.sin(t * 0.47 + 0.4)) * w;

    /* arms hang at the sides ~60° down from horizontal, elbows softly bent */
    var low = 1.06 + 0.012 * br;
    A.lShoulder.z += 0.05 * w; A.rShoulder.z += 0.05 * w;
    A.lArm.lower += low * w; A.rArm.lower += low * w;
    A.lArm.swing += (0.06 + 0.018 * br) * w; A.rArm.swing += (0.06 + 0.018 * br) * w;
    A.lArm.twist += -0.16 * w; A.rArm.twist += 0.16 * w;
    A.lFore.bend += (0.26 + 0.025 * br) * w; A.rFore.bend += (0.26 + 0.025 * br) * w;
    A.lHand.z += 0.06 * w; A.rHand.z += 0.06 * w;

    /* relaxed stance: feet a touch apart, knees soft */
    A.lUpLeg.z += 0.028 * w; A.rUpLeg.z += 0.028 * w;
    A.lUpLeg.x += 0.018 * w; A.rUpLeg.x += 0.018 * w;
    A.lLowLeg.bend += 0.035 * w; A.rLowLeg.bend += 0.035 * w;
    A.lToes.x += 0.02 * w; A.rToes.x += 0.02 * w;
    A.curl += 0.24 * w; A.thumb += 0.12 * w;
  }

  /* --- WALK: grounded stroll, contra-lateral arm swing --- */
  function addWalk(A, ph, w) {
    var s = Math.sin(ph), c = Math.cos(ph);
    var A_t = 0.30, K = 0.52;
    var lTh = A_t * s + 0.03, rTh = -A_t * s + 0.03;
    var lKn = 0.07 + K * Math.pow(Math.max(0, c), 1.35) + 0.14 * Math.max(0, -s);
    var rKn = 0.07 + K * Math.pow(Math.max(0, -c), 1.35) + 0.14 * Math.max(0, s);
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

    A.lShoulder.z += 0.05 * w; A.rShoulder.z += 0.05 * w;
    A.lArm.lower += 1.06 * w; A.rArm.lower += 1.06 * w;
    A.lArm.swing += (-0.32 * s + 0.05) * w; A.rArm.swing += (0.32 * s + 0.05) * w;
    A.lArm.twist += -0.14 * w; A.rArm.twist += 0.14 * w;
    A.lFore.bend += (0.40 + 0.16 * Math.max(0, -s)) * w; A.rFore.bend += (0.40 + 0.16 * Math.max(0, s)) * w;
    A.curl += 0.34 * w; A.thumb += 0.14 * w;
  }

  /* --- RUN: forward drive, high knees, pumping bent arms --- */
  function addRun(A, ph, w) {
    var s = Math.sin(ph), c = Math.cos(ph);
    var A_t = 0.56, K = 1.02;
    var lTh = clamp(A_t * s + 0.10, -0.40, 0.64), rTh = clamp(-A_t * s + 0.10, -0.40, 0.64);
    var lKn = 0.22 + K * Math.pow(Math.max(0, c), 1.15) + 0.30 * Math.max(0, -s);
    var rKn = 0.22 + K * Math.pow(Math.max(0, -c), 1.15) + 0.30 * Math.max(0, s);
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

    A.lShoulder.z += 0.06 * w; A.rShoulder.z += 0.06 * w;
    A.lArm.lower += 1.15 * w; A.rArm.lower += 1.15 * w;
    A.lArm.swing += (-0.62 * s + 0.10) * w; A.rArm.swing += (0.62 * s + 0.10) * w;
    A.lArm.twist += -0.20 * w; A.rArm.twist += 0.20 * w;
    A.lFore.bend += (1.12 + 0.26 * Math.max(0, -s)) * w; A.rFore.bend += (1.12 + 0.26 * Math.max(0, s)) * w;
    A.lHand.z += 0.10 * w; A.rHand.z += 0.10 * w;
    A.curl += 0.68 * w; A.thumb += 0.30 * w;
  }

  /* --- JUMP (airborne, rising) --- */
  function addJump(A, w) {
    A.hips.x += 0.06 * w;
    A.spine.x += -0.03 * w;
    A.lUpLeg.x += 0.30 * w; A.rUpLeg.x += 0.14 * w;
    A.lLowLeg.bend += 0.58 * w; A.rLowLeg.bend += 0.46 * w;
    A.lFoot.x += -0.20 * w; A.rFoot.x += -0.12 * w;
    A.lArm.lower += 0.72 * w; A.rArm.lower += 0.72 * w;
    A.lArm.swing += -0.18 * w; A.rArm.swing += -0.18 * w;
    A.lArm.twist += -0.10 * w; A.rArm.twist += 0.10 * w;
    A.lFore.bend += 0.62 * w; A.rFore.bend += 0.62 * w;
    A.head.x += -0.06 * w;
    A.curl += 0.45 * w;
  }

  /* --- GLIDE (body tilted forward by the engine; arms swept like wings, legs trailing) --- */
  function addGlide(A, t, w) {
    var fl = Math.sin(t * 1.6);
    A.hips.x += 0.10 * w;
    A.spine.x += -0.06 * w; A.chest.x += -0.04 * w;
    A.neck.x += -0.16 * w; A.head.x += -0.20 * w;
    A.lUpLeg.x += -0.10 * w; A.rUpLeg.x += -0.02 * w;
    A.lLowLeg.bend += 0.20 * w; A.rLowLeg.bend += 0.34 * w;
    A.lFoot.x += -0.32 * w; A.rFoot.x += -0.36 * w;
    A.lArm.lower += 0.50 * w + 0.03 * fl * w; A.rArm.lower += 0.50 * w + 0.03 * fl * w;
    A.lArm.swing += -0.34 * w; A.rArm.swing += -0.34 * w;
    A.lArm.twist += -0.30 * w; A.rArm.twist += 0.30 * w;
    A.lFore.bend += 0.24 * w; A.rFore.bend += 0.24 * w;
    A.curl += 0.30 * w;
  }

  /* --- LAND (soft knee absorb) --- */
  function addLand(A, w) {
    A.hips.dy += -0.02 * w;
    A.hips.x += 0.10 * w;
    A.spine.x += 0.08 * w;
    A.lUpLeg.x += 0.34 * w; A.rUpLeg.x += 0.34 * w;
    A.lLowLeg.bend += 0.62 * w; A.rLowLeg.bend += 0.62 * w;
    A.lFoot.x += -0.24 * w; A.rFoot.x += -0.24 * w;
    A.lArm.lower += 0.88 * w; A.rArm.lower += 0.88 * w;
    A.lArm.swing += 0.20 * w; A.rArm.swing += 0.20 * w;
    A.lFore.bend += 0.45 * w; A.rFore.bend += 0.45 * w;
    A.head.x += 0.04 * w;
  }

  /* --- apply accumulated pose to the skeleton --- */
  VRMHero.prototype._applyPose = function (A) {
    var b = this.b;
    var self = this;
    function restQ(bone) { return self.restQ[bone.name] || _q1.identity(); }

    /* torso chain (positive x = lean forward) */
    if (b.hips) { _e1.set(-A.hips.x, A.hips.y, A.hips.z, 'YXZ'); b.hips.quaternion.setFromEuler(_e1); b.hips.position.copy(this.restHip); b.hips.position.y += A.hips.dy; }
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
        .multiply(_q1.setFromAxisAngle(_v1.set(1, 0, 0), -A.rArm.twist));
    }
    /* elbows: hinge about local Y (left −, right + bends the forearm forward) */
    if (b.lFore) { _e1.set(0, -A.lFore.bend, 0, 'XYZ'); b.lFore.quaternion.setFromEuler(_e1); }
    if (b.rFore) { _e1.set(0, A.rFore.bend, 0, 'XYZ'); b.rFore.quaternion.setFromEuler(_e1); }
    if (b.lHand) { _e1.set(0, 0, A.lHand.z, 'XYZ'); b.lHand.quaternion.setFromEuler(_e1); }
    if (b.rHand) { _e1.set(0, 0, -A.rHand.z, 'XYZ'); b.rHand.quaternion.setFromEuler(_e1); }

    /* fingers */
    for (var i = 0; i < this.fingers.l.length; i++) {
      var seg = (i % 3 === 0 ? 0.85 : i % 3 === 1 ? 1.05 : 0.75);
      _e1.set(0, 0, A.curl * seg, 'XYZ'); this.fingers.l[i].quaternion.setFromEuler(_e1);
    }
    for (var j = 0; j < this.fingers.r.length; j++) {
      var seg2 = (j % 3 === 0 ? 0.85 : j % 3 === 1 ? 1.05 : 0.75);
      _e1.set(0, 0, -A.curl * seg2, 'XYZ'); this.fingers.r[j].quaternion.setFromEuler(_e1);
    }
    for (var k = 0; k < this.thumbL.length; k++) { _e1.set(0, 0, A.thumb * 0.6, 'XYZ'); this.thumbL[k].quaternion.setFromEuler(_e1); }
    for (var m = 0; m < this.thumbR.length; m++) { _e1.set(0, 0, -A.thumb * 0.6, 'XYZ'); this.thumbR[m].quaternion.setFromEuler(_e1); }

    /* legs: upLeg q = Rx(swing) * Ry(twist) * Rz(out) ; knee bend = Rx(−bend) ; foot = Rx(pitch) * Rz(roll) */
    if (b.lUpLeg) { _e1.set(A.lUpLeg.x, A.lUpLeg.y, -A.lUpLeg.z, 'YXZ'); b.lUpLeg.quaternion.setFromEuler(_e1); }
    if (b.rUpLeg) { _e1.set(A.rUpLeg.x, A.rUpLeg.y, A.rUpLeg.z, 'YXZ'); b.rUpLeg.quaternion.setFromEuler(_e1); }
    if (b.lLowLeg) { _e1.set(-A.lLowLeg.bend, 0, 0, 'XYZ'); b.lLowLeg.quaternion.setFromEuler(_e1); }
    if (b.rLowLeg) { _e1.set(-A.rLowLeg.bend, 0, 0, 'XYZ'); b.rLowLeg.quaternion.setFromEuler(_e1); }
    if (b.lFoot) { _e1.set(A.lFoot.x, 0, A.lFoot.z, 'XYZ'); b.lFoot.quaternion.setFromEuler(_e1); }
    if (b.rFoot) { _e1.set(A.rFoot.x, 0, -A.rFoot.z, 'XYZ'); b.rFoot.quaternion.setFromEuler(_e1); }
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
    if (wI > 0.001) addIdle(A, t, wI);
    if (wW > 0.001) addWalk(A, this.walkPhase, wW);
    if (wR > 0.001) addRun(A, this.runPhase, wR);
    if (wJ > 0.001) addJump(A, wJ);
    if (wG > 0.001) addGlide(A, t, wG);
    if (wL > 0.001) addLand(A, wL);

    /* --- flight pose override blend: while airborne keep the legs/arms from idle mixing oddly --- */
    this._applyPose(A);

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

    /* --- skirt panels follow the same-side thigh (keeps the leg from clipping the cloth) --- */
    for (var si = 0; si < this.springs.length; si++) {
      var ch = this.springs[si];
      if (ch.kind !== 'cloth') { ch.driveQ.identity(); continue; }
      var legSw = ch.side < 0 ? A.lUpLeg.x : A.rUpLeg.x;
      var legKn = ch.side < 0 ? A.lLowLeg.bend : A.rLowLeg.bend;
      var f = ch.frontness;                                   // 0..1
      var k = 0.95 + 0.04 * f;                                // every panel follows its same-side thigh
      var th = legSw * k + Math.max(0, legSw) * legKn * 0.10 * f;
      ch.driveQ.setFromAxisAngle(_v1.set(1, 0, 0), th);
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
    out.state = this.lastState;
    return out;
  };

  /* factory */
  global.VRMHero = {
    create: function (gltf, opts) { return new VRMHero(gltf, opts); }
  };
})(window);
