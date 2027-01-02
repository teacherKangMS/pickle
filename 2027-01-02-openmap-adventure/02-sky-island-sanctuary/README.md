# 02 · 부유 하늘섬 신전 (Track B · 게임형 오픈맵 탐험 · v5.0 실사 PBR + 꾸미기 스튜디오)

구름 바다 위 부유섬의 대리석 성역을 걸어 다니며 다섯 개의 성물을 찾는 3D 오픈맵 월드입니다.
런타임 외부 요청 0 · 하늘·지형·건축·석조·식생·주인공·VFX 전부 로컬 번들(전 에셋 CC0 1.0).
Round 5에서 **전체 조감 카메라 줌아웃 · 스튜디오급 `[꾸미기]` 에디터 · 현대적 선명 조명 톤업 · 모바일 경량화**를 더했습니다.
**Round 5.5 주인공 교체**: 주인공을 **Silver Mage — 은발 마법사**(CC0 1.0 · 65본 · 59,046 tris · 클립 10종 · 표정 morph 10종 · 키 1.80m)로 바꿨습니다. 실측 정면 `+Z`·클립 이름(`Idle`/`Walk`/`Jog`)·접지 발 이동 속도(`walkNatural 1.00` · `runNatural 5.90` m/s)에 맞춰 `W.hero`를 재매칭했고, Draco+WebP 원본은 무압축 glTF 2.0으로 재포장해 r159 로더가 디코더 없이 엽니다(런타임 확장·외부 요청 0).

**Round 6 · 마법 포털 2기 + 제단 옆 보물상자 + 섬 하부 암반 밀봉 (2027-01-02)**
- **마법 포털 2기** — 남쪽 광장 왼쪽 `(-3.5, 9.0)` → **`[초원 바람 마을]`**, 오른쪽 `(3.5, 9.0)` → **`[야간 등불 축제 거리]`**.
  포털 중심 **2.2 m 안**에서 하단에 **`[E] / 클릭 → [대상 월드] 이동`** 버튼이 뜨고(자동 텔레포트 없음), `E` 키 · 버튼 클릭 · 포털 메시 클릭 → **화이트/골드 페이드(0.52 s)** 뒤 상대 경로(`../01-wind-meadow-village/` · `../03-lantern-night-market/`)로 실제 이동합니다.
  3색 발광(시안 룬 · 라일락/핑크 스월)은 `emissiveIntensity` 맥동 · 헤일로 스프라이트 · 포인트라이트, 포털 몸체는 `Box3` 콜라이더(관통 0). 스폰 지점 `(0, 6.4)`은 4.4 m 거리라 시작하자마자 프롬프트가 뜨지 않습니다.
- **보물상자 1개** — 신전 제단 옆 대리석 단상 `(3.15, 0.54, -8.3)` · 1.3배 · `Box3` 콜라이더(`hx 0.69 · hz 0.5 · top 1.36`, 관통 0).
- **섬 하부(무대 아래) 수리** — 모바일에서 아래를 내려다보거나 올려다볼 때 깨져 보이던 문제를 고쳤습니다.
  - 허공에 분리되어 떠 있던 바위 파편 2조각(`13,-4.4,-15` · `-14.5,-5.2,11.5`)을 **제거**.
  - 하부 암반(`mountainside` · `rock_face_01/02`)과 바닥 원판·테두리 스커트(`floor` · `mosaic` · `grass` · `rimrock`)에 **`THREE.DoubleSide`** 적용 → 단면(오픈 껍질)의 안쪽이 비쳐 뚫리던 부분이 양면으로 막힘.
  - 하부 암반 9조각 + 달빛 정원 하부 3조각을 위로 올려(상판 테두리 스커트 하단보다 **0.5 m 이상 깊게 overlap**, 최고점은 바닥면 아래 `-0.05‥-0.08 m`) **틈 0**으로 밀봉, 북쪽 절반에는 `mountainside`를 180° 돌려 한 겹 더 깔았고, 바닥 원판 아래 `y -0.045`에 암반 색 밀봉 캡 원판(반지름 11.96 m, 정원 4.34 m)을 추가했습니다.
- 폴더 용량 `28.2MB`(40MB 이하).

**GIGA-02 · 반경 140 m(지름 280 m) 8구역 대확장 · 솔리드 암반 하부 · 금룡 · 4K 하늘 (2027-01-02 · v6.0)**
- **8개 구역 (`E1`~`E8`)** — E1 성소 본섬(기존) / E2 거울 연못·대리석 회랑(`-46,0`, r18, y0.6) / E3 별의 관측대(`0,-66`, r16, y7.4 · 20 m 석조 관측탑 + 황동 천구의) / E4 조각상 정원(`58,-52`, r18, y6.5 · 12주 페르골라 + 조각상 10좌 + 헤지 미로) / E5 회랑 수도원(`72,2`, r22, y2.6 · 12각 회랑 + 종탑 26 m) / E6 하늘 대아치문(`56,64`, r17, y-2.0 · 폭 14 m 아치 + 계단 8단) / E7 거상 유적(`-68,52`, r20, y-4.0 · 거상 2좌 + 무너진 열주 6 + 폐허 담 + **금룡 수호자**) / E8 구름 폭포(`-74,-46`, r19, y4.0 · 하늘 연못 + 폭포 14 m + 정자).
- **부유섬 16곳 + 연결 디딤섬 9 + 구름다리 18경간** — 다리 최대 경사 `|rise|/span = 0.278` (≤ 0.28), 포석 데크 + 석조 난간. 도보로 본섬 ↔ 전 구역 왕복 가능(연결성 감사 전 셀 도달).
- **InstancedMesh 1,001개 (37 메시)** — `mulberry32` 시드 고정, LOD1 GLB, 화단·수목·바위·화분·제기·등주·샹들리에. 거리별 충돌 콜라이더 등록.
- **하부 솔리드 밀봉** — 모든 섬 아래에 폐쇄형(closed manifold) `rock_face_03/04` 원본 1 + 경량 클러스터(같은 GLB 버텍스 클러스터 데시메이션 `_lite`) 23 + `coastal_cliff_04` 띠 + 실사 암석 텍스처 돔 속심. 어느 각도에서도 판때기·구멍·찢어짐 0.
- **4K 선명 하늘** — `sky/sky_4k.jpg`(4096×2048)를 전용 스카이 돔(`scene.background` 대체 · 대비 ×1.20)으로 렌더, PMREM IBL 조명은 기존 `sky/sky.jpg` 유지.
- **구역 귀환 포털 7기** — 각 구역 입구 `P-E2`~`P-E8` → `[성소 본섬] 귀환`(같은 월드 안에서 스폰 광장으로). 기존 `to01`/`to03` 마법 포털 2기는 그대로.
- **보물상자 7개**(구역별 1) · 확장 카메라(`maxDist 150` · `overview.dist 132` · `far 980` · `fog 0.0024`).
- 폴더 용량 약 `44MB`(45MB 이하). ※ `git commit/push` 는 하지 않았습니다.

