// 무대 위의 포켓몬 알: 상대 자리에 놓이고 → 두드리면 금이 가고 → 빛이 새어 나오다 껍데기가 터지며 아기 포켓몬이 태어난다.
// 알도 포켓몬과 같은 방식(그림을 무대에 세움)으로 보여 주므로 새로 만드는 셰이더가 없다.
import * as THREE from 'three';
import { V, TAU, ease, rgb } from './common.js';
import { T } from './fx.js';
import { TYPE_COLORS } from '../creatures.js';

const col = (t) => TYPE_COLORS[t] || '#ffffff', SHELL = 0xfff0d2, art = (type, k) => ({ id: `egg:${type}:${k}`, name: '포켓몬 알', type, scale: 0.62 });
const hop = (c, n, h, delay = 0) => c.pose(0.34 * n, (m, p) => { const q = p * n, u = Math.abs(Math.sin(q * Math.PI)); m.y += u * h; m.sy *= 1 + (u - 0.5) * 0.12; m.sx *= 1 - (u - 0.5) * 0.1; m.rot += Math.sin(q * Math.PI) * 0.06; }, { delay });

export class EggShow {
  constructor(S, type) {
    this.S = S; this.type = type; this.lv = 0; this.over = false; this.arts = []; S.removeEnemy(); S.camReset(4); S.setDim(1); const c = (this.c = S._placeLater(art(type, 0)));
    for (const k of [1, 2, 3]) c.prepare(art(type, k)).then((p) => { this.arts[k] = p; }).catch(() => {});
    S.fx.after(0.7, () => { if (!c.dead) { S.cam({ at: c.center(), k: 0.4, zoom: 1.22, rate: 2.4 }); S.turn({ yaw: -10, low: 0.3, push: 0.08, w: 1.6 }); } }); this._idle(1.3);
  }
  _idle(t) { this.S.fx.after(t, () => { if (this.over || this.c.dead) return; this.wiggle(0.07); this._idle(1.1 + Math.random() * 0.7); }); }
  wiggle(k) { this.S._busy(0.8); this.c.pose(0.6, (m, p) => { m.rot += Math.sin(p * TAU * 1.5) * k * (1 - p); m.sy *= 1 - 0.03 * Math.sin(p * Math.PI); }); }

  // 톡! 두드릴 때마다 금이 하나씩 간다. 지금까지 두드린 수를 돌려준다
  tap() {
    const { S, c } = this, fx = S.fx; if (this.over || c.dead) return this.lv; this.lv++; const k = Math.min(3, this.lv); if (this.arts[k]) c.wear(this.arts[k]);
    S.say('crack', k); S.shake(0.12 + k * 0.05); S._busy(1.2); const at = c.center(), up = V(at.x + (k % 2 ? 0.16 : -0.18), at.y + c.H * 0.14, at.z + 0.3);
    c.pose(0.46, (m, p) => { const q = Math.sin(p * Math.PI); m.sy *= 1 - 0.13 * q; m.sx *= 1 + 0.11 * q; m.rot += Math.sin(p * TAU * 2) * 0.12 * (1 - p); });
    fx.ring({ pos: up, color: '#fff2b8', size: 0.9 + k * 0.3, dur: 0.36 }); fx.emit({ n: 8 + k * 4, tile: [T.star4, T.glow], pos: up, out: [1, 2.6], drag: 2, grav: 2.4, life: [0.35, 0.7], size: [0.14, 0.02], color: '#fff6cc', spin: [1, 3] });
    for (let i = 0; i < 2 + k; i++) this._shard(up, 0.05 + Math.random() * 0.03, 1.5, 2.4); return this.lv;
  }
  _shard(p, s, out, up) {
    const a = Math.random() * TAU, f = this.c.home.y; this.S.fx.chunk('rock', { pos: p, scale: V(s, s, s * 0.35), rot: new THREE.Euler(a, a * 2, 0), color: Math.random() < 0.28 ? col(this.type) : SHELL, life: 0.9 + Math.random() * 0.4, vel: V(Math.cos(a) * out * (0.4 + Math.random()), up * (0.6 + Math.random() * 0.6), Math.sin(a) * out * 0.5 + 0.4), grav: 8, spin: 5, floor: f + 0.03 });
  }

