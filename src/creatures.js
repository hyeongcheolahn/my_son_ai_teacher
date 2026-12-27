// 실제 포켓몬 지방 데이터 위의 API 레이어.
// 외형은 절차적 스타일라이즈드 3D로 근사(공식 모델 미포함).
import { REGIONS } from './data/regions.js';
import { EXTRA_WILD, RIVALS } from './data/wild_extra.js';
import { UNOVA } from './data/unova.js';
import { EGG_DEFS } from './data/eggs.js';

export const SUBJECTS = [
  { key: 'math', short: '수학', label: '수학 (+도형·시계)', region: '관동', emoji: '➕', hue: '#257de0' },
  { key: 'korean', short: '국어', label: '국어 (한글·글 읽기)', region: '한글마을', emoji: '📖', hue: '#c9356f' },
  { key: 'english', short: '영어', label: '영어', region: '칼로스', emoji: '🔤', hue: '#6a4ce2' },
  { key: 'hanja', short: '한자', label: '한자', region: '성도', emoji: '漢', hue: '#a8500d' },
  { key: 'science', short: '과학', label: '과학', region: '호연', emoji: '🔬', hue: '#00805f' },
  { key: 'coding', short: '코딩', label: '코딩', region: '하나', emoji: '💻', hue: '#0f6f94' },
  { key: 'random', short: '랜덤', label: '랜덤', region: '믹스', emoji: '🎲', hue: '#5b6785' },
];

// 받침에 맞는 조사를 붙인다: josa('피카츄', '이', '가') → 피카츄가, josa('리자몽', '으로', '로') → 리자몽으로
// 괄호나 기호로 끝나면 그 앞 글자의 소리에 맞춘다: josa('곱셈 (구구단)', '은', '는') → 곱셈 (구구단)은
const DIGIT = { 0: 21, 1: 8, 3: 16, 6: 1, 7: 8, 8: 8 };      // 영·일·삼·육·칠·팔은 받침이 있다
export function josa(word, withFinal, without) {
  const t = word.replace(/[^가-힣a-z0-9]+$/i, ''), z = t.slice(-1), c = t.charCodeAt(t.length - 1) - 0xac00, f = c >= 0 && c < 11172 ? c % 28 : DIGIT[z] || 0;
  return word + (f && !(f === 8 && without === '로') ? withFinal : without);
}

// 자기 지방이 있는 과목. 랜덤 모드 제외.
export const REAL_SUBJECTS = ['math', 'english', 'hanja', 'science', 'coding'];
REGIONS.coding = UNOVA;

// 추가 출현(야생) 포켓몬을 지방별 야생 목록에 합친다(다양화). 중복 id는 제외.
for (const s of REAL_SUBJECTS) {
  const r = REGIONS[s];
  if (!r || !Array.isArray(r.wild) || !EXTRA_WILD[s]) continue;
  const have = new Set(r.wild.map((w) => w.id));
  for (const e of EXTRA_WILD[s]) if (!have.has(e.id)) r.wild.push(e);
}

// 자체 포켓몬 지방이 없는 과목은 다른 지방의 포켓몬을 빌려 쓴다.
// 한글(글자) 과목은 성도(한자) 포켓몬을 함께 쓴다.
const CREATURE_ALIAS = { korean: 'hanja' };
export function creatureSubject(subject) { return CREATURE_ALIAS[subject] || subject; }

// 랜덤 모드 야생: 아무 지방의 야생 포켓몬을 뽑는다.
// type: 오늘의 미션에서 찾는 타입(그 타입이 사는 지방에서만 고른다)
export function pickAnyWildDef(rng = Math.random, type = null, rates) {
  const has = type ? REAL_SUBJECTS.filter((k) => REGIONS[k].wild.some((w) => !w.legendary && w.type === type)) : [], subs = has.length ? has : REAL_SUBJECTS, s = subs[Math.floor(rng() * subs.length)];
  return pickWildDef(s, rng, type, rates);
}

