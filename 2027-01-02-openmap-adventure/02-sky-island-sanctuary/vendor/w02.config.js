/* =====================================================================
   w02.config.js — 02 부유 하늘섬 신전 (02-sky-island-sanctuary) · 공양식 설정
   문구는 모두 [대괄호]로 교체 가능합니다.
   ===================================================================== */
window.WORLD_CONFIG = {
  id: 'sky-island-sanctuary',
  version: '3.0',
  dprMax: 1.75,
  fov: 42,
  far: 700,
  exposure: 0.98,
  post: {
    dither: 1.5, contrast: 1.06, saturation: 1.09,
    lift: [0.004, 0.006, 0.010], gain: [1.0, 1.0, 1.0], vignette: 0.13, samples: 2
  },
  background: 0xbfdcf5,

  /* ---------- 하늘: Poly Haven CC0 equirect HDRI (sunflowers_puresky) ---------- */
  sky: {
    url: 'vendor/sky/sky.jpg',
    backgroundIntensity: 1.04,
    grade: {
      exposure: 1.0, contrast: 1.11, saturation: 1.56,
      gain: [0.91, 1.0, 1.11],
      coolShadows: 0.45, warmHighlights: 0.40,
      sunBloom: 0.50, bloomColor: [1.0, 0.93, 0.78], bloomRadius: 0.09,
      horizonGlow: { v: 0.52, rgb: [205, 230, 255], alpha: 0.10 }
    }
  },

  fog: { color: 0xcde4fa, density: 0.0052 },

  light: {
    sunIntensity: 2.15, sunColor: 0xfff4e0,
    hemiSky: 0xcfe8ff, hemiGround: 0xfff1da, hemiIntensity: 0.5,
    ambientIntensity: 0.12, ambientColor: 0xdfeeff
  },

  /* ---------- 지형/배치 ----------
     좌표: y=0 이 신전 광장 대리석 바닥 윗면. +Z 가 시작 지점(남쪽), -Z 가 신전(북쪽). */
  world: {
    terraceY: 0.15,
    mainHalf: 7.55,            // 광장 경계(±m)
    bridge: { x0: -15.25, x1: -7.55, halfW: 0.72, xc: -11.55, halfSpan: 3.7, hump: 0.26 },
    garden: { x0: -19.0, x1: -15.25, halfW: 1.55 },
    islandMain: { url: 'vendor/scene/island_main.glb', pos: [0, -16.05, 0], scale: 1.8, rotY: 0.35 },
    islandGarden: { url: 'vendor/scene/island_garden.glb', pos: [-20.3, -8.35, 0], scale: 1.0, rotY: 3.14159 },
    far: [
      { url: 'vendor/scene/island_ruins.glb', pos: [25.0, -3.2, -11.0], scale: 1.3, rotY: 2.1 },
      { url: 'vendor/scene/island_waterfall.glb', pos: [-7.0, -7.5, -36.0], scale: 1.55, rotY: 0.6 },
      { url: 'vendor/scene/island_small.glb', pos: [-31.0, -5.5, -19.0], scale: 1.7, rotY: 1.0 },
      { url: 'vendor/scene/island_small.glb', pos: [32.0, -9.0, 9.0], scale: 1.4, rotY: 2.6 },
      { url: 'vendor/scene/island_small.glb', pos: [-26.0, -13.0, 17.0], scale: 1.9, rotY: 0.2 },
      { url: 'vendor/scene/island_small.glb', pos: [14.0, -15.0, -40.0], scale: 2.1, rotY: 1.9 }
    ],
    bridgeModel: { url: 'vendor/scene/bridge_arch.glb', pos: [-11.55, -0.32, 0], scale: 1.0, rotY: 0 },
    clouds: [
      { url: 'vendor/scene/cloud_wide.glb', pos: [-44, -14, -58], scale: 1.5, rotY: 0.4 },
      { url: 'vendor/scene/cloud_wide.glb', pos: [42, -16, -64], scale: 1.8, rotY: 2.2 },
      { url: 'vendor/scene/cloud_wide.glb', pos: [62, -19, -16], scale: 2.0, rotY: 1.1 },
      { url: 'vendor/scene/cloud_wide.glb', pos: [-66, -20, -6], scale: 1.9, rotY: 3.0 },
      { url: 'vendor/scene/cloud_wide.glb', pos: [2, -25, -96], scale: 2.4, rotY: 0.9 },
      { url: 'vendor/scene/cloud_wide.glb', pos: [-26, -22, 62], scale: 2.1, rotY: 1.7 },
      { url: 'vendor/scene/cloud_big.glb', pos: [26, -3.5, -52], scale: 8.0, rotY: 0.3 },
      { url: 'vendor/scene/cloud_big.glb', pos: [-34, -5.0, -46], scale: 7.0, rotY: 1.4 },
      { url: 'vendor/scene/cloud_big.glb', pos: [44, -6.5, 22], scale: 8.5, rotY: 2.4 },
      { url: 'vendor/scene/cloud_big.glb', pos: [-46, -7.5, 26], scale: 9.0, rotY: 0.9 },
      { url: 'vendor/scene/cloud_stratus.glb', pos: [-14, -22, -8], scale: 10.0, rotY: 0.2 },
      { url: 'vendor/scene/cloud_stratus.glb', pos: [12, -23, -24], scale: 12.0, rotY: 1.2 },
      { url: 'vendor/scene/cloud_stratus.glb', pos: [4, -24, 14], scale: 11.0, rotY: 2.3 },
      { url: 'vendor/scene/cloud_stratus.glb', pos: [-30, -23, -32], scale: 13.0, rotY: 0.6 },
      { url: 'vendor/scene/cloud_stratus.glb', pos: [30, -22, 6], scale: 11.0, rotY: 3.1 },
      { url: 'vendor/scene/cloud_stratus.glb', pos: [-8, -25, 34], scale: 12.0, rotY: 1.9 },
      { url: 'vendor/scene/cloud_stratus.glb', pos: [18, -24, 40], scale: 12.0, rotY: 0.5 },
      { url: 'vendor/scene/cloud_stratus.glb', pos: [-40, -24, 8], scale: 13.0, rotY: 2.8 }
    ]
  },

  /* ---------- 건축/소품 (모두 로컬 GLB, 이름별 반복 배치) ---------- */
  props: [
    /* 대리석 광장 바닥 4×4 타일 (16장) */
    { url: 'vendor/scene/floor_marble.glb', pos: [-6, 0.14, -6] }, { url: 'vendor/scene/floor_marble.glb', pos: [-2, 0.14, -6] }, { url: 'vendor/scene/floor_marble.glb', pos: [2, 0.14, -6] }, { url: 'vendor/scene/floor_marble.glb', pos: [6, 0.14, -6] },
    { url: 'vendor/scene/floor_marble.glb', pos: [-6, 0.14, -2] }, { url: 'vendor/scene/floor_marble.glb', pos: [-2, 0.14, -2] }, { url: 'vendor/scene/floor_marble.glb', pos: [2, 0.14, -2] }, { url: 'vendor/scene/floor_marble.glb', pos: [6, 0.14, -2] },
    { url: 'vendor/scene/floor_marble.glb', pos: [-6, 0.14, 2] }, { url: 'vendor/scene/floor_marble.glb', pos: [-2, 0.14, 2] }, { url: 'vendor/scene/floor_marble.glb', pos: [2, 0.14, 2] }, { url: 'vendor/scene/floor_marble.glb', pos: [6, 0.14, 2] },
    { url: 'vendor/scene/floor_marble.glb', pos: [-6, 0.14, 6] }, { url: 'vendor/scene/floor_marble.glb', pos: [-2, 0.14, 6] }, { url: 'vendor/scene/floor_marble.glb', pos: [2, 0.14, 6] }, { url: 'vendor/scene/floor_marble.glb', pos: [6, 0.14, 6] },
    /* 공중 정원 대리석 길 (2장) */
    { url: 'vendor/scene/floor_marble.glb', pos: [-17.4, 0.14, 0] },

    /* 기단 벽 (광장 4면) — 지면 틈을 가리는 1.45m 대리석 단 */
    { url: 'vendor/scene/temple_podium.glb', pos: [-6, -1.31, -8.5], scale: [1, 1.42, 1] }, { url: 'vendor/scene/temple_podium.glb', pos: [-2, -1.31, -8.5], scale: [1, 1.42, 1] }, { url: 'vendor/scene/temple_podium.glb', pos: [2, -1.31, -8.5], scale: [1, 1.42, 1] }, { url: 'vendor/scene/temple_podium.glb', pos: [6, -1.31, -8.5], scale: [1, 1.42, 1] },
    { url: 'vendor/scene/temple_podium.glb', pos: [-6, -1.31, 8.5], scale: [1, 1.42, 1], rotY: 3.14159 }, { url: 'vendor/scene/temple_podium.glb', pos: [-2, -1.31, 8.5], scale: [1, 1.42, 1], rotY: 3.14159 }, { url: 'vendor/scene/temple_podium.glb', pos: [2, -1.31, 8.5], scale: [1, 1.42, 1], rotY: 3.14159 }, { url: 'vendor/scene/temple_podium.glb', pos: [6, -1.31, 8.5], scale: [1, 1.42, 1], rotY: 3.14159 },
    { url: 'vendor/scene/temple_podium.glb', pos: [8.5, -1.31, -6], scale: [1, 1.42, 1], rotY: 1.5708 }, { url: 'vendor/scene/temple_podium.glb', pos: [8.5, -1.31, -2], scale: [1, 1.42, 1], rotY: 1.5708 }, { url: 'vendor/scene/temple_podium.glb', pos: [8.5, -1.31, 2], scale: [1, 1.42, 1], rotY: 1.5708 }, { url: 'vendor/scene/temple_podium.glb', pos: [8.5, -1.31, 6], scale: [1, 1.42, 1], rotY: 1.5708 },
    { url: 'vendor/scene/temple_podium.glb', pos: [-8.5, -1.31, -6], scale: [1, 1.42, 1], rotY: -1.5708 }, { url: 'vendor/scene/temple_podium.glb', pos: [-8.5, -1.31, -2], scale: [1, 1.42, 1], rotY: -1.5708 }, { url: 'vendor/scene/temple_podium.glb', pos: [-8.5, -1.31, 2], scale: [1, 1.42, 1], rotY: -1.5708 }, { url: 'vendor/scene/temple_podium.glb', pos: [-8.5, -1.31, 6], scale: [1, 1.42, 1], rotY: -1.5708 },
    /* 정원 길 기단 (동쪽 단일 대리석 발판) */
    { url: 'vendor/scene/temple_podium.glb', pos: [-17.4, -0.86, -2.5], scale: [1, 1.0, 1], rotY: 3.14159 },
    { url: 'vendor/scene/temple_podium.glb', pos: [-17.4, -0.86, 2.5], scale: [1, 1.0, 1] },
    { url: 'vendor/scene/temple_podium.glb', pos: [-19.9, -0.86, 0], scale: [1, 1.0, 1], rotY: 1.5708 },

    /* 신전 (본당) */
    { url: 'vendor/scene/temple.glb', pos: [0, 0.15, -4.2], rotY: 0, collider: { hx: 3.05, hz: 2.05, top: 4.6 }, label: 'temple' },

    /* 회랑 기둥 + 들보 (북 · 동 · 서) */
    { url: 'vendor/scene/column_marble.glb', pos: [-6, 0.15, -7.0], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/column_marble.glb', pos: [-2, 0.15, -7.0], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/column_marble.glb', pos: [2, 0.15, -7.0], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/column_marble.glb', pos: [6, 0.15, -7.0], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/temple_beam.glb', pos: [-4, 0.15, -7.0] }, { url: 'vendor/scene/temple_beam.glb', pos: [0, 0.15, -7.0] }, { url: 'vendor/scene/temple_beam.glb', pos: [4, 0.15, -7.0] },

    { url: 'vendor/scene/column_marble.glb', pos: [7.0, 0.15, -5.4], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/column_marble.glb', pos: [7.0, 0.15, -1.8], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/column_marble.glb', pos: [7.0, 0.15, 1.8], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/column_marble.glb', pos: [7.0, 0.15, 5.4], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/temple_beam.glb', pos: [7.0, 0.15, -3.6], rotY: 1.5708 }, { url: 'vendor/scene/temple_beam.glb', pos: [7.0, 0.15, 0], rotY: 1.5708 }, { url: 'vendor/scene/temple_beam.glb', pos: [7.0, 0.15, 3.6], rotY: 1.5708 },

    { url: 'vendor/scene/column_marble.glb', pos: [-7.0, 0.15, -5.4], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },
    { url: 'vendor/scene/column_marble.glb', pos: [-7.0, 0.15, 5.4], collider: { hx: 0.5, hz: 0.5, top: 5.2 }, label: 'col' },

    /* 서쪽 진입 하늘 아치 */
    { url: 'vendor/scene/sky_arch.glb', pos: [-7.2, 0.15, 0], rotY: 1.5708, scale: [1.7, 1.7, 1.7],
      colliders: [{ dx: 0, dz: 1.42, hx: 0.42, hz: 0.42, top: 4.4 }, { dx: 0, dz: -1.42, hx: 0.42, hz: 0.42, top: 4.4 }], label: 'arch' },

    /* 청동 화로 4기 (Flicker 클립) */
    { url: 'vendor/scene/brazier.glb', pos: [-2.4, 0.15, -1.35], collider: { hx: 0.45, hz: 0.45, top: 1.2 }, label: 'brazier', anim: 'Flicker', flame: true },
    { url: 'vendor/scene/brazier.glb', pos: [2.4, 0.15, -1.35], collider: { hx: 0.45, hz: 0.45, top: 1.2 }, label: 'brazier', anim: 'Flicker', flame: true },
    { url: 'vendor/scene/brazier.glb', pos: [-6.2, 0.15, 1.6], collider: { hx: 0.45, hz: 0.45, top: 1.2 }, label: 'brazier', anim: 'Flicker', flame: true },
    { url: 'vendor/scene/brazier.glb', pos: [-6.2, 0.15, -1.6], collider: { hx: 0.45, hz: 0.45, top: 1.2 }, label: 'brazier', anim: 'Flicker', flame: true },

    /* 월계 깃발 2기 (Wave 클립) */
    { url: 'vendor/scene/banner.glb', pos: [-4.35, 0.15, -1.65], rotY: 0, collider: { hx: 0.42, hz: 0.3, top: 3.5 }, label: 'banner', anim: 'Wave' },
    { url: 'vendor/scene/banner.glb', pos: [4.35, 0.15, -1.65], rotY: 0, collider: { hx: 0.42, hz: 0.3, top: 3.5 }, label: 'banner', anim: 'Wave' },

    /* 부서진 기둥 · 암포라 · 석두상 */
    { url: 'vendor/scene/broken_column.glb', pos: [5.9, 0.15, -1.15], rotY: 0.55, collider: { hx: 1.0, hz: 0.95, top: 2.2 }, label: 'broken' },
    { url: 'vendor/scene/amphora.glb', pos: [-3.75, 0.15, -1.5], rotY: 0.4, collider: { hx: 0.32, hz: 0.32, top: 1.15 }, label: 'amphora' },
    { url: 'vendor/scene/amphora.glb', pos: [3.75, 0.15, -1.5], rotY: 1.2, collider: { hx: 0.32, hz: 0.32, top: 1.15 }, label: 'amphora' }
  ],

  /* ---------- 클릭형 유물 5점 (Raycaster → 슬라이드 드로어) ---------- */
  artifacts: [
    {
      id: 'sundial', no: '[01]', kick: '[성물 · 천문]', title: '[태양 원반]', sub: '[SOLARIUM · 해시계]',
      glb: 'vendor/scene/sundial.glb', pos: [0, 0.15, 1.5], rotY: 0.0,
      hit: { y: 1.05, r: 1.15 }, collider: { hx: 0.5, hz: 0.5, top: 1.75 }, label: 'artifact:sundial',
      accent: '#d99a2b',
      lore: '[정오의 그림자가 가장 짧아지는 순간, 이 원반은 하늘섬 전체에 빛을 내려보낸다고 전해집니다. 눈금은 구름 바다 위의 태양 고도를 재도록 새겨져 있습니다.]',
      facts: [['[위치]', '[신전 정면 중앙]'], ['[재질]', '[백대리석 · 청동]'], ['[기록]', '[그림자 12눈금]']]
    },
    {
      id: 'pool', no: '[02]', kick: '[성물 · 수경]', title: '[하늘 거울 연못]', sub: '[SPECULUM · 반사 연못]',
      glb: 'vendor/scene/pool.glb', pos: [4.9, 0.12, 2.7], rotY: 0.0, anim: 'Ripple',
      hit: { y: 0.35, r: 1.9 }, collider: { hx: 2.05, hz: 2.05, top: 0.25 }, label: 'artifact:pool',
      accent: '#3f9bd6',
      lore: '[바람이 잦아들면 연못은 발밑의 구름 바다를 그대로 비춥니다. 순례자들은 이 물에 비친 하늘을 보고 날씨를 점쳤습니다.]',
      facts: [['[위치]', '[광장 동편]'], ['[수면]', '[잔물결 · 얕음]'], ['[기록]', '[맑은 날 구름이 비침]']]
    },
    {
      id: 'statue', no: '[03]', kick: '[조각 · 기념]', title: '[경기자의 석상]', sub: '[ATHLETA · 경기자]',
      glb: 'vendor/scene/statue_athlete.glb', pos: [-5.2, 1.01, 2.8], rotY: 0.9,
      base: { glb: 'vendor/scene/plinth_square.glb', pos: [-5.2, 0.15, 2.8], rotY: 0.0 },
      hit: { y: 1.1, r: 1.25 }, collider: { hx: 0.68, hz: 0.72, top: 3.2 }, label: 'artifact:statue',
      accent: '#8a7f6a',
      lore: '[매년 하늘섬에서 열린 등반 경기의 우승자를 기리기 위해 세워졌습니다. 오른쪽 어깨의 결손은 오래된 낙뢰 자국으로 남아 있습니다.]',
      facts: [['[위치]', '[광장 서편]'], ['[높이]', '[2.1 m]'], ['[기록]', '[우승자 7대]']]
    },
    {
      id: 'bust', no: '[04]', kick: '[조각 · 왕실]', title: '[여왕의 흉상]', sub: '[REGINA · 여왕]',
      glb: 'vendor/scene/bust_queen.glb', pos: [-18.6, 1.33, 0], rotY: 1.5708,
      base: { glb: 'vendor/scene/pedestal_round.glb', pos: [-18.6, 0.15, 0], rotY: 0.0 },
      hit: { y: 1.0, r: 1.15 }, collider: { hx: 0.56, hz: 0.56, top: 2.6 }, label: 'artifact:bust',
      accent: '#b08ad6',
      lore: '[공중 정원의 끝자락에 자리한 흉상입니다. 왕관 대신 두른 월계관은 하늘을 다스리지 않고 지켰다는 뜻을 담고 있습니다.]',
      facts: [['[위치]', '[공중 정원]'], ['[높이]', '[1.2 m]'], ['[기록]', '[구름다리 건너편]']]
    },
    {
      id: 'guardian', no: '[05]', kick: '[조각 · 수문]', title: '[수호 석두상]', sub: '[CUSTOS · 문지기]',
      glb: 'vendor/scene/stone_head.glb', pos: [-5.4, 0.15, -4.9], rotY: 0.62, decorative: true,
      hit: { y: 1.4, r: 1.55 }, label: 'artifact:guardian',
      accent: '#5f8f86',
      lore: '[구름다리로 들어서는 길목을 지키는 돌의 얼굴입니다. 눈을 감고 있지만, 밤이 되면 안개 너머를 바라본다는 이야기가 전합니다.]',
      facts: [['[위치]', '[서쪽 길목]'], ['[높이]', '[3.0 m]'], ['[기록]', '[이끼 낀 뿌리 자국]']]
    }
  ],

  /* ---------- VFX (Kenney Particle Pack CC0 PNG) ---------- */
  vfx: {
    base: 'vendor/vfx/',
    glow: 'glow.png', spark: 'spark.png', smoke: 'smoke_atlas.png', flame: 'flame_atlas.png',
    motes: { count: 120, box: { x: [-9, 9], y: [0.4, 5.2], z: [-8, 8] }, tex: 'glow', size: 0.085, opacity: 0.34, color: 0xfff2c8, additive: true, hdr: 1.0, twinkle: true },
    sparkles: { count: 34, box: { x: [-10, 9], y: [0.7, 6.0], z: [-9, 8] }, tex: 'spark', size: 0.125, opacity: 0.5, color: 0xffffff, additive: true, hdr: 1.15, twinkle: true }
  },

  /* ---------- 카메라 ---------- */
  camera: {
    fov: 42, yaw: 0.30, pitch: 0.205, dist: 7.0,
    minDist: 2.6, maxDist: 12.0, minPitch: 0.07, maxPitch: 1.05,
    springPull: 0.4, minClearance: 0.85, focusH: 1.5
  },

  /* ---------- 주인공 ---------- */
  hero: {
    url: 'vendor/models/hero.glb', scale: 0.9, start: [0, 5.6], startYaw: 3.14159,
    radius: 0.34, walkSpeed: 2.0, runSpeed: 4.7, clickSpeed: 2.3, turnRate: 8.0,
    faceGateDot: 0.9, jumpV: 4.6, gravity: 11.5
  },

  /* ---------- UI 문구 (모두 [대괄호] 공양식) ---------- */
  texts: {
    brandTitle: '[하늘섬 신전]',
    brandSub: '[SANCTUARIA CAELI · 02]',
    zoneMain: '[성역 광장]',
    zoneBridge: '[구름다리]',
    zoneGarden: '[공중 정원]',
    found: '[발견 {n} / {total}]',
    loading: '[하늘섬으로 향하는 중…]',
    loadingSub: '[구름 바다 위 대리석 신전을 펼치는 중]',
    hint: '[WASD · 방향키] [이동]　[드래그] [시점]　[휠] [확대]　[바닥 클릭] [이동]　[유물 클릭] [열람]',
    hintMobile: '[바닥 탭] [이동]　[드래그] [시점]　[유물 탭] [열람]',
    drawerClose: '[닫기]',
    drawerPrev: '[이전 유물]',
    drawerNext: '[다음 유물]',
    drawerIndex: '[유물 {i} / {n}]',
    drawerFoundTag: '[기록 열람]',
    moveHint: '[그곳으로 이동합니다]',
    foot: '[CC0 · Poly Haven HDRI · Grab3D · Carve · Kenney VFX]'
  }
};
