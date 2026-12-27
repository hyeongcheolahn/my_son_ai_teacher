// 전투를 영화처럼 찍는 카메라. 정해 둔 때가 되면 다른 각도로 '컷'을 끊고, 마지막에는 평소 자리로 부드럽게 돌아온다.
// 샷 하나는 { eye(v, s, dt) 카메라 자리, look(v, s, dt) 보는 곳, vt 화각(절반 높이의 탄젠트), roll 기울기 }를 돌려주는 함수다. s: 컷이 시작된 뒤 지난 초
// 모든 샷은 두 포켓몬을 잇는 선에서 평소 카메라가 있는 쪽(C)에만 선다 → 내 포켓몬은 언제나 화면 오른쪽, 상대는 왼쪽이라 헷갈리지 않는다.
import { clamp01, lerp, V } from './common.js';

const UP = V(0, 1, 0), _a = V(0, 0, 0), _b = V(0, 0, 0);
const soft = (p) => p * p * (3 - 2 * p);
// 처음에는 바로 그 자리, 그다음부터는 용수철처럼 따라가는 점
const follow = (get, rate) => { const q = V(0, 0, 0); let on = false; return (dt) => { const p = get(); if (!on) { on = true; q.copy(p); } else q.lerp(p, 1 - Math.exp(-rate * dt)); return q; }; };

// ---- 샷 ---------------------------------------------------------------------
// s: 장면, A: 찍을 주인공, B: 상대편. F: A→B 방향, C: 카메라가 서는 옆쪽
const FAR = { pad: V(-1.5, 0, -2.9) }, NEAR = { pad: V(1.3, 0, 1.05) }, one = (side, a, b) => [a, b].find((c) => c && c.side === side);      // 혼자 있을 때(진화 등)는 늘 서던 자리로 친다
function axis(S, A, B) { const e = (S.enemy || one('enemy', A, B) || FAR).pad, a = (S.ally || one('ally', A, B) || NEAR).pad, n = V(e.x - a.x, 0, e.z - a.z).normalize(), C = V(n.z, 0, -n.x); return { F: A.side === 'ally' ? n : n.clone().negate(), C }; }
// 몸이 화면 높이의 fill만큼 차도록 떨어질 거리(세로로 긴 화면에서는 너비도 본다)
const room = (S, c, vt, fill) => Math.max(c.H, (c.W * 0.9) / Math.max(0.5, S.asp || 1)) * Math.max(1, c.m.scale || 1) / (2 * vt * fill);
const put = (v, p, F, f, C, c, h) => { v.copy(p).addScaledVector(F, f).addScaledVector(C, c); v.y = Math.max(0.16, h); return v; };