**AAA 그래픽 코어 v1.0 장착 + 디딤섬 암반 보강 (2027-01-02)**
- `vendor/graphics.core.js`(v1.0.0 · 49.7 KB · 전역 `GraphicsCore`)를 `index.html`에서 로드. **기본 After = graphics.core.js ON**, **`?gfx=0` = Before(기존 ACES 파이프라인 그대로)**.
- After 활성 모듈: **AgX + Grade**(쉐도우 쿨블루 × 하이라이트 웜골드 · `exposure 1.08` · 과노출 방지) · **Selective HDR Bloom**(threshold 1.15) · **RCAS 샤프닝 0.35 + IGN 디더링** · **Tight Shadow**(태양 라이트 24~28 m 박스 · texel-snap · 플레이어 추적) · **Contact Shadow Decal**(주인공 · 보물상자 8개 · 기둥 45개 발밑, 곱연산) · **Rim Light**(Silver Mage `0.24` · 금룡 수호자 `0.30`) · **Anisotropy Max**.
- 디딤섬 폴리시: 원경/중경 디딤섬 `J1`·`J2`·`J3`(남서 하늘길) 하부 암반 두께·입체감 보강 — 기존 번들 `rock_face_04` 원본 1개 + 경량 클러스터 레이어(3층) + `rockBody` 깊이 상향(`max(3.4, r×0.92)`) + `coastal_cliff` 2기. 신규 파일 0.
- 검증 API: `__world.gfx`(`info()` · `pipeline()` · `tight()` · `rims()` · `contacts()` · `heroContact()` · `islandsBoost()` · `exposure()` · `setExposure()`).

**학습 스테이션 · `edu.station.js` v1.0 실장착 (2027-01-02)**
- **파일** — `vendor/edu.station.js`(v1.0.0 · 77,586 B · md5 `12b2ae5a…` · 외부 요청 0 · CSS 자동 주입) · `vendor/edu.station.units.json`(통합사회2·윤리와 사상 8단원 · 복습 퀴즈 24문항 · 01·03과 중복 0). 월드 스크립트 뒤에 `<script src="vendor/edu.station.js">` + `EduStation.init({ worldId: 'openmap-02', unitsJson: './vendor/edu.station.units.json' })`.
- **저장** — `localStorage['edu.station.v1::openmap-02']`(월드별 분리 키 · 01·03과 독립). 새로고침 후에도 스탬프·정답률 유지.
- **8단원 ↔ 02 GIGA 8구역(E1~E8) 1:1 매핑** (`vendor/edu.station.units.json`의 `zones[].id`·`place`):

| 구역 | 02 구역 이름 | 단원 | 배지 |
| --- | --- | --- | --- |
| `E1` | 성소 본섬 · 성역 광장 · 제단 · 성소의 문 | 정의와 공정한 분배 | 정의 |
| `E2` | 거울 연못 회랑 | 인권의 역사와 보장 | 인권 |
| `E3` | 별의 관측대 | 과학기술과 책임 있는 시민 | 기술 |
| `E4` | 조각상 정원 | 문화 다양성과 다문화 사회 | 문화 |
| `E5` | 회랑 수도원 | 시민 불복종과 양심 | 불복종 |
| `E6` | 하늘 대아치문 | 평화와 공존의 윤리 | 평화 |
| `E7` | 거상 유적 | 미래세대 책임과 세대 간 정의 | 미래 |
| `E8` | 구름 폭포 | 환경윤리와 자연과의 공존 | 환경 |

