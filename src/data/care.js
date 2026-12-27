// 포켓몬 돌보기: 친밀도(하트) 규칙과 풀밭 그림. 친밀도는 포켓몬마다 따로이고 진화해도 이어진다.
export const HEARTS = [10, 25, 45, 70, 100];        // 하트 1~5개에 필요한 친밀도
export const TOP = 100;
export const TITLES = ['처음 만난 사이', '얼굴을 익힌 사이', '친구', '친한 친구', '단짝', '최고의 단짝'];
export const ENDURE = [0, 0, 0, 0.2, 0.3, 0.4];     // 하트 수마다: 쓰러질 공격을 버틸 확률(배틀마다 한 번)
export const ENDURE_FROM = 3;                       // 이만큼 친해지면 버티기 시작한다
export const LEFT = 10;                             // 버텼을 때 남는 체력(%)
export const TICKS = 10;                            // 이만큼 문지르면 기분이 좋아진다
export const PET = 2, PETS = 3;                     // 쓰다듬기: 오르는 친밀도, 하루에 오르는 횟수(포켓몬마다)
export const EAT = 4, LIKE = 7, EATS = 3;           // 열매: 오르는 친밀도, 제일 좋아하는 열매, 하루에 먹는 개수
export const WON = 1, BORN = 10;                    // 함께 이긴 배틀, 알에서 태어난 친구의 첫 친밀도
export const BERRIES = ['razz', 'nanab', 'pinap'];

export const heartOf = (o) => Math.max(0, Math.min(TOP, Math.floor(+(o && o.heart) || 0)));
export const heartsOf = (o) => HEARTS.filter((n) => heartOf(o) >= n).length;
export const enduring = (o) => ENDURE[heartsOf(o)];
export const likes = (o) => BERRIES[o.uid % 3];     // 포켓몬마다 제일 좋아하는 열매
export const row = (n) => '💗'.repeat(n) + '🤍'.repeat(5 - n);

// 말풍선: 하트 수마다 반기는 말, 쓰다듬을 때 하는 말
export const HELLO = ['조금 부끄러워해요. 살살 쓰다듬어 주세요!', '얼굴을 알아봐요!', '반가워해요!', '신나서 다가와요!', '계속 같이 놀고 싶대요!', '세상에서 제일 좋아한대요!'];
export const PURR = ['기분 좋아 보여요!', '더 쓰다듬어 달래요!', '방긋 웃어요!', '편안해 보여요!', '간질간질하대요!'];

// ---- 풀밭 그림(직접 그린 SVG). 아침·낮, 저녁, 밤 ----
export const timeOf = (h) => (h >= 6 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'eve' : 'night');
const SKY = { day: ['#6cc6ff', '#dff5ff', '#8fd98a', '#5fb95e', '#3f9a4a'], eve: ['#ff8f62', '#ffe2a6', '#c9b05e', '#9a9a4c', '#6d7f3f'], night: ['#141c4d', '#4a58a6', '#3b6a78', '#2c5560', '#1f4350'] };
const memo = {};
export function yardUrl(time) {
  if (memo[time]) return memo[time]; const [a, b, c, d, e] = SKY[time] || SKY.day, night = time === 'night';
  const cloud = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" fill="#fff" opacity="${night ? 0.16 : 0.85}"><ellipse cx="0" cy="0" rx="30" ry="11"/><circle cx="-10" cy="-8" r="12"/><circle cx="8" cy="-11" r="15"/></g>`;
  const flower = (x, y, col) => `<g transform="translate(${x} ${y})"><path d="M0 0v9" stroke="${e}" stroke-width="2"/>${[0, 72, 144, 216, 288].map((r) => `<circle cx="0" cy="-4" r="3.200" fill="${col}" transform="rotate(${r})"/>`).join('')}<circle r="2.600" fill="#ffe14d"/></g>`;
  const stars = night ? [[40, 30], [95, 58], [150, 22], [230, 44], [265, 18], [350, 70], [380, 28], [20, 86]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1.2 + (i % 3) * 0.6}" fill="#fff" opacity=".9"/>`).join('') : '';
  const sun = night ? '<circle cx="322" cy="50" r="24" fill="#fff6cf"/><circle cx="333" cy="43" r="21" fill="#232e6b"/>' : `<circle cx="${time === 'eve' ? 320 : 334}" cy="${time === 'eve' ? 118 : 46}" r="${time === 'eve' ? 34 : 25}" fill="${time === 'eve' ? '#fff0b0' : '#fff7c2'}"/>`;
  return (memo[time] = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560" viewBox="0 0 400 280" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".7" stop-color="${b}"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${d}"/><stop offset="1" stop-color="${e}"/></linearGradient></defs><rect width="400" height="280" fill="url(#s)"/>${stars}${sun}${cloud(88, 60, 1)}${cloud(236, 40, 0.72)}<path d="M0 168Q70 112 150 156T300 146T400 160V280H0z" fill="${c}"/><path d="M0 196Q110 160 220 186T400 180V280H0z" fill="url(#g)"/>${[[36, 226, '#ff9ac4'], [78, 252, '#ffffff'], [336, 232, '#ffffff'], [372, 256, '#ff9ac4'], [300, 262, '#ffd23f'], [20, 262, '#ffd23f']].map((f) => flower(...f)).join('')}</svg>`));
}
