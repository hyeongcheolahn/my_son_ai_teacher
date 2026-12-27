// 카메라가 빠르게 움직이면 배경이 그 방향으로 휙 번진다(포켓몬과 이펙트는 또렷하게 남는다).
// 무대를 다 그리고 포켓몬을 그리기 바로 전에 화면을 한 장 베껴, 점마다 지난 화면에서 있던 자리 쪽으로 늘여 그린다.
import * as THREE from 'three';
import { V, clamp01 } from './common.js';

const FAR = 26, SHUT = 0.036;                              // 먼 배경까지의 거리, 셔터가 열려 있는 시간(초). 길수록 많이 번진다
const _q = new THREE.Vector4(), _d = V(0, 0, 0), _inv = new THREE.Matrix4(), _now = new THREE.Matrix4(), O = new THREE.Vector2(0, 0);
const SPY = [[-0.8, -0.8], [0.8, -0.8], [0, -0.35], [-0.8, 0.7], [0.8, 0.7]];      // 얼마나 움직였는지 재는 점들

export class Smear {
  constructor(scene3) {
    this.on = true; this.ok = null; this.k = 0; this.warm = 0;      // ok: 화면 베끼기가 되는 기기인지(아직 모르면 null) / warm: 셰이더를 미리 만들어 두려고 처음 몇 번은 그냥 그린다
    this.prev = new THREE.Matrix4(); this.has = false; this.tex = null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.u = { tSrc: { value: null }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uEye: { value: V(0, 0, 0) }, uK: { value: 0 }, uN: { value: 11 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tSrc; uniform mat4 uInv, uPrev; uniform vec3 uEye; uniform float uK, uN; varying vec2 vUv;
        void main() {
          vec4 q = uInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(q.xyz / q.w - uEye); float t = d.y < -0.001 ? min(-uEye.y / d.y, ${FAR.toFixed(1)}) : ${FAR.toFixed(1)};
          vec4 p = uPrev * vec4(uEye + d * t, 1.0); vec2 v = p.w > 0.05 ? (vUv - (p.xy / p.w * 0.5 + 0.5)) * uK : vec2(0.0); float L = length(v); v *= min(1.0, 0.17 / max(L, 1e-5));
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 c = vec3(0.0); float w = 0.0;
          for (float i = 0.0; i < 16.0; i++) { if (i >= uN) break; vec2 s = vUv - v * ((i + n) / uN - 0.5); c += texture2D(tSrc, clamp(s, 0.001, 0.999)).rgb; w += 1.0; }
          gl_FragColor = vec4(c / w, 1.0);
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false; scene3.add(this.mesh);
    this.mesh.onBeforeRender = (r) => { if (this.tex && !r.getRenderTarget()) this._copy(r); };
  }
  _copy(r) { r.state.activeTexture(r.getContext().TEXTURE0); r.copyFramebufferToTexture(O, this.tex); }      // 0번 칸을 켜 두지 않으면 다른 그림 위에 베낄 수 있다
  // 화면 베끼기가 이 기기에서 정말 되는지 처음에 한 번 확인한다(장면을 다 그린 바로 뒤에 부른다). 베낀 것이 화면과 다르면 번짐 없이 간다 → 배경이 까맣게 깜빡이는 일이 없게
  check(r) {
    if (this.ok != null || !this.tex) return; const gl = r.getContext(), { width: w, height: h } = this.tex.image, px = new Uint8Array(4);
    const read = () => SPY.concat([[0, 0.3]]).flatMap(([x, y]) => { gl.readPixels(Math.floor((x * 0.5 + 0.5) * w), Math.floor((y * 0.5 + 0.5) * h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [px[0], px[1], px[2]]; });
    r.setRenderTarget(null); const a = read(); if (Math.max(...a) < 24) return;      // 아직 깜깜하면 다음 장면에서
    this._copy(r); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.properties.get(this.tex).__webglTexture, 0);
    const b = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE ? read() : null; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
    this.ok = !!b && a.every((v, i) => Math.abs(v - b[i]) < 12); if (!this.ok) { console.log('배경 번짐은 이 기기에서 쓰지 않습니다'); this.resize(0, 0); }
  }
  resize(w, h) { if (this.tex) this.tex.dispose(); this.tex = w && h && this.ok !== false ? new THREE.FramebufferTexture(w, h) : null; if (this.tex) { this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; } this.u.tSrc.value = this.tex; }
  // 카메라가 정해진 다음 한 번. cut: 방금 장면이 바뀌었다(번지지 않게)
  frame(cam, dt, cut, amount) {
    _now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); let big = 0; const k = this.on && this.has && !cut && amount > 0 && dt > 1e-4 ? (amount * SHUT) / dt : 0;
    if (k) {
      _inv.copy(_now).invert(); const e = cam.position;
      for (const [x, y] of SPY) { _q.set(x, y, 1, 1).applyMatrix4(_inv); _d.set(_q.x / _q.w - e.x, _q.y / _q.w - e.y, _q.z / _q.w - e.z).normalize(); const t = _d.y < -0.001 ? Math.min(-e.y / _d.y, FAR) : FAR; _q.set(e.x + _d.x * t, e.y + _d.y * t, e.z + _d.z * t, 1).applyMatrix4(this.prev); if (_q.w > 0.05) big = Math.max(big, Math.hypot(x - _q.x / _q.w, y - _q.y / _q.w) * 0.5 * k); }
    }
    this.k = big; const move = big > 0.012 && !!this.tex; this.mesh.visible = move || (this.warm > 0 && !!this.tex && !!this.warm--);
    if (!move) this.u.uK.value = 0; else { this.u.uInv.value.copy(_inv); this.u.uPrev.value.copy(this.prev); this.u.uEye.value.copy(cam.position); this.u.uK.value = k * clamp01((big - 0.012) / 0.02); }
    this.prev.copy(_now); this.has = true;
  }
}
