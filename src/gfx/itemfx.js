// 아이템을 썼을 때의 짧은 3D 연출(1.4초 안). 문제 풀기를 멈추지 않고 전투 장면에만 겹쳐 나온다.
import { V, TAU, rgb } from './common.js';
import { T } from './fx.js';

const hump = (p) => Math.sin(Math.min(1, p) * Math.PI);

// 몸에 잠깐 기운이 돈다. 메가·전설처럼 원래 기운이 있으면 끝난 뒤 되돌린다.
function glow(S, A, c1, c2, dur, k) {
  const base = A.auraBase; A.setAura(c1, 0, 0.28, c2);
  S.fx.tween(dur, (p) => { A.auraA = k * hump(p); }, () => { A.auraA = 0; if (base && !A.dead) S._baseAura(A, A.def); });
}
// 몸 색이 부드럽게 물들었다 돌아온다(번쩍이지 않게 한 번만)
function tint(A, color, dur, k) {
  A.u.uFlashCol.value.copy(rgb(color));
  A.pose(dur, (m, p) => { m.flash = Math.max(m.flash || 0, k * hump(p)); }, { done: () => A.u.uFlashCol.value.set(1, 1, 1) });
}
// 기뻐서 통통 뛴다
const hop = (A, n, h) => A.pose(0.32 * n, (m, p) => { const q = p * n; m.y += Math.abs(Math.sin(q * Math.PI)) * h * (1 - p * 0.4); m.rot += Math.sin(q * Math.PI) * 0.05; });

