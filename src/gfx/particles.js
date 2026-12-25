// 파티클(입자)과 리본(번개·궤적). 외부 이미지 없이 캔버스로 그린 그림판 한 장을 쓰고,
// 모든 입자를 드로우콜 1번, 모든 리본을 1번에 그린다.
import * as THREE from 'three';
import { U, FX_BLEND, GLOW_LAYER, rgb, clamp01, rand, TAU } from './common.js';

// ---- 입자 그림판 ------------------------------------------------------------
export const T = {
  glow: 0, dot: 1, spark: 2, star4: 3, star5: 4, flameA: 5, flameB: 6, smokeA: 7,
  smokeB: 8, snow: 9, shard: 10, leaf: 11, petal: 12, bubble: 13, drop: 14, rockA: 15,
  rockB: 16, feather: 17, heart: 18, ring: 19, hex: 20, zig: 21, blob: 22, metal: 23,
  ember: 24, note: 25, swirl: 26, cross: 27, moon: 28, streak: 29, square: 30, claw: 31,
};
const COLS = 8, ROWS = 4, TILE = 128;

export function makeAtlas() {
  const cv = document.createElement('canvas'); cv.width = COLS * TILE; cv.height = ROWS * TILE;
  const g = cv.getContext('2d');
  const W = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
  const tile = (i, draw) => {
    const cx = (i % COLS) * TILE, cy = Math.floor(i / COLS) * TILE;
    g.save(); g.beginPath(); g.rect(cx, cy, TILE, TILE); g.clip();
    g.translate(cx + TILE / 2, cy + TILE / 2); g.scale(57, 57); g.lineCap = g.lineJoin = 'round';
    draw(); g.restore();
  };
  // 부드러운 원형 빛. f(r)=밝기
  const radial = (f, r = 1, v = 255) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r), N = 14;
    for (let i = 0; i <= N; i++) gr.addColorStop(i / N, W(v, clamp01(f(i / N))));
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  };
  const gauss = (k) => { const e = Math.exp(-k); return (r) => (Math.exp(-k * r * r) - e) / (1 - e); };
  const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = fill; g.fill(); };
  // 가장자리가 부드러운 도형: 크기를 줄여 가며 겹쳐 그린다(사파리는 캔버스 blur 필터가 없음)
  const softPath = (path, steps = 9, inner = 0.45) => { for (let i = 0; i < steps; i++) { const s = 1 - (i / steps) * inner; g.save(); g.translate(0, (1 - s) * 0.28); g.scale(s, s); g.globalAlpha = 0.2; g.fillStyle = '#fff'; path(); g.fill(); g.restore(); } g.globalAlpha = 1; };
  let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  tile(T.glow, () => radial(gauss(4.2)));
  tile(T.dot, () => radial((r) => gauss(16)(r) * 1.2 + gauss(3.5)(r) * 0.22));
  tile(T.ember, () => { radial((r) => gauss(30)(r) * 1.5 + gauss(5)(r) * 0.3); });
  tile(T.spark, () => { g.save(); g.scale(1, 0.2); radial(gauss(3.2)); g.scale(0.92, 0.42); radial((r) => gauss(2.2)(r) * 1.4); g.restore(); });
  tile(T.streak, () => { g.save(); g.scale(1, 0.09); radial((r) => gauss(2)(r) * 1.2); g.restore(); });
  tile(T.star4, () => { for (const a of [0, Math.PI / 2]) { g.save(); g.rotate(a); g.scale(1, 0.085); radial((r) => gauss(2.6)(r) * 1.3); g.restore(); } for (const a of [Math.PI / 4, -Math.PI / 4]) { g.save(); g.rotate(a); g.scale(0.45, 0.05); radial(gauss(2.6)); g.restore(); } radial((r) => gauss(26)(r) * 1.2 + gauss(6)(r) * 0.25); });
  tile(T.star5, () => { radial((r) => gauss(3)(r) * 0.35); const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.4 : 0.84; p.push([Math.cos(a) * r, Math.sin(a) * r]); } g.lineWidth = 0.16; g.strokeStyle = '#fff'; poly(p, '#fff'); g.stroke(); });
  const flame = (w, lean, tip) => () => { g.beginPath(); g.moveTo(lean, tip); g.bezierCurveTo(w * 0.35 + lean * 0.4, -0.45, w * 1.15, -0.12, w, 0.36); g.bezierCurveTo(w * 0.86, 0.82, w * 0.4, 0.96, 0, 0.96); g.bezierCurveTo(-w * 0.4, 0.96, -w * 0.86, 0.82, -w, 0.36); g.bezierCurveTo(-w * 1.15, -0.12, -w * 0.15 + lean * 0.4, -0.3, lean, tip); g.closePath(); };
  tile(T.flameA, () => softPath(flame(0.62, 0.12, -0.98)));
  tile(T.flameB, () => { softPath(flame(0.5, -0.3, -0.8)); g.save(); g.translate(0.28, 0.2); g.scale(0.62, 0.72); softPath(flame(0.55, 0.3, -0.95)); g.restore(); });
  const smoke = (n) => () => { for (let i = 0; i < n; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.46, r = 0.34 + R() * 0.2, x = Math.cos(a) * d, y = Math.sin(a) * d; const lit = Math.round(205 + (-y - x) * 60); const gr = g.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.05, x, y, r); gr.addColorStop(0, W(Math.min(255, lit + 25), 0.75)); gr.addColorStop(0.55, W(Math.min(255, lit), 0.5)); gr.addColorStop(1, W(Math.max(120, lit - 50), 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } };
  tile(T.smokeA, smoke(17)); tile(T.smokeB, smoke(12));
  tile(T.snow, () => { radial((r) => gauss(4)(r) * 0.28); g.strokeStyle = '#fff'; for (let i = 0; i < 6; i++) { g.save(); g.rotate((i * Math.PI) / 3); g.lineWidth = 0.1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.88); g.stroke(); g.lineWidth = 0.075; for (const y of [-0.38, -0.62]) { g.beginPath(); g.moveTo(-0.2, y - 0.17); g.lineTo(0, y); g.lineTo(0.2, y - 0.17); g.stroke(); } g.restore(); } });
  tile(T.shard, () => { poly([[0, -0.98], [0.3, -0.25], [0.18, 0.92], [-0.22, 0.72], [-0.32, -0.12]], W(196)); poly([[0, -0.98], [0.3, -0.25], [0.02, 0.1], [-0.05, -0.2]], W(255)); poly([[0.3, -0.25], [0.18, 0.92], [0.02, 0.1]], W(150)); poly([[-0.32, -0.12], [-0.05, -0.2], [0.02, 0.1], [-0.22, 0.72]], W(228)); });
  tile(T.leaf, () => { g.beginPath(); g.moveTo(-0.95, 0.1); g.quadraticCurveTo(-0.1, -0.72, 0.95, -0.12); g.quadraticCurveTo(0.1, 0.62, -0.95, 0.1); const gr = g.createLinearGradient(0, -0.45, 0, 0.45); gr.addColorStop(0, W(255)); gr.addColorStop(0.5, W(214)); gr.addColorStop(1, W(160)); g.fillStyle = gr; g.fill(); g.strokeStyle = W(128, 0.9); g.lineWidth = 0.045; g.beginPath(); g.moveTo(-0.95, 0.1); g.quadraticCurveTo(0, -0.1, 0.9, -0.11); g.stroke(); g.lineWidth = 0.028; for (let i = -2; i < 4; i++) { const x = i * 0.22; g.beginPath(); g.moveTo(x, -0.03); g.lineTo(x + 0.17, -0.27); g.moveTo(x, -0.03); g.lineTo(x + 0.15, 0.2); g.stroke(); } });
  tile(T.petal, () => { g.beginPath(); g.moveTo(0, 0.92); g.bezierCurveTo(0.7, 0.35, 0.72, -0.6, 0.24, -0.84); g.quadraticCurveTo(0.08, -0.84, 0, -0.6); g.quadraticCurveTo(-0.08, -0.84, -0.24, -0.84); g.bezierCurveTo(-0.72, -0.6, -0.7, 0.35, 0, 0.92); const gr = g.createLinearGradient(0, -0.9, 0, 0.95); gr.addColorStop(0, W(255)); gr.addColorStop(0.65, W(236)); gr.addColorStop(1, W(188)); g.fillStyle = gr; g.fill(); });
  tile(T.bubble, () => { const gr = g.createRadialGradient(0, 0, 0.5, 0, 0, 0.9); gr.addColorStop(0, W(255, 0.05)); gr.addColorStop(0.72, W(255, 0.22)); gr.addColorStop(0.93, W(255, 0.95)); gr.addColorStop(1, W(255, 0)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 0.9, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 0.13; g.beginPath(); g.arc(0, 0, 0.6, Math.PI * 1.08, Math.PI * 1.45); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0.38, 0.4, 0.075, 0, TAU); g.fill(); });
  tile(T.drop, () => { g.beginPath(); g.moveTo(0, -0.95); g.bezierCurveTo(0.16, -0.4, 0.62, 0, 0.58, 0.42); g.bezierCurveTo(0.52, 0.86, 0.2, 0.93, 0, 0.93); g.bezierCurveTo(-0.2, 0.93, -0.52, 0.86, -0.58, 0.42); g.bezierCurveTo(-0.62, 0, -0.16, -0.4, 0, -0.95); const gr = g.createLinearGradient(-0.5, 0, 0.6, 0.4); gr.addColorStop(0, W(255, 0.95)); gr.addColorStop(0.5, W(205, 0.75)); gr.addColorStop(1, W(255, 0.95)); g.fillStyle = gr; g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-0.24, 0.3, 0.09, 0.22, 0.25, 0, TAU); g.fill(); });
  const rock = (k) => () => { const n = 8, p = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + k, r = 0.68 + ((i * 7 + k * 5) % 3) * 0.12; p.push([Math.cos(a) * r, Math.sin(a) * r]); } const c = [-0.12, -0.16]; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], my = (a[1] + b[1]) / 2, mx = (a[0] + b[0]) / 2; poly([c, a, b], W(Math.round(178 - my * 78 - mx * 34))); } };
  tile(T.rockA, rock(0)); tile(T.rockB, rock(1.7));
  tile(T.feather, () => { g.beginPath(); g.moveTo(-0.95, 0.42); g.bezierCurveTo(-0.55, -0.35, 0.35, -0.72, 0.95, -0.4); g.bezierCurveTo(0.75, 0.05, 0.1, 0.42, -0.62, 0.36); g.closePath(); const gr = g.createLinearGradient(0, -0.6, 0.1, 0.4); gr.addColorStop(0, W(255)); gr.addColorStop(1, W(196)); g.fillStyle = gr; g.fill(); g.strokeStyle = W(150, 0.8); g.lineWidth = 0.04; g.beginPath(); g.moveTo(-0.95, 0.42); g.quadraticCurveTo(0, -0.1, 0.88, -0.38); g.stroke(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 0.035; for (const x of [-0.25, 0.1, 0.42]) { g.beginPath(); g.moveTo(x, 0.42 - (x + 0.25) * 0.28); g.lineTo(x + 0.17, 0.1 - (x + 0.25) * 0.38); g.stroke(); } g.globalCompositeOperation = 'source-over'; });
  tile(T.heart, () => { g.beginPath(); g.moveTo(0, 0.82); g.bezierCurveTo(-1.15, 0.05, -0.8, -0.86, -0.36, -0.76); g.bezierCurveTo(-0.12, -0.72, 0, -0.5, 0, -0.36); g.bezierCurveTo(0, -0.5, 0.12, -0.72, 0.36, -0.76); g.bezierCurveTo(0.8, -0.86, 1.15, 0.05, 0, 0.82); const gr = g.createLinearGradient(0, -0.8, 0, 0.8); gr.addColorStop(0, W(255)); gr.addColorStop(1, W(205)); g.fillStyle = gr; g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-0.42, -0.42, 0.13, 0.19, 0.5, 0, TAU); g.fill(); });
  tile(T.ring, () => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, W(255, 0)); gr.addColorStop(0.58, W(255, 0)); gr.addColorStop(0.8, W(255, 1)); gr.addColorStop(0.86, W(255, 0.75)); gr.addColorStop(1, W(255, 0)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); });
  const hexp = (r) => { const p = []; for (let i = 0; i < 6; i++) p.push([Math.cos((i * TAU) / 6) * r, Math.sin((i * TAU) / 6) * r]); return p; };
  tile(T.hex, () => { poly(hexp(0.86), W(255, 0.22)); g.strokeStyle = '#fff'; g.lineWidth = 0.1; g.stroke(); poly(hexp(0.5), W(255, 0.25)); g.lineWidth = 0.05; g.stroke(); });
  tile(T.zig, () => { radial((r) => gauss(3)(r) * 0.3); poly([[0.22, -0.95], [-0.42, 0.1], [-0.04, 0.1], [-0.24, 0.95], [0.46, -0.2], [0.06, -0.2]], '#fff'); });
  tile(T.blob, () => { for (const [x, y, r] of [[0, 0.05, 0.6], [-0.42, 0.3, 0.32], [0.42, 0.22, 0.36], [0.12, -0.46, 0.32]]) { const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); gr.addColorStop(0, W(255)); gr.addColorStop(0.8, W(172)); gr.addColorStop(0.95, W(135)); gr.addColorStop(1, W(120, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } g.fillStyle = W(255, 0.95); g.beginPath(); g.ellipse(-0.2, -0.2, 0.15, 0.09, -0.6, 0, TAU); g.fill(); });
  tile(T.metal, () => { const gr = g.createLinearGradient(-0.4, -0.4, 0.5, 0.5); gr.addColorStop(0, W(255)); gr.addColorStop(0.45, W(140)); gr.addColorStop(0.55, W(255)); gr.addColorStop(1, W(120)); poly([[-0.92, 0.14], [-0.2, -0.32], [0.94, -0.1], [0.18, 0.3]], gr); });
  tile(T.note, () => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-0.3, 0.58, 0.3, 0.22, -0.3, 0, TAU); g.fill(); g.fillRect(-0.08, -0.8, 0.12, 1.36); g.beginPath(); g.moveTo(-0.02, -0.8); g.bezierCurveTo(0.2, -0.4, 0.62, -0.42, 0.42, 0.14); g.bezierCurveTo(0.44, -0.24, 0.12, -0.24, 0.02, -0.34); g.fill(); });
  tile(T.swirl, () => { g.strokeStyle = '#fff'; g.lineWidth = 0.13; g.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU * 2.3, r = 0.06 + (i / 60) * 0.8; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); });
  tile(T.cross, () => { for (const a of [0.72, -0.72]) { g.save(); g.rotate(a); g.scale(1, 0.12); radial((r) => gauss(1.6)(r) * 1.5); g.restore(); } });
  tile(T.moon, () => { radial((r) => gauss(3)(r) * 0.3); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 0.78, 0.55, TAU - 0.95, false); g.arc(0.34, -0.12, 0.62, TAU - 1.05, 0.75, true); g.closePath(); g.fill(); });
  tile(T.square, () => { g.fillStyle = '#fff'; g.fillRect(-0.7, -0.7, 1.4, 1.4); });
  tile(T.claw, () => { for (const x of [-0.46, 0, 0.46]) { g.save(); g.translate(x, 0); g.rotate(1.25); g.scale(0.95, 0.12); radial((r) => gauss(1.8)(r) * 1.6); g.restore(); } });

  const t = new THREE.CanvasTexture(cv);
  t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2;
  return t;
}

