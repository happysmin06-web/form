/* 화면과 흐름: 처음 → 원판 맞추기 → 적기 → 분석 → 결과 */
import { loadCV } from './cv.js';
import { Clip } from './video.js';
import { loadPose } from './pose.js';
import { run } from './run.js';
import { judge, naturalTorso, err } from './analyze.js';
import * as W from './words.js';
import { scenes } from './scene.js';
import { bars, flow, strip, trace } from './chart.js';
import { Marker } from './mark.js';
import { guess } from './guess.js';
import { player } from './play.js';
import { icons, emblem } from './icons.js';
import { sets, kv, mine, pack, unpack } from './store.js';
import { fin } from './num.js';

const V = '1.0.0', $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], app = $('#app'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), rich = s => s.split('**').map((x, i) => i % 2 ? `<b>${esc(x)}</b>` : esc(x)).join('');
const solo = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, day = d => { const [, m, x] = d.split('-').map(Number); return `${m}월 ${x}일`; };
if (solo) document.documentElement.classList.add('sa');
/* J = 지금 보고 있는 영상 하나의 일감 { clip, file, i, rings, none, ... } */
let J = null, film = null, busy = null, stale = false, leave = null;

/* ── 알림과 물음 ── */
let tt = 0; const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); };
function ask(title, text, yes, no = '취소', cls = 'del') {
  return new Promise(r => { const d = document.createElement('dialog'); d.innerHTML = `<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<button class="btn ${cls}" value="y">${esc(yes)}</button>${no ? `<button class="btn" value="n">${esc(no)}</button>` : ''}`; let ok = false; d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { ok = b.value === 'y'; d.close(); } }); d.addEventListener('close', () => { d.remove(); r(ok); }); document.body.append(d); d.showModal(); });
}

/* ── 화면 넘기기 ── */
const VIEWS = { home, mark, info, work, result, settings, guide, fail };
const state = (v, arg = null, d = 0) => ({ v, arg, d });
let here = state('home');
function show(s) { if (leave) { leave(); leave = null; } here = s; app.className = ''; scrollTo(0, 0); VIEWS[s.v](s.arg); }
function go(v, arg) { const s = state(v, arg, here.d + 1); history.pushState(s, ''); show(s); }
function swap(v, arg) { const s = state(v, arg, here.d); history.replaceState(s, ''); show(s); }
const back = () => history.back();
let jump = null; const land = (v, arg) => { jump = [v, arg]; if (here.d > 0) history.go(-here.d); else { jump = null; go(v, arg); } };                       // 처음 화면까지 되돌아간 다음 그 위에 연다
addEventListener('popstate', async e => {
  if (busy) { history.pushState(here, ''); if (await ask('분석을 멈출까요?', '지금까지 본 내용은 사라져요.', '멈추기', '계속하기')) { busy.aborted = true; } return; }
  const s = e.state || state('home'); if (jump && !s.d) { const [v, a] = jump; jump = null; here = s; if (v === 'home') show(s); else go(v, a); return; }
  if (['mark', 'info', 'work', 'fail'].includes(s.v) && !J) { history.back(); return; }
  show(s);
});
const paint = h => { app.innerHTML = `<div class="view">${h}</div>`; }, top = (t, right = '<span class="sp"></span>') => `<header class="top"><button class="ib" data-a="back" aria-label="뒤로">${icons.back}</button><h2>${esc(t)}</h2>${right}</header>`;
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const [f, x] = b.dataset.a.split(':'); (ACT[f] || (() => {}))(x, b, e); });
const ACT = { back, home: () => land('home'), pick: () => pickVideo('new'), open: id => go('result', id), settings: () => go('settings'), guide: () => go('guide') };

/* ── 영상 고르기 ── */
let want = 'new', wantFor = null; const pick = $('#pick');
function pickVideo(w, x = null) { want = w; wantFor = x; pick.value = ''; pick.click(); }
pick.addEventListener('change', () => { const f = pick.files && pick.files[0]; if (!f) return; if (want === 'film') replay(f, wantFor); else start(f); });
function start(file) { if (J && J.clip) J.clip.close(); J = { file, i: 0, rings: { near: null, far: null }, none: false }; film = null; warm(); go('mark'); }

/* ── 준비물: 영상 처리 부품과 관절 모델 ── */
const kit = { cv: null, pose: null, p: 0, err: null, on: new Set() };
async function warm() {
  const say = () => kit.on.forEach(f => f()); kit.err = null;
  try { kit.cv ??= await loadCV(new URL('./cv.wasm', import.meta.url)); kit.pose ??= await loadPose(p => { kit.p = p; say(); }); } catch (e) { kit.err = e; console.warn(e); }
  say(); return kit.pose;
}

