// 업적(배지) 시스템. 게임 상태 + 그 순간의 이벤트(ctx)를 보고 달성 여부를 판정한다.
// 달성하면 state.achievements[id] = 달성시각(ms) 으로 기록한다.
import { ITEMS, kindsFound } from './data/items.js';
import { shinyKinds } from './data/shiny.js';
import { heartsOf } from './data/care.js';
import { BOSSES, beaten } from './data/boss.js';
import { BABIES, hatchedKinds } from './data/eggs.js';
import { LEAGUE_COUNT, badgesTotal, bestBadges, championRegions } from './data/league.js';

const REAL = ['math', 'english', 'hanja', 'science', 'coding'];

export function caughtTotal(s) { return Object.values(s.dexCaught || {}).reduce((a, c) => a + c, 0); }
export function dexSeenCount(s) { return Object.keys(s.dexSeen || {}).length; }
// 공부방: 배운 수업, 도장, 통과한 단원(건너뛴 것은 세지 않는다)
const room = (s) => s.study || {}, learned = (s) => Object.values(room(s).lessons || {}).filter((x) => x && x.n >= 1).length, stamped = (s) => Object.keys(room(s).stamps || {}).length;
const unitsPassed = (s) => [...REAL, 'korean'].reduce((n, k) => n + Object.values((((s.subjects || {})[k] || {}).skills) || {}).filter((x) => x && x.mastered && x.attempts > 0).length, 0);
export function stickerTotal(s) { return Object.values(s.stickers || {}).reduce((a, c) => a + c, 0); }

