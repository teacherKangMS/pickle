# 01 · 초원 바람 마을 (Track B · 오픈맵 탐험 · Round 3 구역 확장·디테일 심화)

바람 부는 초원 언덕 위, 옛 석조 관문과 성벽·망루가 선 마을을 걸어 다니며 일곱 개의 기록을 찾는 3D 오픈맵 월드입니다.
Round 1에서 기존 Quaternius 저폴리 에셋 70종과 이종 스켈레톤 리타게팅(`anim_source.glb`)을 **전부 삭제**하고,
**100% Poly Haven CC0 실사 PBR 에셋**으로 처음부터 다시 구성했습니다.
Round 2에서는 드로어·화면의 기술 출처 표기 삭제, 상단 HUD 미니멀화(타이틀 + 기록 카운트만),
이동·클릭-투-무브 조작감 개선(목표 링·도착 감속·장애물 슬라이딩·기본 속도 +17%),
광장 화덕 화염·온기·불티 보강, 성벽 뒤 언덕 식생 보강을 적용했습니다.
**Round 3**에서는 북쪽 망루 언덕 너머 **'고대 석조 쉼터 · 화덕 캠프'**와 동쪽 구릉 **'망루 전망대'** 두 탐험 구역을 새로 열고,
동·서 성벽에 작은 아치 관문을 내어 성벽 밖 초원·꽃언덕으로 걷는 길을 넓혔으며,
광장 생활 소품(벤치·배럴·바구니·화분·상자)과 꽃·관목·잔디를 보강하고 기록을 5곳 → 7곳으로 확장했습니다.
런타임 외부 요청 0 · 모든 하늘·지형·건축·자연·소품·주인공·VFX 로컬 번들.

## 실행

```bash
python3 -m http.server 8080
# http://localhost:8080/2027-01-02-openmap-adventure/01-wind-meadow-village/
```

## 조작

| 입력 | 동작 |
| --- | --- |
| `W A S D` / 방향키 | 카메라 기준 이동 (`Shift` 달리기, 즉각 반응) |
| 바닥 클릭 / 탭 | 그 자리로 걸어가기 (목표 링 표시 · 도착 감속 · 장애물 슬라이딩) |
| 마우스·터치 드래그 | 궤도 카메라 회전 (미세 흔들림은 클릭으로 인정) |
| 휠 | 카메라 거리 |
| 기록물 클릭 / 번호 핀 클릭 / `1`~`7` | 기록 드로어 열기 (배경 유지) |
| `ESC` / 배경 클릭 / `[닫기]` | 드로어 닫기 |

## 세계관 기록 7곳

1. `[기록 01 · 관문]` `[바람의 관문]` — 남쪽 입구의 석조 관문 + 참나무 문틀
2. `[기록 02 · 망루]` `[바람 언덕의 망루]` — 북쪽 언덕의 원형 석조 망루
3. `[기록 03 · 화덕]` `[광장의 화덕]` — 광장 중심의 돌 화덕 (연기·불티 VFX)
4. `[기록 04 · 시장]` `[들장 노점]` — 성벽 안쪽 서편 노점 (사과·배·바구니·나무통)
5. `[기록 05 · 수호]` `[길을 지키는 석상]` — 광장 북서쪽 청동빛 석상
6. `[기록 06 · 쉼터]` `[바람을 피하는 석조 쉼터]` — 북쪽 망루 너머 ㄷ자 석벽 쉼터 + 화덕 캠프 (Round 3)
7. `[기록 07 · 전망대]` `[구릉 위의 망루 전망대]` — 동쪽 구릉 꼭대기의 작은 돌망루 + 벤치·화분·램프 (Round 3)

## 새 탐험 구역 (Round 3)

