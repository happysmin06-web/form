/* cv.wasm을 쓰기 쉽게 감싼 것과, 점 짝에서 움직임을 구하는 작은 계산 */
import { dice, median, chol } from './num.js';

export async function loadCV(src) {
  const bytes = src instanceof ArrayBuffer || ArrayBuffer.isView(src) ? src : await (await fetch(src)).arrayBuffer(), { instance } = await WebAssembly.instantiate(bytes, {}), x = instance.exports, mem = x.memory;
  let all = new Uint8Array(mem.buffer);
  const u8 = (p, n) => { if (all.buffer !== mem.buffer) all = new Uint8Array(mem.buffer); return all.subarray(p, p + n); }, f32 = (p, n) => new Float32Array(mem.buffer, p, n);
  const alloc = n => { const p = x.alloc(n) >>> 0; if (!p) throw new Error('메모리가 모자라요'); return p; };
  const deep = (w, h, l) => { let n = 0; for (let i = 0; i <= l; i++) { n += w * h; w = (w + 1) >> 1; h = (h + 1) >> 1; } return n; };
  return {
    x, u8, f32, alloc, deep,
    /* f가 쓰는 임시 자리는 끝나면 돌려준다 */
    temp(f) { const m = x.mark(); try { return f(); } finally { x.back(m); } },
    /* 화소(RGBA)를 흑백으로 바꿔 out 자리에 적는다 */
    gray(rgba, out) { this.temp(() => { const p = alloc(rgba.length); u8(p, rgba.length).set(rgba); x.gray(p, out, rgba.length / 4); }); },
    /* 좋은 모서리 점을 센 것부터, 서로 gap보다 떨어진 것만 most개까지. area = {cx, cy, rx, ry} 타원, box = [x0, y0, x1, y1] 안쪽, hole = 뺄 네모 */
    corners(g, w, h, { cx = 0, cy = 0, rx = 0, ry = 0, box = [0, 0, w, h], hole = [0, 0, 0, 0], q = .005, gap = 5, most = 120 } = {}) {
      return this.temp(() => {
        const cap = 60000, p = alloc(cap * 12), n = x.corners(g, w, h, cx, cy, rx, ry, ...box, ...hole, q, p, cap), v = f32(p, n * 3), id = Array.from({ length: n }, (_, i) => i).sort((a, b) => v[b * 3 + 2] - v[a * 3 + 2]), keep = [], cell = new Map(), key = (a, b) => a * 8192 + b;
        for (const i of id) {
          const a = v[i * 3], b = v[i * 3 + 1], u = Math.floor(a / gap), t = Math.floor(b / gap);
          let ok = true;
          for (let j = -1; j <= 1 && ok; j++) for (let k = -1; k <= 1 && ok; k++) for (const [c, d] of cell.get(key(u + j, t + k)) || []) if ((c - a) ** 2 + (d - b) ** 2 < gap * gap) { ok = false; break; }
          if (!ok) continue;
          keep.push(a, b); const c = key(u, t); if (!cell.has(c)) cell.set(c, []); cell.get(c).push([a, b]);
          if (keep.length >= most * 2) break;
        }
        return Float32Array.from(keep);
      });
    },
    /* a의 점들이 b에서 어디로 갔는지. 되돌려서 제자리로 오는 점만 믿는다. 짝 [ax, ay, bx, by]의 목록 */
    follow(a, b, w, h, levels, pts, guess = pts, back = 1) {
      const n = pts.length / 2;
      return this.temp(() => {
        const p = alloc(n * 8), q = alloc(n * 8), r = alloc(n * 8), s = alloc(n), t = alloc(n);
        f32(p, n * 2).set(pts); f32(q, n * 2).set(guess); x.flow(a, b, w, h, levels, p, q, s, n); f32(r, n * 2).set(pts); x.flow(b, a, w, h, levels, q, r, t, n);
        const Q = f32(q, n * 2), R = f32(r, n * 2), S = u8(s, n), T = u8(t, n), out = [];
        for (let i = 0; i < n; i++) if (S[i] && T[i] && Math.hypot(R[i * 2] - pts[i * 2], R[i * 2 + 1] - pts[i * 2 + 1]) < back) out.push([pts[i * 2], pts[i * 2 + 1], Q[i * 2], Q[i * 2 + 1]]);
        return out;
      });
    },
  };
}