- **연결 지점**
  - **상단 중앙 HUD 배지 `학습 0/8 완료`** — 클릭 → `학습 지도` 드로어(8구역 목록·전체 정답률·선생님 도구: 수업 JSON 불러오기 / 학습 기록 내보내기 / 기록 초기화) → 구역 클릭 → 단원 요약 드로어(핵심 개념 3줄 · 키워드 5칩 · 심화 질문 · 3지선다/OX 퀴즈 3문항 · 오답 시 `다시 도전` · 3문항 통과 시 스탬프).
  - **상단 `[학습 스테이션]` 버튼(`#eduEntry`)** — 지금 서 있는 구역(E1~E8)의 단원을 바로 연다. `__world.state().pos`로 현재 구역을 판정(E1 본섬은 좌표 영역, E2~E8은 `WORLD_CONFIG.giga.islands`의 각 구역 반경·최근접)해 라벨·완료 표시(`.is-done`)를 갱신. 모바일 ≤480px에서는 아이콘 원형 버튼으로 축약.
  - **유물 드로어의 금빛 `[학습 스테이션]` 버튼(`#drawerEdu`)** — 5개 성물(`altar`·`door`·`horse`·`guardian`·`bust`, 모두 `eduZone: 'E1'`) 드로어에 `[학습 스테이션] · <단원명> · E1 구역` 버튼을 표시(모듈의 `[data-edu-zone]` 클릭 위임 → `EduStation.openZone('E1')`) → 클릭 시 세계관 드로어가 닫히고 학습 드로어가 열림. 스탬프 후에는 `[학습 완료 · 다시 보기]`(`is-done`)로 바뀜.
  - **완료 반영** — HUD `학습 n/8 완료` + 진행 바, `document.body.dataset.eduStamps`, `#eduEntry.is-done`, 유물 드로어 버튼 `is-done`. `ESC`는 학습 드로어와 세계관 드로어를 함께 닫음.
- **수정 지점** — 단원 내용은 `vendor/edu.station.units.json`만 교체(같은 `id` 구역의 진행도 유지). 성물→구역 매핑은 `vendor/w02.config.js`의 `artifacts[].eduZone`, `worldId`·`unitsJson` 경로는 `index.html` 하단 `EduStation.init({...})`.
- **검증 요약(2027-01-02 · 헤드리스 Chromium SwiftShader · 로컬 정적 서버)** — 데스크톱 1280×720: HUD 배지 `학습 0/8 완료` 상단 중앙(x 543~737 · y 20~66)이 브랜드·구역 칩·`[발견]`·`[학습 스테이션]`·`[꾸미기]`와 겹침 0 · 모바일 390×844: 배지 스택(x 12 · y 64~108) 겹침 0 · 가로 넘침 0 · 단원 드로어는 모바일 바텀시트(뷰포트 내부 · 닫기 44×44 · 보기 52px). 콘솔 에러 0 · 경고 0 · 비로컬 요청 0 · 리로드 후 `학습 1/8 완료` 유지.

**Pass A · 셰이딩 맥스 리프트 (2027-01-02 · Pillar 1 + Pillar 2 + 공기감 정렬 + Steering 포털/박공)**
- **모듈** — `vendor/w02.passA.js` v1.0.0 (전역 `PassAShade`, 39KB). 기존 재질의 `onBeforeCompile`에 체인 주입해 `graphics.core.js` Rim 훅과 공존. 검증 API `__world.passA.info()/sun()/setTime(t)`.
- **Silver Mage (Pillar 1)** — `hero()`: MeshPhysicalMaterial 승격 · 하늘빛 `#98C7F5` / 대리석 바운스 `#DFC49C` 헤미스피어 바운스를 셰이더에 동기화 · 이중 Fresnel 림(태양측 황금 `#FFE2A3` pow 3.2 · 하늘 백림 `#7AB8FF` pow 2.8) · 높이/캐비티 그라데이션(발끝·코트 하단 → `#24324D` 청회색 0.70/0.77/0.90 감산, 어깨·깃·은발 밝게) · 하향 노멀 주름 음영 · 텍스처 색 분류로 재질 분리(파란 코트 roughness 0.83 · 은발 0.40 · 은제 장식 metalness 0.90 / roughness 0.22 · 부츠 0.36 + 미세 clearcoat) · 피부/은발 미세 SSS · 발밑 Contact AO 유지(0.66).
- **석조 신전 (Pillar 2)** — `stone()`: 메시별 `aH`(세계 Y 정규화 · 지면 접지 여부 반영) 속성 베이킹 → World-space height gradient(하단 청회색 캐비티 → 중단 아이보리 → 상단 황금) + 월드 3D FBM 석재 노이즈 + 줄눈(0.62×1.35m 코스) + 하향면·포켓 캐비티 + 선별 clearcoat(대리석 0.16~1.0 마스킹 · roughness 0.42) + 상단 태양 림 + 태양측 하이라이트. 대상: `marble`(cc 1.0→마스킹) · `block` · `oldwall` · `mosswall` · `clayroof` · `planks` · 석상 4종(gothic / horse / bust / firepit — 대리석 톤 매칭).
- **신전 박공 부조 프리즈 (Steering)** — `vendor/textures/temple_pediment_{albedo,normal,rough}.jpg`(2048×288, 로컬 절차 합성) 제작 → `makePediment` 전용 재질(MeshPhysical, normalScale 1.8) + 정규화 UV(u 0..1 · v 0..1). 태양 원반·날개·월계관·삼각 테두리 부조와 트리글리프/로제트 띠를 알베도·노멀·러프니스로 투영. 엔타블라처 중간 띠 전면/후면에는 같은 텍스처 하단 띠(offset 0.004 · repeat 0.085)를 프리즈 데칼로 부착.
- **전경 마법 포털 (Steering)** — 로컬 제작 **전용 아치 텍스처** `vendor/textures/portal_stone_{albedo,normal,rough}.jpg`(1024² · 로컬 평면 x −1.12..1.12 · y 0..2.40 매핑 · 아치 환대 룬 11자 + 기둥 룬 + 트리글리프 기단) 제작 → `portalBody`에서 GLB 아틀라스 UV를 전용 평면 UV로 교체, 금박 룬 인레이 발광 + 금박 에지 림. 중앙은 `portalSwirl` — 보텍스 텍스처 `portal_vortex.jpg`(512²) 3중 역회전 레이어 + 절차 나선/링/코어 + 펄스의 **다층 회전 소용돌이 ShaderMaterial** (NormalBlending, 최대 알파 0.93 · 화이트아웃 없음).
- **천체 마법진 데칼** — `vendor/textures/astrolabe_albedo.jpg`(512² · 로컬 절차 합성) → 광장 중앙 모자이크(r 2.66 · 완만 회전)와 신전 제단 앞 바닥(r 1.50)에 Additive 데칼(금빛).
- **부유섬 암반** — `rock()`: 윗면(`normal.y > 0.65` 부근) 이끼/초원 블렌드 + 측면/하단 슬레이트 블루 `#334663` + 지층 사인 그라데이션 + 하부 뎁스 감산(최대 36%) + 하늘/태양 림. 대상: `rock_face_01/02/03/04(_lite)` · `mountainside` · `coastal_cliff_04` · `boulder_01` · `rock_moss_set_02` · `gigarock` 돔.
- **금룡** — `dragon()`: metalness 0.88 · roughness 0.24~0.38 · 샴페인 골드 알베도(날개 은백 → 골드) · 복부 앰버 바운스 · 황금 외곽 림(0.42) · 호흡 발광 펄스(sin 1.35rad/s · 0.06).
- **공기감/그레이딩 정렬** — 골든아워 태양 고도 **26°**(스카이 힌트 방위각 유지 · `#FFE5B4` · sunIntensity 4.0) · 헤미 `#98C7F5/#DFC49C` 0.58 · 안개 `#d3e1f0` 0.0025 · AgX look(contrast 1.13 · slope 1.05 · sat 1.28) · Complementary Split Toning(shadowCool 0.885/0.96/1.135 · highlightWarm 1.12/1.03/0.865) · Selective Bloom **threshold 1.35**·knee 0.42·bloom 0.18 · exposure 0.97.
- **커스텀 텍스처 교체 가이드(Nano Banana 3 등 원화용)** — 같은 파일명으로 덮어쓰면 즉시 반영(코드 수정 불필요): ① `portal_stone_albedo.jpg` 1024² (정사영 아치 평면: 금박 룬 알베도, 회색=비금속·주황-금색=발광 검출) ② `portal_vortex.jpg` 512² (검정 배경 가산 보텍스) ③ `temple_pediment_albedo.jpg` 2048×288 (7.1:1 정면 부조, 좌우 대칭) ④ `astrolabe_albedo.jpg` 512² (검정 배경 금선 마법진). 노멀/러프니스는 동명 `_normal`/`_rough` 교체.
- **검증(헤드리스 Chromium SwiftShader · 2027-01-02)** — 콘솔 에러 0 · 경고 0 · 비로컬 요청 0 · 콜라이더 582(동일) · 관통 0 · `sim` minDot 0.9664 / 0.8931 / 0.9996(기존과 동일) · 카메라 감사 128샘플 35차단 minClear 1.742(동일) · `edu.station` 정상 오픈(정의와 공정한 분배 · 3문항) · 포털 9기 · `graphics.core.js` 8/8 기능 유지 · 폴더 약 44.7MB.
- 최종 산출물(비교샷): `tmp/flagship-02-a/compare-cover.png` · `compare-hero.png` · `compare-temple-dragon.png` · `compare-portal.png` · `compare-temple.png` · `compare-dragon.png` · `compare-templewide.png` · `compare-mobile.png` · `after-mobile.png`.

