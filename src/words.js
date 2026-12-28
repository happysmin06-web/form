/* 판정 결과를 사람이 읽는 말로 바꾼다. 화면과 오르다 파일이 모두 여기 문장을 쓴다 */
import { fin, mean } from './num.js';
import { SELF, ITEMS } from './analyze.js';

export const STATE = { ok: '통과', check: '확인 필요', unsure: '불확실', na: '측정 불가', none: '기준 전', info: '참고' };
const WHY = { cut: '영상이 잘려서 재지 못했어요', hidden: '몸이 가려져서 재지 못했어요', scale: '원판이 안 보여 길이를 못 재요' };
export const ORDER = ['redip', 'depth', 'hips', 'torso', 'drift', 'lock', 'knee', 'down'];      // 고칠 점이 여럿이면 이 순서로 모두 적는다

export function num(x, dp = 0) { const s = x.toFixed(dp); return Number(s) === 0 && s[0] === '-' ? s.slice(1) : s.replace('-', '−'); }
/* '3~5cm'. 재지 못한 값은 뺀다 */
export function span(xs, dp, u) { const x = xs.filter(fin); if (!x.length) return '–'; const a = num(Math.min(...x), dp), b = num(Math.max(...x), dp); return (a === b ? a : `${a}~${b}`) + u; }
const run = b => b.length >= 3 && b.every((v, i) => v === b[0] + i);
/* 몇 회째인지. 한 번뿐인 세트에서는 비운다 */
export function when(bad, n) {
  if (n === 1) return '';
  if (bad.length === n) return '모든 반복에서 ';
  if (run(bad)) return `${bad[0]}~${bad[bad.length - 1]}회째에 `;
  return bad.length <= 3 ? bad.join('·') + '회째에 ' : `${n}번 중 ${bad.length}번, `;
}
/* 그림 옆에 붙이는 짧은 번호: 4·5, 9~12 */
export const few = b => { b = [...b].sort((x, y) => x - y); return run(b) ? `${b[0]}~${b[b.length - 1]}` : b.join('·'); };

/* 표에 쓰는 값. 깊이는 무릎보다 위인지 아래인지까지 적는다 */
export function value(it) {
  const x = it.x.filter(fin), top = Math.max(...x);
  if (!x.length) return '–';
  if (it.k === 'depth') {
    const lo = Math.round(Math.min(...x)), hi = Math.round(top);
    if (hi <= 0 && lo < 0) return `무릎보다 ${span(x.map(v => -v), 0, 'cm')} 위`;
    if (lo >= 0) return hi === 0 ? '무릎과 같은 높이' : `무릎보다 ${span(x, 0, 'cm')} 아래`;
    return `무릎 위 ${-lo}cm ~ 아래 ${hi}cm`;
  }
  if ((it.k === 'redip' || it.k === 'lock') && top < .5) return it.k === 'redip' ? '없음' : '끝까지 폄';
  if (it.k === 'lock') return `${span(x, 0, '°')} 덜 폄`;
  if (it.k === 'hips') return `${span(x, 0, '°')} 더 숙임`;
  if (it.k === 'drift') return `앞으로 ${span(x, 0, 'cm')}`;
  return span(x, it.dp, it.u);
}

/* 왜 통과가 아닌지 한 줄 */
export function note(it, R) {
  const n = R.length;
  if (it.st === 'na') return WHY[R.map(r => (r.no || {})[it.k]).find(x => x) || 'hidden'];
  if (it.st === 'unsure') {
    if (it.k === 'depth' && it.bad.every(b => Math.abs(it.x[b - 1] - it.goal) < it.err)) return `오차(±${it.err.toFixed(0)}cm) 안이라 판정하지 않아요`;
    return n === 1 ? '1회뿐이라 판정하지 않아요' : `${it.bad[0]}회째 한 번뿐이라 지켜봐요`;
  }
  if (it.st === 'none' && it.far) return '기준 영상과 찍은 각도가 달라요';
  const miss = R.filter((r, i) => !fin(it.x[i])).map(r => r.n);
  return miss.length && ['ok', 'check', 'none'].includes(it.st) ? `${miss.join('·')}회째는 재지 못했어요` : null;
}

