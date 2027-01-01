# 🌾 [초원 바람 마을] · 01-wind-meadow-village

Day 2 · Track B (게임형 탐험 · 오픈맵) · Set 01 — 밝은 낮, 바람 부는 푸른 언덕과 석조 마을을 걸어 다니며 다섯 곳의 기록을 찾는 3D 오픈맵.

- 실행: `python3 -m http.server 8080` → `http://localhost:8080/` (런타임 외부 요청 0)
- 문구 수정: `vendor/village.config.js` 의 `copy` · `landmarks` (모든 문구는 `[대괄호]` 공양식)

## 조작
| 입력 | 동작 |
| --- | --- |
| `W A S D` / 방향키 | 카메라 기준 이동 (기본 달리기) |
| `Shift` | 걷기 (Idle ↔ Walk ↔ Run 가중치 실시간 블렌드) |
| 바닥 클릭 | 클릭 지점까지 자동 이동 (Raycaster + 지면 링 마커) |
| 드래그 | 궤도 카메라 (요/피치) |
| 휠 | 카메라 거리 (4.5 ~ 16 m) |
| 우물 · 풍차 · 종루 · 시장 · 여관 클릭 / 핀 | 기록 드로어 슬라이드 오픈 (`ESC` 닫기) |

## 월드 구성
- 지형: 244 m PBR 잔디 지형(언덕 높이 함수, 마을 중심 평탄) + 자갈 광장 + 경로 리본 4개(남/북/동/서), 이동 경계 r=58 m
- 건물·자연: 반목조 집 4채 · 여관 · 대장장이 · 종루 · 풍차(날개 회전) · 우물 · 천막 3개 · 마구간 · 울타리 · 수레 · 건초 · 들판(밀·텃밭) · 나무 90그루 · 풀 3,400 · 꽃 · 바위 (Quaternius CC0 `.glb`, 총 70종)
- 주인공: Quaternius Ultimate Modular Women — Medieval (CC0, 정면 +Z 실측) + CC0 애니메이션 소스(idle-a/walk/jog)를 본 월드 로드 시 리타게팅
- 충돌: 배치된 모든 건물·울타리·바위·나무(총 114개) OBB 콜라이더 + 원형 반경 0.42 m 밀어내기(임의 각도 슬라이딩)
- 카메라: heroFocus → desiredCameraPos 스프링암, 콜라이더 Raycaster 로 장애물 `0.4 m` 앞 당김, `camera.y ≥ terrainH + 0.85`
- VFX: Kenney Particle Pack / Foliage Sprites (CC0) 실제 PNG — 바람 꽃잎(leaf_atlas), 꽃가루(glow), 모닥불·대장간 연기(smoke_a), 클릭 링(glow), 풀·밀·나무 바람 스웨이 셰이더
- HUD: 컴팩트 원형 미니맵(우하단) + 방향 컴퍼스 리본(우상단) + 바람 지표 + 기록 0/5 카운터

## 에셋 출처 · 라이선스 (전부 로컬 번들)
| 구분 | 출처 | 라이선스 |
| --- | --- | --- |
| 하늘 HDRI · IBL | Poly Haven `kloofendal_48d_partly_cloudy_puresky` (2k → 2048×1024 JPG 톤맵) | CC0 1.0 |
| 지형 PBR 텍스처 | Poly Haven `leafy_grass` · `grassy_cobblestone` · `grass_path_2` (1k) | CC0 1.0 |
| 건물·자연·들판 모델 | Quaternius Medieval Village / Ultimate Nature / Ultimate Crops Pack (GLB) | CC0 1.0 |
| 주인공 모델 | Quaternius Ultimate Modular Women — Medieval | CC0 1.0 |
| 애니메이션 소스 | mint.gg `anime-gamer-girl` (idle-a · walk · jog) | CC0 1.0 |
| VFX 스프라이트 | Kenney Particle Pack 1.1 · Foliage Sprites | CC0 1.0 |
| 엔진 | three.js r159 · GLTFLoader | MIT |
| 폰트 | Pretendard · Instrument Serif · JetBrains Mono | SIL OFL 1.1 |

## 검증 요약 (헤드리스 Chromium/SwiftShader WebGL2)
- 콜라이더 114개 · 경로 6,159스텝 관통 0 · 벽 슬라이딩 관통 0(5.59 m 활주) · 카메라 504표본 위반 0
- 이동 정면 정렬 `dot` 최소 1.0 (6,159프레임) · 뒤로 걷기 0 · Idle/Walk/Run 가중치 합 오차 0 (monotonic)
- `mixer.timeScale = 1` 고정 · 리타게팅 클립 3종(idle-a · walk · jog) · 모델 정면 +Z (FootL−Chest z = +0.222 m)
- 콘솔 에러 0 · 비로컬 요청 0 · 폴더 전체 약 13 MB (35 MB 이하)
