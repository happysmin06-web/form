/* 시험용: 3차원 사람과 카메라. 정답을 아는 스쿼트를 실제 촬영처럼 화면에 옮긴다(실제 사람이 아님).
   좌표(m): X 몸 앞쪽, Y 위, Z 카메라 쪽. 사람이 오른쪽을 보면 카메라 쪽은 오른팔(짝수 번호)이다 */
import { dice, clamp } from '../src/num.js';
const { sin, cos, sqrt, PI, max, min, abs, hypot, acos, asin, exp, floor, log } = Math, D = v => v * PI / 180, SH = .41, TH = .42, TO = .52, COLLAR = .655, STACK = .03, ease = x => (1 - cos(PI * clamp(x, 0, 1))) / 2, range = n => Array.from({ length: n }, (_, i) => i);
const bell = seed => { const r = dice(seed + 11); let spare = null; return () => { if (spare !== null) { const s = spare; spare = null; return s; } const u = sqrt(-2 * log(r() + 1e-12)), v = 2 * PI * r(); spare = u * sin(v); return u * cos(v); }; };

export function Cam({ dist = 4.1, yaw = 0, h = .6, f = 960, wh = [720, 1280], roll = 0, pitch = 0 } = {}) {
  const a = D(yaw), p = [dist * sin(a), h, dist * cos(a)], fw0 = [-sin(a), 0, -cos(a)], rt0 = [cos(a), 0, -sin(a)], c = cos(D(pitch)), n = sin(D(pitch)), fw = fw0.map((v, i) => c * v + n * [0, 1, 0][i]), up0 = [0, 1, 0].map((v, i) => c * v - n * fw0[i]), k = cos(D(roll)), m = sin(D(roll)), rt = rt0.map((v, i) => k * v + m * up0[i]), up = up0.map((v, i) => k * v - m * rt0[i]);
  return { p, wh, yaw, at(P) { const q = P.map((v, i) => v - p[i]), dot = b => q[0] * b[0] + q[1] * b[1] + q[2] * b[2], z = dot(fw); return [wh[0] / 2 + dot(rt) / z * f, wh[1] / 2 - dot(up) / z * f, z]; } };
}

/* 관절 각도(도) → 33개 점의 위치(m)와 바의 가운데 */
function body(al, th, be, { out = 20, st = .18, x = 0, z = 0, head = 0, gait = 0, hands = 0 } = {}) {
  const P = range(33).map(() => [NaN, NaN, NaN]), a = D(al), t = D(th), b = D(be), H = {}, add = (p, q, k = 1) => p.map((v, i) => v + q[i] * k);
  for (const s of [1, -1]) {
    const o = s === 1 ? 1 : 0, g = D(gait) * s, an = [sin(g) * .55, .08 + max(0, sin(g)) * .05, st * s], f = D(out) * s, kn = add(an, [sin(a) * cos(f), cos(a), sin(a) * sin(f)], SH), dz = kn[2] - .09 * s, L = sqrt(TH * TH - dz * dz);
    H[s] = add(kn, [-L * sin(t), L * cos(t), -dz]); P[27 + o] = an; P[25 + o] = kn; P[29 + o] = add(an, [-.05 * cos(f), -.06, -.05 * sin(f)]); P[31 + o] = add(an, [.17 * cos(f), -.07, .17 * sin(f)]);
  }
  const hm = add(H[1], H[-1]).map(v => v / 2), u = [sin(b), cos(b), 0];
  for (const s of [1, -1]) {
    const o = s === 1 ? 1 : 0, sh = add(add(hm, u, TO), [0, 0, .19 * s]), down = [.05, -.55, 0]; P[23 + o] = add(hm, [0, 0, .09 * s]); P[11 + o] = sh;
    P[13 + o] = add(add(sh, [-.02, -.22, .12 * s], 1 - hands), down, .5 * hands); P[15 + o] = add(add(sh, [-.06, 0, .18 * s], 1 - hands), down, hands); P[7 + o] = add(add(hm, u, TO + .2), [0, 0, .07 * s]); P[o ? 4 : 1] = add(P[7 + o], [.09, .03, -.04 * s]);
  }
  P[0] = add(add(P[7], P[8]).map(v => v / 2), [.13, 0, 0]); const bar = add(add(P[11], P[12]).map(v => v / 2), [-.05, .01, 0]), c = cos(D(head)), n = sin(D(head)), R = p => [c * p[0] + n * p[2] + x, p[1], -n * p[0] + c * p[2] + z];
  return { P: P.map(R), bar: R(bar), c, n };
}

/* 반복 하나: 맨 아래 허벅지 th · 상체 be · 정강이 al(도), 내려가기 down · 멈춤 pause · 올라오기 up(초),
   ex 상승 초반에 더 숙이는 각도, dip 올라오다 내려가는 정도, lk 끝에서 덜 편 각도 */
