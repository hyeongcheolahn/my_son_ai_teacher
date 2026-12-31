// 기술 표와 배우는 규칙. 이름은 모두 공식 한국어 기술 이름이고, 자기 타입의 기술만 쓴다(상성이 언제나 포켓몬의 타입과 같게).
//  - 진화하거나 레벨이 오르면 단계(rank 1~3)가 올라 한 단계 센 기술을 배운다. 보통 공격은 그 단계, 필살기(마지막 일격)는 한 단계 위의 기술이다.
//  - 다 자란 뒤에는 두 번째 기술(Lv.16 또는 메가진화) → 테라버스트 → Z기술(Lv.25) → 거다이맥스/다이맥스 기술(Lv.35)을 차례로 더 배운다.
//  - 어떤 포켓몬이 표의 몇 번째 기술을 배우는지는 learn.js에 있다(실제로 배울 수 있는 기술만 고른 것).
import { josa, superForm } from '../creatures.js';
import { LEARN } from './learn.js';

// 타입마다 [1단계, 2단계, 3단계, 필살기, 두 번째 기술]. '이름:연출', *가 붙으면 필살기 안무(gfx/moves.js의 UL), 아니면 MV
const LIST = {
  fire: [['불꽃세례:ember'], ['화염방사:flame'], ['불대문자:fireBlast'], ['오버히트:*overheat', '블라스트번:*fire'], ['플레어드라이브:flareBlitz', '열풍:heatWave']],
  water: [['물대포:waterGun', '아쿠아제트:aquaJet'], ['물의파동:waterPulse', '거품광선:bubbleBeam'], ['파도타기:surf', '하이드로펌프:hydroPump', '폭포오르기:waterfall', '아쿠아테일:aquaTail'], ['하이드로펌프:*water', '하이드로캐논:*water'], ['폭포오르기:waterfall', '파도타기:surf', '아쿠아테일:aquaTail', '물수리검:waterShuriken', '거품광선:bubbleBeam', '물의파동:waterPulse']],
  grass: [['잎날가르기:razorLeaf', '덩굴채찍:vineWhip', '메가드레인:gigaDrain', '흡수:gigaDrain'], ['씨폭탄:seedBomb', '에너지볼:energyBall', '기가드레인:gigaDrain'], ['솔라빔:solarBeam'], ['리프스톰:*leafStorm', '하드플랜트:*grass'], ['에너지볼:energyBall', '리프블레이드:leafBlade', '꽃보라:petalBlizzard', '씨폭탄:seedBomb']],
  electric: [['전기쇼크:thunderShock', '스파크:spark'], ['10만볼트:thunderbolt', '방전:discharge', '와일드볼트:wildCharge'], ['번개:thunder', '10만볼트:thunderbolt'], ['전자포:*zapCannon', '볼트태클:*electric', '번개:thunder'], ['와일드볼트:wildCharge', '방전:discharge']],
  ice: [['얼음뭉치:iceShard', '눈싸라기:powderSnow'], ['냉동빔:iceBeam', '얼어붙은바람:icyWind', '오로라빔:auroraBeam'], ['눈보라:blizzard', '냉동빔:iceBeam'], ['절대영도:*ice', '눈보라:blizzard'], ['고드름떨구기:icicleCrash', '얼어붙은바람:icyWind', '오로라빔:auroraBeam', '냉동펀치:icePunch']],
  psychic: [['염동력:confusion', '어시스트파워:confusion'], ['환상빔:psybeam', '사이코쇼크:psyshock'], ['사이코키네시스:psychic', '사이코쇼크:psyshock'], ['미래예지:*psychic', '사이코키네시스:psychic'], ['사념의박치기:zenHeadbutt', '사이코쇼크:psyshock']],
  dragon: [['용의숨결:dragonBreath', '회오리:twister'], ['드래곤클로:dragonClaw', '용의파동:dragonPulse'], ['역린:outrage'], ['용성군:*dragon'], ['드래곤다이브:dragonRush', '용의파동:dragonPulse', '드래곤클로:dragonClaw']],
  normal: [['몸통박치기:tackle', '할퀴기:scratch', '전광석화:quickAttack', '에코보이스:echoVoice', '힘껏치기:headbutt'], ['스피드스타:swift', '베어가르기:slash', '박치기:headbutt'], ['누르기:bodySlam', '하이퍼보이스:hyperVoice', '이판사판태클:doubleEdge'], ['기가임팩트:*normal', '파괴광선:*hyperBeam', '이판사판태클:doubleEdge', '폭음파:*boomburst', '하이퍼보이스:hyperVoice'], ['이판사판태클:doubleEdge', '트라이어택:triAttack', '누르기:bodySlam', '하이퍼보이스:hyperVoice', '스피드스타:swift', '박치기:headbutt', '돌진:headbutt']],
  bug: [['벌레의저항:struggleBug', '벌레먹기:bugBite'], ['시그널빔:signalBeam', '벌레먹기:bugBite', '은빛바람:silverWind', '시저크로스:xScissor'], ['덤벼들기:lunge', '흡혈:leechLife', '시저크로스:xScissor', '시그널빔:signalBeam', '은빛바람:silverWind', '엄습하는일격:lunge'], ['벌레의야단법석:*bugRoar', '메가혼:*bug', '시저크로스:xScissor', '엄습하는일격:lunge'], ['은빛바람:silverWind', '흡혈:leechLife', '덤벼들기:lunge', '벌레의야단법석:bugBuzz', '유턴:uTurn', '연속자르기:furyCutter']],
  rock: [['돌떨구기:rockThrow', '떨어뜨리기:rockThrow'], ['록블라스트:rockBlast'], ['스톤샤워:rockSlide'], ['스톤에지:*rock'], ['원시의힘:ancientPower', '파워젬:powerGem']],
  ground: [['진흙뿌리기:mudSlap'], ['땅고르기:bulldoze'], ['대지의힘:earthPower'], ['지진:*ground'], ['구멍파기:dig', '10만마력:highHorsepower']],
  flying: [['바람일으키기:gust', '쪼기:peck'], ['제비반환:aerialAce'], ['에어슬래시:airSlash', '회전부리:drillPeck', '공중날기:fly'], ['폭풍:*flying', '불새:braveBird'], ['브레이브버드:braveBird', '공중날기:fly']],
  poison: [['독침:poisonSting', '애시드봄:acidSpray', '맹독엄니:poisonFang'], ['독찌르기:poisonJab', '오물공격:sludge', '베놈쇼크:acidSpray'], ['오물폭탄:sludgeBomb', '크로스포이즌:crossPoison'], ['더스트슈트:*poison', '오물폭탄:sludgeBomb'], ['오물웨이브:sludgeWave']],
  fighting: [['안다리걸기:lowKick', '깨뜨리다:brickBreak'], ['깨뜨리다:brickBreak'], ['인파이트:closeCombat'], ['기합구슬:*fighting'], ['폭발펀치:dynamicPunch', '드레인펀치:drainPunch', '파동탄:auraSphere', '트리플킥:tripleKick', '깨뜨리다:brickBreak']],
  ghost: [['놀래키기:astonish', '야습:shadowSneak'], ['섀도클로:shadowClaw', '섀도펀치:shadowPunch', '병상첨병:hex'], ['섀도볼:shadowBall'], ['고스트다이브:*ghost'], ['병상첨병:hex', '괴상한바람:ominousWind', '섀도펀치:shadowPunch', '섀도클로:shadowClaw']],
  dark: [['물기:bite', '탁쳐서떨구기:knockOff', '속여때리기:suckerPunch', '바크아웃:snarl'], ['깨물어부수기:crunch', '기습:suckerPunch', '깜짝베기:nightSlash', '속여때리기:suckerPunch'], ['깜짝베기:nightSlash', '깨물어부수기:crunch', '지옥찌르기:throatChop', '기습:suckerPunch'], ['악의파동:*dark'], ['지옥찌르기:throatChop', '기습:suckerPunch', '깜짝베기:nightSlash', '탁쳐서떨구기:knockOff', '바크아웃:snarl']],
  steel: [['메탈클로:metalClaw', '자이로볼:gyroBall'], ['아이언헤드:ironHead', '마그넷봄:magnetBomb'], ['러스터캐논:flashCannon'], ['철제광선:*steelBeam', '코멧펀치:*steel'], ['자이로볼:gyroBall', '아이언테일:ironTail', '마그넷봄:magnetBomb', '미러샷:mirrorShot', '아이언헤드:ironHead']],
  fairy: [['요정의바람:fairyWind', '차밍보이스:disarmingVoice'], ['드레인키스:drainingKiss', '치근거리기:playRough'], ['문포스:moonblast', '치근거리기:playRough'], ['매지컬샤인:*fairy'], ['치근거리기:playRough', '매혹의보이스:disarmingVoice']],
};
const parse = (s) => { const [name, k] = s.split(':'); return k[0] === '*' ? { name, ult: k.slice(1) } : { name, fx: k }; };
const TABLE = Object.fromEntries(Object.entries(LIST).map(([t, rows]) => [t, rows.map((r) => r.map(parse))]));

