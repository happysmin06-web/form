/* 바벨 원판 따라가기. 한 장면에서 원판의 테두리를 정해 주면 앞뒤 모든 장면에서 그 원판을 따라간다.
   앞 장면과의 차이로 따라가다가, 0.2초마다 이미 확인한 모습과 비교해 밀린 만큼 바로잡는다. 원판 주변만 잘라서 본다 */
import { clamp, fill, fin, median } from './num.js';
import { robust, move } from './cv.js';

const { hypot, max, min, abs, floor, round, PI, cos, sin } = Math, LV = 3, SIDE = 48;

/* 흑백 조각 g(w*h)에서 소수점 자리의 밝기 */
const bil = (g, w, h, x, y) => { x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001); const i = floor(x), j = floor(y), u = x - i, v = y - j, k = j * w + i; return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + w] * (1 - u) + g[k + w + 1] * u) * v; };
export function blur(g, w, h, s) {
  const r = Math.ceil(s * 3), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / 2 / s / s)), z = k.reduce((a, b) => a + b), t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let i = -r; i <= r; i++) a += g[y * w + clamp(x + i, 0, w - 1)] * k[i + r]; t[y * w + x] = a / z; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let i = -r; i <= r; i++) a += t[clamp(y + i, 0, h - 1) * w + x] * k[i + r]; o[y * w + x] = a / z; }
  return o;
}

/* 대강 정한 타원 e = [x, y, 가로, 세로]를 실제 테두리에 맞춘다. 테두리가 절반도 안 맞으면 처음 값을 그대로 쓴다. { e, good: 맞은 비율 } */
export function refine(gray, w, h, e0, rounds = 4) {
  const x0 = floor(max(0, e0[0] - e0[2] * 1.3 - 8)), y0 = floor(max(0, e0[1] - e0[3] * 1.3 - 8)), W = floor(min(w, e0[0] + e0[2] * 1.3 + 8)) - x0, H = floor(min(h, e0[1] + e0[3] * 1.3 + 8)) - y0;
  if (W < 20 || H < 20) return { e: [...e0], good: 0 };
  const c = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) c[y * W + x] = gray[(y + y0) * w + x + x0];
  const g = blur(c, W, H, 1.2), N = 180, M = 41, C = Array.from({ length: N }, (_, i) => [cos(i * 2 * PI / N), sin(i * 2 * PI / N)]), v = new Float64Array(M);
  let e = [e0[0] - x0, e0[1] - y0, e0[2], e0[3]], ok = [];
  for (let n = 0; n < rounds; n++) {
    const t = max(.03, .10 / (n + 1)), pts = [];
    for (let i = 0; i < N; i++) {
      const at = k => [e[0] + C[i][0] * e[2] * k, e[1] + C[i][1] * e[3] * k];
      for (let j = 0; j < M; j++) { const [x, y] = at(1 - t + 2 * t * j / (M - 1)); v[j] = bil(g, W, H, x, y); }
      let best = 0, p = null;
      for (let j = 0; j < M; j++) {
        const k = 1 - t + 2 * t * j / (M - 1), [x, y] = at(k);
        if (x + x0 <= 1 || x + x0 >= w - 2 || y + y0 <= 1 || y + y0 >= h - 2) continue;
        const d = abs((v[min(M - 1, j + 1)] - v[max(0, j - 1)]) / (j === 0 || j === M - 1 ? 1 : 2)) * Math.exp(-(((k - 1) / t) ** 2));      // 짐작한 자리에 가까운 테두리를 먼저
        if (d > best) { best = d; p = [x, y, C[i][0], C[i][1]]; }
      }
      if (best > 1.2) pts.push(p);
    }
    let use = pts, s = null;
    for (let r = 0; r < 8; r++) {
      if (use.length < 60) return { e: [...e0], good: use.length / N };
      let a = 0, b = 0, c2 = 0, d = 0, f = 0, q = 0, l = 0, z = 0, m = use.length;               // x = cx + cos·rx, y = cy + sin·ry
      for (const [x, y, u, t2] of use) { a += u; b += u * u; c2 += x; d += x * u; f += t2; q += t2 * t2; l += y; z += y * t2; }
      const D = m * b - a * a, F = m * q - f * f; if (abs(D) < 1e-6 || abs(F) < 1e-6) return { e: [...e0], good: 0 };
      s = [(c2 * b - d * a) / D, (l * q - z * f) / F, (m * d - a * c2) / D, (m * z - f * l) / F];
      const off = p => hypot(p[0] - s[0] - p[2] * s[2], p[1] - s[1] - p[3] * s[3]), lim = max(1.5, 2 * median(use.map(off))), next = pts.filter(p => off(p) < lim), same = next.length === use.length;
      use = next; if (same) break;
    }
    e = s; ok = use;
  }
  const o = [e[0] + x0, e[1] + y0, e[2], e[3]], good = ok.length / N;
  return good > .5 && max(...o.map((v, i) => abs(v - e0[i]))) < .12 * max(e0[2], e0[3]) ? { e: o, good } : { e: [...e0], good };
}

