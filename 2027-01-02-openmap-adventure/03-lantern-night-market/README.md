# 03 · 야간 등불 축제 거리 (Track B · 게임형 오픈맵 탐험 · v3.4 · Round 5)

석조 야시장 골목과 화덕 광장을 걸어 다니며 일곱 개의 등불 기록을 찾는 3D 오픈맵 월드입니다.
런타임 외부 요청 0 · 모든 하늘·지형·건축·소품·주인공·VFX·텍스처 로컬 번들.

**Round 5.5 주인공 교체**: 주인공을 **Silver Mage — 은발 마법사**(CC0 1.0 · 65본 · 59,046 tris · 클립 10종 · 표정 morph 10종 · 키 1.80m)로 바꿨습니다. 실측 정면 `+Z`·클립 이름(`Idle`/`Walk`/`Jog`)·접지 발 이동 속도(`walkNatural 1.00` · `runNatural 5.90` m/s)에 맞춰 `W.hero`를 재매칭했고, Draco+WebP 원본은 무압축 glTF 2.0으로 재포장해 r159 로더가 디코더 없이 엽니다(런타임 확장·외부 요청 0).

**Round 5 스튜디오 꾸미기 에디터 · 맵 전체 줌아웃 · 현대적 조명 (v3.4)**
- **맵 전체 조감 줌아웃**: 마우스 휠·모바일 두 손가락 핀치 최대 거리 `11.5m → 72m`(세로 화면은 자동 2.05배, 최대 147.6m).
  거리가 11.5m를 넘으면 초점이 주인공에서 맵 중심(0, −5.0)으로 부드럽게 이동하고 고각(1.02rad ≈ 58°)으로 올라가
  야시장 거리 + 화덕 광장 + 서쪽 달빛 정원 + 동쪽 회랑 쉼터가 한 화면에 들어오는 쿼터/탑뷰가 됩니다.
  이 구간에서는 스프링암 충돌 당김 대신 지붕 높이 위로 카메라를 들어올리고, 대기 원근(포그)을 24%까지 옅게 해
  선명한 조감을 유지합니다(기본 탐험 거리에서는 기존 스프링암·충돌 거동 그대로, `__w03.audit()` 통과).
- **`[꾸미기]` 모드 토글 (관람 모드와 완전 분리)**: 상단 오른쪽 `[꾸미기]` 버튼을 누를 때만 에디터 패널이 열립니다.
  평소 HUD(기록 목록·마커·미니맵)는 숨기고 WASD·클릭 이동·기록 열람은 멈추며 주인공은 제자리에서 대기합니다.
  - **소품 팔레트 20종** (로컬 번들 실사 PBR GLB, 깨끗한 한국어 이름): 긴 나무 상 · 나무 탁자 · 원형 탁자 · 긴 벤치 · 나무 의자 ·
    오크통 · 나무 상자 · 바구니 · 화덕 · 등롱 · 나무 등롱 · 가로등 · 도자기 화병 · 놋잔 · 대리석 흉상 · 말 조각상 ·
    코린트 기둥 · 꽃 화단 · 고사리 · 칠판 안내판. 카드 썸네일은 실제 GLB를 촬영해 표시합니다.
  - **배치**: 팔레트 카드를 클릭한 뒤 바닥을 클릭하거나, 카드를 바닥으로 끌어다 놓으면 반투명 고스트가 표면 높이를 추적합니다.
    지형 높이(광장 0.075m 단)와 이미 놓은 소품의 윗면(탁자·상자 등)에 자동 스냅됩니다.
  - **선택·정밀 편집**: 선택 시 바운딩 박스 하이라이트 + 바닥 링 + X/Y/Z 화살표 기즈모, 그리고 인스펙터 슬라이더(X·Y·Z·회전·크기).
    소품 몸체를 끌면 바닥/표면을 따라 이동(그리드 스냅 0.25m/0.5m/끔), 화살표를 끌면 해당 축으로 정밀 이동, 회전 15° 스냅 토글, 크기 0.5~2.5배.
  - **편집 키**: `Ctrl+Z` 되돌리기 · `Ctrl+Y`(또는 `Ctrl+Shift+Z`) 다시하기 · `D` 복제 · `Delete`/`Backspace` 삭제 · `R`/`Q` 15° 회전 · `Esc` 취소/선택 해제/닫기.
  - **콜라이더 자동 갱신**: 배치·이동·회전·스케일·삭제·불러오기 때마다 `THREE.Box3` 콜라이더를 다시 계산하고 0.4m BFS 도달 맵을 무효화합니다.
    [꾸미기]를 닫으면 새 소품이 실제로 주인공을 막고, 주인공이 소품 위에 겹쳐 있다면 가장 가까운 빈 자리로 비켜 섭니다.
  - **저장·교환**: `localStorage` 자동 저장(새로고침 후 복원) · `layout.json` 내보내기(다운로드 / 클립보드 복사) · 불러오기(파일 업로드, 병합/덮어쓰기) · 초기화(되돌리기 가능).
    내보내기 항목은 `{ type, name, x, y, z, ry, ryDeg, s }`의 깨끗한 식별자만 담고 에셋 파일명·출처는 담지 않습니다.
  - **모바일**: 430px 이하에서 패널이 하단 시트(52vh)로 바뀌고 팔레트는 가로 스크롤 한 줄로 접힙니다(가로 넘침 0).
