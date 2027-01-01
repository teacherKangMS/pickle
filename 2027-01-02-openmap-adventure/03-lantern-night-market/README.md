# 03 · 야간 등불 축제 거리 (Track B · 게임형 오픈맵 탐험 · v3.1 · Round 1 실사 PBR)

석조 야시장 골목과 화덕 광장을 걸어 다니며 다섯 개의 등불 기록을 찾는 3D 오픈맵 월드입니다.
런타임 외부 요청 0 · 모든 하늘·지형·건축·소품·주인공·VFX·텍스처 로컬 번들.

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
| `W A S D` / 방향키 | 카메라 기준 이동 (`Shift` 달리기) |
| 바닥 클릭 | 그 자리로 걸어가기 |
| 마우스·터치 드래그 | 궤도 카메라 회전 |
| 휠 | 카메라 거리 |
| 기록물 클릭 / 마커·목록 클릭 / `1`~`5` | 기록 드로어 열기 |
| `ESC` / 배경 클릭 | 드로어 닫기 |

## 세계관 기록 5곳

1. `[기록 01 · 불]` `[꺼지지 않는 화덕]` — 광장 중앙 화덕
2. `[기록 02 · 등]` `[등공방 노점]` — 거리 왼편 등불 노점
3. `[기록 03 · 문]` `[달빛 아치]` — 광장 서쪽 석조 아치 (안뜰 통과 가능)
4. `[기록 04 · 상]` `[밤의 만찬 노점]` — 광장 동쪽 긴 상
5. `[기록 05 · 수호]` `[길을 지키는 석상]` — 광장 남서쪽 석상

## 공양식 수정 지점

- 문구: `vendor/w03.config.js` 의 `W.records` (전부 `[대괄호]`) + `index.html` 의 `[대괄호]` 텍스트
- 배치: `W.scatter` (건축 키트·노점·소품·등불) · `W.pointLights` · `W.glows`
- 분위기: `W.post` · `W.sky` · `W.ground` · `W.camera` · `index.html` `:root`
- 주인공: `W.hero` (클립 `idle-a` / `walk` / `jog`, 정면 `+Z` 실측, `height 1.62m`)
- 석조 PBR: `W.KIT`/각 `kit()` 의 `stoneSet`(`ashlar`·`roughstone`·`slate`) · `triScale` · `stoneColor` · `stoneSat` · `vcGain` · `envIntensity`
- 스테인드글라스: `glassSet`(`lancet`·`rose`) · `glassIntensity` · `glassTint` (텍스처 `vendor/textures/glass_{lancet,rose}_{map,emit,rough}.jpg`)
- 젖은 바닥: `W.ground.wet` / `W.plazaFloor.wet` (`pow`·`mul`·`puddle`·`scale`)
- 달: `vendor/night.engine.js` `buildMoon()` (원형 디스크·헤일로) + `W.sky` (shiftX/shiftY·backgroundIntensity·moonDir)

## 품질 수치 (내장 `__w03.audit()` 실측 · Round 1 재측정)

- 콜라이더 `141`개(`THREE.Box3`) · 배치 인스턴스 `209`개 · 관통 `0`건 · 최대 관통깊이 `0`
- `dot(heroForwardWorld, moveDeltaWorld)` 최솟값 `1.0000` (표본 5803, 뒤로 걷기 0)
- `Idle↔Walk↔Run` 정규화 가중치 합계 `1.00000` (편차 0, `mixer.timeScale = 1`)
- 카메라 스프링암: 3919프레임 당김 · 최소 암 길이 `0.18m` · 벽 내부 진입 `0` · 지면 여유 최소 `1.29m`(≥0.85)
- Round 1 PBR: 석조 PBR 3세트 · 스테인드글라스 머티리얼 15개(창 18면 UV 베이크) · 포인트라이트 11 · VFX 필드 4 · 글로우 49
- 검수: 헤드리스 Chromium(SwiftShader WebGL2) 1440×900 `cover`·`explore`·`modal` + 390×844 `mobile` — 콘솔 에러 0 · 경고 0 · 비로컬 요청 0

## 에셋 출처 · 라이선스

| 구분 | 출처 | 라이선스 |
| --- | --- | --- |
| 밤하늘 HDRI (kloppenheim_02_puresky 1k → PMREM, 달 블룸 포화 롤오프) | Poly Haven | CC0 1.0 |
| 바닥 PBR (cobblestone_floor_08 · monastery_stone_floor) | Poly Haven | CC0 1.0 |
| 석조 벽 PBR (rustic_stone_wall_02 · castle_wall_slates · roof_slates_02, diff/nor/ARM/disp 1024/512 최적화) | Poly Haven | CC0 1.0 |
| 스테인드글라스 텍스처 (glass_lancet · glass_rose map/emissive/roughness) | 자체 제작 절차적 텍스처 | 자체 제작 |
| 석조 건축 키트 (arcade · lancets · gable · tower · spire · portal · ruin_arch · buttress · rubble) | Wrenholt Gothic Abbey kit (Carve) | CC0 1.0 |
| 로마 아치 · 수도교 · fire pit | Poly Haven | CC0 1.0 |
| 등불·노점·음식·소품·석상·철문 (24종, 텍스처 512px 최적화) | Poly Haven | CC0 1.0 |
| 주인공 리깅 여성 캐릭터 (anime-gamer-girl, 20클립) | mintdotgg/free-animated-3d-characters (carrabre) | CC0 1.0 |
| VFX 스프라이트 (glow · spark · flame_atlas · smoke_atlas) | Kenney Particle Pack | CC0 1.0 |
| 엔진 | three.js r159 (GLTFLoader · RGBELoader) | MIT |
| 폰트 | Pretendard · Instrument Serif · JetBrains Mono | SIL OFL 1.1 |
