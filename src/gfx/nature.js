// 무대가 살아 있게 하는 것들: 맞는 순간 땅에서 튀는 것(kick), 큰 기술 뒤에 떨어지는 것(rain), 가끔 일어나는 일(weather).
// 전부 기존 입자·조각을 쓰므로 새 셰이더가 필요 없다.
import { V, rand, pick, TAU, mixRgb } from './common.js';
import { T } from './particles.js';

const G = 0.06;                                     // 땅 높이
const at = (p, y = G) => V(p.x, y, p.z);
// 발판 둘레에서 피어오르는 먼지·물안개
const puff = (fx, p, n, color, o = {}) => fx.emit({ n, tile: [T.smokeA, T.smokeB], add: 0, pos: at(p, 0.14), shape: 'ring', r: 1.4, out: [1, 2.8], up: 0.9, drag: 2.6, life: [0.45, 0.95], size: [0.22, 0.86], alpha: 0.55, color, grow: 'fast', spin: [0.2, 0.8], fadeOut: 0.7, ...o });
// 튀어 올랐다 떨어지는 가벼운 것(잎·눈·물방울)
const bits = (fx, p, n, tile, colors, o = {}) => fx.emit({ n, tile, add: 0, pos: at(p), shape: 'ring', r: 1.42, out: [0.7, 2.6], up: 4.2, grav: 7, drag: 0.8, life: [0.65, 1.2], size: [0.27, 0.16], colors, spin: [3, 9], fadeOut: 0.25, ...o });
// 통통 튀는 돌·얼음·쇳조각(입체)
const stones = (fx, p, n, colors, s = 1, kind = 'rock') => { for (let i = 0; i < n * fx.density; i++) { const a = rand(0, TAU), c = Math.cos(a), d = Math.sin(a), v = rand(0.5, 2.1); fx.chunk(kind, { pos: V(p.x + c * 1.38, 0.04, p.z + d * 1.38), scale: rand(0.07, 0.19) * s, color: pick(colors), life: rand(0.75, 1.2), vel: V(c * v, rand(2.4, 4.8), d * v), grav: 11, spin: rand(4, 12), floor: 0.04 }); } };
const sparks = (fx, p, n, c, c2) => fx.emit({ n, tile: T.spark, add: 0.85, pos: at(p), shape: 'ring', r: 1.35, out: [0.8, 3], up: 4.6, grav: 8, drag: 0.8, stretch: 0.05, life: [0.35, 0.8], size: [0.15, 0.05], color: c, color2: c2 });
const twinkle = (fx, p, n, colors) => fx.emit({ n, tile: [T.star4, T.glow], pos: at(p), shape: 'ring', r: 1.4, out: [0.4, 1.8], up: 2.4, drag: 1.6, life: [0.6, 1.2], size: [0.3, 0.04], colors, spin: [1, 4] });

