/*!
 * edu.station.js — 공용 교육 학습·복습 스테이션 모듈 v1.0.0
 * ---------------------------------------------------------------------------
 * 모든 3D 오픈월드(01·02·03 및 향후 일일 월드)에 그대로 꽂아 쓰는 단일 드롭인 모듈.
 *  · 의존성 0 · 외부 CDN 요청 0 · CSS 자동 주입(RPG 게임 폰트 스택 호환)
 *  · JSON 스키마 기반: 단원 요약(핵심 개념 3줄·키워드·심화 질문) + 3지선다/OX 퀴즈
 *  · 구역 스탬프 · 진행도 HUD · localStorage 월드별 분리 저장 · JSON 가져오기/내보내기
 *
 * 사용법 (3줄):
 *   <script src="vendor/edu.station.js"></script>
 *   <script>
 *     EduStation.init({ worldId: 'openmap-01', unitsJson: './units.json', onStampChange: fn });
 *   </script>
 *
 * 유물/비석 클릭 연결:
 *   방법 A) 유물 버튼에 data-edu-zone="F1" 속성만 달면 자동으로 열립니다.
 *   방법 B) 월드 코드에서 EduStation.openZone('F1') 를 호출합니다.
 *
 * 라이선스: 내부 프로젝트용 (강민수 님 3D 오픈월드 공용 모듈)
 */
