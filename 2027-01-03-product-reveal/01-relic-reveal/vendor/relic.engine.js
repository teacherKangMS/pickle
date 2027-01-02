/* ============================================================================
 * 01-relic-reveal · engine
 * three.js r159 (로컬 벤더) · 런타임 외부 요청 0
 * 구성: 장면/바닥 반사/유물 4종/키·림 조명/입자 VFX/ACES+Bloom 후처리/스크롤 카메라/자유 관찰 궤도
 * ========================================================================== */
(function () {
  'use strict';

  const CFG = window.RELIC_CONFIG;
  const MAX_P = CFG.sections - 1; // 5
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
  const easeOut = (t) => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
  const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
  const pad2 = (n) => (n < 10 ? '0' + n : '' + n);

  const canvas = document.getElementById('gl');
  const el = {
    loader: document.getElementById('loader'),
    loaderBar: document.getElementById('loaderBar'),
    loaderPct: document.getElementById('loaderPct'),
    cur: document.getElementById('cur'),
    bar: document.getElementById('bar'),
    dots: Array.prototype.slice.call(document.querySelectorAll('.dot')),
    sections: Array.prototype.slice.call(document.querySelectorAll('.chapter')),
    caption: document.getElementById('caption'),
    captionText: document.getElementById('captionText'),
    freeHint: document.getElementById('freeHint')
  };

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch (err) {
    document.body.classList.add('no-webgl');
    window.__relic = { ready: false, error: String(err) };
    return;
  }

  /* ------------------------------------------------------------------ 상태 */
  let W = window.innerWidth, H = window.innerHeight, IS_MOBILE = W <= 760;
  let Hseg = H;
  let t = 0, paused = false, frozen = false, frames = 0, frameMs = 0;
  let ready = false, readyAt = 0, intro = 0;
  let p = 0, targetP = 0, lastIdx = -1;
  let last = performance.now();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, W / H, 0.08, 600);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  /* ---------------------------------------------- AAA 그래픽 코어 v1.0 연결
   * 기본: graphics.core.js 장착(After) · ?gfx=0 이면 기존 파이프라인 그대로(Before)
   * ?q=ultra|high|balanced|lite 로 티어 강제 가능(자동: PC high · 모바일 balanced · SwiftShader lite) */
  const GFX_QUERY = window.location.search || '';
  const GFX = (window.GraphicsCore && !/[?&]gfx=0(?:&|$)/.test(GFX_QUERY))
    ? window.GraphicsCore.create({ renderer: renderer, scene: scene, camera: cam, search: GFX_QUERY, pipeline: false })
    : null;
  let gfxPipeline = null;          // 후처리(Selective Bloom + AgX + Grade + RCAS + IGN) — 아래에서 생성
  let tightShadow = null;          // Tight Player-Following Shadow
  const contactShadows = {};       // Contact Shadow Decal
  const rimHandles = {};           // Rim Light / Fresnel 훅
  let puddleHandle = null;         // Puddle Clearcoat
  const RIM_BASE = { chest: 0.22, sword: 0.26, portal: 0.08, dragon: 0.34 };

  /* ------------------------------------------------------- 렌더러 기본 설정 */
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;            // 후처리에서 ACES 수동 적용
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 후처리에서 sRGB 인코딩
  renderer.autoClear = true;

  const PR_OVERRIDE = (function () {
    const m = /[?&]pr=([0-9.]+)/.exec(window.location.search || '');
    const v = m ? parseFloat(m[1]) : 0;
    return (v && isFinite(v)) ? Math.min(2, Math.max(0.5, v)) : 0;
  })();
  function pixelRatio() {
    const d = window.devicePixelRatio || 1;
    const lo = IS_MOBILE ? 1.25 : 1.15;
    let pr = PR_OVERRIDE || Math.min(2, Math.max(lo, d));
    if (GFX && !PR_OVERRIDE) pr = Math.min(pr, GFX.tier.dprMax); // 티어 상한(ultra/high 2 · balanced 1.5 · lite 1.0)
    return pr;
  }
  function qInt(name, dflt) {
    const m = new RegExp('[?&]' + name + '=([0-9]+)').exec(window.location.search || '');
    const v = m ? parseInt(m[1], 10) : 0;
    return v || dflt;
  }
  const SHADOW_SIZE = qInt('sh', IS_MOBILE ? 1024 : 1280);
  const BLUR_STEPS = qInt('bl', 3) <= 2 ? [1.0, 2.4] : [1.0, 1.9, 3.2];

  /* HDR 렌더 타깃 지원 여부 */
  const extFloat = renderer.extensions.get('EXT_color_buffer_float') || renderer.extensions.get('EXT_color_buffer_half_float');
  const HDR_TYPE = extFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  /* -------------------------------------------------------------- 후처리 구성 */
  const Post = (function () {
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadScene = new THREE.Scene();
    const quad = new THREE.Mesh(quadGeo, null);
    quad.frustumCulled = false;
    quadScene.add(quad);

    const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

    const matBright = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0.95 }, knee: { value: 0.55 } },
      vertexShader: VS,
      fragmentShader: [
        'uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold; uniform float knee; varying vec2 vUv;',
        'void main(){',
        '  vec3 c = texture2D(tSrc, vUv + texel * vec2(-1.0, -1.0)).rgb;',
        '  c += texture2D(tSrc, vUv + texel * vec2( 1.0, -1.0)).rgb;',
        '  c += texture2D(tSrc, vUv + texel * vec2(-1.0,  1.0)).rgb;',
        '  c += texture2D(tSrc, vUv + texel * vec2( 1.0,  1.0)).rgb;',
        '  c *= 0.25;',
        '  float l = max(c.r, max(c.g, c.b));',
        '  float w = smoothstep(threshold, threshold + knee, l);',
        '  gl_FragColor = vec4(c * w, 1.0);',
        '}'
      ].join('\n')
    });

    const matBlur = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tSrc: { value: null }, dir: { value: new THREE.Vector2() } },
      vertexShader: VS,
      fragmentShader: [
        'uniform sampler2D tSrc; uniform vec2 dir; varying vec2 vUv;',
        'void main(){',
        '  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270270;',
        '  c += (texture2D(tSrc, vUv + dir * 1.3846153846).rgb + texture2D(tSrc, vUv - dir * 1.3846153846).rgb) * 0.3162162162;',
        '  c += (texture2D(tSrc, vUv + dir * 3.2307692308).rgb + texture2D(tSrc, vUv - dir * 3.2307692308).rgb) * 0.0702702703;',
        '  gl_FragColor = vec4(c, 1.0);',
        '}'
      ].join('\n')
    });

    const matComp = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tScene: { value: null }, tBloom: { value: null }, exposure: { value: 1.0 }, bloom: { value: 0.4 }, time: { value: 0 } },
      vertexShader: VS,
      fragmentShader: [
        'uniform sampler2D tScene; uniform sampler2D tBloom; uniform float exposure; uniform float bloom; uniform float time; varying vec2 vUv;',
        'vec3 aces(vec3 x){ const float a = 2.51; const float b = 0.03; const float c = 2.43; const float d = 0.59; const float e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
        'vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }',
        'void main(){',
        '  vec3 s = texture2D(tScene, vUv).rgb;',
        '  vec3 b = texture2D(tBloom, vUv).rgb;',
        '  vec3 c = s + b * bloom;',
        '  vec2 q = vUv - 0.5;',
        '  float vig = smoothstep(0.94, 0.25, length(q * vec2(1.12, 1.0)));',
        '  c *= mix(0.56, 1.0, vig);',
        '  c *= exposure;',
        '  c = aces(c);',
        '  float g = dot(c, vec3(0.299, 0.587, 0.114));',
        '  c = clamp(mix(vec3(g), c, 1.07), 0.0, 1.0);',
        '  c = toSRGB(c);',
        '  float n = (hash(gl_FragCoord.xy + fract(time) * 17.0) - 0.5) / 255.0;',
        '  gl_FragColor = vec4(c + n, 1.0);',
        '}'
      ].join('\n')
    });

    let rtScene = null, rtHalfA = null, rtHalfB = null;
    let pw = 1, ph = 1, samples = 0;

    function disposeTargets() {
      if (rtScene) rtScene.dispose();
      if (rtHalfA) rtHalfA.dispose();
      if (rtHalfB) rtHalfB.dispose();
      rtScene = rtHalfA = rtHalfB = null;
    }

    function resize(wCss, hCss, wPix, hPix) {
      disposeTargets();
      pw = Math.max(2, wPix); ph = Math.max(2, hPix);
      samples = 0; // 멀티샘플 타깃 대신 슈퍼샘플링(픽셀비 1.5배)로 안티앨리어싱
      rtScene = new THREE.WebGLRenderTarget(pw, ph, { type: HDR_TYPE, depthBuffer: true, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      rtHalfA = new THREE.WebGLRenderTarget(Math.max(2, pw >> 1), Math.max(2, ph >> 1), {
        type: HDR_TYPE, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
      });
      rtHalfB = new THREE.WebGLRenderTarget(Math.max(2, pw >> 1), Math.max(2, ph >> 1), {
        type: HDR_TYPE, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
      });
      matBright.uniforms.texel.value.set(1 / pw, 1 / ph);
    }

    const steps = BLUR_STEPS;

    function render(env) {
      renderer.setRenderTarget(rtScene);
      renderer.clear();
      renderer.render(scene, cam);

      // 1) 밝은 영역 추출 (하프 해상도)
      quad.material = matBright;
      matBright.uniforms.tSrc.value = rtScene.texture;
      matBright.uniforms.threshold.value = env.threshold;
      matBright.uniforms.knee.value = env.knee;
      renderer.setRenderTarget(rtHalfA);
      renderer.clear();
      renderer.render(quadScene, quadCam);

      // 2) 분리형 가우시안 블러 3회 (점점 넓게)
      quad.material = matBlur;
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        matBlur.uniforms.tSrc.value = rtHalfA.texture;
        matBlur.uniforms.dir.value.set(s / rtHalfA.width, 0);
        renderer.setRenderTarget(rtHalfB);
        renderer.clear();
        renderer.render(quadScene, quadCam);

        matBlur.uniforms.tSrc.value = rtHalfB.texture;
        matBlur.uniforms.dir.value.set(0, s / rtHalfA.height);
        renderer.setRenderTarget(rtHalfA);
        renderer.clear();
        renderer.render(quadScene, quadCam);
      }

      // 3) 합성 + ACES + 비네트 + sRGB + 디더
      quad.material = matComp;
      matComp.uniforms.tScene.value = rtScene.texture;
      matComp.uniforms.tBloom.value = rtHalfA.texture;
      matComp.uniforms.exposure.value = env.exposure;
      matComp.uniforms.bloom.value = env.bloom;
      matComp.uniforms.time.value = env.time;
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(quadScene, quadCam);
    }

    return { resize: resize, render: render, matBright: matBright, info: function () { return { hdr: HDR_TYPE === THREE.HalfFloatType, samples: samples, w: pw, h: ph }; } };
  })();

  /* -------------------------------------------- graphics.core 후처리 파이프라인 */
  if (GFX) {
    gfxPipeline = GFX.createPipeline({
      tone: 'agx',                 // AgX + 쉐도우 쿨블루 × 하이라이트 웜골드 그레이딩
      threshold: 1.15,             // Selective HDR Bloom: 발광체만
      knee: 0.45,
      sharpness: GFX.tier.sharpness,
      vignetteStrength: 0.44,      // 기존 비네트와 동일 강도 유지
      look: { contrast: 1.14, slope: 1.07, saturation: 1.34 },
      grading: {
        saturation: 1.10, split: 1.0,
        shadowCool: [0.88, 0.96, 1.14], highlightWarm: [1.13, 1.02, 0.83]
      }
    });
  }

  /* ---------------------------------------------------------------- 텍스처 */
  const texLoader = new THREE.TextureLoader();
  const texGlow = texLoader.load('vendor/vfx/glow.png');
  const texSpark = texLoader.load('vendor/vfx/spark.png');
  [texGlow, texSpark].forEach(function (tx) {
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.minFilter = THREE.LinearFilter;
    tx.magFilter = THREE.LinearFilter;
    tx.generateMipmaps = false;
  });

  const skyNight = texLoader.load('vendor/sky/sky_night_2k.jpg');
  skyNight.mapping = THREE.EquirectangularReflectionMapping;
  skyNight.colorSpace = THREE.SRGBColorSpace;
  skyNight.minFilter = THREE.LinearFilter;
  skyNight.magFilter = THREE.LinearFilter;
  skyNight.generateMipmaps = false;
  scene.background = skyNight;
  scene.backgroundBlurriness = 0.68;
  scene.backgroundIntensity = CFG.grade.bg[0];
  if ('backgroundRotation' in scene) scene.backgroundRotation = new THREE.Euler(0, 1.35, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let envRT = null;
  // 따뜻한 하늘(JPG)로 IBL 환경맵 생성 (금속 반사광)
  texLoader.load('vendor/sky/sky_warm_2k.jpg', function (tex) {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    envRT = pmrem.fromEquirectangular(tex);
    scene.environment = envRT.texture;
  });

  scene.fog = new THREE.FogExp2(0x060810, 0.011);

  /* ------------------------------------------------------------------ 바닥 */
  function makeFloorTextures() {
    // 알파: 중심 불투명 → 가장자리 투명 (하늘로 자연스럽게 소멸)
    const ac = document.createElement('canvas'); ac.width = ac.height = 512;
    const ax = ac.getContext('2d');
    const ag = ax.createRadialGradient(256, 256, 8, 256, 256, 256);
    ag.addColorStop(0.00, 'rgba(255,255,255,1)');
    ag.addColorStop(0.30, 'rgba(255,255,255,1)');
    ag.addColorStop(0.42, 'rgba(255,255,255,0.62)');
    ag.addColorStop(0.50, 'rgba(255,255,255,0)');
    ax.fillStyle = ag; ax.fillRect(0, 0, 512, 512);
    const alphaTex = new THREE.CanvasTexture(ac);
    alphaTex.minFilter = THREE.LinearFilter; alphaTex.magFilter = THREE.LinearFilter; alphaTex.generateMipmaps = false;

    // 맵: 어두운 광택 석재 + 미세 결 + 원형 인레이 라인 + 중심 소프트 풀
    const mc = document.createElement('canvas'); mc.width = mc.height = 1024;
    const mx = mc.getContext('2d');
    mx.fillStyle = '#141821'; mx.fillRect(0, 0, 1024, 1024);
    // 미세 결
    let seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (let i = 0; i < 1400; i++) {
      const a = rnd() * Math.PI * 2, r0 = 40 + rnd() * 470;
      const r1 = r0 + 4 + rnd() * 26;
      const x0 = 512 + Math.cos(a) * r0, y0 = 512 + Math.sin(a) * r0;
      const x1 = 512 + Math.cos(a) * r1, y1 = 512 + Math.sin(a) * r1;
      mx.strokeStyle = 'rgba(190,200,225,' + (0.012 + rnd() * 0.016).toFixed(3) + ')';
      mx.lineWidth = 0.6 + rnd() * 1.4;
      mx.beginPath(); mx.moveTo(x0, y0); mx.lineTo(x1, y1); mx.stroke();
    }
    // 원형 인레이 (반지름 m → px: 1024px = 120m → 8.533px/m)
    const pxPerM = 1024 / 120;
    const rings = [[2.3, 1.8, 0.42], [2.75, 1.2, 0.24], [4.6, 1.5, 0.26], [7.2, 1.3, 0.18], [10.4, 1.8, 0.16]];
    rings.forEach(function (r) {
      mx.strokeStyle = 'rgba(226,196,140,' + r[2] + ')';
      mx.lineWidth = r[1];
      mx.beginPath(); mx.arc(512, 512, r[0] * pxPerM, 0, Math.PI * 2); mx.stroke();
    });
    // 중심 소프트 풀
    const pool = mx.createRadialGradient(512, 512, 6, 512, 512, 130);
    pool.addColorStop(0, 'rgba(255,236,205,0.16)');
    pool.addColorStop(0.45, 'rgba(190,180,170,0.06)');
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    mx.fillStyle = pool; mx.fillRect(0, 0, 1024, 1024);

    const mapTex = new THREE.CanvasTexture(mc);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.anisotropy = Math.min(8, maxAniso);
    return { alphaTex: alphaTex, mapTex: mapTex };
  }

  const floorTex = makeFloorTextures();
  const FLOOR_BASE = {
    color: 0xffffff, map: floorTex.mapTex, alphaMap: floorTex.alphaTex,
    transparent: true, opacity: 0.64, depthWrite: true,
    roughness: 0.16, metalness: 0.80, envMapIntensity: 0.16
  };
  // After: 물리 재질 + 젖은 웅덩이 clearcoat 마스크 / Before(?gfx=0): 원래 표준 재질 그대로
  const floorMat = GFX
    ? new THREE.MeshPhysicalMaterial(Object.assign({}, FLOOR_BASE, { clearcoat: 0.9, clearcoatRoughness: 0.05 }))
    : new THREE.MeshStandardMaterial(FLOOR_BASE);
  if (GFX) {
    puddleHandle = GFX.applyPuddleClearcoat(floorMat, {
      scale: 0.17, threshold: 0.50, feather: 0.15, wetness: 0.9,
      roughnessWet: 0.055, clearcoatRoughnessWet: 0.04, seed: 3.1,
      clearcoat: 0.9, clearcoatRoughness: 0.05
    });
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  floor.renderOrder = -1;
  scene.add(floor);

  /* ------------------------------------------------------------------ 조명 */
  const hemi = new THREE.HemisphereLight(0x9db4e6, 0x0a0b10, 0.13);
  scene.add(hemi);

  const keyLight = new THREE.SpotLight(0xffffff, 130, 46, 0.62, 0.92, 1.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  keyLight.shadow.camera.near = 0.4;
  keyLight.shadow.camera.far = 34;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.03;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // After: 키 라이트와 같은 방향의 Tight Player-Following Shadow(24~32m 박스 · texel snapping)로 그림자 대체
  if (GFX) {
    keyLight.castShadow = false;
    tightShadow = GFX.createTightShadow({
      scene: scene, size: GFX.tier.shadowBox, mapSize: GFX.tier.shadowSize,
      color: 0xfff1dc, intensity: 1.2, softness: GFX.tier.softness
    });
  }

  const rimLight = new THREE.DirectionalLight(0xffffff, 3.0);
  scene.add(rimLight);
  scene.add(rimLight.target);

  const fillLight = new THREE.DirectionalLight(0x6f8fd6, 0.5);
  scene.add(fillLight);
  scene.add(fillLight.target);

  const portalLight = new THREE.PointLight(0xb47cff, 0, 9, 1.8);
  portalLight.position.set(-2.50, 1.42, -1.15);
  scene.add(portalLight);

  /* --------------------------------------------------------------- 헤일로 */
  const haloTex = texGlow;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTex, color: 0xff9d4d, transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false
  }));
  halo.scale.set(8, 8, 1);
  halo.renderOrder = 2;
  scene.add(halo);

  /* ------------------------------------------------------------- 입자 VFX */
  function makePoints(n, tex, size, color, opacity, vertexColors) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (vertexColors) {
      const col = new Float32Array(n * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const m = new THREE.PointsMaterial({
      map: tex, size: size, sizeAttenuation: true, transparent: true, opacity: opacity,
      depthWrite: false, blending: THREE.AdditiveBlending, color: color || 0xffffff,
      vertexColors: !!vertexColors, fog: false
    });
    m.userData.baseOpacity = opacity;
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    return pts;
  }

  // 1) 공중 부유 먼지
  const DUST_N = IS_MOBILE ? 150 : 230;
  const dust = makePoints(DUST_N, texSpark, 0.065, 0xffd9a8, 0.16, false);
  const dustSeed = new Float32Array(DUST_N * 4);
  (function () {
    const pos = dust.geometry.attributes.position.array;
    let s = 12345;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (let i = 0; i < DUST_N; i++) {
      dustSeed[i * 4] = -8.5 + r() * 17;
      dustSeed[i * 4 + 1] = r() * 7.4;
      dustSeed[i * 4 + 2] = -8.5 + r() * 12;
      dustSeed[i * 4 + 3] = 0.05 + r() * 0.14;
      pos[i * 3] = dustSeed[i * 4]; pos[i * 3 + 1] = dustSeed[i * 4 + 1]; pos[i * 3 + 2] = dustSeed[i * 4 + 2];
    }
  })();
  scene.add(dust);

  // 2) 유물 주변 불티 (챕터 강조색)
  const EMBER_N = IS_MOBILE ? 56 : 86;
  const embers = makePoints(EMBER_N, texGlow, 0.075, 0xffa64a, 0.30, false);
  const emberSeed = new Float32Array(EMBER_N * 4);
  (function () {
    let s = 54321;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (let i = 0; i < EMBER_N; i++) {
      emberSeed[i * 4] = r() * Math.PI * 2;
      emberSeed[i * 4 + 1] = 0.35 + r() * 1.9;
      emberSeed[i * 4 + 2] = 0.45 + r() * 0.55;
      emberSeed[i * 4 + 3] = 0.10 + r() * 0.30;
    }
  })();
  scene.add(embers);
  const emberAnchor = new THREE.Vector3(0, 0.1, -0.2);

  // 3) 포탈 주위를 도는 3색 룬 불꽃 (포탈 로컬 좌표)
  const SPARK_N = IS_MOBILE ? 90 : 140;
  const portalSparks = makePoints(SPARK_N, texGlow, 0.065, 0xffffff, 0.0, true);
  const sparkSeed = new Float32Array(SPARK_N * 4);
  (function () {
    const col = portalSparks.geometry.attributes.color.array;
    const pal = [[0.42, 0.90, 1.0], [0.72, 0.55, 1.0], [1.0, 0.52, 0.84]];
    let s = 99991;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (let i = 0; i < SPARK_N; i++) {
      sparkSeed[i * 4] = r() * Math.PI * 2;
      sparkSeed[i * 4 + 1] = 0.82 + r() * 0.42;
      sparkSeed[i * 4 + 2] = (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.75);
      sparkSeed[i * 4 + 3] = r();
      const c = pal[i % 3];
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
  })();
  scene.add(portalSparks);

  /* ------------------------------------------ Contact Shadow Decal (After) */
  const CONTACT_DEFS = {
    chest:  { size: 2.4, opacity: 0.72, softness: 0.40, y: 0.015 },
    sword:  { size: 1.5, opacity: 0.36, softness: 0.55, y: 0.015 },
    portal: { size: 3.4, opacity: 0.50, softness: 0.45, y: 0.015 },
    dragon: { size: 3.4, height: 2.3, opacity: 0.60, softness: 0.40, y: 0.015 }
  };
  if (GFX) {
    Object.keys(CONTACT_DEFS).forEach(function (key) {
      const d = CONTACT_DEFS[key];
      const cfg = CFG.relics[key];
      const cs = GFX.createContactShadow({
        size: d.size, height: d.height, opacity: d.opacity, softness: d.softness, y: d.y
      });
      cs.position.set(cfg.pos[0], d.y, cfg.pos[2]);
      cs.visible = false;
      scene.add(cs);
      contactShadows[key] = cs;
    });
  }

  /* ------------------------------------------------------------- 유물 로드 */
  const RELIC_KEYS = ['chest', 'sword', 'portal', 'dragon'];
  const relics = {};        // key -> runtime
  const pickables = [];     // raycast 대상 메시
  const totalBytes = 5480140 + 8432096 + 1024444 + 2332936;
  let loadedBytes = 0;

  function setLoaderProgress(frac) {
    const pc = Math.round(clamp(frac, 0, 1) * 100);
    if (el.loaderBar) el.loaderBar.style.width = pc + '%';
    if (el.loaderPct) el.loaderPct.textContent = pad2(pc);
  }

  function buildRelic(key, gltf) {
    const cfg = CFG.relics[key];
    const src = gltf.scene;
    src.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(src);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const scale = cfg.height / size.y;

    const rec = {
      key: key, cfg: cfg, reveal: 0, focus: 1, dim: 0.1,
      mats: [], portalMats: { cyan: [], lilac: [], pink: [] }, meshes: []
    };

    function setupMat(m, isMirror, srcMat) {
      if (isMirror) {
        const c = m; // already cloned
        c.transparent = true;
        c.opacity = 0;
        c.depthWrite = false;
        if (c.side !== THREE.DoubleSide) c.side = THREE.BackSide;
        c.envMapIntensity = (srcMat.envMapIntensity || 1) * 0.5;
        c.fog = true;
        rec.mats.push({ mat: c, baseColor: c.color.clone(), baseEnv: c.envMapIntensity, baseEmis: c.emissiveIntensity || 0, mirror: true, baseOpacity: cfg.mirror });
        classify(c);
        return;
      }
      m.envMapIntensity = cfg.env;
      if (cfg.tint && cfg.tint !== 1) m.color.multiplyScalar(cfg.tint);
      ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'].forEach(function (k) {
        if (m[k]) { m[k].anisotropy = Math.min(8, maxAniso); }
      });
      rec.mats.push({ mat: m, baseColor: m.color.clone(), baseEnv: cfg.env, baseEmis: m.emissiveIntensity || 0, mirror: false, baseOpacity: 1 });
      classify(m);
    }

    function classify(m) {
      if (key !== 'portal') return;
      const n = (m.name || '').toLowerCase();
      const recItem = rec.mats[rec.mats.length - 1];
      if (n.indexOf('glow') >= 0 || n.indexOf('cyan') >= 0) rec.portalMats.cyan.push(recItem);
      else if (n.indexOf('lilac') >= 0) rec.portalMats.lilac.push(recItem);
      else if (n.indexOf('pink') >= 0) rec.portalMats.pink.push(recItem);
    }

    src.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(function (m) { setupMat(m, false, m); });
      o.userData.relic = key;
    });

    const inner = new THREE.Group();
    inner.add(src);
    src.position.set(-center.x, -box.min.y, -center.z);
    inner.scale.setScalar(scale);

    const main = new THREE.Group();
    main.add(inner);

    // 거울 반사용 복제본 (재질 별도 복제)
    const mir = main.clone(true);
    mir.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      o.renderOrder = -2;
      o.userData.relic = null;
      const orig = Array.isArray(o.material) ? o.material : [o.material];
      const clones = orig.map(function (m) { return m.clone(); });
      // 원본 재질과 짝지어 세팅
      const cloneArr = Array.isArray(o.material) ? clones : clones[0];
      o.material = cloneArr;
      const arr = Array.isArray(cloneArr) ? cloneArr : [cloneArr];
      arr.forEach(function (cm, i) { setupMat(cm, true, orig[i]); });
    });
    mir.scale.y = -1;

    const root = new THREE.Group();
    root.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    root.rotation.y = cfg.yaw;
    const anim = new THREE.Group();
    root.add(anim);
    anim.add(main);
    anim.add(mir);
    scene.add(root);

    // 원본 메시 수집 (raycast용)
    main.traverse(function (o) { if (o.isMesh) { o.userData.relic = key; rec.meshes.push(o); } });

    // After: Rim Light / Fresnel 훅 — 메인 메시에만(거울 반사 복제본 제외)
    if (GFX) {
      const rim = GFX.applyRimLight(main, 0xffffff, 0.0, { power: 3.0 });
      if (rim) rimHandles[key] = rim;
    }

    rec.root = root;
    rec.anim = anim;
    rec.main = main;
    rec.mir = mir;
    rec.height = cfg.height;
    rec.center = new THREE.Vector3(cfg.pos[0], cfg.floatY + cfg.height * 0.5, cfg.pos[2]);
    pickables.push.apply(pickables, rec.meshes);
    relics[key] = rec;
  }

  function loadModels() {
    const gltfLoader = new THREE.GLTFLoader();
    let done = 0;
    return new Promise(function (resolve) {
      RELIC_KEYS.forEach(function (key, idx) {
        const cfg = CFG.relics[key];
        gltfLoader.load(cfg.url, function (gltf) {
          buildRelic(key, gltf);
          done++;
          loadedBytes += 1;
          if (done === RELIC_KEYS.length) resolve();
        }, function (ev) {
          if (ev && ev.lengthComputable && ev.total) {
            setLoaderProgress((loadedBytes + ev.loaded) / totalBytes);
          }
        }, function (err) {
          console.warn('relic load failed', key, err);
          done++;
          if (done === RELIC_KEYS.length) resolve();
        });
      });
    });
  }

  /* ----------------------------------------------------- 카메라·궤도 상태 */
  const orbitDef = { center: new THREE.Vector3(), radius: 10, theta: 0, phi: 1.36, fov: 30 };
  const orbitCur = { center: new THREE.Vector3(), radius: 10, theta: 0, phi: 1.36 };
  const orbitTgt = { center: new THREE.Vector3(), radius: 10, theta: 0, phi: 1.36 };
  let orbitRadiusMax = 17, orbitRadiusMin = 2.6;
  let orbitUserDirty = false;

  function orbitConfig() { return IS_MOBILE ? CFG.orbit.mobile : CFG.orbit.desktop; }

  function initOrbit(pickDefault) {
    const o = orbitConfig();
    orbitDef.center.fromArray(o.center);
    orbitDef.radius = o.radius; orbitDef.theta = o.theta; orbitDef.phi = o.phi; orbitDef.fov = o.fov;
    orbitRadiusMax = IS_MOBILE ? 24 : 17;
    orbitRadiusMin = IS_MOBILE ? 3.4 : 2.6;
    if (pickDefault || !orbitUserDirty) {
      orbitCur.center.copy(orbitDef.center);
      orbitTgt.center.copy(orbitDef.center);
      orbitCur.radius = orbitTgt.radius = orbitDef.radius;
      orbitCur.theta = orbitTgt.theta = orbitDef.theta;
      orbitCur.phi = orbitTgt.phi = orbitDef.phi;
    }
  }

  function stationAt(i) {
    const arr = IS_MOBILE ? CFG.stations.mobile : CFG.stations.desktop;
    return arr[clamp(i, 0, 4)];
  }

  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _c1 = new THREE.Color(), _c2 = new THREE.Color();
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
  let camFov = 32;

  function orbitStation() {
    const s = Math.sin(orbitCur.phi), c = Math.cos(orbitCur.phi);
    const pos = [orbitCur.center.x + orbitCur.radius * s * Math.sin(orbitCur.theta), orbitCur.center.y + orbitCur.radius * c, orbitCur.center.z + orbitCur.radius * s * Math.cos(orbitCur.theta)];
    return { p: pos, t: [orbitCur.center.x, orbitCur.center.y, orbitCur.center.z], fov: orbitDef.fov };
  }

  function applyCamera(u) {
    const i = Math.min(MAX_P - 1, Math.floor(u));
    const f = u - i;
    const e = smooth(f);
    const A = stationAt(i);
    const B = (i + 1 >= MAX_P) ? orbitStation() : stationAt(i + 1);
    camPos.set(lerp(A.p[0], B.p[0], e), lerp(A.p[1], B.p[1], e), lerp(A.p[2], B.p[2], e));
    camTgt.set(lerp(A.t[0], B.t[0], e), lerp(A.t[1], B.t[1], e), lerp(A.t[2], B.t[2], e));
    camFov = lerp(A.fov, B.fov, e);

    if (!REDUCED && !paused) {
      const drift = 1 - smooth((u - 4.0) / 0.8);
      if (drift > 0.001) {
        camPos.x += (Math.sin(t * 0.11) * 0.05 + pointer.sx * 0.11) * drift;
        camPos.y += (Math.sin(t * 0.17 + 1.3) * 0.035 + pointer.sy * 0.055) * drift;
        camTgt.x += pointer.sx * 0.05 * drift;
        camTgt.y += pointer.sy * 0.02 * drift;
      }
    }
    cam.position.copy(camPos);
    cam.lookAt(camTgt);
    if (Math.abs(cam.fov - camFov) > 0.001) { cam.fov = camFov; cam.updateProjectionMatrix(); }
  }

  /* ------------------------------------------------- 조명 키프레임 보간 */
  function trackCheck() {
    const L = CFG.lights;
    return { key: L.key, rim: L.rim, fill: L.fill, halo: L.halo };
  }

  function sampleLights(u) {
    const i = Math.min(MAX_P - 1, Math.floor(u));
    const f = smooth(u - i);
    const L = CFG.lights;

    function vec3(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }

    // key
    const kA = L.key[i], kB = L.key[i + 1];
    const kp = vec3(kA.p, kB.p, f), kt = vec3(kA.t, kB.t, f);
    keyLight.position.set(kp[0], kp[1], kp[2]);
    keyLight.target.position.set(kt[0], kt[1], kt[2]);
    _c1.set(kA.c); _c2.set(kB.c); keyLight.color.copy(_c1).lerp(_c2, f);
    keyLight.intensity = lerp(kA.i, kB.i, f);

    // rim
    const rA = L.rim[i], rB = L.rim[i + 1];
    const rp = vec3(rA.p, rB.p, f), rt = vec3(rA.t, rB.t, f);
    rimLight.position.set(rp[0], rp[1], rp[2]);
    rimLight.target.position.set(rt[0], rt[1], rt[2]);
    _c1.set(rA.c); _c2.set(rB.c); rimLight.color.copy(_c1).lerp(_c2, f);
    rimLight.intensity = lerp(rA.i, rB.i, f);

    // fill
    const fA = L.fill[i], fB = L.fill[i + 1];
    const fp = vec3(fA.p, fB.p, f), ft = vec3(fA.t, fB.t, f);
    fillLight.position.set(fp[0], fp[1], fp[2]);
    fillLight.target.position.set(ft[0], ft[1], ft[2]);
    _c1.set(fA.c); _c2.set(fB.c); fillLight.color.copy(_c1).lerp(_c2, f);
    fillLight.intensity = lerp(fA.i, fB.i, f);

    // halo
    const hA = L.halo[i], hB = L.halo[i + 1];
    const hp = vec3(hA.p, hB.p, f);
    halo.position.set(hp[0], hp[1], hp[2]);
    const hs = lerp(hA.s, hB.s, f);
    halo.scale.set(hs, hs, 1);
    _c1.set(hA.c); _c2.set(hB.c); halo.material.color.copy(_c1).lerp(_c2, f);
    halo.material.opacity = lerp(hA.o, hB.o, f);

    // grade
    const g = CFG.grade;
    const env = {
      exposure: lerp(g.exposure[i], g.exposure[i + 1], f),
      bloom: lerp(g.bloom[i], g.bloom[i + 1], f),
      bg: lerp(g.bg[i], g.bg[i + 1], f),
      threshold: gfxPipeline ? 1.15 : CFG.post.threshold, knee: gfxPipeline ? 0.45 : CFG.post.knee, time: t
    };
    scene.backgroundIntensity = env.bg;

    // accent color (불티·포탈 등)
    _c1.set(CFG.accent[i]); _c2.set(CFG.accent[i + 1]);
    return { env: env, accent: new THREE.Color().copy(_c1).lerp(_c2, f) };
  }

  /* --------------------------------------------------------- 유물 상태 갱신 */
  function heroFocus(cfg, u) {
    const c = cfg.hero[0], inner = cfg.hero[1], outer = cfg.hero[2];
    const d = Math.abs(u - c);
    if (d <= inner) return 1;
    return 1 - smooth((d - inner) / outer);
  }

  function freeBoost(u) { return smooth((u - 4.30) / 0.55); }
  function rise(u, a, b) { return smooth((u - a) / (b - a)); }
  function fall(u, c, d) { return 1 - smooth((u - c) / (d - c)); }

  /* 챕터별 등장/퇴장: 현재 주인공만 무대에 남고, 자유 관찰에서 넷이 다시 모인다 */
  function revealFor(key, u) {
    if (key === 'chest') return Math.max(fall(u, 1.45, 1.95), rise(u, 4.28, 4.82)) * easeOut(intro);
    if (key === 'sword') return Math.max(Math.min(rise(u, 1.42, 1.98), fall(u, 2.45, 2.95)), rise(u, 4.30, 4.84));
    if (key === 'portal') return Math.max(Math.min(rise(u, 2.42, 2.98), fall(u, 3.45, 3.95)), rise(u, 4.32, 4.86));
    return rise(u, 3.42, 3.98);
  }

  function updateRelics(u, accent, dt) {
    const keys = RELIC_KEYS;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const r = relics[key];
      if (!r) continue;
      const cfg = r.cfg;

      // 등장 계수
      const rev = revealFor(key, u);
      r.reveal = rev;
      r.root.visible = rev > 0.003;
      if (!r.root.visible) continue;

      // 강조(집중) 계수 — 현재 챕터 주인공은 1, 나머지는 어둠 속으로
      const hf = heroFocus(cfg, u);
      const focus = Math.max(hf, freeBoost(u));
      r.focus = focus;
      const dim = 0.06 + 0.94 * focus;
      r.dim = dim;

      // 개별 모션
      let bob = 0, yawOff = 0, tilt = 0;
      if (key === 'chest') {
        yawOff = Math.sin(t * 0.34) * 0.045;
      } else if (key === 'sword') {
        bob = Math.sin(t * 0.92) * 0.05;
        yawOff = Math.sin(t * 0.40 + 0.4) * 0.36;
        tilt = cfg.tilt + Math.sin(t * 0.55) * 0.018;
      } else if (key === 'portal') {
        yawOff = Math.sin(t * 0.30) * 0.035;
      } else if (key === 'dragon') {
        bob = Math.sin(t * 0.78) * 0.11;
        yawOff = Math.sin(t * 0.34) * 0.15;
        tilt = Math.sin(t * 0.52 + 1.0) * 0.022;
      }
      const sink = (1 - rev) * cfg.rise;
      const h = cfg.floatY + bob - sink;
      r.anim.position.y = h;
      r.anim.rotation.y = yawOff;
      r.main.rotation.z = tilt;
      r.mir.position.y = -2 * h;
      r.mir.visible = rev > 0.72;
      const mirFade = smooth((rev - 0.72) / 0.28);
      r.center.y = cfg.floatY + bob + cfg.height * 0.5;

      // 재질 반영 (집중도 + 포탈 발광)
      const pulseC = 0.5 + 0.5 * Math.sin(t * 1.75);
      const pulseL = 0.5 + 0.5 * Math.sin(t * 1.05 + 1.0);
      const pulseP = 0.5 + 0.5 * Math.sin(t * 2.15 + 2.1);
      const portalDim = 0.18 + 0.82 * focus;
      for (let m = 0; m < r.mats.length; m++) {
        const it = r.mats[m];
        it.mat.color.copy(it.baseColor).multiplyScalar(dim);
        it.mat.envMapIntensity = it.baseEnv * (0.25 + 0.75 * focus);
        if (it.mirror) {
          it.mat.opacity = it.baseOpacity * mirFade * (0.35 + 0.65 * focus);
        } else if (it.baseEmis > 0) {
          // 발광 재질은 집중도에 따라 함께 어두워짐
          it.mat.emissiveIntensity = it.baseEmis * portalDim;
        }
      }
      if (key === 'portal') {
        for (let m = 0; m < r.portalMats.cyan.length; m++) {
          const it = r.portalMats.cyan[m];
          it.mat.emissiveIntensity = it.baseEmis * portalDim * (0.34 + 0.50 * pulseC) * (it.mirror ? 0.45 : 1);
        }
        for (let m = 0; m < r.portalMats.lilac.length; m++) {
          const it = r.portalMats.lilac[m];
          it.mat.emissiveIntensity = it.baseEmis * portalDim * (0.20 + 0.30 * pulseL) * (it.mirror ? 0.45 : 1);
        }
        for (let m = 0; m < r.portalMats.pink.length; m++) {
          const it = r.portalMats.pink[m];
          it.mat.emissiveIntensity = it.baseEmis * portalDim * (0.30 + 0.55 * pulseP) * (it.mirror ? 0.45 : 1);
        }
      }
    }

    // 포탈 포인트 라이트
    const pr = relics.portal;
    if (pr) {
      const pulse = 0.72 + 0.28 * Math.sin(t * 1.3);
      portalLight.intensity = 3.2 * pr.reveal * (0.18 + 0.82 * pr.focus) * pulse;
    }
  }

  /* ------------------------------------------------------ 포탈 룬 불꽃 갱신 */
  function updateSparks() {
    const pr = relics.portal;
    const mat = portalSparks.material;
    if (!pr || pr.reveal < 0.01) { mat.opacity = 0; return; }
    const pulse = 0.72 + 0.28 * Math.sin(t * 1.5);
    mat.opacity = 0.34 * pr.reveal * (0.18 + 0.82 * pr.focus) * pulse;
    const arr = portalSparks.geometry.attributes.position.array;
    const cy = 1.44;
    for (let i = 0; i < SPARK_N; i++) {
      const a0 = sparkSeed[i * 4], rBase = sparkSeed[i * 4 + 1], spin = sparkSeed[i * 4 + 2], ph = sparkSeed[i * 4 + 3];
      const a = a0 + t * (0.55 + 0.4 * Math.abs(spin));
      const rr = rBase + Math.sin(t * 1.2 + ph * 6.28) * 0.09;
      const zz = 0.10 + Math.sin(t * 1.6 + ph * 6.28) * 0.24 - (spin < 0 ? 0.18 : 0);
      arr[i * 3] = Math.cos(a) * rr;
      arr[i * 3 + 1] = cy + Math.sin(a) * rr;
      arr[i * 3 + 2] = zz;
    }
    portalSparks.geometry.attributes.position.needsUpdate = true;
    // 포탈 위치·회전에 종속
    pr.anim.updateMatrixWorld(true);
    portalSparks.position.copy(pr.root.position);
    portalSparks.rotation.y = pr.root.rotation.y + pr.anim.rotation.y;
  }

  /* --------------------------------------------------------- 입자 애니메이션 */
  function updateParticles(dt, accent, u) {
    // 먼지
    const dArr = dust.geometry.attributes.position.array;
    for (let i = 0; i < DUST_N; i++) {
      const x0 = dustSeed[i * 4], y0 = dustSeed[i * 4 + 1], z0 = dustSeed[i * 4 + 2], sp = dustSeed[i * 4 + 3];
      let y = y0 + t * sp;
      y = y - Math.floor(y / 7.4) * 7.4;
      dArr[i * 3] = x0 + Math.sin(t * 0.22 + i * 1.7) * 0.4;
      dArr[i * 3 + 1] = y + 0.05;
      dArr[i * 3 + 2] = z0 + Math.cos(t * 0.18 + i * 0.9) * 0.3;
    }
    dust.geometry.attributes.position.needsUpdate = true;
    dust.material.opacity = 0.15 + 0.04 * Math.sin(t * 0.6);
    dust.material.color.set(0xffdcb0);

    // 불티 (현재 챕터 주인공 주변)
    const stations = CFG.lights.halo;
    const i = Math.min(MAX_P - 1, Math.floor(u));
    const f = smooth(u - i);
    const A = stations[i], B = stations[i + 1];
    // 고정 앵커: 각 챕터 주인공의 대략적 중심
    const anchors = [
      [0.0, 0.15, 0.0], [0.0, 0.15, 0.0], [2.55, 0.35, -0.55], [-2.6, 0.20, -1.5], [0.15, 1.10, -4.6], [0.0, 0.15, -0.9]
    ];
    const aA = anchors[i], aB = anchors[i + 1];
    emberAnchor.set(lerp(aA[0], aB[0], f), lerp(aA[1], aB[1], f), lerp(aA[2], aB[2], f));
    embers.position.copy(emberAnchor);
    embers.material.color.copy(accent);
    const eArr = embers.geometry.attributes.position.array;
    for (let k = 0; k < EMBER_N; k++) {
      const a0 = emberSeed[k * 4], r = emberSeed[k * 4 + 1], sp = emberSeed[k * 4 + 2], h = emberSeed[k * 4 + 3];
      let yy = h + t * sp * 0.55;
      yy = yy - Math.floor(yy / 3.6) * 3.6;
      const ang = a0 + t * 0.25;
      const rr = r * (0.75 + 0.25 * Math.sin(t * 0.8 + k));
      eArr[k * 3] = Math.cos(ang) * rr;
      eArr[k * 3 + 1] = yy;
      eArr[k * 3 + 2] = Math.sin(ang) * rr * 0.8;
    }
    embers.geometry.attributes.position.needsUpdate = true;
    embers.material.opacity = 0.26 + 0.05 * Math.sin(t * 2.3);
  }

  /* ------------------------------------- After 전용 프레임 훅(그림자·접지·림) */
  const _focusPos = new THREE.Vector3();
  const _keyDir = new THREE.Vector3();
  function updateGfxFrame(sampled) {
    // 1) Tight Player-Following Shadow: 카메라 시선 중심을 바닥에 투영한 지점을 추적(texel snapping)
    if (tightShadow) {
      _focusPos.set(camTgt.x, 0, camTgt.z);
      _keyDir.copy(keyLight.position).sub(keyLight.target.position);
      if (_keyDir.lengthSq() < 1e-6) _keyDir.set(0.4, 1, 0.5); else _keyDir.normalize();
      tightShadow.update(_focusPos, { dir: _keyDir });
      tightShadow.light.intensity = clamp(keyLight.intensity * 0.0095, 0.4, 2.0);
    }
    // 2) Contact Shadow Decal + 3) Rim Light: 유물 등장·집중도에 연동
    for (let i = 0; i < RELIC_KEYS.length; i++) {
      const key = RELIC_KEYS[i];
      const r = relics[key];
      if (!r) continue;
      const cfg = r.cfg;
      const cs = contactShadows[key];
      if (cs) {
        const revF = smooth(clamp((r.reveal - 0.12) / 0.6, 0, 1));
        const show = r.root.visible && r.reveal > 0.05;
        cs.visible = show;
        if (show) {
          cs.setGround(cfg.pos[0], 0.015, cfg.pos[2]);
          cs.setOpacity(cs.userData.contactShadow.baseOpacity * revF * (0.30 + 0.70 * r.focus));
        }
      }
      const rim = rimHandles[key];
      if (rim) {
        rim.setColor(sampled.accent);
        rim.setStrength((RIM_BASE[key] || 0.5) * r.reveal * r.focus);
      }
    }
  }

  /* ------------------------------------------------------------ 자유 관찰 조작 */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointers = new Map();
  let drag = null, pinchDist = 0, hoverKey = null;
  let captionKey = null;

  function freeActive() { return p > 4.34 && targetP > 4.55; }

  function updatePointerFromEvent(e) {
    pointer.x = (e.clientX / W) * 2 - 1;
    pointer.y = (e.clientY / H) * 2 - 1;
  }

  function pickAt(clientX, clientY) {
    ndc.x = (clientX / W) * 2 - 1;
    ndc.y = -(clientY / H) * 2 + 1;
    raycaster.setFromCamera(ndc, cam);
    const vis = pickables.filter(function (m) {
      const r = relics[m.userData.relic];
      return r && r.root.visible && r.reveal > 0.55;
    });
    const hits = raycaster.intersectObjects(vis, false);
    if (hits.length) return hits[0].object.userData.relic;
    return null;
  }

  function focusRelic(key) {
    const r = relics[key];
    if (!r) return;
    orbitUserDirty = true;
    captionKey = key;
    orbitTgt.center.set(r.cfg.pos[0], r.cfg.floatY + r.cfg.height * 0.5, r.cfg.pos[2]);
    orbitTgt.radius = r.cfg.focusRadius * (IS_MOBILE ? 2.1 : 1);
    orbitTgt.phi = clamp(orbitCur.phi, 1.22, 1.42);
    if (el.captionText) el.captionText.textContent = r.cfg.label;
    if (el.caption) el.caption.classList.add('show');
  }

  function unfocus() {
    if (!captionKey) return;
    captionKey = null;
    orbitTgt.center.copy(orbitDef.center);
    orbitTgt.radius = orbitDef.radius;
    orbitTgt.theta = orbitDef.theta;
    orbitTgt.phi = orbitDef.phi;
    if (el.caption) el.caption.classList.remove('show');
  }

  function resetOrbit() {
    orbitUserDirty = false;
    captionKey = null;
    if (el.caption) el.caption.classList.remove('show');
    orbitTgt.center.copy(orbitDef.center);
    orbitTgt.radius = orbitDef.radius;
    orbitTgt.theta = orbitDef.theta;
    orbitTgt.phi = orbitDef.phi;
  }

  canvas.addEventListener('pointerdown', function (e) {
    updatePointerFromEvent(e);
    if (!freeActive()) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      drag = { moved: 0 };
      document.body.classList.add('dragging');
    } else if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      drag = null;
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    updatePointerFromEvent(e);
    if (!freeActive()) return;
    const pv = pointers.get(e.pointerId);
    if (!pv) {
      // 호버 커서
      const k = pickAt(e.clientX, e.clientY);
      if (k !== hoverKey) { hoverKey = k; document.body.classList.toggle('hovering', !!k); }
      return;
    }
    const dx = e.clientX - pv.x, dy = e.clientY - pv.y;
    pv.x = e.clientX; pv.y = e.clientY;
    if (pointers.size === 1 && drag) {
      drag.moved += Math.abs(dx) + Math.abs(dy);
      orbitUserDirty = true;
      orbitTgt.theta -= dx * 0.0044;
      orbitTgt.phi = clamp(orbitTgt.phi - dy * 0.0032, 0.62, 1.50);
    } else if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDist > 0) {
        orbitUserDirty = true;
        orbitTgt.radius = clamp(orbitTgt.radius * (pinchDist / Math.max(1, d)), orbitRadiusMin, orbitRadiusMax);
      }
      pinchDist = d;
    }
  });

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    const wasSingle = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (wasSingle && drag && drag.moved < 7 && freeActive()) {
      const k = pickAt(e.clientX, e.clientY);
      if (k) focusRelic(k); else if (captionKey) unfocus();
    }
    if (pointers.size === 0) { drag = null; document.body.classList.remove('dragging'); pinchDist = 0; }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', function () {
    if (hoverKey) { hoverKey = null; document.body.classList.remove('hovering'); }
  });

  canvas.addEventListener('wheel', function (e) {
    if (!freeActive()) return;
    e.preventDefault();
    orbitUserDirty = true;
    const f = Math.exp(clamp(e.deltaY, -120, 120) * 0.0011);
    orbitTgt.radius = clamp(orbitTgt.radius * f, orbitRadiusMin, orbitRadiusMax);
    if (captionKey && Math.abs(orbitTgt.radius - 5) < 0.01) { /* noop */ }
  }, { passive: false });

  function updateOrbit(dt) {
    const l = 4.6;
    orbitCur.center.lerp(orbitTgt.center, 1 - Math.exp(-l * dt));
    orbitCur.radius = damp(orbitCur.radius, orbitTgt.radius, l, dt);
    orbitCur.theta = damp(orbitCur.theta, orbitTgt.theta, l, dt);
    orbitCur.phi = damp(orbitCur.phi, orbitTgt.phi, l, dt);
  }

  /* ------------------------------------------------------------- UI 동기화 */
  function syncUI(u, force) {
    const idx = clamp(Math.round(u), 0, MAX_P);
    if (idx === lastIdx && !force) return;
    lastIdx = idx;
    document.body.dataset.chapter = String(idx);
    document.body.style.setProperty('--accent', CFG.accent[idx]);
    if (el.cur) el.cur.textContent = pad2(idx + 1);
    for (let i = 0; i < el.dots.length; i++) el.dots[i].classList.toggle('on', i === idx);
    for (let i = 0; i < el.sections.length; i++) el.sections[i].classList.toggle('active', i === idx);
    document.body.classList.toggle('is-free', idx === MAX_P);
  }

  function go(i, instant) {
    i = clamp(Math.round(i), 0, MAX_P);
    const y = Math.round(i * Hseg);
    if (instant === false) {
      window.scrollTo({ top: y, behavior: 'smooth' });
    } else {
      window.scrollTo(0, y);
      targetP = i; p = i;
      syncUI(i, true);
    }
  }

  /* 이벤트 연결 */
  el.dots.forEach(function (d) {
    d.addEventListener('click', function () { go(parseInt(d.dataset.go, 10), false); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
    if (b.classList.contains('dot')) return;
    b.addEventListener('click', function (ev) {
      ev.preventDefault();
      const g = b.dataset.go;
      if (g === 'reset') { resetOrbit(); return; }
      go(parseInt(g, 10), false);
    });
  });
  const btnAll = document.getElementById('btnAll');
  if (btnAll) btnAll.addEventListener('click', function () { resetOrbit(); });
  const btnTop = document.getElementById('btnTop');
  if (btnTop) btnTop.addEventListener('click', function () { go(0, false); });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      if (freeActive()) return;
      go(Math.round(targetP) + 1, false); e.preventDefault();
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      go(Math.round(targetP) - 1, false); e.preventDefault();
    } else if (e.key === 'Home') { go(0, false); }
    else if (e.key === 'End') { go(MAX_P, false); }
    else if (e.key === 'Escape') {
      if (captionKey) unfocus(); else if (p > 4.5) go(0, false);
    }
  });

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    pointer.x = (e.clientX / W) * 2 - 1;
    pointer.y = (e.clientY / H) * 2 - 1;
  }, { passive: true });

  window.addEventListener('resize', function () { resize(); });

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    const wasMobile = IS_MOBILE;
    IS_MOBILE = W <= 760;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(W, H, false);
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    const dpr = renderer.getPixelRatio();
    if (gfxPipeline) gfxPipeline.setSize(W, H, Math.floor(W * dpr), Math.floor(H * dpr));
    else Post.resize(W, H, Math.floor(W * dpr), Math.floor(H * dpr));
    Hseg = (el.sections[1] ? el.sections[1].offsetTop - el.sections[0].offsetTop : H) || H;
    if (wasMobile !== IS_MOBILE) initOrbit(true);
    else initOrbit(false);
  }

  /* -------------------------------------------------------------- 메인 루프 */
  let _envTmp = null;

  function frame(now) {
    requestAnimationFrame(frame);
    const rawMs = now - last;
    let dt = Math.min(0.05, rawMs / 1000);
    const dtR = Math.min(0.5, rawMs / 1000);
    last = now;
    if (!paused && rawMs > 0) frameMs = frameMs * 0.8 + rawMs * 0.2;
    if (paused) dt = 0;

    if (!paused) {
      if (!REDUCED) t += dt;
      const sy = window.scrollY !== undefined ? window.scrollY : 0;
      targetP = clamp(sy / Hseg, 0, MAX_P);
      p = damp(p, targetP, 5.2, dtR);
      if (Math.abs(p - targetP) < 0.0004) p = targetP;
      pointer.sx = damp(pointer.sx, pointer.x, 3.0, dtR);
      pointer.sy = damp(pointer.sy, pointer.y, 3.0, dtR);
      if (p > 4.0) updateOrbit(dtR);
    }

    if (!frozen) {
      syncUI(p, false);
      const sampled = sampleLights(p);
      updateRelics(p, sampled.accent, dt);
      updateSparks();
      updateParticles(dt, sampled.accent, p);
      applyCamera(p);
      if (gfxPipeline) {
        updateGfxFrame(sampled);
        gfxPipeline.render({
          exposure: sampled.env.exposure, bloom: sampled.env.bloom,
          threshold: sampled.env.threshold, knee: sampled.env.knee, time: sampled.env.time
        });
      } else {
        Post.render(sampled.env);
      }
    }

    frames++;
    if (ready) {
      if (!el.loader.classList.contains('done')) {
        el.loader.classList.add('done');
        document.body.classList.add('is-ready');
        setLoaderProgress(1);
        readyAt = now;
      }
      intro = clamp((now - readyAt) / 2300, 0, 1);
    }
    if (el.bar) el.bar.style.width = (p / MAX_P * 100).toFixed(2) + '%';
  }

  /* ---------------------------------------------------------------- 부트 */
  initOrbit(true);
  resize();

  window.__relic = {
    ready: false,
    gfx: GFX,
    gfxPipeline: gfxPipeline,
    tightShadow: tightShadow,
    contactShadows: contactShadows,
    rimHandles: rimHandles,
    go: function (i) { go(i, true); },
    goSmooth: function (i) { go(i, false); },
    chapter: function () { return p; },
    pause: function (v) { paused = !!v; frozen = false; },
    freeze: function (n) {
      paused = true; frozen = false;
      const start = frames;
      const need = n || 2;
      (function tick() { if (frames - start >= need) frozen = true; else setTimeout(tick, 50); })();
    },
    thaw: function () { frozen = false; paused = false; },
    setUI: function (show) { document.body.classList.toggle('ui-off', !show); },
    setTime: function (sec) { t = sec; },
    focus: function (key) { focusRelic(key); },
    project: function (key) {
      const r = relics[key];
      if (!r) return null;
      const v = r.center.clone().project(cam);
      return { x: (v.x + 1) * 0.5 * window.innerWidth, y: (1 - v.y) * 0.5 * window.innerHeight, z: v.z };
    },
    ui: function () { return { caption: captionKey, captionShown: el.caption ? el.caption.classList.contains('show') : false, chapter: lastIdx }; },
    unfocus: unfocus,
    reset: resetOrbit,
    wait: function (n) {
      return new Promise(function (res) {
        const start = frames;
        (function chk() { if (frames - start >= (n || 1)) res(frames); else setTimeout(chk, 50); })();
      });
    },
    stats: function () {
      const out = { p: p, targetP: targetP, t: +t.toFixed(2), frames: frames, frameMs: Math.round(frameMs), ready: ready, intro: +intro.toFixed(3), webgl2: renderer.capabilities.isWebGL2, post: gfxPipeline ? gfxPipeline.info() : Post.info(), gfx: GFX ? GFX.info() : null, tightShadow: tightShadow ? tightShadow.info() : null, fov: cam.fov, cam: cam.position.toArray(), tgt: camTgt.toArray(), relics: {} };
      if (GFX) {
        out.contactShadows = Object.keys(contactShadows).map(function (k) {
          const cs = contactShadows[k];
          return { key: k, visible: cs.visible, opacity: +cs.material.uniforms.uOpacity.value.toFixed(3), pos: cs.position.toArray(), size: [cs.scale.x, cs.scale.y] };
        });
        out.rims = Object.keys(rimHandles).map(function (k) { const i = rimHandles[k].info(); return { key: k, color: i.color, strength: +i.strength.toFixed(3), materials: i.materials, compiled: i.compiledShaders }; });
        out.gfxTier = GFX.tier.tier;
      }
      RELIC_KEYS.forEach(function (k) {
        const r = relics[k];
        if (r) out.relics[k] = { visible: r.root.visible, reveal: +r.reveal.toFixed(3), focus: +r.focus.toFixed(3), y: +r.anim.position.y.toFixed(3) };
      });
      out.calls = renderer.info.render.calls;
      out.triangles = renderer.info.render.triangles;
      return out;
    }
  };

  setLoaderProgress(0.04);

  loadModels().then(function () {
    // After: 모든 텍스처에 Anisotropy Max 일괄 적용
    if (GFX) GFX.applyMaxAnisotropy(scene, renderer);
    // 텍스처·환경맵이 준비될 시간을 준다
    setLoaderProgress(0.92);
    let ticks = 0;
    (function waitReady() {
      ticks++;
      if (ticks < 3) { requestAnimationFrame(waitReady); return; }
      setLoaderProgress(0.97);
      ready = true;
      window.__relic.ready = true;
    })();
  });

  requestAnimationFrame(function (now) { last = now; frame(now); });
})();
