/* =====================================================================
   w02.config.js — 02 부유 하늘섬 신전 (02-sky-island-sanctuary) · v4.0 실사 PBR 리메이크
   문구는 모두 [대괄호]로 교체 가능합니다.
   에셋: Poly Haven CC0 (HDRI · PBR 텍스처 · GLB) + CC0 리깅 캐릭터 + Kenney CC0 VFX
   ===================================================================== */
window.WORLD_CONFIG = {
  id: 'sky-island-sanctuary',
  version: '5.0',
  dprMax: 1.75,
  mobile: { dprMax: 1.45, shadowMap: 1024, postSamples: 1 },
  fov: 42,
  far: 980,
  exposure: 1.12,
  post: {
    dither: 1.5, contrast: 1.10, saturation: 1.32,
    lift: [0.0, 0.002, 0.011], gain: [1.022, 1.0, 0.978], vignette: 0.16, samples: 2,
    bloom: 0.26, bloomThresh: 0.86
  },
  background: 0xbfdcf5,

  /* ---------- 하늘: Poly Haven sunflowers_puresky HDR → 2048×1024 equirect(구름 바다 합성) → PMREM IBL ---------- */
  sky: {
    url: 'vendor/sky/sky.jpg',
    bgUrl: 'vendor/sky/sky_4k.jpg',
    backgroundIntensity: 0.88,
    backgroundContrast: 1.20
  },

  /* Pass A: 층별 대기 안개 — 따뜻한 크림-세룰리안 안개(근경 선명 · 중·원경 하늘빛 원근) */
  fog: { color: 0xd3e1f0, density: 0.0025 },

  /* Pass A: 골든아워 키 라이트(el ~26°) #FFE5B4 + 하늘빛 #98C7F5 / 대리석 바운스 #DFC49C 헤미스피어 */
  light: {
    sunIntensity: 4.0, sunColor: 0xffe5b4,
    hemiSky: 0x98c7f5, hemiGround: 0xdfc49c, hemiIntensity: 0.58,
    ambientIntensity: 0.06, ambientColor: 0xcde6ff,
    pointLights: [
      { pos: [0, 2.15, -7.1], color: 0xffb469, intensity: 16, distance: 11, decay: 2.0, flicker: 0.18 }
    ]
  },

  /* ---------- 지형/배치 ---------- */
  world: {
    surfaceY: 0,
    plazaR: 9.9, floorR: 11.2, rimR: 12.0,
    temple: { x0: -4.9, x1: 4.9, z0: -9.4, z1: -4.6, top: 0.54, stepW: 3.3, stepZ0: -4.6, stepZ1: -3.1 },
    bridge: { x0: -15.85, x1: -9.9, halfW: 0.72, xc: -13.35, halfSpan: 2.45, hump: 0.20, deckX0: -15.85, deckX1: -10.95 },
    garden: { cx: -19.6, cz: 0, rWalk: 3.9, rVis: 4.35 }
  },

  /* ---------- PBR 텍스처 재질 (vendor/tex · Poly Haven CC0, 512px/ARM 256px) ---------- */
  texBase: 'vendor/tex/',
  mats: {
    floor:  { diff: 'marble_tiles_diff.jpg',          nor: 'marble_tiles_nor.jpg',          arm: 'marble_tiles_arm.jpg',          tile: 2.7, rough: 1.0, nScale: 0.9, env: 0.85, tint: 0xf0f4ff },
    mosaic: { diff: 'marble_mosaic_tiles_diff.jpg',   nor: 'marble_mosaic_tiles_nor.jpg',   arm: 'marble_mosaic_tiles_arm.jpg',   tile: 2.2, rough: 1.0, nScale: 1.05, env: 0.90, tint: 0xfff5ea },
    marble: { diff: 'marble_01_diff.jpg',             nor: 'marble_01_nor.jpg',             arm: 'marble_01_arm.jpg',             tile: 1.5, rough: 1.0, nScale: 0.8, env: 0.95, tint: 0xfffcf4 },
    block:  { diff: 'white_sandstone_bricks_diff.jpg', nor: 'white_sandstone_bricks_nor.jpg', arm: 'white_sandstone_bricks_arm.jpg', tile: 2.0, rough: 1.0, nScale: 1.1, env: 0.75, tint: 0xfff8ee },
    cobble: { diff: 'cobblestone_floor_08_diff.jpg',  nor: 'cobblestone_floor_08_nor.jpg',  arm: 'cobblestone_floor_08_arm.jpg',  tile: 2.0, rough: 1.0, nScale: 1.1, env: 0.75, tint: 0xe6edfd },
    grass:  { diff: 'leafy_grass_diff.jpg',           nor: 'leafy_grass_nor.jpg',           arm: 'leafy_grass_arm.jpg',           tile: 2.4, rough: 1.0, nScale: 1.0, env: 0.50, tint: 0xc9e8a8 },
    rimrock: { diff: 'white_sandstone_bricks_diff.jpg', nor: 'white_sandstone_bricks_nor.jpg', arm: 'white_sandstone_bricks_arm.jpg', tile: 2.0, rough: 1.0, nScale: 1.1, env: 0.55, tint: 0xb4b6ae }
  },

  /* ---------- 건축 (실제 PBR 재질을 입힌 석조 성역: 신전 · 회랑 · 개선문 · 구름다리 · 제단) ---------- */
  arch: [
    /* ===== 성역 광장 바닥 ===== */
    { t: 'disc', mat: 'floor', r: 11.2, x: 0, z: 0, y: 0.0 },
    /* Round 6: 섬 하부 밀봉 캡 — 바닥 원판 아래(y -0.045)를 암반 색 석조로 덮어 아래에서 올려다봐도 틈·타일 천장 없음 */
    { t: 'disc', mat: 'rimrock', r: 11.96, x: 0, z: 0, y: -0.045 },
    { t: 'ring', mat: 'block', r0: 11.2, r1: 12.0, y: 0.03 },
    { t: 'skirt', mat: 'rimrock', x: 0, z: 0, r: 12.0, y0: -0.70, y1: 0.03 },
    { t: 'disc', mat: 'mosaic', r: 2.75, x: 0, z: 0, y: 0.014 },
    { t: 'ring', mat: 'marble', r0: 2.75, r1: 3.02, y: 0.018 },

    /* ===== 신전 (북쪽, 제단 성소) ===== */
    { t: 'box', mat: 'block', x: 0, y: 0.14, z: -7.0, w: 9.8, h: 0.52, d: 4.8 },
    { t: 'box', mat: 'marble', x: 0, y: 0.47, z: -7.0, w: 9.96, h: 0.14, d: 4.96 },
    { t: 'step', mat: 'marble', x: 0, zPodium: -4.6, w: 6.6, run: 0.5, rise: 0.18, n: 3 },
    /* 전면 회랑 기둥 6기 */
    { t: 'column', mat: 'marble', x: -4.35, y: 0.54, z: -5.0, h: 3.62, r: 0.31, flutes: 20, collide: { hx: 0.36, hz: 0.36, top: 4.16, baseY: 0.54, label: 'col' } },
    { t: 'column', mat: 'marble', x: -2.61, y: 0.54, z: -5.0, h: 3.62, r: 0.31, flutes: 20, collide: { hx: 0.36, hz: 0.36, top: 4.16, baseY: 0.54, label: 'col' } },
    { t: 'column', mat: 'marble', x: -0.87, y: 0.54, z: -5.0, h: 3.62, r: 0.31, flutes: 20, collide: { hx: 0.36, hz: 0.36, top: 4.16, baseY: 0.54, label: 'col' } },
    { t: 'column', mat: 'marble', x: 0.87, y: 0.54, z: -5.0, h: 3.62, r: 0.31, flutes: 20, collide: { hx: 0.36, hz: 0.36, top: 4.16, baseY: 0.54, label: 'col' } },
    { t: 'column', mat: 'marble', x: 2.61, y: 0.54, z: -5.0, h: 3.62, r: 0.31, flutes: 20, collide: { hx: 0.36, hz: 0.36, top: 4.16, baseY: 0.54, label: 'col' } },
    { t: 'column', mat: 'marble', x: 4.35, y: 0.54, z: -5.0, h: 3.62, r: 0.31, flutes: 20, collide: { hx: 0.36, hz: 0.36, top: 4.16, baseY: 0.54, label: 'col' } },
    /* 벽체 */
    { t: 'box', mat: 'block', x: -4.62, y: 2.48, z: -7.15, w: 0.36, h: 3.88, d: 4.5, collide: { hx: 0.18, hz: 2.25, top: 4.42, baseY: 0.54, label: 'wall' } },
    { t: 'box', mat: 'block', x: 4.62, y: 2.48, z: -7.15, w: 0.36, h: 3.88, d: 4.5, collide: { hx: 0.18, hz: 2.25, top: 4.42, baseY: 0.54, label: 'wall' } },
    { t: 'box', mat: 'block', x: 0, y: 2.48, z: -9.2, w: 9.6, h: 3.88, d: 0.4, collide: { hx: 4.8, hz: 0.2, top: 4.42, baseY: 0.54, label: 'wall' } },
    /* 엔타블라처 · 박공 · 지붕 */
    { t: 'entablature', mat: 'marble', x: 0, y: 4.16, z: -5.0, len: 10.3, depth: 1.08, axis: 'x', collide: { hx: 5.15, hz: 0.54, top: 4.86, baseY: 4.16, label: 'beam' } },
    { t: 'entablature', mat: 'marble', x: -4.62, y: 4.16, z: -7.15, len: 4.5, depth: 0.62, axis: 'z' },
    { t: 'entablature', mat: 'marble', x: 4.62, y: 4.16, z: -7.15, len: 4.5, depth: 0.62, axis: 'z' },
    { t: 'entablature', mat: 'marble', x: 0, y: 4.16, z: -9.2, len: 9.6, depth: 0.62, axis: 'x' },
    { t: 'pediment', mat: 'marble', x: 0, y: 4.86, z0: -4.78, thick: 0.34, halfW: 5.15, height: 1.42 },
    { t: 'pediment', mat: 'marble', x: 0, y: 4.86, z0: -9.62, thick: 0.34, halfW: 5.15, height: 1.42 },
    { t: 'roof', mat: 'marble', x: 0, yEave: 4.86, yRidge: 6.28, halfW: 5.35, z0: -9.62, z1: -4.44, thick: 0.20 },
    /* 제단 탁자 */
    { t: 'box', mat: 'block', x: 0, y: 0.94, z: -8.25, w: 2.3, h: 0.80, d: 0.92, collide: { hx: 1.25, hz: 0.54, top: 1.46, baseY: 0.54, label: 'altar' } },
    { t: 'box', mat: 'marble', x: 0, y: 1.39, z: -8.25, w: 2.52, h: 0.10, d: 1.06 },
    /* 수호 석상 대좌 2기 · 천마 대좌 · 흉상 대좌 */
    { t: 'plinth', mat: 'marble', x: -4.55, z: -3.35, y: 0, w: 1.75, h: 1.0, d: 1.75, collide: { hx: 0.92, hz: 0.92, top: 1.0, label: 'plinth' } },
    { t: 'plinth', mat: 'marble', x: 4.55, z: -3.35, y: 0, w: 1.75, h: 1.0, d: 1.75, collide: { hx: 0.92, hz: 0.92, top: 1.0, label: 'plinth' } },
    { t: 'plinth', mat: 'marble', x: 5.3, z: 2.9, y: 0, w: 1.55, h: 0.95, d: 1.55, collide: { hx: 0.82, hz: 0.82, top: 0.95, label: 'plinth' } },
    { t: 'plinth', mat: 'marble', x: -20.45, z: 0.35, y: 0, w: 0.74, h: 1.16, d: 0.74, collide: { hx: 0.41, hz: 0.41, top: 1.16, label: 'plinth' } },

    /* ===== 동쪽 공중 회랑 ===== */
    { t: 'column', mat: 'marble', x: 8.20, y: 0, z: -4.6, h: 3.62, r: 0.32, flutes: 20, collide: { hx: 0.40, hz: 0.40, top: 3.62, label: 'col' } },
    { t: 'column', mat: 'marble', x: 8.20, y: 0, z: -2.3, h: 3.62, r: 0.32, flutes: 20, collide: { hx: 0.40, hz: 0.40, top: 3.62, label: 'col' } },
    { t: 'column', mat: 'marble', x: 8.20, y: 0, z: 0, h: 3.62, r: 0.32, flutes: 20, collide: { hx: 0.40, hz: 0.40, top: 3.62, label: 'col' } },
    { t: 'column', mat: 'marble', x: 8.20, y: 0, z: 2.3, h: 3.62, r: 0.32, flutes: 20, collide: { hx: 0.40, hz: 0.40, top: 3.62, label: 'col' } },
    { t: 'column', mat: 'marble', x: 8.20, y: 0, z: 4.6, h: 3.62, r: 0.32, flutes: 20, collide: { hx: 0.40, hz: 0.40, top: 3.62, label: 'col' } },
    { t: 'entablature', mat: 'marble', x: 8.20, y: 3.62, z: 0, len: 10.5, depth: 0.96, axis: 'z', collide: { hx: 0.48, hz: 5.25, top: 4.28, baseY: 3.62, label: 'beam' } },
    { t: 'balustrade', mat: 'marble', x: 10.15, y: 0, z: 0, len: 8.6, axis: 'z', collide: { hx: 0.16, hz: 4.3, top: 0.96, label: 'rail' } },

    /* ===== 서쪽 개선문 + 구름다리 ===== */
    { t: 'arch', mat: 'block', trim: 'marble', x: -10.55, z: 0, y: 0, rotY: 1.5708, W: 4.2, H: 4.45, openW: 2.2, pierH: 2.95, thick: 0.95,
      collide: [{ dx: 0, dz: 1.6, hx: 0.5, hz: 0.5, top: 4.6, label: 'arch' }, { dx: 0, dz: -1.6, hx: 0.5, hz: 0.5, top: 4.6, label: 'arch' }] },
    { t: 'bridgeDeck', mat: 'cobble', x0: -15.85, x1: -10.95, halfW: 1.0, yOff: 0.004 },
    { t: 'bridgeArch', mat: 'block', x: -13.35, z: 0, y: -0.14, halfLen: 2.5, thick: 1.72 },
    { t: 'parapet', mat: 'block', cap: 'block', x0: -15.85, x1: -11.0, z: 0.97, thick: 0.20, h: 0.52,
      collide: [{ x: -15.0, hx: 0.85, hz: 0.10, top: 1.05 }, { x: -13.35, hx: 0.85, hz: 0.10, top: 1.25 }, { x: -11.7, hx: 0.7, hz: 0.10, top: 1.05 }] },
    { t: 'parapet', mat: 'block', cap: 'block', x0: -15.85, x1: -11.0, z: -0.97, thick: 0.20, h: 0.52,
      collide: [{ x: -15.0, hx: 0.85, hz: 0.10, top: 1.05 }, { x: -13.35, hx: 0.85, hz: 0.10, top: 1.25 }, { x: -11.7, hx: 0.7, hz: 0.10, top: 1.05 }] },

    /* ===== 공중 정원 (서쪽 이슬) ===== */
    { t: 'disc', mat: 'grass', r: 4.35, x: -19.6, z: 0, y: -0.03 },
    { t: 'disc', mat: 'rimrock', r: 4.34, x: -19.6, z: 0, y: -0.05 },
    { t: 'skirt', mat: 'rimrock', x: -19.6, z: 0, r: 4.35, y0: -0.55, y1: -0.03 },
    { t: 'disc', mat: 'cobble', r: 2.3, x: -18.35, z: 0, y: 0.0 },
    { t: 'box', mat: 'cobble', x: -16.0, y: -0.02, z: 0, w: 0.75, h: 0.07, d: 1.9 },
    { t: 'post', mat: 'marble', x: -16.55, z: 1.42, w: 0.3, h: 0.9, collide: { hx: 0.17, hz: 0.17, top: 0.9, label: 'post' } },
    { t: 'post', mat: 'marble', x: -16.55, z: -1.42, w: 0.3, h: 0.9, collide: { hx: 0.17, hz: 0.17, top: 0.9, label: 'post' } },

    /* 남쪽 광장 등주 2기 · 청동 호리병 대좌 2기 */
    { t: 'post', mat: 'marble', x: -5.5, z: 9.3, w: 0.36, h: 1.1, collide: { hx: 0.2, hz: 0.2, top: 1.1, label: 'post' } },
    { t: 'post', mat: 'marble', x: 5.5, z: 9.3, w: 0.36, h: 1.1, collide: { hx: 0.2, hz: 0.2, top: 1.1, label: 'post' } },
    { t: 'plinth', mat: 'marble', x: -7.9, z: 6.9, y: 0, w: 0.8, h: 0.95, d: 0.8, collide: { hx: 0.45, hz: 0.45, top: 0.95, label: 'plinth' } },
    { t: 'plinth', mat: 'marble', x: 7.9, z: 6.9, y: 0, w: 0.8, h: 0.95, d: 0.8, collide: { hx: 0.45, hz: 0.45, top: 0.95, label: 'plinth' } },

    /* ===== 먼 하늘섬 유적 ===== */
    { t: 'disc', mat: 'grass', r: 5.2, x: -27.5, z: -31, y: -1.2 },
    { t: 'skirt', mat: 'rimrock', x: -27.5, z: -31, r: 5.2, y0: -1.5, y1: -1.2 },
    { t: 'column', mat: 'marble', x: -29.1, y: -1.2, z: -32.6, h: 3.6, r: 0.34, flutes: 20, far: true },
    { t: 'column', mat: 'marble', x: -27.5, y: -1.2, z: -32.6, h: 3.6, r: 0.34, flutes: 20, far: true },
    { t: 'column', mat: 'marble', x: -25.9, y: -1.2, z: -32.6, h: 3.6, r: 0.34, flutes: 20, far: true },
    { t: 'entablature', mat: 'marble', x: -27.5, y: 2.4, z: -32.6, len: 4.6, depth: 0.86, axis: 'x', far: true },
    { t: 'disc', mat: 'grass', r: 4.0, x: 27, z: -21, y: -1.2 },
    { t: 'skirt', mat: 'rimrock', x: 27, z: -21, r: 4.0, y0: -1.52, y1: -1.2 },
    { t: 'disc', mat: 'grass', r: 5.2, x: 23, z: 23, y: -5.5 },
    { t: 'skirt', mat: 'rimrock', x: 23, z: 23, r: 5.2, y0: -5.9, y1: -5.5 },
    { t: 'disc', mat: 'grass', r: 3.8, x: -26, z: 23, y: -3.5 },
    { t: 'skirt', mat: 'rimrock', x: -26, z: 23, r: 3.8, y0: -3.85, y1: -3.5 },
    { t: 'disc', mat: 'grass', r: 4.6, x: 4, z: -34, y: -1.0 },
    { t: 'skirt', mat: 'rimrock', x: 4, z: -34, r: 4.6, y0: -1.32, y1: -1.0 },
    /* 남쪽 먼 하늘섬 2기 */
    { t: 'disc', mat: 'grass', r: 4.2, x: 1, z: 35, y: 1.2 },
    { t: 'skirt', mat: 'rimrock', x: 1, z: 35, r: 4.2, y0: 0.85, y1: 1.2 },
    { t: 'disc', mat: 'grass', r: 3.4, x: -14, z: 30, y: 0.2 },
    { t: 'skirt', mat: 'rimrock', x: -14, z: 30, r: 3.4, y0: -0.15, y1: 0.2 }
  ],

  /* ---------- GLB 원점 보정 (모델 로컬 XZ 중심이 원점이 아닌 식생: 중심을 노드 원점에 맞춤) ---------- */
  pivotFix: {
    'vendor/scene/shrub_03.glb': [0.61, 0.005],
    'vendor/scene/fern_02.glb': [0.455, 0.44]
  },

  /* ---------- GLB 배치 (모두 Poly Haven CC0 PBR 모델) ---------- */
  props: [
    /* 수호 석상 쌍둥이 (동쪽) */
    { url: 'vendor/scene/gothic_statue.glb', pos: [4.55, 1.0, -2.88], scale: 1.15, rotY: 0, collider: { hx: 0.72, hz: 0.72, top: 3.0, baseY: 1.0, label: 'statue' } },
    /* 제단 위 제기 (청동 성배 · 청동 호리병) */
    { url: 'vendor/scene/brass_goblets.glb', pos: [0.72, 1.44, -8.25], scale: 1.5, rotY: 0.4 },
    { url: 'vendor/scene/brass_vase_02.glb', pos: [-0.66, 1.44, -8.25], scale: 1.35, rotY: 0.9 },
    /* 신전 기단 위 청동 호리병 2기 */
    { url: 'vendor/scene/brass_vase_02.glb', pos: [-3.95, 0.54, -6.2], scale: 1.5, rotY: 0.2, collider: { hx: 0.2, hz: 0.2, top: 1.36, baseY: 0.54, label: 'vase' } },
    { url: 'vendor/scene/brass_vase_02.glb', pos: [3.95, 0.54, -6.2], scale: 1.5, rotY: 1.2, collider: { hx: 0.2, hz: 0.2, top: 1.36, baseY: 0.54, label: 'vase' } },
    /* 회랑 · 신전 처마에 사슬로 매단 청동 유등 */
    { url: 'vendor/scene/brass_diya_lantern.glb', pos: [8.20, 2.78, -3.45], scale: 2.2 },
    { url: 'vendor/scene/brass_diya_lantern.glb', pos: [8.20, 2.78, -1.15], scale: 2.2 },
    { url: 'vendor/scene/brass_diya_lantern.glb', pos: [8.20, 2.78, 1.15], scale: 2.2 },
    { url: 'vendor/scene/brass_diya_lantern.glb', pos: [8.20, 2.78, 3.45], scale: 2.2 },
    { url: 'vendor/scene/brass_diya_lantern.glb', pos: [-1.74, 3.17, -5.0], scale: 2.6 },
    { url: 'vendor/scene/brass_diya_lantern.glb', pos: [1.74, 3.17, -5.0], scale: 2.6 },
    /* 구름다리 · 정원 입구 · 남쪽 광장 나무 등 */
    { url: 'vendor/scene/wooden_lantern_01.glb', pos: [-15.4, 0.595, 0.97], scale: 1.55, rotY: 0.25 },
    { url: 'vendor/scene/wooden_lantern_01.glb', pos: [-15.4, 0.595, -0.97], scale: 1.55, rotY: -0.25 },
    { url: 'vendor/scene/wooden_lantern_01.glb', pos: [-16.55, 0.985, 1.42], scale: 1.55, rotY: 0.15 },
    { url: 'vendor/scene/wooden_lantern_01.glb', pos: [-16.55, 0.985, -1.42], scale: 1.55, rotY: -0.15 },
    { url: 'vendor/scene/wooden_lantern_01.glb', pos: [-5.5, 1.13, 9.3], scale: 1.6, rotY: 0.2 },
    { url: 'vendor/scene/wooden_lantern_01.glb', pos: [5.5, 1.13, 9.3], scale: 1.6, rotY: -0.2 },
    /* 남쪽 광장 대좌 위 청동 호리병 2기 */
    { url: 'vendor/scene/brass_vase_02.glb', pos: [-7.9, 0.95, 6.9], scale: 1.8, rotY: 0.5, collider: { hx: 0.5, hz: 0.5, top: 1.9, baseY: 0, label: 'vase' } },
    { url: 'vendor/scene/brass_vase_02.glb', pos: [7.9, 0.95, 6.9], scale: 1.8, rotY: 1.3, collider: { hx: 0.5, hz: 0.5, top: 1.9, baseY: 0, label: 'vase' } },
    /* 공중 정원 도자기 */
    { url: 'vendor/scene/antique_ceramic_vase_01.glb', pos: [-17.25, -0.02, 1.8], scale: 1.6, rotY: 0.5, collider: { hx: 0.22, hz: 0.22, top: 0.7, label: 'vase' } },
    { url: 'vendor/scene/antique_ceramic_vase_01.glb', pos: [-21.6, -0.02, -1.35], scale: 1.6, rotY: 1.4, collider: { hx: 0.22, hz: 0.22, top: 0.7, label: 'vase' } },

    /* ===== 공중 정원 식생 (Poly Haven PBR 식물 GLB · 섬 가장자리 밖으로 새지 않게 링 반경 안쪽 배치) ===== */
    { url: 'vendor/scene/fern_02.glb', pos: [-18.0, -0.02, -2.2], scale: 1.5, rotY: 0.3 },
    { url: 'vendor/scene/fern_02.glb', pos: [-21.3, -0.02, 2.3], scale: 1.55, rotY: 2.0 },
    { url: 'vendor/scene/fern_02.glb', pos: [-21.9, -0.02, -1.7], scale: 1.45, rotY: 0.8 },
    { url: 'vendor/scene/fern_02.glb', pos: [-17.9, -0.02, 2.1], scale: 1.4, rotY: 2.9 },
    { url: 'vendor/scene/fern_02.glb', pos: [-19.4, -0.02, 2.7], scale: 1.35, rotY: 1.4 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-17.9, -0.02, 2.4], scale: 1.65, rotY: 0.2 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-17.9, -0.02, -2.4], scale: 1.65, rotY: 1.1 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-18.9, -0.02, 2.75], scale: 1.7, rotY: 2.0 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-21.3, -0.02, 2.3], scale: 1.7, rotY: 0.7 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-21.9, -0.02, 1.0], scale: 1.65, rotY: 1.6 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-22.4, -0.02, 0.0], scale: 1.7, rotY: 2.9 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-21.5, -0.02, -1.9], scale: 1.7, rotY: 0.5 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-19.0, -0.02, -2.7], scale: 1.7, rotY: 1.8 },

    /* ===== 새로 들인 Poly Haven 꽃·화분 식생 ===== */
    { url: 'vendor/scene/periwinkle_plant.glb', pos: [-20.6, -0.02, -2.4], scale: 1.5, rotY: 0.4 },
    { url: 'vendor/scene/periwinkle_plant.glb', pos: [-17.6, -0.02, -1.7], scale: 1.45, rotY: 1.8 },
    { url: 'vendor/scene/flower_gazania.glb', pos: [-21.6, -0.02, 0.4], scale: 1.6, rotY: 0.9 },
    { url: 'vendor/scene/flower_gazania.glb', pos: [-18.2, -0.02, 2.2], scale: 1.5, rotY: 2.2 },
    { url: 'vendor/scene/flower_empodium.glb', pos: [-19.5, -0.02, 3.2], scale: 1.5, rotY: 0.6 },
    { url: 'vendor/scene/flower_empodium.glb', pos: [-22.3, -0.02, -1.1], scale: 1.5, rotY: 1.9 },
    { url: 'vendor/scene/calathea_orbifolia_01.glb', pos: [-22.0, -0.02, 1.6], scale: 1.1, rotY: 0.5 },
    { url: 'vendor/scene/calathea_orbifolia_01.glb', pos: [-18.5, -0.02, -2.5], scale: 1.1, rotY: 2.3 },
    /* 광장·신전 화분 (테라코타 화분 + 흰 화분) */
    { url: 'vendor/scene/potted_plant_02.glb', pos: [-5.6, 0, 6.4], scale: 1.35, rotY: 0.4, collider: { hx: 0.34, hz: 0.34, top: 1.1, baseY: 0, label: 'pot' } },
    { url: 'vendor/scene/potted_plant_02.glb', pos: [5.6, 0, 6.4], scale: 1.35, rotY: 2.1, collider: { hx: 0.34, hz: 0.34, top: 1.1, baseY: 0, label: 'pot' } },
    { url: 'vendor/scene/potted_plant_04.glb', pos: [-3.75, 0.54, -5.7], scale: 2.6, rotY: 0.2, collider: { hx: 0.22, hz: 0.22, top: 1.25, baseY: 0.54, label: 'pot' } },
    { url: 'vendor/scene/potted_plant_04.glb', pos: [3.75, 0.54, -5.7], scale: 2.6, rotY: 1.1, collider: { hx: 0.22, hz: 0.22, top: 1.25, baseY: 0.54, label: 'pot' } },
    { url: 'vendor/scene/potted_plant_04.glb', pos: [8.85, 0, 5.15], scale: 2.8, rotY: 0.5 },
    { url: 'vendor/scene/potted_plant_04.glb', pos: [8.85, 0, -5.15], scale: 2.8, rotY: 1.7 },
    /* 먼 하늘섬 식생 */
    { url: 'vendor/scene/shrub_03.glb', pos: [26.6, -1.2, -20.2], scale: 2.6, rotY: 1.0 },
    { url: 'vendor/scene/shrub_03.glb', pos: [27.6, -1.2, -21.9], scale: 2.4, rotY: 0.4 },
    { url: 'vendor/scene/shrub_03.glb', pos: [-25.4, -3.5, 22.2], scale: 2.6, rotY: 2.2 },
    { url: 'vendor/scene/shrub_03.glb', pos: [22.2, -5.5, 21.8], scale: 3.0, rotY: 0.6 },
    { url: 'vendor/scene/shrub_03.glb', pos: [4.3, -1.0, -33.0], scale: 3.0, rotY: 1.0 },

    /* ===== 하늘섬 절벽 하부 (Poly Haven cliff/mountain GLB, 100% PBR 텍스처) ===== */
    { url: 'vendor/scene/mountainside.glb', pos: [0, -0.29, -0.3], rotX: 3.14159, rotY: 0, scale: [1.9, 1.05, 1.9] },
    /* Round 6: 북쪽 절반 하부 암반 보강(180° 회전 재사용 · 같은 파일 캐시) — 바닥 원판 아래 틈 0 */
    { url: 'vendor/scene/mountainside.glb', pos: [0, -0.29, -6.4], rotX: 3.14159, rotY: 3.14159, scale: [1.85, 1.0, 1.85] },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-8.2, -0.28, -6.4], rotX: 2.9, rotY: 0.9, scale: 2.0 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [8.2, -0.17, -6.4], rotX: 3.1, rotY: -0.9, scale: 2.0 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [0, -0.23, -9.4], rotX: 3.0, rotY: 0.0, scale: 2.1 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [9.0, -0.33, 3.6], rotX: 2.8, rotY: -1.9, scale: 1.9 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-9.0, -0.22, 3.6], rotX: 3.0, rotY: 1.9, scale: 1.9 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [0, 0.05, 9.4], rotX: 2.9, rotY: 3.1, scale: 2.0 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [5.0, -0.03, 2.4], rotX: 2.95, rotY: -0.6, scale: 2.2 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-4.8, 0.15, -2.0], rotX: 2.85, rotY: 2.6, scale: 2.2 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-19.6, -0.20, -0.4], rotX: 2.95, rotY: 1.2, scale: 1.7 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-21.3, 0.05, 1.7], rotX: 2.9, rotY: 0.6, scale: 1.5 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-18.0, -0.23, -1.9], rotX: 2.8, rotY: 1.0, scale: 1.35 },
    /* ===== 먼 하늘섬 절벽 하부 (원판 아래를 mountainside + rock_face 암반으로 감싸 부유섬 하체 구성) ===== */
    /* A ruinst (-27.5, -1.2, -31.0) r=5.2 */
    { url: 'vendor/scene/mountainside.glb', pos: [-27.5, -1.32, -31], rotX: 3.14159, rotY: 0.35, scale: [0.87, 0.49, 0.87] },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-26.93, -1.52, -27.4], rotX: 2.94, rotY: 3.14, scale: 1.12 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-23.87, -1.46, -31.32], rotX: 2.97, rotY: 4.69, scale: 1.26 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-26.14, -1.52, -34.37], rotX: 3, rotY: 5.85, scale: 1.17 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-30.77, -1.46, -32.6], rotX: 3.03, rotY: 7.4, scale: 1.28 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-30.41, -1.52, -28.81], rotX: 3.06, rotY: 8.55, scale: 1.22 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-26.51, -2.25, -30.43], rotX: 2.9, rotY: 4.19, scale: 1.45 },
    /* B east (27.0, -1.2, -21.0) r=4.0 */
    { url: 'vendor/scene/mountainside.glb', pos: [27, -1.32, -21], rotX: 3.14159, rotY: 1.13, scale: [0.67, 0.37, 0.67] },
    { url: 'vendor/scene/rock_face_01.glb', pos: [29.27, -1.52, -19.35], rotX: 2.94, rotY: 3.93, scale: 0.86 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [28.8, -1.46, -23.14], rotX: 2.97, rotY: 5.48, scale: 0.97 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [25.91, -1.52, -23.58], rotX: 3, rotY: 6.63, scale: 0.9 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [24.35, -1.46, -20.09], rotX: 3.03, rotY: 8.19, scale: 0.99 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [26.61, -1.52, -18.23], rotX: 3.06, rotY: 9.34, scale: 0.94 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [27.85, -2.01, -21.23], rotX: 2.9, rotY: 4.97, scale: 1.12 },
    /* C se (23.0, -5.5, 23.0) r=5.2 */
    { url: 'vendor/scene/mountainside.glb', pos: [23, -5.62, 23], rotX: 3.14159, rotY: 1.92, scale: [0.87, 0.49, 0.87] },
    { url: 'vendor/scene/rock_face_01.glb', pos: [26.6, -5.82, 22.43], rotX: 2.94, rotY: 4.71, scale: 1.12 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [22.68, -5.76, 19.37], rotX: 2.97, rotY: 6.27, scale: 1.26 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [19.63, -5.82, 21.64], rotX: 3, rotY: 7.42, scale: 1.17 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [21.4, -5.76, 26.27], rotX: 3.03, rotY: 8.97, scale: 1.28 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [25.19, -5.82, 25.91], rotX: 3.06, rotY: 10.12, scale: 1.22 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [23.57, -6.55, 22.01], rotX: 2.9, rotY: 5.76, scale: 1.45 },
    /* D sw (-26.0, -3.5, 23.0) r=3.8 */
    { url: 'vendor/scene/mountainside.glb', pos: [-26, -3.62, 23], rotX: 3.14159, rotY: 2.62, scale: [0.63, 0.35, 0.63] },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-24.25, -3.82, 20.99], rotX: 2.94, rotY: 5.41, scale: 0.82 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-27.88, -3.76, 21.12], rotX: 2.97, rotY: 6.96, scale: 0.92 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-28.53, -3.82, 23.82], rotX: 3, rotY: 8.12, scale: 0.86 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-25.36, -3.76, 25.58], rotX: 3.03, rotY: 9.67, scale: 0.94 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-23.41, -3.82, 23.6], rotX: 3.06, rotY: 10.82, scale: 0.89 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-26.15, -4.27, 22.18], rotX: 2.9, rotY: 6.46, scale: 1.06 },
    /* E north (4.0, -1.0, -34.0) r=4.6 */
    { url: 'vendor/scene/mountainside.glb', pos: [4, -1.12, -34], rotX: 3.14159, rotY: 3.49, scale: [0.77, 0.43, 0.77] },
    { url: 'vendor/scene/rock_face_01.glb', pos: [3.5, -1.32, -37.18], rotX: 2.94, rotY: 6.28, scale: 0.99 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [0.79, -1.26, -33.72], rotX: 2.97, rotY: 7.84, scale: 1.11 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [2.79, -1.32, -31.01], rotX: 3, rotY: 8.99, scale: 1.04 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [6.89, -1.26, -32.59], rotX: 3.03, rotY: 10.54, scale: 1.14 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [6.57, -1.32, -35.94], rotX: 3.06, rotY: 11.69, scale: 1.08 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [3.12, -1.93, -34.51], rotX: 2.9, rotY: 7.33, scale: 1.28 },
    /* F south (1.0, 1.2, 35.0) r=4.2 */
    { url: 'vendor/scene/mountainside.glb', pos: [1, 1.08, 35], rotX: 3.14159, rotY: 4.19, scale: [0.7, 0.39, 0.7] },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-1.22, 0.88, 33.07], rotX: 2.94, rotY: 6.98, scale: 0.91 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-1.08, 0.94, 37.08], rotX: 2.97, rotY: 8.53, scale: 1.01 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [1.91, 0.88, 37.8], rotX: 3, rotY: 9.69, scale: 0.95 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [3.85, 0.94, 34.29], rotX: 3.03, rotY: 11.24, scale: 1.04 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [1.66, 0.88, 32.14], rotX: 3.06, rotY: 12.39, scale: 0.99 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [0.09, 0.35, 35.16], rotX: 2.9, rotY: 8.03, scale: 1.17 },
    /* G ssw (-14.0, 0.2, 30.0) r=3.4 */
    { url: 'vendor/scene/mountainside.glb', pos: [-14, 0.08, 30], rotX: 3.14159, rotY: 4.97, scale: [0.57, 0.32, 0.57] },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-16.37, -0.12, 30.17], rotX: 2.94, rotY: 7.77, scale: 0.73 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-14, -0.06, 32.38], rotX: 2.97, rotY: 9.32, scale: 0.82 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-11.88, -0.12, 31.08], rotX: 3, rotY: 10.47, scale: 0.77 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-12.77, -0.06, 27.96], rotX: 3.03, rotY: 12.03, scale: 0.84 },
    { url: 'vendor/scene/rock_face_01.glb', pos: [-15.26, -0.12, 27.98], rotX: 3.06, rotY: 13.18, scale: 0.8 },
    { url: 'vendor/scene/rock_face_02.glb', pos: [-14.43, -0.49, 30.61], rotX: 2.9, rotY: 8.81, scale: 0.95 },
    /* 남쪽 먼 하늘섬 식생 */
    { url: 'vendor/scene/shrub_03.glb', pos: [1.5, 1.2, 34.6], scale: 3.2, rotY: 0.7 },
    /* Round 6: 허공에 떠 있던 바위 파편 2조각(13,-4.4,-15 · -14.5,-5.2,11.5)은 제거 — 섬 하부를 한 덩어리 암반으로 밀봉 */
    /* Round 6: 제단 옆 보물상자 (보상·탐험 소품) */
    { url: 'vendor/scene/chest_treasure.glb', pos: [3.15, 0.54, -8.3], scale: 1.3, rotY: -0.25, collider: { hx: 0.69, hz: 0.5, top: 1.36, baseY: 0.54, label: 'chest' } }
  ],

  /* ---------- 클릭형 유물 5점 (Raycaster → 슬라이드 드로어) ---------- */
  artifacts: [
    {
      id: 'altar', no: '[01]', kick: '[성물 · 화염]', title: '[꺼지지 않는 제단]', sub: '[ARA SOLIS · 태양 제단]', eduZone: 'E1',
      glb: 'vendor/scene/stone_fire_pit.glb', pos: [0, 0.781, -6.85], rotY: 0.25, scale: 1.25, flame: { y: 0.92, s: 1.25 },
      hit: { y: 1.35, r: 1.35 }, collider: { hx: 0.96, hz: 1.28, top: 1.34, baseY: 0.54, label: 'artifact:altar' },
      accent: '#e08a2e',
      lore: '[신전 중앙의 돌화로에는 하늘섬이 떠 있는 한 불이 꺼지지 않는다고 전해집니다. 순례자들은 이 불 앞에서 구름 바다 너머의 항로를 빌었습니다.]',
      facts: [['[위치]', '[신전 중앙 제단 앞]'], ['[재질]', '[화강암 화로 · 청동 제기]'], ['[기록]', '[태양 고도 43° · 정오에 가장 밝음]']]
    },
    {
      id: 'door', no: '[02]', kick: '[성소 · 문]', title: '[성소의 문]', sub: '[PORTA SANCTI · 성소의 문]', eduZone: 'E1',
      glb: 'vendor/scene/large_castle_door.glb', pos: [0, 0.575, -8.97], rotY: 0, scale: 1.15,
      hit: { y: 2.3, r: 1.55 }, accent: '#8a5a2c',
      lore: '[참나무 판자 두 짝이 반원 아치 안에 맞물린 큰 문입니다. 제단에 불이 오를 때만 열린다고 하며, 문틀의 철못은 구름다리를 건설한 대장장이의 표식입니다.]',
      facts: [['[위치]', '[신전 북벽]'], ['[재질]', '[참나무 · 철못]'], ['[기록]', '[높이 3.5 m · 아치형]']]
    },
    {
      id: 'horse', no: '[03]', kick: '[조각 · 기념]', title: '[천마의 상]', sub: '[EQUUS ALATUS · 천마]', eduZone: 'E1',
      glb: 'vendor/scene/horse_statue_01.glb', pos: [5.3, 0.95, 2.9], rotY: -2.15, scale: 8.2,
      hit: { y: 1.85, r: 1.55 }, collider: { hx: 0.62, hz: 0.62, top: 2.75, baseY: 0.95, label: 'artifact:horse' },
      accent: '#6f86a8',
      lore: '[앞발을 치켜든 백대리석 말 조각입니다. 하늘섬의 창건자가 구름 바다를 가로질러 이곳에 처음 내렸다는 전설을 기려 광장 동편에 세웠습니다.]',
      facts: [['[위치]', '[광장 동편 · 회랑 앞]'], ['[재질]', '[백대리석]'], ['[높이]', '[1.8 m · 대좌 포함 2.8 m]']]
    },
    {
      id: 'guardian', no: '[04]', kick: '[조각 · 수호]', title: '[수호자의 석상]', sub: '[CUSTOS · 문지기]', eduZone: 'E1',
      glb: 'vendor/scene/gothic_statue.glb', pos: [-4.55, 1.0, -2.88], rotY: 0, scale: 1.15,
      hitPos: [-4.55, 2.05, -3.3], hit: { y: 2.05, r: 1.35 }, collider: { hx: 0.72, hz: 0.72, top: 3.0, baseY: 1.0, label: 'artifact:guardian' },
      accent: '#8a8266',
      lore: '[신전 계단 좌우를 지키는 두 사제상 중 하나입니다. 오른손에 긴 지팡이를 쥐고 있으며, 빗물이 스민 자국이 세월의 깊이를 보여 줍니다.]',
      facts: [['[위치]', '[신전 계단 서편 대좌]'], ['[재질]', '[청동 · 석조 대좌]'], ['[높이]', '[2.0 m · 대좌 포함 3.0 m]']]
    },
    {
      id: 'bust', no: '[05]', kick: '[조각 · 흉상]', title: '[하늘의 흉상]', sub: '[REGINA CAELI · 하늘의 여왕]', eduZone: 'E1',
      glb: 'vendor/scene/marble_bust_01.glb', pos: [-20.45, 1.16, 0.35], rotY: 1.15, scale: 2.0,
      hit: { y: 1.72, r: 1.25 }, collider: { hx: 0.42, hz: 0.42, top: 2.3, label: 'artifact:bust' },
      accent: '#9c86c9',
      lore: '[구름다리 건너 공중 정원의 끝자락에 자리한 대리석 흉상입니다. 정원을 가꾼 여왕의 얼굴을 새겼다고 하며, 얼굴이 바람이 부는 쪽을 향하고 있습니다.]',
      facts: [['[위치]', '[공중 정원 · 구름다리 건너편]'], ['[재질]', '[대리석]'], ['[높이]', '[1.0 m · 대좌 포함 2.2 m]']]
    }
  ],

  /* ---------- VFX (Kenney Particle Pack CC0 PNG) ---------- */
  vfx: {
    base: 'vendor/vfx/',
    glow: 'glow.png', spark: 'spark.png', smoke: 'smoke_atlas.png', flame: 'flame_atlas.png',
    motes: { count: 110, box: { x: [-11, 11], y: [0.3, 6.2], z: [-11, 9] }, tex: 'glow', size: 0.075, opacity: 0.30, color: 0xfff0c4, additive: true, hdr: 1.0, twinkle: true },
    sparkles: { count: 30, box: { x: [-12, 10], y: [0.6, 7.0], z: [-10, 9] }, tex: 'spark', size: 0.11, opacity: 0.45, color: 0xffffff, additive: true, hdr: 1.15, twinkle: true }
  },

  /* ---------- 카메라 ---------- */
  camera: {
    fov: 42, yaw: 0.26, pitch: 0.185, dist: 7.4,
    minDist: 2.4, maxDist: 150, minPitch: 0.055, maxPitch: 1.43,
    wheelGain: 0.0017, mobileDist: 8.8,
    overview: { yaw: -0.52, pitch: 0.97, dist: 132 },
    springPull: 0.4, minClearance: 0.85, focusH: 1.42
  },

  /* ---------- 꾸미기 모드(스튜디오 에디터) — 실제 번들 실사 PBR 소품 팔레트 ---------- */
  editor: {
    storageKey: 'sky-sanctuary-layout-v1',
    grid: 0.5, rotSnapDeg: 15, scaleMin: 0.5, scaleMax: 2.5, liftRange: [-1.0, 8.0],
    categories: [
      { id: 'all', name: '[전체]' },
      { id: 'sculpt', name: '[조각]' },
      { id: 'arch', name: '[건축]' },
      { id: 'light', name: '[화로·등불]' },
      { id: 'vessel', name: '[제기·토기]' },
      { id: 'green', name: '[식생]' },
      { id: 'rock', name: '[바위]' }
    ],
    palette: [
      { id: 'statue', cat: 'sculpt', name: '[수호자 석상]', url: 'vendor/scene/gothic_statue.glb', fit: 1.15 },
      { id: 'horse', cat: 'sculpt', name: '[천마의 상]', url: 'vendor/scene/horse_statue_01.glb', fit: 8.2 },
      { id: 'bust', cat: 'sculpt', name: '[하늘의 흉상]', url: 'vendor/scene/marble_bust_01.glb', fit: 2.0 },
      { id: 'column', cat: 'arch', name: '[대리석 기둥]', built: 'column', fit: 1.0 },
      { id: 'bench', cat: 'arch', name: '[대리석 벤치]', built: 'bench', fit: 1.0 },
      { id: 'door', cat: 'arch', name: '[성소의 문]', url: 'vendor/scene/large_castle_door.glb', fit: 1.15 },
      { id: 'firepit', cat: 'light', name: '[돌 화로]', url: 'vendor/scene/stone_fire_pit.glb', fit: 1.25 },
      { id: 'lantern', cat: 'light', name: '[청동 유등]', url: 'vendor/scene/brass_diya_lantern.glb', fit: 2.6 },
      { id: 'woodlamp', cat: 'light', name: '[나무 등불]', url: 'vendor/scene/wooden_lantern_01.glb', fit: 1.6 },
      { id: 'goblet', cat: 'vessel', name: '[청동 성배]', url: 'vendor/scene/brass_goblets.glb', fit: 1.5 },
      { id: 'brassvase', cat: 'vessel', name: '[청동 호리병]', url: 'vendor/scene/brass_vase_02.glb', fit: 1.5 },
      { id: 'vase', cat: 'vessel', name: '[골동품 도자기]', url: 'vendor/scene/antique_ceramic_vase_01.glb', fit: 1.6 },
      { id: 'pot', cat: 'green', name: '[테라코타 화분]', url: 'vendor/scene/potted_plant_02.glb', fit: 1.35 },
      { id: 'potwhite', cat: 'green', name: '[흰 화분]', url: 'vendor/scene/potted_plant_04.glb', fit: 2.6 },
      { id: 'fern', cat: 'green', name: '[고사리]', url: 'vendor/scene/fern_02.glb', fit: 1.2 },
      { id: 'calathea', cat: 'green', name: '[칼라테아]', url: 'vendor/scene/calathea_orbifolia_01.glb', fit: 1.15 },
      { id: 'empodium', cat: 'green', name: '[앵초]', url: 'vendor/scene/flower_empodium.glb', fit: 1.5 },
      { id: 'gazania', cat: 'green', name: '[가자니아]', url: 'vendor/scene/flower_gazania.glb', fit: 1.5 },
      { id: 'periwinkle', cat: 'green', name: '[페리윙클]', url: 'vendor/scene/periwinkle_plant.glb', fit: 1.5 },
      { id: 'shrub', cat: 'green', name: '[관목]', url: 'vendor/scene/shrub_03.glb', fit: 1.8 },
      { id: 'rock1', cat: 'rock', name: '[바위 · 둥근]', url: 'vendor/scene/rock_face_01.glb', fit: 0.5 },
      { id: 'rock2', cat: 'rock', name: '[바위 · 작은]', url: 'vendor/scene/rock_face_02.glb', fit: 0.8 }
    ],
    texts: {
      title: '[꾸미기 스튜디오]', kick: '[DECORATE STUDIO · 02]', close: '[탐험으로]',
      paletteTitle: '[소품 팔레트]', inspectorTitle: '[선택한 소품]', emptyHint: '[팔레트에서 소품을 고른 뒤 바닥을 눌러 놓으세요.]',
      placedHint: '[소품을 눌러 선택 · 끌어서 이동 · 회전 고리를 끌어 회전]',
      undo: '[되돌리기]', redo: '[다시하기]', dup: '[복제]', del: '[삭제]', snap: '[그리드 스냅]',
      x: '[좌우 X]', y: '[높이 Y]', z: '[앞뒤 Z]', rot: '[회전]', scale: '[크기]',
      exportBtn: '[내보내기]', importBtn: '[불러오기]', resetBtn: '[초기화]', resetConfirm: '[한 번 더 누르면 초기화]',
      saved: '[자동 저장됨]', autosave: '[자동 저장]', items: '[놓은 소품 {n}개]', selected: '{name}',
      armed: '{name} — 바닥을 눌러 놓으세요', placed: '{name} 배치', moved: '{name} 이동', rotated: '{name} 회전', scaled: '{name} 크기',
      duped: '{name} 복제', deleted: '{name} 삭제', undoMsg: '[되돌리기]', redoMsg: '[다시하기]', resetDone: '[배치를 초기화했습니다]',
      imported: '[배치를 불러왔습니다 · {n}개]', exported: '[layout.json 내보내기 완료]', invalid: '[불러올 수 없는 파일입니다]',
      enter: '[꾸미기 모드]', exit: '[탐험 모드로 복귀]', zoomIn: '[확대]', zoomOut: '[축소]', overview: '[조감도]', editBtn: '[꾸미기]'
    }
  },

  /* ---------- 주인공: Silver Mage — 은발 마법사 (CC0 1.0 · 65본 · 59,046 tris · 클립 10종 · 표정 morph 10종, 실측 정면 +Z · 키 1.80m) ---------- */
  hero: {
    url: 'vendor/models/hero.glb', scale: 1.0, start: [0, 6.4], startYaw: 3.14159,
    clipIdle: 'Idle', clipWalk: 'Walk', clipRun: 'Jog',
    walkSpeed: 1.60, runSpeed: 4.5, clickSpeed: 1.95,
    /* natural ground speed measured from the clips (stance-foot travel): Walk 1.00 m/s · Jog 5.90 m/s */
    walkNatural: 1.00, runNatural: 5.90,
    radius: 0.30, turnRate: 14.0, faceGateDot: 0.88,
    accel: 22.0, decel: 30.0, dirSmooth: 28.0
  },

  /* ---------- Round 6 · 마법 포털 (02 ↔ 01 ↔ 03) ----------
     남쪽 광장 왼쪽 → 01 초원 바람 마을 · 오른쪽 → 03 야간 등불 축제 거리.
     포털 중심 2.2 m 안에서 [E] / 클릭 → 이동 버튼 · 자동 텔레포트 없음. */
  portals: [
    { id: 'to01', x: -3.5, z: 9.0, rotY: 3.14159, scale: 1.0, radius: 2.2,
      target: '[초원 바람 마을]', label: '[초원 바람 마을] 이동', href: '../01-wind-meadow-village/',
      accent: 0xa9f0c4, glowOpacity: 0.15, glowScale: 2.6, lightIntensity: 8, lightDist: 9, emissive: 0.72 },
    { id: 'to03', x: 3.5, z: 9.0, rotY: 3.14159, scale: 1.0, radius: 2.2,
      target: '[야간 등불 축제 거리]', label: '[야간 등불 축제 거리] 이동', href: '../03-lantern-night-market/',
      accent: 0xffc27a, glowOpacity: 0.15, glowScale: 2.6, lightIntensity: 8, lightDist: 9, emissive: 0.72 }
  ],

  /* ---------- UI 문구 (모두 [대괄호] 공양식) ---------- */
  texts: {
    brandTitle: '[하늘섬 신전]',
    brandSub: '[SANCTUARIA CAELI · 02]',
    zoneMain: '[성역 광장]',
    zoneTemple: '[제단 성소]',
    zoneBridge: '[구름다리]',
    zoneGarden: '[공중 정원]',
    found: '[발견 {n}/{total}]',
    loading: '[하늘섬으로 향하는 중…]',
    loadingSub: '[구름 바다 위 대리석 성역을 펼치는 중]',
    hint: '[WASD · 클릭] 이동　[드래그] 시점',
    hintMobile: '[탭] 이동　[드래그] 시점',
    drawerClose: '[닫기]',
    drawerPrev: '[이전 유물]',
    drawerNext: '[다음 유물]',
    drawerIndex: '[유물 {i} / {n}]',
    moveHint: '[그곳으로 이동합니다]'
  }
};
