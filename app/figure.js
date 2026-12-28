/* 움직이는 자세 그림.
   한 동작을 '처음(a)'과 '끝(b)' 두 자세로 적으면, 그 사이를 이어 움직인다. 팔다리 길이는 늘 같다.
   단위: 서 있는 키가 약 100. x는 오른쪽, y는 위쪽, 바닥이 0. 옆모습은 오른쪽을 본다.
   자세 하나:  h 골반 [x,y] · t 상체 기울기(앞으로 +, 도) · g 손 [x,y] · f 발목 [x,y]
              g2·f2 반대쪽 손발 · el·kn 팔꿈치·무릎을 직접 놓을 때 · toe 발끝 방향(도) · hold 손을 몸에 붙임 [상체 방향, 앞쪽]
   앞모습(v:'f')은 손발 x를 가운데에서 떨어진 거리로 적고 좌우를 뒤집어 그린다.
   arc  손발이 똑바로 가지 않고 어깨나 골반을 중심으로 도는 동작: 'g' 팔(컬, 레터럴 레이즈), 'f' 다리(레그 익스텐션)
   tm   [가는 시간, 멈춤, 오는 시간, 멈춤] 초 · hot 빨갛게 칠할 곳(to 몸통, ua 위팔, th 허벅지) · off·offl 반대쪽 팔·다리가 비켜난 정도
   소품 p: pad 등받이·깔판, post 기둥, box 상자, stack 추, cable 줄, ring 원판, db 덤벨, db1 세워 든 덤벨, bar 가로 바, roll 발목 롤러, sled 발판 */
