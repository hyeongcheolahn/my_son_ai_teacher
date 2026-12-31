// 색이 다른 포켓몬: 아주 가끔 나타난다. 오래 못 만나면 조금씩 더 잘 나타나 언젠가는 꼭 만난다(보통 35번쯤 싸우면 한 번).
// 저장: state.shinyWait = 마지막으로 만난 뒤 싸운 횟수, state.dexShiny = { 잡아 본 종: true }, owned[].shiny
export const SHINY_CATCH = 1.6, SHINY_TURNS = 3;      // 놓치면 속상하니 조금 더 잘 잡히고 조금 더 기다려 준다
// 그림에서 색 차이가 거의 보이지 않는 종은 뺀다(보통 색과 견주어 고름)
export const ALIKE = new Set(['typhlosion', 'haunter', 'gengar', 'goldeen', 'aron', 'glalie', 'elekid', 'whiscash', 'igglybuff', 'magearna', 'marshadow']);
const START = 20;                                     // 처음 한 번은 조금 빨리 만난다

export const shinyChance = (wait) => 0.01 + 0.0006 * wait;
export function rollShiny(state, def, rnd = Math.random) {
  if (ALIKE.has(def.id)) return false;
  const n = Number.isFinite(state.shinyWait) ? state.shinyWait : START, yes = rnd() < shinyChance(n); state.shinyWait = yes ? 0 : n + 1; return yes;
}
export const shinyKinds = (s) => Object.keys(s.dexShiny || {}).length;
