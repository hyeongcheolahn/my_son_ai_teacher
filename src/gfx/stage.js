// 전투 무대: 하늘 + 지형 + 소품 + 날씨 입자 + 발판. 야생 포켓몬의 타입에 따라 장소가 바뀐다.
import * as THREE from 'three';
import { U, GLSL_ENV, envUniforms, FX_BLEND, GLOW_LAYER, rgb, clamp01, lerp, smooth, TAU, V } from './common.js';
import { T } from './particles.js';
import { kick, rain, weather, LEAFS } from './nature.js';

export const PAD_Y = 0.3;     // 발판 윗면 높이
const PAD_R = 1.24;

// ---- 타입별 장소 -------------------------------------------------------------
// sky:[위,가운데,지평선] sun:{dir,color,size,halo} cloud:[양,밝은면,그늘] star/aurora/rainbow
// ground:{p:무늬,a,b,c} fog:[색,가까이,멀리] light:[하늘빛,땅빛,햇빛] rim:포켓몬 테두리빛
// props:[종류,개수,x범위,z범위,크기,색(들),y] ambient:[입자,움직임,개수,색들,크기,속도]
const B = {
  normal: { name: '햇살 초원', sky: ['#2b7de0', '#7cc6ff', '#dcf3ff'], sun: ['#fff1b8', 0.06, 5, [-0.3, 0.42, -0.85]], cloud: [0.55, '#ffffff', '#a9c9ea'],
    ground: [0, '#4a9a45', '#7fbf58', '#fff0a0'], fog: ['#bfe2f2', 12, 36], light: ['#9fb0c8', '#5b6b46', '#8f7e5e'], rim: '#fff3cf', pad: '#c2ae8b',
    props: [['mount', 7, 20, [-30, -24], [7, 11], ['#7fb7a6', '#8cc3b5']], ['round', 26, 17, [-19, -9], [1.5, 2.7], ['#4fae49', '#6cc352', '#3f9a4a']], ['pine', 14, 17, [-21, -13], [2.2, 3.4], ['#3b8d4f']], ['tuft', 150, 7, [-8, 3.6], [0.22, 0.42], ['#6cc34e', '#93d95f']], ['bloom', 34, 6, [-7, 3], [0.2, 0.32], ['#ffffff', '#ffd84d', '#ff9ec4']]],
    ambient: [T.snow, 3, 26, ['#ffffff', '#fffbe6'], 0.05, 0.4] },
  grass: { name: '깊은 숲', sky: ['#2a6f86', '#7cc4b4', '#eefbd8'], sun: ['#fbffd0', 0.035, 4, [0.13, 0.2, -0.97]], cloud: [0.3, '#f6ffe9', '#a6d6c0'], rays: 0.8,
    ground: [0, '#2c6b3c', '#559549', '#e4ff9a'], fog: ['#d3efd0', 9.5, 30], light: ['#8aa69c', '#38523c', '#86905c'], rim: '#e6ffb8', pad: '#8d8a62',
    props: [['pine', 46, 17, [-22, -8], [2.8, 5.2], ['#1f6350', '#2d7a58', '#1a5548']], ['round', 18, 15, [-15, -8], [1.8, 3], ['#4aa845', '#3a9048']], ['mush', 9, 7, [-9, -4.5], [0.4, 0.8], ['#ff6b5e', '#ffb14a']], ['tuft', 210, 7, [-8, 3.6], [0.26, 0.55], ['#4fae42', '#7ccb52']], ['rock', 9, 8, [-9, -4.5], [0.25, 0.55], ['#7d8a72']]],
    ambient: [T.leaf, 0, 26, ['#8fe05a', '#c9f07a', '#5fc44a'], 0.13, 0.5], ambient2: [T.glow, 2, 34, ['#eaff9a', '#c6ff7a'], 0.075, 0.6] },
  fire: { name: '화산 지대', sky: ['#120812', '#4a1622', '#e8703a'], sun: ['#ff6a2a', 0.0, 5, [0.05, 0.02, -1]], cloud: [0.6, '#b8492c', '#2a0f18'],
    ground: [2, '#1b1216', '#3d2627', '#ff5a10'], fog: ['#6b2a24', 10, 33], light: ['#86626a', '#5c2a20', '#a05c3c'], rim: '#ffb36a', pad: '#5b4038',
    props: [['volcano', 1, 1.5, [-28, -27], [5.9, 6.2], ['#38222e']], ['mount', 6, 21, [-33, -29], [5, 8], ['#2e1c28']], ['spire', 24, 17, [-20, -9], [1.6, 4], ['#3a2226', '#4c2c2a']], ['rock', 34, 10, [-12, -4.2], [0.3, 0.95], ['#46302c', '#33211f']], ['rock', 26, 6, [-5, 3.4], [0.08, 0.2], ['#4a322d']]],
    ambient: [T.ember, 1, 90, ['#ffb14a', '#ff6a1f', '#ffe08a'], 0.075, 0.8] },
  water: { name: '푸른 바다', sky: ['#1467cc', '#56b8f0', '#d0f2fc'], sun: ['#fffbe0', 0.045, 5, [0.17, 0.16, -0.97]], cloud: [0.52, '#ffffff', '#a3cdec'], rainbow: 0.5,
    ground: [3, '#0d5f9e', '#2598bf', '#e6faff'], fog: ['#aee0f0', 13, 40], light: ['#a3bdd6', '#3f7f96', '#a89a78'], rim: '#dffaff', pad: '#dcc9a0',
    props: [['isle', 8, 19, [-28, -14], [1.6, 3.2], ['#f0d79a']], ['mount', 4, 20, [-34, -30], [5, 8], ['#6fb6c4', '#82c6cf']], ['rock', 10, 12, [-14, -6], [0.35, 0.9], ['#6e8a96', '#87a2ab']]],
    ambient: [T.bubble, 1, 40, ['#ffffff', '#c9f6ff'], 0.085, 0.45], ambient2: [T.star4, 2, 26, ['#ffffff'], 0.11, 0.9] },
  electric: { name: '번개 발전소', sky: ['#0e0828', '#38205f', '#8a5ccc'], sun: ['#c9a0ff', 0.0, 5, [0.1, 0.05, -1]], cloud: [0.72, '#7d5ec4', '#1a1138'], storm: 1,
    ground: [5, '#17142f', '#2a2554', '#ffd94a'], fog: ['#4a3488', 11, 32], light: ['#6f66a4', '#3c3364', '#8a7a4a'], rim: '#ffe98a', pad: '#4a4670',
    props: [['pylon', 14, 17, [-22, -9], [2.6, 4.6], ['#5b5784']], ['tower', 20, 19, [-28, -18], [3, 6.5], ['#2b2650', '#352f60']], ['spire', 12, 15, [-16, -8], [1.2, 2.6], ['#332d5c']], ['rock', 22, 6, [-6, 3.2], [0.08, 0.2], ['#3e3a66']]],
    ambient: [T.star4, 2, 54, ['#ffe75a', '#fff7c0', '#b48cff'], 0.12, 1.6] },
  ice: { name: '오로라 설원', sky: ['#0b2350', '#2f6ea8', '#bfe4f4'], sun: ['#dff4ff', 0.0, 6, [0.3, 0.1, -0.9]], cloud: [0.14, '#dff0fa', '#8fb8d4'], star: 0.7, aurora: [1, '#5cffc4', '#8c96ff'],
    ground: [4, '#7fb2d2', '#cfe4f1', '#5fa6d6'], fog: ['#b4d8ea', 10.5, 33], light: ['#9cb4cc', '#7398b2', '#808a94'], rim: '#ffffff', pad: '#b4d6ea',
    props: [['mount', 8, 21, [-31, -24], [7, 12], ['#6f9fc4', '#86b2d2']], ['pine', 22, 17, [-20, -10], [2, 3.6], ['#5f97a4', '#86b8c0']], ['crystal', 16, 12, [-13, -5.5], [0.9, 2.1], ['#8fe0ff', '#b6ecff']], ['crystal', 14, 6, [-6, 3], [0.14, 0.34], ['#c4f1ff']], ['rock', 14, 8, [-8, -4], [0.25, 0.6], ['#dff2fb']]],
    ambient: [T.snow, 0, 60, ['#ffffff'], 0.085, 0.6], ambient2: [T.glow, 0, 70, ['#ffffff'], 0.05, 0.85] },
  psychic: { name: '꿈의 공간', sky: ['#12072a', '#4f2078', '#d978c4'], sun: ['#ff9ae0', 0.0, 5, [0.12, 0.04, -1]], cloud: [0.42, '#ff9ce0', '#5a2390'], star: 0.95,
    ground: [7, '#241048', '#4c2078', '#ff8be0'], fog: ['#7a3a90', 10, 31], light: ['#8c74ac', '#5e3676', '#8c6288'], rim: '#ffc4f2', pad: '#58367e',
    props: [['crystal', 22, 16, [-22, -8], [1.4, 3.4], ['#ff8fdc', '#b98cff', '#8fd0ff'], [0.4, 5]], ['isle2', 7, 16, [-24, -14], [1.2, 2.4], ['#7b4aa8'], [2, 6]], ['spire', 14, 17, [-22, -13], [2, 4.5], ['#472072']], ['crystal', 14, 6, [-6, 3], [0.1, 0.26], ['#ffa8ea', '#c6a0ff']]],
    ambient: [T.glow, 2, 54, ['#ff9ee8', '#b79cff', '#ffffff'], 0.12, 0.7] },
  dragon: { name: '용의 유적', sky: ['#0a0e34', '#3a3787', '#ffb066'], sun: ['#fff0cc', 0.075, 7, [0.16, 0.17, -0.97]], moon: 1, cloud: [0.46, '#ffc48a', '#2c2a66'], star: 0.6,
    ground: [8, '#39385e', '#5e5890', '#9d8cff'], fog: ['#7a6492', 11, 33], light: ['#8682b4', '#54486e', '#a4845c'], rim: '#ffd6a0', pad: '#746c98',
    props: [['pillar', 16, 14, [-17, -7.5], [1.6, 3.6], ['#8e86ac', '#7b7399']], ['isle2', 8, 18, [-28, -16], [1.6, 3.4], ['#5d5590'], [3, 8]], ['mount', 6, 21, [-32, -26], [7, 12], ['#4a4684', '#575092']], ['rock', 24, 8, [-9, 3.4], [0.1, 0.34], ['#6d6692']]],
    ambient: [T.ember, 1, 54, ['#b9a0ff', '#ffcf8a', '#8fb4ff'], 0.08, 0.45] },
  ground: { name: '붉은 협곡', sky: ['#2a7fc4', '#8ccbe6', '#fbe4bc'], sun: ['#fff4c8', 0.045, 5, [0.17, 0.17, -0.97]], cloud: [0.24, '#ffffff', '#e4d3ba'],
    ground: [1, '#b98549', '#d6ac70', '#a06a36'], fog: ['#ecd2a6', 11.5, 36], light: ['#a99c8c', '#86603c', '#a08a62'], rim: '#fff0c4', pad: '#cf9f66',
    props: [['mesa', 13, 21, [-30, -15], [3.4, 7], ['#c8703c', '#d98a4e', '#b8602f']], ['cactus', 12, 13, [-15, -6], [0.9, 1.9], ['#5b9a58', '#6dab5f']], ['rock', 24, 10, [-12, -4], [0.25, 0.75], ['#c98c55', '#b57645']], ['rock', 24, 6, [-5, 3.4], [0.06, 0.16], ['#c08048']]],
    ambient: [T.glow, 3, 44, ['#ffe9bd', '#e8c58a'], 0.035, 1.3] },
  rock: { name: '바위산', sky: ['#2f3c6c', '#a7748e', '#ffd6a4'], sun: ['#ffd9a0', 0.06, 5, [0.16, 0.1, -0.98]], cloud: [0.48, '#ffd2ac', '#75557e'],
    ground: [8, '#64584a', '#978770', '#c9a878'], fog: ['#cda793', 11, 34], light: ['#9f94a4', '#6e5847', '#b08a62'], rim: '#ffdcae', pad: '#96856f',
    props: [['spire', 30, 18, [-24, -9], [2.4, 6.4], ['#7c6a58', '#93806b', '#6a5a4c']], ['mount', 6, 21, [-32, -27], [7, 11], ['#8a6f7c', '#9a7f86']], ['rock', 38, 11, [-12, -4], [0.3, 1.15], ['#8b7a66', '#76675a']], ['rock', 34, 6, [-5, 3.4], [0.07, 0.22], ['#8f7e6a']]],
    ambient: [T.glow, 3, 34, ['#ffe2c0', '#d8b89a'], 0.035, 1] },
  flying: { name: '구름 위 하늘섬', sky: ['#1766dd', '#6cc0ff', '#f0fbff'], sun: ['#fffce0', 0.045, 5, [0.17, 0.16, -0.97]], cloud: [0.6, '#ffffff', '#a4caee'], rainbow: 0.35,
    ground: [6, '#b9d8f2', '#eef7ff', '#8ab8e4'], fog: ['#d8edfb', 10.5, 33], light: ['#a4b6d0', '#8aa2be', '#90866e'], rim: '#ffffff', pad: '#a9bccc',
    props: [['cloudp', 26, 18, [-24, -7], [1.3, 3], ['#ffffff', '#eef7ff'], [-0.3, 0.4]], ['isle2', 9, 17, [-26, -13], [1.4, 3], ['#8d7a66'], [1.5, 6.5]], ['cloudp', 10, 7, [-7, -4], [0.5, 0.9], ['#ffffff'], [-0.15, 0.05]]],
    ambient: [T.feather, 3, 22, ['#ffffff', '#dff0ff'], 0.16, 0.7], ambient2: [T.streak, 3, 16, ['#ffffff'], 0.34, 3.2] },
  bug: { name: '황금 숲', sky: ['#4f8a4a', '#c4c86a', '#fdf0b8'], sun: ['#fff2b0', 0.04, 4.5, [0.14, 0.18, -0.97]], cloud: [0.24, '#fffbdc', '#c8c080'], rays: 0.85,
    ground: [0, '#547530', '#8fa04a', '#fff6a8'], fog: ['#e6dba0', 9, 29], light: ['#a09f80', '#565e34', '#9c8c54'], rim: '#fff6b4', pad: '#9a8856',
    props: [['mush', 15, 13, [-15, -6.5], [1.5, 3.4], ['#ff8a4a', '#ffc44d', '#d8665a']], ['round', 26, 17, [-21, -10], [2, 3.6], ['#a9b83e', '#8aa436', '#c9b440']], ['mush', 12, 6, [-7, 3], [0.18, 0.4], ['#ffb14a', '#ff7a5e']], ['tuft', 190, 7, [-8, 3.6], [0.26, 0.52], ['#9cb53e', '#c6cf58']]],
    ambient: [T.glow, 2, 70, ['#f4ff7a', '#d2ff5a', '#fff0a0'], 0.1, 0.9] },
  poison: { name: '독안개 늪', sky: ['#150a2a', '#4c2468', '#93b85c'], sun: ['#b4f06a', 0.0, 6, [0.1, 0.02, -1]], cloud: [0.6, '#9a5cc0', '#2c1546'],
    ground: [9, '#2a2038', '#4a3860', '#a6f04a'], fog: ['#5c4472', 9, 29], light: ['#8878a0', '#56603e', '#74845a'], rim: '#d2ff8c', pad: '#5a4670',
    props: [['dead', 18, 15, [-18, -7], [1.8, 3.6], ['#3c2c4c', '#4a365c']], ['mush', 16, 12, [-14, -5], [0.7, 1.9], ['#b45fe0', '#8fdc4a', '#d86fc4']], ['spire', 12, 17, [-22, -14], [2, 4], ['#3a2750']], ['mush', 12, 6, [-6, 3], [0.14, 0.32], ['#c46cf0', '#a6e85a']]],
    ambient: [T.bubble, 1, 44, ['#c7ff7a', '#d99aff'], 0.12, 0.45], ambient2: [T.glow, 2, 24, ['#b8ff6a'], 0.09, 0.5] },
  fighting: { name: '노을 도장', sky: ['#331a3e', '#b84a44', '#ffcf90'], sun: ['#ffd890', 0.1, 5, [0.13, 0.1, -0.98]], cloud: [0.4, '#ffa878', '#6a2c42'],
    ground: [11, '#8a6450', '#ab8169', '#63422f'], fog: ['#d08d70', 11, 35], light: ['#a48c94', '#6c4a40', '#a47c54'], rim: '#ffd89c', pad: '#b07c55',
    props: [['torii', 3, 9, [-15, -11], [3.6, 4.6], ['#d8432e']], ['pillar', 14, 13, [-14, -6.5], [1.3, 2.5], ['#c08a66', '#a8755a']], ['mount', 6, 21, [-32, -26], [7, 11], ['#8c3f46', '#9c4c4c']], ['round', 14, 16, [-20, -13], [1.8, 3], ['#ff9fb4', '#ffb8c8']]],
    ambient: [T.petal, 3, 34, ['#ffc2d4', '#ffe1ea', '#ff9fbb'], 0.1, 0.8] },
  ghost: { name: '달빛 안개 숲', sky: ['#080820', '#2d2560', '#7564b8'], sun: ['#f1edff', 0.085, 7, [0.15, 0.15, -0.98]], moon: 1, cloud: [0.42, '#8a7cd0', '#1a1540'], star: 0.7,
    ground: [7, '#17142f', '#2f2856', '#8f7af0'], fog: ['#4e438c', 7.5, 26], light: ['#7a72aa', '#463c70', '#6e6a94'], rim: '#cfc4ff', pad: '#463f70',
    props: [['dead', 24, 15, [-20, -7], [2, 4.4], ['#231d40', '#2e2650']], ['lantern', 11, 10, [-12, -5.5], [1.1, 1.7], ['#4a4270']], ['pillar', 9, 12, [-14, -7], [0.8, 1.6], ['#5a5284']], ['mush', 10, 6, [-6, 3], [0.14, 0.3], ['#8f7af0', '#6ad0ff']]],
    ambient: [T.flameA, 2, 18, ['#8fb0ff', '#b08cff', '#7fe8ff'], 0.17, 0.5], ambient2: [T.glow, 3, 30, ['#a89cff'], 0.09, 0.25] },
  dark: { name: '붉은 달의 도시', sky: ['#05050d', '#1f1a34', '#702a48'], sun: ['#ff6a5a', 0.09, 6, [0.15, 0.15, -0.98]], moon: 1, cloud: [0.5, '#5a2c4a', '#100d1e'], star: 0.7,
    ground: [8, '#1b1b29', '#343147', '#c04a6a'], fog: ['#3a2342', 9, 30], light: ['#6e6a8c', '#453248', '#8a5058'], rim: '#ff9c94', pad: '#3f3d58',
    props: [['tower', 34, 20, [-28, -13], [3, 8], ['#16152a', '#1f1c36', '#120f20']], ['spire', 14, 14, [-14, -7], [1.2, 3], ['#22203a']], ['dead', 7, 10, [-11, -6], [1.6, 2.8], ['#1a1830']], ['rock', 22, 6, [-6, 3.4], [0.08, 0.24], ['#2e2c44']]],
    ambient: [T.ember, 0, 46, ['#ff7a6a', '#c86a8a', '#8a7aa8'], 0.06, 0.35] },
  steel: { name: '강철 기지', sky: ['#1d3350', '#5f80a0', '#ccdae4'], sun: ['#ffffff', 0.0, 6, [0.16, 0.12, -0.97]], cloud: [0.5, '#e4edf4', '#7690a8'],
    ground: [10, '#4c5b6a', '#74838f', '#7fd6ff'], fog: ['#a5b7c6', 11, 34], light: ['#a4b2c4', '#6c7884', '#98989a'], rim: '#eaf6ff', pad: '#8a99a7',
    props: [['tower', 24, 19, [-27, -14], [3, 7], ['#5d6f82', '#6c7f92', '#4d5e70']], ['pylon', 12, 15, [-18, -8], [2.4, 4], ['#76889a']], ['crate', 14, 10, [-11, -5], [0.5, 1.1], ['#8797a6', '#f0b04a', '#6b7c8c']]],
    ambient: [T.star4, 2, 30, ['#bfeaff', '#ffffff'], 0.1, 1.2] },
  fairy: { name: '솜사탕 동산', sky: ['#6f5ad0', '#d98cd8', '#ffe2f0'], sun: ['#fff0dc', 0.0, 6, [0.17, 0.14, -0.97]], cloud: [0.58, '#fff4fb', '#f0a8dc'], star: 0.4, rainbow: 0.75,
    ground: [0, '#b27aa2', '#d2a0c0', '#fff4fb'], fog: ['#f0c8e4', 10.5, 34], light: ['#ac9cc0', '#9c7c98', '#988880'], rim: '#ffffff', pad: '#d8accc',
    props: [['round', 26, 17, [-20, -9], [1.6, 3], ['#f07fbe', '#a884ee', '#74cdbc', '#f2ac72']], ['mount', 6, 21, [-32, -26], [6, 10], ['#a88adc', '#c090d8']], ['cloudp', 12, 17, [-22, -9], [1, 2], ['#ffffff', '#ffe6f5'], [0, 0.4]], ['crystal', 10, 10, [-10, -5], [0.5, 1.1], ['#ffb4ea', '#b9d6ff']], ['tuft', 140, 7, [-8, 3.6], [0.2, 0.38], ['#ffb4da', '#ffd9ee']], ['bloom', 40, 6, [-7, 3], [0.2, 0.34], ['#ffffff', '#ffe27a', '#c9a2ff']]],
    ambient: [T.star4, 2, 44, ['#ffffff', '#fff2a8', '#ffc6ee'], 0.13, 1], ambient2: [T.petal, 3, 20, ['#ffc6e6', '#ffffff'], 0.09, 0.5] },
};
export const BIOMES = B;

