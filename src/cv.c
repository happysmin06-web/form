/* 영상 처리 가운데 무거운 부분(휴대폰에서 빠르게 돌도록 C로 써서 wasm으로 만든다).
   흑백 바꾸기, 줄이기, 모서리 점 찾기, 점 따라가기(피라미드 루카스-카나데), 조각 옮겨 그리기, 닮은 곳 찾기, 가운데값 배경 */
typedef unsigned char u8; typedef unsigned int u32;
#define E(n) __attribute__((export_name(#n)))
extern u8 __heap_base;
static u32 top;
E(mark) u32 mark(void) { return top ? top : (top = ((u32)&__heap_base + 15) & ~15u); }
E(back) void back(u32 p) { top = p; }
E(alloc) u32 alloc(u32 n) {
  u32 p = mark(); top = (p + n + 15) & ~15u;
  u32 have = __builtin_wasm_memory_size(0) << 16;
  if (top > have && __builtin_wasm_memory_grow(0, (top - have + 65535) >> 16) == (u32)-1) return 0;
  return p;
}
static inline float fsqrt(float x) { return __builtin_sqrtf(x); }
static inline int imax(int a, int b) { return a > b ? a : b; }
static inline int imin(int a, int b) { return a < b ? a : b; }

E(gray) void gray(const u8 *s, u8 *d, int n) { for (int i = 0; i < n; i++) d[i] = (s[i * 4] * 4899 + s[i * 4 + 1] * 9617 + s[i * 4 + 2] * 1868 + 8192) >> 14; }

/* 큰 그림 s(w*h)에서 (x, y)부터 dw*dh만큼 잘라 온다. 밖은 검게 */
E(cut) void cut(const u8 *s, int w, int h, int x, int y, u8 *d, int dw, int dh) {
  for (int j = 0; j < dh; j++) { int q = y + j; u8 *o = d + j * dw; for (int i = 0; i < dw; i++) { int p = x + i; o[i] = p >= 0 && p < w && q >= 0 && q < h ? s[q * w + p] : 0; } }
}

/* 반으로 줄이기를 거듭해 d에 이어서 적는다. 0층은 원래 그림을 그대로 옮긴다 */
E(pyr) void pyr(const u8 *s, int w, int h, int levels, u8 *d) {
  if (s != d) for (int i = 0; i < w * h; i++) d[i] = s[i];
  for (int l = 1; l <= levels; l++) {
    const u8 *a = d; d += w * h;
    int W = (w + 1) / 2, H = (h + 1) / 2; u32 m = mark(); int *t = (int *)alloc(w * 4);
    for (int y = 0; y < H; y++) {
      int r[5]; for (int k = 0; k < 5; k++) { int q = y * 2 + k - 2; if (q < 0) q = -q; if (q >= h) q = 2 * h - 2 - q; r[k] = imax(0, q) * w; }
      for (int x = 0; x < w; x++) t[x] = a[r[0] + x] + a[r[4] + x] + 4 * (a[r[1] + x] + a[r[3] + x]) + 6 * a[r[2] + x];
      for (int x = 0; x < W; x++) { int q[5]; for (int k = 0; k < 5; k++) { int p = x * 2 + k - 2; if (p < 0) p = -p; if (p >= w) p = 2 * w - 2 - p; q[k] = imax(0, p); } d[y * W + x] = (t[q[0]] + t[q[4]] + 4 * (t[q[1]] + t[q[3]]) + 6 * t[q[2]] + 128) >> 8; }
    }
    back(m); w = W; h = H;
  }
}

/* 따라가기 좋은 모서리 점. (cx, cy, rx, ry)의 타원 안(rx <= 0이면 전체), 화면 안쪽 [x0, x1) × [y0, y1)에서 찾고, ex가 0이 아니면 ex..의 네모 안은 뺀다.
   세기가 가장 센 점의 q배를 넘는 것만 (x, y, 세기)로 out에 적고 수를 돌려준다 */