**Pass B · 대기 원근·신의 빛줄기·3단 파티클·스플릿 토닝 (2027-01-02 · Pillar 3 + Pillar 4)**
- **모듈** — `vendor/w02.passB.js` v1.0.0 (전역 `PassBAtmos`, 약 25KB · 외부 요청 0). `world.engine.js` boot에서 `PB.init()` · `PB.applyHaze(scene)` 호출, 검증 API `__world.passB.info()/sun()/setTime(t)`.
- **높이 기반 공중 안개 (Height-based Aerial Haze)** — 모든 월드 재질(석조·암반·금룡·주인공·소품·인스턴스·데칼, 600+ 머티리얼)에 `onBeforeCompile` 체인으로 `#include <fog_fragment>` 대체 주입(PassA 셰이더와 공존 · 스튜디오 에디터가 나중에 놓는 소품에도 적용).
  - 근경 0~35m: 안개 0(선명·고대비 유지) → 85m ≈ 8% → 140m ≈ 28% → 200m ≈ 54% → 250m ≈ 69% (`1 − exp(−((d−32)/170)^2.0) × 0.86`).
  - **구름바다 높이 띠**: y 1.5m 아래부터 짙어져 y −8.5m 이하에서 최대(0.76) — 발밑 구름바다를 따뜻한 크림-세룰리안 안개로 감싸 부유섬 하부를 자연스럽게 융해(근거리는 10~72m 거리 램프로 서서히).
  - **청금색 원근**: 안개 색 = 세룰리안 `#B4CCE6` ↔ 태양측 웜골드 `#EFD6A6`(태양 방향 정렬 `pow 3.0`), 구름바다 띠는 크림 `#ECE3D0` ↔ 그늘 `#93B4D9`. 고도 8~26m 이상은 30% 옅게, 원경은 채도 20% 감쇠.
  - **하늘 돔 블렌드** — `sky-dome-4k` 프래그먼트 셰이더 교체: 수평선 ±4.9° 컨버전스 밴드(안개색 0.58) + 하반구를 절차 FBM 구름바다(크림-세룰리안 · 느린 드리프트 · 태양측 금빛)로 블렌드해 수평선과 원경 부유섬 경계의 끊김 제거.
