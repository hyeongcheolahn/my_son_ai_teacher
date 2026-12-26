// 화면 후처리: 빛번짐(블룸) + 섬광 + 비네트 + 집중선.
// 본 화면은 캔버스에 바로 그리고, 빛나는 것(GLOW_LAYER)만 작은 버퍼에 따로 그려 번지게 한 뒤 더한다.
// 이 단계가 기기에서 실패해도 본 화면은 그대로 나온다.
import * as THREE from 'three';
import { U, GLOW_LAYER } from './common.js';

const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DOWN = /* glsl */`
  uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
    c += texture2D(tSrc, vUv - uPx).rgb + texture2D(tSrc, vUv + uPx).rgb;
    c += texture2D(tSrc, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tSrc, vUv - vec2(uPx.x, -uPx.y)).rgb;
    gl_FragColor = vec4(clamp(c / 8.0, 0.0, 64.0), 1.0);                        // 잘못된 값이 섞여도 번지지 않게
  }`;
const UP = /* glsl */`
  uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv + vec2(-uPx.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv + vec2(uPx.x * 2.0, 0.0)).rgb;
    c += texture2D(tSrc, vUv + vec2(0.0, uPx.y * 2.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, -uPx.y * 2.0)).rgb;
    c += (texture2D(tSrc, vUv + uPx).rgb + texture2D(tSrc, vUv - uPx).rgb + texture2D(tSrc, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tSrc, vUv + vec2(-uPx.x, uPx.y)).rgb) * 2.0;
    gl_FragColor = vec4(c / 12.0 * uK, 1.0);
  }`;
const FINAL = /* glsl */`
  uniform sampler2D tSrc, uNoise; uniform float uStrength, uVig, uSpeed, uAspect, uTime, uInk, uInkSeed; uniform vec4 uFlash; uniform vec3 uInkCol; uniform vec2 uCenter, uInkAt; varying vec2 vUv;
  void main() {
    vec3 g = clamp(texture2D(tSrc, vUv).rgb, 0.0, 64.0) * uStrength; float mx = max(max(g.r, g.g), max(g.b, 1e-4)); g *= (1.0 - exp(-mx * 1.1)) / mx * 0.8 * mix(0.55, 1.0, (mx - min(g.r, min(g.g, g.b))) / mx);   // 밝아져도 색조 유지
    vec2 d = (vUv - uCenter) * vec2(uAspect, 1.0); float r = length(d) / max(uAspect, 0.75), a = atan(d.y, d.x + 1e-5) / 6.2831853;
    float seed = floor(uTime * 12.0) * 0.377;
    float ln = smoothstep(0.60, 0.80, texture2D(uNoise, vec2(a * 5.0, seed)).g) * smoothstep(0.30, 0.95, r) * uSpeed;
    float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;   // 띠 현상 방지용 미세 노이즈
    vec4 o = vec4(g + uFlash.rgb * uFlash.a + vec3(0.75) * ln + dn / 255.0, clamp(uVig * smoothstep(0.35, 1.15, r) + uFlash.a * 0.25, 0.0, 1.0));
    if (uInk > 0.001) {                                                             // 결정타: 맞은 자리에서 별 모양으로 찢어진 만화 컷
      vec2 e = (vUv - uInkAt) * vec2(uAspect, 1.0) / max(uAspect, 0.75); float q = length(e), b = atan(e.y, e.x + 1e-5) / 6.2831853;
      float j = texture2D(uNoise, vec2(b * 9.0 + uInkSeed, 0.37)).g, h = texture2D(uNoise, vec2(b * 23.0 + uInkSeed, 0.71)).r;
      float R = 0.30 + 0.62 * smoothstep(0.42, 0.74, j) + 0.16 * (h - 0.5) + (1.0 - uInk) * 1.5, k = smoothstep(R, R + 0.012, q), st = smoothstep(0.56, 0.70, h) * smoothstep(R, R + 0.5, q);
      vec4 ink = vec4(uInkCol * (0.10 + 0.55 * st) + mix(uInkCol, vec3(1.0), 0.45) * smoothstep(0.035, 0.0, q - R) , 1.0); o = mix(o, ink, k * min(1.0, uInk * 3.0));
    }
    gl_FragColor = o;
  }`;