  // 태어난다! 빛이 새어 나오고(0.95초) 껍데기가 터진다. 아기가 자리를 잡으면 done
  hatch(def, done) {
    const { S, c } = this, fx = S.fx; if (this.over) return; this.over = true; S.preload(def); if (c.dead) { done && done(); return; } if (this.arts[3]) c.wear(this.arts[3]); const at = c.center(), k = col(def.type);
    S._busy(4.5); S.say('hatch'); S.setDim(0.42); S.cam({ at, k: 0.55, zoom: 1.34, rate: 3 }); S.turn({ yaw: 12, low: 0.42, push: 0.12, w: 2 }); c.u.uFlashCol.value.copy(rgb('#fff3c0'));
    c.pose(1.2, (m, p) => { const q = Math.min(1, p * 1.25); m.rot += Math.sin(p * 62) * 0.055 * (0.35 + q); m.sx *= 1 + Math.sin(p * 71) * 0.03 * q; m.flash = Math.max(m.flash, 0.8 * q * q); });
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU) / 7.6, L = 2.1 + (i % 3) * 0.35; fx.beam({ from: at, to: V(at.x + Math.cos(a) * L, at.y - Math.sin(a) * L * 0.9, at.z + 0.2), color: '#ffe27a', core: '#ffffff', width: 0.2, grow: 0.22, hold: Math.max(0.1, 0.5 - i * 0.05), fade: 0.18, flat: true, delay: 0.2 + i * 0.07, tip: 1 }); }
    fx.emit({ n: 44, tile: T.glow, pos: at, r: 2, shape: 'shell', to: at, attract: 8, drag: 1.5, life: [0.5, 0.8], delay: [0, 0.4], size: [0.12, 0.03], color: '#fff3c0', color2: k }); fx.light(at, '#ffe9a0', 1.8, 6, 1.1);
    fx.after(0.95, () => {
      if (c.dead) return; S.say('burst'); S.flash('#fff6d8', 0.4, 0.55); S.shake(0.4); S.removeEnemy(); for (let i = 0; i < 16; i++) this._shard(V(at.x + (Math.random() - 0.5) * 0.7, at.y + (Math.random() - 0.5) * 0.9, at.z + 0.2), 0.08 + Math.random() * 0.1, 3, 3.6);
      fx.flare({ pos: at, color: '#ffffff', size: 2.3, dur: 0.42 }); for (let i = 0; i < 2; i++) fx.ring({ pos: at, color: i ? k : '#ffffff', size: 2.3 + i, dur: 0.6, delay: i * 0.08, width: 0.25 });
      fx.emit({ n: 60, tile: [T.star4, T.star5, T.heart], pos: at, out: [1.8, 4.6], drag: 2.2, grav: 1.4, life: [0.7, 1.3], size: [0.2, 0.04], colors: ['#ffffff', '#ffe27a', '#ffb0d0', k], spin: [1, 4] });
      const b = (this.baby = S._placeLater(def)); b.ready.then((ok) => { if (!ok || b.dead) return; b.pose(0.5, (m, p) => { m.scale *= 0.12 + 0.88 * ease.outBack(p); m.y += Math.sin(p * Math.PI) * 0.55; }); hop(b, 3, 0.3, 0.75); });
      fx.after(0.2, () => S.setDim(1)); fx.after(0.95, () => { if (S.ally && !S.ally.dead) hop(S.ally, 2, 0.24); if (!b.dead) { const t = b.top(); fx.emit({ n: 9, tile: T.heart, add: 0, pos: t, r: 0.5, vel: V(0, 0.9, 0), velR: 0.35, life: [0.8, 1.3], size: [0.16, 0.28], colors: ['#ff8fb8', '#ff5a8a', '#ffc2d8'], rot: 0, stagger: 0.5 }); } });
      fx.after(1.6, () => { S.camReset(2.4); done && done(); });
    });
  }
  // 내 포켓몬 곁으로 깡총깡총 뛰어온다(알이면 품으로)
  join(done) {
    const S = this.S, c = S.enemy; if (!c || c.dead || !c.loaded) { S.removeEnemy(); done && done(); return; } this.over = true; const A = S.ally ? S.ally.home : V(1.6, 0, 2.6), dx = A.x - c.home.x, dz = A.z - c.home.z; S._busy(1.6); S.camReset(3);
    c.pose(0.8, (m, p) => { const h = Math.abs(Math.sin(p * Math.PI * 3)); m.x += dx * p * 0.92; m.z += (dz - 0.2) * p; m.y += h * 0.5; m.sy *= 1 + (h - 0.5) * 0.12; m.scale *= 1 - 0.35 * p; m.alpha *= Math.min(1, (1 - p) * 5); }, { done: () => { if (S.enemy === c) S.removeEnemy(); done && done(); } });
  }
}