// check(state, ctx) — ctx는 그 순간의 이벤트 플래그. 누적형은 state만 보면 된다.
export const ACHIEVEMENTS = [
  { id: 'first_correct', icon: '⭐', title: '첫 정답!', desc: '문제를 처음 맞혔어요', check: (s) => (s.totalCorrect || 0) >= 1 },
  { id: 'correct_50', icon: '📚', title: '문제 박사', desc: '정답 50개 달성', check: (s) => (s.totalCorrect || 0) >= 50 },
  { id: 'correct_200', icon: '🎓', title: '공부 마스터', desc: '정답 200개 달성', check: (s) => (s.totalCorrect || 0) >= 200 },
  { id: 'correct_500', icon: '👑', title: '천재 등장', desc: '정답 500개 달성', check: (s) => (s.totalCorrect || 0) >= 500 },
  { id: 'first_catch', icon: '🎯', title: '첫 포획!', desc: '포켓몬을 처음 잡았어요', check: (s) => caughtTotal(s) >= 1 },
  { id: 'catch_10', icon: '🎒', title: '친구 10마리', desc: '10마리 잡기', check: (s) => caughtTotal(s) >= 10 },
  { id: 'catch_30', icon: '🏕️', title: '친구 30마리', desc: '30마리 잡기', check: (s) => caughtTotal(s) >= 30 },
  { id: 'dex_15', icon: '📕', title: '도감 15종', desc: '15종 발견', check: (s) => dexSeenCount(s) >= 15 },
  { id: 'dex_40', icon: '📗', title: '도감 40종', desc: '40종 발견', check: (s) => dexSeenCount(s) >= 40 },
  { id: 'first_evolve', icon: '✨', title: '첫 진화!', desc: '포켓몬을 진화시켰어요', check: (s, c) => !!c.evolved },
  { id: 'mega_first', icon: '🔥', title: '메가진화!', desc: '메가진화에 성공했어요', check: (s, c) => !!c.mega },
  { id: 'tera_first', icon: '💎', title: '테라스탈!', desc: '테라스탈에 성공했어요', check: (s, c) => !!c.tera },
  { id: 'shiny_first', icon: '🌠', title: '색이 다른 친구!', desc: '색이 다른 포켓몬을 데려왔어요', check: (s) => shinyKinds(s) >= 1 },
  { id: 'egg_first', icon: '🐣', title: '반가워, 아기 포켓몬!', desc: '알에서 아기 포켓몬이 태어났어요', check: (s) => hatchedKinds(s) >= 1 },
  { id: 'egg_5', icon: '🥚', title: '알 돌보미', desc: '알에서 5종 만나기', check: (s) => hatchedKinds(s) >= 5 },
  { id: 'egg_all', icon: '🐥', title: '아기 포켓몬 박사', desc: `알에서 ${BABIES.length}종 모두 만나기`, check: (s) => hatchedKinds(s) >= BABIES.length },
  { id: 'power_first', icon: '💥', title: '센 기술 성공!', desc: '센 기술 도전 문제를 처음 맞혔어요', check: (s) => (s.powerWins || 0) >= 1 },
  { id: 'power_20', icon: '🥊', title: '도전왕!', desc: '센 기술 도전 문제 20개 맞히기', check: (s) => (s.powerWins || 0) >= 20 },
  { id: 'mission_first', icon: '🎯', title: '첫 미션 성공!', desc: '오늘의 미션을 처음 이뤘어요', check: (s) => (s.missionWins || 0) >= 1 },
  { id: 'mission_all', icon: '🎁', title: '오늘은 완벽해!', desc: '하루에 미션 세 개를 모두 이뤘어요', check: (s) => (s.missionDays || 0) >= 1 },
  { id: 'mission_7', icon: '🗝️', title: '미션 마스터', desc: '미션을 모두 이룬 날 7일', check: (s) => (s.missionDays || 0) >= 7 },
  { id: 'care_first', icon: '💗', title: '토닥토닥', desc: '포켓몬을 처음 쓰다듬어 줬어요', check: (s) => (s.pets || 0) >= 1 },
  { id: 'care_best', icon: '💞', title: '최고의 단짝!', desc: '한 포켓몬의 하트 5개를 모두 채웠어요', check: (s) => (s.owned || []).some((o) => heartsOf(o) >= 5) },
  { id: 'boss_first', icon: '🐲', title: '보스를 이겼다!', desc: '세 마리가 힘을 합쳐 보스를 처음 이겼어요', check: (s) => beaten(s).length >= 1 },
  { id: 'boss_4', icon: '⚔️', title: '최강의 팀!', desc: '서로 다른 보스 4종 이기기', check: (s) => beaten(s).length >= 4 },
  { id: 'boss_all', icon: '🐉', title: '전설을 넘어서', desc: `보스 ${BOSSES.length}종 모두 이기기`, check: (s) => beaten(s).length >= BOSSES.length },
  { id: 'lesson_1', icon: '📖', title: '첫 수업!', desc: '공부방에서 새로운 것을 처음 배웠어요', check: (s) => learned(s) >= 1 },
  { id: 'lesson_10', icon: '🏫', title: '배움이 쑥쑥', desc: '수업 10개 배우기', check: (s) => learned(s) >= 10 },
  { id: 'lesson_30', icon: '🦉', title: '척척박사', desc: '수업 30개 배우기', check: (s) => learned(s) >= 30 },
  { id: 'stamp_1', icon: '💮', title: '오늘의 공부 끝!', desc: '하루의 공부를 모두 마쳤어요', check: (s) => stamped(s) >= 1 },
  { id: 'stamp_10', icon: '📅', title: '꾸준함의 힘', desc: '도장 10개 모으기', check: (s) => stamped(s) >= 10 },
  { id: 'stamp_50', icon: '🏔️', title: '산을 옮기는 힘', desc: '도장 50개 모으기', check: (s) => stamped(s) >= 50 },
  { id: 'exam_pass', icon: '🔥', title: '단원 통과!', desc: '우두머리를 이기고 단원을 통과했어요', check: (s, c) => !!c.examPassed },
  { id: 'perfect_exam', icon: '💯', title: '만점왕!', desc: '우두머리 도전에서 한 문제도 틀리지 않았어요', check: (s, c) => !!c.perfectExam },
  { id: 'unit_10', icon: '🗻', title: '단원 10개!', desc: '단원 10개 통과하기', check: (s) => unitsPassed(s) >= 10 },
  { id: 'unit_30', icon: '🌋', title: '단원 30개!', desc: '단원 30개 통과하기', check: (s) => unitsPassed(s) >= 30 },
  { id: 'first_graduate', icon: '🏆', title: '첫 졸업!', desc: '전설을 잡고 졸업했어요', check: (s) => Object.keys(s.graduated || {}).length >= 1 },
  { id: 'all_graduate', icon: '🌈', title: '올 졸업!', desc: '모든 지방을 졸업했어요', check: (s) => REAL.every((k) => s.graduated && s.graduated[k]) },
  { id: 'league_first', icon: '🏅', title: '첫 체육관 배지!', desc: '체육관 관장을 처음 이겼어요', check: (s) => badgesTotal(s) >= 1 },
  { id: 'league_badges', icon: '🎖️', title: '배지 8개!', desc: '한 지방의 배지를 모두 모았어요', check: (s) => bestBadges(s) >= 8 },
  { id: 'league_champ', icon: '🏟️', title: '리그 챔피언!', desc: '포켓몬 리그에서 우승했어요', check: (s) => championRegions(s) >= 1 },
  { id: 'league_all', icon: '🌟', title: '최고의 트레이너!', desc: `${LEAGUE_COUNT}개 지방의 챔피언이 되기`, check: (s) => championRegions(s) >= LEAGUE_COUNT },
  { id: 'streak_3', icon: '🔥', title: '3일 연속!', desc: '3일 연속으로 공부했어요', check: (s) => (s.streak || 0) >= 3 },
  { id: 'streak_7', icon: '🗓️', title: '일주일 개근!', desc: '7일 연속으로 공부했어요', check: (s) => (s.streak || 0) >= 7 },
  { id: 'minigame_win', icon: '🕹️', title: '미니게임 승리!', desc: '미니게임에서 이겼어요', check: (s, c) => !!c.minigameWin },
  { id: 'sticker_10', icon: '🎉', title: '스티커 수집가', desc: '스티커 10장 모으기', check: (s) => stickerTotal(s) >= 10 },
  { id: 'item_10', icon: '🧺', title: '아이템 탐험가', desc: '아이템 10종 찾기', check: (s) => kindsFound(s) >= 10 },
  { id: 'item_all', icon: '🎁', title: '가방 완성!', desc: `아이템 ${ITEMS.length}종 모두 찾기`, check: (s) => kindsFound(s) >= ITEMS.length },
  { id: 'item_master', icon: '🟣', title: '최고의 볼!', desc: '마스터볼을 찾았어요', check: (s) => !!(s.itemsFound && s.itemsFound.master) },
];

// 아직 못 받은 업적 중 지금 조건을 만족하는 것을 모두 해금하고, 새로 해금된 목록을 돌려준다.
export function checkAchievements(state, ctx = {}) {
  if (!state.achievements) state.achievements = {};
  const newly = [];
  for (const a of ACHIEVEMENTS) {
    if (state.achievements[a.id]) continue;
    let ok = false;
    try { ok = !!a.check(state, ctx); } catch { ok = false; }
    if (ok) { state.achievements[a.id] = Date.now(); newly.push(a); }
  }
  return newly;
}

export function achievementProgress(state) {
  const done = ACHIEVEMENTS.filter((a) => state.achievements && state.achievements[a.id]).length;
  return { done, total: ACHIEVEMENTS.length };
}
