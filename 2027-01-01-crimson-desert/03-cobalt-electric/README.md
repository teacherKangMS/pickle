# 공양식 03 · 코발트 일렉트릭 — ORBITAL VANGUARD (궤도 선봉)

붉은사막(Crimson Desert) 아트 디렉션에서 길어 올린 **폭풍 설산 고원 · 빙결의 고대 유적**을
실제 CC0 에셋(HDRI 스카이박스 · PBR 지형 텍스처 · 스캔 GLB 바위·유적·성상)으로 재구축한
스크롤 인터랙티브 3D 공양식 (8장면 · 실제 GLB 다중 에셋 · 클릭형 전시 카드)

> 이전 버전에 있던 절차적 도형 배경(Torus/Box/Cylinder 링·아치·기둥·바닥, 셰이더 하늘, 코드 행성)은 **전부 제거**했습니다.
> 하늘·조명·지형·바위·유적·성상·눈 입자까지 전부 다운로드한 외부 에셋으로만 구성하며, 코드로 남은 것은 안개(FogExp2)·눈 입자·리본 잔상·HUD 링 오버레이뿐입니다.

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
| `assets/xbot.glb` | **HERO** — Xbot (idle/run 클립) | three.js examples — MIT |
| `assets/instrument.glb` | **EX-01** 계기 콘솔 | Vintage Spacecraft Instrument — Poly Haven · CC0 |
| `assets/compass.glb` | **EX-02** 천체 항법 컴퍼스 | Seadog's Compass — Poly Haven · CC0 |
| `assets/searchlight.glb` | **EX-03** 광학 탐조등 | Portable Searchlight — Poly Haven · CC0 |
| `vendor/ramhead-data.js` | 양 머리 장갑 지오메트리 — `Head` 본에 밀착 장착 | Ram with Curled Horns — Mint · CC0 1.0 |
| `vendor/three.min.js`, `vendor/gltf-loader.js`, `vendor/rgbe-loader.js` | three.js r159 + GLTFLoader + RGBELoader (전역 스크립트 변환) | three.js authors — MIT |
| `vendor/fonts/` | Pretendard · Instrument Serif · JetBrains Mono (로컬 WOFF) | 각 폰트 라이선스(OFL) 유지 |
| `index.html` | 8장면 스크롤 스토리 · 카메라/주인공 안무 · Raycaster 클릭 · 상세 드로어 · 2D 폴백 | — |

- GLB는 Poly Haven gltf 패키지를 **gltfpack**으로 경량화(간소화·양자화·WebP 텍스처)했고, 모듈 유적(`modular_fort_01.glb`)은 노드 이름을 유지하도록 원본 노드를 보존해 패킹했습니다.

## 양 머리 장갑 비율 보정 (03·04 공통)
- 기존: 지오메트리 원척도(높이 1.24m)로 장착 → 성인 키의 70%에 달하는 과대 비율.
- 수정: `Head` → `HeadTop_End` 본 사이 거리(머리 높이, Xbot ≈ 0.18m)를 재서 **장갑 높이 = 머리 높이 × 1.6 ≈ 0.29m**로 축소(`MS = headLen*1.6/1.24`), 얼굴(+Z)이 진행 방향(−Z)을 보도록 180° 회전해 부착, 안면판·뿔 컬·발광 안구가 두개골에 밀착되도록 위치를 다시 계산했습니다. 01·02와 같은 "날렵한 헬멧" 비율입니다.

## 문구·색 바꾸기
- 문구: `index.html` 안 `[대괄호]` 부분(장면 8개 · EX 데이터 · 목차).
- 색: `<style>`의 `:root` 변수와 스크립트 상단 `CFG`(안개·노출·조명·캔버스 배치·전시물 좌표).
- 동작 범위: 스크롤 진행 `p`(0~1) → 8개 키프레임(주인공 이동 곡선 · 카메라 · 시선 · FOV)과
  `Idle → Run → Leap → Glide → Land` 가중치가 이어집니다.
- `CFG.props` / `CFG.fort` = 배치 목록(`[모델, x, z, 배율, ry, dy, rx, rz, 그림자, 모바일숨김]`), `CFG.exhibits` = 전시물 좌표.

## 검증 (로컬 HTTP + 헤드리스 Chromium/SwiftShader WebGL2)
- 콘솔 에러 0 · 비로컬 HTTP 요청 0 · 8장면 스크린샷 확인 · 전시물 클릭 → 드로어 정상 오픈.
