// 지금 하면 가장 좋은 공부를 이 기기의 기록만 보고 고른다(계산만. NAS가 없어도 된다).
//  - 막히면 앞 단원부터 다지고, 자꾸 틀리는 유형은 모아서 연습하고, 아주 잘하면 학년에 얽매이지 않고 건너뛰게 한다.
//   도움말 = { k, s 과목, id 단원, q 유형, u 수업, n 몇 개, p 맞힌 비율, w 급한 정도 }
//     k: 'base' 앞 단원 다지기 · 'again' 다시 배우기 · 'drill' 약한 유형 모아 풀기 · 'skip' 건너뛰기 시험 · 'place' 더 어려운 단원 찾기 · 'review' 되짚기 · 'wrong' 오답
import { COURSE_SUBJECTS, lessonOf } from './course.js';
import * as M from './mastery.js';
import { eul, iga } from './unitkit.js';

// 글만으로 풀 수 있는 문제인지(그림·시계·소리·따라 쓰기가 없다)
export const wordy = (q) => !!q.choices && q.choices.length === 4 && !q.v && !q.pic && !q.clock && !q.ear && q.kind !== 'trace' && !/그림|시계|소리|들리/.test(q.text);
// 그 단원에서 나오는 유형들(많이 나오는 것부터)과 글만으로 푸는 문제들
const seen = {};
export function look(l) {
  if (seen[l.key]) return seen[l.key]; const n = {}, words = [], N = 90; for (let k = 0; k < N; k++) { const q = l.make(Math.random, '민준', 3, 1, { noTrace: true }); if (!q) continue; n[q.kl] = (n[q.kl] || 0) + 1; if (wordy(q)) words.push(q); }
  return (seen[l.key] = { kinds: Object.keys(n).sort((a, b) => n[b] - n[a]), words, part: words.length / N });
}
// 요즘 맞힌 비율(풀어 본 것이 적으면 null)
export const lately = (st, least = 8) => { const r = (st && st.recent) || []; return st && st.attempts >= least && r.length >= least ? r.reduce((a, b) => a + b, 0) / r.length : null; };
export const tipKey = (t) => [t.k, t.s, t.id, t.q].filter(Boolean).join('|');

// 과목 하나의 도움말
export function tipsOf(state, e, s, today = M.dayNo()) {
  const out = [], i = e.state.current, l = e.levels[i], st = e.st(i), hit = lately(st), put = (w, k, x) => out.push({ w, k, s, ...x }), place = (((state.study || {}).place || {})[s] || {}).d, room = (state.study || {}).lessons || {};
  if (hit != null && !e.examWaiting(i) && !e.known(i)) {
    if (hit >= 0.9 && st.r1 >= 6) {      // 거의 다 맞힌다: 시험 보고 앞으로. 앞의 두 단원도 쉽게 지나왔으면 훨씬 앞까지 알아본다
      const easy = i >= 2 && [i - 1, i - 2].every((j) => { const y = e.st(j); return e.known(j) && (!y.attempts || y.correct / y.attempts >= 0.92); }), rest = place ? today - M.dayNo(new Date(`${place}T12:00:00`).getTime()) : 99; put(easy && !(rest < 14) && i < e.levels.length - 3 ? 76 : 72, easy && !(rest < 14) && i < e.levels.length - 3 ? 'place' : 'skip', { id: l.id });
    } else if (hit <= 0.55) {      // 막혔다: 앞서 알아야 할 단원이 덜 됐으면 거기부터, 앞이 튼튼하면 수업을 다시
      const base = l.need.map((id) => e.levels.find((x) => x.id === id)).filter((x) => x && (e.st(x.i).m < 85 || M.due(e.st(x.i), today))).sort((a, b) => e.st(a.i).m - e.st(b.i).m)[0]; if (base) put(92, 'base', { id: base.id }); else if (l.lessons.length && (room[l.lessons[0]] || {}).n) put(86, 'again', { id: l.id, u: l.lessons[0] });
    }
  }
  for (let j = i; j >= Math.max(0, i - 6); j--) { const y = e.levels[j], w = M.weak(e.st(j)).find(([k]) => look(y).kinds.includes(k)); if (w) put(80 - w[1] * 30 - (i - j) * 3, 'drill', { id: y.id, q: w[0], p: w[1] }); }
  const due = e.dues(today); if (due.length >= 3) put(50 + Math.min(20, due.length * 2), 'review', { n: due.length }); return out.sort((a, b) => b.w - a.w);
}
// 모든 과목에서(급한 것부터). engine(과목) → 엔진
export function advice(state, engine, today = M.dayNo()) {
  const out = COURSE_SUBJECTS.filter((s) => (state.subjects || {})[s]).flatMap((s) => tipsOf(state, engine(s), s, today)), miss = (state.review || []).length; if (miss >= 6) out.push({ w: 48 + Math.min(12, miss / 2), k: 'wrong', n: miss }); return out.sort((a, b) => b.w - a.w);
}

