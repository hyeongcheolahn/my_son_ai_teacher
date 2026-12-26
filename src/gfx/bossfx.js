// 보스 배틀의 장면: 셋이 한꺼번에 공격하는 합동 공격, 보스의 포효, 체력 한 칸을 잃고 휘청거리기, 이긴 뒤의 기쁨.
import { V, TAU, rgb, mixRgb, rand, ease } from './common.js';
import { T } from './fx.js';
import { TYPE_COLORS } from '../creatures.js';

const hump = (p) => Math.sin(Math.min(1, Math.max(0, p)) * Math.PI), kOf = (c) => TYPE_COLORS[c.def.teraType || c.def.type] || '#ffb347';
const team = (S) => [S.ally, ...(S.mates || [])].filter((c) => c && !c.dead && c.loaded && c.b.alpha > 0.02);

// 합동 공격(약 2.6초): 셋이 함께 힘을 모으고 → 저마다의 타입 빛을 쏘아 올려 → 하나로 뭉친 커다란 빛이 보스에게 떨어진다
const GATHER = 0.62, SHOOT = 0.5, DROP = 0.3, HIT = GATHER + SHOOT + 0.3 + DROP;
export function playJoint(S, onBeat) {
  const fx = S.fx, B = S.enemy, all = team(S), at = B.center(), foot = B.foot(), sky = V(at.x + 0.55, at.y + B.H * 0.62 + 0.9, at.z + 0.7), ks = all.map(kOf), R = Math.max(1, (B.W + B.H) * 0.3), main = ks[0]; S.say('joint');
  S.setDim(0.4); S.cam({ at: V(1.2, 1.2, 0.3), k: 0.42, zoom: 1.16, rate: 6 }); S.turn({ yaw: 15, low: 0.48, push: 0.12, w: 5 });
  all.forEach((c, i) => {                                                                       // 웅크리며 저마다의 빛을 두른다
    const k = ks[i], f = c.foot(), src = V(c.home.x - c.W * 0.12, c.home.y + c.hover + c.H * 0.7, c.home.z + 0.2), t0 = GATHER + i * 0.09, base = c.auraBase; c.setAura(k, 0, 0.28, mixRgb(k, '#ffffff', 0.3));
    fx.tween(GATHER + 0.5, (p) => { c.auraA = 1.15 * hump(p); }, () => { c.auraA = 0; if (base) S._baseAura(c, c.def); });
    c.pose(GATHER, (m, p) => { const e = hump(p * 0.9); m.sy *= 1 - 0.13 * e; m.sx *= 1 + 0.1 * e; }); c.pose(0.42, (m, p) => { const e = hump(p); m.y += 0.42 * e; m.sy *= 1 + 0.12 * e; m.lean -= 0.14 * e; }, { delay: t0 });
    fx.ring({ pos: V(f.x, f.y + 0.03, f.z), color: k, size: 1.7, dur: 0.6, ground: true, width: 0.3 }); fx.emit({ n: 16, tile: [T.glow, T.star4], pos: src, shape: 'shell', r: 1.1, to: src, attract: 26, drag: 4, life: [0.4, 0.62], delay: [0, 0.16], size: [0.14, 0.03], color: '#ffffff', color2: k });
    const p = V(0, 0, 0), bow = V((i - 1) * 1.1, 1.1 + i * 0.25, 0.4); fx.after(t0, () => S.say('jointUp', i));
    fx.orb({ dur: SHOOT, delay: t0, color: k, core: mixRgb(k, '#ffffff', 0.72), spin: 3, spike: 0.25, upd: (h, q, dt) => {
      p.lerpVectors(src, sky, ease.inOut(q)); p.x += hump(q) * bow.x; p.y += hump(q) * bow.y; p.z += hump(q) * bow.z; h.pos.copy(p); h.size = 0.34 + 0.12 * q;
      const n = Math.floor(80 * dt + Math.random()); if (n) fx.emit({ n, tile: [T.glow, T.star4], pos: p, r: 0.12, out: [0.1, 0.5], life: [0.3, 0.6], size: [0.2, 0.02], color: '#ffffff', color2: k });
    } });
  });
  // 하늘에서 하나로 뭉친다
  const join = GATHER + SHOOT + 0.16; fx.after(GATHER + 0.2, () => { S.cam({ at: sky, k: 0.52, zoom: 1.12, rate: 5 }); S.turn({ yaw: -12, low: 0.62, push: 0.06, w: 4 }); });
  const q0 = V(0, 0, 0); fx.orb({ dur: 0.3 + DROP, delay: GATHER + SHOOT, color: main, core: '#ffffff', spin: 4, spike: 0.35, upd: (h, q) => { const s = q * (0.3 + DROP), d = Math.max(0, (s - 0.3) / DROP); q0.lerpVectors(sky, at, ease.inQuad(d)); h.pos.copy(q0); h.size = (0.3 + 0.75 * Math.min(1, s / 0.24)) * (1 + 0.06 * Math.sin(s * 60)); } });
  ks.forEach((k, i) => fx.ring({ pos: sky, color: k, size: 1.5 + i * 0.35, dur: 0.42, delay: join - 0.1 + i * 0.09, inward: true })); fx.light(sky, main, 1.4, 8, 0.7, { delay: GATHER + SHOOT });
  // 쾅!
  fx.after(HIT, () => {
    S.hitStop(0.12); S.ink(at, mixRgb(main, '#ffffff', 0.35)); S.shake(0.75); S.flash(mixRgb(main, '#ffffff', 0.4), 0.26, 0.5); S.speedLines(0.4, 0.45); S.cam({ at, k: 0.5, zoom: 1.2, rate: 16 }); S.turn({ yaw: 8, low: 0.4, push: 0.1, w: 7 }); S.stage.padPulse(0, 1); S.stage.impact(foot, 1.35, true, S.calm); fx.light(at, main, 2, 9, 0.8); B.jit = 0.14; B.u.uFlashCol.value.copy(rgb(main)).lerp(rgb('#ffffff'), 0.6);
    B.pose(0.95, (m, p) => { const e = p < 0.14 ? ease.outCubic(p / 0.14) : 1 - ease.inOut((p - 0.14) / 0.86), w = hump(p * 4); m.x -= 0.5 * e; m.z -= 0.35 * e; m.lean -= 0.15 * e; m.sy *= 1 - 0.09 * w; m.sx *= 1 + 0.09 * w; m.flash = Math.max(m.flash, 0.7 * Math.max(0, 1 - p * 8)); });
    fx.flare({ pos: V(at.x, at.y, at.z + 0.4), color: mixRgb(main, '#ffffff', 0.5), size: 3.6, dur: 0.34, alpha: 0.85 }); fx.ring({ pos: V(foot.x, foot.y + 0.05, foot.z), color: '#ffffff', size: 4.4, dur: 0.7, ground: true, width: 0.22 });
    ks.forEach((k, i) => {                                                                      // 세 타입의 빛이 차례로 터져 퍼진다
      const a = (i / ks.length) * TAU + 0.5, p = V(at.x + Math.cos(a) * R * 0.5, at.y + Math.sin(a) * R * 0.45, at.z + 0.25), d = i * 0.07; fx.burst({ pos: p, color: k, light: mixRgb(k, '#ffffff', 0.7), dark: mixRgb(k, '#0a1030', 0.4), size: 1.5, dur: 0.62, delay: d, rise: 0.2 }); fx.ring({ pos: V(at.x, at.y, at.z + 0.3), color: k, size: 3 + i * 0.9, dur: 0.55 + i * 0.08, delay: d, width: 0.13 });
      fx.emit({ n: 22, tile: [T.star4, T.glow, T.star5], pos: p, out: [2.4, 6.5], drag: 2.4, grav: 2.4, life: [0.6, 1.2], size: [0.26, 0.03], color: '#ffffff', color2: k, spin: [1, 5], delay: d });
    });
    fx.emit({ n: 18, tile: [T.smokeA, T.smokeB], add: 0, pos: V(foot.x, foot.y + 0.1, foot.z), shape: 'ring', r: B.W * 0.4, out: [1.4, 3], up: 0.6, drag: 3, life: [0.5, 0.95], size: [0.3, 0.8], alpha: 0.5, color: '#efe8dc' });
  });
  // 뒤이어 셋의 빛이 한 번씩 더 터진다(숫자도 셋)
  ks.forEach((k, i) => { const d = HIT + 0.24 + i * 0.13, a = i * 2.1 + 0.4, pos = () => { const c = B.center(); return V(c.x + Math.cos(a) * R * 0.55, c.y + Math.sin(a) * R * 0.5, c.z + 0.4); }; fx.burst({ pos, color: k, light: mixRgb(k, '#ffffff', 0.7), dark: mixRgb(k, '#0a1030', 0.4), size: 1.1, dur: 0.5, delay: d, rise: 0.2 }); fx.flare({ kind: 'pow', pos, color: k, size: 1, dur: 0.22, delay: d, n: 10 }); fx.after(d, () => { if (B.dead) return; S.shake(0.24); B.jit = 0.07; S.say('rap', i * 2 + 2); if (onBeat) onBeat('pops'); }); });
  fx.after(HIT + 0.72, () => { S.camReset(3); S.setDim(1); }); return { impact: HIT, total: HIT + 1.15, taps: 0, pops: ks.length };
}

