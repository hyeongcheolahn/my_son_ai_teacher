// 부모 화면의 '학습 현황': 한눈에 보기(이레 동안의 공부, 과목마다 어디까지 왔는지, 도와주면 좋은 것, 공부 설정)와 과목별 단원 기록. 시작할 단원을 직접 고를 수 있다.
// 단원을 바꿔도 맞힌 기록·포켓몬·가방·졸업은 그대로다. '지금 단원'과 그 뒤 단원의 '끝냄' 표시만 바뀐다.
import { SUBJECTS } from './creatures.js';
import { makeEngine, examPaper } from './engine.js';
import { COURSE, COURSE_SUBJECTS, lessonOf } from './course.js';
import * as M from './mastery.js';
import * as P from './plan.js';
import * as AI from './ai.js';
import { tipText } from './advice.js';
import { SUBJECT_LABEL, dayKey } from './analytics.js';
import { qText } from './qcard.js';
import { talk } from './lesson.js';
import { pics, rich } from './viz.js';
import { eun } from './unitkit.js';
import { leagueText } from './data/league.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const REST = ['일', '월', '화', '수', '목', '금', '토'];

export { makeEngine };
// idx 단계부터 시작하게 한다. 이미 끝낸 단계로 돌아가면 그 단계와 뒤 단계를 처음부터 다시 풀 수 있게 푼다.
export function setStage(state, subject, idx) {
  const st = state.subjects[subject] || (state.subjects[subject] = { current: 0, skills: {} }), again = (s) => Object.assign(s, { levelCorrect: 0, m: 0, top: 0, r1: 0, r3: 0, recent: [], mastered: false, examPending: false, rv: undefined }); makeEngine(subject, st);   // 빠진 기록 칸을 채운다
  if (subject === 'random') { if (idx !== st.current || st.mastered || st.examPending) again(st); st.current = idx; return; }
  COURSE[subject].forEach(({ id }, i) => { const s = st.skills[id]; if (!s) return; if (i >= idx && (s.mastered || s.examPending)) again(s); if (!s.mastered) delete s.rv; if (s.examPending) { s.examPending = false; s.m = Math.min(s.m, 80); } });
  st.current = idx;
}

// 단계마다 한 줄: 이름, 상태, 기록
export function stageRows(state, subject) {
  const has = !!state.subjects[subject], rows = makeEngine(subject, has ? JSON.parse(JSON.stringify(state.subjects[subject])) : { current: 0, skills: {} }).report();
  return rows.map((r) => ({ ...r, status: r.current ? (has ? '▶ 지금 단원' : '▶ 첫 단원') : r.passed ? '통과' : r.locked ? (r.attempts || r.les ? M.GROW[r.grow][1] : '') : subject === 'random' || r.attempts ? '지나옴' : '건너뜀' }));
}

// 그 단계에서 나오는 문제 보기(시계 그림이 있어야 하는 문제는 뺀다)
export function stageSamples(subject, idx, name, n = 4) {
  const e = makeEngine(subject, subject === 'random' ? { current: idx } : { current: 0, skills: {} }, name), o = { noTrace: true }; return examPaper(n, (k) => { const q = subject === 'random' ? e.make(2, o) : COURSE[subject][idx].make(Math.random, name, k > 2 ? 3 : 2, k % 2 ? 1 : 2, o); return q.clock || !q.choices ? null : q; });
}

