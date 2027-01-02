# 03 · 야간 등불 축제 거리 (Track B · 게임형 오픈맵 탐험 · v3.3 · Round 3 확장)

석조 야시장 골목과 화덕 광장을 걸어 다니며 일곱 개의 등불 기록을 찾는 3D 오픈맵 월드입니다.
런타임 외부 요청 0 · 모든 하늘·지형·건축·소품·주인공·VFX·텍스처 로컬 번들.

**Round 3 맵 확장·디테일 심화 (v3.3)**
- **거리 벽면 노점 보강**: 양옆 벽을 따라 긴 나무 상(`WoodenTable_01`) · 작은 탁자 · 벤치 · 바구니 · 상자 · 물통 ·
  오크통 · 칠판 안내판(A프레임) · 도자기·놋잔·레몬·양파 등의 실사 PBR 소품 11개 블록(왼편 L1~L4 · 오른편 R1~R4 · 남단)을 추가하고,
  기존 소품(등롱·램프·상자·바구니·과일)을 섞어 양쪽 벽면을 빈틈없이 채웠습니다.
- **서쪽 확장 — `[달빛 정원]`**: 서쪽 아치의 뒷벽 중앙을 2.4m 관문(z −16.6‥−14.2)으로 열어, 스테인드글라스 창이 빛나는
  석조 벽이 감싼 15.3 × 13.0m 정원을 연결했습니다. 중앙에 은빛 말 조각상(`horse_statue_01`), 네 모퉁이에
  코린트 기둥 4주(기둥 위 등불 2기) · 담쟁이 폐 아치 니치 · 붉은 벤치 3 · 화단 8 · 고사리·다육 화분 · 기름 램프.
- **동쪽 확장 — `[회랑 쉼터]`**: 동쪽 아치 뒤에 3면 회랑 아치(7판) + 그 뒤 창벽(7판)으로 이뤄진 8.5 × 11.4m 회랑 안뜰.
  원탁(도자기 화병·놋잔·등롱·주병·와인병·레몬) · 벤치 2 · 대리석 흉상(화단 받침 위) · 오크통·상자·바구니·물통·화분.
- **기록 5 → 7곳**: `[기록 06 · 정원] [달빛 정원]` · `[기록 07 · 회랑] [회랑 쉼터]` 추가(모두 `[대괄호]` 공양식 + `[세계관 기록]`).
  아치 기록 03의 클릭 판정을 아치 상부(y 3.3‥5.9)로 올려, 통행구 바닥을 클릭하면 기록 대신 정원으로 걸어 들어갑니다.
- **미니맵·조작**: 맵 범위 64 → 76m 스케일, 기록 단축키 `1`~`7`, 관문 양쪽에 비켜 선 등불·확대된 포인트라이트 3기·글로우 19개·정원/회랑
  반딧불 입자 2필드 추가. 관문 통행로 폭 1.3m(확장 포함), 0.4m BFS 도달 맵은 연결 성분 캐시로 클릭 반응 유지.

**Round 2 UX·모달·이동 개선 (v3.2)**
- **모달 에셋 출처 전면 삭제**: 드로어의 `stone_fire_pit — Poly Haven · CC0 1.0` 식 출처 `meta` 줄(`#dMeta`)과
  하단 안내 문구(`.d-foot`)를 HTML·JS·config에서 제거. 크레딧은 이 README와 `CREDITS.txt`에만 남깁니다.
- **HUD 초간결**: 상단은 타이틀 `[야간 등불 축제 거리]` 하나만(조작 힌트 바·`[03]` 배지·부제 삭제),
  미니맵 캐션·호버 툴팁 삭제. 하단은 기록 목록과 미니맵만 남김.
  월드 마커는 번호 메달리온([01]~[05])으로 축소하고 호버/선택 시에만 이름이 펼쳐짐(모바일은 이름 상시).
