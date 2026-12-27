// 맞는 순간을 더 크게. 모든 기술이 함께 쓰는 조각들이고 moves.js의 hit가 부른다.
//  beat 숫자 하나가 뜨는 때 / rapid 톡톡 이어지는 연타 / spray 때린 쪽으로 뚫고 나가는 기운 / shards 카메라를 스쳐 가는 파편
//  thrown 하늘로 튕겨 올랐다가 쿵 / gush 땅이 갈라지며 솟는 타입의 기운 / close 얼굴을 바짝 비추는 짧은 컷
import * as THREE from 'three';
import { mixRgb, rand, clamp01, ease, TAU, V } from './common.js';
import { T } from './particles.js';
import { ACT, hump } from './moves.js';
import { STUFF } from './moves2.js';

const up = (p, h, x = 0) => V(p.x + x, p.y + h, p.z);
// 잠깐 몸을 이펙트보다 앞에 그린다(폭발을 뚫고 나올 때, 얼굴을 비출 때)
const front = (fx, c, dur, delay = 0) => { const was = 6, back = () => { c.body.renderOrder = was; }; fx.tween(dur, () => { if (!c.dead) c.body.renderOrder = 23; }, back, { delay }).cleanup = back; };
const pillar = (a, p, t, h, o = {}) => a.fx.beam({ from: p, to: up(p, h), color: a.k.m, core: a.k.l, width: 0.2, tip: 0.55, rough: 1.2, grow: 0.09, hold: 0.2, fade: 0.28, delay: t, flow: 3, ...o });
const spout = (a, p, t, n, o = {}) => a.fx.emit({ ...STUFF[a.ty], n, pos: up(p, 0.1), r: 0.12, vel: V(0, 4.6, 0), velR: 0.9, grav: 8, drag: 0.5, life: [0.55, 0.95], delay: [t, t + 0.16], ...o });
const spike = (a, p, t, h, w, kind, color) => a.fx.erupt(kind, { pos: up(p, -0.12), scale: V(0.24, h * 0.42, 0.24), tilt: new THREE.Euler(Math.sin(w) * 0.42, rand(0, TAU), -Math.cos(w) * 0.42), color, life: rand(0.85, 1.05), delay: t });
// 갈라진 틈에서 솟는 것. (연출, 자리, 때, 높이, 방향)
const JET = {
  fire: (a, p, t, h) => { pillar(a, p, t, h, { color: '#ff5a10', core: '#fff0a8', rough: 1.6, width: 0.26 }); a.flames(t, up(p, 0.2), 6, { up: 4.2, r: 0.16, size: [0.5, 0.08], spread: 0.16 }); },
  water: (a, p, t, h) => { pillar(a, p, t, h * 1.1, { color: '#2f9dff', core: '#eafcff', solid: 0.6, rough: 1 }); spout(a, p, t, 9, { stretch: 0.02 }); },
  grass: (a, p, t, h) => { pillar(a, p, t, h * 0.9, { width: 0.13 }); spout(a, p, t, 8, { grav: 3, flutter: 5, life: [0.8, 1.3] }); },
  electric: (a, p, t, h) => { for (let j = 0; j < 2; j++) a.fx.bolt(p, up(p, h, rand(-0.5, 0.5)), { color: '#ffe03a', width: 0.055, amp: 0.35, seg: 8, life: 0.26, restrike: 0.13, branches: 1, delay: t + j * 0.09 }); spout(a, p, t, 6, { stretch: 0.05 }); },
  ice: (a, p, t, h, w) => { spike(a, p, t, h * 1.05, w, 'crystal', '#a8ecff'); spout(a, p, t, 6, { grav: 3 }); },
  rock: (a, p, t, h, w) => { spike(a, p, t, h, w, 'spike', '#a08870'); a.chips(t, { pos: up(p, 0.2), n: 2, s: 1.1, color: '#8c7257' }); a.dust(t, p, 4, '#d8c8b0'); },
  ground: (a, p, t, h, w) => { spike(a, p, t, h, w, 'spike', '#b8834a'); a.chips(t, { pos: up(p, 0.2), n: 2, s: 1.1, color: '#9a6a38' }); a.dust(t, p, 5, '#e0c090'); },
  steel: (a, p, t, h, w) => { spike(a, p, t, h, w, 'crystal', '#c4d8f0'); spout(a, p, t, 6, { stretch: 0.04 }); },
};
const HARD = { ice: ['crystal', '#c4f1ff'], psychic: ['crystal', '#ff9ae0'], steel: ['crystal', '#c4d8f0'], fairy: ['crystal', '#ffc0ea'], dragon: ['crystal', '#a08cff'], electric: ['rock', '#5a5248'], fire: ['rock', '#4a302a'], ground: ['rock', '#8a6236'], rock: ['rock', '#8c7257'] };