// 맞는 순간: 땅의 종류(ground[0])마다 다른 것이 튄다. n: 세기에 비례한 개수 배율
const WHITE = { add: 0.2, alpha: 0.5 };              // 눈·구름·물안개는 빛을 조금 더해야 회색 연기로 보이지 않는다
const KICK = [
  (fx, p, n, b) => { bits(fx, p, 20 * n, b.key === 'fairy' ? T.petal : T.leaf, b.leafs || ['#7be04a', '#b8f06a', '#4fb83a']); puff(fx, p, 10 * n, mixRgb(b.pad, '#ffffff', 0.45)); stones(fx, p, 5 * n, b.key === 'fairy' ? [b.ground[1], b.ground[2]] : ['#6b4a2e', '#7d5a38', '#5a7a3a'], 0.8); },                    // 풀밭
  (fx, p, n) => { puff(fx, p, 18 * n, '#e6c48c', { alpha: 0.66, size: [0.28, 1.1] }); bits(fx, p, 18 * n, T.dot, ['#f0d49c', '#c89a5a'], { size: [0.08, 0.06] }); stones(fx, p, 4 * n, ['#c08048', '#d8a468']); },         // 모래
  (fx, p, n) => { fx.emit({ n: 22 * n, tile: [T.glow, T.ember], pos: at(p), shape: 'ring', r: 1.4, out: [0.6, 2.2], up: 5, grav: 8, drag: 0.6, life: [0.6, 1.1], size: [0.26, 0.06], color: '#ffd27a', color2: '#ff3a08' }); stones(fx, p, 7 * n, ['#3a2624', '#5a3630']); puff(fx, p, 7 * n, '#5a4444'); },   // 용암
  (fx, p, n) => { fx.emit({ n: 44 * n, tile: [T.dot, T.glow], add: 0.35, pos: at(p), shape: 'ring', r: 1.45, out: [0.5, 2], up: 5.2, grav: 9, drag: 0.4, life: [0.6, 1.05], size: [0.075, 0.045], sizeVar: 0.6, color: '#f2fdff', color2: '#a6e2ff', stretch: 0.028 }); puff(fx, p, 15 * n, '#e6f8ff', { ...WHITE, up: 2.1, size: [0.2, 0.7] }); for (let i = 0; i < 2; i++) fx.decal({ pos: at(p), y: 0.02, mode: 'ripple', color: '#dff6ff', size: 2.6 + i, dur: 1.1, delay: 0.05 + i * 0.16, alpha: 0.7 }); },   // 바다
  (fx, p, n) => { bits(fx, p, 18 * n, T.snow, ['#ffffff', '#dff4ff'], { size: [0.2, 0.11], grav: 4 }); puff(fx, p, 15 * n, '#f4fbff', WHITE); stones(fx, p, 6 * n, ['#c4f1ff', '#e8fbff'], 0.62, 'crystal'); },            // 눈·얼음
  (fx, p, n) => { sparks(fx, p, 20 * n, '#fff7b0', '#b48cff'); for (let i = 0; i < 3 * n; i++) { const a = rand(0, TAU), r = 1.5, q = a + rand(0.3, 0.7); fx.bolt(V(p.x + Math.cos(a) * r, 0.05, p.z + Math.sin(a) * r), V(p.x + Math.cos(q) * (r + 1.6), 0.05, p.z + Math.sin(q) * (r + 1.6)), { color: '#ffe75a', width: 0.03, amp: 0.2, seg: 7, life: 0.32, restrike: 0.3, branches: 1, delay: i * 0.05 }); } },   // 회로
  (fx, p, n) => { puff(fx, p, 24 * n, '#ffffff', { ...WHITE, size: [0.3, 1.1], up: 1.4 }); bits(fx, p, 6 * n, T.feather, ['#ffffff', '#dff0ff'], { grav: 1.6, up: 2.6, life: [1, 1.7], flutter: 6 }); },       // 구름
  (fx, p, n, b) => { twinkle(fx, p, 24 * n, [b.ground[3], '#ffffff', b.rim]); puff(fx, p, 6 * n, b.fog[0]); },                                                                                             // 몽환
  (fx, p, n, b) => { stones(fx, p, 11 * n, [b.ground[1], b.ground[2], b.pad]); puff(fx, p, 12 * n, b.pad); },                                                                                           // 바위
  (fx, p, n) => { bits(fx, p, 14 * n, [T.blob, T.drop], ['#a6f04a', '#c8ff7a', '#7ac43a'], { size: [0.22, 0.1] }); fx.emit({ n: 10 * n, tile: T.bubble, add: 0.3, pos: at(p), shape: 'ring', r: 1.5, up: 1.6, drag: 0.8, life: [0.7, 1.3], size: [0.08, 0.26], colors: ['#c8ff7a', '#d99aff'], turb: 2 }); puff(fx, p, 7 * n, '#7a5c94'); },      // 독 늪
  (fx, p, n) => { sparks(fx, p, 22 * n, '#fff2c0', '#ff9a3a'); stones(fx, p, 5 * n, ['#9fb0bf', '#c4d2dc'], 0.7); puff(fx, p, 8 * n, '#dfe8ee', WHITE); },                                                       // 강철
  (fx, p, n) => { stones(fx, p, 9 * n, ['#ab8169', '#8a6450', '#c8a088'], 0.95); puff(fx, p, 13 * n, '#e4c8ac'); bits(fx, p, 5 * n, T.petal, ['#ffc2d4', '#ffe1ea'], { grav: 2, flutter: 6 }); },                 // 돌타일
];
export function kick(fx, b, p, k, big) { const n = Math.min(2, k * (big ? 1.5 : 0.95)); (KICK[b.ground[0]] || KICK[8])(fx, p, n, b); }

