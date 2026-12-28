/* 영상 분석을 그린다. 클로드가 넣은 것도, 앱 안에서 분석한 것도 모양이 같다. 문서 하나(feedback/이름):
   { m 운동, d 날짜, at 넣은 때, s: { l 기록 이름, n 세트 번호(0부터) }, kg, r,
     t 첫 줄(결론), t2 둘째 줄, fix: [{ t 고칠 것, how 이렇게, what 무슨 일이 있었나, rep 몇 회째 }] 중요한 것부터 5개까지. 모두 같은 크기로 보인다,
     ok: [잘한 것], big: [['12','회','반복'], …] 큰 숫자 4개까지, pics: [{ f 그림, c 설명, x 몇 번째 고칠 것의 장면인지(1부터) }], rep: { n 이름, u 단위, v: [반복마다], bad: [회째] },
     num: [{ n 이름, v 값, w 덧붙임, st: ok·check·unsure·na·info, x 지난번과 비교할 숫자 }], mind 꼭 알아 둘 한 줄, trust 얼마나 믿을 수 있나, note 덧붙이는 말, new 아직 안 봄 } */
const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), STATE = { ok: '통과', check: '확인 필요', unsure: '불확실', na: '측정 불가', info: '참고' };
const go = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>', ok = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/* 새 날짜부터, 같은 날은 한 순서대로 */
export const list = o => Object.entries(o).map(([id, f]) => ({ id, ...f })).sort((a, b) => String(b.d).localeCompare(String(a.d)) || String(a.at || '').localeCompare(String(b.at || '')) || (a.id < b.id ? -1 : 1));
export const name = (f, M) => ((M[f.m] || {}).n || '운동') + (f.s ? ` ${f.s.n + 1}세트` : '');
/* 목록의 한 줄. when이면 이름 대신 날짜를 적는다(운동 화면) */
export const row = (f, M, when) => `<button type="button" class="fbr${f.new ? ' new' : ''}" data-a="fb:${E(f.id)}"><i class="${(f.fix || []).length ? 'r' : ''}">${(f.fix || []).length ? '!' : ok}</i><span><b>${when ? E(+f.d.slice(5, 7) + '월 ' + +f.d.slice(8) + '일' + (f.s ? ` ${f.s.n + 1}세트` : '')) : E(name(f, M))}</b><small>${E((f.fix || [])[0] ? f.fix[0].t + (f.fix.length > 1 ? ` 외 ${f.fix.length - 1}가지` : '') : f.t)}</small></span>${f.new ? '<em>새 분석</em>' : ''}${go}</button>`;

const bars = r => { const v = r.v.map(x => Number.isFinite(x) ? x : null), m = Math.max(...v.map(x => x || 0)) || 1, bad = new Set(r.bad || []), dp = r.dp ?? (m < 10 ? 2 : 0); return `<section class="rp"><h2>${E(r.n)}${r.u ? ` <small>${E(r.u)}</small>` : ''}</h2><div class="bars${v.length > 8 ? ' many' : ''}">${v.map((x, i) => `<div class="${bad.has(i + 1) ? 'bad' : ''}"><em>${x === null ? '–' : x.toFixed(dp)}</em><i style="height:${x === null ? 2 : Math.max(5, x / m * 92).toFixed(0)}px"></i><span>${i + 1}</span></div>`).join('')}</div>${r.w ? `<p class="sub">${E(r.w)}</p>` : ''}</section>`; };
/* 고칠 것 하나: 할 일, 이렇게, 무슨 일이 있었나 */
const todo = q => `<h2>${E(q.t)}</h2><p>${E(q.how)}</p>${q.what ? `<p class="why">${q.rep ? `<b>${E(q.rep)}</b> ` : ''}${E(q.what)}</p>` : ''}`;
const cell = q => `<div class="${q.st}"><dt>${E(q.n)}</dt><dd>${E(q.v)}${q.w ? `<small>${E(q.w)}</small>` : ''}</dd></div>`, fold = (t, n, h) => `<details class="fold"><summary><b>${t}</b>${n ? `<small>${n}</small>` : ''}</summary>${h}</details>`;