export class Post {
  constructor(renderer) {
    this.r = renderer; this.scale = 0.34; this.strength = 0.95; this.ok = true; this.on = true; this.lv = [];
    this.flash = new THREE.Vector4(0, 0, 0, 0); this.vig = 0; this.speed = 0; this.center = new THREE.Vector2(0.5, 0.55); this.ink = 0; this.inkCol = new THREE.Vector3(1, 1, 1); this.inkAt = new THREE.Vector2(0.5, 0.5); this.inkSeed = 0;
    this.cam = new THREE.Camera(); this.tri = new THREE.Mesh(new THREE.BufferGeometry(), null); this.tri.frustumCulled = false;
    this.tri.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.scene = new THREE.Scene(); this.scene.add(this.tri);
    const base = { vertexShader: VS, depthTest: false, depthWrite: false };
    this.down = new THREE.ShaderMaterial({ ...base, fragmentShader: DOWN, uniforms: { tSrc: { value: null }, uPx: { value: new THREE.Vector2() } } });
    this.up = new THREE.ShaderMaterial({ ...base, fragmentShader: UP, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, uniforms: { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } } });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.fin = new THREE.ShaderMaterial({ ...base, fragmentShader: FINAL, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { tSrc: { value: this.black }, uNoise: U.uNoise, uTime: U.uTime, uStrength: { value: 1 }, uVig: { value: 0 }, uSpeed: { value: 0 }, uAspect: { value: 1 }, uFlash: { value: this.flash }, uCenter: { value: this.center }, uInk: { value: 0 }, uInkSeed: { value: 0 }, uInkCol: { value: this.inkCol }, uInkAt: { value: this.inkAt } } });
  }

  resize(w, h) { // 실제 픽셀 크기
    this.w = w; this.h = h; this.fin.uniforms.uAspect.value = w / h; this._free();
    if (!this.on || !this.ok || this.r.getContext().isContextLost()) return;
    const make = (type) => { const a = []; let x = Math.max(16, Math.round(w * this.scale)), y = Math.max(16, Math.round(h * this.scale)); for (let i = 0; i < 5; i++) { a.push(new THREE.WebGLRenderTarget(x, y, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false })); x = Math.max(4, x >> 1); y = Math.max(4, y >> 1); } return a; };
    const usable = (t) => { this.r.setRenderTarget(t); const gl = this.r.getContext(), s = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; this.r.setRenderTarget(null); return s; };
    this.lv = make(THREE.HalfFloatType);                     // 넓고 은은한 번짐은 16비트라야 띠가 안 생긴다
    if (!usable(this.lv[0])) { this._free(); this.lv = make(THREE.UnsignedByteType); if (!usable(this.lv[0])) { this._free(); this.ok = false; } }
  }
  _free() { for (const t of this.lv) t.dispose(); this.lv = []; }
  _pass(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, camera) {
    const r = this.r; r.autoClear = true; r.setRenderTarget(null); r.render(scene, camera);
    const f = this.fin.uniforms; f.tSrc.value = this.black;
    if (this.on && this.ok && this.lv.length) {
      const L = this.lv, mask = camera.layers.mask;
      camera.layers.set(GLOW_LAYER); U.uGlowPass.value = 1; r.setRenderTarget(L[0]); r.setClearColor(0x000000, 0);
      r.render(scene, camera); camera.layers.mask = mask; U.uGlowPass.value = 0;
      for (let i = 1; i < L.length; i++) { this.down.uniforms.tSrc.value = L[i - 1].texture; this.down.uniforms.uPx.value.set(0.5 / L[i].width, 0.5 / L[i].height); this._pass(this.down, L[i]); }
      r.autoClear = false;
      for (let i = L.length - 1; i > 0; i--) { this.up.uniforms.tSrc.value = L[i].texture; this.up.uniforms.uPx.value.set(0.5 / L[i].width, 0.5 / L[i].height); this.up.uniforms.uK.value = i === L.length - 1 ? 0.85 : 0.95; this._pass(this.up, L[i - 1]); }
      f.tSrc.value = L[0].texture;
    }
    f.uStrength.value = this.strength * 0.34; f.uVig.value = this.vig; f.uSpeed.value = this.speed; f.uInk.value = this.ink; f.uInkSeed.value = this.inkSeed;
    r.autoClear = false; this._pass(this.fin, null); r.autoClear = true;
  }
}

// ---- 자동 품질 --------------------------------------------------------------
// 화면이 버벅이면 해상도·입자 수·번짐을 한 단계씩 낮춘다.
// 아이폰 '저전력 모드'는 화면이 30fps(33ms)로 고정돼 낮춰도 빨라지지 않는다.
// 그래서 끝까지 낮춰도 33ms면 원래 품질로 되돌려 다시 재 보고, 그대로 33ms면 원래 품질로 확정한다.
export const LEVELS = [
  { dpr: 2, glow: 0.34, density: 1 },
  { dpr: 1.6, glow: 0.3, density: 0.8 },
  { dpr: 1.3, glow: 0.25, density: 0.6 },
  { dpr: 1, glow: 0, density: 0.45 },
];
export class AutoQuality {
  constructor(apply) { this.apply = apply; this.level = 0; this.locked = false; this.probing = false; this.sum = 0; this.n = 0; this.skip = 90; }
  set(level, locked) { this.level = level; this.locked = !!locked; this.probing = false; this.sum = this.n = 0; this.skip = 30; this.apply(level); }
  frame(ms) {                                                // 60fps로 그리는 구간의 프레임 간격(ms)만 받는다
    if (this.locked || ms > 250) return;
    if (this.skip > 0) { this.skip--; return; }
    this.sum += ms; if (++this.n < 75) return;
    const avg = this.sum / this.n, last = LEVELS.length - 1; this.sum = this.n = 0;
    if (this.probing) { this.set(avg < 37 ? 0 : last, true); return; }
    if (avg <= 23) return;
    if (this.level < last) this.set(this.level + 1);
    else if (Math.abs(avg - 33.3) < 2.5) { this.set(0); this.probing = true; }
    else this.locked = true;
  }
}