/* ── 처음 화면 ── */
const LATER = '자세는 내 기준을 만든 뒤에 판정해요.', two = r => r.t.second && r.t.second !== LATER ? r.t.second : '', value = i => i.st === 'ok' && i.k === 'lock' ? '끝까지 폄' : i.st === 'ok' && i.k === 'redip' ? '없음' : W.value(i);
const title = r => ['스쿼트' + (r.kg ? ` ${r.kg}kg` : ''), r.set ? `${r.set}세트` : '', `${r.reps.length}회`].filter(Boolean).join(' · ');
async function home() {
  app.className = 'dock'; let all; try { all = await sets.all(); } catch { all = []; toast('저장한 분석을 읽지 못했어요'); }
  if (here.v !== 'home') return;
  const head = `<header class="top"><h1>자세</h1><button class="ib" data-a="settings" aria-label="설정">${icons.gear}</button></header>`, foot = `<div class="foot"><button class="btn go" data-a="pick">${icons.film}영상 고르기</button></div>`, m = mine(all);
  if (!all.length) { paint(`${head}<div class="hero">${emblem}<p>스쿼트 영상을 고르면<br>자세를 봐 드려요</p></div><section class="card"><ul class="tips">${tips()}</ul></section><p class="fine mid">영상은 휴대폰 밖으로 나가지 않아요.</p>${foot}`); return; }
  const r = all[0], pic = r.scenes && r.scenes[r.scenes.length - 1], ring = 2 * Math.PI * 22, prog = Math.min(1, m.sets / 2);
  paint(`${head}<button class="card last" data-a="open:${r.id}"><span><span class="when">${[day(r.d), r.kg ? r.kg + 'kg' : '', r.other ? '다른 사람' : r.set ? r.set + '세트' : ''].filter(Boolean).join(' · ')}</span><span class="big" style="display:block">${esc(r.t.cue ? r.t.cue.title : r.t.first)}</span><span class="sub">${esc(r.t.cue ? '다음에 이것 하나' : two(r))}</span></span><span class="pic">${pic ? pic.svg : emblem}</span></button>
  ${m.base ? '' : `<button class="card mine" data-a="guide"><svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="22" fill="none" stroke="var(--line)" stroke-width="6"/><circle cx="27" cy="27" r="22" fill="none" stroke="var(--mint)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(ring * prog).toFixed(1)} 200"${prog ? '' : ' opacity="0"'}/></svg><span><b>내 기준 ${Math.min(2, m.sets)}/2세트</b><span class="sub">가벼운 무게로 5회씩 2세트를 찍어 기준으로 고르면, 상체와 무릎도 내 평소와 비교해요.</span></span></button>`}
  ${all.length > 1 ? `<section class="rows"><h3>지난 분석</h3>${all.slice(1, 60).map(q => `<button class="row" data-a="open:${q.id}"><i class="${q.t.cue ? 'y' : q.other ? 'n' : ''}"></i><span><b>${esc(title(q))}</b><small>${q.other ? '다른 사람 영상' : q.base ? '내 기준 영상' : esc(q.t.cue ? q.t.cue.title : q.t.first.replace(/\.$/, ''))}</small></span><time>${day(q.d)}</time></button>`).join('')}</section>` : ''}${foot}`);
}
const tips = () => [['side', '옆이나 비스듬히 45° 자리에 두세요. 정면과 바로 뒤는 잴 수 없어요.'], ['whole', '머리부터 발끝, 바벨 원판까지 나오게 3m쯤 떨어져 찍어요.'], ['still', '무릎에서 골반 높이에 세워 두고, 1배 렌즈로 찍어요.'], ['clock', '시작하기 전과 끝난 뒤에 2초씩 멈춰 있어요.']].map(([i, s]) => `<li>${icons[i]}<span>${s}</span></li>`).join('');
function guide() { paint(`${top('찍는 법')}<section class="card"><ul class="tips">${tips()}</ul></section><section class="card"><h3>내 기준 만들기</h3><p class="sub">가볍게 다룰 수 있는 무게로 5회씩 2세트를 같은 자리에서 찍어요. 결과 화면 맨 아래에서 ‘내 기준으로 쓰기’를 누르면 돼요. 그다음부터는 상체와 무릎, 바의 움직임을 내 평소와 비교해요.</p></section><section class="card"><h3>보지 않는 것</h3><p class="sub">무릎이 안으로 모이는지, 허리가 말리는지, 통증이나 부상 위험은 영상으로 판단하지 않아요.</p></section>`); }

