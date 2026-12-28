/* 고칠 점이나 눈여겨볼 곳을 보여 주는 장면. 사진 위에 뼈대를 선으로 그린다 */
import { fin, median } from './num.js';
import { move } from './cv.js';

const { min, max, hypot, round, abs } = Math, MINT = '#6FEFC9', GOLD = '#FFCB52', DARK = '#17123A';

/* 고른 간격의 번호 i → 영상의 장면 번호 */
export const frameAt = (clip, a, i) => { const t = a.t0 + i / a.fps, k = clip.at(t); return k + 1 < clip.N && abs(clip.list[k + 1].t - t) < abs(clip.list[k].t - t) ? k + 1 : k; };
export const limb = (a, i, far = 0) => [0, 1, 2, 3].map(j => [a.px[i * 16 + j * 4 + far * 2], a.px[i * 16 + j * 4 + far * 2 + 1]]);
const world = (a, i, X, Y, Z) => { const p = a.view.project(X, Y, Z); return a.back ? move(a.back[i], ...p) : p; };
const joint = (a, i, k) => [a.raw[(i * 33 + k) * 2], a.raw[(i * 33 + k) * 2 + 1]];
const disc = (a, i) => { const e = a.plates.near, p = a.paths.near; return e && fin(p[i * 2]) ? [p[i * 2], p[i * 2 + 1], e[2], e[3]] : null; };

const KNEE = ' · 점선은 무릎 높이', named = R => (r, s) => R.length > 1 ? `${r.n}회째 ${s}` : s;

/* 고칠 점 하나를 보여 줄 장면 두 개: 견줄 장면과 고칠 장면 */
function pair(a, j, c) {
  const R = a.reps, n = R.length, name = named(R);
  const it = j.items.find(i => i.k === c.k), lim = it.rg.filter(q => q !== null), mid = lim.reduce((x, y) => x + y, 0) / lim.length, r = R[c.bad.reduce((x, b) => abs(it.x[b - 1] - mid) > abs(it.x[x - 1] - mid) ? b : x) - 1], good = R.filter(x => !c.bad.includes(x.n) && fin(it.x[x.n - 1])).sort((x, y) => abs(x.n - r.n) - abs(y.n - r.n))[0];
  const top = (f, x, y) => { let k = x; for (let i = x; i <= y; i++) if (fin(f(i)) && !(f(i) <= f(k))) k = i; return k; };
  if (c.k === 'hips') { const z = top(i => a.torso[i], r.p, r.q), win = [r.p, z]; return [{ i: r.p, cap: name(r, '맨 아래'), win }, { i: z, cap: '올라오기 시작할 때', win, hot: 'torso', ghost: r.p }]; }
  if (c.k === 'redip') { let hi = r.pe, z = r.pe, y = r.pe, d = 0; for (let i = r.pe; i <= r.j; i++) { if (a.by[i] > a.by[hi]) hi = i; if (a.by[hi] - a.by[i] > d) { d = a.by[hi] - a.by[i]; z = i; y = hi; } } const win = [y, z]; return [{ i: y, cap: name(r, '올라오던 중'), win }, { i: z, cap: '다시 내려간 때', win, hot: 'leg' }]; }
  if (c.k === 'drift') { const z = top(i => a.bx[i], r.i, r.j), win = [r.i, z]; return [{ i: r.i, cap: name(r, '시작'), win, plumb: true }, { i: z, cap: '가장 앞으로 나간 때', win, plumb: true, hot: 'bar' }]; }
  if (c.k === 'lock') { const win = [r.i, r.j]; return [{ i: r.i, cap: name(r, '시작'), win }, { i: r.j, cap: '다 올라왔을 때', win, hot: 'leg' }]; }
  if (c.k === 'down') { const win = [r.i, r.p]; return [{ i: r.i, cap: name(r, '시작'), win }, { i: r.p, cap: `${r.down.toFixed(1)}초 뒤 맨 아래`, win }]; }
  const k = { hot: c.k === 'torso' ? 'torso' : 'leg', level: c.k === 'depth' }, tail = k.level ? KNEE : '';
  if (!good && n > 1) { const f = r !== R[0] ? R[0] : R[n - 1], q = [f, r].sort((x, y) => x.n - y.n), win = [q[0].p, q[1].p]; return [{ i: q[0].p, cap: name(q[0], '맨 아래'), win, ...k }, { i: q[1].p, cap: name(q[1], '맨 아래') + tail, win, ...k }]; }      // 모든 반복이 그렇다면 첫 반복과 가장 심한 반복
  if (!good) { const win = [r.i, r.p]; return [{ i: r.i, cap: name(r, '시작'), win }, { i: r.p, cap: name(r, '맨 아래') + tail, win, ...k }]; }
  const win = [good.p, r.p]; return [{ i: good.p, cap: name(good, '맨 아래 · 평소대로'), win, level: k.level }, { i: r.p, cap: name(r, '맨 아래') + tail, win, ...k }];
}

/* 어떤 장면을 보여 줄지: [{ i, cap, x: 몇 번째 고칠 점인지, win: 함께 담을 장면들, hot: 노랗게 칠할 곳, ghost, level: 무릎 높이 선, plumb: 발 가운데 선 }].
   첫째 고칠 점은 두 장, 나머지는 고칠 장면만 한 장씩 */
