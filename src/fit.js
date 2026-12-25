/* 3차원 몸 모형을 영상에 맞춘다.
   사람은 좌우가 대칭이고 뼈 길이는 변하지 않는다. 이 두 가지로 카메라 한 대로 찍은 영상에서도 비스듬한 각도와 원근을 푼다.
   먼저 몇 장면으로 카메라와 뼈 길이를 함께 구하고, 그다음 모든 장면에서 골반 위치 · 상체 기울기 · 무릎 벌어짐만 맞춘다.
   세상 좌표(m): X 앞, Y 위, Z 옆(카메라 쪽이 +). 두 발목의 가운데가 (0, 0, 0) */
import { RAD, DEG, fin, clamp, fill, chol } from './num.js';

export const COLLAR = .655;      // 바 가운데에서 원판이 닿는 안쪽 턱까지(표준 바 1.31m의 절반)
export const DEFAULT_F = .75;    // 초점거리 ÷ 화면 긴 쪽. 아이폰 1배 렌즈의 영상은 .72~.80
const NAMES = ['shank', 'thigh', 'torso', 'w_hip', 'w_sh', 'w_ankle'], M0 = [.39, .40, .48, .095, .17, .17], SD = [.05, .05, .06, .015, .02, .06], B0 = Object.fromEntries(NAMES.map((n, i) => [n, M0[i]]));
const { sqrt, hypot, sin, cos, abs, max, min, sign, PI } = Math;

export class View {
  /* 초점거리 f(px), 중력 g, 촬영 각도 yaw(도, + 앞쪽 - 뒤쪽), 원점 o(오른쪽, 아래, 카메라 앞쪽) */
  constructor(wh, face, f, gx, gz, yaw, ox, oy, oz, cy = 0) {
    this.wh = wh; this.face = face; this.f = f; this.yaw = yaw; this.mid = [wh[0] / 2, wh[1] / 2 + cy];
    const k = 1 / hypot(gx, 1, gz), g = this.g = [gx * k, k, gz * k], l = 1 / hypot(g[0] * g[2], g[1] * g[2], 1 - g[2] * g[2]), z = this.z = [-g[0] * g[2] * l, -g[1] * g[2] * l, (1 - g[2] * g[2]) * l];
    const r = this.r = [(g[1] * z[2] - g[2] * z[1]) * face, (g[2] * z[0] - g[0] * z[2]) * face, (g[0] * z[1] - g[1] * z[0]) * face], c = cos(yaw * RAD), s = sin(yaw * RAD);
    this.x = [0, 1, 2].map(i => c * r[i] - s * z[i]); this.n = [0, 1, 2].map(i => c * z[i] + s * r[i]); this.o = [0, 1, 2].map(i => ox * r[i] + oy * g[i] + oz * z[i]);
    this.on = this.o[0] * this.n[0] + this.o[1] * this.n[1] + this.o[2] * this.n[2];
  }
  get roll() { return Math.atan2(-this.g[0], this.g[1]) * DEG; }
  get pitch() { return Math.asin(clamp(this.g[2], -1, 1)) * DEG; }
  get height() { return this.o[0] * this.g[0] + this.o[1] * this.g[1] + this.o[2] * this.g[2]; }
  get distance() { const h = this.height; return hypot(...this.o.map((v, i) => v - this.g[i] * h)); }
  get far() { return hypot(...this.o); }
  project(X, Y, Z) {
    const { o, x, g, n, f, mid } = this, w = o[2] + X * x[2] - Y * g[2] - Z * n[2];
    return [(o[0] + X * x[0] - Y * g[0] - Z * n[0]) / w * f + mid[0], (o[1] + X * x[1] - Y * g[1] - Z * n[1]) / w * f + mid[1]];
  }
  /* 화면 점을 옆으로 Z만큼 떨어진 면 위의 (X, Y)로 */
  lift(px, py, Z) {
    const { o, x, g, n, f, mid } = this, a = (px - mid[0]) / f, b = (py - mid[1]) / f, s = (this.on - Z) / (a * n[0] + b * n[1] + n[2]), p = a * s - o[0], q = b * s - o[1], w = s - o[2];
    return [p * x[0] + q * x[1] + w * x[2], -(p * g[0] + q * g[1] + w * g[2])];
  }
}