// ---- 소품 모양(면이 각진 저폴리) ------------------------------------------------
// 조각마다 색을 넣어 하나로 합친다. 색 'x'는 배치할 때 정하는 색으로 물든다.
const _s = V(0, 0, 0), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion();
function part(geo, x, y, z, o = {}) { return { geo, m: new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), V(o.sx || o.s || 1, o.sy || o.s || 1, o.sz || o.s || 1)), c: o.c || 'x', k: o.k == null ? 1 : o.k, e: o.e || 0, w: o.w || 0 }; }
function merge(parts) {
  const pos = [], col = [], tint = [], ext = []; const v = V(0, 0, 0);
  for (const p of parts) { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo, a = g.attributes.position, c = p.c === 'x' ? V(1, 1, 1) : rgb(p.c); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(p.m); pos.push(v.x, v.y, v.z); const j = p.k; col.push(c.x * j, c.y * j, c.z * j); tint.push(p.c === 'x' ? 1 : 0); ext.push(p.e, p.w); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1)); g.setAttribute('aExt', new THREE.Float32BufferAttribute(ext, 2)); return g;
}
function lumpy(geo, amt, f = 3.1) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amt * (Math.sin(x * f * 1.7 + y * f + 1.3) * Math.cos(z * f * 1.3 + y * f * 0.7)); p.setXYZ(i, x * k, y, z * k); } return geo; }
const cyl = (a, b, h, n = 6) => new THREE.CylinderGeometry(a, b, h, n), cone = (r, h, n = 7) => new THREE.ConeGeometry(r, h, n), ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const SHAPES = {
  pine: () => merge([part(cyl(0.05, 0.08, 0.3), 0, 0.12, 0, { c: '#7a5236' }), part(cone(0.36, 0.5), 0, 0.42, 0, { k: 0.8, w: 0.3 }), part(cone(0.29, 0.44), 0, 0.64, 0, { k: 0.93, w: 0.5, ry: 0.5 }), part(cone(0.2, 0.38), 0, 0.86, 0, { k: 1.08, w: 0.8, ry: 1 })]),
  round: () => merge([part(cyl(0.05, 0.085, 0.46), 0, 0.2, 0, { c: '#80583c' }), part(ico(0.3), 0, 0.62, 0, { k: 0.95, w: 0.5 }), part(ico(0.21), 0.2, 0.5, 0.08, { k: 0.84, w: 0.4 }), part(ico(0.2), -0.18, 0.53, 0.06, { k: 0.9, w: 0.4 }), part(ico(0.17), 0.03, 0.85, 0.02, { k: 1.12, w: 0.7 })]),
  mount: () => merge([part(lumpy(new THREE.ConeGeometry(0.75, 1, 9, 4), 0.13), 0, 0.5, 0), part(lumpy(new THREE.ConeGeometry(0.235, 0.31, 9, 1), 0.1), 0, 0.86, 0, { c: '#ffffff', k: 0.98 })]),
  volcano: () => merge([part(lumpy(new THREE.CylinderGeometry(0.15, 0.85, 0.82, 12, 5), 0.1), 0, 0.41, 0), part(cyl(0.142, 0.15, 0.022, 12), 0, 0.822, 0, { c: '#ff8a3a', e: 0.9 }), ...[[-0.05, 0.02, 0.34], [0.09, -0.03, 0.24], [0.02, 0.05, 0.16]].map(([x, l, h]) => part(box(0.016, h, 0.012), x + l, 0.8 - h * 0.5, 0.17 + h * 0.42, { c: '#ff6a20', e: 0.55, rx: -0.69, rz: l * 5 }))]),
  spire: () => merge([part(lumpy(new THREE.ConeGeometry(0.24, 1, 6, 3), 0.24, 4), 0, 0.5, 0), part(lumpy(new THREE.ConeGeometry(0.17, 0.62, 5, 2), 0.2, 5), 0.2, 0.3, 0.06, { k: 0.86, rz: -0.12 })]),
  rock: () => merge([part(lumpy(ico(0.55), 0.2, 4), 0, 0.26, 0, { sy: 0.8 })]),
  mesa: () => merge([part(lumpy(cyl(0.42, 0.5, 0.34, 9), 0.1), 0, 0.17, 0, { k: 0.86 }), part(lumpy(cyl(0.4, 0.42, 0.14, 9), 0.1), 0, 0.41, 0, { k: 1.16 }), part(lumpy(cyl(0.36, 0.4, 0.3, 9), 0.1), 0, 0.63, 0, { k: 0.95 }), part(lumpy(cyl(0.35, 0.36, 0.08, 9), 0.1), 0, 0.82, 0, { k: 1.24 })]),
  crystal: () => merge([part(cyl(0.13, 0.15, 0.62), 0, 0.3, 0, { e: 0.35 }), part(cone(0.13, 0.3, 6), 0, 0.76, 0, { e: 0.6, k: 1.12 }), part(cyl(0.08, 0.1, 0.36), 0.18, 0.18, 0.04, { rz: -0.42, e: 0.3, k: 0.9 }), part(cone(0.08, 0.2, 6), 0.29, 0.43, 0.04, { rz: -0.42, e: 0.5 }), part(cyl(0.07, 0.09, 0.3), -0.16, 0.15, 0.06, { rz: 0.5, e: 0.3, k: 0.85 }), part(cone(0.07, 0.18, 6), -0.27, 0.36, 0.06, { rz: 0.5, e: 0.5 })]),
  mush: () => merge([part(cyl(0.07, 0.11, 0.5, 8), 0, 0.25, 0, { c: '#f6ead2' }), part(new THREE.SphereGeometry(0.34, 10, 5, 0, TAU, 0, Math.PI / 2), 0, 0.46, 0, { sy: 0.85 }), part(cyl(0.33, 0.1, 0.06, 10), 0, 0.45, 0, { c: '#e8d6bc', k: 0.85 }), part(ico(0.055, 0), 0.13, 0.7, 0.13, { c: '#ffffff' }), part(ico(0.045, 0), -0.17, 0.63, 0.14, { c: '#ffffff' }), part(ico(0.05, 0), 0.0, 0.61, 0.28, { c: '#ffffff' })]),
  dead: () => merge([part(cyl(0.05, 0.1, 0.55), 0, 0.27, 0), part(cyl(0.03, 0.05, 0.42), 0.09, 0.68, 0, { rz: -0.42 }), part(cyl(0.018, 0.035, 0.36), -0.13, 0.66, 0.02, { rz: 0.7 }), part(cyl(0.012, 0.022, 0.26), 0.27, 0.86, 0, { rz: -0.9 }), part(cyl(0.012, 0.022, 0.24), 0.1, 0.95, 0.03, { rz: 0.35 }), part(cyl(0.01, 0.018, 0.2), -0.31, 0.79, 0.02, { rz: 0.1 })]),
  pillar: () => merge([part(box(0.34, 0.08, 0.34), 0, 0.04, 0, { k: 0.86 }), part(cyl(0.11, 0.125, 0.76, 9), 0, 0.46, 0), part(cyl(0.128, 0.128, 0.05, 9), 0, 0.3, 0, { k: 1.12 }), part(box(0.3, 0.09, 0.3), 0.02, 0.88, 0, { k: 1.1, rz: 0.06 })]),
  tower: () => { const p = [part(box(0.24, 1, 0.24), 0, 0.5, 0), part(box(0.16, 0.18, 0.16), 0, 1.08, 0, { k: 1.15 }), part(cyl(0.006, 0.012, 0.24, 4), 0, 1.28, 0, { k: 1.2 })]; for (let y = 0; y < 6; y++) for (let x = 0; x < 3; x++) if ((x * 5 + y * 3) % 4) p.push(part(box(0.034, 0.05, 0.012), -0.07 + x * 0.07, 0.24 + y * 0.12, 0.121, { c: (x + y) % 3 ? '#ffd98a' : '#a8e4ff', e: 0.9 })); return merge(p); },
  pylon: () => merge([part(cyl(0.035, 0.11, 0.82, 4), 0, 0.41, 0), part(box(0.44, 0.03, 0.03), 0, 0.62, 0, { k: 1.15 }), part(box(0.32, 0.03, 0.03), 0, 0.74, 0, { k: 1.15 }), part(new THREE.TorusGeometry(0.09, 0.018, 5, 12), 0, 0.84, 0, { rx: 1.57, k: 1.3 }), part(ico(0.075), 0, 0.93, 0, { c: '#ffe75a', e: 1.5 })]),
  isle: () => merge([part(new THREE.SphereGeometry(0.62, 11, 5, 0, TAU, 0, Math.PI / 2), 0, -0.02, 0, { sy: 0.28 }), part(new THREE.SphereGeometry(0.4, 9, 4, 0, TAU, 0, Math.PI / 2), -0.05, 0.08, 0, { sy: 0.42, c: '#6cc25a' }), part(cyl(0.022, 0.04, 0.5, 5), 0.06, 0.45, 0, { rz: -0.16, c: '#9a6f48' }), ...[0, 1, 2, 3, 4, 5].map((i) => part(cone(0.075, 0.4, 4), 0.1 + Math.cos(i * 1.047) * 0.17, 0.68, Math.sin(i * 1.047) * 0.17, { rz: -Math.cos(i * 1.047) * 1.85, rx: Math.sin(i * 1.047) * 1.85, sz: 0.35, c: '#43a355', k: 0.85 + (i % 2) * 0.25, w: 0.4 }))]),
  isle2: () => merge([part(lumpy(new THREE.ConeGeometry(0.92, 0.8, 11, 3), 0.26, 3.4), 0, -0.42, 0, { rx: Math.PI }), part(lumpy(new THREE.ConeGeometry(0.34, 0.6, 7, 2), 0.2), 0.34, -0.42, 0.1, { rx: Math.PI, k: 0.85 }), part(lumpy(cyl(0.94, 0.9, 0.13, 12), 0.12), 0, 0.03, 0, { c: '#7cc463' }), part(cone(0.17, 0.46, 6), -0.42, 0.3, 0.1, { c: '#3b8f52' }), part(cone(0.14, 0.36, 6), -0.16, 0.26, -0.2, { c: '#4aa05c' }), part(cone(0.2, 0.56, 6), 0.3, 0.36, -0.1, { c: '#348a4c' }), part(ico(0.13), 0.56, 0.16, 0.16, { c: '#5fb458' })]),
  cloudp: () => merge([part(ico(0.5, 2), 0, 0.3, 0, { sy: 0.72 }), part(ico(0.36, 2), 0.46, 0.2, 0.05, { sy: 0.7 }), part(ico(0.38, 2), -0.45, 0.22, 0.02, { sy: 0.72 }), part(ico(0.26, 2), 0.82, 0.11, 0, { sy: 0.65 }), part(ico(0.27, 2), -0.8, 0.12, 0, { sy: 0.65 })]),
  cactus: () => merge([part(cyl(0.12, 0.13, 0.9, 8), 0, 0.45, 0), part(new THREE.SphereGeometry(0.12, 8, 4, 0, TAU, 0, Math.PI / 2), 0, 0.9, 0), part(cyl(0.06, 0.06, 0.22, 6), 0.2, 0.46, 0, { rz: 1.57, k: 0.92 }), part(cyl(0.06, 0.06, 0.3, 6), 0.3, 0.6, 0, { k: 1.05 }), part(cyl(0.055, 0.055, 0.2, 6), -0.19, 0.6, 0, { rz: 1.57, k: 0.92 }), part(cyl(0.055, 0.055, 0.24, 6), -0.28, 0.71, 0, { k: 1.05 }), part(ico(0.06, 0), 0.02, 1.03, 0.04, { c: '#ff7aa8' })]),
  torii: () => merge([part(cyl(0.045, 0.055, 0.86, 8), -0.34, 0.43, 0), part(cyl(0.045, 0.055, 0.86, 8), 0.34, 0.43, 0), part(box(1.06, 0.07, 0.09), 0, 0.88, 0, { k: 0.95 }), part(box(1.18, 0.045, 0.13), 0, 0.94, 0, { c: '#3a2430' }), part(box(0.84, 0.05, 0.06), 0, 0.7, 0), part(box(0.06, 0.13, 0.05), 0, 0.79, 0, { c: '#ffd27a' })]),
  lantern: () => merge([part(cyl(0.025, 0.035, 0.76, 6), 0, 0.38, 0), part(box(0.24, 0.025, 0.025), 0.09, 0.75, 0), part(box(0.13, 0.17, 0.13), 0.18, 0.61, 0, { c: '#ffb04a', e: 0.55 }), part(cone(0.12, 0.07, 4), 0.18, 0.73, 0, { ry: 0.78, k: 0.8 })]),
  crate: () => merge([part(box(0.8, 0.8, 0.8), 0, 0.4, 0, { ry: 0.5 }), part(box(0.86, 0.09, 0.86), 0, 0.1, 0, { ry: 0.5, k: 0.7 }), part(box(0.86, 0.09, 0.86), 0, 0.7, 0, { ry: 0.5, k: 0.7 })]),
  tuft: () => { const pos = [], col = [], tint = [], ext = []; for (let i = 0; i < 5; i++) { const a = i * 1.26, x = Math.cos(a) * 0.16, z = Math.sin(a) * 0.16, dx = Math.cos(a + 1.57) * 0.075, dz = Math.sin(a + 1.57) * 0.075, h = 0.75 + (i % 3) * 0.16; pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x * 2.1, h, z * 2.1); col.push(0.62, 0.62, 0.62, 0.62, 0.62, 0.62, 1.2, 1.2, 1.2); tint.push(1, 1, 1); ext.push(0, 0, 0, 0, 0, 2.4); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1)); g.setAttribute('aExt', new THREE.Float32BufferAttribute(ext, 2)); return g; },
  bloom: () => merge([part(cyl(0.025, 0.03, 0.7, 4), 0, 0.35, 0, { c: '#4d9a46', w: 0.6 }), ...[0, 1, 2, 3, 4].map((i) => part(ico(0.17, 0), Math.cos(i * 1.257) * 0.2, 0.76, Math.sin(i * 1.257) * 0.2, { sy: 0.4, w: 1.2 })), part(ico(0.13, 0), 0, 0.8, 0, { sy: 0.6, c: '#ffc93a', w: 1.2 })]),
};
const EMISSIVE = new Set(['volcano', 'crystal', 'tower', 'pylon', 'lantern']), GRASSY = new Set(['tuft', 'bloom']);

