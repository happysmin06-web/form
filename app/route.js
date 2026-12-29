/* 걸어갈 길: 지도 문서(places)의 기구를 피해 두 자리 사이를 잇는다. 단위는 cm.
   바닥을 10cm 칸으로 나누고, 기구에 가까운 칸일수록 걷기 싫은 곳으로 셈해 가장 편한 길을 고른다.
   벤치나 의자처럼 기구 안에 있는 자리로도 갈 수 있게, 기구 안은 막지 않고 아주 비싸게만 둔다. */
const C = 10, cost = d => d <= 0 ? 40 : d < 10 ? 12 : d < 25 ? 5 : d < 35 ? 2 : 1;      // 50cm보다 좁은 틈으로는 웬만하면 지나지 않는다
const kept = new WeakMap();      // 지도마다 바닥 셈은 한 번만

/* 점에서 기구(돌아간 네모)까지의 거리. 안이면 0 */
function away(i, x, y) {
  const a = -(i.r || 0) * Math.PI / 180, dx = x - i.x, dy = y - i.y;
  return Math.hypot(Math.max(0, Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) - i.w / 2), Math.max(0, Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) - i.h / 2));
}
/* 바닥에 깔린 것(매트)과 그때그때 내려놓는 것(바벨)은 피하지 않는다 */
const solid = P => (P.items || []).filter(i => i.w && i.h && !/^(ymat|bar)$/.test(i.k));
function ground(P) {
  let G = kept.get(P); if (G) return G;
  const W = Math.ceil(P.w / C), H = Math.ceil(P.h / C), v = new Float32Array(W * H), S = solid(P), D = (P.zones || []).filter(z => z.k === 'dark');
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const x = (c + .5) * C, y = (r + .5) * C; let d = Math.min(x, y, P.w - x, P.h - y) + 10;
    for (const i of S) { if (Math.abs(x - i.x) + Math.abs(y - i.y) > i.w + i.h + 60) continue; d = Math.min(d, away(i, x, y)); if (!d) break; }
    v[r * W + c] = cost(d) * (D.some(z => x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h) ? 3 : 1);      // 안 찍힌 곳은 웬만하면 돌아간다
  }
  G = { W, H, v, cell: (x, y) => Math.max(0, Math.min(H - 1, Math.floor(y / C))) * W + Math.max(0, Math.min(W - 1, Math.floor(x / C))) };
  kept.set(P, G); return G;
}

/* 가장 편한 칸들의 줄 (A*) */
function cells(G, a, b) {
  const { W, H, v } = G, g = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), Q = [], bc = b % W, br = (b / W) | 0;
  const h = i => { const x = Math.abs(i % W - bc), y = Math.abs(((i / W) | 0) - br); return Math.max(x, y) + .414 * Math.min(x, y); };
  const push = (i, f) => { let n = Q.length; Q.push([f, i]); while (n) { const p = (n - 1) >> 1; if (Q[p][0] <= f) break; Q[n] = Q[p]; n = p; } Q[n] = [f, i]; };
  const pop = () => { const top = Q[0], x = Q.pop(); if (Q.length) { let n = 0; for (;;) { let k = 2 * n + 1; if (k >= Q.length) break; if (k + 1 < Q.length && Q[k + 1][0] < Q[k][0]) k++; if (Q[k][0] >= x[0]) break; Q[n] = Q[k]; n = k; } Q[n] = x; } return top; };
  g[a] = 0; push(a, h(a));
  while (Q.length) {
    const [f, i] = pop(); if (i === b) break; if (f > g[i] + h(i) + 1e-3) continue; const c = i % W, r = (i / W) | 0;
    for (let dr = -1; dr < 2; dr++) for (let dc = -1; dc < 2; dc++) {
      if (!dr && !dc) continue; const x = c + dc, y = r + dr; if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const j = y * W + x, t = g[i] + (dr && dc ? 1.414 : 1) * (v[i] + v[j]) / 2; if (t < g[j]) { g[j] = t; from[j] = i; push(j, t + h(j)); }
    }
  }
  const L = []; for (let i = b; i >= 0; i = from[i]) { L.push(i); if (i === a) break; } return L.reverse();
}

/* 곧게 갈 수 있는 데는 곧게: 지나온 칸보다 나쁜 데를 밟지 않으면 가운데 점을 뺀다 */
function straight(G, L, a, b) {
  const pt = k => k === 0 ? a : k === L.length - 1 ? b : [(L[k] % G.W + .5) * C, (((L[k] / G.W) | 0) + .5) * C], R = [a]; let i = 0;
  while (i < L.length - 1) {
    let j = L.length - 1; for (; j > i + 1; j--) {
      const p = pt(i), q = pt(j), n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5); let old = 0, now = 0;
      for (let k = i; k < j; k++) old += G.v[L[k]] * (L[k + 1] - L[k] === 1 || L[k] - L[k + 1] === 1 || Math.abs(L[k + 1] - L[k]) === G.W ? 1 : 1.414);
      for (let k = 0; k < n; k++) now += G.v[G.cell(p[0] + (q[0] - p[0]) * (k + .5) / n, p[1] + (q[1] - p[1]) * (k + .5) / n)];
      if (now * Math.hypot(q[0] - p[0], q[1] - p[1]) / n / C <= old * 1.1 + .5) break;
    }
    i = j; R.push(pt(i));
  }
  return R;
}

/* 들를 자리들을 차례로 잇는 길. 돌려주는 것: d 그릴 선, pts 길 위의 점(5cm마다), len 길이(cm), at 들른 자리마다 지나온 길이 */
export function walk(P, stops) {
  const S = stops.filter((s, i) => !i || Math.hypot(s[0] - stops[i - 1][0], s[1] - stops[i - 1][1]) > 25); if (S.length < 2) return null;
  const G = ground(P), pts = [], at = [0]; let len = 0, d = '';
  const add = (x, y) => { const q = pts.at(-1); if (q) len += Math.hypot(x - q[0], y - q[1]); pts.push([x, y]); }, n = x => Math.round(x * 10) / 10;
  for (let k = 1; k < S.length; k++) {
    const R = straight(G, cells(G, G.cell(...S[k - 1]), G.cell(...S[k])), S[k - 1], S[k]); if (!pts.length) { add(...R[0]); d = `M${n(R[0][0])} ${n(R[0][1])}`; }
    for (let i = 1; i < R.length; i++) {
      const p = pts.at(-1), q = R[i], nx = R[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, m = nx ? Math.hypot(nx[0] - q[0], nx[1] - q[1]) : 0, r = nx ? Math.min(40, l * .8, m / 2) : 0;      // 모퉁이는 둥글게
      const e = [q[0] - (q[0] - p[0]) / l * r, q[1] - (q[1] - p[1]) / l * r]; for (let t = 5; t < l - r; t += 5) add(p[0] + (e[0] - p[0]) * t / (l - r || 1), p[1] + (e[1] - p[1]) * t / (l - r || 1)); add(...e); d += `L${n(e[0])} ${n(e[1])}`;
      if (r) { const o = [q[0] + (nx[0] - q[0]) / m * r, q[1] + (nx[1] - q[1]) / m * r]; for (let t = .1; t < 1.05; t += .1) add((1 - t) ** 2 * e[0] + 2 * t * (1 - t) * q[0] + t * t * o[0], (1 - t) ** 2 * e[1] + 2 * t * (1 - t) * q[1] + t * t * o[1]); d += `Q${n(q[0])} ${n(q[1])} ${n(o[0])} ${n(o[1])}`; }
    }
    at.push(len);
  }
  return { d, pts, len, at };
}