- **볼류메트릭 신의 빛줄기 (God Rays)** — 태양 벡터(`__world.passA.sun()` el 26° · `[-0.509, 0.438, 0.741]`)와 정확히 같은 진행 방향 `-sun`으로 정렬된 **4장**의 알파 빌보드 쿼드(단일 `BufferGeometry` + 전용 `ShaderMaterial`, AdditiveBlending · depthTest 유지로 열주·지붕에 자연 차폐):
  `temple-arch-main`(opacity 0.14 · 13m · 폭 3.0m) · `temple-arch-left`(0.095 · 11.5m · 1.9m) · `temple-altar`(0.11 · 12m · 1.55m) · `dragon-altar`(E7 금룡 관통 · 0.13 · 16m · 3.4m).
  카메라 축 빌보드 + 폭 가우시안 테이퍼 + 스트리크 FBM·미세 명멸, 축 정면 정렬(>0.88)·근접(<3.5m) 각도/거리 페이드 — 최대 알파 0.14(클램프 0.15), 블룸 임계 1.35 미만, 시야 방해·화이트아웃 0.
- **3단 깊이 파티클** — 정점 셰이더 구동 `THREE.Points` 3레이어(CPU 0 · 시드 고정 · 모바일 0.72×):
  `near` 하늘 티끌 150개(카메라 추적 20×9×20m · 2.4~5.2cm · 상승 0.10~0.26m/s · 황금), `mid` 황금 꽃가루 200개(56×26×56m · 9~19cm), `far` 원경 보케 200개(군도 ±105m × y −22~30m · 0.50~1.05m · 세룰리안↔골드). 천천히 상승·사인 흔들림·명멸, 근접/원거리 페이드, 픽셀 크기 상한(42/34/26px).
- **시네마틱 스플릿 토닝 최종 미세 튜닝 (Pillar 4)** — AgX 유지 · `bloom threshold ≥ 1.35`(knee 0.42 · bloom 0.18) · IGN Dither ON · RCAS ON(sharpness 0.36 · denoise 0.34). 분리 톤: 그림자 청록-코발트 `shadowCool [0.878, 0.966, 1.152]` · 하이라이트 따뜻한 골드 `highlightWarm [1.128, 1.032, 0.858]` · look contrast 1.14 · slope 1.05 · saturation 1.29 · grade saturation 1.105 · vignette 0.30.
- **검증(헤드리스 Chromium SwiftShader · 2027-01-02 · `tmp/gfx-w0203/audit-02-passB.json`)** — 콘솔 에러 0 · 경고 0 · 비로컬 요청 0(요청 295 · w02.passB.js 1건 증가) · 콜라이더 582 · 관통 0(자유 셀 이동 8,920건) · `sim` minDot 0.9664 / 0.8931 / 0.9996(Pass A와 동일) · 카메라 감사 128샘플 35차단 minClear 1.742(동일) · 포털 9기 · 에디터 열기/닫기 정상 · `edu.station` 기능 테스트 통과(8단원 · 퀴즈 스탬프 · 리로드 유지) · `graphics.core` 8/8 · 폴더 약 44.7MiB(45 이하).
- 최종 산출물(비교샷): `tmp/flagship-02-b/compare-cover-ab.png` · `compare-overview-ab.png` · `compare-temple-dragon-ab.png`(아치·신전·금룡 3단) · `after-mobile-b.png` · 보너스 `compare-farsea-ab.png`.

## 실행

```bash
python3 -m http.server 8080
# http://localhost:8080/2027-01-02-openmap-adventure/02-sky-island-sanctuary/
```

## 조작

| 입력 | 동작 |
| --- | --- |
| `W A S D` / 방향키 | 카메라 기준 이동 (가속·감속 스무딩, `Shift` 달리기) |
| 바닥 클릭 | 목표 링이 표시된 자리로 걸어가기 (장애물 앞에서는 미끄러지듯 통과) |
| 마우스·터치 드래그 | 궤도 카메라 회전 (8px 이상 움직이면 클릭이 아닌 드래그) |
| 휠 / 두 손가락 핀치 | 카메라 거리 — 최대 150 m까지 빠져 하늘섬 전체·구름다리·원경 부유섬 조감 |
| 우측 레일 `＋` `－` `⤢` | 확대 · 축소 · 조감도(하늘섬 전체를 한눈에 보는 시점으로 비행) |
| 우측 레일 `[꾸미기]` | 꾸미기 스튜디오 열기/닫기 |
| 성물 클릭 / 하단 목록 클릭 | 성물 드로어 열기 |
| `ESC` / 배경 클릭 | 드로어 닫기 |
| 포털 앞 2.2 m 안에서 `E` / 하단 `[E] / 클릭 → [대상 월드] 이동` 버튼 / 포털 클릭 | 화이트·골드 페이드 후 `01 초원 바람 마을` · `03 야간 등불 축제 거리` 로 실제 이동 (자동 텔레포트 없음) |

## 꾸미기 스튜디오 (`[꾸미기]`)

| 입력 | 동작 |
| --- | --- |
| 팔레트 카드 클릭 → 바닥 클릭/탭 | 바닥(그리드)에 자동 스냅 배치 (데스크톱은 반투명 미리보기 고스트, 모바일은 시트가 접힌 채 바닥 탭) |
| 소품 클릭(또는 화면상 박스 내부 클릭) | 선택 — 주황 받침 링 · 하늘색 회전 고리(15° 눈금) · 위쪽 높이 손잡이 · Box3 외곽 표시 |
| 소품 몸통 끌기 / 방향키 | X·Z 이동 (그리드 스냅 0.5 m, 지면 높이 자동 재스냅) |
| 회전 고리 끌기 / `Q` `E` / 회전 슬라이더 | Y축 회전 — 15° 스냅 (스냅 끄면 1° 자유) |
| 높이 손잡이 끌기 / `PageUp` `PageDown` | Y 이동 0.1 m 스텝 |
| 인스펙터 입력·슬라이더 | 정밀 X / Y / Z · 회전(0~345°, 15° 스텝) · 크기 0.50~2.50× |
| `Ctrl+Z` / `Ctrl+Y`(또는 `Ctrl+Shift+Z`), 툴바 | Undo / Redo (최대 80단계, 선택 항목 유지) |
| `Ctrl+D` / `Delete`·`Backspace` | 복제 / 삭제 |
| `G` · 툴바 `[그리드 스냅]` | 그리드 스냅(0.5 m · 회전 15°) 켜기/끄기 |
| `ESC` | 대기 해제 → 선택 해제 → 탐험 복귀 |
| `[탐험으로]` | 편집 종료 — Box3 콜라이더 최종 갱신, 새 소품 안에 서 있으면 밖으로 이동 |

