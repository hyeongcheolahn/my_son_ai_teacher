// 오늘의 미션: 하루에 세 개(풀기·잡기·도전)를 새로 뽑는다. 하나를 이룰 때마다 처음부터 보여 준 상품을, 셋을 모두 이루면 선물 상자를 준다.
// 10분쯤 놀면 다 이룰 수 있는 크기로만 만들고, 아이가 지금 할 수 없는 것(없는 열매 주기, 이 지방에 없는 타입 등)은 뽑지 않는다.
import * as C from '../creatures.js';
import { ITEMS, countOf, itemById } from './items.js';

export const START = 10;             // 처음 시작한 아이는 문제를 10개 맞힌 다음부터 미션을 받는다
export const LURE = 0.45;            // '물 타입 잡기'가 남아 있으면 야생 포켓몬 열 마리 중 네다섯은 물 타입
export const LURE_WEAK = 0.3;        // '굉장한 효과'가 남아 있으면 내 포켓몬에게 약한 타입이 조금 더 나온다

// 종류마다: 아이콘, 할 일(글), 단추 옆에 뜨는 진행 말풍선(없으면 안 띄움)
const subj = (k) => C.SUBJECTS.find((s) => s.key === k) || C.SUBJECTS[0], sname = (k) => subj(k).label.split(' ')[0];
export const KINDS = {
  right: { icon: () => '⭐', text: (m) => `문제 ${m.need}개 맞히기`, say: (m) => (m.need - m.n <= 2 ? `${m.need - m.n}문제 남았다!` : '') },
  combo: { icon: () => '🔥', text: (m) => `${m.need}번 연속으로 맞히기`, say: (m) => (m.need - m.n === 1 ? '한 번만 더!' : '') },
  review: { icon: () => '📝', text: (m) => `📝 복습에서 ${m.need}문제 맞히기`, say: () => '' },
  subject: { icon: (m) => subj(m.s).emoji, text: (m) => `${sname(m.s)} 문제 ${m.need}개 맞히기`, say: (m) => `${sname(m.s)} ${m.n}/${m.need}` },
  type: { icon: (m) => `<i class="lg-type" style="background:${C.typeColor(m.t)}">${C.typeLabel(m.t)}</i>`, text: (m) => `${C.typeLabel(m.t)} 타입 포켓몬 ${m.need}마리 잡기`, say: (m) => `${C.typeLabel(m.t)} 타입 ${m.n}/${m.need}` },
  catch: { icon: () => '🎒', text: (m) => `포켓몬 ${m.need}마리 잡기`, say: (m) => `잡기 ${m.n}/${m.need}` },
  new: { icon: () => '📕', text: (m) => `처음 잡는 포켓몬 ${m.need}마리 데려오기`, say: (m) => `새 친구 ${m.n}/${m.need}` },
  win: { icon: () => '🏆', text: (m) => `배틀에서 ${m.need}번 이기기`, say: (m) => `승리 ${m.n}/${m.need}` },
  power: { icon: () => '💥', text: (m) => `센 기술 도전 ${m.need}번 성공하기`, say: (m) => `도전 ${m.n}/${m.need}` },
  super: { icon: () => '🌟', text: (m) => `효과가 굉장한 공격 ${m.need}번 하기`, say: (m) => `굉장한 효과 ${m.n}/${m.need}` },
  care: { icon: () => '💗', text: () => '내 포켓몬 쓰다듬어 주기', say: () => '' },
  berry: { icon: () => '🍓', text: () => '야생 포켓몬에게 열매 주기', say: () => '' },
};
export const textOf = (m) => KINDS[m.k].text(m);

// 상품(칸마다 하나를 뽑는다)과 선물 상자
const GIFTS = [
  [['poke', 3], ['potion', 1], ['razz', 1]],
  [['great', 2], ['razz', 2], ['net', 1], ['timer', 1], ['quick', 1]],
  [['ultra', 1], ['superpotion', 1], ['expcandy', 1], ['pinap', 1], ['nanab', 1]],
];
export const BOX = [['ultra', 2], ['rarecandy', 1], ['revive', 1], ['maxpotion', 1], ['xattack', 1]];
export const BOX_LUCK = 3;           // 상자에 함께 든 스티커(귀한 것이 잘 나온다)

// ---- 지금 이 지방에 사는 타입 ----
const lands = (subject) => (subject === 'random' ? C.REAL_SUBJECTS : [C.creatureSubject(subject)]);
export const wildOf = (subject) => lands(subject).flatMap((s) => C.getRegion(s).wild.filter((w) => !w.legendary).map((w) => ({ ...w, subject: s })));
function typesOf(subject) { const n = {}; for (const w of wildOf(subject)) n[w.type] = (n[w.type] || 0) + 1; return Object.keys(n).filter((t) => n[t] >= 3); }
// 이 타입이 사는 지방(과목) 이름
export const homesOf = (type) => C.SUBJECTS.filter((s) => s.key !== 'random' && wildOf(s.key).some((w) => w.type === type));

const same = (m) => m.k + (m.t || m.s || '');
const accuracy = (log) => { const l = (log || []).slice(-40); return l.length < 10 ? 0.75 : l.filter((e) => e.correct).length / l.length; };

