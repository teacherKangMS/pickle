# 01 · 초원 바람 마을 (Track B · 오픈맵 탐험 · Round 1 실사 PBR 리메이크)

바람 부는 초원 언덕 위, 옛 석조 관문과 성벽·망루가 선 마을을 걸어 다니며 다섯 개의 기록을 찾는 3D 오픈맵 월드입니다.
Round 1에서 기존 Quaternius 저폴리 에셋 70종과 이종 스켈레톤 리타게팅(`anim_source.glb`)을 **전부 삭제**하고,
**100% Poly Haven CC0 실사 PBR 에셋**으로 처음부터 다시 구성했습니다.
런타임 외부 요청 0 · 모든 하늘·지형·건축·자연·소품·주인공·VFX 로컬 번들.

## 실행

```bash
python3 -m http.server 8080
# http://localhost:8080/2027-01-02-openmap-adventure/01-wind-meadow-village/
```

## 조작

| 입력 | 동작 |
| --- | --- |
| `W A S D` / 방향키 | 카메라 기준 이동 (`Shift` 달리기) |
| 바닥 클릭 | 그 자리로 걸어가기 |
| 마우스·터치 드래그 | 궤도 카메라 회전 |
| 휠 | 카메라 거리 |
| 기록물 클릭 / 번호 핀 클릭 / `1`~`5` | 기록 드로어 열기 (배경 유지) |
| `ESC` / 배경 클릭 / `[닫기]` | 드로어 닫기 |

## 세계관 기록 5곳

1. `[기록 01 · 관문]` `[바람의 관문]` — 남쪽 입구의 석조 관문 + 참나무 문틀
2. `[기록 02 · 망루]` `[바람 언덕의 망루]` — 북쪽 언덕의 원형 석조 망루
3. `[기록 03 · 화덕]` `[광장의 화덕]` — 광장 중심의 돌 화덕 (연기·불티 VFX)
4. `[기록 04 · 시장]` `[들장 노점]` — 성벽 안쪽 서편 노점 (사과·배·바구니·나무통)
5. `[기록 05 · 수호]` `[길을 지키는 석상]` — 광장 북서쪽 청동빛 석상

## 공양식 수정 지점

- 문구: `vendor/village.config.js` 의 `V.records` (전부 `[대괄호]`) + `index.html` 의 `[대괄호]` 텍스트
- 배치: `V.scatter` (성벽·관문·소품·자연) · `V.pointLights` · `V.glows` · `V.paths` · `V.plaza`
- 분위기: `V.post` · `V.sky` · `V.sun` · `V.hemi` · `V.ground` · `index.html` `:root`
- 주인공: `V.hero` (자체 내장 클립 `idle-a` / `walk` / `jog`, 정면 `+Z`, `height 1.62m`)

## 품질 수치 (내장 `__world.audit()` 실측)

- `Box3` 콜라이더 `91`개 · 배치 `165`개(그룹) · 경로 관통 `0`건 · 최대 관통깊이 `0`
- 벽 밀착 슬라이딩 `4.94 m` 이동 · 슬라이딩 관통 `0`
- `dot(heroForwardWorld, moveDeltaWorld)` 최솟값 `1.0000` (표본 5942, 뒤로 걷기 `0`)
- `Idle↔Walk↔Run` 정규화 가중치 합계 `1.00000` (편차 0, `mixer.timeScale = 1`)
- 카메라 스프링암: `1465`프레임 당김 · 최소 암 길이 `0.42m` · 벽 내부 진입 `0` · 지면 여유 최소 `0.85m`
- 라우트 26/26 웨이포인트 도달 · 총 이동 `116.7m` · 최고 속도 `4.05 m/s`
- 콘솔 에러 `0` · 외부 요청 `0` · 폴더 전체 `~32MB` (≤ 35MB)

## 에셋 출처 · 라이선스 (전부 Poly Haven CC0 1.0 — https://polyhaven.com)

| 구분 | 에셋 | 라이선스 |
| --- | --- | --- |
| 하늘 HDRI (PMREM IBL · 실측 태양 방향 az 34.2° · el 48.1°) | `kloofendal_48d_partly_cloudy_puresky` 1k HDR | CC0 1.0 |
| 지형 PBR (diff·nor 512 / arm 256) | `leafy_grass`(초원용으로 채도·색조 로컬 보정) · `grass_path_2` · `cobblestone_floor_08` | CC0 1.0 |
| 석조 건축 키트 (22종 중 13점 사용) | `modular_fort_01` (성벽 · 관문 아치 · 원형 망루) | CC0 1.0 |
| 관문 문 · 석상 | `large_castle_door` (문틀 + 열린 문짝) · `gothic_statue` | CC0 1.0 |
| 광장 소품 | `stone_fire_pit` · `street_lamp_01` · `round_wooden_table_01` · `wooden_picnic_table` · `dining_table` · `wooden_barrels_01` · `wine_barrel_01` · `wooden_crate_01/02` · `wicker_basket_01` · `planter_box_02` · `wooden_bucket_02` · `wooden_ladder` · `ceramic_pot` · `jug_01` · `wooden_bowl_01` · `wooden_stool_01` · `wine_bottles_01` · `food_apple_01` · `food_pears_asian_01` · `food_pomegranate_01` · `croissant` | CC0 1.0 |
| 초원 자연 | `quiver_tree_02`(감면 18k) · `shrub_02` · `fern_02` · `flower_gazania` · `periwinkle_plant` · `flower_empodium` · `weed_plant_02` · `grass_bermuda_01` · `namaqualand_cliff_01`(감면 26k) · `rock_face_01/02` · `namaqualand_boulder_02/04`(감면) · `rock_moss_set_01` · `rock_07` | CC0 1.0 |
| 주인공 리깅 여성 캐릭터 (자체 클립 `idle-a` / `walk` / `jog`, 정면 `+Z`) | `anime-gamer-girl` — mintdotgg/free-animated-3d-characters (carrabre) | CC0 1.0 |
| VFX 스프라이트 | Kenney Particle Pack · Foliage Sprites (`glow` · `spark` · `smoke_a` · `leaf_atlas`) | CC0 1.0 |
| 엔진 | three.js r159 (`three.min.js` · `GLTFLoader` · `RGBELoader`) | MIT |
| 폰트 | Pretendard · Instrument Serif · JetBrains Mono | SIL OFL 1.1 |

### 로컬 최적화

- 모든 Poly Haven GLB는 1k gltf를 내려받아 **이미지 재압축**(diff·nor 512px / arm 256px, JPEG) 후 단일 GLB로 재포장.
- 다중 삼각형 자연물(`quiver_tree_02`, `namaqualand_cliff_01`, `namaqualand_boulder_02/04`)은 pymeshlab 텍스처 보존 쿼드릭 감면으로 축소.
- 꽃·풀·양치류(`grass_bermuda_01`, `flower_gazania`, `periwinkle_plant`, `flower_empodium`, `weed_plant_02`, `fern_02`, `shrub_02`)는 Poly Haven `Alpha`/`opacity` 맵을 베이스컬러 알파로 합성해 `alphaMode: MASK`로 재포장(원본 gltf의 JPEG에는 알파가 없어 검게 보이는 문제 해결).
- `leafy_grass`는 Poly Haven 원본 diffuse를 루미넌스 기반으로 초원용 초록빛으로 색조 보정(`vendor/tex/grass_diff.jpg`). 원본 라이선스(CC0) 유지.