- 팔레트 22종: 실제 번들 PBR GLB 20종(석상·천마·흉상·문·화로·청동 유등·나무 등불·성배·호리병·도자기·화분·고사리·칼라테아·앵초·가자니아·페리윙클·관목·바위 2종) + 같은 대리석 PBR 재질로 빚은 `[대리석 기둥]`·`[대리석 벤치]`. 화면에는 한국어 이름만 보이고 에셋 파일명·출처는 노출되지 않음.
- 편집 중 배치·이동·회전·높이·크기 변경마다 `localStorage`(`sky-sanctuary-layout-v1`)에 자동 저장되고, 다시 열면 그대로 복원.
- `[내보내기]` → `layout.json` ( `{ version, world, savedAt, items:[{kind,x,y,z,rot,scale}] }` ), `[불러오기]` → 위 형식 JSON, `[초기화]` → 두 번 눌러 확인 후 모두 비우기.
- 탐험 모드로 돌아가는 순간 놓인 모든 소품의 `Box3`(살짝 6 cm 축소)가 콜라이더로 등록되고, 다시 편집하면 자동으로 지우고 다시 계산합니다.

## Round 5 개선 사항

**1. 카메라 줌아웃 확장**
- `camera.maxDist` 12.5 → **82 m**, `maxPitch` 1.05 → **1.43 rad(82°)** — 하늘섬 전체와 구름다리·원경 부유섬 7기까지 한눈에 내려다보는 조감 시점까지 자유롭게 빠집니다.
- 휠을 거리 비례(`cam.dist *= exp(deltaY × 0.0017)`)로 바꾸어 가까이서도 멀리서도 체감 속도가 일정하고, 두 손가락 **핀치 줌**을 추가했습니다.
- 우측 레일 `⤢` `[조감도]` 버튼은 `yaw -0.52 · pitch 0.97 · dist 54`로 1.1초 부드럽게 비행합니다.
- **버그 수정**: 메인 루프 `update()`에서 `updateCamera(dt)`가 빠져 있어 실시간 이용 시 드래그·휠 카메라가 따라오지 않던 문제를 고쳤습니다(라운드 1부터 존재).

**2. 스튜디오급 `[꾸미기]` 에디터**
- 평소에는 미니멀 HUD 유지 — 우측 레일의 `[꾸미기]`를 누를 때만 스튜디오 패널(데스크톱 384 px 우측 패널, 모바일 68vh 바텀 시트)이 열립니다.
- 팔레트 썸네일은 목록을 열 때 실제 3D 모델을 작은 캔버스로 한 번 렌더해 만든 실물 썸네일이고, 소품을 고르면 반투명 고스트가 바닥을 따라다니며 놓을 수 없는 곳에서는 빨간 링으로 바뀝니다. 모바일은 소품을 고르는 동안 시트가 하단 한 줄로 접혀 바닥이 보입니다.
- 선택 기즈모: 주황 받침 링, 24눈금 회전 고리(15°), 높이 손잡이, `Box3Helper` 외곽선. 작은 꽃·잔가지는 메시가 가늘어도 화면상 `Box3` 안을 누르면 선택됩니다.
- Undo/Redo는 스냅샷 스택(최대 80), 선택 항목은 순번으로 이어서 유지됩니다.

**3. 현대적·선명한 오픈월드 조명 톤업**
- 노출 1.10 → 1.12, 태양 2.7 → 3.7(0xfff3e0), 하늘 바운스 hemi 0.46 → 0.56(0x86c8ff / 0xffe8c2), 안개 0xd9e9f9·0.0068 → **0xc6e1ff·0.0038**(부드러운 대기 원근, 원경이 하늘로 녹음).
- 포스트: 대비 1.10 · 채도 1.24 → **1.32** · 쿨한 섀도 리프트(`[0, 0.002, 0.011]`) + 따뜻한 하이라이트 게인(`[1.022, 1.0, 0.978]`) · 신규 **8탭 하이라이트 블룸**(`bloom 0.26 · threshold 0.86`, HDR 반경 2~5 px) · 비네트 0.16.
- 재질 틴트: 바닥·자갈을 쿨한 대리석 톤으로, 식생을 더 싱그러운 그린으로, 절벽 틴트를 밝은 뉴트럴로. 하늘 배경 0.88로 깊은 블루 + 흰 구름바다, 상단 CSS 워시를 옅은 블루 틴트로 교체.
- `W.pivotFix`(허공 풀 제거) · 원경 부유섬 암반 하체 · 제단 정지 거리(z=-5.27)는 그대로 유지 — 기존 감사 수치 동일.

**4. 모바일 경량화 점검**
- 모바일(굵은 포인터 또는 짧은 변 700 px 미만) 티어: 픽셀비 상한 1.75 → **1.45**, 섀도 맵 2048 → **1024**, 포스트 MSAA 2 → **1** (`W.mobile`에서 조정, `state().dpr`로 확인).
- 모바일 430×932 실측: 가로 넘침 0(닫힘·열림·접힘 모두), 스크롤 폭 430, 탭으로 배치·시트 접힘 동작, 콘솔 에러 0.
- (참고) 무대 규모는 Round 2와 동일한 약 3.4 M 트라이앵글 — 원경 부유섬 7기의 `mountainside`×7 + `rock_face`×42가 대부분이며, GPU 컬링으로 통상 2~4기만 그려집니다.

