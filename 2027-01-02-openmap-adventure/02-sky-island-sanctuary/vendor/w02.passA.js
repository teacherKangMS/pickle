/* =====================================================================
   w02.passA.js — 02 부유 하늘섬 신전 · Pass A 셰이딩 라이브러리 (2027-01-02)
   - Pillar 1: Silver Mage 하늘섬 톤 매칭 + 이중 Fresnel 림 + 높이/캐비티 그라데이션
               + 코트/은발/금속/부츠 roughness·metalness 분리 + 미세 SSS + 헤미스피어 바운스
   - Pillar 2: 대리석·사암 신전 석조 World-space height gradient + 석재 노이즈/줄눈
               + 캐비티 + 선별 clearcoat + 상단 태양 림
               부유섬 암반 Top-normal 이끼/초원 블렌드 + 측면/하단 슬레이트 블루 + 지층 그라데이션
               금룡 브러시드 골드 PBR(metalness 0.88 · roughness 0.24~0.38) + 앰버 바운스 + 호흡 펄스
   - Steering: 좌/우 마법 포털 석재 아치 PBR 통합 + 금박 룬 에지 림 + 다층 회전 에너지 소용돌이 셰이더
   - 모든 패치는 onBeforeCompile 로 주입 (기존 graphics.core Rim 훅과 체인 결합)
   ===================================================================== */
