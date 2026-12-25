/* 영상 위에 뼈대와 바의 길을 겹쳐 보여 준다. a = 저장해 둔 움직임 { fps, t0, W, H, px, near, e, knee, torso, vy } */
import { fin } from './num.js';
const { max, min, round, abs } = Math, MINT = '#6FEFC9', GOLD = '#FFCB52', DARK = '#17123A';

const I = { x: 'M6 6l12 12M18 6L6 18', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14' }, ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true"${n === 'play' ? ' class="fill"' : ''}><path d="${I[n]}"/></svg>`;
export function player(box, url, a, reps, j, done) {
  const el = document.createElement('div'); el.className = 'pl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '영상에 겹쳐 보기');
  el.innerHTML = `<button type="button" class="pl-x" aria-label="닫기">${ico('x')}</button><div class="pl-box"><video playsinline muted loop preload="auto"></video><canvas></canvas></div><div class="pl-ctl"><div class="pl-now"><div><span>무릎 각도</span><b>–</b></div><div><span>상체 숙임</span><b>–</b></div><div><span>속도(m/s)</span><b>–</b></div><div><span>반복</span><b>–</b></div></div><div class="pl-r"><button type="button" class="pl-p" aria-label="재생">${ico('play')}</button><input type="range" min="0" max="1000" value="0" aria-label="영상 위치"><button type="button" class="pl-s" aria-pressed="false">천천히</button></div></div>`;
  box.append(el);
  const v = el.querySelector('video'), cv = el.querySelector('canvas'), c = cv.getContext('2d'), N = [...el.querySelectorAll('.pl-now b')], bar = el.querySelector('input'), pp = el.querySelector('.pl-p'), slow = el.querySelector('.pl-s'), T = a.knee.length, bad = j.items.filter(i => i.st === 'check').flatMap(i => i.bad.map(n => [i.k, reps[n - 1]])); let end = false, hold = false;
  const hot = i => { const o = new Set(), q = round(a.fps / 6); for (const [k, r] of bad) { const [x, y] = { hips: [r.p, r.q], depth: [r.p - q, r.p + q], torso: [r.p - q, r.p + q], knee: [r.p - q, r.p + q], lock: [r.j - q, r.j + 2 * q], down: [r.i, r.pb] }[k] || [r.i, r.j]; if (i >= x && i <= y) o.add({ hips: 'torso', torso: 'torso', depth: 'leg', knee: 'leg', lock: 'leg' }[k] || 'bar'); } return o; };
  const draw = t => {
    const R = v.getBoundingClientRect(), B = cv.parentElement.getBoundingClientRect(), d = min(3, devicePixelRatio || 1); if (!R.width) return;
    if (cv.width !== round(R.width * d)) { cv.width = round(R.width * d); cv.height = round(R.height * d); } Object.assign(cv.style, { left: R.left - B.left + 'px', top: R.top - B.top + 'px', width: R.width + 'px', height: R.height + 'px' });
    const k = cv.width / a.W, i = max(0, min(T - 1, round((t - a.t0) * a.fps))), h = hot(i), r = reps.find(q => q.i <= i && i <= q.j), L = [0, 1, 2, 3].map(n => [a.px[i * 16 + n * 4] * k, a.px[i * 16 + n * 4 + 1] * k]);
    c.clearRect(0, 0, cv.width, cv.height); c.lineJoin = c.lineCap = 'round';
    const line = (q, col, w) => { c.strokeStyle = col; c.lineWidth = w * d; c.beginPath(); q.forEach(([x, y], n) => n ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
    if (a.near) { const s = r ? r.i : max(0, i - a.fps), q = []; for (let n = s; n <= i; n++) if (fin(a.near[n * 2])) q.push([a.near[n * 2] * k, a.near[n * 2 + 1] * k]); if (q.length > 1) { line(q, DARK, 5); line(q, h.has('bar') ? GOLD : '#fff', 2.4); } if (fin(a.near[i * 2])) { c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.6 * d; c.beginPath(); c.ellipse(a.near[i * 2] * k, a.near[i * 2 + 1] * k, a.e[2] * k, a.e[3] * k, 0, 0, 7); c.stroke(); } }
    if (L.every(q => fin(q[0]))) { line(L, DARK, 8); line(L.slice(1), h.has('leg') ? GOLD : MINT, 4.6); line(L.slice(0, 2), h.has('torso') ? GOLD : MINT, 4.6); for (const [x, y] of L) { c.fillStyle = DARK; c.strokeStyle = '#fff'; c.lineWidth = 2 * d; c.beginPath(); c.arc(x, y, 4.6 * d, 0, 7); c.fill(); c.stroke(); } }
    const u = a.vy ? a.vy[i] : NaN; N[0].textContent = fin(a.knee[i]) ? a.knee[i].toFixed(0) + '°' : '–'; N[1].textContent = fin(a.torso[i]) ? max(0, a.torso[i]).toFixed(0) + '°' : '–'; N[2].textContent = fin(u) ? (abs(u) < .03 ? '' : u > 0 ? '↑' : '↓') + abs(u).toFixed(2) : '–'; N[3].textContent = `${r ? r.n : reps.filter(q => q.j < i).length}/${reps.length}`;
    if (!hold && v.duration) bar.value = t / v.duration * 1000;
  };
  if (v.requestVideoFrameCallback) { const f = (_, m) => { if (end) return; draw(m.mediaTime); v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); } else { const f = () => { if (end) return; draw(v.currentTime); requestAnimationFrame(f); }; f(); }
  const sync = () => { pp.innerHTML = ico(v.paused ? 'play' : 'pause'); pp.setAttribute('aria-label', v.paused ? '재생' : '멈춤'); }, go = () => v.paused ? v.play().catch(() => {}) : v.pause();
  v.addEventListener('play', sync); v.addEventListener('pause', sync); v.addEventListener('click', go); pp.onclick = go; slow.onclick = () => { const s = v.playbackRate === 1; v.playbackRate = s ? .35 : 1; slow.setAttribute('aria-pressed', s); };
  bar.addEventListener('input', () => { hold = true; v.pause(); v.currentTime = bar.value / 1000 * (v.duration || 0); }); bar.addEventListener('change', () => { hold = false; });
  v.addEventListener('loadedmetadata', () => { v.currentTime = max(0, a.t0 + max(0, (reps[0] ? reps[0].i / a.fps : 0) - .4)); }); v.src = url; v.play().catch(() => {});
  const close = () => { if (end) return; end = true; v.pause(); v.removeAttribute('src'); v.load(); el.remove(); done(); }; el.querySelector('.pl-x').onclick = close; el.querySelector('.pl-x').focus();
  return close;
}
