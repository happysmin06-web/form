/* 움직이는 자세 그림: 끊기거나 튀지 않는지 */
import fs from 'node:fs';
import { Fig } from '../app/figure.js';
let good = 0, bad = 0; const ok = (n, c, x = '') => { if (c) good++; else bad++; console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : JSON.stringify(x)); };
const moves = JSON.parse(fs.readFileSync(new URL('../data/moves.json', import.meta.url), 'utf8')), figs = Object.entries(moves).map(([k, m]) => [k, m.fig]);
/* 한 바퀴를 60분의 1초마다. 두 바퀴째의 앞부분까지 보아서 이어지는 곳도 살핀다 */
const lap = F => { const T = (F.tm || [2, .5, 1.2, .7]).reduce((a, b) => a + b), n = Math.ceil((T + .5) * 60); return Array.from({ length: n }, (_, i) => Fig.parts(F, Fig.when(F, i / 60))); };
const nums = P => P.flatMap(([, , a]) => Object.values(a).flatMap(v => String(v).match(/-?\d+(?:\.\d+)?/g) || []).map(Number)), wrong = { 숫자: [], 조각: [], 튐: [], 떨림: [] };
for (const [k, F] of figs) {
  const L = lap(F), shape = L[0].map(([t, c]) => t + c).join(); if (L.some(P => /NaN|undefined|Infinity/.test(JSON.stringify(P)))) wrong.숫자.push(k); if (L.some(P => P.map(([t, c]) => t + c).join() !== shape)) wrong.조각.push(k);
  /* 한 장 사이에 움직인 거리(가운데 자리가 있는 조각만). 키가 100이고, 화면에서는 1이 2~3픽셀쯤 */
  const V = L.map(nums), same = V.every(v => v.length === V[0].length), step = same ? V.slice(1).map((v, i) => Math.max(...v.map((x, j) => Math.abs(x - V[i][j])).filter(d => d !== 1))) : [];
  if (Math.max(...step) > 4) wrong.튐.push([k, Math.max(...step).toFixed(1)]); const jerk = step.slice(1).map((d, i) => Math.abs(d - step[i])); if (Math.max(...jerk) > .9) wrong.떨림.push([k, Math.max(...jerk).toFixed(2)]);
}
ok(`운동 ${figs.length}가지의 그림에 빈 숫자가 없음`, !wrong.숫자.length, wrong.숫자); ok('움직이는 동안 조각의 수와 순서가 그대로임', !wrong.조각.length, wrong.조각);
ok('한 장 사이에 크게 튀지 않음', !wrong.튐.length, wrong.튐); ok('빠르기가 갑자기 바뀌지 않음', !wrong.떨림.length, wrong.떨림);
ok('처음과 끝 자세에서 멈춤', figs.every(([, F]) => { const T = F.tm || [2, .5, 1.2, .7]; return Fig.when(F, 0) === 0 && Fig.when(F, T[0] + T[1] / 2) === 1 && Fig.when(F, T[0] + T[1] + T[2] + T[3] / 2) === 0; }));
export default [good, bad];
