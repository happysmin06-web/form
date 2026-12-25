/* 관절 위치를 실제 자세로 바꾸고, 반복을 나누고, 숫자를 재고, 내 기준과 비교한다. 지금은 스쿼트만 다룬다.
   길이는 cm, 각도는 °, 시간은 초, 속도는 m/s. 재지 못한 값은 NaN으로 두고 절대 지어내지 않는다.
   p[T*66] 관절 33개의 화면 위치, v[T*33] 보이는 정도 */
import { RAD, DEG, fin, clamp, fill, pct, median, mean, std, maxOf, minOf, argMin, argMax, patch, rank, pctFilter, smooth, slope } from './num.js';
import { COLLAR, calibrate, solve, skeleton } from './fit.js';

const { hypot, abs, max, min, floor, round, sqrt } = Math;

/* 예상 오차. 이보다 작은 차이는 지적하지 않는다. 각도는 연구(rs-11822923)의 값, 나머지는 관절을 2cm쯤 잘못 짚는다고 보고
   흉내 내 구한 임시값이다. 내 영상 두 세트를 비교한 뒤 바꾼다 */
export const ERR = { depth: 4, redip: 2, lock: 10.8, torso: 5.1, hips: 5.1, drift: 3, knee: 10.8, down: .2 };
export const SELF = { depth: 2.5 };                           // 같은 사람 · 같은 자리에서 찍은 것끼리 비교할 때의 오차는 더 작다
const TILTED = ['torso', 'hips', 'drift', 'knee', 'lock'];    // 비스듬히 찍을수록 오차가 커지는 항목

/* 열쇠, 이름, 단위, 소수 자릿수, 종류(common 누구나 같은 기준 · mine 내 평소와 비교) */
export const ITEMS = [['depth', '깊이', 'cm', 0, 'common'], ['redip', '올라오다 다시 내려감', 'cm', 0, 'common'], ['lock', '끝에서 무릎 펴기', '°', 0, 'common'], ['hips', '엉덩이 먼저 올라감', '°', 0, 'mine'],
  ['torso', '맨 아래 상체 각도', '°', 0, 'mine'], ['drift', '바가 앞으로 쏠림', 'cm', 0, 'mine'], ['knee', '맨 아래 무릎 각도', '°', 0, 'mine'], ['down', '내려가는 시간', '초', 1, 'mine']];

/* 촬영 각도까지 생각한 예상 오차 */
export const err = (k, yaw = 0) => ERR[k] * (TILTED.includes(k) ? 1 / max(.4, Math.cos(yaw * RAD)) : 1);

/* 카메라 쪽 어깨 번호(11/12)와 보는 방향(+1 오른쪽 / -1 왼쪽). 몸이 오른쪽을 보면 카메라 쪽은 늘 오른팔이다 */
export function facing(p, v) {
  const T = v.length / 33, x = (t, j) => p[(t * 33 + j) * 2], y = (t, j) => p[(t * 33 + j) * 2 + 1], leg = [], foot = [], head = [], R = [14, 26, 28, 30, 32], L = [13, 25, 27, 29, 31];
  let r = 0, l = 0, nr = 0, nl = 0;
  for (let t = 0; t < T; t++) {
    leg.push(hypot(x(t, 23) - x(t, 27), y(t, 23) - y(t, 27))); foot.push((x(t, 31) + x(t, 32) - x(t, 29) - x(t, 30)) / 2); head.push(x(t, 0) - (x(t, 7) + x(t, 8)) / 2);
    for (const j of R) if (fin(v[t * 33 + j])) { r += v[t * 33 + j]; nr++; }
    for (const j of L) if (fin(v[t * 33 + j])) { l += v[t * 33 + j]; nl++; }
  }
  const size = median(leg) + 1e-6, s = clamp((r / nr - l / nl) / .3, -1, 1) + clamp(median(foot) / size / .1, -1, 1) * 1.2 + clamp(median(head) / size / .08, -1, 1) * .6;
  return s >= 0 ? [12, 1] : [11, -1];
}