/* 통과한 항목 옆에 적는 비교한 기준 */
export function usual(it) {
  if (it.k === 'redip' || it.k === 'lock' || !it.rg) return null;
  const [lo, hi] = it.rg.map(v => v === null ? null : num(v, it.dp));
  if (it.k === 'depth') return it.own ? `평소 ${lo}cm보다 깊게` : it.goal === 0 ? '기준은 무릎 높이' : `목표는 ${num(it.goal)}cm 아래`;
  return lo === null ? `평소 ${hi}${it.u}까지` : hi === null ? `평소 ${lo}${it.u} 이상` : `평소 ${lo}~${hi}${it.u}`;
}

/* 항목 하나 → [짧은 결론, 고칠 점, 무슨 일이 있었나, 이렇게 해 보기] */
export function fix(it, n) {
  const { k, bad, rg: r } = it, x = bad.map(b => it.x[b - 1]), w = when(bad, n), m = mean(x), hi = r[1] !== null && m > r[1], s = span(x, it.dp, it.u);
  const usual = r[0] !== null && r[1] !== null ? `평소에는 ${num(r[0], it.dp)}~${num(r[1], it.dp)}${it.u}예요.` : r[1] !== null ? `평소에는 ${num(r[1], it.dp)}${it.u}까지예요.` : r[0] !== null ? `평소에는 ${num(r[0], it.dp)}${it.u} 넘게 걸려요.` : '';
  const every = bad.length === n && n > 1 ? `${n}번 모두 ` : '', some = n > 1 && !every ? '반복이 있어요.' : null;
  if (k === 'redip') return [some ? '올라오다 다시 내려간 ' + some : `${every}올라오다 다시 내려갔어요.`, '한 번에 끝까지 올라오기', `${w}올라오던 몸이 ${s} 다시 내려갔어요.`, '무게를 조금 낮추고, 멈추지 말고 끝까지 올라오세요.'];
  if (k === 'depth' && it.own) return [some ? '평소보다 얕게 앉은 ' + some : `${every}평소보다 얕게 앉았어요.`, '평소 깊이까지 앉기', `${w}골반이 무릎보다 ${s} 아래까지만 내려갔어요. 평소에는 ${num(r[0])}cm보다 깊어요.`, '서두르지 말고, 평소 멈추던 곳까지 내려간 뒤 올라오세요.'];
  if (k === 'depth') return [some ? '깊이가 모자란 ' + some : `깊이가 ${every}모자라요.`, '조금 더 깊이 앉기', it.goal === 0 ? `${w}골반이 무릎보다 ${span(x.map(v => -v), 0, 'cm')} 높은 데서 멈췄어요.` : `${w}목표 깊이보다 ${span(x.map(v => it.goal - v), 0, 'cm')} 얕았어요.`, '무게를 낮추고, 골반이 무릎 아래로 내려간 뒤 올라오세요.'];
  if (k === 'hips') return [`${w}엉덩이가 먼저 올라왔어요.`, '가슴과 엉덩이를 같이 올리기', `${w}올라오기 시작하면서 상체가 ${s} 더 숙여졌어요. ${usual}`, '바닥을 밀 때 가슴도 같이 들어 올리세요.'];
  if (k === 'torso') return [`${w}상체가 평소보다 ${hi ? '더 숙여졌어요' : '더 섰어요'}.`, hi ? '가슴을 조금 더 세우기' : '상체를 억지로 세우지 않기', `${w}상체를 ${s} 숙인 채 앉았어요. ${usual}`, hi ? '내려가기 전에 숨을 채우고, 배에 힘을 준 채로 앉으세요.' : '엉덩이를 평소만큼 뒤로 보내면서 앉으세요.'];
  if (k === 'drift') return [`${w}바가 앞으로 쏠렸어요.`, '바를 발 가운데 위에 두기', `${w}바가 처음 자리보다 ${s} 앞으로 나갔어요. ${usual}`, '발바닥 전체로 바닥을 누르면서 내려가고 올라오세요.'];
  if (k === 'lock') return [some ? '무릎을 덜 편 ' + some : `${every}끝에서 무릎을 덜 폈어요.`, '끝에서 무릎 다 펴기', `${w}다 올라왔을 때 무릎이 처음 섰을 때보다 ${s} 덜 펴졌어요.`, '다음 반복 전에 무릎과 엉덩이를 끝까지 펴고 잠깐 멈추세요.'];
  if (k === 'knee') return [`${w}무릎이 평소보다 ${hi ? '덜' : '더'} 굽혀졌어요.`, '평소만큼 무릎 굽히기', `${w}맨 아래 무릎 각도가 ${s}였어요. ${usual}`, '발 너비와 발끝 방향이 평소와 같은지 먼저 보세요.'];
  return [`${w}평소보다 빨리 내려갔어요.`, '내려갈 때 조금 천천히', `${w}${s} 만에 내려갔어요. ${usual}`, '속으로 하나, 둘을 세면서 내려가세요.'];
}

