# 02 · 부유 하늘섬 신전 (Track B · 게임형 오픈맵 탐험 · v4.0 실사 PBR)

구름 바다 위 부유섬의 대리석 성역을 걸어 다니며 다섯 개의 성물을 찾는 3D 오픈맵 월드입니다.
런타임 외부 요청 0 · 하늘·지형·건축·석조·식생·주인공·VFX 전부 로컬 번들(Poly Haven CC0 100%).

## 실행

```bash
python3 -m http.server 8080
# http://localhost:8080/2027-01-02-openmap-adventure/02-sky-island-sanctuary/
```

## 조작

| 입력 | 동작 |
| --- | --- |
| `W A S D` / 방향키 | 카메라 기준 이동 (`Shift` 달리기) |
| 바닥 클릭 | 그 자리로 걸어가기 |
| 마우스·터치 드래그 | 궤도 카메라 회전 |
| 휠 | 카메라 거리 |
| 성물 클릭 / 하단 목록 클릭 | 성물 드로어 열기 |
| `ESC` / 배경 클릭 | 드로어 닫기 |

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
- 주인공: `W.hero` (클립 `idle-a` / `walk` / `jog`, 정면 `+Z` 실측, `height 1.62m`)

## 품질 수치 (내장 `__world` 감사 실측 · 헤드리스 Chromium/SwiftShader WebGL2)

- 콜라이더 `51`개(`THREE.Box3`, 머리 위 들보는 카메라 전용) · 자유 셀 이동 감사 `9,128`건 · 관통 `0`건
- 이동 시 `dot(heroForwardWorld, moveDeltaWorld)` 최솟값 `0.9305` (뒤로 걷기 0) · 발 접지 오차 `0`
- `Idle↔Walk↔Run` 정규화 가중치 합계 편차 `0` (`mixer.timeScale = 1` 고정)
- 카메라 스프링암 감사 `128`샘플 · 차단 당김 `32`회 · 최소 지면 여유 `1.742m`(≥0.85) · 최대 당김 `5.65m`(7.4→1.75)
- 무대 규모 `551` 메시 · `1,509,780` 트라이앵글 · 텍스처 `110` · 로딩 `5.1s`(소프트웨어)
- 검수 캡처: `cover.png`(1440×810) · `explore.png` · `modal.png` · `mobile.png`(390×844)

## 에셋 출처 · 라이선스

| 구분 | 출처 | 라이선스 |
| --- | --- | --- |
| 하늘 HDRI `sunflowers_puresky` 2k → 2048×1024 equirect(구름 바다 합성) → PMREM IBL | Poly Haven | CC0 1.0 |
| 바닥·건축 PBR 텍스처 (marble_tiles · marble_mosaic_tiles · marble_01 · white_sandstone_bricks · cobblestone_floor_08 · leafy_grass) | Poly Haven | CC0 1.0 |
| 석조 유물·조각·절벽·제기·화분·식생 GLB 21종 (텍스처 512px/ARM 256px 최적화) | Poly Haven | CC0 1.0 |
| 주인공 리깅 여성 캐릭터 (anime-gamer-girl, 자체 클립 20종) | mintdotgg/free-animated-3d-characters (carrabre) | CC0 1.0 |
| VFX 스프라이트 (glow · spark · flame_atlas · smoke_atlas) | Kenney Particle Pack | CC0 1.0 |
| 엔진 | three.js r159 (GLTFLoader) | MIT |
| 폰트 | Pretendard · Cinzel | SIL OFL 1.1 |