/* 어깨 · 골반 · 무릎 · 발목마다 (카메라 쪽, 먼 쪽): 위치 P[T*16], 보이는 정도 V[T*8] */
export function pairs(p, v, near) {
  const T = v.length / 33, o = near === 11 ? 1 : -1, P = new Float64Array(T * 16), V = new Float64Array(T * 8);
  for (let t = 0; t < T; t++) for (let k = 0; k < 4; k++) {
    const i = near + [0, 12, 14, 16][k];
    for (let s = 0; s < 2; s++) { const j = t * 33 + i + s * o, a = t * 8 + k * 2 + s; P[a * 2] = p[j * 2]; P[a * 2 + 1] = p[j * 2 + 1]; V[a] = v[j]; }
  }
  return [P, V];
}

/* 어깨와 골반이 벌어져 보이는 정도로 촬영 각도를 짐작한다(+ 앞쪽, - 뒤쪽) */
export function guessYaw(P, face, a = 0, b = P.length / 16 - 1) {
  const u = [], w = [];
  for (let t = a; t <= b; t++) {
    const o = t * 16, size = hypot((P[o] + P[o + 2] - P[o + 4] - P[o + 6]) / 2, (P[o + 1] + P[o + 3] - P[o + 5] - P[o + 7]) / 2);
    u.push(face * (P[o + 2] - P[o]) / size * (.48 / .34)); w.push(face * (P[o + 6] - P[o + 4]) / size * (.48 / .19));
  }
  return Math.asin(clamp(median(u) * .7 + median(w) * .3, -.9995, .9995)) * DEG;
}

/* 골반이 다리 길이에 비해 얼마나 내려갔는지로 반복을 찾는다. 걸어 다니기, 바 꺼내기, 물건 줍기는 반복으로 세지 않는다.
   bar = 바 높이의 화면 y (없으면 null). [시작, 맨 아래, 끝, 앞이 잘림, 뒤가 잘림]의 목록 */
export function findReps(p, P, fps, bar = null) {
  const T = P.length / 16, hy = fill(T), leg0 = fill(T), ay = fill(T);
  let n = 0;
  for (let t = 0; t < T; t++) {
    const o = t * 16;
    hy[t] = (P[o + 5] + P[o + 7]) / 2; ay[t] = P[o + 13] - hy[t];
    leg0[t] = hypot(P[o + 4] - P[o + 8], P[o + 5] - P[o + 9]) + hypot(P[o + 8] - P[o + 12], P[o + 9] - P[o + 13]);
    if (fin(leg0[t])) n++;
  }
  if (n < fps || !ay.some(fin)) return [];
  const size = floor(fps * 8) | 1, stand = pctFilter(patch(leg0), 85, size), r = patch(ay).map((x, t) => x / stand[t]), top = pctFilter(r, 92, size), gap = max(1, floor(fps * .15)), seg = [];
  for (let t = 0, a = -1; t <= T; t++) {
    const low = t < T && r[t] < top[t] - .12;
    if (low && a < 0) a = t;
    if (!low && a >= 0) { const e = seg[seg.length - 1]; if (e && a - e[1] < gap) e[1] = t; else seg.push([a, t]); a = -1; }
  }
  let out = [];
  for (const [a, b] of seg) {
    const cut0 = a <= 1, cut1 = b >= T - 2;
    if (!(.35 * fps < b - a && b - a < 25 * fps)) continue;
    let m = a, i = a, j = b - 1;
    for (let t = a; t < b; t++) if (r[t] < r[m]) m = t;
    while (i > 0 && r[i] < top[a] - .02 && r[i - 1] > r[i] - 1e-4 && a - i < 3 * fps) i--;
    while (j < T - 1 && r[j] < top[b - 1] - .02 && r[j + 1] > r[j] - 1e-4 && j - b < 3 * fps) j++;
    const x = [], y = [];                                            // 발이 제자리에 있어야 스쿼트다
    for (let t = i; t <= j; t++) if (fin(P[t * 16 + 12])) { x.push(P[t * 16 + 12]); y.push(P[t * 16 + 13]); }
    if (x.length < 5 || hypot(pct(x, 95) - pct(x, 5), pct(y, 95) - pct(y, 5)) > .16 * stand[m]) continue;
    const S = t => [(P[t * 16] + P[t * 16 + 2]) / 2, (P[t * 16 + 1] + P[t * 16 + 3]) / 2], s = S(m), o = m * 16;      // 손이나 바가 어깨와 함께 있어야 스쿼트다(물건을 줍는 동작 거르기)
    if (bar && fin(bar[i]) && fin(bar[m])) { if (bar[m] - bar[i] < .45 * (s[1] - S(i)[1])) continue; }
    else if (minOf([15, 16].map(w => hypot(p[(m * 33 + w) * 2] - s[0], p[(m * 33 + w) * 2 + 1] - s[1]))) > hypot(s[0] - (P[o + 4] + P[o + 6]) / 2, s[1] - (P[o + 5] + P[o + 7]) / 2)) continue;
    out.push([i, m, j, cut0, cut1, top[a] - r[m]]);
  }
  if (out.length > 1) { const d = median(out.map(q => q[5]).sort((a, b) => a - b).slice(out.length >> 1)); out = out.filter(q => q[5] > .45 * d); }      // 바를 꺼내고 거는 얕은 움직임은 뺀다
  return out;
}