// 도움말 → 글. name: 과목 이름, e: 엔진 → { ic, title, small 아이에게, why 어른에게, t AI에게 }
export function tipText(t, name, e) {
  const l = t.id && e ? e.levels.find((x) => x.id === t.id) : null, nm = l ? l.label : '', L = t.u && lessonOf(t.u), now = e ? e.here.label : '';
  return {
    base: () => ({ ic: '🧱', title: `${nm} 다지기`, small: `${name} · 이걸 알면 ‘${now}’도 쉬워져요`, why: `‘${now}’에서 요즘 절반쯤 틀려요. 앞서 배운 ${eul(`‘${nm}’`)} 먼저 다지면 훨씬 수월해져요.`, t: `${name} 앞 단원 ‘${nm}’ 다지기(지금 단원 ${iga(`‘${now}’`)} 막혀서)` }),
    again: () => ({ ic: '📖', title: `다시 배우기: ${L ? L.title : nm}`, small: `${name} · 한 번 더 들으면 쉬워져요`, why: `‘${nm}’에서 요즘 절반쯤 틀려요. 문제보다 수업을 한 번 더 듣는 것이 좋아요.`, t: `${name} ‘${nm}’ 수업 다시 듣기` }),
    drill: () => ({ ic: '🎯', title: `‘${t.q}’만 모아 풀기`, small: `${name} · ${nm} · 여섯 문제`, why: `‘${nm}’ 가운데 ‘${t.q}’ 유형을 열 번에 ${Math.max(1, Math.round((t.p || 0) * 10))}번쯤 맞혀요. 이 유형만 모아서 연습하면 좋아요.`, t: `${name} ‘${nm}’에서 ‘${t.q}’ 유형만 모아 연습하기` }),
    skip: () => ({ ic: '🚀', title: `${nm} 건너뛰기 시험`, small: `${name} · 요즘 거의 다 맞혀요!`, why: `${eul(`‘${nm}’`)} 거의 다 맞혀요. 건너뛰기 시험(여덟 문제 가운데 일곱 개)을 보고 다음 단원으로 가도 좋아요.`, t: `${name} ‘${nm}’ 건너뛰기 시험을 보고 다음 단원으로` }),
    place: () => ({ ic: '🔭', title: '더 어려운 단원 찾아보기', small: `${name} · 여기는 벌써 쉬워요!`, why: `요즘 ${name} 단원들을 아주 쉽게 지나가요. ‘실력 알아보기’로 학년에 상관없이 알맞은 곳을 찾아보세요.`, t: `${name} 실력 알아보기로 학년에 상관없이 더 앞 단원 찾기` }),
    review: () => ({ ic: '🔁', title: '잊기 전에 되짚기', small: `${name} · 배운 단원 ${t.n}개`, why: `${name}에서 다시 볼 때가 된 단원이 ${t.n}개 있어요. 잊어버리기 전에 다섯 문제만 풀면 돼요.`, t: `${name} 되짚기(때가 된 단원 ${t.n}개)` }),
    wrong: () => ({ ic: '📝', title: '틀린 문제 다시 풀기', small: `모아 둔 문제 ${t.n}개`, why: `틀린 문제가 ${t.n}개 모였어요. 열 개씩 다시 풀면 목록에서 빠져요.`, t: `틀린 문제 다시 풀기(${t.n}개)` }),
  }[t.k]();
}