// ---- 입자 시스템 ------------------------------------------------------------
const S = 42; // 입자 하나당 숫자 개수
const P = { x: 0, y: 1, z: 2, vx: 3, vy: 4, vz: 5, age: 6, life: 7, s0: 8, s1: 9, rot: 10, spin: 11, r0: 12, g0: 13, b0: 14, r1: 15, g1: 16, b1: 17, a: 18, drag: 19, grav: 20, tile: 21, st: 22, add: 23, hot: 24, tx: 25, ty: 26, tz: 27, att: 28, sw: 29, fl: 30, bo: 31, fi: 32, fo: 33, tu: 34, sd: 35, asp: 36, cx: 37, cy: 38, cz: 39, flip: 40, pw: 41 };
const two = (v, d) => (v == null ? d : Array.isArray(v) ? v : [v, v]);
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();
const rgbCache = new Map();
const col = (c) => { if (c && c.isVector3) return c; let v = rgbCache.get(c); if (!v) { v = rgb(c); rgbCache.set(c, v); } return v; };

export class Particles {
  constructor(max, atlas) {
    this.max = max; this.n = 0; this.density = 1; this.timeScale = 1;
    this.d = new Float32Array(max * S);
    this.out = new Float32Array(max * 16);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.ib = new THREE.InstancedInterleavedBuffer(this.out, 16, 1); this.ib.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(this.ib, 4, 0));
    geo.setAttribute('iSize', new THREE.InterleavedBufferAttribute(this.ib, 4, 4));
    geo.setAttribute('iCol', new THREE.InterleavedBufferAttribute(this.ib, 4, 8));
    geo.setAttribute('iVel', new THREE.InterleavedBufferAttribute(this.ib, 4, 12));
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      ...FX_BLEND, depthTest: true, side: THREE.DoubleSide,
      uniforms: { uAtlas: { value: atlas }, uGlowPass: U.uGlowPass },
      vertexShader: /* glsl */`
        attribute vec4 iPos, iSize, iCol, iVel;
        varying vec2 vUv; varying vec4 vCol; varying float vAdd, vHot;
        void main() {
          vec2 q = position.xy;
          vec4 c = viewMatrix * vec4(iPos.xyz, 1.0);
          vec2 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xy; float L = length(vv);
          vec2 ax, ay;
          if (L > 0.002) { vec2 d = vv / L; ax = d * (iSize.x + L); ay = vec2(-d.y, d.x) * iSize.y; }
          else { float cs = cos(iPos.w), sn = sin(iPos.w); ax = vec2(cs, sn) * iSize.x; ay = vec2(-sn, cs) * iSize.y; }
          vec4 p = c; p.xy += ax * q.x + ay * q.y;
          vec4 clip = projectionMatrix * p;
          // 깊이는 입자 중심 기준으로, 카메라 쪽으로 살짝 당긴다 → 바닥에 걸려 잘리지 않음
          vec4 cc = projectionMatrix * vec4(c.xy, c.z + 0.35 + 0.5 * iSize.x, 1.0);
          clip.z = cc.z / cc.w * clip.w;
          gl_Position = clip;
          float tile = floor(iSize.z + 0.5);
          vec2 cell = vec2(mod(tile, ${COLS}.0), floor(tile / ${COLS}.0));
          vec2 uv = q * 0.5 + 0.5;
          vUv = vec2((cell.x + uv.x) / ${COLS}.0, 1.0 - (cell.y + 1.0 - uv.y) / ${ROWS}.0);
          vCol = iCol; vAdd = iSize.w; vHot = iVel.w;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uAtlas; uniform float uGlowPass;
        varying vec2 vUv; varying vec4 vCol; varying float vAdd, vHot;
        void main() {
          vec4 t = texture2D(uAtlas, vUv);
          vec3 c = t.rgb * mix(vCol.rgb, vec3(1.0), clamp(vHot * t.a * t.a, 0.0, 1.0)) * vCol.a;
          c *= mix(1.0, vAdd, uGlowPass);
          gl_FragColor = vec4(c, t.a * vCol.a * (1.0 - vAdd));
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.layers.enable(GLOW_LAYER);
  }

  clear() { this.n = 0; this.mesh.geometry.instanceCount = 0; }

  // 입자 뿌리기. 자주 쓰는 옵션만 이름으로 받는다.
  //  n, tile(숫자|배열), pos, r(퍼짐), shape('sphere'|'shell'|'ring'|'disc'), line:[a,b], posFn(t,v)
  //  out(바깥으로 속도), dir+cone+speed, vel, velR(속도 흔들림), up
  //  travel:{to,t,arc,spread} — t초 뒤 to에 도착
  //  life, size:[처음,끝], sizeVar, aspect, rot, spin, stretch, color, color2, colors, alpha
  //  add(1=빛처럼 더하기, 0=물감처럼 덮기. 기본 0.6이라 여러 개 겹쳐도 하얗게 날아가지 않고 제 색이 남는다), hot(가운데 흰빛), delay, stagger, grav, drag, turb, swirl+center, floor, bounce, attract+to
  emit(o) {
    const n = Math.max(1, Math.round((o.n == null ? 1 : o.n) * (o.exact ? 1 : this.density)));
    const life = two(o.life, [0.5, 0.8]), sp = two(o.speed, [1, 2]), out = two(o.out, [0, 0]), spin = two(o.spin, [0, 0]);
    const size = two(o.size, [0.2, 0.2]), sv = o.sizeVar == null ? 0.35 : o.sizeVar, delay = two(o.delay, [0, 0]);
    const c0 = col(o.color == null ? 0xffffff : o.color), c1 = o.color2 == null ? c0 : col(o.color2);
    const D = this.d, r = o.r || 0;
    if (o.dir) { _d.copy(o.dir).normalize(); _u.set(Math.abs(_d.y) > 0.9 ? 1 : 0, Math.abs(_d.y) > 0.9 ? 0 : 1, 0).cross(_d).normalize(); _w.copy(_d).cross(_u); }
    for (let k = 0; k < n; k++) {
      if (this.n >= this.max) return;
      const i = this.n++ * S, t = n > 1 ? k / (n - 1) : 0.5;
      // 위치
      if (o.line) _p.copy(o.line[0]).lerp(o.line[1], o.even ? t : Math.random()); else _p.copy(o.pos);
      if (o.posFn) o.posFn(t, _p, k);
      let ox = 0, oy = 0, oz = 0;
      if (r || o.shape) {
        const a = Math.random() * TAU, rr = r || 1;
        if (o.shape === 'ring') { const e = o.even ? t * TAU : a; ox = Math.cos(e) * rr; oz = Math.sin(e) * rr; }
        else if (o.shape === 'disc') { const q = Math.sqrt(Math.random()) * rr; ox = Math.cos(a) * q; oz = Math.sin(a) * q; }
        else { const z = Math.random() * 2 - 1, s = Math.sqrt(1 - z * z), q = o.shape === 'shell' ? rr : Math.cbrt(Math.random()) * rr; ox = Math.cos(a) * s * q; oy = z * q; oz = Math.sin(a) * s * q; }
        _p.x += ox; _p.y += oy; _p.z += oz;
      }
      // 속도
      _v.set(0, 0, 0);
      if (o.dir) { const s = rand(sp[0], sp[1]), c = (o.cone == null ? 0.25 : o.cone) * Math.sqrt(Math.random()), a = Math.random() * TAU; _v.copy(_d).addScaledVector(_u, Math.cos(a) * c).addScaledVector(_w, Math.sin(a) * c).normalize().multiplyScalar(s); }
      if (out[0] || out[1]) { const s = rand(out[0], out[1]); let l = Math.hypot(ox, oy, oz); if (l < 1e-4) { const z = Math.random() * 2 - 1, a = Math.random() * TAU, q = Math.sqrt(1 - z * z); ox = Math.cos(a) * q; oy = z; oz = Math.sin(a) * q; l = 1; } _v.x += (ox / l) * s; _v.y += (oy / l) * s * (o.flat == null ? 1 : o.flat); _v.z += (oz / l) * s; }
      if (o.vel) _v.add(o.vel);
      if (o.velR) { _v.x += rand(-o.velR, o.velR); _v.y += rand(-o.velR, o.velR); _v.z += rand(-o.velR, o.velR); }
      if (o.up) _v.y += rand(o.up * 0.6, o.up);
      let grav = o.grav || 0, lf = rand(life[0], life[1]);
      if (o.travel) {
        const q = o.travel, tt = q.t * (q.jit ? rand(1 - q.jit, 1 + q.jit) : 1), ss = q.spread || 0, h = q.arc || 0;
        _v.x += (q.to.x + rand(-ss, ss) - _p.x) / tt; _v.z += (q.to.z + rand(-ss, ss) * 0.5 - _p.z) / tt;
        _v.y += (q.to.y + rand(-ss, ss) - _p.y) / tt + (4 * h) / tt; grav += (8 * h) / (tt * tt);
        if (o.life == null) lf = tt;
      }
      const vs = 1 + rand(-sv, sv), cc = o.colors ? col(o.colors[Math.floor(Math.random() * o.colors.length)]) : c0, ce = o.colors && o.color2 == null ? cc : c1;
      D[i + P.x] = _p.x; D[i + P.y] = _p.y; D[i + P.z] = _p.z; D[i + P.vx] = _v.x; D[i + P.vy] = _v.y; D[i + P.vz] = _v.z;
      D[i + P.age] = -(rand(delay[0], delay[1]) + (o.stagger ? t * o.stagger : 0)); D[i + P.life] = lf;
      D[i + P.s0] = size[0] * vs; D[i + P.s1] = size[1] * vs;
      D[i + P.rot] = o.rot == null ? Math.random() * TAU : o.rot; D[i + P.spin] = rand(spin[0], spin[1]) * (o.spinBoth === false ? 1 : Math.random() < 0.5 ? -1 : 1);
      D[i + P.r0] = cc.x; D[i + P.g0] = cc.y; D[i + P.b0] = cc.z; D[i + P.r1] = ce.x; D[i + P.g1] = ce.y; D[i + P.b1] = ce.z;
      D[i + P.a] = o.alpha == null ? 1 : o.alpha; D[i + P.drag] = o.drag || 0; D[i + P.grav] = grav;
      D[i + P.tile] = Array.isArray(o.tile) ? o.tile[Math.floor(Math.random() * o.tile.length)] : o.tile || 0;
      D[i + P.st] = o.stretch || 0; D[i + P.add] = o.add == null ? 0.6 : o.add; D[i + P.hot] = o.hot || 0;
      D[i + P.att] = o.attract || 0; if (o.to) { D[i + P.tx] = o.to.x; D[i + P.ty] = o.to.y; D[i + P.tz] = o.to.z; }
      D[i + P.sw] = o.swirl || 0; const ctr = o.center || o.pos || _p; D[i + P.cx] = ctr.x; D[i + P.cy] = ctr.y; D[i + P.cz] = ctr.z;
      D[i + P.fl] = o.floor == null ? -99 : o.floor; D[i + P.bo] = o.bounce == null ? 0.35 : o.bounce;
      D[i + P.fi] = o.fadeIn == null ? 0.08 : o.fadeIn; D[i + P.fo] = o.fadeOut == null ? 0.45 : o.fadeOut;
      D[i + P.tu] = o.turb || 0; D[i + P.sd] = Math.random() * 100; D[i + P.asp] = o.aspect || 1; D[i + P.flip] = o.flutter || 0; D[i + P.pw] = o.grow === 'fast' ? 0.4 : o.grow === 'slow' ? 2 : 1;
    }
  }

  update(dt0, time) {
    const dt = dt0 * this.timeScale, D = this.d, O = this.out; let w = 0, o = 0;
    for (let q = 0; q < this.n; q++) {
      const i = q * S; let age = D[i + P.age] + dt; const life = D[i + P.life];
      if (age >= life) continue;
      if (age > 0) {
        let vx = D[i + P.vx], vy = D[i + P.vy], vz = D[i + P.vz], x = D[i], y = D[i + 1], z = D[i + 2];
        const att = D[i + P.att]; if (att) { vx += (D[i + P.tx] - x) * att * dt; vy += (D[i + P.ty] - y) * att * dt; vz += (D[i + P.tz] - z) * att * dt; }
        const sw = D[i + P.sw]; if (sw) { const rx = x - D[i + P.cx], rz = z - D[i + P.cz], a = sw * dt, c = Math.cos(a), s = Math.sin(a); x = D[i + P.cx] + rx * c - rz * s; z = D[i + P.cz] + rx * s + rz * c; const tx = vx * c - vz * s; vz = vx * s + vz * c; vx = tx; }
        const tu = D[i + P.tu]; if (tu) { const sd = D[i + P.sd]; vx += Math.sin(time * 5.1 + sd) * tu * dt; vy += Math.sin(time * 4.3 + sd * 1.7) * tu * dt * 0.7; vz += Math.cos(time * 4.7 + sd * 2.3) * tu * dt; }
        const dr = D[i + P.drag]; if (dr) { const f = Math.exp(-dr * dt); vx *= f; vy *= f; vz *= f; }
        vy -= D[i + P.grav] * dt;
        x += vx * dt; y += vy * dt; z += vz * dt;
        if (y < D[i + P.fl] && vy < 0) { y = D[i + P.fl]; vy *= -D[i + P.bo]; vx *= 0.6; vz *= 0.6; D[i + P.spin] *= 0.5; }
        D[i] = x; D[i + 1] = y; D[i + 2] = z; D[i + P.vx] = vx; D[i + P.vy] = vy; D[i + P.vz] = vz;
        const t = age / life, e = D[i + P.pw] === 1 ? t : Math.pow(t, D[i + P.pw]);
        const s = Math.max(0, D[i + P.s0] + (D[i + P.s1] - D[i + P.s0]) * e);
        const fi = D[i + P.fi], fo = D[i + P.fo];
        const al = D[i + P.a] * Math.min(1, fi > 0 ? t / fi : 1) * Math.min(1, fo > 0 ? (1 - t) / fo : 1);
        const st = D[i + P.st], fl = D[i + P.flip];
        O[o] = x; O[o + 1] = y; O[o + 2] = z; O[o + 3] = D[i + P.rot] + D[i + P.spin] * age;
        O[o + 4] = s; O[o + 5] = s * D[i + P.asp] * (fl ? 0.25 + 0.75 * Math.abs(Math.cos(age * fl + D[i + P.sd])) : 1); O[o + 6] = D[i + P.tile]; O[o + 7] = D[i + P.add];
        O[o + 8] = D[i + P.r0] + (D[i + P.r1] - D[i + P.r0]) * t; O[o + 9] = D[i + P.g0] + (D[i + P.g1] - D[i + P.g0]) * t; O[o + 10] = D[i + P.b0] + (D[i + P.b1] - D[i + P.b0]) * t; O[o + 11] = al;
        O[o + 12] = vx * st; O[o + 13] = vy * st; O[o + 14] = vz * st; O[o + 15] = D[i + P.hot];
        o += 16;
      }
      D[i + P.age] = age;
      if (w !== q) D.copyWithin(w * S, i, i + S);
      w++;
    }
    this.n = w;
    this.mesh.geometry.instanceCount = o / 16;
    if (o) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, o); this.ib.needsUpdate = true; }
  }
}

// ---- 리본: 번개, 궤적, 덩굴 등 '이어진 선' --------------------------------------
// 매 프레임 점 목록을 받아 카메라를 향하는 띠로 만든다(이음매 없이 매끈).
export class Ribbons {
  constructor(maxPts) {
    this.max = maxPts * 2; this.v = 0; this.i = 0;
    this.pos = new Float32Array(this.max * 3); this.uv = new Float32Array(this.max * 2); this.col = new Float32Array(this.max * 4);
    this.idx = new Uint16Array(this.max * 3);
    const g = this.geo = new THREE.BufferGeometry();
    const at = (a, n) => { const b = new THREE.BufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('position', at(this.pos, 3)); g.setAttribute('aUv', at(this.uv, 2)); g.setAttribute('aCol', at(this.col, 4)); g.setIndex(at(this.idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...FX_BLEND, depthTest: false, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aUv; attribute vec4 aCol; varying vec2 vUv; varying vec4 vC; void main(){ vUv = aUv; vC = aCol; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec4 vC;   // vUv.y: -1~1 폭 방향, vUv.x: 가운데 흰빛 정도
        void main() {
          float v = abs(vUv.y);
          float core = smoothstep(0.34, 0.12, v), glow = exp(-v * v * 5.0) - 0.0067;
          vec3 c = mix(vC.rgb, vec3(1.0), core * vUv.x * 0.85) * (core * 0.95 + glow * 0.5) * vC.a;
          gl_FragColor = vec4(c, (core + glow * 0.4) * vC.a * 0.55);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; this.mesh.layers.enable(GLOW_LAYER);
  }
  begin(camPos) { this.v = 0; this.i = 0; this.cam = camPos; }
  // pts: Vector3[], width/alpha: 숫자 또는 (0~1)→숫자
  strip(pts, width, color, alpha, hot = 1) {
    const n = pts.length; if (n < 2 || this.v + n * 2 > this.max) return;
    const c = col(color), base = this.v;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], p = pts[k];
      _d.subVectors(b, a); _u.subVectors(this.cam, p); _d.cross(_u); const l = _d.length() || 1;
      const w = (typeof width === 'function' ? width(t) : width) / l, al = typeof alpha === 'function' ? alpha(t) : alpha;
      for (let s = -1; s <= 1; s += 2) {
        const q = this.v++;
        this.pos[q * 3] = p.x + _d.x * w * s; this.pos[q * 3 + 1] = p.y + _d.y * w * s; this.pos[q * 3 + 2] = p.z + _d.z * w * s;
        this.uv[q * 2] = hot; this.uv[q * 2 + 1] = s;
        this.col[q * 4] = c.x; this.col[q * 4 + 1] = c.y; this.col[q * 4 + 2] = c.z; this.col[q * 4 + 3] = al;
      }
      if (k) { const q = base + k * 2; this.idx[this.i++] = q - 2; this.idx[this.i++] = q - 1; this.idx[this.i++] = q; this.idx[this.i++] = q; this.idx[this.i++] = q - 1; this.idx[this.i++] = q + 1; }
    }
  }
  end() {
    this.geo.setDrawRange(0, this.i); this.mesh.visible = this.i > 0;
    if (!this.i) return;
    for (const k of ['position', 'aUv', 'aCol']) { const a = this.geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.v * a.itemSize); a.needsUpdate = true; }
    const ix = this.geo.index; ix.clearUpdateRanges(); ix.addUpdateRange(0, this.i); ix.needsUpdate = true;
  }
}