/* 결론 두 줄과 고칠 점. first · second는 제목, cues는 고칠 점 모두(중요한 것부터), cue는 그 첫째(없으면 null), look은 눈여겨볼 곳 */
export function tell(R, j, base = null, other = false) {
  const I = Object.fromEntries(j.items.map(i => [i.k, i])), n = R.length, d = I.depth, seen = d.x.filter(fin).length, alln = n > 1 && seen === n ? `${n}번 모두 ` : '';
  let first = { ok: `깊이는 ${alln}충분해요.`, unsure: !d.own || d.bad.some(b => Math.abs(d.x[b - 1] - d.goal) < d.err) ? '깊이가 기준에 걸쳐 있어요.' : '평소보다 얕게 앉은 반복이 한 번 있어요.', na: '깊이는 재지 못했어요.' }[d.st], second = null, cue = null, cues = [], look = null, hot = false;      // hot = 둘째 줄이 지적하는 말인지
  const flag = ORDER.filter(q => I[q] && I[q].st === 'check'), k = flag[0];
  if (k) {
    const s = fix(I[k], n)[0], more = flag.slice(1).filter(q => q !== 'knee');      // 얕게 앉으면 무릎도 덜 굽혀지니 같은 말을 두 번 하지 않는다
    cues = [k, ...more].map(q => { const [, title, why, how] = fix(I[q], n); return { k: q, title, why, how, bad: I[q].bad }; }); cue = cues[0];
    if (d.st === 'check') { first = fix(d, n)[0]; second = k !== 'depth' ? s : more.length ? fix(I[more[0]], n)[0] : base ? '나머지는 크게 벗어나지 않았어요.' : null; hot = k !== 'depth' || more.length > 0; }
    else { second = s; hot = true; }
  } else if (base) {
    const na = j.items.filter(i => i.st === 'na').length;
    second = j.items.every(i => i.st === 'ok') ? '평소 자세 그대로예요.' : na >= 4 ? '자세도 대부분 가려졌어요.' : j.items.some(i => i.far) ? '찍은 각도가 달라 자세는 비교하지 않았어요.' : '크게 벗어난 점은 없어요.';
  }
  const st = R.filter(r => r.stick !== null && fin(r.stickV));
  if (!k && st.length) {                                             // 가장 힘들었던 지점: 가장 느린 반복에서
    const r = st.reduce((a, b) => b.stickV < a.stickV ? b : a);
    look = { rep: r.n, at: r.stick, h: r.stickH, v: r.stickV };
    if (!base) second = `${r.stickH.toFixed(0)}cm 올라온 곳에서 ${r.stickV < .05 ? '거의 멈췄어요' : '가장 느려졌어요'}.`;
  }
  if (second === null) second = !other ? '자세는 내 기준을 만든 뒤에 판정해요.' : R.some(r => fin(r.up)) ? `올라오는 데 ${span(R.map(r => r.up), 1, '초')} 걸렸어요.` : '';
  return { first, second, hot, cue, cues, look, blind: j.items.filter(i => i.st === 'na').length >= 5 };
}

