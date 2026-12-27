// 문제를 푸는 동안에도 살아 있게: 몇 초에 한 번씩 깡충 뛰고, 발을 구르고, 두리번거리고, 상대에게 성큼 다가서며 겁을 준다.
// 동작 하나는 pose 하나로만 만든다 → 공격이 시작되면 Creature.still()이 바로 멈추고 제자리에 세운다.
import { V, TAU, clamp01, ease, rand } from './common.js';
import { T } from './fx.js';
import { TYPE_COLORS } from '../creatures.js';

const hump = (p) => Math.sin(clamp01(p) * Math.PI);
const dust = (S, c, n = 6) => { if (c.hover < 0.05) S.fx.emit({ n, tile: [T.smokeA, T.smokeB], add: 0, pos: V(c.home.x + c.m.x, c.home.y + c.gd + 0.05, c.home.z + c.m.z), shape: 'ring', r: 0.3 * c.size, out: [0.5, 1.2], up: 0.35, drag: 3, life: [0.35, 0.6], size: [0.1, 0.34], alpha: 0.45, color: '#eadfcc', grow: 'fast' }); };
// k: 움직임의 크기(동작 줄이기를 켜면 작게), F: 상대 쪽 방향, d: 화면에서 상대가 있는 쪽(-1 왼쪽)
const ACT = {
  hop: { dur: 0.86, fn: (c, k) => (m, p) => { const u = (p * 2) % 1, h = hump(u), g = Math.pow(1 - h, 3); m.y += 0.4 * k * h; m.sy *= 1 - 0.13 * k * g; m.sx *= 1 + 0.09 * k * g; }, at: [[0.5, (S, c) => dust(S, c, 4)], [0.98, (S, c) => dust(S, c)]] },
  // 상대에게 성큼 다가서며 쿵
  dare: { dur: 1.15, fn: (c, k, F, d) => (m, p) => { const e = p < 0.2 ? ease.outCubic(p / 0.2) : p < 0.55 ? 1 : 1 - ease.inOut((p - 0.55) / 0.45), b = p > 0.55 ? hump((p - 0.55) / 0.45) : hump(p / 0.2); m.x += F.x * 0.55 * k * e; m.z += F.z * 0.55 * k * e; m.y += 0.22 * k * b; m.lean += d * 0.12 * k * e; m.sy *= 1 + 0.05 * k * Math.sin(p * 44) * (p > 0.2 && p < 0.55 ? 1 : 0); }, at: [[0.2, (S, c) => { dust(S, c, 9); if (c.H > 2) S.shake(0.1); }], [0.98, (S, c) => dust(S, c, 4)]] },
  // 옆으로 왔다 갔다 춤추듯
  dance: { dur: 1.5, fn: (c, k, F) => (m, p) => { const s = Math.sin(p * TAU) * 0.34 * k; m.x += -F.z * s; m.z += F.x * s; m.y += Math.abs(Math.sin(p * TAU * 2)) * 0.18 * k; m.rot += Math.cos(p * TAU) * 0.09 * k * hump(p); }, at: [[0.5, (S, c) => dust(S, c, 3)]] },
  look: { dur: 1.7, fn: (c, k) => (m, p) => { const w = hump(p); m.yaw += Math.sin(p * TAU) * 0.62 * k * Math.min(1, w * 1.6); m.rot += Math.sin(p * TAU + 0.5) * 0.04 * k * w; } },
  // 부르르 몸을 턴다
  shiver: { dur: 0.72, fn: (c, k) => (m, p) => { const w = hump(p); m.rot += Math.sin(p * 62) * 0.055 * k * w; m.sx *= 1 + Math.sin(p * 62 + 1) * 0.035 * k * w; m.y += 0.05 * k * w; }, at: [[0.25, (S, c) => S.fx.emit({ n: 9, tile: [T.glow, T.star4], pos: c.center(), r: c.W * 0.3, out: [0.7, 1.9], up: 0.5, grav: 1.6, drag: 1.4, life: [0.5, 0.9], size: [0.13, 0.03], color: '#ffffff', color2: TYPE_COLORS[c.def.type] || '#ffffff', spin: [1, 3] })]] },
  // 가슴을 펴고 기운을 한 번 뿜는다
  proud: { dur: 1.2, fn: (c, k) => (m, p) => { const w = p < 0.2 ? -0.5 * hump(p / 0.2) : hump((p - 0.2) / 0.8); m.sy *= 1 + 0.1 * k * w; m.sx *= 1 - 0.04 * k * w; m.lean += Math.sin(p * 9) * 0.02 * k; if (!c.auraBase) c.auraA = 0.75 * Math.max(0, w) * (p < 1 ? 1 : 0); } },
  // 공중제비
  flip: { dur: 0.95, fn: (c, k, F, d) => (m, p) => { const j = clamp01((p - 0.14) / 0.72), h = hump(j), q = p < 0.14 ? hump(p / 0.14) : p > 0.86 ? hump((p - 0.86) / 0.14) : 0; m.y += 0.85 * h; m.roll += d * TAU * ease.inOut(j); m.sy *= 1 - 0.16 * q; m.sx *= 1 + 0.12 * q; }, at: [[0.14, (S, c) => dust(S, c, 5)], [0.86, (S, c) => dust(S, c, 8)]] },
  // 떠 있는 포켓몬: 8자로 날기 / 휙 솟았다 내려오기
  swoop: { dur: 2, fn: (c, k) => (m, p) => { const w = Math.min(1, p * 6, (1 - p) * 6); m.x += Math.sin(p * TAU) * 0.5 * k * w; m.y += Math.sin(p * TAU * 2) * 0.24 * k * w; m.rot -= Math.cos(p * TAU) * 0.16 * k * w; } },
  rise: { dur: 1.15, fn: (c, k) => (m, p) => { m.y += (p < 0.22 ? -0.16 * hump(p / 0.44) : 0.5 * hump((p - 0.22) / 0.78)) * k; m.sy *= 1 + 0.07 * k * hump((p - 0.22) / 0.6); } },
};
const LAND = ['hop', 'dare', 'dance', 'look', 'shiver', 'proud', 'hop', 'dare', 'flip'], SKY = ['swoop', 'rise', 'look', 'dare', 'swoop', 'proud', 'flip'], HEAVY = ['dare', 'proud', 'look', 'shiver', 'dare', 'hop'], GENTLE = ['look', 'proud', 'rise', 'shiver'];