- **이동 조작감**:
  - 기본 걷기 `1.32 → 1.55 m/s`(+17%) · 달리기 `4.05 → 4.70 m/s`(+16%), 회전 `10.5 → 12 rad/s`, 가속 19 / 감속 25.
  - **클릭-투-무브 목표 링**: 클릭 지점 지면에 얇은 털색 링 + 중심점 + 퍼지는 펄스가 생기고, 도착 반경 0.16m에서
    거리에 따라 감속해 자연스럽게 멈춤(도중에 WASD를 누르면 즉시 취소).
  - **장애물 슬라이딩**: 클릭 지점이 장애물 안이면 도달 가능한 가장 가까운 지점으로 보정(0.4m 격자 BFS)하고,
    경로가 막혀 있으면 한쪽 옆으로 붙어(±30°~±90° 전방 탐색) 부드럽게 돌아 갑니다. 0.42초 이상 완전히 막히면 목표 취소.
  - **드래그/클릭 판정**: 마우스 10px · 터치 14px 하나의 slop로 통일(그 아래는 클릭, 그 위는 드래그).
    드로어가 열린 상태에서 배경 클릭은 드로어만 닫고 이동하지 않음.
- **품질 유지**: Round 1의 석조 벽 트리플래너 PBR·스테인드글라스·원형 달·젖은 돌바닥 셰이더는 변경 없음.

**Round 1 실사 PBR 업그레이드 (v3.1)**
- **벽면**: Wrenholt Gothic Abbey 키트(UV 없는 버텍스컬러 지오메트리)에 **Poly Haven CC0 석조 PBR** 3세트
  (`rustic_stone_wall_02` 아셜러 · `castle_wall_slates` 러블 · `roof_slates_02` 첨탑 슬레이트, diff/nor/ARM/displacement)를
  월드 스페이스 **트리플래너** 셰이딩으로 적용(도미넌트 축 4탭, 정규/러프니스/AO/디스플레이스먼트·노멀 섭동).
- **창문**: 단색 주황 emissive 패널을 폐기하고, 창별 UV를 GLB에 베이크한 뒤 **절차적 스테인드글라스·납틀(leaded glass)**
  텍스처(다이아몬드 쿼리 + 로제트 메달리온 + 프리즈 + 납틀 테두리, map/emissive/roughness)로 교체.
  내부 촛불 라이트가 아래·중앙에서 은은하게 번지는 그라데이션 + 초단위 호흡 플리커. (창 18면: 란셋 16 + 로즈 2)
- **달빛**: HDRI 달 블룸(피크 42240, 1텍셀 광점 → 사각 블록처럼 번짐)을 0.34→0.66 포화 롤오프로 압축하고,
  크리스프한 원형 달 디스크 + 마리아 + 림 디밍 + 해석적 원형 헤일로 셰이더로 대체.
- **바닥**: 기존 젖은 돌바닥 PBR(`cobblestone_floor_08`·`monastery_stone_floor`) 유지 + roughness 감마 대비(1.85)와
  저주파 **물웅덩이 마스크**(거칠기 0.34×·알베도 0.62×)로 젖은 돌 반사 대비 강화, IBL 반사 강화.
- **조명**: 등불·화덕 포인트라이트에 층상 사인 + 느린 돌풍(gust) 플리커와 색온도 드리프트 추가, 쿨 스카이 IBL(0.85)로
  그림자 속 석조 질감 가독성 확보. 기존 등불 소품·Kenney VFX·hero.glb 클립·충돌/카메라/모션 로직은 그대로 유지.

## 실행

```bash
python3 -m http.server 8080
# http://localhost:8080/2027-01-02-openmap-adventure/03-lantern-night-market/
```

## 조작

