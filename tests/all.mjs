/* 정답을 아는 움직임을 넣고 결과를 비교한다: node tests/all.mjs */
import fs from 'node:fs';
import { Cam, Scene, shoot, lines, plain, gym } from './sim.mjs';
import { measure, judge, baseline, dropRepeats, naturalTorso } from '../src/analyze.js';
import * as W from '../src/words.js';
import { loadCV, robust, move } from '../src/cv.js';
import { Tracker, refine, find } from '../src/plate.js';
import { Shake, steady, untwist, repeats, regrid } from '../src/motion.js';
import { verticals } from '../src/lines.js';
import { bars, flow, strip } from '../src/chart.js';
import { dice, lowpass, rank, pct } from '../src/num.js';

let good = 0, bad = 0; const ok = (n, c, x = '') => { if (c) good++; else bad++; console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : JSON.stringify(x)); };
const go = (rs, cam = Cam(), { scene, seed, m = {}, ...k } = {}) => { const s = scene || plain(rs, k.fps || 60), { d, T } = shoot(s, cam, { seed, ...k }); return [measure({ ...d, lines: lines(cam), ...m }), T, d]; }, near = (a, T, k, t) => a.reps.length === T.length && Math.max(...a.reps.map((r, i) => Math.abs(r[k] - T[i][k]))) < t, val = (a, ...ks) => ks.map(k => a.reps.map(r => +(r[k] ?? NaN).toFixed(1))), I = (j, k) => j.items.find(i => i.k === k);

/* 1. 어느 쪽에서 찍어도 정답에 가깝다 */
for (const [nm, c, k] of [['옆', {}, {}], ['앞 45°', { yaw: 45 }, {}], ['뒤 45°', { yaw: -45 }, {}], ['뒤 52° 가까이서', { yaw: -52, dist: 2.6 }, {}], ['왼쪽을 보는 자세', {}, { mirror: true }], ['휴대폰이 2° 기울고 8° 위를 봄', { roll: 2, pitch: 8, h: .4 }, {}]]) {
  const [a, T] = go([{}, { ex: 8 }, { up: 1.4 }], Cam(c), k);
  ok(`${nm}: 3회, 깊이 2cm · 상체 2.5° · 무릎 4° 안`, near(a, T, 'depth', 2) && near(a, T, 'torso', 2.5) && near(a, T, 'knee', 4), [a.why, ...val(a, 'depth', 'torso', 'knee'), T.map(t => t.depth)]);
  ok(`${nm}: 바 거리 3cm · 쏠림 2cm · 엉덩이 2.5° 안, 각도 4° 안`, near(a, T, 'rom', 3) && near(a, T, 'drift', 2) && near(a, T, 'hips', 2.5) && Math.abs(a.yaw - (c.yaw || 0)) < 4, [a.yaw, ...val(a, 'rom', 'drift', 'hips')]);
}
{ const [a] = go([{}, {}], Cam({ yaw: 88 })); ok('정면 영상은 재지 않고 이유를 말함', !a.ok && a.why.includes('정면'), a.why); }