/* near/far: 원판의 (x, y, 가로 반지름, 세로 반지름), nearPath/farPath[T*2]: 따라간 위치.
   plateCm 잰 지름(모르면 null), stackCm 안쪽 턱부터 바깥 면까지의 두께, heightCm 키(원판이 없을 때만), lines 배경의 세로선 */
export function measure({ p, v, fps, wh, near = null, far = null, nearPath = null, farPath = null, plateCm = null, stackCm = 3, heightCm = null, yaw = null, cropped = false, lines = null, nearAt = null }) {
  const T = v.length / 33, out = { ok: false, why: null, fps, wh, frames: T, reps: [], dropped: 0 };
  let n = 0;
  for (let t = 0; t < T; t++) if (fin(p[t * 66])) n++;
  out.found = n / T;
  const stop = (why, more) => Object.assign(out, { why }, more);
  if (!(out.found >= .3)) return stop('몸을 찾은 장면이 너무 적어요');
  const raw = Float64Array.from(p), path = nearPath && smooth(nearPath, 2, fps), path2 = farPath && smooth(farPath, 2, fps), leg = heightCm == null ? null : .485 * heightCm / 100, w9 = max(3, floor(fps / 6)) | 1;
  /* 지름을 직접 쟀으면 그대로 믿는다. 모르면 45cm로 보되, 두 원판이 다 보일 때는 바의 길이로 다시 구한다 */
  const [plate, plateSd] = plateCm == null ? [.45, far ? .06 : .002] : [plateCm / 100, .004];
  let side, face, P, V, R, a, b, view, bone, q, off, guess, x;
  for (const again of [false, true]) {
    x = smooth(raw, 66, fps);
    const u = new Float64Array(T * 33), c = new Float64Array(T);
    for (let j = 0; j < 33; j++) { for (let t = 0; t < T; t++) c[t] = fin(x[(t * 33 + j) * 2]) ? v[t * 33 + j] : 0; const d = rank(c, w9, w9 >> 1); for (let t = 0; t < T; t++) u[t * 33 + j] = d[t]; }
    [side, face] = facing(x, u); [P, V] = pairs(x, u, side);
    let by = null;
    if (path) { by = new Float64Array(T); for (let t = 0; t < T; t++) by[t] = path[t * 2 + 1]; }
    R = findReps(x, P, fps, by);
    if (!R.length) return stop('스쿼트 반복을 찾지 못했어요', { side, face });
    a = max(0, R[0][0] - floor(.7 * fps)); b = min(T - 1, R[R.length - 1][2] + floor(.4 * fps));
    let ok = 0, all = 0;
    for (let t = a; t <= b; t++) { const fx = P[t * 16 + 12], fy = P[t * 16 + 13]; if (fin(fx)) { all++; if (fx >= 0 && fx <= wh[0] && fy >= 0 && fy <= wh[1]) ok++; } }
    if (!all || ok / all < .8) return stop('발이 화면 밖에 있어요. 머리부터 발끝까지 나오게 찍어야 해요', { side, face });
    guess = guessYaw(P, face, a, b);
    const y0 = yaw == null ? guess : yaw;
    if (abs(y0) > 72) return stop('정면이나 바로 뒤에서 찍은 영상이라 깊이와 상체 각도를 잴 수 없어요', { side, face, yaw: y0 });
    /* 카메라와 뼈 길이: 서 있을 때와 맨 아래를 고루 섞은 장면으로 구한다 */
    const set = new Set();
    for (let i = 0; i < 9; i++) set.add(floor(a + (b - a) * i / 8));
    for (const s of R.length < 3 ? R : [R[0], R[R.length - 1]]) [s[0], (s[0] + s[1]) >> 1, s[1], (s[1] + s[2]) >> 1, s[2]].forEach(i => set.add(i));
    const k = [...set].sort((i, j) => i - j).filter(t => { for (let i = 0; i < 16; i++) if (!fin(P[t * 16 + i])) return false; return true; });
    if (k.length < 8) return stop('관절이 가려진 장면이 많아요', { side, face });
    const drop = new Float64Array(T), take = (s, w) => { const o = new Float64Array(k.length * w); k.forEach((t, i) => o.set(s.subarray(t * w, t * w + w), i * w)); return o; };
    for (let t = 0; t < T; t++) drop[t] = P[t * 16 + 13] - (P[t * 16 + 5] + P[t * 16 + 7]) / 2;
    const up = .97 * pct(drop.subarray(a, b + 1), 97);
    const got = calibrate({ P: take(P, 16), V: take(V, 8), K: k.length, wh, face, nearPath: path && near ? take(path, 2) : null, farPath: path2 && take(path2, 2), rest: k.map(t => drop[t] > up), near, far, stack: stackCm / 100, plate, plateSd, nearAt,
      yaw0: clamp(y0, -72, 72), yawSd: yaw == null ? 15 : 9, lines, leg, cropped });
    if (!got) return stop('카메라 위치를 구하지 못했어요. 원판 표시를 다시 확인해 주세요', { side, face });
    ({ view, bone } = got);
    const s = solve(P, V, T, view, bone), cm = view.far / view.f * 100, bad = new Uint8Array(T);
    q = s.q; off = s.e.map(e => e * cm);                             // 모형과 관절의 차이(cm)
    const lim = max(4, 3.5 * median(off.subarray(a, b + 1)));
    n = 0;
    for (let t = 0; t < T; t++) if (off[t] > lim) { bad[t] = 1; if (t >= a && t <= b) n++; }
    if (again || !n) break;
    const g = max(1, floor(fps / 15));                               // 뼈 길이와 맞지 않는 장면은 다른 사람이거나 잘못 짚은 것이다. 빼고 다시 맞춘다
    for (let t = 0; t < T; t++) if (bad[t]) raw.fill(NaN, max(0, t - g) * 66, min(T, t + g + 1) * 66);
    out.dropped = n / (b - a + 1);
  }
  const c = () => fill(T), hx = c(), hy = c(), kx = c(), ky = c(), sx = c(), sy = c(), kz = c(), knee = c(), torso = c(), bx = c(), by = c(), vis = c();
  for (let t = 0; t < T; t++) {
    let m = Infinity; for (let j = 0; j < 4; j++) m = min(m, V[t * 8 + j * 2]); vis[t] = m;
    if (!fin(q[t * 4])) continue;
    const s = skeleton(q, t * 4, bone), u = s.hip.map((e, i) => e - s.knee[i]), w = s.ankle.map((e, i) => e - s.knee[i]);
    [hx[t], hy[t]] = s.hip; [kx[t], ky[t], kz[t]] = s.knee; [sx[t], sy[t]] = s.sh; torso[t] = q[t * 4 + 2] * DEG;
    knee[t] = Math.acos(clamp((u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / hypot(...u) / hypot(...w), -1, 1)) * DEG;
  }
  const scaled = !!near || heightCm != null;
  let barBy = '어깨';
  if (path) {
    const st = stackCm / 100, z = COLLAR + st;
    let m = 0; if (path2) for (let i = a * 2; i < (b + 1) * 2; i++) if (fin(path2[i])) m++;
    const two = path2 && m / (b - a + 1) / 2 > .9;                   // 바가 비틀릴 수 있으니 두 원판의 가운데를 바의 위치로
    barBy = two ? '두 원판' : '원판';
    for (let t = 0; t < T; t++) {
      let [X, Y] = view.lift(path[t * 2], path[t * 2 + 1], z); X -= view.nearOff[0]; Y -= view.nearOff[1];
      if (two) { const o = view.lift(path2[t * 2], path2[t * 2 + 1], -COLLAR), s = 2 * COLLAR + st; X = (X * COLLAR + (o[0] - view.farOff[0]) * z) / s; Y = (Y * COLLAR + (o[1] - view.farOff[1]) * z) / s; }
      bx[t] = X; by[t] = Y;
    }
  } else { bx.set(sx); by.set(sy); }
  const foot = [];
  for (let t = a; t <= b; t++) { const h = (t * 33 + side + 18) * 2, f = (t * 33 + side + 20) * 2; foot.push(view.lift((x[h] + x[f]) / 2, (x[h + 1] + x[f + 1]) / 2, bone.w_ankle + .03)[0]); }
  Object.assign(out, { ok: true, side, face, yaw: view.yaw, guess, view, bone, q, knee, torso, hx, hy, kx, ky, kz, sx, sy, bx, by, barBy, vy: slope(by).map(e => e * fps), mid: median(foot), p: x, scaled, off: median(off.subarray(a, b + 1)),
    scale: near ? '원판' : heightCm != null ? '키(어림)' : '보통 체격(어림)' });
  const got = R.map((r, i) => rep(out, r, vis, off, R, i));
  out.late = got.includes('late');                                   // 영상이 반복 중간에 시작해서 세지 않은 반복이 있다
  out.reps = got.filter(r => r && r !== 'late');
  out.reps.forEach((r, i) => r.n = i + 1);
  out.height = (bone.shank + bone.thigh + bone.torso) / .77 * 100;   // 발목에서 어깨까지로 거꾸로 어림한 키. 원판 크기를 잘못 넣으면 여기서 드러난다
  const ref = median(out.reps.map(r => r.stand).filter(fin).slice(0, 3));
  for (const r of out.reps) { r.lock = fin(r.topKnee) && fin(ref) ? max(0, ref - r.topKnee) : NaN; if (!fin(r.lock)) r.no.lock ??= r.cut0 || r.cut1 ? 'cut' : 'hidden'; }
  if (!scaled) for (const r of out.reps) for (const k of ['depth', 'drift', 'redip', 'v', 'vmax', 'rom', 'stickV', 'stickH']) { r[k] = NaN; r.no[k] = 'scale'; }      // 크기를 모르면 cm와 m/s는 내지 않는다
  if (!out.reps.length) Object.assign(out, { ok: false, why: '무릎을 120°보다 깊이 굽힌 반복을 찾지 못했어요' });
  return out;
}

/* lag(장)마다 같은 장면이 되풀이되는 영상이면 같은 반복을 한 번만 센다. 더 온전히 보이는 쪽을 남긴다 */
export function dropRepeats(a, lag) {
  if (!lag || !a.reps.length) return 0;
  const full = r => (r.cut0 ? 0 : 1) + (r.cut1 ? 0 : 1), keep = [];
  for (const r of [...a.reps].sort((x, y) => full(y) - full(x))) if (keep.every(k => { const d = abs(r.p - k.p); return abs(d - lag * max(1, round(d / lag))) > .2 * a.fps; })) keep.push(r);
  const n = a.reps.length - keep.length;
  a.reps = keep.sort((x, y) => x.p - y.p); a.reps.forEach((r, i) => r.n = i + 1);
  return n;
}

/* 반복 하나의 시각과 숫자 */
function rep(a, [i, , j, cut0, cut1], vis, off, raw, n) {
  const { fps, hy, ky, knee, torso } = a, T = hy.length, cut = (c, x, y) => c.subarray(max(0, x), min(T, y + 1)), rate = (c, x, y) => { let k = 0; const s = cut(c, x, y); for (const e of s) if (fin(e)) k++; return k / s.length; };
  let Y = a.by, vy = a.vy;
  if (!(rate(Y, i, j) > .85)) { Y = hy; if (!(rate(Y, i, j) > .6)) return null; vy = slope(Y).map(e => e * fps); }      // 원판을 놓친 반복은 골반으로 시각을 잰다
  if (!Y.every(fin)) { Y = patch(Y); vy = slope(Y).map(e => e * fps); }                                           // 잠깐 가려진 곳은 이어서 시각만 재고, 그때의 값은 아래에서 비운다
  const see = (x, y, c) => rate(c, x, y) > .85, lo = n ? raw[n - 1][1] : 0, hi = n + 1 < raw.length ? raw[n + 1][1] : T - 1, m = i + argMin(cut(Y, i, j));
  if (cut0 && m <= 1 && mean(cut(vy, 0, 3)) > .1) return 'late';                                                  // 이미 올라오는 중에 시작한 영상: 맨 아래를 보지 못했다
  const s0 = max(lo, i - floor(1.5 * fps)), s1 = min(hi, j + floor(1.5 * fps)), top0 = maxOf(cut(Y, s0, m)), top1 = maxOf(cut(Y, m, s1)), d0 = top0 - Y[m], d1 = top1 - Y[m], full = max(d0, d1);
  if (full < .06 || minOf(cut(knee, i, j)) > 120) return null;       // 무릎을 거의 굽히지 않은 움직임(푸시프레스의 반동 같은 것)은 스쿼트가 아니다
  const slow = .05, down = !cut0 && d0 > .6 * full, up = !cut1 && d1 > .6 * full;
  if (down) { i = s0 + argMin(cut(vy, s0, m)); while (i > s0 && !(vy[i] > -slow && Y[i] > top0 - .12 * d0)) i--; }                  // 가장 빨리 내려간 곳에서 거꾸로, 거의 다 선 높이에서 멈춰 있는 곳까지
  if (up) { j = m; while (!(Y[j] > top1 - .12 * d1)) j++; while (j < s1 && vy[j] > slow) j++; }
  /* 맨 아래에 닿은 때(pb)와 떠난 때(pe). 사이가 멈춘 시간이다 */
  const tol = max(.008, .02 * full);
  let pb = m, pe = m;
  while (pb > i && Y[pb - 1] < Y[m] + tol) pb--;
  if (up) { let half = m; while (half < j && !(Y[half] > Y[m] + .5 * d1)) half++; for (let t = m; t <= half; t++) if (Y[t] < Y[m] + tol) pe = t; }
  let h = -1;
  for (let t = i; t <= j; t++) { const e = hy[t] - ky[t]; if (fin(e) && (h < 0 || e < hy[h] - ky[h])) h = t; }
  if (h < 0) return null;
  let hb = h;                                                        // 엉덩이가 바닥에 닿은 때. 엉덩이만 먼저 뜨면 바는 더 늦게 멈추므로, 내려가는 시간은 둘 중 이른 쪽까지로 잰다
  while (hb > i && hy[hb - 1] < hy[h] + tol) hb--;
  const val = f => { let s = 0, k = 0; for (let t = max(i, h - 2); t <= min(T - 1, h + 2); t++) { const e = f(t); if (fin(e)) { s += e; k++; } } return k ? s / k : NaN; };
  let low40 = pe;
  if (up) { low40 = pe; while (low40 < j && !(Y[low40] > Y[m] + .4 * d1)) low40++; if (!(Y[low40] > Y[m] + .4 * d1)) low40 = pe; }
  let good = 0; for (let t = i; t <= j; t++) if (vis[t] > .5) good++; good /= j - i + 1;
  const after = j + floor(.35 * fps), r = { i, pb, p: h, pe, j, q: low40, stick: null, cut0: !down, cut1: !up, seen: good, off: mean(cut(off, i, j)), depth: val(t => (ky[t] - hy[t]) * 100), torso: val(t => torso[t]), knee: val(t => knee[t]),
    down: down ? (min(pb, hb) - i) / fps : NaN, hold: down && up ? (pe - pb) / fps : NaN, up: up ? (j - pe) / fps : NaN, rom: full * 100, hips: NaN, redip: NaN, v: NaN, vmax: NaN, drift: NaN, stickV: NaN, stickH: NaN,
    stand: down ? median(cut(knee, i - floor(.4 * fps), i)) : NaN, topKnee: up && see(j - 1, after, knee) ? maxOf(cut(knee, j - 1, after)) : NaN, no: {} };
  if (up) {
    const g = min(h, pe);                                            // 엉덩이만 먼저 뜨면 바는 아직 바닥에 있다. 그래서 바가 아니라 엉덩이가 가장 낮은 때부터 잰다
    r.hips = max(0, maxOf(cut(torso, g, low40)) - mean(cut(torso, g - 2, g + 2)));
    let hiY = -Infinity, dip = 0; for (let t = pe; t <= j; t++) { hiY = max(hiY, Y[t]); dip = max(dip, hiY - Y[t]); } r.redip = dip * 100;
    if (!see(g, low40, torso)) { r.hips = NaN; r.no.hips = 'hidden'; }
    r.v = (Y[j] - Y[pe]) / max(1e-6, (j - pe) / fps); r.vmax = maxOf(cut(vy, pe, j));
    let z = -1, k = 0;                                               // 가장 느려진 곳: 앞뒤보다 뚜렷하게 느릴 때만
    for (let t = pe; t <= j; t++) if (Y[t] > Y[m] + .12 * d1 && Y[t] < Y[m] + .85 * d1) { k++; if (z < 0 || vy[t] < vy[z]) z = t; }
    if (k > 3 && vy[z] < .6 * min(maxOf(cut(vy, pe, z)), maxOf(cut(vy, z, j)))) Object.assign(r, { stick: z, stickV: max(0, vy[z]), stickH: (Y[z] - Y[m]) * 100 });
  }
  if (down) {
    const e = up ? j : h, x0 = mean(cut(a.bx, i - 2, i + 2));
    if (see(i, e, a.bx) && fin(x0)) r.drift = max(0, maxOf(cut(a.bx, i, e)) - x0) * 100; else r.no.drift = 'hidden';
  }
  const w = floor(.12 * fps);
  if (good < .5 || !see(m - w, m + w, hy) || !see(h - 2, h + 2, hy)) for (const k of ['depth', 'torso', 'knee', 'hips']) { r[k] = NaN; r.no[k] = 'hidden'; }      // 맨 아래에서 관절이 가려진 반복은 자세를 재지 않는다
  if (good < .5) r.topKnee = r.stand = NaN;
  for (const k of ['hips', 'redip', 'v', 'drift', 'down']) if (!fin(r[k])) r.no[k] ??= 'cut';
  return r;
}

/* 이 사람의 뼈 길이로, 바가 발 가운데 위에 있으려면 상체가 몇 도 숙여져야 하는지 */
export function naturalTorso(a, r) {
  const h = r.p;
  if (a.barBy === '어깨' || !fin(a.bx[h])) return NaN;
  const x = a.bx[h] - a.hx[h], y = a.by[h] - a.hy[h], o = Math.atan2(x, y) - a.torso[h] * RAD, s = (a.mid - a.hx[h]) / hypot(x, y);
  return abs(s) < 1 ? (Math.asin(s) - o) * DEG : NaN;
}

/* 기준 영상의 반복들로 내 범위를 만든다: 평균 ± (표준편차 2배와 예상 오차 중 큰 쪽) */
export function baseline(sets) {
  const R = sets.flatMap(a => a.reps), yaw = mean(sets.map(a => a.yaw)), o = { version: 2, n: R.length, yaw, note: '' };
  for (const [k, , , , kind] of ITEMS) {
    if (kind !== 'mine' && k !== 'depth') continue;
    const x = R.map(r => r[k]).filter(fin);
    if (x.length >= 6) { const m = mean(x), w = max(2 * std(x), SELF[k] || err(k, yaw)); o[k] = [m - w, m + w]; }
  }
  return o;
}

/* 항목마다 통과 ok · 불확실 unsure · 확인 필요 check · 측정 불가 na · 기준 전 none */
export function judge(a, base = null, goal = 0) {
  const R = a.reps, far = !!base && abs(base.yaw - a.yaw) > 20, items = [];
  for (const [k, n, u, dp, kind] of ITEMS) {
    const x = R.map(r => r[k]), good = R.filter(r => fin(r[k])).map(r => r.n), e = err(k, a.yaw || 0), it = { k, n, u, dp, x, rg: null, st: 'na', bad: [], far: false, err: e, goal }, at = i => x[i - 1];
    items.push(it);
    if (!good.length) continue;
    let bad = [], near = [];
    if (k === 'depth') {
      it.rg = [goal, null]; bad = good.filter(i => at(i) < goal - e); near = good.filter(i => at(i) >= goal - e && at(i) < goal + e);
      if (base && base.depth && bad.length < 2) { it.rg = [base.depth[0], null]; it.own = true; bad = good.filter(i => at(i) < base.depth[0]); near = good.filter(i => at(i) < goal - e); }      // 기준은 지켰어도 평소보다 얕아졌으면 짚는다
    } else if (k === 'redip' || k === 'lock') { it.rg = [null, e]; bad = good.filter(i => at(i) > e); }
    else if (!base || !base[k] || (far && TILTED.includes(k))) { it.st = 'none'; it.far = far && TILTED.includes(k); continue; }
    else {
      const [lo, hi] = base[k];
      it.rg = k === 'hips' || k === 'drift' ? [null, hi] : k === 'down' ? [lo, null] : [lo, hi];                  // 평소보다 천천히 내려가는 것은 지적하지 않는다
      bad = good.filter(i => (it.rg[1] !== null && at(i) > hi) || (it.rg[0] !== null && at(i) < lo));
    }
    it.st = bad.length >= 2 || (bad.length === 1 && good.length === 1 && k === 'depth') ? 'check' : bad.length || near.length ? 'unsure' : 'ok';      // 한 번뿐이면 불확실
    it.bad = bad.length ? bad : near;
  }
  const v = R.filter(r => fin(r.v)).map(r => [r.v, r.n]);
  let loss = null, fast = null;
  if (v.length >= 2) { const m = v.reduce((s, e) => e[0] > s[0] || (e[0] === s[0] && e[1] > s[1]) ? e : s); fast = m[1]; loss = max(0, (1 - v[v.length - 1][0] / m[0]) * 100); }
  return { items, loss, fast };
}
