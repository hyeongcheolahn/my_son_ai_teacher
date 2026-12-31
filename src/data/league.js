// 포켓몬 리그: 지방마다 체육관 관장 8명 → 사천왕 4명 → 챔피언. 졸업한 지방에서 도전할 수 있다.
// 이름·타입·배지는 실제 게임의 한국어 이름이고, 포켓몬은 그 사람이 게임에서 쓰는 종 가운데서 골랐다.
import { TYPE_META, creatureSubject, effectiveness, findDefAnywhere, legendaryDef, rivalDef, typeColor, typeLabel } from '../creatures.js';

export const GYMS = 8, ELITE = 4, STEPS = GYMS + ELITE + 1;      // 13번째가 챔피언

// [이름, 타입, 배지, 포켓몬들]. '종/타입': 두 타입 가운데 이 대결에서 쓰는 타입. 맨 뒤가 가장 강한 포켓몬.
const DATA = {
  math: ['관동', [
    ['웅', 'rock', '회색배지', 'geodude onix'], ['이슬', 'water', '블루배지', 'staryu starmie'], ['마티스', 'electric', '오렌지배지', 'voltorb raichu'], ['민화', 'grass', '무지개배지', 'victreebel vileplume'],
    ['독수', 'poison', '핑크배지', 'koffing muk weezing'], ['초련', 'psychic', '골드배지', 'kadabra mrmime alakazam'], ['강연', 'fire', '진홍색배지', 'growlithe rapidash arcanine'], ['비주기', 'ground', '그린배지', 'dugtrio nidoking rhydon'],
    ['칸나', 'ice', '', 'dewgong/ice cloyster/ice lapras/ice'], ['시바', 'fighting', '', 'hitmonlee hitmonchan machamp'], ['국화', 'ghost', '', 'haunter arbok gengar'], ['목호', 'dragon', '', 'dragonair aerodactyl dragonite'],
    ['그린', '', '', 'pidgeot/flying alakazam gyarados charizard']]],
  korean: ['신오', [
    ['강석', 'rock', '콜배지', 'onix cranidos'], ['유채', 'grass', '포리스트배지', 'turtwig roserade'], ['자두', 'fighting', '코블배지', 'machoke lucario'], ['맥실러', 'water', '펜배지', 'quagsire floatzel'],
    ['멜리사', 'ghost', '레릭배지', 'haunter gengar mismagius'], ['동관', 'steel', '마인배지', 'magneton/steel steelix bastiodon'], ['무청', 'ice', '글레이셔배지', 'sneasel/ice piloswine abomasnow'], ['전진', 'electric', '비컨배지', 'raichu jolteon luxray'],
    ['충호', 'bug', '', 'beautifly dustox heracross'], ['들국화', 'ground', '', 'whiscash/ground golem/ground hippowdon'], ['대엽', 'fire', '', 'rapidash houndoom/fire infernape'], ['오엽', 'psychic', '', 'mrmime alakazam bronzong'],
    ['난천', '', '', 'roserade milotic lucario garchomp']]],
  english: ['칼로스', [
    ['비올라', 'bug', '버그배지', 'surskit vivillon'], ['자크로', 'rock', '월배지', 'amaura tyrunt'], ['코르니', 'fighting', '파이트배지', 'machoke hawlucha'], ['후쿠지', 'grass', '플랜트배지', 'weepinbell gogoat'],
    ['시트론', 'electric', '볼티지배지', 'emolga magneton heliolisk'], ['마슈', 'fairy', '페어리배지', 'mawile mrmime/fairy sylveon'], ['고지카', 'psychic', '사이킥배지', 'sigilyph slowking meowstic'], ['우르프', 'ice', '아이스버그배지', 'abomasnow cryogonal avalugg'],
    ['파키라', 'fire', '', 'torkoal pyroar talonflame'], ['즈미', 'water', '', 'clawitzer gyarados barbaracle/water'], ['간피', 'steel', '', 'klefki scizor aegislash'], ['드라세나', 'dragon', '', 'dragalge altaria noivern'],
    ['카르네', '', '', 'hawlucha tyrantrum goodra gardevoir']]],
  hanja: ['성도', [
    ['비상', 'flying', '윙배지', 'pidgey/flying pidgeotto/flying'], ['호일', 'bug', '인섹트배지', 'metapod scyther'], ['꼭두', 'normal', '레귤러배지', 'delcatty miltank'], ['유빈', 'ghost', '팬텀배지', 'haunter gengar'],
    ['사도', 'fighting', '쇼크배지', 'primeape medicham/fighting poliwrath/fighting'], ['규리', 'steel', '스틸배지', 'magneton/steel skarmory steelix'], ['류옹', 'ice', '아이스배지', 'dewgong/ice glalie piloswine'], ['이향', 'dragon', '라이징배지', 'dragonair gyarados kingdra'],
    ['일목', 'psychic', '', 'exeggutor/psychic slowbro/psychic xatu'], ['독수', 'poison', '', 'ariados/poison muk crobat'], ['시바', 'fighting', '', 'hitmontop hitmonchan machamp'], ['카렌', 'dark', '', 'murkrow umbreon houndoom'],
    ['목호', '', '', 'gyarados aerodactyl charizard dragonite']]],
  science: ['호연', [
    ['원규', 'rock', '스톤배지', 'geodude nosepass'], ['철구', 'fighting', '너클배지', 'machop makuhita'], ['암페어', 'electric', '다이나모배지', 'magneton manectric'], ['민지', 'fire', '히트배지', 'numel torkoal'],
    ['종길', 'normal', '밸런스배지', 'linoone vigoroth slaking'], ['은송', 'flying', '페더배지', 'pelipper/flying skarmory/flying altaria/flying'], ['풍&란', 'psychic', '마인드배지', 'xatu solrock lunatone'], ['윤진', 'water', '레인배지', 'luvdisc whiscash milotic'],
    ['혁진', 'dark', '', 'mightyena shiftry/dark absol'], ['회연', 'ghost', '', 'sableye/ghost banette dusclops'], ['미혜', 'ice', '', 'glalie sealeo walrein'], ['권수', 'dragon', '', 'altaria flygon salamence'],
    ['성호', '', '', 'skarmory armaldo aggron metagross']]],
  coding: ['하나', [
    ['덴트', 'grass', '트라이배지', 'lillipup pansage'], ['알로에', 'normal', '베이직배지', 'herdier watchog'], ['아티', 'bug', '비틀배지', 'whirlipede/bug dwebble/bug leavanny'], ['카밀레', 'electric', '볼트배지', 'emolga joltik zebstrika'],
    ['야콘', 'ground', '퀘이크배지', 'krokorok palpitoad/ground excadrill'], ['풍란', 'flying', '제트배지', 'swoobat/flying unfezant swanna/flying'], ['담죽', 'ice', '아이시클배지', 'vanillish cryogonal beartic'], ['아이리스', 'dragon', '레전드배지', 'fraxure druddigon haxorus'],
    ['망초', 'ghost', '', 'cofagrigus golurk chandelure'], ['블래리', 'dark', '', 'liepard krookodile/dark bisharp/dark'], ['카틀레야', 'psychic', '', 'musharna gothitelle reuniclus'], ['연무', 'fighting', '', 'throh conkeldurr mienshao'],
    ['노간주', '', '', 'accelgor bouffalant druddigon volcarona']]],
};