/* 2. 헬스장에서 벌어지는 일 */
for (const [nm, c] of [['옆', {}], ['뒤 45°', { yaw: -45 }]]) { const [a, T] = go(null, Cam(c), { scene: gym([{}, { up: 1.3 }, { ex: 12 }]) }); ok(`걸어가서 꺼내고 · 걸고 · 원판 줍고 · 돌아오기(${nm}): 스쿼트만 3회`, a.reps.length === 3 && near(a, T, 'depth', 2), [a.reps.length, a.why]); }
{ const [a, T] = go([{ pause: 1.5 }, { pause: 1.5 }]); ok('맨 아래에서 멈추면 멈춘 시간을 따로 잼', a.reps.every(r => r.hold > 1.2 && r.hold < 2.1) && near(a, T, 'up', .35), val(a, 'hold', 'up')); }
const cut = (from, to) => { const s = plain([{}, {}, {}]); s.F = s.F.slice(from, to); s.marks = from ? s.marks.map(m => m.map(x => x - from)) : s.marks; return measure(shoot(s, Cam()).d); };
{ const a = cut(225), r = a.reps[0]; ok('맨 아래에서 시작한 영상: 첫 반복은 올라오는 부분만', a.reps.length === 3 && r.cut0 && Number.isNaN(r.down) && r.v > .3, val(a, 'down', 'v')); }
{ const a = cut(258); ok('올라오는 중에 시작한 영상: 그 반복은 세지 않음', a.reps.length === 2, a.reps.length); }
{ const a = cut(0, -162), r = a.reps[2]; ok('마지막에 올라오다 끊긴 영상: 속도는 비워 둠', a.reps.length === 3 && r.cut1 && Number.isNaN(r.v) && Number.isFinite(r.depth), val(a, 'v', 'depth')); }
{ const [a] = go([{}, {}, {}], Cam(), { hide: [7.1, 7.7], seed: 4 }), r = a.reps[1]; ok('맨 아래가 가려진 반복: 횟수와 속도는 남기고 깊이는 비움', a.reps.length === 3 && Number.isNaN(r.depth) && r.no.depth === 'hidden' && Number.isFinite(r.v) && a.reps[0].depth > 3, val(a, 'depth', 'v')); }
{ const { d, T } = shoot(plain([{}, {}, {}]), Cam(), { seed: 5 }); for (let t = 405; t < 425; t++) for (let j = 0; j < 33; j++) { d.p[(t * 33 + j) * 2] += 160; d.p[(t * 33 + j) * 2 + 1] -= 90; } const a = measure(d); ok('다른 사람에게 옮겨 붙은 장면은 버리고 다시 맞춤', near(a, T, 'depth', 2) && near(a, T, 'torso', 3) && a.dropped > 0, [a.dropped, ...val(a, 'depth')]); }
{ const { d } = shoot(plain([{ th: 35, al: 14, be: 8 }, { th: 35, al: 14, be: 8 }]), Cam(), { seed: 6 }); ok('무릎을 거의 굽히지 않는 반동은 스쿼트로 세지 않음', !measure(d).ok); }
{ const { d } = shoot(plain([{}, {}]), Cam(), { seed: 7 }); for (let i = 1; i < d.p.length; i += 2) d.p[i] += 560; const a = measure(d); ok('발이 화면 밖: 이유를 말함', !a.ok && a.why.includes('발'), a.why); }
{ const [a, T] = go([{}, {}], Cam(), { fps: 30 }); ok('30장/초 영상', near(a, T, 'depth', 2) && near(a, T, 'rom', 2), val(a, 'depth', 'rom')); }
{ const [a] = go(Array(12).fill({})); ok('12회 세트', a.reps.length === 12, a.reps.length); }
{ const { d } = shoot(new Scene().hold(6), Cam()), a = measure(d); ok('서 있기만 한 영상: 이유를 말함', !a.ok && a.why.includes('반복'), a.why); d.p.fill(NaN); const b = measure(d); ok('사람이 없는 영상: 이유를 말함', !b.ok && b.why.includes('몸'), b.why); }
{ const { d, T } = shoot(plain([{}, {}, {}]), Cam({ yaw: 35 }), { seed: 3, swap: .25 }), n = untwist(d.p, d.v), a = measure({ ...d, lines: lines(Cam({ yaw: 35 })) }); ok('왼쪽 다리와 오른쪽 다리가 가끔 바뀌어도 되돌림', n > 20 && near(a, T, 'depth', 2), [n, a.why, ...val(a, 'depth')]); }
{ const { d, T } = shoot(plain([{}, {}, {}]), Cam(), { seed: 21 }); d.nearPath.fill(NaN, 700); const a = measure({ ...d, lines: lines(Cam()) }), r = a.reps[2]; ok('원판을 중간에 놓치면 뒤의 반복은 골반으로 시각을 잼', a.reps.length === 3 && Math.abs(r.up - a.reps[0].up) < .3 && Math.abs(r.depth - T[2].depth) < 2 && Number.isNaN(r.drift), val(a, 'up', 'depth', 'drift')); }