export const SHOT = {
  // 뒤에서 낮게 쫓아간다: 달려 나간 몸이 멀어지고 카메라가 뒤늦게 따라붙는다
  chase: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = o.vt || 0.62, d = room(S, A, vt, o.fill || 0.62), p = follow(() => A.center(), 5.5), q2 = V(0, 0, 0); return { vt, roll: o.roll == null ? 0.05 * (A.side === 'ally' ? 1 : -1) : o.roll, eye: (v, s, dt) => put(v, p(dt), F, -d * 0.92, C, d * 0.5, 0.34 + A.H * 0.2), look: (v) => v.copy(A.center(_a)).lerp(B.center(q2), 0.42) }; },
  // 상대 어깨 너머로 이쪽을 향해 달려드는 모습을 정면으로
  meet: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = o.vt || 0.5, b = B.center(), d = 1.5 + B.W * 0.35, p = follow(() => A.center(), 10); return { vt, roll: o.roll || 0, eye: (v) => put(v, b, F, d, C, 1 + B.W * 0.42, 0.5 + B.H * 0.3), look: (v, s, dt) => v.copy(p(dt)).addScaledVector(UP, -0.1) }; },
  // 옆에서 나란히 달리며 찍는다
  side: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = o.vt || 0.4, d = room(S, A, vt, o.fill || 0.4), p = follow(() => A.center(), 15); return { vt, roll: o.roll == null ? 0.05 * (A.side === 'ally' ? 1 : -1) : o.roll, eye: (v, s, dt) => { const q = p(dt); return put(v, q, F, 0.3, C, d, Math.max(0.5, q.y - A.H * 0.18)); }, look: (v) => v.copy(p(0)).addScaledVector(F, A.W * 0.16) }; },
  // 쏘는 쪽을 비추다가 날아가는 기술을 따라 상대에게로 휙 돌아간다
  whip: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = 0.42, da = room(S, A, vt, 0.46), db = room(S, B, vt, 0.46), q = V(0, 0, 0), D = o.dur || 0.4, e = (s) => soft(clamp01((s - 0.07) / D)); return { vt, roll: 0.06 * (A.side === 'ally' ? 1 : -1), eye: (v, s) => { const k = e(s); q.copy(A.center(_a)).lerp(B.center(_b), k); return put(v, q, F, lerp(0.4, -0.6, k), C, lerp(da, db, k), Math.max(0.4, q.y - 0.3)); }, look: (v, s) => v.copy(A.center(_a)).lerp(B.center(_b), e(s)) }; },
  // 낮은 자리에서 올려다보는 주인공
  hero: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = o.vt || 0.4, d = room(S, A, vt, o.fill || 0.62), p = follow(() => A.center(), 12); return { vt, roll: o.roll == null ? -0.06 * (A.side === 'ally' ? 1 : -1) : o.roll, eye: (v, s, dt) => { const q = p(dt), k = d * (1 - 0.1 * Math.min(1, s * 0.8)); return put(v, q, F, k * 0.62, C, k * 0.78, 0.28); }, look: (v) => v.copy(p(0)).addScaledVector(UP, A.H * 0.04) }; },
  // 둘레를 빙 돌며. from·to: 도(0은 상대 쪽 정면, 90은 옆, 145쯤이 평소 카메라 자리)
  orbit: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = o.vt || 0.44, d = room(S, A, vt, o.fill || 0.54), p = follow(() => A.center(), 10), D = o.dur || 1.9, a0 = ((o.from == null ? 35 : o.from) * Math.PI) / 180, a1 = ((o.to == null ? 140 : o.to) * Math.PI) / 180; return { vt, roll: o.roll || 0, eye: (v, s, dt) => { const q = p(dt), k = clamp01(s / D), a = lerp(a0, a1, soft(k)); return put(v, q, F, Math.cos(a) * d, C, Math.sin(a) * d, lerp(0.32, o.y || 1, k)); }, look: (v) => v.copy(p(0)) }; },
  // 쏘는 쪽 어깨 너머로 멀리 상대를 본다
  over: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = o.vt || 0.46, d = room(S, A, vt, o.fill || 0.46), p = follow(() => A.center(), 9), q = V(0, 0, 0); return { vt, roll: o.roll || 0, eye: (v, s, dt) => { q.copy(p(dt)); const k = d * (1 - 0.16 * Math.min(1.2, s)); return put(v, q, F, -k * (0.86 - s * 0.14), C, k * (0.62 + s * 0.22), Math.max(0.6, q.y + A.H * (0.16 - s * 0.24))); }, look: (v, s) => v.copy(A.center(_a)).lerp(B.center(_b), Math.min(0.82, 0.6 + s * 0.16)) }; },      // 천천히 옆으로 돌며 다가간다
  // 맞는 순간을 바짝. v: 0 옆에서 / 1 낮게 올려다보며 / 2 조금 위에서 반대로 기울여
  close: (S, B, A, o = {}) => {
    const { F, C } = axis(S, B, A), v3 = (o.v || 0) % 3, vt = o.vt || [0.36, 0.44, 0.34][v3], d = room(S, B, vt, o.fill || [0.58, 0.54, 0.56][v3]), p = follow(() => B.center(), 9), sg = B.side === 'ally' ? 1 : -1, f = (B.side === 'ally' ? -0.32 : 0.36) + [0, 0.12, -0.1][v3] * -sg;
    return { vt, roll: o.roll == null ? [0.09, -0.08, -0.06][v3] * sg : o.roll, eye: (v, s, dt) => { const q = p(dt), k = d * (1 + 0.1 * Math.min(1, s * 1.5)); return put(v, q, F, k * f, C, k * 0.92, v3 === 1 ? 0.24 : v3 === 2 ? q.y + B.H * 0.42 : Math.max(0.3, q.y - B.H * 0.2)); }, look: (v) => v.copy(p(0)) };
  },
  // 맞붙은 둘을 함께: 부딪친 쪽과 맞은 쪽이 한 화면에
  duel: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = o.vt || 0.42, n = B.center(), w = 1.1 + (A.W + B.W) * 0.44, d = Math.max(w / Math.max(0.5, S.asp || 1), A.H, B.H) / (2 * vt * 0.8), t = { s: 0 }, p = follow(() => A.center(_a).lerp(B.center(n), Math.min(1, 0.6 + t.s * 1.1)), 9); return { vt, roll: o.roll == null ? 0.07 * (A.side === 'ally' ? -1 : 1) : o.roll, eye: (v, s, dt) => { t.s = s; return put(v, p(dt), F, A.side === 'ally' ? -d * 0.2 : d * 0.2, C, d, 0.5); }, look: (v) => v.copy(p(0)) }; },
  // 얼굴만 화면 가득
  face: (S, A, B, o = {}) => { const c = o.who || A, { F, C } = axis(S, A, B), vt = 0.3, d = (Math.max(c.H * 0.62, (c.W * 0.6) / Math.max(0.5, S.asp || 1)) * Math.max(1, c.m.scale || 1)) / (2 * vt * 0.9), p = follow(() => c.center().addScaledVector(UP, c.H * 0.2), 14), sg = c.side === 'ally' ? 1 : -1; return { vt, roll: 0.09 * sg, eye: (v, s, dt) => { const q = p(dt), k = d * (1.08 - 0.3 * Math.min(1, s * 2.4)); return put(v, q, F, k * 0.3 * sg * (c.side === 'ally' ? -0.4 : -1), C, k * 0.95, q.y - c.H * 0.1); }, look: (v) => v.copy(p(0)) }; },
  // 튕겨 오른 몸을 땅에서 올려다본다
  sky: (S, B, A, o = {}) => { const { F, C } = axis(S, B, A), vt = o.vt || 0.54, d = room(S, B, vt, o.fill || 0.4), base = B.foot(), p = follow(() => B.center(), 8); return { vt, roll: o.roll == null ? 0.08 : o.roll, eye: (v) => put(v, base, F, d * 0.3, C, d * 0.8, 0.3), look: (v, s, dt) => v.copy(p(dt)) }; },
  // 떨어질 자리를 미리 비추고 기다린다
  land: (S, B, A, o = {}) => { const { F, C } = axis(S, B, A), at = o.at || B.foot(), vt = o.vt || 0.44, d = room(S, B, vt, o.fill || 0.46), p = follow(() => _b.copy(B.center(_b)).sub(at).multiplyScalar(0.35).add(at).addScaledVector(UP, B.H * 0.3).clone(), 7); return { vt, roll: o.roll || 0, eye: (v) => put(v, at, F, d * 0.45, C, d * 0.85, 0.5), look: (v, s, dt) => v.copy(p(dt)) }; },
  // 기술이 상대를 덮치는 동안: 상대를 낮은 자리에서 넓게, 천천히 다가가며
  under: (S, B, A, o = {}) => { const { F, C } = axis(S, B, A), vt = 0.5, d = room(S, B, vt, o.fill || (B.side === 'ally' ? 0.46 : 0.56)), sg = B.side === 'ally' ? -1 : 1, c = B.center(); return { vt, roll: -0.07 * sg, eye: (v, s) => { const k = d * (1 - 0.2 * Math.min(1, s)); return put(v, c, F, k * (0.62 - s * 0.3) * sg, C, k * 0.8, 0.26); }, look: (v) => v.copy(c).addScaledVector(UP, B.H * 0.2) }; },
  // 하늘에서 들판 전체를
  bird: (S, A, B, o = {}) => { const { F, C } = axis(S, A, B), vt = o.vt || 0.6, m = A.pad.clone().lerp(B.pad, 0.74); return { vt, roll: o.roll == null ? 0.1 : o.roll, eye: (v, s) => put(v, m, F, -2 + s * 0.9, C, 2.6, 6.4 - s * 1.6), look: (v) => v.copy(m).addScaledVector(UP, 1.3) }; },
};