// 보스의 포효: 몸을 부풀리고 울음의 물결이 퍼져 땅이 흔들린다
export function playRoar(S) {
  const c = S.enemy; if (!c || c.dead || !c.loaded) return; const fx = S.fx, at = V(c.home.x + c.W * 0.05, c.home.y + c.hover + c.H * 0.74, c.home.z + 0.4), k = kOf(c); S.say('roar'); S._busy(1.6); S.cam({ at: c.center(), k: 0.44, zoom: 1.16, rate: 4 }); S.turn({ yaw: -8, low: 0.72, push: 0.12, w: 4 });
  c.pose(1.05, (m, p) => { const e = p < 0.2 ? -0.7 * hump(p / 0.2) : hump((p - 0.2) / 0.8); m.sy *= 1 + 0.09 * e; m.sx *= 1 + 0.05 * e; m.lean += 0.05 * Math.sin(p * 40) * Math.max(0, e); });
  for (let i = 0; i < 4; i++) fx.ring({ pos: at, color: i % 2 ? '#ffffff' : k, size: 2.4 + i * 0.7, dur: 0.75, delay: 0.24 + i * 0.13, width: 0.1, noise: 0.02, alpha: 0.75 });
  fx.after(0.24, () => { S.shake(0.5); S.speedLines(0.25, 0.7); S.stage.padPulse(0, 1); fx.light(at, k, 1.3, 8, 0.8); }); fx.after(0.55, () => S.shake(0.3));
  fx.emit({ n: 16, tile: [T.smokeA, T.smokeB], add: 0, pos: c.foot(), shape: 'ring', r: c.W * 0.4, out: [1, 2.4], up: 0.5, drag: 3, life: [0.5, 0.9], size: [0.25, 0.7], alpha: 0.5, color: '#e8e0d4', delay: [0.24, 0.5] }); fx.after(1.15, () => S.camReset(3));
  for (const a of team(S)) a.pose(0.8, (m, p) => { const e = hump(p); m.x += 0.12 * e; m.lean += 0.07 * e; m.sy *= 1 - 0.05 * e; }, { delay: 0.3 });      // 셋이 바람에 밀려 버틴다
}

