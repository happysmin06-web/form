/* 결과 화면의 작은 그림: 반복마다의 속도, 바 높이의 흐름, 항목의 점과 범위 */
import { fin, patch } from './num.js';
import { few } from './words.js';
const { min, max, abs, floor } = Math, MINT = 'var(--mint)', GOLD = 'var(--gold)', INK = 'var(--ink)', SUB = 'var(--sub)', LINE = 'var(--line)';

/* 반복마다 올라오는 속도 */
export function bars(R, flag) {
  const v = R.map(r => r.v), m = max(...v.filter(fin)), n = v.length, gap = n <= 9 ? 10 : 5, fs = n <= 9 ? 13 : 10.5, w = min(44, (326 - (n - 1) * gap) / n), g = n > 1 ? min(30, (326 - n * w) / (n - 1)) : 0, x0 = (330 - n * w - (n - 1) * g) / 2, big = v.indexOf(m); let o = '';
  v.forEach((q, i) => {
    const x = x0 + i * (w + g), k = flag.includes(i + 1), h = fin(q) ? max(8, q / m * 74) : 0;
    o += fin(q) ? `<path d="M${x.toFixed(1)} 100v${(4 - h).toFixed(1)}q0-4 4-4h${(w - 8).toFixed(1)}q4 0 4 4v${(h - 4).toFixed(1)}z" fill="${MINT}"/>` + (n <= 12 || [0, big, n - 1].includes(i) ? `<text x="${(x + w / 2).toFixed(1)}" y="${(93 - h).toFixed(1)}" text-anchor="middle" fill="${INK}" font-size="${fs}" font-weight="700">${q.toFixed(2)}</text>` : '') : `<text x="${(x + w / 2).toFixed(1)}" y="94" text-anchor="middle" fill="${SUB}" font-size="${fs}">–</text>`;
    o += `<text x="${(x + w / 2).toFixed(1)}" y="118" text-anchor="middle" fill="${k ? GOLD : SUB}" font-size="${fs - 1}" font-weight="${k ? 700 : 500}">${i + 1}${n <= 9 ? '회' : ''}</text>`;
  });
  return `<svg viewBox="0 0 330 124" role="img" aria-label="반복마다 올라오는 속도: ${v.map((q, i) => `${i + 1}회 ${fin(q) ? q.toFixed(2) : '모름'}`).join(', ')}">${o}<line x1="0" x2="330" y1="100.5" y2="100.5" stroke="${LINE}"/></svg>`;
}