/* ── 원판 맞추기 ── */
async function mark() {
  app.className = 'dock'; const j = J; if (!j) return land('home');
  paint(`${top('원판 맞추기')}<p class="lead" id="lead">영상을 여는 중이에요</p><div class="scrub" hidden><input type="range" min="0" value="0" step="1" aria-label="원판이 잘 보이는 장면 고르기"><output></output></div><div class="stage" hidden></div><div class="seg" hidden><button class="chip" data-a="near" aria-pressed="true">가까운 원판</button><button class="chip" data-a="far" aria-pressed="false">먼 원판</button><button class="chip" data-a="none" aria-pressed="false">안 보여요</button></div><p class="fine" id="help" style="margin-top:10px"></p><div class="foot"><button class="btn go" data-a="next" disabled>다음</button></div>`);
  if (!j.clip) { try { j.clip = await Clip.open(j.file); } catch (e) { console.warn(e); if (J === j) { J = null; await ask(String(e.message || '영상을 열지 못했어요'), '사진 앱에서 재생되는 영상인지 확인해 주세요.', '확인', null, 'go'); land('home'); } return; } j.i = Math.round(j.clip.N * .4); }
  if (J !== j || here.v !== 'mark') return;
  const c = j.clip, box = $('.stage'), bar = $('.scrub input'), out = $('.scrub output'), lead = $('#lead'), help = $('#help'), next = $('[data-a=next]'); let alive = true, gone = false, seen = -1, mk = null, auto = !j.done; const busyTag = document.createElement('div'); busyTag.className = 'busy'; busyTag.hidden = true;
  const fit = () => { const h = Math.max(240, innerHeight - (box.getBoundingClientRect().top + scrollY) - 196), w = Math.min(app.clientWidth - 32, h * c.W / c.H); box.style.width = w + 'px'; box.style.height = w * c.H / c.W + 'px'; if (mk) mk.paint(); };
  const put = s => { busyTag.hidden = !s; busyTag.textContent = s || ''; }, say = () => {
    for (const [a, on] of [['near', !j.none && !!j.rings.near], ['far', !j.none && !!j.rings.far], ['none', j.none]]) { const b = $(`[data-a=${a}]`); b.setAttribute('aria-pressed', on); b.classList.toggle('now1', on && a === (mk && mk.on)); }
    lead.textContent = j.none ? '원판 없이 볼게요' : mk && mk.on === 'far' ? '먼 원판의 테두리에 고리를 맞춰 주세요' : j.sure ? '고리가 원판에 맞는지 확인해 주세요' : '가까운 원판의 테두리에 고리를 맞춰 주세요';
    help.textContent = j.none ? '길이는 키로 어림해요. 원판이 보이면 표시하는 쪽이 더 정확해요.' : mk && mk.on === 'far' ? '바 안쪽에서 보이는 면이에요. 표시하면 비스듬히 찍은 영상이 더 정확해져요. 한 번 더 누르면 지워요.' : '고리를 끌어서 옮기고, 노란 점을 끌어서 크기를 맞춰요. 바깥 면에 맞춰 주세요.'; next.disabled = !(j.none || j.rings.near);
  };
  $('.scrub').hidden = box.hidden = $('.seg').hidden = false; bar.max = c.N - 1; bar.value = j.i; const time = () => { out.textContent = c.list[+bar.value].t.toFixed(1) + '초'; }; time();
  mk = new Marker(box, c, j.rings, e => { if (e === 'touch') { gone = true; put(''); j.sure = false; } say(); }); box.append(busyTag); fit(); addEventListener('resize', fit); let line = Promise.resolve();
  const frame = async i => { if (seen === i) return; await c.grab(i); if (!alive) return; seen = i; mk.show(); }, want = i => line = line.catch(() => {}).then(() => alive && (i === null || +bar.value === i) ? frame(i ?? +bar.value) : 0).catch(e => { console.warn(e); toast('장면을 꺼내지 못했어요'); });
  bar.addEventListener('input', () => { gone = true; put(''); j.i = +bar.value; time(); want(j.i); });
  const rough = (e = .16) => { const r = c.H * e; return [c.W * .5, c.H * .4, r, r]; }, hands = [];
  ACT.near = () => { gone = true; j.none = false; if (!j.rings.near) mk.set('near', rough()); mk.pick('near'); say(); };
  ACT.far = () => { gone = true; j.none = false; if (!j.rings.near) mk.set('near', rough()); if (j.rings.far && mk.on === 'far') { mk.set('far', null); mk.pick('near'); } else { if (!j.rings.far) { const n = j.rings.near; mk.set('far', j.hint ? j.hint : [c.W - n[0], n[1], n[2] * .8, n[3] * .8]); } mk.pick('far'); } say(); };
  ACT.none = () => { gone = true; put(''); j.none = !j.none; if (j.none) { j.keep = { ...j.rings }; mk.set('near', null); mk.set('far', null); } else if (j.keep) { mk.set('near', j.keep.near); mk.set('far', j.keep.far); } say(); };
  ACT.next = () => { j.i = +bar.value; j.done = true; j.rings = { near: j.none ? null : mk.rings.near, far: j.none ? null : mk.rings.far }; if (!j.none && !j.rings.near) return; if (seen !== j.i) return; go('info'); };
  leave = () => { alive = false; kit.on.delete(tell); removeEventListener('resize', fit); hands.length = 0; };
  const tell = () => { if (!gone && auto && !kit.pose && !kit.err) put(kit.p < 1 ? `처음 한 번만 준비해요 ${Math.round(kit.p * 100)}%` : '준비하는 중'); if (kit.err) put(''); }; kit.on.add(tell);
  await want(j.i); if (!alive) return; if (!j.none && !j.rings.near) mk.set('near', rough()); say(); fit();
  if (!auto) return;
  /* 모델이 준비되면 몇 장면을 보고 원판 자리를 짐작한다. 사람이 먼저 만지면 그만둔다 */
  tell(); const D = await warm(); if (!alive || gone || !D) return put('');
  put('원판을 찾는 중'); let best = null;
  for (const q of [.4, .5, .3, .62, .2]) {
    if (gone || !alive) break; const i = Math.round((c.N - 1) * q); await (line = line.catch(() => {}).then(() => c.grab(i)).catch(() => {})); seen = -1; if (gone || !alive) break;
    try { D.begin(); const p = D.find(c.canvas, 1); if (!p) continue; const d = c.canvas.c.getImageData(0, 0, c.W, c.H).data, g = new Uint8Array(c.W * c.H); for (let k = 0; k < g.length; k++) g[k] = (d[k * 4] * 77 + d[k * 4 + 1] * 150 + d[k * 4 + 2] * 29) >> 8; const r = guess(p, g, c.W, c.H); if (!best || r.near.sure > best.r.near.sure) best = { r, i }; if (r.near.sure > .66) break; } catch (e) { console.warn(e); break; }
    await new Promise(r => setTimeout(r));
  }
  if (!alive) return; if (gone) { want(null); return; }
  put(''); if (best) { const { r, i } = best; j.sure = r.near.sure > .58; j.i = i; bar.value = i; time(); await want(i); if (!alive || gone) return; mk.set('near', j.sure ? r.near.e : r.near.at); if (r.flat < .93) { j.hint = r.far.sure > .55 ? r.far.e : r.far.at; if (r.far.sure > .58 && j.sure) mk.set('far', r.far.e); } } else await want(j.i);
  say();
}

