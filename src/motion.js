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

const chain = (B, A) => [B[0] * A[0] + B[1] * A[3], B[0] * A[1] + B[1] * A[4], B[0] * A[2] + B[1] * A[5] + B[2], B[3] * A[0] + B[4] * A[3], B[3] * A[1] + B[4] * A[4], B[3] * A[2] + B[4] * A[5] + B[5]];
export const invert = M => { const d = M[0] * M[4] - M[1] * M[3], a = M[4] / d, b = -M[1] / d, c = -M[3] / d, e = M[0] / d; return [a, b, -a * M[2] - b * M[5], c, e, -c * M[2] - e * M[5]]; };
export const SAME = [1, 0, 0, 0, 1, 0];

/* 배경의 고정된 점으로 카메라가 움직인 만큼을 잰다. 작게 줄인 흑백 장면을 1초에 15번쯤 차례로 넣는다 */
export class Shake {
  constructor(cv, w, h) { this.cv = cv; this.w = w; this.h = h; const n = cv.deep(w, h, 3); this.a = cv.alloc(n); this.b = cv.alloc(n); this.at = []; this.few = false; }
  seed(hole) { const h = hole || [0, 0, 0, 0]; return this.cv.corners(this.a, this.w, this.h, { hole: h.map(round), q: .01, gap: 7, most: 260, box: [4, 4, this.w - 4, this.h - 4] }); }
  /* t = 시각, put(자리)가 흑백 장면을 적어 준다. hole = 사람과 바벨이 있는 네모 */
  step(t, put, hole) {
    const { cv, w, h } = this;
    put(this.b); cv.x.pyr(this.b, w, h, 3, this.b);
    if (this.at.length) {
      const inn = (x, y) => hole && x > hole[0] && x < hole[2] && y > hole[1] && y < hole[3];
      let M = null;
      if (this.pts && this.pts.length >= 30) {
        const m = cv.follow(this.a, this.b, w, h, 3, this.pts), now = [], old = [];
        for (const [x, y, u, v] of m) { const i = this.key.get(x + ',' + y); if (!inn(u, v)) { now.push([u, v]); old.push(i); } }
        if (now.length >= 15) { const q = robust(now.map(([u, v], k) => [u, v, old[k][0], old[k][1]]), 1.2); if (q && q.in.length / now.length > .4) { M = chain(this.base, q.M); this.pts = Float32Array.from(q.in.flatMap(k => now[k])); this.key = new Map(q.in.map(k => [Float32Array.from(now[k]).join(','), old[k]])); } }
      }
      if (M) this.now = M; else { this.miss = (this.miss || 0) + 1; this.pts = null; }
      this.at.push([t, this.now]);
    } else { this.now = SAME; this.at.push([t, SAME]); }
    [this.a, this.b] = [this.b, this.a];
    if (!this.pts || this.pts.length < max(30, this.first * .45)) {                             // 처음 점이 많이 가려지면 지금 장면에서 새로 잡는다
      this.pts = this.seed(hole); this.first = this.pts.length; this.base = this.now; this.key = new Map(); for (let i = 0; i < this.pts.length; i += 2) this.key.set(this.pts[i] + ',' + this.pts[i + 1], [this.pts[i], this.pts[i + 1]]);
      if (this.pts.length < 50) this.few = true;
    }
  }
  /* 시각 목록 times마다 기준 장면(가운데)으로 되돌리는 변환과, 가장 크게 움직인 거리(px). k = 원래 크기 ÷ 줄인 크기 */
  finish(times, k) {
    const A = this.at, still = { M: null, top: null };
    if (A.length < 3 || this.few || (this.miss || 0) > A.length * .3) return still;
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