// 큰 기술 뒤: 흔들린 나무·바위·하늘에서 후드득 떨어진다
const fall = (fx, n, tile, colors, o = {}) => fx.emit({ n, tile, add: 0, pos: V(0, 5.2, -3.4), r: 6.4, shape: 'disc', vel: V(0.5, -1.3, 0), velR: 0.5, grav: 0.4, drag: 0.4, flutter: 7, life: [1.8, 2.9], delay: [0.15, 1.1], size: [0.24, 0.22], colors, spin: [1, 5], fadeOut: 0.2, ...o });
const pebbles = (fx, n, colors, kind = 'rock') => { for (let i = 0; i < n * fx.density; i++) fx.chunk(kind, { pos: V(rand(-5, 5), rand(5.5, 7), rand(-7, -1)), scale: rand(0.06, 0.17), color: pick(colors), life: rand(1.5, 2), delay: rand(0.1, 0.7), vel: V(rand(-0.4, 0.4), 0, 0), grav: 9, spin: rand(3, 9), floor: 0.04 }); };
const RAIN = [
  (fx, b) => fall(fx, 34, b.key === 'fairy' ? T.petal : T.leaf, b.leafs || ['#7be04a', '#b8f06a', '#4fb83a']),
  (fx) => { fall(fx, 26, T.dot, ['#f0d49c', '#d8b070'], { size: [0.08, 0.08], grav: 1.4 }); pebbles(fx, 7, ['#c08048']); },
  (fx, b, st) => { fall(fx, 40, T.ember, ['#ffb04a', '#ff6a1f'], { add: 1, size: [0.17, 0.08] }); erupt(fx, st); },
  (fx) => fx.emit({ n: 80, tile: [T.dot, T.glow], add: 0.4, pos: V(0, 5.6, -3), r: 5.6, shape: 'disc', vel: V(0, -5, 0), velR: 0.6, grav: 5, life: [0.75, 0.95], delay: [0.1, 1], size: [0.045, 0.04], sizeVar: 0.5, color: '#eafcff', stretch: 0.034, alpha: 0.85 }),
  (fx) => fall(fx, 52, T.snow, ['#ffffff'], { size: [0.19, 0.16] }),
  (fx) => fx.emit({ n: 34, tile: T.spark, add: 0.9, pos: V(0, 5, -4), r: 6, shape: 'disc', vel: V(0, -2, 0), velR: 0.8, grav: 4, life: [0.7, 1.1], delay: [0.05, 0.8], size: [0.09, 0.03], stretch: 0.05, color: '#fff2a0', color2: '#b48cff' }),
  (fx) => fall(fx, 24, T.feather, ['#ffffff', '#dff0ff'], { size: [0.3, 0.27] }),
  (fx, b) => fx.emit({ n: 44, tile: T.star4, pos: V(0, 2.8, -2.6), r: 5, vel: V(0, -0.5, 0), velR: 0.3, life: [0.8, 1.6], delay: [0.1, 1], size: [0.02, 0.32], colors: [b.ground[3], '#ffffff'], spin: [1, 3] }),
  (fx, b) => pebbles(fx, 14, [b.ground[2], b.pad]),
  (fx) => fx.emit({ n: 26, tile: T.bubble, add: 0.3, pos: V(0, 0.2, -2.6), r: 5, shape: 'disc', up: 1.8, drag: 0.4, turb: 2, life: [1.2, 2.2], delay: [0, 0.8], size: [0.08, 0.26], colors: ['#c8ff7a', '#d99aff'] }),
  (fx) => fx.emit({ n: 40, tile: T.spark, add: 0.9, pos: V(0, 5, -4), r: 6, shape: 'disc', vel: V(0, -2, 0), velR: 0.8, grav: 5, life: [0.7, 1.1], delay: [0.05, 0.8], size: [0.09, 0.03], stretch: 0.05, color: '#fff2c0', color2: '#ff9a3a' }),
  (fx) => { fall(fx, 30, T.petal, ['#ffc2d4', '#ffe1ea', '#ff9fbb']); pebbles(fx, 5, ['#ab8169']); },
];
export function rain(fx, b, st) { (RAIN[b.ground[0]] || RAIN[8])(fx, b, st); }

