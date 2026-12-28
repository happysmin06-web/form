/* 스쿼트 영상을 휴대폰 안에서 바로 잰다. 결과는 클로드가 넣는 것과 같은 모양(fb.js)이다.
   관절 모델과 라이브러리(45MB)는 처음 한 번만 받는다. 영상은 저장하지 않고 밖으로 보내지도 않는다 */
import { loadCV } from '../src/cv.js';
import { Clip } from '../src/video.js';
import { loadPose } from '../src/pose.js';
import { run } from '../src/run.js';
import { judge, baseline, err } from '../src/analyze.js';
import { scenes } from '../src/scene.js';
import { player } from '../src/play.js';
import * as W from '../src/words.js';
import { fin } from '../src/num.js';

const kit = { cv: null };
/* 부품과 모델을 준비한다. tell(0~1) */
export async function ready(tell = () => {}) { kit.cv ??= await loadCV(new URL('../src/cv.wasm', import.meta.url)); return loadPose(tell); }
export { Clip };

const LIMB = [[11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [11, 13], [13, 15], [12, 14], [14, 16]], LATER = '자세는 내 기준을 만든 뒤에 판정해요.';
const mean = x => x.length ? x.reduce((a, b) => a + b) / x.length : null, plain = s => s.replace(/\*\*/g, '');

/* 영상 하나를 잰다. o = { height 키, bare 맨몸인지, past: 지난 분석들의 잰 값, tell(얼마나, 말), paint(화면, 관절), stop }.
   { doc: 분석 문서의 앞부분, files: [[이름, 그림]] }를 돌려준다. 멈췄으면 null, 못 쟀으면 why가 있는 오류 */
export async function scan(clip, o) {
  const no = (why, how) => Object.assign(new Error(why), { why, how }), { tell, stop } = o;
  let D; try { D = await ready(p => tell(0, p < 1 ? `처음 한 번만 받아요. ${Math.round(p * 100)}%` : '준비하는 중이에요')); } catch (e) { console.warn(e); throw no('분석에 필요한 파일을 받지 못했어요', '처음 한 번은 인터넷이 필요해요(45MB). 연결을 확인하고 다시 해 주세요.'); }
  if (stop.aborted) return null;
  let t0 = performance.now(), slept = false, a = null; const away = () => { if (document.hidden) slept = true; }; document.addEventListener('visibilitychange', away); D.begin();
  const tick = (x, i, q) => { const s = (performance.now() - t0) / 1000, left = s / x - s; tell(x, x < .04 || s < 1.5 ? '움직임을 따라가고 있어요' : left < 6 ? '거의 다 됐어요' : `${left < 60 ? `${Math.ceil(left / 5) * 5}초` : `${Math.floor(left / 60)}분 ${Math.ceil(left % 60 / 10) * 10}초`}쯤 남았어요`); o.paint(clip.canvas, q); };
  try {
    for (let n = 0; ; n++) try {
      a = await run(clip, kit.cv, D.find, { near: null, far: null, height: o.height, cropped: !!(clip.meta && clip.meta.screen) }, tick, stop); if (!a) return null;
      if (a.ok && a.off < 2.5 && a.found > .7) D.sure(); else if (D.fresh) { tell(.99, '한 번 더 확인하고 있어요'); await clip.grab(Math.round(clip.N * .4)); D.begin(); if (await D.check(clip.canvas)) { D.begin(); t0 = performance.now(); continue; } }      // 관절이 몸 모형과 안 맞으면 그래픽 장치가 잘못 풀었을 수 있다
      break;
    } catch (e) {
      if (stop.aborted) return null; if (n > 2) throw e; console.warn('다시', e);
      if (slept) slept = false; else if (clip.fast) { clip.fast = false; await clip.player(); } else throw e;      // 다른 앱에 다녀와 끊겼으면 처음부터, 빠른 풀이가 안 되는 영상이면 재생기로 한 장면씩
      D.begin(); t0 = performance.now();
    }
  } finally { document.removeEventListener('visibilitychange', away); }
  if (!a.ok) throw no(a.why, '머리부터 발끝까지 나오게, 옆이나 비스듬히 45° 자리에서 찍어 주세요.');
  const R = a.reps, n = R.length, sets = (o.past || []).filter(p => p && p.reps && p.reps.length), B = sets.length >= 2 && sets.reduce((s, p) => s + p.reps.length, 0) >= 8 ? baseline(sets.map(back)) : null, j = judge(a, B); j.items = j.items.filter(i => i.k !== 'drift');      // 바가 없으니 바가 쏠렸는지는 보지 않는다
  const t = W.tell(R, j, B), avg = k => mean(R.map(r => r[k]).filter(fin));
  const big = [], de = avg('depth'), dn = avg('down'), up = avg('up'), flag = [...new Set(j.items.filter(i => i.st === 'check').flatMap(i => i.bad))].sort((x, y) => x - y), c = t.cue; if (n > 1) big.push([String(n), '회', '반복']); if (de !== null) big.push([W.num(Math.abs(de)), 'cm', de < 0 ? '무릎보다 위' : '무릎보다 아래']); if (dn !== null) big.push([dn.toFixed(1), '초', '내려간 시간']); if (n > 1 && j.loss !== null) big.push([j.loss.toFixed(0), '%', '속도 감소']); else if (up !== null) big.push([up.toFixed(1), '초', '올라온 시간']);
  const num = j.items.map(i => { const w = i.st === 'ok' ? W.note(i, R) || W.usual(i) : i.st === 'none' && !i.far ? null : W.note(i, R), x = mean(i.x.filter(fin)); return { n: i.n, v: i.st === 'na' ? '–' : W.value(i), ...(w ? { w } : {}), st: i.st === 'none' ? 'info' : i.st, ...(x === null ? {} : { x: +x.toFixed(2) }) }; });
  const y = a.yaw, e = k => err(k, y).toFixed(0), sp = W.speed(R, j).map(plain), pics = await scenes(clip, a, j, t), F = x => x && Float32Array.from(x), v = R.map(r => fin(r.v) ? +r.v.toFixed(3) : null);
  const doc = {
    t: t.first, ...(t.second && t.second !== LATER ? { t2: t.second } : {}), ...(c ? { fix: t.cues.slice(0, 5).map(q => ({ t: q.title, how: o.bare ? q.how.replace(/^무게를 (조금 )?낮추고, /, '') : q.how, what: q.why })) } : t.blind ? { next: '안 가리는 자리에서 다시 찍기', nextHow: '머리부터 발끝까지 보이고, 기구나 사람이 앞을 지나지 않는 자리가 좋아요.' } : B ? {} : { nextHow: '두 세트가 모이면 상체와 무릎도 내 평소와 비교해요.' }),
    ...(big.length > 1 ? { big } : {}), num, ...(v.filter(fin).length > 1 ? { rep: { n: '올라오는 속도', u: 'm/s', v, bad: flag, ...(sp.length ? { w: sp.join(' ') } : {}) } } : {}), pics: pics.map((p, i) => ({ f: `${i + 1}.jpg`, c: p.c, ...(p.x ? { x: p.x } : {}) })), film: 1, src: 'app',
    trust: `휴대폰이 스스로 잰 값이에요. 카메라는 ${Math.abs(y) < 8 ? '거의 정확한 옆' : `옆에서 ${Math.abs(y).toFixed(0)}° ${y > 0 ? '앞' : '뒤'}쪽`}에 있었고, ${a.found > .995 ? '모든' : (a.found * 100).toFixed(0) + '%의'} 장면에서 몸을 찾았어요. 길이와 속도는 키로 어림했어요. 상체 ${e('torso')}°, 무릎 ${e('knee')}°, 깊이 ${e('depth')}cm보다 작은 차이는 오차일 수 있어 지적하지 않아요. 무릎 모임, 허리 말림, 통증은 판단하지 않았어요.${a.doubt ? ' ' + a.doubt : ''}${a.notes.length ? ' ' + a.notes.join(' ') : ''}`,
    raw: { yaw: a.yaw, reps: R.map(r => Object.fromEntries(['n', 'depth', 'torso', 'knee', 'hips', 'drift', 'down', 'redip', 'lock', 'v'].map(k => [k, fin(r[k]) ? +(+r[k]).toFixed(4) : null]))) },
  };
  const film = { seconds: +clip.seconds.toFixed(3), a: { fps: a.fps, t0: a.t0, W: clip.W, H: clip.H, px: F(a.px), knee: F(a.knee), torso: F(a.torso), vy: a.scaled ? F(a.vy) : null }, reps: R.map(({ n, i, p, pb, pe, q, j }) => ({ n, i, p, pb, pe, q, j })), items: j.items.map(i => ({ k: i.k, st: i.st, bad: i.bad })) };
  return { doc, files: [...pics.map((p, i) => [`${i + 1}.jpg`, p.b]), ['film', new Blob([JSON.stringify(film, (k, v) => v instanceof Float32Array ? { f32: b64(v) } : v)], { type: 'application/json' })]] };
}
/* 적어 둔 지난 값: 빈 칸(null)을 재지 못한 값(NaN)으로 되돌린다 */
const back = p => ({ yaw: p.yaw, reps: p.reps.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === null ? NaN : v]))) });
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };

