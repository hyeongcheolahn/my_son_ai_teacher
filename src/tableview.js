// 부모 화면의 '시간표' 탭: 이번 주 한 줄, 요일별 시간표(칸을 눌러 고른다), 날짜별 달력(그날만 바꾸기, 지난날에 한 것 보기).
// 계산은 table.js, 오늘의 공부를 다시 짜는 일은 plan.js의 change가 한다.
import { SUBJECTS } from './creatures.js';
import { COURSE_SUBJECTS } from './course.js';
import * as P from './plan.js';
import * as T from './table.js';
import { SUBJECT_LABEL, dayKey } from './analytics.js';
import { itemArt } from './data/itemart.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const SUB = Object.fromEntries(SUBJECTS.map((s) => [s.key, s])), ROWS = [...COURSE_SUBJECTS, T.RV], BACK = -2, AHEAD = 6;      // 달력에서 볼 수 있는 달(지난 두 달부터 여섯 달 뒤까지)
const name = (s) => (s === T.RV ? '복습' : SUBJECT_LABEL[s] || s), hue = (s) => (s === T.RV ? '#5b6785' : SUB[s].hue), icon = (s) => (s === T.RV ? '🔁' : s === 'hanja' ? '<b>漢</b>' : SUB[s].emoji);
const dayName = (d) => `${T.WEEK[T.wd(d)]}요일`, full = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${dayName(d)}`, monthOf = (key, n) => new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
let at = { m: '', d: '' };      // 달력에서 보고 있는 달('2026-12')과 고른 날

// 지난날(또는 오늘 것을 벌써 다 한 날)에 한 것
function story(s, d, key) {
  const x = T.look(s, d, key), did = x.list.filter((y) => y[1]), not = x.list.filter((y) => !y[1] && y[0] !== T.RV).map((y) => y[0]), log = (s.log || []).filter((e) => dayKey(e.t) === d), by = {}, min = Math.round((s.study.min || {})[d] || 0); for (const e of log) by[e.subject] = (by[e.subject] || 0) + 1;
  const rows = [['한 공부', did.map(([y, n]) => `${name(y)} ${n}개`).join(' · ')], ['못 한 과목', x.ok ? '' : not.map((y) => { const w = T.later(s, y, d, key); return `${name(y)}${w ? ` (${dayName(w)}에 했어요)` : ''}`; }).join(' · ')], ['푼 문제', log.length ? `${log.length}개${Object.keys(by).length > 1 ? ` (${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([y, n]) => `${name(y)} ${n}`).join(' · ')})` : ''} · 정답률 ${Math.round((log.filter((e) => e.correct).length / log.length) * 100)}%` : ''], ['공부방 시간', min ? `${min}분` : '']].filter((y) => y[1]);
  return `<p class="tt-say">${x.ok ? '🎉 하루 공부를 다 하고 도장을 받았어요.' : x.rest ? '🌴 쉬는 날이었어요.' : rows.length ? '' : '기록이 없는 날이에요.'}</p>${rows.length ? `<dl class="tt-did">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>` : ''}`;
}

// box에 그린다. note: { week | amount | date: 방금 바꾼 것에 대한 한마디 }. 누른 자리가 밀리지 않게 누른 단추의 아래에 보인다
export function renderTable(g, box, note = {}) {
  const s = g.state, r = P.room(s), key = dayKey(), eng = (x) => g.study.engine(x), here = key.slice(0, 7); P.today(s, eng); if (!at.m || at.m < monthOf(here, BACK) || at.m > monthOf(here, AHEAD) || (at.d && at.d.slice(0, 7) !== at.m)) at = { m: here, d: key };
  const table = T.tableOf(s), own = T.custom(s), every = T.auto(s, true), all = own && JSON.stringify(table) === JSON.stringify(every), now = T.wd(key), study = T.weekOf(key).filter((d) => !T.isRest(s, d)).length, lost = T.missed(s, key), on = (b) => (b ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'), say = (t) => (t ? `<p class="tt-now">${t}</p>` : '');
  const days = Array(T.wd(`${at.m}-01`)).fill(''), l0 = T.dayOf(s, key), l = T.dayOf(s, at.d), sel = at.d && T.look(s, at.d, key); for (let d = `${at.m}-01`; d.slice(0, 7) === at.m; d = T.shift(d, 1)) days.push(d);
  const cell = (d) => {
    if (!d) return '<span></span>'; const x = T.look(s, d, key), n = x.list.length, cls = [d === key ? 'now' : '', d === at.d ? 'on' : '', T.changed(s, d) ? 'new' : ''].filter(Boolean).join(' ');
    return `<button data-d="${d}" class="${cls}" aria-label="${full(d)} ${x.ok ? '도장 받음' : x.rest ? '쉬는 날' : x.list.map((y) => name(y[0])).join(', ')}"><small>${+d.slice(8)}</small><i>${x.ok ? `<img src="${itemArt('poke')}" alt="">` : x.rest ? '🌴' : x.list.slice(0, n > 4 ? 3 : 4).map(([y, k]) => `<u class="${d < key && !k ? 'no' : ''}" style="--hue:${hue(y)}">${name(y)[0]}</u>`).join('') + (n > 4 ? `<u class="no">+${n - 3}</u>` : '')}</i></button>`;
  };
  box.innerHTML = `<section class="pv-card"><h3>이번 주</h3><p class="tt-say">공부하는 날 <b>${study}일</b> 가운데 <b>${P.weekStamps(s, key)}일</b>을 다 했어요.${lost.length ? '' : ' 밀린 과목은 없어요.'}</p>${lost.length ? `<p class="tt-say">아직 못 한 과목: ${lost.map((x) => `<b>${name(x.s)}</b>(${T.WEEK[T.wd(x.d)]})`).join(', ')}<br>복습하는 날이나 공부를 다 한 날에 아이에게 다시 권해요.</p>` : ''}</section>
    <section class="pv-card"><h3>요일별 시간표</h3><p class="tt-say">칸을 눌러 요일마다 할 과목을 정하세요.</p>
      <div class="tt-grid"><span></span>${T.WEEK.map((w, i) => `<b class="${i === now ? 'now' : ''}">${w}</b>`).join('')}
        ${ROWS.map((y) => `<small>${name(y)}</small>${table.map((x, i) => `<button data-i="${i}" data-s="${y}" style="--hue:${hue(y)}" aria-label="${T.WEEK[i]}요일 ${name(y)}"${on(x.includes(y))}>${x.includes(y) ? '✓' : ''}</button>`).join('')}`).join('')}
        <small>쉬는 날</small>${table.map((x, i) => `<button data-r="${i}" style="--hue:#2f6b4c" aria-label="${T.WEEK[i]}요일 쉬는 날"${on(!x.length)}>${x.length ? '' : '🌴'}</button>`).join('')}</div>
      <div class="pv-seg tt-do"><button data-t="auto"${on(!own)}>✨ 추천 시간표</button><button data-t="all"${on(all)}>여섯 과목 모두</button></div>${say(note.week)}
      <p class="tt-say">${own ? '직접 정한 시간표예요.' : '아이가 하는 과목에 맞춰 저절로 만든 시간표예요. 한 칸이라도 바꾸면 그대로 고정돼요.'}${!own && !T.changed(s, key) && l0.join() !== table[now].join() ? ' 처음 시작한 주말은 쉬지 않고 평일처럼 배워요.' : ''} <b>복습</b>은 배운 것 되짚기와 틀린 문제, 못 한 과목을 하고, <b>쉬는 날</b>에는 공부하지 않아도 배틀을 ${r.set.on ? `${P.FREE}번 ` : ''}할 수 있어요.</p>
      <label>하루 공부 양<small>그날 과목을 적어도 하나씩 하고, 남는 자리는 되짚기와 익히기로 채워요</small></label><div class="pv-seg">${Object.entries(P.AMOUNT).map(([k, t]) => `<button data-n="${k}"${on(+k === r.set.amount)}>${t} (${k}개)</button>`).join('')}</div>${say(note.amount)}</section>
    <section class="pv-card"><h3>날짜별 달력</h3><div class="tt-mon"><button data-m="-1" aria-label="지난달"${at.m <= monthOf(here, BACK) ? ' disabled' : ''}>‹</button><b>${+at.m.slice(0, 4)}년 ${+at.m.slice(5)}월</b><button data-m="1" aria-label="다음 달"${at.m >= monthOf(here, AHEAD) ? ' disabled' : ''}>›</button></div>
      <div class="tt-cal">${T.WEEK.map((w) => `<b>${w}</b>`).join('')}${days.map(cell).join('')}</div><div class="pv-key tt-key"><span><img src="${itemArt('poke')}" alt="">다 한 날</span><span>🌴 쉬는 날</span><span><em></em>그날만 바꾼 날</span></div>
      ${!at.d ? '<p class="tt-say">날짜를 누르면 그날만 과목을 바꾸거나 쉬는 날로 정할 수 있어요.</p>' : `<div class="tt-day"><h4>${full(at.d)}${at.d === key ? ' · 오늘' : ''}</h4>${at.d < key || sel.ok ? story(s, at.d, key) : `<div class="pv-seg">${ROWS.map((y) => `<button data-p="${y}"${on(l.includes(y))}>${icon(y)} ${name(y)}</button>`).join('')}</div><div class="pv-seg tt-do"><button data-q="rest"${on(!l.length)}>🌴 쉬는 날</button>${T.changed(s, at.d) ? '<button data-q="back">↩︎ 시간표대로</button>' : ''}</div>${say(note.date) || `<p class="tt-say">이날만 바뀌고 다른 주는 그대로예요.${at.d === key ? ' 오늘 이미 한 공부는 남아 있어요.' : ''}</p>`}`}</div>`}</section>`;

  const tap = (sel2, fn) => box.querySelectorAll(sel2).forEach((b) => { b.onclick = () => { sfx.tap(); fn(b.dataset, b); }; }), again = (n) => { const m = box.closest('.modal-box'), y = m ? m.scrollTop : 0; renderTable(g, box, n); if (m) m.scrollTop = y; };
  // 바꾸고, 저장하고, 다시 그린다. 오늘 할 것이 달라졌으면 알려 준다. where: 바꾼 곳(week 시간표, amount 공부 양, date 달력)
  const change = (where, fn) => {
    const look = () => `${T.dayOf(s, key).join()}|${r.set.amount}`, was = look(); P.change(s, eng, fn); storage.save(s); g.study.refresh();
    again({ [where]: look() === was ? '' : r.stamps[key] ? '오늘의 공부는 벌써 다 해서 다음 날부터 바뀌어요.' : T.isRest(s, key) ? '오늘은 이제 쉬는 날이에요.' : '오늘의 공부도 바로 바뀌었어요.' });
  };
  const sure = () => !own || all || confirm('직접 정한 시간표를 지우고 바꿀까요?');
  tap('.tt-grid [data-s]', (d) => change('week', () => T.toggle(s, +d.i, d.s, key))); tap('.tt-grid [data-r]', ({ r: i }) => change('week', () => T.put(s, table.map((x, k) => (k !== +i ? x : x.length ? [] : T.auto(s)[k].length ? T.auto(s)[k] : T.auto(s)[0])), key)));
  tap('[data-t]', ({ t }) => { if (t === 'auto' ? own && sure() : !all && sure()) change('week', () => T.put(s, t === 'all' ? every : null, key)); }); tap('[data-n]', ({ n }) => change('amount', () => { r.set.amount = +n; }));
  tap('.tt-mon button', ({ m }) => { at = { m: monthOf(at.m, +m), d: '' }; if (at.m === here) at.d = key; again(); }); tap('.tt-cal button', ({ d }) => { at.d = d; again(); box.querySelector('.tt-day').scrollIntoView({ block: 'nearest' }); });
  tap('[data-p]', ({ p }) => change('date', () => T.toggleDate(s, at.d, p, key))); tap('[data-q]', ({ q }) => change('date', () => T.putDate(s, at.d, q === 'rest' && l.length ? [] : null, key)));
}