// Z기술과 다이맥스 기술: 준비 동작(pre) 뒤에 그 타입의 필살기 안무가 이어진다
const Z = { fire: '다이내믹풀플레임', water: '슈퍼아쿠아토네이도', grass: '블룸샤인엑스트라', electric: '스파킹기가볼트', ice: '레이징지오프리즈', psychic: '맥시멈사이브레이커', dragon: '얼티메이트드래곤번', normal: '울트라대시어택', bug: '절대포식회전참', rock: '월즈엔드폴', ground: '라이징랜드오버', flying: '파이널다이브클래시', poison: '애시드포이즌딜리트', fighting: '전력무쌍격렬권', ghost: '무한암야로의유인', dark: '블랙홀이클립스', steel: '초월나선연격', fairy: '러블리스타임팩트' };
const MAX = { fire: '다이번', water: '다이스트림', grass: '다이그래스', electric: '다이썬더', ice: '다이아이스', psychic: '다이사이코', dragon: '다이드라군', normal: '다이어택', bug: '다이웜', rock: '다이록', ground: '다이어스', flying: '다이제트', poison: '다이애시드', fighting: '다이너클', ghost: '다이할로우', dark: '다이아크', steel: '다이스틸', fairy: '다이페어리' };
const GMAX = { charizard: { name: '거다이옥염', ult: 'gmaxFire' }, blastoise: { name: '거다이포격', ult: 'gmaxWater' }, venusaur: { name: '거다이편달', ult: 'gmaxGrass' } };
const OTHER = { fire: 'overheat', grass: 'leafStorm', electric: 'zapCannon', normal: 'hyperBeam', bug: 'bugRoar', steel: 'steelBeam' };   // 필살기 안무가 둘인 타입: 이미 쓰는 것 말고 다른 쪽
// 전설의 포켓몬만의 기술. type: 포켓몬의 타입과 다른 기술(그래도 피해는 포켓몬의 타입으로 센다)
const SIGN = {
  mewtwo: { name: '사이코브레이크', ult: 'psystrike' }, lugia: { name: '에어로블라스트', ult: 'aeroblast', type: 'flying' }, rayquaza: { name: '화룡점정', ult: 'dragonAscent', type: 'flying' }, zygarde: { name: '코어퍼니셔', ult: 'coreEnforcer' },
  arceus: { name: '심판의뭉치', ult: 'judgment' }, zacian: { name: '거수참', ult: 'behemothBlade', type: 'steel' }, zamazenta: { name: '거수탄', ult: 'behemothBash', type: 'steel' },
};
const TERA = { name: '테라버스트', ult: 'teraBurst' };

