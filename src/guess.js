/* 관절의 자리로 바벨 원판이 있을 곳을 어림하고, 그 근처에서 둥근 테두리를 찾는다. 틀릴 수 있으니 늘 사람이 확인한다 */
import { DEG, RAD, clamp } from './num.js';
import { facing } from './analyze.js';
import { find, refine, ring, blur } from './plate.js';

const { hypot, max, min, asin, cos } = Math;

/* q = 관절 [[x, y, 보이는 정도] × 33](0~1), gray = 흑백 장면(W*H). { near, far } 각각 { e: [x, y, 가로, 세로], sure } */
export function guess(q, gray, W, H) {
  const p = new Float64Array(66), v = new Float64Array(33); q.forEach(([x, y, s], i) => { p[i * 2] = x * W; p[i * 2 + 1] = y * H; v[i] = s; });
  const [n] = facing(p, v), f = n === 12 ? 11 : 12, P = i => [p[i * 2], p[i * 2 + 1]], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], S = mid(P(11), P(12)), hip = mid(P(23), P(24)), torso = hypot(S[0] - hip[0], S[1] - hip[1]), leg = hypot(P(n + 12)[0] - P(n + 14)[0], P(n + 12)[1] - P(n + 14)[1]) + hypot(P(n + 14)[0] - P(n + 16)[0], P(n + 14)[1] - P(n + 16)[1]);
  const m = max(torso / .49, leg / .82), a = P(n + 4), b = P(f + 4), held = [a, b].every(w => hypot(w[0] - S[0], w[1] - S[1]) < torso * 1.1), c = held ? mid(a, b) : S, d = held ? [(a[0] - b[0]) / 2 / .38, (a[1] - b[1]) / 2 / .38] : [(P(n)[0] - P(f)[0]) / 2 / .17, (P(n)[1] - P(f)[1]) / 2 / .17], flat = cos(asin(clamp(hypot(...d) / m, 0, .92)));      // d = 바를 따라 1m가 화면에서 움직이는 만큼
  const look = (z, k) => {
    const x = c[0] + d[0] * z * k, y = c[1] + d[1] * z * k, r = .225 * m * k, best = find(gray, W, H, [x, y], r * 2.15, flat); let e = [x, y, r * flat, r], sure = 0;
    if (best) for (const [s, u, w, t] of best.all.slice(0, 4)) { const g = refine(gray, W, H, [u, w, t * flat, t]), ok = g.good * .6 + s * .4 - hypot(g.e[0] - x, g.e[1] - y) / r * .1; if (ok > sure) { sure = ok; e = g.e; } }
    return { e, sure, at: [x, y, r * flat, r] };
  };
  return { near: look(.685, 1.17), far: look(-.655, .87), flat, side: n };
}