/* 속도에 관한 말. 줄 수 있는 값이 없으면 빈 목록 */
export function speed(R, j) {
  const v = new Map(R.filter(r => fin(r.v)).map(r => [r.n, r.v]));
  if (v.size < 2 || j.loss === null) return [];
  const L = j.loss, last = Math.max(...v.keys()), o = [L >= 3 ? `가장 빠른 ${j.fast}회보다 마지막 ${last}회가 **${L.toFixed(0)}% 느렸어요**.` : '마지막까지 **느려지지 않았어요**.'];
  const flag = [...new Set(j.items.filter(i => i.st === 'check').flatMap(i => i.bad).filter(b => v.has(b)))].sort((a, b) => a - b), slowest = new Set([...v.keys()].sort((a, b) => v.get(a) - v.get(b)).slice(0, flag.length));
  if (flag.length && flag.length < v.size && flag.every(b => slowest.has(b))) o.push(`자세가 달라진 ${flag.join('·')}회가 속도도 가장 느렸어요.`);
  if (L > 25) o.push('근력이 목적이면 25%를 넘기 전에 끝내는 쪽이 유리했다는 연구가 있어요.');
  return o;
}

/* 지난번과 비교: [이름, 말]. 오차보다 작은 차이는 '비슷해요'로 적는다 */
export function against(prev, a, j) {
  const o = [], I = Object.fromEntries(j.items.map(i => [i.k, i])), c = prev.cue, last = (R, k) => R.map(r => r[k]).filter(fin);
  if (c && I[c.k]) { const i = I[c.k]; o.push(['지난번 고칠 점 · ' + c.title, { ok: '이번에는 나오지 않았어요', check: `이번에도 ${when(i.bad, a.reps.length)}나왔어요`, unsure: '한 번 나와서 더 지켜봐요' }[i.st] || '이번에는 판정하지 못했어요']); }
  if (a.kg && prev.kg === a.kg) { const p = Math.max(...last(prev.reps, 'v')), q = Math.max(...last(a.reps, 'v')); if (p > 0 && q > 0) o.push(['가장 빠른 반복', `${p.toFixed(2)} → ${q.toFixed(2)}m/s, ${Math.abs(q - p) < .05 ? '비슷해요' : q > p ? '빨라졌어요' : '느려졌어요'}`]); }
  const p = mean(last(prev.reps, 'depth')), q = mean(last(a.reps, 'depth'));
  if (fin(p) && fin(q) && Math.abs((prev.yaw || 0) - a.yaw) < 20) o.push(['평균 깊이', `${num(p)} → ${num(q)}cm, ${Math.abs(q - p) < SELF.depth ? '비슷해요' : q > p ? '더 깊어졌어요' : '더 얕아졌어요'}`]);
  return o;
}

/* 오르다에 넣을 파일. 고양이가 읽을 말(say)과 항목별 결과(m) */
export function oreuda(R, j, t, m, at = new Date()) {
  const n = R.length, c = t.cue, I = j.items.filter(i => i.st !== 'none'), rk = { check: 0, unsure: 1, ok: 2, na: 3 };
  I.sort((a, b) => rk[a.st] - rk[b.st]);
  const row = I.slice(0, 11).map(i => ({ n: i.n, st: i.st, t: (i.st === 'na' ? '' : i.st === 'check' && i.k !== 'depth' ? when(i.bad, n) + span(i.bad.map(b => i.x[b - 1]), i.dp, i.u) : value(i)).slice(0, 40) }));
  if (j.loss !== null) row.push({ n: '속도 감소', st: 'info', t: `${j.loss.toFixed(0)}%` });
  const say = { h: (c && c.k !== 'depth' ? t.second : t.first).slice(0, 60), L: (c ? [...(c.k !== 'depth' ? [t.first] : []), c.why] : [t.second]).filter(Boolean).map(x => x.slice(0, 120)), w: '', mood: c || I.some(i => i.st === 'unsure' || i.st === 'na') ? 'ok' : 'good' };
  if (c) { say.next = c.title.slice(0, 40); say.how = c.how.slice(0, 80); }
  const part = m.set || (m.kg ? m.kg + 'kg' : 'x');                  // 같은 세트를 다시 분석하면 앱에서 바꿔 넣도록 같은 이름표를 쓴다
  return { app: '오르다', kind: 'form', v: 1, at: at.toISOString().slice(0, 19) + '.000Z', items: [{ id: `fa-${m.d}-squat-${part}`, d: m.d, k: 'squat', ...(m.kg ? { kg: m.kg } : {}), ...(m.set ? { set: m.set } : {}), say, m: row }] };
}