/* 3. 모르는 것은 지어내지 않는다 */
{ const [a, T] = go([{}, {}, {}], Cam({ yaw: -45 }), { seed: 8 }); ok('두 원판이 보이면 지름을 몰라도 바 길이로 구함(45cm ± 2)', Math.abs(a.view.plate * 100 - 45) < 2 && near(a, T, 'depth', 2), a.view.plate); const [b] = go([{}, {}, {}], Cam({ yaw: -45 }), { seed: 8, m: { plateCm: 35 } }); ok('지름을 틀리게 넣으면(35cm) 어긋난다고 알림', b.view.plateError > .05 || !(b.height > 128 && b.height < 208) || Math.abs(b.height / 175 - 1) > .13, [b.view.plateError, b.height]); }
{ const { d, T } = shoot(plain([{}, {}, {}]), Cam()); delete d.near; delete d.nearPath; const a = measure(d), b = measure({ ...d, heightCm: 100 * (.41 + .42) / .485 }); ok('원판도 키도 모르면 cm와 m/s는 비움, 각도는 잼', a.ok && a.reps.every(r => Number.isNaN(r.depth) && Number.isNaN(r.v) && Number.isFinite(r.torso))); ok('키를 알면 cm를 어림', near(b, T, 'depth', 2) && near(b, T, 'rom', 4), val(b, 'depth', 'rom')); }
{ const { d } = shoot(plain([{}, {}, {}]), Cam()); for (let i = 0; i < d.v.length; i += 33) for (const j of [28, 30, 32]) d.v[i + j] = .1; const a = measure(d); ok('발목이 가려지면 깊이는 측정 불가', I(judge(a), 'depth').st === 'na'); }

