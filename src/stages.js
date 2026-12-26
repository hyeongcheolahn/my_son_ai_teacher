// 부모 화면의 '학습 현황': 과목별 단계 기록을 보고, 시작할 단계를 직접 고른다.
// 단계를 바꿔도 맞힌 기록·포켓몬·가방·졸업은 그대로다. '지금 단계'와 그 뒤 단계의 '끝냄' 표시만 바뀐다.
import { SUBJECTS } from './creatures.js';
import { MathEngine, SKILLS, NEED_PER_LEVEL, mathQuestion, storyQuestion, askQuestion, examPaper } from './mathengine.js';
import { SHAPE_STAGES, shapeQuestion } from './shapes.js';
import { BankEngine } from './bankengine.js';
import { RandomEngine } from './randomengine.js';
import { buildBank, bankQuestion } from './bankq.js';
import { leagueText } from './data/league.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const short = (x) => x.label.split(' ')[0];                       // '수학 (+도형·시계)' → '수학'
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// 과목에 맞는 학습 엔진. 모르는 과목이면 null
export function makeEngine(subject, state, name, rng = Math.random) {
  if (subject === 'math') return new MathEngine(state, rng, name);
  if (subject === 'random') return new RandomEngine(state, rng, name);
  const bank = buildBank(subject); return bank ? new BankEngine(bank, state, rng, name) : null;
}

// idx 단계부터 시작하게 한다. 이미 끝낸 단계로 돌아가면 그 단계와 뒤 단계를 처음부터 다시 풀 수 있게 푼다.
export function setStage(state, subject, idx) {
  const st = state.subjects[subject] || (state.subjects[subject] = { current: 0, skills: {} }); makeEngine(subject, st);   // 빠진 기록 칸을 채운다
  if (subject === 'random') { st.current = idx; st.levelCorrect = 0; st.examPending = false; return; }
  (subject === 'math' ? SKILLS : buildBank(subject).levels).forEach(({ id }, i) => {
    const s = st.skills[id]; if (i >= idx) { if (s.mastered || s.examPending) s.levelCorrect = 0; s.mastered = false; } s.examPending = false;
  });
  st.current = idx;
}

// 단계마다 한 줄: 이름, 상태, 기록
export function stageRows(state, subject) {
  const has = !!state.subjects[subject], st = has ? JSON.parse(JSON.stringify(state.subjects[subject])) : { current: 0, skills: {} }, eng = makeEngine(subject, st), rep = eng.report();
  const rows = subject !== 'random' ? rep : Array.from({ length: eng.skillsCount() }, (_, i) => (i === st.current ? { ...rep[0], label: `랜덤 Lv.${i + 1}` } : { label: `랜덤 Lv.${i + 1}`, attempts: 0, accuracy: 0, avgTime: 0, mastered: i < st.current, locked: i > st.current }));
  return rows.map((r) => ({ ...r, status: r.current ? (has ? '▶ 학습 중' : '▶ 첫 단계') : r.locked ? '' : subject === 'random' || r.attempts ? '✅ 완료' : '⏭️ 건너뜀' }));
}

// 그 단계에서 나오는 문제 보기(시계 그림이 있어야 하는 문제는 뺀다)
export function stageSamples(subject, idx, name) {
  const r = Math.random; let i = 0;
  const make = subject === 'math' ? [() => mathQuestion(idx, r, 2, null, name), () => storyQuestion(idx, r, name, 2), () => askQuestion(idx, r, name, 2), () => shapeQuestion(Math.min(SHAPE_STAGES - 1, Math.floor(idx / 2)), r, 2, name)]
    : subject === 'random' ? [() => new RandomEngine({ current: idx, levelCorrect: 6 }, r, name)._makeQ(false)] : [() => bankQuestion(buildBank(subject).levels[idx], r, 2, name, false)];
  return examPaper(Math.max(3, make.length), () => { const q = make[i % make.length](); if (q.clock) return null; i++; return q; });
}

