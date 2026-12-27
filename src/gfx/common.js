// 그래픽 공용 부품: 색 변환, 이징, 노이즈 텍스처, 모든 셰이더가 함께 쓰는 조명/안개 값.
import * as THREE from 'three';

// ---- 색 -------------------------------------------------------------------
// 색은 전부 "화면에 보이는 값 그대로"(sRGB) 다룬다. three의 색공간 변환을 거치지 않아
// 공식 그림의 색이 원본 그대로 나온다. '#rrggbb' 문자열과 0xrrggbb 숫자를 모두 받는다.
export function hexNum(c) {
  if (typeof c === 'number') return c >>> 0;
  if (typeof c === 'string') return parseInt(c.replace('#', ''), 16) >>> 0;
  return 0xffffff;
}
export function rgb(c) {
  if (c && c.isVector3) return c.clone();
  const n = hexNum(c);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
export function mixRgb(a, b, t) { return rgb(a).lerp(rgb(b), t); }
export const WHITE = new THREE.Vector3(1, 1, 1);

// ---- 수학 -----------------------------------------------------------------
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const TAU = Math.PI * 2;
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const ease = {
  lin: (p) => p,
  inQuad: (p) => p * p,
  outQuad: (p) => 1 - (1 - p) * (1 - p),
  inCubic: (p) => p * p * p,
  outCubic: (p) => 1 - Math.pow(1 - p, 3),
  outQuint: (p) => 1 - Math.pow(1 - p, 5),
  inOut: (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2),
  outBack: (p) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); },
  outElastic: (p) => (p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (TAU / 3)) + 1),
};

// ---- 모든 셰이더가 공유하는 값(같은 객체를 참조하므로 한 번만 갱신하면 된다) -----------
const v4 = () => new THREE.Vector4(0, -99, 0, 1);
export const U = {
  uTime: { value: 0 },
  uNoise: { value: null },
  uDim: { value: 1 },                                // 배경 밝기(공격 때 어두워져 이펙트가 돋보인다)
  uFogCol: { value: V(0.1, 0.15, 0.3) },
  uFogRange: { value: new THREE.Vector2(14, 34) },
  uSunDir: { value: V(0.4, 0.75, 0.5).normalize() },
  uSunCol: { value: V(0.8, 0.8, 0.8) },
  uHemiSky: { value: V(0.6, 0.65, 0.75) },
  uHemiGnd: { value: V(0.25, 0.25, 0.3) },
  uFxPos: { value: [v4(), v4(), v4()] },             // 이펙트 조명 3개: xyz=위치, w=반경
  uFxCol: { value: [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)] },
  uWind: { value: new THREE.Vector2(0, 0) },         // 돌풍: x 세기, y 물결 위치
  uShock: { value: [new THREE.Vector4(0, 0, 9, 0), new THREE.Vector4(0, 0, 9, 0)] },   // 땅을 타고 퍼지는 충격파 2개: x,z 중심 / 지난 시간 / 세기
  uGlowPass: { value: 0 },                           // 1이면 '빛번짐용' 렌더 중
};

// 배경·지형용: 하늘빛 + 햇빛 + 이펙트 조명 + 안개
export const GLSL_ENV = /* glsl */`
uniform float uTime; uniform sampler2D uNoise; uniform float uDim;
uniform vec3 uFogCol; uniform vec2 uFogRange;
uniform vec3 uSunDir, uSunCol, uHemiSky, uHemiGnd;
uniform vec4 uFxPos[3]; uniform vec3 uFxCol[3];
vec3 fxLight(vec3 wp, vec3 n) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec3 d = uFxPos[i].xyz - wp; float r = uFxPos[i].w;
    float att = clamp(1.0 - dot(d, d) / (r * r), 0.0, 1.0); att *= att;
    s += uFxCol[i] * att * (0.3 + 0.7 * max(dot(n, normalize(d + 1e-4)), 0.0));
  }
  return s;
}
// 면의 방향. 아주 작거나 옆에서 본 면은 0으로 나누게 되므로 막는다(그 값이 빛번짐을 타고 얼룩으로 퍼진다)
vec3 faceN(vec3 w) { vec3 n = cross(dFdx(w), dFdy(w)); return n / max(length(n), 1e-9); }
vec3 envLight(vec3 n) { return mix(uHemiGnd, uHemiSky, n.y * 0.5 + 0.5) + uSunCol * max(dot(n, uSunDir), 0.0); }
vec3 shade(vec3 albedo, vec3 wp, vec3 n) { return albedo * (envLight(n) * uDim + fxLight(wp, n)); }
vec3 fog(vec3 c, float dist) { return mix(c, uFogCol * uDim, smoothstep(uFogRange.x, uFogRange.y, dist)); }
`;
export const envUniforms = () => ({
  uTime: U.uTime, uNoise: U.uNoise, uDim: U.uDim, uFogCol: U.uFogCol, uFogRange: U.uFogRange,
  uSunDir: U.uSunDir, uSunCol: U.uSunCol, uHemiSky: U.uHemiSky, uHemiGnd: U.uHemiGnd,
  uFxPos: U.uFxPos, uFxCol: U.uFxCol,
});