| 구역 | 위치 | 구성 |
| --- | --- | --- |
| 고대 석조 쉼터 · 화덕 캠프 | 북쪽 망루 언덕 너머 `(-11, -42)` · 북쪽 길에서 서쪽 사면을 돌아 내려가는 새 길 | 회랑 석벽 3면(양각 아치 장식, ㄷ자) + 폐허 벽 조각, 돌 화덕(화염·연기·불티·점광), 돌바닥 데칼, 통·바구니·상자·의자·항아리 |
| 망루 전망대 | 동쪽 구릉 `(37.8, -2.9)` · 동쪽 관문을 지나 오르는 길 | 작은 원형 석탑 + 회랑 석벽 폐허 + 돌바닥 데칼, 마을을 내려다보는 벤치·화분·가로등, 바위·관목·꽃 |
| 동·서 아치 관문 | 성벽 동쪽 `(12, -2.59)` · 서쪽 `(-12, -2.59)` | 기존 성벽 키트의 아치 관문 조각으로 통행로 개방 (동쪽 = 전망대 길, 서쪽 = 꽃언덕 길) |
| 광장 생활 소품 | 광장 · 남쪽 관문 앞 | 나무 벤치 3, 단독 배럴 3, 사과 바구니, 화분 상자 2, 상자·통·빈 통·와인통, 작은 꽃 군락 |

## 공양식 수정 지점

- 문구: `vendor/village.config.js` 의 `V.records` (전부 `[대괄호]`) + `index.html` 의 `[대괄호]` 텍스트
- 배치: `V.scatter` (성벽·관문·소품·새 구역·자연) · `V.pointLights` · `V.glows` · `V.paths` · `V.plaza` · `V.plazaExtras` · `V.fire` · `V.campFire`
- 지형: `V.terrainH` (Round 3: 쉼터 터 `(-11,-42)` · 전망대 터 `(36.4,-1.6)` 평탄 대지 — 국소 창을 씌워 기존 언덕 높이 보존)
- 이동: `V.hero` (`walkSpeed` · `runSpeed` · `accel` · `decel` · `runAccel` · `turnRate` · `arriveRadius` · `stopRadius` · `maxFacingErr`)
- 분위기: `V.post` · `V.sky` · `V.sun` · `V.hemi` · `V.ground` · `index.html` `:root`
- 주인공: `V.hero` (자체 내장 클립 `idle-a` / `walk` / `jog`, 정면 `+Z`, `height 1.62m`)

## Round 3 변경 요약

- 지형: 북쪽 너머 쉼터 터(평탄 3.35 m)와 동쪽 구릉 전망대 터(평탄 3.85 m)를 국소 창(window) Gaussian으로 추가 — 먼 거리에서 0이 되어 기존 망루 언덕·들언덕 높이와 콜라이더는 그대로.
- 길: `camp` 길(망루 서쪽 사면 우회 → 쉼터), `east` 길을 동쪽 관문·전망대까지 연장, `west` 길을 서쪽 관문으로 조정. 미니맵 범위 `54 → 56`.
- 성벽 개방: 남쪽 관문과 같은 아치 관문 조각(`wall_thin_gate_01` + `wall_thin_straight_04`)으로 동·서 성벽을 5.19 m 관문 + 5.19 m 벽으로 재조립, `carve` 콜라이더로 2.23 m 통로 확보.
- 쉼터: 기존 성벽 키트의 회랑 석벽(`wall_walkway_straight_01`, 3.39 m) 3면 + 폐허 벽(`wall_walkway_end_01`), 돌 화덕(`stone_fire_pit`)과 두 번째 화덕 VFX(불꽃 18·연기 5·불티 14·점광 8.2·글로우 2겹).
- 전망대: 작은 원형 석탑(`tower_round` 0.44배) + 회랑 석벽 1 + 폐허 벽 1, 벤치·화분·가로등, 바위·관목·꽃.
- 광장 소품: 벤치 3개(화덕을 향해 배치), 단독 배럴 3개, 사과 바구니, 화분 상자 2개, 상자 2·통·빈 통·와인통 2·의자 1 추가. 동쪽 관문 앞 식탁을 남쪽으로 옮겨 통행로 확보.
- 식생: 새 구역 주변 잔디 260포기, 꽃 패치 12곳(가자니아·우르시니아), 광장 화단·모서리 우르시니아 26포기, 관목 5, 바위 2종·고목 3.
- 기록: `06 [바람을 피하는 석조 쉼터]`, `07 [구릉 위의 망루 전망대]` 추가 (`V.records`, 핀·미니맵·드로어·`1`~`7` 키 자동 확장).
- HUD: `[기록] 0 / 7`, 인트로 문구·팁 갱신 (미니멀 HUD 유지, 기믹 HUD 없음).
- 검증 루프: `__world.audit()` 경로를 새 구역·동/서 관문·꽃언덕까지 26 → 74 웨이포인트로 확장, 관문 문설주·쉼터 뒷벽·동쪽 망탑 밀착 push 6건 추가, 새 구역 카메라 스프링암 스윕 스팟 4곳 추가.

