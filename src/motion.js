/* 관절이 튄 장면 지우기, 카메라 흔들림 재기, 되풀이되는 영상 알아보기, 들쭉날쭉한 장면 간격 고르기 */
import { fin, pct, median, clamp } from './num.js';
import { robust, move } from './cv.js';

const { hypot, abs, log, min, max, round, floor } = Math;

/* 다른 사람에게 옮겨 붙었거나 크게 튄 장면을 지운다. p[T*66]를 고친 것과 지운 비율 */
export function steady(p, fps) {
  const T = p.length / 66, X = (t, j) => p[t * 66 + j * 2], Y = (t, j) => p[t * 66 + j * 2 + 1], hx = [], hy = [], size = [];
  for (let t = 0; t < T; t++) {
    hx[t] = (X(t, 23) + X(t, 24)) / 2; hy[t] = (Y(t, 23) + Y(t, 24)) / 2;
    size[t] = hypot(hx[t] - (X(t, 11) + X(t, 12)) / 2, hy[t] - (Y(t, 11) + Y(t, 12)) / 2) + (hypot(X(t, 25) - X(t, 27), Y(t, 25) - Y(t, 27)) + hypot(X(t, 26) - X(t, 28), Y(t, 26) - Y(t, 28))) / 2;
  }
  if (size.filter(fin).length < 10) return { p, lost: 1 };
  const q = Float64Array.from(p); let last = -1, miss = 0, n = 0;
  for (let i = 0; i < T; i++) {
    if (!fin(size[i])) continue;
    if (last < 0 || miss > 2 * fps) { last = i; miss = 0; continue; }                          // 2초 넘게 놓치면 새로 잡는다
    const g = (i - last) * 60 / fps, far = hypot(hx[i] - hx[last], hy[i] - hy[last]) > size[last] * min(.8, .10 + .035 * g), grow = abs(log(size[i] / size[last])) > min(.7, .18 + .02 * g);
    if (far || grow) { miss++; n++; q.fill(NaN, i * 66, i * 66 + 66); } else { last = i; miss = 0; }
  }
  return { p: q, lost: n / T };
}

/* 모델은 가끔 왼쪽과 오른쪽을 바꿔 짚는다. 앞 장면에서 덜 움직인 쪽으로 이어지게 되돌린다. 다리 · 골반 · 어깨와 팔을 따로 본다.
   p[T*66], v[T*33]를 그 자리에서 고치고, 바꾼 장면 수를 돌려준다 */
export function untwist(p, v) {
  const T = v.length / 33, all = [];
  for (const G of [[25, 27, 29, 31], [23], [11, 13, 15]]) {
    const at = []; for (let t = 0; t < T; t++) if (fin(p[t * 66 + G[0] * 2])) at.push(t);
    const from = [], n = at.length; let a = 0, b = 0;
    for (let k = 1; k < n; k++) {
      const x = at[k - 1] * 66, y = at[k] * 66; let same = 0, turn = 0;
      for (const j of G) { const d = (u, w) => hypot(p[y + w * 2] - p[x + u * 2], p[y + w * 2 + 1] - p[x + u * 2 + 1]); same += d(j, j) + d(j + 1, j + 1); turn += d(j, j + 1) + d(j + 1, j); }
      const p0 = a + same <= b + turn, p1 = b + same <= a + turn, A = min(a + same, b + turn), B = min(b + same, a + turn); from.push([p0 ? 0 : 1, p1 ? 1 : 0]); a = A; b = B;
    }
    if (n < 2) continue;
    const st = new Uint8Array(n); st[n - 1] = a <= b ? 0 : 1; for (let k = n - 2; k >= 0; k--) st[k] = from[k][st[k + 1]];
    let m = 0; for (const x of st) m += x; const flip = m > n / 2 ? 1 : 0;                       // 어느 쪽이 맞는지는 더 많은 장면을 따른다
    st.forEach((x, k) => { if (x === flip) return; all.push(at[k]); for (const i of G.concat(G[0] === 11 ? [17, 19, 21] : [])) { const t = at[k], o = t * 66 + i * 2, w = t * 33 + i; for (const [q, z] of [[o, o + 2], [o + 1, o + 3]]) [p[q], p[z]] = [p[z], p[q]]; [v[w], v[w + 1]] = [v[w + 1], v[w]]; } });
  }
  return new Set(all).size;
}

