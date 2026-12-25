/* 영상을 한 장면씩 꺼낸다. 되도록 휴대폰의 영상 풀이 장치(WebCodecs)를 바로 쓰고, 안 되면 재생기를 한 장면씩 옮긴다 */
import { demux } from './demux.js';

export const LONG = 1280;                                            // 긴 쪽을 이 크기로 줄여서 본다
const wait = ms => new Promise(r => setTimeout(r, ms));

class Reader {                                                       // 파일을 조금씩 넉넉히 읽어 둔다
  constructor(file) { this.file = file; this.at = 0; this.buf = new Uint8Array(0); }
  async bytes(at, n) {
    if (at < this.at || at + n > this.at + this.buf.length) { this.buf = new Uint8Array(await this.file.slice(at, at + Math.max(n, 4 << 20)).arrayBuffer()); this.at = at; }
    return this.buf.subarray(at - this.at, at - this.at + n);
  }
}

export class Clip {
  static async open(file, slow = false) {
    const c = new Clip(); c.file = file; c.url = URL.createObjectURL(file);
    let m = null; try { m = await demux(file); } catch (e) { c.trouble = String(e); }
    c.meta = m;
    if (m && !slow && typeof VideoDecoder === 'function') {
      c.config = { codec: m.name, codedWidth: m.w, codedHeight: m.h, description: m.description };
      try { c.fast = (await VideoDecoder.isConfigSupported(c.config)).supported; } catch { c.fast = false; }
    }
    if (!c.fast) await c.player();
    const el = c.el, w = m ? m.w : el.videoWidth, h = m ? m.h : el.videoHeight, side = m && m.turn % 180 === 90;
    c.w = side ? h : w; c.h = side ? w : h; if (!c.w || !c.h) throw new Error('영상을 열지 못했어요');
    const k = Math.min(1, LONG / Math.max(c.w, c.h)); c.W = Math.round(c.w * k); c.H = Math.round(c.h * k);
    /* list = 분석할 장면(보이는 순서)의 때와 저장된 번호. 1초에 60장보다 촘촘하면 솎는다 */
    c.list = [];
    if (m) { let last = -1; for (const s of m.order) { const t = m.samples[s].t; if (t - last >= 1 / 63 || last < 0) { c.list.push({ t, s }); last = t; } } } else { const n = Math.floor(el.duration * 30); for (let i = 0; i < n; i++) c.list.push({ t: i / 30, s: -1 }); }
    if (c.list.length < 10) throw new Error('영상이 너무 짧아요');
    const span = c.list[c.list.length - 1].t - c.list[0].t; c.rate = (c.list.length - 1) / span; c.fps = c.rate > 45 ? 60 : c.rate > 27 ? 30 : Math.max(12, Math.round(c.rate)); c.t0 = c.list[0].t; c.seconds = span + 1 / c.rate; c.N = c.list.length; c.source = m ? m.fps : 30;
    c.canvas = c.sheet(c.W, c.H);
    return c;
  }
  sheet(w, h) { const e = document.createElement('canvas'); e.width = w; e.height = h; e.c = e.getContext('2d', { willReadFrequently: true, alpha: false }); return e; }
  /* 재생기 준비 */
  async player() {
    if (this.el) return this.el;
    const v = this.el = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', ''); v.src = this.url;
    await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error('이 영상은 열 수 없는 형식이에요')); setTimeout(() => no(new Error('영상을 여는 데 너무 오래 걸려요')), 15000); });
    if (v.readyState < 2) { try { await v.play(); v.pause(); } catch { /* 저전력 모드에서는 재생이 막힐 수 있다. 자리를 옮기면 장면이 나온다 */ } }
    return v;
  }
  async seek(t) {
    const v = this.el, to = Math.min(Math.max(0, t), v.duration - .001);
    if (Math.abs(v.currentTime - to) < 1e-4 && v.readyState >= 2) return;
    await new Promise((ok, no) => { const z = setTimeout(() => no(new Error('장면을 꺼내지 못했어요')), 8000); v.onseeked = () => { clearTimeout(z); ok(); }; v.currentTime = to; });
    if (v.requestVideoFrameCallback) await Promise.race([new Promise(r => v.requestVideoFrameCallback(r)), wait(60)]);
  }
  /* 장면을 바로 세워 to(기본은 작업 종이)에 그린다 */
  draw(img, to = this.canvas) {
    const c = to.c, turn = this.fast && this.meta ? this.meta.turn : 0, w = to.width, h = to.height, side = turn % 180 === 90;      // 재생기는 스스로 바로 세운다
    c.setTransform(1, 0, 0, 1, w / 2, h / 2); c.rotate(turn * Math.PI / 180); c.imageSmoothingQuality = 'medium';
    if (side) c.drawImage(img, -h / 2, -w / 2, h, w); else c.drawImage(img, -w / 2, -h / 2, w, h);
    c.setTransform(1, 0, 0, 1, 0, 0);
    return to;
  }
  /* from부터 to 앞까지 step 간격으로 { i, t, img }. 받은 쪽이 다음을 부르면 앞 장면은 버린다 */
  async *frames(from = 0, to = this.N, step = 1, stop = {}) {
    if (!this.fast) { const half = .35 / this.rate; for (let i = from; i < to; i += step) { if (stop.aborted) return; await this.seek(this.list[i].t + half); yield { i, t: this.list[i].t, img: this.el }; } return; }
    const S = this.meta.samples, want = new Map(); let a = Infinity, b = 0;
    for (let i = from; i < to; i += step) { const s = this.list[i].s; want.set(Math.round(S[s].t * 1e6), i); a = Math.min(a, s); b = Math.max(b, s); }
    while (a > 0 && !S[a].key) a--;
    const out = [], read = this.reader ??= new Reader(this.file); let wake = null, oops = null, fed = false, done = false; const ring = () => { if (wake) { const w = wake; wake = null; w(); } };
    const D = new VideoDecoder({ output: f => { const i = want.get(f.timestamp) ?? want.get(f.timestamp + 1) ?? want.get(f.timestamp - 1); if (i === undefined || done) { f.close(); return; } out.push({ i, t: this.list[i].t, img: f }); ring(); }, error: e => { oops = e; ring(); } });
    const feed = async () => {
      for (let k = a; k <= b && !oops && !done; k++) {
        while ((out.length > 3 || D.decodeQueueSize > 8) && !oops && !done) { await wait(2); }
        if (oops || done) return;
        const s = S[k], data = await read.bytes(s.at, s.size); if (done || D.state !== 'configured') return;
        D.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: Math.round(s.t * 1e6), duration: 0, data }));
      }
      await D.flush(); fed = true; ring();
    };
    try {
      D.configure(this.config);
      feed().catch(e => { if (!done) { oops = oops || e; ring(); } });
      for (let got = 0; got < want.size;) {
        if (stop.aborted) return;
        if (!out.length) { if (oops) throw oops; if (fed) return; const w = new Promise(r => { wake = r; }), late = wait(12000).then(() => 'late'); if (await Promise.race([w, late]) === 'late' && !out.length && !oops) throw new Error('영상 풀이가 멈췄어요'); continue; }
        const f = out.shift(); got++;
        try { yield f; } finally { f.img.close(); }
      }
    } finally { done = true; for (const f of out) f.img.close(); if (D.state !== 'closed') try { D.close(); } catch { /* 이미 닫힘 */ } }
  }
  /* 한 장면만 꺼내 그린다 */
  async grab(i, to) { for await (const f of this.frames(i, i + 1)) return this.draw(f.img, to); throw new Error('장면을 꺼내지 못했어요'); }
  /* 재생 시각 → 장면 번호 */
  at(t) { const L = this.list; let a = 0, b = L.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (L[m].t <= t + 1e-3) a = m; else b = m - 1; } return a; }
  close() { if (this.el) { this.el.removeAttribute('src'); this.el.load(); } URL.revokeObjectURL(this.url); }
}