export const rep = k => ({ th: 98, be: 40, al: 30, down: 1.8, up: 1.1, pause: 0, ex: 0, dip: 0, lk: 0, ...k });
export class Scene {
  constructor(fps = 60) { this.fps = fps; this.F = []; this.marks = []; this.now = { q: 0, ex: 0, lk: 0, th: 98, be: 40, al: 30, x: 0, z: 0, head: 0, gait: 0, hands: 0, bar: 1 }; }
  add(n, k) { const at = u => ({ ...this.now, ...Object.fromEntries(Object.entries(k).map(([a, v]) => [a, typeof v === 'function' ? v(u) : v])) }); for (let i = 0; i < n; i++) this.F.push(at(i / max(1, n))); this.now = at(1); return this; }
  hold(t) { return this.add(floor(t * this.fps), {}); }
  squat(r, rest = .8) {
    const f = this.fps, base = { th: r.th, be: r.be, al: r.al }, i = this.F.length; this.add(floor(r.down * f), { q: ease, ex: 0, ...base }); const b0 = this.F.length; this.add(floor(r.pause * f), { q: 1, ...base }); const b1 = this.F.length;
    this.add(floor(r.up * f), { q: u => 1 - ease(u) + (r.dip ? r.dip * exp(-(((u - .5) / .06) ** 2)) : 0), ex: u => r.ex * exp(-(((u - .3) / .12) ** 2)), lk: r.lk, ...base }); this.marks.push([i, b0, b1, this.F.length]); Object.assign(this.now, { q: 0, ex: 0 }); this.hold(rest); this.now.lk = 0; return this;
  }
  walk(t, x, z, head) { const x0 = this.now.x, z0 = this.now.z; this.now.head = head; this.add(floor(t * this.fps), { x: u => x0 + (x - x0) * u, z: u => z0 + (z - z0) * u, gait: u => 26 * sin(2 * PI * u * t / 1.1) }); this.now.gait = 0; return this; }
}
const K = SH * cos(D(20)), bal = (a, t) => asin(clamp((.11 + TH * .98 * sin(D(t)) - K * sin(D(a))) / TO - .10, -1, 1)) * 180 / PI;      // 바가 발 가운데 위에 오도록 상체를 정한다
const pose = g => { const al = 3 + (g.al - 3) * g.q + g.lk * .5 * (1 - g.q), th = 4 + (g.th - 4) * g.q + g.lk * .5 * (1 - g.q); return [al, th, bal(al, th) + (g.be - bal(g.al, g.th)) * g.q + g.ex]; };