// ---- 한눈에 --------------------------------------------------------------------
// 이레 동안 날마다: 공부방에서 푼 문제, 배틀에서 푼 문제, 맞힌 수, 공부방 시간
export function week(state, now = Date.now()) {
  const r = P.room(state), out = Array.from({ length: 7 }, (_, i) => { const t = now - (6 - i) * 864e5, d = new Date(t), key = dayKey(t); return { key, day: REST[d.getDay()], date: `${d.getMonth() + 1}월 ${d.getDate()}일`, room: 0, fight: 0, right: 0, min: Math.round(r.min[key] || 0), stamp: !!r.stamps[key] }; }), at = Object.fromEntries(out.map((x) => [x.key, x]));
  for (const e of state.log || []) { const x = at[dayKey(e.t)]; if (x) { x[e.st ? 'room' : 'fight']++; if (e.correct) x.right++; } } return out;
}
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–'), dayLine = (x) => { const n = x.room + x.fight; return `<b>${x.date} (${x.day})</b> ${n ? `공부방 <b>${x.room}</b> · 배틀 <b>${x.fight}</b> · 정답률 <b>${pct(x.right, n)}</b>` : '푼 문제 없음'}${x.min ? ` · 공부방 <b>${x.min}분</b>` : ''}${x.stamp ? ' · 도장 ✔' : ''}`; };
function overview(g, note) {
  const s = g.state, r = P.room(s), days = week(s), sum = (k) => days.reduce((n, x) => n + x[k], 0), n = sum('room') + sum('fight'), top = Math.max(10, ...days.map((x) => x.room + x.fight)), eng = (x) => g.study.engine(x), { list, parent } = AI.tips(s, eng, 4), subs = COURSE_SUBJECTS.filter((x) => s.subjects[x]), more = COURSE_SUBJECTS.filter((x) => !s.subjects[x]);
  const weak = subs.flatMap((x) => { const e = eng(x); return e.levels.flatMap((l) => M.weak(e.st(l.i)).map(([k, p]) => ({ x, l, k, p }))); }).sort((a, b) => a.p - b.p).slice(0, 6), seg = (id, list2, now) => `<div class="pv-seg" data-set="${id}">${list2.map(([v, t]) => `<button data-v="${v}" class="${(Array.isArray(now) ? now.includes(v) : String(now) === String(v)) ? 'on' : ''}">${t}</button>`).join('')}</div>`, [main, ...turn] = P.subjectsOf(s);
  return `${note ? `<p class="st-note done">${note}</p>` : ''}
    <section class="pv-card"><h3>최근 7일</h3><div class="pv-tiles">${[['푼 문제', n, '개'], ['정답률', n ? Math.round((sum('right') / n) * 100) : '–', n ? '%' : ''], ['공부방 시간', sum('min'), '분'], ['도장 받은 날', days.filter((x) => x.stamp).length, '일']].map(([a, b, c]) => `<div><small>${a}</small><b>${b}<u>${c}</u></b></div>`).join('')}</div>
      <div class="pv-key"><span><i class="a"></i>공부방에서 푼 문제</span><span><i class="b"></i>배틀에서 푼 문제</span></div>
      <div class="pv-bars">${days.map((x, i) => `<button data-i="${i}" class="${i === 6 ? 'on' : ''}" aria-label="${x.date} 공부방 ${x.room}문제, 배틀 ${x.fight}문제"><span>${x.room + x.fight || ''}</span>${x.fight ? `<i class="b" style="height:${(x.fight / top) * 100}px"></i>` : ''}${x.room ? `<i class="a" style="height:${(x.room / top) * 100}px"></i>` : ''}<small>${x.day}</small></button>`).join('')}</div><p class="pv-line">${dayLine(days[6])}</p>
      <details class="pv-more"><summary>표로 보기</summary><table><tr><th>날</th><th>공부방</th><th>배틀</th><th>정답률</th><th>시간</th></tr>${days.map((x) => `<tr><td>${x.date} (${x.day})</td><td>${x.room}</td><td>${x.fight}</td><td>${pct(x.right, x.room + x.fight)}</td><td>${x.min}분</td></tr>`).join('')}</table></details></section>
    <section class="pv-card"><h3>어디까지 왔나요?</h3><div class="pv-key steps">${[['g0', '아직'], ['g1', '배우는 중'], ['g2', '익히는 중'], ['g3', '거의 다'], ['g4', '통과']].map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('')}</div>
      ${subs.map((x) => { const e = eng(x), l = e.here, st = e.st(l.i); return `<button class="pv-sub" data-s="${x}"><b>${SUBJECT_LABEL[x]}<em>${e.levels.filter((y) => e.known(y.i)).length}/${e.levels.length}</em></b><span class="pv-map">${e.levels.map((y) => `<i class="g${e.known(y.i) ? 4 : M.grow(e.st(y.i))}${y.i === l.i ? ' now' : ''}" title="${esc(y.label)}"></i>`).join('')}</span><small><b>${esc(l.label)}</b> (${l.grade}) · 능숙도 ${Math.round(st.m)}</small></button>`; }).join('') || '<p class="st-note">아직 시작한 과목이 없어요.</p>'}${more.length ? `<p class="st-note">아직 시작하지 않은 과목: ${more.map((x) => SUBJECT_LABEL[x]).join(', ')}</p>` : ''}</section>
    <section class="pv-card"><h3>이렇게 도와주세요</h3>${parent ? `<p class="pv-ai"><b>🤖 AI 선생님</b>${esc(parent)}</p>` : ''}${list.length ? `<ul class="pv-tips">${list.map((t) => { const x = tipText(t, SUBJECT_LABEL[t.s] || '', t.s ? eng(t.s) : null); return `<li><i>${x.ic}</i><span><b>${esc(x.title)}</b><small>${t.s ? `${SUBJECT_LABEL[t.s]} · ` : ''}${esc(t.why || x.why)}</small></span></li>`; }).join('')}</ul>` : `<p class="st-note">${parent ? '' : '지금은 특별히 막힌 곳이 없어요. 오늘의 공부를 차례대로 하면 돼요.'}</p>`}
      ${weak.length ? `<h4>자주 틀리는 유형</h4><div class="pv-weak">${weak.map((w) => `<span>${SUBJECT_LABEL[w.x]} · ${esc(w.l.label)}</span><b>${esc(w.k)}</b><em>10번에 ${Math.round(w.p * 10)}번</em>`).join('')}</div>` : ''}</section>
    <section class="pv-card"><h3>공부 설정</h3>
      <label>하루 배틀 수<small>하루에 싸울 수 있는 횟수예요. 다 하면 다음 날 다시 할 수 있어요</small></label>${seg('max', P.FIGHTS, r.set.max)}
      <label>공부하고 싸우기<small>공부를 하나 마칠 때마다 배틀이 한 번 열리고, 오늘의 공부를 다 하면 모두 열려요. 끄면 공부하지 않아도 싸울 수 있어요</small></label>${seg('on', [[1, '켜짐'], [0, '꺼짐']], r.set.on ? 1 : 0)}
      <label>하루 공부 양</label>${seg('amount', Object.entries(P.AMOUNT).map(([k, t]) => [k, `${t} (${k}개)`]), r.set.amount)}
      <label>매일 하는 과목</label>${seg('main', COURSE_SUBJECTS.map((x) => [x, SUBJECT_LABEL[x]]), main)}
      <label>돌아가며 하는 과목<small>여러 개를 고를 수 있어요</small></label>${seg('subs', COURSE_SUBJECTS.filter((x) => x !== main).map((x) => [x, SUBJECT_LABEL[x]]), turn)}
      <label>글 읽어 주기</label>${seg('voice', [[1, '저절로'], [0, '🔊를 누를 때만']], r.set.voice ? 1 : 0)}
      ${AI.ready() ? `<label>AI 선생님의 하루 도움말<small>하루에 한 번 기록을 보고 골라 줘요. Claude 요금이 조금 들어요</small></label>${seg('ai', [[1, '켜짐'], [0, '꺼짐']], r.set.ai === 0 ? 0 : 1)}` : ''}</section>`;
}
function setOne(g, id, v) {
  const s = g.state, r = P.room(s), eng = (x) => g.study.engine(x); if (id === 'main') { const rest = P.subjectsOf(s).filter((x) => x !== v); r.set.main = v; r.set.subs = rest; } else if (id === 'subs') { const now = P.subjectsOf(s).slice(1); r.set.subs = now.includes(v) ? now.filter((x) => x !== v) : [...now, v]; if (r.set.main == null) r.set.main = P.subjectsOf(s)[0]; } else r.set[id] = +v;
  if (['main', 'subs', 'amount'].includes(id)) P.again(s, eng); storage.save(s); g.study.refresh();
}