function play(S, c, name) {
  const A = ACT[name], foe = c.side === 'ally' ? S.enemy : S.ally, F = foe ? V(foe.pad.x - c.pad.x, 0, foe.pad.z - c.pad.z).normalize() : V(0, 0, 0), fn = A.fn(c, S.calm ? 0.35 : 1, F, c.side === 'ally' ? -1 : 1), at = (A.at || []).map((x) => [...x]);
  c.idle = c.pose(A.dur, (m, p) => { fn(m, p); while (at.length && p >= at[0][0]) at.shift()[1](S, c); }, { done: () => { c.idle = null; c.auraA = 0; } }); S.lively = Math.max(S.lively || 0, A.dur + 0.3);
}

// 매 프레임. 공격·등장 같은 장면이 돌아가는 동안에는 쉰다
export function idleTick(S, dt) {
  S.lively = Math.max(0, (S.lively || 0) - dt); if (S.busyT > 0.15 || S.film.on || S._evo || S._swp || S._modal) return; let on = S.cast.some((c) => c.idle);
  for (const c of S.cast) {
    if (!c.loaded || c.dead || c.proc || c.idle || c.down || c.going || c.poses.length || c.m.alpha < 0.95 || (S.weak && S.weak.c === c)) continue;
    c.idleT = (c.idleT == null ? rand(1.4, 3.4) : c.idleT) - dt; if (c.idleT > 0) continue; if (on) { c.idleT = rand(0.25, 0.7); continue; }      // 둘이 한꺼번에 움직이지 않게
    const list = S.calm ? GENTLE : c.def.boss || c.H > 3.2 ? HEAVY : c.hover > 0.05 ? SKY : LAND; let k = Math.floor(Math.random() * list.length); if (list[k] === c.idleWas) k = (k + 1) % list.length; const name = c.idleNext || list[k]; c.idleNext = null; c.idleWas = name; play(S, c, name); on = true; c.idleT = rand(3, 6) * (S.calm ? 1.7 : 1);
    if (name === 'dare' && !S.calm && Math.random() < 0.6) { const foe = c.side === 'ally' ? S.enemy : S.ally; if (foe && !foe.idle) { foe.idleT = ACT.dare.dur * 0.75; foe.idleNext = foe.hover > 0.05 ? 'rise' : Math.random() < 0.5 ? 'dare' : 'hop'; } }      // 겁을 주면 상대도 맞받아친다
  }
}