/* ── 적기 ── */
const stepper = (id, v, u, step, lo, hi, dp = 1) => `<span class="step"><button data-a="step:${id},-${step}" aria-label="줄이기">−</button><label><input id="${id}" type="text" inputmode="decimal" value="${v ?? ''}" data-lo="${lo}" data-hi="${hi}" data-dp="${dp}" autocomplete="off"><span>${u}</span></label><button data-a="step:${id},${step}" aria-label="늘리기">+</button></span>`;
const val = id => { const e = $('#' + id); if (!e) return null; const x = parseFloat(String(e.value).replace(',', '.')); return fin(x) ? Math.min(+e.dataset.hi, Math.max(+e.dataset.lo, x)) : null; };
ACT.step = x => { const [id, s] = x.split(','), e = $('#' + id), v = val(id), n = (v ?? (+s > 0 ? +e.dataset.lo : +e.dataset.lo)) + (v === null ? 0 : +s); e.value = +Math.min(+e.dataset.hi, Math.max(+e.dataset.lo, n)).toFixed(+e.dataset.dp); };
async function info() {
  app.className = 'dock'; const j = J; if (!j || !j.clip) return land('home');
  const last = await kv.get('last', {}).catch(() => ({})), all = await sets.all().catch(() => []), me = await kv.get('me', {}).catch(() => ({})), m = j.clip.meta || {}, screen = m.screen || /screenrecording|화면 기록/i.test(j.file.name || ''), d = j.d || m.date || today();
  j.cropped = screen; const o = j.form || { kg: last.kg ?? '', set: all.filter(r => r.d === d && !r.other).length + 1, plate: last.plate ?? 45, stack: last.stack ?? 3, height: me.height ?? '', other: false, d };
  if (here.v !== 'info') return;
  const row = (t, s, c) => `<div class="f"><span>${t}${s ? `<small>${s}</small>` : ''}</span>${c}</div>`;
  paint(`${top('이번 세트')}<section class="card form">${row('무게', '', stepper('kg', o.kg, 'kg', 2.5, 0, 400))}${row('몇 세트째', '', stepper('set', o.set, '세트', 1, 1, 30, 0))}${row('찍은 날', '', `<input id="d" type="date" value="${o.d}" max="${today()}">`)}${row('다른 사람 영상', '내 기준과 비교하지 않아요', `<button class="sw" role="switch" aria-checked="${o.other}" aria-label="다른 사람 영상" data-a="sw"></button>`)}</section>
  <section class="card form">${j.none ? row('키', '원판이 없으면 키로 길이를 어림해요', stepper('height', o.height, 'cm', 1, 120, 220, 0)) : row('원판 지름', j.rings.far ? '비워 두면 바 길이로 구해요' : '가장 큰 원판. 큰 원판은 보통 45cm예요', stepper('plate', o.plate, 'cm', 1, 15, 60)) + row('원판 두께', '한쪽 원판을 모두 합쳐서', stepper('stack', o.stack, 'cm', 1, 1, 45))}</section>${screen ? '<p class="fine" style="margin:12px 4px 0">화면을 녹화한 영상이라 각도와 길이의 오차가 더 클 수 있어요.</p>' : ''}<div class="foot"><button class="btn go" data-a="run">분석하기</button></div>`);
  ACT.sw = (_, b) => b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true');
  const keep = () => { j.form = { kg: val('kg') || '', set: Math.round(val('set') || 1), plate: j.none ? o.plate : val('plate') ?? '', stack: j.none ? o.stack : val('stack') || 3, height: j.none ? val('height') ?? '' : o.height, other: $('[data-a=sw]').getAttribute('aria-checked') === 'true', d: $('#d').value || today() }; };
  ACT.run = () => { keep(); const f = j.form; if (j.none && !f.height) { toast('키를 적어 주세요'); $('#height').focus(); return; } kv.set('last', { kg: f.kg || undefined, plate: f.plate || undefined, stack: f.stack }).catch(() => {}); if (j.none) kv.set('me', { ...me, height: f.height }).catch(() => {}); go('work'); };
  leave = keep;
}

