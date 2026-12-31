// 환상의 포켓몬: 한 주에 도장 다섯 개를 모은 아이에게만 한 마리씩 찾아온다(언제 오는지는 plan.js의 invite).
// 모두 공식 포켓몬·공식 한국어 이름이고, 다른 지방에서는 만날 수 없는 포켓몬만 골랐다. 지방 소속이 'rare'라서 알에서 태어난 포켓몬처럼 어느 지방에서나 함께 싸운다.
import { fams } from './wild_extra.js';
import { ALIKE } from './shiny.js';

// 찾아오는 차례
export const RARES = [
  [151, '뮤', 'Mew', 'psychic'], [251, '세레비', 'Celebi', 'grass'], [385, '지라치', 'Jirachi', 'steel'], [490, '마나피', 'Manaphy', 'water'],
  [492, '쉐이미', 'Shaymin', 'grass'], [386, '테오키스', 'Deoxys', 'psychic'], [719, '디안시', 'Diancie', 'fairy'], [807, '제라오라', 'Zeraora', 'electric'],
  [491, '다크라이', 'Darkrai', 'dark'], [720, '후파', 'Hoopa', 'ghost'], [489, '피오네', 'Phione', 'water'], [721, '볼케니온', 'Volcanion', 'fire'],
  [801, '마기아나', 'Magearna', 'steel'], [802, '마샤도', 'Marshadow', 'fighting'], [893, '자루도', 'Zarude', 'dark'], [809, '멜메탈', 'Melmetal', 'steel'],
].map((m) => fams([m])[0]);
for (const e of RARES) e.legendary = true;      // 기술과 크기는 전설과 같다
export const RARE_DEFS = new Map(RARES.map((e) => [e.id, e]));
export const rareKinds = (s) => RARES.filter((e) => (s.dexCaught || {})[e.id]).length;

// 다음에 찾아올 포켓몬 { id, shiny }: 아직 데려오지 못한 것부터 차례대로. 모두 데려왔으면 색이 다른 모습으로 다시 찾아온다(색이 거의 같아 보이는 둘은 빼고)
export function nextRare(state, rnd = Math.random) {
  const got = state.dexCaught || {}, glow = state.dexShiny || {}, a = RARES.find((e) => !got[e.id]); if (a) return { id: a.id };
  const all = RARES.filter((e) => !ALIKE.has(e.id)), b = all.find((e) => !glow[e.id]) || all[Math.floor(rnd() * all.length)]; return { id: b.id, shiny: true };
}
