// 보스 배틀: 배틀을 여러 번 이기면 커다란 전설의 포켓몬이 나타나고, 내 포켓몬 셋이 한 팀이 되어 싸운다. 규칙의 숫자는 모두 여기에 있다.
//  - 체력과 피해를 '칸'으로 센다. 레벨은 따지지 않고 타입 상성만 따진다 → 누구를 데려가도 정답 다섯~일곱 번이면 이긴다.
//  - 정답 하나 = 앞에 선 포켓몬의 공격 한 칸과 별(⭐) 하나. 별이 셋 모이면 셋이 함께 두 칸짜리 합동 공격을 한다.
import * as C from '../creatures.js';

export const TEAM = 3, STARS = 3;
export const FIRST = 3, EVERY = 8;      // 배틀을 이만큼 이기면 나타난다(처음 / 그다음부터)
export const LATER = 4, AGAIN = 3;      // '나중에'라고 했을 때 / 졌을 때 다시 나타나기까지
export const UNIT = 50, HP = 9, JOINT = 2, TURNS = 13;      // 한 칸의 크기, 보스의 체력(칸), 합동 공격의 힘(칸), 풀 수 있는 문제 수
export const THROWS = 2, TIRED = 1.5;   // 볼을 던질 기회(다른 전설과 같다), 싸우느라 지쳐서 잘 잡히는 정도
export const XP = 5;                    // 이겼을 때 셋이 저마다 받는 경험치
export const MARKS = 3;                 // 체력바를 나눈 칸. 한 칸을 잃을 때마다 휘청거린다

// 내 공격의 상성 / 보스에게 한 번 맞을 때 잃는 체력(셋이 나누어 맞으므로 보통 배틀보다 아프다)
export const force = (e) => (e > 1 ? 1.5 : e < 1 ? 0.75 : 1);
export const pain = (e) => 36 * (e > 1 ? 1.4 : e < 1 ? 0.7 : 1);
// 졌던 보스는 그만큼 지친 채로 다시 나타난다(한 번에 한 칸씩, 세 칸까지)
export const hpOf = (tries) => (HP - Math.min(3, tries || 0)) * UNIT;

const uniq = (list) => [...new Map(list.map((d) => [d.id, d])).values()];
const wilds = (r) => C.getRegion(r).wild.filter((w) => w.legendary).map((w) => C.getCreatureDef(r, w.id));
export const BOSSES = uniq([...C.REAL_SUBJECTS.flatMap(wilds), ...C.REAL_SUBJECTS.map(C.legendaryDef)]);
// 지금 지방에서 만날 수 있는 보스: 그곳에 사는 전설 + 이미 졸업한 지방의 전설(졸업 시험의 전설은 졸업 전에 나오지 않는다)
export function pool(state, subject) {
  const cs = C.creatureSubject(subject), done = Object.keys(state.graduated || {}).filter((k) => state.graduated[k]).map(C.creatureSubject).filter((k) => C.REAL_SUBJECTS.includes(k));
  return uniq([...(C.getRegion(cs) ? [cs] : C.REAL_SUBJECTS).flatMap(wilds), ...done.map(C.legendaryDef)]);
}
// 아직 이겨 보지 않은 보스부터, 모두 이겨 봤으면 적게 이긴 보스부터
export function choose(state, subject, wins = {}, rng = Math.random) {
  const all = pool(state, subject), n = (d) => wins[d.id] || 0, low = Math.min(...all.map(n)), list = all.filter((d) => n(d) === low); return list[Math.floor(rng() * list.length)];
}
export const beaten = (state) => BOSSES.filter((d) => state.boss && state.boss.wins && state.boss.wins[d.id]);
