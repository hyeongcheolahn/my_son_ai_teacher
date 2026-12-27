// 포켓몬 알에서 태어나는 아기 포켓몬과 그 진화 가족. 모두 공식 포켓몬·공식 한국어 이름이고, 기술을 실제로 배울 수 있는 아기만 골랐다.
// 알에서 태어난 포켓몬은 지방 소속이 'egg'라서 어느 지방에서나 함께 싸우고, 이 가족 순서대로 끝까지 진화한다(야생에서 잡은 같은 종류와는 따로다).
import { fams } from './wild_extra.js';
import { ALIKE } from './shiny.js';

export const FAMILIES = [
  [[172, '피츄', 'Pichu', 'electric'], [25, '피카츄', 'Pikachu', 'electric'], [26, '라이츄', 'Raichu', 'electric']],
  [[173, '삐', 'Cleffa', 'fairy'], [35, '삐삐', 'Clefairy', 'fairy'], [36, '픽시', 'Clefable', 'fairy']],
  [[174, '푸푸린', 'Igglybuff', 'normal'], [39, '푸린', 'Jigglypuff', 'normal'], [40, '푸크린', 'Wigglytuff', 'normal']],
  [[175, '토게피', 'Togepi', 'fairy'], [176, '토게틱', 'Togetic', 'fairy'], [468, '토게키스', 'Togekiss', 'fairy']],
  [[240, '마그비', 'Magby', 'fire'], [126, '마그마', 'Magmar', 'fire'], [467, '마그마번', 'Magmortar', 'fire']],
  [[239, '에레키드', 'Elekid', 'electric'], [125, '에레브', 'Electabuzz', 'electric'], [466, '에레키블', 'Electivire', 'electric']],
  [[298, '루리리', 'Azurill', 'normal'], [183, '마릴', 'Marill', 'water'], [184, '마릴리', 'Azumarill', 'water']],
  [[406, '꼬몽울', 'Budew', 'grass'], [315, '로젤리아', 'Roselia', 'grass'], [407, '로즈레이드', 'Roserade', 'grass']],
  [[440, '핑복', 'Happiny', 'normal'], [113, '럭키', 'Chansey', 'normal'], [242, '해피너스', 'Blissey', 'normal']],
  [[447, '리오르', 'Riolu', 'fighting'], [448, '루카리오', 'Lucario', 'fighting']],
  [[446, '먹고자', 'Munchlax', 'normal'], [143, '잠만보', 'Snorlax', 'normal']],
  [[238, '뽀뽀라', 'Smoochum', 'ice'], [124, '루주라', 'Jynx', 'ice']],
  [[236, '배루키', 'Tyrogue', 'fighting'], [237, '카포에라', 'Hitmontop', 'fighting']],
  [[438, '꼬지지', 'Bonsly', 'rock'], [185, '꼬지모', 'Sudowoodo', 'rock']],
  [[439, '흉내내', 'MimeJr', 'psychic'], [122, '마임맨', 'MrMime', 'psychic']],
  [[458, '타만타', 'Mantyke', 'water'], [226, '만타인', 'Mantine', 'water']],
].map((f) => fams(f));
for (const [baby] of FAMILIES) baby.baby = true;
export const BABIES = FAMILIES.map((f) => f[0].id);
export const EGG_DEFS = new Map(FAMILIES.flat().map((e) => [e.id, e]));

const NEED = [10, 15, 20, 25];       // 첫 번째, 두 번째 … 알이 깨어나기까지 맞힐 문제 수(네 번째부터는 25)
export const REST = 1;               // 알이 깨어난 뒤 다음 알을 찾기까지 쉬는 배틀 수
export const FIRST = 5;              // 처음 시작한 아이는 문제를 5개 맞힌 다음부터 알을 받는다
const SHINY = 0.05;                  // 알에서는 색이 다른 포켓몬이 야생보다 잘 태어난다

export const hatchedKinds = (s) => BABIES.filter((id) => (s.hatched || {})[id]).length;
export const hatchedTotal = (s) => Object.values(s.hatched || {}).reduce((a, c) => a + c, 0);
// 새 알 하나. 아직 만나지 못한 아기부터 나온다
export function newEgg(s, rnd = Math.random) {
  const left = BABIES.filter((id) => !(s.hatched || {})[id]), pool = left.length ? left : BABIES, id = pool[Math.floor(rnd() * pool.length)];
  return { id, n: 0, need: NEED[Math.min(hatchedTotal(s), NEED.length - 1)], ...(rnd() < SHINY && !ALIKE.has(id) ? { shiny: true } : {}) };
}
// 저장에서 읽은 알이 쓸 만한지(아니면 없는 것으로 친다)
export const goodEgg = (e) => (e && EGG_DEFS.has(e.id) && e.need > 0 && e.n >= 0 ? e : null);
// 금이 간 정도 0~3
export const crackOf = (e) => (e.n >= e.need ? 3 : e.n >= e.need * 0.66 ? 2 : e.n >= e.need * 0.33 ? 1 : 0);
// 알마다 다른 느낌(태어날 포켓몬의 타입 힌트)
export const FEEL = {
  electric: '가끔 찌릿찌릿해요', fairy: '반짝반짝 빛이 나요', normal: '포근하고 말랑한 느낌이에요', fire: '따끈따끈해요', grass: '싱그러운 풀 냄새가 나요', fighting: '안에서 콩콩 발차기를 해요',
  ice: '만지면 시원해요', rock: '돌처럼 묵직해요', psychic: '혼자서 살짝 떠오를 때가 있어요', water: '찰랑찰랑 물소리가 나요',
};
