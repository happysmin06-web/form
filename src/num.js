/* 숫자를 다루는 작은 도구. 원래 도구(파이썬 numpy · scipy)와 같은 값을 내도록 맞췄다. 재지 못한 값은 NaN으로 두고 셈에서 뺀다 */
export const RAD = Math.PI / 180, DEG = 180 / Math.PI, fin = Number.isFinite;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const fill = (n, v = NaN) => new Float64Array(n).fill(v);
export const range = n => Array.from({ length: n }, (_, i) => i);
const pick = a => Float64Array.from(Array.from(a).filter(fin)).sort();
export function pct(a, q) {
  const b = pick(a), n = b.length;
  if (!n) return NaN;
  const h = (n - 1) * q / 100, i = Math.floor(h);
  return b[i] + (b[Math.min(i + 1, n - 1)] - b[i]) * (h - i);
}
export const median = a => pct(a, 50);
export function mean(a) { let s = 0, n = 0; for (const x of a) if (fin(x)) { s += x; n++; } return n ? s / n : NaN; }
export function std(a) { const m = mean(a); let s = 0, n = 0; for (const x of a) if (fin(x)) { s += (x - m) ** 2; n++; } return Math.sqrt(s / (n - 1)); }
export const maxOf = a => { let m = NaN; for (const x of a) if (fin(x) && !(x <= m)) m = x; return m; };
export const minOf = a => { let m = NaN; for (const x of a) if (fin(x) && !(x >= m)) m = x; return m; };
/* 가장 작은(큰) 값의 자리. 같은 값이면 앞의 것. 모두 비었으면 -1 */
export const argMin = a => { let k = -1; for (let i = 0; i < a.length; i++) if (fin(a[i]) && (k < 0 || a[i] < a[k])) k = i; return k; };
export const argMax = a => { let k = -1; for (let i = 0; i < a.length; i++) if (fin(a[i]) && (k < 0 || a[i] > a[k])) k = i; return k; };
export const share = (a, f) => { let n = 0; for (let i = 0; i < a.length; i++) if (f(a[i], i)) n++; return a.length ? n / a.length : NaN; };
/* 빈 곳을 앞뒤 값으로 잇는다(양 끝은 가장 가까운 값) */
export function patch(x) {
  const n = x.length, o = Float64Array.from(x), at = [];
  for (let i = 0; i < n; i++) if (fin(x[i])) at.push(i);
  if (!at.length) return o;
  for (let i = 0; i < at[0]; i++) o[i] = x[at[0]];
  for (let i = at[at.length - 1] + 1; i < n; i++) o[i] = x[at[at.length - 1]];
  for (let k = 1; k < at.length; k++) { const a = at[k - 1], b = at[k]; for (let i = a + 1; i < b; i++) o[i] = x[a] + (x[b] - x[a]) * (i - a) / (b - a); }
  return o;
}
/* 창 안에서 작은 쪽부터 rank번째 값. 양 끝은 끝값을 이어 쓴다 */
export function rank(x, size, r) {
  const n = x.length, h = size >> 1, w = new Float64Array(size), o = new Float64Array(n), at = i => x[clamp(i, 0, n - 1)];
  for (let i = 0; i < size; i++) w[i] = at(i - h);
  w.sort();
  const find = v => { let a = 0, b = size; while (a < b) { const m = (a + b) >> 1; if (w[m] < v) a = m + 1; else b = m; } return a; };
  o[0] = w[r];
  for (let i = 1; i < n; i++) {
    const out = at(i - 1 - h), inn = at(i + size - 1 - h);
    if (out !== inn) {
      const a = find(out); w.copyWithin(a, a + 1, size); w[size - 1] = Infinity;
      const b = find(inn); w.copyWithin(b + 1, b, size - 1); w[b] = inn;
    }
    o[i] = w[r];
  }
  return o;
}
export const pctFilter = (x, q, size) => rank(x, size, q === 100 ? size - 1 : Math.floor(size * q / 100));
/* 떨림 거르기: 2차 버터워스를 앞뒤로 한 번씩. 양 끝은 뒤집어 이어 붙인다 */
export function lowpass(x, wn) {
  const K = Math.tan(Math.PI * wn / 2), q = 1 / (1 + Math.SQRT2 * K + K * K), b0 = K * K * q, b1 = 2 * b0, b2 = b0, a1 = 2 * (K * K - 1) * q, a2 = (1 - Math.SQRT2 * K + K * K) * q;
  const n = x.length, P = Math.min(9, n - 1), e = new Float64Array(n + 2 * P);
  for (let i = 0; i < P; i++) { e[i] = 2 * x[0] - x[P - i]; e[n + P + i] = 2 * x[n - 1] - x[n - 2 - i]; }
  e.set(x, P);
  const run = s => { let z2 = (b2 - a2) * s[0], z1 = (b1 - a1) * s[0] + z2; for (let i = 0; i < s.length; i++) { const u = s[i], y = b0 * u + z1; z1 = b1 * u - a1 * y + z2; z2 = b2 * u - a2 * y; s[i] = y; } };
  run(e); e.reverse(); run(e); e.reverse();
  return e.slice(P, P + n);
}
/* 짧은 빈 곳은 잇고 떨림을 거른다. 긴 빈 곳은 빈 채로 둔다. x는 한 장면에 cols개씩 */
export function smooth(x, cols, fps, hz = 6, gap = .25) {
  const T = x.length / cols, o = fill(x.length), wn = Math.min(hz / (fps / 2), .9), c = new Float64Array(T);
  for (let j = 0; j < cols; j++) {
    let n = 0, a = -1, z = -1;
    for (let t = 0; t < T; t++) { c[t] = x[t * cols + j]; if (fin(c[t])) { n++; if (a < 0) a = t; z = t; } }
    if (n < Math.max(20, Math.floor(fps / 2))) continue;
    const y = lowpass(patch(c), wn);
    let last = a;
    for (let t = 0; t < T; t++) {
      if (fin(c[t])) { if (t - last > gap * fps) for (let k = last + 1; k < t; k++) y[k] = NaN; last = t; }
      else if (t < a || t > z) y[t] = NaN;
      o[t * cols + j] = y[t];
    }
    for (let t = 0; t < T; t++) o[t * cols + j] = y[t];
  }
  return o;
}
/* 바로 앞뒤 값의 차이로 구한 기울기 */
export function slope(y) {
  const n = y.length, o = new Float64Array(n);
  if (n < 2) return o;
  o[0] = y[1] - y[0]; o[n - 1] = y[n - 1] - y[n - 2];
  for (let i = 1; i < n - 1; i++) o[i] = (y[i + 1] - y[i - 1]) / 2;
  return o;
}
/* (A + 대각선)·x = b. A는 n×n 대칭, 되는대로 풀고 못 풀면 null */
export function chol(A, b, n) {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i * n + j];
    for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
    if (i === j) { if (!(s > 0)) return null; L[i * n + i] = Math.sqrt(s); } else L[i * n + j] = s / L[j * n + j];
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * y[k]; y[i] = s / L[i * n + i]; }
  return y;
}
/* 같은 결과가 나오게 하는 무작위 */
export function dice(seed = 1) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
