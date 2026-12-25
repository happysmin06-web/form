/* 영상 하나를 처음부터 끝까지 본다: 관절 찾기 → 원판 따라가기 → 카메라 흔들림 → 재기 */
import { fin, clamp } from './num.js';
import { Tracker, refine } from './plate.js';
import { Shake, steady, untwist, repeats, regrid, invert, SAME } from './motion.js';
import { verticals } from './lines.js';
import { measure, dropRepeats } from './analyze.js';
import { points } from './fit.js';
import { move } from './cv.js';

const { min, max, round, floor } = Math;

/* clip = 영상, cv = 영상 처리, pose(종이, 밀리초) → [[x, y, 보이는 정도] × 33](0~1) 또는 null
   o = { near: { e, i }, far: { e, i }, plate, stack, height }. e = 화면 크기 W×H에서의 타원, i = 장면 번호
   tell(얼마나 0~1, 지금 장면 번호, 관절)은 진행을 알린다. stop.aborted면 멈추고 null */
export async function run(clip, cv, pose, o, tell = () => {}, stop = {}) {
  const { W, H, N, list, fps } = clip, t0 = clip.t0, T = floor((list[N - 1].t - t0) * fps + .5) + 1, base = cv.x.mark();
  const every = clip.rate > 45 ? 2 : 1, P = new Float64Array(N * 66).fill(NaN), V = new Float64Array(N * 33), seen = new Uint8Array(N);
  const hw = round(W / 2), hh = round(H / 2), small = clip.sheet(hw, hh), tiny = clip.sheet(48, 64), F = [], bg = new Set(Array.from({ length: 15 }, (_, i) => floor((N - 1) * i / 14))), B = [], gap = max(1, round(clip.rate / 15));
  const plates = ['near', 'far'].filter(s => o[s]).map(s => ({ side: s, e: o[s].e, i: o[s].i, T: new Tracker(cv, [W, H], o[s].e, clip.rate), path: new Map() })), back = max(0, ...plates.map(p => p.i)), all = N + back * .45;
  const shake = new Shake(cv, hw, hh), notes = [];
  /* 종이의 한 부분을 흑백으로 바꿔 wasm 자리에 적는다. 종이 밖은 검게 */
  const grabOf = c => (x, y, w, h, p) => {
    const a = max(0, x), b = max(0, y), e = min(W, x + w), f = min(H, y + h), d = cv.u8(p, w * h);
    if (a === x && b === y && e === x + w && f === y + h) return cv.gray(c.c.getImageData(x, y, w, h).data, p);
    d.fill(0); if (e <= a || f <= b) return;
    const g = c.c.getImageData(a, b, e - a, f - b).data, w2 = e - a;
    cv.temp(() => { const q = cv.alloc(w2 * (f - b)); cv.gray(g, q); const s = cv.u8(q, w2 * (f - b)), z = cv.u8(p, w * h); for (let j = 0; j < f - b; j++) z.set(s.subarray(j * w2, j * w2 + w2), (j + b - y) * w + a - x); });
  };
  const grab = grabOf(clip.canvas); let last = null, hole = null, slow = performance.now();
  try {
    for await (const f of clip.frames(0, N, 1, stop)) {
      if (stop.aborted) return null;
      const i = f.i; clip.draw(f.img);
      if (i % every === 0 || i === N - 1) {
        const q = pose(clip.canvas, round((f.t - t0) * 1000) + 1);
        seen[i] = 1;
        if (q) { last = q; for (let j = 0; j < 33; j++) { P[(i * 33 + j) * 2] = q[j][0] * W; P[(i * 33 + j) * 2 + 1] = q[j][1] * H; V[i * 33 + j] = q[j][2]; } let a = 1, b = 1, c = 0, d = 0; for (const [x, y] of q) { a = min(a, x); b = min(b, y); c = max(c, x); d = max(d, y); } const z = (d - b) * .12, k = 1.15, r = (d - b) * .2 * hh, L = q[15], N2 = q[16], bx = [L[0] + (L[0] - N2[0]) * k, N2[0] + (N2[0] - L[0]) * k].map(v => v * hw), by = [L[1] + (L[1] - N2[1]) * k, N2[1] + (N2[1] - L[1]) * k].map(v => v * hh);
          hole = [[(a - z) * hw, (b - z) * hh, (c + z) * hw, (d + z) * hh], [min(...bx) - r, min(...by) - r, max(...bx) + r, max(...by) + r]]; } else last = null;      // 사람과, 두 손을 이은 바의 양 끝(원판)은 배경으로 보지 않는다
      }
      for (const p of plates) if (i === p.i) p.T.start(i, grab); else if (i > p.i) p.T.step(i, grab, i === N - 1);
      tiny.c.imageSmoothingQuality = 'medium'; tiny.c.drawImage(clip.canvas, 0, 0, 48, 64); { const g = tiny.c.getImageData(0, 0, 48, 64).data, u = new Uint8Array(3072); for (let k = 0; k < 3072; k++) u[k] = (g[k * 4] * 77 + g[k * 4 + 1] * 150 + g[k * 4 + 2] * 29) >> 8; F.push(u); }
      if (i % gap === 0) { small.c.imageSmoothingQuality = 'medium'; small.c.drawImage(clip.canvas, 0, 0, hw, hh); const g = small.c.getImageData(0, 0, hw, hh).data; shake.step(f.t, q => cv.gray(g, q), [...(hole || []), ...plates.filter(p => i >= p.i).map(p => { const [x, y] = p.T.c, u = p.e[2] * 1.12 + 10, w = p.e[3] * 1.12 + 10; return [(x - u) / 2, (y - w) / 2, (x + u) / 2, (y + w) / 2]; })]); }
      if (bg.has(i)) { const u = new Uint8Array(W * H); cv.temp(() => { const q = cv.alloc(W * H); grab(0, 0, W, H, q); u.set(cv.u8(q, W * H)); }); B.push(u); }
      if (performance.now() - slow > 60) { tell((i + 1) / all, i, last); await new Promise(r => setTimeout(r)); slow = performance.now(); }      // 화면이 멈추지 않게 틈을 준다
    }
    if (stop.aborted) return null;
    if (F.length < N * .9) throw new Error('영상을 끝까지 풀지 못했어요');
    for (const p of plates) for (const [k, v] of p.T.finish()) p.path.set(k, v);
    /* 원판을 표시한 장면보다 앞쪽: 30장씩 꺼내 거꾸로 따라간다 */
    if (back) {
      const need = plates.filter(p => p.i > 0), grays = Array.from({ length: 30 }, () => new Uint8Array(W * H)); let k = 0, now = null;
      const from = (x, y, w, h, p) => { const d = cv.u8(p, w * h); d.fill(0); const a = max(0, x), e = min(W, x + w); if (e > a) for (let j = max(0, -y); j < min(h, H - y); j++) d.set(now.subarray((y + j) * W + a, (y + j) * W + e), j * w + a - x); };
      for (let hi = back; hi >= 0; hi -= 30) {
        const lo = max(0, hi - 29), at = new Map(); k = 0;
        for await (const f of clip.frames(lo, hi + 1, 1, stop)) { if (stop.aborted) return null; clip.draw(f.img); const u = grays[k++]; cv.temp(() => { const q = cv.alloc(W * H); grab(0, 0, W, H, q); u.set(cv.u8(q, W * H)); }); at.set(f.i, u); }
        for (let i = hi; i >= lo; i--) { now = at.get(i); if (!now) continue; for (const p of need) if (i === p.i) p.T.start(i, from); else if (i < p.i) p.T.step(i, from, i === 0); if (performance.now() - slow > 60) { tell((N + (back - i) * .45) / all, i, null); await new Promise(r => setTimeout(r)); slow = performance.now(); if (stop.aborted) return null; } }
      }
      for (const p of need) for (const [q, v] of p.T.finish()) p.path.set(q, v);
    }
    /* 한 장씩 건너뛴 관절은 앞뒤를 이어 채우고, 모두 고른 간격으로 옮긴다 */
    const t = list.map(x => x.t - t0), jt = [], jp = []; for (let i = 0; i < N; i++) if (seen[i]) jt.push(i);
    const pick = (x, n) => { const y = new Float64Array(jt.length * n); jt.forEach((i, k) => y.set(x.subarray(i * n, i * n + n), k * n)); return y; }, tj = jt.map(i => t[i]);
    const p0 = pick(P, 66), v0 = pick(V, 33); untwist(p0, v0);
    let p = regrid(tj, p0, 66, fps, T), v = regrid(tj, v0, 33, fps, T); for (let i = 0; i < v.length; i++) if (!fin(v[i])) v[i] = 0;
    const st = steady(p, fps); p = st.p;
    const grid = Array.from({ length: T }, (_, i) => i / fps), sh = shake.finish(grid.map(x => x + t0), W / hw), M = sh.M;
    const fix = (x, n) => { if (!M) return x; const y = Float64Array.from(x); for (let i = 0; i < T; i++) for (let j = 0; j < n; j += 2) if (fin(x[i * n + j])) [y[i * n + j], y[i * n + j + 1]] = move(M[i], x[i * n + j], x[i * n + j + 1]); return y; };
    const k = { fps, wh: [W, H], plateCm: o.plate ?? null, stackCm: o.stack ?? 3, heightCm: o.near ? null : o.height ?? null, cropped: !!o.cropped }, paths = {};
    for (const q of plates) {
      const x = new Float64Array(N * 2).fill(NaN); for (const [i, [a, b]] of q.path) { x[i * 2] = a; x[i * 2 + 1] = b; }
      const y = paths[q.side] = regrid(t, x, 2, fps, T), at = clamp(round(t[q.i] * fps), 0, T - 1), m = M ? M[at] : SAME;
      k[q.side + 'Path'] = fix(y, 2); k[q.side] = [...move(m, q.e[0], q.e[1]), q.e[2], q.e[3]]; q.at = at;
    }
    if (o.near && o.far) { const f = plates.find(q => q.side === 'far').at, n = k.nearPath; k.nearAt = fin(n[f * 2]) ? [n[f * 2], n[f * 2 + 1]] : null; }
    const L = B.length > 6 ? cv.temp(() => { const n = B.length, q = cv.alloc(W * H * n), r = cv.alloc(W * H); B.forEach((u, i) => cv.u8(q + i * W * H, W * H).set(u)); cv.x.middle(q, W * H, n, r); return verticals(cv.u8(r, W * H).slice(), W, H); }) : null;
    B.length = 0; tell(.995, N - 1, null); await new Promise(r => setTimeout(r));
    const a = measure({ p: fix(p, 66), v, lines: L, ...k }), lag = repeats(F, clip.rate);
    a.again = a.ok ? dropRepeats(a, lag && lag * fps / clip.rate) : 0;
    if (st.lost > .02) notes.push(`다른 사람이나 물건에 옮겨 붙은 장면 ${(st.lost * 100).toFixed(0)}%를 지웠어요.`);
    if (sh.top === null) notes.push('배경에 고정된 점이 적어 카메라가 흔들렸는지는 확인하지 못했어요.'); else if (sh.top > 40) notes.push('카메라가 많이 움직였어요. 삼각대에 고정하면 더 정확해요.');
    if (clip.source > 100) notes.push('슬로모션으로 찍은 영상이에요. 속도와 시간이 실제와 다를 수 있어요.');
    if (clip.source < 27) notes.push(`1초에 ${clip.source.toFixed(0)}장뿐이라 속도가 덜 정확해요.`);
    if (max(clip.w, clip.h) < 700) notes.push('화질이 낮아 관절 위치가 덜 정확할 수 있어요.');
    if (o.cropped) notes.push('화면 일부가 잘린 영상이라 각도와 길이의 오차가 더 클 수 있어요.');
    if (a.again) notes.push(`같은 장면이 되풀이되는 영상이라 한 번만 셌어요(${(lag / clip.rate).toFixed(1)}초마다 반복).`);
    if (a.ok) {
      const e = a.view.plateError, lost = o.near ? 1 - q01(paths.near, a) : 0;
      if (a.late) notes.push('영상이 반복 중간에 시작해서 그 반복은 빼고 셌어요.');
      if (!a.scaled) notes.push('원판도 키도 몰라 길이와 속도는 비웠어요.');
      if (lost > .15 && lost <= .4) notes.push(`원판이 가려진 장면이 ${(lost * 100).toFixed(0)}% 있어요.`);
      if (o.near && !o.plate) notes.push(o.far ? `원판 지름은 바 길이로 계산해 ${(a.view.plate * 100).toFixed(0)}cm로 봤어요.` : '원판 지름을 45cm로 보고 쟀어요. 실제와 다르면 cm와 속도도 그 비율만큼 달라져요.');
      a.doubt = o.near && (lost > .4 ? `반복하는 동안 원판을 따라가지 못한 장면이 ${(lost * 100).toFixed(0)}%예요. 원판이 잘 보이는 장면에서 다시 맞춰 주세요.` : e > .05 ? `원판의 크기와 자리가 서로 ${(e * 100).toFixed(0)}% 어긋나요. 원판 표시와 지름, 두께를 다시 확인해 주세요.` : (o.height && Math.abs(a.height / o.height - 1) > .13) || !(a.height > 128 && a.height < 208) ? `몸 크기를 거꾸로 셈하면 키가 ${a.height.toFixed(0)}cm예요. 원판 지름이나 두께가 틀렸을 수 있어요.` : null) || null;
      /* 그림은 흔들림을 되돌리기 전 화면에 그려야 맞는다 */
      const px = a.px = new Float64Array(T * 16).fill(NaN), z = new Float64Array(16), R = a.back = M && M.map(invert);
      for (let i = 0; i < T; i++) { if (!fin(a.q[i * 4])) continue; points(a.q, i * 4, a.bone, a.view, z); for (let j = 0; j < 16; j += 2) { const [x, y] = R ? move(R[i], z[j], z[j + 1]) : [z[j], z[j + 1]]; px[i * 16 + j] = x; px[i * 16 + j + 1] = y; } }
      a.raw = p; a.paths = paths; a.plates = Object.fromEntries(plates.map(q => [q.side, q.e]));
    }
    return Object.assign(a, { notes, lines: L ? L.length : 0, t0, T, moved: sh.top });
  } finally { cv.x.back(base); }
}
/* 반복하는 동안 원판을 따라간 비율 */
const q01 = (path, a) => { const [i, j] = [a.reps[0].i, a.reps[a.reps.length - 1].j]; let n = 0; for (let t = i; t <= j; t++) if (fin(path[t * 2])) n++; return n / (j - i + 1); };