const CODE = new Map(Object.entries(LEARN).flatMap(([c, ids]) => ids.split(' ').map((id) => [id, c])));
const type = (t) => (TABLE[t] ? t : 'normal');
// 이 포켓몬의 i번째 칸(0~3 단계, 4 두 번째 기술). 배우지 않으면 null
function slot(d, i) { const T = TABLE[type(d.type)][i], c = (CODE.get(d.id) || '00000')[i]; return c === '-' ? null : T[c] || T[0]; }

// 기술 단계: 아직 진화할 수 있으면 진화한 만큼, 다 자랐으면 레벨도 함께 본다(혼자인 포켓몬도 자란다)
export function rankOf(d, lv = 1) { return d.isLegendary ? 3 : d.evolvesToId ? Math.min(3, d.stage || 1) : Math.max(d.stage || 1, lv >= 12 ? 3 : lv >= 5 ? 2 : 1); }

// 진화할 수 있는 레벨. 알에서 태어난 포켓몬(born: 태어난 레벨)은 아기일 때 조금 더 함께 지낸 다음 진화한다
export const evoLevel = (o, d) => (d.stage === 1 ? Math.max(5, (o.born || 0) + 2) : Math.max(12, (o.born || 0) + 6));

// 지금 쓸 수 있는 기술 { rank, atk: 보통 공격, fin: 필살기 }. 둘 다 새로 배운 것이 앞에 온다.
// o: { lv, form, tera }, d: 기본 모습의 def(진화 단계와 타입). foe면 Z·다이맥스는 쓰지 않는다
export function kit(o, d, foe = false) {
  const t = type(d.type), r = rankOf(d, o.lv), top = SIGN[d.id] || slot(d, r), atk = [slot(d, r - 1)], fin = [top]; if (r < 3) return { rank: r, atk, fin };
  const second = slot(d, 4), alt = OTHER[t] && top.ult === t ? OTHER[t] : t, giant = superForm(d.id, 'gmax');
  if (o.form === 'gmax') { atk[0] = { ...top, quick: true }; fin[0] = GMAX[d.id]; }
  if (second && (superForm(d.id, 'mega') ? o.form : o.lv >= 16)) { if (o.form === 'gmax') atk.push(second); else atk.unshift(second); }
  if (!foe) {
    const z = o.lv >= 25 && o.form !== 'gmax', tera = () => o.tera && fin.unshift(TERA), late = !!superForm(d.id, 'mega'); if (!late) tera();
    if (z) fin.unshift({ name: Z[t], ult: alt, pre: 'z' }); if (late) tera(); if (o.lv >= 35 && !giant) fin.unshift({ name: MAX[t], ult: t, pre: 'max' });
  }
  return { rank: r, atk, fin };
}