function _shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// 중간중간 나오는 포켓몬 상식 퀴즈. {q, answer, choices, image(id)}
export function makePokemonQuiz(rng = Math.random) {
  const sub = REAL_SUBJECTS[Math.floor(rng() * REAL_SUBJECTS.length)];
  const wild = REGIONS[sub].wild;
  const pick = () => toDef(wild[Math.floor(rng() * wild.length)], sub);
  const d = pick();
  const modes = ['type', 'name'];
  if (d.evolvesToId) modes.push('evolve');
  const mode = modes[Math.floor(rng() * modes.length)];

  if (mode === 'type') {
    const ans = typeLabel(d.type);
    const all = Object.values(TYPE_META).map((v) => v.label);
    const set = new Set([ans]);
    let g = 0; while (set.size < 4 && g++ < 50) set.add(all[Math.floor(rng() * all.length)]);
    return { q: `${d.name}의 타입은 무엇일까요?`, answer: ans, choices: _shuffle([...set]), image: d.id };
  }
  if (mode === 'evolve') {
    const ev = getCreatureDef(sub, d.evolvesToId);
    const ans = ev.name;
    const set = new Set([ans]);
    let g = 0; while (set.size < 4 && g++ < 50) set.add(pick().name);
    return { q: `${josa(d.name, '은', '는')} 무엇으로 진화할까요?`, answer: ans, choices: _shuffle([...set]), image: d.id };
  }
  const ans = d.name;
  const set = new Set([ans]);
  let g = 0; while (set.size < 4 && g++ < 50) set.add(pick().name);
  return { q: '이 포켓몬의 이름은 무엇일까요?', answer: ans, choices: _shuffle([...set]), image: d.id };
}

// 18타입 색상(파티클·뱃지) + 한국어 라벨
export const TYPE_META = {
  normal: { color: '#c7b8a1', label: '노말' },
  fire: { color: '#ff6b35', label: '불꽃' },
  water: { color: '#3b9eff', label: '물' },
  grass: { color: '#5fc44a', label: '풀' },
  electric: { color: '#ffd23f', label: '전기' },
  ice: { color: '#7fe3e0', label: '얼음' },
  rock: { color: '#b9956a', label: '바위' },
  ground: { color: '#e0c068', label: '땅' },
  flying: { color: '#a890f0', label: '비행' },
  bug: { color: '#9fb820', label: '벌레' },
  poison: { color: '#b15ab1', label: '독' },
  fighting: { color: '#d04a3c', label: '격투' },
  psychic: { color: '#f85888', label: '에스퍼' },
  ghost: { color: '#8a78c0', label: '고스트' },
  dragon: { color: '#8a5cf8', label: '드래곤' },
  dark: { color: '#7d6b9e', label: '악' },
  steel: { color: '#b8b8d0', label: '강철' },
  fairy: { color: '#ee99ac', label: '페어리' },
};

export const TYPE_COLORS = Object.fromEntries(Object.entries(TYPE_META).map(([k, v]) => [k, v.color]));
export const typeLabel = (t) => (TYPE_META[t] || TYPE_META.normal).label;
export const typeColor = (t) => (TYPE_META[t] || TYPE_META.normal).color;

