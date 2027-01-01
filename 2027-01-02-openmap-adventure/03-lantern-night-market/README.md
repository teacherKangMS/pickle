# 03 · 야간 등불 축제 거리 (Track B · 게임형 오픈맵 탐험 · v3.0)

석조 야시장 골목과 화덕 광장을 걸어 다니며 다섯 개의 등불 기록을 찾는 3D 오픈맵 월드입니다.
런타임 외부 요청 0 · 모든 하늘·지형·건축·소품·주인공·VFX 로컬 번들.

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

## 품질 수치 (내장 `__w03.audit()` 실측)

- 콜라이더 `141`개(`THREE.Box3`) · 배치 인스턴스 `209`개 · 관통 `0`건 · 최대 관통깊이 `0`
- `dot(heroForwardWorld, moveDeltaWorld)` 최솟값 `1.0000` (표본 5803, 뒤로 걷기 0)
- `Idle↔Walk↔Run` 정규화 가중치 합계 `1.00000` (편차 0, `mixer.timeScale = 1`)
- 카메라 스프링암: 3919프레임 당김 · 최소 암 길이 `0.18m` · 벽 내부 진입 `0` · 지면 여유 최소 `1.29m`(≥0.85)

## 에셋 출처 · 라이선스

| 구분 | 출처 | 라이선스 |
| --- | --- | --- |
| 밤하늘 HDRI (kloppenheim_02_puresky 1k → PMREM) | Poly Haven | CC0 1.0 |
| 바닥 PBR (cobblestone_floor_08 · monastery_stone_floor) | Poly Haven | CC0 1.0 |
| 석조 건축 키트 (arcade · lancets · gable · tower · spire · portal · ruin_arch · buttress · rubble) | Wrenholt Gothic Abbey kit (Carve) | CC0 1.0 |
| 로마 아치 · 수도교 · fire pit | Poly Haven | CC0 1.0 |
| 등불·노점·음식·소품·석상·철문 (24종, 텍스처 512px 최적화) | Poly Haven | CC0 1.0 |
| 주인공 리깅 여성 캐릭터 (anime-gamer-girl, 20클립) | mintdotgg/free-animated-3d-characters (carrabre) | CC0 1.0 |
| VFX 스프라이트 (glow · spark · flame_atlas · smoke_atlas) | Kenney Particle Pack | CC0 1.0 |
| 엔진 | three.js r159 (GLTFLoader · RGBELoader) | MIT |
| 폰트 | Pretendard · Instrument Serif · JetBrains Mono | SIL OFL 1.1 |