const SKY_F = /* glsl */`
  uniform float uTime, uDim, uHalo, uStar, uMoon, uCloud, uAur, uRain, uStorm, uBolt; uniform sampler2D uNoise;
  uniform vec3 uTop, uMid, uHor, uSun, uSunC, uCloudC, uCloudS, uAurA, uAurB; uniform float uSunS; varying vec3 vD;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 d = normalize(vD); float h = d.y; float q = max(h, 0.0);
    vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.15, q)); c = mix(c, uTop, smoothstep(0.10, 0.44, q));
    float an = acos(clamp(dot(d, uSun), -1.0, 1.0));
    c += uSunC * (exp(-an * uHalo) * 0.5 + exp(-an * uHalo * 3.0) * 0.35);
    if (uStar > 0.0) { vec2 s = d.xy / (abs(d.z) + 0.2) * 34.0, id = floor(s); float r = hash(id); vec2 o = fract(s) - 0.5 - (vec2(hash(id + 7.0), hash(id + 3.0)) - 0.5) * 0.7; float st = smoothstep(0.13, 0.0, length(o)) * step(0.80, r); c += vec3(st * uStar * (0.55 + 0.45 * sin(uTime * (1.0 + r * 2.0) + r * 60.0)) * smoothstep(0.02, 0.16, q)); }
    if (uSunS > 0.0) { float disc = smoothstep(uSunS, uSunS * 0.95, an); vec2 mp = (d.xy - uSun.xy) / max(uSunS, 0.01); float cr = mix(1.0, 0.82 + 0.26 * texture2D(uNoise, mp * 0.16 + 0.4).r, uMoon); vec3 dc = mix(vec3(1.0), uSunC, 0.35 + 0.35 * uMoon) * cr; c = mix(c, mix(max(c, dc), dc, uMoon), disc); }
    if (uAur > 0.0) { float x = d.x / (abs(d.z) + 0.2); float w = texture2D(uNoise, vec2(x * 0.32 + uTime * 0.006, 0.2 + uTime * 0.004)).r; float y0 = 0.05 + w * 0.2, f = smoothstep(y0 - 0.03, y0 + 0.02, q) * exp(-(q - y0) * 9.0); float ry = 0.55 + 0.75 * texture2D(uNoise, vec2(x * 2.2 + w, uTime * 0.02)).g; c += mix(uAurA, uAurB, clamp((q - y0) * 6.0, 0.0, 1.0)) * f * ry * uAur; }
    if (uRain > 0.0) { float ra = length(vec2(d.x / -d.z + 0.16, (q + 0.12) * 1.05)); float k = (ra - 0.36) / 0.055; vec3 rb = clamp(abs(fract(vec3(0.0, 0.67, 0.33) + (1.0 - k) * 0.78) * 6.0 - 3.0) - 1.0, 0.0, 1.0); c += rb * smoothstep(0.0, 0.22, k) * smoothstep(1.0, 0.78, k) * uRain * 0.34 * step(d.z, 0.0); }
    vec2 cp = d.xz / (q + 0.14) * 0.115 + vec2(uTime * 0.007, 0.0);
    float n = texture2D(uNoise, cp).r * 0.62 + texture2D(uNoise, cp * 2.7 + 0.31).g * 0.38, n2 = texture2D(uNoise, cp + uSun.xz * 0.03 + vec2(0.0, 0.022)).r;
    float cv = smoothstep(0.96 - uCloud, 1.2 - uCloud, n) * smoothstep(0.015, 0.16, q);
    vec3 cc = mix(uCloudS, uCloudC, clamp(0.55 + (n - n2) * 3.4 + (n - 0.5) * 0.5, 0.0, 1.0)) + uSunC * exp(-an * 3.0) * 0.2;
    c = mix(c, cc + vec3(0.75, 0.7, 1.0) * uBolt * smoothstep(0.35, 0.8, n), cv * 0.93); c += vec3(0.32, 0.28, 0.5) * uBolt * (1.0 - cv);
    float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    gl_FragColor = vec4(mix(c, uHor, smoothstep(0.02, -0.05, h)) * uDim + dn / 200.0, 1.0);
  }`;