// 체력 한 칸이 깨졌다: 유리처럼 부서지는 빛과 함께 휘청거린다
export function playStagger(S) {
  const c = S.enemy; if (!c || c.dead || !c.loaded) return; const fx = S.fx, at = c.center(); S.say('crumble'); S._busy(1.3); S.shake(0.34);
  c.pose(1.05, (m, p) => { const e = Math.pow(1 - p, 1.4); m.rot += Math.sin(p * TAU * 1.6) * 0.1 * e; m.x += Math.sin(p * TAU * 1.6) * 0.2 * e; m.sy *= 1 - 0.07 * hump(p * 1.4); m.tint = Math.max(m.tint, 0.4 * e); });
  fx.emit({ n: 26, tile: [T.shard, T.star4], pos: at, r: c.W * 0.32, out: [1.8, 4.6], grav: 5, drag: 1.6, life: [0.6, 1.1], size: [0.3, 0.06], color: '#ffffff', color2: '#ffe28a', spin: [1, 5] }); fx.ring({ pos: at, color: '#ffe28a', size: 3, dur: 0.5, width: 0.16 });
  fx.emit({ n: 5, tile: T.swirl, add: 0, pos: c.top(), r: 0.5, vel: V(0, 0.3, 0), life: [0.8, 1.1], size: [0.3, 0.26], color: '#ffffff', spin: [1, 3], delay: [0.1, 0.3] });
}