// 오늘의 미션 세 개를 새로 뽑는다. mine: 지금 함께 다니는 포켓몬의 타입
// fights: 하루에 할 수 있는 배틀 수(plan.js). 적으면 배틀에서 하는 미션도 가볍게
export function newMissions(state, mine, fights = 9, rnd = Math.random) {
  const sub = state.currentSubject, any = (l) => l[Math.floor(rnd() * l.length)], old = goodMission(state.mission), past = old ? old.list.map(same) : [], acc = accuracy(state.log);
  const others = C.SUBJECTS.map((s) => s.key).filter((k) => k !== sub && k !== 'random' && (state.log || []).some((e) => e.subject === k));      // 해 본 적이 있는 다른 과목만
  const all = typesOf(sub).filter((t) => !past.includes('type' + t)), kind = all.filter((t) => C.effectiveness(mine, t) >= 1 && C.effectiveness(t, mine) <= 1);      // 내 포켓몬이 힘든 타입은 되도록 피한다
  const wild = wildOf(sub), unseen = wild.filter((w) => !(state.dexCaught || {})[w.id]).length / Math.max(1, wild.length), berry = ITEMS.some((x) => x.kind === 'berry' && countOf(state, x.id) > 0);
  const slots = [
    [[3, { k: 'right', need: any([10, 12, 15]) }], [2, { k: 'combo', need: acc >= 0.8 ? 5 : acc >= 0.65 ? 4 : 3 }], (state.review || []).length >= 3 && [2, { k: 'review', need: 3 }], others.length && [2, { k: 'subject', s: any(others), need: 5 }]],
    [[6, { k: 'type', t: any(kind.length ? kind : all), need: fights <= 5 ? 1 : 2 }], [2, { k: 'catch', need: fights <= 3 ? 1 : fights <= 5 ? 2 : 3 }], unseen >= 0.5 && [2, { k: 'new', need: unseen >= 0.75 && fights > 5 ? 2 : 1 }]],
    [[3, { k: 'power', need: (state.powerWins || 0) >= 3 ? 2 : 1 }], [3, { k: 'super', need: 3 }], [2, { k: 'win', need: fights <= 3 ? 2 : fights <= 5 ? 3 : 4 }], [2, { k: 'care', need: 1 }], berry && [2, { k: 'berry', need: 1 }]],
  ];
  return slots.map((slot, i) => {
    const ok = slot.filter((x) => x && (x[1].k !== 'type' || x[1].t)), other = ok.filter((x) => !past.includes(same(x[1]))), pool = other.length ? other : ok;      // 어제와 다른 것으로
    let r = rnd() * pool.reduce((a, x) => a + x[0], 0); const m = (pool.find((x) => (r -= x[0]) < 0) || pool[0])[1]; return { ...m, n: 0, gift: any(GIFTS[i]) };
  });
}
// 저장에서 읽은 미션이 쓸 만한지(아니면 없는 것으로 친다)
export const goodMission = (m) => (m && typeof m.day === 'string' && Array.isArray(m.list) && m.list.length === 3
  && m.list.every((x) => x && KINDS[x.k] && x.need > 0 && x.n >= 0 && (x.k !== 'type' || C.TYPE_META[x.t]) && Array.isArray(x.gift) && itemById(x.gift[0]) && x.gift[1] > 0) ? m : null);

// 선물 상자 그림(직접 그린 SVG)
const INK = '#3b1020', BOW = '<path d="M50 31C42 10 21 10 23 21c1 8 15 11 27 10zM50 31c8-21 29-21 27-10-1 8-15 11-27 10z" fill="#ffe14d" stroke="#8a5a00" stroke-width="2.500" stroke-linejoin="round"/><circle cx="50" cy="30" r="5.500" fill="#ffd023" stroke="#8a5a00" stroke-width="2.500"/>';
const LID = `<rect x="10" y="31" width="80" height="17" rx="5" fill="#ff7d86" stroke="${INK}" stroke-width="2.800"/><rect x="43" y="31" width="14" height="17" fill="#ffe14d"/>${BOW}`;
const memo = {};
export function boxUrl(open) {
  const k = open ? 1 : 0; if (memo[k]) return memo[k];
  return (memo[k] = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-10 -20 120 120"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5d6b"/><stop offset="1" stop-color="#b9243f"/></linearGradient><linearGradient id="l" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff3a6" stop-opacity=".95"/><stop offset="1" stop-color="#fff3a6" stop-opacity="0"/></linearGradient></defs>${open ? '<path d="M20 50 4 -4h92L80 50z" fill="url(#l)"/>' : ''}<rect x="16" y="46" width="68" height="46" rx="6" fill="url(#b)" stroke="${INK}" stroke-width="2.800"/><rect x="43" y="46" width="14" height="45" fill="#ffe14d"/>${open ? `<ellipse cx="50" cy="48" rx="33" ry="6" fill="#6b1023" stroke="${INK}" stroke-width="2"/><ellipse cx="50" cy="48" rx="25" ry="3.500" fill="#fff3a6"/><g transform="translate(9 -19) rotate(17 50 40) scale(.94)">${LID}</g>` : LID}</svg>`));
}