## Round 2 변경 요약

- 드로어 `[에셋]` 행·`records[].meta`·로더/화면의 출처 문구 삭제 (CC0 크레딧은 이 README와 `vendor/vfx/CREDITS.txt`에만 유지).
- 상단 HUD: 나침반·서풍 배지 삭제, 타이틀과 `[기록 0 / 7]` 칩만 유지.
- 조작: WASD/방향키 가속·감속 스무딩과 회전 보간(`maxFacingErr 0.47 rad` → `dot ≥ 0.89`), 기본 이동 +17%, `Shift` 달리기 즉각 가속.
- 클릭-투-무브: 지형 높이 보정 레이캐스트, 청록 목표 링(링+내부 링+점+글로우), 드래그·클릭 판정 오차 완화(마우스 12px · 터치 18px), 장애물 자동 슬라이딩, 도착 반경 1.85m에서 감속 후 정지.
- 화덕: `flame_atlas.png` 22장 불꽃 파티클 + 주황 점광 플리커(강도 9.5) + 2겹 글로우 + 불티 18개.
- 언덕 식생: 성벽 뒤 북쪽 언덕 능선·외곽 구릉에 나무 13그루 · 관목 9 · 암석/절벽 13을 추가하고 잔디 300포기와 꽃 패치를 배치.

## 품질 수치 (내장 `__world.audit()` 실측 · Round 3 기준)

- `Box3` 콜라이더 `176`개 · 배치 `307`개(그룹 · 트라이앵글 `3,194,463`) · 경로 관통 `0`건 · 최대 관통깊이 `0`
- 라우트 `74 / 74` 웨이포인트 도달 · `stuck` 없음 · 총 이동 `365.4m` · 최고 속도 `4.74 m/s`
- 벽 밀착 슬라이딩 `5.91 m` 이동 · 슬라이딩 관통 `0` · 관문/쉼터/망탑 push 15건 관통 `0`
- `dot(heroForwardWorld, moveDeltaWorld)` 최솟값 `0.8916` (표본 10983, 뒤로 걷기 `0`)
- `Idle↔Walk↔Run` 정규화 가중치 합계 `1.00000` (편차 0, `mixer.timeScale = 1`)
- 이동 속도: 걷기 `1.55 m/s` · 달리기 `4.74 m/s` (Round 1 대비 약 +17%, 달리기 0.05초에 최고속 51% 도달)
- 카메라 스프링암: `2373`프레임 당김 · 최소 암 길이 `0.18m` · 벽 내부 진입 `0` · 지면 여유 최소 `0.85m` · 지면 클램프 4프레임
- 콘솔 에러 `0` · 경고 `0` · 비로컬 요청 `0` · 모바일 430px 가로 넘침 `0` (드로어 열림 포함)
- 폴더 전체 `34.4MB` (≤ 35MB) · 화면 문구 내 에셋·출처 표기 `0`건

## 에셋 출처 · 라이선스 (전부 Poly Haven CC0 1.0 — https://polyhaven.com)