const GROUND_F = GLSL_ENV + /* glsl */`
  uniform vec3 uA, uB, uC, uSkyM; uniform float uPat; uniform vec4 uPads, uShock[2]; varying vec3 vW;
  float line(float d, float w) { return smoothstep(w, 0.0, abs(d)); }
  void main() {
    vec2 w = vW.xz, w0 = w; float t = uTime, D = length(cameraPosition - vW), sh = 0.0, sl = 0.0;
    for (int i = 0; i < 2; i++) { vec2 d = w0 - uShock[i].xy; float L = length(d) + 0.001, q = (L - uShock[i].z * 10.0) / 1.1, k = uShock[i].w * exp(-q * q) / (1.0 + L * 0.2); sh += k; sl -= q * k; w += d / L * q * k * 0.3; }
    float n = texture2D(uNoise, w * 0.045).r, m = texture2D(uNoise, w * 0.15 + 0.4).g, f = texture2D(uNoise, w * 0.62).g; vec4 cl = texture2D(uNoise, w * (uPat > 1.5 && uPat < 2.5 ? 0.125 : 0.155) + 0.2);
    float d1 = length(w0 - uPads.xy), d2 = length(w0 - uPads.zw), dp = min(d1, d2);
    vec3 a = uA, e = vec3(0.0), nr = vec3(0.0, 1.0, 0.0), v = normalize(cameraPosition - vW); float fr = pow(clamp(1.0 - v.y, 0.0, 1.0), 3.0), ao = 1.0;
    if (uPat < 0.5) {            // 풀밭
      a = mix(uA, uB, smoothstep(0.3, 0.72, n * 0.65 + m * 0.35)) * (0.84 + 0.34 * f); a = mix(a, uC, smoothstep(0.86, 0.93, texture2D(uNoise, w * 0.8 + 0.7).g) * 0.55 * smoothstep(16.0, 7.0, D));
    } else if (uPat < 1.5) {     // 모래 물결
      float s = sin((w.x * 0.55 + w.y * 1.5 + n * 5.0) * 4.2); a = mix(uA, uB, 0.5 + 0.38 * s * smoothstep(26.0, 8.0, D) + (m - 0.5) * 0.7); a = mix(a, uC, smoothstep(0.62, 0.85, n) * 0.35); a *= 0.93 + 0.14 * f;
    } else if (uPat < 2.5) {     // 용암 균열
      a = mix(uA, uB, m) * (0.72 + 0.55 * f); float k = smoothstep(0.13, 0.01, cl.b + (n - 0.42) * 0.42), pu = 0.7 + 0.3 * sin(t * 1.3 + n * 14.0); e = mix(uC, vec3(1.0, 0.8, 0.35), smoothstep(0.6, 1.0, k) * 0.8) * k * pu * 0.85 + uC * smoothstep(0.4, 0.0, cl.b + (n - 0.42) * 0.42) * 0.13 * pu;
    } else if (uPat < 3.5) {     // 바다
      vec2 q = w + (vec2(m, n) - 0.5) * 0.6; float a1 = texture2D(uNoise, q * 0.09 + vec2(t * 0.012, t * 0.018)).r, b1 = texture2D(uNoise, q * 0.17 - vec2(t * 0.02, t * 0.011)).g;
      float wv = a1 + b1, ca = smoothstep(0.3, 0.0, texture2D(uNoise, q * 0.21 + vec2(a1, b1) * 0.2 + t * 0.012).b); a = mix(uA, uB, smoothstep(0.72, 1.3, wv)); a = mix(a, uSkyM, fr * 0.5);
      e = uC * (ca * ca * 0.2 * smoothstep(22.0, 6.0, D) + pow(smoothstep(1.24, 1.6, wv), 2.0) * 0.4);
      float fo = smoothstep(0.3, 0.0, abs(dp - 1.52 - 0.09 * sin(t * 1.7) - (m - 0.5) * 0.45)) * (0.45 + 0.7 * f) + smoothstep(0.12, 0.0, abs(dp - 2.05 - 0.16 * sin(t * 1.1 + 1.0) - (n - 0.5) * 0.6)) * 0.35; e += uC * fo * 0.65 * uDim;
    } else if (uPat < 4.5) {     // 얼음판
      a = mix(uA, uB, smoothstep(0.34, 0.6, n * 0.7 + m * 0.3)); float k = smoothstep(0.09, 0.0, cl.b) * smoothstep(0.6, 0.4, n); a = mix(a, uC, (1.0 - smoothstep(0.34, 0.6, n)) * 0.45 * cl.a); a += k * 0.3; a = mix(a, uSkyM * 1.1, fr * 0.45 * (1.0 - smoothstep(0.4, 0.62, n))); e = vec3(1.0) * step(0.93, f) * 0.35 * (0.5 + 0.5 * sin(t * 3.0 + n * 90.0));
    } else if (uPat < 5.5) {     // 회로 바닥
      a = mix(uA, uB, 0.4 * m + 0.3); vec2 g = abs(fract(w * 0.85) - 0.5); float gl = max(line(g.x - 0.5, 0.045), line(g.y - 0.5, 0.045)); vec2 id = floor(w * 0.85); float pu = pow(max(0.5 + 0.5 * sin(t * 2.2 - length(w) * 1.1), 0.0), 6.0);
      e = uC * gl * (0.16 + 0.95 * pu) * smoothstep(26.0, 6.0, D); a *= 0.82 + 0.3 * step(0.5, fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5));
    } else if (uPat < 6.5) {     // 구름 바닥
      float a1 = texture2D(uNoise, w * 0.05 + t * 0.004).r, b1 = texture2D(uNoise, w * 0.13 - t * 0.006).g; a = mix(uC, uB, smoothstep(0.32, 0.72, a1 * 0.6 + b1 * 0.4)); a = mix(a, uA, 0.25);
    } else if (uPat < 7.5) {     // 몽환 공간
      float a1 = texture2D(uNoise, w * 0.05 + vec2(t * 0.007, 0.0)).r, b1 = texture2D(uNoise, w * 0.11 - vec2(0.0, t * 0.01)).g; a = mix(uA, uB, a1) * (0.8 + 0.4 * b1); a = mix(a, uSkyM, fr * 0.55);
      float r = length(w - vec2(0.0, -0.5)); e = uC * (line(fract(r * 0.42 - t * 0.055) - 0.5, 0.045) * 0.3 * smoothstep(15.0, 3.0, r) + smoothstep(0.6, 0.85, a1 * b1 * 1.75) * 0.22);
    } else if (uPat < 8.5) {     // 바위 바닥
      a = mix(uA, uB, cl.a * 0.55 + m * 0.45) * (0.8 + 0.4 * f); a *= 1.0 - 0.42 * smoothstep(0.11, 0.0, cl.b);
    } else if (uPat < 9.5) {     // 독 늪
      a = mix(uA, uB, m) * (0.8 + 0.4 * f); float pl = smoothstep(0.52, 0.56, n + (m - 0.5) * 0.12), hl = smoothstep(0.62, 0.72, texture2D(uNoise, w * 0.2 + t * 0.012).g); vec3 pc = mix(uC * 0.55, uC, texture2D(uNoise, w * 0.11 + t * 0.01).g); a = mix(a, pc * 0.7, pl); e = pc * pl * (0.4 + hl * 0.5); e += uC * line(n + (m - 0.5) * 0.12 - 0.53, 0.02) * 0.5;
    } else if (uPat < 10.5) {    // 강철 바닥
      vec2 g = w * vec2(0.42, 0.42), id = floor(g), q = abs(fract(g) - 0.5); a = mix(uA, uB, 0.35 + 0.4 * fract(sin(dot(id, vec2(41.3, 17.9))) * 9437.1) + (texture2D(uNoise, w * vec2(0.05, 0.9)).g - 0.5) * 0.35); a *= 1.0 - 0.5 * max(line(q.x - 0.5, 0.03), line(q.y - 0.5, 0.03)); a += 0.18 * smoothstep(0.045, 0.02, length(q - 0.42)); a = mix(a, uSkyM, fr * 0.4); e = uC * line(abs(w.x) - 3.4, 0.05) * (0.5 + 0.5 * sin(t * 3.0 - w.y * 1.4)) * 0.9;
    } else {                     // 돌타일 마당
      vec2 g = w * 0.62; g.x += 0.5 * mod(floor(g.y), 2.0); vec2 id = floor(g), q = abs(fract(g) - 0.5); a = mix(uA, uB, fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5) * 0.6 + m * 0.4) * (0.86 + 0.24 * f); a = mix(a, uC, max(line(q.x - 0.5, 0.045), line(q.y - 0.5, 0.045)) * 0.75);
    }
    ao = mix(1.0, smoothstep(1.05, 1.85, dp), uPat > 2.5 && uPat < 3.5 ? 0.25 : 0.55);
    vec3 c = a * ao * (envLight(nr) * uDim + fxLight(vW, nr)) * max(1.0 + sl * 0.9, 0.3) + e * (mix(1.0, uDim, 0.55) + sh * 1.7) + mix(uC, vec3(1.0), 0.4) * sh * 0.17;
    gl_FragColor = vec4(fog(c, D), 1.0);
  }`;

