// 이펙트 엔진: 빔·충격파·참격·에너지구·번개·바닥 문양·바위/얼음 + 조명 + 시간표(트윈).
// 한 번 만든 메쉬는 풀에 돌려놓고 다시 쓴다(공격할 때마다 새로 만들지 않아 끊김·메모리 누수가 없다).
import * as THREE from 'three';
import { U, FX_BLEND, GLOW_LAYER, GLSL_ENV, envUniforms, rgb, clamp01, lerp, rand, ease, TAU, V, WHITE } from './common.js';
import { Particles, Ribbons, makeAtlas, T } from './particles.js';

const NOISE_U = () => ({ uTime: U.uTime, uNoise: U.uNoise, uGlowPass: U.uGlowPass });
const HEAD = 'uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv;\n#define TAU 6.2831853\n';
const VQ = 'varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const QUAD = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; })();

// ---- 셰이더 ----------------------------------------------------------------
const SH = {
  ring: { u: { uCol: WHITE, uA: 1, uR: 0.5, uW: 0.2, uNz: 0.1, uHot: 1, uFill: 0, uSeed: 0 }, f: HEAD + /* glsl */`
    uniform vec3 uCol; uniform float uA, uR, uW, uNz, uHot, uFill, uSeed;
    void main() {
      float r = length(vUv), a = atan(vUv.y, vUv.x + 1e-5) / TAU;
      float n = texture2D(uNoise, vec2(a * 3.0 + uSeed, r * 0.4 - uTime * 0.5)).r;
      float q = r + (n - 0.5) * uNz;
      float o = 1.0 - smoothstep(uR - 0.045, uR, q), i = smoothstep(uR - uW, uR - 0.02, q);
      float k = o * i, f = o * uFill * pow(clamp(q / max(uR, 0.01), 0.0, 1.0), 2.0) * (0.6 + 0.6 * n);
      gl_FragColor = vec4(mix(uCol, vec3(1.0), k * k * uHot * 0.75) * (k + f * 0.6) * uA * smoothstep(1.0, 0.93, r), k * uA * 0.35);
    }` },
  flare: { u: { uCol: WHITE, uA: 1, uKind: 0, uN: 11, uSeed: 0, uS: 1 }, f: HEAD + /* glsl */`
    uniform vec3 uCol; uniform float uA, uKind, uN, uSeed, uS;
    void main() {
      float r = length(vUv), a = atan(vUv.y, vUv.x + 1e-5) / TAU + 0.5;
      if (uKind < 0.5) {              // 0: 렌즈 섬광
        float ray = pow(texture2D(uNoise, vec2(a * 2.0 + uSeed, 0.31)).g, 3.0) * exp(-r * 3.4) * 2.4;
        float str = exp(-abs(vUv.y) * 26.0) * exp(-vUv.x * vUv.x * 3.6) + 0.5 * exp(-abs(vUv.x) * 34.0) * exp(-vUv.y * vUv.y * 9.0);
        float c = exp(-r * r * 26.0) * 1.5 + exp(-r * 5.0) * 0.7;
        vec3 o = uCol * (ray + str + c) * 0.62 + vec3(1.0) * (exp(-r * r * 90.0) * 0.8 + str * 0.35);
        gl_FragColor = vec4(o * uA * smoothstep(1.0, 0.7, r), 0.0);
      } else {                        // 1: 만화식 '쾅' 별
        float s = a * uN, id = floor(s), tri = 1.0 - abs(fract(s) - 0.5) * 2.0;
        float h = texture2D(uNoise, vec2(id * 0.173 + uSeed, uSeed * 1.7)).a;
        float R = uS * mix(0.34, 0.62 + 0.36 * h, pow(tri, 1.5));
        float o = smoothstep(0.02, -0.02, r - R), m = smoothstep(0.02, -0.02, r - R * 0.74), w = smoothstep(0.03, -0.03, r - R * 0.5);
        vec3 c = mix(uCol * 0.85, mix(uCol, vec3(1.0), 0.55), m); c = mix(c, vec3(1.0), w);
        gl_FragColor = vec4(c * o * uA, o * uA * 0.9);
      }
    }` },
  slash: { u: { uCol: WHITE, uA: 1, uHead: 1, uTail: 0, uThick: 1, uSolid: 0, uR: 1.3 }, f: HEAD + /* glsl */`
    uniform vec3 uCol; uniform float uA, uHead, uTail, uThick, uSolid, uR;
    void main() {
      vec2 p = vUv; vec2 c1 = vec2(0.0, 0.62 - uR);
      float d1 = uR - length(p - c1), d2 = length(p - vec2(0.0, c1.y - 0.26 * uThick)) - uR - 0.06;
      float m = min(d1, d2) - 0.13 * uThick * smoothstep(0.3, 1.0, abs(p.x)), s = p.x * 0.52 + 0.5;
      float n = texture2D(uNoise, vec2(s * 1.3 - uTime * 2.0, d1 * 2.0)).g;
      float sw = smoothstep(uHead, uHead - 0.05, s) * smoothstep(uTail - 0.02, uTail + 0.5, s);
      float body = smoothstep(0.0, 0.035, m + (n - 0.62) * 0.05), core = smoothstep(0.03, 0.10, m), glow = exp(-max(-m, 0.0) * 13.0) * 0.55;
      vec3 c = mix(uCol * (body * (0.75 + 0.4 * n) + glow * 0.8), vec3(1.0), core * 0.8);
      float e = smoothstep(1.0, 0.86, abs(p.x)) * smoothstep(1.0, 0.86, abs(p.y));
      gl_FragColor = vec4(c * sw * uA * e, body * sw * uA * e * max(uSolid, 0.55));
    }` },
  orb: { u: { uCol: WHITE, uCore: WHITE, uA: 1, uSolid: 0, uSeed: 0, uSpin: 1, uSpike: 0 }, f: HEAD + /* glsl */`
    uniform vec3 uCol, uCore; uniform float uA, uSolid, uSeed, uSpin, uSpike;
    void main() {
      float r = length(vUv), a = atan(vUv.y, vUv.x + 1e-5) / TAU, t = uTime * uSpin;
      float n = texture2D(uNoise, vUv * 0.32 + vec2(t * 0.22, -t * 0.17) + uSeed).r;
      float w = texture2D(uNoise, vec2(a * 2.0 + r * 0.8 - t * 0.6, r * 0.6 - t * 0.4 + uSeed)).g;
      float R = 0.5 + (w - 0.5) * (0.07 + 0.3 * uSpike);
      float b = 1.0 - smoothstep(R - 0.05, R + 0.02, r), f = pow(clamp(r / R, 0.0, 1.0), 3.0);
      float g = exp(-max(r - R * 0.86, 0.0) * 6.5) * smoothstep(1.0, 0.72, r);
      vec3 c = mix(uCore, uCol, smoothstep(0.05, 0.85, r / R + (n - 0.5) * 0.9));
      c = c * b * (0.6 + 0.65 * w) + uCol * (f * b * 0.7 + g * 0.5);
      gl_FragColor = vec4(c * uA, b * max(uSolid, 0.55) * uA);
    }` },
  // 폭발 덩어리: 하얗게 달아오른 속 → 제 색 → 짙은 색으로 식고, 구멍이 뚫리듯 타들어 가며 사라진다
  burst: { u: { uCol: WHITE, uLight: WHITE, uDark: WHITE, uA: 1, uP: 0, uSeed: 0 }, f: HEAD + /* glsl */`
    uniform vec3 uCol, uLight, uDark; uniform float uA, uP, uSeed, uGlowPass;
    void main() {
      float r = length(vUv), a = atan(vUv.y, vUv.x + 1e-5) / TAU, e = 1.0 - pow(max(1.0 - uP, 0.0), 3.0); vec2 q = vUv * (0.46 - 0.18 * e) + uSeed;
      float n1 = texture2D(uNoise, q).r, n2 = texture2D(uNoise, vec2(a * 2.0 + uSeed, r * 0.42 - e * 0.5)).g, n3 = texture2D(uNoise, q * 2.4 + uP * 0.08).r, n4 = texture2D(uNoise, q * 5.6 - uP * 0.12).r;
      float n = clamp((n1 * 0.4 + n2 * 0.2 + n3 * 0.25 + n4 * 0.15 - 0.29) / 0.42, 0.0, 1.0);
      float R = mix(0.26, 0.7, e) + (n - 0.5) * 0.36, body = smoothstep(0.0, 0.045, R - r);
      float th = smoothstep(0.32, 1.0, uP) * 1.12, ero = smoothstep(th - 0.1, th, n + 0.002), rim = ero * (1.0 - smoothstep(th, th + 0.2, n)) * step(0.02, th);
      float heat = 1.22 - uP * 1.7 - (r / max(R, 0.05)) * 0.62 + (n - 0.5) * 0.95;
      vec3 c = mix(uDark, uCol, smoothstep(-0.12, 0.16, heat)); c = mix(c, uLight, smoothstep(0.42, 0.6, heat)); c = mix(c, vec3(1.0), smoothstep(0.84, 1.0, heat));
      c *= 1.0 + (texture2D(uNoise, q + vec2(-0.018, 0.024)).r - n1) * 1.5 * step(heat, 0.84); c = mix(c, uLight, rim * 0.75);
      float al = body * ero * uA * smoothstep(1.0, 0.94, r); gl_FragColor = vec4(c * al * mix(1.0, clamp(heat * 0.9 + rim * 0.5, 0.06, 0.8), uGlowPass), al);
    }` },
  decal: { u: { uCol: WHITE, uCol2: WHITE, uA: 1, uMode: 0, uP: 1, uSeed: 0 }, f: HEAD + /* glsl */`
    uniform vec3 uCol, uCol2; uniform float uA, uMode, uP, uSeed;
    float ln(float d, float w) { return smoothstep(w, w * 0.25, abs(d)); }
    void main() {
      float r = length(vUv), a = atan(vUv.y, vUv.x + 1e-5); vec4 n = texture2D(uNoise, vUv * 0.27 + uSeed);
      vec3 c = vec3(0.0); float al = 0.0, e = smoothstep(1.0, 0.9, r);
      if (uMode < 0.5) {               // 0 그을음 + 달궈진 테두리
        float k = smoothstep(uP, uP * 0.35, r + (n.r - 0.5) * 0.5); al = k * 0.62;
        c = uCol * smoothstep(0.5, 0.95, k) * n.g * 0.5 + uCol * smoothstep(0.0, 0.3, k) * smoothstep(0.6, 0.3, k) * 0.7;
      } else if (uMode < 1.5) {        // 1 갈라진 땅(틈에서 빛)
        float rr = smoothstep(uP, uP * 0.2, r + (n.r - 0.5) * 0.3), cr = smoothstep(0.17, 0.02, texture2D(uNoise, vUv * 0.2 + uSeed).b) * rr;
        float rad = smoothstep(0.09, 0.0, abs(fract(a / TAU * 7.0 + (n.r - 0.5) * 0.9) - 0.5) * r) * rr;
        float k = max(cr, rad); c = mix(uCol, vec3(1.0), k * 0.5) * k; al = max(rr * 0.35, k * 0.9);
      } else if (uMode < 2.5) {        // 2 얼음판
        float k = smoothstep(uP, uP * 0.8, r + (n.g - 0.5) * 0.5); float cr = smoothstep(0.12, 0.0, n.b);
        c = mix(uCol, vec3(1.0), n.a * 0.5 + cr * 0.6) * k; al = k * 0.75;
      } else if (uMode < 3.5) {        // 3 마법진
        float t = uTime * 0.8, l = 0.0; l += ln(r - 0.94, 0.03) + ln(r - 0.86, 0.016) + ln(r - 0.5, 0.02) + ln(r - 0.2, 0.014);
        for (int i = 0; i < 2; i++) { float b = a + (i == 0 ? t : -t * 0.7) + float(i) * 0.52; float s = abs(mod(b, TAU / 3.0) - TAU / 6.0); l += ln(r * cos(s) - 0.43, 0.018) * step(r, 0.9); }
        float tk = step(0.5, fract((a + t) / TAU * 24.0)); l += tk * smoothstep(0.86, 0.875, r) * smoothstep(0.94, 0.925, r) * 0.7;
        float rv = smoothstep(uP + 0.02, uP - 0.02, fract(a / TAU + 0.75));
        c = mix(uCol, vec3(1.0), 0.35) * l * rv + uCol * 0.22 * smoothstep(0.96, 0.2, r) * rv;
      } else if (uMode < 4.5) {        // 4 웅덩이(독·진흙·물)
        float k = smoothstep(uP, uP * 0.93, r + (n.r - 0.5) * 0.42), rim = k * smoothstep(uP * 0.72, uP, r + (n.r - 0.5) * 0.42);
        float hl = smoothstep(0.66, 0.74, texture2D(uNoise, vUv * 0.4 + uTime * 0.04).g);
        c = (uCol * (0.6 + n.g * 0.4) + uCol2 * (rim * 0.7 + hl * 0.55)) * k; al = k * 0.92;
      } else if (uMode < 5.5) {        // 5 물결
        float w = sin((r * 5.0 - uP * 6.0) * TAU * 0.6) * 0.5 + 0.5; float k = pow(max(w, 0.0), 5.0) * smoothstep(uP * 1.1, uP * 0.7, r) * smoothstep(uP - 0.75, uP - 0.2, r);
        c = mix(uCol, vec3(1.0), 0.4) * k;
      } else { c = uCol * exp(-r * r * 4.0); }  // 6 빛 웅덩이
      gl_FragColor = vec4(c * uA * e, al * uA * e);
    }` },
};

