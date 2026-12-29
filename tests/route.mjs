/* 걸어갈 길: 기구를 피해 가는지. 지어낸 방으로 본다 */
import { walk } from '../app/route.js';
let good = 0, bad = 0; const ok = (n, c, x = '') => { if (c) good++; else bad++; console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : JSON.stringify(x)); };
const box = (id, x, y, w, h, r = 0, k = 'box') => ({ id, k, x, y, w, h, r }), room = { w: 1000, h: 800, zones: [], items: [box('벽에 붙은 선반', 500, 280, 60, 560), box('비스듬한 기구', 800, 500, 160, 60, 45), box('매트', 200, 300, 200, 200, 0, 'ymat'), box('바', 250, 600, 200, 40, 0, 'bar')] };
const inside = (P, p, gap = 0) => P.items.some(i => { if (/^(ymat|bar)$/.test(i.k)) return false; const a = -(i.r || 0) * Math.PI / 180, dx = p[0] - i.x, dy = p[1] - i.y; return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < i.w / 2 + gap && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < i.h / 2 + gap; });
const across = walk(room, [[100, 100], [900, 100]]);
ok('가로막은 기구를 돌아서 감', across.len > 1000 && !across.pts.some(p => inside(room, p, 5)), across.len);
ok('처음과 끝이 정한 자리', across.pts[0].join() === '100,100' && across.pts.at(-1).join() === '900,100', [across.pts[0], across.pts.at(-1)]);
const open = walk(room, [[100, 100], [120, 700]]); ok('막힌 것이 없으면 곧게', open.len < Math.hypot(20, 600) * 1.04, open.len); ok('매트와 바 위로는 지나감', open.pts.some(p => p[1] > 550 && p[1] < 650));
const tilt = walk(room, [[620, 640], [960, 400]]); ok('돌아간 기구도 피함', !tilt.pts.some(p => inside(room, p, 3)), tilt.pts.filter(p => inside(room, p, 3)).slice(0, 3));
const tour = walk(room, [[10, 780], [100, 100], [105, 110], [900, 100], [640, 640]]); ok('가까운 두 자리는 하나로', tour.at.length === 4, tour.at.length); ok('들른 자리마다 길이가 늘어남', tour.at.every((x, i) => !i || x > tour.at[i - 1]) && Math.abs(tour.at.at(-1) - tour.len) < 1, tour.at);
ok('점 사이가 촘촘함', tour.pts.slice(1).every((p, i) => Math.hypot(p[0] - tour.pts[i][0], p[1] - tour.pts[i][1]) < 12)); ok('그릴 선에 빈 숫자가 없음', /^M[\d. LQ-]+$/.test(tour.d), tour.d.slice(0, 80));
const seat = walk(room, [[100, 100], [500, 300]]); ok('기구 안의 자리로도 감', seat && seat.pts.at(-1).join() === '500,300'); ok('갈 데가 없으면 길도 없음', walk(room, [[100, 100], [110, 105]]) === null);
const t = performance.now(); walk({ ...room }, [[10, 780], [900, 100]]); ok('한 번 찾는 데 0.3초 안', performance.now() - t < 300, performance.now() - t);
export default [good, bad];