(function (global) {
  'use strict';
  var T = global.THREE;
  if (!T) return;

  var seq = 0;
  var timeUniforms = [];        // 매 프레임 uTime 갱신 대상
  var sunUniforms = [];         // 태양 방향 uniform
  var sunDir = new T.Vector3(-0.42, 0.68, 0.60).normalize();
  var sunColor = new T.Color(0xffe2a3);
  var registry = { stone: [], hero: [], dragon: [], rock: [], portal: [], statue: [] };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- 공용 GLSL (노이즈 · 줄눈) ---------- */
  var NOISE_GLSL = [
    'float paHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float paNoise2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  float a = paHash(i); float b = paHash(i + vec2(1.0, 0.0)); float c = paHash(i + vec2(0.0, 1.0)); float d = paHash(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }',
    'float paFbm(vec2 p){ float v = 0.0; float a = 0.5; for (int i = 0; i < 3; i++) { v += a * paNoise2(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return v / 0.875; }',
    'float paFbm3(vec3 p){ return paFbm(p.xz * 0.62 + p.y * 0.41) * 0.58 + paFbm(vec2(p.y * 0.93 + p.x * 0.27, p.z * 0.77 - p.y * 0.33)) * 0.42; }',
    'float paJoints(vec3 w, float jy, float jx, float wd){',
    '  float fy = fract(w.y / jy); float row = floor(w.y / jy);',
    '  float ly = smoothstep(0.0, wd, fy) * (1.0 - smoothstep(1.0 - wd, 1.0, fy));',
    '  float u = (abs(w.x) > abs(w.z) ? w.z : w.x) + paHash(vec2(row, 3.1)) * jx * 0.87;',
    '  float fx = fract(u / jx);',
    '  float lx = smoothstep(0.0, wd * 0.72, fx) * (1.0 - smoothstep(1.0 - wd * 0.72, 1.0, fx));',
    '  return ly * lx; }'
  ].join('\n');

  function v3(a) { return new T.Vector3(a[0], a[1], a[2]); }
  function c3(a) { return new T.Color().setRGB(a[0], a[1], a[2]); }   // linear RGB

  /* ---------- 공통 세계좌표 varying 주입 (정점) ---------- */
  function injectVertexWorld(shader, mode) {
    var decl = 'varying vec3 vPaWPos;\nvarying vec3 vPaWN;\nvarying float vPaH;\nvarying vec2 vPaUv;\n';
    var attr = (mode === 'stone') ? 'attribute float aH;\n' : '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + decl + attr)
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n\tvPaWN = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);');
    var posLine;
    if (mode === 'stone') {
      posLine = '#ifdef USE_INSTANCING\n\tvPaWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n\tvPaWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif\n\tvPaH = aH;';
    } else if (mode === 'hero') {
      posLine = '#ifdef USE_INSTANCING\n\tvPaWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n\tvPaWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif\n\tvPaH = clamp(transformed.y / 1.80, 0.0, 1.0);';
    } else if (mode === 'dragon') {
      posLine = '#ifdef USE_INSTANCING\n\tvPaWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n\tvPaWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif\n\tvPaH = clamp((transformed.y + 0.73) / 1.51, 0.0, 1.0);';
    } else if (mode === 'portal') {
      posLine = '#ifdef USE_INSTANCING\n\tvPaWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n\tvPaWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif\n\tvPaH = clamp(position.y / 2.39, 0.0, 1.0);';
    } else {
      posLine = '#ifdef USE_INSTANCING\n\tvPaWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n\tvPaWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif\n\tvPaH = 0.0;';
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <project_vertex>', posLine + '\n\tvPaUv = uv;\n#include <project_vertex>');
  }

  function fragDecls(extra) {
    return '\nvarying vec3 vPaWPos;\nvarying vec3 vPaWN;\nvarying float vPaH;\nvarying vec2 vPaUv;\nuniform vec3 uPaSunDir;\n' + (extra || '') + '\n' + NOISE_GLSL + '\n';
  }

  function linkSun(shader) { shader.uniforms.uPaSunDir = { value: sunDir }; sunUniforms.push(shader.uniforms.uPaSunDir); }

  function uniqueKey(kind, tag) { var id = 'pa-' + kind + '-' + (tag || 'x') + '-' + (++seq); return function () { return id; }; }

  function ensureDefaultAttr(mat) {
    mat.defaultAttributeValues = mat.defaultAttributeValues || {};
    if (!mat.defaultAttributeValues.aH) mat.defaultAttributeValues.aH = [0];
  }

  /* =====================================================================
     1. 석조 재질 패치 — WORLD HEIGHT GRADIENT + CAVITY + NOISE/JOINT + CLEARCOAT + SUN RIM
     ===================================================================== */
  function stone(mat, o) {
    if (!mat || mat.userData.passAStone) return mat;
    o = o || {};
    var target = mat;
    if (o.clearcoat && !mat.isMeshPhysicalMaterial) {
      var phys = new T.MeshPhysicalMaterial();
      T.MeshStandardMaterial.prototype.copy.call(phys, mat);
      phys.clearcoat = o.clearcoat;
      phys.clearcoatRoughness = o.clearcoatRough !== undefined ? o.clearcoatRough : 0.42;
      phys.name = mat.name;
      target = phys;
    }
    if (o.tint) target.color.multiply(c3(o.tint));
    target.userData.passAStone = true;
    target.userData.passATag = o.key || 'stone';
    ensureDefaultAttr(target);

    var U = {
      uPaBottomAmt: { value: o.bottomAmt !== undefined ? o.bottomAmt : 0.55 },
      uPaBottomEnd: { value: o.bottomEnd !== undefined ? o.bottomEnd : 0.30 },
      uPaTopAmt: { value: o.topAmt !== undefined ? o.topAmt : 0.60 },
      uPaTopTint: { value: v3(o.topTint || [1.12, 1.05, 0.88]) },
      uPaNoiseAmt: { value: o.noiseAmt !== undefined ? o.noiseAmt : 0.10 },
      uPaNoiseScale: { value: o.noiseScale !== undefined ? o.noiseScale : 0.85 },
      uPaJointAmt: { value: o.jointAmt !== undefined ? o.jointAmt : 0.14 },
      uPaJointY: { value: o.jointY !== undefined ? o.jointY : 0.62 },
      uPaJointX: { value: o.jointX !== undefined ? o.jointX : 1.35 },
      uPaJointW: { value: o.jointW !== undefined ? o.jointW : 0.045 },
      uPaUseJoints: { value: o.jointAmt ? 1 : 0 },
      uPaCavityAmt: { value: o.cavityAmt !== undefined ? o.cavityAmt : 0.34 },
      uPaRimAmt: { value: o.rimAmt !== undefined ? o.rimAmt : 0.12 },
      uPaRimPow: { value: o.rimPow !== undefined ? o.rimPow : 3.0 },
      uPaRimScatter: { value: new T.Color(0xffe2a3) },
      uPaBounceAmt: { value: o.bounceAmt !== undefined ? o.bounceAmt : 0.055 },
      uPaBounceCol: { value: new T.Color(0xdfc49c) },
      uPaSkyCol: { value: new T.Color(0x98c7f5) },
      uPaRoughVar: { value: o.roughVar !== undefined ? o.roughVar : 0.07 },
      uPaFallbackY: { value: new T.Vector2(o.fallbackY ? o.fallbackY[0] : 0.4, o.fallbackY ? o.fallbackY[1] : 6.3) }
    };

    var prev = target.onBeforeCompile;
    target.onBeforeCompile = function (shader, renderer) {
      if (prev && prev !== T.Material.prototype.onBeforeCompile) prev.call(this, shader, renderer);
      for (var k in U) shader.uniforms[k] = U[k];
      linkSun(shader);
      injectVertexWorld(shader, 'stone');
      var f = shader.fragmentShader;
      f = f.replace('#include <common>', '#include <common>\n' + fragDecls([
        'uniform vec3 uPaTopTint; uniform vec2 uPaFallbackY;',
        'uniform float uPaBottomAmt, uPaBottomEnd, uPaTopAmt, uPaNoiseAmt, uPaNoiseScale;',
        'uniform float uPaJointAmt, uPaJointY, uPaJointX, uPaJointW, uPaUseJoints, uPaCavityAmt;',
        'uniform float uPaRimAmt, uPaRimPow, uPaBounceAmt, uPaRoughVar;',
        'uniform vec3 uPaRimScatter, uPaBounceCol, uPaSkyCol;'
      ].join('\n')));
      f = f.replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'float paNh = paFbm3(vPaWPos * uPaNoiseScale);',
        'float paHt = (vPaH > 0.001) ? clamp(vPaH, 0.0, 1.0) : clamp((vPaWPos.y - uPaFallbackY.x) / max(0.001, uPaFallbackY.y - uPaFallbackY.x), 0.0, 1.0);',
        'float paBotW = (1.0 - smoothstep(0.0, uPaBottomEnd, paHt)) * uPaBottomAmt;',
        'float paTopW = smoothstep(0.52, 1.0, paHt) * uPaTopAmt;',
        'vec3 paAlb = diffuseColor.rgb;',
        'paAlb *= mix(1.0 - uPaNoiseAmt, 1.0 + uPaNoiseAmt, paNh);',
        'if (uPaUseJoints > 0.5) { float paJ = paJoints(vPaWPos, uPaJointY, uPaJointX, uPaJointW); paAlb *= mix(1.0 - uPaJointAmt, 1.0, paJ); }',
        'paAlb = mix(paAlb, paAlb * vec3(0.42, 0.50, 0.66), clamp(paBotW, 0.0, 0.85));',
        'paAlb = mix(paAlb, paAlb * uPaTopTint, clamp(paTopW, 0.0, 0.85));',
        'vec3 paNw0 = normalize(vPaWN);',
        'float paDownW = smoothstep(0.50, 0.98, clamp(-paNw0.y * 0.5 + 0.5, 0.0, 1.0));',
        'float paPocket = (1.0 - smoothstep(0.30, 0.62, paFbm3(vPaWPos * uPaNoiseScale * 2.3 + 4.1))) * 0.5;',
        'float paCavW = clamp((paDownW + paPocket) * uPaCavityAmt, 0.0, 0.60);',
        'paAlb = mix(paAlb, paAlb * vec3(0.56, 0.62, 0.74), paCavW);',
        'diffuseColor.rgb = paAlb;'
      ].join('\n'));
      f = f.replace('#include <roughnessmap_fragment>', [
        '#include <roughnessmap_fragment>',
        'roughnessFactor = clamp(roughnessFactor + (paNh - 0.5) * uPaRoughVar - paBotW * 0.05, 0.06, 1.0);'
      ].join('\n'));
      f = f.replace('#include <lights_physical_fragment>', [
        '#include <lights_physical_fragment>',
        '#ifdef USE_CLEARCOAT',
        'material.clearcoat *= mix(0.16, 1.0, smoothstep(0.30, 0.95, paHt));',
        '#endif'
      ].join('\n'));
      f = f.replace('#include <opaque_fragment>', [
        'vec3 paNw = normalize(vPaWN);',
        'vec3 paVw = normalize(cameraPosition - vPaWPos);',
        'float paFres = pow(clamp(1.0 - dot(paNw, paVw), 0.0, 1.0), uPaRimPow);',
        'float paSunSide = clamp(dot(paNw, normalize(uPaSunDir)) * 0.5 + 0.5, 0.0, 1.0);',
        'outgoingLight += uPaRimScatter * (uPaRimAmt * paFres * paSunSide);',
        'float paUp = clamp(paNw.y * 0.5 + 0.5, 0.0, 1.0);',
        'vec3 paHemi = mix(uPaBounceCol, uPaSkyCol, paUp);',
        'outgoingLight += paAlb * paHemi * (uPaBounceAmt * (0.55 + 0.45 * (1.0 - paUp)));',
        '#include <opaque_fragment>'
      ].join('\n'));
      shader.fragmentShader = f;
    };
    target.customProgramCacheKey = uniqueKey('stone', o.key || 'stone');
    target.needsUpdate = true;
    registry.stone.push(target);
    return target;
  }

  /* =====================================================================
     2. SILVER MAGE — 하늘섬 톤 매칭 + 이중 림 + 높이/캐비티 + 재질 분리 + 미세 SSS
     ===================================================================== */
  function hero(mat) {
    if (!mat || mat.userData.passAHero) return mat;
    var target = mat;
    if (!mat.isMeshPhysicalMaterial) {
      var phys = new T.MeshPhysicalMaterial();
      T.MeshStandardMaterial.prototype.copy.call(phys, mat);
      phys.clearcoat = 1.0;               // 셰이더에서 부위별(부츠·금속·은발)로 마스킹
      phys.clearcoatRoughness = 0.26;
      phys.name = mat.name;
      target = phys;
    }
    target.userData.passAHero = true;
    ensureDefaultAttr(target);

    var U = {
      uPaWarmRim: { value: new T.Color(0xffe2a3) },
      uPaCoolRim: { value: new T.Color(0x7ab8ff) },
      uPaWarmAmt: { value: 0.62 },
      uPaCoolAmt: { value: 0.24 },
      uPaWarmPow: { value: 3.2 },
      uPaCoolPow: { value: 2.8 },
      uPaSssAmt: { value: 0.18 },
      uPaHemiAmt: { value: 0.065 },
      uPaBottomCol: { value: new T.Color(0x24324d) },
      uPaBounceCol: { value: new T.Color(0xdfc49c) },
      uPaSkyCol: { value: new T.Color(0x98c7f5) }
    };

    var prev = target.onBeforeCompile;
    target.onBeforeCompile = function (shader, renderer) {
      if (prev && prev !== T.Material.prototype.onBeforeCompile) prev.call(this, shader, renderer);
      for (var k in U) shader.uniforms[k] = U[k];
      linkSun(shader);
      injectVertexWorld(shader, 'hero');
      var f = shader.fragmentShader;
      f = f.replace('#include <common>', '#include <common>\n' + fragDecls([
        'uniform vec3 uPaWarmRim, uPaCoolRim, uPaBottomCol, uPaBounceCol, uPaSkyCol;',
        'uniform float uPaWarmAmt, uPaCoolAmt, uPaWarmPow, uPaCoolPow, uPaSssAmt, uPaHemiAmt;'
      ].join('\n')));
      f = f.replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'vec3 paAlb = diffuseColor.rgb;',
        'float paLum = dot(paAlb, vec3(0.2126, 0.7152, 0.0722));',
        'float paMx = max(paAlb.r, max(paAlb.g, paAlb.b)); float paMn = min(paAlb.r, min(paAlb.g, paAlb.b));',
        'float paSat = (paMx - paMn) / max(paMx, 1e-4);',
        'float paCoat = smoothstep(0.006, 0.020, paAlb.b - paAlb.r) * smoothstep(0.004, 0.022, paAlb.b - paAlb.g * 0.97);',
        'float paSilver = smoothstep(0.12, 0.27, paLum) * (1.0 - smoothstep(0.12, 0.28, paSat)) * (1.0 - paCoat);',
        'float paHair = paSilver * smoothstep(0.80, 0.88, vPaH);',
        'float paMetal = paSilver * (1.0 - smoothstep(0.70, 0.84, vPaH));',
        'float paDark = (1.0 - smoothstep(0.012, 0.036, paLum)) * (1.0 - paCoat);',
        'float paSkin = (1.0 - paCoat) * (1.0 - paSilver) * smoothstep(0.020, 0.075, paAlb.r - paAlb.b) * smoothstep(0.07, 0.17, paLum);',
        'float paBot = 1.0 - smoothstep(0.0, 0.40, vPaH);',
        'paAlb = mix(paAlb, paAlb * vec3(0.70, 0.77, 0.90), paBot * 0.85);',
        'vec3 paNw0 = normalize(vPaWN);',
        'float paDown = smoothstep(0.50, 0.98, clamp(-paNw0.y * 0.5 + 0.5, 0.0, 1.0));',
        'paAlb *= mix(1.0, 0.72, paDown * 0.55);',
        'float paHi = smoothstep(0.58, 0.94, vPaH);',
        'paAlb = mix(paAlb, paAlb * vec3(1.10, 1.05, 0.99), paHi * 0.8);',
        'diffuseColor.rgb = paAlb;'
      ].join('\n'));
      f = f.replace('#include <roughnessmap_fragment>', [
        '#include <roughnessmap_fragment>',
        'roughnessFactor = mix(roughnessFactor, 0.83, paCoat);',
        'roughnessFactor = mix(roughnessFactor, 0.40, paHair);',
        'roughnessFactor = mix(roughnessFactor, 0.22, paMetal);',
        'roughnessFactor = mix(roughnessFactor, 0.36, paDark);'
      ].join('\n'));
      f = f.replace('#include <metalnessmap_fragment>', [
        '#include <metalnessmap_fragment>',
        'metalnessFactor = mix(metalnessFactor, 0.0, max(paCoat, max(paHair, paDark)));',
        'metalnessFactor = mix(metalnessFactor, 0.90, paMetal);'
      ].join('\n'));
      f = f.replace('#include <lights_physical_fragment>', [
        '#include <lights_physical_fragment>',
        '#ifdef USE_CLEARCOAT',
        'material.clearcoat = clearcoat * clamp(paDark * 0.55 + paMetal * 0.25 + paHair * 0.10, 0.0, 0.60);',
        '#endif'
      ].join('\n'));
      f = f.replace('#include <opaque_fragment>', [
        'vec3 paNw = normalize(vPaWN);',
        'vec3 paVw = normalize(cameraPosition - vPaWPos);',
        'float paFres = clamp(1.0 - dot(paNw, paVw), 0.0, 1.0);',
        'vec3 paSun = normalize(uPaSunDir);',
        'float paSunSide = clamp(dot(paNw, paSun) * 0.5 + 0.5, 0.0, 1.0);',
        'float paBack = clamp(-dot(paNw, paSun) * 0.5 + 0.5, 0.0, 1.0);',
        'outgoingLight += uPaWarmRim * (uPaWarmAmt * pow(paFres, uPaWarmPow) * (0.35 + 0.65 * paSunSide));',
        'outgoingLight += uPaCoolRim * (uPaCoolAmt * pow(paFres, uPaCoolPow) * (0.30 + 0.70 * paBack));',
        'outgoingLight += vec3(1.0, 0.42, 0.28) * (paSkin * uPaSssAmt * pow(paFres, 2.0) * (0.25 + 0.75 * paBack));',
        'outgoingLight += vec3(1.0, 0.82, 0.60) * (paHair * uPaSssAmt * 0.7 * pow(paFres, 2.2) * paSunSide);',
        'float paUpH = clamp(paNw.y * 0.5 + 0.5, 0.0, 1.0);',
        'vec3 paHemiC = mix(uPaBounceCol, uPaSkyCol, paUpH);',
        'outgoingLight += paAlb * paHemiC * (uPaHemiAmt * (0.5 + 0.5 * (1.0 - paUpH)));',
        '#include <opaque_fragment>'
      ].join('\n'));
      shader.fragmentShader = f;
    };
    target.customProgramCacheKey = uniqueKey('hero');
    target.needsUpdate = true;
    registry.hero.push(target);
    return target;
  }

  /* =====================================================================
     3. 금룡 — 브러시드 골드 PBR + 복부 앰버 바운스 + 외곽 황금 림 + 호흡 발광 펄스
     ===================================================================== */
  function dragon(mat) {
    if (!mat || mat.userData.passADragon) return mat;
    mat.userData.passADragon = true;
    var U = {
      uPaTime: { value: 0 },
      uPaPulse: { value: 1 },
      uPaGoldRim: { value: new T.Color(0xffd27a) },
      uPaRimAmt: { value: 0.42 },
      uPaBreath: { value: 0.06 }
    };
    timeUniforms.push(U.uPaTime);
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (shader, renderer) {
      if (prev && prev !== T.Material.prototype.onBeforeCompile) prev.call(this, shader, renderer);
      for (var k in U) shader.uniforms[k] = U[k];
      linkSun(shader);
      injectVertexWorld(shader, 'dragon');
      var f = shader.fragmentShader;
      f = f.replace('#include <common>', '#include <common>\n' + fragDecls([
        'uniform float uPaTime, uPaPulse, uPaRimAmt, uPaBreath; uniform vec3 uPaGoldRim;'
      ].join('\n')));
      f = f.replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'vec3 paAlb = diffuseColor.rgb;',
        'paAlb *= vec3(1.02, 0.92, 0.72);',          // 은백 날개 → 샴페인 골드, 몸통 → 진한 골드
        'paAlb = mix(vec3(dot(paAlb, vec3(0.2126, 0.7152, 0.0722))), paAlb, 1.08);',
        'vec3 paNw0 = normalize(vPaWN);',
        'float paLow = 1.0 - smoothstep(0.10, 0.72, vPaH);',
        'float paBelly = clamp(paLow * 0.85 + clamp(-paNw0.y, 0.0, 1.0) * 0.55, 0.0, 1.0);',
        'paAlb = mix(paAlb, paAlb * vec3(1.10, 0.82, 0.52), paBelly * 0.42);',
        'diffuseColor.rgb = paAlb;'
      ].join('\n'));
      f = f.replace('#include <roughnessmap_fragment>', [
        '#include <roughnessmap_fragment>',
        'roughnessFactor = mix(0.24, 0.38, clamp(roughnessFactor, 0.0, 1.0));'
      ].join('\n'));
      f = f.replace('#include <metalnessmap_fragment>', [
        '#include <metalnessmap_fragment>',
        'metalnessFactor = 0.88;'
      ].join('\n'));
      f = f.replace('#include <opaque_fragment>', [
        'vec3 paNw = normalize(vPaWN);',
        'vec3 paVw = normalize(cameraPosition - vPaWPos);',
        'float paFres = clamp(1.0 - dot(paNw, paVw), 0.0, 1.0);',
        'vec3 paSun = normalize(uPaSunDir);',
        'float paSunSide = clamp(dot(paNw, paSun) * 0.5 + 0.5, 0.0, 1.0);',
        'outgoingLight += uPaGoldRim * (uPaRimAmt * pow(paFres, 3.0) * (0.30 + 0.70 * paSunSide));',
        'outgoingLight += vec3(1.0, 0.55, 0.20) * (paBelly * 0.10);',
        'float paBreath = 0.5 + 0.5 * sin(uPaTime * 1.35);',
        'outgoingLight += vec3(1.0, 0.70, 0.32) * (uPaBreath * (0.30 + 0.70 * pow(paFres, 1.6)) * paBreath * uPaPulse);',
        'outgoingLight += uPaGoldRim * (0.05 * paBreath * uPaPulse);',
        '#include <opaque_fragment>'
      ].join('\n'));
      shader.fragmentShader = f;
    };
    mat.customProgramCacheKey = uniqueKey('dragon');
    mat.needsUpdate = true;
    registry.dragon.push(mat);
    return mat;
  }

  /* =====================================================================
     4. 부유섬 암반 — 윗면 이끼/초원 블렌드 + 측면/하단 슬레이트 블루 + 지층 그라데이션
     ===================================================================== */
  function rock(mat) {
    if (!mat || mat.userData.passARock || !mat.isMeshStandardMaterial) return mat;
    mat.userData.passARock = true;
    var U = {
      uPaRimAmt: { value: 0.10 },
      uPaDepth: { value: new T.Vector2(-14.0, 3.0) }
    };
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (shader, renderer) {
      if (prev && prev !== T.Material.prototype.onBeforeCompile) prev.call(this, shader, renderer);
      for (var k in U) shader.uniforms[k] = U[k];
      linkSun(shader);
      injectVertexWorld(shader, 'rock');
      var f = shader.fragmentShader;
      f = f.replace('#include <common>', '#include <common>\n' + fragDecls([
        'uniform float uPaRimAmt; uniform vec2 uPaDepth;'
      ].join('\n')));
      f = f.replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'vec3 paAlb = diffuseColor.rgb;',
        'vec3 paNw0 = normalize(vPaWN);',
        'float paTopM = smoothstep(0.55, 0.85, paNw0.y);',            // normal.y > 0.65 부근부터 이끼/초원
        'float paN = paFbm3(vPaWPos * 0.35);',
        'float paStrata = 0.5 + 0.5 * sin(vPaWPos.y * 2.6 + paN * 3.2);',
        'paAlb *= mix(0.90, 1.08, paStrata * 0.55 + 0.45 * paN);',
        'paAlb = mix(paAlb, paAlb * vec3(0.88, 1.08, 0.58) + vec3(0.006, 0.012, 0.0), paTopM * 0.72);',
        'float paSideM = 1.0 - smoothstep(-0.15, 0.55, paNw0.y);',
        'float paDep = clamp((uPaDepth.y - vPaWPos.y) / max(0.001, uPaDepth.y - uPaDepth.x), 0.0, 1.0);',
        'paAlb = mix(paAlb, paAlb * vec3(0.55, 0.68, 0.98), paSideM * (0.42 + 0.34 * paDep));',
        'paAlb = mix(paAlb, vec3(0.045, 0.075, 0.150), paSideM * paDep * 0.36);',
        'paAlb *= mix(1.0, 0.74, paDep * 0.70);',
        'diffuseColor.rgb = paAlb;'
      ].join('\n'));
      f = f.replace('#include <opaque_fragment>', [
        'vec3 paNw = normalize(vPaWN);',
        'vec3 paVw = normalize(cameraPosition - vPaWPos);',
        'float paFres = clamp(1.0 - dot(paNw, paVw), 0.0, 1.0);',
        'vec3 paSun = normalize(uPaSunDir);',
        'float paSunSide = clamp(dot(paNw, paSun) * 0.5 + 0.5, 0.0, 1.0);',
        'float paBack = clamp(-dot(paNw, paSun) * 0.5 + 0.5, 0.0, 1.0);',
        'outgoingLight += vec3(0.55, 0.75, 1.0) * (uPaRimAmt * pow(paFres, 2.6) * (0.30 + 0.70 * paBack));',
        'outgoingLight += vec3(1.0, 0.85, 0.60) * (uPaRimAmt * 0.9 * pow(paFres, 3.0) * paSunSide * paTopM);',
        '#include <opaque_fragment>'
      ].join('\n'));
      shader.fragmentShader = f;
    };
    mat.customProgramCacheKey = uniqueKey('rock');
    mat.needsUpdate = true;
    registry.rock.push(mat);
    return mat;
  }

  /* =====================================================================
     5. 포털 석재 아치 — 실사 석조 PBR 교체 + 높이 그라데이션/캐비티 + 금박 룬/에지 림
     ===================================================================== */
  var portalCache = {};
  function portalBody(mm, o) {
    if (portalCache.body) return { material: portalCache.body };
    var stoneTex = o.stone;                 // { diff, nor, arm } 커스텀 제작 석조 PBR (vendor/textures)
    if (!stoneTex || !stoneTex.diff) return null;
    function rep(tex, rx, ry) {
      if (!tex) return null;
      var t = tex.clone();
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.needsUpdate = true;
      return t;
    }
    /* 원본 GLB UV는 블록마다 분리된 아틀라스 → 전용 아치 텍스처(로컬 평면 x -1.12..1.12 · y 0..2.40)에 맞춰 투영 */
    var mesh = o.mesh;
    if (mesh && mesh.geometry && mesh.geometry.attributes && mesh.geometry.attributes.uv && mesh.geometry.attributes.position) {
      var pg = mesh.geometry, ppos = pg.attributes.position, puv = pg.attributes.uv;
      for (var ui = 0; ui < puv.count; ui++) puv.setXY(ui, ppos.getX(ui) / 2.24 + 0.5, ppos.getY(ui) / 2.40);
      puv.needsUpdate = true;
    }
    var rx = o.repeat ? o.repeat[0] : 1.0, ry = o.repeat ? o.repeat[1] : 1.0;
    mm.map = rep(stoneTex.diff, rx, ry);
    mm.normalMap = rep(stoneTex.nor, rx, ry);
    mm.roughnessMap = rep(stoneTex.arm, rx, ry);
    mm.emissiveMap = null;
    mm.aoMap = null;
    mm.roughness = 1.0;
    mm.metalness = 0.0;
    mm.envMapIntensity = 0.85;
    mm.color.set(o.tint !== undefined ? o.tint : 0xffffff);
    mm.normalScale.set(1.05, 1.05);
    mm.side = T.DoubleSide;

    var U = {
      uPaTime: { value: 0 },
      uPaPulse: { value: 1 },
      uPaSunRim: { value: new T.Color(0xffe2a3) },
      uPaGoldRim: { value: new T.Color(0xffcf7a) },
      uPaBounceCol: { value: new T.Color(0xdfc49c) },
      uPaSkyCol: { value: new T.Color(0x98c7f5) }
    };
    timeUniforms.push(U.uPaTime);

    mm.onBeforeCompile = function (shader, renderer) {
      for (var k in U) shader.uniforms[k] = U[k];
      linkSun(shader);
      injectVertexWorld(shader, 'portal');
      var f = shader.fragmentShader;
      f = f.replace('#include <common>', '#include <common>\n' + fragDecls([
        'uniform float uPaTime, uPaPulse;',
        'uniform vec3 uPaSunRim, uPaGoldRim, uPaBounceCol, uPaSkyCol;'
      ].join('\n')));
      f = f.replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'vec3 paAlb = diffuseColor.rgb;',
        'float paHt = clamp(vPaH, 0.0, 1.0);',
        'float paNh = paFbm3(vPaWPos * 1.55);',
        'paAlb *= mix(0.88, 1.10, paNh);',
        /* 커스텀 룬 텍스처의 금박 부분 검출 → 금박 룬 발광 */
        'float paGold = smoothstep(0.26, 0.42, paAlb.r - paAlb.b) * smoothstep(0.10, 0.22, paAlb.g - paAlb.b);',
        'paAlb = mix(paAlb, paAlb * vec3(0.44, 0.52, 0.68), (1.0 - smoothstep(0.0, 0.26, paHt)) * 0.55);',
        'paAlb = mix(paAlb, paAlb * vec3(1.12, 1.03, 0.86), smoothstep(0.55, 1.0, paHt) * 0.42);',
        'vec3 paNw0 = normalize(vPaWN);',
        'float paDownW = smoothstep(0.50, 0.98, clamp(-paNw0.y * 0.5 + 0.5, 0.0, 1.0));',
        'paAlb = mix(paAlb, paAlb * vec3(0.52, 0.58, 0.70), clamp(paDownW * 0.45, 0.0, 0.5));',
        'diffuseColor.rgb = paAlb;'
      ].join('\n'));
      f = f.replace('#include <opaque_fragment>', [
        'vec3 paNw = normalize(vPaWN);',
        'vec3 paVw = normalize(cameraPosition - vPaWPos);',
        'float paFres = clamp(1.0 - dot(paNw, paVw), 0.0, 1.0);',
        'vec3 paSun = normalize(uPaSunDir);',
        'float paSunSide = clamp(dot(paNw, paSun) * 0.5 + 0.5, 0.0, 1.0);',
        'float paShim = 0.74 + 0.26 * sin(uPaTime * 2.2 + vPaWPos.y * 1.9 + paNh * 3.0);',
        'outgoingLight += vec3(1.0, 0.71, 0.28) * (paGold * paShim * (0.34 + 0.34 * uPaPulse));',
        'outgoingLight += uPaGoldRim * (0.42 * pow(paFres, 2.6) * (0.30 + 0.70 * paSunSide));',
        'outgoingLight += uPaSunRim * (0.12 * pow(paFres, 3.2) * paSunSide);',
        'float paUp = clamp(paNw.y * 0.5 + 0.5, 0.0, 1.0);',
        'vec3 paHemi = mix(uPaBounceCol, uPaSkyCol, paUp);',
        'outgoingLight += paAlb * paHemi * (0.05 * (0.55 + 0.45 * (1.0 - paUp)));',
        '#include <opaque_fragment>'
      ].join('\n'));
      shader.fragmentShader = f;
    };
    mm.customProgramCacheKey = uniqueKey('portalbody');
    mm.needsUpdate = true;
    mm.userData.passAPulse = function (w) { U.uPaPulse.value = w; };
    portalCache.body = mm;
    registry.portal.push(mm);
    return { material: mm };
  }

  /* ---------- 포털 중앙 소용돌이 — 다층 회전 글로우 / 에너지 링 셰이더 ---------- */
  var SWIRL_VERT = [
    'varying vec2 vP;',
    'void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
  ].join('\n');

  var SWIRL_FRAG = [
    'precision highp float;',
    'uniform float uTime, uPulse, uSeed, uLayer;',
    'uniform vec3 uColA, uColB, uColC;',
    'uniform vec2 uCenter; uniform float uRadius;',
    'uniform sampler2D uPaVortex;',
    'varying vec2 vP;',
    'float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }',
    'vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }',
    'void main(){',
    '  vec2 q = (vP - uCenter) / uRadius;',
    '  float r = length(q);',
    '  if (r > 1.02) discard;',
    '  float edge = 1.0 - smoothstep(0.84, 1.0, r);',
    '  float ang = atan(q.y, q.x);',
    '  float rotA = ang + uTime * (0.55 - 0.26 * r) + uSeed;',
    '  vec2 sp = vec2(cos(rotA), sin(rotA)) * (r + 0.08);',
    '  float rotB = ang + uTime * (-0.40 + 0.30 * r) + uSeed * 2.3 + 1.7;',
    '  vec2 sq = vec2(cos(rotB), sin(rotB)) * (r * 1.15 + 0.15);',
    '  float nA = vn(sp * 3.6 + vec2(0.0, uTime * 0.12));',
    '  float nB = vn(sq * 5.2 - vec2(uTime * 0.16, 0.0));',
    '  float nC = vn(sp * 8.5 + sq * 2.0 + vec2(uTime * 0.20, uTime * 0.10));',
    '  float arms = smoothstep(0.40, 0.80, nA * 0.55 + nB * 0.45);',
    '  float fila = smoothstep(0.55, 0.88, nC);',
    '  float core = exp(-r * r * 4.6);',
    '  float ring1 = 0.5 + 0.5 * sin(r * 15.0 - uTime * 2.1 + nA * 4.5);',
    '  float ringM = smoothstep(0.55, 0.95, ring1) * smoothstep(0.26, 0.60, r) * (1.0 - smoothstep(0.78, 0.98, r));',
    // 커스텀 보텍스 텍스처 2중 역회전 레이어(깊이감)
    '  vec2 uv0 = q * 0.5 + 0.5;',
    '  vec2 uv1 = rot2(uv0 - 0.5, uTime * 0.28) + 0.5;',
    '  vec2 uv2 = rot2((uv0 - 0.5) * 1.45, -uTime * 0.19) * 0.5 + 0.5;',
    '  vec2 uv3 = rot2((uv0 - 0.5) * 0.78, uTime * 0.42) * 0.5 + 0.5;',
    '  vec3 tx1 = texture2D(uPaVortex, uv1).rgb;',
    '  vec3 tx2 = texture2D(uPaVortex, uv2).rgb;',
    '  vec3 tx3 = texture2D(uPaVortex, uv3).rgb;',
    '  vec3 col = uColA * (0.80 - 0.45 * smoothstep(0.1, 1.0, r));',
    '  col = mix(col, uColB, smoothstep(0.06, 0.86, r) * 0.60);',
    '  col += tx1 * (0.78 + 0.28 * uPulse);',
    '  col += tx2 * 0.56;',
    '  col += tx3 * 0.32 * vec3(1.0, 0.90, 0.80);',
    '  col = mix(col, uColC, arms * (0.26 + 0.22 * uPulse));',
    '  col += uColC * (fila * 0.20 * (0.5 + 0.5 * uPulse) * (0.30 + 0.70 * smoothstep(0.12, 0.82, r)));',
    '  col += vec3(1.0, 0.78, 0.48) * (core * (0.08 + 0.12 * uPulse) * (0.55 + 0.45 * tx1.g));',
    '  col += mix(uColC, vec3(1.0, 0.95, 0.90), 0.35) * (ringM * (0.10 + 0.14 * uPulse));',
    '  float alpha = clamp((0.16 + 0.42 * arms + 0.24 * core + 0.16 * ringM) * edge * uLayer, 0.0, 0.93);',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  function swirlMaterial(kind, vortexTex) {
    var front = kind === 'front';
    var U = {
      uTime: { value: 0 },
      uPulse: { value: 1 },
      uSeed: { value: front ? 1.35 : 0.45 },
      uLayer: { value: front ? 0.92 : 0.84 },
      uCenter: { value: new T.Vector2(-0.011, 1.31) },
      uRadius: { value: 0.745 },
      uPaVortex: { value: vortexTex || null },
      uColA: { value: new T.Color(front ? 0x3a2478 : 0x201448) },
      uColB: { value: new T.Color(front ? 0x8a54c8 : 0x4a3396) },
      uColC: { value: new T.Color(front ? 0xff7ab8 : 0x7ee8ff) }
    };
    var mat = new T.ShaderMaterial({
      uniforms: U, vertexShader: SWIRL_VERT, fragmentShader: SWIRL_FRAG,
      transparent: true, depthWrite: false, depthTest: true, side: T.DoubleSide,
      blending: T.NormalBlending, toneMapped: false
    });
    mat.name = 'pa:swirl:' + kind;
    mat.userData.passAPulse = function (w) { U.uPulse.value = w; };
    timeUniforms.push(U.uTime);
    registry.portal.push(mat);
    return mat;
  }

  function portalSwirl(mm, o) {
    var kind = (o && o.kind) || 'front';
    if (!portalCache['swirl_' + kind]) portalCache['swirl_' + kind] = swirlMaterial(kind, o && o.vortex);
    return { material: portalCache['swirl_' + kind] };
  }

  /* =====================================================================
     6. 높이 속성(aH) 베이킹 — 메시별 world Y 정규화 (지면 접지 여부 반영)
     ===================================================================== */
  function bakeHeights(scene, baseAt) {
    scene.updateMatrixWorld(true);
    scene.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.material) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      var stone = false;
      for (var i = 0; i < mats.length; i++) if (mats[i] && mats[i].userData && mats[i].userData.passAStone) { stone = true; break; }
      if (!stone) return;
      var g = o.geometry;
      if (!g.attributes || !g.attributes.position) return;
      if (g.attributes.aH || (g.userData && g.userData.passABaked)) return;
      var pos = g.attributes.position, arr = new Float32Array(pos.count), j;
      if (!g.boundingBox) g.computeBoundingBox();
      if (o.isInstancedMesh) {
        // 인스턴스 메시: 로컬 지오메트리 높이만 정규화
        var lbb = g.boundingBox, lspan = Math.max(0.001, lbb.max.y - lbb.min.y);
        for (j = 0; j < pos.count; j++) arr[j] = 0.01 + 0.98 * clamp((pos.getY(j) - lbb.min.y) / lspan, 0, 1);
      } else {
        var bb = g.boundingBox.clone().applyMatrix4(o.matrixWorld);
        var e = o.matrixWorld.elements;
        var base = baseAt ? baseAt((bb.min.x + bb.max.x) * 0.5, (bb.min.z + bb.max.z) * 0.5) : 0;
        var span = bb.max.y - bb.min.y;
        if (span < 0.14) {
          for (j = 0; j < pos.count; j++) arr[j] = 0.5;
        } else {
          var grounded = (bb.min.y - base) < 1.15;
          var lo = bb.min.y, inv = 1 / span;
          for (j = 0; j < pos.count; j++) {
            var wy = e[1] * pos.getX(j) + e[5] * pos.getY(j) + e[9] * pos.getZ(j) + e[13];
            var l01 = clamp((wy - lo) * inv, 0, 1);
            var hh = grounded ? l01 : (0.46 + 0.54 * l01);
            arr[j] = 0.01 + 0.98 * hh;
          }
        }
      }
      g.setAttribute('aH', new T.BufferAttribute(arr, 1));
      g.userData = g.userData || {};
      g.userData.passABaked = true;
    });
  }

  /* ---------- 프레임/태양 동기화 ---------- */
  function tick(t) {
    for (var i = 0; i < timeUniforms.length; i++) timeUniforms[i].value = t;
  }
  function setSun(dir, color) {
    if (dir) sunDir.copy(dir).normalize();
    if (color) sunColor.set(color);
    for (var i = 0; i < sunUniforms.length; i++) sunUniforms[i].value = sunDir;
  }

  /* ---------- 석조 재질 설정 (엔진 M 레지스트리 키별) ---------- */
  var STONE_CFG = {
    marble: {
      key: 'marble', clearcoat: 1.0, clearcoatRough: 0.42,
      bottomAmt: 0.56, bottomEnd: 0.30, topAmt: 0.62, topTint: [1.14, 1.05, 0.86],
      noiseAmt: 0.11, noiseScale: 0.85, jointAmt: 0.15, jointY: 0.62, jointX: 1.35, jointW: 0.045,
      cavityAmt: 0.36, rimAmt: 0.13, rimPow: 3.0, bounceAmt: 0.055, roughVar: 0.08, fallbackY: [0.4, 6.3]
    },
    block: {
      key: 'block', clearcoat: 0,
      bottomAmt: 0.50, bottomEnd: 0.26, topAmt: 0.46, topTint: [1.12, 1.04, 0.87],
      noiseAmt: 0.13, noiseScale: 0.9, jointAmt: 0.07, jointY: 0.55, jointX: 0.95, jointW: 0.04,
      cavityAmt: 0.36, rimAmt: 0.10, rimPow: 3.0, bounceAmt: 0.05, roughVar: 0.06, fallbackY: [0.3, 4.8]
    },
    oldwall: {
      key: 'oldwall', clearcoat: 0,
      bottomAmt: 0.48, bottomEnd: 0.24, topAmt: 0.42, topTint: [1.12, 1.04, 0.88],
      noiseAmt: 0.14, noiseScale: 0.9, jointAmt: 0.08, jointY: 0.62, jointX: 1.15, jointW: 0.04,
      cavityAmt: 0.42, rimAmt: 0.09, rimPow: 3.0, bounceAmt: 0.05, roughVar: 0.06, fallbackY: [0.0, 18.0]
    },
    mosswall: {
      key: 'mosswall', clearcoat: 0,
      bottomAmt: 0.52, bottomEnd: 0.26, topAmt: 0.40, topTint: [1.10, 1.05, 0.86],
      noiseAmt: 0.14, noiseScale: 1.0, jointAmt: 0.06, jointY: 0.7, jointX: 1.2, jointW: 0.04,
      cavityAmt: 0.44, rimAmt: 0.08, rimPow: 3.0, bounceAmt: 0.05, roughVar: 0.06, fallbackY: [0.0, 14.0]
    },
    clayroof: {
      key: 'clayroof', clearcoat: 0,
      bottomAmt: 0.30, bottomEnd: 0.2, topAmt: 0.38, topTint: [1.10, 1.02, 0.86],
      noiseAmt: 0.12, noiseScale: 1.1, jointAmt: 0, cavityAmt: 0.30, rimAmt: 0.08, rimPow: 3.0, bounceAmt: 0.04, roughVar: 0.05, fallbackY: [0.0, 20.0]
    },
    planks: {
      key: 'planks', clearcoat: 0,
      bottomAmt: 0.34, bottomEnd: 0.22, topAmt: 0.30, topTint: [1.10, 1.03, 0.88],
      noiseAmt: 0.16, noiseScale: 1.4, jointAmt: 0, cavityAmt: 0.34, rimAmt: 0.07, rimPow: 3.0, bounceAmt: 0.045, roughVar: 0.07, fallbackY: [0.0, 8.0]
    }
  };

  var STATUE_CFG = {
    gothic_statue: { key: 'statue-gothic', noiseAmt: 0.17, noiseScale: 1.7, topAmt: 0.34, bottomAmt: 0.38, bottomEnd: 0.30, cavityAmt: 0.62, rimAmt: 0.15, rimPow: 2.8, bounceAmt: 0.06, roughVar: 0.10, tint: [1.0, 1.0, 1.0], fallbackY: [0.9, 3.2] },
    horse_statue_01: { key: 'statue-horse', noiseAmt: 0.15, noiseScale: 1.6, topAmt: 0.38, bottomAmt: 0.34, bottomEnd: 0.28, cavityAmt: 0.55, rimAmt: 0.16, rimPow: 2.8, bounceAmt: 0.06, roughVar: 0.09, tint: [0.93, 0.86, 0.74], fallbackY: [0.95, 2.75] },
    marble_bust_01: { key: 'statue-bust', noiseAmt: 0.15, noiseScale: 1.7, topAmt: 0.36, bottomAmt: 0.32, bottomEnd: 0.28, cavityAmt: 0.55, rimAmt: 0.15, rimPow: 2.8, bounceAmt: 0.06, roughVar: 0.09, tint: [0.95, 0.89, 0.78], fallbackY: [1.16, 2.3] },
    stone_fire_pit: { key: 'statue-fire', noiseAmt: 0.14, noiseScale: 1.8, topAmt: 0.34, bottomAmt: 0.40, bottomEnd: 0.32, cavityAmt: 0.50, rimAmt: 0.12, rimPow: 3.0, bounceAmt: 0.05, roughVar: 0.08, tint: [1.0, 0.98, 0.95], fallbackY: [0.54, 1.6] }
  };

  global.PassAShade = {
    VERSION: '1.0.0',
    STONE_CFG: STONE_CFG,
    STATUE_CFG: STATUE_CFG,
    stone: stone,
    statue: function (mat, cfg) { return stone(mat, cfg || {}); },
    hero: hero,
    dragon: dragon,
    rock: rock,
    portalBody: portalBody,
    portalSwirl: portalSwirl,
    bakeHeights: bakeHeights,
    tick: tick,
    setSun: setSun,
    info: function () {
      return {
        version: '1.0.0',
        stone: registry.stone.map(function (m) { return m.userData.passATag; }),
        hero: registry.hero.length, dragon: registry.dragon.length, rock: registry.rock.length,
        portal: registry.portal.length,
        sun: sunDir.toArray().map(function (v) { return +v.toFixed(3); }),
        timeUniforms: timeUniforms.length
      };
    }
  };
})(typeof window !== 'undefined' ? window : this);