/* 자세한 화면. c = { B 단추, I 아이콘, dateT 날짜, prev 같은 운동의 지난 분석 } */
export function page(f, M, { B, I, dateT, prev }) {
  const m = M[f.m] || {}, x = f.fix || [], one = x[0], N = f.num || [], see = N.filter(q => q.st === 'check' || q.st === 'unsure'), na = N.filter(q => q.st === 'na'), good = N.filter(q => q.st === 'ok'), info = N.filter(q => q.st === 'info');
  const was = prev ? N.filter(q => Number.isFinite(q.x)).map(q => [q, (prev.num || []).find(p => p.n === q.n && Number.isFinite(p.x))]).filter(([q, p]) => p && p.v !== q.v).slice(0, 4) : [];
  const set = [f.s ? `${f.s.n + 1}세트` : '', +f.kg ? `${f.kg}kg${m.each ? '씩' : ''}${f.r ? ' × ' + f.r : ''}` : f.r ? f.r + '회' : ''].filter(Boolean).join(', ');
  return `<div class="bar">${B('fback', I('back'), 'rb', 'aria-label="뒤로"')}<b>${E(m.n || '분석')}</b>${B('fdel:' + E(f.id), I('del'), 'rb', 'aria-label="이 분석 지우기"')}</div><div class="body fbp"><p class="sub">${dateT(f.d)}${set ? ' · ' + E(set) : ''}</p><h1 class="say">${E(f.t)}${f.t2 ? `<span>${E(f.t2)}</span>` : ''}</h1>
  ${(f.big || []).length ? `<div class="kpi">${f.big.map(([a, u, w]) => `<div><b>${E(a)}<i>${E(u)}</i></b><small>${E(w)}</small></div>`).join('')}</div>` : ''}
  ${f.mind ? `<p class="tip">${E(f.mind)}</p>` : ''}<section class="one${one ? '' : ' fine'}"><small>${x.length > 1 ? `다음에 신경 쓸 것 ${x.length}가지` : one ? '다음에 신경 쓸 것' : '다음에'}</small>${x.length > 1 ? `<ol>${x.map(q => `<li>${todo(q)}</li>`).join('')}</ol>` : todo(one || { t: f.next || '이대로 한 번 더', how: f.nextHow || '고칠 점을 새로 만들지 않아도 돼요.' })}</section>
  ${(f.pics || []).length ? `<div class="shots${f.pics.length > 2 ? ' more' : ''}">${f.pics.map((p, i) => `<figure><button type="button" data-a="pic:${i}" aria-label="${E(p.c)} 크게 보기"><img data-f="${E(p.f)}" alt="${E(p.c)}"></button><figcaption>${p.x && x.length > 1 ? `<i>${E(p.x)}</i>` : ''}${E(p.c)}</figcaption></figure>`).join('')}</div>` : ''}
  ${f.film ? B('film:' + E(f.id), I('play') + '영상에 겹쳐 보기', 'ghost shot') : ''}
  ${f.rep && f.rep.v.length > 1 ? bars(f.rep) : ''}
  ${was.length ? `<h2>지난번과 비교 <small>${dateT(prev.d)}</small></h2><dl class="num">${was.map(([q, p]) => `<div><dt>${E(q.n)}</dt><dd>${E(p.v)} → ${E(q.v)}</dd></div>`).join('')}</dl>` : ''}
  ${see.length ? `<h2>확인할 것</h2><dl class="num">${see.map(q => cell({ ...q, w: [STATE[q.st], q.w].filter(Boolean).join('. ') })).join('')}</dl>` : ''}
  <div class="folds">${good.length || (f.ok || []).length ? fold('잘한 것', `${good.length + (f.ok || []).length}개`, `${(f.ok || []).length ? `<ul class="okl">${f.ok.map(q => `<li>${ok}${E(q)}</li>`).join('')}</ul>` : ''}${good.length ? `<dl class="num">${good.map(cell).join('')}</dl>` : ''}`) : ''}${info.length ? fold('그 밖에 잰 값', '', `<dl class="num">${info.map(cell).join('')}</dl>`) : ''}${f.trust || na.length ? fold('얼마나 믿을 수 있나', '', `${na.length ? `<dl class="num">${na.map(cell).join('')}</dl>` : ''}${f.trust ? `<p class="sub">${E(f.trust)}</p>` : ''}`) : ''}</div>
  ${f.note ? `<p class="sub nt">${E(f.note)}</p>` : ''}${M[f.m] ? B('move:' + E(f.m), '이 운동의 방법 보기', 'lnk') : ''}</div>`;
}

/* 그림은 저장소에서 꺼내 붙이고, 화면을 떠날 때 놓아준다 */
let urls = [], turn = 0;
export async function open(v, file) { const t = ++turn; for (const i of v.querySelectorAll('img[data-f]')) { const b = await file(i.dataset.f).catch(() => null); if (t !== turn) return; if (b) { const u = URL.createObjectURL(b); urls.push(u); i.src = u; } else i.closest('figure').hidden = true; } }
export function close() { turn++; for (const u of urls) URL.revokeObjectURL(u); urls = []; }