const chain = (B, A) => [B[0] * A[0] + B[1] * A[3], B[0] * A[1] + B[1] * A[4], B[0] * A[2] + B[1] * A[5] + B[2], B[3] * A[0] + B[4] * A[3], B[3] * A[1] + B[4] * A[4], B[3] * A[2] + B[4] * A[5] + B[5]];
export const invert = M => { const d = M[0] * M[4] - M[1] * M[3], a = M[4] / d, b = -M[1] / d, c = -M[3] / d, e = M[0] / d; return [a, b, -a * M[2] - b * M[5], c, e, -c * M[2] - e * M[5]]; };
export const SAME = [1, 0, 0, 0, 1, 0];

/* 배경의 고정된 점으로 카메라가 움직인 만큼을 잰다. 작게 줄인 흑백 장면을 1초에 15번쯤 차례로 넣는다 */
export class Shake {
  constructor(cv, w, h) { this.cv = cv; this.w = w; this.h = h; const n = cv.deep(w, h, 3); this.a = cv.alloc(n); this.b = cv.alloc(n); this.at = []; this.few = false; }
  seed(holes) { const q = this.cv.corners(this.a, this.w, this.h, { q: .004, gap: 7, most: 700, box: [4, 4, this.w - 4, this.h - 4] }), o = []; for (let i = 0; i < q.length && o.length < 520; i += 2) if (!this.inn(holes, q[i], q[i + 1])) o.push(q[i], q[i + 1]); return Float32Array.from(o); }
  inn(holes, x, y) { for (const h of holes) if (x > h[0] && x < h[2] && y > h[1] && y < h[3]) return true; return false; }
  /* t = 시각, put(자리)가 흑백 장면을 적어 준다. holes = 사람과 원판이 있는 네모들 */
  step(t, put, holes = []) {
    const { cv, w, h } = this;
    put(this.b); cv.x.pyr(this.b, w, h, 3, this.b);
    if (this.at.length) {
      let M = null;
      if (this.pts && this.pts.length >= 24) {
        const m = cv.follow(this.a, this.b, w, h, 3, this.pts), now = [], old = [];
        for (const [x, y, u, v] of m) { const i = this.key.get(x + ',' + y); if (!this.inn(holes, u, v)) { now.push([u, v]); old.push(i); } }
        const calm = now.map((p, k) => k).filter(k => hypot(now[k][0] - old[k][0], now[k][1] - old[k][1]) < .35);
        if (calm.length >= 10 && calm.length > now.length * .35) { M = this.base; this.pts = Float32Array.from(calm.flatMap(k => now[k])); this.key = new Map(calm.map(k => [Float32Array.from(now[k]).join(','), old[k]])); }      // 제자리에 그대로 있는 점이 많으면 카메라는 움직이지 않은 것이다
        else if (now.length >= 12) { const q = robust(now.map(([u, v], k) => [u, v, old[k][0], old[k][1]]), 1.2); if (q && q.in.length >= 10 && q.in.length / now.length > .5 && abs(hypot(q.M[0], q.M[3]) - 1) < .12) { M = chain(this.base, q.M); this.pts = Float32Array.from(q.in.flatMap(k => now[k])); this.key = new Map(q.in.map(k => [Float32Array.from(now[k]).join(','), old[k]])); } }
      }
      if (M) this.now = M; else { this.miss = (this.miss || 0) + 1; this.pts = null; }
      this.at.push([t, this.now]);
    } else { this.now = SAME; this.at.push([t, SAME]); }
    [this.a, this.b] = [this.b, this.a];
    if (!this.pts || this.pts.length < max(24, this.first * .45)) {                             // 처음 점이 많이 가려지면 지금 장면에서 새로 잡는다
      this.pts = this.seed(holes); this.first = this.pts.length; this.base = this.now; this.key = new Map(); for (let i = 0; i < this.pts.length; i += 2) this.key.set(this.pts[i] + ',' + this.pts[i + 1], [this.pts[i], this.pts[i + 1]]);
      if (this.pts.length < 24) this.poor = (this.poor || 0) + 1;
    }
  }
  /* 시각 목록 times마다 기준 장면(가운데)으로 되돌리는 변환과, 가장 크게 움직인 거리(px). k = 원래 크기 ÷ 줄인 크기 */
  finish(times, k) {
    const A = this.at, still = { M: null, top: null };
    if (A.length < 3 || (this.miss || 0) + (this.poor || 0) > A.length * .3) return still;
    const mid = times[times.length >> 1], ref = invert(A.reduce((a, b) => abs(b[0] - mid) < abs(a[0] - mid) ? b : a)[1]), B = A.map(([t, M]) => { const q = chain(ref, M); return [t, [q[0], q[1], q[2] * k, q[3], q[4], q[5] * k]]; });
    let i = 0;
    const M = times.map(t => { while (i < B.length - 2 && B[i + 1][0] <= t) i++; const [a, P] = B[i], [b, Q] = B[min(B.length - 1, i + 1)], u = b > a ? clamp((t - a) / (b - a), 0, 1) : 0; return P.map((v, j) => v + (Q[j] - v) * u); });
    const W = this.w * k, H = this.h * k, top = pct(M.map(m => max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => { const q = move(m, x, y); return hypot(q[0] - x, q[1] - y); }))), 98);
    return { M: top > 2 ? M : null, top };
  }
}