// ---- 가끔 일어나는 일 ------------------------------------------------------------
// 돌풍: 풀과 나무가 눕고 잎·눈·모래가 화면을 가로지른다
function gust(fx, st, tile, colors, o = {}) {
  st.say('gust'); st.blow = 1; fx.emit({ n: 34, tile, add: o.add || 0, pos: V(-7.4, o.y || 1.9, -1.2), r: 2.7, vel: V(o.v || 5.4, 0.15, 0.3), velR: 1, flutter: o.flutter == null ? 6 : o.flutter, turb: 1.5, life: [2, 3], delay: [0.1, 1.5], size: o.size || [0.24, 0.21], colors, spin: [2, 8], alpha: o.alpha || 0.95, fadeOut: 0.15, stretch: o.stretch });
  fx.emit({ n: 12, tile: T.streak, add: 0.6, pos: V(-7, 2.2, -3), r: 2.6, vel: V(12, 0, 0), velR: 0.6, life: [0.9, 1.3], delay: [0, 1.6], size: [0.2, 0.12], aspect: 0.32, stretch: 0.1, alpha: 0.34, color: '#ffffff' });
}
function sand(fx, st, colors, haze) {
  gust(fx, st, T.dot, colors, { size: [0.07, 0.05], flutter: 0, v: 7.5, y: 1.2, stretch: 0.035 });
  fx.emit({ n: 12, tile: [T.smokeA, T.smokeB], add: 0.4, pos: V(-7, 0.35, -1.6), r: 2, shape: 'disc', vel: V(5.2, 0.12, 0.2), velR: 0.5, life: [1.8, 2.6], delay: [0, 1.4], size: [0.5, 1.5], aspect: 0.5, alpha: 0.2, color: haze, fadeOut: 0.5 });
}
const emberWind = (fx, st) => gust(fx, st, T.ember, ['#ffb14a', '#ff6a1f'], { add: 1, size: [0.2, 0.08] });
// 화산이 뿜는다
function erupt(fx, st) {
  const v = st.spot('vent'); if (!v) return emberWind(fx, st); st.say('erupt'); fx.light(v, '#ff7a2a', 1.5, 10, 1.8, { env: (p) => Math.sin(Math.min(1, p) * Math.PI) });
  fx.emit({ n: 54, tile: [T.ember, T.glow], pos: v, r: 0.6, vel: V(0, 4.6, 0), velR: 2.2, grav: 4.4, life: [1.3, 2.5], stagger: 1.2, size: [0.8, 0.22], color: '#ffd27a', color2: '#ff3a08' });
  fx.emit({ n: 9, tile: [T.smokeA, T.smokeB], add: 0, pos: v, r: 0.6, up: 1.9, drag: 0.4, life: [2, 3], stagger: 1.1, size: [1.1, 3.6], alpha: 0.6, color: '#8a4a3a', color2: '#2a1a24', spin: [0.1, 0.4], fadeOut: 0.6 });
}
// 먼 송전탑에 번개가 꽂힌다(한 번만, 깜빡이지 않음)
function strike(fx, st) { const v = st.spot('mast') || V(rand(-3.5, 3.5), 0.2, -19); st.say('strike'); st.bolt = 1; fx.bolt(V(v.x + rand(-3, 3), 15, v.z - 1), v, { color: '#cbb6ff', width: 0.15, amp: 1.1, seg: 14, life: 0.42, restrike: 9, branches: 3 }); fx.light(v, '#cbb6ff', 1.6, 9, 0.8); fx.emit({ n: 16, tile: T.spark, add: 0.9, pos: v, out: [1.5, 5], grav: 5, stretch: 0.05, life: [0.4, 0.9], size: [0.34, 0.08], color: '#ffffff', color2: '#ffe75a' }); }
// 별똥별
function star(fx, st, n = 1, color = '#cfe0ff') {
  st.say('star');
  for (let i = 0; i < n; i++) { const p = V(rand(-12, 1), fx.cam.position.y + rand(3.2, 4.8), -26), v = V(rand(11, 14), rand(-2.4, -1.6), 0), d = i * rand(0.25, 0.5); fx.emit({ n: 1, exact: true, tile: T.glow, add: 1, pos: p, vel: v, life: 1, delay: d, size: [0.62, 0.2], sizeVar: 0, color: '#ffffff', hot: 1, fadeOut: 0.4 }); fx.emit({ n: 44, tile: T.glow, add: 1, pos: p, posFn: (t, q) => q.addScaledVector(v, t * 0.9), life: [0.35, 0.6], delay: d, stagger: 0.9, size: [0.4, 0.04], sizeVar: 0.1, color, exact: true }); }
}
const steam = (fx, st) => { st.say('steam'); for (const x of [pick([-5.6, -4.8]), pick([4.6, 5.6])]) fx.emit({ n: 13, tile: [T.smokeA, T.smokeB], pos: V(x, 0.05, rand(-7, -5)), r: 0.12, vel: V(0.3, 2.6, 0), velR: 0.35, drag: 0.7, life: [1, 1.7], stagger: 1.3, size: [0.14, 0.85], add: 0.18, alpha: 0.42, color: '#f2f8fc', grow: 'fast', fadeOut: 0.7 }); };
const swell = (fx, st) => { st.say('swell'); st.wave(V(-9, 0, -7), 2.2); fx.emit({ n: 30, tile: [T.glow, T.dot], add: 0.5, pos: V(-7, 0.4, -3), r: 2.4, vel: V(5, 1.4, 0.3), velR: 0.7, grav: 1.1, life: [1.1, 1.8], delay: [0, 1.2], size: [0.12, 0.08], color: '#f2fdff' }); st.blow = 0.8; };
const bubbles = (fx, st) => { st.say('bubbles'); for (let i = 0; i < 4; i++) { const x = rand(-4.5, 4.5), z = rand(-6, -3.4), d = i * 0.45; fx.emit({ n: 1, exact: true, tile: T.bubble, add: 0.2, pos: V(x, 0.12, z), vel: V(0.1, 0.5, 0), life: 1.15, delay: d, size: [0.05, 0.42], color: '#c8ff7a', sizeVar: 0, fadeOut: 0.05 }); fx.ring({ pos: V(x + 0.11, 0.68, z), color: '#d8ff9a', size: 0.7, dur: 0.3, delay: d + 1.15, width: 0.2 }); } };