/* 4. 판정 */
const base = baseline([1, 2].map(seed => go([-1, 0, .5, 1, -.5].map(e => ({ th: 98 + e, be: 40 + e / 2, down: 1.8 + e / 20, ex: 2 + e })), Cam(), { seed })[0])), J = (rs, b = base, k = {}, cam = Cam()) => { const [a] = go(rs, cam, k); return [judge(a, b), a]; }, st = (rs, k, seed, b) => I(J(rs, b, { seed })[0], k);
ok('기준 영상 10회로 내 범위를 만듦', base.n === 10 && ['torso', 'knee', 'hips', 'drift', 'down', 'depth'].every(k => base[k]), base);
{ const [j] = J([{ ex: 2 }, { up: 1.2, ex: 2 }, { up: 1.3, ex: 2 }, { up: 1.4, ex: 3 }, { up: 1.5, ex: 2 }], base, { seed: 5 }); ok('평소와 같은 세트: 지적 없음', j.items.every(i => i.st === 'ok'), j.items.filter(i => i.st !== 'ok')); ok('속도 감소 27% 안팎', j.loss > 20 && j.loss < 33 && j.fast === 1, j.loss); }
ok('얕은 스쿼트: 깊이 확인 필요', st([{ th: 80, al: 26 }, { th: 80, al: 26 }, { th: 80, al: 26 }], 'depth', 6).st === 'check');
ok('기준에 걸친 깊이: 불확실', st([{ th: 91 }, { th: 91 }, { th: 91 }], 'depth', 7, null).st === 'unsure');
{ const q = st([{ ex: 2 }, { ex: 2 }, { ex: 3 }, { ex: 17 }, { ex: 19 }], 'hips', 8); ok('엉덩이가 먼저: 4·5회째를 짚음', q.st === 'check' && String(q.bad) === '4,5', q); }
ok('한 번뿐이면 불확실', st([{ ex: 2 }, { ex: 2 }, { ex: 3 }, { ex: 17 }, { ex: 2 }], 'hips', 9).st === 'unsure');
{ const q = st([{}, { dip: .35, up: 2 }, { dip: .35, up: 2 }], 'redip', 10); ok('올라오다 다시 내려가면 짚음', q.st === 'check' && String(q.bad) === '2,3', q); }
{ const q = st([{}, { lk: 26 }, { lk: 26 }], 'lock', 11); ok('끝에서 무릎을 덜 펴면 짚음', q.st === 'check' && String(q.bad) === '2,3', q); }
ok('상체를 많이 숙이면 짚음', st([{ be: 54 }, { be: 55 }, { be: 54 }], 'torso', 12).st === 'check');
ok('너무 빨리 내려가면 짚음, 천천히는 지적하지 않음', st(Array(3).fill({ down: .8 }), 'down', 13).st === 'check' && st(Array(3).fill({ down: 3.2 }), 'down', 13).st === 'ok');
{ const [j] = J([{}, {}, {}], null, { seed: 14 }); ok('내 기준이 없으면 개인 항목은 판정하지 않음', ['torso', 'knee', 'hips', 'drift', 'down'].every(k => I(j, k).st === 'none')); }
{ const [j] = J([{}, {}, {}], base, { seed: 15 }, Cam({ yaw: -45 })); ok('기준과 다른 각도로 찍으면 각도 항목은 비교하지 않음', I(j, 'torso').st === 'none' && I(j, 'torso').far); }
{ const [a] = go([{}, {}, {}], Cam(), { seed: 16 }), lag = a.reps[1].p - a.reps[0].p; ok('되풀이된 영상은 한 번만 셈', dropRepeats(a, lag) === 2 && a.reps.length === 1); }
{ const [a, T] = go([{}], Cam(), { seed: 17 }), n = naturalTorso(a, a.reps[0]); ok('몸 비율로 본 상체 각도가 정답과 6° 안', Math.abs(n - T[0].torso) < 6, [n, T[0].torso]); }

/* 5. 말과 파일, 그림 */
ok('몇 회째', [[[1], 1], [[1, 2], 2], [[4, 5], 5], [[2, 3, 4], 5], [[1, 3, 4, 6], 8]].map(x => W.when(...x)).join('|') === '|모든 반복에서 |4·5회째에 |2~4회째에 |8번 중 4번, ');
ok('숫자 표기', [W.num(-.2), W.num(-3.4), W.num(1.26, 1), W.span([3.2, NaN, 5.4], 0, 'cm')].join() === '0,−3,1.3,3~5cm');
{ const wrong = [], shallow = { th: 80, al: 26 }, C = { 그대로: [Array(3).fill({ ex: 2 }), base], 엉덩이: [[{ ex: 2 }, { ex: 17 }, { ex: 19 }], base], 얕음: [[shallow, shallow, shallow], base], '기준 없이 얕음': [[shallow, shallow], null], 재하강: [[{}, { dip: .35, up: 2 }, { dip: .35, up: 2 }], null], '덜 폄': [[{}, { lk: 26 }, { lk: 26 }], base], 숙임: [Array(3).fill({ be: 54 }), base], 세움: [Array(3).fill({ be: 26 }), base], 빨리: [Array(3).fill({ down: .8 }), base], 천천히: [Array(3).fill({ down: 3.2 }), base], '한 번': [[{}], null], '한 번 얕음': [[shallow], base] };
  for (const [nm, [rs, b]] of Object.entries(C)) { const [j, a] = J(rs, b, { seed: 30 }), t = W.tell(a.reps, j, b), o = JSON.parse(JSON.stringify(W.oreuda(a.reps, j, t, { d: '2026-12-24', kg: 60, set: 3 }))), i = o.items[0], text = [t.first, t.second || '', ...(t.cue ? [t.cue.title, t.cue.why, t.cue.how] : []), i.say.h, ...i.say.L, ...i.m.map(x => x.t), ...W.speed(a.reps, j), ...j.items.map(q => W.value(q)), ...j.items.map(q => W.note(q, a.reps) || '')], pic = [a.reps.length > 1 ? bars(a.reps, []) : '', ...j.items.map(q => strip(q))].join('');
    if (text.some(x => /NaN|undefined|null|  |[{}]/.test(x)) || /NaN|undefined|Infinity/.test(pic) || i.say.h.length > 60 || i.say.L.length > 2 || i.m.length > 12 || !i.say.h || i.m.some(x => x.t.length > 40) || (i.say.mood === 'good') !== (!t.cue && i.m.every(x => ['ok', 'info'].includes(x.st)))) wrong.push([nm, text]); }
  ok(`${Object.keys(C).length}가지 결과의 문장 · 그림 · 오르다 파일`, !wrong.length, wrong); }