/* 타원 둘레 가운데 실제로 테두리가 보이는 비율(0~1) */
export function ring(g, w, h, [x, y, rx, ry]) {
  let seen = 0, hit = 0;
  for (let i = 0; i < 96; i++) {
    const c = cos(i * PI / 48), s = sin(i * PI / 48), v = [];
    for (let k = -4; k <= 4; k++) { const z = 1 + k / max(rx, ry), px = round(x + c * rx * z), py = round(y + s * ry * z); v.push(px >= 0 && px < w && py >= 0 && py < h ? g[py * w + px] : NaN); }
    if (!v.some(fin)) continue;
    seen++; let b = 0; for (let k = 3; k < 9; k++) if (abs(v[k] - v[k - 3]) > b) b = abs(v[k] - v[k - 3]); if (b > 22) hit++;
  }
  return seen > 48 ? hit / seen : 0;
}

/* 흑백 그림에서 near = [x, y] 근처의 원판을 스스로 찾는다. size = 상체 길이(px), flat = 가로 ÷ 세로. 가장 그럴듯한 [x, y, 가로, 세로]와 점수 */
export function find(gray, w, h, near, size, flat = 1) {
  const R = size * 1.35, k = max(1, size / 110), x0 = max(0, near[0] - R), y0 = max(0, near[1] - R), W = floor((min(w, near[0] + R) - x0) / k), H = floor((min(h, near[1] + R) - y0) / k);
  if (W < 40 || H < 40) return null;
  const c = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { s += gray[min(h - 1, floor(y0 + y * k + j)) * w + min(w - 1, floor(x0 + x * k + i))]; n++; } c[y * W + x] = s / n; }
  const g = blur(c, W, H, 1), dx = new Float32Array(W * H), dy = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, a = g[i + 1] - g[i - 1], b = g[i + W] - g[i - W], m = hypot(a, b) + 6; dx[i] = a / m; dy[i] = b / m; }      // 밝기 차이의 크기보다 방향이 둥글게 이어지는지를 본다
  const N = 48, C = Array.from({ length: N }, (_, i) => [cos(i * 2 * PI / N), sin(i * 2 * PI / N)]), top = [];
  const score = (x, y, r) => {
    let s = 0, n = 0;
    for (const [u, v] of C) { const px = round(x + u * r * flat), py = round(y + v * r); if (px < 1 || py < 1 || px >= W - 1 || py >= H - 1) continue; const i = py * W + px, nx = u, ny = v * flat, l = hypot(nx, ny); s += abs(dx[i] * nx + dy[i] * ny) / l; n++; }
    return n > N * .62 ? s / n * (n / N) ** .5 : 0;
  };
  const far = (x, y) => hypot(x * k + x0 - near[0], y * k + y0 - near[1]) / size, put = (s, x, y, r) => {
    const o = top.find(t => hypot(t[1] - x, t[2] - y) < 7 && abs(t[3] - r) < 7); if (o) { if (s > o[0]) o.splice(0, 4, s, x, y, r); } else top.push([s, x, y, r]);
    top.sort((a, b) => b[0] - a[0]); if (top.length > 10) top.length = 10;
  };
  for (let r = size * .30 / k; r <= size * .66 / k; r += 2.5) for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) { const d = far(x, y); if (d > .75) continue; const s = score(x, y, r) - d * .08; if (top.length < 10 || s > top[top.length - 1][0]) put(s, x, y, r); }
  for (const t of top) for (let q = 2; q >= .5; q /= 2) for (let go = true; go;) { go = false; for (const [i, j, l] of [[q, 0, 0], [-q, 0, 0], [0, q, 0], [0, -q, 0], [0, 0, q], [0, 0, -q]]) { const s = score(t[1] + i, t[2] + j, t[3] + l) - far(t[1] + i, t[2] + j) * .08; if (s > t[0]) { t.splice(0, 4, s, t[1] + i, t[2] + j, t[3] + l); go = true; } } }      // 성기게 훑고, 좋은 자리만 조금씩 옮겨 본다
  top.sort((a, b) => b[0] - a[0]);
  if (!top.length) return null;
  const [s, x, y, r] = top[0];
  return { e: [x * k + x0, y * k + y0, r * k * flat, r * k], score: s, all: top.map(t => [t[0], t[1] * k + x0, t[2] * k + y0, t[3] * k]) };
}