const L = { normal: ['#ffffff', '#ffe9a8', '#a8e46a'], grass: ['#8fe05a', '#c9f07a', '#5fc44a'], bug: ['#c6cf58', '#ffc44d', '#e8a03a'], fairy: ['#ffc6e6', '#ffffff', '#ffd9ee'], fighting: ['#ffc2d4', '#ffe1ea', '#ff9fbb'] };
const DO = {
  normal: [(f, s) => gust(f, s, [T.petal, T.leaf], L.normal)], grass: [(f, s) => gust(f, s, T.leaf, L.grass)], bug: [(f, s) => gust(f, s, [T.leaf, T.glow], L.bug, { add: 0.2 })], fairy: [(f, s) => gust(f, s, T.petal, L.fairy), (f, s) => star(f, s, 2, '#ffd0f0')], fighting: [(f, s) => gust(f, s, T.petal, L.fighting)],
  fire: [erupt, emberWind], water: [swell], electric: [strike], ice: [(f, s) => gust(f, s, T.snow, ['#ffffff'], { v: 7, size: [0.2, 0.17], flutter: 2 }), (f, s) => star(f, s, 1)],
  psychic: [(f, s) => star(f, s, 3, '#ff9ee8')], dragon: [(f, s) => star(f, s, 2, '#ffd8a8'), (f, s) => gust(f, s, T.ember, ['#b9a0ff', '#ffcf8a'], { add: 0.8, size: [0.18, 0.08] })],
  ground: [(f, s) => sand(f, s, ['#ffe9bd', '#f2cf94', '#d9a55c'], '#f6dcae')], rock: [(f, s) => sand(f, s, ['#ecd6bc', '#cfae8e', '#a98a6e'], '#dcc0a4'), (f, s) => { s.say('pebbles'); pebbles(f, 6, ['#8f7e6a', '#a08c74']); }],
  flying: [(f, s) => gust(f, s, T.feather, ['#ffffff', '#dff0ff'], { v: 7, size: [0.3, 0.27] })], poison: [bubbles], ghost: [(f, s) => star(f, s, 1, '#c8b8ff'), (f, s) => gust(f, s, T.leaf, ['#5a4f90', '#7a6cb8'], { v: 4 })], dark: [(f, s) => gust(f, s, [T.leaf, T.ember], ['#8a4a5a', '#c86a5a'], { v: 4.4 }), (f, s) => star(f, s, 1, '#ff9a8a')], steel: [steam],
};
export const LEAFS = L;
export function weather(fx, st, i) { const a = DO[st.key]; if (a) (a[i] || pick(a))(fx, st); }
