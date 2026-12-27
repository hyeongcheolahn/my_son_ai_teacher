// 포켓몬 표현. 공식 그림을 무대에 세우되, 셰이더로 조명·숨쉬기·피격·디졸브·오라를 입힌다.
// 위치/자세는 home(제자리) + m(움직임 값)으로 매 프레임 다시 계산하므로, 연출이 겹쳐도 자리가 어긋나지 않는다.
// 공격하는 동안에는 home이 들판의 다른 자리로 옮겨 갔다가(travel) 끝나면 pad(진짜 제자리)로 돌아온다.
import * as THREE from 'three';
import { U, FX_BLEND, GLOW_LAYER, rgb, clamp01, ease, TAU, V } from './common.js';
import { artOf, artUrl, facesRight, spareUrl } from '../data/dex.js';
import { TYPE_COLORS } from '../creatures.js';
import { buildFallback } from './fallback.js';

// ---- 그림 불러오기(최근 14장만 유지해 폰 메모리를 아낀다) ----------------------------
const cache = new Map(); const KEEP = 14;
const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
export function loadArt(id) {
  const url = artUrl(id), key = url || id; if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); return v.p; }      // 열쇠는 주소(그림 종류가 바뀌면 따로 담는다)
  const e = { users: 0, tex: null }, get = (u) => new Promise((res, rej) => loader.load(u, (t) => {
    // 색을 원본 그대로 쓰고(색공간 변환 없음), 알파를 미리 곱해 가장자리에 흰 테가 안 생기게 한다
    t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
    t.userData = { box: contentBox(t.image), relief: relief(t.image), vol: u.includes('/other/home/') ? 0.5 : 1 }; e.tex = t; res(t);      // vol: 입체 빛의 세기(입체 그림은 이미 명암이 있다)
  }, undefined, rej));
  const pull = (u) => get(u).catch((err) => { const spare = spareUrl(u); if (!spare) throw err; return pull(spare); });      // 못 받으면 대신할 그림으로(입체 → 일러스트, 색이 다른 → 보통)
  e.p = url ? pull(url) : Promise.reject(new Error('도감 번호 없음'));
  e.p.catch(() => cache.delete(key));
  cache.set(key, e);
  for (const [k, v] of cache) { if (cache.size <= KEEP) break; if (v.users <= 0 && v.tex && k !== key) { v.tex.dispose(); if (v.tex.userData.relief !== FLAT) v.tex.userData.relief.dispose(); cache.delete(k); } }
  return e.p;
}
const hold = (key, d) => { const e = cache.get(key); if (e) e.users += d; };

// 그림에서 실제로 그려진 영역(투명 여백 제외) → 발을 바닥에 딱 붙이고 화면 밖으로 안 잘리게 한다
function contentBox(img) {
  const full = { x0: 0, y0: 0, x1: 1, y1: 1 };
  try {
    const n = 96, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data; let x0 = n, y0 = n, x1 = -1, y1 = -1;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return full; const p = 0.012;
    return { x0: Math.max(0, x0 / n - p), y0: Math.max(0, y0 / n - p), x1: Math.min(1, (x1 + 1) / n + p), y1: Math.min(1, (y1 + 1) / n + p) };
  } catch { return full; }
}