export const hasLeague = (subject) => !!DATA[subject];
export const regionOf = (subject) => DATA[subject][0];
// 졸업한 지방에서만 열린다
export const leagueOpen = (state, subject) => hasLeague(subject) && !!(state.graduated && state.graduated[subject]);
// 저장: state.league[과목] = { n: 이긴 상대 수(0~13), round: 시즌, wins: 이긴 대결 수, used: 이번 시즌에 이긴 포켓몬, hall: 명예의 전당 }
const EMPTY = { n: 0, round: 1, wins: 0, used: [], hall: [] };
export const peek = (state, subject) => (state.league && state.league[subject]) || EMPTY;
export function record(state, subject) { const all = state.league || (state.league = {}); return all[subject] || (all[subject] = { n: 0, round: 1, wins: 0, used: [], hall: [] }); }
// 지금까지 모은 배지(지난 시즌에 챔피언이 됐으면 그 지방 배지는 모두 모은 것), 챔피언이 된 지방 수
const best = (r) => (r.hall.length ? GYMS : Math.min(GYMS, r.n));
export const badgesTotal = (state) => Object.keys(state.league || {}).reduce((a, k) => a + best(peek(state, k)), 0);
export const bestBadges = (state) => Math.max(0, ...Object.keys(state.league || {}).map((k) => best(peek(state, k))));
export const championRegions = (state) => Object.keys(state.league || {}).filter((k) => peek(state, k).hall.length).length;
export const LEAGUE_COUNT = Object.keys(DATA).length;
// 짧은 진행 상황: '🏅 배지 3/8', '⚔️ 사천왕 1/4', '🏆 챔피언'
export function leagueText(state, subject) {
  const r = peek(state, subject); if (!leagueOpen(state, subject)) return '';
  return r.n >= STEPS ? '🏆 챔피언' : r.n >= GYMS + ELITE ? '👑 챔피언에게 도전' : r.n >= GYMS ? `⚔️ 사천왕 ${r.n - GYMS}/${ELITE}` : `🏅 배지 ${r.n}/${GYMS}`;
}

