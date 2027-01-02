/* =====================================================================
   w02.passB.js — 02 부유 하늘섬 신전 · Pass B 대기 원근·갓레이·파티클·스플릿 토닝 (2027-01-02)
   - Pillar 3: 높이 기반 공중 안개(Height-based Aerial Haze)
                근경 0~35m 선명 · 중경 35~85m 하늘빛 · 원경 85~140m+ 청금색 원근 페이드
                구름바다 높이 띠(따뜻한 크림-세룰리안 안개) + 하늘 돔 수평선/하반구 구름바다 블렌드
              볼류메트릭 신의 빛줄기(God Rays) 4장 — PassAShade와 동일한 태양 벡터(el 26°) 정렬
              근·중·원경 3단 깊이 파티클(하늘 티끌 / 황금 꽃가루) — 경량 THREE.Points
   - Pillar 4: 시네마틱 스플릿 토닝 최종 미세 튜닝 + Bloom threshold 1.35 유지 + IGN Dither/RCAS 유지
   - 모든 월드 재질은 onBeforeCompile 체인으로 안개 주입 (PassA 셰이더와 공존)
   ===================================================================== */
(function (global) {
  'use strict';
  var T = global.THREE;
  if (!T) return;

  var VERSION = '1.0.0';

  /* =====================================================================
     0. 공용 상태 · 색 팔레트 (선형 워크스페이스: THREE.Color hex 는 sRGB→Linear 변환)
     ===================================================================== */
  var state = {
    scene: null, camera: null, renderer: null, gfx: null,
    sun: new T.Vector3(-0.42, 0.68, 0.60).normalize(),      // 태양을 향하는 벡터 (PassA sunDir 와 동일)
    travel: new T.Vector3(0.42, -0.68, -0.60).normalize(),  // 빛이 진행하는 방향 = -sun
    time: 0, inited: false, isMobile: false, skyPatched: false,
    hazemat: 0, godrayMesh: null, particleLayers: [], particleTotal: 0
  };

  var HU = {
    uPbSun: { value: state.sun },
    uPbTravel: { value: state.travel },
    uPbHzCool: { value: new T.Color(0xb4cce6) },       // 은은한 하늘빛 (중경·원경 세룰리안)
    uPbHzWarm: { value: new T.Color(0xefd6a6) },       // 골든아워 태양측 웜
    uPbCloud: { value: new T.Color(0xece3d0) },        // 구름바다 따뜻한 크림
    uPbCloudShade: { value: new T.Color(0x93b4d9) },   // 구름바다 세룰리안 그늘
    uPbTime: { value: 0 }
  };

  /* 안개 파라미터 (근경 0~35 · 중경 35~85 · 원경 85~140m+) */
  var HAZE = {
    near: 32.0, span: 170.0, curve: 2.0, max: 0.86,
    highBand: [8.0, 26.0], highThin: 0.30,
    cloudBand: [-8.5, 1.5], cloudBase: 0.30, cloudFar: [10.0, 72.0], cloudMax: 0.76,
    sunPow: 3.0, sunMix: 0.85, desat: 0.20
  };
  var HAZE_CONST_GLSL = [
    'const float PB_HAZE_NEAR = ' + HAZE.near.toFixed(1) + ';',
    'const float PB_HAZE_SPAN = ' + HAZE.span.toFixed(1) + ';',
    'const float PB_HAZE_CURVE = ' + HAZE.curve.toFixed(2) + ';',
    'const float PB_HAZE_MAX = ' + HAZE.max.toFixed(3) + ';',
    'const vec2 PB_HIGH_BAND = vec2(' + HAZE.highBand[0].toFixed(1) + ', ' + HAZE.highBand[1].toFixed(1) + ');',
    'const float PB_HIGH_THIN = ' + HAZE.highThin.toFixed(2) + ';',
    'const vec2 PB_CLOUD_BAND = vec2(' + HAZE.cloudBand[0].toFixed(2) + ', ' + HAZE.cloudBand[1].toFixed(2) + ');',
    'const float PB_CLOUD_BASE = ' + HAZE.cloudBase.toFixed(2) + ';',
    'const vec2 PB_CLOUD_FAR = vec2(' + HAZE.cloudFar[0].toFixed(1) + ', ' + HAZE.cloudFar[1].toFixed(1) + ');',
    'const float PB_CLOUD_MAX = ' + HAZE.cloudMax.toFixed(3) + ';',
    'const float PB_SUN_POW = ' + HAZE.sunPow.toFixed(2) + ';',
    'const float PB_SUN_MIX = ' + HAZE.sunMix.toFixed(2) + ';',
    'const float PB_HAZE_DESAT = ' + HAZE.desat.toFixed(2) + ';'
  ].join('\n');

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  /* 시드 고정 PRNG (캡처 재현성) */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* =====================================================================
     1. 높이 기반 공중 안개 — 월드 재질 onBeforeCompile 주입
     ===================================================================== */
  var HAZE_DECL = [
    'varying vec3 vPbWPos;',
    'uniform vec3 uPbSun, uPbHzCool, uPbHzWarm, uPbCloud;',
    HAZE_CONST_GLSL
  ].join('\n');

  var HAZE_FRAG = [
    '{',
    '  vec3 pbToF = vPbWPos - cameraPosition;',
    '  float pbDist = length(pbToF);',
    '  vec3 pbView = pbToF / max(pbDist, 1e-4);',
    /* 원경 페이드: 근경(0~35m) 0 → 85m ~0.28 → 140m ~0.56 → 250m+ ~0.86 */
    '  float pbQ = max(pbDist - PB_HAZE_NEAR, 0.0) / PB_HAZE_SPAN;',
    '  float pbFar = (1.0 - exp(-pow(pbQ, PB_HAZE_CURVE))) * PB_HAZE_MAX;',
    /* 고도가 높은 원경은 옅게 (중경 하늘빛 → 원경 청금색) */
    '  float pbHigh = smoothstep(PB_HIGH_BAND.x, PB_HIGH_BAND.y, vPbWPos.y);',
    '  pbFar *= (1.0 - PB_HIGH_THIN * pbHigh);',
    /* 구름바다 높이 띠: y < 1.5m 부터 짙어져 y < -8.5m 에서 최대 (발밑 구름바다를 크림 안개로 감쌈) */
    '  float pbBelow = 1.0 - smoothstep(PB_CLOUD_BAND.x, PB_CLOUD_BAND.y, vPbWPos.y);',
    '  float pbFarD = smoothstep(PB_CLOUD_FAR.x, PB_CLOUD_FAR.y, pbDist);',
    '  float pbCloud = pbBelow * (PB_CLOUD_BASE + (1.0 - PB_CLOUD_BASE) * pbFarD) * PB_CLOUD_MAX;',
    /* 태양 방향 원경은 웜골드, 반대는 세룰리안 — 청금색 원근 */
    '  float pbSunA = clamp(dot(pbView, normalize(uPbSun)) * 0.5 + 0.5, 0.0, 1.0);',
    '  float pbSunW = pow(pbSunA, PB_SUN_POW);',
    '  vec3 pbCol = mix(uPbHzCool, uPbHzWarm, pbSunW * PB_SUN_MIX);',
    '  pbCol = mix(pbCol, uPbCloud, clamp(pbBelow * 0.90, 0.0, 1.0));',
    '  float pbAmt = clamp(pbFar + pbCloud * (1.0 - pbFar * 0.55), 0.0, 0.93);',
    '  gl_FragColor.rgb = mix(gl_FragColor.rgb, pbCol, pbAmt);',
    /* 원경 대기 원근 감쇠(채도 저하) */
    '  float pbLum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));',
    '  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(pbLum), pbAmt * PB_HAZE_DESAT);',
    '}'
  ].join('\n');

  function patchMaterial(mat) {
    if (!mat || mat.userData.pbHaze) return false;
    if (mat.isShaderMaterial || mat.isSpriteMaterial || mat.isPointsMaterial || mat.isLineBasicMaterial) return false;
    if (!(mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial || mat.isMeshBasicMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial || mat.isMeshToonMaterial)) return false;
    mat.userData.pbHaze = true;
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (shader, renderer) {
      if (prev && prev !== T.Material.prototype.onBeforeCompile) prev.call(this, shader, renderer);
      for (var k in HU) shader.uniforms[k] = HU[k];
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPbWPos;')
        .replace('#include <project_vertex>', [
          '#include <project_vertex>',
          '#ifdef USE_INSTANCING',
          '  vPbWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;',
          '#else',
          '  vPbWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
          '#endif'
        ].join('\n'));
      var f = shader.fragmentShader;
      f = f.replace('#include <common>', '#include <common>\n' + HAZE_DECL);
      f = f.replace('#include <fog_fragment>', HAZE_FRAG);
      shader.fragmentShader = f;
    };
    var pk = mat.customProgramCacheKey;
    mat.customProgramCacheKey = function () { return (typeof pk === 'function' ? pk.call(this) : '') + '|pbhaze1'; };
    mat.needsUpdate = true;
    state.hazemat++;
    return true;
  }

  function applyHaze(root) {
    if (!root) return 0;
    var count = 0;
    root.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      if (o.userData && o.userData.pbSkip) return;
      var ms = Array.isArray(o.material) ? o.material : [o.material];
      for (var i = 0; i < ms.length; i++) { if (patchMaterial(ms[i])) count++; }
    });
    return count;
  }

  /* =====================================================================
     2. 하늘 돔 — 수평선 컨버전스 밴드 + 하반구 구름바다(크림-세룰리안) 블렌드
     ===================================================================== */
  var SKY_FRAG = [
    'uniform sampler2D uMap; uniform float uIntensity, uContrast, uPbTime;',
    'uniform vec3 uPbSun, uPbHzCool, uPbHzWarm, uPbCloud, uPbCloudShade;',
    'varying vec3 vDir;',
    'float pbH21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float pbN2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  float a = pbH21(i); float b = pbH21(i + vec2(1.0, 0.0)); float c = pbH21(i + vec2(0.0, 1.0)); float d = pbH21(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }',
    'float pbF4(vec2 p){ float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * pbN2(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return v / 0.9375; }',
    'void main(){',
    '  vec3 d = normalize(vDir);',
    '  float u = atan(d.z, d.x) * 0.15915494 + 0.5;',
    '  float v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5;',
    '  vec3 c = texture2D(uMap, vec2(u, v)).rgb;',
    '  c = max(vec3(0.0), (c - 0.18) * uContrast + 0.18);',
    '  c *= uIntensity;',
    '  float sunA = clamp(dot(d, normalize(uPbSun)) * 0.5 + 0.5, 0.0, 1.0);',
    '  float sunW = pow(sunA, 3.0);',
    '  vec3 hz = mix(uPbHzCool, uPbHzWarm, sunW * 0.85);',
    /* 수평선 컨버전스 밴드 — 하늘과 원경 부유섬 경계를 부드럽게 녹임 */
    '  float band = 1.0 - smoothstep(0.0, 0.085, abs(d.y - 0.005));',
    '  c = mix(c, hz, pow(band, 1.55) * 0.58);',
    /* 하반구: 발밑 구름바다 — 크림-세룰리안 안개 + 느린 구름 결 */
    '  float below = 1.0 - smoothstep(-0.085, 0.020, d.y);',
    '  if (below > 0.001) {',
    '    float yy = max(0.040, -d.y + 0.045);',
    '    vec2 pp = d.xz / yy;',
    '    vec2 dr = vec2(uPbTime * 0.008, uPbTime * 0.005);',
    '    float n0 = pbF4(pp * 0.85 - dr * 0.4 + 1.3);',
    '    float n1 = pbF4(pp * 3.4 + dr);',
    '    float n2 = pbF4(pp * 7.5 - dr * 1.6 + 3.7);',
    '    float puff = smoothstep(0.33, 0.72, n1 * 0.66 + n2 * 0.34);',
    '    float nearH = 1.0 - smoothstep(0.0, 0.50, -d.y);',
    '    vec3 sea = mix(uPbCloudShade, uPbCloud, clamp(0.18 + 0.82 * puff, 0.0, 1.0));',
    '    sea *= 0.80 + 0.30 * n0;',
    '    sea = mix(sea, hz, 0.42 * nearH);',
    '    sea += uPbHzWarm * (sunW * (0.09 + 0.28 * puff) * (0.40 + 0.60 * nearH));',
    '    sea = mix(sea, c, 0.10);',
    '    c = mix(c, sea, below);',
    '  }',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  function patchSkyDome(mat) {
    if (!mat || mat.userData.pbSky) return false;
    mat.userData.pbSky = true;
    mat.uniforms = Object.assign({}, mat.uniforms, {
      uPbSun: HU.uPbSun, uPbHzCool: HU.uPbHzCool, uPbHzWarm: HU.uPbHzWarm,
      uPbCloud: HU.uPbCloud, uPbCloudShade: HU.uPbCloudShade, uPbTime: HU.uPbTime
    });
    mat.fragmentShader = SKY_FRAG;
    mat.needsUpdate = true;
    state.skyPatched = true;
    return true;
  }

  /* =====================================================================
     3. 볼류메트릭 신의 빛줄기 (God Rays) — 태양 벡터 정렬 4장
        카메라 축 빌보드 + 폭 방향 가우시안 테이퍼 + 각도/근접 페이드
        opacity 0.08~0.14 · AdditiveBlending · depthTest 유지(기둥·아치에 자연 차폐)
     ===================================================================== */
  var SHAFTS = [
    { name: 'temple-arch-main', c: [-0.57, 3.51, -4.52], len: 13.0, w: 3.0, op: 0.14, seed: 0.17 },
    { name: 'temple-arch-left', c: [-2.52, 3.58, -4.42], len: 11.5, w: 1.9, op: 0.095, seed: 1.31 },
    { name: 'temple-altar', c: [-0.35, 2.75, -7.90], len: 12.0, w: 1.55, op: 0.11, seed: 2.53 },
    { name: 'dragon-altar', c: [-68.0, 1.15, 52.0], len: 16.0, w: 3.4, op: 0.13, seed: 3.41 }
  ];

  var RAY_VERT = [
    'attribute vec3 aCenter;',
    'attribute float aLen, aWidth, aSeed, aOpacity;',
    'uniform vec3 uPbTravel;',
    'uniform float uPbTime;',
    'varying vec2 vUv; varying float vSeed, vOp, vFade;',
    'void main(){',
    '  vUv = vec2(position.x, position.y);',
    '  vSeed = aSeed; vOp = aOpacity;',
    '  vec3 D = normalize(uPbTravel);',
    '  vec3 center = aCenter;',
    '  vec3 toCam = normalize(cameraPosition - center);',
    '  vec3 perp = cross(D, toCam);',
    '  float pl = length(perp);',
    '  perp = pl > 1e-4 ? perp / pl : normalize(cross(D, vec3(0.0, 1.0, 0.0)));',
    '  float y = position.y;',
    '  float taper = 0.70 + 0.58 * y;',
    '  vec3 p = center + D * ((y - 0.5) * aLen) + perp * (position.x * aWidth * 0.5 * taper);',
    /* 각도 페이드: 빛줄기 축을 정면으로 내려다볼 때(축 정렬 >0.88)와 근접 시 부드럽게 감쇠 */
    '  float align = abs(dot(toCam, D));',
    '  float angleFade = 1.0 - 0.85 * smoothstep(0.88, 0.995, align);',
    '  float distFade = smoothstep(0.6, 3.5, distance(cameraPosition, p));',
    '  vFade = angleFade * distFade;',
    '  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);',
    '}'
  ].join('\n');

  var RAY_FRAG = [
    'precision highp float;',
    'uniform float uPbTime, uGlobal;',
    'uniform vec3 uRayColA, uRayColB;',
    'varying vec2 vUv; varying float vSeed, vOp, vFade;',
    'float pbH21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float pbN2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  float a = pbH21(i); float b = pbH21(i + vec2(1.0, 0.0)); float c = pbH21(i + vec2(0.0, 1.0)); float d = pbH21(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }',
    'float pbF3(vec2 p){ float v = 0.0; float a = 0.5; for (int i = 0; i < 3; i++) { v += a * pbN2(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return v / 0.875; }',
    'void main(){',
    '  float x = vUv.x, y = vUv.y;',
    '  float edge = exp(-x * x * 2.2) * (1.0 - smoothstep(0.88, 1.0, abs(x)));',
    '  float along = smoothstep(0.0, 0.16, y) * (1.0 - smoothstep(0.74, 1.0, y));',
    '  float n = pbF3(vec2(x * 2.6 + vSeed * 7.3, y * 2.2 - uPbTime * 0.035 + vSeed));',
    '  float streak = 0.55 + 0.45 * smoothstep(0.28, 0.70, n);',
    '  float fine = 0.85 + 0.15 * sin(x * 9.0 + y * 3.0 + uPbTime * 0.25 + vSeed * 5.0);',
    '  float shim = 0.92 + 0.08 * sin(uPbTime * 0.55 + vSeed * 6.2832 + y * 5.0);',
    '  float a = vOp * edge * along * streak * fine * shim * vFade * uGlobal;',
    '  vec3 col = mix(uRayColA, uRayColB, edge * (0.5 + 0.5 * smoothstep(0.15, 0.85, y)));',
    '  gl_FragColor = vec4(col, clamp(a, 0.0, 0.15));',
    '}'
  ].join('\n');

  function buildGodRays() {
    var n = SHAFTS.length;
    var pos = new Float32Array(n * 4 * 3), aC = new Float32Array(n * 4 * 3);
    var aLen = new Float32Array(n * 4), aW = new Float32Array(n * 4), aSeed = new Float32Array(n * 4), aOp = new Float32Array(n * 4);
    var idx = [];
    var corners = [[-1, 0], [1, 0], [-1, 1], [1, 1]];
    for (var i = 0; i < n; i++) {
      var s = SHAFTS[i];
      for (var k = 0; k < 4; k++) {
        var vi = i * 4 + k;
        pos[vi * 3] = corners[k][0]; pos[vi * 3 + 1] = corners[k][1]; pos[vi * 3 + 2] = 0;
        aC[vi * 3] = s.c[0]; aC[vi * 3 + 1] = s.c[1]; aC[vi * 3 + 2] = s.c[2];
        aLen[vi] = s.len; aW[vi] = s.w; aSeed[vi] = s.seed; aOp[vi] = s.op;
      }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aCenter', new T.BufferAttribute(aC, 3));
    geo.setAttribute('aLen', new T.BufferAttribute(aLen, 1));
    geo.setAttribute('aWidth', new T.BufferAttribute(aW, 1));
    geo.setAttribute('aSeed', new T.BufferAttribute(aSeed, 1));
    geo.setAttribute('aOpacity', new T.BufferAttribute(aOp, 1));
    geo.setIndex(idx);
    var mat = new T.ShaderMaterial({
      uniforms: {
        uPbTravel: HU.uPbTravel, uPbTime: HU.uPbTime,
        uGlobal: { value: 1.0 },
        uRayColA: { value: new T.Color(0xfff0cf) },
        uRayColB: { value: new T.Color(0xffe2a8) }
      },
      vertexShader: RAY_VERT, fragmentShader: RAY_FRAG,
      transparent: true, depthWrite: false, depthTest: true, side: T.DoubleSide,
      blending: T.AdditiveBlending, toneMapped: false, fog: false
    });
    mat.name = 'pb:godrays';
    mat.userData.pbSkip = true;
    var mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.name = 'pb:godrays';
    mesh.userData.pbSkip = true;
    state.godrayMesh = mesh;
    state.scene.add(mesh);
    return mesh;
  }

  /* =====================================================================
     4. 3단 깊이 파티클 — 하늘 티끌(근) / 황금 꽃가루(중) / 원경 보케(원)
        정점 셰이더 구동(CPU 0) · THREE.Points 3개 · 시드 고정
     ===================================================================== */
  var PART_VERT = [
    'attribute float aSize, aSpeed, aPhase, aSway, aTint, aTw, aBright;',
    'uniform float uPbTime, uViewH, uMaxPx, uFollow;',
    'uniform vec3 uBoxSize, uCenter, uWind;',
    'uniform vec2 uNearFade, uFarFade;',
    'uniform vec3 uWarmCol, uCoolCol;',
    'varying float vAlpha, vTint;',
    'void main(){',
    '  vec3 center = (uFollow > 0.5) ? (cameraPosition + uCenter) : uCenter;',
    '  vec3 bmin = center - uBoxSize * 0.5;',
    '  vec3 sway = vec3(sin(uPbTime * 0.55 + aPhase * 6.2832), sin(uPbTime * 0.38 + aPhase * 3.1) * 0.6, cos(uPbTime * 0.43 + aPhase * 4.7)) * aSway;',
    '  vec3 q = aPos * uBoxSize + vec3(uPbTime * uWind.x, uPbTime * aSpeed, uPbTime * uWind.z);',
    '  vec3 p = bmin + mod(q - bmin, uBoxSize) + sway;',
    '  vec4 mv = viewMatrix * vec4(p, 1.0);',
    '  float dist = max(0.05, -mv.z);',
    '  gl_PointSize = min(aSize * uViewH / dist, uMaxPx);',
    '  float tw = 0.55 + 0.45 * sin(uPbTime * aTw + aPhase * 9.0);',
    '  float a = aBright * tw;',
    '  a *= smoothstep(uNearFade.x, uNearFade.y, dist);',
    '  a *= 1.0 - smoothstep(uFarFade.x, uFarFade.y, dist);',
    '  vAlpha = a; vTint = aTint;',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');

  /* aPos 은 ShaderMaterial 기본 속성(position)을 그대로 사용 */
  PART_VERT = PART_VERT.replace('void main(){', 'void main(){\n  vec3 aPos = position;');

  var PART_FRAG = [
    'precision highp float;',
    'uniform vec3 uWarmCol, uCoolCol;',
    'varying float vAlpha, vTint;',
    'void main(){',
    '  vec2 q = gl_PointCoord * 2.0 - 1.0;',
    '  float r2 = dot(q, q);',
    '  if (r2 > 1.0) discard;',
    '  float core = exp(-r2 * 4.5);',
    '  float a = core * vAlpha;',
    '  vec3 col = mix(uCoolCol, uWarmCol, vTint);',
    '  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));',
    '}'
  ].join('\n');

  var partMats = [];
  function buildParticleLayer(cfg) {
    var n = Math.max(8, Math.round(cfg.count * (state.isMobile ? 0.72 : 1)));
    var rnd = mulberry32(cfg.seed);
    var pos = new Float32Array(n * 3), aSize = new Float32Array(n), aSpeed = new Float32Array(n), aPhase = new Float32Array(n);
    var aSway = new Float32Array(n), aTint = new Float32Array(n), aTw = new Float32Array(n), aBright = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      pos[i * 3] = rnd(); pos[i * 3 + 1] = rnd(); pos[i * 3 + 2] = rnd();
      aSize[i] = lerp(cfg.size[0], cfg.size[1], rnd());
      aSpeed[i] = lerp(cfg.speed[0], cfg.speed[1], rnd());
      aPhase[i] = rnd();
      aSway[i] = lerp(cfg.sway[0], cfg.sway[1], rnd());
      aTint[i] = lerp(cfg.tint[0], cfg.tint[1], rnd());
      aTw[i] = lerp(cfg.tw[0], cfg.tw[1], rnd());
      aBright[i] = lerp(cfg.bright[0], cfg.bright[1], rnd());
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(aSize, 1));
    geo.setAttribute('aSpeed', new T.BufferAttribute(aSpeed, 1));
    geo.setAttribute('aPhase', new T.BufferAttribute(aPhase, 1));
    geo.setAttribute('aSway', new T.BufferAttribute(aSway, 1));
    geo.setAttribute('aTint', new T.BufferAttribute(aTint, 1));
    geo.setAttribute('aTw', new T.BufferAttribute(aTw, 1));
    geo.setAttribute('aBright', new T.BufferAttribute(aBright, 1));
    var mat = new T.ShaderMaterial({
      uniforms: {
        uPbTime: HU.uPbTime, uViewH: { value: 1055 }, uMaxPx: { value: cfg.maxPx },
        uFollow: { value: cfg.follow ? 1 : 0 },
        uBoxSize: { value: new T.Vector3(cfg.box[0], cfg.box[1], cfg.box[2]) },
        uCenter: { value: new T.Vector3(cfg.center[0], cfg.center[1], cfg.center[2]) },
        uWind: { value: new T.Vector3(cfg.wind[0], cfg.wind[1], cfg.wind[2]) },
        uNearFade: { value: new T.Vector2(cfg.nearFade[0], cfg.nearFade[1]) },
        uFarFade: { value: new T.Vector2(cfg.farFade[0], cfg.farFade[1]) },
        uWarmCol: { value: new T.Color(cfg.warm) },
        uCoolCol: { value: new T.Color(cfg.cool) }
      },
      vertexShader: PART_VERT, fragmentShader: PART_FRAG,
      transparent: true, depthWrite: false, depthTest: true,
      blending: T.AdditiveBlending, toneMapped: false, fog: false
    });
    mat.name = 'pb:particles:' + cfg.name;
    mat.userData.pbSkip = true;
    var pts = new T.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = cfg.order;
    pts.name = 'pb:particles:' + cfg.name;
    pts.userData.pbSkip = true;
    state.scene.add(pts);
    partMats.push(mat);
    state.particleLayers.push({ name: cfg.name, count: n, size: cfg.size.slice(), opacity: cfg.bright.slice(), box: cfg.box.slice(), follow: !!cfg.follow, mat: mat, points: pts });
    state.particleTotal += n;
    return pts;
  }

  function buildParticles() {
    /* 근경 — 하늘 티끌: 카메라 주변 20m 박스, 2~4cm, 황금빛 */
    buildParticleLayer({
      name: 'near', seed: 20270102, count: 150, order: 6, follow: true,
      box: [20, 9, 20], center: [0, 1.2, 0], wind: [0.10, 0.0, 0.05],
      size: [0.024, 0.052], speed: [0.10, 0.26], sway: [0.12, 0.40],
      tint: [0.80, 1.0], tw: [0.5, 1.6], bright: [0.65, 1.0],
      nearFade: [0.6, 1.9], farFade: [9.0, 14.0], maxPx: 42,
      warm: 0xffe4ad, cool: 0xd7e6ff
    });
    /* 중경 — 황금 꽃가루: 카메라 xz 추적 56m 박스, 9~18cm, 금-하늘 혼색 */
    buildParticleLayer({
      name: 'mid', seed: 20270103, count: 200, order: 7, follow: true,
      box: [56, 26, 56], center: [0, 2.0, 0], wind: [0.16, 0.0, 0.08],
      size: [0.09, 0.19], speed: [0.16, 0.34], sway: [0.5, 1.15],
      tint: [0.45, 0.95], tw: [0.3, 1.0], bright: [0.42, 0.74],
      nearFade: [1.5, 4.5], farFade: [24.0, 34.0], maxPx: 34,
      warm: 0xffe2a6, cool: 0xcfe2ff
    });
    /* 원경 — 하늘 포자 보케: 군도(±105m) 고정 박스, 0.45~0.95m, 세룰리안-골드 */
    buildParticleLayer({
      name: 'far', seed: 20270104, count: 200, order: 8, follow: false,
      box: [210, 52, 210], center: [0, 4, 0], wind: [0.30, 0.0, 0.14],
      size: [0.50, 1.05], speed: [0.25, 0.55], sway: [1.2, 2.6],
      tint: [0.15, 0.80], tw: [0.15, 0.55], bright: [0.24, 0.46],
      nearFade: [3.0, 10.0], farFade: [150.0, 230.0], maxPx: 26,
      warm: 0xffe6b4, cool: 0xbcd6ff
    });
  }

  /* =====================================================================
     5. 시네마틱 스플릿 토닝 최종 미세 튜닝 (Pillar 4)
        bloom threshold ≥ 1.35 · IGN Dither · RCAS 유지
     ===================================================================== */
  var GRADE = {
    threshold: 1.35, knee: 0.42, tone: 1.0,
    saturation: 1.105, split: 1.0,
    shadowCool: [0.878, 0.966, 1.152],     // 그림자: 맑은 청록-코발트 (≈ +#00060E)
    highlightWarm: [1.128, 1.032, 0.858],  // 하이라이트: 따뜻한 골든 (≈ +#0A0600)
    lookContrast: 1.14, lookSlope: 1.05, lookSat: 1.29,
    vignette: 0.30, sharpness: 0.36, rcas: 1.0, dither: 1.0, denoise: 0.34
  };
  function applyGrading() {
    var g = state.gfx;
    if (!g || !g.set) return false;
    for (var k in GRADE) g.set(k, GRADE[k]);
    return true;
  }

  /* =====================================================================
     6. 초기화 · 프레임 · 검수 API
     ===================================================================== */
  var _bufSize = new T.Vector2();
  function tick(t) {
    state.time = t;
    HU.uPbTime.value = t;
    if (state.renderer && state.camera) {
      state.renderer.getDrawingBufferSize(_bufSize);
      var fov = state.camera.fov || 42;
      var vh = _bufSize.y * 0.5 / Math.tan(fov * Math.PI / 360);
      for (var i = 0; i < partMats.length; i++) partMats[i].uniforms.uViewH.value = vh;
    }
  }
  function setSun(dir) {
    if (!dir) return;
    if (dir.isVector3) state.sun.copy(dir); else state.sun.set(dir[0], dir[1], dir[2]);
    state.sun.normalize();
    state.travel.copy(state.sun).negate();
  }
  function init(o) {
    if (state.inited || !o || !o.scene || !o.camera || !o.renderer) return false;
    state.inited = true;
    state.scene = o.scene; state.camera = o.camera; state.renderer = o.renderer;
    state.gfx = o.gfx || null; state.isMobile = !!o.isMobile;
    if (o.sunDir) setSun(o.sunDir);
    buildGodRays();
    buildParticles();
    applyGrading();
    tick(state.time);
    return true;
  }

  function hexOf(col) { return '#' + col.getHexString(); }

  global.PassBAtmos = {
    VERSION: VERSION,
    HAZE: HAZE,
    GRADE: GRADE,
    SHAFTS: SHAFTS,
    HU: HU,
    patchMaterial: patchMaterial,
    applyHaze: applyHaze,
    patchSkyDome: patchSkyDome,
    init: init,
    tick: tick,
    setSun: setSun,
    applyGrading: applyGrading,
    sunInfo: function () {
      return {
        sun: state.sun.toArray().map(function (v) { return +v.toFixed(3); }),
        travel: state.travel.toArray().map(function (v) { return +v.toFixed(3); }),
        el: +(Math.asin(state.sun.y) * 180 / Math.PI).toFixed(1)
      };
    },
    info: function () {
      var g = state.gfx;
      var grade = null;
      if (g && g.get) {
        grade = {
          tone: g.get('tone') > 0.5 ? 'agx' : 'aces',
          bloomThreshold: g.get('threshold'), bloomKnee: g.get('knee'),
          look: { contrast: g.get('lookContrast'), slope: g.get('lookSlope'), saturation: g.get('lookSat') },
          grading: { saturation: g.get('saturation'), split: g.get('split'), shadowCool: (g.get('shadowCool') || []).slice(), highlightWarm: (g.get('highlightWarm') || []).slice() },
          rcas: g.get('rcas') > 0.5, rcasSharpness: g.get('sharpness'), rcasDenoise: g.get('denoise'),
          ignDither: g.get('dither') > 0.5, vignette: g.get('vignette')
        };
      }
      return {
        version: VERSION,
        inited: state.inited,
        sun: global.PassBAtmos.sunInfo(),
        haze: {
          near: HAZE.near, span: HAZE.span, curve: HAZE.curve, max: HAZE.max,
          highBand: HAZE.highBand.slice(), highThin: HAZE.highThin,
          cloudBand: HAZE.cloudBand.slice(), cloudBase: HAZE.cloudBase, cloudFar: HAZE.cloudFar.slice(), cloudMax: HAZE.cloudMax,
          sunMix: HAZE.sunMix, desat: HAZE.desat,
          colors: { cool: hexOf(HU.uPbHzCool.value), warm: hexOf(HU.uPbHzWarm.value), cloud: hexOf(HU.uPbCloud.value), cloudShade: hexOf(HU.uPbCloudShade.value) },
          materials: state.hazemat
        },
        sky: { patched: state.skyPatched, horizonBand: 0.58, cloudSeaBlend: 1.0, cloudNoiseScale: [3.4, 7.5] },
        godRays: {
          count: SHAFTS.length,
          opacityMin: Math.min.apply(null, SHAFTS.map(function (s) { return s.op; })),
          opacityMax: Math.max.apply(null, SHAFTS.map(function (s) { return s.op; })),
          shafts: SHAFTS.map(function (s) { return { name: s.name, center: s.c.slice(), len: s.len, width: s.w, opacity: s.op }; }),
          alignedToSun: true
        },
        particles: {
          total: state.particleTotal,
          tiers: state.particleLayers.map(function (l) { return { name: l.name, count: l.count, size: l.size, opacity: l.opacity, box: l.box, follow: l.follow }; })
        },
        grading: grade
      };
    }
  };
})(typeof window !== 'undefined' ? window : this);