// 납작한 그림에 빛이 입체로 지게 한다. 윤곽선과 안쪽의 가는 선을 '골'로 보고 그 사이(팔·다리·배)를 볼록하게 부풀린 것으로 어림해,
// 점마다 면이 바라보는 방향(xy)·골짜기의 어두움(z)·볼록하게 나온 높이(w, 윤곽선은 0)를 작은 그림 한 장에 적어 둔다.
const RN = 144, FLAT = new THREE.DataTexture(new Uint8Array([128, 128, 255, 0]), 1, 1); FLAT.needsUpdate = true;
function blur(src, r) {                                 // 가로세로로 두 번씩 뭉갠다(둥글게 번진다)
  const n = RN; let a = src, b = new Float32Array(n * n); const w = 1 / (2 * r + 1);
  for (let k = 0; k < 4; k++) { const sx = k % 2 ? n : 1, sy = k % 2 ? 1 : n, o = new Float32Array(n * n); for (let y = 0; y < n; y++) { const base = y * sy; let sum = 0; for (let x = 0; x < r; x++) sum += a[base + x * sx]; for (let x = 0; x < n; x++) { if (x + r < n) sum += a[base + (x + r) * sx]; if (x - r - 1 >= 0) sum -= a[base + (x - r - 1) * sx]; o[base + x * sx] = sum * w; } } a = b = o; }
  return b;
}
function relief(img) {
  try {
    const n = RN, N = n * n, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data, al = new Float32Array(N), lum = new Float32Array(N), m = new Float32Array(N), H = new Float32Array(N);
    for (let i = 0; i < N; i++) { al[i] = d[i * 4 + 3] / 255; lum[i] = ((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255) * al[i]; }
    const near = blur(lum, 3), na = blur(al, 3); for (let i = 0; i < N; i++) { const dark = near[i] / Math.max(na[i], 0.05) - lum[i] / Math.max(al[i], 0.05); m[i] = al[i] * (1 - 0.85 * clamp01((dark - 0.07) * 4.5)); }      // 둘레보다 어두운 가는 선 = 골
    for (const [r, w] of [[1, 0.7], [3, 1.9], [7, 3.6], [13, 4.6]]) { const b = blur(m, r); for (let i = 0; i < N; i++) H[i] += b[i] * w; }
    const o = new Uint8Array(N * 4), crease = blur(m, 1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, k = ((n - 1 - y) * n + x) * 4, gx = H[y * n + Math.min(n - 1, x + 1)] - H[y * n + Math.max(0, x - 1)], gy = H[Math.min(n - 1, y + 1) * n + x] - H[Math.max(0, y - 1) * n + x], L = Math.hypot(gx, gy, 0.62);
      o[k] = 128 - (gx / L) * 127; o[k + 1] = 128 + (gy / L) * 127; o[k + 2] = clamp01(0.35 + crease[i] * 0.8) * 255; o[k + 3] = clamp01((H[i] / 10.8 - 0.4) / 0.5) * 255;
    }
    const t = new THREE.DataTexture(o, n, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  } catch { return FLAT; }
}

// ---- 셰이더 ----------------------------------------------------------------
const PLANE = (() => { const g = new THREE.PlaneGeometry(1, 1, 8, 14); g.translate(0, 0.5, 0); return g; })();
// 숨쉬기·흔들림·찌그러짐은 정점에서 처리(발은 바닥에 고정, 위로 갈수록 크게 움직임)
const BODY_V = /* glsl */`
  uniform vec2 uSize, uSquash; uniform vec4 uBox; uniform float uTime, uPhase, uBreath, uLean, uFlip;
  varying vec2 vUv; varying float vH; varying vec3 vW;
  vec2 bodyPos(vec3 p) {
    float h = p.y, br = sin(uTime * 2.6 + uPhase) * uBreath; vec2 q = vec2(p.x * uSize.x * (1.0 - br * 0.018) * uSquash.x, h * uSize.y * (1.0 + br * 0.028) * uSquash.y);
    q.x += (sin(uTime * 1.6 + uPhase) * 0.024 * uBreath + uLean) * uSize.y * h * h;
    q.x += sin(uTime * 2.3 + h * 4.0 + p.x * 3.0 + uPhase) * 0.007 * uSize.x * uBreath * smoothstep(0.25, 1.0, h); return q;
  }
  vec2 artUv(vec3 p) { float x = mix(p.x + 0.5, 0.5 - p.x, uFlip); return vec2(mix(uBox.x, uBox.z, x), mix(uBox.w, uBox.y, p.y)); }
`;
const BODY_F = /* glsl */`
  uniform sampler2D map, uNoise, uRelief; uniform float uTime, uAlpha, uFlash, uDissolve, uCrystal, uRimK, uStatus, uTint, uFlip, uGlowPass, uAspect, uVol; uniform vec2 uRimDir; uniform vec3 uTilt;
  uniform vec3 uFlashCol, uRim, uDisCol, uCrysCol, uStatusCol, uTintCol; uniform vec4 uFxPos[3]; uniform vec3 uFxCol[3];
  varying vec2 vUv; varying float vH; varying vec3 vW;
  float A(vec2 uv) { vec2 k = step(vec2(0.0), uv) * step(uv, vec2(1.0)); return texture2D(map, uv).a * k.x * k.y; }
  void main() {
    // 그림이 비스듬히 서면 볼록한 곳(가슴·얼굴)이 윤곽선보다 더 많이 밀려 보인다 → 납작한 종이가 아니라 부피가 있는 것처럼 느껴진다
    float fl = mix(1.0, -1.0, uFlip); vec2 tk = uTilt.xy * vec2(fl, 1.0) * uTilt.z, uv = vUv + tk * texture2D(uRelief, vUv).a; uv = vUv + tk * texture2D(uRelief, uv).a;
    vec4 t = texture2D(map, uv); vec4 nz = texture2D(uNoise, vUv * vec2(0.8, 0.8) + 0.07);
    float cut = uDissolve * 1.35 - 0.15 + (vH - 0.5) * 0.35 * step(0.001, uDissolve), keep = uDissolve <= 0.0 ? 1.0 : smoothstep(cut, cut + 0.03, nz.g);
    float a = t.a * keep; if (a < 0.02) discard;
    vec3 c = t.rgb / max(t.a, 0.004); vec4 tb = texture2D(map, uv, 1.6); c = clamp(c + (c - tb.rgb / max(tb.a, 0.05)) * 0.5 * smoothstep(0.7, 1.0, tb.a), 0.0, 1.0);     // 크게 보여도 선이 또렷하게
    c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.9 + 0.22 * uVol); c = mix(c, c * c * (3.0 - 2.0 * c), 0.22 * uVol);                                             // 색과 명암을 조금 진하게
    vec3 re = texture2D(uRelief, uv).xyz; vec3 N = vec3((re.xy * 2.0 - 1.004) * vec2(fl, 1.0), 0.0); N.z = sqrt(max(0.04, 1.0 - dot(N.xy, N.xy)));
    float cq = inversesqrt(1.0 + uTilt.x * uTilt.x), sq = uTilt.x * cq; N.xz = vec2(N.x * cq - N.z * sq, max(N.x * sq + N.z * cq, 0.05));                                // 돌아선 만큼 빛 받는 면도 바뀐다
    float kd = dot(N, normalize(vec3(uRimDir * vec2(1.0, 0.9), 0.62)));
    c *= mix(1.0, mix(0.6, 1.16, smoothstep(-0.25, 0.95, kd)) * mix(0.84, 1.0, re.z), uVol); c += uRim * pow(max(kd, 0.0), 6.0) * 0.1 * uVol;                             // 햇빛 쪽은 밝고 반대쪽은 그늘
    c *= mix(0.78, 1.03, smoothstep(0.0, 0.42, vH));                                   // 발밑 그늘
    vec2 rd = vec2(uRimDir.x * fl, uRimDir.y);
    float rim = (1.0 - A(vUv + rd * 0.014)) * 0.6 + (1.0 - A(vUv + rd * 0.030)) * 0.4; c += uRim * rim * uRimK;  // 햇빛 쪽 테두리
    vec3 fx = vec3(0.0);
    for (int i = 0; i < 3; i++) { vec3 d = uFxPos[i].xyz - vW; float r = uFxPos[i].w, at = clamp(1.0 - dot(d, d) / (r * r), 0.0, 1.0); at *= at; vec3 l = normalize((viewMatrix * vec4(d, 0.0)).xyz + vec3(0.0, 0.0, 0.25)); vec2 q = normalize(l.xy + 1e-4); q.x *= fl; float f = max(dot(N, l), 0.0); fx += uFxCol[i] * at * mix(0.24, 0.08 + 0.62 * f * f, uVol) + uFxCol[i] * at * 1.05 * (1.0 - A(vUv + q * 0.024)); }
    c = c * (1.0 + fx * 0.55) + fx * 0.26;                                             // 이펙트 빛을 받음
    c = mix(c, uTintCol * dot(c, vec3(0.35, 0.5, 0.15)), uTint);
    float sn = texture2D(uNoise, vec2(vUv.x * 1.1, vUv.y * 0.8 - uTime * 0.35)).g; c = mix(c, c * 0.5 + uStatusCol * (0.25 + 0.95 * sn), uStatus);
    vec3 e = vec3(0.0);
    if (uCrystal > 0.0) {                                                              // 테라스탈: 깎인 보석면
      vec4 v = texture2D(uNoise, vUv * vec2(0.42 * uAspect, 0.42) + 0.13); float ph = v.a * 6.2831, gl = pow(max(0.5 + 0.5 * sin(uTime * 1.5 + ph * 3.0 + vUv.x * 5.0 - vUv.y * 4.0), 0.0), 9.0), ed = smoothstep(0.17, 0.0, v.b);
      vec3 ir = 0.62 + 0.38 * cos(6.2831 * (v.a * 1.3 + vUv.y * 0.9 - vUv.x * 0.6 + uTime * 0.07 + vec3(0.0, 0.33, 0.67))); vec3 k = mix(c, uCrysCol * (0.42 + 0.7 * v.a) + 0.08, 0.34); k = mix(k, k * 0.55 + ir * 0.62, 0.34 + 0.3 * ed) + ir * gl * 0.42; e += ir * (gl * 0.3 + ed * 0.1) * uCrystal; c = mix(c, k, uCrystal);
    }
    c = mix(c, uFlashCol, uFlash); e += uFlashCol * uFlash * 0.55;
    float burn = uDissolve <= 0.0 ? 0.0 : smoothstep(cut + 0.17, cut + 0.02, nz.g); c = mix(c, uDisCol + 0.25, burn); e += uDisCol * burn;
    gl_FragColor = vec4(mix(c, e, uGlowPass) * a * uAlpha, a * uAlpha);
  }`;

const ghosts = [];
export class Creature {
  // size: 보스 배틀에서 커다란 보스와 작게 모여 선 세 마리의 크기
  constructor(root, def, home, side, size = 1) {
    this.def = def; this.home = home.clone(); this.pad = home.clone(); this.side = side; this.size = size; this.loaded = false; this.dead = false; this.artId = artOf(def);
    this.H = 2; this.W = 2; this.phase = Math.random() * TAU; this.t = 0; this.hover = def.type === 'flying' || def.type === 'ghost' ? 0.22 : 0; this.big = !!(def.isLegendary || def.formArt != null || (def.scale || 1) > 1.4);
    // lean 위쪽이 휘는 정도, rot 발을 축으로 기울기 / roll·pitch·yaw 몸 한가운데를 축으로 도는 각도(옆으로 구르기·앞뒤로 공중제비·돌아서기)
    this.b = { x: 0, y: 0, z: 0, sx: 1, sy: 1, lean: 0, rot: 0, roll: 0, pitch: 0, yaw: 0, alpha: 0, flash: 0, dissolve: 0, status: 0, tint: 0, scale: 1, shadow: 1, breath: 1 };
    this.m = { ...this.b }; this.poses = []; this.jit = 0; this.base = 0;
    this.group = new THREE.Group(); this.group.position.copy(home); this.group.rotation.order = 'YXZ'; root.add(this.group); this.sp = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, l: 0, lv: 0, q: 0, qv: 0, tl: 0, tp: 0, snap: true }; this.gd = 0;
    this.auraA = 0; this.auraBase = 0; this._initSprite();
    this.ready = this._load();
  }

  _initSprite() {
    const f = (v) => ({ value: v }), c = (x) => ({ value: rgb(x) }), flip = 0;
    const shared = this.su = { map: f(null), uSize: f(new THREE.Vector2(2, 2)), uSquash: f(new THREE.Vector2(1, 1)), uBox: f(new THREE.Vector4(0, 0, 1, 1)), uTime: U.uTime, uPhase: f(this.phase), uBreath: f(1), uLean: f(0), uFlip: f(flip), uNoise: U.uNoise };
    const type = TYPE_COLORS[this.def.type] || '#ffffff';
    this.u = { ...shared, uRelief: f(FLAT), uVol: f(1), uAlpha: f(1), uFlash: f(0), uDissolve: f(0), uCrystal: f(0), uRimK: f(0.42), uStatus: f(0), uTint: f(0), uGlowPass: U.uGlowPass, uAspect: f(1), uTilt: f(V(0, 0, 0.1)), uRimDir: f(new THREE.Vector2(0.6, 0.8)), uFlashCol: c('#ffffff'), uRim: c('#ffffff'), uDisCol: c(type), uCrysCol: c(type), uStatusCol: c(type), uTintCol: c('#8a90b8'), uFxPos: U.uFxPos, uFxCol: U.uFxCol };
    const over = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide };
    this.body = new THREE.Mesh(PLANE, new THREE.ShaderMaterial({ ...over, depthWrite: true, uniforms: this.u, vertexShader: BODY_V + 'void main(){ vUv = artUv(position); vH = position.y; vec4 w = modelMatrix * vec4(bodyPos(position), 0.0, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: BODY_F }));
    this.body.renderOrder = 6; this.body.layers.enable(GLOW_LAYER); this.body.frustumCulled = false;   // 크기는 셰이더에서 정하므로 화면 밖 판정이 틀린다(카메라가 위를 보면 몸이 사라진다)
    // 바닥에 드리운 실루엣 그림자: 발에서 멀수록 흐려진다
    this.shU = { ...shared, uK: f(0.4), uDir: f(new THREE.Vector2(0.45, -0.3)), uLift: f(0) };
    this.shadow = new THREE.Mesh(PLANE, new THREE.ShaderMaterial({ ...over, depthWrite: false, uniforms: this.shU, vertexShader: BODY_V + 'uniform vec2 uDir; uniform float uLift; void main(){ vUv = artUv(position); vH = position.y; vec2 q = bodyPos(position); vec3 o = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vec3 r = normalize((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz); float s = length((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz); vec3 w = o + r * q.x * s + vec3(uDir.x, 0.0, uDir.y) * q.y * s; w.y = o.y - uLift + 0.012; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float uK; varying vec2 vUv; varying float vH; void main(){ float a = textureLod(map, vUv, 2.2 + vH * 2.6).a * uK * (1.0 - vH * 0.55); gl_FragColor = vec4(0.0, 0.0, 0.02 * a, a); }' }));
    this.shadow.renderOrder = 4; this.shadow.frustumCulled = false;
    // 오라: 실루엣을 흐리게 번지게 하고 노이즈로 위로 타오르게
    this.auU = { ...shared, uA: f(0), uCol: c(type), uCol2: c(type), uReach: f(0.2), uSep: f(0.34), uGlowPass: U.uGlowPass };
    this.aura = new THREE.Mesh(PLANE, new THREE.ShaderMaterial({ ...FX_BLEND, depthTest: false, side: THREE.DoubleSide, uniforms: this.auU, vertexShader: BODY_V + 'varying vec2 vQ; void main(){ vec3 p = position; vQ = vec2(p.x * 1.6, p.y * 1.75 - 0.2); vec3 q = vec3(vQ, 0.0); vH = vQ.y; vec4 w = modelMatrix * vec4(bodyPos(q), -0.06, 1.0); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`
        uniform sampler2D map, uNoise; uniform vec4 uBox; uniform float uTime, uA, uReach, uFlip, uSep, uGlowPass; uniform vec3 uCol, uCol2; varying vec2 vQ;
        float A(vec2 q, float l) { if (q.y < -0.15 || q.y > 1.15 || abs(q.x) > 0.65) return 0.0; vec2 s = vec2(mix(q.x + 0.5, 0.5 - q.x, uFlip), q.y); float e = smoothstep(-0.06, 0.03, s.x) * smoothstep(1.06, 0.97, s.x) * smoothstep(-0.06, 0.02, s.y) * smoothstep(1.08, 0.98, s.y); return textureLod(map, clamp(vec2(mix(uBox.x, uBox.z, s.x), mix(uBox.w, uBox.y, s.y)), 0.0, 1.0), l).a * e; }
        void main() {
          float n = texture2D(uNoise, vec2(vQ.x * 0.7, vQ.y * 0.45 - uTime * 0.42)).r, n2 = texture2D(uNoise, vec2(vQ.x * 1.6 + 0.3, vQ.y * 0.9 - uTime * 0.85)).g, a = 0.0, w = 0.0;
          for (int i = 0; i < 6; i++) { float k = float(i) / 5.0; vec2 o = vec2((n - 0.5) * 0.2 * k, -k * uReach * (0.3 + 1.2 * n2)); a = max(a, A(vQ + o, 3.4 + k) * (1.0 - k * 0.7)); }
          for (int i = 0; i < 6; i++) { float g = float(i) * 1.0472; w += A(vQ + vec2(cos(g), sin(g)) * 0.075, 4.6); } w /= 6.0;
          float e = smoothstep(0.1, 0.72, a); vec3 c = mix(uCol2, uCol, e) * e * (0.7 + 0.5 * n2) + uCol2 * w * 0.5 + vec3(1.0) * smoothstep(0.7, 1.0, a) * 0.07 * min(uA, 1.0); vec2 f = smoothstep(vec2(0.0), vec2(0.12), vec2(0.8 - abs(vQ.x), 1.55 - vQ.y));
          float ff = f.x * f.y * smoothstep(-0.2, -0.05, vQ.y); gl_FragColor = vec4(c * uA * ff, w * uSep * ff * (1.0 - uGlowPass));
        }` }));
    this.aura.renderOrder = 5; this.aura.layers.enable(GLOW_LAYER); this.aura.frustumCulled = false; this.aura.visible = false;
    this.group.add(this.shadow, this.aura, this.body);
  }

  async _load() {
    if (!artUrl(this.artId)) return this._fallback();
    const key = artUrl(this.artId); try { const t = await loadArt(this.artId); if (this.dead) return false; hold(key, 1); this.held = key; this._apply(t, this.def); this.loaded = true; if (key !== artUrl(this.artId)) this.restyle(); return true; } catch { return this.dead ? false : this._fallback(); }
  }
  // 그림 종류를 바꿨다: 새 그림을 받아 갈아입는다(못 받으면 입던 그대로)
  async restyle() {
    const key = artUrl(this.artId); if (this.proc || !this.held || this.held === key) return; try { const t = await loadArt(this.artId); if (this.dead || key !== artUrl(this.artId) || key === this.held) return; hold(key, 1); hold(this.held, -1); this.held = key; this._apply(t, this.def); } catch { /* 그대로 둔다 */ }
  }
  _apply(t, def) {
    const b = t.userData.box, w = b.x1 - b.x0, h = b.y1 - b.y0; const far = this.side === 'enemy' ? 1.18 : 1; let k = 2.5 * (def.scale || 1) * far; const mw = (this.big ? 3.1 : 2.75) * far, mh = (this.big ? 3.55 : 3.1) * far; k *= Math.min(1, mw / (k * w), mh / (k * h)) * this.size;
    this.W = k * w; this.H = k * h; this.su.map.value = t; this.u.uRelief.value = t.userData.relief || FLAT; this.u.uVol.value = t.userData.vol || 1; this.su.uSize.value.set(this.W, this.H); this.su.uBox.value.set(b.x0, 1 - b.y0, b.x1, 1 - b.y1); this.u.uAspect.value = 1; this.u.uTilt.value.z = 0.15 * Math.min(w, h); this.su.uFlip.value = facesRight(artOf(def)) === (this.side === 'enemy') ? 0 : 1;
    if (def.tera) this._tera(def); else if (this.crown) { this.group.remove(this.crown); this.crown = null; this.u.uCrystal.value = 0; }
  }
  _fallback() { // 도형 모델(그림 실패 시)
    const g = buildFallback(this.def); this.proc = g; this.H = 2.1 * (this.def.scale || 1) * this.size; this.W = 2 * (this.def.scale || 1) * this.size; this.body.visible = this.shadow.visible = this.aura.visible = false; this.group.add(g); this.loaded = true; return true;
  }
  // 진화 연출 중 그림만 바꿔 끼우기
  async prepare(def) { const id = artOf(def); const t = await loadArt(id); return { t, def, id }; }
  wear(p) { if (!this.proc) this._apply(p.t, p.def); }

  // 테라스탈 왕관(결정)
  _tera(def) {
    const color = TYPE_COLORS[def.teraType || def.type] || '#7fe3ff'; this.u.uCrystal.value = 1; this.u.uCrysCol.value.copy(rgb(color)); if (this.crown) this.group.remove(this.crown);
    const cc = rgb(color), top = Math.max(cc.x, cc.y, cc.z), dull = 1 - (top - Math.min(cc.x, cc.y, cc.z)); cc.multiplyScalar(0.92 / Math.max(top, 0.01)).lerp(V(0.35, 0.8, 1), dull * 0.45); // 흐린 색 타입(노말 등)은 하늘빛 보석으로
    const tone = new THREE.Color(cc.x, cc.y, cc.z), gem = () => new THREE.MeshStandardMaterial({ color: tone, emissive: tone, emissiveIntensity: 0.32, roughness: 0.12, metalness: 0.35, flatShading: true, transparent: true }), crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 6), gem()); band.rotation.x = -1.15; crown.add(band);
    for (const [x, y, z, s, h] of [[0, 0.34, -0.02, 0.17, 1.8], [-0.24, 0.22, 0.02, 0.11, 1.6], [0.24, 0.22, 0.02, 0.11, 1.6], [-0.4, 0.1, 0.05, 0.075, 1.4], [0.4, 0.1, 0.05, 0.075, 1.4]]) { const g = new THREE.Mesh(new THREE.OctahedronGeometry(s), gem()); g.scale.set(1, h, 0.65); g.position.set(x, y, z); crown.add(g); }
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 6), gem()); hex.rotation.x = Math.PI / 2; hex.position.set(0, 0.0, 0.36); crown.add(hex);
    crown.traverse((o) => { o.layers.enable(GLOW_LAYER); o.renderOrder = 7; }); this.crown = crown; this.group.add(crown);
  }

  setAura(color, amount, reach = 0.2, color2) { this.auU.uCol.value.copy(rgb(color)); this.auU.uCol2.value.copy(rgb(color2 == null ? color : color2)); this.auraA = amount; this.auU.uReach.value = reach; }
  setLight(rim, sunDir) { this.u.uRim.value.copy(rim); this.sun = sunDir; this.shX = -Math.sign(sunDir.x || 1) * 0.42; }

  // 움직임 더하기: fn(m, p)가 이번 프레임 자세 m에 값을 더한다. 끝나면 저절로 원래 자세로 돌아온다.
  pose(dur, fn, o = {}) { const q = { t: -(o.delay || 0) - this.base, dur, fn, e: o.ease || ease.lin, done: o.done, dead: false }; this.poses.push(q); return q; }
  _pose(dt) {
    const m = Object.assign(this.m, this.b), list = this.poses; this.poses = [];
    for (const q of list) { if (q.dead) continue; q.t += dt; if (q.t < 0) { this.poses.push(q); continue; } const p = q.dur > 0 ? Math.min(q.t / q.dur, 1) : 1; q.fn(m, q.e(p), p); if (p < 1) this.poses.push(q); else if (q.done) q.done(); }
  }

  // 대기 동작을 멈춘다. 자세는 바로 제자리로 치고(공격이 정확한 자리에서 시작하게) 눈에 보이는 몸만 0.16초에 걸쳐 스르르 돌아온다
  still() {
    const q = this.idle; if (!q) return; this.idle = null; const a = { ...this.m }; q.dead = true; this.auraA = 0; this._pose(0); const m = this.m, d = {}; for (const k of ['x', 'y', 'z', 'rot', 'yaw', 'lean']) d[k] = a[k] - m[k]; d.roll = Math.atan2(Math.sin(a.roll - m.roll), Math.cos(a.roll - m.roll)); const sx = a.sx / m.sx - 1, sy = a.sy / m.sy - 1;
    this.pose(0.16, (n, p) => { const w = (1 - p) * (1 - p); for (const k in d) n[k] += d[k] * w; n.sx *= 1 + sx * w; n.sy *= 1 + sy * w; });
  }

  // 연출용 기준점(월드 좌표)
  foot(v = V(0, 0, 0)) { v.copy(this.home); if (this.floor) v.y = this.floor(v.x, v.z); return v; }      // 자리가 공중이어도 발밑의 땅
  center(v = V(0, 0, 0)) { const r = this.H * 0.48, w = this.m.rot; return v.set(this.home.x + this.m.x - Math.sin(w) * r, this.home.y + this.m.y + this.gd + this.hover + Math.cos(w) * r, this.home.z + this.m.z + 0.05); }   // 몸이 기울거나 구르면 가운데도 따라간다
  top(v = V(0, 0, 0)) { return this.center(v).setX(this.home.x + this.m.x).setY(this.home.y + this.m.y + this.gd + this.hover + this.H); }
  muzzle(target, v = V(0, 0, 0)) { const s = Math.sign(target.home.x - this.home.x) || 1; return v.set(this.home.x + this.m.x + s * this.W * 0.22, this.home.y + this.m.y + this.gd + this.hover + this.H * 0.62, this.home.z + this.m.z + 0.15); }

  // 자리를 옮긴다. home은 바로 새 자리가 되고 몸은 wait초 있다가 dur초에 걸쳐 따라간다 → 안무는 언제나 home에서 계산하면 된다.
  // o: wait, ease, hop 뛰어오르는 높이, side(V) 가운데에서 옆으로 휘는 정도, steps·bob 깡충깡충 달리는 걸음 수와 높이, fn(m, e, p) 덧붙일 자세
  travel(to, dur, o = {}) {
    const d = this.home.clone().sub(to), E = o.ease || ease.inOut, w = Math.max(0, (o.wait || 0) + this.base), D = w + dur; this.home.copy(to);
    const q = this.pose(D, (m, p0) => { const p = clamp01((p0 * D - w) / dur), e = E(p), k = 1 - e, h = Math.sin(p * Math.PI), b = o.steps ? Math.abs(Math.sin(p * Math.PI * o.steps)) : 0; m.x += d.x * k; m.y += d.y * k + (o.hop || 0) * h + (o.bob || 0.2) * b; m.z += d.z * k; if (o.side) { m.x += o.side.x * h; m.z += o.side.z * h; } if (o.fn && p > 0) o.fn(m, e, p); }, { done: o.done }); q.t = 0; return q;
  }
  // 싸움이 끝났거나 끊겼다: 진짜 제자리로
  rest() { this.home.copy(this.pad); }

  // 움직임 계산(자리·탄력). 카메라를 보고 서는 일은 카메라가 정해진 다음 face가 한다
  update(dt, cam, real = dt) {
    this.t += dt; this._pose(dt); this.jit = Math.max(0, this.jit - real * 0.9); const m = this.m, h = this.home;
    this.hv = this.hover ? this.hover + Math.sin(this.t * 1.9 + this.phase) * 0.09 * m.breath : 0; this.gd = this.floor && (m.x || m.z) ? this.floor(h.x + m.x, h.z + m.z) - this.floor(h.x, h.z) : 0;      // gd: 발판에서 내려와 달리면 땅 높이를 따라간다
    if (this.proc) this._procUpdate(dt); if (dt > 1e-4) this._spring(dt, h.x + m.x, h.y + m.y + this.gd + this.hv, h.z + m.z, cam);
  }
  // 몸의 탄력: 갑자기 출발하거나 멈추면 위쪽이 뒤처졌다 출렁이고, 떨어지는 동안 길어졌다가 땅에 닿으면 납작해진다
  _spring(dt, x, y, z, cam) {
    const s = this.sp, vx = (x - s.x) / dt, vy = (y - s.y) / dt, vz = (z - s.z) / dt, jump = s.snap || Math.hypot(x - s.x, y - s.y, z - s.z) > 1.3; s.x = x; s.y = y; s.z = z;
    const e = cam.matrixWorld.elements, f = 1 - Math.exp(-dt * 16); if (!jump) { const ax = (vx - s.vx) * e[0] + (vz - s.vz) * e[2], ay = vy - s.vy; s.lv -= ax * 0.24; s.qv -= ay * 0.2; }      // 화면 가로로 빨라진 만큼 / 위아래로 빨라진 만큼
    s.tl += ((jump ? 0 : Math.max(-0.3, Math.min(0.3, (vx * e[0] + vz * e[2]) * 0.03))) - s.tl) * f; s.tp += ((jump ? 0 : Math.max(-0.3, Math.min(0.3, (vx * e[8] + vz * e[10]) * 0.026))) - s.tp) * f;      // 달리는 쪽으로 몸을 숙인다(화면 가로 / 깊이)
    s.vx = jump ? 0 : vx; s.vy = jump ? 0 : vy; s.vz = jump ? 0 : vz; s.snap = false;
    const n = Math.max(1, Math.ceil(dt / 0.012)), t = dt / n; for (let i = 0; i < n; i++) { s.lv += (-s.l * 420 - s.lv * 9) * t; s.l += s.lv * t; s.qv += (-s.q * 520 - s.qv * 10) * t; s.q += s.qv * t; } s.l = Math.max(-0.34, Math.min(0.34, s.l)); s.q = Math.max(-0.3, Math.min(0.26, s.q));
  }
  // 카메라를 바라보고 선다. 카메라가 옆으로 돌면 다 돌아서지 않고 비스듬히 남아 부피가 느껴진다
  face(cam) {
    const m = this.m, g = this.group, k = Math.max(0.001, m.scale), hv = this.hv || 0, x = this.home.x + m.x, y = this.home.y + m.y + this.gd + hv, z = this.home.z + m.z, pitch = m.pitch + this.sp.tp, dx = cam.position.x - x, dz = cam.position.z - z; let yaw = Math.atan2(dx, dz);
    const steep = Math.max(0, Math.atan2(cam.position.y - y - 1, Math.hypot(dx, dz)) - 0.62) * 0.75;      // 하늘에서 내려다볼 때는 뒤로 눕혀 납작해 보이지 않게
    const lag = Math.max(-0.46, Math.min(0.46, yaw * 0.42)), turn = lag - m.yaw; yaw -= turn; const c = Math.cos(yaw), sn = Math.sin(yaw), r = this.H * 0.48 * k, w = m.rot + m.roll, cw = Math.cos(w);
    let ox = (Math.sin(w) - Math.sin(m.rot)) * r, oz = -r * cw * (Math.sin(pitch) - Math.sin(this.sp.tp)); if (this.jit) ox += Math.sin(performance.now() * 0.09) * this.jit;
    g.position.set(x + ox * c + oz * sn, y + r * (Math.cos(m.rot) - cw * Math.cos(m.pitch)), z - ox * sn + oz * c); g.rotation.set(pitch - steep, yaw, w); g.scale.setScalar(k); g.visible = this.loaded && m.alpha > 0.003; if (this.proc) return;
    const s = this.sp, q = Math.max(-0.4, Math.min(0.4, s.q)), fall = Math.min(0.13, Math.abs(s.vy) * 0.011), u = this.u; this.su.uSquash.value.set(m.sx * (1 - q * 0.6 - fall * 0.6), m.sy * (1 + q + fall)); this.su.uLean.value = m.lean + s.l + s.tl; this.su.uBreath.value = m.breath;
    const tk = Math.cos(turn); u.uTilt.value.x = Math.max(-0.75, Math.min(0.75, Math.sin(turn) / (Math.abs(tk) < 0.2 ? 0.2 * (tk < 0 ? -1 : 1) : tk))); u.uTilt.value.y = Math.max(-0.4, Math.min(0.3, ((cam.position.y - y - r) / Math.max(1, Math.hypot(dx, dz)) - 0.3) * 0.5));
    u.uAlpha.value = m.alpha; u.uFlash.value = clamp01(m.flash); u.uDissolve.value = m.dissolve; u.uStatus.value = clamp01(m.status); u.uTint.value = m.tint; if (this.sun) { const e = cam.matrixWorld.elements; u.uRimDir.value.set(this.sun.x * e[0] + this.sun.z * e[2], Math.max(0.35, this.sun.y)).normalize(); }
    const lift = g.position.y - (this.floor ? this.floor(x, z) : this.home.y); this.shU.uLift.value = lift; this.shU.uK.value = 0.42 * m.alpha * m.shadow * (1 - m.dissolve) * Math.max(0.22, 1 - Math.max(0, lift) * 0.32); this.shU.uDir.value.set(c * this.shX - sn * 0.26, -sn * this.shX - c * 0.26);      // 그림자는 언제나 화면에서 같은 쪽으로 눕는다
    const au = Math.max(this.auraA, this.auraBase) * m.alpha; this.aura.visible = m.alpha > 0.02; this.auU.uA.value = au; this.auU.uSep.value = 0.34 * m.alpha * (1 - clamp01(m.dissolve * 2));
    if (this.crown) { this.crown.position.set(0, this.H * m.sy * (1 + q) * 0.93 + 0.1 + Math.sin(this.t * 1.6) * 0.045, 0.08); this.crown.visible = m.flash < 0.6 && m.dissolve < 0.2; this.crown.scale.setScalar(clamp01(m.alpha) * Math.min(1.15, 0.45 + this.W * 0.22)); }
  }
  _procUpdate(dt) {
    const u = this.proc.userData, m = this.m, z = (this.def.scale || 1) * this.size; this.proc.scale.set(z * m.sx, z * m.sy * (1 + Math.sin(this.t * 2.6) * 0.02), z); this.proc.rotation.z = -m.lean * 0.6;
    u.blink -= dt; if (u.blink <= 0) { u.nextBlink -= dt; if (u.nextBlink <= 0) { u.blink = 0.12; u.nextBlink = 2 + Math.random() * 3; } } const es = u.blink > 0 ? 0.1 : 1; for (const e of u.eyes) e.scale.y = e.scale.y * 0.6 + (e === u.eyes[0] || e === u.eyes[3] ? 1.25 : 1) * es * 0.4;
    const a = clamp01(m.alpha * (1 - m.dissolve)); this.proc.traverse((o) => { if (o.isMesh && o.material) { o.material.transparent = true; o.renderOrder = 6; o.material.opacity = a; if (o.material.emissive && !o.material.userData.keep) o.material.emissive.setScalar(clamp01(m.flash) * 0.8); } });
  }
  // 잔상: 지금 자세의 실루엣을 그 자리에 남기고 서서히 지운다
  afterimage(fx, color, dur = 0.28, alpha = 0.6) {
    if (this.proc || !this.loaded) return; let m = ghosts.pop();
    if (!m) { m = new THREE.Mesh(PLANE, new THREE.ShaderMaterial({ ...FX_BLEND, depthTest: false, side: THREE.DoubleSide, uniforms: { map: { value: null }, uSize: { value: new THREE.Vector2() }, uSquash: { value: new THREE.Vector2(1, 1) }, uBox: { value: new THREE.Vector4() }, uTime: { value: 0 }, uPhase: { value: 0 }, uBreath: { value: 0 }, uLean: { value: 0 }, uFlip: { value: 0 }, uCol: { value: V(1, 1, 1) }, uA: { value: 1 } }, vertexShader: BODY_V + 'void main(){ vUv = artUv(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(bodyPos(position), 0.0, 1.0); }', fragmentShader: 'uniform sampler2D map; uniform vec3 uCol; uniform float uA; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4((t.rgb * 0.45 + uCol * t.a * 0.6) * uA, 0.0); }' })); m.renderOrder = 5; m.frustumCulled = false; m.layers.enable(GLOW_LAYER); }
    const u = m.material.uniforms; for (const k of ['uSize', 'uSquash', 'uBox']) u[k].value.copy(this.su[k].value); u.map.value = this.su.map.value; u.uLean.value = this.su.uLean.value; u.uFlip.value = this.su.uFlip.value; u.uCol.value.copy(rgb(color));
    m.position.copy(this.group.position); m.position.z -= 0.05; m.quaternion.copy(this.group.quaternion); m.scale.copy(this.group.scale); fx.root.add(m); const end = () => { fx.root.remove(m); if (ghosts.length < 8) ghosts.push(m); else m.material.dispose(); };
    fx.tween(dur, (p) => { u.uA.value = alpha * (1 - p); }, end).cleanup = end;
  }
  dispose() {
    this.dead = true; if (this.held != null) { hold(this.held, -1); this.held = null; } this.group.parent && this.group.parent.remove(this.group);
    for (const o of [this.body, this.shadow, this.aura]) o.material.dispose();
    const kill = (g) => g && g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); kill(this.crown); kill(this.proc);
  }
}

// 포켓몬용 셰이더(몸·그림자·오라·잔상·결정)를 시작할 때 만들어 계속 붙잡아 둔다.
// 붙잡지 않으면 두 포켓몬이 함께 바뀔 때마다 새로 만드느라 등장하는 순간이 끊긴다.
export function warmCreature(root) {
  const c = Object.create(Creature.prototype), tex = new THREE.DataTexture(new Uint8Array(4), 1, 1); tex.needsUpdate = true;
  Object.assign(c, { def: { type: 'normal' }, side: 'ally', phase: 0, loaded: true, group: new THREE.Group() }); c._initSprite(); c.su.map.value = tex; c._tera(c.def);
  c.group.position.set(0, -50, 0); c.group.traverse((o) => { o.visible = true; o.frustumCulled = false; }); root.add(c.group); return c;
}

// ---- 포켓볼(위아래가 열리는 공) ------------------------------------------------
const BALL_F = /* glsl */`
  uniform vec3 uTop, uAcc; uniform float uPat, uBtn, uUp; varying vec3 vL, vN, vW;
  float band(float d, float w) { return smoothstep(0.02, 0.0, abs(d) - w); }
  void main() {
    vec3 n = normalize(vN), v = normalize(cameraPosition - vW), l = normalize(vec3(0.45, 0.85, 0.6)); float d = max(dot(n, l), 0.0);
    vec3 c = uUp > 0.5 ? uTop : uPat > 6.5 ? vec3(0.78, 0.91, 1.0) : vec3(0.96, 0.97, 1.0); float ax = abs(vL.x);
    if (uUp > 0.5) {
      if (uPat > 0.5 && uPat < 1.5) c = mix(c, uAcc, smoothstep(0.02, 0.0, abs(abs(vL.x) - 0.5 - vL.y * 0.12) - 0.13) * step(0.12, vL.y));
      else if (uPat > 1.5 && uPat < 2.5) { c = uAcc; c = mix(c, uTop, max(smoothstep(0.02, 0.0, abs(abs(vL.x) - 0.4) - 0.1), smoothstep(0.02, 0.0, abs(vL.y - 0.72) - 0.09) * step(abs(vL.x), 0.42))); }
      else if (uPat > 6.5) { c = mix(c, uAcc, band(length(vL.xy) - 0.68, 0.075)); }                                                       // 힐볼: 하얀 고리
      else if (uPat > 5.5) { c = mix(vec3(0.96, 0.97, 1.0), uTop, band(ax - 0.24 - vL.y * 0.1, 0.085)); c = mix(c, uAcc, band(ax - 0.6 - vL.y * 0.1, 0.09)); }   // 타이머볼: 빨강·검정 줄
      else if (uPat > 4.5) { vec2 q = vec2(atan(vL.x, vL.z), asin(clamp(vL.y, -1.0, 1.0))); q = abs(fract(vec2(q.x + q.y, q.x - q.y) * 1.7) - 0.5); c = mix(c, uAcc, smoothstep(0.4, 0.45, max(q.x, q.y))); }   // 네트볼: 그물
      else if (uPat > 3.5) { float r = length(vL.xy), k = atan(vL.y, ax); c = mix(c, uAcc, max(band((k - 0.5) * r, 0.075), band((k - 1.12) * r, 0.075))); }   // 퀵볼: 노란 줄
      else if (uPat > 2.5) { c = mix(c, uAcc, smoothstep(0.03, 0.0, length(vec2(abs(vL.x) - 0.56, vL.y - 0.5)) - 0.2)); float mz = min(abs(abs(vL.x) - 0.17), abs(vL.y - 0.62 + (0.17 - abs(vL.x)) * 0.9) + step(0.17, abs(vL.x)) * 9.0); c = mix(c, vec3(1.0), smoothstep(0.045, 0.02, mz) * step(0.4, vL.y) * step(vL.y, 0.7) * step(0.0, vL.z)); }
    }
    c = mix(c, vec3(0.09, 0.1, 0.14), smoothstep(0.085, 0.07, abs(vL.y)));
    float b = length(vL.xy) + step(vL.z, 0.0) * 9.0; c = mix(c, vec3(0.09, 0.1, 0.14), smoothstep(0.29, 0.27, b)); c = mix(c, vec3(0.97), smoothstep(0.2, 0.18, b)); c = mix(c, mix(vec3(0.82, 0.85, 0.9), vec3(1.0, 0.35, 0.3), uBtn), smoothstep(0.12, 0.105, b));
    c *= 0.5 + 0.62 * d + 0.12 * (n.y * 0.5 + 0.5); c += vec3(1.0) * pow(max(dot(reflect(-l, n), v), 0.0), 40.0) * 0.85 + vec3(0.6, 0.75, 1.0) * pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 3.0) * 0.35;
    if (!gl_FrontFacing) c = vec3(0.9, 0.95, 1.0);
    gl_FragColor = vec4(c, 1.0);
  }`;
export function makeBall(type) {
  const g = new THREE.Group(), R = 0.36, pat = (type && type.pat) || 0;
  const btn = { value: 0 }, top = rgb(type && type.top != null ? type.top : 0xee3b3b), acc = rgb(type && type.accent != null ? type.accent : 0x888888);
  const mat = (up) => new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { uTop: { value: top }, uAcc: { value: acc }, uPat: { value: pat }, uBtn: btn, uUp: { value: up } }, vertexShader: `varying vec3 vL, vN, vW; void main(){ vL = position / ${R.toFixed(2)}; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: BALL_F });
  const hinge = new THREE.Group(); hinge.position.set(0, 0, -R); const t = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 12, 0, TAU, 0, Math.PI / 2), mat(1)); t.position.z = R; hinge.add(t);
  const b = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 12, 0, TAU, Math.PI / 2, Math.PI / 2), mat(0)); g.add(hinge, b); g.traverse((o) => { o.renderOrder = 9; });
  return { g, R, open: (k) => { hinge.rotation.x = -k * 1.9; }, button: btn, dispose: () => { for (const o of [t, b]) { o.geometry.dispose(); o.material.dispose(); } } };
}
