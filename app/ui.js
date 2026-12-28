/* 화면의 공통 부품: 글 다듬기, 아이콘과 단추, 붉은 숫자 시계, 화면 넘기기, 아래에서 올라오는 창, 알림.
   움직임은 모두 transform과 opacity만 바꾼다. 이 둘은 화면을 새로 그리지 않아서 아이폰에서도 끊기지 않는다 */
export const $ = (s, r = document) => r.querySelector(s), E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const ico = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', back: 'M15 5l-7 7 7 7', down: 'M6 9l6 6 6-6', go: 'M9 5l7 7-7 7', ok: 'M5 12.5l4.5 4.5L19 7.5', map: 'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14', log: 'M7 4h10a2 2 0 012 2v14H5V6a2 2 0 012-2zM9 9h6M9 13h6M9 17h3',
  play: 'M8 5l11 7-11 7z', cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7', bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4', mute: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM4 4l16 17', set: 'M4 7h8M18 7h2M4 17h2M12 17h8M15 4.5v5M9 14.5v5', copy: 'M9 9h10v11H9zM15 9V4H5v11h4',
};
export const I = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ico[k]}"/></svg>`;
/* a는 누르면 할 일(main.js의 A), t는 글, c는 모양 */
export const B = (a, t, c = '', x = '') => `<button type="button" data-a="${a}" class="${c}" ${x}>${t}</button>`;

/* ── 헬스장 벽시계처럼 붉은 일곱 조각 숫자 ── */
const LIT = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }, BIT = { a: 'M5 2H25L21 7H9Z', b: 'M26 3V25L22 22V8Z', c: 'M26 29V51L22 46V32Z', d: 'M5 52H25L21 47H9Z', e: 'M4 29V51L8 46V32Z', f: 'M4 3V25L8 22V8Z', g: 'M8 27L11 24H19L22 27L19 30H11Z' }, KEYS = Object.keys(BIT);
const lamp = (c, k) => LIT[c].includes(k) ? 'on' : 'offs';
export function led(t) {
  let x = 0, s = '';
  for (const c of t) if (c === ':') { s += `<g transform="translate(${x} 0)" class="on"><rect x="3" y="15" width="6" height="6"/><rect x="1" y="34" width="6" height="6"/></g>`; x += 13; } else if (c === '+') { s += `<path transform="translate(${x} 0)" class="on" d="M8 20h5v5h5v5h-5v5H8v-5H3v-5h5z"/>`; x += 22; } else { s += `<g class="dg" transform="translate(${x} 0)">${KEYS.map(k => `<path d="${BIT[k]}" class="${lamp(c, k)}"/>`).join('')}</g>`; x += 32; }
  return `<svg viewBox="-2 0 ${x + 2} 54" role="img" aria-label="${t}"><g transform="skewX(-5) translate(4 0)">${s}</g></svg>`;
}
/* 시계의 숫자 바꾸기: 달라진 자리의 조각만 켜고 끈다 */
export function setLed(el, t) {
  const was = el.dataset.t || '', form = s => s.replace(/\d/g, '0'); if (was === t) return; el.dataset.t = t; if (form(was) !== form(t)) { el.innerHTML = led(t); return; }
  const G = el.querySelectorAll('.dg'), a = was.replace(/\D/g, ''), b = t.replace(/\D/g, ''); [...b].forEach((c, i) => { if (c !== a[i]) KEYS.forEach((k, j) => G[i].children[j].setAttribute('class', lamp(c, k))); }); el.firstElementChild.setAttribute('aria-label', t);
}
/* 남은 시간만큼 한 번에 이어서 줄어드는 막대 */
export function drain(el, ms, all) { if (!el) return; for (const a of el.getAnimations()) a.cancel(); if (ms > 0) el.animate([{ transform: `scaleX(${Math.min(1, ms / all)})` }, { transform: 'scaleX(0)' }], { duration: ms }); }

/* ── 화면 넘기기 ── how: in 안으로 · out 되돌아 · up 올라옴 · down 내려감 · fade 겹쳐 바뀜 · '' 바로. 모양은 app.css의 ‘화면 넘기기’ */
let turn = null;
export function flip(draw, how) {
  const R = document.documentElement; if (!how || calm.matches || document.hidden || !document.startViewTransition) return void draw();
  R.dataset.go = how; const t = turn = document.startViewTransition(() => draw()), end = () => { if (turn === t) { turn = null; delete R.dataset.go; } };
  t.ready.catch(() => {}); t.updateCallbackDone.catch(e => console.error(e)); t.finished.then(end, end);
}

/* ── 아래에서 올라오는 창 ── 글이 그대로면 건드리지 않는다: 적던 숫자가 지워지거나 다시 올라오지 않게 */
let open = '', shut = 0;
export function panel(h) {
  const el = $('#sheet'); if (h === open) return; const had = open; open = h; clearTimeout(shut); document.documentElement.classList.toggle('lock', !!h);
  if (!h) { el.className = 'off'; shut = setTimeout(() => { el.hidden = true; el.innerHTML = ''; }, calm.matches ? 0 : 240); return; }
  el.innerHTML = `<div class="bg" data-a="close"></div><div class="pan" role="dialog" aria-modal="true">${h}</div>`; el.className = had ? 'still' : ''; el.hidden = false;
}

/* ── 알림 ── */
let tt = 0;
export function note(h, ms = 2600) { const el = $('#toast'); clearTimeout(tt); if (h) { el.innerHTML = h; void el.offsetWidth; tt = setTimeout(() => note(''), ms); } el.classList.toggle('on', !!h); }