// 이 타입에게 효과가 굉장한 타입들
export const strongTypes = (type) => Object.keys(TYPE_META).filter((t) => effectiveness(t, type) === 2);

// 문제 범위: 체육관은 첫 단계부터 차례로 올라가고, 사천왕은 뒤쪽 절반, 챔피언은 아주 쉬운 단계만 빼고 모두
export function stageRange(i, count) {
  if (i >= GYMS + ELITE) return [Math.floor(count / 3), count - 1];
  if (i >= GYMS) return [Math.floor(count / 2), count - 1];
  const lo = Math.floor((i * count) / GYMS); return [lo, Math.max(lo, Math.ceil(((i + 1) * count) / GYMS) - 1)];
}

// i번째 상대(0~7 체육관, 8~11 사천왕, 12 챔피언). 시즌이 오르면 레벨이 오르고 여유 기회가 조금 준다.
export function opponent(subject, i, round = 1) {
  const [name, type, badge, mons] = DATA[subject][1][i], champ = i === STEPS - 1, base = legendaryDef(creatureSubject(subject));
  const kind = champ ? 'champ' : i >= GYMS ? 'elite' : 'gym', lv = LEVEL0[subject] + i * 2 + (i >= GYMS ? 2 : 0) + (champ ? 2 : 0) + Math.min(60, (round - 1) * 12);
  const ids = mons.split(' '), team = ids.map((m, k) => {
    const [id, t] = m.split('/'), d = findDefAnywhere(id) || rivalDef(id), ace = k === ids.length - 1;
    return { ...d, type: t || d.type, isLegendary: false, scale: Math.max(1.05, Math.min(1.35, (d.scale || 1) + (ace ? 0.1 : 0))), lv: ace ? lv : lv - 2, hits: HITS + (ace && round > 1 ? 1 : 0) };
  });
  const hits = team.reduce((a, d) => a + d.hits, 0);
  return { i, kind, name, type, badge, team, lv, color: type ? typeColor(type) : base.colors.accent, turns: turnsFor(hits, team.length, round) + (champ ? 3 : 0), title: champ ? '챔피언' : kind === 'elite' ? `사천왕 · ${typeLabel(type)}` : `${typeLabel(type)} 체육관 관장` };
}
const LEVEL0 = { math: 18, korean: 13, english: 10, hanja: 14, science: 18, coding: 16 };     // 첫 관장의 레벨. 졸업할 때쯤이면 앞쪽 체육관은 수월하고, 사천왕부터 비슷해진다
export const HITS = 3;              // 상대 한 마리를 쓰러뜨리는 정답 수(상성이 보통일 때)
// 대결 전체에서 쓸 수 있는 기회. 한 마리를 쓰러뜨리는 마지막 공격은 기회를 쓰지 않는다.
const turnsFor = (hits, foes, round) => Math.max(hits, Math.round((hits - foes) * 1.6) + 4 - Math.min(2, round - 1));

// 대결 전에 하는 한마디
export const LINES = {
  rock: '바위처럼 단단하게! 쉽게 지지 않을걸?', water: '파도처럼 시원하게 몰아칠 거야!', electric: '짜릿짜릿한 승부를 보여 줄게!', grass: '풀숲의 힘을 얕보지 마!', poison: '독에 걸리지 않게 조심해!', psychic: '네 마음이 다 보이는걸?',
  fire: '활활 타오르는 승부다!', ground: '땅이 흔들릴 준비 됐니?', flying: '하늘 높이 날아 볼까?', bug: '작다고 얕보면 큰일 나!', normal: '평범해 보여도 아주 강하다고!', ghost: '후후… 깜짝 놀라게 해 줄게.', fighting: '힘과 힘으로 붙어 보자!',
  steel: '강철처럼 튼튼한 수비를 뚫어 봐!', ice: '꽁꽁 얼려 버릴 거야!', dragon: '드래곤의 힘을 보여 주마!', dark: '어둠 속에서 시작해 볼까?', fairy: '반짝반짝 눈부시게 이겨 줄게!', '': '여기까지 오다니 대단하구나! 온 힘을 다해 상대할게!',
};
