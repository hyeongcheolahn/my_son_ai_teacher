// 종 id → 전국도감 번호. 진짜 포켓몬 공식 일러스트(PokéAPI)를 불러올 때 사용.
// 이미지는 jsDelivr가 미러링하는 PokeAPI/sprites 저장소에서 로드(앞면 official-artwork).
import { eggUrl } from './eggart.js';

export const DEX = {
  // 관동(math)
  bulbasaur: 1, ivysaur: 2, venusaur: 3,
  charmander: 4, charmeleon: 5, charizard: 6,
  squirtle: 7, wartortle: 8, blastoise: 9,
  caterpie: 10, metapod: 11, butterfree: 12,
  pikachu: 25, raichu: 26,
  jigglypuff: 39, psyduck: 54, eevee: 133, mewtwo: 150,
  // 칼로스(english)
  chespin: 650, quilladin: 651, chesnaught: 652,
  fennekin: 653, braixen: 654, delphox: 655,
  froakie: 656, frogadier: 657, greninja: 658,
  bunnelby: 659, diggersby: 660,
  fletchling: 661, fletchinder: 662,
  dedenne: 702, xerneas: 716,
  // 성도(hanja)
  chikorita: 152, bayleef: 153, meganium: 154,
  cyndaquil: 155, quilava: 156, typhlosion: 157,
  totodile: 158, croconaw: 159, feraligatr: 160,
  hoothoot: 163, pichu: 172,
  mareep: 179, flaaffy: 180, ampharos: 181,
  marill: 183, lugia: 249,
  // 호연(science)
  treecko: 252, grovyle: 253, sceptile: 254,
  torchic: 255, combusken: 256, blaziken: 257,
  mudkip: 258, marshtomp: 259, swampert: 260,
  zigzagoon: 263, linoone: 264,
  ralts: 280, kirlia: 281, gardevoir: 282,
  rayquaza: 384,
};

// 공식 그림은 거의 모두 왼쪽을 본다. 오른쪽을 보는 예외만 적어 두고, 서로 마주 보게 좌우를 뒤집을 때 쓴다.
// (404장을 모두 눈으로 확인해 고른 목록. 몸과 얼굴 방향이 다르면 얼굴을 기준으로 한다)
const FACES_RIGHT = new Set([
  'blastoise', 'ivysaur', 'pidgeot', 'sandslash', 'ninetales', 'persian', 'venonat', 'kadabra', 'drowzee', 'voltorb', 'rapidash', 'goldeen', 'dratini', 'zacian',
  'tyrunt', 'pyroar', 'helioptile', 'sliggoo', 'xerneas', 'cyndaquil', 'quilava', 'marill', 'wooper', 'granbull', 'misdreavus', 'qwilfish', 'shuckle', 'corsola', 'miltank',
  'blaziken', 'wurmple', 'cascoon', 'dustox', 'lombre', 'swalot', 'sealeo', 'absol', 'trapinch',
  'hitmonlee', 'crobat', 'umbreon', 'nosepass', 'mawile', 'cranidos', // 포켓몬 리그
  'cleffa', 'wigglytuff', 'blissey', 'munchlax', // 알에서 태어나는 가족
  10034, 10196, 10197, 10065, // 메가 리자몽·거다이맥스 리자몽·거다이맥스 거북왕·메가 나무킹
]);

// 그림 열쇠: 종 이름 또는 폼 아트 번호(예: 10034 = 메가 리자몽 X). 색이 다른 포켓몬은 뒤에 '*'가 붙는다.
export const artOf = (def) => { const k = def.formArt != null ? def.formArt : def.id; return def.shiny ? k + '*' : k; };
export const plainArt = (key) => (typeof key !== 'string' || !key.endsWith('*') ? key : /^\d/.test(key) ? parseInt(key, 10) : key.slice(0, -1));
export const facesRight = (key) => FACES_RIGHT.has(plainArt(key));
export function artUrl(key) {
  if (typeof key === 'string' && key.startsWith('egg:')) { const [, type, crack] = key.split(':'); return eggUrl(type, +crack, 512); }      // 포켓몬 알(직접 그린 그림)
  const k = plainArt(key), n = typeof k === 'number' ? k : DEX[k];
  if (!n) return null;
  return `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/other/official-artwork/${k === key ? '' : 'shiny/'}${n}.png`;
}
