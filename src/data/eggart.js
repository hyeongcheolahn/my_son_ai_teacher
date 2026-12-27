// 포켓몬 알 그림(직접 그린 SVG). 무늬 색은 태어날 포켓몬의 타입, crack은 금이 간 정도(0~3).
const SPOT = { normal: '#c8a877', fire: '#ff7440', water: '#4aa0ff', grass: '#67c64c', electric: '#ffc828', ice: '#78d8ea', psychic: '#ff78ac', rock: '#b0925c', fighting: '#d95c49', fairy: '#f796c2' };
const EGG = 'M50 5C70 5 87 38 87 60C87 82 71 95 50 95C29 95 13 82 13 60C13 38 30 5 50 5Z';
const CRACK = [
  '',
  'M59 9L54 19L62 26L56 35M62 26L70 29',
  'M59 9L54 19L62 26L56 35M62 26L70 29M14 51L24 44L31 53L41 44L49 53M31 53L28 62',
  'M59 9L54 19L62 26L56 35M62 26L70 29M14 51L24 44L31 53L41 44L49 53L59 43L68 53L77 44L86 52M31 53L28 62L33 68M68 53L71 63L65 70M49 53L46 63',
];
const HOLE = '<path d="M41 44L49 53L59 43L52 36L46 38Z" fill="#fff9c8" stroke="#4a2f1a" stroke-width="2" stroke-linejoin="round"/>';
export function eggSvg(type, crack = 0, px = 128) {
  const c = SPOT[type] || SPOT.normal, d = CRACK[Math.max(0, Math.min(3, crack))], spots = [[33, 30, 9, 7.5], [64, 22, 6.5, 5], [74, 49, 10, 9], [23, 59, 8, 9], [48, 55, 8, 7], [37, 81, 11, 8], [67, 78, 9, 7], [54, 38, 4, 3.5]];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 100 100"><defs><clipPath id="c"><path d="${EGG}"/></clipPath><radialGradient id="g" cx=".36" cy=".27" r=".88"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".34" stop-color="#fff" stop-opacity=".08"/><stop offset=".66" stop-color="#6b4420" stop-opacity=".06"/><stop offset="1" stop-color="#5a3414" stop-opacity=".56"/></radialGradient></defs>`
    + `<path d="${EGG}" fill="#fff4d9"/><g clip-path="url(#c)">${spots.map(([x, y, w, h]) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}"/>`).join('')}<path d="${EGG}" fill="url(#g)"/>${crack > 2 ? HOLE : ''}${d ? `<path d="${d}" transform="translate(1 1.3)" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.6" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#4a2f1a" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}</g><path d="${EGG}" fill="none" stroke="#3d2a1c" stroke-width="2.6"/></svg>`;
}
const memo = new Map();
export function eggUrl(type, crack = 0, px = 128) { const k = `${type}:${crack}:${px}`; if (!memo.has(k)) memo.set(k, 'data:image/svg+xml,' + encodeURIComponent(eggSvg(type, crack, px))); return memo.get(k); }
