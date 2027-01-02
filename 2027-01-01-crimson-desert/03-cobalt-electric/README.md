# 공양식 03 · 코발트 일렉트릭 — ORBITAL VANGUARD (궤도 선봉)

폭풍 설산 고원과 **빙결의 고대 유적**을
실제 CC0 에셋(HDRI 스카이박스 · PBR 지형 텍스처 · 스캔 GLB 바위·유적·성상)으로 재구축한
스크롤 인터랙티브 3D 공양식 (8장면 · 실제 GLB 다중 에셋 · 클릭형 전시 카드)

> 이전 버전에 있던 절차적 도형 배경(Torus/Box/Cylinder 링·아치·기둥·바닥, 셰이더 하늘, 코드 행성)은 **전부 제거**했습니다.
> 하늘·조명·지형·바위·유적·성상·VFX 스프라이트까지 전부 다운로드한 외부 에셋으로만 구성하며, 코드로 남은 것은 안개(FogExp2)·스프라이트 파티클 구동 셰이더·리본 잔상·HUD 링 오버레이뿐입니다.
> v3.0부터 눈발·눈보라·반짝임·안개는 모두 `vendor/vfx/`의 **Kenney Particle Pack(CC0) 실제 알파 PNG 스프라이트**를 회전·UV 셀 샘플링으로 구동합니다(코드로 그린 입자 0).

## 실행
```bash
# 이 폴더에서 (또는 상위 폴더에서 tpl-03-cobalt-electric 폴더째)
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080 열기
```
> `index.html`을 파일로 직접 열면 브라우저 보안 정책(CORS) 때문에 `.glb`·`.hdr` 로딩이 막힙니다. 반드시 간단한 로컬 서버나 정적 호스팅(GitHub Pages / Vercel / Netlify)으로 여세요.

## 배포
- **Vercel**: 이 폴더를 그대로 드래그하거나 `vercel --prod` (프레임워크 없음 / 정적).
- **GitHub Pages**: 이 폴더 내용을 저장소 루트(또는 `docs/`)에 올리고 Pages 활성화.
- 외부 CDN 요청 **0** — three.js·GLTFLoader·RGBELoader·폰트·HDRI·GLB·텍스처가 모두 폴더 안에 들어 있습니다.

## 구성 — 하늘·지형·유적·전시물 전부 실제 에셋
| 파일 | 역할 | 출처 · 라이선스 |
|---|---|---|
| `vendor/hdri/snowy_hillside_2k.hdr` | 하늘 돔(배경) + PMREM IBL 환경광 (2K HDRI) | Snowy Hillside — Poly Haven · CC0 |
| `assets/terrain/snowfield_{diffuse,nor_gl,arm,displacement}.jpg` | 설산 고원 바닥/지형 — 2K PBR 텍스처 4종(색·노멀·ARM·변위). 변위 맵으로 지형 굴곡을 만들고 능선 밖은 설벽으로 솟습니다 | Snow Field Aerial — Poly Haven · CC0 |
| `assets/mountainside.glb` | 협곡을 병풍처럼 두른 대형 암벽(스캔) | Mountainside — Poly Haven · CC0 |
| `assets/rock_face_01.glb`, `rock_face_02.glb` | 길 양쪽 절벽·바위 노두 | Rock Face 01 / 02 — Poly Haven · CC0 |
| `assets/boulder_01.glb`, `rock_07.glb`, `rock_09.glb` | 길가 근경 바위 | Boulder 01 / Rock 07 / Rock 09 — Poly Haven · CC0 |
| `assets/modular_fort_01.glb` | 고대 석조 유적 — 성문 아치(랜딩 배경), 원형 탑, 성벽 모듈 8점 배치 | Modular Fort 01 — Poly Haven · CC0 |
| `assets/dead_tree_trunk_02.glb` | 눈 덮인 협곡의 쓰러진 고목 | Dead Tree Trunk 02 — Poly Haven · CC0 |
| `assets/gothic_statue.glb` | **EX-04 빙결의 수호성** — 왕관·사슬·책·검을 든 고딕 성상(실물 1.7m 스캔) | Gothic Statue — Poly Haven · CC0 |
| `assets/sheepgirl.vrm` | **HERO** — 2027 New Year sheep girl (VRM 0.x · 85관절 · 표정 17 · 스프링본 · 55,386 tris) | Almighty (almighty.you) · CC BY 4.0 |
| `assets/instrument.glb` | **EX-01** 계기 콘솔 | Vintage Spacecraft Instrument — Poly Haven · CC0 |
| `assets/compass.glb` | **EX-02** 천체 항법 컴퍼스 | Seadog's Compass — Poly Haven · CC0 |
| `assets/searchlight.glb` | **EX-03** 광학 탐조등 | Portable Searchlight — Poly Haven · CC0 |
| `vendor/vrm-hero.js` | VRM 리그 런타임 — humanoid 본 매핑 · 표정(블렌드셰이프) · 스프링본(옷고름·소매) · 보행/질주/도약/활공 포즈 | 자체 제작 |
| `vendor/three.min.js`, `vendor/gltf-loader.js`, `vendor/rgbe-loader.js` | three.js r159 + GLTFLoader + RGBELoader (전역 스크립트 변환) | three.js authors — MIT |
| `vendor/vfx/{flake,glint,smoke_a,smoke_b}.png` | v3.0 VFX 스프라이트 — 눈발 소프트 도트 · 얼음 반짝임 · 눈보라/안개 연기 퍼프 (로컬 번들, 런타임 외부 요청 0) | Kenney Particle Pack · CC0 1.0 |
| `vendor/fonts/` | Maplestory Light/Bold (게임 본문·라벨) · JalnanGothic (대제목) — 로컬 WOFF2 · Pretendard · Instrument Serif · JetBrains Mono (로컬 WOFF) | Maplestory (주)넥슨코리아 · JalnanGothic (주)여기어때컴퍼니 — 무료 사용·번들 허용(수정 금지) · `vendor/fonts/LICENSE.txt` / OFL |
| `index.html` | 8장면 스크롤 스토리 · 카메라/주인공 안무 · Raycaster 클릭 · 상세 드로어 · 2D 폴백 | — |