// 다 자란 포켓몬이 앞으로 거칠 모습: [레벨, 그때의 변신]
const ahead = (d) => { const m = superForm(d.id, 'mega'), g = superForm(d.id, 'gmax'); return [[5], [12], [16], m ? [18, 'mega'] : [20, 'tera'], [25], [30, g ? 'gmax' : m ? 'tera' : ''], [35], [40, g ? 'tera' : '']]; };
const DO = { mega: '메가진화하면', gmax: '거다이맥스하면', tera: '테라스탈하면' };
export const fresh = (now, old) => { const has = new Set(old.map((m) => m.name)); return now.filter((m) => !has.has(m.name)); };

// 다음에 배울 기술 { when: 언제, lv: 필요한 레벨, atk, fin }. 더 없으면 null. next: 진화하면 될 모습의 def
export function nextMoves(o, d, next) {
  const now = kit(o, d), gain = (s, e) => { const k = kit(s, e), a = fresh(k.atk, now.atk)[0], f = fresh(k.fin, now.fin)[0]; return a || f ? { atk: a, fin: f } : null; };
  if (next) { const g = gain(o, next); return g && { when: '진화하면', to: next, lv: evoLevel(o, d), ...g }; }
  let s = { lv: o.lv, form: o.form, tera: o.tera };
  for (const [lv, f] of ahead(d)) {
    if ((f === 'mega' && s.form) || (f === 'gmax' && s.form === 'gmax') || (f === 'tera' && s.tera) || (!f && s.lv >= lv)) continue;
    s = { ...s, lv: Math.max(s.lv, lv), ...(f === 'tera' ? { tera: true } : f ? { form: f } : {}) }; const g = gain(s, d); if (g) return { when: f ? DO[f] : `${josa(`Lv.${lv}`, '이', '가')} 되면`, lv, ...g };
  }
  return null;
}

// 화면 확인용 도구가 쓰는 전체 목록
export const ALL = TABLE;
export const EXTRA = [...Object.values(GMAX), ...Object.values(SIGN), TERA];
export { Z, MAX };