/* 한 장면의 자세 q = 정강이 기울기, 무릎 굽힘(0 = 곧게 폄), 상체 기울기(rad), 무릎의 옆 거리(m).
   골반 위치 대신 각도로 적으면 다리가 뼈 길이보다 길어지는 일이 없어서, 곧게 선 장면에서도 맞춤이 멈추지 않는다 */
const reach = (l, z) => sqrt(max(l * l - z * z, 1e-4));
export function skeleton(q, i, b) {
  const [al, fl, be, wk] = [q[i], q[i + 1], q[i + 2], q[i + 3]], r1 = reach(b.shank, wk - b.w_ankle), r2 = reach(b.thigh, wk - b.w_hip), kx = r1 * sin(al), ky = r1 * cos(al), hx = kx - r2 * sin(fl - al), hy = ky + r2 * cos(fl - al);
  return { sh: [hx + b.torso * sin(be), hy + b.torso * cos(be), b.w_sh], hip: [hx, hy, b.w_hip], knee: [kx, ky, wk], ankle: [0, 0, b.w_ankle] };
}
/* 골반의 (X, Y)와 무릎의 옆 거리에서 정강이 기울기와 무릎 굽힘 */
function bend(hx, hy, wk, b) {
  const r1 = reach(b.shank, wk - b.w_ankle), r2 = reach(b.thigh, wk - b.w_hip), d = clamp(hypot(hx, hy), abs(r1 - r2) + 1e-3, r1 + r2 - 1e-6), t = Math.atan2(hx, hy), u = Math.acos(clamp((r1 * r1 + d * d - r2 * r2) / (2 * r1 * d), -1, 1));
  return [t + u, PI - Math.acos(clamp((r1 * r1 + r2 * r2 - d * d) / (2 * r1 * r2), -1, 1))];
}
/* 어깨 · 골반 · 무릎 · 발목마다 (가까운 쪽, 먼 쪽)의 화면 위치 16칸을 out[k..]에 적는다 */
export function points(q, i, b, view, out, k = 0) {
  const al = q[i], th = q[i + 1] - al, be = q[i + 2], wk = q[i + 3], r1 = reach(b.shank, wk - b.w_ankle), r2 = reach(b.thigh, wk - b.w_hip), kx = r1 * sin(al), ky = r1 * cos(al), hx = kx - r2 * sin(th), hy = ky + r2 * cos(th);
  const { o, x, g, n, f, mid } = view;
  for (let j = 0; j < 4; j++) {
    const X = j === 0 ? hx + b.torso * sin(be) : j === 1 ? hx : j === 2 ? kx : 0, Y = j === 0 ? hy + b.torso * cos(be) : j === 1 ? hy : j === 2 ? ky : 0, Z = j === 0 ? b.w_sh : j === 1 ? b.w_hip : j === 2 ? wk : b.w_ankle;
    const p0 = o[0] + X * x[0] - Y * g[0], p1 = o[1] + X * x[1] - Y * g[1], p2 = o[2] + X * x[2] - Y * g[2], w1 = f / (p2 - Z * n[2]), w2 = f / (p2 + Z * n[2]);
    out[k++] = (p0 - Z * n[0]) * w1 + mid[0]; out[k++] = (p1 - Z * n[1]) * w1 + mid[1]; out[k++] = (p0 + Z * n[0]) * w2 + mid[0]; out[k++] = (p1 + Z * n[1]) * w2 + mid[1];
  }
  return out;
}
/* 보이는 정도(0~1) → 1px의 무게. 잘 보이는 관절은 4px, 가려진 관절은 그만큼 덜 믿는다 */
export const weight = v => clamp(v, .03, 1) ** 1.5 / 4;