/* 바 높이를 화면에 그릴 만큼만 뽑아 둔다(저장용): 시작 · 내려감 끝 · 올라옴 시작 · 끝의 자리와 함께 */
export function trace(a, r) {
  const f = a.fps, lo = max(0, r.i - floor(.25 * f)), hi = min(a.frames - 1, r.j + floor(.25 * f)), cut = c => c.slice(lo, hi + 1); let y = cut(a.by); if (y.filter(fin).length < y.length * .85) y = cut(a.hy); y = patch(y);
  const step = max(1, floor(y.length / 120)), Y = []; for (let i = 0; i < y.length; i += step) Y.push(+y[i].toFixed(4)); const at = i => +((i - lo) / step).toFixed(2);
  return { y: Y, i: at(r.i), pb: at(r.pb), pe: at(r.pe), j: at(r.j), z: r.stick === null ? null : at(r.stick) };
}
/* 한 번뿐인 세트: 바 높이가 시간에 따라 어떻게 변했는지 */
export function flow(tr, r) {
  const y = tr.y, n = y.length - 1, b = min(...y), m = max(...y) - b || 1, X = i => 6 + i / n * 318, Y = v => 92 - (v - b) / m * 70, at = i => { const k = min(n - 1, max(0, floor(i))); return y[k] + (y[k + 1] - y[k]) * (i - k); };
  const seg = (s, e, col, w) => { const q = [[s, at(s)]]; for (let i = Math.ceil(s + .01); i < e; i++) q.push([i, y[i]]); q.push([e, at(e)]); return `<polyline points="${q.map(([i, v]) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; }, tag = (s, e, name, t) => `<text x="${((X(s) + X(e)) / 2).toFixed(1)}" y="120" text-anchor="middle" fill="${SUB}" font-size="12.5">${name} <tspan fill="${INK}" font-weight="700">${t.toFixed(1)}초</tspan></text>`;
  let o = `<line x1="0" x2="330" y1="102.5" y2="102.5" stroke="${LINE}"/>` + seg(0, n, 'var(--dim)', 3) + (r.cut1 ? '' : seg(tr.pe, tr.j, MINT, 4));
  if (fin(r.down)) o += tag(tr.i, tr.pb, '내려가기', r.down); if (fin(r.up)) o += tag(tr.pe, tr.j, '올라오기', r.up);
  if (tr.z !== null && fin(r.stickV)) { const x = X(tr.z), q = Y(at(tr.z)), left = x > 205; o += `<circle cx="${x.toFixed(1)}" cy="${q.toFixed(1)}" r="5.5" fill="var(--deep)" stroke="${INK}" stroke-width="2.5"/><text x="${(x + (left ? -12 : 12)).toFixed(1)}" y="${(q + (left ? -8 : 17)).toFixed(1)}" text-anchor="${left ? 'end' : 'start'}" fill="${INK}" font-size="12.5" font-weight="700">가장 느린 곳 ${r.stickV.toFixed(2)}m/s</text>`; }
  return `<svg viewBox="0 0 330 126" role="img" aria-label="바 높이의 흐름">${o}</svg>`;
}

/* 띠 = 통과하는 범위, 점 = 이번 반복들. 겹치는 점은 위로 쌓는다 */
export function strip(it, w = 112) {
  const x = it.x.map((v, i) => [v, i + 1]).filter(q => fin(q[0])); if (!x.length || !it.rg) return '';
  const [lo_, hi_] = it.rg, soft = it.k === 'depth' && !it.own ? it.err : 0, v = [...x.map(q => q[0]), ...it.rg.filter(q => q !== null), ...(soft ? [lo_ - soft, lo_ + soft] : [])]; let lo = min(...v), hi = max(...v); const p = max((hi - lo) * .16, .5 * 10 ** -it.dp); lo = lo_ === null ? 0 : lo - p; hi += p;
  const X = q => 4 + (q - lo) / (hi - lo) * (w - 8), last = [], at = []; for (const [q, n] of x.sort((a, b) => a[0] - b[0])) { let lv = last.findIndex(z => X(q) - z > 7); if (lv < 0) lv = last.length; last[lv] = X(q); at.push([q, n, lv]); }
  const up = min(6.5, 26 / max(1, last.length - 1)), y = 7 + up * (last.length - 1), a = lo_ !== null ? X(lo_ + soft) : 4, b = hi_ !== null ? X(hi_) : w - 4; let h = y + 7;
  let o = `<line x1="2" x2="${w - 2}" y1="${y}" y2="${y}" stroke="${LINE}"/><rect x="${a.toFixed(1)}" y="${y - 4}" width="${max(0, b - a).toFixed(1)}" height="8" rx="2.5" fill="${MINT}" fill-opacity=".3"/>`;
  if (soft) o += `<rect x="${X(lo_ - soft).toFixed(1)}" y="${y - 4}" width="${(X(lo_ + soft) - X(lo_ - soft)).toFixed(1)}" height="8" fill="#fff" fill-opacity=".14"/><line x1="${X(lo_).toFixed(1)}" x2="${X(lo_).toFixed(1)}" y1="${y - 6}" y2="${y + 6}" stroke="${SUB}"/>`;
  const tag = []; for (const [q, n, lv] of at) { const hit = it.bad.includes(n) && (it.st === 'check' || it.st === 'unsure'); o += `<circle cx="${X(q).toFixed(1)}" cy="${(y - lv * up).toFixed(1)}" r="3" fill="${hit && it.st === 'check' ? GOLD : INK}" stroke="var(--deep)"/>`; if (hit && it.x.length > 1) { const t = tag[tag.length - 1]; if (t && X(q) - t[0][t[0].length - 1] < 16) { t[0].push(X(q)); t[1].push(n); } else tag.push([[X(q)], [n]]); } }
  for (const [xs, ns] of tag) { const s = few(ns), half = s.length * 3.1; o += `<text x="${min(max(xs.reduce((a, b) => a + b) / xs.length, half), w - half).toFixed(1)}" y="${y + 16}" text-anchor="middle" fill="${it.st === 'check' ? GOLD : SUB}" font-size="10.5" font-weight="700">${s}</text>`; h = y + 19; }
  return `<svg class="strip" viewBox="0 0 ${w} ${h.toFixed(0)}" aria-hidden="true">${o}</svg>`;
}
