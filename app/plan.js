/* 오늘부터 며칠 동안 무엇을 할지 루틴(plan/now)에서 뽑는다.
   P 루틴 · past 지난 기록 [{d 날짜, day 그날의 이름}] 새것부터 · today 오늘 날짜 · now 지금 하고 있는 날의 이름
   오늘 이미 시작한 것이 먼저, 그다음 그날만 바꾼 것(dates), 그다음 요일(week). 요일에 후보가 여럿이면 마지막에 한 것 다음부터 돌아간다.
   돌려주는 것: [{d 날짜, w 요일(0 일), k 그날의 이름 또는 null 쉬는 날, t 그날만 보일 말}] */
const pad = n => String(n).padStart(2, '0');
export function ahead(P, past, today, now, n = 7) {
  if (!P || !P.days) return [];
  const [y, m, d] = today.split('-').map(Number), S = past.filter(x => P.days[x.day]), began = P.days[now] ? now : (S.find(x => x.d === today) || {}).day, was = S.filter(x => x.d < today).map(x => x.day);
  return Array.from({ length: n }, (_, i) => {
    const t = new Date(y, m - 1, d + i, 12), id = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()), only = (P.dates || {})[id], c = ((P.week || {})[t.getDay()] || []).filter(k => P.days[k]);
    const k = !i && began ? began : only ? P.days[only.k] ? only.k : null : c.length < 2 ? c[0] || null : c[(c.indexOf(was.find(k => c.includes(k))) + 1) % c.length];
    if (k) was.unshift(k); return { d: id, w: t.getDay(), k, t: (only && only.t) || '' };
  });
}