E(corners) int corners(const u8 *g, int w, int h, float cx, float cy, float rx, float ry, int x0, int y0, int x1, int y1, int ax, int ay, int bx, int by, float q, float *out, int most) {
  u32 m = mark(); float *a = (float *)alloc(w * h * 4), *b = (float *)alloc(w * h * 4), *c = (float *)alloc(w * h * 4), *e = (float *)alloc(w * h * 4), hi = 0;
  for (int i = 0; i < w * h; i++) a[i] = b[i] = c[i] = e[i] = 0;
  for (int y = 1; y < h - 1; y++) for (int x = 1; x < w - 1; x++) {
    const u8 *p = g + y * w + x; float dx = (p[1 - w] + 2 * p[1] + p[1 + w] - p[-1 - w] - 2 * p[-1] - p[-1 + w]) / 8.f, dy = (p[w - 1] + 2 * p[w] + p[w + 1] - p[-w - 1] - 2 * p[-w] - p[-w + 1]) / 8.f;
    a[y * w + x] = dx * dx; b[y * w + x] = dx * dy; c[y * w + x] = dy * dy;
  }
  x0 = imax(x0, 2); y0 = imax(y0, 2); x1 = imin(x1, w - 2); y1 = imin(y1, h - 2);
  for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) {
    if (rx > 0) { float u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v > 1) continue; }
    if (bx > ax && x >= ax && x < bx && y >= ay && y < by) continue;
    float A = 0, B = 0, C = 0; int i = y * w + x;
    for (int k = -w; k <= w; k += w) { A += a[i + k - 1] + a[i + k] + a[i + k + 1]; B += b[i + k - 1] + b[i + k] + b[i + k + 1]; C += c[i + k - 1] + c[i + k] + c[i + k + 1]; }
    float s = (A + C - fsqrt((A - C) * (A - C) + 4 * B * B)) / 2; e[i] = s; if (s > hi) hi = s;
  }
  int n = 0; float lim = hi * q; if (lim < 1.f) lim = 1.f;
  for (int y = y0; y < y1 && n < most; y++) for (int x = x0; x < x1 && n < most; x++) {
    int i = y * w + x; float s = e[i];
    if (s < lim || s < e[i - 1] || s < e[i + 1] || s < e[i - w] || s < e[i + w] || s < e[i - w - 1] || s < e[i - w + 1] || s < e[i + w - 1] || s < e[i + w + 1]) continue;
    out[n * 3] = x; out[n * 3 + 1] = y; out[n * 3 + 2] = s; n++;
  }
  back(m); return n;
}

/* 그림 s에서 (x, y)를 왼쪽 위로 하는 n*n 조각을 소수점 자리까지 이어 뽑는다 */
static void patch(const u8 *s, int w, int h, float x, float y, int n, float *d) {
  int ix = __builtin_floorf(x), iy = __builtin_floorf(y); float fx = x - ix, fy = y - iy, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
  if (ix >= 0 && iy >= 0 && ix + n + 1 < w && iy + n + 1 < h) {
    for (int j = 0; j < n; j++) { const u8 *p = s + (iy + j) * w + ix, *q = p + w; float *o = d + j * n; for (int i = 0; i < n; i++) o[i] = a * p[i] + b * p[i + 1] + c * q[i] + e * q[i + 1]; }
  } else for (int j = 0; j < n; j++) {
    int y0 = imin(imax(iy + j, 0), h - 1), y1 = imin(imax(iy + j + 1, 0), h - 1); const u8 *p = s + y0 * w, *q = s + y1 * w;
    for (int i = 0; i < n; i++) { int x0 = imin(imax(ix + i, 0), w - 1), x1 = imin(imax(ix + i + 1, 0), w - 1); d[j * n + i] = a * p[x0] + b * p[x1] + c * q[x0] + e * q[x1]; }
  }
}

#define WIN 27
static float P[(WIN + 2) * (WIN + 2)], I[WIN * WIN], X[WIN * WIN], Y[WIN * WIN], J[WIN * WIN];
/* 피라미드 A의 점 pa를 피라미드 B에서 찾아 pb에 적는다(pb에는 짐작한 자리를 넣어 둔다). st = 찾았으면 1 */
E(flow) void flow(const u8 *A, const u8 *B, int w, int h, int levels, const float *pa, float *pb, u8 *st, int n) {
  int W[8], H[8], off[8]; W[0] = w; H[0] = h; off[0] = 0;
  for (int l = 1; l <= levels; l++) { off[l] = off[l - 1] + W[l - 1] * H[l - 1]; W[l] = (W[l - 1] + 1) / 2; H[l] = (H[l - 1] + 1) / 2; }
  const int r = WIN / 2;
  for (int k = 0; k < n; k++) {
    float gx = pb[k * 2] - pa[k * 2], gy = pb[k * 2 + 1] - pa[k * 2 + 1]; int ok = 1;
    for (int l = levels; l >= 0 && ok; l--) {
      float z = 1.f / (1 << l), ax = pa[k * 2] * z, ay = pa[k * 2 + 1] * z, dx = gx * z, dy = gy * z; const u8 *a = A + off[l], *b = B + off[l];
      if (ax < -r || ay < -r || ax > W[l] + r || ay > H[l] + r) { ok = l > 0; continue; }
      patch(a, W[l], H[l], ax - r - 1, ay - r - 1, WIN + 2, P);
      float g11 = 0, g12 = 0, g22 = 0;
      for (int j = 0; j < WIN; j++) {
        const float *u = P + j * (WIN + 2) + 1, *m = u + WIN + 2, *d = m + WIN + 2; float *o = I + j * WIN, *x = X + j * WIN, *y = Y + j * WIN;
        for (int i = 0; i < WIN; i++) { o[i] = m[i]; x[i] = (3 * (u[i + 1] - u[i - 1]) + 10 * (m[i + 1] - m[i - 1]) + 3 * (d[i + 1] - d[i - 1])) / 32.f; y[i] = (3 * (d[i - 1] - u[i - 1]) + 10 * (d[i] - u[i]) + 3 * (d[i + 1] - u[i + 1])) / 32.f; }
      }
      for (int i = 0; i < WIN * WIN; i++) { g11 += X[i] * X[i]; g12 += X[i] * Y[i]; g22 += Y[i] * Y[i]; }
      float low = (g11 + g22 - fsqrt((g11 - g22) * (g11 - g22) + 4 * g12 * g12)) / (2 * WIN * WIN), det = g11 * g22 - g12 * g12;
      if (low < .1f || det < 1e-6f) { if (l == 0) ok = 0; continue; }
      det = 1 / det; float px = 0, py = 0;
      for (int t = 0; t < 30; t++) {
        float bx = ax + dx, by = ay + dy;
        if (bx < -r || by < -r || bx > W[l] + r || by > H[l] + r) { if (l == 0) ok = 0; break; }
        patch(b, W[l], H[l], bx - r, by - r, WIN, J);
        float b1 = 0, b2 = 0; for (int i = 0; i < WIN * WIN; i++) { float e = I[i] - J[i]; b1 += e * X[i]; b2 += e * Y[i]; }
        float ux = (g22 * b1 - g12 * b2) * det, uy = (g11 * b2 - g12 * b1) * det;
        dx += ux; dy += uy;
        if (ux * ux + uy * uy < 1e-4f) break;
        if (t && __builtin_fabsf(ux + px) < .01f && __builtin_fabsf(uy + py) < .01f) { dx -= ux * .5f; dy -= uy * .5f; break; }
        px = ux; py = uy;
      }
      gx = dx / z; gy = dy / z;
    }
    float bx = pa[k * 2] + gx, by = pa[k * 2 + 1] + gy;
    if (!(bx >= 0 && by >= 0 && bx < w && by < h)) ok = 0;
    pb[k * 2] = bx; pb[k * 2 + 1] = by; st[k] = ok;
  }
}

