// 3D 전투 화면 지휘자. 무대(stage)·포켓몬(creature)·이펙트(fx)·후처리(post)를 묶고,
// 카메라·시간(히트스톱/슬로모션)·등장/공격/진화/포획 순서를 맡는다.
import * as THREE from 'three';
import { TYPE_COLORS } from './creatures.js';
import { artOf } from './data/dex.js';
import { U, makeNoiseTexture, rgb, mixRgb, clamp01, lerp, rand, ease, V, TAU, calmMotion } from './gfx/common.js';
import { Stage, PAD_Y } from './gfx/stage.js';
import { FX, T } from './gfx/fx.js';
import { Creature, loadArt, makeBall, warmCreature } from './gfx/creature.js';
import { Post, AutoQuality, LEVELS } from './gfx/post.js';
import { Film, SHOT } from './gfx/film.js';
import { Smear } from './gfx/smear.js';
import { idleTick } from './gfx/idle.js';
import { playMove } from './gfx/moves.js';
import './gfx/moves2.js';
import './gfx/impact.js';
import { playItem } from './gfx/itemfx.js';
import { EggShow } from './gfx/eggfx.js';
import { playCharge, playFizzle, setCharged } from './gfx/powerfx.js';
import { playCheer, playJoint, playRise, playRoar, playStagger } from './gfx/bossfx.js';

const ENEMY_POS = V(-1.5, PAD_Y, -2.9);    // 멀리 왼쪽 위
const ALLY_POS = V(1.3, PAD_Y, 1.05);      // 가까이 오른쪽 아래
// 보스 배틀: 내 포켓몬 셋이 서는 자리(앞·오른쪽 뒤·왼쪽 뒤)와 크기, 보스의 크기
const SPOTS = [ALLY_POS, V(2.6, 0.02, -0.35), V(-0.35, 0.02, 0.75)], SMALL = [0.8, 0.7, 0.7], BIG = 1.42, BOSS_POS = V(-1.05, PAD_Y, -2.9);
const col = (type) => TYPE_COLORS[type] || '#ffffff';
const quiet = (fn) => fn && ((k) => { try { fn(k); } catch (e) { console.error('잔매 처리 오류(무시):', e); } });      // 숫자를 띄우다 오류가 나도 장면은 계속

export class BattleScene {
  constructor(canvas) {
    this.canvas = canvas; this.calm = calmMotion();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x0b1020, 1); this.renderer.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
    U.uNoise.value = makeNoiseTexture();

    // 공·왕관·도형 모델용 기본 조명(배경은 자체 셰이더 조명을 쓴다)
    const hemi = new THREE.HemisphereLight(0xdfe9ff, 0x5a5a78, 1.5), key = new THREE.DirectionalLight(0xffffff, 2); key.position.set(3, 7, 6); hemi.layers.enableAll(); key.layers.enableAll(); this.scene.add(hemi, key);

    this.fx = new FX(this.scene, this.camera);
    this.stage = new Stage(this.scene, this.fx.P.mesh.material.uniforms.uAtlas.value, [ENEMY_POS, ALLY_POS]);
    this.stage.fx = this.fx; this.stage.say = (k) => this.say('nature', k); this.post = new Post(this.renderer);
    this.actors = new THREE.Group(); this.scene.add(this.actors);
    this.ally = null; this.enemy = null; this.mates = null;      // mates: 보스 배틀에서 곁에 선 포켓몬들(그 밖에는 null)

    // 카메라: 기본 구도 + 연출 샷(부드럽게 따라감) + 흔들림
    this.shot = { x: 0, y: 1.3, z: 0, k: 0, zoom: 1, roll: 0 }; this.shotT = { x: 0, y: 1.3, z: 0, k: 0, zoom: 1, roll: 0, rate: 6 };
    this.orb = { yaw: 0, low: 0, push: 0, v: { yaw: 0, low: 0, push: 0 } }; this.orbT = { yaw: 0, low: 0, push: 0, w: 5 }; this.view = { ally: 1, enemy: 1 };   // view: 공격할 때마다 도는 방향을 번갈아 바꾼다
    this.trauma = 0; this.kick = V(0, 0, 0); this.fit = 0.3; this.area = null; this.areaNow = null; this.asp = 0.7; this.view3 = { eye: V(0, 0, 0), look: V(0, 0, 0), vt: 0.3, roll: 0 };
    this.time = 0; this.film = new Film(this); this.smear = new Smear(this.scene);      // 공격할 때 여러 각도로 끊어 찍는 카메라 / 빠르게 움직이는 배경의 번짐
    // 시간·밝기
    this.stop = 0; this.slow = 1; this.slowT = 0; this.dim = 1; this.dimT = 1; this.env = 1; this.busyT = 1; this.lastFlash = -9;