- **현대적이고 선명한 야간 조명**: 노출 1.02 → 1.18, 청람빛 하늘 바운스(hemisphere 0.62 → 0.92), 달빛 1.26 → 1.42,
  따뜻한 필 0.27 → 0.42, 스카이 등급의 지평 안개 압축 완화(0.62 → 0.82), 포그 `0x0b1430`·0.011, 비네팅 0.30 → 0.16,
  암부 리프트·채도·석조/바닥 알베도와 환경 반사 소폭 상향. 기존 젖은 돌바닥 셰이더·스테인드글라스·원형 달·PBR 파이프라인은 그대로 유지합니다.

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
| 휠 / 두 손가락 핀치 | 카메라 거리 (3.6m ~ 72m, 11.5m 초과 시 맵 전체 조감으로 자동 전환) |
| 기록물 클릭 / 마커·목록 클릭 / `1`~`7` | 기록 드로어 열기 |
| `ESC` / 배경 클릭 | 드로어 닫기 (배경 클릭은 이동하지 않음) |
| `[꾸미기]` 버튼 | 스튜디오 에디터 열기/닫기 (관람 조작·기록 열람 일시 정지) |

### 꾸미기 모드

| 입력 | 동작 |
| --- | --- |
| 팔레트 카드 클릭 → 바닥 클릭 (또는 카드를 바닥으로 끌기) | 반투명 고스트로 표면 높이를 추적하며 배치 |
| 소품 클릭 / 드래그 | 선택(하이라이트+기즈모+인스펙터) / 바닥·표면을 따라 이동(그리드 스냅) |
| X·Y·Z 화살표 드래그 / 인스펙터 슬라이더 | 축별 정밀 이동 · 회전(15° 스냅 토글) · 크기(0.5~2.5배) |
| `Ctrl+Z` / `Ctrl+Y` | 되돌리기 / 다시하기 |
| `D` / `Delete`·`Backspace` / `R`·`Q` | 복제 / 삭제 / 15° 회전 |
| `Esc` | 배치 취소 → 선택 해제 → 에디터 닫기 |
| 에디터 `[배치 파일]` | `layout.json` 내보내기(다운로드·복사) / 불러오기(병합·덮어쓰기) / 초기화 |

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
- 분위기: `W.post` · `W.sky`(`grade`, `backgroundIntensity`) · `W.lighting` · `W.ground` · `W.plazaFloor` · `W.camera` · `index.html` `:root`·`.vignette`
- 줌아웃/조감: `W.camera.maxDist` · `W.camera.overview`(`from`, `toFrac`, `phi`, `cx`, `cz`, `focusY`, `portraitScale`) · `W.fog.overviewMul` · `vendor/night.engine.js` `maxDistNow()` / `updateCamera()`
- 꾸미기 팔레트·저장: `W.editor`(`storageKey`, `maxItems`, `historyMax`, `palette`의 `id`·`name`·`cat`·`s`) · 에디터 엔진 `night.engine.js` ROUND 5 블록(`ED`, `buildWrap`, `rebuildEditorColliders`, `exportObj`) · 패널 UI는 `index.html` `#editorPanel` · CSS `.ed-*`
- 주인공: `W.hero` (클립 `Idle` / `Walk` / `Jog`, 정면 `+Z` 실측, `height 1.80m` · 65본 · 59,046 tris · 표정 morph 10종 · `walkNatural 1.00` · `runNatural 5.90` m/s 실측)
- 석조 PBR: `W.KIT`/각 `kit()` 의 `stoneSet`(`ashlar`·`roughstone`·`slate`) · `triScale` · `stoneColor` · `stoneSat` · `vcGain` · `envIntensity`
- 스테인드글라스: `glassSet`(`lancet`·`rose`) · `glassIntensity` · `glassTint` (텍스처 `vendor/textures/glass_{lancet,rose}_{map,emit,rough}.jpg`)
- 젖은 바닥: `W.ground.wet` / `W.plazaFloor.wet` (`pow`·`mul`·`puddle`·`scale`)
- 달: `vendor/night.engine.js` `buildMoon()` (원형 디스크·헤일로) + `W.sky` (shiftX/shiftY·backgroundIntensity·moonDir)
- 이동: `W.hero` (`walkSpeed`·`runSpeed`·`turnRate`·`accel`·`decel`·`arriveDist`·`arriveEase`) · 목표 링은 `afterReady()`의 `destRing`, 조향은 `simulate()`의 `destSteer`