// 타입 상성표(공격 타입 → 효과가 강한/약한 방어 타입). 표준 포켓몬 상성 기반.
const SUPER = {
  fire: ['grass', 'ice', 'bug', 'steel'],
  water: ['fire', 'ground', 'rock'],
  grass: ['water', 'ground', 'rock'],
  electric: ['water', 'flying'],
  ice: ['grass', 'ground', 'flying', 'dragon'],
  fighting: ['normal', 'ice', 'rock', 'dark', 'steel'],
  poison: ['grass', 'fairy'],
  ground: ['fire', 'electric', 'poison', 'rock', 'steel'],
  flying: ['grass', 'fighting', 'bug'],
  psychic: ['fighting', 'poison'],
  bug: ['grass', 'psychic', 'dark'],
  rock: ['fire', 'ice', 'flying', 'bug'],
  ghost: ['psychic', 'ghost'],
  dragon: ['dragon'],
  dark: ['psychic', 'ghost'],
  steel: ['ice', 'rock', 'fairy'],
  fairy: ['fighting', 'dragon', 'dark'],
};
const NOT_VERY = {
  normal: ['rock', 'steel', 'ghost'],
  fire: ['fire', 'water', 'rock', 'dragon'],
  water: ['water', 'grass', 'dragon'],
  grass: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'],
  electric: ['electric', 'grass', 'dragon', 'ground'],
  ice: ['fire', 'water', 'ice', 'steel'],
  fighting: ['poison', 'flying', 'psychic', 'bug', 'fairy', 'ghost'],
  poison: ['poison', 'ground', 'rock', 'ghost', 'steel'],
  ground: ['grass', 'bug', 'flying'],
  flying: ['electric', 'rock', 'steel'],
  psychic: ['psychic', 'steel', 'dark'],
  bug: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'],
  rock: ['fighting', 'ground', 'steel'],
  ghost: ['dark', 'normal'],
  dragon: ['steel', 'fairy'],
  dark: ['fighting', 'dark', 'fairy'],
  steel: ['fire', 'water', 'electric', 'steel'],
  fairy: ['fire', 'poison', 'steel'],
};

// 공격 효과 배율: 강함 2 / 보통 1 / 약함 0.5. (면역은 아이가 막히지 않도록 0.5로 완화)
export function effectiveness(atk, def) {
  if ((SUPER[atk] || []).includes(def)) return 2;
  if ((NOT_VERY[atk] || []).includes(def)) return 0.5;
  return 1;
}
export function effectivenessLabel(mult) {
  if (mult >= 2) return { text: '효과가 굉장했다! 💥', color: '#ffd23f' };
  if (mult <= 0.5) return { text: '효과가 별로인 것 같다…', color: '#9fb3e0' };
  return null;
}

// 최종진화 이후 초진화 폼(메가/거다이맥스). art = PokéAPI 폼 아트워크 번호(검증됨).
export const SUPERFORMS = {
  venusaur:  { mega: { art: 10033, name: '메가 이상해꽃' }, gmax: { art: 10195, name: '거다이맥스 이상해꽃' } },
  charizard: { mega: { art: 10034, name: '메가 리자몽' },   gmax: { art: 10196, name: '거다이맥스 리자몽' } },
  blastoise: { mega: { art: 10036, name: '메가 거북왕' },   gmax: { art: 10197, name: '거다이맥스 거북왕' } },
  ampharos:  { mega: { art: 10045, name: '메가 전룡' } },
  blaziken:  { mega: { art: 10050, name: '메가 번치코' } },
  gardevoir: { mega: { art: 10051, name: '메가 가디안' } },
  swampert:  { mega: { art: 10064, name: '메가 대짱이' } },
  sceptile:  { mega: { art: 10065, name: '메가 나무킹' } },
  lucario:   { mega: { art: 10059, name: '메가 루카리오' } },
};
export function superForm(speciesId, kind) {
  const s = SUPERFORMS[speciesId];
  return s ? s[kind] || null : null;
}

const STAGE_SCALE = { 1: 0.95, 2: 1.12, 3: 1.3 };
const STAGE_ENERGY = { 1: 90, 2: 120, 3: 160 };