Object.assign(ACT.prototype, {
  // 숫자 하나가 뜨는 때를 바깥(게임)에 알린다. kind: 'taps' 맞기 전의 잔매 / 'pops' 맞은 뒤의 연타
  beat(t, kind) { this[kind]++; this.go(t, () => { this.S.say('rap', (this.nth = (this.nth || 0) + 1)); if (this.onBeat) this.onBeat(kind); }); },

  // 톡톡 이어지는 연타: 몸 여기저기에서 작게 터진다(몸이 날아가도 따라간다)
  rapid(t, n, gap, o = {}) {
    const { S, B, fx, k, R } = this, c = o.color || k.m, l = o.light || k.l, d = o.dark || k.d, z = o.size || 1, a0 = rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const at = t + i * gap, a = a0 + i * 2.4, r = R * rand(0.35, 0.7), off = V(Math.cos(a) * r, Math.sin(a) * r * 0.85, 0.35), pos = () => B.center().add(off), s = i % 2 ? 1 : -1; this.beat(at, 'pops');
      fx.burst({ pos, color: c, light: l, dark: d, size: rand(0.55, 0.8) * z, dur: 0.44, delay: at, rise: 0.15, order: 24 }); fx.flare({ kind: 'pow', pos, color: c, size: rand(0.5, 0.7) * z, dur: 0.2, delay: at, n: 9, order: 25 }); fx.ring({ pos, color: l, size: 1.15 * z, dur: 0.24, delay: at, width: 0.16, order: 25 });
      this.go(at, () => { fx.emit({ n: 7, tile: T.streak, add: 0.9, pos: pos(), out: [4, 8], drag: 5, stretch: 0.07, life: [0.12, 0.24], size: [0.24, 0.1], aspect: 0.5, color: '#ffffff', color2: c, fadeIn: 0 }); B.jit = Math.max(B.jit, 0.045); S.shake(0.09); });
      B.pose(0.13, (m, p) => { const e = hump(p); m.x += 0.07 * s * e; m.rot += 0.05 * s * e; m.sy *= 1 - 0.05 * e; }, { delay: at });
    }
  },

  // 때린 방향으로 뚫고 나가는 기운: 힘이 어느 쪽에서 왔는지 보인다
  spray(t, k = 1) {
    const { fx, at, A } = this, c = A.center(), d = V(at.x - c.x, 0.9, at.z - c.z).normalize(), q = V(at.x, at.y, at.z);
    fx.emit({ ...STUFF[this.ty], n: 18 * k, pos: q, r: 0.2, dir: d, cone: 0.55, speed: [3, 9 * k], drag: 2.4, grav: 3.4, life: [0.45, 0.95], delay: [t, t + 0.05] });
    fx.emit({ n: 12 * k, tile: T.streak, add: 0.9, pos: q, dir: d, cone: 0.45, speed: [8, 16], drag: 4, stretch: 0.085, life: [0.16, 0.34], size: [0.34, 0.14], aspect: 0.5, color: '#ffffff', color2: this.k.m, delay: t, fadeIn: 0 });
  },

  // 카메라 옆을 스쳐 지나가는 파편(단단한 타입은 결정, 나머지는 돌)
  shards(t, n, z = 1) {
    const { S, fx, at, foot, ty } = this; if (S.calm) return; const [kind, color] = HARD[ty] || ['rock', '#4c443c'];
    this.go(t, () => {
      const e = S.camera.matrixWorld.elements, c = S.camera.position; const N = Math.max(1, Math.round(n * fx.density));
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU + rand(-0.4, 0.4), r = rand(0.42, 0.95), x = Math.cos(a) * r, y = Math.sin(a) * r * 1.25, p = V(at.x + rand(-0.4, 0.4), foot.y + rand(0.1, 0.9), at.z + 0.3), T0 = rand(0.4, 0.66);
        const to = V(c.x + e[0] * x + e[4] * y - e[8] * 0.7, c.y + e[1] * x + e[5] * y - e[9] * 0.7, c.z + e[2] * x + e[6] * y - e[10] * 0.7);
        fx.chunk(kind, { pos: p, scale: rand(0.03, 0.07) * z, color, life: T0 * 1.12, vel: to.sub(p).multiplyScalar(1 / T0), spin: rand(5, 13) });
      }
    });
  },

  // 뒤로 주르륵 밀려난다: 발밑에서 흙먼지가 인다
  skid(t, k = 1) {
    const { S, B, fx, F, foot } = this; let n = 0;
    fx.tween(0.34, (p) => { if (B.dead || p < n * 0.15) return; n++; const z = B.side === 'ally' ? 0.6 : 1; fx.emit({ n: 3, tile: [T.smokeA, T.smokeB], add: 0, pos: V(foot.x + B.m.x - F.x * B.W * 0.14, foot.y + B.gd + 0.08, foot.z + B.m.z - F.z * B.W * 0.14), r: 0.18, vel: V(-F.x * 1.2, 0.7, -F.z * 1.2), velR: 0.6, drag: 2.2, life: [0.35, 0.65], size: [0.14 * z, 0.44 * k * z], alpha: 0.42 * z, color: '#e6dccb', grow: 'fast' }); }, null, { delay: t });
  },

  // 폭발을 뚫고 하늘 높이 빙글빙글 날아갔다가 저 뒤에 쿵! 떨어지고, 튀어서 제자리로 돌아온다. 떨어질 때 마지막 숫자가 뜬다
  thrown(t, o = {}) {
    const { S, B, fx, dir, foot, k, F, q } = this, w = B.def.boss ? 0.3 : 1, h = 2.7 * q * w * (o.h || 1), far = (o.far == null ? 1.75 : o.far) * q * w, A = 0.72, REST = 0.1, BACK = 0.34, D = A + REST + BACK, f = V(foot.x + F.x * far, 0, foot.z + F.z * far); f.y = S.stage.floor(f.x, f.z);
    B.pose(D, (m, p) => {
      const s = p * D, a = clamp01(s / A), b = clamp01((s - A - REST) / BACK), z = s < A ? 1 - Math.pow(1 - a, 1.4) : 1 - ease.inOut(b), g = clamp01(1 - Math.abs(s - A - 0.03) / 0.1); m.x += F.x * far * z; m.z += F.z * far * z;
      m.y += h * (a < 0.42 ? ease.outCubic(a / 0.42) : a < 0.54 ? 1 : 1 - ease.inQuad((a - 0.54) / 0.46)) + 0.75 * q * w * hump(b); m.shadow *= 1 - 0.55 * hump(a); m.sy *= 1 - 0.3 * g; m.sx *= 1 + 0.22 * g;
      if (w === 1 && q === 1) m.roll -= dir * TAU * ease.inOut(a); else m.rot -= dir * 0.7 * w * Math.sin(a * Math.PI);
    }, { delay: t });
    if (w === 1) front(fx, B, A, t + 0.05); this.shoot(t + 0.17, 'sky', {}, 3); this.shoot(t + A - 0.13, 'land', { at: f }, 3); this.wrap(t + A + 0.3, 0.55);
    this.go(t + 0.03, () => S.cam({ at: V(this.at.x + dir * 0.1, this.at.y + h * 0.46, this.at.z), k: 0.8, zoom: 1.04, rate: 11 }));      // 튀어 오른 몸을 카메라가 따라 올려다본다
    fx.tween(A, (p, dt) => { if (B.dead || S.calm) return; const n = Math.floor(46 * dt + Math.random()); if (n) fx.emit({ n, tile: [T.smokeA, T.smokeB], add: 0.1, pos: B.center(), r: B.W * 0.16, out: [0.1, 0.5], drag: 2, life: [0.35, 0.7], size: [0.3, 0.62], alpha: 0.55, color: mixRgb(k.l, '#ffffff', 0.4), color2: '#6a6470', grow: 'fast' }); }, null, { delay: t + 0.06 });      // 연기 꼬리
    const L = t + A; this.beat(L, 'pops'); this.go(L, () => { S.shake(0.62 * q); S.stage.impact(f, 0.9, false, S.calm); S.stage.padPulse(0, 1); S.cam({ at: V(f.x, f.y + 0.7, f.z), k: 0.72, zoom: 1.32, rate: 16 }); B.jit = 0.09; S.say('slam'); });
    this.groundRing(L, { pos: f, size: 3.4, dur: 0.6 }); this.dust(L, f, 20); fx.ring({ pos: up(f, 0.05), color: k.m, size: 2.6, dur: 0.5, ground: true, width: 0.26, delay: L + 0.05 }); fx.decal({ pos: f, y: f.y + 0.018, mode: 'scorch', color: k.d, size: 1.25, dur: 1, delay: L }); if (!S.calm) { this.chips(L, { pos: up(f, 0.15), n: 9, s: 1.3, color: '#8c7257' }); this.go(L + REST + BACK, () => { if (!B.dead) this.dust(0, foot, 8); }); }
  },

  // 땅이 별 모양으로 갈라지고 틈마다 타입의 기운이 솟구친다
  gush(t, n = 6, h = 1.7, o = {}) {
    const { fx, foot, k, ty } = this, jet = JET[ty] || ((a, p, at, hh) => { pillar(a, p, at, hh, { width: 0.16 }); spout(a, p, at, 7); }), w0 = rand(0, TAU);
    fx.decal({ pos: foot, y: foot.y + 0.02, mode: 'crack', color: o.color || k.m, size: 1.3 + n * 0.16, dur: 1.5, in: 0.12, delay: t });
    for (let i = 0; i < n; i++) { const w = w0 + (i / n) * TAU + rand(-0.2, 0.2), r = rand(1.15, 1.5), p = V(foot.x + Math.cos(w) * r, foot.y - 0.08, foot.z + Math.sin(w) * r * 0.85); jet(this, p, t + 0.03 + i * 0.028, h * rand(0.75, 1.15), w); }
  },

  // 얼굴을 바짝 비추는 짧은 컷. 다음 컷이 따로 없으면 dur 뒤에 그대로 이어진다
  close(t, c, dur) {
    const { S, fx } = this; if (S.calm) return; this.shoot(t, 'face', { who: c }, 2.5);
    this.go(t, () => { if (c.dead) return; front(fx, c, dur + 0.05); S.speedLines(0.6, dur + 0.08); });
  },

  // hit가 부른다. 세기에 맞춰 위의 조각들을 모아 쓴다. fly: 필살기·센 기술에 맞은 상대(날아간다)
  punch(t, o, pw, fly) {
    const { S, B, fx } = this, mine = B.side === 'enemy', weak = this.power < 0.8, strong = this.power >= 1.4;       // 효과가 별로면 연타 없이 가볍게
    if (t > 0.36) B.pose(0.24, (m, p) => { const e = hump(p); m.sy *= 1 - 0.1 * e; m.sx *= 1 + 0.06 * e; m.x += Math.sin(p * 46) * 0.018; }, { delay: t - 0.27 });                         // 맞기 직전 움찔
    this.spray(t, Math.min(1.3, pw));
    if (fly) { this.go(t, () => S.ink(this.at, o.light || this.k.m)); this.gush(t + 0.03, 6, 1.75, { color: o.light }); this.thrown(t + 0.05); this.rapid(t + 0.15, 5, 0.088, { color: o.light, size: 1.05 }); this.shards(t, 9, 1.15); return; }
    this.skid(t + 0.02, pw); if (!mine) { this.shards(t, 2); return; }
    if (strong) this.gush(t + 0.03, 3, 1); if (!weak) { this.rapid(t + 0.11, strong ? 3 : 2, 0.085, { size: 0.85 }); this.shards(t, strong ? 5 : 3); }
  },
});
