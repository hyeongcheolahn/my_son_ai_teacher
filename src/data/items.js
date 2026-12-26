// 아이템: 종류·효과·나올 확률, 그리고 가방(state.items) 관리.
// 가방 화면의 확률표와 실제 뽑기가 이 파일의 같은 숫자를 쓴다 → 화면에 보이는 확률이 곧 진짜 확률.

// p: 아이템을 하나 찾았을 때 이것이 나올 확률(%). 모두 더하면 100.   n: 한 번에 찾는 개수
export const ITEMS = [
  // 볼
  { id: 'poke', name: '몬스터볼', kind: 'ball', rarity: 'common', p: 24, n: 3, desc: '가장 기본이 되는 볼이에요' },
  { id: 'great', name: '슈퍼볼', kind: 'ball', rarity: 'rare', p: 9.5, n: 2, desc: '몬스터볼보다 1.5배 잘 잡혀요' },
  { id: 'ultra', name: '하이퍼볼', kind: 'ball', rarity: 'epic', p: 4.5, n: 1, desc: '몬스터볼보다 2.2배 잘 잡혀요' },
  { id: 'master', name: '마스터볼', kind: 'ball', rarity: 'legend', p: 1, n: 1, desc: '어떤 포켓몬이든 반드시 잡는 최고의 볼이에요' },
  { id: 'quick', name: '퀵볼', kind: 'ball', rarity: 'rare', p: 3.5, n: 1, desc: '배틀에서 맨 처음 던지면 2배 잘 잡혀요' },
  { id: 'net', name: '네트볼', kind: 'ball', rarity: 'rare', p: 3.5, n: 1, desc: '물 타입과 벌레 타입이 2배 잘 잡혀요' },
  { id: 'timer', name: '타이머볼', kind: 'ball', rarity: 'rare', p: 3, n: 1, desc: '문제를 많이 푼 배틀일수록 잘 잡혀요 (최대 2.5배)' },
  { id: 'heal', name: '힐볼', kind: 'ball', rarity: 'rare', p: 2.5, n: 1, desc: '잡으면 내 포켓몬 체력도 가득 차요' },
  // 치료약
  { id: 'potion', name: '상처약', kind: 'med', rarity: 'common', p: 16, n: 1, hp: 30, desc: '내 포켓몬 체력을 30 채워요' },
  { id: 'superpotion', name: '좋은상처약', kind: 'med', rarity: 'rare', p: 4, n: 1, hp: 60, desc: '내 포켓몬 체력을 60 채워요' },
  { id: 'maxpotion', name: '풀회복약', kind: 'med', rarity: 'epic', p: 1.5, n: 1, hp: 100, desc: '내 포켓몬 체력을 가득 채워요' },
  { id: 'revive', name: '기력의조각', kind: 'med', rarity: 'epic', p: 1.5, n: 1, desc: '내 포켓몬이 쓰러질 때 저절로 써져서 버텨 내요' },
  // 열매(야생 포켓몬에게 준다)
  { id: 'razz', name: '라즈열매', kind: 'berry', rarity: 'common', p: 14, n: 1, desc: '볼을 던지기 전에 주면 1.5배 잘 잡혀요' },
  { id: 'nanab', name: '나나열매', kind: 'berry', rarity: 'rare', p: 3, n: 1, desc: '야생 포켓몬이 얌전해져서 남은 기회가 3번 늘어요' },
  { id: 'pinap', name: '파인열매', kind: 'berry', rarity: 'rare', p: 2, n: 1, desc: '이번 배틀에서 이기면 아이템을 하나 더 찾아요' },
  // 특별한 아이템
  { id: 'xattack', name: '플러스파워', kind: 'special', rarity: 'epic', p: 2, n: 1, desc: '이번 배틀 동안 공격이 1.5배 세져요' },
  { id: 'expcandy', name: '경험사탕', kind: 'special', rarity: 'rare', p: 3, n: 1, xp: 10, desc: '내 포켓몬이 경험치 10을 얻어요' },
  { id: 'rarecandy', name: '이상한사탕', kind: 'special', rarity: 'epic', p: 1.5, n: 1, desc: '내 포켓몬 레벨이 1 올라요' },
];
export const KINDS = [['ball', '볼'], ['med', '치료약'], ['berry', '열매'], ['special', '특별한 아이템']];
export const itemById = (id) => ITEMS.find((x) => x.id === id) || null;

