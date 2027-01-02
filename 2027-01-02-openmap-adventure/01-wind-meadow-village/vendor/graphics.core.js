/*!
 * ============================================================================
 * graphics.core.js  v1.0.0  —  Three.js (r159, WebGL2) AAA Graphics Core
 * ============================================================================
 *  설계서: threejs-aaa-graphics-spec.md (2027-01-02, 강민수 님 확정)
 *  단일 공용 모듈 · 외부 의존성 0 (three.min.js 전역 THREE만 있으면 동작)
 *
 *  포함 모듈 (모두 실제 GLSL이 컴파일·실행되는 코드입니다 — 주석만 흉내 내는
 *  가짜 구현 없음):
 *   1. Tight Player-Following Shadow  — createTightShadow()  (24~32m 박스, texel snapping)
 *   2. Contact Shadow Decal           — createContactShadow() (곱연산 접지 원반)
 *   3. Puddle Clearcoat / Gloss       — applyPuddleClearcoat() (FBM 노이즈 마스크 → roughness·clearcoat)
 *   4. Selective HDR Bloom            — pipeline 내부 (threshold 기본 1.15, 발광체만)
 *   5. AgX / ACES + Color Grading     — pipeline 내부 (쉐도우 쿨블루 × 하이라이트 웜골드, 채도)
 *   6. AMD FSR1 RCAS + IGN Dither     — pipeline 최종 패스 (5탭 RCAS, ±0.5/255 IGN 디더)
 *   7. Rim Light / Fresnel 훅         — applyRimLight()  (pow(1-N·V, power) 셰이더 주입)
 *   8. Anisotropy Max                 — applyMaxAnisotropy()
 *   + 자동 품질 티어 감지              — detectTier() / ?q=ultra|high|balanced|lite
 *
 *  사용법:
 *    <script src="vendor/three.min.js"></script>
 *    <script src="vendor/graphics.core.js"></script>
 *    <script>
 *      const gfx = GraphicsCore.create({ renderer, scene, camera, pipeline: { tone: 'agx' } });
 *      const tight = gfx.createTightShadow({ scene, size: gfx.tier.shadowBox, mapSize: gfx.tier.shadowSize });
 *      // 매 프레임: tight.update(focusPos, { dir: lightDir }); gfx.pipeline.render({ exposure, bloom });
 *    </script>
 *
 *  라이선스: 프로젝트 내부용 (RCAS 알고리즘은 AMD GPUOpen FidelityFX FSR 1.0
 *  ffx_fsr1.h 의 5탭 RCAS 수식을 그대로 GLSL로 옮긴 것, AgX는 three.js r160+
 *  AgXToneMapping(Filament/Blender AgX 기반) 구현을 그대로 사용).
 * ============================================================================
 */