export class Stage {
  constructor(scene3, atlas, pads) {
    this.root = new THREE.Group(); scene3.add(this.root); this.key = null; this.sets = {}; this.geo = {}; this.atlas = atlas; this.density = 1; this.boltT = 3; this.bolt = 0; this.say = () => {};
    const v3 = () => ({ value: V(0, 0, 0) }), f = (v) => ({ value: v });
    // 하늘
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(60, 28, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { uTime: U.uTime, uNoise: U.uNoise, uDim: U.uDim, uTop: v3(), uMid: v3(), uHor: v3(), uSun: v3(), uSunC: v3(), uCloudC: v3(), uCloudS: v3(), uAurA: v3(), uAurB: v3(), uSunS: f(0.05), uHalo: f(4), uStar: f(0), uMoon: f(0), uCloud: f(0.5), uAur: f(0), uRain: f(0), uStorm: f(0), uBolt: f(0) },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p; }', fragmentShader: SKY_F }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -100; this.root.add(this.sky);
    // 지형
    const gu = envUniforms(); Object.assign(gu, { uA: v3(), uB: v3(), uC: v3(), uSkyM: v3(), uPat: f(0), uShock: U.uShock, uPads: { value: new THREE.Vector4(pads[0].x, pads[0].z, pads[1].x, pads[1].z) } });
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(48, 40), new THREE.ShaderMaterial({ uniforms: gu, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: GROUND_F }));
    this.ground.rotation.x = -Math.PI / 2; this.ground.renderOrder = -50; this.root.add(this.ground);
    // 발판
    this.pads = pads.map((p, i) => this._pad(p, i ? 1 : 1.15));
    // 햇살 줄기
    this._initRays();
  }

  _pad(p, k) {
    const R = PAD_R, H = PAD_Y, prof = [[0, H], [R * 0.93, H], [R * 0.985, H - 0.035], [R * 1.02, H * 0.55], [R * 1.12, H * 0.42], [R * 1.17, 0.0], [R * 1.17, -0.05]].map((q) => new THREE.Vector2(q[0], q[1])).reverse();
    const u = envUniforms(); Object.assign(u, { uBase: { value: V(0.6, 0.6, 0.6) }, uGlow: { value: V(1, 1, 1) }, uPulse: { value: 0 }, uR: { value: R }, uGlowPass: U.uGlowPass });
    const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 56), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vW, vL, vN; void main(){ vL = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: GLSL_ENV + /* glsl */`
        uniform vec3 uBase, uGlow; uniform float uPulse, uR, uGlowPass; varying vec3 vW, vL, vN;
        float ln(float d, float w) { return smoothstep(w, w * 0.3, abs(d)); }
        void main() {
          vec2 p = vL.xz / uR; float r = length(p); vec3 n = normalize(vN); n = faceforward(n, normalize(vW - cameraPosition), n); float top = smoothstep(0.7, 0.95, n.y) * step(r, 0.95);
          vec4 t = texture2D(uNoise, vL.xz * 0.21 + 0.1); vec3 a = uBase * (0.8 + 0.36 * t.g) * (1.0 - 0.25 * smoothstep(0.09, 0.0, t.b) * top) * mix(0.72, 1.0, top);
          a = mix(a, uBase * 1.22, ln(r - 0.955, 0.04)); a *= 1.0 - 0.34 * smoothstep(0.62, 0.0, r) * top;
          float L = ln(r - 0.86, 0.028) + ln(r - 0.29, 0.026) + ln(p.y, 0.017) * step(0.31, r) * step(r, 0.84) + ln(r - 0.16, 0.02) * 0.7;
          float k = (0.62 + 0.18 * sin(uTime * 2.0 - r * 5.0) + uPulse * 1.6), side = (1.0 - top) * ln(vL.y - 0.15, 0.022);
          vec3 e = uGlow * (min(L, 1.0) * top + side) * k + uGlow * uPulse * 0.3 * smoothstep(1.0, 0.2, r) * top;
          vec3 c = shade(a, vW, n) + e;
          gl_FragColor = vec4(mix(fog(c, length(cameraPosition - vW)), e, uGlowPass), 1.0);
        }` }));
    m.position.set(p.x, 0, p.z); m.scale.set(k, 1, k); m.renderOrder = -10; m.layers.enable(GLOW_LAYER); this.root.add(m); return { mesh: m, u, pulse: 0, x: p.x, z: p.z, k };
  }
  // 그 자리의 땅 높이(발판 위는 높고, 가장자리에서 들판으로 내려간다)
  floor(x, z) { let y = 0.02; for (const p of this.pads) y = Math.max(y, PAD_Y * (1 - smooth(1.16, 1.5, Math.hypot(x - p.x, z - p.z) / p.k))); return y; }
  padColor(i, c) { this.pads[i].u.uGlow.value.copy(rgb(c)); }
  padPulse(i, v) { this.pads[i].pulse = Math.max(this.pads[i].pulse, v); }

  _initRays() {
    const n = 4, pos = [], uv = [], ix = [];
    for (let i = 0; i < n; i++) { const x = -4.6 + i * 2.9, z = -8 - (i % 2) * 2.5, w = 1.5 + (i % 2) * 0.8, b = i * 4; pos.push(x - w * 0.55 + 4.2, 10, z, x + w * 0.55 + 4.2, 10, z, x - w - 0.6, -0.3, z + 1.2, x + w - 0.6, -0.3, z + 1.2); uv.push(0, 1, 1, 1, 0, 0, 1, 0); ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.rays = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...FX_BLEND, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uDim: U.uDim, uCol: { value: V(1, 1, 0.8) }, uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vX; void main(){ vUv = uv; vX = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime, uA, uDim; uniform vec3 uCol; uniform sampler2D uNoise; varying vec2 vUv; varying float vX; void main(){ float n = texture2D(uNoise, vec2(vUv.x * 0.07 + vX * 0.31, uTime * 0.01)).r; float e = sin(vUv.x * 3.14159); e *= e * smoothstep(0.0, 0.6, vUv.y); gl_FragColor = vec4(uCol * e * (0.35 + 0.65 * smoothstep(0.3, 0.7, n)) * uA * uDim, 0.0); }' }));
    this.rays.frustumCulled = false; this.rays.renderOrder = 1; this.rays.visible = false; this.root.add(this.rays);
  }

  _propMat() {
    if (this._pm) return this._pm; const u = envUniforms(); u.uGlowPass = U.uGlowPass; u.uWind = U.uWind; u.uShock = U.uShock;
    this._pm = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec3 aCol; attribute float aTint; attribute vec2 aExt; uniform float uTime; uniform vec2 uWind; uniform vec4 uShock[2]; varying vec3 vW, vC; varying float vE;
        void main() {
          vec4 w = instanceMatrix * vec4(position, 1.0); vec2 b = instanceMatrix[3].xz; float sy = length(instanceMatrix[1].xyz), s = aExt.y * sy * 0.05, nr = 0.7 + sy * 0.75;
          w.xyz = mix(instanceMatrix[3].xyz, w.xyz, smoothstep(nr, nr * 1.9, distance(cameraPosition.xz, b)));                                              // 카메라 바로 앞을 가리는 풀과 나무는 작아져서 비켜 준다
          float gu = (0.22 + uWind.x) * smoothstep(-0.5, 1.2, sin(b.x * 0.42 + b.y * 0.2 - uWind.y) + 0.3 * sin(b.y * 1.3 + b.x * 0.7));                         // 들판을 훑고 지나가는 바람
          w.x += (sin(uTime * 1.5 + w.z * 0.7 + w.x * 0.9) * (1.0 + gu) + gu * 2.6) * s; w.z += (cos(uTime * 1.1 + w.x * 0.8) * 0.5 + gu * 0.6) * s;
          for (int i = 0; i < 2; i++) { vec2 d = b - uShock[i].xy; float L = length(d) + 0.001, q = (L - uShock[i].z * 10.0) / 1.6, k = uShock[i].w * exp(-q * q) / (1.0 + L * 0.13); w.xz += d / L * k * aExt.y * min(sy, 1.3) * 0.34; w.y += HOP; }   // 충격파: 풀과 나무는 밀려 눕고 작은 돌은 튀어 오른다
          vW = w.xyz; vC = aCol * mix(vec3(1.0), instanceColor, aTint); vE = aExt.x; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: GLSL_ENV + 'uniform float uGlowPass; varying vec3 vW, vC; varying float vE; void main(){ vec3 n = faceN(vW); vec3 c = shade(vC, vW, n) + vC * vE * mix(1.0, uDim, 0.4); float D = length(cameraPosition - vW); gl_FragColor = vec4(mix(fog(c, D), vC * vE * (1.0 - smoothstep(uFogRange.x, uFogRange.y, D) * 0.6), uGlowPass), 1.0); }' });
    // 풀·꽃은 가늘어서 면 방향으로 음영을 주면 지저분하다 → 위쪽 법선으로 통일
    const vs = this._pm.vertexShader; this._pm.vertexShader = vs.replace('HOP', 'k * 0.26 * (1.0 - smoothstep(0.25, 1.3, sy))');
    this._gm = this._pm.clone(); this._gm.uniforms = u; this._gm.vertexShader = vs.replace('HOP', '0.0'); this._gm.fragmentShader = GLSL_ENV + 'uniform float uGlowPass; varying vec3 vW, vC; varying float vE; void main(){ gl_FragColor = vec4(fog(shade(vC, vW, vec3(0.0, 1.0, 0.0)), length(cameraPosition - vW)), 1.0); }';
    return this._pm;
  }
  _build(key) {
    const b = B[key], g = new THREE.Group(), pads = this.ground.material.uniforms.uPads.value; const spots = (g.userData.spots = {}); let s = 0; for (const ch of key) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
    let s2 = (s ^ 0x5bd1e995) >>> 0; const R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, Q = () => { s2 = (Math.imul(s2, 1664525) + 1013904223) >>> 0; return s2 / 4294967296; }; const mat = this._propMat(), dm = new THREE.Object3D(), c = new THREE.Color();
    for (const [kind, n, xr, zr, sr, cols, yr] of b.props) {
      const geo = this.geo[kind] || (this.geo[kind] = SHAPES[kind]()); const near = zr[1] > 0, far = !near && n > 1 ? Math.ceil(n * 0.7) : 0, im = new THREE.InstancedMesh(geo, GRASSY.has(kind) ? this._gm : mat, n + far); let k = 0;
      for (let i = 0; i < n; i++) {
        let x = 0, z = 0, sc = 0, ok = false; for (let t = 0; t < 14 && !ok; t++) { z = lerp(zr[0], zr[1], R()); x = (R() * 2 - 1) * xr; sc = lerp(sr[0], sr[1], R()); const p1 = Math.hypot(x - pads.x, z - pads.y), p2 = Math.hypot(x - pads.z, z - pads.w); ok = p1 > 1.7 && p2 > 1.7 && (near || !yr || Math.abs(x) > 0.6 || z < -9) && !(z > 1.6 && Math.abs(x) < 2.2); }
        if (!ok) continue; dm.position.set(x, yr ? lerp(yr[0], yr[1], R()) : -0.02, z); dm.rotation.set(kind === 'rock' ? R() * 0.6 : 0, kind === 'tower' || kind === 'torii' ? (R() - 0.5) * 0.5 : R() * TAU, 0); dm.scale.set(sc * (0.85 + R() * 0.3), sc * (0.85 + R() * 0.35), sc * (0.85 + R() * 0.3)); if (kind === 'torii') dm.position.x = (i - (n - 1) / 2) * 6.2 + 0.8; dm.updateMatrix(); im.setMatrixAt(k, dm.matrix);
        if (kind === 'volcano') spots.vent = [V(x, dm.scale.y * 0.83, z)]; else if (kind === 'pylon') (spots.mast = spots.mast || []).push(V(x, dm.scale.y * 0.95, z));
        const q = rgb(cols[Math.floor(R() * cols.length)]), l = 0.9 + R() * 0.2; c.r = q.x * l; c.g = q.y * l; c.b = q.z * l; im.setColorAt(k, c); k++;
      }
      const front = k; for (let i = 0; i < far; i++) {              // 반대편을 비추는 장면에서 보이는 뒤쪽 풍경(평소에는 그리지 않는다)
        const z = 13 - zr[1] * 0.55 + (zr[1] - zr[0]) * Q(), x = (Q() * 2 - 1) * xr * 1.1, sc = lerp(sr[0], sr[1], Q()); dm.position.set(x, yr ? lerp(yr[0], yr[1], Q()) : -0.02, z); dm.rotation.set(0, kind === 'tower' || kind === 'torii' ? Math.PI + (Q() - 0.5) * 0.5 : Q() * TAU, 0); dm.scale.setScalar(sc * (0.9 + Q() * 0.25)); dm.updateMatrix(); im.setMatrixAt(k, dm.matrix); const q = rgb(cols[Math.floor(Q() * cols.length)]), l = 0.9 + Q() * 0.2; c.r = q.x * l; c.g = q.y * l; c.b = q.z * l; im.setColorAt(k, c); k++;
      }
      im.userData = { front, all: k }; im.count = front; im.frustumCulled = false; im.renderOrder = -40; if (EMISSIVE.has(kind)) im.layers.enable(GLOW_LAYER); g.add(im);
    }
    for (const a of [b.ambient, b.ambient2]) if (a) g.add(this._ambient(a));
    this.root.add(g); g.visible = false; return g;
  }
  _ambient([tile, kind, n, cols, size, speed]) {
    const pos = new Float32Array(n * 3), sd = new Float32Array(n * 4), cl = new Float32Array(n * 3); for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) sd[i * 4 + k] = Math.random(); const c = rgb(cols[i % cols.length]); cl.set([c.x, c.y, c.z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(sd, 4)); g.setAttribute('aC', new THREE.BufferAttribute(cl, 3));
    const shaped = tile === T.leaf || tile === T.petal || tile === T.feather || tile === T.snow || tile === T.bubble;
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ ...FX_BLEND, depthTest: true, uniforms: { uTime: U.uTime, uAtlas: { value: this.atlas }, uDim: U.uDim, uKind: { value: kind }, uSize: { value: size }, uSpeed: { value: speed }, uH: this.uH || (this.uH = { value: 800 }), uTile: { value: tile }, uPush: this.uPush || (this.uPush = { value: 0 }), uAdd: { value: shaped ? 0 : 1 }, uGlowPass: U.uGlowPass },
      vertexShader: /* glsl */`
        attribute vec4 aS; attribute vec3 aC; uniform float uTime, uKind, uSize, uSpeed, uH, uTile, uPush; varying vec3 vC; varying float vA, vR, vF;
        void main() {
          float t = uTime * uSpeed, sp = 0.55 + aS.w * 0.9; vec3 p = vec3((aS.x - 0.5) * 13.0, aS.y * 6.6, mix(-10.0, 4.6, aS.z)); float a = 1.0;
          if (uKind < 0.5) { p.y = mod(p.y - t * sp, 6.6); p.x += sin(t * 0.9 + aS.w * 20.0) * 0.55; }
          else if (uKind < 1.5) { p.y = mod(p.y + t * sp, 6.6); p.x += sin(t * 1.4 + aS.w * 20.0) * 0.35; a = 1.0 - p.y / 6.6; }
          else if (uKind < 2.5) { p += vec3(sin(t * 0.7 + aS.w * 30.0), cos(t * 0.6 + aS.x * 30.0) * 0.55, sin(t * 0.5 + aS.y * 30.0)) * 0.95; a = 0.35 + 0.65 * pow(max(0.5 + 0.5 * sin(t * 2.0 * sp + aS.w * 40.0), 0.0), 2.0); }
          else { p.x = mod(p.x + 6.5 + t * sp, 13.0) - 6.5; p.y = mod(p.y - t * sp * 0.28, 6.6) + sin(t * 0.9 + aS.w * 20.0) * 0.25; }
          p.x = mod(p.x + 6.5 + uPush * sp, 13.0) - 6.5; a *= 1.0 - smoothstep(5.6, 6.5, abs(p.x));
          vA = a * smoothstep(0.0, 0.5, p.y) * (1.0 - smoothstep(5.6, 6.6, p.y)); vC = aC; vR = uTile > 28.5 && uTile < 29.5 ? 0.12 : aS.w * 6.28 + t * (aS.x - 0.5) * 3.0; vF = 0.35 + 0.65 * abs(cos(t * 1.7 + aS.y * 20.0));
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, uSize * (0.6 + 0.8 * aS.y) * uH * projectionMatrix[1][1] / -mv.z);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uAtlas; uniform float uTile, uAdd, uDim, uGlowPass; varying vec3 vC; varying float vA, vR, vF;
        void main() { vec2 q = (gl_PointCoord - 0.5) * 2.0; float c = cos(vR), s = sin(vR); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); if (uAdd < 0.5) q.y /= vF; if (max(abs(q.x), abs(q.y)) > 1.0) discard; vec2 uv = q * 0.5 + 0.5; vec4 t = texture2D(uAtlas, vec2((mod(uTile, 8.0) + uv.x) / 8.0, 1.0 - (floor(uTile / 8.0) + uv.y) / 4.0)); vec3 k = t.rgb * vC * vA * mix(uDim, 1.0, uAdd); gl_FragColor = vec4(k * mix(1.0, uAdd, uGlowPass), t.a * vA * (1.0 - uAdd)); }` }));
    m.frustumCulled = false; m.renderOrder = 12; if (!shaped) m.layers.enable(GLOW_LAYER); return m;
  }

  // 장소 바꾸기(값은 즉시 적용 — 화면 전환은 scene이 어둡게 했다가 밝히며 처리)
  set(key) {
    if (!B[key]) key = 'normal'; if (this.key === key) return; const b = B[key]; if (this.key) this.sets[this.key].visible = false; this.key = key; (this.sets[key] || (this.sets[key] = this._build(key))).visible = true;
    const u = this.sky.material.uniforms, C = (k, v) => u[k].value.copy(rgb(v)); C('uTop', b.sky[0]); C('uMid', b.sky[1]); C('uHor', b.sky[2]); C('uSunC', b.sun[0]); u.uSunS.value = b.sun[1]; u.uHalo.value = b.sun[2]; u.uSun.value.set(...b.sun[3]).normalize(); C('uCloudC', b.cloud[1]); C('uCloudS', b.cloud[2]); u.uCloud.value = b.cloud[0]; u.uStar.value = b.star || 0; u.uMoon.value = b.moon || 0; u.uRain.value = b.rainbow || 0; u.uStorm.value = b.storm || 0; u.uAur.value = b.aurora ? b.aurora[0] : 0; if (b.aurora) { C('uAurA', b.aurora[1]); C('uAurB', b.aurora[2]); }
    const g = this.ground.material.uniforms; g.uPat.value = b.ground[0]; g.uA.value.copy(rgb(b.ground[1])); g.uB.value.copy(rgb(b.ground[2])); g.uC.value.copy(rgb(b.ground[3])); g.uSkyM.value.copy(rgb(b.sky[1]));
    U.uFogCol.value.copy(rgb(b.fog[0])); U.uFogRange.value.set(b.fog[1], b.fog[2]); U.uHemiSky.value.copy(rgb(b.light[0])); U.uHemiGnd.value.copy(rgb(b.light[1])); U.uSunCol.value.copy(rgb(b.light[2])); U.uSunDir.value.set(b.sun[3][0] * 1.4, 0.8, 0.55).normalize();
    for (const p of this.pads) p.u.uBase.value.copy(rgb(b.pad)); this.rays.visible = !!b.rays; this.rays.material.uniforms.uA.value = (b.rays || 0) * 0.42; this.rays.material.uniforms.uCol.value.copy(rgb(b.sun[0])); this.rim = rgb(b.rim); this.biome = b; b.key = key; b.leafs = LEAFS[key]; this.evT = 5 + Math.random() * 5; for (const s of U.uShock.value) s.w = 0;
  }
  // 뒤쪽 풍경을 그릴지(카메라가 반대편을 볼 때만)
  behind(on) { if (this._behind === on && this._bKey === this.key) return; this._behind = on; this._bKey = this.key; for (const o of this.sets[this.key].children) if (o.isInstancedMesh) o.count = on ? o.userData.all : o.userData.front; }
  // 시작할 때 잠깐: 첫 장소에 없는 빛줄기, 빛나는 소품·입자도 그려서 셰이더를 미리 준비한다(투명해서 보이지 않음)
  warm(on) {
    const list = on ? (this._warm = this.sets[this.key].children.map((o) => [o, o.layers.mask])) : this._warm || []; for (const [o, m] of list) if (!on) o.layers.mask = m; else if (o.material !== this._gm) o.layers.enable(GLOW_LAYER);
    this.rays.visible = on || !!this.biome.rays;
  }
  // 지금 화면에 보이는 화산·송전탑 가운데 하나
  spot(name) { const a = (this.sets[this.key].userData.spots[name] || []).filter((p) => { _s.copy(p).project(this.fx.cam); return Math.abs(_s.x) < 0.96 && _s.y < 0.86; }); return a[Math.floor(Math.random() * a.length)]; }
  // 땅을 타고 퍼지는 충격파
  wave(p, k) { const s = U.uShock.value[(this._si = 1 - (this._si || 0))]; s.set(p.x, p.z, 0, k); }
  // 공격이 꽂힌 자리(발밑 p)의 땅과 주변이 반응한다. big: 필살기
  impact(p, k, big, calm) {
    if (!this.fx) return; k = Math.min(1.5, k); const w = (big ? 1.7 : 1) * k * (calm ? 0.35 : 1); this.wave(p, w); if (big) this.fx.after(0.17, () => this.wave(p, w * 0.6)); kick(this.fx, this.biome, p, k, big); if (big) rain(this.fx, this.biome, this);
  }
  update(dt, calm) {
    for (const s of U.uShock.value) if (s.w > 0) { s.z += dt; if (s.z > 2.8) s.w = 0; }
    // 바람: 평소엔 잔잔히, 돌풍 때는 세게(부풀었다 잦아든다)
    this.blow = Math.max(0, (this.blow || 0) - dt / 3.2); const bw = Math.sin(Math.min(1, this.blow) * Math.PI), W = U.uWind.value; W.x += (bw * 1.25 - W.x) * (1 - Math.exp(-dt * 3)); W.y += dt * (0.9 + W.x * 2.6); if (this.uPush) this.uPush.value += dt * W.x * 2.4;
    if (!calm && this.fx && (this.evT -= dt) < 0) { if (U.uDim.value > 0.92) { this.evT = 9 + Math.random() * 7; weather(this.fx, this); } else this.evT = 1.2; }        // 전투로 어두울 때는 미룬다
    for (const p of this.pads) { p.pulse = Math.max(0, p.pulse - dt * 1.8); p.u.uPulse.value = p.pulse; }
    // 먹구름 속 번개: 8초에 한 번 정도, 한 번만 부드럽게 밝아진다(연속 깜빡임 없음)
    if (this.biome && this.biome.storm && !calm) { this.boltT -= dt; if (this.boltT < 0) { this.boltT = 6 + Math.random() * 5; this.bolt = 1; } } this.bolt = Math.max(0, this.bolt - dt * 1.6); this.sky.material.uniforms.uBolt.value = this.bolt * this.bolt * 0.7;
  }
}