// 아이템을 '찾을' 확률(%). 문제는 연속으로 맞힐수록 올라간다.
export const FIND = { correct: 10, combo: 3, correctMax: 25, win: 90, winFaint: 60, minigame: 60, quiz: 30 };
export const correctChance = (combo) => Math.min(FIND.correctMax, FIND.correct + FIND.combo * Math.max(0, combo - 1));

// 희귀도별로 나올 확률(%). lucky(전설을 이겼을 때·시험 만점): 매우 귀함과 전설이 2배, 그만큼 흔함이 줄어든다.
export function rarityOdds(lucky = false) {
  const o = { common: 0, rare: 0, epic: 0, legend: 0 }; for (const x of ITEMS) o[x.rarity] += x.p;
  if (lucky) { o.common -= o.epic + o.legend; o.epic *= 2; o.legend *= 2; }
  return o;
}
// 아이템 하나 뽑기(위 확률 그대로)
export function drawItem(rng = Math.random, lucky = false) {
  const base = rarityOdds(), now = rarityOdds(lucky); let r = rng() * 100;
  for (const x of ITEMS) { r -= x.p * (now[x.rarity] / base[x.rarity]); if (r < 0) return x; }
  return ITEMS[0];
}

export const RAZZ = 1.5;     // 라즈열매를 먹은 다음 던지는 볼
export const BOOST = 1.5;    // 플러스파워: 이번 배틀의 공격력
export const CALM = 3;       // 나나열매: 늘어나는 기회
// 볼마다 다른 포획률 배율. first: 이 배틀의 첫 번째 볼인지, type: 상대 타입, used: 이 배틀에서 푼 문제 수
export function ballMult(id, { first = false, type = '', used = 0 } = {}) {
  if (id === 'great') return 1.5;
  if (id === 'ultra') return 2.2;
  if (id === 'quick') return first ? 2 : 1;
  if (id === 'net') return type === 'water' || type === 'bug' ? 2 : 1;
  if (id === 'timer') return Math.min(2.5, 1 + used * 0.2);
  return 1;
}

// ---- 가방 ------------------------------------------------------------------
// state.items = { id: 지금 가진 개수 },  state.itemsFound = { id: 지금까지 찾은 개수 },  state.bagSeen = 가방에서 본 종류 수(없으면 소개 전)
export const START_KIT = { poke: 10, great: 3, ultra: 1, potion: 3, razz: 2 };

// 가방이 없던 저장(예전 버전·새 친구)이면 시작 선물을 넣어 만든다.
export function ensureBag(state) {
  const fresh = !state.items || typeof state.items !== 'object';
  if (fresh) state.items = {};
  if (!state.itemsFound || typeof state.itemsFound !== 'object') state.itemsFound = {};
  for (const k of Object.keys(state.items)) {
    const n = (state.items[k] = Math.max(0, Math.floor(+state.items[k] || 0))); if (n && !state.itemsFound[k]) state.itemsFound[k] = n;
  }
  if (fresh) for (const [id, n] of Object.entries(START_KIT)) addItem(state, id, n);
}
export const countOf = (state, id) => (state.items && state.items[id]) || 0;
export function addItem(state, id, n = 1) {
  state.items[id] = Math.min(999, countOf(state, id) + n);
  state.itemsFound[id] = (state.itemsFound[id] || 0) + n;
}
export function takeItem(state, id) {
  if (countOf(state, id) < 1) return false;
  state.items[id]--; return true;
}
export const kindsFound = (state) => ITEMS.filter((x) => state.itemsFound && state.itemsFound[x.id]).length;
export const ownedBalls = (state) => ITEMS.filter((x) => x.kind === 'ball' && countOf(state, x.id) > 0);
// 따로 고르지 않으면 가장 흔한 볼부터 쓴다(귀한 볼은 아이가 직접 고를 때만). 마스터볼은 그것밖에 없을 때만.
export const defaultBall = (state) => ['poke', 'great', 'ultra', 'net', 'heal', 'timer', 'quick', 'master'].find((id) => countOf(state, id) > 0) || null;