const USE = {
  // ---- 내 포켓몬 ----
  heal(S, A, big) {
    const fx = S.fx, f = A.foot(), r = Math.max(0.6, A.W * 0.34); glow(S, A, '#8dffb4', '#27c46c', 1.2, 0.7); tint(A, '#a8ffc6', 0.9, 0.28);
    fx.ring({ pos: V(f.x, f.y + 0.03, f.z), color: '#8dffb4', size: 1.7, dur: 0.7, ground: true }); fx.light(A.center(), '#7dffaa', 0.7, 4, 1.1);
    fx.emit({ n: big ? 26 : 16, tile: T.cross, pos: f, shape: 'ring', r, vel: V(0, 1.5, 0), velR: 0.12, life: [0.75, 1.15], size: [0.27, 0.12], color: '#eafff0', color2: '#4be38a', stagger: 0.5, rot: 0 });
    fx.emit({ n: big ? 40 : 24, tile: [T.glow, T.star4], pos: f, shape: 'ring', r: r * 1.15, swirl: 2.4, center: A.center(), vel: V(0, 1.7, 0), life: [0.7, 1.1], size: [0.12, 0.03], color: '#ffffff', color2: '#6dffa6', stagger: 0.6 });
  },
  power(S, A) {
    const fx = S.fx, f = A.foot(), c = A.center(); glow(S, A, '#ff7a3a', '#e01f2f', 1.35, 1.05); tint(A, '#ffa070', 0.8, 0.32); S.shake(0.2);
    A.pose(0.7, (m, p) => { const k = hump(p); m.sx *= 1 - k * 0.05; m.sy *= 1 + k * 0.09; });
    fx.ring({ pos: V(f.x, f.y + 0.03, f.z), color: '#ff6a3a', size: 2.1, dur: 0.6, ground: true }); fx.light(c, '#ff7a4a', 0.9, 5, 1);
    fx.emit({ n: 34, tile: [T.streak, T.spark], pos: f, shape: 'ring', r: A.W * 0.4, vel: V(0, 3.4, 0), velR: 0.2, stretch: 0.07, life: [0.4, 0.7], size: [0.16, 0.04], color: '#ffd9a0', color2: '#ff3a2a', stagger: 0.6 });
  },
  candy(S, A) {
    const fx = S.fx, f = A.foot(), c = A.center(); glow(S, A, '#ffd76a', '#b46aff', 1.2, 0.75); tint(A, '#ffe6a0', 0.9, 0.24); hop(A, 2, 0.24);
    fx.ring({ pos: c, color: '#ffe27a', size: 2, dur: 0.6 }); fx.light(c, '#ffe08a', 0.7, 5, 0.9);
    fx.emit({ n: 34, tile: [T.star4, T.star5], pos: f, shape: 'ring', r: 1, swirl: 5, center: c, vel: V(0, 1.7, 0), life: [0.8, 1.2], size: [0.2, 0.04], colors: ['#ffe27a', '#ffffff', '#ff9ad0', '#9fd8ff'], stagger: 0.6, spin: [1, 4] });
  },
  revive(S, A) {
    const fx = S.fx, f = A.foot(), c = A.center(); glow(S, A, '#ffe27a', '#ff9a2a', 1.4, 0.95); tint(A, '#ffe9a0', 1, 0.38); hop(A, 1, 0.35);
    fx.flare({ pos: c, color: '#ffe9a8', size: 1.2, dur: 0.4 }); fx.light(c, '#ffe08a', 0.95, 6, 1.1); for (let i = 0; i < 2; i++) fx.ring({ pos: V(f.x, f.y + 0.03, f.z), color: i ? '#ffffff' : '#ffd23f', size: 2 + i, dur: 0.6, delay: i * 0.12, ground: true });
    fx.emit({ n: 46, tile: [T.star4, T.glow, T.feather], pos: c, out: [1.2, 3.4], up: 1.4, drag: 1.8, grav: 1.1, life: [0.7, 1.25], size: [0.2, 0.04], color: '#fff6c8', color2: '#ffb52a', spin: [1, 3] });
  },
  // 친해진 포켓몬이 쓰러지지 않고 버틴다: 분홍 기운과 하트
  bond(S, A) {
    const fx = S.fx, f = A.foot(), c = A.center(); glow(S, A, '#ff9ac4', '#ff5a8a', 1.5, 0.95); tint(A, '#ffc2d8', 1, 0.32); hop(A, 1, 0.3); fx.light(c, '#ff9ac0', 0.8, 6, 1.2);
    for (let i = 0; i < 2; i++) fx.ring({ pos: V(f.x, f.y + 0.03, f.z), color: i ? '#ffffff' : '#ff8fb8', size: 1.8 + i * 0.9, dur: 0.65, delay: i * 0.14, ground: true });
    fx.emit({ n: 18, exact: true, tile: T.heart, add: 0, pos: f, shape: 'ring', r: Math.max(0.6, A.W * 0.42), vel: V(0, 1.6, 0), velR: 0.3, drag: 0.6, life: [0.9, 1.4], size: [0.2, 0.32], colors: ['#ff8fb8', '#ff5a8a', '#ffc2d8'], rot: 0, spin: [0.1, 0.4], stagger: 0.6, fadeOut: 0.35 });
    fx.emit({ n: 24, tile: [T.star4, T.glow], pos: f, shape: 'ring', r: A.W * 0.5, swirl: 2, center: c, vel: V(0, 1.6, 0), life: [0.7, 1.1], size: [0.14, 0.03], color: '#ffffff', color2: '#ff9ac4', stagger: 0.6 });
  },
  // ---- 야생 포켓몬(열매를 받아먹는다) ----
  love(S, F) { hop(F, 2, 0.24); berry(S, F, T.heart, ['#ff8fb8', '#ff5a8a', '#ffc2d8'], 13); },
  calm(S, F) {
    F.pose(1.3, (m, p) => { const k = hump(p); m.rot += Math.sin(p * TAU) * 0.06 * k; m.sy *= 1 - k * 0.04; }); berry(S, F, T.note, ['#ffb81f', '#8d4dff', '#1f9dff'], 11, 1.45);
    const f = F.foot(); S.fx.ring({ pos: V(f.x, f.y + 0.03, f.z), color: '#c9a0ff', size: 1.9, dur: 0.9, ground: true });
  },
  lucky(S, F) { hop(F, 2, 0.2); berry(S, F, [T.star4, T.star5], ['#ffe14d', '#fff6b8', '#ffb52a'], 18); },
};
function berry(S, F, tile, colors, n, k = 1) {
  const t = F.top(); S.fx.light(F.center(), colors[0], 0.45, 4, 0.8);
  S.fx.emit({ n, exact: true, tile, add: 0, pos: V(t.x, t.y - F.H * 0.3, t.z + 0.2), shape: 'disc', r: F.W * 0.4, vel: V(0, 1.1, 0), velR: 0.35, drag: 0.8, life: [0.8, 1.3], size: [0.2 * k, 0.3 * k], colors, rot: 0, spin: [0.1, 0.5], stagger: 0.55, fadeOut: 0.35 });
}

export function playItem(S, kind, big = false) {
  S.say('item', kind);
  const A = kind === 'love' || kind === 'calm' || kind === 'lucky' ? S.enemy : S.ally; if (!USE[kind] || !A || A.dead || !A.loaded) return;
  S._busy(1.7); USE[kind](S, A, big);
}