// ---- 화면 그리기 -----------------------------------------------------------------
// subject: 과목 또는 ''(한눈에)
export function renderStages(g, subject, note = '') {
  const s = g.state, wrap = $('parent-stats'); wrap.innerHTML = `<div class="st-tabs">${[['', '한눈에'], ...SUBJECTS.map((x) => [x.key, SUBJECT_LABEL[x.key]])].map(([k, t]) => `<button class="st-tab${k === subject ? ' active' : ''}" data-s="${k}">${t}</button>`).join('')}</div>${subject ? unitsOf(g, subject, note) : overview(g, note)}`;
  const on = (sel, fn) => wrap.querySelectorAll(sel).forEach((b) => { b.onclick = () => { sfx.tap(); fn(b); }; }), topOf = () => { $('parent-modal').querySelector('.modal-box').scrollTop = 0; }; on('.st-tab', (b) => renderStages(g, b.dataset.s)); on('.pv-sub', (b) => { renderStages(g, b.dataset.s); topOf(); });
  if (!subject) {
    const days = week(s); on('.pv-bars button', (b) => { wrap.querySelectorAll('.pv-bars button').forEach((x) => x.classList.toggle('on', x === b)); wrap.querySelector('.pv-line').innerHTML = dayLine(days[+b.dataset.i]); });
    on('.pv-seg button', (b) => { const box = $('parent-modal').querySelector('.modal-box'), y = box.scrollTop; setOne(g, b.parentNode.dataset.set, b.dataset.v); renderStages(g, ''); box.scrollTop = y; }); return;
  }
  const rows = stageRows(s, subject), name = g.kidName(); on('.st-pick', (b) => openPick(g, subject, +b.dataset.i, rows[+b.dataset.i], b.closest('.skill-row'), name));
}
// 과목 하나: 학년마다 접어 둔 단원 목록
function unitsOf(g, subject, note) {
  const s = g.state, meta = SUBJECTS.find((x) => x.key === subject), rows = stageRows(s, subject), now = rows.find((r) => r.current), rnd = subject === 'random', place = !rnd && P.room(s).place[subject], groups = []; rows.forEach((r, i) => { const q = groups.find((x) => x[0] === r.grade); if (q) q[1].push([r, i]); else groups.push([r.grade, [[r, i]]]); });
  const row = ([r, i]) => `<div class="skill-row${r.current ? ' now' : ''}"><div>
      <div class="skill-head">${r.passed ? '⭐ ' : ''}${esc(r.label)} <small>${r.status}</small></div>
      ${r.attempts || r.m ? `<div class="mbar"><div class="mfill" style="width:${r.m}%"></div></div><div class="meta">능숙도 ${r.m}${r.attempts ? ` · 정답률 ${Math.round(r.accuracy * 100)}% · ${r.attempts}문제${r.avgTime ? ` · 평균 ${r.avgTime.toFixed(1)}초` : ''}` : ''}${r.due ? ' · 🔁 되짚을 때' : ''}</div>` : ''}${r.weak.length ? `<div class="meta">자주 틀림: ${r.weak.slice(0, 3).map(([k]) => esc(k)).join(', ')}</div>` : ''}</div>
      ${r.current ? '' : `<button class="st-pick" data-i="${i}">이 단원으로</button>`}
    </div>`;
  return `<div class="parent-summary">${rnd ? '여러 과목 섞기' : `${meta.region}지방`}${s.graduated[subject] ? ` · 👑 졸업 · ${leagueText(s, subject)}` : ''} · 지금 단원 <b>${esc(now.label)}</b>${now.grade ? ` (${now.grade})` : ''}<br>${rnd ? '' : `통과한 단원 <b>${rows.filter((r) => r.mastered).length}</b> / ${rows.length}`}${place ? ` · 실력 알아보기 ${place.d.slice(5).replace('-', '월 ')}일` : ''}</div>
    <p class="st-note${note ? ' done' : ''}">${note || '문제가 너무 쉽거나 어려우면 <b>‘이 단원으로’</b>를 눌러 시작할 단원을 바꿔 주세요. 학년과 상관없이 고를 수 있어요.'}</p>
    ${rnd ? rows.map((r, i) => row([r, i])).join('') : groups.map(([k, l]) => `<details class="pv-grade"${l.some(([r]) => r.current) ? ' open' : ''}><summary>${k} <small>${l.filter(([r]) => r.mastered).length}/${l.length} 통과</small></summary>${l.map(row).join('')}</details>`).join('')}`;
}

