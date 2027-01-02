# 01 · 유물 아카이브 — Track A 고후킹 인터랙티브 3D 리빌 쇼케이스

스크롤 한 번으로 시선을 잡는 **현대적 에디토리얼 3D 유물 쇼케이스**입니다.
표지 → 보물상자 → 장검 → 마법 포탈 → 금룡 → 자유 관찰(궤도 뷰) 6개 챕터가 하나의 어두운 스튜디오 무대 위에서 이어집니다.
모든 문구가 `[대괄호]`로 표시되어 있어, **`index.html`의 대괄호 문구만 바꾸면** 수업·발표 자료로 바로 쓸 수 있습니다.
하늘·유물·글꼴·VFX 전부 로컬 번들(런타임 외부 요청 0), 유물 4종 모두 CC0 1.0입니다.

## 실행

```bash
python3 -m http.server 8080
# http://localhost:8080/2027-01-03-product-reveal/01-relic-reveal/
```
(`file://`로 열면 GLB 로드가 차단됩니다. 반드시 로컬 서버로 실행하세요.)

## 조작

| 입력 | 동작 |
| --- | --- |
| 스크롤 / 트랙패드 스와이프 | 챕터 전환 (챕터 단위 스냅) |
| 우측 챕터 점 `01`~`06` · `[다음 — …]` 버튼 | 해당 챕터로 이동 |
| `↓` `PageDown` / `↑` `PageUp` / `Home` / `End` | 다음·이전 / 처음 / 마지막 챕터 |
| 자유 관찰: 드래그(터치 한 손가락) | 무대 궤도 회전 |
| 자유 관찰: 휠 / 두 손가락 핀치 | 확대·축소 |
| 자유 관찰: 유물 클릭·탭 | 해당 유물 포커스 + 이름 칩 표시 |
| 자유 관찰: `[전체 보기]` / 빈 곳 클릭 / `Esc` | 전체 구도로 복귀 (Esc 두 번: 표지로) |

## 문구·장면 바꾸기

1. **문구**: `index.html` 안의 `[대괄호]`만 교체 (상단 바, 6개 챕터 제목·부제·버튼, 자유 관찰 캡션).
2. **카메라·조명·타이밍**: `vendor/relic.config.js`
   - `relics`: 유물 4종의 높이·위치·부양 높이·등장/퇴장 타이밍·강조 반경·반사 강도·환경광
   - `stations.desktop` / `stations.mobile`: 챕터별 카메라 위치·조준점·화각
   - `orbit`: 자유 관찰 궤도 초기값
   - `lights`: 챕터별 소프트박스 키라이트·림라이트·필·역광 헤일로 키프레임
   - `grade`: 챕터별 노출·Bloom·배경 밝기, `accent`: 챕터 포인트 색
3. **유물 교체**: `vendor/models/`의 GLB를 같은 파일명으로 바꾸면 높이 자동 정규화(바닥 정렬·중앙 정렬) 후 배치됩니다.

## 장면 구성

- **무대**: 어두운 광택 바닥(원형 인레이·중심 풀·가장자리 페이드) + 바닥 아래 거울 반사 복제 + 실시간 그림자(Soft PCF) + 따뜻한 IBL 반사.
- **조명**: 챕터마다 색과 세기가 다른 키 스포트라이트(그림자) + 강한 림 라이트 + 쿨 필 + 역광 헤일로(실제 CC0 glow 스프라이트). 챕터 전환은 조명·카메라·노출이 함께 보간됩니다.
- **유물 등장**: 보물상자는 로딩 직후 바닥에서 상승, 장검·포탈·금룡은 각 챕터 진입 시 반사 바닥에서 솟아오르고, 자유 관찰에서 넷이 다시 모입니다. 지나간 유물은 바닥 아래로 내려가며, 비주인공은 어둠 속으로 가라앉습니다.
- **포탈**: 3색 발광(시안 룬·라일락 원반·핑크 스월) 세기를 각각 다른 주기로 맥동 + 링 주위를 도는 3색 룬 불꽃 입자 + 보라 포인트 라이트.
- **입자**: Kenney CC0 PNG(`spark`, `glow`)를 이용한 부유 먼지·챕터 강조색 불티·포탈 룬 불꽃.
- **후처리**: three r159 코어 위에 직접 구현한 HDR 파이프라인(HalfFloat 타깃 → 소프트 임계값 추출 → 분리형 가우시안 3회 → ACES 톤매핑 → 비네트 → sRGB → IGN 디더). 미세 Bloom으로 금속·발광 하이라이트를 살립니다.
- **안티앨리어싱**: 1.25~1.4배 슈퍼샘플링(모바일 DPR 반영).

## AAA 그래픽 코어 (`graphics.core.js v1.0`) 연동 — After / Before

공용 모듈 `downloads/graphics-core/graphics.core.js`를 `vendor/graphics.core.js`로 동일 사본 번들해 기본 장착했습니다(외부 요청 0).