## Round 2 개선 사항

- 화면에서 기술 출처·에셋 표기 전면 제거(하단 우측 크레딧 삭제, 크레딧은 이 README와 `vendor/CREDITS.md`에만 유지)
- HUD 간소화: 상단 좌측 제목 + 상단 우측 `[성역 광장]`·`발견 n/5` 배지 + 하단 중앙 성물 칩·짧은 안내 한 줄(드로어 열리면 자동 숨김)
- 이동감: 걷기 1.35→1.60 · 클릭 1.65→1.95 · 달리기 4.0→4.5 m/s, 가속 22 · 감속 30 m/s², 방향 스무딩, AABB push-out 슬라이딩 충돌
- 클릭-투-무브: 이중 목표 링(팝·펄스) 표시, 장애물 안쪽을 클릭하면 도달 가능한 지점으로 목표 보정, 막힌 채 멈추면 목표 자동 해제
- 원경 부유섬 7기: 납작한 원판 아래를 `mountainside` + `rock_face_01/02` 암반으로 감싸 진짜 부유섬 하체로 마감, `shrub_03`·`fern_02` 원점(XZ 중심) 보정으로 허공에 뜬 식생 제거
- 제단 화로 앞 정지 거리 `z=-5.63 → -5.27` (+0.36 m)

## 세계관 성물 5곳

1. `[성물 01 · 화염]` `[꺼지지 않는 제단]` — 신전 중앙 돌화로(불꽃 VFX + 따뜻한 화광)
2. `[성물 02 · 문]` `[성소의 문]` — 신전 북벽의 아치형 참나무 큰 문
3. `[성물 03 · 기념]` `[천마의 상]` — 광장 동편 대좌 위 백대리석 천마
4. `[성물 04 · 수호]` `[수호자의 석상]` — 신전 계단 서편 대좌의 청동 사제상(동편 쌍둥이 포함)
5. `[성물 05 · 흉상]` `[하늘의 흉상]` — 구름다리 건너 공중 정원의 대리석 흉상

## 공양식 수정 지점

- 문구: `vendor/w02.config.js` 의 `texts` · `artifacts` (전부 `[대괄호]`)
- 분위기: `W.post` · `W.sky` · `W.light` · `W.fog` · `W.mats` · `index.html` `:root`
- 배치: `W.arch` (신전·회랑·개선문·구름다리·제단·대좌) · `W.props` (석조·제기·식생·절벽)
- 주인공: `W.hero` (클립 `Idle` / `Walk` / `Jog`, 정면 `+Z` 실측, `height 1.80m` · 65본 · 59,046 tris · 표정 morph 10종)
  - `walkNatural 1.00` · `runNatural 5.90` m/s — 클립의 접지 발 이동 속도를 실측해 타임스케일이 지면 속도와 맞습니다(발 미끄러짐 0).
- 식생 원점 보정: `W.pivotFix` (로컬 XZ 중심이 원점이 아닌 GLB의 중심 이동값)

## 품질 수치 (내장 `__world` 감사 실측 · 헤드리스 Chromium/SwiftShader WebGL2)

- 콜라이더 `51`개(`THREE.Box3`, 머리 위 들보는 카메라 전용) · 자유 셀 이동 감사 `9,120`건 · 관통 `0`건 · 슬라이딩 `103`건
- 소품 5종(석상·벤치·기둥·화분·고사리) 배치 후: 콜라이더 `56`개 · 감사 `8,256`건 · 관통 `0`건 · 배치 후에도 걷기 동일
- 이동 시 `dot(heroForwardWorld, moveDeltaWorld)` 최솟값 `0.8931` (기준 `>0.85`) · 발 접지 오차 `0`
- `Idle↔Walk↔Run` 정규화 가중치 합계 편차 `0` (`mixer.timeScale = 1` 고정)
- 최고 속도 걷기 `1.60` · 달리기 `4.50` · 클릭 이동 `1.95` m/s · 제단 화로 앞 정지 `z=-5.27`
- 카메라 스프링암 감사 `128`샘플 · 차단 당김 `32`회 · 최소 지면 여유 `1.742m`(≥0.85) · 최대 당김 `5.65m`(7.4→1.75)
- 카메라 한계 실측: 휠 줌아웃 `7.4 → 82`, 줌인 최소 `2.4`, 핀치 `20 → 82`, 조감 `yaw -0.52 · pitch 0.97 · dist 54`
- 꾸미기 흐름 실측: 배치(그리드 스냅 `-0.5, 2.0`) → 끌어 이동(`2.5, 3.5`) → 회전 고리 `0°→90°` → 높이 `0→1.2` → 크기 `1.8×` → `Ctrl+Z`×2/`Ctrl+Y`×2 → `Ctrl+D` → `Delete` → `layout.json` 내보내기 → 불러오기(3종) → 초기화(0개·콜라이더 51) → 리로드 후 자동 복원(1개·콜라이더 52) · 콘솔 에러 0 · 비로컬 요청 0
- 무대 규모(주인공 포함) `618` 메시 · `3,451,609` 트라이앵글 · 콘솔 에러 0 · 비로컬 요청 0
- 검수 캡처(Round 5): `editor-zoomout.png`(조감 + 우측 레일) · `editor-active.png`(스튜디오 + 선택 기즈모 + 인스펙터) · `mobile-editor.png`(430×932 모바일 시트)
- Round 2 캡처: `cover.png`(1440×810) · `explore.png` · `modal.png` · `mobile.png`(390×844)
- **Round 6 실측**: 콜라이더 `54`개(기존 51 + 포털 2 + 보물상자 1) · 자유 셀 이동 `8,848`건 · 관통 `0`건 · 카메라 감사 `128`샘플 · 차단 당김 `35`회 · 최소 지면 여유 `1.742m` · 최대 당김 `5.65m`(Round 5.5와 동일)
- 포털 프롬프트 실측: 스폰에서 숨김 · `(-3.5, 7.9)`에서 `[E] / 클릭 → [초원 바람 마을] 이동` · `(3.5, 7.9)`에서 `[E] / 클릭 → [야간 등불 축제 거리] 이동` · 포털로 걸어 들어가면 `z 8.22`에서 멈춤(관통 0) · 1.6 s 대기해도 자동 이동 없음
- 보물상자 실측: `(3.15, -6.4)`에서 제단 쪽으로 걸어 들어가면 `z -7.50`에서 멈춤(관통 0)
- 왕복 이동 실측: `02 → 03`(하단 버튼 클릭) · `02 → 01`(`E` 키) 실제 URL 이동 · 콘솔 에러 `0` · 비로컬 요청 `0`
- 하부 밀봉 검수: 아래에서 올려다본 `preview/w02-under-fixed.png` · 휴대폰 시점 확인샷 직접 확인(구멍·찢어짐·떠 있는 파편 0)
- Round 6 검수: 프리뷰 `preview/w02-portal.png` 직접 확인 · 폴더 `28.2MB`(40MB 이하)

