/* 배경의 세로선(벽 · 기둥 · 기구)으로 휴대폰이 기운 정도를 안다 */
import { DEG, RAD, dice } from './num.js';
import { blur } from './plate.js';

const { abs, hypot, floor, sqrt, cos } = Math;

/* 흑백 그림에서 거의 곧게 선 선분 [x0, y0, x1, y1]들. 가로로 밝기가 가장 크게 바뀌는 자리를 줄마다 찾아 위에서 아래로 잇는다 */
export function upright(gray, w, h, least = .08, tilt = 12) {
  const g = blur(gray, w, h, .8), S = Math.tan((tilt + 3) * RAD), live = [], done = [], T = Math.tan(tilt * RAD), D = new Float32Array(w);
  for (let y = 1; y < h - 1; y++) {
    const p = [];
    for (let x = 1, o = y * w + 1; x < w - 1; x++, o++) D[x] = (2 * (g[o + 1] - g[o - 1]) + g[o - w + 1] - g[o - w - 1] + g[o + w + 1] - g[o + w - 1]) / 8;
    for (let x = 2; x < w - 2; x++) {
      const a = abs(D[x]); if (a < 2.2 || a < abs(D[x - 1]) || a <= abs(D[x + 1])) continue;
      const o = y * w + x, dy = (2 * (g[o + w] - g[o - w]) + g[o + w - 1] - g[o - w - 1] + g[o + w + 1] - g[o - w + 1]) / 8; if (abs(dy) > S * a + 1.2) continue;
      const l = abs(D[x - 1]), r = abs(D[x + 1]), q = l + r - 2 * a; p.push([x + (q < -1e-6 ? (l - r) / (2 * q) : 0), D[x] > 0 ? 1 : -1]);
    }
    const used = new Uint8Array(p.length);
    for (const c of live) {                                          // 바로 위 줄에서 이어지는 자리
      const n = c.x.length, x = c.x[n - 1] + (n > 8 ? (c.x[n - 1] - c.x[n - 8]) / 7 : 0); let best = -1, b = 1.3;
      for (let i = 0; i < p.length; i++) if (!used[i] && p[i][1] === c.s && abs(p[i][0] - x) < b) { b = abs(p[i][0] - x); best = i; }
      if (best >= 0) { used[best] = 1; c.x.push(p[best][0]); c.y.push(y); c.gap = 0; } else c.gap++;
    }
    for (let i = live.length - 1; i >= 0; i--) if (live[i].gap > 3) { if (live[i].x.length > least * h * .7) done.push(live[i]); live.splice(i, 1); }
    p.forEach((q, i) => { if (!used[i]) live.push({ x: [q[0]], y: [y], s: q[1], gap: 0 }); });
  }
  done.push(...live.filter(c => c.x.length > least * h * .7));
  const out = [];
  const fit = (c, a, b) => { let n = 0, sy = 0, sx = 0, yy = 0, xy = 0; for (let i = a; i < b; i++) { n++; sy += c.y[i]; sx += c.x[i]; yy += c.y[i] ** 2; xy += c.x[i] * c.y[i]; } const m = (n * xy - sx * sy) / (n * yy - sy * sy || 1); return [m, (sx - m * sy) / n]; };
  const split = (c, a, b) => {                                       // 휘었으면 가장 많이 벗어난 곳에서 나눈다
    if (c.y[b - 1] - c.y[a] < least * h) return;
    const [m, k] = fit(c, a, b); let worst = 0, at = a; for (let i = a; i < b; i++) { const d = abs(c.x[i] - m * c.y[i] - k); if (d > worst) { worst = d; at = i; } }
    if (worst > 1.6) { if (at - a < 6 || b - at < 6) at = (a + b) >> 1; split(c, a, at); split(c, at, b); return; }
    if (abs(m) < T) out.push([m * c.y[a] + k, c.y[a], m * c.y[b - 1] + k, c.y[b - 1]]);
  };
  for (const c of done) split(c, 0, c.x.length);
  return out;
}

/* 여러 선이 함께 가리키는 위쪽 방향을 고르고, 그 방향에 맞는 선만 돌려준다. 부족하면 null */
function agree(L, w, h, f) {
  const n = L.map(l => hypot(l[2] - l[0], l[3] - l[1])), N = L.map(l => { const a = (l[0] - w / 2) / f, b = (l[1] - h / 2) / f, c = (l[2] - w / 2) / f, d = (l[3] - h / 2) / f, v = [b - d, c - a, a * d - b * c], k = hypot(...v); return v.map(x => x / k); }), rnd = dice(1);
  let best = null;
  for (let t = 0; t < 400; t++) {
    const i = floor(rnd() * N.length), j = floor(rnd() * N.length); if (i === j) continue;
    const [a, b] = [N[i], N[j]]; let g = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const k = hypot(...g); if (k < 1e-3) continue;
    g = g.map(x => x / k * (g[1] < 0 ? -1 : 1)); if (g[1] < cos(30 * RAD)) continue;
    const ok = N.map(v => abs(Math.asin(Math.max(-1, Math.min(1, v[0] * g[0] + v[1] * g[1] + v[2] * g[2]))) * DEG) < .7), s = n.reduce((u, x, q) => u + (ok[q] ? x : 0), 0);
    if (!best || s > best.s) best = { s, ok };
  }
  return best && best.ok.filter(Boolean).length >= 5 ? { s: best.s, L: L.filter((_, i) => best.ok[i]) } : null;
}
/* 초점거리를 모르니 몇 가지로 해 보고 가장 많은 선이 맞는 것을 쓴다 */
export function verticals(gray, w, h) {
  const L = upright(gray, w, h); if (L.length < 6) return null;
  let best = null; for (const f of [.6, .75, .95, 1.2, 1.6]) { const r = agree(L, w, h, f * Math.max(w, h)); if (r && (!best || r.s > best.s)) best = r; }
  return best && best.L;
}