// 이펙트 공통 블렌딩: 색에 알파를 미리 곱해 내보낸다. 알파 0이면 '더하기'(빛), 1이면 '덮기'(연기·바위).
// 한 번의 그리기로 빛과 연기를 섞을 수 있어 가볍다.
export const FX_BLEND = {
  transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

// 빛번짐(블룸)을 만들 대상은 이 레이어에도 넣는다.
export const GLOW_LAYER = 1;
export function glowOn(o) { o.traverse((m) => m.layers.enable(GLOW_LAYER)); return o; }

// ---- 노이즈 텍스처 ----------------------------------------------------------
// 이음새 없이 반복되는 256² 텍스처 한 장으로 구름·불꽃·용암·수면·결정을 모두 만든다.
// R: 큰 구름, G: 잔 구름, B: 세포 경계까지 거리(균열·결정면), A: 세포별 난수(결정면 밝기)
export function makeNoiseTexture(size = 256) {
  let s = 1234567;
  const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const LAT = 128, table = (() => { const a = new Float32Array(LAT * LAT * 2); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; })();
  const lat = (x, y, per, ch) => table[((((y % per) + per) % per) * LAT + (((x % per) + per) % per)) * 2 + ch];
  const vnoise = (x, y, per, ch) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = lat(xi, yi, per, ch), b = lat(xi + 1, yi, per, ch), c = lat(xi, yi + 1, per, ch), d = lat(xi + 1, yi + 1, per, ch);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const fbm = (u, v, per, oct, ch) => { let sum = 0, amp = 0.5, tot = 0, p = per; for (let o = 0; o < oct; o++) { sum += vnoise(u * p, v * p, p, ch) * amp; tot += amp; amp *= 0.5; p *= 2; } return sum / tot; };
  const CELLS = 12, cx = new Float32Array(CELLS * CELLS), cy = new Float32Array(CELLS * CELLS), cr = new Float32Array(CELLS * CELLS);
  for (let i = 0; i < CELLS * CELLS; i++) { cx[i] = rnd(); cy[i] = rnd(); cr[i] = rnd(); }
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size, k = (j * size + i) * 4;
    const x = u * CELLS, y = v * CELLS, xi = Math.floor(x), yi = Math.floor(y);
    let f1 = 9, f2 = 9, id = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const c = ((yi + oy + CELLS) % CELLS) * CELLS + ((xi + ox + CELLS) % CELLS);
      const dx = xi + ox + cx[c] - x, dy = yi + oy + cy[c] - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; id = c; } else if (d < f2) f2 = d;
    }
    data[k] = clamp01((fbm(u, v, 4, 5, 0) - 0.18) * 1.56) * 255;
    data[k + 1] = clamp01((fbm(u, v, 10, 4, 1) - 0.15) * 1.43) * 255;
    data[k + 2] = clamp01((f2 - f1) * 1.5) * 255;
    data[k + 3] = cr[id] * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// 깜빡임·강한 흔들림을 줄여야 하는 사용자 설정(기기의 '동작 줄이기')
// 부모 화면의 '배틀 움직임: 작게'나 폰의 '동작 줄이기'를 켰는지. 직접 고른 것이 있으면 그것을 따른다
export const calmMotion = () => { try { const v = localStorage.getItem('battle_motion'); if (v) return v === 'calm'; return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; } };
