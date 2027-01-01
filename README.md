# Interactive 3D Showcase

붉은사막(Crimson Desert)의 아트 디렉션에서 길어 올린 **실사 배경 스크롤 인터랙티브 3D 월드** 아카이브.
하늘(HDRI) · 지형(PBR) · 건축 · 자연물 · 전시물을 실제 무료 CC0/CC-BY 스캔 에셋으로 로컬 번들했고,
런타임 **외부 요청 0**으로 동작합니다.

- **허브 (라이브)**: https://teacherkangms.github.io/pickle/
- **저장소**: https://github.com/teacherKangMS/pickle
- **로드맵**: [ROADMAP.md](ROADMAP.md)

## Day 1 — 붉은사막 다크 판타지 유적 (2027-01-01)

| # | 월드 | 컨셉 | 라이브 |
| --- | --- | --- | --- |
| 01 | **옵시디언 크롬** · Obsidian Chrome | 폭풍 전야의 잿빛 황혼, 화산암 절벽과 풍화된 흑석 고딕 성채 — 멀리 타오르는 앰버빛 지평선 | [열기](https://teacherkangms.github.io/pickle/2027-01-01-crimson-desert/01-obsidian-chrome/) |
| 02 | **아이보리 에디토리얼** · Ivory Editorial | 황혼의 붉은 고원과 사막 절벽, 아이보리 대리석 회랑과 아치가 이어지는 트래버틴 유적 | [열기](https://teacherkangms.github.io/pickle/2027-01-01-crimson-desert/02-ivory-editorial/) |
| 03 | **코발트 일렉트릭** · Cobalt Electric — Orbital Vanguard | 폭풍 설산 고원과 빙결의 고대 유적, 코발트 야광이 흐르는 능선 | [열기](https://teacherkangms.github.io/pickle/2027-01-01-crimson-desert/03-cobalt-electric/) |
| 04 | **포레스트 골드** · Forest Gold — Verdant Relic | 이끼 낀 고대 석조 숲 유적, 황혼의 금빛 햇살이 스며드는 에메랄드 협곡 | [열기](https://teacherkangms.github.io/pickle/2027-01-01-crimson-desert/04-forest-gold/) |

각 월드는 8장면(00 표지 → 07 결론)의 스크롤 스토리로 구성됩니다. 스크롤이 카메라와 주인공의 달리기 · 도약 · 활공 · 착지 안무를 이끌고,
화면 속 3D 전시물을 클릭하면 상세 카드가 열립니다. WebGL을 쓸 수 없는 환경에서는 2D 캔버스 + 카드 모드로 자동 전환됩니다. (01·02: WebGL 미지원 시 안내 표시)

### v2.0 확장팩 (2027-01-01)

4개 월드 전부에 **v2.0 확장팩**이 적용되었습니다.

- **원경 세계 확장** — 성채 · 회랑 · 협곡 · 성소 유적 스케일 확장, 하늘 대비·대기 원근 강화
- **살아있는 대기 아티팩트** — 01 재·불티·연기 / 02 꽃잎·황금 모래먼지·스파클 / 03 눈발·얼음 결정 / 04 낙엽·꽃가루·반딧불 (GPU 드리프트 입자)
- **3D 렌더링 기법 10종** — HDRI 태양 정렬 IBL · 2048 PCFSoft 그림자 · 최대 anisotropy PBR · 프레넬 림 셰이더 · 높이 안개 · 미세 노멀/러프니스 · GPU 아티팩트 · 볼류메트릭 갓레이 · ACES 톤맵 + 디더링 · 화덕 플리커·바운스·접촉 AO
- **문워크 수정** — 스크롤이 멈추면 즉시 정지(Idle)하고, 이동 방향을 따라 달리도록 회전·애니메이션 블렌드 정리
- **[세계관 기록] 로어 슬롯** — 전시물·장면 문구에 짧은 세계관 로어 추가, 04 드로어 배경 가시성 개선

## 원클릭 공양식 다운로드 (.zip)

각 월드의 최신 v2.0 폴더를 그대로 압축한 오프라인 공양식입니다. 폴더를 압축 해제한 뒤 그 안에서 정적 서버(`python3 -m http.server 8080`)를 띄우면 외부 요청 없이 로컬에서 바로 열립니다.

| # | 월드 | 공양식 .zip | 용량 | 라이브 |
| --- | --- | --- | --- | --- |
| 01 | 옵시디언 크롬 · Ashen Citadel v2 | [01-obsidian-chrome-v2.zip](https://teacherkangms.github.io/pickle/downloads/01-obsidian-chrome-v2.zip) | 19.0 MB | [열기](https://teacherkangms.github.io/pickle/2027-01-01-crimson-desert/01-obsidian-chrome/) |
| 02 | 아이보리 에디토리얼 · Sunlit Crimson Plateau v2 | [02-ivory-editorial-v2.zip](https://teacherkangms.github.io/pickle/downloads/02-ivory-editorial-v2.zip) | 31.7 MB | [열기](https://teacherkangms.github.io/pickle/2027-01-01-crimson-desert/02-ivory-editorial/) |
| 03 | 코발트 일렉트릭 · Stormy Highland Relic v2 | [03-cobalt-electric-v2.zip](https://teacherkangms.github.io/pickle/downloads/03-cobalt-electric-v2.zip) | 18.9 MB | [열기](https://teacherkangms.github.io/pickle/2027-01-01-crimson-desert/03-cobalt-electric/) |
| 04 | 포레스트 골드 · Overgrown Ancient Sanctuary v2 | [04-forest-gold-v2.zip](https://teacherkangms.github.io/pickle/downloads/04-forest-gold-v2.zip) | 23.6 MB | [열기](https://teacherkangms.github.io/pickle/2027-01-01-crimson-desert/04-forest-gold/) |

허브([index.html](https://teacherkangms.github.io/pickle/))의 각 월드 카드에도 `↓ 공양식 .zip` 다운로드 버튼이 있습니다.

## 저장소 구조

```
index.html                        다크 모노톤 랜딩 허브 (외부 CDN 요청 0)
thumbs/01-cover.png ~ 04-cover.png  각 월드 v2.0 대표 커버
2027-01-01-crimson-desert/
  01-obsidian-chrome/             월드 01 (index.html + vendor/ 로컬 에셋)
  02-ivory-editorial/             월드 02
  03-cobalt-electric/             월드 03 (index.html + assets/ + vendor/)
  04-forest-gold/                 월드 04
downloads/                        월드별 원클릭 공양식 .zip (v2.0, 4종)
ROADMAP.md                        12대 세계관 로테이션 일정
.nojekyll                         GitHub Pages Jekyll 처리 비활성화
```

## 로컬 실행

`.glb` · `.hdr` · 텍스처는 브라우저 보안 정책(CORS) 때문에 `index.html`을 파일로 직접 열면 로딩이 막힙니다. 저장소 루트에서 정적 서버를 띄워 여세요.

```bash
git clone https://github.com/teacherKangMS/pickle.git
cd pickle
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080 열기 → 허브에서 4개 월드 선택
```

개별 월드 폴더에서 바로 띄워도 됩니다.

```bash
cd 2027-01-01-crimson-desert/01-obsidian-chrome
python3 -m http.server 8080
# http://localhost:8080
```

## 외부 에셋 라이선스 요약

모든 에셋은 각 월드 폴더 안에 로컬 번들되어 있으며, 상세 출처는 각 월드의 `index.html` 하단 주석(또는 `03`·`04`의 `README.md`)에 표기되어 있습니다.

| 구분 | 출처 | 라이선스 |
| --- | --- | --- |
| HDRI 하늘 · IBL | Poly Haven (`the_sky_is_on_fire`, `evening_road_01_puresky`, `snowy_hillside_2k`, `river_walk_1_2k`) | CC0 1.0 |
| PBR 지형 텍스처 | Poly Haven (`burned_ground_01`, `cracked_red_ground`, `snowfield`, `forest_leaves_02`) | CC0 1.0 |
| 바위 · 절벽 · 나무 · 소품 · 성상 GLB | Poly Haven (Namaqualand 컬렉션, Modular Fort 01, Gothic Statue, Jacaranda Tree, Fern 02 등) | CC0 1.0 |
| 고딕 성채 · 석조 유적 키트 | Carve (`Wrenholt Gothic Abbey`), Grab3D (`Cozy Ancient Ruins`) | CC0 1.0 |
| 전시물 (01) | Khronos glTF Sample Assets — `ChronographWatch`, `SunglassesKhronos` / `Lantern`, `BoomBox` | CC BY 4.0 / CC0 1.0 |
| 주인공 캐릭터 | three.js examples — `Xbot` (01·02·03), `Soldier` (04) | CC0 / MIT |
| 양 머리 장갑 지오메트리 | `Ram with Curled Horns` (Mint) | CC0 1.0 |
| 3D 엔진 | three.js r159 · GLTFLoader · RGBELoader | MIT |
| 폰트 | Pretendard · Instrument Serif · JetBrains Mono (로컬 WOFF 번들) | SIL Open Font License 1.1 |

> CC BY 4.0 항목(`ChronographWatch`, `SunglassesKhronos` — Khronos glTF Sample Assets)은 원출처와 라이선스를 각 월드 `index.html` 하단 주석에 명시했습니다.
> 붉은사막(Crimson Desert, Pearl Abyss)의 아트 디렉션에서 **영감을 받은** 팬 메이드 아트 프로젝트이며, 원작의 에셋·코드·상표를 사용하지 않습니다.

## 크레딧

제작 · 배포: [@teacherKangMS](https://github.com/teacherKangMS)