// ---- 필름 --------------------------------------------------------------------
export class Film {
  constructor(S) { this.S = S; this.list = []; this.cur = null; this.s = 0; this.w = 0; this.back = 0; this.eye = V(0, 0, 0); this.look = V(0, 0, 0); this.vt = 0.4; this.roll = 0; this.fresh = false; }
  get on() { return !!this.cur; }
  // t초 뒤에(공격 시작 기준) 그 샷으로 끊는다. make: () => 샷
  cut(t, make) { if (!this.S.calm) this.list.push({ at: this.S.time + t + this.S.fx.base, make }); }
  // t초 뒤부터 dur초에 걸쳐 평소 자리로 돌아온다(0이면 컷으로 바로)
  end(t = 0, dur = 0.55) { this.list.push({ at: this.S.time + t + this.S.fx.base, dur }); }
  // 지금 샷을 sec초 더 보여 주고 돌아온다(쓰러지는 모습 등). 이미 돌아오는 중이면 그대로 둔다
  hold(sec, dur = 0.6) { if (!this.cur || this.back) return; this.list = this.list.filter((q) => q.make); this.end(sec, dur); }
  // 바로 그만둔다(진화·교체·새 배틀). hard: 부드럽게 돌아오지 않고 바로
  stop(hard) { this.list.length = 0; if (hard) { this.cur = null; this.w = 0; } else if (this.cur && !this.back) { this.back = 0.4; this.left = 0.4; } }
  // 때가 된 컷을 켠다. 이펙트보다 먼저 불러야 바뀐 첫 화면부터 이펙트가 카메라를 바라본다
  step(now) {
    let hit = false; const keep = []; this.list.sort((a, b) => a.at - b.at);
    for (const q of this.list) { if (q.at > now) { keep.push(q); continue; } if (q.make) { let o = null; try { o = q.make(); } catch (e) { console.error('카메라 오류(무시):', e); } if (o) { this.cur = o; this.s = 0; this.w = 1; this.back = 0; hit = true; } } else if (this.cur && !(this.back && q.dur > 0)) { if (q.dur > 0) this.back = this.left = q.dur; else { this.cur = null; this.back = 0; hit = true; } } }
    this.list = keep; if (hit) this.fresh = true; return hit;
  }
  // 이번 프레임의 카메라. 평소 카메라 값 b = { eye, look, vt, roll }에 섞어 넣는다
  mix(b, dt) {
    if (!this.cur) return; this.s += dt; const o = this.cur; o.eye(this.eye, this.s, dt); o.look(this.look, this.s, dt); if (this.back) { this.left -= dt; this.w = soft(clamp01(this.left / this.back)); if (this.left <= 0) { this.cur = null; this.back = 0; this.w = 0; return; } }
    const w = this.w; b.eye.lerp(this.eye, w); b.look.lerp(this.look, w); b.vt = Math.exp(lerp(Math.log(b.vt), Math.log(o.vt), w)); b.roll = lerp(b.roll, o.roll || 0, w);
  }
}