/* 화면에 옮긴다: { d: 잴 것, tr: 정답 } */
export function shoot(s, cam, { noise = 1.5, seed = 0, mirror = false, two = null, hide = null, bias = 0, out = 20, st = .18, swap = 0 } = {}) {
  const N = bell(seed), n = s.F.length, p = new Float64Array(n * 66), v = new Float64Array(n * 33).fill(.97), side = abs(cos(D(cam.yaw))), fixed = range(33).map(() => [N(), N(), N()].map(x => x * bias)), S = s.F.map(g => { const [al, th, be] = pose(g); return { ...body(al, th, be, { ...g, out, st }), be }; });
  two ??= abs(cam.yaw) > 25; const W = cam.wh[0], on = s.F.map(g => g.bar > .5), a = on.indexOf(true), b = on.lastIndexOf(true), bar = i => S[clamp(i, a, b)].bar, sides = [['near', COLLAR + STACK], ...(two ? [['far', -COLLAR]] : [])], d = { fps: s.fps, wh: cam.wh, stackCm: 3 };
  S.forEach(({ P }, i) => {
    P.forEach((q, j) => { const [x, y] = cam.at(q.map((c, k) => c + fixed[j][k])); p[(i * 33 + j) * 2] = x + N() * noise; p[(i * 33 + j) * 2 + 1] = y + N() * noise; }); for (const j of [13, 15, 25, 27, 29, 31]) v[i * 33 + j] = .85 - .6 * side; v[i * 33 + 11] = v[i * 33 + 23] = .95;
    const [hx, , z] = cam.at(P[23]), t = i / s.fps; if (z < .5 || abs(hx - W / 2) > W * .6 || (hide && t > hide[0] && t < hide[1])) { p.fill(NaN, i * 66, i * 66 + 66); v.fill(0, i * 33, i * 33 + 33); }
  });
  for (const [nm, z] of sides) {
    const path = d[nm + 'Path'] = new Float64Array(n * 2); for (let i = 0; i < n; i++) { const q = cam.at([bar(i)[0], bar(i)[1], bar(i)[2] + z]); path[i * 2] = q[0] + N() * .5; path[i * 2 + 1] = q[1] + N() * .5; }
    const i0 = s.marks[0] ? max(0, s.marks[0][0]) : 0, C = bar(i0), e = range(80).map(k => cam.at([C[0] + .225 * cos(k * PI / 40), C[1] + .225 * sin(k * PI / 40), C[2] + z])), X = e.map(q => q[0]), Y = e.map(q => q[1]), lo = [min(...X), min(...Y)], hi = [max(...X), max(...Y)]; d[nm] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2].map(x => x + N() * .5);
  }
  if (swap) { const r = dice(seed + 5); for (let i = 0; i < n; i += 8) if (r() < swap) for (let t = i; t < min(n, i + 8); t++) for (const j of [25, 27, 29, 31]) for (let c = 0; c < 2; c++) { const x = (t * 33 + j) * 2 + c;[p[x], p[x + 2]] = [p[x + 2], p[x]]; } }
  if (mirror) { for (let i = 0; i < n; i++) { for (const [j, k] of [[7, 8], [11, 12], [13, 14], [15, 16], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32], [1, 4]]) { for (let c = 0; c < 2; c++) { const x = (i * 33 + j) * 2 + c, y = (i * 33 + k) * 2 + c;[p[x], p[y]] = [p[y], p[x]]; } const x = i * 33 + j, y = i * 33 + k;[v[x], v[y]] = [v[y], v[x]]; } for (let j = 0; j < 33; j++) p[(i * 33 + j) * 2] = W - p[(i * 33 + j) * 2]; } for (const q of ['near', 'far']) if (d[q]) { d[q][0] = W - d[q][0]; for (let i = 0; i < n; i++) d[q + 'Path'][i * 2] = W - d[q + 'Path'][i * 2]; } }
  const T = s.marks.filter(([i, , , j]) => i >= 0 && j <= n).map(([i, b0, b1, j]) => {
    const q = S[b0].P, h = q[24], k = q[26], m = q[28], u = h.map((c, x) => c - k[x]), w = m.map((c, x) => c - k[x]), by = x => S[x].bar[1], tb = range(j - b1).map(x => S[b1 + x].be);
    return { depth: (k[1] - h[1]) * 100, torso: S[b0].be, knee: acos((u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / hypot(...u) / hypot(...w)) * 180 / PI, drift: max(0, ...range(j - i).map(x => (S[i + x].bar[0] - S[i].bar[0]) * 100)), hips: max(...tb) - S[b0].be, rom: (by(i) - by(b0)) * 100, up: (j - b1) / s.fps, down: (b0 - i) / s.fps };
  });
  return { d: { p, v, ...d }, T };
}

/* 배경의 세로선(기둥, 거울 틀, 문틀)이 화면에서 어떻게 보이는지 */
export function lines(cam, n = 8, seed = 0) {
  const r = dice(seed + 3), N = bell(seed + 1), o = [];
  for (let i = 0; i < n * 4 && o.length < n; i++) { const x = r() * 3.6 - 1.8, z = -1 - 2 * r(), q = [.3, 2.2].map(y => cam.at([x, y, z])); if (q.every(([a, b, c]) => c > .5 && a > 0 && b > 0 && a < cam.wh[0] && b < cam.wh[1])) o.push(q.flatMap(([a, b]) => [a + N() * .6, b + N() * .6])); }
  return o.length ? o : null;
}
export const plain = (rs, fps = 60, rest = .8) => { const s = new Scene(fps).hold(2); for (const r of rs) s.squat(rep(r), rest); return s.hold(1.2); };
/* 휴대폰을 켜고 걸어가서 바를 꺼내고, 스쿼트하고, 걸고, 원판을 줍고, 돌아오는 장면 전체 */
export function gym(rs, fps = 60) {
  const s = new Scene(fps); Object.assign(s.now, { x: .6, z: 3, bar: 0, hands: 1 }); s.hold(.8).walk(2.6, -.55, 0, 90); s.now.head = 0; s.hold(.5).walk(.7, 0, 0, 0); s.now.hands = 0; s.hold(.4).add(floor(.6 * fps), { q: u => .42 * ease(u), th: 98, be: 48, al: 34 }).add(floor(.7 * fps), { q: u => .42 * (1 - ease(u)) }); s.now.bar = 1;
  s.hold(.6).walk(1.2, -.35, 0, 0).hold(2); for (const r of rs) s.squat(rep(r)); s.hold(1).walk(1.1, 0, 0, 0).hold(.3).add(floor(.5 * fps), { q: u => .2 * ease(u) }).add(floor(.5 * fps), { q: u => .2 * (1 - ease(u)) }); Object.assign(s.now, { bar: 0, hands: 1 });
  s.hold(.4).walk(.8, -.5, 0, 0).add(floor(1.2 * fps), { q: ease, th: 85, be: 70, al: 28 }).hold(.6).add(floor(1.1 * fps), { q: u => 1 - ease(u) }).hold(.4).walk(2.8, .6, 3.2, -90); return s;
}
