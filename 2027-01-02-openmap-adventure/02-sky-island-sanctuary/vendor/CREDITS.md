# 에셋 출처 · 라이선스 (02 부유 하늘섬 신전 · 02-sky-island-sanctuary · v4.0 실사 PBR)

런타임 외부 요청 0 — 아래 에셋은 모두 로컬 `vendor/` 로 번들되었습니다.
기존 Carve / Grab3D 저폴리 단색 킷과 이종 스켈레톤 리타게팅은 전부 폐기했습니다.

| 구분 | 파일 | 출처 | 라이선스 |
| --- | --- | --- | --- |
| 하늘 HDRI | `sky/sky.jpg` | Poly Haven `sunflowers_puresky` (2k HDR → 톤맵 2048×1024 equirect, 하반구 구름 바다 합성 · 태양 방위각 125° 로 회전) · https://polyhaven.com/a/sunflowers_puresky | CC0 1.0 |
| 바닥·건축 PBR 텍스처 (diff/nor 512px · ARM 256px) | `tex/marble_tiles_*` `tex/marble_mosaic_tiles_*` `tex/marble_01_*` `tex/white_sandstone_bricks_*` `tex/cobblestone_floor_08_*` `tex/leafy_grass_*` | Poly Haven · https://polyhaven.com/textures | CC0 1.0 |
| 석조 유물·조각 (GLB, 512px/256px 최적화) | `scene/gothic_statue.glb` `scene/horse_statue_01.glb` `scene/marble_bust_01.glb` `scene/large_castle_door.glb` `scene/stone_fire_pit.glb` | Poly Haven · https://polyhaven.com/models | CC0 1.0 |
| 하늘섬 절벽 (GLB) | `scene/mountainside.glb` `scene/rock_face_01.glb` `scene/rock_face_02.glb` | Poly Haven · https://polyhaven.com/models | CC0 1.0 |
| 제기·등·화분 | `scene/brass_vase_02.glb` `scene/brass_goblets.glb` `scene/brass_diya_lantern.glb` `scene/antique_ceramic_vase_01.glb` `scene/wooden_lantern_01.glb` | Poly Haven · https://polyhaven.com/models | CC0 1.0 |
| 공중 정원 식생 | `scene/fern_02.glb` `scene/shrub_03.glb` `scene/calathea_orbifolia_01.glb` `scene/periwinkle_plant.glb` `scene/flower_gazania.glb` `scene/flower_empodium.glb` `scene/potted_plant_02.glb` `scene/potted_plant_04.glb` | Poly Haven · https://polyhaven.com/models | CC0 1.0 |
| 주인공 Silver Mage — 은발 마법사 (게임용 GLB, 65본 · 59,046 tris · 클립 10종 · 표정 morph 10종) | `models/hero.glb` | `mage-game.glb` (Silver Mage — Game GLB) — Almighty · founden-bot/free-rigged-game-characters (모션 Quaternius CC0) · https://almighty.you/samples/avatars/mage-game.glb · 클립 `Idle`/`Walk`/`Jog` 사용 · 정면 +Z · 키 1.80m | CC0 1.0 |
| VFX 텍스처 | `vfx/glow.png` `vfx/spark.png` `vfx/smoke_atlas.png` `vfx/flame_atlas.png` | Kenney Particle Pack · https://kenney.nl/assets/particle-pack | CC0 1.0 |
| 웹폰트 | `fonts/Pretendard-*.woff` | Pretendard (길형진) · https://github.com/orioncactus/pretendard | SIL OFL 1.1 |
| 웹폰트 | `fonts/Cinzel.ttf` | Cinzel (Natanael Gama) · https://github.com/google/fonts/tree/main/ofl/cinzel | SIL OFL 1.1 |
| 런타임 | `three.min.js` `gltf-loader.js` | three.js r159 (MIT) | MIT |

## GIGA-02 대확장 추가분 (2027-01-02 · 반경 140 m 8구역 · 로컬 번들 · 런타임 외부 요청 0)