// 이겼다! 셋이 차례로 깡충깡충
export function playCheer(S) {
  S._busy(1.8); team(S).forEach((c, i) => {
    for (let n = 0; n < 3; n++) c.pose(0.34, (m, p) => { const h = hump(p); m.y += 0.42 * h; m.sy *= 1 + 0.08 * h; m.sx *= 1 - 0.05 * h; }, { delay: i * 0.1 + n * 0.36 }); const t = c.top();
    S.fx.emit({ n: 8, tile: [T.star5, T.star4], pos: t, out: [0.6, 1.8], up: 1.2, grav: 2, drag: 1.2, life: [0.7, 1.2], size: [0.26, 0.05], colors: ['#ffe14d', '#ffffff', kOf(c)], spin: [1, 4], delay: [i * 0.1, i * 0.1 + 0.6] });
  });
}

// 보스가 떠난다: 웅크렸다가 빛을 남기며 하늘로 솟아오른다
export function playRise(S, done) {
  const c = S.enemy, fx = S.fx, f = c.foot(), k = kOf(c); S.say('rise'); S._busy(2.8); S.cam({ at: V(c.home.x, c.home.y + 1.7, c.home.z), k: 0.34, zoom: 1.05, rate: 3 }); S.turn({ yaw: 9, low: 0.6, push: 0.05, w: 3 });
  c.pose(0.4, (m, p) => { const e = hump(p); m.sy *= 1 - 0.15 * e; m.sx *= 1 + 0.1 * e; }); fx.after(0.38, () => { S.shake(0.4); fx.ring({ pos: V(f.x, f.y + 0.04, f.z), color: k, size: 4, dur: 0.6, ground: true, width: 0.26 }); fx.emit({ n: 18, tile: [T.smokeA, T.smokeB], add: 0, pos: f, shape: 'ring', r: c.W * 0.35, out: [1.2, 2.6], up: 0.6, drag: 3, life: [0.5, 0.9], size: [0.3, 0.8], alpha: 0.5, color: '#ece6dc' }); });
  c.pose(1.25, (m, p) => { const e = ease.inQuad(p); m.y += e * 8.5; m.sy *= 1 + 0.16 * hump(p); m.sx *= 1 - 0.1 * hump(p); m.alpha *= Math.min(1, (1 - p) * 4); m.shadow *= 1 - e; if (Math.random() < 0.8) fx.emit({ n: 2, tile: [T.glow, T.star4], pos: V(c.home.x + m.x, c.home.y + m.y + c.H * 0.3, c.home.z), r: c.W * 0.3, vel: V(0, -1.4, 0), life: [0.5, 1], size: [0.24, 0.03], color: '#ffffff', color2: k }); }, { delay: 0.38, done: () => { S.camReset(3); done(); } });
}