export function choose(a, j, t) {
  const R = a.reps, name = named(R), C = t.cues.slice(0, 5);
  if (C.length === 1) return pair(a, j, C[0]);
  if (C.length) return C.flatMap((c, x) => pair(a, j, c).slice(x ? 1 : 0).map(q => ({ ...q, x: x + 1, cap: x && !q.cap.includes('회째') ? name(R.find(r => r.i <= q.i && q.i <= r.j), q.cap) : q.cap })));
  const ok = R.filter(r => fin(r.depth)).length ? R.filter(r => fin(r.depth)) : R;
  if (t.look) { const r = R[t.look.rep - 1], win = [r.p, t.look.at]; return [{ i: r.p, cap: name(r, '맨 아래') + KNEE, win, level: true }, { i: t.look.at, cap: '가장 느려진 때', win }]; }
  if (ok.length > 1) { const x = ok[0], y = ok[ok.length - 1], win = [x.p, y.p]; return [{ i: x.p, cap: name(x, '맨 아래'), win, level: true }, { i: y.p, cap: name(y, '맨 아래') + KNEE, win, level: true }]; }
  const win = [ok[0].i, ok[0].p]; return [{ i: ok[0].i, cap: '시작', win }, { i: ok[0].p, cap: '맨 아래' + KNEE, win, level: true }];
}

/* 고른 장면을 사진 위에 선으로 그린다. [{ c: 설명, b: jpg, x: 몇 번째 고칠 점인지 }] */
export async function scenes(clip, a, j, t) {
  const out = [], W = clip.W, H = clip.H, s = a.side;
  for (const q of choose(a, j, t)) {
    const pts = q.win.flatMap(w => [...limb(a, w), ...limb(a, w, 1), ...[0, 7, 8, s + 20].map(k => joint(a, w, k))]).filter(p => fin(p[0])), size = median(q.win.map(w => { const L = limb(a, w); return hypot(L[0][0] - L[1][0], L[0][1] - L[1][1]); }));
    let x0 = min(...pts.map(p => p[0])) - size * .35, x1 = max(...pts.map(p => p[0])) + size * .35, y0 = min(...pts.map(p => p[1])) - size * .42; const y1 = max(...pts.map(p => p[1])) + size * .16;
    const h = max(y1 - y0, (x1 - x0) / .8), w = h * .8, fit = (v, z, lim) => z < lim ? min(max(0, v), lim - z) : (lim - z) / 2; x0 = fit((x0 + x1 - w) / 2, w, W); y0 = fit(y1 - h, h, H);
    await clip.grab(frameAt(clip, a, q.i));
    const k = min(2, 900 / h), pic = clip.sheet(round(w * k), round(h * k)), c = pic.c, u = h / 186; c.fillStyle = DARK; c.fillRect(0, 0, pic.width, pic.height); c.imageSmoothingQuality = 'high'; c.drawImage(clip.canvas, -x0 * k, -y0 * k, W * k, H * k); c.fillStyle = 'rgba(12,8,40,.2)'; c.fillRect(0, 0, pic.width, pic.height);      // 사진을 조금 어둡게 해야 선이 보인다
    c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); c.lineCap = c.lineJoin = 'round';
    const line = (P, col, wide, o = 1, dash = 0) => { c.globalAlpha = o; c.strokeStyle = col; c.lineWidth = wide; c.setLineDash(dash ? [u * 3, u * 3.4] : []); c.beginPath(); P.forEach(([x, y], n) => n ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); c.globalAlpha = 1; c.setLineDash([]); }, spot = ([x, y], r, fill, edge, wide) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); c.strokeStyle = edge; c.lineWidth = wide; c.stroke(); }, L = limb(a, q.i), e = disc(a, q.i);
    if (q.level && fin(a.hx[q.i])) line([[a.hx[q.i] - .16, a.ky[q.i], a.bone.w_hip], [a.kx[q.i] + .10, a.ky[q.i], a.kz[q.i]]].map(p => world(a, q.i, ...p)), '#fff', u * 1.3, .95, 1);      // 무릎 높이 선. 골반이 이 선보다 아래면 기준을 넘은 것이다
    if (q.plumb) line([[a.mid, 0, 0], [a.mid, max(...q.win.map(x => a.by[x]).filter(fin)) + .05, 0]].map(p => world(a, q.i, ...p)), '#fff', u * 1.3, .95, 1);
    if (q.ghost !== undefined) { const g = limb(a, q.ghost).slice(0, 2), d = [L[1][0] - g[1][0], L[1][1] - g[1][1]]; line(g.map(p => [p[0] + d[0], p[1] + d[1]]), '#fff', u * 2, .8, 1); }
    if (e) { c.globalAlpha = .75; c.strokeStyle = '#fff'; c.lineWidth = u * 1.1; c.beginPath(); c.ellipse(e[0], e[1], e[2], e[3], 0, 0, 7); c.stroke(); c.globalAlpha = 1; }
    if (L.every(p => fin(p[0]))) {
      line(L, DARK, u * 4.6, .6); line(L.slice(1), q.hot === 'leg' ? GOLD : MINT, u * 2.9); line(L.slice(0, 2), q.hot === 'torso' ? GOLD : MINT, u * 2.9);
      if (q.plumb && fin(a.bx[q.i])) spot(world(a, q.i, a.bx[q.i], a.by[q.i], 0), u * 4, q.hot === 'bar' ? GOLD : MINT, DARK, u);
      for (const p of L) spot(p, u * 2.5, DARK, '#fff', u * 1.2);
    }
    const b = await new Promise(r => pic.toBlob(r, 'image/jpeg', .84)); if (b) out.push({ c: q.cap, b, x: q.x });
  }
  return out;
}