| 구분 | 파일 | 출처 | 라이선스 |
| --- | --- | --- | --- |
| 4K 스카이박스 (4096×2048 equirect JPG, `scene.background` 돔 전용 · IBL은 `sky/sky.jpg` 유지) | `sky/sky_4k.jpg` | Poly Haven `sunflowers_puresky` 4k (giga-sky-and-arch 팩) · https://polyhaven.com/a/sunflowers_puresky | CC0 1.0 |
| 폐쇄형 암반 절벽 (closed manifold GLB · 섬 하부 솔리드) | `scene/rock_face_03.glb` `scene/rock_face_04.glb` (+ 경량 클러스터 `_lite.glb` = 같은 파일의 버텍스 클러스터 데시메이션) | Poly Haven `rock_face_03` · `rock_face_04` · https://polyhaven.com/models | CC0 1.0 |
| 암석 PBR (rock_face_03 에서 추출) | `tex/rock_diff.jpg` `tex/rock_nor.jpg` `tex/rock_arm.jpg` | Poly Haven `rock_face_03` | CC0 1.0 |
| 구역 식생·소품 LOD1 (InstancedMesh 1,001개 · gltfpack LOD1) | `scene/shrub_04_lod1.glb` `scene/potted_plant_01_lod1.glb` `scene/ceramic_vase_02_lod1.glb` `scene/brass_vase_01_lod1.glb` `scene/island_tree_01_lod1.glb` `scene/island_tree_02_lod1.glb` `scene/boulder_01_lod1.glb` `scene/rock_moss_set_02_lod1.glb` `scene/root_cluster_01_lod1.glb` `scene/single_root_lod1.glb` `scene/dead_tree_trunk_lod1.glb` `scene/tree_stump_02_lod1.glb` `scene/quiver_tree_01_lod1.glb` `scene/street_lamp_02_lod1.glb` `scene/Chandelier_02_lod1.glb` `scene/brass_candleholders_lod1.glb` `scene/coastal_cliff_04_lod1.glb` | Poly Haven (full-volume-pack LOD1) · https://polyhaven.com/models | CC0 1.0 |
| 구역 건축 PBR 텍스처 (diff/nor 512px · arm 256px) | `tex/old_stone_wall_02_*` `tex/mossy_stone_wall_*` `tex/clay_roof_tiles_02_*` `tex/wood_planks_*` `tex/stony_dirt_path_*` `tex/cobblestone_floor_01_*` `tex/plastered_stone_wall_*` | Poly Haven (full-volume-pack) · https://polyhaven.com/textures | CC0 1.0 |
| 보스 수호자 금룡 (E7 거상 유적섬 · `y +0.726 × scale` 접지) | `scene/golden_dragon.glb` | curated-world-pack `04_creature_golden_dragon` (1.89×1.51×1.67 m) | CC0 1.0 |


## 적용한 로컬 최적화

- Poly Haven GLB는 1k glTF를 내려받아 텍스처를 diff/nor 512px, ARM(roughness) 256px 로 리사이즈해 단일 GLB(bufferView 내장)로 재포장했습니다.
- Poly Haven PBR 텍스처는 1k 원본을 diff/nor 512px, arm 256px 로 리사이즈했습니다.
- 신전·회랑·개선문·구름다리·제단·대좌 등 건축 구조물은 위 Poly Haven PBR 텍스처(diff/nor/ARM)를 입힌 지오메트리로 `world.engine.js` 안에서 생성합니다(단색·저폴리 대체재 없음).
- 주인공 `hero.glb`는 자체 내장 애니메이션 클립만 사용하며 리타게팅하지 않습니다(`mixer.timeScale = 1`, `Idle↔Walk↔Run` 가중치 합 1.0).
- 주인공 `hero.glb`는 원본 `mage-game.glb`(glTF-Transform · Draco + WebP)를 로컬에서 **무압축 glTF 2.0**(텍스처 JPEG 1024px, 확장 0 · Draco/WebP 요구 없음)으로 재포장하고 스킨 가중치 합을 1.0으로 정규화한 파일입니다(59,046 tris · 65본 · 1.80m, 3.0MB).
- 모든 파생 파일은 위 CC0 원본을 로컬에서 수정한 것이며 원본 라이선스 조건은 그대로 유지됩니다.