/* ── 분석 ── */
async function work() {
  const j = J; if (!j || !j.clip || !j.form) return land('home');
  const c = j.clip, f = j.form, stop = busy = { aborted: false }, w = Math.min(app.clientWidth - 32, Math.max(220, innerHeight - 400) * c.W / c.H);
  paint(`<div class="work"><header class="top"><span class="sp"></span><h2>분석하는 중</h2><button class="ib" data-a="stop" aria-label="멈추기">${icons.x}</button></header><div class="stage" style="width:${w}px;height:${w * c.H / c.W}px"><canvas></canvas></div><p class="pct"><span>0</span><small>%</small></p><div class="bar"><i></i></div><p class="sub" id="eta">준비하는 중이에요</p><p class="fine" style="margin-top:10px">화면을 켜 두세요. 다른 앱으로 가면 멈춰요.</p></div>`);
  ACT.stop = back; const cv = $('.stage canvas'), g = cv.getContext('2d'), k = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(w * k); cv.height = Math.round(w * c.H / c.W * k); c.grab(j.i).then(() => g.drawImage(c.canvas, 0, 0, cv.width, cv.height)).catch(() => {});
  const pct = $('.pct span'), bar = $('.bar i'), eta = $('#eta'); let lock = null, t0 = 0, slept = false; const hold = async () => { if (document.hidden) slept = true; try { if (!lock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { /* 화면 켜 두기를 못 쓰면 그대로 간다 */ } }; document.addEventListener('visibilitychange', hold); hold();
  const done = () => { busy = null; document.removeEventListener('visibilitychange', hold); if (lock) lock.release().catch(() => {}); };
  try {
    const tell = () => { if (!kit.pose) eta.textContent = `처음 한 번만 받아요. ${Math.round(kit.p * 100)}%`; }; kit.on.add(tell); const D = await warm(); kit.on.delete(tell);
    if (stop.aborted) { done(); return land('home'); }
    if (!D) throw Object.assign(new Error('분석에 필요한 파일을 받지 못했어요'), { how: '처음 한 번은 인터넷이 필요해요. 연결을 확인하고 다시 해 주세요.' });
    D.begin(); t0 = performance.now();
    const LIMB = [[11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [11, 13], [13, 15], [12, 14], [14, 16]], tick = (x, i, q) => {
      const s = (performance.now() - t0) / 1000, left = s / x - s; pct.textContent = Math.min(99, Math.floor(x * 100)); bar.style.width = x * 100 + '%'; eta.textContent = x < .04 || s < 1.5 ? '움직임을 따라가고 있어요' : left < 6 ? '거의 다 됐어요' : `${left < 60 ? `${Math.ceil(left / 5) * 5}초` : `${Math.floor(left / 60)}분 ${Math.ceil(left % 60 / 10) * 10}초`}쯤 남았어요`;
      g.drawImage(c.canvas, 0, 0, cv.width, cv.height); if (!q) return; const p = n => [q[n][0] * cv.width, q[n][1] * cv.height]; g.lineCap = 'round'; for (const [col, z] of [['#17123A', 6 * k], ['#6FEFC9', 3 * k]]) { g.strokeStyle = col; g.lineWidth = z; g.beginPath(); for (const [a, b] of LIMB) { g.moveTo(...p(a)); g.lineTo(...p(b)); } g.stroke(); }
    };
    const o = { near: j.none ? null : { e: j.rings.near, i: j.i }, far: j.none || !j.rings.far ? null : { e: j.rings.far, i: j.i }, plate: f.plate || null, stack: f.stack, height: f.height || null, cropped: j.cropped };
    let a; for (let n = 0; ; n++) {
      try {
        a = await run(c, kit.cv, D.find, o, tick, stop);
        if (a && a.ok && a.off < 2.5 && a.found > .7) D.sure();
        else if (a && D.fresh) { eta.textContent = '한 번 더 확인하고 있어요'; await c.grab(j.i); D.begin(); if (await D.check(c.canvas)) { D.begin(); t0 = performance.now(); continue; } }      // 관절이 몸 모형과 안 맞으면 그래픽 장치가 잘못 풀었을 수 있다
        break;
      } catch (e) {
        if (stop.aborted || n > 2) throw e; console.warn('다시', e);
        if (slept) slept = false; else if (c.fast) { c.fast = false; await c.player(); } else throw e;      // 다른 앱에 다녀와 끊겼으면 처음부터, 빠른 풀이가 안 되는 영상이면 재생기로 한 장면씩
        D.begin(); t0 = performance.now();
      }
    }
    if (!a) { done(); return land('home'); }
    if (!a.ok) { done(); j.why = a.why; j.how = null; return swap('fail'); }
    const all = await sets.all().catch(() => []), B = f.other ? null : mine(all).base, t = judge(a, B), s = W.tell(a.reps, t, B, f.other), pics = await scenes(c, a, t, s), F = x => x && Float32Array.from(x), one = a.reps.length === 1 ? trace(a, a.reps[0]) : null;
    const nat = a.reps.map(r => naturalTorso(a, r)).filter(fin), rec = { id: Date.now().toString(36), v: 1, made: new Date().toISOString(), d: f.d, kg: f.kg || null, set: f.set, other: f.other, base: false, plate: f.plate || null, stack: f.stack, none: j.none, file: { name: j.file.name, size: j.file.size, seconds: +c.seconds.toFixed(3) }, yaw: a.yaw, off: a.off, found: a.found, size: { by: a.scale, plate: a.view.plate, height: a.height, bar: a.barBy }, reps: a.reps, j: t, t: s, had: !!B, nat, notes: a.notes, doubt: a.doubt, scenes: pics, tr: one, anim: { fps: a.fps, t0: a.t0, W: c.W, H: c.H, px: F(a.px), near: F(a.paths.near), e: a.plates.near || null, knee: F(a.knee), torso: F(a.torso), vy: a.scaled ? F(a.vy) : null }, app: V };
    await sets.put(rec); done(); film = { id: rec.id, url: c.url }; j.rec = rec.id; navigator.storage?.persist?.().catch(() => {}); land('result', rec.id);
  } catch (e) { console.warn(e); done(); if (stop.aborted) return land('home'); j.why = e.how ? e.message : '분석을 끝내지 못했어요'; j.how = e.how || String(e.message || e); swap('fail'); }
}
function fail() { const j = J || {}; paint(`${top('')}<div class="hero" style="padding-top:26px">${emblem}<p>${esc(j.why || '분석을 끝내지 못했어요')}</p>${j.how ? `<p class="sub" style="font-size:15px;font-weight:400;margin-top:8px">${esc(j.how)}</p>` : ''}</div><section class="card"><ul class="tips">${tips()}</ul></section><div style="margin-top:20px"><button class="btn go" data-a="pick">다른 영상 고르기</button><button class="btn" data-a="again">원판부터 다시 맞추기</button></div>`); ACT.again = () => { J.done = false; land('mark'); }; }

/* ── 결과 ── */
async function result(id) {
  const r = await sets.get(id).catch(() => null); if (here.v !== 'result' || here.arg !== id) return; if (!r) { toast('지운 분석이에요'); return land('home'); }
  const R = r.reps, j = r.j, t = r.t, n = R.length, c = t.cue, k = t.look, I = Object.fromEntries(j.items.map(i => [i.k, i])), avg = q => { const x = R.map(e => e[q]).filter(fin); return x.length ? x.reduce((a, b) => a + b) / x.length : null; }, flag = [...new Set(j.items.filter(i => i.st === 'check').flatMap(i => i.bad))], U = (s, u) => `${s}<i>${u}</i>`;
  const big = []; if (n > 1) big.push([U(n, '회'), '반복']); const de = avg('depth'), v = avg('v'), up = avg('up'); if (de !== null) big.push([U(W.num(Math.abs(de)), 'cm'), de < 0 ? '무릎보다 위' : '무릎보다 아래']); if (v !== null) big.push([U(v.toFixed(2), 'm/s'), '평균 속도']); if (n > 1 && j.loss !== null) big.push([U(j.loss.toFixed(0), '%'), '속도 감소']); else if (up !== null) big.push([U(up.toFixed(1), '초'), '올라온 시간']);
  const head = c ? ['다음에 이것 하나', c.title, c.how, c.why] : r.other ? ['눈여겨볼 장면', k ? `맨 아래에서 ${k.h.toFixed(0)}cm 위가 고비예요` : '맨 아래 자세', k ? `올라오다 이 높이에서 ${k.v.toFixed(2)}m/s까지 느려졌어요.` : '점선보다 골반이 낮으면 깊이 기준을 넘은 거예요.', ''] : t.blind ? ['다음에', '안 가리는 자리에서 다시 찍기', '머리부터 발끝까지 보이고, 기구나 사람이 앞을 지나지 않는 자리가 좋아요.', ''] : r.had ? ['다음에', '이대로 한 번 더', '고칠 점을 새로 만들지 않아도 돼요.', ''] : ['다음에', '기준 영상 찍기', '가벼운 무게로 5회씩 2세트를 찍으면 내 평소 범위가 생겨요.', ''];
  const st = I.depth.st, all = await sets.all().catch(() => []), older = all.filter(q => !q.other && q.id !== id && q.d < r.d), prev = r.other ? null : older.find(q => q.kg && q.kg === r.kg) || older[0], vs = prev ? W.against({ ...prev, cue: prev.t.cue }, r, j) : [];
  const full = j.items.filter(i => i.st === 'check' || i.st === 'unsure').sort((a, b) => a.st === b.st ? 0 : a.st === 'check' ? -1 : 1), ok = j.items.filter(i => i.st === 'ok'), rest = j.items.filter(i => i.st === 'none'), miss = new Map(); for (const i of j.items) if (i.st === 'na') { const w = W.note(i, R); miss.set(w, [...(miss.get(w) || []), i.n]); }
  const cell = (i, s) => `<div><span>${esc(i.n)}</span><b>${esc(value(i))}</b>${s ? `<em>${esc(s)}</em>` : ''}</div>`, sp = W.speed(R, j), far = rest.some(i => i.far), e = q => err(q, r.yaw).toFixed(0), y = r.yaw, m = mine(all), fold = (a, b, h) => `<details class="card"><summary><span>${a}${b ? `<span class="fine">${b}</span>` : ''}</span></summary><div class="in">${h}</div></details>`;
  const size = { 원판: r.size.plate ? `원판(${(r.size.plate * 100).toFixed(0)}cm)` : '원판', '키(어림)': '키로 어림한 값' }[r.size.by], can = r.base || (!r.other && !t.blind && !r.doubt && fin(de) && n >= 3 && !['depth', 'redip', 'lock'].some(q => I[q].st === 'check'));      // 깊이나 끝자세가 모자란 세트는 기준이 될 수 없다
  paint(`${top(day(r.d))}
  ${r.doubt ? `<section class="card warn"><h3>다시 확인해 주세요</h3><p class="sub">${esc(r.doubt)}</p>${J && J.rec === id ? '<button class="txt" data-a="redo">원판 다시 맞추기</button>' : ''}</section>` : ''}
  <p class="sub">${esc(title(r))}${r.other ? ' · 다른 사람 영상' : r.base ? ' · 내 기준 영상' : ''}</p><h1 class="say"><span class="${st === 'ok' ? 'g' : st === 'check' ? 'y' : ''}">${esc(t.first)}</span>${two(r) ? `<br><span class="${t.hot ? 'y' : ''}">${esc(two(r))}</span>` : ''}</h1>
  ${big.length > 1 ? `<div class="kpi">${big.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>` : '<div style="height:16px"></div>'}
  <section class="card one"><small>${head[0]}</small><h2>${esc(head[1])}</h2><p>${esc(head[2])}</p><div class="fig">${r.scenes.map(s => `<figure><div class="pic">${s.svg}</div><figcaption>${esc(s.cap)}</figcaption></figure>`).join('')}</div>${head[3] ? `<p class="why">${esc(head[3])}</p>` : ''}<button class="btn" data-a="film" style="margin-top:14px">${icons.film}영상으로 보기</button></section>
  ${n > 1 && R.some(q => fin(q.v)) ? `<section class="card"><h3>올라오는 속도 <em>m/s</em></h3>${bars(R, flag)}${sp.map(s => `<p class="sub">${rich(s)}</p>`).join('')}${flag.length ? '<p class="key"><span><b class="y">노란 번호</b> 자세를 확인할 반복</span></p>' : ''}</section>` : r.tr && (fin(R[0].up) || fin(R[0].down)) ? `<section class="card"><h3>바 높이의 흐름${fin(R[0].rom) ? ` <em>위아래 ${R[0].rom.toFixed(0)}cm</em>` : ''}</h3>${flow(r.tr, R[0])}</section>` : ''}
  ${vs.length ? `<section class="card"><h3>지난번과 비교 <em>${day(prev.d)}</em></h3><div class="two">${vs.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div></section>` : ''}
  ${full.length || miss.size ? `<section class="card"><h3>${full.length ? '확인할 항목' : '재지 못한 항목'}</h3>${full.map(i => { const s = W.note(i, R); return `<div class="it"><div><b>${esc(i.n)}</b><span>${esc(W.value(i))}</span>${s ? `<em>${esc(s)}</em>` : ''}</div><div>${strip(i)}<span class="st ${i.st === 'check' ? '' : 'u'}">${W.STATE[i.st]}</span></div></div>`; }).join('')}${[...miss].map(([w, q]) => `<div class="it flat"><b>${esc(q.join(', '))}</b><em>${esc(w)}</em></div>`).join('')}${full.length ? `<p class="key"><span><i style="width:20px;height:8px;border-radius:3px;background:var(--mint);opacity:.4"></i>${r.had ? '평소 범위나 기준' : '기준 안'}</span><span><i style="width:8px;height:8px;border-radius:50%;background:#fff"></i>반복 하나</span></p>` : ''}</section>` : ''}
  <div class="sec" style="margin-top:12px">${ok.length ? fold('통과한 항목', `${ok.length}개`, `<div class="grid">${ok.map(i => cell(i, W.note(i, R) || W.usual(i))).join('')}</div>`) : ''}
  ${rest.length ? fold(far ? '비교하지 않은 값' : r.other ? '그 밖에 잰 값' : '내 기준이 생기면 판정할 값', '', `${far ? '<p class="fine" style="margin-bottom:10px">기준 영상과 찍은 각도가 달라서 비교하지 않았어요.</p>' : ''}<div class="grid">${rest.map(i => cell(i, i.k === 'torso' && r.nat.length && !r.other ? `내 몸 비율로 어림한 균형은 ${W.span(r.nat, 0, '°')}` : i.far ? null : W.note(i, R))).join('')}</div>`) : ''}
  ${fold('얼마나 믿을 수 있나', '', `<p class="fine">카메라는 ${Math.abs(y) < 8 ? '거의 정확한 옆' : `옆에서 ${Math.abs(y).toFixed(0)}° ${y > 0 ? '앞' : '뒤'}쪽`}에 있었고, ${r.found > .995 ? '모든' : (r.found * 100).toFixed(0) + '%의'} 장면에서 몸을 찾았어요. 뼈대와 관절은 평균 ${Math.max(1, Math.round(r.off))}cm쯤 차이 나요.${size ? ` 길이는 ${size} 기준이에요.` : ''}</p><p class="fine">상체 ${e('torso')}°, 무릎 ${e('knee')}°, 깊이 ${e('depth')}cm, 바 위치 ${e('drift')}cm보다 작은 차이는 오차일 수 있어 지적하지 않아요(cm는 임시값). 깊이는 관절의 가운데를 비교한 값이라 경기 판정과 몇 cm 다를 수 있어요.</p><p class="fine">상체는 똑바로 섰을 때가 0°, 무릎은 많이 굽힐수록 작은 각도예요. 무릎 모임, 허리 말림, 통증은 이 영상으로 판단하지 않았어요.</p>${r.notes.length ? `<p class="fine">${esc(r.notes.join(' '))}</p>` : ''}`)}</div>
  <div class="acts">${!can ? '' : m.base || r.base ? `<p class="mid" style="margin-bottom:8px"><button class="txt" data-a="base">${r.base ? '내 기준에서 빼기' : '내 기준에 더하기'}</button></p>` : '<button class="btn" data-a="base">내 기준으로 쓰기</button><p class="fine">가벼운 무게로 편하게 한 세트만 골라 주세요. 5회씩 2세트가 필요해요.</p>'}${r.other ? '' : '<button class="btn" data-a="odr">오르다에 넣을 파일</button><p class="fine">오르다에 자세 분석을 받는 기능이 생기면 넣을 수 있어요.</p>'}<p class="mid"><button class="txt no" data-a="del">이 분석 지우기</button></p></div>`);
  ACT.film = () => film && film.id === id ? roll(film.url, r) : pickVideo('film', r);
  ACT.redo = () => { J.done = true; land('mark'); };
  ACT.base = async () => { r.base = !r.base; try { await sets.put(r); } catch { r.base = !r.base; return toast('저장하지 못했어요'); } const q = mine(await sets.all()); toast(!r.base ? '기준에서 뺐어요' : q.base ? '내 기준이 생겼어요. 다음 분석부터 비교해요' : q.sets < 2 ? `기준 ${q.sets}/2세트예요` : `반복이 ${8 - q.reps}번 더 필요해요`); const s = scrollY; await result(id); scrollTo(0, s); };
  ACT.odr = () => share(`오르다 자세 분석 ${r.d}${r.set ? ` ${r.set}세트` : ''}.json`, JSON.stringify(W.oreuda(R, j, t, r), null, 1));
  ACT.del = async () => { if (!await ask('이 분석을 지울까요?', '지우면 되돌릴 수 없어요.', '지우기')) return; try { await sets.del(id); toast('지웠어요'); land('home'); } catch { toast('지우지 못했어요'); } };
}
const roll = (url, r) => { const close = player(document.body, url, r.anim, r.reps, r.j, () => { leave = null; }, icons); leave = close; };
/* 지난 분석: 같은 영상을 다시 고르면 저장해 둔 뼈대를 겹쳐 보여 준다 */
function replay(file, r) { const url = URL.createObjectURL(file), v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.onloadedmetadata = () => { if (Math.abs(v.duration - r.file.seconds) > .35) { URL.revokeObjectURL(url); toast('분석한 영상과 길이가 달라요. 같은 영상을 골라 주세요'); return; } film = { id: r.id, url }; roll(url, r); }; v.onerror = () => { URL.revokeObjectURL(url); toast('영상을 열지 못했어요'); }; v.src = url; }

/* ── 파일 내보내기 ── */
async function share(name, text) {
  const f = new File([text], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') toast('보내지 못했어요'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ── 설정 ── */
async function settings() {
  const me = await kv.get('me', {}).catch(() => ({})), last = await kv.get('last', {}).catch(() => ({})), all = await sets.all().catch(() => []), m = mine(all); if (here.v !== 'settings') return;
  paint(`${top('설정')}<section class="card form"><div class="f"><span>키<small>원판이 안 보일 때, 그리고 결과를 확인할 때 써요</small></span>${stepper('height', me.height ?? '', 'cm', 1, 120, 220, 0)}</div><div class="f"><span>원판 지름<small>자주 쓰는 큰 원판</small></span>${stepper('plate', last.plate ?? 45, 'cm', 1, 15, 60)}</div></section>
  <section class="card"><h3>내 기준</h3><p class="sub">${m.base ? `${m.sets}세트, ${m.reps}회로 만들었어요. 자세를 크게 바꾸면 새로 찍어 바꿔 주세요.` : `지금 ${m.sets}세트, ${m.reps}회예요. 5회씩 2세트가 있어야 비교할 수 있어요.`}</p><button class="txt" data-a="guide">찍는 법 보기</button></section>
  <section class="card"><h3>백업</h3><p class="sub">분석 ${all.length}개와 설정을 파일 하나로 저장해요. 영상은 들어 있지 않아요.</p><button class="btn" data-a="save" style="margin-top:12px"${all.length ? '' : ' disabled'}>백업 저장</button><button class="btn" data-a="load">백업 가져오기</button></section>
  <p class="fine mid" style="margin-top:20px">영상은 휴대폰 밖으로 나가지 않아요.<br>자세 ${V}</p>`);
  const keep = () => { const h = val('height'), p = val('plate'); kv.set('me', { ...me, height: h ?? undefined }).catch(() => {}); kv.set('last', { ...last, plate: p ?? undefined }).catch(() => {}); }; leave = keep;
  ACT.save = async () => { keep(); share(`자세 백업 ${today()}.json`, pack({ app: '자세', v: 1, at: new Date().toISOString(), me: await kv.get('me', {}), last: await kv.get('last', {}), sets: await sets.all() })); };
  ACT.load = () => { $('#load').value = ''; $('#load').click(); };
}
$('#load').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; if (!f) return; let o = null; try { o = unpack(await f.text()); } catch { /* 아래에서 알린다 */ } if (!o) return toast('자세 앱의 백업 파일이 아니에요');
  const have = new Set((await sets.all()).map(r => r.id)), add = o.sets.filter(r => !have.has(r.id)); if (!add.length) return toast('새로 가져올 분석이 없어요');
  if (!await ask(`분석 ${add.length}개를 가져올까요?`, '지금 있는 분석은 그대로 두고 없는 것만 더해요.', '가져오기', '취소', 'go')) return;
  try { for (const r of add) await sets.put(r); const me = await kv.get('me', {}); if (!me.height && o.me && o.me.height) await kv.set('me', { ...me, height: o.me.height }); toast('가져왔어요'); leave = null; settings(); } catch { toast('저장 공간이 모자라 모두 가져오지 못했어요'); }
});

/* ── 홈 화면에 넣는 법 ── */
function install() {
  paint(`<div class="hero" style="padding-top:30px">${emblem}<p style="font-size:28px">홈 화면에 넣어 주세요</p></div><p class="sub" style="text-align:center">홈 화면 아이콘으로 열면 앱처럼 쓸 수 있어요. 분석 기록은 그 앱 안에 저장돼요.</p><ol class="steps"><li><span>사파리에서 <b>공유</b> 단추를 눌러요.</span></li><li><span><b>홈 화면에 추가</b>를 눌러요.</span></li><li><span>홈 화면의 <b>자세</b> 아이콘으로 열어요.</span></li></ol><button class="btn" data-a="here">이 브라우저에서 그냥 쓰기</button>`);
  ACT.here = () => { try { sessionStorage.setItem('here', '1'); } catch { /* 괜찮다 */ } show(state('home')); };
}

/* ── 새 판: 쉬고 있을 때만 바꿔 연다 ── */
const fresh = () => { if (stale && !busy && !J && here.v === 'home' && !document.querySelector('dialog')) location.reload(); };
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw'))) { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').then(r => { document.addEventListener('visibilitychange', () => { if (!document.hidden) { r.update().catch(() => {}); fresh(); } }); }).catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { stale = true; fresh(); } }); }

history.replaceState(state('home'), '');
let skip = false; try { skip = sessionStorage.getItem('here') === '1'; } catch { /* 괜찮다 */ }
if (!solo && !skip && /iPhone|iPad|iPod/.test(navigator.userAgent)) install(); else show(state('home'));
