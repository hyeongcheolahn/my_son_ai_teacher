// 센 기술 도전: 힘을 모으는 장면(1.2초)과, 어려운 문제를 푸는 동안 몸에 도는 기운, 빗나갔을 때 기운이 흩어지는 장면.
import { V, TAU, rgb, mixRgb } from './common.js';
import { T } from './fx.js';
import { SHOT } from './film.js';
import { TYPE_COLORS } from '../creatures.js';

const hump = (p) => Math.sin(Math.min(1, p) * Math.PI), kOf = (A) => TYPE_COLORS[A.def.teraType || A.def.type] || '#ffb347';

// 몸에 도는 기운을 켜고 끈다. 끄면 메가·전설처럼 원래 있던 기운으로 돌아간다
export function setCharged(S, on) {
  const A = S.ally; if (!A || A.dead) return;
  if (on) { const k = kOf(A); A.auraBase = 0.85; A.setAura(k, 0, 0.3, mixRgb(k, '#ff3a2a', 0.45)); } else if (S.charging) { A.auraBase = 0; A.auraA = 0; S._baseAura(A, A.def); }
  S.charging = on;
}

export function playCharge(S) {
  S.say('charge'); const A = S.ally; if (!A || A.dead || !A.loaded) return; const fx = S.fx, c = A.center(), f = A.foot(), k = kOf(A);
  S.film.cut(0.02, () => (A.dead ? null : SHOT.orbit(S, A, S.enemy, { from: 125, to: 40, dur: 1.15, fill: 0.56, y: 0.45 }))); S.film.end(1.3, 0.55);
  S._busy(2.1); S.setDim(0.42); S.cam({ at: c, k: 0.5, zoom: 1.26, rate: 3.4 }); S.turn({ yaw: -14, low: 0.46, push: 0.13, w: 2.6 }); A.u.uFlashCol.value.copy(rgb(k)).lerp(rgb('#ffffff'), 0.35);
  fx.decal({ pos: f, y: f.y + 0.02, mode: 'rune', color: k, size: 1.75, dur: 1.5, in: 0.4, spin: 2.6 });
  A.pose(1.05, (m, p) => { const q = p * p; m.sy *= 1 - 0.1 * hump(p); m.sx *= 1 + 0.08 * hump(p) + Math.sin(p * 74) * 0.014 * q; m.flash = Math.max(m.flash || 0, 0.34 * q); });     // 웅크리고 부르르 떤다
  A.pose(0.42, (m, p) => { const q = hump(p); m.y += (S.calm ? 0.2 : 0.75) * q; m.sy *= 1 + 0.12 * q; m.sx *= 1 - 0.06 * q; m.flash = Math.max(m.flash || 0, 0.34 * (1 - p)); }, { delay: 1.02, done: () => A.u.uFlashCol.value.set(1, 1, 1) });
  fx.tween(1, (p) => { A.auraA = 1.15 * p; }, () => { A.auraA = 0; }); setCharged(S, true); A.auraBase = 0; fx.after(1, () => { if (S.charging && !A.dead) A.auraBase = 0.85; });
  fx.emit({ n: 64, tile: [T.glow, T.star4], pos: c, shape: 'shell', r: 1.9, to: c, attract: 15, drag: 2.4, life: [0.5, 0.8], delay: [0, 0.6], size: [0.15, 0.03], color: '#ffffff', color2: k, stagger: 0.5 });
  fx.emit({ n: 40, tile: [T.streak, T.spark], pos: f, shape: 'ring', r: A.W * 0.45, vel: V(0, 3.1, 0), velR: 0.25, stretch: 0.07, life: [0.4, 0.7], delay: [0.15, 0.5], size: [0.15, 0.04], color: '#fff1c4', color2: k, stagger: 0.5 });
  for (let i = 0; i < 2; i++) fx.ring({ pos: c, color: k, size: 2.3 - i * 0.4, dur: 0.5, delay: 0.18 + i * 0.36, inward: true, alpha: 0.7 }); fx.light(c, k, 1.1, 5.5, 1.3, { env: (p) => (p < 0.8 ? p / 0.8 : (1 - p) / 0.2) });
  fx.after(1.02, () => { if (A.dead) return; S.shake(0.34); fx.ring({ pos: V(f.x, f.y + 0.03, f.z), color: k, size: 3, dur: 0.55, ground: true }); fx.ring({ pos: c, color: '#ffffff', size: 2.2, dur: 0.42 });
    fx.emit({ n: 26, tile: [T.star4, T.glow], pos: c, out: [1.6, 4], drag: 2.2, grav: 1, life: [0.4, 0.8], size: [0.18, 0.03], color: '#ffffff', color2: k, spin: [1, 4] }); });
  fx.after(1.2, () => { S.setDim(1); S.camReset(4); });
}

// 앗, 빗나갔다: 모은 기운이 연기처럼 흩어지고 고개를 젓는다
export function playFizzle(S) {
  S.say('fizzle'); const A = S.ally; setCharged(S, false); if (!A || A.dead || !A.loaded) return; const fx = S.fx, c = A.center(), t = A.top(); S._busy(1.2);
  A.pose(0.85, (m, p) => { m.rot += Math.sin(p * TAU * 2) * 0.07 * (1 - p); m.sy *= 1 - 0.07 * hump(p); });
  fx.emit({ n: 16, exact: true, tile: [T.smokeA, T.smokeB], add: 0, pos: c, shape: 'shell', r: A.W * 0.3, out: [0.4, 1.1], up: 0.8, drag: 1.6, life: [0.6, 1], size: [0.35, 0.8], color: '#d9dfef', color2: '#8a93ad', alpha: 0.55 });
  fx.emit({ n: 14, tile: T.glow, pos: t, out: [0.6, 1.8], drag: 1.6, grav: 2.2, life: [0.4, 0.8], size: [0.12, 0.02], color: '#ffffff', color2: kOf(A) });
}