const CIR = Array.from({ length: 40 }, (_, i) => [cos(i * PI / 20), sin(i * PI / 20)]);
/* 지름 d인 원판이 화면에서 차지하는 왼쪽, 오른쪽, 위, 아래 끝 */
function box(view, X, Y, Z, d) {
  let a = Infinity, b = -Infinity, c = Infinity, e = -Infinity;
  for (const [u, w] of CIR) { const [x, y] = view.project(X + d / 2 * u, Y + d / 2 * w, Z); if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > e) e = y; }
  return [a, b, c, e];
}
const edges = b => [b[0] - b[2], b[0] + b[2], b[1] - b[3], b[1] + b[3]];
/* 화면 밖으로 나간 끝은 쓰지 않는다 */
const inside = (e, wh) => [e[0] > 2 ? 1 : 0, e[1] < wh[0] - 3 ? 1 : 0, e[2] > 2 ? 1 : 0, e[3] < wh[1] - 3 ? 1 : 0];
/* 튀는 점의 힘을 줄인다. 관절과 배경 선에만 쓰고, 미리 아는 값(뼈 길이의 범위, 렌즈, 원판 크기)에는 쓰지 않는다 */
const soft = e => sign(e) * 1.5 * sqrt(2 * (sqrt(1 + (e / 1.5) ** 2) - 1));

/* 범위가 있는 최소제곱(르벤버그-마쿼트). res(x, out)이 오차를 out에 적는다 */
export function lsq(res, x0, lo, hi, m, most = 150) {
  const n = x0.length, x = Float64Array.from(x0), r = new Float64Array(m), r2 = new Float64Array(m), J = new Float64Array(n * m), y = new Float64Array(n), A = new Float64Array(n * n), g = new Float64Array(n);
  const sum = v => { let s = 0; for (let i = 0; i < m; i++) s += v[i] * v[i]; return s / 2; };
  res(x, r);
  let c = sum(r), lam = 1e-3, calm = 0;
  for (let it = 0; it < most; it++) {
    for (let i = 0; i < n; i++) {
      const h0 = 1.5e-8 * max(1, abs(x[i])), h = x[i] + h0 > hi[i] ? -h0 : h0, keep = x[i];
      x[i] = keep + h; res(x, r2); const d = 1 / (x[i] - keep); x[i] = keep;
      for (let k = 0, o = i * m; k < m; k++) J[o + k] = (r2[k] - r[k]) * d;
    }
    for (let i = 0; i < n; i++) {
      const a = i * m;
      let s = 0; for (let k = 0; k < m; k++) s += J[a + k] * r[k]; g[i] = s;
      for (let j = 0; j <= i; j++) { const b = j * m; let t = 0; for (let k = 0; k < m; k++) t += J[a + k] * J[b + k]; A[i * n + j] = A[j * n + i] = t; }
    }
    let done = false;
    for (let tries = 0; tries < 14; tries++) {
      const free = [];
      for (let i = 0; i < n; i++) if (!((x[i] <= lo[i] + 1e-9 && g[i] > 0) || (x[i] >= hi[i] - 1e-9 && g[i] < 0))) free.push(i);
      const f = free.length, B = new Float64Array(f * f), b = new Float64Array(f);
      for (let i = 0; i < f; i++) { for (let j = 0; j < f; j++) B[i * f + j] = A[free[i] * n + free[j]]; B[i * f + i] += lam * max(B[i * f + i], 1e-10) + 1e-12; b[i] = -g[free[i]]; }
      const d = chol(B, b, f);
      if (d) {
        y.set(x); for (let i = 0; i < f; i++) y[free[i]] = clamp(x[free[i]] + d[i], lo[free[i]], hi[free[i]]);
        res(y, r2); const c2 = sum(r2);
        if (c2 < c) { const gain = (c - c2) / c; x.set(y); r.set(r2); c = c2; lam = max(lam * .25, 1e-9); calm = gain < 1e-7 ? calm + 1 : 0; done = true; break; }
      }
      lam = lam * 5;
      if (lam > 1e9) break;
    }
    if (!done || calm >= 3) break;
  }
  return { x, cost: c };
}

