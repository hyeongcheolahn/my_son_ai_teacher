// 타입별 기술 풀(각 2~3개). 공격마다 랜덤으로 하나 골라 이름을 보여 주고 전용 연출을 재생한다.
// fx: 연출 이름 → src/gfx/moves.js 의 MV[fx]
export const MOVES = {
  fire: [{ name: '불꽃세례', fx: 'ember' }, { name: '화염방사', fx: 'flame' }, { name: '불대문자', fx: 'fireBlast' }],
  water: [{ name: '물대포', fx: 'waterGun' }, { name: '거품광선', fx: 'bubbleBeam' }, { name: '하이드로펌프', fx: 'hydroPump' }],
  grass: [{ name: '잎날가르기', fx: 'razorLeaf' }, { name: '씨앗폭탄', fx: 'seedBomb' }, { name: '솔라빔', fx: 'solarBeam' }],
  electric: [{ name: '전기쇼크', fx: 'thunderShock' }, { name: '10만볼트', fx: 'thunderbolt' }, { name: '번개', fx: 'thunder' }],
  ice: [{ name: '얼음뭉치', fx: 'iceShard' }, { name: '냉동빔', fx: 'iceBeam' }],
  psychic: [{ name: '염동력', fx: 'confusion' }, { name: '사이코키네시스', fx: 'psychic' }, { name: '사이코쇼크', fx: 'psyshock' }],
  dragon: [{ name: '용의숨결', fx: 'dragonBreath' }, { name: '드래곤클로', fx: 'dragonClaw' }, { name: '역린', fx: 'outrage' }],
  normal: [{ name: '몸통박치기', fx: 'tackle' }, { name: '할퀴기', fx: 'scratch' }, { name: '덤벼들기', fx: 'bodySlam' }],
  bug: [{ name: '벌레의저항', fx: 'struggleBug' }, { name: '시저크로스', fx: 'xScissor' }],
  rock: [{ name: '스톤샤워', fx: 'rockSlide' }, { name: '락블레스트', fx: 'rockBlast' }],
  ground: [{ name: '진흙뿌리기', fx: 'mudSlap' }, { name: '땅고르기', fx: 'bulldoze' }],
  flying: [{ name: '에어슬래시', fx: 'airSlash' }, { name: '브레이브버드', fx: 'braveBird' }],
  poison: [{ name: '독찌르기', fx: 'poisonJab' }, { name: '오물폭탄', fx: 'sludgeBomb' }],
  fighting: [{ name: '안다리걸기', fx: 'lowKick' }, { name: '인파이트', fx: 'closeCombat' }],
  ghost: [{ name: '섀도볼', fx: 'shadowBall' }, { name: '그림자펀치', fx: 'shadowPunch' }],
  dark: [{ name: '깨물어부수기', fx: 'crunch' }, { name: '악의파동', fx: 'darkPulse' }],
  steel: [{ name: '메탈클로', fx: 'metalClaw' }, { name: '러스터캐넌', fx: 'flashCannon' }],
  fairy: [{ name: '페어리윈드', fx: 'fairyWind' }, { name: '문포스', fx: 'moonblast' }],
};

// 필살기: 내 포켓몬의 마지막 일격(상대가 기절하는 공격)에만 나온다. ult → src/gfx/moves.js 의 UL[ult]
const ULT = {
  fire: '블러스트번', water: '하이드로캐논', grass: '하드플랜트', electric: '볼트태클', ice: '절대영도', psychic: '사이코부스트',
  dragon: '용성군', normal: '기가임팩트', bug: '메가폰', rock: '스톤에지', ground: '지진', flying: '폭풍',
  poison: '더스트슈트', fighting: '기합구슬', ghost: '섀도다이브', dark: '나이트버스트', steel: '코멧펀치', fairy: '매지컬샤인',
};

export function pickMove(type, rng = Math.random) {
  const pool = MOVES[type] || MOVES.normal;
  return pool[Math.floor(rng() * pool.length)];
}
export function pickUltimate(type) {
  const t = ULT[type] ? type : 'normal';
  return { name: ULT[t], ult: t };
}
