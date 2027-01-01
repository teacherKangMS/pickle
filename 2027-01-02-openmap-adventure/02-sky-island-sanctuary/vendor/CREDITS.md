# 에셋 출처 · 라이선스 (02 부유 하늘섬 신전 · 02-sky-island-sanctuary)

런타임 외부 요청 0 — 아래 에셋은 모두 로컬 `vendor/` 로 번들되었습니다.

| 구분 | 파일 | 출처 | 라이선스 |
| --- | --- | --- | --- |
| 하늘 HDRI | `sky/sky.jpg` | Poly Haven `sunflowers_puresky` (2k HDR → 톤맵 2048×1024 JPG, 하반구 구름 바다 레이어 합성) · https://polyhaven.com/a/sunflowers_puresky | CC0 1.0 |
| 부유섬 · 구름다리 | `scene/island_main.glb` `island_garden.glb` `island_ruins.glb` `island_waterfall.glb` `island_small.glb` `bridge_arch.glb` | Grab3D Cozy Sky Island 키트 (light GLB) · https://grab3d.com/kits/ | CC0 1.0 |
| 대리석 신전 · 유물 | `scene/temple.glb` `temple_ruins.glb` `arch_ruin.glb` `stone_head.glb` `column_marble.glb` `floor_marble.glb` `temple_steps.glb` `temple_pediment.glb` `temple_podium.glb` `temple_beam.glb` `sundial.glb` `brazier.glb` `banner.glb` `broken_column.glb` `amphora.glb` `pool.glb` `statue_athlete.glb` `pedestal_round.glb` `plinth_square.glb` `bust_queen.glb` | Carve (olivara · ruins · fernmarble · adventurers 에셋) · https://www.getcarve.app/ | CC0 1.0 |
| 구름 · 하늘 아치 | `scene/cloud_big.glb` `cloud_wide.glb` `cloud_stratus.glb` `sky_arch.glb` | Carve (skylands · skybridge-isles) · https://www.getcarve.app/ | CC0 1.0 |
| 주인공 | `models/hero.glb` | Carve `arcana-sun-priestess` (Solenne · Sun priestess, 리깅 · Idle/Walk/Run/Jump/Attack/Cast/Hit/Death 클립, 정면 +Z) · https://www.getcarve.app/assets/arcana-sun-priestess | CC0 1.0 |
| VFX 텍스처 | `vfx/glow.png` `spark.png` `smoke_atlas.png` `flame_atlas.png` | Kenney Particle Pack (128px 다운스케일) · https://kenney.nl/assets/particle-pack | CC0 1.0 |
| 웹폰트 | `fonts/Pretendard-*.woff` | Pretendard (길형진) · https://github.com/orioncactus/pretendard | SIL OFL 1.1 |
| 웹폰트 | `fonts/Cinzel.ttf` | Cinzel (Natanael Gama) · https://github.com/google/fonts/tree/main/ofl/cinzel | SIL OFL 1.1 |
| 런타임 | `three.min.js` `gltf-loader.js` | three.js r159 (MIT) | MIT |

## 적용한 로컬 최적화 · 컬러 조정

- Grab3D Sky Island GLB는 `-light` 변형(기본 2K 텍스처 내장)을 그대로 번들. 텍스처는 런타임 `anisotropy = max` 적용.
- Carve GLB는 정점 색상(COLOR_0) 기반 재질이므로, 씬 톤에 맞춰 정점 색상만 재조정:
  - `floor_marble` → 분홍/세이지 체크를 한랭 백대리석 톤으로 보정
  - `statue_athlete` → 청동/황금 대리석 톤, `stone_head` · `sky_arch` → 라벤더 배색을 회백석/백대리석 톤으로 보정
  - `pool` 물 재질 → 하늘빛 반사(emissive + roughness 0.06)
- 모든 파생 파일은 위 CC0 원본을 로컬에서 수정한 것이며, 원본 라이선스 조건은 그대로 유지됩니다.