## 파일 구성

- `index.html` — HUD · 우측 시점 레일(`＋` `－` `⤢` `[꾸미기]`) · 스튜디오 패널 스타일 · 포털 프롬프트/페이드 · 스크립트 로드
- `vendor/graphics.core.js` — AAA 그래픽 코어 v1.0 공용 모듈(Tight Shadow · Contact Shadow · Rim · AgX+Grade · Selective Bloom · RCAS+IGN · Anisotropy Max)
- `vendor/portal.system.js` — 마법 포털 공용 시스템(배치 · 콜라이더 · 근접 프롬프트 · 페이드 이동)
- `vendor/scene/portal_magic.glb` · `vendor/scene/chest_treasure.glb` — Round 6 포털 · 보물상자
- `vendor/w02.config.js` — 문구 · 팔레트(`editor.palette` 22종) · 카메라 · 조명/포스트 · 배치
- `vendor/w02.passA.js` — Pass A 셰이딩 라이브러리(`PassAShade`) — Silver Mage 톤 매칭 · 석조/암반/금룡 입체 셰이딩 · 포털 룬 석조/소용돌이 셰이더 · `aH` 높이 베이킹
- `vendor/w02.passB.js` — Pass B 대기 라이브러리(`PassBAtmos`) — 높이 기반 공중 안개 · 하늘 돔 구름바다 블렌드 · 신의 빛줄기 4장 · 3단 깊이 파티클 · 스플릿 토닝 미세 튜닝
- `vendor/textures/` — Pass A 로컬 제작 커스텀 텍스처 8장(729KB): `temple_pediment_{albedo,normal,rough}.jpg` · `portal_stone_{albedo,normal,rough}.jpg` · `portal_vortex.jpg` · `astrolabe_albedo.jpg`
- `vendor/world.engine.js` — 렌더러 · 스카이/포스트 · 건축 · 충돌 · 카메라 · 꾸미기용 호스트 훅(`__world.host`)
- `vendor/w02.editor.js` — 꾸미기 스튜디오(팔레트 · 썸네일 · 기즈모 · 히스토리 · 저장/내보내기) · 검증 API `__world.editor`

## 에셋 출처 · 라이선스

| 구분 | 출처 | 라이선스 |
| --- | --- | --- |
| 하늘 HDRI `sunflowers_puresky` 2k → 2048×1024 equirect(구름 바다 합성) → PMREM IBL | Poly Haven | CC0 1.0 |
| 바닥·건축 PBR 텍스처 (marble_tiles · marble_mosaic_tiles · marble_01 · white_sandstone_bricks · cobblestone_floor_08 · leafy_grass) | Poly Haven | CC0 1.0 |
| 석조 유물·조각·절벽·제기·화분·식생 GLB 21종 (텍스처 512px/ARM 256px 최적화) | Poly Haven | CC0 1.0 |
| 주인공 Silver Mage — 은발 마법사 (게임용 GLB, 65본 · 클립 10종(`Idle`·`Walk`·`Jog` 사용) · 표정 morph 10종) | almighty.you `samples/avatars/mage-game.glb` — founden-bot/free-rigged-game-characters (Almighty, 모션 Quaternius CC0) | CC0 1.0 |
| VFX 스프라이트 (glow · spark · flame_atlas · smoke_atlas) | Kenney Particle Pack | CC0 1.0 |
| Round 6 마법 포털 (3색 발광 룬·스월, 18,818 tris) | Grab3D — Magic Portal (`grab3d.com/models/props/magic-portal/`) | CC0 1.0 |
| Round 6 보물상자 (1k PBR, 0.96×0.62×0.52 m) | Poly Haven — Treasure Chest (Rico Cilliers) | CC0 1.0 |
| Pass A 커스텀 텍스처 8장 (박공 부조 · 포털 아치 룬 · 보텍스 · 천체 마법진) | 로컬 절차 합성(기저 석조 = Poly Haven `old_stone_wall_02` CC0) | 프로젝트 내부 자산 |
| 엔진 | three.js r159 (GLTFLoader) | MIT |
| 폰트 | Pretendard · Cinzel | SIL OFL 1.1 |