(function (global) {
  'use strict';

  var T = global.THREE;
  if (!T) {
    if (global.console) console.warn('[graphics.core] THREE is not loaded — module disabled');
    return;
  }

  var VERSION = '1.0.0';
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };

  /* ==========================================================================
   * 0. 품질 티어 테이블 + 자동 감지
   * ========================================================================== */
  var TIERS = {
    ultra: {
      tier: 'ultra', dprMax: 2.0, shadowSize: 4096, shadowBox: 32, msaa: 4,
      bloom: true, bloomScale: 0.5, sharpness: 0.30, rcas: true, dither: true,
      contactShadow: true, rim: true, puddle: true, ao: true, softness: 2.5
    },
    high: {
      tier: 'high', dprMax: 2.0, shadowSize: 2048, shadowBox: 28, msaa: 4,
      bloom: true, bloomScale: 0.5, sharpness: 0.35, rcas: true, dither: true,
      contactShadow: true, rim: true, puddle: true, ao: true, softness: 2.2
    },
    balanced: {
      tier: 'balanced', dprMax: 1.5, shadowSize: 1024, shadowBox: 24, msaa: 0,
      bloom: true, bloomScale: 0.5, sharpness: 0.40, rcas: true, dither: true,
      contactShadow: true, rim: true, puddle: true, ao: false, softness: 2.0
    },
    lite: {
      tier: 'lite', dprMax: 1.0, shadowSize: 1024, shadowBox: 24, msaa: 0,
      bloom: true, bloomScale: 0.5, sharpness: 0.35, rcas: true, dither: true,
      contactShadow: true, rim: true, puddle: true, ao: false, softness: 1.8
    }
  };

  /**
   * 자동 품질 티어 결정.
   *  ?q=ultra|high|balanced|lite 가 있으면 최우선.
   *  아니면: SwiftShader/소프트웨어 렌더러 → lite, 모바일 UA → balanced, 그 외 PC GPU → high.
   * opts: { search, ua, gpuString, renderer, mobile }  (테스트용 주입 가능)
   */
  function detectTier(opts) {
    opts = opts || {};
    var search = opts.search != null ? opts.search
      : (global.location && global.location.search) || '';
    var ua = opts.ua != null ? opts.ua
      : (global.navigator && global.navigator.userAgent) || '';
    var gpu = opts.gpuString != null ? opts.gpuString : '';
    var vendor = '';
    if (!gpu) {
      try {
        var gl = null;
        if (opts.renderer && opts.renderer.getContext) {
          gl = opts.renderer.getContext();
        } else if (global.document) {
          var c = global.document.createElement('canvas');
          gl = c.getContext('webgl2') || c.getContext('webgl');
        }
        if (gl) {
          var ext = gl.getExtension('WEBGL_debug_renderer_info');
          if (ext) {
            gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '';
            vendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || '';
          } else {
            gpu = gl.getParameter(gl.RENDERER) || '';
            vendor = gl.getParameter(gl.VENDOR) || '';
          }
        }
      } catch (e) { /* 컨텍스트 생성 불가 → UA 기반으로 폴백 */ }
    }
    var gpuAll = (gpu + ' ' + vendor).toLowerCase();
    var software = /swiftshader|llvmpipe|softpipe|software|basic render|swangle/.test(gpuAll);
    var isMobile = opts.mobile != null ? !!opts.mobile
      : (/android|iphone|ipad|ipod|mobile/i.test(ua) ||
         (/macintosh/i.test(ua) && global.navigator && global.navigator.maxTouchPoints > 1));

    var requested = null;
    var m = /[?&]q=(ultra|high|balanced|lite)(?:&|$)/.exec(search || '');
    if (m) requested = m[1];

    var tier;
    if (requested) tier = requested;
    else if (software) tier = 'lite';
    else if (isMobile) tier = 'balanced';
    else tier = 'high';

    var out = {};
    var src = TIERS[tier];
    for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
    out.requested = requested;
    out.explicit = !!requested;
    out.gpu = gpu || 'unknown';
    out.vendor = vendor || 'unknown';
    out.mobile = isMobile;
    out.software = software;
    return out;
  }

  /* ==========================================================================
   * 1. 공용 풀스크린 패스 셰이더
   * ========================================================================== */
  var FS_VERT = [
    'varying vec2 vUv;',
    'void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
  ].join('\n');

  /* --- Selective HDR Bloom: 밝은 영역 추출 (threshold 기본 1.15) --- */
  var BRIGHT_FRAG = [
    'uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold; uniform float knee;',
    'varying vec2 vUv;',
    'void main(){',
    '  vec3 c = texture2D(tSrc, vUv + texel * vec2(-1.0, -1.0)).rgb;',
    '  c += texture2D(tSrc, vUv + texel * vec2( 1.0, -1.0)).rgb;',
    '  c += texture2D(tSrc, vUv + texel * vec2(-1.0,  1.0)).rgb;',
    '  c += texture2D(tSrc, vUv + texel * vec2( 1.0,  1.0)).rgb;',
    '  c *= 0.25;',
    '  float l = max(c.r, max(c.g, c.b));',
    '  float w = smoothstep(threshold, threshold + knee, l);',
    '  gl_FragColor = vec4(min(c, vec3(8.0)) * w, 1.0);',
    '}'
  ].join('\n');

  /* --- 분리형 9탭 가우시안 블러 --- */
  var BLUR_FRAG = [
    'uniform sampler2D tSrc; uniform vec2 dir;',
    'varying vec2 vUv;',
    'void main(){',
    '  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270270;',
    '  c += (texture2D(tSrc, vUv + dir * 1.3846153846).rgb + texture2D(tSrc, vUv - dir * 1.3846153846).rgb) * 0.3162162162;',
    '  c += (texture2D(tSrc, vUv + dir * 3.2307692308).rgb + texture2D(tSrc, vUv - dir * 3.2307692308).rgb) * 0.0702702703;',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  /* --- 합성: Bloom 합산 → 비네트 → 노출 → AgX/ACES → 컬러 그레이딩 → sRGB --- */
  var COMP_FRAG = [
    'uniform sampler2D tScene; uniform sampler2D tBloom;',
    'uniform float exposure; uniform float bloomStrength;',
    'uniform float uTone;',            // 1.0 = AgX, 0.0 = ACES
    'uniform float uLookContrast; uniform float uLookSlope; uniform float uLookSat;',
    'uniform float uGradeOn; uniform float uSat; uniform float uSplit;',
    'uniform vec3 uShadowCool; uniform vec3 uHighlightWarm;',
    'uniform float uVignette; uniform float uTime;',
    'varying vec2 vUv;',

    // ACES (three.js RRTAndODTFit 방식과 동일한 Narkowicz 근사)
    'vec3 gfxAces(vec3 x){',
    '  const float a = 2.51; const float b = 0.03; const float c = 2.43; const float d = 0.59; const float e = 0.14;',
    '  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);',
    '}',

    // AgX (three.js r160 AgXToneMapping = Filament/Blender AgX 기반) — 입력은 방금 노출을 곱한 Linear-sRGB
    'vec3 gfxAgxContrast(vec3 x){',
    '  vec3 x2 = x * x; vec3 x4 = x2 * x2;',
    '  return + 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;',
    '}',
    'vec3 gfxAgx(vec3 color){',
    '  const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(',
    '    vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));',
    '  const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(',
    '    vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));',
    '  const mat3 AgXInsetMatrix = mat3(',
    '    vec3(0.856627153315983, 0.137318972929847, 0.11189821299995),',
    '    vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903),',
    '    vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));',
    '  const mat3 AgXOutsetMatrix = mat3(',
    '    vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826),',
    '    vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294),',
    '    vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));',
    '  const float AgxMinEv = -12.47393;',
    '  const float AgxMaxEv = 4.026069;',
    '  color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;',
    '  color = AgXInsetMatrix * color;',
    '  color = max(color, vec3(1e-10));',
    '  color = log2(color);',
    '  color = (color - AgxMinEv) / (AgxMaxEv - AgxMinEv);',
    '  color = clamp(color, 0.0, 1.0);',
    '  color = gfxAgxContrast(color);',
    '  color = AgXOutsetMatrix * color;',
    '  color = pow(max(vec3(0.0), color), vec3(2.2));',
    '  color = LINEAR_REC2020_TO_LINEAR_SRGB * color;',
    '  return clamp(color, 0.0, 1.0);',
    '}',

    'vec3 gfxToSRGB(vec3 c){',
    '  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));',
    '}',

    'void main(){',
    '  vec3 s = texture2D(tScene, vUv).rgb;',
    '  vec3 b = texture2D(tBloom, vUv).rgb;',
    '  vec3 c = s + b * bloomStrength;',
    '  if (uVignette > 0.0) {',
    '    vec2 q = vUv - 0.5;',
    '    float vig = smoothstep(0.94, 0.25, length(q * vec2(1.12, 1.0)));',
    '    c *= mix(1.0 - uVignette, 1.0, vig);',
    '  }',
    '  c *= exposure;',
    '  c = (uTone > 0.5) ? gfxAgx(c) : gfxAces(c);',
    // AgX look: 기본 AgX는 채도·대비가 낮게 떨어지므로 대비(감마) + 채도 + 슬로프 보정 (ACES에서는 1.0으로 무효)
    '  c = pow(max(c, vec3(0.0)), vec3(uLookContrast)) * uLookSlope;',
    '  float lookL = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '  c = max(mix(vec3(lookL), c, uLookSat), vec3(0.0));',
    '  if (uGradeOn > 0.5) {',
    //  쉐도우 쿨블루(#1a2640 계열) × 하이라이트 웜골드(#ffd28a 계열) 분리 톤 + 채도 미세 제어 (곱연산 → 순수 검정은 유지)
    '    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    //  쉐도우 가중치: 진짜 어두운 영역(l<0.18)에만 쿨 블루, 중간밝기 반사(바닥 웜 반사 등)는 보존
    '    float shW = pow(clamp(1.0 - l / 0.18, 0.0, 1.0), 1.6) * uSplit;',
    '    float hiW = pow(clamp((l - 0.12) / 0.88, 0.0, 1.0), 1.8) * uSplit;',
    '    c *= mix(vec3(1.0), uShadowCool, shW);',
    '    c *= mix(vec3(1.0), uHighlightWarm, hiW);',
    '    l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '    c = max(mix(vec3(l), c, uSat), vec3(0.0));',
    '  }',
    '  c = gfxToSRGB(clamp(c, 0.0, 1.0));',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  /* --- 최종 패스: AMD FSR 1.0 RCAS(5탭) + IGN Dither ---
   * RCAS 수식은 GPUOpen FidelityFX-FSR ffx_fsr1.h 의 FsrRcasF 를 GLSL로 옮긴 것.
   *  hitMin = min(mn4, e) / (4*mx4),  hitMax = (1 - max(mx4, e)) / (4*mn4 - 4)
   *  lobe   = clamp(max(-hitMin, hitMax) RGB max, -FSR_RCAS_LIMIT, 0) * exp2(-sharpness)
   *  out    = (lobe*(b+d+f+h) + e) / (4*lobe + 1)
   * noise detection(nz)는 선택적으로 lobe에 곱해 그레인 과증폭을 줄인다. */
  var FINAL_FRAG = [
    'uniform sampler2D tLDR; uniform vec2 texel;',
    'uniform float uSharpness; uniform float uRcasOn; uniform float uDitherOn; uniform float uDenoise;',
    'varying vec2 vUv;',
    '#define FSR_RCAS_LIMIT (0.25 - (1.0/16.0))',
    'vec3 gfxLoad(vec2 uv){ return texture2D(tLDR, clamp(uv, vec2(0.0), vec2(1.0))).rgb; }',
    // Interleaved Gradient Noise (Jimenez 2014) — 정적(공간) 디더 → 밴딩 0, 프레임 떨림 0
    'float gfxIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }',
    'void main(){',
    '  vec3 col;',
    '  if (uRcasOn > 0.5) {',
    '    vec2 uv = vUv;',
    '    vec3 b = gfxLoad(uv + vec2( 0.0, -1.0) * texel);',
    '    vec3 d = gfxLoad(uv + vec2(-1.0,  0.0) * texel);',
    '    vec3 e = gfxLoad(uv);',
    '    vec3 f = gfxLoad(uv + vec2( 1.0,  0.0) * texel);',
    '    vec3 h = gfxLoad(uv + vec2( 0.0,  1.0) * texel);',
    '    float con = exp2(-uSharpness);',
    // Luma x2 (RCAS 원문과 동일 가중)
    '    float bL = b.b * 0.5 + (b.r * 0.5 + b.g);',
    '    float dL = d.b * 0.5 + (d.r * 0.5 + d.g);',
    '    float eL = e.b * 0.5 + (e.r * 0.5 + e.g);',
    '    float fL = f.b * 0.5 + (f.r * 0.5 + f.g);',
    '    float hL = h.b * 0.5 + (h.r * 0.5 + h.g);',
    // Noise detection: 고주파 그레인 비율 → 0.5~1.0 배율
    '    float nz = 0.25 * bL + 0.25 * dL + 0.25 * fL + 0.25 * hL - eL;',
    '    float nzRange = max(max(max(bL, dL), max(eL, max(fL, hL))) - min(min(bL, dL), min(eL, min(fL, hL))), 1e-5);',
    '    nz = clamp(abs(nz) / nzRange, 0.0, 1.0);',
    '    nz = 1.0 - 0.5 * nz;',
    // ring min/max
    '    vec3 mn4 = min(min(b, d), min(f, h));',
    '    vec3 mx4 = max(max(b, d), max(f, h));',
    '    vec3 hitMin = min(mn4, e) / max(4.0 * mx4, vec3(1e-5));',
    '    vec3 hitMax = (1.0 - max(mx4, e)) / min(4.0 * mn4 - 4.0, vec3(-1e-5));',
    '    vec3 lobeRGB = max(-hitMin, hitMax);',
    '    float lobe = max(-FSR_RCAS_LIMIT, min(max(lobeRGB.r, max(lobeRGB.g, lobeRGB.b)), 0.0)) * con;',
    '    lobe *= mix(1.0, nz, uDenoise);',
    '    vec3 res = (lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0);',
    '    col = clamp(res, 0.0, 1.0);',
    '  } else {',
    '    col = gfxLoad(vUv);',
    '  }',
    '  if (uDitherOn > 0.5) {',
    '    float n = gfxIgn(gl_FragCoord.xy) - 0.5;',
    '    col += vec3(n / 255.0);',
    '  }',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* ==========================================================================
   * 2. 후처리 파이프라인 (HDR → Selective Bloom → AgX/ACES+Grade → RCAS+IGN)
   * ========================================================================== */
  function createPipeline(opts) {
    opts = opts || {};
    var renderer = opts.renderer;
    var scene = opts.scene || null;
    var camera = opts.camera || null;
    if (!renderer) throw new Error('[graphics.core] createPipeline: renderer is required');
    var tier = opts.tier || detectTier({ search: opts.search, renderer: renderer });

    // 파이프라인이 톤매핑·sRGB 인코딩을 직접 수행한다 (three 내장 톤매핑과 이중 적용 금지)
    renderer.toneMapping = T.NoToneMapping;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = T.LinearSRGBColorSpace;

    var extFloat = renderer.extensions.get('EXT_color_buffer_float') || renderer.extensions.get('EXT_color_buffer_half_float');
    var HDR_TYPE = extFloat ? T.HalfFloatType : T.UnsignedByteType;
    var hdr = HDR_TYPE === T.HalfFloatType;

    var state = {
      threshold: opts.threshold != null ? opts.threshold : 1.15,
      knee: opts.knee != null ? opts.knee : 0.45,
      sharpness: opts.sharpness != null ? opts.sharpness : tier.sharpness,
      tone: opts.tone === 'aces' ? 0.0 : 1.0,
      gradeOn: opts.grading === false ? 0.0 : 1.0,
      saturation: (opts.grading && opts.grading.saturation != null) ? opts.grading.saturation : 1.10,
      split: (opts.grading && opts.grading.split != null) ? opts.grading.split : 1.0,
      shadowCool: (opts.grading && opts.grading.shadowCool) || [0.88, 0.96, 1.14],
      highlightWarm: (opts.grading && opts.grading.highlightWarm) || [1.13, 1.02, 0.83],
      lookContrast: (opts.look && opts.look.contrast != null) ? opts.look.contrast : 1.14,
      lookSlope: (opts.look && opts.look.slope != null) ? opts.look.slope : 1.07,
      lookSat: (opts.look && opts.look.saturation != null) ? opts.look.saturation : 1.34,
      vignette: opts.vignette === false ? 0.0 : (opts.vignetteStrength != null ? opts.vignetteStrength : 0.44),
      rcas: opts.rcas === false ? 0.0 : (tier.rcas === false ? 0.0 : 1.0),
      dither: opts.dither === false ? 0.0 : (tier.dither === false ? 0.0 : 1.0),
      denoise: opts.denoise != null ? opts.denoise : 0.35,
      msaa: opts.msaa != null ? opts.msaa : (tier.msaa || 0)
    };
    if (opts.tone === 'aces' && !opts.look) { state.lookContrast = 1.0; state.lookSlope = 1.0; state.lookSat = 1.0; }

    var quadGeo = new T.PlaneGeometry(2, 2);
    var quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var quadScene = new T.Scene();
    var quad = new T.Mesh(quadGeo, null);
    quad.frustumCulled = false;
    quadScene.add(quad);

    function mkMat(frag, uniforms) {
      return new T.ShaderMaterial({
        depthTest: false, depthWrite: false, blending: T.NoBlending,
        vertexShader: FS_VERT, fragmentShader: frag, uniforms: uniforms
      });
    }

    var matBright = mkMat(BRIGHT_FRAG, {
      tSrc: { value: null }, texel: { value: new T.Vector2(1, 1) },
      threshold: { value: state.threshold }, knee: { value: state.knee }
    });
    var matBlur = mkMat(BLUR_FRAG, {
      tSrc: { value: null }, dir: { value: new T.Vector2() }
    });
    var matComp = mkMat(COMP_FRAG, {
      tScene: { value: null }, tBloom: { value: null },
      exposure: { value: 1.0 }, bloomStrength: { value: 0.35 },
      uTone: { value: state.tone }, uGradeOn: { value: state.gradeOn },
      uLookContrast: { value: state.lookContrast }, uLookSlope: { value: state.lookSlope }, uLookSat: { value: state.lookSat },
      uSat: { value: state.saturation }, uSplit: { value: state.split },
      uShadowCool: { value: new T.Vector3().fromArray(state.shadowCool) },
      uHighlightWarm: { value: new T.Vector3().fromArray(state.highlightWarm) },
      uVignette: { value: state.vignette }, uTime: { value: 0 }
    });
    var matFinal = mkMat(FINAL_FRAG, {
      tLDR: { value: null }, texel: { value: new T.Vector2(1, 1) },
      uSharpness: { value: state.sharpness }, uRcasOn: { value: state.rcas },
      uDitherOn: { value: state.dither }, uDenoise: { value: state.denoise }
    });

    var rtScene = null, rtBloomA = null, rtBloomB = null, rtLDR = null;
    var pw = 1, ph = 1;
    var BLUR_STEPS = [1.0, 1.9, 3.2];

    function disposeTargets() {
      if (rtScene) rtScene.dispose();
      if (rtBloomA) rtBloomA.dispose();
      if (rtBloomB) rtBloomB.dispose();
      if (rtLDR) rtLDR.dispose();
      rtScene = rtBloomA = rtBloomB = rtLDR = null;
    }

    function setSize(wCss, hCss, wPix, hPix) {
      disposeTargets();
      pw = Math.max(2, Math.floor(wPix || wCss || 2));
      ph = Math.max(2, Math.floor(hPix || hCss || 2));
      rtScene = new T.WebGLRenderTarget(pw, ph, {
        type: HDR_TYPE, depthBuffer: true, stencilBuffer: false,
        minFilter: T.LinearFilter, magFilter: T.LinearFilter, samples: state.msaa
      });
      var bw = Math.max(2, pw >> 1), bh = Math.max(2, ph >> 1);
      rtBloomA = new T.WebGLRenderTarget(bw, bh, {
        type: HDR_TYPE, depthBuffer: false, stencilBuffer: false,
        minFilter: T.LinearFilter, magFilter: T.LinearFilter
      });
      rtBloomB = new T.WebGLRenderTarget(bw, bh, {
        type: HDR_TYPE, depthBuffer: false, stencilBuffer: false,
        minFilter: T.LinearFilter, magFilter: T.LinearFilter
      });
      // LDR 타깃도 HalfFloat: 합성 결과를 8비트로 미리 양자화하지 않아야 최종 패스의 IGN 디더가
      // 8비트 출력 반올림 경계에서 밴딩을 실제로 제거할 수 있다 (HDR 미지원 기기만 UnsignedByte 폴백)
      rtLDR = new T.WebGLRenderTarget(pw, ph, {
        type: HDR_TYPE, depthBuffer: false, stencilBuffer: false,
        minFilter: T.LinearFilter, magFilter: T.LinearFilter
      });
      matBright.uniforms.texel.value.set(1 / pw, 1 / ph);
      matFinal.uniforms.texel.value.set(1 / pw, 1 / ph);
    }

    function render(params) {
      if (!rtScene || !scene || !camera) return;
      params = params || {};
      var exposure = params.exposure != null ? params.exposure : 1.0;
      var bloomStrength = params.bloom != null ? params.bloom : 0.30;
      var thr = params.threshold != null ? params.threshold : state.threshold;
      var kn = params.knee != null ? params.knee : state.knee;

      // [0] Scene → HDR RenderTarget (MSAA는 티어에 따라 samples 옵션)
      renderer.setRenderTarget(rtScene);
      renderer.clear();
      renderer.render(scene, camera);

      // [1] Selective Bloom: 임계값(≥1.15) 초과 픽셀만 절반 해상도로 추출
      if (state.dither !== undefined) { /* no-op: keeps linter quiet */ }
      if (bloomStrength > 0.0001) {
        quad.material = matBright;
        matBright.uniforms.tSrc.value = rtScene.texture;
        matBright.uniforms.threshold.value = thr;
        matBright.uniforms.knee.value = kn;
        renderer.setRenderTarget(rtBloomA);
        renderer.clear();
        renderer.render(quadScene, quadCam);

        // [2] 분리형 가우시안 블러 3회 (점점 넓게)
        quad.material = matBlur;
        for (var i = 0; i < BLUR_STEPS.length; i++) {
          var s = BLUR_STEPS[i];
          matBlur.uniforms.tSrc.value = rtBloomA.texture;
          matBlur.uniforms.dir.value.set(s / rtBloomA.width, 0);
          renderer.setRenderTarget(rtBloomB);
          renderer.clear();
          renderer.render(quadScene, quadCam);

          matBlur.uniforms.tSrc.value = rtBloomB.texture;
          matBlur.uniforms.dir.value.set(0, s / rtBloomA.height);
          renderer.setRenderTarget(rtBloomA);
          renderer.clear();
          renderer.render(quadScene, quadCam);
        }
      }

      // [3] 합성 + AgX/ACES + 컬러 그레이딩 + sRGB → LDR 타깃
      quad.material = matComp;
      matComp.uniforms.tScene.value = rtScene.texture;
      matComp.uniforms.tBloom.value = rtBloomA.texture;
      matComp.uniforms.bloomStrength.value = bloomStrength;
      matComp.uniforms.exposure.value = exposure;
      matComp.uniforms.uTone.value = state.tone;
      matComp.uniforms.uLookContrast.value = state.lookContrast;
      matComp.uniforms.uLookSlope.value = state.lookSlope;
      matComp.uniforms.uLookSat.value = state.lookSat;
      matComp.uniforms.uGradeOn.value = state.gradeOn;
      matComp.uniforms.uSat.value = state.saturation;
      matComp.uniforms.uSplit.value = state.split;
      matComp.uniforms.uShadowCool.value.fromArray(state.shadowCool);
      matComp.uniforms.uHighlightWarm.value.fromArray(state.highlightWarm);
      matComp.uniforms.uVignette.value = state.vignette;
      matComp.uniforms.uTime.value = params.time || 0;
      renderer.setRenderTarget(rtLDR);
      renderer.clear();
      renderer.render(quadScene, quadCam);

      // [4] 최종 패스: RCAS 적응형 샤프닝 + IGN 디더 → 화면
      quad.material = matFinal;
      matFinal.uniforms.tLDR.value = rtLDR.texture;
      matFinal.uniforms.uSharpness.value = state.sharpness;
      matFinal.uniforms.uRcasOn.value = state.rcas;
      matFinal.uniforms.uDitherOn.value = state.dither;
      matFinal.uniforms.uDenoise.value = state.denoise;
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(quadScene, quadCam);
    }

    var pipeline = {
      tier: tier,
      setSize: setSize,
      render: render,
      set: function (k, v) { if (k in state) state[k] = v; },
      get: function (k) { return state[k]; },
      info: function () {
        return {
          hdr: hdr, w: pw, h: ph, samples: state.msaa,
          bloomThreshold: state.threshold, bloomKnee: state.knee, bloomSteps: BLUR_STEPS.length,
          tone: state.tone > 0.5 ? 'agx' : 'aces',
          look: { contrast: state.lookContrast, slope: state.lookSlope, saturation: state.lookSat },
          grading: state.gradeOn > 0.5 ? { saturation: state.saturation, split: state.split, shadowCool: state.shadowCool.slice(), highlightWarm: state.highlightWarm.slice() } : null,
          rcas: state.rcas > 0.5, rcasSharpness: state.sharpness, rcasDenoise: state.denoise,
          ignDither: state.dither > 0.5, vignette: state.vignette,
          targets: { scene: 'HalfFloat/HDR', bloomHalfRes: rtBloomA ? [rtBloomA.width, rtBloomA.height] : null, ldr: rtLDR ? [rtLDR.width, rtLDR.height] : null }
        };
      },
      dispose: function () { disposeTargets(); quadGeo.dispose(); matBright.dispose(); matBlur.dispose(); matComp.dispose(); matFinal.dispose(); }
    };
    if (opts.autoSize !== false && opts.width && opts.height) {
      setSize(opts.width, opts.height, Math.floor(opts.width * (opts.pixelRatio || 1)), Math.floor(opts.height * (opts.pixelRatio || 1)));
    }
    return pipeline;
  }

  /* ==========================================================================
   * 3. Tight Player-Following Shadow (24~32m 박스 + texel snapping)
   * ========================================================================== */
  function createTightShadow(opts) {
    opts = opts || {};
    var tier = opts.tier || null;
    var size = opts.size != null ? opts.size : (tier && tier.shadowBox) || 28;
    var mapSize = opts.mapSize != null ? Math.round(opts.mapSize) : (tier && tier.shadowSize) || 2048;
    var created = false;
    var light = opts.light || null;
    if (!light) {
      light = new T.DirectionalLight(
        opts.color != null ? opts.color : 0xfff1dc,
        opts.intensity != null ? opts.intensity : 1.2
      );
      created = true;
    }
    light.castShadow = true;
    var sh = light.shadow;
    sh.mapSize.set(mapSize, mapSize);
    var cam = sh.camera;
    function applyBox() {
      var half = size * 0.5;
      cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
      cam.near = opts.near != null ? opts.near : 0.5;
      cam.far = opts.far != null ? opts.far : 80;
      cam.updateProjectionMatrix();
    }
    applyBox();
    sh.bias = opts.bias != null ? opts.bias : -0.0006;
    sh.normalBias = opts.normalBias != null ? opts.normalBias : 0.032;
    if ('radius' in sh) sh.radius = opts.softness != null ? opts.softness : (tier && tier.softness) || 2.0;
    var dist = opts.distance != null ? opts.distance : 30;
    var texel = size / mapSize;
    var target = light.target;
    var dir = new T.Vector3(0.55, 1.0, 0.55).normalize();
    var desired = new T.Vector3();
    var snapped = new T.Vector3();
    var _x = new T.Vector3(), _y = new T.Vector3(), _z = new T.Vector3();
    var WORLD_UP = new T.Vector3(0, 1, 0);
    var updates = 0;

    if (opts.scene) {
      if (created || !light.parent) opts.scene.add(light);
      if (!target.parent) opts.scene.add(target);
    }

    /**
     * 추적할 월드 좌표(pos)로 그림자 프러스텀을 이동.
     * 라이트 방향(dir: target→light)을 축으로 하는 평면에서 pos를 texel 격자에
     * 스냅하므로, 플레이어가 움직여도 그림자 텍셀이 1텍셀씩만 움직여 떨림(shimmer)이 없다.
     */
    function update(pos, o) {
      o = o || {};
      if (o.dir) {
        if (o.dir.isVector3) dir.copy(o.dir);
        else dir.set(o.dir[0], o.dir[1], o.dir[2]);
        if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
        dir.normalize();
      }
      if (pos) {
        if (pos.isVector3) desired.copy(pos);
        else desired.set(pos[0], pos[1], pos[2]);
      }
      // 라이트 카메라 기저: z = 광원 방향(target→light), x = up × z, y = z × x
      _z.copy(dir);
      _x.crossVectors(WORLD_UP, _z);
      if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0); // 수직 하향광 폴백
      _x.normalize();
      _y.crossVectors(_z, _x).normalize();

      var u = desired.dot(_x);
      var v = desired.dot(_y);
      var w = desired.dot(_z);
      var su = Math.floor(u / texel) * texel;
      var sv = Math.floor(v / texel) * texel;
      snapped.set(0, 0, 0)
        .addScaledVector(_x, su)
        .addScaledVector(_y, sv)
        .addScaledVector(_z, w);

      target.position.copy(snapped);
      light.position.copy(snapped).addScaledVector(_z, dist);
      target.updateMatrixWorld();
      light.updateMatrixWorld();
      updates++;
      return snapped;
    }

    return {
      light: light,
      target: target,
      created: created,
      size: size,
      mapSize: mapSize,
      texelSize: texel,
      update: update,
      setDirection: function (d) { return update(null, { dir: d }); },
      setBox: function (newSize, newMapSize) {
        if (newSize) size = newSize;
        if (newMapSize) { mapSize = Math.round(newMapSize); sh.mapSize.set(mapSize, mapSize); }
        texel = size / mapSize;
        applyBox();
      },
      getDir: function () { return dir.clone(); },
      info: function () {
        return {
          boxSize: size, mapSize: mapSize, texelSize: texel,
          snapping: true, updates: updates,
          bounds: { left: cam.left, right: cam.right, top: cam.top, bottom: cam.bottom, near: cam.near, far: cam.far },
          target: target.position.toArray(), lightPos: light.position.toArray(),
          dir: dir.toArray(), softness: sh.radius
        };
      }
    };
  }

  /* ==========================================================================
   * 4. Contact Shadow Decal (곱연산 radial 접지 원반)
   * ========================================================================== */
  var CONTACT_VERT = [
    'varying vec2 vUv;',
    'void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
  ].join('\n');

  var CONTACT_FRAG = [
    'uniform vec3 uTint; uniform float uOpacity; uniform float uInner;',
    'varying vec2 vUv;',
    'void main(){',
    '  vec2 p = vUv * 2.0 - 1.0;',
    '  float r = length(p);',
    '  float a = 1.0 - smoothstep(uInner, 1.0, r);',   // 중심 1 → 가장자리 0 (부드러운 radial)
    '  a = a * a * (3.0 - 2.0 * a);',
    '  float k = clamp(a * uOpacity, 0.0, 1.0);',
    '  vec3 shade = mix(vec3(1.0), uTint, k);',        // 곱연산: dst *= shade
    '  gl_FragColor = vec4(shade, 1.0);',
    '}'
  ].join('\n');

  function createContactShadow(opts) {
    opts = opts || {};
    var sizeW = opts.size != null ? opts.size : 2.0;
    var sizeH = opts.height != null ? opts.height : (opts.ratio != null ? sizeW * opts.ratio : sizeW);
    var baseOpacity = opts.opacity != null ? opts.opacity : 0.65;
    var softness = opts.softness != null ? opts.softness : 0.35; // 0..1, 클수록 안쪽이 진하고 가장자리 페이드
    var tint = opts.tint || [0.030, 0.026, 0.022];               // 접지 그림자 색(웜-뉴트럴 흑)
    var mat = new T.ShaderMaterial({
      uniforms: {
        uTint: { value: new T.Vector3(tint[0], tint[1], tint[2]) },
        uOpacity: { value: baseOpacity },
        uInner: { value: clamp(1.0 - softness, 0.0, 0.95) }
      },
      vertexShader: CONTACT_VERT,
      fragmentShader: CONTACT_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      blending: T.CustomBlending,
      blendEquation: T.AddEquation,
      blendSrc: T.ZeroFactor,
      blendDst: T.SrcColorFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor
    });
    var geo = new T.PlaneGeometry(1, 1);
    var mesh = new T.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(sizeW, sizeH, 1);
    mesh.position.y = opts.y != null ? opts.y : 0.015;
    mesh.renderOrder = opts.renderOrder != null ? opts.renderOrder : 1;
    mesh.frustumCulled = false;
    mesh.userData.contactShadow = { baseOpacity: baseOpacity, sizeW: sizeW, sizeH: sizeH };
    mesh.setGround = function (x, y, z) { this.position.set(x, y != null ? y : 0.015, z); return this; };
    mesh.setOpacity = function (v) { mat.uniforms.uOpacity.value = v; return this; };
    mesh.setSize = function (w, h) { mesh.scale.set(w, h != null ? h : w, 1); return this; };
    mesh.setTint = function (r, g, b) { mat.uniforms.uTint.value.set(r, g, b); return this; };
    mesh.dispose = function () { geo.dispose(); mat.dispose(); };
    return mesh;
  }

  /* ==========================================================================
   * 5. Puddle Clearcoat / Gloss Helper (World-XZ FBM 노이즈 마스크)
   * ========================================================================== */
  var PUDDLE_NOISE_GLSL = [
    'uniform float uPuddleScale; uniform float uPuddleThreshold; uniform float uPuddleFeather;',
    'uniform float uPuddleWetness; uniform float uPuddleRoughness; uniform float uPuddleCCRough; uniform float uPuddleSeed;',
    'float gfxPHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float gfxPNoise(vec2 p){',
    '  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  float a = gfxPHash(i); float b = gfxPHash(i + vec2(1.0, 0.0));',
    '  float c = gfxPHash(i + vec2(0.0, 1.0)); float d = gfxPHash(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    'float gfxPFbm(vec2 p){',
    '  float v = 0.0; float a = 0.5;',
    '  for (int i = 0; i < 3; i++) { v += a * gfxPNoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; }',
    '  return v;',
    '}',
    'float gfxPuddleMask(vec2 p){',
    '  float n = gfxPFbm(p);',
    '  return smoothstep(uPuddleThreshold, uPuddleThreshold + uPuddleFeather, n);',
    '}'
  ].join('\n');

  function applyPuddleClearcoat(material, opts) {
    opts = opts || {};
    if (!material) return null;
    var mat = material;
    var upgraded = false;
    if (!mat.isMeshPhysicalMaterial) {
      if (!mat.isMeshStandardMaterial) {
        if (global.console) console.warn('[graphics.core] applyPuddleClearcoat: MeshStandard/Physical material only');
        return null;
      }
      // clearcoat는 MeshPhysicalMaterial 전용 → 표준 재질은 물리 재질로 복제 승격
      // (r159의 MeshPhysicalMaterial.copy는 standard 재질의 anisotropyVector 등 물리 전용 필드를 요구하므로
      //  MeshStandardMaterial.prototype.copy로 표준 속성만 안전하게 복사한다)
      var phys = new T.MeshPhysicalMaterial();
      T.MeshStandardMaterial.prototype.copy.call(phys, mat);
      phys.clearcoat = opts.clearcoat != null ? opts.clearcoat : 0.9;
      phys.clearcoatRoughness = opts.clearcoatRoughness != null ? opts.clearcoatRoughness : 0.05;
      mat = phys;
      upgraded = true;
    }
    var ccBase = opts.clearcoat != null ? opts.clearcoat : (mat.clearcoat > 0 ? mat.clearcoat : 0.9);
    if (mat.clearcoat <= 0) {
      mat.clearcoat = ccBase;
      mat.needsUpdate = true;
    }
    var uniforms = {
      uPuddleScale: { value: opts.scale != null ? opts.scale : 0.18 },
      uPuddleThreshold: { value: opts.threshold != null ? opts.threshold : 0.52 },
      uPuddleFeather: { value: opts.feather != null ? opts.feather : 0.14 },
      uPuddleWetness: { value: opts.wetness != null ? opts.wetness : 0.9 },
      uPuddleRoughness: { value: opts.roughnessWet != null ? opts.roughnessWet : 0.06 },
      uPuddleCCRough: { value: opts.clearcoatRoughnessWet != null ? opts.clearcoatRoughnessWet : 0.04 },
      uPuddleSeed: { value: opts.seed != null ? opts.seed : 0.0 }
    };
    var prevCompile = mat.onBeforeCompile;
    var diag = { fragPatched: false, clearcoatPatched: false };
    var lightsChunk = T.ShaderChunk && T.ShaderChunk.lights_physical_fragment
      ? T.ShaderChunk.lights_physical_fragment : null;
    mat.onBeforeCompile = function (shader, renderer) {
      if (prevCompile && prevCompile !== T.Material.prototype.onBeforeCompile) {
        prevCompile.call(this, shader, renderer);
      }
      for (var k in uniforms) if (Object.prototype.hasOwnProperty.call(uniforms, k)) shader.uniforms[k] = uniforms[k];
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGfxWorldPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n\tvGfxWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGfxWorldPos;\n' + PUDDLE_NOISE_GLSL)
        .replace('#include <roughnessmap_fragment>', [
          '#include <roughnessmap_fragment>',
          'float gfxPuddle = clamp(gfxPuddleMask(vGfxWorldPos.xz * uPuddleScale + vec2(uPuddleSeed, uPuddleSeed * 1.7)) * uPuddleWetness, 0.0, 1.0);',
          'roughnessFactor = mix(roughnessFactor, uPuddleRoughness, gfxPuddle);'
        ].join('\n'));
      if (lightsChunk) {
        var patched = lightsChunk
          .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * gfxPuddle;')
          .replace('material.clearcoatRoughness = clearcoatRoughness;', 'material.clearcoatRoughness = mix(clearcoatRoughness, uPuddleCCRough, gfxPuddle);');
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', patched);
      } else {
        // ShaderChunk 미노출 빌드 폴백: clearcoat 없이 roughness만이라도 적용되도록 clearcoat 유지
        if (global.console) console.warn('[graphics.core] ShaderChunk.lights_physical_fragment not found — clearcoat mask skipped');
      }
      diag.fragPatched = shader.fragmentShader.indexOf('gfxPuddleMask') >= 0 && shader.fragmentShader.indexOf('vGfxWorldPos') >= 0;
      diag.clearcoatPatched = shader.fragmentShader.indexOf('material.clearcoat = clearcoat * gfxPuddle') >= 0;
    };
    mat.needsUpdate = true;
    return {
      material: mat,
      upgraded: upgraded,
      uniforms: uniforms,
      setWetness: function (v) { uniforms.uPuddleWetness.value = clamp(v, 0, 1); },
      setEnabled: function (on) { uniforms.uPuddleWetness.value = on ? (opts.wetness != null ? opts.wetness : 0.9) : 0; },
      info: function () {
        return {
          upgraded: upgraded, clearcoatBase: ccBase, mask: 'worldXZ-FBM(3 oct)',
          scale: uniforms.uPuddleScale.value, threshold: uniforms.uPuddleThreshold.value,
          wetness: uniforms.uPuddleWetness.value, roughnessWet: uniforms.uPuddleRoughness.value,
          clearcoatRoughnessWet: uniforms.uPuddleCCRough.value,
          shaderPatched: diag.fragPatched, clearcoatPatched: diag.clearcoatPatched
        };
      }
    };
  }

  /* ==========================================================================
   * 6. Rim Light / Fresnel Hook
   * ========================================================================== */
  function applyRimLight(target, color, strength, opts) {
    opts = opts || {};
    if (!target) return null;
    var state = {
      color: new T.Color(color != null ? color : 0xffffff),
      strength: strength != null ? strength : 0.5,
      power: opts.power != null ? opts.power : 3.0
    };
    var uniformSets = [];
    var materials = [];
    var patchedShaderCount = 0;

    function patchMaterial(mat) {
      if (!mat || !mat.isMeshStandardMaterial) return; // Standard / Physical 모두 지원
      if (mat.userData && mat.userData.__gfxRim) {
        var exist = mat.userData.__gfxRim;
        if (materials.indexOf(mat) === -1) materials.push(mat);
        if (exist.uniforms && uniformSets.indexOf(exist.uniforms) === -1) uniformSets.push(exist.uniforms);
        return;
      }
      var entry = { uniforms: null, pushed: false, fragPatched: false }; materials.push(mat);
      var prevCompile = mat.onBeforeCompile;
      mat.onBeforeCompile = function (shader, renderer) {
        if (prevCompile && prevCompile !== T.Material.prototype.onBeforeCompile) {
          prevCompile.call(this, shader, renderer);
        }
        shader.uniforms.uGfxRimColor = { value: state.color };
        shader.uniforms.uGfxRimStrength = { value: state.strength };
        shader.uniforms.uGfxRimPower = { value: state.power };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uGfxRimColor;\nuniform float uGfxRimStrength;\nuniform float uGfxRimPower;')
          .replace('#include <opaque_fragment>', [
            // 프레넬 림: pow(1 - max(dot(N, V), 0), 3.0) → 역광 실루엣 분리
            // (outgoingLight는 이 지점 바로 전에 확정되므로 totalEmissiveRadiance 반영 대신 outgoingLight에 직접 가산)
            'float gfxRimFres = pow(clamp(1.0 - dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), uGfxRimPower);',
            'outgoingLight += uGfxRimColor * (uGfxRimStrength * gfxRimFres);',
            '#include <opaque_fragment>'
          ].join('\n'));
        entry.uniforms = shader.uniforms;
        entry.fragPatched = shader.fragmentShader.indexOf('gfxRimFres') >= 0 && shader.fragmentShader.indexOf('outgoingLight += uGfxRimColor') >= 0;
        if (uniformSets.indexOf(shader.uniforms) === -1) uniformSets.push(shader.uniforms);
        patchedShaderCount++;
      };
      mat.userData = mat.userData || {};
      mat.userData.__gfxRim = entry;
      mat.needsUpdate = true;
    }

    function collect(obj) {
      if (!obj) return;
      if (obj.isMaterial) { patchMaterial(obj); return; }
      if (obj.isMesh) {
        var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (var i = 0; i < mats.length; i++) patchMaterial(mats[i]);
      }
      if (obj.children && obj.children.length) {
        for (var j = 0; j < obj.children.length; j++) collect(obj.children[j]);
      }
    }
    collect(target);

    function syncColor() { // (uniformSets는 onBeforeCompile 이후에도 채워지므로 세터마다 전체 반영)
      for (var i = 0; i < uniformSets.length; i++) {
        if (!uniformSets[i]) continue;
        var u = uniformSets[i].uGfxRimColor;
        if (u) u.value.copy(state.color);
      }
    }
    function syncStrength() {
      for (var i = 0; i < uniformSets.length; i++) {
        if (!uniformSets[i]) continue;
        var u = uniformSets[i].uGfxRimStrength;
        if (u) u.value = state.strength;
      }
    }
    function syncPower() {
      for (var i = 0; i < uniformSets.length; i++) {
        if (!uniformSets[i]) continue;
        var u = uniformSets[i].uGfxRimPower;
        if (u) u.value = state.power;
      }
    }
    // 최초 반영(이미 컴파일된 재질에 재적용한 경우 포함)
    syncColor(); syncStrength(); syncPower();
    function fragPatchedCount() {
      var c = 0;
      for (var i = 0; i < materials.length; i++) {
        var e = materials[i].userData && materials[i].userData.__gfxRim;
        if (e && e.fragPatched) c++;
      }
      return c;
    }
    return {
      materials: materials,
      setColor: function (c) { state.color.set(c); syncColor(); return this; },
      setStrength: function (v) { state.strength = v; syncStrength(); return this; },
      setPower: function (p) { state.power = p; syncPower(); return this; },
      info: function () {
        return {
          color: '#' + state.color.getHexString(), strength: state.strength, power: state.power,
          materials: materials.length, compiledShaders: patchedShaderCount, fragPatched: fragPatchedCount(),
          formula: 'pow(1.0 - max(dot(N,V),0.0), power)'
        };
      }
    };
  }

  /* ==========================================================================
   * 7. Anisotropy Max 일괄 적용
   * ========================================================================== */
  var TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap',
    'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap', 'bumpMap', 'specularMap', 'displacementMap'];

  function applyMaxAnisotropy(scene, renderer) {
    var maxAniso = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 1;
    var seen = [];
    var count = 0;
    function touch(obj) {
      if (!obj || !obj.isMesh) return;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i];
        if (!m) continue;
        for (var s = 0; s < TEX_SLOTS.length; s++) {
          var tex = m[TEX_SLOTS[s]];
          if (tex && tex.isTexture && seen.indexOf(tex) === -1) {
            seen.push(tex);
            if (tex.anisotropy !== maxAniso) {
              tex.anisotropy = maxAniso;
              tex.needsUpdate = true;
            }
            count++;
          }
        }
      }
    }
    if (scene && scene.traverse) scene.traverse(touch);
    return { maxAnisotropy: maxAniso, textures: count };
  }

  /* ==========================================================================
   * 8. 통합 파사드
   * ========================================================================== */
  function create(opts) {
    opts = opts || {};
    var renderer = opts.renderer || null;
    var tierInfo = detectTier({ search: opts.search, renderer: renderer, ua: opts.ua, gpuString: opts.gpuString, mobile: opts.mobile });
    var stats = { contactShadows: 0, rimLights: 0, tightShadows: 0, anisotropy: null, puddle: null, pipeline: null };

    var api = {
      version: VERSION,
      tier: tierInfo,
      renderer: renderer,
      scene: opts.scene || null,
      camera: opts.camera || null,

      createPipeline: function (p) {
        p = p || {};
        if (!p.scene) p.scene = api.scene;
        if (!p.camera) p.camera = api.camera;
        if (!p.renderer) p.renderer = renderer;
        if (!p.tier) p.tier = tierInfo;
        var pipe = createPipeline(p);
        stats.pipeline = pipe;
        return pipe;
      },
      createTightShadow: function (p) {
        p = p || {};
        if (!p.tier) p.tier = tierInfo;
        var ctrl = createTightShadow(p);
        stats.tightShadows++;
        return ctrl;
      },
      createContactShadow: function (p) {
        var mesh = createContactShadow(p);
        stats.contactShadows++;
        return mesh;
      },
      applyPuddleClearcoat: function (material, p) {
        var h = applyPuddleClearcoat(material, p);
        stats.puddle = h;
        return h;
      },
      applyRimLight: function (target, color, strength, p) {
        var h = applyRimLight(target, color, strength, p);
        stats.rimLights++;
        return h;
      },
      applyMaxAnisotropy: function (scene, r) {
        stats.anisotropy = applyMaxAnisotropy(scene || api.scene, r || renderer);
        return stats.anisotropy;
      },
      info: function () {
        return {
          version: VERSION,
          tier: tierInfo.tier,
          tierInfo: {
            requested: tierInfo.requested, explicit: tierInfo.explicit, gpu: tierInfo.gpu,
            mobile: tierInfo.mobile, software: tierInfo.software,
            dprMax: tierInfo.dprMax, shadowSize: tierInfo.shadowSize, shadowBox: tierInfo.shadowBox,
            msaa: tierInfo.msaa, sharpness: tierInfo.sharpness
          },
          features: {
            tightShadow: stats.tightShadows > 0,
            contactShadow: stats.contactShadows > 0,
            puddleClearcoat: !!stats.puddle,
            selectiveBloom: !!stats.pipeline,
            agxGrade: !!stats.pipeline,
            rcasDither: !!stats.pipeline,
            rimLight: stats.rimLights > 0,
            anisotropyMax: !!stats.anisotropy
          },
          counts: { contactShadows: stats.contactShadows, rimLights: stats.rimLights, tightShadows: stats.tightShadows },
          pipeline: stats.pipeline ? stats.pipeline.info() : null,
          anisotropy: stats.anisotropy,
          puddle: stats.puddle ? stats.puddle.info() : null
        };
      }
    };
    api.pipeline = (opts.pipeline === false) ? null : api.createPipeline(opts.pipeline || {});
    return api;
  }

  /* ---- 전역 노출 ---- */
  global.GraphicsCore = {
    VERSION: VERSION,
    TIERS: TIERS,
    detectTier: detectTier,
    create: create,
    createPipeline: createPipeline,
    createTightShadow: createTightShadow,
    createContactShadow: createContactShadow,
    applyPuddleClearcoat: applyPuddleClearcoat,
    applyRimLight: applyRimLight,
    applyMaxAnisotropy: applyMaxAnisotropy
  };
})(typeof window !== 'undefined' ? window : this);