/* 몇 장면(K)으로 카메라와 뼈 길이를 구한다.
   P[K*16], V[K*8]. near/far: 원판의 (x, y, 가로 반지름, 세로 반지름). nearPath/farPath[K*2]: 같은 장면들에서 따라간 점.
   바는 곧으니 두 원판은 늘 함께 움직여야 하고, 두 원판이 다 보이면 바의 길이(표준 1.31m)로 지름을 거꾸로 구할 수 있다.
   원근 때문에 화면 속 타원의 가운데는 바가 꽂힌 구멍과 몇 cm 어긋난다. 그 어긋남(nearOff, farOff)을 함께 구해 두었다가 바의 진짜 위치를 구할 때 뺀다 */
export function calibrate({ P, V, K, wh, face, near = null, far = null, stack = .03, plate = .45, plateSd = .002, yaw0 = 0, yawSd = 12, lines = null, leg = null, cropped = false, nearPath = null, farPath = null, rest = null, nearAt = null }) {
  const long = max(...wh), f0 = DEFAULT_F * max(1, min(...wh) * 16 / 9 / long), W = Float64Array.from(V, weight);      // 위아래가 잘렸어도 가로는 대개 그대로라, 가로로 원래 크기를 짐작한다
  const at = (p, i) => p && fin(p[i * 2]) && fin(p[i * 2 + 1]);
  let both = null, up = null, back = null;
  if (nearPath && farPath) { both = []; for (let i = 0; i < K; i++) if (at(nearPath, i) && at(farPath, i)) both.push(i); if (both.length < 4) both = null; }
  if (rest && nearPath) { up = []; for (let i = 0; i < K; i++) if (rest[i] && at(nearPath, i)) up.push(i); if (!up.length) up = null; }
  if (near && nearPath) { back = both; if (!back) { back = []; for (let i = 0; i < K; i++) if (at(nearPath, i)) back.push(i); } if (back.length < 4) back = null; }
  const fSd = far ? .15 : .06, L = lines && lines.length ? lines : null;                                          // 원판이 두 개면 초점거리도 풀 수 있다
  const lw = L && L.map(l => sqrt(hypot(l[2] - l[0], l[3] - l[1]) / (.1 * wh[1])) / sqrt(L.length / 8));
  const ne = near && edges(near), nw = near && inside(ne, wh), fe = far && edges(far), fw = far && inside(fe, wh), nz = COLLAR + stack, fz = -COLLAR;
  const view = q => new View(wh, face, q[0] * long, q[1], q[2], q[3] * 10, q[4], q[5], q[6], q[15] * long), bones = q => { const b = {}; NAMES.forEach((n, i) => b[n] = q[7 + i]); return b; };
  /* 바의 구멍 자리(가까운 쪽 hn, 먼 쪽 hf)와, 따라간 점이 그 자리에서 어긋난 만큼(on, of) */
  const hubs = (q, v) => {
    const a = [q[13], q[14]], l = v.lift(near[0], near[1], nz), on = [l[0] - a[0], l[1] - a[1]];
    if (!far) return { hn: a, on, hf: null, of: [0, 0] };
    const r = nearAt ? v.lift(nearAt[0], nearAt[1], nz) : null, c = [(r ? r[0] - on[0] : a[0]) + q[16], (r ? r[1] - on[1] : a[1]) + q[17]], m = v.lift(far[0], far[1], fz);
    return { hn: a, on, hf: c, of: [m[0] - c[0], m[1] - c[1]] };
  };
  const pt = new Float64Array(16);
  const res = (q, e) => {
    const v = view(q), b = bones(q);
    let n = 0;
    for (let k = 0; k < K; k++) { points(q, 19 + k * 4, b, v, pt); for (let j = 0; j < 8; j++) { const w = W[k * 8 + j], o = k * 16 + j * 2; e[n++] = soft((pt[j * 2] - P[o]) * w); e[n++] = soft((pt[j * 2 + 1] - P[o + 1]) * w); } }
    for (let i = 0; i < 6; i++) e[n++] = (q[7 + i] - M0[i]) / SD[i];
    for (let k = 0; k < K; k++) e[n++] = (q[19 + k * 4 + 3] - b.w_ankle - .03) / .06;
    e[n++] = (q[0] - f0) / fSd; e[n++] = q[1] / .03; e[n++] = q[2] / .12; e[n++] = (q[3] * 10 - yaw0) / yawSd; e[n++] = (b.shank / b.thigh - .97) / .05; e[n++] = q[15] / (cropped ? .10 : .004);   // 세로선이 없으면 휴대폰을 거의 똑바로 세웠다고 본다
    if (L) for (let i = 0; i < L.length; i++) {
      const l = L[i], a = (l[0] - v.mid[0]) / v.f, c = (l[1] - v.mid[1]) / v.f, d = (l[2] - v.mid[0]) / v.f, h = (l[3] - v.mid[1]) / v.f, x = c - h, y = d - a, z = a * h - c * d;
      e[n++] = soft((x * v.g[0] + y * v.g[1] + z * v.g[2]) / hypot(x, y, z) * DEG / .5) * lw[i];
    }
    if (near) {
      const d = q[18], { hn, hf, on, of } = hubs(q, v), B = box(v, hn[0], hn[1], nz, d);
      for (let i = 0; i < 4; i++) e[n++] = (B[i] - ne[i]) * nw[i] / (.01 * near[3] + .5);
      e[n++] = (d - plate) / plateSd;
      if (far) { const C = box(v, hf[0], hf[1], fz, d); for (let i = 0; i < 4; i++) e[n++] = (C[i] - fe[i]) * fw[i] / (.015 * far[3] + .5); }
      if (up) { let s = 0; for (const i of up) s += v.lift(nearPath[i * 2], nearPath[i * 2 + 1], nz)[0] - on[0]; e[n++] = (s / up.length - .05) / .035; }      // 서 있을 때 바는 발목보다 5cm쯤 앞(발 가운데) 위에 있다
      if (both) {                                                    // 바는 조금 기울 수 있지만(q[16], q[17]) 그 정도는 거의 그대로다
        for (const i of both) { const a = v.lift(nearPath[i * 2], nearPath[i * 2 + 1], nz), p = v.project(a[0] - on[0] + q[16] + of[0], a[1] - on[1] + q[17] + of[1], fz); e[n++] = soft((p[0] - farPath[i * 2]) / 4); e[n++] = soft((p[1] - farPath[i * 2 + 1]) / 4); }
        e[n++] = q[16] / .025; e[n++] = q[17] / .025;
      }
      if (back) {                                                    // 바는 등 위에 얹혀 있다. 어깨 관절보다 조금 위, 조금 뒤이고 그 자리는 세트 내내 거의 같다
        const k = nz / (COLLAR + nz), u = [], w4 = sqrt(back.length / 4);
        let m0 = 0, m1 = 0;
        for (const i of back) {
          const c = v.lift(nearPath[i * 2], nearPath[i * 2 + 1], nz); c[0] -= on[0]; c[1] -= on[1];
          if (both) { const w = v.lift(farPath[i * 2], farPath[i * 2 + 1], fz); c[0] += (w[0] - of[0] - c[0]) * k; c[1] += (w[1] - of[1] - c[1]) * k; }
          const o = 19 + i * 4, be = q[o + 2], s = sin(be), h = cos(be), t = skeleton(q, o, b).sh, x = c[0] - t[0], y = c[1] - t[1], a0 = x * s + y * h, a1 = x * h - y * s;
          u.push(a0, a1); m0 += a0; m1 += a1;
        }
        m0 /= back.length; m1 /= back.length; e[n++] = (m0 - .02) / .035; e[n++] = (m1 + .06) / .035;
        for (let i = 0; i < u.length; i += 2) { e[n++] = (u[i] - m0) / .025 / w4; e[n++] = (u[i + 1] - m1) / .025 / w4; }
      }
    } else e[n++] = leg ? (b.shank + b.thigh - leg) / .01 : (b.shank + b.thigh - .80) / .02;
    return n;
  };
  const lo = [.35, -.35, -.6, -9.5, -6, -2, .8, ...M0.map((m, i) => m - 4 * SD[i]), -1.5, -.2, -.35, -.2, -.2, .15], hi = [2.5, .35, .6, 9.5, 6, 4, 15, ...M0.map((m, i) => m + 4 * SD[i]), 1.5, 2.2, .35, .2, .2, .6];
  for (let k = 0; k < K; k++) { lo.push(-.6, 0, -.6, .02); hi.push(1.2, 2.8, 1.5, .5); }
  /* 짐작한 각도에서 출발점 만들기: 원판 크기로 거리를 정하고, 발목과 골반을 그 면 위로 옮긴다 */
  const start = y0 => {
    let v = new View(wh, face, f0 * long, 0, 0, y0, 0, 0, 1), c;
    const ray = p => [(p[0] - v.mid[0]) / v.f, (p[1] - v.mid[1]) / v.f, 1], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    if (near) { const k = v.f * plate / 2 / near[3]; c = dot(ray(near), v.n) * k + COLLAR + stack; } else c = 4 * cos(y0 * RAD);
    if (c < .5) return null;
    let ax = 0, ay = 0;
    for (let k = 0; k < K; k++) for (let s = 0; s < 2; s++) { ax += P[k * 16 + 12 + s * 2]; ay += P[k * 16 + 13 + s * 2]; }
    const r = ray([ax / K / 2, ay / K / 2]), d = dot(r, v.n);
    if (d < .1) return null;
    const O = r.map(t => t * c / d), x = [f0, 0, 0, y0 / 10, dot(O, v.r), dot(O, v.g), dot(O, v.z), ...M0];
    v = new View(wh, face, f0 * long, 0, 0, y0, x[4], x[5], x[6]);
    x.push(...(near ? v.lift(near[0], near[1], nz) : [0, 1]), 0, 0, 0, plate);
    for (let k = 0; k < K; k++) { const o = k * 16 + 4, h = v.lift((P[o] + P[o + 2]) / 2, (P[o + 1] + P[o + 3]) / 2, 0); x.push(...bend(clamp(h[0], -.5, .2), clamp(h[1], .12, .95), .2, B0), .4, .2); }
    return x.map((t, i) => clamp(t, lo[i] + 1e-6, hi[i] - 1e-6));
  };
  const gap = (x, v, b) => { let s = 0; for (let k = 0; k < K; k++) { points(x, 19 + k * 4, b, v, pt); for (let j = 0; j < 4; j++) s += (pt[j * 4] - P[k * 16 + j * 4]) ** 2 + (pt[j * 4 + 1] - P[k * 16 + j * 4 + 1]) ** 2; } return sqrt(s / K / 4); };
  let best = null;
  const most = new Float64Array(K * 30 + 200 + (L ? L.length : 0) + K * 8);
  for (const y0 of [yaw0, ...(yawSd > 8 ? [yaw0 - 15, yaw0 + 15].filter(y => abs(y) < 80) : [])]) {
    const x0 = start(y0);
    if (!x0) continue;
    const m = res(x0, most), r = lsq(res, x0, lo, hi, m);
    if (!best || r.cost < best.cost) best = r;
    const v = view(best.x);
    if (gap(best.x, v, bones(best.x)) < 9 * long / 1280 && abs(v.yaw - yaw0) < 14) break;                       // 첫 출발점에서 잘 맞았으면 다른 각도는 해 보지 않는다
  }
  if (!best) return null;
  const q = best.x, v = view(q), b = bones(q);
  Object.assign(v, { error: gap(q, v, b), nearOff: [0, 0], farOff: [0, 0], plateError: null, plate: null, stack, cost: best.cost });
  if (near) {                                                        // 원판의 크기와 자리가 모형과 얼마나 다른가(원판 반지름에 대한 비율). 지름 · 두께 · 위치를 잘못 넣으면 커진다
    const { hn, hf, on, of } = hubs(q, v), d = v.plate = q[18], worst = (B, e, w, r) => max(...B.map((t, i) => abs(t - e[i]) * w[i])) / r;
    v.nearOff = on; v.plateError = worst(box(v, hn[0], hn[1], nz, d), ne, nw, near[3]);
    if (far) { v.farOff = of; v.plateError = max(v.plateError, worst(box(v, hf[0], hf[1], fz, d), fe, fw, far[3])); }
  }
  return { view: v, bone: b };
}