| 입력 | 동작 |
| --- | --- |
| `W A S D` / 방향키 | 카메라 기준 이동 (`Shift` 달리기, 기본 1.55 m/s) |
| 바닥 클릭 | 목표 링이 생기는 자리로 걸어가기 (장애물은 옆으로 돌아 통과) |
| 마우스·터치 드래그 | 궤도 카메라 회전 (10px / 터치 14px 이상 움직임) |
| 휠 | 카메라 거리 |
| 기록물 클릭 / 마커·목록 클릭 / `1`~`7` | 기록 드로어 열기 |
| `ESC` / 배경 클릭 | 드로어 닫기 (배경 클릭은 이동하지 않음) |

## 세계관 기록 7곳

1. `[기록 01 · 불]` `[꺼지지 않는 화덕]` — 광장 중앙 화덕
2. `[기록 02 · 등]` `[등공방 노점]` — 거리 왼편 등불 노점
3. `[기록 03 · 문]` `[달빛 아치]` — 광장 서쪽 석조 아치 (관문 통과 → 달빛 정원)
4. `[기록 04 · 상]` `[밤의 만찬 노점]` — 광장 동쪽 긴 상
5. `[기록 05 · 수호]` `[길을 지키는 석상]` — 광장 남서쪽 석상
6. `[기록 06 · 정원]` `[달빛 정원]` — 서쪽 아치 너머 달빛 정원 중앙 조각상
7. `[기록 07 · 회랑]` `[회랑 쉼터]` — 동쪽 아치 너머 석조 회랑 안뜰 원탁

## 공양식 수정 지점

- 문구: `vendor/w03.config.js` 의 `W.records` (전부 `[대괄호]` 7곳) + `index.html` 의 `[대괄호]` 텍스트
- 배치: `W.scatter` (건축 키트·노점·소품·등불) — Round 3 확장은 같은 파일 `8a`(서쪽 정원 벽) · `8b`(동쪽 회랑) · `8c`·`8d`(정원/회랑 소품) · `8e`(거리 벽면 노점) 블록
- 확장 경계: `W.bounds` (±35.2) · 관문 벽 판 위치(`inst(±16.7, ∓11.5 / ∓19.3)`) · 미니맵 스케일은 `vendor/night.engine.js` `drawMinimap()` 의 `S / 76`
- 분위기: `W.post` · `W.sky` · `W.ground` · `W.camera` · `index.html` `:root`
- 주인공: `W.hero` (클립 `idle-a` / `walk` / `jog`, 정면 `+Z` 실측, `height 1.62m`)
- 석조 PBR: `W.KIT`/각 `kit()` 의 `stoneSet`(`ashlar`·`roughstone`·`slate`) · `triScale` · `stoneColor` · `stoneSat` · `vcGain` · `envIntensity`
- 스테인드글라스: `glassSet`(`lancet`·`rose`) · `glassIntensity` · `glassTint` (텍스처 `vendor/textures/glass_{lancet,rose}_{map,emit,rough}.jpg`)
- 젖은 바닥: `W.ground.wet` / `W.plazaFloor.wet` (`pow`·`mul`·`puddle`·`scale`)
- 달: `vendor/night.engine.js` `buildMoon()` (원형 디스크·헤일로) + `W.sky` (shiftX/shiftY·backgroundIntensity·moonDir)
- 이동: `W.hero` (`walkSpeed`·`runSpeed`·`turnRate`·`accel`·`decel`·`arriveDist`·`arriveEase`) · 목표 링은 `afterReady()`의 `destRing`, 조향은 `simulate()`의 `destSteer`

## 품질 수치 (내장 `__w03.audit()` 실측 · Round 3 최종 측정)

