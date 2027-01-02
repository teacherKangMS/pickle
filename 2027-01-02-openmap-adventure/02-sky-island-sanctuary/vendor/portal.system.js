/* =====================================================================
   portal.system.js — 마법 포털(01 ↔ 02 ↔ 03) 공용 시스템

   - 각 월드 엔진이 window.WorldPortal.create(opts) 로 인스턴스 1개를 만든다.
   - 포털(약 2.2 × 2.4 m)을 지정한 자리에 세우고 Box3 콜라이더를 등록한다.
   - 주인공이 포털 중심에서 2.2 m 안으로 들어오면 화면 하단에
     `[E] / 클릭 → [대상 월드] 이동` 버튼이 뜬다. (자동 텔레포트 없음)
   - E 키 · 버튼 클릭 · 근접 시 포털 클릭 → 화이트/골드 페이드 후 상대 경로 이동.
   - 멀리서 포털을 클릭하면 포털 앞으로 걸어간다(opts.walkTo 가 있을 때).
   - 발광 3색(cyan 룬 / lilac · pink 스월)은 emissiveIntensity 로 맥동 제어.
   ===================================================================== */
(function () {
  'use strict';

  function create(opts) {
    var T = opts.THREE || window.THREE;
    var doc = document;
    var scene = opts.scene;
    var defs = opts.portals || [];
    var items = [];
    var pickMeshes = [];
    var activeIdx = -1;
    var promptOn = false;
    var fading = false;
    var ready = false;
    var clock = 0;
    var promptEl = null, targetEl = null, fadeEl = null;
    var raycaster = new T.Raycaster();
    var glbCache = {};
    var defaultRadius = opts.radius === undefined ? 2.2 : opts.radius;
    var fadeMs = opts.fadeMs === undefined ? 620 : opts.fadeMs;

    function $(id) { return doc.getElementById(id); }

    function setupDom() {
      promptEl = $('portalPrompt'); targetEl = $('portalTarget'); fadeEl = $('portalFade');
      if (!promptEl) {
        promptEl = doc.createElement('button');
        promptEl.id = 'portalPrompt'; promptEl.type = 'button'; promptEl.className = 'portal-prompt';
        promptEl.innerHTML = '<span class="pp-key">[E]</span><span class="pp-or">/</span><span class="pp-click">클릭</span><span class="pp-arrow">→</span><span class="pp-target" id="portalTarget"></span>';
        doc.body.appendChild(promptEl);
        targetEl = $('portalTarget');
      }
      if (!fadeEl) {
        fadeEl = doc.createElement('div'); fadeEl.id = 'portalFade'; fadeEl.className = 'portal-fade';
        fadeEl.setAttribute('aria-hidden', 'true');
        doc.body.appendChild(fadeEl);
      }
      promptEl.setAttribute('aria-hidden', 'true');
      promptEl.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); tryEnter(); });
      promptEl.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
    }

    function loadGLTF(url) {
      if (!glbCache[url]) {
        glbCache[url] = new Promise(function (res, rej) {
          var ld = new T.GLTFLoader();
          ld.load(url, res, undefined, function (e) { rej(e || new Error('gltf load failed: ' + url)); });
        });
      }
      return glbCache[url];
    }

    function build(def, idx, gltf) {
      var s = def.scale === undefined ? 1 : def.scale;
      var ry = def.rotY || 0;
      var y = def.y !== undefined ? def.y : opts.terrainH(def.x, def.z);
      var wrap = new T.Group();
      wrap.name = 'portal:' + def.id;
      wrap.position.set(def.x, y, def.z);
      wrap.rotation.order = 'YXZ';
      wrap.rotation.y = ry;
      wrap.scale.setScalar(s);
      var inner = gltf.scene.clone(true);
      var pulse = [];
      var styled = [];
      var aniso = opts.maxAniso || 8;
      inner.traverse(function (o) {
        if (!o.isMesh) return;
        var m = o.material;
        if (!m) return;
        var nm = String(m.name || '');
        var mm = m.clone();
        /* anisotropic textures for crisp rune close-ups */
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach(function (k) {
          var t = mm[k];
          if (t && t.isTexture) { t.anisotropy = aniso; t.needsUpdate = true; }
        });
        if (/glow/i.test(nm)) mm.toneMapped = true;
        /* 월드별 재질 스타일 훅 (Pass A: 포털 석재 PBR · 소용돌이 셰이더 교체) */
        if (opts.tuneMat) {
          try {
            var tr = opts.tuneMat(mm, nm, def, o);
            if (tr && tr.material) mm = tr.material;
          } catch (e) {}
        }
        mm.needsUpdate = true;
        o.material = mm;
        o.castShadow = /body/i.test(nm) && def.cast !== false;
        o.receiveShadow = false;
        o.frustumCulled = true;
        o.userData.portalIndex = idx;
        pickMeshes.push(o);
        styled.push(mm);
        var mul = def.emissive === undefined ? 1 : def.emissive;
        if (mm.userData && mm.userData.passAPulse) { pulse.push({ m: mm, base: 1, kind: 'passA', fn: mm.userData.passAPulse }); }
        else if (/glow/i.test(nm)) { var b0 = (mm.emissiveIntensity === undefined ? 1 : mm.emissiveIntensity); pulse.push({ m: mm, base: b0 * mul * 1.10, kind: 'cyan' }); }
        else if (/pink/i.test(nm)) { pulse.push({ m: mm, base: (mm.emissiveIntensity === undefined ? 1 : mm.emissiveIntensity) * mul * 1.25, kind: 'pink' }); }
        else if (/lilac/i.test(nm)) { pulse.push({ m: mm, base: (mm.emissiveIntensity === undefined ? 1 : mm.emissiveIntensity) * mul * 1.05, kind: 'lilac' }); }
        else if (opts.tuneBody) { try { opts.tuneBody(mm, def); } catch (e) {} }
      });
      wrap.add(inner);

      /* soft additive halo inside the portal opening (uses the world's bundled glow sprite) */
      var glowTex = opts.getGlowTex ? opts.getGlowTex() : null;
      var sprite = null, sprOp = 0, sprScale = 1;
      if (glowTex && def.glowOpacity !== 0) {
        var accent = def.accent === undefined ? 0x9fe8ff : def.accent;
        sprOp = def.glowOpacity === undefined ? 0.24 : def.glowOpacity;
        sprScale = def.glowScale === undefined ? 2.5 : def.glowScale;
        sprite = new T.Sprite(new T.SpriteMaterial({
          map: glowTex, color: new T.Color(accent), transparent: true, opacity: sprOp,
          depthWrite: false, blending: T.AdditiveBlending, toneMapped: false
        }));
        sprite.position.set(0, 1.22, 0.10);
        sprite.scale.setScalar(sprScale);
        sprite.renderOrder = 4;
        wrap.add(sprite);
      }

      scene.add(wrap);
      wrap.updateMatrixWorld(true);

      /* point light wash (subtle by day, strong at night) */
      var light = null, lightBase = def.lightIntensity || 0;
      if (lightBase > 0) {
        var lc = def.accent === undefined ? 0x9fe8ff : def.accent;
        light = new T.PointLight(lc, lightBase, def.lightDist || 8, 2.0);
        light.position.set(def.x + Math.sin(ry) * 0.75 * s, y + 1.35 * s, def.z + Math.cos(ry) * 0.75 * s);
        scene.add(light);
      }

      /* Box3 collider (axis-aligned footprint of the rotated portal) */
      if (opts.addCollider && def.collider !== false) {
        var hw = 1.1125 * s, hd = 0.4835 * s;
        var ex = Math.abs(Math.cos(ry)) * hw + Math.abs(Math.sin(ry)) * hd;
        var ez = Math.abs(Math.sin(ry)) * hw + Math.abs(Math.cos(ry)) * hd;
        opts.addCollider(def.x - ex, y, def.z - ez, def.x + ex, y + 2.388 * s, def.z + ez, 'portal:' + def.id);
      }

      items[idx] = {
        def: def, wrap: wrap, x: def.x, z: def.z, y: y, rotY: ry, scale: s,
        radius: def.radius === undefined ? defaultRadius : def.radius,
        phase: (idx + 1) * 1.37, pulse: pulse, sprite: sprite, sprOp: sprOp, sprScale: sprScale,
        light: light, lightBase: lightBase, dist: 999
      };
    }

    function init() {
      setupDom();
      var jobs = defs.map(function (def, idx) {
        var url = def.url || opts.url;
        return loadGLTF(url).then(function (gltf) { build(def, idx, gltf); }).catch(function (e) {
          console.warn('[portal] load fail', url, e);
        });
      });
      return Promise.all(jobs).then(function () { items = items.filter(Boolean); ready = items.length > 0; return ready; });
    }

    function heroPos() {
      var h = opts.getHero();
      return { x: h.x, z: h.z, y: h.y };
    }

    function update(dt, t) {
      if (!ready) {
        if (fading) return;
        return;
      }
      clock = (t === undefined) ? (clock + (dt || 0.016)) : t;
      var h = heroPos();
      var best = -1, bestD = 1e9;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var dx = h.x - it.x, dz = h.z - it.z;
        it.dist = Math.sqrt(dx * dx + dz * dz);
        if (it.dist <= it.radius && it.dist < bestD) { bestD = it.dist; best = i; }
        var w = 0.86 + 0.10 * Math.sin(clock * 2.1 + it.phase) + 0.04 * Math.sin(clock * 5.7 + it.phase * 2.3);
        for (var k = 0; k < it.pulse.length; k++) {
          var pm = it.pulse[k];
          if (pm.fn) pm.fn(w, clock);
          else pm.m.emissiveIntensity = pm.base * w;
        }
        if (it.sprite) {
          it.sprite.material.opacity = it.sprOp * (0.80 + 0.20 * Math.sin(clock * 2.4 + it.phase * 1.3));
          it.sprite.scale.setScalar(it.sprScale * (0.95 + 0.06 * Math.sin(clock * 1.7 + it.phase)));
        }
        if (it.light) it.light.intensity = it.lightBase * w;
      }
      activeIdx = best;
      var allow = !opts.canPrompt || !!opts.canPrompt();
      var show = best >= 0 && !fading && allow;
      if (show !== promptOn) {
        promptOn = show;
        promptEl.classList.toggle('is-on', show);
        promptEl.setAttribute('aria-hidden', show ? 'false' : 'true');
        promptEl.tabIndex = show ? 0 : -1;
      }
      if (show && targetEl) {
        var def = items[best].def;
        var label = def.label || (def.target + ' 이동');
        if (targetEl.textContent !== label) targetEl.textContent = label;
      }
    }

    /* screen-space NDC pick → portal index (or -1) */
    function pick(ndc, camera) {
      if (!ready || !pickMeshes.length) return -1;
      raycaster.setFromCamera(ndc, camera);
      raycaster.far = 60;
      var hits = raycaster.intersectObjects(pickMeshes, false);
      if (!hits.length) return -1;
      var o = hits[0].object;
      return (o && o.userData && o.userData.portalIndex !== undefined) ? o.userData.portalIndex : -1;
    }

    function approachPoint(it, lx, lz) {
      var c = Math.cos(it.rotY), sn = Math.sin(it.rotY);
      return { x: it.x + c * lx + sn * lz, z: it.z - sn * lx + c * lz };
    }

    /* clicking the portal mesh: nearby → enter, far → walk to the front of the portal */
    function clickPortal(idx) {
      if (fading || !ready || idx === undefined || idx < 0 || idx >= items.length) return 'none';
      var it = items[idx];
      var h = heroPos();
      var d = Math.sqrt((h.x - it.x) * (h.x - it.x) + (h.z - it.z) * (h.z - it.z));
      if (d <= it.radius) return tryEnter(idx) ? 'enter' : 'none';
      if (opts.walkTo) {
        var hd = 0.4835 * it.scale, hw = 1.1125 * it.scale;
        /* 포털 앞을 향한 접근 후보(로컬 좌표) — 도착해도 반경 2.2m 안에 들어오도록 1.8m 이내 */
        var cands = [[0, hd + 1.10], [-1.15, hd + 0.75], [1.15, hd + 0.75],
          [-(hw + 0.50), hd + 0.20], [hw + 0.50, hd + 0.20], [-(hw + 0.50), 0.05], [hw + 0.50, 0.05], [0, hd + 0.72]];
        for (var i = 0; i < cands.length; i++) {
          var p = approachPoint(it, cands[i][0], cands[i][1]);
          if (opts.walkTo(p.x, p.z)) return 'walk';
        }
      }
      return 'none';
    }

    function tryEnter(idx) {
      if (fading || !ready) return false;
      if (idx === undefined) idx = activeIdx;
      if (idx === undefined || idx < 0 || idx >= items.length) return false;
      if (opts.canEnter && !opts.canEnter()) return false;
      var it = items[idx];
      fading = true;
      promptOn = false;
      promptEl.classList.remove('is-on');
      promptEl.setAttribute('aria-hidden', 'true');
      if (fadeEl) { fadeEl.classList.add('is-on'); fadeEl.setAttribute('aria-hidden', 'false'); }
      if (opts.onFade) { try { opts.onFade(it.def); } catch (e) {} }
      var href = it.def.href;
      setTimeout(function () {
        if (opts.navigate) {
          var r = opts.navigate(href);
          /* 페이지 이동 없이 같은 월드 안에서 목적지를 바꾸는 포털(구역 → 허브 귀환) */
          if (r === 'stay') { fading = false; if (fadeEl) { fadeEl.classList.remove('is-on'); fadeEl.setAttribute('aria-hidden', 'true'); } }
        } else window.location.href = href;
      }, fadeMs);
      return true;
    }

    function state() {
      var h = heroPos();
      return {
        ready: ready, active: activeIdx >= 0 && items[activeIdx] ? items[activeIdx].def.id : null,
        promptVisible: promptOn, fading: fading,
        portals: items.map(function (it) {
          return {
            id: it.def.id, target: it.def.target, href: it.def.href, x: it.x, z: it.z, y: +it.y.toFixed(3),
            rotY: +it.rotY.toFixed(3), scale: it.scale, radius: it.radius,
            dist: +it.dist.toFixed(2), label: it.def.label || (it.def.target + ' 이동'),
            tris: (function () { var n = 0; it.wrap.traverse(function (o) { if (o.isMesh && o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); })(),
            emissive: (it.pulse.length && typeof it.pulse[0].m.emissiveIntensity === 'number') ? +it.pulse[0].m.emissiveIntensity.toFixed(3) : null
          };
        })
      };
    }

    window.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== 'e' && e.key !== 'E') return;
      if (fading) return;
      if (opts.canEnter && !opts.canEnter()) return;
      if (activeIdx >= 0) { e.preventDefault(); tryEnter(activeIdx); }
    });

    /* expose the live anchor points for scripted checks / previews */
    function anchorOf(id) {
      for (var i = 0; i < items.length; i++) if (items[i].def.id === id) return { x: items[i].x, y: items[i].y, z: items[i].z, rotY: items[i].rotY, scale: items[i].scale, radius: items[i].radius };
      return null;
    }

    return { init: init, update: update, pick: pick, clickPortal: clickPortal, tryEnter: tryEnter, state: state, anchorOf: anchorOf };
  }

  window.WorldPortal = { create: create };
})();