- GLB는 Poly Haven gltf 패키지를 **gltfpack**으로 경량화(간소화·양자화·WebP 텍스처)했고, 모듈 유적(`modular_fort_01.glb`)은 노드 이름을 유지하도록 원본 노드를 보존해 패킹했습니다.

## 주인공 교체 — 2027 양머리 여주 (v3.1)
- 기존 Xbot + 양 머리 장갑 조합을 **2027 New Year sheep girl (VRM 0.x)** 로 교체했습니다.
- `vendor/vrm-hero.js`가 `extensions.VRM`의 humanoid 본(52개 매핑)·블렌드셰이프(눈 깜빡임·미소)·스프링본(옷고름 8체인·소매 2체인)을 읽어 구동합니다. 이종 스켈레톤 리타게팅 없이 이 리그 전용 포즈(정지·보행·질주·도약·활공·착지)를 블렌딩하고, 발바닥 최저점을 지면에 고정합니다.
- 모델 정면은 로컬 −Z(`CFG.hero.front = -1`), 키 1.5 m, 발 접지 오차 0, 미끄러짐 없는 제자리 회전.


## 문구·색 바꾸기
- 문구: `index.html` 안 `[대괄호]` 부분(장면 8개 · EX 데이터 · 목차).
- 색: `<style>`의 `:root` 변수와 스크립트 상단 `CFG`(안개·노출·조명·캔버스 배치·전시물 좌표).
- 동작 범위: 스크롤 진행 `p`(0~1) → 8개 키프레임(주인공 이동 곡선 · 카메라 · 시선 · FOV)과
  `Idle → Run → Leap → Glide → Land` 가중치가 이어집니다.
- `CFG.props` / `CFG.fort` = 배치 목록(`[모델, x, z, 배율, ry, dy, rx, rz, 그림자, 모바일숨김]`), `CFG.exhibits` = 전시물 좌표.

## v3.0 — 실제 VFX 텍스처 · 충돌 방지 · 모션 교정
- **VFX**: `vendor/vfx/`의 Kenney Particle Pack(CC0) 알파 PNG를 Points 셰이더에서 회전·UV 셀 샘플링(α 컷 + 소프트 블렌딩)으로 구동. 눈발 620(모바일 240)·눈보라 연기 14(6)·얼음 반짝임 24(10)·안개 평면 6. 코드로 그린 눈송이/별/안개 캔버스 텍스처는 전부 제거.
- **충돌**: 배치된 절벽·바위·성벽·성상 123개를 `THREE.Box3` 콜라이더로 등록 → 주인공 스플라인 101샘플 전수 검사(관통 0). 카메라 스프링암은 매 프레임 `THREE.Raycaster`로 `heroFocus→camera`를 실제 메시와 교차 검사해 걸리면 장애물 앞 0.4m로 당기고, `camera.y ≥ terrainH+0.85`·히어로 최소 이격(2.35m)을 유지. 히어로 발은 점프/활공 구간 밖에서 `terrainH`에 정확히 밀착(최대 오차 0).
- **모션**: `p<0.06`은 제자리 Idle로 고정(뒤로 걷기 0), 진행 방향은 스플라인 접선과 일치, `Idle↔Walk↔Run` 가중치 합 1.0 정규화, 공중은 Run 클립의 단일 프레임을 고정하고 수동 본 꺾기(역관절)는 전부 제거. 실측 `dot(정면, 이동방향)` 최소 0.9998.
- 검증: 헤드리스 Chromium/SwiftShader WebGL2, 8스톱(p=0.00·0.14·0.28·0.42·0.56·0.70·0.85·1.00) 캡처 검수, 콘솔 에러 0 · 비로컬 요청 0.

## 검증 (로컬 HTTP + 헤드리스 Chromium/SwiftShader WebGL2)
- 콘솔 에러 0 · 비로컬 HTTP 요청 0 · 8장면 스크린샷 확인 · 전시물 클릭 → 드로어 정상 오픈.