- 콜라이더 `226`개(`THREE.Box3`) · 배치 인스턴스 `390`개 · 관통 `0`건 · 최대 관통깊이 `0`
- `dot(heroForwardWorld, moveDeltaWorld)` 최솟값 `0.9973` (표본 6005, 뒤로 걷기 0)
- `Idle↔Walk↔Run` 정규화 가중치 합계 `1.00000` (편차 0, `mixer.timeScale = 1`)
- 카메라 스프링암: 2992프레임 당김 · 최소 암 길이 `0.18m` · 벽 내부 진입 `0` · 지면 여유 최소 `1.292m`(≥0.85) · 최고 속도 `4.70 m/s`
- 순찰 경로: 웨이포인트 `50개` 전부 도달(미도달 `0`) · 이동 거리 `224.3m` (Round 2의 122.5m → 정원·회랑 순환 추가) · 벽/기둥/조각상/회랑 밀치기 포함
- Round 3 PBR 추가: 코린트 기둥 4 · 말 조각상 · 대리석 흉상(신규 실사 PBR GLB 19종, 총 5.7MB) · 포인트라이트 14 · VFX 필드 6 · 글로우 68 · 스테인드글라스 머티리얼 21
- Round 3 검수: 기록 7곳 전부 에셋 파일명·출처 문자열 0건(드로어·HUD) · HUD 타이틀 `[야간 등불 축제 거리]` 하나 유지 ·
  헤드리스 Chromium(SwiftShader WebGL2) 1440×900 `cover`·`explore`·`expand`·`modal` + 390×844 `mobile` — 콘솔 에러 0 · 경고 0 · 비로컬 요청 0(265요청 전부 로컬) ·
  모바일 430px/390px 가로 넘침 0 · 클릭-투-무브로 서·동 관문 통과해 정원/회랑 도달 확인
- 폴더 용량 `31.0MB` (35MB 이하) · 기존 석조 PBR·스테인드글라스·원형 달·젖은 돌바닥 셰이더/수치 무변경
- 검증 API: `__w03.audit()`(결과에 `waypointMisses` 포함) · `__w03.advance(seconds)`

## 에셋 출처 · 라이선스

| 구분 | 출처 | 라이선스 |
| --- | --- | --- |
| 밤하늘 HDRI (kloppenheim_02_puresky 1k → PMREM, 달 블룸 포화 롤오프) | Poly Haven | CC0 1.0 |
| 바닥 PBR (cobblestone_floor_08 · monastery_stone_floor) | Poly Haven | CC0 1.0 |
| 석조 벽 PBR (rustic_stone_wall_02 · castle_wall_slates · roof_slates_02, diff/nor/ARM/disp 1024/512 최적화) | Poly Haven | CC0 1.0 |
| 스테인드글라스 텍스처 (glass_lancet · glass_rose map/emissive/roughness) | 자체 제작 절차적 텍스처 | 자체 제작 |
| 석조 건축 키트 (arcade · lancets · gable · tower · spire · portal · ruin_arch · buttress · rubble) | Wrenholt Gothic Abbey kit (Carve) | CC0 1.0 |
| 코린트 기둥 (정원 기둥 4주, 512px 텍스처 재패킹) | Wrenholt Gothic Abbey kit (Carve) | CC0 1.0 |
| 로마 아치 · 수도교 · fire pit | Poly Haven | CC0 1.0 |
| 등불·노점·음식·소품·석상·철문 (24종, 텍스처 512px 최적화) | Poly Haven | CC0 1.0 |
| Round 3 확장 소품 (18종, 128~512px 최적화): WoodenTable_01 · wooden_table_02 · small_wooden_table_01 · painted_wooden_bench · standing_chalkboard_01 · wooden_crate_02 · wooden_bucket_01 · brass_goblets · antique_ceramic_vase_01 · lemon · yellow_onion · marble_bust_01 · horse_statue_01 · planter_box_01 · planter_box_03 · planter_pot_clay · potted_plant_04 · fern_02 | Poly Haven | CC0 1.0 |
| 주인공 리깅 여성 캐릭터 (anime-gamer-girl, 20클립) | mintdotgg/free-animated-3d-characters (carrabre) | CC0 1.0 |
| VFX 스프라이트 (glow · spark · flame_atlas · smoke_atlas) | Kenney Particle Pack | CC0 1.0 |
| 엔진 | three.js r159 (GLTFLoader · RGBELoader) | MIT |
| 폰트 | Pretendard · Instrument Serif · JetBrains Mono | SIL OFL 1.1 |