export const Fig = (() => {
  const L = { sh: 23, th: 24, to: 29, ua: 16, fa: 15 }, DEG = Math.PI / 180;
  const n = x => String(Math.round(x * 100) / 100 || 0);      // 0.01은 화면의 0.1픽셀쯤. 더 거칠게 자르면 천천히 움직일 때 떨린다
  const mix = (a, b, t) => a + (b - a) * t, mix2 = (a, b, t) => a && b ? a.map((v, i) => mix(v, b[i], t)) : a || b;
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), go = (p, l, a) => [p[0] + l * Math.cos(a), p[1] + l * Math.sin(a)];
  const turn = (a, b, t) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };
  /* 운동마다 한 번만 셈하면 되는 것 */
  const kept = new WeakMap(), once = (F, k, f) => { let m = kept.get(F); if (!m) kept.set(F, m = {}); return k in m ? m[k] : m[k] = f(); };

  /* a에서 c까지 두 마디로 잇는 가운데 관절. s=1이면 가는 방향의 왼쪽으로 굽힌다. 닿지 않으면 끝을 당겨 온다 */
  function ik(a, c, l1, l2, s) {
    const d = dist(a, c) || 1e-6, m = Math.max(Math.abs(l1 - l2) + .01, Math.min(d, l1 + l2 - .01)), x = (l1 * l1 - l2 * l2 + m * m) / (2 * m), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), ux = (c[0] - a[0]) / d, uy = (c[1] - a[1]) / d;
    return { j: [a[0] + ux * x - uy * h * s, a[1] + uy * x + ux * h * s], c: [a[0] + ux * m, a[1] + uy * m] };
  }
  function pose(F, v) {
    const A = F.a, B = { ...A, ...F.b }, o = {}; for (const k of ['h', 'g', 'f', 'g2', 'f2', 'el', 'kn', 'hold']) o[k] = mix2(A[k], B[k], v);
    o.t = mix(A.t || 0, B.t || 0, v); o.toe = mix(A.toe || 0, B.toe || 0, v); o.toe2 = mix(A.toe2 ?? A.toe ?? 0, B.toe2 ?? B.toe ?? 0, v); return o;
  }
  /* 둥글게 도는 팔다리: 처음과 끝에서 두 마디의 방향을 구해 두고 그 사이를 돈다 */
  function swing(F, k, root, l1, l2, s, v) {
    const q = once(F, k, () => [0, 1].map(t => { const o = pose(F, t), r = root(o), p = ik(r, o[k], l1, l2, s); return [dir(r, p.j), dir(p.j, p.c)]; }));
    const j = go(root(pose(F, v)), l1, turn(q[0][0], q[1][0], v)); return { j, c: go(j, l2, turn(q[0][1], q[1][1], v)) };
  }
  const arc = (F, k) => (F.arc || '').includes(k);

  const shoulder = o => go(o.h, L.to, (90 - o.t) * DEG);
  /* 반대쪽 팔은 이쪽 팔을 어깨에서 조금 돌린 것이다. 손 자리를 따로 정하면 팔이 다 펴졌을 때 닿지 않아서 팔꿈치가 튄다 */
  function lean(S, arm, off) {
    const d = dist(S, arm.c), k = ((arm.c[0] - S[0]) - (arm.c[1] - S[1]) * off) / (d || 1) / Math.max(d, 20), spin = p => [S[0] + (p[0] - S[0]) * Math.cos(k) - (p[1] - S[1]) * Math.sin(k), S[1] + (p[0] - S[0]) * Math.sin(k) + (p[1] - S[1]) * Math.cos(k)];
    return { j: spin(arm.j), c: spin(arm.c) };
  }
  function side(F, o, v) {
    const a = o.t * DEG, u = [Math.sin(a), Math.cos(a)], w = [Math.cos(a), -Math.sin(a)], S = shoulder(o), E = F.e || -1, K = F.k || 1, ha = o.t * (F.nod ?? .8);
    const g = o.hold ? [S[0] + u[0] * o.hold[0] + w[0] * o.hold[1], S[1] + u[1] * o.hold[0] + w[1] * o.hold[1]] : o.g;
    const n1 = arc(F, 'g') ? swing(F, 'g', shoulder, L.ua, L.fa, E, v) : ik(S, g, L.ua, L.fa, E), n2 = o.g2 ? ik(S, o.g2, L.ua, L.fa, F.e2 || E) : lean(S, n1, F.off ?? 2.5);
    const l1 = arc(F, 'f') ? swing(F, 'f', o => o.h, L.th, L.sh, K, v) : ik(o.h, o.f, L.th, L.sh, K), l2 = ik(o.h, o.f2 || [l1.c[0] + (F.offl ?? 3), l1.c[1]], L.th, L.sh, K);
    return { S, H: o.h, ha, hd: [S[0] + Math.sin(ha * DEG) * 12 + w[0] * 1.5, S[1] + Math.cos(ha * DEG) * 12 + w[1] * 1.5], arm: [n1, n2], leg: [l1, l2], toe: [o.toe, o.toe2], G: [n2.c, n1.c], A: [l2.c, l1.c] };
  }
  function front(F, o, v) {
    const c = o.h[0], sy = o.h[1] + L.to, E = F.e || -1, root = o => [o.h[0] + 9, o.h[1] + L.to];
    const at = q => [c + q[0], q[1]], aim = { ...F, a: { ...F.a, g: at(F.a.g) }, b: { ...F.b, g: at((F.b || {}).g || F.a.g) } };
    const arm = o.el ? { j: at(o.el), c: at(o.g) } : arc(F, 'g') ? swing(once(F, 'aim', () => aim), 'g', root, L.ua, L.fa, E, v) : ik(root(o), at(o.g), L.ua, L.fa, E), leg = o.kn ? { j: at(o.kn), c: at(o.f) } : ik([c + 5, o.h[1]], at(o.f), L.th, L.sh, -1);
    const one = s => { const m = q => [c + s * (q[0] - c), q[1]]; return { s, S: [c + s * 9, sy], H: [c + s * 5, o.h[1]], e: m(arm.j), g: m(arm.c), k: m(leg.j), f: m(leg.c) }; }, two = [one(-1), one(1)];
    return { c, sy, hy: o.h[1], hd: [c, sy + 12.5], two, arm: [arm], leg: [leg], G: two.map(q => q.g), A: two.map(q => q.f) };
  }
  const joints = (F, v) => (F.v === 'f' ? front : side)(F, pose(F, v), v);

  /* 그림의 조각: [태그, 종류, 속성]. 움직일 때는 바뀐 속성만 고친다 */
  const path = (c, d) => ['path', c, { d }], line = (c, x1, y1, x2, y2, w) => ['line', c, { x1: n(x1), y1: n(-y1), x2: n(x2), y2: n(-y2), ...(w ? { 'stroke-width': w } : {}) }], ball = (c, x, y, r) => ['circle', c, { cx: n(x), cy: n(-y), r }];
  const rect = (c, x, y, w, h, rx, rot) => ['rect', c, { x: n(x - w / 2), y: n(-y - h / 2), width: w, height: h, rx, ...(rot ? { transform: `rotate(${rot} ${n(x)} ${n(-y)})` } : {}) }];
  /* 굵기가 다른 두 원을 잇는 마디 */
  function cap(p, q, r1, r2) {
    const a = dir(p, q), k = Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / (dist(p, q) || 1)))), P = (c, r, t) => n(c[0] + r * Math.cos(t)) + ' ' + n(-(c[1] + r * Math.sin(t)));
    return `M${P(p, r1, a + k)}A${r1} ${r1} 0 ${k < Math.PI / 2 ? 1 : 0} 0 ${P(p, r1, a - k)}L${P(q, r2, a - k)}A${r2} ${r2} 0 ${k > Math.PI / 2 ? 1 : 0} 0 ${P(q, r2, a + k)}Z`;
  }
  /* 앞에서 본 몸통: 목에서 어깨로 내려와 허리에서 들어갔다가 골반에서 둥글게 */
  function trunk(c, sy, hy) {
    const R = [['M', 0, sy + 5.4], ['L', 3, sy + 5.4], ['C', 3.6, sy + 3.6, 7.4, sy + 3.8, 10.4, sy + 2.2], ['C', 12.6, sy - 2, 10.6, sy - 7.5, 9.6, sy - 11], ['C', 8.6, hy + 12.5, 8, hy + 9, 9, hy + 3.5], ['C', 9.8, hy - 2, 8, hy - 5.4, 4.6, hy - 5.4], ['L', 0, hy - 4.6]];
    const pts = R.map(([k, ...v]) => { const p = []; for (let i = 0; i < v.length; i += 2) p.push([v[i], v[i + 1]]); return [k, p]; }), at = (p, s) => n(c + s * p[0]) + ' ' + n(-p[1]);
    let d = pts.map(([k, p]) => k + p.map(q => at(q, 1)).join(' ')).join('');
    for (let i = pts.length - 1; i > 0; i--) { const [k, p] = pts[i], from = pts[i - 1][1].at(-1); d += k + [...p.slice(0, -1).reverse(), from].map(q => at(q, -1)).join(' '); }      // 왼쪽은 같은 길을 거꾸로
    return d + 'Z';
  }
  function props(F, J) {
    const back = [], hand = [], G = J.G, g = G[1], f = F.v === 'f';
    for (const [k, x, y, w, h, r] of F.p || []) {
      if (k === 'pad') back.push(rect('pd', x, y, w, h, 2.4, r)); else if (k === 'post') back.push(line('st', x, y, w, h, r || 3)); else if (k === 'box') back.push(rect('bx', x, y, w, h, 1.5));
      else if (k === 'stack') { back.push(rect('sk', x, y, w, h, 1)); for (let i = 1; i < 6; i++) back.push(line('sl', x - w / 2 + 1, y - h / 2 + h * i / 6, x + w / 2 - 1, y - h / 2 + h * i / 6)); }
      else if (k === 'cable') back.push(line('cb', x, y, ...(f ? [(G[0][0] + g[0]) / 2, G[0][1]] : g)), ball('st0', x, y, 2.6));
      else if (k === 'ring') hand.push(ball('pl', g[0], g[1], x || 12.5), ball('st0', g[0], g[1], 2.6));
      else if (k === 'db') for (const q of f ? G : [g]) hand.push(...(f ? [rect('st0', q[0], q[1], 13, 2, 1), rect('pd', q[0] - 5.5, q[1], 4, 7.4, 1.2), rect('pd', q[0] + 5.5, q[1], 4, 7.4, 1.2)] : [ball('pd', q[0], q[1], 4.4), ball('st0', q[0], q[1], 1.4)]));
      else if (k === 'db1') hand.push(rect('st0', g[0] + 1.5, g[1] - 1, 3, 10, 1), rect('pd', g[0] + 1.5, g[1] + 4, 8.5, 5, 1.4), rect('pd', g[0] + 1.5, g[1] - 7, 8.5, 5, 1.4));
      else if (k === 'bar') { const c = (G[0][0] + g[0]) / 2; hand.push(line('br', c - x, g[1], c + x, g[1], 2)); if (y) hand.push(rect('pl2', c - x + 4, g[1], 4, y, 1), rect('pl2', c + x - 4, g[1], 4, y, 1)); }
      else if (k === 'sled') { const q = J.A[1], a = (F.a.toe || 0) * DEG, d = [Math.cos(a), Math.sin(a)], w = [d[1], -d[0]]; hand.push(line('st', q[0] + w[0] * 5 - d[0] * 8, q[1] + w[1] * 5 - d[1] * 8, q[0] + w[0] * 5 + d[0] * 17, q[1] + w[1] * 5 + d[1] * 17, 4)); }
      else if (k === 'roll') for (const a of f ? J.A : [J.A[1]]) hand.push(ball('pd', a[0] + (x ?? 4.6), a[1] + (y ?? 2.5), 3.6));
    }
    return [back, hand];
  }
  /* 그림 한 장을 이루는 조각 전부. 순서와 수는 늘 같다 */
  function parts(F, v) {
    const J = joints(F, v), [back, hand] = props(F, J), hot = F.hot || [], c = (k, far) => (hot.includes(k) && !far ? 'hot' : 'bd') + (far ? ' far' : ''), B = [];
    if (F.v === 'f') {
      for (const s of J.two) B.push(path(c('th'), cap(s.H, s.k, 5.6, 4.5)), path(c('sh'), cap(s.k, s.f, 4.3, 3)), path(c('ft'), cap([s.f[0], s.f[1] - 1], [s.f[0] + s.s * 1.5, s.f[1] - 2], 3, 2.4)));
      B.push(path('bd', cap([J.c, J.sy + 1], [J.c, J.sy + 9], 3.3, 3)), path(c('to'), trunk(J.c, J.sy, J.hy)));
      for (const s of J.two) B.push(path(c('ua'), cap(s.S, s.e, 4.7, 3.6)), path(c('fa'), cap(s.e, s.g, 3.6, 2.7)));
      B.push(['ellipse', 'bd', { cx: n(J.hd[0]), cy: n(-J.hd[1]), rx: 5.7, ry: 6.8 }]);
      return [...back, ...B, ...hand];
    }
    const foot = (q, d) => { const a = d * DEG; return cap([q[0] - 1.5 * Math.cos(a), q[1] - 1.4 - 1.5 * Math.sin(a)], [q[0] + 8 * Math.cos(a), q[1] - 2 + 8 * Math.sin(a)], 2.8, 1.9); };
    const [n1, n2] = J.arm, [l1, l2] = J.leg, spin = `rotate(${n(J.ha)} ${n(J.hd[0])} ${n(-J.hd[1])})`;
    B.push(path(c('ua', 1), cap(J.S, n2.j, 4.4, 3.5)), path(c('fa', 1), cap(n2.j, n2.c, 3.5, 2.6)), path(c('th', 1), cap(J.H, l2.j, 6.6, 4.8)), path(c('sh', 1), cap(l2.j, l2.c, 4.6, 3)), path('bd far', foot(l2.c, J.toe[1])));
    B.push(path(c('to'), cap(J.H, J.S, 6.8, 7.2)), path('bd', cap(J.S, [(J.S[0] + J.hd[0]) / 2, (J.S[1] + J.hd[1]) / 2], 3.8, 3.2)), path(c('th'), cap(J.H, l1.j, 7, 5)), path(c('sh'), cap(l1.j, l1.c, 4.8, 3.1)), path('bd', foot(l1.c, J.toe[0])));
    B.push(['ellipse', 'bd', { cx: n(J.hd[0]), cy: n(-J.hd[1]), rx: 5.8, ry: 6.8, transform: spin }], ['circle', 'bd', { cx: n(J.hd[0] + 5.6), cy: n(-J.hd[1] + .8), r: 1.5, transform: spin }]);
    B.push(path(c('ua'), cap(J.S, n1.j, 4.7, 3.7)), path(c('fa'), cap(n1.j, n1.c, 3.7, 2.7)));
    return [...back, ...B, ...hand];
  }
  const inner = (F, v) => parts(F, v).map(([t, c, a]) => `<${t} class="${c}"${Object.keys(a).map(k => ` ${k}="${a[k]}"`).join('')}/>`).join('');

  /* 두 자세와 소품이 다 들어가는 틀. ratio는 가로÷세로 */
  function box(F, ratio) {
    let x0 = 1e9, x1 = -1e9, y1 = -1e9; const add = (x, y, r = 6) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
    for (const v of arc(F, 'g') || arc(F, 'f') ? [0, .25, .5, .75, 1] : [0, 1]) { const J = joints(F, v); add(...J.hd, 8); J.G.forEach(g => add(...g, (F.p || []).some(q => q[0] === 'ring') ? 13 : 5)); J.A.forEach(g => add(...g, 9)); if (J.H) add(...J.H, 8); }
    for (const q of F.p || []) if (q[0] === 'pad' || q[0] === 'box' || q[0] === 'stack') add(q[1], q[2] + q[4] / 2, q[3] / 2); else if (q[0] === 'post') { add(q[1], q[2], 3); add(q[3], q[4], 3); } else if (q[0] === 'cable') add(q[1], q[2], 4);
    const y0 = -9; let w = x1 - x0 + 8, h = y1 - y0 + 4; if (w / h < ratio) w = h * ratio; else h = w / ratio; return [(x0 + x1) / 2 - w / 2, -(y0 + h), w, h];
  }
  function svg(F, v, ratio) { const b = box(F, ratio); return `<svg class="fig" viewBox="${b.map(n).join(' ')}" aria-hidden="true"><rect x="${n(b[0] - 2)}" y="0" width="${n(b[2] + 4)}" height="20" class="fl"/><g class="mv">${inner(F, v)}</g></svg>`; }

  /* ── 빠르기 ──
     팔다리가 거의 펴졌을 때는 손이나 골반이 조금만 움직여도 팔꿈치와 무릎이 확 꺾인다.
     그래서 자리 대신 가장 많이 굽는 관절의 각도가 고르게 변하도록 맞춘다. e(0~1)를 넣으면 자세 v를 준다 */
  function pace(F) {
    const bend = (r, q) => { const a = Math.abs(dir(q.j, r) - dir(q.j, q.c)); return a > Math.PI ? 2 * Math.PI - a : a; }, f = F.v === 'f';
    const at = v => { const o = pose(F, v), J = (f ? front : side)(F, o, v); return [F.a.el || F.a.hold || arc(F, 'g') ? 0 : bend(f ? [J.c + 9, J.sy] : J.S, J.arm[0]), F.a.kn || arc(F, 'f') ? 0 : bend(f ? [J.c + 5, J.hy] : J.H, J.leg[0])]; };
    const A = at(0), B = at(1), i = Math.abs(B[0] - A[0]) > Math.abs(B[1] - A[1]) ? 0 : 1, D = B[i] - A[i]; if (Math.abs(D) < 20 * DEG) return e => e;
    const part = v => .7 * (at(v)[i] - A[i]) / D + .3 * v;      // 자리도 조금 섞는다: 다 펴져서 각도가 멈춘 동안에도 몸은 움직이게
    for (let k = 1, was = 0; k <= 20; k++) { const p = part(k / 20); if (p < was) return e => e; was = p; }
    return e => { if (e <= 0 || e >= 1) return Math.max(0, Math.min(1, e)); let a = 0, b = 1; for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (part(m) < e) a = m; else b = m; } return (a + b) / 2; };
  }
  /* 0.55초 동안 부드럽게 붙고, 고르게 가다가, 다시 부드럽게 선다. x는 0~1, T는 걸리는 시간(초) */
  function glide(x, T) { const r = Math.min(.5, .55 / T), V = 1 / (1 - r), h = x => x < r ? V * (x / 2 - r / (2 * Math.PI) * Math.sin(Math.PI * x / r)) : V * (x - r / 2); return x > .5 ? 1 - h(1 - x) : h(x); }
  /* 시작하고 s초 뒤의 자세 */
  function when(F, s) {
    const T = F.tm || [2, .5, 1.2, .7], run = once(F, 'pace', () => pace(F)); s = Math.max(0, s) % (T[0] + T[1] + T[2] + T[3]);
    return run(s < T[0] ? glide(s / T[0], T[0]) : (s -= T[0]) < T[1] ? 1 : (s -= T[1]) < T[2] ? 1 - glide(s / T[2], T[2]) : 0);
  }

  /* ── 되풀이해서 움직이기 ──
     처음 한 번만 그리고, 그다음부터는 화면이 바뀌는 때마다 달라진 숫자만 고친다. 화면이 다시 그려져도 하던 데서 이어진다 */
  let raf = 0, eye = null, now = null;
  function play(el, F, key = '') {
    stop(); const g = el && el.querySelector('.mv'); if (!g) return; const N = [...g.children]; let was = parts(F, 0), at = 0;
    const draw = v => { if (v === at) return; at = v; const P = parts(F, v); P.forEach(([, , a], i) => { const o = was[i][2]; for (const k in a) if (a[k] !== o[k]) N[i].setAttribute(k, a[k]); }); was = P; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(1);
    const t = performance.now(); now = now && now.key === key && t - now.seen < 1500 ? now : { key, from: t + 400 }; now.seen = t; draw(when(F, (t - now.from) / 1000));
    const step = t => { if (!g.isConnected) return; raf = requestAnimationFrame(step); now.seen = t; draw(when(F, (t - now.from) / 1000)); };
    raf = requestAnimationFrame(step);
    if ('IntersectionObserver' in window) { let on = true; eye = new IntersectionObserver(([e]) => { if (e.isIntersecting === on) return; on = e.isIntersecting; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(step); }); eye.observe(el); }      // 밀어 올려서 안 보이면 쉰다
  }
  function stop() { cancelAnimationFrame(raf); if (eye) { eye.disconnect(); eye = null; } }
  return { svg, play, stop, box, parts, when };
})();