/* 관절을 선으로 잇는다(분석하는 동안 보여 주는 그림) */
export function bones(g, q, w, h) { const p = n => [q[n][0] * w, q[n][1] * h]; g.lineCap = 'round'; for (const [col, z] of [['#17120f', w / 60], ['#6FEFC9', w / 120]]) { g.strokeStyle = col; g.lineWidth = z; g.beginPath(); for (const [a, b] of LIMB) { g.moveTo(...p(a)); g.lineTo(...p(b)); } g.stroke(); } }

/* 저장해 둔 뼈대를 영상에 겹쳐 튼다. file = 방금 고른 영상, blob = 저장해 둔 움직임 */
export async function film(file, blob, done) {
  const o = JSON.parse(await blob.text(), (k, v) => v && typeof v === 'object' && typeof v.f32 === 'string' ? new Float32Array(Uint8Array.from(atob(v.f32), c => c.charCodeAt(0)).buffer) : v), url = URL.createObjectURL(file), v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.playsInline = true;
  const s = await new Promise(r => { v.onloadedmetadata = () => r(v.duration); v.onerror = () => r(null); setTimeout(() => r(null), 9000); v.src = url; }); v.removeAttribute('src');
  if (s === null || Math.abs(s - o.seconds) > .35) { URL.revokeObjectURL(url); return s === null ? '영상을 열지 못했어요' : '분석한 영상과 길이가 달라요. 같은 영상을 골라 주세요'; }
  player(document.body, url, o.a, o.reps, { items: o.items }, () => { URL.revokeObjectURL(url); done && done(); }); return null;
}