/* 한 방향으로 따라가는 사람. grab(x, y, w, h, 자리)가 지금 장면의 흑백 조각을 자리에 적어 준다 */
export class Tracker {
  /* e = 원판의 타원, wh = 화면 크기, fps = 1초에 보는 장면 수 */
  constructor(cv, wh, e, fps) {
    Object.assign(this, { cv, W: wh[0], H: wh[1], e, fps }); this.k = fps / 60; this.f = e[3] / e[2];      // f: 비스듬히 보여 납작해진 정도. 원판이 도는 것은 이만큼 펴 놓고 봐야 맞는다
    this.pad = floor(max(e[2], e[3]) * 1.35) + 24; this.S = 2 * this.pad; this.B = this.S + 2 * SIDE; const n = cv.deep(this.S, this.S, LV);
    this.big = [cv.alloc(this.B * this.B), cv.alloc(this.B * this.B)]; this.a = cv.alloc(n); this.b = cv.alloc(n); this.wp = cv.alloc(n); this.n = n; this.known = []; this.keyBuf = [];
  }
  /* 처음 장면: 여기서 본 모습이 기준이 된다. 되돌아갈 때는 같은 기준으로 다시 부른다 */
  start(i, grab) {
    this.c = [this.e[0], this.e[1]]; this.s = 1; this.r = [1, 0]; this.pts = null; this.since = i; this.i0 = i; this.chain = [[i, ...this.c]]; this.gone = null; this.bad = 0; this.good = 0; this.tried = 0; this.end = false; this.out = new Map(); this.last = i;
    this.read(grab); this.known = []; this.keep(); this.swap();
  }
  org(c = this.c) { return [floor(c[0]) - this.pad, floor(c[1]) - this.pad]; }
  /* 지금 장면에서 원판 주변을 넉넉히 읽는다 */
  read(grab) { const [x, y] = this.org(); this.at = [x - SIDE, y - SIDE]; grab(this.at[0], this.at[1], this.B, this.B, this.big[1]); }
  swap() { this.big.reverse(); this.was = this.at; }
  /* 움직임 M만큼 크기와 기울기를 고친다 */
  turn(M) { const c = (M[0] + M[4]) / 2, d = (M[3] / this.f - M[1] * this.f) / 2, [p, q] = this.r, a = p * c - q * d, b = q * c + p * d, l = this.s = clamp(this.s * hypot(c, d), .6, 1.6); this.r = [a * l / hypot(a, b), b * l / hypot(a, b)]; }
  cut(big, at, o, to) { this.cv.x.cut(big, this.B, this.B, o[0] - at[0], o[1] - at[1], to, this.S, this.S); this.cv.x.pyr(to, this.S, this.S, LV, to); }
  box(o) { return [max(0, -o[0] + 4), max(0, -o[1] + 4), min(this.S, this.W - o[0] - 4), min(this.S, this.H - o[1] - 4)]; }      // 화면 가장자리의 가짜 테두리는 쓰지 않는다
  corners(p, o, k, most) { return this.cv.corners(p, this.S, this.S, { cx: this.c[0] - o[0], cy: this.c[1] - o[1], rx: max(3, this.e[2] * this.s * k), ry: max(3, this.e[3] * this.s * k), box: this.box(o), most }); }
  /* 지금 모습을 확인한 모습으로 기억한다 */
  keep() {
    const o = this.org(), p = this.keyBuf[this.known.length] ??= this.cv.alloc(this.S * this.S);
    this.cv.x.cut(this.big[1], this.B, this.B, o[0] - this.at[0], o[1] - this.at[1], p, this.S, this.S);
    this.known.push({ p, c: [this.c[0] - o[0], this.c[1] - o[1]], y: [...this.c], s: this.s, r: [...this.r] });
  }
  /* 기억한 모습 K를 지금 크기 · 기울기로 돌려 놓고, c에 있다고 짐작한 원판과 맞춰 본다. 실제 가운데와 맞는 점의 수 */
  align(K, c, big, at, s = this.s, r = this.r) {
    const { cv, S, f } = this, o = this.org(c), u = [c[0] - o[0], c[1] - o[1]], a = (r[0] * K.r[0] + r[1] * K.r[1]) / (K.s * K.s), b = (r[1] * K.r[0] - r[0] * K.r[1]) / (K.s * K.s), z = a * a + b * b, ia = a / z, ib = -b / z;      // 지금 = (a, b)만큼 돌리고 키운 기억
    cv.x.warp(K.p, S, S, this.wp, S, S, ia, -ib / f, K.c[0] - ia * u[0] + ib / f * u[1], ib * f, ia, K.c[1] - ib * f * u[0] - ia * u[1]); cv.x.pyr(this.wp, S, S, LV, this.wp);
    this.cut(big, at, o, this.b);
    const pts = cv.corners(this.wp, S, S, { cx: u[0], cy: u[1], rx: this.e[2] * s * 1.04, ry: this.e[3] * s * 1.04, box: this.box(o), most: 140 });
    if (pts.length < 20) return null;
    const m = cv.follow(this.wp, this.b, S, S, LV, pts), q = m.length >= 12 && robust(m, 2, true);
    if (!q || q.in.length < 12 || q.in.length / m.length < .3) return null;      // 구멍 뚫린 원판은 뒤 배경이 비쳐서 함께 움직이지 않는 점이 많다
    const [x, y] = move(q.M, ...u);
    return { c: [x + o[0], y + o[1]], n: q.in.length, rate: q.in.length / m.length, M: q.M };
  }
  /* 가려졌다가 다시 보이는 원판 찾기. 바는 위아래로 움직이니 같은 세로줄 안에서만 본다 */
  seek(grab) {
    const { cv, e, S } = this, k = max(2, round(max(e[2], e[3]) / 26)), x0 = floor(max(0, this.c[0] - 1.6 * e[2] - 20)), x1 = floor(min(this.W, this.c[0] + 1.6 * e[2] + 20)), w = x1 - x0, sw = floor(w / k), sh = floor(this.H / k), tw = max(8, round(2 * e[2] * this.s / k)), th = max(8, round(2 * e[3] * this.s / k));
    if (sw <= tw || sh <= th) return null;
    const spot = cv.temp(() => {
      const a = cv.alloc(w * this.H), b = cv.alloc(sw * sh), t = cv.alloc(tw * th), q = cv.alloc((sw - tw + 1) * (sh - th + 1) * 4), K = this.known[this.known.length - 1], c = [];
      grab(x0, 0, w, this.H, a); cv.x.shrink(a, w, this.H, b, sw, sh);
      for (const K of this.known.slice(0, 1).concat(this.known.length > 1 ? this.known.slice(-1) : [])) {
        const ex = floor(K.c[0] - e[2] * K.s), ey = floor(K.c[1] - e[3] * K.s), cw = round(2 * e[2] * K.s), ch = round(2 * e[3] * K.s), z = cv.alloc(cw * ch);
        cv.x.cut(K.p, S, S, ex, ey, z, cw, ch); cv.x.shrink(z, cw, ch, t, tw, th); cv.x.match(b, sw, sh, t, tw, th, q);
        const v = cv.f32(q, (sw - tw + 1) * (sh - th + 1)); let m = 0; for (let i = 0; i < v.length; i++) if (v[i] > v[m]) m = i;
        c.push([v[m], (m % (sw - tw + 1) + tw / 2) * k + x0, (floor(m / (sw - tw + 1)) + th / 2) * k]);
      }
      return c.sort((a, b) => b[0] - a[0])[0];
    });
    if (!spot || spot[0] < .55) return null;
    const c0 = this.c; this.c = [spot[1], spot[2]]; this.read(grab);
    let best = null;
    for (const K of this.known) { const a = this.align(K, this.c, this.big[1], this.at); if (a && a.n >= 14 && a.rate >= .35 && hypot(a.c[0] - this.c[0], a.c[1] - this.c[1]) < .4 * e[3] && (!best || a.n > best.n)) best = a; }
    if (!best) { this.c = c0; return null; }
    this.turn(best.M); return best.c;
  }
  put() { for (const [j, x, y] of this.chain) this.out.set(j, [x, y]); }
  /* 다음 장면 i. last = 마지막 장면인지 */
  step(i, grab, last = false) {
    if (this.end) return;
    const { cv, e, S } = this, dir = i > this.i0 ? 1 : -1, every = max(3, round(this.fps / 5));
    if (this.gone !== null) {                                        // 놓친 뒤에는 0.1초마다 다시 찾아 본다(5초까지)
      const g = abs(i - this.gone);
      if (g > 5 * this.fps) { this.end = true; return; }
      if (g % max(1, round(this.fps / 10))) return;
      const hit = this.seek(grab);
      if (!hit) return;
      this.c = hit; this.read(grab); this.pts = null; this.since = i; this.chain = [[i, ...hit]]; this.gone = null; this.bad = 0; this.swap(); return;
    }
    this.read(grab);
    const o = this.org(); this.cut(this.big[0], this.was, o, this.a); this.cut(this.big[1], this.at, o, this.b);
    if (!this.pts || this.pts.length < 80) { const q = this.corners(this.a, o, .94, 120); for (let j = 0; j < q.length; j += 2) { q[j] += o[0]; q[j + 1] += o[1]; } this.pts = q; }
    let M = null;
    if (this.pts.length >= 16) {
      const m = cv.follow(this.a, this.b, S, S, LV, this.pts.map((v, j) => v - o[j & 1]));
      if (m.length >= 8) { const f = this.f, q = robust(m.map(([x, y, u, v]) => [x * f, y, u * f, v]), 1.2); if (q && q.in.length >= 8) { M = [q.M[0], q.M[1] / f, q.M[2] / f, q.M[3] * f, q.M[4], q.M[5]]; this.pts = Float32Array.from(q.in.flatMap(j => [m[j][2] + o[0], m[j][3] + o[1]])); } }
    }
    const to = M && (([x, y]) => [x + o[0], y + o[1]])(move(M, this.c[0] - o[0], this.c[1] - o[1]));
    if (!M || hypot(to[0] - this.c[0], to[1] - this.c[1]) > .3 * e[3] / min(1, this.k * 1.2) || to[0] < -.6 * e[2] || to[0] > this.W + .6 * e[2] || to[1] < -.6 * e[3] || to[1] > this.H + .6 * e[3]) {
      this.chain = this.chain.filter(([j]) => (j - this.since) * dir <= 0 || (this.since === this.i0 && !this.good) || abs(j - i) > 12 * this.k); this.put();      // 가려지기 직전은 밀렸을 수 있어 버린다
      this.gone = i; this.pts = null; return;
    }
    this.c = to; this.turn(M);
    this.chain.push([i, ...to]);
    if (abs(i - this.since) >= every || last) {
      this.tried++;
      let fix = null;
      const near = [...this.known].sort((a, b) => hypot(a.y[0] - to[0], a.y[1] - to[1]) - hypot(b.y[0] - to[0], b.y[1] - to[1])).slice(0, 3);      // 비슷한 높이에서 본 모습부터
      for (const K of near) {
        const a = this.align(K, this.c, this.big[1], this.at); if (!a) continue;
        const f = [a.c[0] - this.c[0], a.c[1] - this.c[1]], d = hypot(...f) / e[3], sure = a.n * a.rate;
        if (d < (a.rate > .6 ? .15 : .06) && (!fix || sure > fix.sure)) fix = { f, sure, M: a.M };      // 조금만 맞았는데 많이 옮기라고 하면 믿지 않는다
        if (fix && fix.sure > 25) break;
      }
      if (!fix) {                                                    // 모습이 다르다: 원판이 아니라 앞을 지나가는 사람을 따라가고 있을 수 있다
        if (++this.bad >= 2 && this.good) { this.chain = this.chain.filter(([j]) => (j - this.since) * dir <= 0); this.put(); if (this.chain.length) this.c = this.chain[this.chain.length - 1].slice(1); this.gone = i; this.pts = null; this.bad = 0; return; }
      } else {
        const L = max(1, abs(i - this.since)); this.bad = 0;
        this.chain = this.chain.map(([j, x, y]) => (j - this.since) * dir > 0 ? [j, x + fix.f[0] * abs(j - this.since) / L, y + fix.f[1] * abs(j - this.since) / L] : [j, x, y]);
        this.c = [this.c[0] + fix.f[0], this.c[1] + fix.f[1]]; this.turn(fix.M); this.since = i; this.pts = null; this.good++;
        if (min(...this.known.map(K => hypot(K.y[0] - this.c[0], K.y[1] - this.c[1]))) > .25 * e[3] && this.known.length < 12) this.keep();
      }
    }
    this.swap();
  }
  /* 지금까지의 길: 장면 번호 → [x, y] */
  finish() { if (this.gone === null) this.put(); return this.out; }
}
