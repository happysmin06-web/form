/* 원판 테두리에 고리를 맞추는 화면. 끌면 움직이고, 네 끝의 손잡이로 크기를 맞춘다. 손을 떼면 가까운 실제 테두리에 붙는다 */
import { clamp } from './num.js';
import { refine } from './plate.js';

const { hypot, max, min, abs, round } = Math, NS = 'http://www.w3.org/2000/svg';
const HAND = [['l', -1, 0], ['r', 1, 0], ['t', 0, -1], ['b', 0, 1]];

export class Marker {
  /* rings = { near: [x, y, 가로, 세로] 또는 null, far }, on = 지금 맞추는 고리 */
  constructor(box, clip, rings, tell) {
    Object.assign(this, { box, clip, rings, tell, on: 'near', fingers: new Map(), touched: false, snap: null });
    this.view = clip.sheet(clip.W, clip.H); this.view.setAttribute('aria-hidden', 'true'); this.svg = document.createElementNS(NS, 'svg'); this.svg.setAttribute('viewBox', `0 0 ${clip.W} ${clip.H}`); this.svg.setAttribute('class', 'over'); this.svg.setAttribute('role', 'img'); this.svg.setAttribute('aria-label', '원판에 맞추는 고리'); box.append(this.view, this.svg);
    this.lens = document.createElement('div'); this.lens.className = 'loupe'; this.lens.hidden = true; this.glass = document.createElement('canvas'); this.glass.width = this.glass.height = 366; this.lens.append(this.glass); box.append(this.lens);
    for (const [n, f] of [['pointerdown', this.down], ['pointermove', this.drag], ['pointerup', this.up], ['pointercancel', this.up]]) this.svg.addEventListener(n, f.bind(this));
    this.paint();
  }
  get k() { return this.clip.W / (this.box.clientWidth || this.clip.W); }                       // 화면 1px이 영상에서 몇 px인지
  show(from = this.clip.canvas) { this.view.c.drawImage(from, 0, 0); this.gray = null; this.paint(); }
  set(side, e) { this.rings[side] = e && [...e]; this.snap = null; this.paint(); }
  pick(side) { this.on = side; this.paint(); }
  at(ev) { const r = this.svg.getBoundingClientRect(); return [(ev.clientX - r.left) * this.clip.W / r.width, (ev.clientY - r.top) * this.clip.H / r.height]; }
  down(ev) {
    ev.preventDefault(); this.svg.setPointerCapture?.(ev.pointerId); this.fingers.set(ev.pointerId, this.at(ev)); this.touched = true; this.tell('touch');
    if (this.fingers.size === 2) { const [a, b] = [...this.fingers.values()]; this.pinch = { d: hypot(a[0] - b[0], a[1] - b[1]), e: [...this.rings[this.on]] }; this.grip = null; return; }
    const [x, y] = this.at(ev), z = 30 * this.k; let best = null;
    for (const s of ['near', 'far']) {                               // 손잡이가 먼저, 그다음 고리 안쪽
      const e = this.rings[s]; if (!e) continue;
      for (const [n, u, v] of HAND) { const d = hypot(clamp(e[0] + u * e[2], 0, this.clip.W) - x, clamp(e[1] + v * e[3], 0, this.clip.H) - y) - (s === this.on ? 8 * this.k : 0); if (d < z && (!best || d < best.d)) best = { d, s, n }; }
      const q = hypot((x - e[0]) / e[2], (y - e[1]) / e[3]); if (q < 1 && (!best || best.n === 'move') && (!best || q + (s === this.on ? 0 : .3) < best.q)) best = { d: z, q, s, n: 'move' };
    }
    if (!best) best = { s: this.on, n: 'move' };
    if (!this.rings[best.s]) return;
    if (best.s !== this.on) { this.on = best.s; this.tell('pick'); }
    this.grip = { n: best.n, x, y, e: [...this.rings[this.on]] }; this.paint();
  }
  drag(ev) {
    if (!this.fingers.has(ev.pointerId)) return; this.fingers.set(ev.pointerId, this.at(ev)); const W = this.clip.W, H = this.clip.H, least = 14;
    if (this.pinch && this.fingers.size === 2) { const [a, b] = [...this.fingers.values()], k = clamp(hypot(a[0] - b[0], a[1] - b[1]) / max(1, this.pinch.d), .3, 3), e = this.pinch.e; this.rings[this.on] = [e[0], e[1], clamp(e[2] * k, least, W), clamp(e[3] * k, least, H)]; this.paint(); return; }
    const g = this.grip; if (!g) return; const [x, y] = this.at(ev), dx = x - g.x, dy = y - g.y, e = [...g.e];
    if (g.n === 'move') { e[0] = clamp(e[0] + dx, -e[2] * .7, W + e[2] * .7); e[1] = clamp(e[1] + dy, -e[3] * .7, H + e[3] * .7); }
    else { const i = g.n === 'l' || g.n === 'r' ? 0 : 1, s = g.n === 'l' || g.n === 't' ? -1 : 1, d = i ? dy : dx, r = max(least, e[i + 2] + s * d / 2); e[i] += s * (r - e[i + 2]); e[i + 2] = r; }      // 반대쪽 끝은 그대로 두고 끈 쪽만 움직인다
    this.rings[this.on] = e; this.paint(); this.look(g.n);
  }
  up(ev) {
    this.fingers.delete(ev.pointerId); if (this.fingers.size) { this.grip = null; return; } this.pinch = null; this.lens.hidden = true; if (this.grip || this.rings[this.on]) this.fit(); this.grip = null;
  }
  /* 가까운 실제 테두리에 붙인다. 방금 붙인 자리에서 조금만 고쳤으면 사람이 맞춘 그대로 둔다 */
  fit() {
    const e = this.rings[this.on]; if (!e) return; const r = max(e[2], e[3]), near = (a, b) => max(...a.map((v, i) => abs(v - b[i]))) / r;
    if (this.snap && near(e, this.snap) < .06) return;
    if (!this.gray) { const d = this.view.c.getImageData(0, 0, this.clip.W, this.clip.H).data, g = this.gray = new Uint8Array(this.clip.W * this.clip.H); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; }
    const q = refine(this.gray, this.clip.W, this.clip.H, e); if (q.good > .62 && near(q.e, e) < .06) { this.rings[this.on] = q.e; this.snap = q.e; this.paint(); }
  }
  /* 손가락에 가려지는 곳을 크게 보여 준다 */
  look(n) {
    if (n === 'move') { this.lens.hidden = true; return; }
    const e = this.rings[this.on], [, u, v] = HAND.find(h => h[0] === n), x = e[0] + u * e[2], y = e[1] + v * e[3], c = this.glass.getContext('2d'), z = 366 / (52 * this.k); c.fillStyle = '#17123A'; c.fillRect(0, 0, 366, 366); c.setTransform(z, 0, 0, z, 183 - x * z, 183 - y * z); c.drawImage(this.view, 0, 0); c.strokeStyle = '#FFCB52'; c.lineWidth = 5 / z; c.beginPath(); c.ellipse(e[0], e[1], e[2], e[3], 0, 0, 7); c.stroke(); c.setTransform(1, 0, 0, 1, 0, 0);
    this.lens.hidden = false; const left = x < this.clip.W / 2 && y < this.clip.H * .4 || (y >= this.clip.H * .4 ? x > this.clip.W / 2 : false); this.lens.style.left = left ? '10px' : ''; this.lens.style.right = left ? '' : '10px';
  }
  paint() {
    const k = this.k, W = this.clip.W, H = this.clip.H; let o = '';
    for (const s of ['far', 'near']) {
      const e = this.rings[s]; if (!e) continue; const on = s === this.on, a = `cx="${e[0]}" cy="${e[1]}" rx="${e[2]}" ry="${e[3]}" fill="none"`;
      o += `<ellipse ${a} stroke="#17123A" stroke-opacity=".55" stroke-width="${(on ? 6 : 4) * k}"/><ellipse ${a} stroke="${on ? '#FFCB52' : '#fff'}" stroke-width="${(on ? 3 : 2) * k}"/>`;
      if (on) for (const [, u, v] of HAND) o += `<circle cx="${clamp(e[0] + u * e[2], 7 * k, W - 7 * k)}" cy="${clamp(e[1] + v * e[3], 7 * k, H - 7 * k)}" r="${8 * k}" fill="#FFCB52" stroke="#17123A" stroke-width="${2 * k}"/>`;
    }
    this.svg.innerHTML = o;
  }
}