(function (global) {
  'use strict';

  if (global.EduStation && global.EduStation.__eduStation) return;

  var VERSION = '1.0.0';
  var STYLE_ID = 'edu-station-style';
  var ROOT_ID = 'edu-station-root';
  var STORAGE_PREFIX = 'edu.station.v1::';
  var SCHEMA_UNITS = 'edu-station.units/v1';
  var SCHEMA_RECORD = 'edu-station.record/v1';

  /* ------------------------------------------------------------------ */
  /* 아이콘 (인라인 SVG — 외부 요청 0)                                    */
  /* ------------------------------------------------------------------ */
  var IC = function (path, extra) {
    return '<svg class="es-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + path + '</svg>';
  };
  var ICONS = {
    book: IC('<path d="M3 9.5l9-5 9 5-9 5z"/><path d="M7 12v4.2c0 1.3 2.2 2.3 5 2.3s5-1 5-2.3V12"/><path d="M21 9.5V15"/>'),
    close: IC('<path d="M6 6l12 12M18 6L6 18"/>'),
    back: IC('<path d="M15 5l-7 7 7 7"/>'),
    check: IC('<path d="M5 12.5l4.5 4.5L19 7"/>'),
    checkThick: IC('<path d="M5 12.5l4.5 4.5L19 7"/>', ' stroke-width="3"'),
    arrow: IC('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    upload: IC('<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M5 20h14"/>'),
    download: IC('<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/>'),
    play: IC('<path d="M7 5l12 7-12 7z"/>'),
    map: IC('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>')
  };

  /* ------------------------------------------------------------------ */
  /* 자동 주입 CSS                                                        */
  /* ------------------------------------------------------------------ */
  var CSS = [
    '.es-root{',
    '--es-ink:#fff6e4;--es-ink2:#d8d2c0;--es-ink3:#c4bfad;',
    '--es-gold:#ffcb7c;--es-gold2:#f2b24a;--es-gold-deep:#e9a23b;',
    '--es-good:#8cf0b0;--es-bad:#ffb4a8;',
    '--es-line:rgba(255,203,124,.20);--es-line2:rgba(255,203,124,.42);',
    '--es-sans:"Maplestory","Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,-apple-system,sans-serif;',
    '--es-display:"JalnanGothic","Maplestory","Pretendard",system-ui,sans-serif;',
    '--es-mono:"JetBrains Mono","Maplestory",ui-monospace,SFMono-Regular,Menlo,monospace;',
    'font-family:var(--es-sans);color:var(--es-ink);',
    '-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;',
    '}',
    '.es-root *,.es-root *::before,.es-root *::after{box-sizing:border-box}',
    '.es-root button{font-family:inherit;color:inherit;-webkit-tap-highlight-color:transparent}',
    '.es-root button:focus-visible,.es-root [tabindex]:focus-visible{outline:2px solid var(--es-gold);outline-offset:2px}',
    '.es-svg{width:1em;height:1em;display:block;flex:none}',

    /* ---------- HUD 배지 (상단 중앙 / 좁으면 좌상단 아래로 스택) ---------- */
    '.es-hud{position:fixed;z-index:14;left:var(--es-hx,50%);top:var(--es-hy,20px);transform:translateX(var(--es-tx,-50%));',
    'display:inline-flex;align-items:center;gap:10px;height:46px;min-height:44px;padding:0 15px 0 7px;margin:0;',
    'border:1.5px solid var(--es-line2);border-radius:999px;cursor:pointer;white-space:nowrap;',
    'background:linear-gradient(165deg,rgba(19,40,32,.95),rgba(9,22,18,.93));',
    '-webkit-backdrop-filter:blur(14px) saturate(1.15);backdrop-filter:blur(14px) saturate(1.15);',
    'box-shadow:0 12px 30px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,230,180,.14);',
    'transition:transform .22s cubic-bezier(.2,.8,.2,1),border-color .2s,box-shadow .2s,opacity .4s,left .25s,top .25s;',
    '}',
    '.es-hud:hover{border-color:var(--es-gold);transform:translateX(var(--es-tx,-50%)) translateY(-1px);box-shadow:0 16px 34px rgba(0,0,0,.44),inset 0 1px 0 rgba(255,230,180,.18)}',
    '.es-hud:active{transform:translateX(var(--es-tx,-50%)) scale(.985)}',
    '.es-hud-ico{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;flex:none;font-size:17px;',
    'background:radial-gradient(circle at 32% 28%,#ffd98a,#e9a23b 60%,#c9772a);color:#2a1a05;',
    'box-shadow:inset 0 0 0 2px rgba(255,255,255,.5),0 4px 10px rgba(201,119,42,.4)}',
    '.es-hud-txt{display:flex;flex-direction:column;align-items:flex-start;gap:1px;line-height:1.12}',
    '.es-hud-lab{font-size:9.5px;font-weight:700;letter-spacing:.08em;color:var(--es-gold)}',
    '.es-hud-val{font-size:13px;font-weight:600;color:var(--es-ink);letter-spacing:.01em}',
    '.es-hud-val b{font-family:var(--es-mono);font-weight:700;font-size:13.5px;color:#ffd98a;letter-spacing:.01em}',
    '.es-hud-bar{width:42px;height:6px;border-radius:999px;background:rgba(255,246,228,.16);overflow:hidden;flex:none;margin-left:2px}',
    '.es-hud-bar i{display:block;height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#ffd98a,#f2a83c);transition:width .5s cubic-bezier(.2,.8,.2,1)}',
    '.es-hud.is-pulse{animation:esHudPulse .75s ease}',
    '@keyframes esHudPulse{0%{box-shadow:0 0 0 0 rgba(255,203,124,.65)}70%{box-shadow:0 0 0 16px rgba(255,203,124,0)}100%{box-shadow:0 0 0 0 rgba(255,203,124,0)}}',
    'body[data-mode="loading"] .es-hud,body[data-mode="intro"] .es-hud{opacity:0;pointer-events:none}',
    '@media (max-width:760px){',
    '.es-hud{height:44px;padding:0 12px 0 6px;gap:8px}',
    '.es-hud-ico{width:30px;height:30px;font-size:15px}',
    '.es-hud-lab{font-size:8.5px}',
    '.es-hud-val{font-size:12px}',
    '.es-hud-val b{font-size:12.5px}',
    '.es-hud-bar{width:30px}',
    '}',

    /* ---------- 스크림 · 드로어 ---------- */
    '.es-scrim{position:fixed;inset:0;z-index:44;background:rgba(4,10,8,.42);opacity:0;pointer-events:none;transition:opacity .3s}',
    '.es-root.is-open .es-scrim{opacity:1;pointer-events:auto}',
    '@media (min-width:641px){.es-scrim{display:none}}',
    '.es-drawer{position:fixed;z-index:45;top:16px;right:16px;bottom:16px;width:min(440px,calc(100vw - 32px));',
    'display:flex;flex-direction:column;border-radius:26px;padding:22px 22px 14px;margin:0;overflow:hidden;',
    'background:linear-gradient(168deg,rgba(18,38,31,.965) 0%,rgba(10,24,20,.955) 100%);',
    'border:1px solid var(--es-line2);',
    'box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,232,190,.12);',
    '-webkit-backdrop-filter:blur(18px) saturate(1.15);backdrop-filter:blur(18px) saturate(1.15);',
    'transform:translateX(calc(100% + 44px));opacity:0;visibility:hidden;',
    'transition:transform .52s cubic-bezier(.2,.85,.2,1),opacity .36s,visibility 0s linear .52s;will-change:transform}',
    '.es-drawer::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:0;',
    'background:radial-gradient(120% 62% at 100% 0%,rgba(255,190,90,.12),rgba(255,190,90,0) 62%),radial-gradient(90% 50% at 0% 100%,rgba(90,200,150,.07),rgba(90,200,150,0) 60%)}',
    '.es-root.is-open .es-drawer{transform:none;opacity:1;visibility:visible;transition:transform .52s cubic-bezier(.2,.85,.2,1),opacity .36s}',
    '.es-inner{position:relative;z-index:1;display:flex;flex-direction:column;min-height:0;flex:1}',
    '@media (max-width:640px){',
    '.es-drawer{top:auto;left:8px;right:8px;bottom:8px;width:auto;max-height:min(82vh,760px);border-radius:24px;padding:18px 16px 10px;',
    'transform:translateY(110%);-webkit-backdrop-filter:none;backdrop-filter:none;background:#12261f}',
    '}',

    /* ---------- 드로어 헤더 ---------- */
    '.es-head{position:relative;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex:none}',
    '.es-head-main{min-width:0;flex:1}',
    '.es-kicker{display:flex;align-items:center;gap:7px;margin:0 0 7px;font-size:10.5px;font-weight:700;letter-spacing:.09em;color:var(--es-gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.es-kicker-dot{width:8px;height:8px;border-radius:50%;flex:none;background:radial-gradient(circle at 35% 30%,#ffe3ad,#f2a83c);box-shadow:0 0 0 3px rgba(242,168,60,.22)}',
    '.es-title{margin:0;font-family:var(--es-display);font-weight:400;font-size:26px;line-height:1.24;letter-spacing:.005em;color:#fff8ea;word-break:keep-all;text-shadow:0 2px 18px rgba(255,150,60,.16)}',
    '.es-sub{margin:6px 0 0;font-size:12.5px;font-weight:500;line-height:1.45;color:var(--es-ink3);word-break:keep-all}',
    '.es-head-btns{display:flex;align-items:center;gap:6px;flex:none}',
    '.es-iconbtn{display:grid;place-items:center;width:44px;height:44px;min-width:44px;min-height:44px;padding:0;border-radius:50%;border:1px solid var(--es-line);',
    'background:rgba(255,236,200,.06);color:var(--es-ink2);font-size:18px;cursor:pointer;transition:border-color .2s,color .2s,background .2s,transform .18s}',
    '.es-iconbtn:hover{border-color:var(--es-gold);color:var(--es-gold);background:rgba(255,190,100,.12)}',
    '.es-iconbtn:active{transform:scale(.95)}',
    '.es-iconbtn.es-close{color:var(--es-ink)}',
    '@media (max-width:640px){.es-title{font-size:22px}.es-kicker{font-size:10px}}',

    /* ---------- 본문 ---------- */
    '.es-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 4px 10px 0;margin-top:12px;',
    'scrollbar-width:thin;scrollbar-color:rgba(255,203,124,.38) transparent}',
    '.es-body::-webkit-scrollbar{width:6px}',
    '.es-body::-webkit-scrollbar-thumb{background:rgba(255,203,124,.32);border-radius:999px}',
    '.es-sec{display:flex;align-items:center;gap:9px;margin:16px 0 8px;font-size:11.5px;font-weight:700;letter-spacing:.1em;color:var(--es-gold)}',
    '.es-sec::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--es-line),rgba(255,203,124,0))}',

    /* 완료 배너 */
    '.es-donebar{display:flex;align-items:center;gap:11px;padding:11px 13px;border-radius:16px;margin:2px 0 4px;',
    'background:linear-gradient(140deg,rgba(255,196,104,.18),rgba(255,196,104,.07));border:1px solid rgba(255,203,124,.42)}',
    '.es-donebar-seal{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;flex:none;font-size:17px;color:#fff8ea;',
    'background:radial-gradient(circle at 34% 28%,#ff8a7b,#d63a32 62%,#a8241f);border:2px solid #ffd98a;box-shadow:0 4px 12px rgba(180,50,40,.45)}',
    '.es-donebar b{display:block;font-size:13px;font-weight:700;color:#ffe9c4}',
    '.es-donebar em{display:block;font-style:normal;font-size:11.5px;color:var(--es-ink3);margin-top:2px}',

    /* 핵심 개념 3줄 */
    '.es-cores{display:flex;flex-direction:column;gap:8px}',
    '.es-core{display:flex;gap:11px;padding:12px 13px;border-radius:16px;background:rgba(255,240,210,.055);border:1px solid rgba(255,220,170,.14)}',
    '.es-core-n{flex:none;width:27px;height:27px;border-radius:50%;display:grid;place-items:center;margin-top:1px;',
    'background:linear-gradient(160deg,#ffd58a,#e9a23b);color:#2a1a05;font-family:var(--es-mono);font-weight:700;font-size:11.5px;letter-spacing:.02em;',
    'box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 3px 8px rgba(201,119,42,.28)}',
    '.es-core-tx{min-width:0}',
    '.es-core-h{margin:0 0 3px;font-size:13.5px;font-weight:700;line-height:1.4;color:#fff8ea;letter-spacing:.005em}',
    '.es-core-t{margin:0;font-size:13.5px;font-weight:400;line-height:1.72;color:#e8e1d0;word-break:keep-all}',

    /* 키워드 칩 */
    '.es-keywords{display:flex;flex-wrap:wrap;gap:7px}',
    '.es-chip{display:inline-flex;align-items:center;padding:7px 12px;border-radius:999px;font-size:12px;font-weight:600;line-height:1.2;',
    'color:#ffe3b3;background:rgba(255,190,100,.10);border:1px solid rgba(255,200,125,.32)}',
    '.es-chip::before{content:"#";margin-right:2px;color:var(--es-gold);font-family:var(--es-mono);font-size:11px}',

    /* 심화 질문 */
    '.es-deep{position:relative;padding:14px 15px 13px 44px;border-radius:18px;overflow:hidden;',
    'background:linear-gradient(150deg,rgba(255,190,95,.15),rgba(255,190,95,.05));border:1px solid rgba(255,200,125,.36)}',
    '.es-deep::before{content:"\\201C";position:absolute;left:13px;top:2px;font-family:Georgia,"Times New Roman",serif;font-size:46px;line-height:1;color:var(--es-gold);opacity:.95}',
    '.es-deep-q{margin:0;font-size:14px;font-weight:600;line-height:1.66;color:#fff4df;word-break:keep-all}',
    '.es-deep-h{margin:8px 0 0;font-size:11.5px;font-weight:500;line-height:1.55;color:var(--es-ink3)}',

    /* ---------- 복습 퀴즈 ---------- */
    '.es-quiz-top{display:flex;align-items:center;gap:10px;margin:18px 0 8px}',
    '.es-quiz-top .es-sec{margin:0;flex:1}',
    '.es-steps{display:flex;align-items:center;gap:6px;flex:none}',
    '.es-step{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-family:var(--es-mono);font-size:10px;font-weight:700;',
    'color:var(--es-ink3);background:rgba(255,246,228,.08);border:1px solid rgba(255,220,170,.22)}',
    '.es-step.is-done{color:#241404;background:linear-gradient(160deg,#ffd58a,#e9a23b);border-color:transparent}',
    '.es-step.is-cur{color:var(--es-gold);border-color:var(--es-gold);box-shadow:0 0 0 3px rgba(255,203,124,.16)}',
    '.es-step.is-done.is-cur{color:#241404;background:linear-gradient(160deg,#ffd58a,#e9a23b);border-color:transparent;box-shadow:0 0 0 3px rgba(255,203,124,.26)}',
    '.es-qcard{padding:14px 14px 14px;border-radius:20px;background:rgba(255,246,228,.045);border:1px solid rgba(255,220,170,.16)}',
    '.es-qmeta{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:9px}',
    '.es-type{display:inline-flex;align-items:center;padding:4px 10px;border-radius:999px;font-size:10.5px;font-weight:700;letter-spacing:.06em;',
    'color:#20150a;background:linear-gradient(160deg,#ffd58a,#f0b04a)}',
    '.es-type.is-ox{color:#052018;background:linear-gradient(160deg,#a8f2cf,#63d6a2)}',
    '.es-qno{font-family:var(--es-mono);font-size:11px;letter-spacing:.08em;color:var(--es-ink3)}',
    '.es-qtext{margin:0 0 12px;font-size:15.5px;font-weight:700;line-height:1.56;color:#fff8ea;word-break:keep-all}',
    '.es-opts{display:flex;flex-direction:column;gap:8px}',
    '.es-opts.is-ox{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.es-opt{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:9px 12px;margin:0;border-radius:15px;text-align:left;',
    'border:1.5px solid rgba(255,220,170,.22);background:rgba(255,246,228,.055);cursor:pointer;transition:border-color .18s,background .18s,transform .15s,opacity .2s}',
    '.es-opt:hover:not(:disabled){border-color:var(--es-gold);background:rgba(255,190,100,.11);transform:translateY(-1px)}',
    '.es-opt:active:not(:disabled){transform:translateY(0) scale(.995)}',
    '.es-opt:disabled{cursor:default}',
    '.es-opt-letter{flex:none;width:29px;height:29px;border-radius:50%;display:grid;place-items:center;background:rgba(255,203,124,.16);',
    'color:var(--es-gold);font-family:var(--es-mono);font-weight:700;font-size:12px}',
    '.es-opt-t{flex:1;min-width:0;font-size:13.5px;font-weight:500;line-height:1.5;color:#fff6e4;word-break:keep-all}',
    '.es-opt.is-ox{flex-direction:column;justify-content:center;gap:2px;min-height:86px;padding:10px 8px;text-align:center}',
    '.es-ox-glyph{font-family:var(--es-display);font-size:34px;line-height:1;color:var(--es-gold)}',
    '.es-opt.is-ox[data-i="0"] .es-ox-glyph{color:#8cf0b0}',
    '.es-opt.is-ox[data-i="1"] .es-ox-glyph{color:#ffb4a8}',
    '.es-opt.is-correct{border-color:#7be39a;background:rgba(64,190,120,.24)}',
    '.es-opt.is-correct .es-opt-letter{background:#7be39a;color:#062415}',
    '.es-opt.is-correct .es-opt-t{color:#f2fff7}',
    '.es-opt.is-correct .es-ox-glyph{color:#b9ffd2}',
    '.es-opt.is-wrong{border-color:#ff9b8f;background:rgba(230,90,80,.24);animation:esShake .34s ease}',
    '.es-opt.is-wrong .es-opt-letter{background:#ff9b8f;color:#3a0d08}',
    '.es-opt.is-wrong .es-opt-t{color:#fff1ee}',
    '.es-opt.is-dim{opacity:.45}',
    '@keyframes esShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}55%{transform:translateX(4px)}80%{transform:translateX(-2px)}}',
    '.es-fb{display:none;margin:11px 0 0;padding:11px 13px;border-radius:14px;font-size:13px;line-height:1.6;word-break:keep-all}',
    '.es-fb.is-on{display:block;animation:esFadeUp .28s ease}',
    '.es-fb b{font-weight:700;margin-right:5px}',
    '.es-fb.is-good{background:rgba(64,190,120,.17);border:1px solid rgba(120,230,160,.42);color:#ecfff3}',
    '.es-fb.is-good b{color:#9cf3bb}',
    '.es-fb.is-bad{background:rgba(230,90,80,.17);border:1px solid rgba(255,150,135,.44);color:#fff0ed}',
    '.es-fb.is-bad b{color:#ffc0b6}',
    '@keyframes esFadeUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '.es-qact{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}',
    '.es-qact:empty{display:none}',
    '.es-qhint{margin:12px 0 0;font-size:11.5px;color:var(--es-ink3)}',

    /* 완료 카드 */
    '.es-qdone{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:16px 15px;border-radius:20px;',
    'background:linear-gradient(150deg,rgba(255,190,95,.13),rgba(255,190,95,.04));border:1px solid rgba(255,203,124,.36)}',
    '.es-qdone-row{display:flex;align-items:center;gap:11px}',
    '.es-qdone-seal{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;flex:none;font-size:20px;color:#fff8ea;',
    'background:radial-gradient(circle at 34% 28%,#ff8a7b,#d63a32 62%,#a8241f);border:2px solid #ffd98a;box-shadow:0 5px 14px rgba(180,50,40,.42)}',
    '.es-qdone b{display:block;font-size:15px;font-weight:700;color:#fff4df}',
    '.es-qdone em{display:block;font-style:normal;font-size:12px;color:var(--es-ink3);margin-top:2px}',
    '.es-qdone .es-qact{margin-top:4px}',
    '.es-qdone-msg{margin:0;font-size:13px;line-height:1.65;color:#e8e1d0;word-break:keep-all}',

    /* 버튼 */
    '.es-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:46px;padding:0 18px;margin:0;border-radius:999px;',
    'border:1.5px solid transparent;font-size:13px;font-weight:700;letter-spacing:.005em;cursor:pointer;white-space:nowrap;',
    'transition:transform .18s cubic-bezier(.2,.8,.2,1),box-shadow .18s,background .18s,border-color .18s}',
    '.es-btn .es-svg{font-size:15px}',
    '.es-btn--gold{background:linear-gradient(135deg,#ffd485 0%,#e9a23b 56%,#e49c33 100%);color:#2a1a05;',
    'box-shadow:0 10px 24px rgba(214,132,40,.34),inset 0 1px 0 rgba(255,255,255,.55)}',
    '.es-btn--gold:hover{transform:translateY(-1px);box-shadow:0 14px 28px rgba(214,132,40,.42),inset 0 1px 0 rgba(255,255,255,.6)}',
    '.es-btn--gold:active{transform:scale(.985)}',
    '.es-btn--ghost{background:rgba(255,240,210,.06);border-color:rgba(255,203,124,.44);color:#ffe3b3}',
    '.es-btn--ghost:hover{background:rgba(255,190,100,.13);border-color:var(--es-gold)}',
    '.es-btn--ghost:active{transform:scale(.985)}',
    '.es-btn:disabled{opacity:.45;cursor:default;box-shadow:none;transform:none}',

    /* ---------- 학습 지도 ---------- */
    '.es-hero{padding:14px 15px 13px;border-radius:20px;background:linear-gradient(150deg,rgba(255,190,95,.14),rgba(255,190,95,.045));border:1px solid rgba(255,203,124,.34)}',
    '.es-hero-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px}',
    '.es-hero-lab{font-size:11.5px;font-weight:700;letter-spacing:.09em;color:var(--es-gold)}',
    '.es-hero-acc{padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;color:#ffe3b3;background:rgba(255,190,100,.12);border:1px solid rgba(255,203,124,.3)}',
    '.es-hero-num{display:flex;align-items:baseline;gap:7px;margin:1px 0 8px}',
    '.es-hero-num b{font-family:var(--es-display);font-weight:400;font-size:38px;line-height:1;color:#fff6e4}',
    '.es-hero-num span{font-family:var(--es-mono);font-size:15px;color:var(--es-ink3)}',
    '.es-hero-num em{margin-left:auto;font-style:normal;font-family:var(--es-mono);font-size:12px;color:var(--es-gold)}',
    '.es-hero-bar{height:9px;border-radius:999px;background:rgba(255,246,228,.14);overflow:hidden}',
    '.es-hero-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#ffd98a,#f2a83c);transition:width .5s cubic-bezier(.2,.8,.2,1)}',
    '.es-hero-msg{margin:9px 0 0;font-size:12px;line-height:1.6;color:var(--es-ink3);word-break:keep-all}',
    '.es-zones{list-style:none;display:flex;flex-direction:column;gap:7px;margin:12px 0 0;padding:0}',
    '.es-zone{display:flex;align-items:center;gap:11px;width:100%;min-height:58px;padding:9px 12px;margin:0;border-radius:16px;text-align:left;',
    'border:1px solid rgba(255,220,170,.15);background:rgba(255,246,228,.04);cursor:pointer;transition:border-color .18s,background .18s,transform .15s}',
    '.es-zone:hover{border-color:var(--es-gold);background:rgba(255,190,100,.1);transform:translateX(2px)}',
    '.es-zone-n{flex:none;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-family:var(--es-mono);font-size:12px;font-weight:700;',
    'color:var(--es-gold);background:rgba(255,203,124,.12);border:1px solid rgba(255,203,124,.36)}',
    '.es-zone.is-done{border-color:rgba(255,203,124,.46);background:linear-gradient(140deg,rgba(255,196,104,.15),rgba(255,196,104,.05))}',
    '.es-zone.is-done .es-zone-n{color:#241404;background:linear-gradient(160deg,#ffd58a,#e9a23b);border-color:transparent;font-size:15px}',
    '.es-zone-txt{flex:1;min-width:0}',
    '.es-zone-txt b{display:block;font-size:13.5px;font-weight:700;line-height:1.35;color:#fff8ea;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.es-zone-txt em{display:block;font-style:normal;font-size:11.5px;color:var(--es-ink3);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.es-zone-st{flex:none;font-size:11.5px;font-weight:700;color:var(--es-gold);white-space:nowrap}',
    '.es-zone-st.is-done{color:#ffd98a}',
    '.es-tools{margin-top:16px;padding:12px 13px 12px;border-radius:18px;background:rgba(255,246,228,.035);border:1px dashed rgba(255,203,124,.3)}',
    '.es-tools .es-sec{margin:0 0 9px}',
    '.es-tools-row{display:flex;flex-wrap:wrap;gap:8px}',
    '.es-tools-row .es-btn{flex:1 1 auto;padding:0 12px;font-size:12.5px;min-width:150px}',
    '.es-tools-row--sub{align-items:center;justify-content:space-between;margin-top:10px}',
    '.es-tools-note{font-size:11px;color:var(--es-ink3);line-height:1.4}',
    '.es-link{min-height:44px;padding:0 8px;margin:0;border:0;border-radius:10px;background:none;color:var(--es-gold);font-size:11.5px;font-weight:700;text-decoration:underline;text-underline-offset:3px;cursor:pointer}',
    '.es-link:hover{color:#ffe3b3}',
    '.es-link--danger{color:#ffb4a8}',
    '.es-confirm{display:inline-flex;align-items:center;gap:2px;font-size:11.5px;color:var(--es-ink2)}',

    /* ---------- 푸터 · 토스트 ---------- */
    '.es-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:none;padding-top:10px;margin-top:6px;border-top:1px solid rgba(255,220,170,.14)}',
    '.es-foot-hint{font-size:10.5px;letter-spacing:.06em;color:var(--es-ink3);font-family:var(--es-mono)}',
    '.es-foot-state{font-size:11px;font-weight:700;color:var(--es-ink2)}',
    '.es-toast{position:fixed;left:50%;bottom:24px;z-index:46;transform:translate(-50%,10px);max-width:min(92vw,470px);padding:11px 18px;border-radius:999px;',
    'background:rgba(12,28,22,.96);border:1px solid var(--es-line2);color:#fff6e4;font-family:var(--es-sans);font-size:12.5px;font-weight:600;line-height:1.4;',
    'box-shadow:0 14px 34px rgba(0,0,0,.46);text-align:center;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s}',
    '.es-toast.is-on{opacity:1;transform:translate(-50%,0)}',
    '.es-toast--good{border-color:rgba(124,230,160,.6)}',
    '.es-toast--bad{border-color:rgba(255,150,135,.65)}',
    '@media (max-width:640px){.es-toast{font-size:12px;padding:10px 15px}}',

    /* ---------- 스탬프 도장 연출 ---------- */
    '.es-fx{position:absolute;inset:0;z-index:6;display:grid;place-items:center;border-radius:inherit;opacity:0;visibility:hidden;pointer-events:none;',
    'background:radial-gradient(circle at 50% 38%,rgba(255,196,110,.20),rgba(255,196,110,0) 46%),linear-gradient(180deg,rgba(7,17,14,.97),rgba(5,13,11,.985));transition:opacity .24s,visibility 0s linear .24s;cursor:pointer}',
    '.es-fx.is-on{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .24s}',
    '.es-fx-inner{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:20px;text-align:center}',
    '.es-shock{position:absolute;left:50%;top:78px;width:150px;height:150px;margin:-75px 0 0 -75px;border-radius:50%;border:3px solid rgba(255,203,124,.75);opacity:0;pointer-events:none}',
    '.es-fx.is-on .es-shock{animation:esShock .7s ease-out .12s both}',
    '@keyframes esShock{0%{transform:scale(.4);opacity:.9}100%{transform:scale(2.1);opacity:0}}',
    '.es-seal{position:relative;z-index:2;width:142px;height:142px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;margin-bottom:8px;',
    'background:radial-gradient(circle at 34% 27%,#ff9182,#dc3f35 52%,#a8241f 100%);',
    'border:4px solid #ffd98a;box-shadow:0 0 0 5px rgba(168,36,31,.35),0 18px 44px rgba(0,0,0,.5),inset 0 0 0 3px rgba(255,246,228,.33),inset 0 14px 26px rgba(255,255,255,.16);',
    'color:#fff8ea;transform:rotate(-7deg)}',
    '.es-fx.is-on .es-seal{animation:esSealSlam .62s cubic-bezier(.2,.9,.3,1) both}',
    '@keyframes esSealSlam{0%{opacity:0;transform:scale(2.7) rotate(-24deg)}55%{opacity:1;transform:scale(.9) rotate(-7deg)}72%{transform:scale(1.06) rotate(-7deg)}100%{transform:scale(1) rotate(-7deg)}}',
    '.es-seal-top{font-size:9px;font-weight:700;letter-spacing:.22em;color:#ffe9c4;text-indent:.22em}',
    '.es-seal-check{font-size:30px;line-height:1;margin:1px 0 -2px}',
    '.es-seal-check .es-svg{width:30px;height:30px}',
    '.es-seal-word{font-family:var(--es-display);font-size:31px;font-weight:400;line-height:1;letter-spacing:.04em;text-shadow:0 2px 8px rgba(60,10,4,.4)}',
    '.es-seal-badge{margin-top:3px;padding:1px 9px;border-radius:999px;font-size:9.5px;font-weight:700;letter-spacing:.08em;color:#3a0d08;background:rgba(255,233,196,.92)}',
    '.es-step .es-svg{width:12px;height:12px}',
    '.es-fxtitle{margin:2px 0 0;font-family:var(--es-display);font-size:24px;font-weight:400;letter-spacing:.02em;color:#fff6e4;text-shadow:0 2px 18px rgba(255,150,60,.3)}',
    '.es-fxsub{margin:0;font-size:12.5px;font-weight:600;color:#e8e1d0}',
    '.es-fxcount{margin:2px 0 0;font-family:var(--es-mono);font-size:11px;letter-spacing:.08em;color:var(--es-gold)}',
    '.es-sparks{position:absolute;left:50%;top:78px;width:0;height:0;pointer-events:none}',
    '.es-spark{position:absolute;left:0;top:0;font-size:19px;line-height:1;color:#ffd98a;opacity:0;font-style:normal;',
    'animation:esSparkFly .95s ease-out both;text-shadow:0 0 12px rgba(255,203,124,.9)}',
    '.es-spark:nth-child(3n){color:#ff9c8d;font-size:15px}',
    '.es-spark:nth-child(3n+1){color:#fff2cf;font-size:17px}',
    '@keyframes esSparkFly{0%{opacity:0;transform:translate(-50%,-50%) rotate(var(--ang)) translateX(0) scale(.4)}18%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) rotate(var(--ang)) translateX(var(--dist)) scale(1.05)}}',

    /* ---------- 접근성: 모션 최소화 ---------- */
    '@media (prefers-reduced-motion:reduce){',
    '.es-drawer,.es-fx,.es-hud,.es-toast,.es-opt,.es-btn,.es-zone{transition:none !important}',
    '.es-fx.is-on .es-seal{animation:none !important}',
    '.es-fx.is-on .es-shock,.es-spark{display:none !important}',
    '.es-hud.is-pulse{animation:none !important}',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------------ */
  /* 유틸                                                                 */
  /* ------------------------------------------------------------------ */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clone(o) {
    try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; }
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ------------------------------------------------------------------ */
  /* 모듈 상태                                                            */
  /* ------------------------------------------------------------------ */
  var S = {
    inited: false,
    worldId: 'world',
    opts: {},
    data: null,
    state: null,
    view: 'map',
    zoneId: null,
    session: null,
    isOpen: false,
    confirmReset: false,
    els: {},
    listeners: [],
    toastTimer: null,
    fxTimer: null,
    layoutTimer: null,
    prevFocus: null,
    ready: null,
    readyResolve: null
  };

  /* ------------------------------------------------------------------ */
  /* JSON 정규화                                                          */
  /* ------------------------------------------------------------------ */
  function normalizeUnits(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var rawZones = Array.isArray(raw.zones) ? raw.zones : (Array.isArray(raw.units) ? raw.units : null);
    if (!rawZones) return null;
    var usedIds = {};
    var zones = [];
    for (var zi = 0; zi < rawZones.length; zi++) {
      var z = rawZones[zi] || {};
      var id = String(z.id != null ? z.id : (z.zoneId != null ? z.zoneId : (z.zone != null ? z.zone : (z.code != null ? z.code : 'Z' + (zi + 1)))));
      if (usedIds[id]) { var n = 2; while (usedIds[id + '-' + n]) n++; id = id + '-' + n; }
      usedIds[id] = true;

      var name = String(z.name || z.title || z.heading || ('구역 ' + (zi + 1)));
      var summarySrc = z.summary || z.concepts || z.core || z.points || [];
      var summary = [];
      if (Array.isArray(summarySrc)) {
        for (var si = 0; si < summarySrc.length; si++) {
          var it = summarySrc[si];
          if (it && typeof it === 'object') {
            summary.push({ head: String(it.head || it.title || it.label || ''), text: String(it.text || it.body || it.desc || it.description || '') });
          } else if (it != null && String(it).trim()) {
            summary.push({ head: '', text: String(it) });
          }
        }
      } else if (typeof summarySrc === 'string') {
        summarySrc.split(/\n+/).forEach(function (line) { if (line.trim()) summary.push({ head: '', text: line.trim() }); });
      }
      summary = summary.filter(function (x) { return x.head || x.text; }).slice(0, 5);

      var kwSrc = z.keywords != null ? z.keywords : (z.tags != null ? z.tags : []);
      var keywords = [];
      if (Array.isArray(kwSrc)) keywords = kwSrc.map(String);
      else if (typeof kwSrc === 'string') keywords = kwSrc.split(/[,\n]+/);
      keywords = keywords.map(function (k) { return k.trim(); }).filter(Boolean).slice(0, 8);

      var deepQuestion = String(z.deepQuestion || z.deep || z.essay || z.discussion || '');
      var deepHint = String(z.deepHint || z.essayHint || '');

      var quizSrc = Array.isArray(z.quiz) ? z.quiz : (Array.isArray(z.quizzes) ? z.quizzes : []);
      var quiz = [];
      for (var qi = 0; qi < quizSrc.length; qi++) {
        var q = quizSrc[qi] || {};
        var type = String(q.type || q.kind || '').toLowerCase() === 'ox' ? 'ox' : 'choice';
        var choices;
        if (type === 'ox') choices = ['O', 'X'];
        else choices = Array.isArray(q.choices) ? q.choices.map(String) : (Array.isArray(q.options) ? q.options.map(String) : []);
        var question = String(q.question || q.prompt || '');
        if (!question || choices.length < 2) continue;
        var answer = q.answer != null ? q.answer : q.correct;
        if (typeof answer === 'boolean') answer = type === 'ox' ? (answer ? 0 : 1) : (answer ? 0 : -1);
        if (typeof answer === 'string') {
          var norm = answer.trim().toLowerCase();
          var idx = -1;
          for (var ci = 0; ci < choices.length; ci++) { if (choices[ci].trim().toLowerCase() === norm) { idx = ci; break; } }
          if (idx >= 0) answer = idx;
          else if (type === 'ox') answer = (norm === 'o' || norm === 'true' || norm === 'yes' || norm === '맞다') ? 0 : 1;
          else answer = parseInt(answer, 10);
        }
        answer = Number(answer);
        if (!isFinite(answer) || Math.floor(answer) !== answer || answer < 0 || answer >= choices.length) answer = 0;
        quiz.push({
          id: String(q.id || (id + '-q' + (quiz.length + 1))),
          type: type,
          question: question,
          choices: choices,
          answer: answer,
          explain: String(q.explain || q.explanation || q.comment || '')
        });
      }

      zones.push({
        id: id,
        order: zones.length + 1,
        name: name,
        place: String(z.place || z.zoneName || z.area || ''),
        badge: String(z.badge || z.tag || ''),
        summary: summary,
        keywords: keywords,
        deepQuestion: deepQuestion,
        deepHint: deepHint,
        quiz: quiz
      });
    }
    if (!zones.length) return null;
    return {
      schema: String(raw.schema || SCHEMA_UNITS),
      version: String(raw.version || ''),
      updated: String(raw.updated || ''),
      title: String(raw.title || '학습 스테이션'),
      course: String(raw.course || raw.subject || ''),
      description: String(raw.description || ''),
      zones: zones
    };
  }

  /* ------------------------------------------------------------------ */
  /* 저장(localStorage) — 월드별 분리 키                                   */
  /* ------------------------------------------------------------------ */
  function storageKey() { return STORAGE_PREFIX + S.worldId; }

  function loadState() {
    var raw = null;
    try { raw = JSON.parse(global.localStorage.getItem(storageKey()) || 'null'); } catch (e) { raw = null; }
    var st = { v: 1, worldId: S.worldId, completed: {}, stats: {}, updatedAt: null };
    if (raw && typeof raw === 'object') {
      if (raw.completed && typeof raw.completed === 'object' && !Array.isArray(raw.completed)) st.completed = raw.completed;
      if (raw.stats && typeof raw.stats === 'object' && !Array.isArray(raw.stats)) st.stats = raw.stats;
      if (raw.updatedAt) st.updatedAt = String(raw.updatedAt);
    }
    S.state = st;
  }

  function saveState() {
    S.state.updatedAt = new Date().toISOString();
    try { global.localStorage.setItem(storageKey(), JSON.stringify(S.state)); } catch (e) { /* 저장 불가 환경 무시 */ }
  }

  function ensureStats(zoneId) {
    if (!S.state.stats[zoneId] || typeof S.state.stats[zoneId] !== 'object') {
      S.state.stats[zoneId] = { attempts: 0, correct: 0, firstTryCorrect: 0, completedAt: null, questions: 0 };
    }
    return S.state.stats[zoneId];
  }

  function getStats(zoneId) {
    var s = S.state.stats[zoneId];
    return {
      attempts: s && Number(s.attempts) || 0,
      correct: s && Number(s.correct) || 0,
      firstTryCorrect: s && Number(s.firstTryCorrect) || 0,
      completedAt: (s && s.completedAt) || null,
      questions: s && Number(s.questions) || 0
    };
  }

  function pruneState() {
    var ids = {};
    (S.data ? S.data.zones : []).forEach(function (z) { ids[z.id] = true; });
    Object.keys(S.state.completed).forEach(function (k) { if (!ids[k]) delete S.state.completed[k]; });
    Object.keys(S.state.stats).forEach(function (k) { if (!ids[k]) delete S.state.stats[k]; });
    saveState();
  }

  function zones() { return S.data ? S.data.zones : []; }
  function getZone(id) {
    var list = zones();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function isDone(id) { return !!(S.state && S.state.completed[id]); }
  function countDone() {
    var n = 0;
    zones().forEach(function (z) { if (isDone(z.id)) n++; });
    return n;
  }
  function overallAccuracy() {
    var attempts = 0, correct = 0;
    zones().forEach(function (z) { var st = getStats(z.id); attempts += st.attempts; correct += st.correct; });
    return attempts ? Math.round(correct / attempts * 100) : null;
  }
  function zoneAccuracy(id) {
    var st = getStats(id);
    return st.attempts ? Math.round(st.correct / st.attempts * 100) : null;
  }

  function getState() {
    return {
      worldId: S.worldId,
      completed: clone(S.state.completed),
      stats: clone(S.state.stats),
      updatedAt: S.state.updatedAt
    };
  }

  /* ------------------------------------------------------------------ */
  /* 스타일 · DOM                                                         */
  /* ------------------------------------------------------------------ */
  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function buildDom() {
    var root = document.createElement('div');
    root.id = ROOT_ID;
    root.className = 'es-root';
    root.innerHTML =
      '<button type="button" class="es-hud" data-es-act="hud" aria-haspopup="dialog" aria-expanded="false" aria-label="학습 스테이션 열기">' +
        '<span class="es-hud-ico" aria-hidden="true">' + ICONS.book + '</span>' +
        '<span class="es-hud-txt">' +
          '<span class="es-hud-lab">학습 스테이션</span>' +
          '<span class="es-hud-val" id="esHudVal">학습 <b>0/0</b> 완료</span>' +
        '</span>' +
        '<span class="es-hud-bar" aria-hidden="true"><i id="esHudBar"></i></span>' +
      '</button>' +
      '<div class="es-scrim" data-es-act="scrim" aria-hidden="true"></div>' +
      '<aside class="es-drawer" role="dialog" aria-modal="false" aria-label="학습 스테이션" aria-hidden="true">' +
        '<div class="es-inner" id="esInner"></div>' +
        '<div class="es-fx" id="esFx" data-es-act="dismiss-fx" role="status" aria-live="assertive"></div>' +
      '</aside>' +
      '<div class="es-toast" role="status" aria-live="polite"></div>';
    document.body.appendChild(root);
    S.els = {
      root: root,
      hud: root.querySelector('.es-hud'),
      scrim: root.querySelector('.es-scrim'),
      drawer: root.querySelector('.es-drawer'),
      inner: root.querySelector('#esInner'),
      fx: root.querySelector('#esFx'),
      toast: root.querySelector('.es-toast')
    };
  }

  function destroyDom() {
    S.listeners.forEach(function (l) {
      try { l.target.removeEventListener(l.type, l.fn, l.cap); } catch (e) {}
    });
    S.listeners = [];
    Object.keys(S.els).forEach(function (k) {
      var el = S.els[k];
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    S.els = {};
    S.inited = false;
  }

  function on(target, type, fn, cap) {
    target.addEventListener(type, fn, cap || false);
    S.listeners.push({ target: target, type: type, fn: fn, cap: cap || false });
  }

  /* ------------------------------------------------------------------ */
  /* HUD 배치: 기존 월드 UI(.brand·.top-right·.hud-tl·.hud-tr 등)와 겹침 0  */
  /* ------------------------------------------------------------------ */
  function rectsHit(a, b, gap) {
    gap = gap || 0;
    return !(a.right + gap <= b.left || b.right + gap <= a.left || a.bottom + gap <= b.top || b.bottom + gap <= a.top);
  }

  function layoutHud() {
    var hud = S.els.hud;
    if (!hud) return;
    hud.classList.remove('is-stack');
    hud.style.left = '';
    hud.style.top = '';
    hud.style.setProperty('--es-tx', '-50%');

    var narrow = false;
    try { narrow = global.matchMedia('(max-width:760px)').matches; } catch (e) {}
    var r = hud.getBoundingClientRect();
    if (!r.width) return;

    var obs = document.querySelectorAll('.brand,.top-right,.hud-tl,.hud-tr,.topbar .brand,.topbar .ed-toggle,.zone-chip,#hud .brand,#hud .top-right');
    var hit = false, maxBottom = 0;
    var vr = { left: 0, top: 0, right: 0, bottom: 0 };
    for (var i = 0; i < obs.length; i++) {
      var el = obs[i];
      if (!el || hud.contains(el) || el.contains(hud)) continue;
      var o = el.getBoundingClientRect();
      if (o.width < 1 || o.height < 1) continue;
      var cs = global.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (o.left < r.left + 20) { if (o.bottom > maxBottom) maxBottom = o.bottom; }
      if (o.top < 120 && rectsHit(r, o, 8)) hit = true;
    }

    if (narrow || hit) {
      hud.classList.add('is-stack');
      var top = maxBottom ? Math.round(maxBottom + 10) : 74;
      if (top < 60) top = 60;
      if (top > global.innerHeight * 0.42) top = Math.round(global.innerHeight * 0.42);
      hud.style.left = '12px';
      hud.style.top = top + 'px';
      hud.style.setProperty('--es-tx', '0');
    }
  }

  /* ------------------------------------------------------------------ */
  /* 렌더                                                                */
  /* ------------------------------------------------------------------ */
  function render(opts) {
    opts = opts || {};
    var inner = S.els.inner;
    if (!inner) return;
    var prevBody = inner.querySelector('.es-body');
    var prevScroll = opts.keepScroll && prevBody ? prevBody.scrollTop : 0;

    var html;
    if (S.view === 'map' || !S.data || !getZone(S.zoneId)) html = viewMap();
    else html = viewUnit(S.zoneId);
    inner.innerHTML = html;

    var body = inner.querySelector('.es-body');
    if (opts.keepScroll && body) body.scrollTop = prevScroll;
    updateHud(false);
    S.els.drawer.setAttribute('aria-hidden', S.isOpen ? 'false' : 'true');
    if (opts.focusClose) {
      var c = inner.querySelector('.es-close');
      if (c && c.focus) { try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); } }
    }
  }

  function updateHud(pulse) {
    var hud = S.els.hud;
    if (!hud) return;
    var val = S.els.root.querySelector('#esHudVal');
    var bar = S.els.root.querySelector('#esHudBar');
    var total = zones().length;
    var done = countDone();
    if (!S.data) {
      if (val) val.innerHTML = '학습 자료 불러오기';
      if (bar) bar.style.width = '0%';
      hud.setAttribute('aria-label', '학습 스테이션 — 수업 JSON을 불러와 주세요');
    } else {
      if (val) val.innerHTML = '학습 <b>' + done + '/' + total + '</b> 완료';
      if (bar) bar.style.width = (total ? Math.round(done / total * 100) : 0) + '%';
      hud.setAttribute('aria-label', '학습 스테이션 열기 — ' + total + '개 구역 중 ' + done + '개 완료');
    }
    if (pulse) {
      hud.classList.remove('is-pulse');
      void hud.offsetWidth;
      hud.classList.add('is-pulse');
    }
  }

  function headHtml(kicker, title, sub, opts) {
    opts = opts || {};
    return '<header class="es-head">' +
      '<div class="es-head-main">' +
        '<p class="es-kicker"><span class="es-kicker-dot"></span>' + esc(kicker) + '</p>' +
        '<h2 class="es-title" id="esTitle">' + esc(title) + '</h2>' +
        (sub ? '<p class="es-sub">' + esc(sub) + '</p>' : '') +
      '</div>' +
      '<div class="es-head-btns">' +
        (opts.back ? '<button type="button" class="es-iconbtn" data-es-act="back" aria-label="학습 지도로 돌아가기" title="학습 지도">' + ICONS.back + '</button>' : '') +
        '<button type="button" class="es-iconbtn es-close" data-es-act="close" aria-label="닫기" title="닫기 (ESC)">' + ICONS.close + '</button>' +
      '</div>' +
    '</header>';
  }

  function footHtml(stateText) {
    return '<footer class="es-foot">' +
      '<span class="es-foot-hint">ESC 닫기</span>' +
      '<span class="es-foot-state">' + esc(stateText) + '</span>' +
    '</footer>';
  }

  function viewMap() {
    var list = zones();
    var total = list.length;
    var done = countDone();
    var acc = overallAccuracy();
    var pct = total ? Math.round(done / total * 100) : 0;
    var kicker = S.data ? (S.data.course || S.data.title || '학습 스테이션') : '학습 스테이션';
    var title = '학습 지도';
    var sub = S.data ? S.data.title : '수업 JSON을 불러와 주세요';

    var zoneRows = list.map(function (z) {
      var zdone = isDone(z.id);
      var zacc = zoneAccuracy(z.id);
      var meta = [];
      if (z.place) meta.push(z.place);
      meta.push(zacc != null ? ('정답률 ' + zacc + '%') : (z.quiz.length ? (z.quiz.length + '문항') : '개념 카드'));
      return '<li><button type="button" class="es-zone' + (zdone ? ' is-done' : '') + '" data-es-act="zone" data-id="' + esc(z.id) + '" aria-label="' + esc(z.order + '번 구역 ' + z.name + (zdone ? ' — 완료' : ' — 학습 시작')) + '">' +
        '<span class="es-zone-n" aria-hidden="true">' + (zdone ? ICONS.check : esc(String(z.order))) + '</span>' +
        '<span class="es-zone-txt"><b>' + esc(z.name) + '</b><em>' + esc(meta.join(' · ')) + '</em></span>' +
        '<span class="es-zone-st' + (zdone ? ' is-done' : '') + '">' + (zdone ? '완료' : '도전 →') + '</span>' +
      '</button></li>';
    }).join('');

    var note = S.data
      ? [S.data.version ? ('v' + S.data.version) : '', S.data.updated, total + '구역'].filter(Boolean).join(' · ')
      : '자료 없음';

    var confirmHtml = S.confirmReset
      ? '<span class="es-confirm"><span>기록을 지울까요?</span><button type="button" class="es-link es-link--danger" data-es-act="reset-yes">초기화</button><button type="button" class="es-link" data-es-act="reset-no">취소</button></span>'
      : '<button type="button" class="es-link" data-es-act="reset">기록 초기화</button>';

    return headHtml(kicker, title, sub) +
      '<div class="es-body">' +
        '<div class="es-hero">' +
          '<div class="es-hero-top"><span class="es-hero-lab">구역 스탬프</span><span class="es-hero-acc">' + (acc == null ? '아직 기록 없음' : '전체 정답률 ' + acc + '%') + '</span></div>' +
          '<div class="es-hero-num"><b>' + done + '</b><span>/ ' + total + '</span><em>' + pct + '%</em></div>' +
          '<div class="es-hero-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + done + '"><i style="width:' + pct + '%"></i></div>' +
          '<p class="es-hero-msg">' + (total
            ? '유물을 눌러 핵심 개념을 읽고, 복습 퀴즈를 모두 통과하면 이 구역의 스탬프가 찍혀요.'
            : '아래 [수업 JSON 불러오기]로 수업용 JSON을 올리면 구역별 학습이 시작돼요.') + '</p>' +
        '</div>' +
        (total ? '<ol class="es-zones">' + zoneRows + '</ol>' : '') +
        '<section class="es-tools">' +
          '<p class="es-sec">선생님 도구</p>' +
          '<div class="es-tools-row">' +
            '<button type="button" class="es-btn es-btn--ghost" data-es-act="import">' + ICONS.upload + '<span>수업 JSON 불러오기</span></button>' +
            '<button type="button" class="es-btn es-btn--ghost" data-es-act="export">' + ICONS.download + '<span>학습 기록 내보내기</span></button>' +
          '</div>' +
          '<div class="es-tools-row es-tools-row--sub">' +
            '<span class="es-tools-note">자료 · ' + esc(note) + '</span>' +
            confirmHtml +
          '</div>' +
          '<input type="file" class="es-file" id="esFile" accept=".json,application/json" hidden>' +
        '</section>' +
      '</div>' +
      footHtml('학습 ' + done + ' / ' + total + ' 완료');
  }

  function viewUnit(zoneId) {
    var zone = getZone(zoneId);
    if (!zone) return viewMap();
    var st = getStats(zoneId);
    var done = isDone(zoneId);
    var ses = S.session && S.session.zoneId === zoneId ? S.session : null;

    var kicker = (S.data.course || S.data.title || '학습 스테이션') + ' · 구역 ' + zone.id;
    var subBits = [];
    if (zone.place) subBits.push(zone.place);
    if (zone.badge) subBits.push(zone.badge);
    subBits.push(zone.quiz.length + '문항');

    var cores = zone.summary.map(function (c, i) {
      return '<div class="es-core">' +
        '<span class="es-core-n" aria-hidden="true">' + pad2(i + 1) + '</span>' +
        '<div class="es-core-tx">' +
          (c.head ? '<p class="es-core-h">' + esc(c.head) + '</p>' : '') +
          (c.text ? '<p class="es-core-t">' + esc(c.text) + '</p>' : '') +
        '</div>' +
      '</div>';
    }).join('');

    var chips = zone.keywords.map(function (k) { return '<span class="es-chip">' + esc(k) + '</span>'; }).join('');

    var doneBar = done
      ? '<div class="es-donebar"><span class="es-donebar-seal" aria-hidden="true">' + ICONS.check + '</span><span><b>스탬프 획득 완료</b><em>' +
          (zoneAccuracy(zoneId) != null ? ('정답률 ' + zoneAccuracy(zoneId) + '% · ') : '') +
          '첫 시도 정답 ' + st.firstTryCorrect + '/' + zone.quiz.length + '</em></span></div>'
      : '';

    var body = '<div class="es-body">' + doneBar;
    if (zone.summary.length) body += '<p class="es-sec">핵심 개념</p><div class="es-cores">' + cores + '</div>';
    if (zone.keywords.length) body += '<p class="es-sec">키워드</p><div class="es-keywords">' + chips + '</div>';
    if (zone.deepQuestion) {
      body += '<p class="es-sec">심화 질문</p><div class="es-deep"><p class="es-deep-q">' + esc(zone.deepQuestion) + '</p>' +
        (zone.deepHint ? '<p class="es-deep-h">' + esc(zone.deepHint) + '</p>' : '') + '</div>';
    }
    body += quizHtml(zone, ses, st);
    body += '</div>';

    return headHtml(kicker, zone.name, subBits.join(' · '), { back: true }) + body +
      footHtml('구역 스탬프 ' + (done ? '완료' : '도전 중') + ' · 전체 ' + countDone() + '/' + zones().length);
  }

  function quizHtml(zone, ses, st) {
    var total = zone.quiz.length;

    if (!total) {
      if (!ses) ses = S.session = { zoneId: zone.id, idx: 0, items: [], done: false };
      if (ses.done || isDone(zone.id)) {
        return '<div class="es-quiz-top"><p class="es-sec">복습 퀴즈</p></div>' +
          '<div class="es-qdone"><div class="es-qdone-row"><span class="es-qdone-seal" aria-hidden="true">' + ICONS.check + '</span><div><b>학습 완료</b><em>개념 카드만 있는 구역이에요</em></div></div></div>';
      }
      return '<div class="es-quiz-top"><p class="es-sec">복습 퀴즈</p></div>' +
        '<div class="es-qcard">' +
          '<p class="es-qtext">이 구역은 핵심 개념 카드로만 구성되어 있어요. 내용을 다 읽었다면 학습 완료로 표시해 보세요.</p>' +
          '<div class="es-qact"><button type="button" class="es-btn es-btn--gold" data-es-act="complete">' + ICONS.check + '<span>학습 완료 · 스탬프 받기</span></button></div>' +
        '</div>';
    }

    if (!ses) {
      return '<div class="es-quiz-top"><p class="es-sec">복습 퀴즈</p></div>' +
        '<div class="es-qcard">' +
          '<p class="es-qtext">' + total + '문항 복습 퀴즈로 이 구역을 정리해 보세요.</p>' +
          '<div class="es-qact"><button type="button" class="es-btn es-btn--gold" data-es-act="start">' + ICONS.play + '<span>퀴즈 시작</span></button></div>' +
        '</div>';
    }

    if (ses.done) {
      var acc = st.attempts ? Math.round(st.correct / st.attempts * 100) : null;
      return '<div class="es-quiz-top"><p class="es-sec">복습 퀴즈</p></div>' +
        '<div class="es-qdone">' +
          '<div class="es-qdone-row"><span class="es-qdone-seal" aria-hidden="true">' + ICONS.check + '</span><div><b>복습 완료!</b><em>' +
            (acc != null ? ('정답률 ' + acc + '% · ') : '') + '첫 시도 정답 ' + st.firstTryCorrect + '/' + total + '</em></div></div>' +
          '<p class="es-qdone-msg">' + total + '문항을 모두 통과했어요. 다시 풀어도 스탬프는 그대로 남아 있어요.</p>' +
          '<div class="es-qact"><button type="button" class="es-btn es-btn--ghost" data-es-act="again">' + ICONS.play + '<span>다시 풀기</span></button>' +
          '<button type="button" class="es-btn es-btn--gold" data-es-act="back">' + ICONS.map + '<span>학습 지도</span></button></div>' +
        '</div>';
    }

    var idx = Math.min(ses.idx, total - 1);
    var q = zone.quiz[idx];
    var item = ses.items[idx];

    var steps = zone.quiz.map(function (_, i) {
      var it = ses.items[i];
      var cls = 'es-step' + (it && it.solved ? ' is-done' : '') + (i === idx ? ' is-cur' : '');
      return '<span class="' + cls + '" aria-hidden="true">' + (it && it.solved ? ICONS.checkThick : (i + 1)) + '</span>';
    }).join('');

    var optsHtml = q.choices.map(function (c, i) {
      var cls = 'es-opt' + (q.type === 'ox' ? ' is-ox' : '');
      if (item.solved && i === q.answer) cls += ' is-correct';
      else if (!item.solved && item.picked === i) cls += ' is-wrong';
      else if (item.solved) cls += ' is-dim';
      var dis = item.solved ? ' disabled' : '';
      if (q.type === 'ox') {
        return '<button type="button" class="' + cls + '" data-es-act="opt" data-i="' + i + '"' + dis + ' aria-label="' + (i === 0 ? 'O 맞다' : 'X 아니다') + '">' +
          '<span class="es-ox-glyph" aria-hidden="true">' + (i === 0 ? 'O' : 'X') + '</span>' +
          '<span class="es-opt-t">' + esc(c === 'O' ? '맞다' : (c === 'X' ? '아니다' : c)) + '</span>' +
        '</button>';
      }
      return '<button type="button" class="' + cls + '" data-es-act="opt" data-i="' + i + '"' + dis + '>' +
        '<span class="es-opt-letter" aria-hidden="true">' + String.fromCharCode(65 + i) + '</span>' +
        '<span class="es-opt-t">' + esc(c) + '</span>' +
      '</button>';
    }).join('');

    var fb = '';
    if (item.solved) {
      fb = '<div class="es-fb is-on is-good" role="status"><b>정답입니다!</b>' + esc(q.explain) + '</div>';
    } else if (item.picked != null) {
      fb = '<div class="es-fb is-on is-bad" role="status"><b>아쉬워요, 다시 도전!</b>' + esc(q.explain) + '</div>';
    }

    var act = '';
    if (item.solved) {
      var isLast = idx === total - 1;
      act = '<button type="button" class="es-btn es-btn--gold" data-es-act="next">' +
        '<span>' + (isLast ? '스탬프 받기' : '다음 문제') + '</span>' + (isLast ? ICONS.check : ICONS.arrow) + '</button>';
    } else if (item.picked != null) {
      act = '<button type="button" class="es-btn es-btn--ghost" data-es-act="retry">' + ICONS.play + '<span>다시 도전</span></button>';
    }
    if (!fb) fb = '<p class="es-qhint">보기를 고르면 바로 채점되고 한 줄 해설이 열려요.</p>';

    return '<section class="es-quiz" id="esQuiz">' +
      '<div class="es-quiz-top"><p class="es-sec">복습 퀴즈</p><div class="es-steps" aria-label="' + (idx + 1) + '번째 문제 / 총 ' + total + '문항">' + steps + '</div></div>' +
      '<div class="es-qcard">' +
        '<div class="es-qmeta"><span class="es-type' + (q.type === 'ox' ? ' is-ox' : '') + '">' + (q.type === 'ox' ? 'OX 퀴즈' : '3지선다') + '</span><span class="es-qno">Q' + (idx + 1) + ' / ' + total + '</span></div>' +
        '<p class="es-qtext">' + esc(q.question) + '</p>' +
        '<div class="es-opts' + (q.type === 'ox' ? ' is-ox' : '') + '">' + optsHtml + '</div>' +
        fb +
        '<div class="es-qact">' + act + '</div>' +
      '</div>' +
    '</section>';
  }

  /* ------------------------------------------------------------------ */
  /* 드로어 열기/닫기 · 세션                                              */
  /* ------------------------------------------------------------------ */
  function openDrawer() {
    if (S.isOpen || !S.els.root) return;
    S.prevFocus = document.activeElement;
    S.isOpen = true;
    S.els.root.classList.add('is-open');
    S.els.hud.setAttribute('aria-expanded', 'true');
    S.els.drawer.setAttribute('aria-hidden', 'false');
    render({ focusClose: true });
  }

  function closeDrawer() {
    if (!S.isOpen || !S.els.root) return;
    S.isOpen = false;
    hideFx();
    S.els.root.classList.remove('is-open');
    S.els.hud.setAttribute('aria-expanded', 'false');
    S.els.drawer.setAttribute('aria-hidden', 'true');
    if (S.prevFocus && S.prevFocus.focus) { try { S.prevFocus.focus({ preventScroll: true }); } catch (e) {} }
  }

  function toggleDrawer() {
    if (S.isOpen) { closeDrawer(); return; }
    S.view = 'map';
    S.confirmReset = false;
    render();
    openDrawer();
  }

  function startSession(zoneId) {
    var zone = getZone(zoneId);
    S.zoneId = zoneId;
    S.session = zone ? {
      zoneId: zoneId,
      idx: 0,
      items: zone.quiz.map(function () { return { picked: null, solved: false, tries: 0 }; }),
      done: false
    } : null;
  }

  function openZone(zoneId) {
    if (!S.inited) return;
    if (!S.data) {
      toast('수업 JSON을 먼저 불러와 주세요');
      S.view = 'map';
      render();
      openDrawer();
      return;
    }
    var zone = getZone(String(zoneId));
    if (!zone) { toast('이 구역(' + zoneId + ')의 학습 자료가 없어요', 'bad'); return; }
    S.view = 'unit';
    S.confirmReset = false;
    startSession(zone.id);
    render();
    openDrawer();
    var body = S.els.inner.querySelector('.es-body');
    if (body) body.scrollTop = 0;
  }

  /* ------------------------------------------------------------------ */
  /* 퀴즈 진행                                                            */
  /* ------------------------------------------------------------------ */
  function pickOption(i) {
    var zone = getZone(S.zoneId);
    var ses = S.session;
    if (!zone || !ses || ses.done) return;
    var q = zone.quiz[ses.idx];
    var item = ses.items[ses.idx];
    if (!q || !item || item.solved) return;
    var st = ensureStats(zone.id);
    st.attempts = (st.attempts || 0) + 1;
    var correct = i === q.answer;
    if (correct) st.correct = (st.correct || 0) + 1;
    saveState();
    if (correct) { item.picked = i; item.solved = true; }
    else { item.picked = i; item.tries = (item.tries || 0) + 1; }
    render({ keepScroll: true });
  }

  function retryQuestion() {
    var ses = S.session;
    if (!ses) return;
    var it = ses.items[ses.idx];
    if (it && !it.solved) { it.picked = null; render({ keepScroll: true }); }
  }

  function nextQuestion() {
    var ses = S.session;
    var zone = getZone(S.zoneId);
    if (!ses || !zone) return;
    var it = ses.items[ses.idx];
    if (!it || !it.solved) return;
    if (ses.idx < zone.quiz.length - 1) {
      ses.idx++;
      render({ keepScroll: true });
    } else {
      finishRun();
    }
  }

  function markComplete(zone, source) {
    var justEarned = !isDone(zone.id);
    if (justEarned) {
      S.state.completed[zone.id] = true;
      var st = ensureStats(zone.id);
      st.completedAt = st.completedAt || new Date().toISOString();
      saveState();
    }
    render({ keepScroll: true });
    showStampFx(zone, justEarned);
    updateHud(justEarned);
    if (justEarned) emitStamp({ zoneId: zone.id, justEarned: true, source: source || 'quiz' });
  }

  function finishRun() {
    var zone = getZone(S.zoneId);
    var ses = S.session;
    if (!zone || !ses) return;
    ses.done = true;
    var st = ensureStats(zone.id);
    st.questions = zone.quiz.length;
    var firstTry = ses.items.filter(function (it) { return it.solved && !it.tries; }).length;
    st.firstTryCorrect = Math.max(st.firstTryCorrect || 0, firstTry);
    markComplete(zone, 'quiz');
  }

  function completeNoQuiz() {
    var zone = getZone(S.zoneId);
    var ses = S.session;
    if (!zone) return;
    if (ses) ses.done = true;
    markComplete(zone, 'concept');
  }

  /* ------------------------------------------------------------------ */
  /* 스탬프 연출 · 토스트 · 이벤트                                        */
  /* ------------------------------------------------------------------ */
  function showStampFx(zone, justEarned) {
    var fx = S.els.fx;
    if (!fx) return;
    var sparks = '';
    for (var i = 0; i < 14; i++) {
      var ang = Math.round(i * (360 / 14) + (i % 2 ? 8 : 0));
      var dist = 96 + (i % 3) * 28;
      var delay = (0.12 + (i % 4) * 0.035).toFixed(3);
      sparks += '<i class="es-spark" style="--ang:' + ang + 'deg;--dist:' + dist + 'px;animation-delay:' + delay + 's">' + (i % 3 === 0 ? '✦' : '✧') + '</i>';
    }
    fx.innerHTML =
      '<div class="es-fx-inner">' +
        '<div class="es-shock" aria-hidden="true"></div>' +
        '<div class="es-seal">' +
          '<span class="es-seal-top">학습 스탬프</span>' +
          '<span class="es-seal-check" aria-hidden="true">' + ICONS.checkThick + '</span>' +
          '<span class="es-seal-word">완료</span>' +
          '<span class="es-seal-badge">' + esc(zone.badge || zone.id) + '</span>' +
        '</div>' +
        '<p class="es-fxtitle">' + (justEarned ? '스탬프 획득!' : '복습 완료!') + '</p>' +
        '<p class="es-fxsub">' + esc(zone.name) + ' · 구역 ' + esc(zone.id) + '</p>' +
        '<p class="es-fxcount">학습 스탬프 ' + countDone() + ' / ' + zones().length + '</p>' +
        '<div class="es-sparks" aria-hidden="true">' + sparks + '</div>' +
      '</div>';
    fx.setAttribute('aria-label', (justEarned ? '스탬프 획득! ' : '복습 완료! ') + zone.name);
    fx.classList.remove('is-on');
    void fx.offsetWidth;
    fx.classList.add('is-on');
    clearTimeout(S.fxTimer);
    S.fxTimer = setTimeout(hideFx, 2400);
  }

  function hideFx() {
    clearTimeout(S.fxTimer);
    if (S.els.fx) S.els.fx.classList.remove('is-on');
  }

  function toast(msg, tone) {
    var el = S.els.toast;
    if (!el) return;
    el.textContent = msg;
    el.className = 'es-toast is-on' + (tone ? ' es-toast--' + tone : '');
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2600);
  }

  function emitStamp(extra) {
    var total = zones().length;
    var done = countDone();
    var payload = {
      worldId: S.worldId,
      zoneId: null,
      justEarned: false,
      source: 'quiz',
      completed: done,
      count: done,
      total: total,
      state: getState()
    };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) payload[k] = extra[k];
    try { if (typeof S.opts.onStampChange === 'function') S.opts.onStampChange(payload); }
    catch (e) { if (global.console) console.error('[edu.station] onStampChange 오류', e); }
    try { global.dispatchEvent(new CustomEvent('edustation:stampchange', { detail: payload })); } catch (e2) {}
  }

  /* ------------------------------------------------------------------ */
  /* JSON 가져오기 / 내보내기 · 초기화                                     */
  /* ------------------------------------------------------------------ */
  function applyUnits(raw, o) {
    o = o || {};
    var norm = normalizeUnits(raw);
    if (!norm) { toast('JSON 형식이 올바르지 않아요 · zones 배열이 필요합니다', 'bad'); return false; }
    S.data = norm;
    pruneState();
    if (S.view === 'unit' && !getZone(S.zoneId)) { S.view = 'map'; S.zoneId = null; S.session = null; }
    render({ keepScroll: true });
    updateHud(false);
    layoutHud();
    if (!o.silent) toast('수업 자료 ' + norm.zones.length + '구역을 불러왔어요', 'good');
    return true;
  }

  function buildRecord() {
    var list = zones();
    var attempts = 0, correct = 0, done = 0;
    var zrec = list.map(function (z) {
      var st = getStats(z.id);
      var zdone = isDone(z.id);
      attempts += st.attempts; correct += st.correct;
      if (zdone) done++;
      return {
        id: z.id,
        order: z.order,
        name: z.name,
        completed: zdone,
        completedAt: zdone ? (st.completedAt || null) : null,
        attempts: st.attempts,
        correct: st.correct,
        accuracy: st.attempts ? Math.round(st.correct / st.attempts * 100) : null,
        firstTryCorrect: st.firstTryCorrect,
        questions: z.quiz.length
      };
    });
    return {
      schema: SCHEMA_RECORD,
      app: 'edu.station.js v' + VERSION,
      worldId: S.worldId,
      units: S.data ? { title: S.data.title, course: S.data.course, version: S.data.version, updated: S.data.updated } : null,
      exportedAt: new Date().toISOString(),
      summary: {
        totalZones: list.length,
        completedZones: done,
        completionRate: list.length ? Math.round(done / list.length * 100) : 0,
        attempts: attempts,
        correct: correct,
        accuracy: attempts ? Math.round(correct / attempts * 100) : null
      },
      zones: zrec
    };
  }

  function exportRecord(download) {
    var rec = buildRecord();
    if (download !== false) {
      try {
        var blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        var now = new Date();
        a.href = url;
        a.download = 'edu-record_' + S.worldId + '_' + now.getFullYear() + pad2(now.getMonth() + 1) + pad2(now.getDate()) + '-' + pad2(now.getHours()) + pad2(now.getMinutes()) + '.json';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
        toast('학습 기록을 저장했어요 · 완료 ' + rec.summary.completedZones + '/' + rec.summary.totalZones + (rec.summary.accuracy != null ? (' · 정답률 ' + rec.summary.accuracy + '%') : ''), 'good');
      } catch (e) {
        toast('내보내기에 실패했어요', 'bad');
      }
    }
    return rec;
  }

  function applyRecord(obj) {
    if (!obj || !Array.isArray(obj.zones)) return false;
    var known = {};
    zones().forEach(function (z) { known[z.id] = true; });
    var hasKnown = Object.keys(known).length > 0;
    var completed = {}, stats = {}, any = false;
    obj.zones.forEach(function (z) {
      if (!z || z.id == null) return;
      var id = String(z.id);
      if (hasKnown && !known[id]) return;
      any = true;
      if (z.completed) completed[id] = true;
      var st = {
        attempts: Number(z.attempts) || 0,
        correct: Number(z.correct) || 0,
        firstTryCorrect: Number(z.firstTryCorrect) || 0,
        completedAt: z.completedAt ? String(z.completedAt) : null,
        questions: Number(z.questions) || 0
      };
      if (st.attempts || st.correct || st.firstTryCorrect || st.completedAt || z.completed) stats[id] = st;
    });
    if (!any) return false;
    S.state.completed = completed;
    S.state.stats = stats;
    saveState();
    if (S.view === 'unit' && S.zoneId) startSession(S.zoneId);
    render({ keepScroll: true });
    updateHud(false);
    emitStamp({ zoneId: null, justEarned: false, source: 'import-record' });
    return true;
  }

  function importData(obj) {
    if (!obj || typeof obj !== 'object') { toast('알 수 없는 JSON 형식이에요', 'bad'); return false; }
    var isRecord = (typeof obj.schema === 'string' && /record/i.test(obj.schema)) ||
      (Array.isArray(obj.zones) && obj.zones.length > 0 && obj.zones[0] && typeof obj.zones[0] === 'object' &&
       Object.prototype.hasOwnProperty.call(obj.zones[0], 'completed') &&
       !Object.prototype.hasOwnProperty.call(obj.zones[0], 'quiz') &&
       !Object.prototype.hasOwnProperty.call(obj.zones[0], 'summary'));
    if (isRecord) {
      var ok = applyRecord(obj);
      if (ok) toast('학습 기록을 불러왔어요 · 완료 ' + countDone() + '/' + zones().length, 'good');
      else toast('기록에 맞는 구역이 없어요', 'bad');
      return ok;
    }
    if (normalizeUnits(obj)) {
      var okU = applyUnits(obj, { silent: true });
      if (okU) toast('수업 자료 ' + zones().length + '구역을 불러왔어요', 'good');
      if (S.view === 'unit' && !getZone(S.zoneId)) { S.view = 'map'; S.zoneId = null; S.session = null; render(); }
      return okU;
    }
    toast('edu.station 형식의 JSON이 아니에요', 'bad');
    return false;
  }

  function handleFile(file) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { toast('JSON 파일이 너무 커요 (3MB 이하)', 'bad'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var obj = null;
      try { obj = JSON.parse(String(reader.result)); }
      catch (e) { toast('JSON을 읽을 수 없어요 · 문법을 확인해 주세요', 'bad'); return; }
      importData(obj);
    };
    reader.onerror = function () { toast('파일을 읽지 못했어요', 'bad'); };
    reader.readAsText(file, 'utf-8');
  }

  function resetProgress() {
    S.state.completed = {};
    S.state.stats = {};
    saveState();
    if (S.view === 'unit' && S.zoneId) startSession(S.zoneId);
    S.confirmReset = false;
    render({ keepScroll: true });
    updateHud(false);
    emitStamp({ zoneId: null, justEarned: false, source: 'reset' });
    toast('학습 기록을 초기화했어요');
  }

  /* ------------------------------------------------------------------ */
  /* 이벤트 처리                                                          */
  /* ------------------------------------------------------------------ */
  function handleAction(act, el, ev) {
    switch (act) {
      case 'hud': toggleDrawer(); break;
      case 'scrim': closeDrawer(); break;
      case 'close': closeDrawer(); break;
      case 'dismiss-fx': hideFx(); break;
      case 'back':
        S.view = 'map'; S.session = null; S.confirmReset = false;
        render(); openDrawer();
        var body = S.els.inner.querySelector('.es-body'); if (body) body.scrollTop = 0;
        break;
      case 'zone': openZone(el.getAttribute('data-id')); break;
      case 'opt': pickOption(Number(el.getAttribute('data-i'))); break;
      case 'retry': retryQuestion(); break;
      case 'next': nextQuestion(); break;
      case 'start': {
        var z = getZone(S.zoneId);
        if (z) { startSession(z.id); render(); scrollQuizToTop(); }
        break;
      }
      case 'again': {
        var z2 = getZone(S.zoneId);
        if (z2) { startSession(z2.id); render(); scrollQuizToTop(); }
        break;
      }
      case 'complete': completeNoQuiz(); break;
      case 'import':
        var f = S.els.inner.querySelector('#esFile');
        if (f) f.click();
        break;
      case 'export': exportRecord(true); break;
      case 'reset': S.confirmReset = true; render({ keepScroll: true }); break;
      case 'reset-yes': resetProgress(); break;
      case 'reset-no': S.confirmReset = false; render({ keepScroll: true }); break;
    }
  }

  function scrollQuizToTop() {
    var q = S.els.inner && S.els.inner.querySelector('#esQuiz');
    var body = S.els.inner && S.els.inner.querySelector('.es-body');
    if (q && body) body.scrollTop = Math.max(0, q.offsetTop - 6);
  }

  function bindEvents() {
    var root = S.els.root;
    on(root, 'click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('[data-es-act]') : null;
      if (!t || !root.contains(t)) return;
      var act = t.getAttribute('data-es-act');
      if (act === 'scrim' && global.matchMedia && !global.matchMedia('(max-width:640px)').matches) return;
      ev.preventDefault();
      handleAction(act, t, ev);
    });
    on(root, 'change', function (ev) {
      if (ev.target && ev.target.id === 'esFile') {
        var file = ev.target.files && ev.target.files[0];
        ev.target.value = '';
        handleFile(file);
      }
    });
    on(document, 'keydown', function (ev) {
      if (ev.key === 'Escape' && S.isOpen) { closeDrawer(); }
    });
    on(document, 'click', function (ev) {
      if (!S.inited) return;
      var t = ev.target && ev.target.closest ? ev.target.closest('[data-edu-zone]') : null;
      if (!t || root.contains(t)) return;
      openZone(t.getAttribute('data-edu-zone'));
    });
    on(global, 'resize', function () {
      clearTimeout(S.layoutTimer);
      S.layoutTimer = setTimeout(layoutHud, 120);
    });
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () { layoutHud(); });
    }
  }

  function attach(target, zoneId) {
    var els = [];
    if (typeof target === 'string') els = Array.prototype.slice.call(document.querySelectorAll(target));
    else if (target && target.nodeType === 1) els = [target];
    else if (target && typeof target.length === 'number') els = Array.prototype.slice.call(target);
    var n = 0;
    els.forEach(function (el) {
      if (!el) return;
      var zid = zoneId != null ? String(zoneId) : el.getAttribute('data-edu-zone');
      if (!zid) return;
      el.setAttribute('data-edu-zone', zid);
      if (!el.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
        el.setAttribute('tabindex', '0');
        el.setAttribute('role', 'button');
      }
      el.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openZone(zid); }
      });
      n++;
    });
    return n;
  }

  /* ------------------------------------------------------------------ */
  /* init / 공개 API                                                      */
  /* ------------------------------------------------------------------ */
  function init(opts) {
    opts = opts || {};
    if (S.inited) destroyDom();

    S.inited = true;
    S.opts = opts;
    S.worldId = String(opts.worldId || 'world').replace(/[^\w\-.:]+/g, '_').slice(0, 64) || 'world';
    S.data = null;
    S.view = 'map';
    S.zoneId = null;
    S.session = null;
    S.isOpen = false;
    S.confirmReset = false;
    S.ready = new Promise(function (res) { S.readyResolve = res; });

    ensureStyle();
    loadState();
    buildDom();
    bindEvents();
    render();
    layoutHud();
    setTimeout(layoutHud, 300);

    var uj = opts.unitsJson != null ? opts.unitsJson : opts.units;
    if (typeof uj === 'string') {
      try {
        fetch(uj).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        }).then(function (json) {
          applyUnits(json, { silent: true });
          S.readyResolve(API);
        }).catch(function (err) {
          if (global.console) console.warn('[edu.station] 단원 JSON을 불러오지 못했습니다:', err && err.message ? err.message : err);
          render();
          S.readyResolve(API);
        });
      } catch (e) {
        S.readyResolve(API);
      }
    } else if (uj && typeof uj.then === 'function') {
      uj.then(function (json) { applyUnits(json, { silent: true }); S.readyResolve(API); })
        .catch(function () { S.readyResolve(API); });
    } else if (uj && typeof uj === 'object') {
      applyUnits(uj, { silent: true });
      S.readyResolve(API);
    } else {
      S.readyResolve(API);
    }
    return API;
  }

  function destroy() {
    destroyDom();
    S.data = null; S.state = null; S.session = null; S.isOpen = false;
  }

  var API = {
    __eduStation: true,
    version: VERSION,
    schema: { units: SCHEMA_UNITS, record: SCHEMA_RECORD },
    storageKey: function () { return storageKey(); },
    init: init,
    destroy: destroy,
    open: function () { S.view = 'map'; S.confirmReset = false; render(); openDrawer(); },
    openMap: function () { S.view = 'map'; S.session = null; S.confirmReset = false; render(); openDrawer(); },
    openZone: openZone,
    close: closeDrawer,
    toggle: toggleDrawer,
    attach: attach,
    setUnits: function (raw) { return applyUnits(raw); },
    getUnits: function () { return S.data; },
    getState: getState,
    getRecord: buildRecord,
    exportRecord: function () { return exportRecord(true); },
    importRecord: applyRecord,
    importData: importData,
    reset: resetProgress,
    toast: toast,
    layout: layoutHud,
    get ready() { return S.ready; },
    get isOpen() { return S.isOpen; },
    get worldId() { return S.worldId; }
  };

  global.EduStation = API;
})(typeof window !== 'undefined' ? window : this);