const BEAM_V = /* glsl */`
  uniform vec3 uFrom, uTo; uniform float uWidth, uWave, uWaveF, uPhase, uTime, uFlat; varying vec2 vP;
  void main() {
    float x = position.x; vec3 ax = uTo - uFrom; vec3 d = normalize(ax), p = uFrom + ax * x;
    vec3 side = normalize(cross(d, cameraPosition - p)), up2 = cross(side, d);
    float e = smoothstep(0.0, 0.22, x) * smoothstep(1.0, 0.85, x), q = x * uWaveF + uPhase - uTime * 16.0;
    p += (side * sin(q) + up2 * cos(q)) * uWave * e;
    float w = uWidth * mix(mix(0.3, 1.0, smoothstep(0.0, 0.28, x)), 1.0, uFlat) * (1.0 + 0.3 * smoothstep(0.7, 1.0, x) * (1.0 - uFlat));
    p += side * position.y * w * 2.3; vP = vec2(x, position.y * 2.3);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const BEAM_F = /* glsl */`
  uniform vec3 uCol, uCore; uniform float uA, uHead, uTail, uFlow, uSolid, uRough, uSeed, uLen, uTime, uTip; uniform sampler2D uNoise; varying vec2 vP;
  void main() {
    float v = abs(vP.y), x = vP.x;
    float n1 = texture2D(uNoise, vec2(x * uLen * 0.16 - uTime * uFlow, vP.y * 0.13 + uSeed)).r;
    float n2 = texture2D(uNoise, vec2(x * uLen * 0.34 - uTime * uFlow * 1.8, vP.y * 0.22 + uSeed * 2.0)).g;
    float body = 1.0 - smoothstep(0.62 + (n1 - 0.5) * uRough, 1.0 + (n1 - 0.5) * uRough, v);
    float core = smoothstep(0.46, 0.04, v + (n2 - 0.5) * 0.5 * uRough), glow = (exp(-v * v * 1.7) - 0.02) * smoothstep(2.3, 1.7, v);
    float h = smoothstep(uHead, uHead - 0.07, x + (n1 - 0.5) * 0.08) * smoothstep(uTail - 0.12, uTail + 0.04, x); if (uTip > 0.0) { float tx = (x - 1.0 + uTip) / uTip; h *= smoothstep(1.0, 0.7, tx * (1.5 + 0.4 * v * v) + (n1 - 0.5) * 0.9); }
    vec3 c = uCol * (body * (0.45 + 0.75 * n2) + glow * 0.34); c = mix(c, uCore, core * 0.85);
    gl_FragColor = vec4(c * h * uA, body * max(uSolid, 0.6) * h * uA);
  }`;

// 바위·얼음기둥처럼 '덩어리'가 있는 것: 면마다 각진 음영 + 이펙트 조명 + 스스로 빛나는 정도
const MESH_V = 'varying vec3 vW, vC; varying float vH; void main(){ vC = instanceColor; vH = position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const MESH_F = GLSL_ENV + /* glsl */`
  uniform float uEmis, uGlass, uGlowPass; varying vec3 vW, vC; varying float vH;
  void main() {
    vec3 n = faceN(vW), v = normalize(cameraPosition - vW);
    float f = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 2.5);
    vec3 c = vC * (envLight(n) * mix(1.0, uDim, 0.12) * 1.12 + fxLight(vW, n));
    c += vC * uEmis * (0.35 + 0.65 * clamp(vH * 0.6, 0.0, 1.0)) + mix(vC, vec3(1.0), 0.6) * f * uGlass;
    float g = max(dot(reflect(-v, n), normalize(vec3(0.3, 0.8, 0.5))), 0.0); c += vec3(1.0) * pow(g, 24.0) * uGlass;
    gl_FragColor = vec4(mix(c, c * (uEmis + 0.4 * uGlass), uGlowPass), 1.0);
  }`;

class Pool { constructor(make) { this.make = make; this.free = []; this.made = 0; } get() { const m = this.free.pop() || (this.made++, this.make()); m.visible = true; return m; } put(m) { m.visible = false; this.free.push(m); } }

export class FX {
  // host: { camera, onShake(mag), onStop(sec), onFlash(color, amt, dur), onPulse }
  constructor(scene3, camera) {
    this.root = new THREE.Group(); scene3.add(this.root);
    this.cam = camera; this.tasks = []; this.lights = []; this.lines = []; this.base = 0;   // base: 지금부터 만드는 효과를 통째로 몇 초 뒤로 미룬다(moves.js의 shift)
    this.P = new Particles(2600, makeAtlas()); this.R = new Ribbons(1600);
    this.root.add(this.P.mesh, this.R.mesh);
    this.pools = {};
    for (const k of Object.keys(SH)) this.pools[k] = new Pool(() => this._quad(SH[k]));
    this.pools.beam = new Pool(() => this._beamMesh());
    this.solid = { rock: this._solid('rock', 44), crystal: this._solid('crystal', 40), spike: this._solid('spike', 28) };
  }
  get density() { return this.P.density; }
  set density(v) { this.P.density = v; }

  _quad(def) {
    const uniforms = NOISE_U(); for (const k in def.u) uniforms[k] = { value: def.u[k] && def.u[k].isVector3 ? def.u[k].clone() : def.u[k] };
    const m = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ ...FX_BLEND, depthTest: false, side: THREE.DoubleSide, uniforms, vertexShader: VQ, fragmentShader: def.f }));
    m.frustumCulled = false; m.renderOrder = 21; m.layers.enable(GLOW_LAYER); this.root.add(m); return m;
  }
  _beamMesh() {
    if (!this._beamGeo) { const n = 28, p = [], ix = []; for (let i = 0; i <= n; i++) p.push(i / n, -1, 0, i / n, 1, 0); for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } const g = this._beamGeo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); }
    const u = { ...NOISE_U(), uFrom: { value: V(0, 0, 0) }, uTo: { value: V(0, 1, 0) }, uCol: { value: V(1, 1, 1) }, uCore: { value: V(1, 1, 1) } };
    for (const [k, v] of Object.entries({ uWidth: 0.2, uWave: 0, uWaveF: 14, uPhase: 0, uA: 1, uHead: 1, uTail: 0, uFlow: 2, uSolid: 0, uRough: 0.6, uSeed: 0, uLen: 3, uFlat: 0, uTip: 0 })) u[k] = { value: v };
    const m = new THREE.Mesh(this._beamGeo, new THREE.ShaderMaterial({ ...FX_BLEND, depthTest: false, side: THREE.DoubleSide, uniforms: u, vertexShader: BEAM_V, fragmentShader: BEAM_F }));
    m.frustumCulled = false; m.renderOrder = 21; m.layers.enable(GLOW_LAYER); this.root.add(m); return m;
  }
  _solid(kind, max) {
    let geo;
    if (kind === 'rock') { geo = new THREE.IcosahedronGeometry(1, 1); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.22 * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 + y * 2.1); p.setXYZ(i, x * k, y * k * 0.86, z * k); } } else {
      const prof = kind === 'crystal' ? [[0.02, 0], [0.34, 0], [0.42, 0.35], [0.34, 1.32], [0, 1.95]] : [[0.02, 0], [0.56, 0], [0.47, 0.55], [0.3, 1.2], [0, 2]];
      geo = new THREE.LatheGeometry(prof.map((q) => new THREE.Vector2(q[0], q[1])), kind === 'crystal' ? 6 : 5);
      if (kind === 'spike') { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 2.6) * 0.1); p.setZ(i, p.getZ(i) * (0.82 + 0.2 * Math.cos(y * 3))); } }
    }
    const u = envUniforms(); u.uEmis = { value: kind === 'crystal' ? 0.34 : 0 }; u.uGlass = { value: kind === 'crystal' ? 0.85 : 0.05 }; u.uGlowPass = U.uGlowPass;
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: MESH_V, fragmentShader: MESH_F, side: THREE.DoubleSide }), max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.frustumCulled = false; if (kind === 'crystal') m.layers.enable(GLOW_LAYER); this.root.add(m);
    return { mesh: m, max, items: [] };
  }

  // ---- 시간표 --------------------------------------------------------------
  // dur초 동안 upd(0~1). 시작 전 delay초 대기. 반환값.dead=true 로 중단.
  tween(dur, upd, done, o = {}) { const k = { t: -(o.delay || 0) - this.base, dur, upd, done, e: o.ease || ease.lin, dead: false }; this.tasks.push(k); return k; }
  after(sec, fn) { return this.tween(0, null, fn, { delay: sec }); }
  update(dt, time) {
    const list = this.tasks; this.tasks = [];
    for (const k of list) {
      if (k.dead) { k.cleanup && k.cleanup(); continue; }
      k.t += dt; let keep = true;
      try {
        if (k.t >= 0) { const p = k.dur > 0 ? Math.min(k.t / k.dur, 1) : 1; k.upd && k.upd(k.e(p), dt, p); if (p >= 1) { keep = false; k.done && k.done(); } }
      } catch (err) { keep = false; console.error('이펙트 오류(무시):', err); }
      if (keep) this.tasks.push(k);
    }
    this.P.update(dt, time);
    // 리본(번개·궤적)
    this.R.begin(this.cam.position); const ls = this.lines; let w = 0;
    for (const l of ls) { l.t += dt; if (l.t < 0) { ls[w++] = l; continue; } if (l.draw(this.R, l.t, dt) !== false) ls[w++] = l; } ls.length = w; this.R.end();
    this._solids(dt); this._lights(dt);
  }
  clear() { for (const k of this.tasks) k.cleanup && k.cleanup(); this.tasks = []; this.lines.length = 0; this.P.clear(); for (const s of Object.values(this.solid)) s.items.length = 0; }

  emit(o) { const b = this.base; this.P.emit(b ? { ...o, delay: Array.isArray(o.delay) ? o.delay.map((v) => Math.max(0, v + b)) : Math.max(0, (o.delay || 0) + b) } : o); }

  // ---- 조명(주변 지형·포켓몬을 비춤) ------------------------------------------
  // pos: Vector3 또는 ()→Vector3. env(0~1)→세기, 기본은 빠르게 켜져 서서히 꺼짐
  light(pos, color, power = 1, radius = 5, dur = 0.5, o = {}) { const l = { pos, c: rgb(color), power, radius, dur, t: -(o.delay || 0) - this.base, env: o.env || ((p) => (p < 0.12 ? p / 0.12 : Math.pow(1 - (p - 0.12) / 0.88, 1.6))), v: 0 }; this.lights.push(l); return l; }
  _lights(dt) {
    let w = 0; for (const l of this.lights) { l.t += dt; if (l.t > l.dur || l.dead) continue; l.v = l.t < 0 ? 0 : l.power * l.env(l.t / l.dur); this.lights[w++] = l; } this.lights.length = w;
    this.lights.sort((a, b) => b.v - a.v);
    for (let i = 0; i < 3; i++) { const l = this.lights[i], p = U.uFxPos.value[i], c = U.uFxCol.value[i]; if (l && l.v > 0) { const q = typeof l.pos === 'function' ? l.pos() : l.pos; p.set(q.x, q.y, q.z, l.radius); c.copy(l.c).multiplyScalar(l.v); } else c.set(0, 0, 0); }
  }

  // ---- 부품들 --------------------------------------------------------------
  _use(kind, dur, set, upd, o = {}) {
    let m = null; const pool = this.pools[kind];
    const free = () => { if (m) { pool.put(m); m = null; } };
    const k = this.tween(dur, (p, dt, raw) => { if (!m) { m = pool.get(); m.rotation.set(0, 0, 0); set(m, m.material.uniforms); if (o.order != null) m.renderOrder = o.order; else m.renderOrder = kind === 'decal' ? 3 : 21; } upd(m, m.material.uniforms, p, dt, raw); }, () => { free(); o.done && o.done(); }, o);
    k.cleanup = free; return k;
  }
  _face(m, roll = 0) { m.quaternion.copy(this.cam.quaternion); if (roll) m.rotateZ(roll); }
  _at(o) { return typeof o.pos === 'function' ? o.pos() : o.pos; }

  // 충격파 고리. ground=true면 바닥에 눕힘
  ring(o) {
    const c = rgb(o.color), s1 = o.size || 2;
    return this._use('ring', o.dur || 0.45, (m, u) => { u.uCol.value.copy(c); u.uSeed.value = Math.random(); u.uNz.value = o.noise == null ? 0.1 : o.noise; u.uHot.value = o.hot == null ? 0.6 : o.hot; u.uFill.value = o.fill || 0; },
      (m, u, p) => { m.position.copy(this._at(o)); if (o.ground) m.rotation.set(-Math.PI / 2, 0, 0); else { this._face(m, o.roll || 0); if (o.tilt) m.rotateX(o.tilt); }
        const e = o.inward ? 1 - p : ease.outCubic(p); m.scale.set(s1, s1 * (o.squash || 1), 1); u.uR.value = lerp(o.r0 || 0.08, 0.97, e); u.uW.value = Math.max(0.03, (o.width || 0.3) * (o.inward ? 1 : 1 - p * 0.75)); u.uA.value = (o.alpha == null ? 1 : o.alpha) * (o.inward ? smoothIn(p) : Math.pow(1 - p, 1.9)); },
      { delay: o.delay, order: o.order || (o.ground ? 4 : null) });
  }
  // 섬광. kind: 'flare'(렌즈) | 'pow'(만화 별)
  flare(o) {
    const c = rgb(o.color), pow = o.kind === 'pow', roll = o.roll == null ? rand(0, TAU) * (pow ? 1 : 0) : o.roll;
    return this._use('flare', o.dur || 0.3, (m, u) => { u.uCol.value.copy(c); u.uKind.value = pow ? 1 : 0; u.uN.value = o.n || 11; u.uSeed.value = Math.random(); },
      (m, u, p) => { m.position.copy(this._at(o)); this._face(m, roll); const s = o.size || 2; if (pow) { const e = p < 0.35 ? ease.outBack(p / 0.35) : 1 - ease.inCubic((p - 0.35) / 0.65) * 0.55; m.scale.setScalar(s); u.uS.value = Math.max(0.01, e); u.uA.value = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4; } else { m.scale.setScalar(s * (0.6 + 0.4 * ease.outQuad(p))); u.uA.value = (o.alpha == null ? 1 : o.alpha) * (p < 0.15 ? p / 0.15 : Math.pow(1 - (p - 0.15) / 0.85, 1.5)); } },
      { delay: o.delay, order: o.order || (pow ? 23 : 21) });
  }
  // 폭발 덩어리. dark/light = 식은 색/달궈진 색
  burst(o) {
    const c = rgb(o.color), l = rgb(o.light == null ? 0xffffff : o.light), d = rgb(o.dark == null ? 0x222222 : o.dark), roll = rand(0, TAU);
    return this._use('burst', o.dur || 0.6, (m, u) => { u.uCol.value.copy(c); u.uLight.value.copy(l); u.uDark.value.copy(d); u.uSeed.value = Math.random(); },
      (m, u, p) => { const a = this._at(o); m.position.set(a.x, a.y + (o.rise || 0) * p, a.z); this._face(m, roll); m.scale.setScalar(o.size || 1.6); u.uP.value = p; u.uA.value = o.alpha == null ? 1 : o.alpha; },
      { delay: o.delay, order: o.order || 18 });
  }
  // 초승달 참격. angle(라디안)=기울기, flip=반대 방향
  slash(o) {
    const c = rgb(o.color);
    return this._use('slash', o.dur || 0.3, (m, u) => { u.uCol.value.copy(c); u.uThick.value = o.thick || 1; u.uSolid.value = o.solid || 0; u.uR.value = o.bend || 1.3; },
      (m, u, p) => { const a = this._at(o); m.position.copy(a); if (o.move) m.position.addScaledVector(o.move, ease.outQuad(p)); this._face(m, o.angle || 0); const s = (o.size || 2) * (1 + p * 0.18); m.scale.set(s * (o.flip ? -1 : 1), s * (o.squash || 1), 1); u.uHead.value = lerp(-0.05, 1.12, ease.outCubic(Math.min(1, p * 2.1))); u.uTail.value = lerp(-0.5, 1.1, ease.inQuad(p)); u.uA.value = 1; },
      { delay: o.delay });
  }
  // 광선. from→to. grow(뻗는 시간), hold(유지), fade(사라짐)
  beam(o) {
    const c = rgb(o.color), k = rgb(o.core == null ? 0xffffff : o.core), g = o.grow == null ? 0.12 : o.grow, h = o.hold == null ? 0.25 : o.hold, f = o.fade == null ? 0.18 : o.fade, D = g + h + f;
    return this._use('beam', D, (m, u) => { u.uCol.value.copy(c); u.uCore.value.copy(k); u.uSeed.value = Math.random(); u.uFlow.value = o.flow == null ? 2.4 : o.flow; u.uSolid.value = o.solid || 0; u.uRough.value = o.rough == null ? 0.6 : o.rough; u.uWave.value = o.wave || 0; u.uWaveF.value = o.waveF || 14; u.uPhase.value = o.phase || 0; u.uFlat.value = o.flat ? 1 : 0; u.uTip.value = o.tip || 0; },
      (m, u, p) => { const t = p * D; u.uFrom.value.copy(typeof o.from === 'function' ? o.from() : o.from); u.uTo.value.copy(typeof o.to === 'function' ? o.to() : o.to); u.uLen.value = u.uFrom.value.distanceTo(u.uTo.value); const q = t > g + h ? (t - g - h) / f : 0; u.uHead.value = lerp(0, 1.12, clamp01(t / Math.max(0.001, g))); u.uTail.value = o.chase ? lerp(-0.1, 1.15, q) : -0.2; u.uWidth.value = (o.width || 0.22) * (0.92 + 0.08 * Math.sin(t * 60)) * (o.chase ? 1 : 1 - q * 0.85) * Math.min(1, 0.4 + t / g); u.uA.value = (o.alpha == null ? 1 : o.alpha) * (o.chase ? 1 : 1 - q * q); },
      { delay: o.delay });
  }
  // 바닥 문양. mode: 'scorch'|'crack'|'ice'|'rune'|'puddle'|'ripple'|'pool'
  decal(o) {
    const c = rgb(o.color), c2 = rgb(o.color2 == null ? 0xffffff : o.color2), mode = { scorch: 0, crack: 1, ice: 2, rune: 3, puddle: 4, ripple: 5, pool: 6 }[o.mode] || 0, d = o.dur || 1.2, inT = o.in == null ? 0.18 : o.in, outT = o.out == null ? 0.45 : o.out;
    return this._use('decal', d, (m, u) => { u.uCol.value.copy(c); u.uCol2.value.copy(c2); u.uMode.value = mode; u.uSeed.value = Math.random(); },
      (m, u, p) => { const a = this._at(o); m.position.set(a.x, o.y == null ? a.y : o.y, a.z); m.rotation.set(-Math.PI / 2, 0, o.spin ? p * o.spin : 0); m.scale.setScalar(o.size || 1.5); const t = p * d; u.uP.value = mode === 5 ? p * 1.1 : Math.max(0.002, ease.outCubic(clamp01(t / inT))); u.uA.value = (o.alpha == null ? 1 : o.alpha) * clamp01((d - t) / outT) * (mode === 6 ? Math.min(1, t / inT) : 1); },
      { delay: o.delay, order: 3 });
  }
  // 에너지구. 위치·크기를 upd(핸들, p)로 직접 움직인다
  orb(o) {
    const c = rgb(o.color), k = rgb(o.core == null ? 0xffffff : o.core), at = V(0, 0, 0), h = { pos: at, size: o.size || 0.5, alpha: 1 };
    return this._use('orb', o.dur || 0.5, (m, u) => { u.uCol.value.copy(c); u.uCore.value.copy(k); u.uSolid.value = o.solid || 0; u.uSeed.value = Math.random(); u.uSpin.value = o.spin || 1; u.uSpike.value = o.spike || 0; },
      (m, u, p, dt, raw) => { o.upd(h, p, dt, raw); m.position.copy(at); this._face(m); m.scale.setScalar(h.size * 2); u.uA.value = h.alpha; },
      { delay: o.delay, done: o.done, ease: o.ease });
  }

  // 번개. a→b (Vector3 또는 함수). 모양은 몇 번만 바뀌고 밝기는 유지(깜빡임 최소화)
  bolt(a, b, o = {}) {
    const color = o.color == null ? 0xffe14d : o.color, w = o.width || 0.09, life = o.life || 0.32, amp = o.amp == null ? 0.42 : o.amp, step = o.restrike || 0.09; let shape = null, next = 0;
    const build = () => { const A = typeof a === 'function' ? a() : a, B = typeof b === 'function' ? b() : b; shape = [{ pts: zigzag(A, B, amp, o.seg || 12), w: 1 }]; const m = shape[0].pts, L = A.distanceTo(B); for (let i = 0; i < (o.branches == null ? 2 : o.branches); i++) { const k = 2 + Math.floor(Math.random() * (m.length - 4)), s = m[k], e = s.clone().lerp(B, rand(0.2, 0.5)); e.x += rand(-1, 1) * L * 0.2; e.y += rand(-1, 0.6) * L * 0.18; shape.push({ pts: zigzag(s, e, amp * 0.6, 6), w: 0.45 }); } };
    this.lines.push({ t: -(o.delay || 0) - this.base, draw: (R, t) => { if (t > life) return false; if (t >= next) { build(); next = t + step; } const q = t / life, al = (o.alpha == null ? 1 : o.alpha) * (q < 0.6 ? 1 : 1 - (q - 0.6) / 0.4); for (const s of shape) R.strip(s.pts, (x) => w * s.w * 3 * (s.w < 1 ? 1 - x * 0.8 : 1), color, al, 1); } });
  }
  // 움직이는 점을 따라가는 궤적. pos()가 null이면 더 이상 늘지 않고 사라짐
  trail(pos, o = {}) {
    const pts = [], life = o.life || 0.25, w = o.width || 0.12; let alive = true, last = 0;
    this.lines.push({ t: -this.base, draw: (R, t, dt) => { const p = alive ? pos() : null; if (p) { if (!pts.length || pts[pts.length - 1].p.distanceToSquared(p) > 0.0009) pts.push({ p: p.clone(), a: 0 }); } else alive = false; for (const q of pts) q.a += dt; while (pts.length && pts[0].a > life) pts.shift(); if (!pts.length) { last += dt; return alive || last < 0.05; } R.strip(pts.map((q) => q.p), (x) => w * 3 * (0.1 + 0.9 * x), o.color || 0xffffff, (x) => (o.alpha == null ? 1 : o.alpha) * x * x, o.hot == null ? 0.8 : o.hot); } });
  }
  // 임의의 선(덩굴·실·창). fn(t)→{pts,width,alpha,color,hot} 또는 null
  line(dur, fn, delay = 0) { this.lines.push({ t: -delay - this.base, draw: (R, t) => { if (t > dur) return false; const s = fn(t / dur); if (s) R.strip(s.pts, s.width, s.color, s.alpha == null ? 1 : s.alpha, s.hot == null ? 1 : s.hot); } }); }

  // 바위/얼음/돌기둥. item: {pos, scale, rot, color, life, upd(item,p,dt)} 또는 물리(vel, grav, spin, floor)
  chunk(kind, o) { const s = this.solid[kind]; if (s.items.length >= s.max) s.items.shift(); const it = { pos: o.pos.clone(), sc: typeof o.scale === 'number' ? V(o.scale, o.scale, o.scale) : (o.scale || V(1, 1, 1)).clone(), rot: o.rot ? o.rot.clone() : new THREE.Euler(0, 0, 0), color: rgb(o.color == null ? 0x9a8468 : o.color), life: o.life || 1, t: -(o.delay || 0) - this.base, vel: o.vel ? o.vel.clone() : null, grav: o.grav || 0, spin: o.spin || 0, floor: o.floor, upd: o.upd, k: 1 }; s.items.push(it); return it; }
  _solids(dt) {
    for (const s of Object.values(this.solid)) {
      let w = 0, n = 0;
      for (const it of s.items) {
        it.t += dt; if (it.t > it.life) continue; s.items[w++] = it; if (it.t < 0) continue;
        const p = it.t / it.life; it.k = 1;
        if (it.vel) { it.vel.y -= it.grav * dt; it.pos.addScaledVector(it.vel, dt); it.rot.x += it.spin * dt; it.rot.z += it.spin * 0.7 * dt; if (it.floor != null && it.pos.y < it.floor && it.vel.y < 0) { it.pos.y = it.floor; it.vel.y *= -0.3; it.vel.x *= 0.5; it.vel.z *= 0.5; it.spin *= 0.4; } it.k = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1; }
        if (it.upd) it.upd(it, p, dt);
        _dm.position.copy(it.pos); _dm.rotation.copy(it.rot); _dm.scale.copy(it.sc).multiplyScalar(Math.max(0.0001, it.k)); _dm.updateMatrix();
        s.mesh.setMatrixAt(n, _dm.matrix); s.mesh.instanceColor.setXYZ(n, it.color.x, it.color.y, it.color.z); n++;
      }
      s.items.length = w; s.mesh.count = n; s.mesh.visible = n > 0;
      if (n) { s.mesh.instanceMatrix.needsUpdate = true; s.mesh.instanceColor.needsUpdate = true; }
    }
  }
  // 땅에서 솟는 얼음/바위 기둥(솟음 → 유지 → 부서지며 사라짐)
  erupt(kind, o) {
    const up = o.up || 0.16, sc = o.scale || V(0.4, 0.9, 0.4), tilt = o.tilt || new THREE.Euler(rand(-0.25, 0.25), rand(0, TAU), rand(-0.25, 0.25));
    return this.chunk(kind, { pos: o.pos, rot: tilt, scale: sc, color: o.color, life: o.life || 0.9, delay: o.delay, upd: (it, p) => { const t = p * it.life; const g = t < up ? ease.outBack(t / up) : 1; it.sc.set(sc.x * (0.6 + 0.4 * g), Math.max(0.001, sc.y * g), sc.z * (0.6 + 0.4 * g)); it.k = p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1; } });
  }

  // 한자·글자 불꽃. 글자 모양이 타오르며 날아간다
  glyph(o) {
    if (!this._gm) {
      this._gc = document.createElement('canvas'); this._gc.width = this._gc.height = 256; this._gt = new THREE.CanvasTexture(this._gc);
      this._gm = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ ...FX_BLEND, depthTest: false, side: THREE.DoubleSide, uniforms: { ...NOISE_U(), uMap: { value: this._gt }, uCol: { value: V(1, 0.4, 0.1) }, uHot: { value: V(1, 0.9, 0.4) }, uA: { value: 1 }, uDis: { value: 0 }, uFire: { value: 1 } }, vertexShader: VQ, fragmentShader: HEAD + /* glsl */`
        uniform sampler2D uMap; uniform vec3 uCol, uHot; uniform float uA, uDis, uFire;
        void main() {
          vec2 uv = vUv * 0.62 + 0.5; float n = texture2D(uNoise, vec2(vUv.x * 0.35, vUv.y * 0.3 - uTime * 0.9)).r, n2 = texture2D(uNoise, vec2(vUv.x * 0.7 + 0.3, vUv.y * 0.6 - uTime * 1.5)).g;
          float up = 0.0; for (int i = 0; i < 6; i++) up = max(up, texture2D(uMap, uv + vec2((n - 0.5) * 0.05, -float(i) * 0.028 * n2 * 1.6) * uFire).r * (1.0 - float(i) * 0.13));
          float m = texture2D(uMap, uv + (vec2(n, n2) - 0.5) * 0.02 * uFire).r, k = smoothstep(uDis, uDis + 0.25, n + 0.12);
          vec3 c = uCol * up * 1.1 * mix(0.35, 1.0, uFire) + uHot * smoothstep(0.35, 0.9, m) * 0.8 + vec3(1.0) * smoothstep(0.75, 1.0, m) * 0.7;
          gl_FragColor = vec4(c * k * uA * 0.85, m * 0.75 * k * uA);
        }` }));
      this._gm.frustumCulled = false; this._gm.renderOrder = 22; this._gm.layers.enable(GLOW_LAYER); this.root.add(this._gm);
    }
    if (this._gl !== o.text) { const g = this._gc.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = '900 168px "Apple SD Gothic Neo","Noto Sans CJK KR","Noto Sans KR",sans-serif'; g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = o.thin ? 1 : 12; g.strokeText(o.text, 128, 134); g.fillText(o.text, 128, 134); this._gt.needsUpdate = true; this._gl = o.text; }
    const m = this._gm, u = m.material.uniforms; u.uCol.value.copy(rgb(o.color)); u.uHot.value.copy(rgb(o.hot == null ? 0xffe27a : o.hot)); u.uFire.value = o.thin ? 0 : 1; m.visible = false; const h = { pos: V(0, 0, 0), size: 1, alpha: 1, dis: 0, roll: 0 };
    const k = this.tween(o.dur || 0.6, (p, dt) => { m.visible = true; o.upd(h, p, dt); m.position.copy(h.pos); this._face(m, h.roll); m.scale.setScalar(h.size); u.uA.value = h.alpha; u.uDis.value = h.dis; }, () => { m.visible = false; }, { delay: o.delay }); k.cleanup = () => { m.visible = false; }; return k;
  }
}
const _dm = new THREE.Object3D();
function smoothIn(p) { return p < 0.7 ? p / 0.7 : 1 - (p - 0.7) / 0.3; }
// 들쭉날쭉한 번개 경로(중점 변위)
export function zigzag(a, b, amp, seg) {
  const pts = []; const d = b.clone().sub(a), L = d.length(), n = d.clone().normalize(), s = V(-n.y, n.x, 0); if (s.lengthSq() < 0.01) s.set(1, 0, 0); s.normalize(); const f = n.clone().cross(s); let off = 0;
  for (let i = 0; i <= seg; i++) { const t = i / seg, p = a.clone().addScaledVector(d, t); if (i && i < seg) { const e = Math.sin(t * Math.PI) * 0.5 + 0.5; off = -Math.sign(off || (Math.random() - 0.5)) * rand(0.25, 1) * amp * e * Math.min(1, L * 0.35); p.addScaledVector(s, off).addScaledVector(f, rand(-0.4, 0.4) * amp * e); } pts.push(p); }
  return pts;
}
export { T };