/* 6. 영상 처리: 그려서 만든 장면으로 */
const cv = await loadCV(fs.readFileSync(new URL('../src/cv.wasm', import.meta.url)));
{ const WW = 400, HH = 520, rnd = dice(4), bg = new Uint8Array(WW * HH), blobs = Array.from({ length: 160 }, () => [rnd() * WW, rnd() * HH, 6 + rnd() * 26, 40 + rnd() * 160]); for (let y = 0; y < HH; y++) for (let x = 0; x < WW; x++) { let v = 110; for (const [a, b, r, c] of blobs) if (Math.abs(x - a) < r && Math.abs(y - b) < r * .7) v = c; bg[y * WW + x] = v; }
  const holes = Array.from({ length: 9 }, (_, i) => [Math.cos(i * 2.4) * .62, Math.sin(i * 2.4) * .62, .1, i % 2 ? 225 : 20]).concat([[0, 0, .16, 200]]), at = i => [200 + 6 * Math.sin(i / 9), 150 + 130 * (1 - Math.cos(i / 22)), 58, 74, .004 * i];
  const draw = (i, hide) => { const g = Uint8Array.from(bg), [cx, cy, rx, ry, a] = at(i), c = Math.cos(a), s = Math.sin(a); for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(HH - 1, cy + ry); y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const u = (x - cx) / rx, v = (y - cy) / ry, r = u * u + v * v; if (r > 1) continue; const p = u * c + v * s, q = -u * s + v * c; let z = r > .86 ? 150 : 52; for (const [a2, b2, r2, k] of holes) if ((p - a2) ** 2 + (q - b2) ** 2 < r2 * r2) z = k; g[y * WW + x] = z; } if (hide) for (let y = 0; y < HH; y++) for (let x = hide - 90; x < hide + 90; x++) if (x >= 0 && x < WW) g[y * WW + x] = 90 + ((x * 7 + y * 13) % 41); return g; };
  let now = null; const grab = (x, y, w, h, p) => { const o = cv.u8(p, w * h); o.fill(0); for (let j = Math.max(0, -y); j < Math.min(h, HH - y); j++) { const a = Math.max(0, x), b = Math.min(WW, x + w); if (b > a) o.set(now.subarray((y + j) * WW + a, (y + j) * WW + b), j * w + a - x); } }, e = at(0).slice(0, 4);
  const track = hide => { const T = new Tracker(cv, [WW, HH], e, 60); now = draw(0); T.start(0, grab); for (let i = 1; i < 240; i++) { now = draw(i, hide(i)); T.step(i, grab, i === 239); } return T.finish(); }, off = P => [...P].map(([i, [x, y]]) => Math.hypot(x - at(i)[0], y - at(i)[1]));
  const A = track(() => 0); ok('돌면서 움직이는 원판을 끝까지 따라감(1.5px 안)', A.size === 240 && Math.max(...off(A)) < 1.5, [A.size, Math.max(...off(A))]);
  const B = track(i => i > 90 && i < 130 ? (i - 90) * 14 - 60 : 0), miss = off(B); ok('사람이 앞을 지나가면 비워 두고, 지나간 뒤 다시 찾음', B.has(239) && B.size < 238 && B.size > 180 && Math.max(...miss) < 4, [B.size, Math.max(...miss)]);
  const flat = Uint8Array.from(draw(0), (v, i) => { const u = (i % WW - 200) / 58, w = (Math.floor(i / WW) - 150) / 74; return u * u + w * w <= 1 ? 50 : v; }), r = refine(flat, WW, HH, [e[0] + 3, e[1] - 3, e[2] + 3, e[3] - 3]); ok('대강 맞춘 고리를 실제 테두리에 붙임(1.5px 안)', r.good > .6 && r.e.every((v, i) => Math.abs(v - e[i]) < 1.5), r); }
{ const m = Array.from({ length: 60 }, (_, i) => { const x = i * 13 % 200, y = i * 29 % 170; return i % 5 ? [x, y, x * .98 - y * .1 + 7, x * .1 + y * .98 - 3] : [x, y, x + 40, y + 60]; }), q = robust(m, 1); ok('튀는 짝을 빼고 움직임을 구함', q.in.length === 48 && Math.abs(move(q.M, 100, 100)[0] - 95) < .01, q); }
{ const t = Array.from({ length: 200 }, (_, i) => i / 58 + (i % 3) * .002), x = Float64Array.from(t, s => Math.sin(s * 3)), y = regrid(t, x, 1, 60, 200); ok('들쭉날쭉한 장면 간격을 고르게', y.slice(0, 195).every((v, i) => Math.abs(v - Math.sin(i / 60 * 3)) < .003)); }
{ const F = Array.from({ length: 420 }, (_, i) => Uint8Array.from({ length: 3072 }, (_, k) => 90 + 80 * Math.sin((i % 180) / 17 + k / 40) + (k * 7 % 11))); ok('되풀이되는 영상의 간격을 찾음', repeats(F, 60) === 180 && repeats(F.slice(0, 179), 60) === null, repeats(F, 60)); }
{ const WW = 480, HH = 640, g = new Uint8Array(WW * HH); for (let y = 0; y < HH; y++) for (let x = 0; x < WW; x++) { let v = 120; for (let k = 0; k < 9; k++) { const c = 40 + k * 50 + (y - 320) * (.035 + (k - 4) * .012); if (Math.abs(x - c) < 9) v = 60 + k * 18; } g[y * WW + x] = v; } const L = verticals(g, WW, HH); ok('기운 배경에서 세로선을 찾음', L && L.length >= 9, L && L.length); }
{ const x = Float64Array.from({ length: 300 }, (_, i) => Math.sin(i / 20) + (i % 2 ? .3 : -.3)), y = lowpass(x, .2); ok('떨림 거르기 · 순위 거르기 · 백분위', Math.max(...y.slice(10, 290).map((v, i) => Math.abs(v - Math.sin((i + 10) / 20)))) < .02 && rank(Float64Array.of(5, 1, 4, 2, 3), 3, 1).join() === '5,4,2,3,3' && pct([1, 2, 3, 4], 50) === 2.5); }

/* 7. 판 번호와 파일 목록 */
{ const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), sw = read('sw.js'), v = read('src/app.js').match(/const V = '([\d.]+)'/)[1], names = fs.readdirSync(new URL('../src', import.meta.url)).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)).sort(), listed = sw.match(/\.\.\.\[(.*?)\]/)[1].match(/'(\w+)'/g).map(s => s.slice(1, -1)).sort(); ok('앱과 오프라인 파일의 판 번호가 같음', sw.includes(`'jase-${v}'`), v); ok('오프라인 파일 목록에 빠진 것이 없음', names.join() === listed.join(), names.filter(n => !listed.includes(n))); }
console.log(`통과 ${good} · 실패 ${bad}`); process.exit(bad ? 1 : 0);