// 화면 그리기. g: Game
export function renderStages(g, subject, note = '') {
  const s = g.state, wrap = $('parent-stats'), meta = SUBJECTS.find((x) => x.key === subject), rows = stageRows(s, subject), now = rows.find((r) => r.current), name = g.kidName();
  const tc = s.totalCorrect, tw = s.totalWrong;
  wrap.innerHTML = `<div class="st-tabs">${SUBJECTS.map((x) => `<button class="st-tab${x.key === subject ? ' active' : ''}" data-s="${x.key}">${short(x)}</button>`).join('')}</div>
    <div class="parent-summary">${subject === 'random' ? '여러 과목 섞기' : `${meta.region}지방`}${s.graduated[subject] ? ` · 👑 졸업 · ${leagueText(s, subject)}` : ''} · 현재 단계 <b>${esc(now.label)}</b><br>
      전체 정답 ${tc} · 오답 ${tw} · 정답률 <b>${tc + tw ? Math.round((tc / (tc + tw)) * 100) : 0}%</b> · 포켓몬 ${s.owned.length}마리</div>
    <p class="st-note${note ? ' done' : ''}">${note || '문제가 너무 쉽거나 어려우면 <b>‘이 단계로’</b>를 눌러 시작할 단계를 바꿔 주세요.'}</p>
    ${rows.map((r, i) => `<div class="skill-row${r.current ? ' now' : ''}"><div>
      <div class="skill-head">${esc(r.label)} <small>${r.status}</small></div>
      ${r.attempts ? `<div class="mbar"><div class="mfill" style="width:${Math.round(r.accuracy * 100)}%"></div></div><div class="meta">정답률 ${Math.round(r.accuracy * 100)}% · ${r.attempts}문제${r.avgTime ? ` · 평균 ${r.avgTime.toFixed(1)}초` : ''}</div>` : ''}</div>
      ${r.current ? `<span class="st-prog">진도<b>${r.levelCorrect}/${NEED_PER_LEVEL}</b></span>` : `<button class="st-pick" data-i="${i}">이 단계로</button>`}
    </div>`).join('')}`;
  wrap.querySelectorAll('.st-tab').forEach((b) => { b.onclick = () => { sfx.tap(); renderStages(g, b.dataset.s); }; });
  wrap.querySelectorAll('.st-pick').forEach((b) => { b.onclick = () => { sfx.tap(); openPick(g, subject, +b.dataset.i, rows[+b.dataset.i].label, b.closest('.skill-row'), name); }; });
}

// 고른 단계의 예시 문제를 보여 주고, 한 번 더 확인한 뒤 바꾼다
function openPick(g, subject, idx, label, row, name) {
  const old = $('parent-stats').querySelector('.st-panel'), same = old && old.parentNode === row; if (old) old.remove(); if (same) return;   // 다시 누르면 닫힌다
  const el = document.createElement('div'); el.className = 'st-panel'; row.appendChild(el);
  const draw = () => {
    el.innerHTML = `<b>이런 문제가 나와요</b><ol>${stageSamples(subject, idx, name).map((q) => `<li>${esc(q.text).replace(/\n+/g, '<br>')} <i>답 ${esc(q.answer)}</i></li>`).join('')}</ol>
      <div class="st-btns"><button class="st-go">이 단계부터 하기</button><button class="st-more">🔄 다른 문제 보기</button></div><small>맞힌 기록과 포켓몬, 가방은 그대로예요.</small>`;
    el.querySelector('.st-more').onclick = () => { sfx.tap(); draw(); };
    el.querySelector('.st-go').onclick = () => {
      sfx.levelup(); setStage(g.state, subject, idx); g.keep.drop(subject); storage.save(g.state);      // 예전 단계의 상대와 문제는 버린다
      if (subject === g.state.currentSubject) { g.enterSubject(subject); g.showMessage(`🎚️ ‘${label}’부터 시작!`, '#7fe3e0', 2000); }
      else { renderStages(g, subject, `✅ ${short(SUBJECTS.find((x) => x.key === subject))} 과목은 이제 <b>‘${esc(label)}’</b> 단계부터 시작해요.`); $('parent-modal').querySelector('.modal-box').scrollTop = 0; }
    };
  };
  draw(); row.scrollIntoView({ block: 'nearest' });
}