/* 같은 장면이 되풀이되는 영상(릴스가 처음부터 다시 재생된 화면 녹화)이면 그 간격(장), 아니면 null. F = 장면마다 아주 작게 줄인 흑백 그림 */
export function repeats(F, fps) {
  const n = F.length; if (n < 3 * fps) return null;
  const step = max(1, round(fps / 12)), S = F.filter((_, i) => i % step === 0), m = S.length, a0 = floor(fps / step), a1 = m - floor(.8 * fps / step);
  const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += abs(a[i] - b[i]); return s / a.length; };
  if (a1 - a0 < 5) return null;
  const d = []; for (let k = a0; k < a1; k++) { let s = 0; for (let i = 0; i + k < m; i++) s += diff(S[i], S[i + k]); d.push(s / (m - k)); }
  const md = median(d), lim = min(6, .45 * md), low = []; d.forEach((v, j) => { if (v < lim && v === min(...d.slice(max(0, j - 3), j + 4))) low.push(a0 + j); });      // 짧은 간격부터. 세 번 되풀이되면 두 배 간격도 맞기 때문
  if (!low.length) return null;
  const pick = Array.from({ length: 60 }, (_, i) => floor(floor(.1 * n) + (n - 2 - floor(.1 * n)) * i / 59)), at = o => { let s = 0, c = 0; for (const i of pick) if (i + o < n) { s += diff(F[i], F[i + o]); c++; } return c > 4 ? s / c : Infinity; };
  const one = at(1);                                                 // 진짜 되풀이라면 바로 옆 장면끼리의 차이보다 작다
  for (const k of low) { let e = Infinity, o = 0; for (let q = (k - 1) * step; q <= (k + 1) * step; q++) { const v = at(q); if (v < e) { e = v; o = q; } } if (e < min(2.5, .3 * md, 1.3 * one + .3)) return o; }
  return null;
}

/* 시각 t[j]에 잰 값 x[j*cols]를 1초에 fps장, 모두 T장의 고른 간격으로 옮긴다. gap초보다 벌어진 곳은 빈 채로 둔다 */
export function regrid(t, x, cols, fps, T, gap = .12) {
  const o = new Float64Array(T * cols).fill(NaN), n = t.length; let j = 0;
  for (let i = 0; i < T; i++) {
    const s = i / fps; while (j < n - 2 && t[j + 1] <= s) j++;
    const a = t[j], b = t[min(n - 1, j + 1)], near = abs(s - a) <= abs(b - s) ? j : min(n - 1, j + 1);
    if (n < 2 || s < a - 1e-4 || s > b + 1e-4 || b - a > gap) { if (abs(t[near] - s) < .6 / fps) for (let c = 0; c < cols; c++) o[i * cols + c] = x[near * cols + c]; continue; }
    const u = b > a ? (s - a) / (b - a) : 0;
    for (let c = 0; c < cols; c++) { const p = x[j * cols + c], q = x[(j + 1) * cols + c]; o[i * cols + c] = fin(p) && fin(q) ? p + (q - p) * u : u < 1e-3 ? p : u > .999 ? q : NaN; }
  }
  return o;
}