/* 카메라와 뼈 길이를 고정하고 모든 장면(T)의 자세를 구한다. q[T*4]와 카메라 쪽 관절의 평균 오차(px) */
export function solve(P, V, T, view, b, turns = 25) {
  const Q = fill(T * 4), E = fill(T), pt = new Float64Array(16), r = new Float64Array(17), r2 = new Float64Array(17), J = new Float64Array(68), q = new Float64Array(4), z = new Float64Array(4), w = new Float64Array(8), A = new Float64Array(16), g = new Float64Array(4);
  for (let t = 0; t < T; t++) {
    const o = t * 16;
    let good = true;
    for (let i = 0; i < 16; i++) if (!fin(P[o + i])) { good = false; break; }
    if (!good) continue;
    for (let i = 0; i < 8; i++) w[i] = weight(V[t * 8 + i]);
    const res = (q, e) => {
      points(q, 0, b, view, pt);
      let c = 0;
      for (let i = 0; i < 16; i++) { let x = (pt[i] - P[o + i]) * w[i >> 1]; const a = abs(x); if (a >= 2) x *= sqrt(4 * a - 4) / a; e[i] = x; c += x * x; }
      e[16] = (q[3] - b.w_ankle - .03) / .06;
      return c + e[16] * e[16];
    };
    const h = view.lift((P[o + 4] + P[o + 6]) / 2, (P[o + 5] + P[o + 7]) / 2, 0);
    q[3] = b.w_ankle + .03; [q[0], q[1]] = bend(clamp(h[0], -.7, .3), clamp(h[1], .1, 1), q[3], b); q[2] = .4;
    let c = res(q, r), lam = 1e-3;
    for (let it = 0; it < turns; it++) {
      for (let i = 0; i < 4; i++) { z.set(q); z[i] += 1e-5; res(z, r2); for (let k = 0; k < 17; k++) J[i * 17 + k] = (r2[k] - r[k]) / 1e-5; }
      for (let i = 0; i < 4; i++) { let s = 0; for (let k = 0; k < 17; k++) s += J[i * 17 + k] * r[k]; g[i] = -s; for (let j = 0; j <= i; j++) { let u = 0; for (let k = 0; k < 17; k++) u += J[i * 17 + k] * J[j * 17 + k]; A[i * 4 + j] = A[j * 4 + i] = u; } }
      if (q[1] <= 0 && g[1] < 0) { for (let i = 0; i < 4; i++) A[4 + i] = A[i * 4 + 1] = 0; A[5] = 1; g[1] = 0; }      // 다 편 무릎은 더 펴지지 않는다
      for (let i = 0; i < 4; i++) A[i * 5] += lam * A[i * 5] + 1e-9;
      const d = chol(A, g, 4);
      if (!d) { lam = min(lam * 5, 1e4); continue; }
      for (let i = 0; i < 4; i++) z[i] = q[i] + clamp(d[i], -.25, .25); z[1] = max(0, z[1]);
      const c2 = res(z, r2);
      if (c2 < c) { const small = c - c2 < 1e-9 * c + 1e-12; q.set(z); r.set(r2); c = c2; lam = max(lam * .3, 1e-7); if (small) break; } else { if (lam >= 1e4) break; lam = min(lam * 5, 1e4); }
    }
    Q.set(q, t * 4); points(q, 0, b, view, pt);
    let s = 0; for (let j = 0; j < 4; j++) s += hypot(pt[j * 4] - P[o + j * 4], pt[j * 4 + 1] - P[o + j * 4 + 1]); E[t] = s / 4;
  }
  return { q: Q, e: E };
}
