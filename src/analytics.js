// 학습 분석(오프라인). 세이브 상태에서 취약점·강점·속도·추세를 계산한다.
// NAS(LLM) 리포트에도 이 결과를 그대로 보낸다.
import { makeEngine } from './engine.js';
import { hasLeague, leagueText, peek, regionOf } from './data/league.js';
import { beaten } from './data/boss.js';
import * as T from './table.js';

// 이 기기의 날짜(YYYY-MM-DD). 세계 표준시로 세면 한국에서는 아침 9시에 날짜가 바뀐다.
export function dayKey(t = Date.now()) { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }

export const SUBJECT_LABEL = { math: '수학', korean: '국어', english: '영어', hanja: '한자', science: '과학', coding: '코딩', random: '랜덤' };

function engineFor(subject, st) { try { return makeEngine(subject, JSON.parse(JSON.stringify(st))); } catch { return null; } }
const rate = (l) => (l.length ? Math.round((l.filter((e) => e.correct).length / l.length) * 100) : 0);

// 공부방 기록의 요약: 리포트와 AI 선생님의 도움말(ai.js)이 함께 쓴다. 아이 이름은 넣지 않는다
//   능숙도 0~100(85쯤이면 우두머리 도전), 약한유형: 요즘 자주 틀리는 문제의 종류, 되짚을단원: 다시 볼 때가 된 것
export function studyBrief(state, now = Date.now()) {
  const r = state.study || {}, key = dayKey(now), week = T.weekOf(key), names = (l) => l.map((s) => (s === T.RV ? '복습' : SUBJECT_LABEL[s])), log = (state.log || []).filter((e) => e.t > now - 7 * 864e5), days = Array.from({ length: 7 }, (_, i) => dayKey(now - i * 864e5)), room = log.filter((e) => e.st), subs = Object.keys(state.subjects || {}).filter((s) => s !== 'random');
  return {
    최근7일: { 문제수: log.length, 정답률: rate(log), 공부한날: new Set(log.map((e) => dayKey(e.t))).size, 공부방에서푼문제: room.length, 공부방시간분: Math.round(days.reduce((n, k) => n + ((r.min || {})[k] || 0), 0)), 오늘의공부를다한날: days.filter((k) => (r.stamps || {})[k]).length, 배운수업: Object.values(r.lessons || {}).filter((x) => x && days.includes(x.d)).length },
    이번주시간표: { 공부하는날: week.filter((d) => !T.isRest(state, d)).length, 다한날: week.filter((d) => (r.stamps || {})[d]).length, 못한과목: T.missed(state, key).map((x) => `${SUBJECT_LABEL[x.s]}(${T.WEEK[T.wd(x.d)]})`), 오늘: names(T.dayOf(state, key)), 요일별: T.tableOf(state).map((l, i) => `${T.WEEK[i]} ${names(l).join('·') || '쉬는 날'}`) },
    과목: subs.map((s) => {
      const e = engineFor(s, state.subjects[s]); if (!e) return null; const rows = e.report(), cur = rows.find((x) => x.current), last = e.st(cur ? rows.indexOf(cur) : 0).recent || [], mine = log.filter((x) => x.subject === s);
      return { 과목: SUBJECT_LABEL[s] || s, 지금단원: cur.label, 학년: cur.grade, 능숙도: cur.m, ...(last.length >= 6 ? { 요즘맞힌비율: Math.round((last.reduce((a, b) => a + b, 0) / last.length) * 100) } : {}), ...(e.examWaiting() ? { 우두머리도전: '기다리는 중' } : {}), 통과한단원: `${rows.filter((x) => x.mastered).length}/${rows.length}`, 최근7일문제수: mine.length, 최근7일정답률: rate(mine), 약한유형: rows.flatMap((x) => x.weak.map(([k, p]) => ({ 단원: x.label, 유형: k, 열번가운데맞힘: Math.round(p * 10) }))).slice(0, 6), 되짚을단원: rows.filter((x) => x.due).map((x) => x.label).slice(0, 8) };
    }).filter((x) => x && (x.최근7일문제수 || x.능숙도 || !x.통과한단원.startsWith('0/'))),
  };
}