## 품질 수치 (내장 `__w03.audit()` 실측 · Round 5 최종 측정)

- 콜라이더 `226`개(`THREE.Box3`) · 배치 인스턴스 `390`개 · 관통 `0`건 · 최대 관통깊이 `0` · `dotMin 0.9973` · 뒤로 걷기 `0` — Round 3 수치 그대로 유지(기본 레이아웃)
- 감사 상세: 가중치 합 `1.00000` · 스프링암 당김 2992프레임 · 최소 암 `0.18m` · 카메라 벽 내부 `0` · 지면 여유 최소 `1.292m` · 웨이포인트 50개 전부 도달(미도달 0) · 이동 거리 `224.3m` · 최고 속도 `4.70 m/s`(`mixer.timeScale = 1`)
- 꾸미기 콜라이더: 배치 1개 → `227`개, 2개 → `228`개로 즉시 동기화 · 초기화 후 `226`개 복귀 · 새 소품 `long_counter`(z 9.0) 배치 후 주인공이 z 9.67에서 실제로 막힘 확인
- 꾸미기 동작 검증(헤드리스 Chromium, 실제 포인터·키보드 이벤트): 팔레트 선택 → 고스트 추적 → 클릭 배치 → 바닥 드래그(0.25m 스냅) → X 화살표 기즈모 드래그 →
  회전 90°·15° 스냅 · 크기 1.5배 · Y 0.5m 슬라이더 → `Ctrl+Z`/`Ctrl+Y` → `D` 복제 · `Delete` 삭제 → 스냅 토글 →
  `layout.json` 다운로드·클립보드 복사 → 불러오기(병합 2개 추가·미지 타입 무시 / 덮어쓰기 2개) → 초기화·되돌리기 → 새로고침 후 localStorage 복원 — 전 항목 통과
- `layout.json` 본문·에디터 패널 DOM에 `.glb`·`vendor/`·출처 문자열 없음(팔레트 카드 이름은 한국어만)
- 줌아웃: 휠 45회로 `dist 72m` / 카메라 높이 62.2m 도달, 맵 네 모서리·관문·정원·회랑이 화면 안(NDC −0.9‥0.81 x, −1.07‥0.68 y) · 세로 430px에서는 핀치 줌 정상 동작(최대 147.6m)
- Round 5 검수: 프리뷰 3장(`preview/editor-zoomout.png`·`editor-active.png`·`mobile-editor.png`) 직접 확인 · 430px 가로 넘침 0(패널 좌우 8px, 하단 시트 52vh에 전체 내용 수납)
- 콘솔 에러 0 · 비로컬 요청 0 · 폴더 용량 `32.1MB`(35MB 이하)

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
| 주인공 Silver Mage — 은발 마법사 (게임용 GLB, 65본 · 클립 10종(`Idle`·`Walk`·`Jog` 사용) · 표정 morph 10종) | almighty.you `samples/avatars/mage-game.glb` — founden-bot/free-rigged-game-characters (Almighty, 모션 Quaternius CC0) | CC0 1.0 |
| VFX 스프라이트 (glow · spark · flame_atlas · smoke_atlas) | Kenney Particle Pack | CC0 1.0 |
| 엔진 | three.js r159 (GLTFLoader · RGBELoader) | MIT |
| 폰트 | Pretendard · Instrument Serif · JetBrains Mono | SIL OFL 1.1 |