/* d의 (x, y) ← s의 (a x + b y + c, d x + e y + f). 밖은 검게 */
E(warp) void warp(const u8 *s, int w, int h, u8 *o, int W, int H, float a, float b, float c, float d, float e, float f) {
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float u = a * x + b * y + c, v = d * x + e * y + f; int i = __builtin_floorf(u), j = __builtin_floorf(v); u -= i; v -= j;
    if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) { o[y * W + x] = 0; continue; }
    const u8 *p = s + j * w + i; o[y * W + x] = (p[0] * (1 - u) + p[1] * u) * (1 - v) + (p[w] * (1 - u) + p[w + 1] * u) * v + .5f;
  }
}

/* 넓이 평균으로 줄이기 */
E(shrink) void shrink(const u8 *s, int w, int h, u8 *o, int W, int H) {
  for (int y = 0; y < H; y++) { int a = y * h / H, b = imax(a + 1, (y + 1) * h / H); for (int x = 0; x < W; x++) { int c = x * w / W, d = imax(c + 1, (x + 1) * w / W); u32 t = 0; for (int j = a; j < b; j++) for (int i = c; i < d; i++) t += s[j * w + i]; o[y * W + x] = t / ((b - a) * (d - c)); } }
}

/* 작은 그림 t(tw*th, 타원 안만)와 가장 닮은 자리를 s에서 찾는다. 닮은 정도(-1~1)를 자리마다 out에 적는다 */
E(match) void match(const u8 *s, int w, int h, const u8 *t, int tw, int th, float *out) {
  u32 m = mark(); int *at = (int *)alloc(tw * th * 4); float *v = (float *)alloc(tw * th * 4); int n = 0; float a = 0, z = 0;
  for (int y = 0; y < th; y++) for (int x = 0; x < tw; x++) { float u = (x + .5f - tw / 2.f) / (tw / 2.f), q = (y + .5f - th / 2.f) / (th / 2.f); if (u * u + q * q <= 1) { at[n] = y * w + x; v[n] = t[y * tw + x]; a += v[n]; n++; } }
  a /= n; for (int i = 0; i < n; i++) { v[i] -= a; z += v[i] * v[i]; } z = fsqrt(z) + 1e-6f;
  for (int y = 0; y + th <= h; y++) for (int x = 0; x + tw <= w; x++) {
    const u8 *p = s + y * w + x; float c = 0, u = 0, uu = 0;
    for (int i = 0; i < n; i++) { float q = p[at[i]]; c += q * v[i]; u += q; uu += q * q; }
    float d = uu - u * u / n; out[y * (w - tw + 1) + x] = d > 1.f ? c / (fsqrt(d) * z) : 0;
  }
  back(m);
}

/* k장(한 장 n칸)의 가운데값 */
E(middle) void middle(const u8 *s, int n, int k, u8 *o) {
  for (int i = 0; i < n; i++) { u8 v[32]; for (int j = 0; j < k; j++) { u8 x = s[j * n + i]; int q = j; while (q > 0 && v[q - 1] > x) { v[q] = v[q - 1]; q--; } v[q] = x; } o[i] = v[k / 2]; }
}