export function buildAnalysis(state) {
  const subjects = state.subjects || {};
  const perSubject = [], weak = [], strong = [];
  for (const sub of Object.keys(subjects)) {
    const eng = engineFor(sub, subjects[sub]);
    if (!eng || !eng.report) continue;
    let att = 0, cor = 0;
    for (const r of eng.report()) {
      att += r.attempts; cor += Math.round(r.accuracy * r.attempts);
      if (r.attempts >= 5) {
        const item = { 과목: SUBJECT_LABEL[sub] || sub, 단원: r.label, 정답률: Math.round(r.accuracy * 100), 시도: r.attempts, 평균초: r.avgTime ? +r.avgTime.toFixed(1) : 0 };
        if (r.accuracy < 0.7) weak.push(item);
        else if (r.accuracy >= 0.9) strong.push(item);
      }
    }
    perSubject.push({ 과목: SUBJECT_LABEL[sub] || sub, 시도: att, 정답률: att ? Math.round((cor / att) * 100) : 0, 현재단원: eng.currentSkill ? eng.currentSkill().label : '' });
  }
  weak.sort((a, b) => a.정답률 - b.정답률);
  strong.sort((a, b) => b.정답률 - a.정답률);

  const log = state.log || [];
  const cl = log.filter((e) => e.correct), wl = log.filter((e) => !e.correct);
  const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, e) => a + (e.ms || 0), 0) / arr.length / 100) / 10 : 0);
  const acc = (arr) => (arr.length ? Math.round((arr.filter((e) => e.correct).length / arr.length) * 100) : 0);
  const recent = log.slice(-30), prev = log.slice(-60, -30);
  const days = new Set(log.map((e) => dayKey(e.t)));
  const tc = state.totalCorrect || 0, tw = state.totalWrong || 0;

  return {
    전체: { 정답: tc, 오답: tw, 정답률: tc + tw ? Math.round((tc / (tc + tw)) * 100) : 0, 총문제수: log.length || tc + tw },
    과목별: perSubject,
    취약단원: weak.slice(0, 5),
    잘하는단원: strong.slice(0, 5),
    공부방: studyBrief(state),
    속도: { 정답평균초: avg(cl), 오답평균초: avg(wl) },
    추세: { 최근30정답률: acc(recent), 직전30정답률: acc(prev) },
    학습한날수: days.size,
    어려운문제도전: { 도전: state.powerTry || 0, 성공: state.powerWins || 0 },
    오늘의미션: { 성공: state.missionWins || 0, 모두이룬날: state.missionDays || 0 },
    보스배틀: { 이긴횟수: (state.boss && state.boss.n) || 0, 이긴보스: beaten(state).map((d) => d.name) },
    포켓몬리그: Object.keys(state.graduated || {}).filter((s) => state.graduated[s] && hasLeague(s)).map((s) => ({ 지방: regionOf(s), 진행: leagueText(state, s), 이긴대결: peek(state, s).wins })),
  };
}