- **기본(After)**: `?q=` 자동 티어(PC high · 모바일 balanced · SwiftShader lite) + 아래 8개 모듈
  - `applyPipeline`: HDR HalfFloat → **Selective Bloom(threshold 1.15)** → **AgX + AgX look + 쉐도우 쿨블루 × 하이라이트 웜골드 그레이딩** → **AMD FSR1 RCAS(0.35) + IGN Dither** → 화면(파이프라인이 톤매핑·sRGB 담당)
  - `createTightShadow`: 키 라이트 방향을 따라 카메라 시선 중심을 추적하는 **24~32m Tight Shadow(texel snapping)** — 기존 키 스포트 그림자를 대체(이중 그림자 방지)
  - `createContactShadow`: 유물 4종 발밑 **곱연산 접지 원반 디칼**
  - `applyRimLight`: 유물 메시에 **프레넬 림(pow(1−N·V, 3.0))** 주입(금룡 0.34 · 보물상자 0.22 · 장검 0.26 · 포탈 0.08)
  - `applyPuddleClearcoat`: 바닥을 MeshPhysicalMaterial로 두고 **FBM 노이즈 마스크 젖은 웅덩이**(roughness 0.055 · clearcoat 0.9)
  - `applyMaxAnisotropy`: 모델 로드 후 모든 텍스처에 **Anisotropy Max**
- **비교용(Before)**: `?gfx=0` — 원래 파이프라인(ACES + Bloom 0.95 + 원래 스포트 그림자 + Standard 바닥) 그대로.
- **티어 강제**: `?q=ultra|high|balanced|lite`, 픽셀비 `?pr=1.5` (캡처용). 기본 모드는 티어 상한 DPR(고급 2 · 밸런스 1.5 · 라이트 1.0)을 따릅니다.
- **스크림 강화**: 림·반사·톤업 후에도 전 챕터 텍스트 대비 10:1 이상을 지키도록 좌/우 스크림과 자유 관찰(05) 방사형 스크림을 살짝 넓혔습니다.
- 검수 상태: `window.__relic.stats()`에 `gfx`, `gfxTier`, `post`(파이프라인 정보), `tightShadow`, `contactShadows`, `rims`가 포함됩니다. Before/After 검증 이미지는 `preview/gfx-before-after-relic.png`·`preview/gfx-after-dragon.png` 참고.

## 파일 구조

```
01-relic-reveal/
├─ index.html                 # UI·CSS·[대괄호] 문구·부팅
├─ README.md · CREDITS.txt
├─ preview/                   # cover · chest · sword · portal · dragon · free · mobile*
└─ vendor/
   ├─ relic.config.js         # 장면 설정
   ├─ relic.engine.js         # 3D 엔진 (three r159, 외부 의존 0 · graphics.core.js 장착 / ?gfx=0 해제)
   ├─ graphics.core.js        # 공용 AAA 그래픽 코어 v1.0 사본 (downloads/graphics-core/graphics.core.js와 동일)
   ├─ three.min.js · gltf-loader.js
   ├─ models/  (GLB 4종 + 라이선스 원문)
   ├─ sky/     (sky_night_2k.jpg 배경 · sky_warm_2k.jpg IBL)
   ├─ vfx/     (glow.png · spark.png + 라이선스)
   └─ fonts/   (메이플스토리 Light/Bold · 여기어때 잘난체 고딕 · Pretendard · Instrument Serif · JetBrains Mono, LICENSE.txt 포함)
```

## 검증 (헤드리스 Chromium · SwiftShader)

- 데스크톱 `1440×810`, 모바일 `430×932` 모두 **콘솔 에러·경고 0**, **비로컬 요청 0**(요청 30건 전부 로컬), **가로 넘침 0**.
- 6개 챕터 텍스트 영역: 배경 최대 휘도 기준 **대비 데스크톱 12.1~16.3 : 1 · 모바일 12.7~17.9 : 1** (본문 `#f5f0e6`, 기준 10:1 이상), 텍스트·오브젝트 겹침 0.
- 동작 확인: 휠 1회 스냅(→ 02 보물상자), 우측 점 클릭(→ 04), `[다음]` 버튼(→ 05), `End`(→ 06), 자유 관찰 드래그(카메라 7.0 m 이동)·휠 확대(13.5 → 11.8 m)·유물 클릭 포커스(칩 `[보물상자]`)·`[전체 보기]` 복귀·`Esc`(→ 표지), 모바일 탭 포커스.
- 미리보기: `preview/cover.png`, `preview/sword.png`, `preview/portal.png`, `preview/dragon.png`, `preview/mobile.png` (+ `chest.png`, `free.png`, `mobile-dragon.png`, `mobile-free.png`).

## 크레딧

에셋 출처·제작자·라이선스는 `CREDITS.txt`와 `vendor/*/`의 라이선스 원문을 참고하세요. (화면에는 에셋 파일명·출처를 노출하지 않습니다.)