/* 짝들에서 이동 · 회전 · 크기만 있는 변환 [a, b, c, d]: x' = a x - b y + c, y' = b x + a y + d */
function similar(m, id) {
  let n = id.length, x = 0, y = 0, u = 0, v = 0;
  for (const i of id) { x += m[i][0]; y += m[i][1]; u += m[i][2]; v += m[i][3]; }
  x /= n; y /= n; u /= n; v /= n;
  let s = 0, p = 0, q = 0;
  for (const i of id) { const a = m[i][0] - x, b = m[i][1] - y, c = m[i][2] - u, d = m[i][3] - v; s += a * a + b * b; p += a * c + b * d; q += a * d - b * c; }
  if (s < 1e-6) return null;
  p /= s; q /= s;
  return [p, -q, u - p * x + q * y, q, p, v - q * x - p * y];
}
/* 기울임까지 있는 변환 */
function affine(m, id) {
  const A = new Float64Array(9), b = new Float64Array(3), c = new Float64Array(3);
  let mx = 0, my = 0; for (const i of id) { mx += m[i][0]; my += m[i][1]; } mx /= id.length; my /= id.length;
  for (const i of id) { const r = [m[i][0] - mx, m[i][1] - my, 1]; for (let j = 0; j < 3; j++) { for (let k = 0; k < 3; k++) A[j * 3 + k] += r[j] * r[k]; b[j] += r[j] * m[i][2]; c[j] += r[j] * m[i][3]; } }
  for (let j = 0; j < 3; j++) A[j * 4] += 1e-9;
  const p = chol(A, b, 3), q = chol(A, c, 3);
  return p && q ? [p[0], p[1], p[2] - p[0] * mx - p[1] * my, q[0], q[1], q[2] - q[0] * mx - q[1] * my] : null;
}
/* 튀는 짝을 빼고 변환을 구한다. full이면 기울임까지. { M: [a, b, c, d, e, f], in: 맞는 짝 번호 } 또는 null. x' = a x + b y + c, y' = d x + e y + f */
export function robust(m, lim, full = false, turns = 300) {
  const k = full ? 3 : 2, n = m.length, fit = full ? affine : similar, rnd = dice(7);
  if (n < k) return null;
  const inn = M => { const o = []; for (let i = 0; i < n; i++) { const [x, y, u, v] = m[i]; if ((M[0] * x + M[1] * y + M[2] - u) ** 2 + (M[3] * x + M[4] * y + M[5] - v) ** 2 < lim * lim) o.push(i); } return o; };
  let best = [], most = turns;
  for (let t = 0; t < most; t++) {
    const id = []; while (id.length < k) { const i = Math.floor(rnd() * n); if (!id.includes(i)) id.push(i); }
    if (full) { const [a, b, c] = id.map(i => m[i]); if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 20) continue; }
    const M = fit(m, id); if (!M) continue;
    const o = inn(M);
    if (o.length > best.length) { best = o; const w = o.length / n; if (w > .3) most = Math.min(most, Math.max(12, Math.ceil(Math.log(.001) / Math.log(1 - w ** k + 1e-9)))); }
  }
  if (best.length < k) return null;
  let M = null;
  for (let t = 0; t < 4; t++) { M = fit(m, best); if (!M) return null; const o = inn(M); if (o.length < k) return null; const same = o.length === best.length; best = o; if (same) break; }
  return { M, in: best };
}
export const move = (M, x, y) => [M[0] * x + M[1] * y + M[2], M[3] * x + M[4] * y + M[5]];