| 구분 | 에셋 | 라이선스 |
| --- | --- | --- |
| 하늘 HDRI (PMREM IBL · 실측 태양 방향 az 34.2° · el 48.1°) | `kloofendal_48d_partly_cloudy_puresky` 1k HDR | CC0 1.0 |
| 지형 PBR (diff·nor 512 / arm 256) | `leafy_grass`(초원용으로 채도·색조 로컬 보정) · `grass_path_2` · `cobblestone_floor_08` | CC0 1.0 |
| 석조 건축 키트 (22종 중 8점 사용) | `modular_fort_01` (성벽 · 관문 아치 · 원형 망루 · 회랑 석벽 `wall_walkway_straight_01`/`wall_walkway_end_01` · 짧은 벽 `wall_thin_straight_04`) | CC0 1.0 |
| 관문 문 · 석상 | `large_castle_door` (문틀 + 열린 문짝) · `gothic_statue` | CC0 1.0 |
| 광장 소품 | `stone_fire_pit` · `street_lamp_01` · `round_wooden_table_01` · `wooden_picnic_table` · `dining_table` · `wooden_barrels_01` (세트 + `barrel01`/`barrel02` 단독) · `wine_barrel_01` · `wooden_crate_01/02` · `wicker_basket_01` · `planter_box_02` · `wooden_bucket_02` · `wooden_ladder` · `ceramic_pot` · `jug_01` · `wooden_bowl_01` · `wooden_stool_01` · `wine_bottles_01` · `food_apple_01` · `food_pears_asian_01` · `food_pomegranate_01` · `croissant` | CC0 1.0 |
| Round 3 추가 소품 | `painted_wooden_bench` (벤치) · `planter_box_01` (화분 상자) | CC0 1.0 |
| 초원 자연 | `quiver_tree_02`(감면 18k) · `shrub_02` · `fern_02` · `flower_gazania` · `periwinkle_plant` · `flower_empodium` · `weed_plant_02` · `grass_bermuda_01` · `namaqualand_cliff_01`(감면 26k) · `rock_face_01/02` · `namaqualand_boulder_02/04`(감면) · `rock_moss_set_01` · `rock_07` | CC0 1.0 |
| Round 3 추가 자연 | `shrub_01`(저관목) · `flower_ursinia`(주황 들꽃 5종) · `namaqualand_boulder_03`(감면 15k) | CC0 1.0 |
| 주인공 리깅 여성 캐릭터 (자체 클립 `idle-a` / `walk` / `jog`, 정면 `+Z`) | `anime-gamer-girl` — mintdotgg/free-animated-3d-characters (carrabre) | CC0 1.0 |
| VFX 스프라이트 | Kenney Particle Pack · Foliage Sprites (`glow` · `spark` · `smoke_a` · `leaf_atlas` · `flame_atlas`) | CC0 1.0 |
| 엔진 | three.js r159 (`three.min.js` · `GLTFLoader` · `RGBELoader`) | MIT |
| 폰트 | Pretendard · Instrument Serif · JetBrains Mono | SIL OFL 1.1 |

### 로컬 최적화

- 모든 Poly Haven GLB는 1k gltf를 내려받아 **이미지 재압축**(diff·nor 512px / arm 256px, JPEG) 후 단일 GLB로 재포장.
- 다중 삼각형 자연물(`quiver_tree_02`, `namaqualand_cliff_01`, `namaqualand_boulder_02/04/03`)은 pymeshlab 텍스처 보존 쿼드릭 감면으로 축소.
- 꽃·풀·양치류·관목(`grass_bermuda_01`, `flower_gazania`, `periwinkle_plant`, `flower_empodium`, `weed_plant_02`, `fern_02`, `shrub_02`, Round 3 `shrub_01`, `flower_ursinia`)은 Poly Haven `Alpha` 맵을 베이스컬러 알파로 합성해 `alphaMode: MASK`로 재포장. Round 3 추가분은 256색 팔레트 PNG로 압축(~50KB).
- `leafy_grass`는 Poly Haven 원본 diffuse를 루미넌스 기반으로 초원용 초록빛으로 색조 보정(`vendor/tex/grass_diff.jpg`). 원본 라이선스(CC0) 유지.
- Round 3 추가 에셋 5종 합계 `~2.7MB` (폴더 31.6MB → 34.4MB).