    this.quality = new AutoQuality((lv) => this._applyQuality(lv)); this.fx.density = 1;
    this._resize(); window.addEventListener('resize', () => this._resize());
    this.stage.set('normal'); this._warmup();
    // 앱을 나갔다 오면 아이폰이 그래픽 장치를 회수할 때가 있다 → 되찾으면 번짐 버퍼와 셰이더를 다시 준비한다
    canvas.addEventListener('webglcontextlost', () => { canvas.style.visibility = 'hidden'; });
    canvas.addEventListener('webglcontextrestored', () => { canvas.style.visibility = ''; this.post.ok = true; this._resize(); this._warmup(); });
    this._last = performance.now(); this._acc = 0; this._loop = this._loop.bind(this); requestAnimationFrame(this._loop);
  }

  // ---- 품질 ---------------------------------------------------------------
  // mode: 'auto' | 'high' | 'low'
  setQuality(mode) { this.qMode = mode; if (mode === 'high') this.quality.set(0, true); else if (mode === 'low') this.quality.set(2, true); else this.quality.set(0, false); }
  _applyQuality(lv) { const L = LEVELS[lv]; this.dprCap = L.dpr; this.post.on = L.glow > 0; if (L.glow) this.post.scale = L.glow; this.fx.density = L.density; if (this.smear) { this.smear.on = lv < 3; this.smear.u.uN.value = lv < 2 ? 11 : 7; } this._resize(); }
  _resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight; if (!w || !h) return;
    this.w = w; this.h = h; const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap || 2); this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    this.post.resize(Math.round(w * dpr), Math.round(h * dpr)); this.smear.resize(this.calm ? 0 : Math.floor(w * dpr), Math.floor(h * dpr)); if (this.stage.uH) this.stage.uH.value = h * dpr * 0.5;
  }
  // 처음 쓰는 셰이더는 준비에 시간이 걸려 첫 공격이 끊긴다 → 시작할 때 전부 한 번씩 미리 준비
  _warmup() {
    const c = V(0, -50, 0), f = this.fx; f.ring({ pos: c, color: '#fff' }); f.flare({ pos: c, color: '#fff' }); f.slash({ pos: c, color: '#fff' }); f.beam({ from: c, to: V(1, -50, 0), color: '#fff' }); f.decal({ pos: c, color: '#fff' }); f.orb({ dur: 0.2, color: '#fff', upd: (o) => o.pos.copy(c) });
    f.burst({ pos: c, color: '#fff', dur: 0.2 }); f.bolt(c, V(1, -50, 0)); f.emit({ n: 4, pos: c, exact: true }); f.glyph({ text: '大', color: '#f40', dur: 0.1, upd: (o) => o.pos.copy(c) }); for (const k of ['rock', 'crystal', 'spike']) f.chunk(k, { pos: c, life: 0.1 });
    if (!this._kept) { const b = makeBall(null); b.g.position.copy(c); b.g.traverse((o) => { o.frustumCulled = false; }); this.scene.add(b.g); this._kept = { ball: b.g, mon: warmCreature(this.scene) }; }   // 버리지 않고 숨겨만 둔다
    const K = this._kept; K.ball.visible = K.mon.group.visible = true; K.mon.afterimage(f, '#ffffff', 0.2); this.stage.warm(true); this.smear.warm = 3; f.after(0.2, () => { K.ball.visible = K.mon.group.visible = false; this.stage.warm(false); });
  }

  // 전투가 보일 영역(px). 문제창·상단바를 뺀 빈 곳의 가운데에 전투가 오게 한다.
  // clear: 상대 체력바의 왼쪽(x)과 아래쪽(y) 경계. 키 큰 내 포켓몬의 머리가 그 뒤로 숨지 않게 화면을 조금 내린다.
  setSafeArea(top, bottom, clear = null) {
    const A = this.area; if (A && A.top === top && A.bottom === bottom && (A.clear ? A.clear.y : 0) === (clear ? clear.y : 0)) return; this.area = { top, bottom, clear }; if (!this.areaNow) this.areaNow = { top, bottom }; this._headroom(); this._busy(0.9);
  }
  // 보스 배틀에서는 카메라를 낮춰 올려다본다(보스가 훨씬 거대해 보인다)
  _lens(w, rh, fit, low = this.mates ? 1 : 0) { const asp = w / rh, tall = clamp01((1.22 - asp) / 0.55); return { asp, cy: lerp(lerp(2.7, 5.1, tall), lerp(1.9, 2.5, tall), low), cz: lerp(9.6, 9.2, tall), ly: lerp(lerp(1.55, 1.05, tall), lerp(1.95, 2.35, tall), low), vt: Math.max(0.232, fit / asp) }; }
  // 그래도 가려질 만큼 크면(거북왕, 거다이맥스 등) 문제를 푸는 동안에만 내 포켓몬을 조금 작게 보여 준다.
  _headroom() {
    const A = this.area, a = this.ally, e = this.enemy; this.drop = 0; if (a) a.fitT = 1; if (e) e.fitT = 1; if (!A) return;
    const rh = Math.max(150, A.bottom - A.top), L = this._lens(this.w, rh, this.fitT || this.fit), n = Math.hypot(L.ly - L.cy, L.cz), fy = (L.ly - L.cy) / n, fz = -L.cz / n; let z = 0; const far = (y) => ((y - L.cy) * fy + z * fz) * L.vt, px = (y) => A.top + (rh / 2) * (1 - (z * fy - (y - L.cy) * fz) / far(y));
    if (e && e.loaded && e.def.boss) { z = e.pad.z - L.cz; const head = px(e.pad.y + e.hover + e.H), over = A.top + 5 - head; if (over > 0) e.fitT = Math.max(0.6, 1 - over / (px(e.pad.y) - head)); }          // 보스의 머리가 위쪽 줄 뒤로 숨지 않게(가로 화면)
    if (!A.clear || !a || !a.loaded) return; z = a.pad.z - L.cz;
    const top = a.pad.y + a.hover + a.H + (a.crown ? 0.35 : 0); if (((a.pad.x + a.W * 0.3) / (far(top) * L.asp) * 0.5 + 0.5) * this.w < A.clear.x) return;                      // 넓은 화면: 애초에 겹치지 않는다
    const head = px(top), need = A.clear.y + 4 - head; this.drop = Math.max(0, Math.min(30, need)); if (need > this.drop) a.fitT = Math.max(0.7, 1 - (need - this.drop) / (px(a.pad.y) - head));
  }
  // 포켓몬 몸 위의 화면 좌표(CSS px). 피해 숫자처럼 HTML로 띄우는 효과의 위치로 쓴다. up: 0 발 ~ 1 머리. 방금 컷이 바뀌었으면 새 카메라로 잰다
  screenPos(side, up = 0.78) { const c = side === 'ally' ? this.ally : this.enemy; if (!c || !c.loaded || c.dead) return null; if (this.film.fresh) this._camera(0); c.center(_v).setY(c.home.y + c.m.y + c.gd + c.hover + c.H * up).project(this.camera); return { x: (_v.x * 0.5 + 0.5) * this.w, y: (0.5 - _v.y * 0.5) * this.h }; }

  // ---- 시간·화면 효과 --------------------------------------------------------
  hitStop(sec) { this.stop = Math.max(this.stop, sec); }
  slowmo(sec, k) { this.slowT = sec; this.slow = k; }
  setDim(v) { this.dimT = v; }
  // 화면 섬광: 한 번 켜졌다 꺼지기만 하고, 잦으면 약하게(빛 자극 안전 기준: 1초 3회 이하)
  flash(color, amt = 0.4, dur = 0.35) {
    let a = Math.min(amt, this.calm ? 0.12 : 0.5); if (this.time - this.lastFlash < 0.5) a *= 0.2; else this.lastFlash = this.time;
    const c = rgb(color); this.fx.tween(dur, (p) => { this.post.flash.set(c.x, c.y, c.z, a * (p < 0.12 ? p / 0.12 : Math.pow(1 - (p - 0.12) / 0.88, 1.7))); }, () => { this.post.flash.w = 0; });
  }
  speedLines(amt, dur, delay = 0) { if (!this.calm) this.fx.tween(dur, (p) => { this.post.speed = amt * Math.min(1, p * 6) * Math.min(1, (1 - p) * 4); }, () => { this.post.speed = 0; }, { delay }); }
  vignette(amt, dur, delay = 0) { this.fx.tween(dur, (p) => { this.post.vig = amt * Math.min(1, p * 5) * Math.min(1, (1 - p) * 3); }, () => { this.post.vig = 0; }, { delay }); }
  // 결정타가 꽂힌 순간: 멈칫하는 동안 화면이 별 모양으로 찢어진 만화 컷이 된다
  ink(at, color, dur = 0.13) {
    if (this.calm) return; const P = this.post, q = V(0, 0, 0), aim = () => { q.copy(at).project(this.camera); P.inkAt.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5); }; P.inkCol.copy(rgb(color)); P.inkSeed = Math.random(); P.ink = 1; aim();
    this.fx.tween(dur, (p) => { P.ink = 1 - p; aim(); }, () => { P.ink = 0; }).cleanup = () => { P.ink = 0; };
  }
  shake(m) { this.trauma = Math.min(1, this.trauma + m * (this.calm ? 0.35 : 1)); }
  screenShake(mag, dur) { this.shake(Math.min(0.85, mag * 1.3)); this._busy(dur + 0.3); }
  cam(o) { const s = this.shotT, k = this.calm ? 0.35 : 1; if (o.at) { s.x = o.at.x; s.y = o.at.y; s.z = o.at.z; } s.k = (o.k == null ? 0 : o.k) * k; s.zoom = 1 + ((o.zoom || 1) - 1) * k; s.roll = (o.roll || 0) * k; s.rate = o.rate || 6; }
  camReset(rate = 4) { this.cam({ k: 0, zoom: 1, roll: 0, rate }); this.turn({ yaw: 0, low: 0, push: 0, w: rate * 0.95 }); }
  // 카메라 돌기: 바라보는 곳을 축으로 무대를 돌아본다. yaw 좌우(도, +는 내 포켓몬 등 뒤쪽), low 낮추기(0~1, 음수는 높이기), push 다가가기(0~0.4), w 빠르기.
  // 어지러울 수 있어 '동작 줄이기'를 켠 기기에서는 돌지 않는다.
  turn(o) { if (this.calm) return; const t = this.orbT; for (const k in this.orb.v) if (o[k] != null) t[k] = k === 'yaw' ? (o.yaw * Math.PI) / 180 : o[k]; t.w = o.w || 5; }
  _busy(sec) { this.busyT = Math.max(this.busyT, sec); }
  // 장면에서 소리가 날 순간을 밖(onCue)에 알린다: place 장소 / nature 날씨 / whip·land·legend 등장 / ball 포켓볼 / flee / faint / evolve·burst
  say(kind, v) { if (this.onCue) { try { this.onCue(kind, v); } catch (e) { console.error('소리 오류(무시):', e); } } }

  // ---- 배치·등장 ------------------------------------------------------------
  // spot: 보스 배틀에서 서는 자리(0 앞, 1·2 곁)
  _place(def, side, spot = 0) {
    const mine = side === 'ally', c = new Creature(this.actors, def, mine ? SPOTS[spot] : def.boss ? BOSS_POS : ENEMY_POS, side, mine ? (this.mates ? SMALL[spot] : 1) : def.boss ? BIG : 1); c.setLight(this.stage.rim, U.uSunDir.value); this._baseAura(c, def); c.spot = spot; c.floor = (x, z) => this.stage.floor(x, z);
    if (!spot) this.stage.padColor(mine ? 1 : 0, col(def.type)); this._busy(2); c.ready.then((ok) => { if (ok && !c.dead) { this._refit(); this._appear(c, side); } }); return c;
  }
  // 무대에 있는 포켓몬 모두
  get cast() { return [this.enemy, this.ally, ...(this.mates || [])].filter(Boolean); }
  _baseAura(c, def) {
    if (def.tera) { c.auraBase = 0.36; c.setAura('#9fe8ff', 0, 0.16, mixRgb(col(def.teraType || def.type), '#ff9ae8', 0.35)); }
    else if (def.formArt != null && (def.scale || 1) > 1.6) { c.auraBase = 0.75; c.setAura('#ff3a4a', 0, 0.3, '#a8102e'); }       // 거다이맥스: 붉은 기운
    else if (def.formArt != null) { c.auraBase = 0.6; c.setAura('#ff9ae8', 0, 0.2, '#6ab8ff'); }                                // 메가: 무지갯빛
    else if (def.alpha) { c.auraBase = 0.62; c.setAura('#ff4a2a', 0, 0.28, '#b0122a'); }                                      // 우두머리: 붉은 기운
    else if (def.isLegendary) { c.auraBase = 0.42; c.setAura('#ffd76a', 0, 0.26, col(def.type)); }                              // 전설: 금빛
  }
  // 두 포켓몬이 어떤 화면 비율에서도 잘리지 않도록 화각을 맞춘다
  _refit() { let f = 0.262; for (const c of [this.ally, this.enemy]) if (c && c.loaded) f = Math.max(f, (Math.abs(c.pad.x) + c.W * 0.5 + 0.06) / (9.6 - c.pad.z)); this.fitT = this.mates ? 0.36 : Math.min(0.36, f); if (!this._fitted) { this.fit = this.fitT; this._fitted = true; } this._headroom(); }

  _appear(c, side) {
    const fx = this.fx, k = col(c.def.type), foot = c.foot(), big = c.def.isLegendary || c.def.alpha, d = big ? 0.95 : 0; c.b.alpha = 1; this._busy(2.2 + d); c.u.uDisCol.value.copy(rgb(k));
    const wt = this._wt || { at: -9 }, swing = Math.max(0, 0.26 - (this.time - wt.at)); wt.done = true;        // 휙 도는 데 필요한 남은 시간
    if (big && side === 'enemy') {                                  // 전설 등장: 빛기둥이 내려온다
      this.say('legend'); c.b.alpha = 0; this.setDim(0.32); this.cam({ at: c.center(), k: 0.6, zoom: 1.08, rate: 3 }); fx.after(swing, () => { if (!c.dead) this.turn({ yaw: 12, low: 0.62, push: 0.14, w: 1.8 }); }); fx.decal({ pos: foot, y: foot.y + 0.02, mode: 'rune', color: '#ffe28a', size: 1.9, dur: 2.1, in: 0.6, spin: 1 });
      fx.emit({ n: 46, tile: T.glow, pos: c.center(), r: 2.6, shape: 'shell', to: c.center(), attract: 7, drag: 1.5, life: [0.6, 0.9], delay: [0, 0.35], size: [0.13, 0.03], color: '#ffe9a8', color2: k });
      fx.beam({ from: V(foot.x, 9, foot.z), to: foot, color: '#ffd76a', width: 0.55, grow: 0.16, hold: 0.55, fade: 0.4, flat: true, flow: -1.2, delay: 0.55 }); fx.light(c.center(), '#ffe2a0', 2.2, 8, 1.3, { delay: 0.55 }); fx.after(0.62, () => { this.shake(0.5); this.flash('#fff0c0', 0.32, 0.5); }); fx.after(d + 0.5, () => { this.setDim(1); this.camReset(3); });
    }
    else if (!c.spot) { this.cam({ at: c.center(), k: 0.26, zoom: 1.1, rate: 7 }); fx.after(swing + 0.14, () => { if (!c.dead) this.camReset(3.4); }); }
    this._debut(c, side, big, swing, d);
    fx.after(d, () => {
      if (c.dead) return; c.b.alpha = 1; const H = c.H, D = 0.62; this.say('land', { big: big && side === 'enemy' });
      c.pose(D, (m, p) => { m.dissolve = Math.max(0, 1 - p * 1.35); m.flash = Math.max(m.flash, p < 0.55 ? 0.9 : 0.9 * (1 - (p - 0.55) / 0.45)); const e = p < 0.5 ? ease.outCubic(p * 2) : 1; m.sy *= (0.6 + 0.4 * e) * (1 + 0.12 * Math.sin(clamp01((p - 0.5) * 2) * Math.PI)); m.sx *= 1 + 0.16 * (1 - e) - 0.07 * Math.sin(clamp01((p - 0.5) * 2) * Math.PI); });
      c.setAuraPulse = fx.tween(0.9, (p) => { c.auraA = 1.1 * Math.pow(1 - p, 1.5); }, () => { c.auraA = 0; }); if (!c.auraBase) c.setAura(k, 1, 0.24);
      fx.ring({ pos: V(foot.x, foot.y + 0.04, foot.z), color: k, size: 2.5, dur: 0.6, ground: true, width: 0.35, fill: 0.5 }); fx.ring({ pos: V(foot.x, foot.y + 0.05, foot.z), color: '#ffffff', size: 1.7, dur: 0.42, ground: true, delay: 0.07 });
      fx.emit({ n: 30, tile: [T.glow, T.star4], pos: V(foot.x, foot.y + 0.1, foot.z), shape: 'ring', r: 1.0, vel: V(0, 2.6, 0), velR: 0.7, drag: 1.6, life: [0.5, 0.95], size: [0.12, 0.02], color: '#ffffff', color2: k, delay: [0, 0.18] });
      fx.emit({ n: 12, tile: T.smokeA, add: 0, pos: foot, shape: 'ring', r: 0.8, out: [1.1, 1.9], life: [0.45, 0.75], size: [0.16, 0.42], alpha: 0.5, color: '#f4f2ee', drag: 3 });
      fx.light(c.center(), k, 1.5, 5, 0.7); if (!c.spot) this.stage.padPulse(side === 'ally' ? 1 : 0, 1); if (side === 'ally' || big) fx.after(0.05, () => this.shake(0.12));
      fx.emit({ n: 8, tile: T.star4, pos: c.center(), r: H * 0.45, life: [0.3, 0.55], size: [0.05, 0.22], color: '#ffffff', delay: [0.3, 0.55], spin: [1, 3] });
      if (c.def.shiny) fx.after(0.62, () => this.twinkle(c));
    });
  }
  // 등장하는 모습을 낮은 자리에서 올려다보며 찍고 뒤로 빠진다. 내 포켓몬은 진화했거나 싸우는 도중에 교체했을 때만
  _debut(c, side, big, swing, d) {
    const F = this.film, foe = this.enemy, show = (o) => () => (c.dead ? null : SHOT.hero(this, c, null, o)); if (c.spot || (side === 'ally' && !c.debut && !(foe && foe.loaded && !this.mates))) return;
    if (side === 'enemy' && big) { F.cut(swing, show({ vt: 0.6, fill: 0.42, roll: 0.05 })); F.cut(d + 0.06, show({ vt: 0.46, fill: 0.66 })); F.end(d + 1, 0.85); } else { F.cut(side === 'enemy' ? swing : 0, show({ vt: 0.46, fill: 0.58 })); F.end((side === 'enemy' ? swing + 0.62 : 0.5) + (c.debut || 0), 0.65); }
  }
  // 색이 다른 포켓몬: 별빛이 몸을 한 바퀴 돌고 사방으로 반짝 흩어진다
  twinkle(c) {
    if (!c || c.dead) return; const fx = this.fx, at = c.center(), R = Math.max(0.8, c.W * 0.52); this.say('shiny'); this._busy(1.6); fx.light(at, '#fff3b0', 1.6, 5, 0.9);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU - Math.PI / 2; fx.emit({ n: 1, exact: true, tile: T.star4, pos: V(at.x + Math.cos(a) * R, at.y + Math.sin(a) * c.H * 0.5, at.z + 0.35), life: 0.5, size: [0.1, 0.46], sizeVar: 0, color: i % 2 ? '#ffffff' : '#ffe14d', spin: [1, 2], delay: [i * 0.045, i * 0.045], fadeOut: 0.6 }); }
    fx.emit({ n: 26, tile: [T.star4, T.star5], pos: at, out: [1.6, 3.8], drag: 2.4, grav: 1.2, life: [0.6, 1.1], size: [0.24, 0.03], colors: ['#ffffff', '#ffe14d', '#9fe8ff', '#ffb0e0'], spin: [1, 4], delay: [0.52, 0.6] }); fx.ring({ pos: at, color: '#fff0a0', size: 1.9, dur: 0.5, delay: 0.52 });
  }
  // 서 있는 동안에도 가끔 반짝인다
  _shinyTick(dt) { for (const c of this.cast) if (c.def.shiny && c.loaded && !c.dead && c.m.alpha > 0.9 && (c.glint = (c.glint == null ? 1.6 : c.glint) - dt) < 0) { c.glint = this.calm ? 2.4 : 0.5 + Math.random() * 0.6; this.fx.emit({ n: 1, exact: true, tile: T.star4, pos: c.center(), r: Math.min(c.W, c.H) * 0.5, life: 0.62, size: [0.06, 0.34], color: Math.random() < 0.5 ? '#ffffff' : '#ffe98a', spin: [1, 2], fadeOut: 0.6 }); } }

  spawnAlly(def) { this._endEvolve(); this._ally(def); this._whip(11, 0.34); return this.ally; }
  _ally(def) { const old = this.ally; if (old) old.dispose(); return (this.ally = Object.assign(this._place(def, 'ally'), { key: old && old.key })); }      // key: 보스 배틀에서 누구인지
  // 곧 나올지도 모르는 포켓몬의 그림을 미리 받아 둔다
  preload(def) { loadArt(artOf(def)).catch(() => {}); }
  // 배틀 움직임을 작게(카메라 컷과 화면 번짐 없이) / 크게
  setCalm(v) { this.calm = !!v; if (v) this.film.stop(true); this.smear.has = false; this._resize(); }
  // 설정에서 그림 종류를 바꿨다 → 무대의 포켓몬이 모두 갈아입는다
  restyle() { for (const c of this.cast) c.restyle(); }
  // 교체: 내 포켓몬이 붉은 빛이 되어 볼로 돌아가고(0.5초), 새로 던진 볼(0.68초)에서 다음 포켓몬이 나온다(1초). 때는 swap.js의 SEND·CHANGE와 맞춘다.
  swapAlly(def) {
    this._endEvolve(); const old = this.ally; if (!old || !old.loaded || old.dead || old.proc) { this.spawnAlly(def); return; }
    this.preload(def); const fx = this.fx, hand = V(0.55, 0.5, 4.5), home = old.home, tasks = [], S = (this._swp = { over: false, finish: null }), later = (t, fn) => tasks.push(fx.after(t, fn)); let ball = null, fly = false; this._busy(3);
    const clean = () => { if (ball) { this.actors.remove(ball.g); ball.dispose(); ball = null; } };
    const put = (pop) => { old.dispose(); const c = (this.ally = this._place(def, 'ally')); fx.after(1, () => { if (!c.loaded) this.camReset(3.4); }); if (pop) c.ready.then((ok) => { if (ok && !c.dead) c.pose(0.36, (m, p) => { m.scale *= 0.12 + 0.88 * ease.outBack(p); m.y += 0.75 * (1 - ease.outQuad(p)); }); }); };   // 볼 자리에서 커지며 내려선다
    S.finish = () => { if (S.over) return; S.over = true; this._swp = null; fly = false; for (const q of tasks) q.dead = true; clean(); put(false); this.camReset(4); };
    // 돌아오기: 손에 든 볼에서 붉은 빛이 뻗어 나가 포켓몬을 감싸 데려온다
    this._settle(); this.say('ball', 'back'); this.film.cut(0, () => SHOT.hero(this, old, null, { vt: 0.5, fill: 0.5 })); this.film.end(0.5, 0.3); this.cam({ at: old.center(), k: 0.24, zoom: 1.08, rate: 6 }); this.turn({ yaw: -9, low: 0.3, push: 0.06, w: 5 });
    fx.beam({ from: hand, to: () => (old.dead ? hand : old.center()), color: '#ff4a3a', core: '#ffd0c4', width: 0.26, grow: 0.09, hold: 0.36, fade: 0.1, rough: 0.9 }); fx.light(old.center(), '#ff6a5a', 1.4, 4, 0.5);
    fx.emit({ n: 34, tile: T.glow, pos: old.center(), r: old.H * 0.4, to: hand, attract: 20, drag: 3, life: [0.3, 0.5], delay: [0.12, 0.34], size: [0.12, 0.03], color: '#ffb0a0', color2: '#ff3a2a' });
    old.u.uFlashCol.value.copy(rgb('#ff6a5a')); old.pose(0.4, (m, p) => { const e = ease.inCubic(p); m.flash = Math.min(1, p * 4); m.scale *= 1 - e * 0.96; m.x += (hand.x - home.x) * e * 0.5; m.y += 0.9 * e; m.z += (hand.z - home.z) * e * 0.5; m.shadow *= 1 - e; }, { delay: 0.08, done: () => { old.b.alpha = 0; } });
    later(0.5, () => { this.say('ball', 'shut'); });
    // 내보내기: 볼이 포물선으로 날아와 열리고, 볼은 손으로 튕겨 돌아간다
    later(0.68, () => {
      ball = makeBall(null); const g = ball.g, B = ball, to = V(home.x, home.y + 1.05, home.z + 0.3); this.actors.add(g); g.position.copy(hand); this.say('ball', 'throw'); this.turn({ yaw: 12, low: 0.36, push: 0.08, w: 6 }); fly = true;
      fx.trail(() => (fly ? g.position : null), { color: '#ff5a4a', width: 0.12, life: 0.2 });
      tasks.push(fx.tween(0.34, (p, dt) => { g.position.lerpVectors(hand, to, p); g.position.y += Math.sin(p * Math.PI) * 0.75; g.rotation.x -= dt * 18; }, () => {
        fly = false; g.rotation.set(0.1, Math.atan2(this.camera.position.x - to.x, this.camera.position.z - to.z), 0); this.say('ball', 'out'); fx.flare({ pos: to, color: '#ffffff', size: 1.7, dur: 0.32 }); fx.ring({ pos: to, color: col(def.type), size: 1.6, dur: 0.4 });
        S.over = true; this._swp = null; put(true); fx.tween(0.14, (p) => B.open(ease.outBack(p))); fx.tween(0.34, (p) => { g.position.lerpVectors(to, hand, ease.inQuad(p)); g.position.y += Math.sin(p * Math.PI) * 0.6; g.scale.setScalar(1 - 0.6 * p); }, clean, { delay: 0.12 });
      }));
    });
  }
  // 새 포켓몬이 나올 때 무대를 휙 돌아본다. 그림이 늦게 와도 1초 뒤에는 정면으로 돌아온다.
  _whip(yaw, low) { if (!this._wt || this.time - this._wt.at > 0.3) this.say('whip'); const T = (this._wt = { at: this.time }); this.turn({ yaw, low, push: 0.08, w: 9.5 }); this.fx.after(1, () => { if (this._wt === T && !T.done) this.camReset(3.4); }); }
  // place: 무대로 쓸 타입(체육관 대결은 관장의 타입으로 끝까지 같은 무대)
  spawnEnemy(def, place = def.type) {
    this.film.stop(); this.weak = null; if (this.enemy) this.enemy.dispose(); this.enemy = null; this.camReset(4); this.setDim(1); this._whip(def.isLegendary ? -27 : -21, def.isLegendary ? 0.7 : 0.5); const go = () => { this.stage.set(place); this.say('place', this.stage.key); for (const c of this.cast) c.setLight(this.stage.rim, U.uSunDir.value); };
    const c = this._placeLater(def); if (this.stage.key === place) go(); else { const tok = this._envTok = {}; this._busy(1.5); this.fx.tween(0.16, (p) => { this.env = Math.min(this.env, 1 - p); }, () => { if (this._envTok !== tok) return; go(); this.fx.tween(0.5, (p) => { if (this._envTok === tok) this.env = p; }); }); } return c;
  }
  _placeLater(def) { return (this.enemy = this._place(def, 'enemy')); }
  removeEnemy() { this.weak = null; if (this.enemy) { this.enemy.dispose(); this.enemy = null; } }

  // ---- 보스 배틀: 내 포켓몬 셋이 함께 선다 -------------------------------------------
  // list: [{ def, key }]. 맨 앞이 this.ally(공격·회복·센 기술은 모두 이 포켓몬), 나머지는 곁(this.mates)에 선다.
  party(list) {
    this._endEvolve(); this.solo(); if (this.ally) this.ally.dispose(); this.mates = []; const put = (x, i) => Object.assign(this._place(x.def, 'ally', i), { key: x.key });
    this.ally = put(list[0], 0); for (let i = 1; i < list.length; i++) this.mates.push(put(list[i], i)); this._whip(11, 0.34);
  }
  // 곁에 선 포켓몬들을 보낸다. 앞에 선 포켓몬(작은 크기)은 부른 쪽에서 다시 세운다
  solo() { if (!this.mates) return; for (const c of this.mates) c.dispose(); this.mates = null; this._refit(); }
  // 곁에 있던 포켓몬 key가 앞으로 뛰어나오고, 앞에 있던 포켓몬은 그 자리로 물러난다(쓰러졌으면 쉬러 간다)
  front(key) {
    const c = this.mates && this.mates.find((x) => x.key === key), a = this.ally; if (!c) return; this._endEvolve(); setCharged(this, false); this.mates = this.mates.filter((x) => x !== c); this.ally = c; const back = c.spot; c.fitT = 1; this._move(c, 0);
    if (a && !a.down && a.b.alpha > 0.02) { a.b.scale = 1; this.mates.push(a); this._move(a, back); } else if (a) a.dispose(); this.stage.padColor(1, col(c.def.type)); this.fx.after(0.4, () => { if (this.ally === c) { this.stage.padPulse(1, 1); this.say('land'); } }); this._headroom();
  }
  // 새 자리로 깡충 뛴다. 뛰는 도중에 공격이 시작되면 _settle이 바로 제자리에 세운다
  _move(c, spot) { const p = c.home.clone(), q = SPOTS[spot]; c.spot = spot; c.pad.copy(q); if (c.going) c.going.dead = true; this._busy(0.8); c.going = this.fx.tween(0.42, (k) => { c.home.lerpVectors(p, q, ease.inOut(k)); }, () => { c.going = null; }); c.pose(0.42, (m, k) => { const h = Math.sin(k * Math.PI); m.y += h * 0.5; m.sy *= 1 + 0.07 * h; m.sx *= 1 - 0.05 * h; }); }
  // 셋 가운데 하나를 고르되 바로 전과 같은 것은 피한다(공격 각도, 쏘는 자리)
  pickPlan(key) { const m = this._plans || (this._plans = {}), was = m[key]; let n = Math.floor(Math.random() * 3); if (n === was) n = (n + 1) % 3; return (m[key] = n); }
  _settle() { this.film.stop(); for (const c of this.cast) { if (c.going) { c.going.dead = true; c.going = null; } c.still(); c.rest(); } }
  // 셋이 한꺼번에 공격한다. attack처럼 { impact, total, taps, pops }를 돌려준다
  joint(onImpact, onBeat) {
    this._endEvolve(); this._settle(); let fired = false; const fire = () => { if (fired) return; fired = true; try { onImpact && onImpact(); } catch (e) { console.error('타격 처리 오류:', e); } }; if (!this.enemy || !this.enemy.loaded || !this.ally || !this.ally.loaded) { setTimeout(fire, 250); return { impact: 250, total: 700 }; }
    let r; try { r = playJoint(this, quiet(onBeat)); } catch (e) { console.error('합동 공격 연출 오류(무시):', e); this.setDim(1); this.camReset(); setTimeout(fire, 200); return { impact: 200, total: 700 }; }
    this.fx.after(r.impact, fire); setTimeout(fire, r.impact * 1000 + 500); this._busy(r.total + 1.2); return { impact: r.impact * 1000, total: r.total * 1000, taps: r.taps, pops: r.pops };
  }
  // 보스가 포효한다 / 체력 한 칸을 잃고 휘청거린다 / 이겨서 셋이 함께 기뻐한다
  roar() { playRoar(this); }
  stagger() { playStagger(this); }
  cheer() { playCheer(this); }

  // 포켓몬 알을 상대 자리에 놓는다 → tap() 두드리기, hatch(def, done) 깨어나기, join(done) 내 곁으로
  egg(type) { return new EggShow(this, type); }

  // 도망: 놀라 움찔 → 먼지를 일으키며 화면 밖으로 깡총깡총
  fleeEnemy(done) {
    const c = this.enemy; if (!c) { done && done(); return; } this.film.stop(); this.weak = null; c.b.tint = 0; const end = () => { if (this.enemy === c) this.removeEnemy(); done && done(); }; if (c.def.boss) { playRise(this, end); return; } this._busy(2.4); this.say('flee'); let n = 0; const fx = this.fx; this.cam({ at: V(c.home.x - 0.9, c.home.y + 0.6, c.home.z), k: 0.34, zoom: 1.12, rate: 5 }); this.turn({ yaw: 12, low: 0.3, push: 0.06, w: 4.5 }); fx.after(0.85, () => this.camReset(3));
    this._settle(); const o = c.home.clone(), at = V(); this.film.cut(0, () => ({ vt: 0.5, roll: 0.05, eye: (v, t) => v.set(o.x + 2 - t * 0.5, o.y + 0.6, o.z + 3.4 + c.H * 0.75), look: (v) => { at.copy(c.center()); return v.set(at.x, o.y + c.H * 0.5 + (at.y - o.y - c.H * 0.5) * 0.4, at.z); } })); this.film.end(0.86, 0.6);
    c.pose(0.16, (m, p) => { m.sy *= 1 - 0.16 * Math.sin(p * Math.PI); m.sx *= 1 + 0.12 * Math.sin(p * Math.PI); });
    c.pose(0.85, (m, p) => { const hop = Math.abs(Math.sin(p * Math.PI * 4)); m.x -= ease.inQuad(p) * 5.2; m.y += hop * 0.55; m.sy *= 1 + (hop - 0.5) * 0.14; m.sx *= 1 - (hop - 0.5) * 0.12; m.lean += 0.12; m.alpha *= clamp01((1 - p) * 4); const s = Math.floor(p * 4); if (s >= n) { n = s + 1; fx.emit({ n: 7, tile: T.smokeA, add: 0, pos: V(c.home.x + m.x, c.home.y, c.home.z), r: 0.25, out: [0.5, 1.2], up: 0.8, life: [0.35, 0.6], size: [0.14, 0.4], alpha: 0.65, color: '#efe8dc', drag: 3 }); } }, { delay: 0.16, done: end });
  }

  // 기절 직전(포획 가능) 상태: 축 처지고 머리 위로 별이 돈다
  weaken() { const c = this.enemy; if (!c || c.dead) return; c.b.tint = 0.3; this.weak = { c, t: 0 }; this._busy(1.6); this.cam({ at: c.center(), k: 0.2, zoom: 1.07, rate: 2.2 }); this.turn({ yaw: -8, low: 0.2, push: 0.05, w: 2 }); }
  _weakTick(dt) {
    const w = this.weak; if (!w || w.c.dead) return; const c = w.c; w.t += dt; c.b.breath = 0.55; c.b.lean = Math.sin(w.t * 1.7) * 0.05; c.b.sy = 0.95; const tp = c.top();
    w.s = w.s || 0; while (w.s < w.t) { w.s += 0.045; for (let i = 0; i < 3; i++) { const a = w.s * 3.2 + (i * TAU) / 3; this.fx.emit({ n: 1, exact: true, tile: i === 2 ? T.swirl : T.star5, add: 0, pos: V(tp.x + Math.cos(a) * 0.6, tp.y + 0.16 + Math.sin(a) * 0.1, tp.z + Math.sin(a) * 0.3 + 0.1), life: 0.11, size: [0.2, 0.17], sizeVar: 0, color: i === 2 ? '#ffffff' : '#ffe14d', rot: a * 0.6, fadeIn: 0, fadeOut: 0.9 }); } }
  }

  faint(c, done) {
    if (!c) { done && done(); return; } this._busy(1.4); this.say('faint'); c.down = true; this.film.hold(0.8); const foot = c.foot(), s = c.side === 'ally' ? 1 : -1; if (c.side === 'ally') { this.cam({ at: c.center(), k: 0.3, zoom: 1.14, rate: 4 }); this.turn({ yaw: 10, low: 0.42, push: 0.1, w: 3 }); this.fx.after(1.1, () => this.camReset(3)); }
    c.pose(0.75, (m, p) => { m.lean += s * 0.3 * p; m.sy *= 1 - 0.45 * p; m.y -= 0.12 * p; m.alpha *= clamp01((1 - p) * 2.2); m.tint = Math.max(m.tint, p); }, { ease: ease.inQuad, done: () => { c.b.alpha = 0; done && done(); } });
    this.fx.emit({ n: 14, tile: T.glow, pos: foot, r: 0.6, vel: V(0, 1.4, 0), velR: 0.4, life: [0.6, 1], size: [0.1, 0.02], color: '#cfe0ff', delay: [0.2, 0.5] });
    this.fx.emit({ n: 9, tile: T.smokeA, add: 0, pos: foot, shape: 'ring', r: 0.5, out: [0.6, 1.2], life: [0.5, 0.8], size: [0.2, 0.5], alpha: 0.5, color: '#e8e4ee', drag: 2.5, delay: [0.35, 0.5] });
  }
  hitFlash(c) { if (c) c.pose(0.28, (m, p) => { m.flash = Math.max(m.flash, 0.8 * (1 - p)); m.x += Math.sin(p * 30) * 0.07 * (1 - p); }); }

  // ---- 공격 ---------------------------------------------------------------
  // 반환: { impact, total } (ms), taps·pops 맞기 전·뒤의 잔매 수. 맞는 순간 onImpact를 정확히 한 번, 잔매마다 onBeat('taps'|'pops')를 부른다.
  attack(fromSide, type, onImpact, opts = {}) {
    this._endEvolve(); this._settle(); const A = fromSide === 'ally' ? this.ally : this.enemy, B = fromSide === 'ally' ? this.enemy : this.ally; let fired = false; const fire = () => { if (fired) return; fired = true; try { onImpact && onImpact(); } catch (e) { console.error('타격 처리 오류:', e); } };
    if (!A || !B || !A.loaded || !B.loaded) { setTimeout(fire, 250); return { impact: 250, total: 700 }; }      // 그림이 아직 안 뜬 경우에도 게임은 계속
    let r; try { r = playMove(this, A, B, { type, move: opts.move, fin: !!opts.finisher, power: opts.power || 1, onBeat: quiet(opts.onBeat) }); } catch (e) { console.error('공격 연출 오류(무시):', e); this.setDim(1); this.camReset(); setTimeout(fire, 200); return { impact: 200, total: 700 }; }
    this.fx.after(r.impact, fire); setTimeout(fire, r.impact * 1000 + 500);                                       // 화면이 멈춰 있어도(앱 전환 등) 판정은 보장
    this._busy(r.total + 1.2); return { impact: r.impact * 1000, total: Math.max(r.total * 1000, r.impact * 1000 + 520), taps: r.taps, pops: r.pops };
  }

  // 아이템을 쓰는 장면: heal power candy revive(내 포켓몬) / love calm lucky(야생). 게임은 기다리지 않는다.
  useItem(kind, big) { playItem(this, kind, big); }
  // 센 기술 도전: 힘을 모은다 / 모은 기운을 두르고 있다(끄기) / 기운이 흩어진다
  charge() { playCharge(this); }
  charged(on) { setCharged(this, on); }
  fizzle() { playFizzle(this); }

  // ---- 진화 ---------------------------------------------------------------
  // 하얀 실루엣이 새 모습과 번갈아 바뀌다가(1초에 3번 이하) 빛과 함께 드러난다.
  evolveAlly(def, done) {
    this._endEvolve(); const old = this.ally; if (!old || !old.loaded || old.proc) { this.spawnAlly(def); done && done(); return; }
    const fx = this.fx, c = old, st = this._evo = { over: false, finish: null }; this._busy(4); let next = null; const prep = old.prepare(def).then((n) => { next = n; }).catch(() => {});
    const k = col(def.teraType || def.type), foot = c.foot(), tasks = [], poses = [];
    st.finish = () => { if (st.over) return; st.over = true; this._evo = null; for (const q of tasks) q.dead = true; for (const q of poses) q.dead = true; this.setDim(1); this.camReset(); this.spawnAlly(def); done && done(); };
    this.say('evolve', 1.95); this.film.cut(0.05, () => (c.dead ? null : SHOT.orbit(this, c, null, { from: 35, to: 140, dur: 2, fill: 0.5 }))); this.film.end(3.6, 0.6); this.setDim(0.25); this.cam({ at: c.center(), k: 0.55, zoom: 1.3, rate: 3 }); this.turn({ yaw: 20, low: 0.42, push: 0.12, w: 5 }); tasks.push(fx.after(0.55, () => this.turn({ yaw: -17, low: 0.6, push: 0.2, w: 1.9 }))); fx.decal({ pos: foot, y: foot.y + 0.02, mode: 'rune', color: k, size: 1.7, dur: 2.3, in: 0.5, spin: 2 });
    poses.push(c.pose(9, (m) => { m.flash = Math.min(1, st.w || 0); m.breath = 0.3; m.y += (st.lift || 0); m.sx *= st.sq || 1; m.sy *= 2 - (st.sq || 1); }));
    c.u.uFlashCol.value.copy(mixRgb('#ffffff', k, 0.1)); const deep = mixRgb(k, '#0a1030', 0.35); tasks.push(fx.tween(0.45, (p) => { st.w = p; st.lift = p * 0.25; c.setAura(k, p * 0.62, 0.3, deep); }));
    fx.emit({ n: 90, tile: T.glow, pos: foot, shape: 'ring', r: 1.15, swirl: 5.5, center: c.center(), vel: V(0, 1.9, 0), life: [0.9, 1.3], size: [0.11, 0.03], color: '#ffffff', color2: k, stagger: 1.5 });
    const swaps = [0.55, 0.95, 1.3, 1.62], from = { t: c.su.map.value, def: c.def }; let on = false;
    for (const t of swaps) tasks.push(fx.after(t, () => { if (next) { on = !on; c.wear(on ? next : from); } st.sq = 1.12; tasks.push(fx.tween(0.22, (p) => { st.sq = 1 + 0.12 * (1 - p); })); fx.ring({ pos: c.center(), color: k, size: 1.5 + t * 0.5, dur: 0.4 }); }));
    tasks.push(fx.after(1.95, () => { const go = () => { if (st.over) return; st.over = true; this._evo = null; for (const q of poses) q.dead = true; const at = c.center();
      this.say('burst'); this.flash('#ffffff', 0.45, 0.6); this.shake(0.55); this._ally(def).debut = 0.6; fx.flare({ pos: at, color: '#ffffff', size: 1.5, dur: 0.4 }); for (let i = 0; i < 3; i++) fx.ring({ pos: at, color: i ? k : '#ffffff', size: 2 + i * 0.7, dur: 0.6 + i * 0.12, delay: i * 0.07, width: 0.16 });
      fx.emit({ n: 70, tile: [T.star4, T.glow, T.star5], pos: at, out: [2, 5.5], drag: 2.2, grav: 1.5, life: [0.7, 1.3], size: [0.2, 0.03], color: '#ffffff', color2: k, spin: [1, 5] }); fx.light(at, k, 2.4, 8, 0.9); this.setDim(1); this.camReset(2.5); done && done(); };
      if (next) go(); else Promise.race([prep, new Promise((r) => setTimeout(r, 1500))]).then(go); }));
  }
  _endEvolve() { this.film.stop(); if (this._evo) this._evo.finish(); if (this._swp) this._swp.finish(); }      // 진화·교체 장면이 남아 있으면 바로 마무리한다

  // ---- 포켓볼 --------------------------------------------------------------
  throwPokeball(onShake, onResult, success, ballType) {
    const c = this.enemy; if (!c) { onResult && onResult(false); return; } const fx = this.fx, ball = makeBall(ballType), g = ball.g, home = c.foot(), hit = V(c.home.x + c.W * 0.1, c.home.y + Math.min(1.9, c.H * 0.6), c.home.z + 0.55), start = V(1.9, 0.9, 4.4), master = ballType && ballType.id === 'master', glow = ballType && ballType.top != null ? ballType.top : 0xff5a4a;
    const F = this.film, foe = (o) => () => (c.dead ? null : SHOT.close(this, c, this.ally, o)); F.stop(); F.cut(0.01, () => ({ vt: 0.5, roll: 0.06, eye: (v, s) => v.set(0.5 - s * 0.6, 0.7, 6.7 - s * 2.4), look: (v) => c.center(v).lerp(g.position, 0.4) })); F.cut(0.6, foe({ v: 0, vt: 0.46, fill: 0.46 }));      // 던지는 손 옆에서 볼을 따라가다가 맞는 순간으로
    this.weak = null; c.b.lean = 0; c.b.sy = 1; c.b.breath = 1; this.actors.add(g); g.position.copy(start); this._busy(6.5); this.cam({ at: c.center(), k: 0.3, zoom: 1.12, rate: 3 }); this.turn({ yaw: 13, low: 0.34, push: 0.08, w: 5 }); this.setDim(0.72); let fly = true; const p0 = V(0, 0, 0);
    fx.trail(() => (fly ? g.position : null), { color: glow, width: 0.13, life: 0.24 });
    fx.tween(0.62, (p, dt) => { p0.lerpVectors(start, hit, p); p0.y += Math.sin(p * Math.PI) * 1.75; g.position.copy(p0); g.rotation.x -= dt * 17; g.rotation.y += dt * 5; if (Math.random() < 0.6) fx.emit({ n: 1, tile: T.star4, pos: p0, life: [0.25, 0.4], size: [0.12, 0.02], color: glow }); }, () => { fly = false; open(); });
    const clean = () => { this.actors.remove(g); ball.dispose(); };
    const gone = () => { if (!c.dead) return false; clean(); F.stop(); this.camReset(4); this.setDim(1); return true; };   // 던지는 사이 지방을 바꿈 → 공만 치운다
    const open = () => {
      if (gone()) return;
      g.rotation.set(0.15, Math.atan2(this.camera.position.x - g.position.x, this.camera.position.z - g.position.z), 0); this.say('ball', 'hit'); this.shake(0.22); fx.flare({ pos: hit, color: '#ffffff', size: 1.5, dur: 0.3 }); fx.ring({ pos: hit, color: glow, size: 1.5, dur: 0.35 });
      const y0 = hit.y, up = V(hit.x, y0 + 0.35, hit.z + 0.1), cc = c.center(), W0 = 0.62;                       // 튕겨 올라 열리며 빛으로 빨아들인다
      fx.tween(0.26, (p) => { g.position.lerpVectors(hit, up, ease.outQuad(p)); ball.open(ease.outBack(p)); }); this.turn({ yaw: -9, low: 0.4, push: 0.1, w: 5 }); const beamTo = () => (c.b.alpha > 0.02 ? c.center() : up);
      fx.beam({ from: () => g.position, to: beamTo, color: '#ff4a3a', core: '#ffd0c4', width: 0.24, grow: 0.1, hold: 0.42, fade: 0.12, delay: 0.16, rough: 0.9 }); fx.light(up, '#ff6a5a', 1.6, 4, 0.7, { delay: 0.16 });
      fx.emit({ n: 46, tile: T.glow, pos: cc, r: c.H * 0.42, to: up, attract: 26, drag: 3, life: [0.35, 0.55], delay: [0.18, 0.5], size: [0.12, 0.03], color: '#ffb0a0', color2: '#ff3a2a' });
      c.u.uFlashCol.value.copy(rgb('#ff6a5a')); c.pose(W0 - 0.18, (m, p) => { m.flash = Math.min(1, p * 3); const e = ease.inCubic(p); m.scale *= 1 - e * 0.97; m.x += (up.x - c.home.x) * e; m.y += (up.y - c.home.y) * e; m.z += (up.z - c.home.z) * e; m.rot += e * 2.4; m.shadow *= 1 - e; }, { delay: 0.18, done: () => { c.b.alpha = 0; } });
      fx.after(W0 + 0.02, () => { fx.tween(0.12, (p) => ball.open(1 - p)); fx.ring({ pos: up, color: '#ffffff', size: 0.9, dur: 0.25 }); fx.after(0.12, () => { this.say('ball', 'shut'); this.shake(0.12); drop(up); }); });
    };
    const rest = V(home.x, home.y + ball.R, home.z + 0.35), low = (x, z, r, y = 0.26) => () => ({ vt: 0.38, roll: r, eye: (v, s) => { const k = 1 - 0.16 * Math.min(1, s); return v.set(rest.x + x * k, rest.y + y, rest.z + z * k); }, look: (v) => v.set(rest.x, rest.y + 0.12, rest.z) });      // 땅에 내려앉은 볼을 바짝
    const drop = (up) => { if (gone()) return; F.cut(0.02, () => ({ vt: 0.42, roll: -0.05, eye: (v) => v.set(rest.x + 1.5, rest.y + 0.1, rest.z + 3), look: (v) => v.copy(g.position) }));                                                                                       // 통통 튀며 내려앉기
      this.cam({ at: V(rest.x, rest.y + 0.35, rest.z), k: 0.62, zoom: 1.75, rate: 2.6 }); this.turn({ yaw: -20, low: 0.6, push: 0.14, w: 3.4 }); fx.after(0.7, () => { if (!c.dead) this.turn({ yaw: 15, low: 0.66, push: 0.2, w: 1.15 }); }); this.setDim(0.5); fx.tween(0.52, (p) => { const b = p < 0.55 ? 1 - ease.inQuad(p / 0.55) : Math.sin(((p - 0.55) / 0.45) * Math.PI) * 0.16; g.position.set(lerp(up.x, rest.x, Math.min(1, p * 1.6)), rest.y + (up.y - rest.y) * b, lerp(up.z, rest.z, Math.min(1, p * 1.6))); g.rotation.x = 0.1 * (1 - p); }, () => { g.position.copy(rest); g.rotation.x = 0; wobble(0); });
      fx.after(0.29, () => { this.say('ball', 'bounce'); this.shake(0.1); fx.ring({ pos: V(rest.x, home.y + 0.03, rest.z), color: '#ffffff', size: 0.9, dur: 0.35, ground: true }); fx.emit({ n: 7, tile: T.smokeA, add: 0, pos: V(rest.x, home.y + 0.05, rest.z), shape: 'ring', r: 0.3, out: [0.5, 1], life: [0.3, 0.5], size: [0.08, 0.24], alpha: 0.5, color: '#ffffff', drag: 3 }); });
    };
    const wobble = (n) => {
      if (gone()) return; if (n >= 3) { fx.after(0.18, () => gone() || (success ? caught() : escape())); return; } onShake && onShake(n + 1); const s = n % 2 ? -1 : 1; F.cut(0, low([1.5, -1.35, 0.25][n], [2.2, 2.1, 2.15][n], [-0.06, 0.07, 0][n])); this.stage.padPulse(0, 0.6);
      fx.tween(0.5, (p) => { const w = Math.sin(p * TAU) * Math.exp(-p * 1.6) * (0.55 + n * 0.12) * s; g.rotation.z = w; g.position.x = rest.x - w * ball.R * 0.9; ball.button.value = Math.max(0, Math.sin(p * Math.PI)); }, () => { g.rotation.z = 0; g.position.x = rest.x; ball.button.value = 0; fx.after(0.27, () => wobble(n + 1)); });
      fx.emit({ n: 4, tile: T.spark, pos: V(rest.x + s * 0.3, rest.y - 0.2, rest.z + 0.1), dir: V(s, 0.9, 0.2), cone: 0.5, speed: [1, 2], stretch: 0.05, life: [0.2, 0.35], size: [0.06, 0.02], color: '#fff2a8' });
    };
    const caught = () => {                                                                                       // 딸깍! 별이 터지며 포획 성공
      const at = V(rest.x, rest.y + 0.1, rest.z); fx.flare({ pos: at, color: master ? '#ff9ae8' : '#ffe27a', size: 1.9, dur: 0.5 }); this.say('ball', 'click'); this.shake(0.2); F.cut(0, () => ({ vt: 0.44, roll: 0.04, eye: (v, s) => v.set(rest.x + 1.3 - s * 0.5, rest.y + 0.35 + s * 0.4, rest.z + 4.2 + s * 0.5), look: (v, s) => v.set(rest.x, rest.y + 0.9, rest.z) })); F.end(0.75, 0.8); fx.ring({ pos: at, color: '#ffe27a', size: 1.9, dur: 0.6 }); fx.ring({ pos: V(rest.x, home.y + 0.03, rest.z), color: '#ffffff', size: 2.2, dur: 0.7, ground: true });
      for (let i = 0; i < 3; i++) fx.emit({ n: 1, exact: true, tile: T.star5, add: 0, pos: V(at.x, at.y + 0.2, at.z), vel: V((i - 1) * 1.15, 2.7 - Math.abs(i - 1) * 0.4, 0.4), grav: 4.4, life: 0.95, size: [0.16, 0.24], sizeVar: 0, color: '#ffe14d', spin: [2, 3], rot: 0, fadeOut: 0.25 });
      fx.emit({ n: 44, tile: [T.star4, T.glow], pos: at, out: [1.4, 3.6], up: 1.6, grav: 3, drag: 1.4, life: [0.6, 1.1], size: [0.15, 0.02], colors: ['#ffe27a', '#ffffff', '#ff9ad0', '#8fe0ff'], spin: [1, 4] }); fx.light(at, '#ffe9a0', 1.8, 5, 0.8);
      fx.tween(0.5, (p) => { g.position.y = rest.y + Math.sin(p * Math.PI) * 0.12; }); fx.after(0.95, () => { this.camReset(3); this.setDim(1); clean(); onResult && onResult(true); });
    };
    const escape = () => {                                                                                       // 뻥! 튀어나옴
      const at = V(rest.x, rest.y, rest.z); this.say('ball', 'pop'); F.cut(0, foe({ v: 1, vt: 0.5, fill: 0.5 })); F.end(0.55, 0.6); ball.open(1); fx.flare({ pos: at, color: '#ffffff', size: 2.2, dur: 0.35 }); fx.ring({ pos: at, color: '#ff7a6a', size: 2.2, dur: 0.45, fill: 0.4 }); this.shake(0.4); this.camReset(5); this.setDim(1); fx.light(at, '#ffffff', 1.8, 5, 0.4);
      fx.emit({ n: 26, tile: [T.glow, T.spark], pos: at, out: [2, 4.5], drag: 2, life: [0.3, 0.6], size: [0.13, 0.02], color: '#ffd0c4', color2: '#ff5a4a' }); c.b.alpha = 1; this.weak = { c, t: 0 };
      c.pose(0.42, (m, p) => { m.flash = 1 - p; m.scale *= 0.15 + 0.85 * ease.outBack(p); m.y += Math.sin(p * Math.PI) * 0.35; }, { done: () => c.u.uFlashCol.value.set(1, 1, 1) }); fx.tween(0.3, (p) => { g.scale.setScalar(1 - p); g.position.y = rest.y + p * 0.5; }, () => { clean(); onResult && onResult(false); });
    };
  }

  // ---- 카메라 --------------------------------------------------------------
  _camera(dt) {
    const w = this.w, h = this.h, A = this.area || { top: 0, bottom: h }, N = this.areaNow || (this.areaNow = { ...A }), q = 1 - Math.exp(-dt * 7); const D = this.drop || 0; N.top += (A.top + D - N.top) * q; N.bottom += (A.bottom + D - N.bottom) * q; if (this.fitT) this.fit += (this.fitT - this.fit) * (1 - Math.exp(-dt * 3)); for (const c of [this.ally, this.enemy]) if (c) c.b.scale += ((c.fitT || 1) - c.b.scale) * q;
    this.lowK = (this.lowK || 0) + ((this.mates ? 1 : 0) - (this.lowK || 0)) * (1 - Math.exp(-dt * 2.6)); const rh = Math.max(150, N.bottom - N.top), L = this._lens(w, rh, this.fit, this.lowK), asp = L.asp, s = this.shot, t = this.shotT, r = 1 - Math.exp(-t.rate * dt); for (const k of ['x', 'y', 'z', 'k', 'zoom', 'roll']) s[k] += (t[k] - s[k]) * r;
    const o = this.orb, g = this.orbT, ew = Math.exp(-g.w * dt); for (const k in o.v) { const d = o[k] - g[k], c = (o.v[k] + g.w * d) * dt; o[k] = g[k] + (d + c) * ew; o.v[k] = (o.v[k] - g.w * c) * ew; }   // 부드럽게 출발해 부드럽게 멈춘다
    const { cy, cz, ly } = L, cam = this.camera, side = Math.min(1, Math.abs(o.yaw) * 3.8), k = Math.min(0.94, s.k * (1 + 0.45 * side)), b = this.view3, e = b.eye, lk = b.look;   // 옆으로 돌수록 주인공을 더 가운데로
    e.set(s.x * k * 0.35 + Math.sin(this.time * 0.23) * 0.05, cy + (s.y - ly) * k * 0.12 + (this.calm ? 0.03 : 0.16) * Math.sin(this.time * 0.23 + 1), cz); lk.set(s.x * k, lerp(ly, s.y, k), s.z * k * 0.6);
    const yaw = o.yaw + (this.calm ? 0 : Math.sin(this.time * 0.29) * 0.055), cs = Math.cos(yaw), sn = Math.sin(yaw), near = 1 - o.push, dx = (e.x - lk.x) * near, dz = (e.z - lk.z) * near;
    e.x = lk.x + dx * cs + dz * sn; e.z = lk.z + dz * cs - dx * sn; e.y = Math.max(0.7, lk.y + (e.y - lk.y) * near); e.y += o.low > 0 ? (0.8 - e.y) * o.low : -o.low * 1.8;
    b.vt = L.vt / s.zoom; b.roll = s.roll; this.asp = asp; const F = this.film, cut = F.fresh; F.mix(b, dt); if (dt > 0) F.fresh = false; this.stage.behind(e.z < lk.z);      // 끊어 찍는 중이면 그 샷으로
    this.trauma = Math.max(0, this.trauma - dt * 1.55); const near2 = Math.min(1, e.distanceTo(lk) / 9), tr = this.trauma * this.trauma * near2, tm = this.time * 1.0 + performance.now() * 0.001; if (tr > 0.0005) { e.x += Math.sin(tm * 71) * tr * 0.34; e.y += Math.sin(tm * 83 + 1) * tr * 0.3; lk.x += Math.sin(tm * 67 + 2) * tr * 0.2; lk.y += Math.sin(tm * 59 + 4) * tr * 0.2; }
    cam.position.copy(e); this._roll(cam, lk, b.roll + Math.sin(tm * 47) * tr * 0.03); cam.fov = (Math.atan(b.vt) * 360) / Math.PI; cam.aspect = asp; cam.setViewOffset(w, rh, 0, -N.top, w, h); cam.updateMatrixWorld();
    if (dt > 0) this.smear.frame(cam, dt, cut, F.on ? 1 : 0.55);
  }
  // 보는 곳을 향한 채 화면을 기울인다(어느 쪽을 보든 같은 방향으로 기운다)
  _roll(cam, lk, r) { cam.up.set(0, 1, 0); cam.lookAt(lk); if (r) cam.rotateZ(-r); }

  // ---- 매 프레임 ------------------------------------------------------------
  // real: 실제로 흐른 시간. 히트스톱/슬로모션은 장면 시간(dt)에만 적용된다.
  tick(real) {
    let dt = real; if (this.stop > 0) { this.stop -= real; dt = 0; } else if (this.slowT > 0) { this.slowT -= real; dt = real * this.slow; }
    this.time += dt; U.uTime.value = this.time % 600; this.dim += (this.dimT - this.dim) * (1 - Math.exp(-real * (this.dimT > this.dim ? 3.6 : 9)));   // 어두워질 땐 빠르게, 밝아질 땐 천천히
    U.uDim.value = this.dim * this.env;
    if (this.film.list.length && this.film.step(this.time)) this._camera(0);      // 컷이 바뀌는 순간에는 카메라부터 옮겨 놓고 이펙트를 그린다
    this.fx.update(dt, this.time); for (const c of this.cast) c.update(dt, this.camera, real); this._weakTick(dt); this._shinyTick(dt); idleTick(this, dt); this.stage.update(dt, this.calm); this._camera(real); for (const c of this.cast) c.face(this.camera);
  }
  render() { this.renderer.info.reset(); this.post.render(this.scene, this.camera); if (this.smear.ok == null) this.smear.check(this.renderer); }

  _loop(now) {
    requestAnimationFrame(this._loop); const gap = now - this._last; if (gap <= 0) return; if (this.rest) { this._last = now; return; }      // 공부방이 덮고 있는 동안은 그리지 않는다(배터리)
    // 문제를 읽는 동안은 30fps(창이 떠 있으면 20fps)로 쉬어 배터리와 발열을 줄인다. 연출 중엔 60fps.
    if (!this._mt || now - this._mt > 400) { this._mt = now; this._modal = !!document.querySelector('.modal:not(.hidden), #profile-overlay'); }
    const ov = this.orb.v, busy = this.busyT > 0 || this.film.on || this.stop > 0 || this.trauma > 0.01 || Math.abs(ov.yaw) + Math.abs(ov.low) > 0.05, min = busy ? 0 : this._modal ? 48 : this.lively > 0 ? 15 : 31; if (gap < min) return;
    this._last = now; const real = Math.min(gap / 1000, 0.1); this.busyT = Math.max(0, this.busyT - real); if (busy && this._wasBusy) this.quality.frame(gap); this._wasBusy = busy;
    this.tick(real); this.render();
  }
}
const _v = V(0, 0, 0);