// 데이터 항목 → 게임/씬이 쓰는 def 형태로 정규화
function toDef(item, subject, opts = {}) {
  const stage = item.stage || 1;
  const leg = !!opts.legendary || !!item.legendary;
  return {
    id: item.id,
    name: item.ko,
    en: item.en,
    type: item.type,
    colors: { body: item.colors.body, belly: item.colors.belly, accent: item.colors.accent },
    features: item.features || [],
    stage,
    evolvesToId: item.evolvesToId || null,
    subject,
    isLegendary: leg,
    scale: leg ? 1.5 : item.baby ? 0.78 : (STAGE_SCALE[stage] || 1),
    catchEnergy: leg ? 280 : (STAGE_ENERGY[stage] || 100),
  };
}

export function getRegion(subject) { return REGIONS[subject]; }

export function getCreatureDef(subject, id) {
  if (subject === 'egg') { const e = EGG_DEFS.get(id); return e ? toDef(e, 'egg') : null; }      // 알에서 태어난 포켓몬
  const r = REGIONS[subject];
  if (!r) return null;
  if (r.legendary.id === id) return toDef(r.legendary, subject, { legendary: true });
  const w = r.wild.find((x) => x.id === id);
  return w ? toDef(w, subject) : null;
}

export function findDefAnywhere(id) {
  for (const sub of Object.keys(REGIONS)) {
    const d = getCreatureDef(sub, id);
    if (d) return d;
  }
  return getCreatureDef('egg', id);
}

// 포켓몬 리그에서만 나오는 포켓몬
export function rivalDef(id) { const e = RIVALS.find((x) => x.id === id); return e ? { ...toDef(e, 'league'), scale: 1.15 } : null; }

export function starterDef(subject) {
  return getCreatureDef(subject, REGIONS[subject].starterId);
}

export function legendaryDef(subject) {
  return toDef(REGIONS[subject].legendary, subject, { legendary: true });
}

// 야생 등장: 처음에는 기본형 위주, 공부를 잘할수록 진화한 센 포켓몬도 나온다. rates: [1·2·3단계가 나올 비율, 전설이 나올 확률]
export function pickWildDef(subject, rng = Math.random, type = null, rates = [0.78, 0.16, 0.06, 0.04]) {
  const wild = REGIONS[subject].wild;
  const legends = wild.filter((w) => w.legendary);
  if (legends.length && rng() < rates[3]) return toDef(legends[Math.floor(rng() * legends.length)], subject);
  const every = wild.filter((w) => !w.legendary), want = type ? every.filter((w) => w.type === type) : [], normal = want.length ? want : every;
  const x = rng(), st = x < rates[0] ? 1 : x < rates[0] + rates[1] ? 2 : 3, same = normal.filter((w) => (w.stage || 1) === st), pool = same.length ? same : normal;
  return toDef(pool[Math.floor(rng() * pool.length)], subject);
}

// 진화형 def (없으면 null)
export function evolveDef(subject, id) {
  const d = getCreatureDef(subject, id);
  if (!d || !d.evolvesToId) return null;
  return getCreatureDef(subject, d.evolvesToId);
}

// 진화 가족의 첫 번째 종(라이츄 → 피츄). 두 기기의 기록을 합칠 때 '같은 포켓몬인지' 알아보는 데 쓴다
export function familyRoot(subject, id) {
  const all = subject === 'egg' ? [...EGG_DEFS.values()] : (REGIONS[subject] || { wild: [] }).wild; let at = id;
  for (let i = 0; i < 4; i++) { const p = all.find((e) => e.evolvesToId === at); if (!p) break; at = p.id; } return at;
}

// 도감용: 그 지방 전체(야생 + 전설). 랜덤 모드는 모든 지방을 합친다.
export function allDexDefs(subject) {
  const cs = creatureSubject(subject); // 한글 등 별칭 과목은 빌려 쓰는 지방의 도감을 보여준다
  if (subject === 'random' || !REGIONS[cs]) {
    return REAL_SUBJECTS.flatMap((s) => [...REGIONS[s].wild.map((w) => toDef(w, s)), legendaryDef(s)]);
  }
  const r = REGIONS[cs];
  return [...r.wild.map((w) => toDef(w, cs)), legendaryDef(cs)];
}