// 고른 단원에서 배우는 것과 예시 문제를 보여 주고, 한 번 더 확인한 뒤 바꾼다
function openPick(g, subject, idx, r, row, name) {
  const old = $('parent-stats').querySelector('.st-panel'), same = old && old.parentNode === row; if (old) old.remove(); if (same) return;   // 다시 누르면 닫힌다
  const el = document.createElement('div'), L = subject === 'random' ? null : lessonOf(COURSE[subject][idx].lessons[0]); el.className = 'st-panel'; row.appendChild(el);
  const draw = () => {
    el.innerHTML = `${L ? `<b>이런 것을 배워요</b><ul class="pv-note">${L.note.map((n) => `<li>${talk(n)}</li>`).join('')}</ul>` : ''}<b>이런 문제가 나와요</b><ol>${stageSamples(subject, idx, name).map((q) => `<li>${qText(q).replace(/\n+/g, '<br>')}${q.v ? `<div class="td-visual">${pics(q.v)}</div>` : ''} <i>답 ${rich(String(q.answer))}</i></li>`).join('')}</ol>
      <div class="st-btns"><button class="st-go">이 단원부터 하기</button><button class="st-more">🔄 다른 문제 보기</button></div><small>맞힌 기록과 포켓몬, 가방은 그대로예요.</small>`;
    el.querySelector('.st-more').onclick = () => { sfx.tap(); draw(); };
    el.querySelector('.st-go').onclick = () => {
      const s = g.state, busy = !!g.keep.who(subject); sfx.levelup(); setStage(s, subject, idx); g.keep.drop(subject); if (busy) P.refund(s); if (subject !== 'random') P.replan(s, (x) => g.study.engine(x), subject); storage.save(s);      // 예전 단원의 상대와 문제는 버린다(쓴 배틀은 돌려준다)
      if (subject === s.currentSubject && !g.study.isOpen) { g.enterSubject(subject); g.showMessage(`🎚️ ‘${r.label}’부터 시작!`, '#7fe3e0', 2000); return; }
      if (subject === s.currentSubject && g.engine) { g.engine = makeEngine(subject, s.subjects[subject], g.kidName()); g.refreshTop(); } g.study.refresh(); renderStages(g, subject, `✅ ${eun(SUBJECT_LABEL[subject])} 이제 <b>‘${esc(r.label)}’</b>부터 시작해요.`); $('parent-modal').querySelector('.modal-box').scrollTop = 0;
    };
  };
  draw(); row.scrollIntoView({ block: 'nearest' });
}