// 오프라인용 사람이 읽는 리포트
export function buildReportText(a, name) {
  const nm = name || '아이';
  const L = [];
  L.push(`📊 ${nm} 학습 리포트`);
  L.push(`• 전체 정답률 ${a.전체.정답률}% (정답 ${a.전체.정답}/오답 ${a.전체.오답}) · 총 ${a.전체.총문제수}문제 · ${a.학습한날수}일 학습`);
  if (a.추세.직전30정답률) {
    const d = a.추세.최근30정답률 - a.추세.직전30정답률;
    L.push(`• 추세: 최근 ${a.추세.최근30정답률}% ${d >= 0 ? '▲' + d : '▼' + (-d)} (직전 ${a.추세.직전30정답률}%)`);
  }
  if (a.속도.정답평균초) L.push(`• 푸는 속도: 정답 평균 ${a.속도.정답평균초}초${a.속도.오답평균초 ? `, 오답 평균 ${a.속도.오답평균초}초` : ''}`);
  if (a.과목별.length) L.push('\n📚 과목별: ' + a.과목별.map((s) => `${s.과목} ${s.정답률}%`).join(' · '));
  if (a.잘하는단원.length) { L.push('\n💪 잘하는 것:'); a.잘하는단원.forEach((w) => L.push(`  ✓ ${w.과목} · ${w.단원} (${w.정답률}%)`)); }
  if (a.취약단원.length) { L.push('\n📌 더 연습하면 좋은 것:'); a.취약단원.forEach((w) => L.push(`  • ${w.과목} · ${w.단원} (${w.정답률}%)`)); }
  else L.push('\n📌 아직 취약한 단원이 뚜렷이 없어요. 잘하고 있어요!');
  const w = a.공부방.최근7일, kinds = a.공부방.과목.flatMap((s) => s.약한유형.map((x) => `${s.과목} · ${x.단원} · ${x.유형} (열 번에 ${x.열번가운데맞힘}번)`)), again = a.공부방.과목.filter((s) => s.되짚을단원.length).map((s) => `${s.과목} ${s.되짚을단원.length}개`);
  if (w.문제수) L.push(`\n📆 최근 7일: ${w.공부한날}일 동안 ${w.문제수}문제 (정답률 ${w.정답률}%)${w.공부방시간분 ? ` · 공부방 ${w.공부방시간분}분` : ''}${w.배운수업 ? ` · 배운 수업 ${w.배운수업}개` : ''}${w.오늘의공부를다한날 ? ` · 도장 ${w.오늘의공부를다한날}개` : ''}`);
  const t = a.공부방.이번주시간표; L.push(`\n🗓️ 이번 주 시간표: 공부하는 날 ${t.공부하는날}일 가운데 ${t.다한날}일을 다 했어요${t.못한과목.length ? ` · 아직 못 한 과목 ${t.못한과목.join(', ')}` : ''}`, `  ${t.요일별.join(' / ')}`);
  if (a.공부방.과목.length) { L.push('\n🌳 지금 배우는 단원:'); a.공부방.과목.forEach((s) => L.push(`  • ${s.과목}: ${s.지금단원} (${s.학년}) · 능숙도 ${s.능숙도} · 통과 ${s.통과한단원}`)); }
  if (kinds.length) { L.push('\n🎯 자주 틀리는 유형:'); kinds.slice(0, 6).forEach((x) => L.push(`  • ${x}`)); }
  if (again.length) L.push(`\n🔁 되짚을 때가 된 단원: ${again.join(', ')}`);
  if (a.어려운문제도전.도전) L.push(`\n💥 어려운 문제 도전: ${a.어려운문제도전.도전}번 중 ${a.어려운문제도전.성공}번 성공`);
  if (a.오늘의미션.성공) L.push(`🎯 오늘의 미션: ${a.오늘의미션.성공}개 성공${a.오늘의미션.모두이룬날 ? ` (세 개를 모두 이룬 날 ${a.오늘의미션.모두이룬날}일)` : ''}`);
  if (a.보스배틀.이긴횟수) L.push(`👑 보스 배틀: ${a.보스배틀.이긴횟수}번 이김 (${a.보스배틀.이긴보스.join(', ')})`);
  if (a.포켓몬리그.length) L.push('\n🏆 포켓몬 리그: ' + a.포켓몬리그.map((r) => `${r.지방} ${r.진행}`).join(' · '));
  if (a.전체.총문제수 < 20) L.push('\n(아직 데이터가 적어요. 조금 더 풀면 분석이 정확해져요.)');
  return L.join('\n');
}
