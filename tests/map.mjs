/* 지도 그림: 번호, 길, 설 사람, 이름이 서로 가리지 않는지. 지어낸 방으로 본다 */
import { GymMap } from '../app/map.js';
let good = 0, bad = 0; const ok = (n, c, x = '') => { if (c) good++; else bad++; console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : JSON.stringify(x)); };
const it = (id, k, x, y, w, h, o = {}) => ({ id, n: '이름' + id, k, x, y, w, h, mv: ['m' + id], ...o }), room = { n: '방', w: 1000, h: 800, zones: [], walls: [], items: [it('가', 'cable', 300, 200, 150, 130), it('나', 'ymat', 600, 500, 96, 128, { lb: [0, 6] }), it('다', 'lat', 800, 200, 140, 145, { sx: 30 }), it('라', 'box', 100, 600, 80, 80, { mv: [], ask: '모름' })] };
const crop = [100, 60, 500, 320], label = (s, n) => { const m = s.match(new RegExp(`<text x="([\\d.-]+)" y="([\\d.-]+)"[^>]*>이름${n}<`)); return m && m.slice(1).map(Number); };
const clean = s => !/NaN|undefined|Infinity/.test(s), at = (y, o = {}) => GymMap.svg(room, { crop, lit: ['가'], me: { x: 300, y, f: 0, ...o }, px: 370 });
ok('전체 지도에 빈 숫자가 없음', clean(GymMap.svg(room))); ok('번호, 길, 이름표를 함께 그려도', clean(GymMap.svg(room, { pins: [{ x: 300, y: 300, t: '1', a: 'pin:m가', n: '1번' }, { x: 600, y: 500, t: '2·3', ok: true, a: 'pin:m나', n: '2번' }], path: 'M10 700L300 300L600 500', tags: [{ x: 60, y: 690, t: '입구' }], use: ['가', '나'], view: [0, 0, 1000, 560], px: 378 })));
const low = label(at(420), '가'), up = label(at(290), '가'); ok('사람이 멀면 이름은 기구 아래', low && low[1] > 265, low); ok('사람이 이름 자리에 서면 이름은 기구 위로', up && up[1] < 150, up);
const mat = o => GymMap.svg(room, { crop: [400, 340, 400, 320], lit: ['나'], me: { x: 600, y: 460, f: 0, ...o }, px: 370 }); ok('누운 사람이 양쪽을 다 덮으면 이름을 적지 않음', !label(mat({ lie: 1 }), '나')); ok('옆에 서면 다시 적음', !!label(mat({ x: 480 }), '나'));
ok('밝게 할 것이 아니면 이름이 없음', !label(at(420), '다') && !label(at(420), '라')); ok('보는 쪽이 달라도 빈 숫자가 없음', [0, 90, 180, 270].every(f => clean(at(290, { f })) && clean(at(290, { f, lie: 1 }))));
ok('글은 안전하게 바꿔 적음', !GymMap.svg({ ...room, items: [it('마', 'box', 300, 300, 80, 80, { n: '<b>"나쁜"</b>' })] }).includes('<b>'));
export default [good, bad];
