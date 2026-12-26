// 아이템 그림(직접 그린 SVG). 그림마다 따로 된 이미지 주소로 만들어 색 정의(id)가 서로 섞이지 않게 한다.
const INK = '#171a2b';
const wrap = (s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${s}</svg>`;
const grad = (id, stops, o = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${o}>${stops.map(([p, c, a]) => `<stop offset="${p}" stop-color="${c}"${a == null ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;

// 볼: 윗부분 색 + 무늬 + 아랫부분, 가운데 버튼, 둥근 음영
const ball = (top, pat = '', bottom = '#f6f7fc') => wrap(`<defs><clipPath id="c"><path d="M6.500 32a25.500 25.500 0 0 1 51 0z"/></clipPath>
<radialGradient id="s" cx=".35" cy=".24" r=".88"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".22" stop-color="#fff" stop-opacity=".16"/><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0a0c1c" stop-opacity=".46"/></radialGradient></defs>
<circle cx="32" cy="32" r="28" fill="${INK}"/><circle cx="32" cy="32" r="25.500" fill="${bottom}"/><g clip-path="url(#c)"><rect x="4" y="4" width="56" height="29" fill="${top}"/>${pat}</g>
<circle cx="32" cy="32" r="25.500" fill="url(#s)"/><path d="M6.500 32h51" stroke="${INK}" stroke-width="5"/><circle cx="32" cy="32" r="9.600" fill="${INK}"/><circle cx="32" cy="32" r="6.200" fill="#fff"/><circle cx="32" cy="32" r="3.400" fill="#fff" stroke="#b4bcd2" stroke-width="1.300"/>`);

// 뿌리는 약병. c: 몸통 색(밝은·보통·어두운), mark: 라벨 그림
const spray = (a, b, c, mark) => wrap(`<defs>${grad('b', [[0, a], [0.45, b], [1, c]], 'x1="0" y1="0" x2="1" y2="0"')}</defs>
<g stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"><path d="M26 22v-8h13v8z" fill="#cfd6e8"/><path d="M19 28q0-7 7-7h13q7 0 7 7v26q0 6-6 6H25q-6 0-6-6z" fill="url(#b)"/>
<path d="M24 14V6q0-2 2-2h13l8 5.500V14z" fill="#f4f6fc"/><path d="M24 6.500h-6q-1.500 0-1.500 1.500v2q0 1.500 1.500 1.500h6z" fill="#dfe4f1"/></g>
<rect x="23.500" y="32" width="18" height="18" rx="5" fill="#fff"/>${mark(c)}<path d="M23 27q0-2.500 2.500-2.500h3" stroke="#fff" stroke-width="2.600" stroke-linecap="round" fill="none" opacity=".85"/>`);
const plus = (c) => `<path d="M32.500 36v10M27.500 41h10" stroke="${c}" stroke-width="4.200" stroke-linecap="round"/>`;
const plus2 = (c) => `<path d="M30.500 37.500v8.500M26.300 41.700h8.500M37.800 35v5M35.300 37.500h5" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
const heart = (c) => `<path d="M32.500 47.500c-9-6-7.500-12-3.700-12 2 0 3.200 1.300 3.700 2.600.5-1.300 1.700-2.600 3.700-2.600 3.800 0 5.300 6-3.700 12z" fill="${c}"/>`;

// 포장 사탕. ends: 양쪽 포장지 색
const candy = (a, b, c, ends, deco) => wrap(`<defs>${grad('b', [[0, a], [0.5, b], [1, c]])}</defs><g transform="rotate(-24 32 32)"><g stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"><path d="M18 32 5 21.500q3.500 5 1.500 10.500Q8.500 37.500 5 42.500z" fill="${ends}"/><path d="M46 32l13-10.500q-3.500 5-1.500 10.500-2 5.500 1.500 10.500z" fill="${ends}"/>
<circle cx="32" cy="32" r="16" fill="url(#b)"/></g>${deco}<path d="M21.500 28q2.500-7 9-8" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".9"/></g>`);
const leaf = (d) => `<path d="${d}" fill="#4fbf52" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/>`;

const ART = {
  poke: () => ball('#ee3b3b'),
  great: () => ball('#2f78e4', '<path d="M12 3l10 4-2 27H8zM52 3 42 7l2 27h12z" fill="#ef4343"/>'),
  ultra: () => ball('#2a2c36', '<path d="M16 2h8v32h-8zM40 2h8v32h-8zM22 11h20v7H22z" fill="#ffcb21"/>'),
  master: () => ball('#7a3fd8', '<circle cx="14" cy="21" r="7" fill="#ff7cc0"/><circle cx="50" cy="21" r="7" fill="#ff7cc0"/><path d="M25.500 21.500V11.500l6.500 6 6.500-6v10" stroke="#fff" stroke-width="3.400" fill="none" stroke-linejoin="round" stroke-linecap="round"/>'),
  quick: () => ball('#3a8be8', '<path d="M4 9l28 20L60 9M18 1l14 20L46 1" stroke="#ffdf3a" stroke-width="5.500" fill="none"/>'),
  net: () => ball('#1fa9b8', '<path d="M4 12l24 24M16 4l28 30M32 2l26 30M60 12 36 36M48 4 20 34M32 2 6 32" stroke="#0c3b4a" stroke-width="2.300" fill="none"/>'),
  timer: () => ball('#f4f5fa', '<path d="M9 8l6 26M55 8l-6 26" stroke="#23262f" stroke-width="6.500"/><path d="M21 2l4 32M43 2l-4 32" stroke="#f0502f" stroke-width="6"/>', '#e9ebf3'),
  heal: () => ball('#ff9cc6', '<path d="M12 36a20 20 0 0 1 40 0" stroke="#fff" stroke-width="5" fill="none"/><path d="M4 26q8-3 10-12M60 26q-8-3-10-12" stroke="#ffd1e6" stroke-width="4" fill="none"/>', '#cfeaff'),
  potion: () => spray('#d9c6ff', '#a582f0', '#7651cc', plus),
  superpotion: () => spray('#ffd9a0', '#ff9a3d', '#e2601f', plus2),
  maxpotion: () => spray('#a8dcff', '#3f9bf5', '#2160cf', heart),
  revive: () => wrap(`<defs>${grad('b', [[0, '#fff6b0'], [0.5, '#ffd32e'], [1, '#f29a12']])}</defs><path d="M32 4l8 17.500L59 25 45.500 38.500 48.500 58 32 48.500 15.500 58l3-19.500L5 25l19-3.500z" fill="url(#b)" stroke="${INK}" stroke-width="2.800" stroke-linejoin="round"/>
<path d="M32 4v26L5 25M32 30 59 25M32 30l16.500 28M32 30 15.500 58" stroke="#c87708" stroke-width="1.500" fill="none" opacity=".6"/><path d="M32 4l8 17.500L32 30zM5 25l19-3.500L32 30z" fill="#fff" opacity=".42"/><path d="M45.500 38.500 48.500 58 32 30z" fill="#b85f00" opacity=".22"/>`),
  razz: () => wrap(`<defs><radialGradient id="b" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ff9ab4"/><stop offset=".5" stop-color="#f0446f"/><stop offset="1" stop-color="#b81d4c"/></radialGradient></defs><path d="M32 60C17 57 8 45 9 33c1-10 10-15 23-15s22 5 23 15c1 12-8 24-23 27z" fill="url(#b)" stroke="${INK}" stroke-width="2.800"/>
<g fill="#fff" opacity=".26"><circle cx="19" cy="30" r="4.500"/><circle cx="31" cy="27" r="4.500"/><circle cx="43" cy="30" r="4.500"/><circle cx="24" cy="40" r="4.500"/><circle cx="37" cy="39" r="4.500"/><circle cx="31" cy="50" r="4.200"/></g><g fill="none" stroke="#a51743" stroke-width="1.300" opacity=".65"><circle cx="19" cy="30" r="5.700"/><circle cx="31" cy="27" r="5.700"/><circle cx="43" cy="30" r="5.700"/><circle cx="24" cy="40" r="5.700"/><circle cx="37" cy="39" r="5.700"/><circle cx="31" cy="50" r="5.200"/></g>
${leaf('M32 20C24 20 17 17 14 9c8-1 14 2 18 11zM32 20c8 0 15-3 18-11-8-1-14 2-18 11z')}<path d="M32 20V5" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M32 19V5.500" stroke="#6fd66a" stroke-width="2.200" stroke-linecap="round"/>`),
  nanab: () => wrap(`<defs>${grad('b', [[0, '#fff3a6'], [0.55, '#ffd93b'], [1, '#eea41c']])}</defs><path d="M48 6c5 14 3 31-9 41-8 7-20 10-29 6-3-1.500-3-5 0-6 12-4 20-10 24-20 2-6 2-12 2-17 0-6 10-9 12-4z" fill="url(#b)" stroke="${INK}" stroke-width="2.800" stroke-linejoin="round"/>
<path d="M44 12c2 13-1 26-12 34-4 3-9 5-14 6" stroke="#d98a12" stroke-width="2" fill="none" opacity=".75" stroke-linecap="round"/><path d="M36.500 10.500c0-6 10-9 11.500-4.500l1 4.500c-4 2-8 2.500-12.500 1.500z" fill="#c98bd8" stroke="${INK}" stroke-width="2.400" stroke-linejoin="round"/><path d="M8.800 51c-1.600-2-.800-3.500 1.200-4l4-1.500 1.500 8c-2.500 0-5-.8-6.700-2.500z" fill="#c98bd8"/><path d="M37 21c-1 8-5 14-10 18" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>`),
  pinap: () => wrap(`<defs><radialGradient id="b" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#fff2a0"/><stop offset=".5" stop-color="#ffc62e"/><stop offset="1" stop-color="#d97d10"/></radialGradient><clipPath id="c"><ellipse cx="32" cy="40" rx="17" ry="20"/></clipPath></defs>${leaf('M32 24C26 20 18 19 13 9c7 1 11 3 14 6C26 10 28 5 32 1c4 4 6 9 5 14 3-3 7-5 14-6-5 10-13 11-19 15z')}
<ellipse cx="32" cy="40" rx="17" ry="20" fill="url(#b)" stroke="${INK}" stroke-width="2.800"/><g clip-path="url(#c)" stroke="#b9650c" stroke-width="1.800" opacity=".75"><path d="M8 34l30 30M12 24l34 36M22 20l30 32M34 18l20 20M56 34 26 64M52 24 18 60M42 20 12 52M30 18 10 38"/></g><path d="M20 35q1.500-7 7-10" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".85"/>`),
  xattack: () => wrap(`<defs>${grad('b', [[0, '#ff9b8d'], [0.45, '#f2473f'], [1, '#b81f2d']], 'x1="0" y1="0" x2="1" y2="0"')}</defs><g stroke="${INK}" stroke-width="2.700" stroke-linejoin="round"><path d="M23 14V7q0-3 3-3h12q3 0 3 3v7z" fill="#ffe08a"/><path d="M14 24q0-10 10-10h16q10 0 10 10v26q0 10-10 10H24q-10 0-10-10z" fill="url(#b)"/></g>
<path d="M32 21 45 35h-7.500v15h-11V35H19z" fill="#fff" stroke="#8e1522" stroke-width="1.800" stroke-linejoin="round"/><path d="M18.500 27q0-8 6.500-8.500" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".8"/>`),
  expcandy: () => candy('#b9fff0', '#34cfae', '#128a86', '#d8fff5', '<text x="32" y="36.500" font-family="Arial,sans-serif" font-weight="900" font-size="12.500" text-anchor="middle" fill="#fff" stroke="#0b5a58" stroke-width="2.600" paint-order="stroke">EXP</text>'),
  rarecandy: () => candy('#d7c4ff', '#8a63f0', '#4a2fb8', '#ffe27a', '<path d="M32 21.500l3.100 6.700 7.300.8-5.400 5 1.500 7.200-6.500-3.600-6.500 3.600 1.500-7.200-5.400-5 7.300-.8z" fill="#ffe14d" stroke="#5a2f00" stroke-width="1.300" stroke-linejoin="round"/>'),
};
const cache = {};
export function itemArt(id) {
  if (!cache[id]) cache[id] = 'data:image/svg+xml,' + encodeURIComponent((ART[id] || ART.poke)().replace(/\s*\n\s*/g, ''));
  return cache[id];
}
export const itemImg = (id, cls = 'item-ic') => `<img class="${cls}" src="${itemArt(id)}" alt="" draggable="false" />`;
