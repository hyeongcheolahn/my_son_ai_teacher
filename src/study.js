// 공부방(📚): 게임을 열면 가장 먼저 나오는 곳. 오늘의 공부 → 과목 지도 → 단원(배우기·연습·우두머리·건너뛰기) → 결과.
//  - 공부를 하나 마칠 때마다 배틀(⚔️)이 한 번 열리고 경험사탕(🍬)을 받는다. 사탕을 먹여 키운 포켓몬으로 우두머리에게 도전한다. 하루에 할 배틀 수는 정해져 있다.
//  - 요일마다 할 과목이 정해져 있다(시간표, table.js). 오늘의 공부를 다 하면 도장과 선물 상자, 한 주의 도장을 다 모으면 환상의 포켓몬이 찾아온다. 싸우다가도 열 수 있고, 그동안 배틀은 뒤에서 기다린다(hold).
//  - 계산(무엇을 할지, 무엇을 줄지)은 plan.js, 문제 고르기와 능숙도는 engine.js·mastery.js, 문제 한 장은 qcard.js, 수업은 lesson.js가 맡는다. 여기는 화면과 차례다.
import * as C from './creatures.js';
import * as M from './mastery.js';
import * as P from './plan.js';
import * as T from './table.js';
import * as AI from './ai.js';
import { look, tipText } from './advice.js';
import { COURSE, COURSE_SUBJECTS, lessonOf, levelOf, newGrade } from './course.js';
import { makeEngine } from './engine.js';
import { playLesson, noteHtml, talk } from './lesson.js';
import { actCard, askCard, canPad, qText } from './qcard.js';
import { explainQuestion, hintQuestion, speakable } from './teach.js';
import { kit } from './unitkit.js';
import { artOf, artUrl, facesRight } from './data/dex.js';
import { itemArt, itemImg } from './data/itemart.js';
import { addItem, countOf, itemById } from './data/items.js';
import { boxUrl } from './data/missions.js';
import { nextRare, RARES, rareKinds } from './data/rare.js';
import { rarityLabel, stickerById } from './stickers.js';
import { HITS, TURNS } from './alpha.js';
import { dayKey } from './analytics.js';
import { sfx } from './audio.js';
import { hush, say as speak, warm } from './voice.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SUB = Object.fromEntries(C.SUBJECTS.map((s) => [s.key, s])), short = (s) => (SUB[s] ? SUB[s].short : s), hue = (s) => (SUB[s] && SUB[s].hue) || '#257de0', nameOf = (s) => (s === T.RV ? '복습' : short(s));
const PRAISE = ['맞았어! 멋지다!', '정답! 최고야!', '좋아, 바로 그거야!', '와, 대단한데?', '딱 맞혔어!'], EARLY = new Set(['예비초', '1학년', '첫걸음', '8급']), ALOUD = new Set(['math', 'science', 'coding']);      // 읽기가 서툰 때의 단원은 문제도 읽어 준다. 글 읽기가 공부가 아닌 과목은 보기까지
const TASK = { review: ['🔁', '되짚기'], learn: ['📖', '새로 배우기'], practice: ['✏️', '익히기'], gate: ['🔥', '우두머리 도전'] };
// 요일 이름, 과목들('수학과 영어', '수학, 국어, 영어'), 무슨 날인지('수학과 영어 하는 날', '복습하는 날', '쉬는 날')
const dayName = (d) => `${T.WEEK[T.wd(d)]}요일`, joined = (l) => (l.length === 2 ? `${C.josa(nameOf(l[0]), '과', '와')} ${nameOf(l[1])}` : l.map(nameOf).join(', ')), dayIs = (l) => (!l.length ? '*쉬는 날*' : l.join() === T.RV ? '*복습하는 날*' : `*${joined(l)}* 하는 날`), with을 = (l) => `*${joined(l)}*${C.josa(nameOf(l[l.length - 1]), '을', '를').slice(nameOf(l[l.length - 1]).length)}`;
const work = (l) => { const a = l.filter((x) => x !== T.RV); return a.length === l.length ? `${with을(l)} 공부` : `${a.length ? `*${a.map(nameOf).join(', ')}* 공부와 ` : ''}*복습*을 `; };      // 뒤에 '했어', '할 거야'를 붙인다
const SKIP = { n: 8, need: 7, ahead: 3 }, AUTO = 1150, READ = 2600;      // 맞힌 뒤 저절로 넘어가는 시간: 칭찬만 / 까닭도 읽을 때(단추를 누르면 바로)
const NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'], num = (n) => NUM[n] || n, CANDY = itemImg('expcandy'), WON = 2;      // WON: 우두머리를 이기면 받는 경험사탕
const bulb = (t) => (/^\p{Extended_Pictographic}/u.test(t) ? t : `💡 ${t}`);
// 자란 만큼 채워지는 고리
const ring = (p, inner, cls = '') => `<span class="sr-ring ${cls}" style="--p:${Math.round(p * 100)}"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45"/><circle class="on" cx="50" cy="50" r="45" pathLength="100"/></svg>${inner}</span>`;

export class Study {
  constructor(game) {
    this.g = game; this.root = $('study'); this.eng = {}; this.tok = 0; this.wait = null; this.touched = 0; this.fast = false; this.made = {}; this.making = {};
    if (!this.root) return; this.root.addEventListener('pointerdown', () => { this.touched = performance.now(); }, true); setInterval(() => this.beat(), 15000);
  }
  get state() { return this.g.state; }
  get room() { return P.room(this.state); }
  get isOpen() { return !!this.root && !this.root.classList.contains('hidden'); }
  get on() { return !!this.room.set.on; }                       // '공부 먼저'(부모가 끌 수 있다)

  // ---- 여닫기 ---------------------------------------------------------------
  // say: 파트너가 먼저 할 말
  open(say = '') { if (!this.isOpen) { this.t0 = performance.now(); this.root.classList.remove('hidden'); $('start-screen').classList.add('hidden'); this.g.scene.rest = true; } hush(); sfx.mood('quiz'); this.home(say); }
  // 부모 화면에서 무언가 바꿨으면 첫 화면을 다시 그린다
  refresh() { if (!this.isOpen || !this.root.classList.contains('home')) return; const y = this.root.scrollTop; this.home(); this.root.scrollTop = y; }
  // 화면만 치운다(새 배틀을 시작하기 직전)
  shut() { hush(); this.tok++; this.wait = null; if (this.root) { this.root.classList.add('hidden'); this.root.replaceChildren(); } this.g.scene.rest = false; }
  // 뒤에서 기다리던 배틀로 돌아간다
  close() { const g = this.g, fn = this.wait; this.shut(); sfx.mood(g.hud.mode); if (fn) fn(); else if (!g.locked) g.qStart += performance.now() - this.t0; }
  // 열려 있는 동안에는 뒤의 배틀이 혼자 나아가지 않게 미뤄 둔다
  hold(fn) { if (!this.isOpen) return false; this.wait = fn; return true; }
  // 화면 하나를 새로 그린다 → 그 화면의 번호(다른 화면으로 넘어갔으면 늦게 온 일은 버린다)
  page(cls, html) { hush(); this.tok++; this.root.className = `sr ${cls}`; this.root.innerHTML = html; this.root.scrollTop = 0; this.busy = cls.includes('se'); return this.tok; }
  tap(sel, fn, all = false) { const l = all ? this.root.querySelectorAll(sel) : [this.root.querySelector(sel)]; l.forEach((b) => { if (b) b.onclick = (e) => { sfx.tap(); fn(b, e); }; }); }
  // 공부한 시간(분): 공부 화면을 쓰고 있을 때만 센다
  beat() { if (!this.isOpen || !this.busy || document.hidden || performance.now() - this.touched > 1e5) return; const m = this.room.min, k = dayKey(); m[k] = Math.round(((m[k] || 0) + 0.25) * 100) / 100; const all = Object.keys(m).sort(); while (all.length > 70) delete m[all.shift()]; }

  // ---- 기록 ---------------------------------------------------------------
  engine(s) {
    const g = this.g, st = this.state; if (g.engine && st.currentSubject === s) return g.engine; const k = this.eng[s]; if (k && (!st.subjects[s] || st.subjects[s] === k.state)) return k;
    return (this.eng[s] = makeEngine(s, st.subjects[s] || { current: 0, skills: {} }, g.kidName()));
  }
  // 그 과목의 기록을 저장에 넣는다(구경만 한 과목은 저장하지 않는다)
  keep(s) { const e = this.engine(s); if (!this.state.subjects[s]) this.state.subjects[s] = e.state; return e; }
  save() { storage.save(this.state); }
  // 새 배틀 하나를 시작한다: 오늘의 배틀에서 하나를 쓴다. 할 수 있는 배틀이 없으면 false
  pay() { return P.fight(this.state); }
  // 싸우다 만 배틀이 있는지: 지금 뒤에 있는 배틀 또는 저장해 둔 배틀
  waiting(s = this.state.currentSubject) { this.g.keep.write(); return s ? this.g.keep.who(s) : ''; }

  // ---- 그림과 말 --------------------------------------------------------------
  get mon() { const d = this.g.activeDef(); return d ? artUrl(artOf(d)) : ''; }
  // 파트너 포켓몬의 말풍선
  bubble(text) { const d = this.g.activeDef(); return `<div class="ls-say sr-say">${d ? `<img class="ls-mon${facesRight(artOf(d)) ? '' : ' flip'}" src="${this.mon}" alt="">` : ''}<div class="ls-bub"><p>${talk(text)}</p><button class="ls-hear" aria-label="다시 듣기">🔊</button></div></div>`; }
  // 말풍선을 읽어 준다(소리가 켜져 있고 '읽어 주기'가 켜져 있으면 저절로)
  tell(text, auto = true, alt = '') { const my = this.tok, say = () => this.g.speakTeach(text, alt); this.tap('.ls-hear', say); if (auto && this.voice()) setTimeout(() => { if (this.tok === my) say(); }, 350); }
  voice() { return !!this.room.set.voice && !sfx.isMuted(); }
  // 지금 할 수 있는 배틀 수(제한이 없으면 보이지 않는다)
  badge() { const { left } = P.fights(this.state); return Number.isFinite(left) ? `<span class="sr-tk" aria-label="지금 할 수 있는 배틀 ${left}번">⚔️<b>${left}</b></span>` : ''; }
  leftText() { const { left } = P.fights(this.state); return Number.isFinite(left) ? ` · ⚔️ 오늘의 배틀 <b>${left}번</b> 남음` : ''; }
  // 오늘의 배틀을 볼로: 이미 한 것, 지금 할 수 있는 것, 공부하면 열리는 것
  pips(f) { return Number.isFinite(f.max) ? `<em class="sr-pips">${Array.from({ length: Math.max(f.max, f.used) }, (_, k) => `<i class="${k < f.used ? 'used' : k < f.open ? 'open' : ''}"></i>`).join('')}</em>` : ''; }
  top(title, back) { return `<header class="sr-top"><button class="sr-back" aria-label="${back ? '뒤로' : '저장하고 나가기'}">${back ? '‹' : '🚪'}</button><b>${title}</b>${this.badge()}</header>`; }

  // ---- 첫 화면 --------------------------------------------------------------
  // 오늘의 공부 한 줄: 아이콘, 이름, 작은 글
  taskOf(p) {
    if (p.k === 'wrong') return { ic: '📝', i: 0, title: '틀린 문제 다시 풀기', small: `오답 · 모아 둔 문제 ${(this.state.review || []).length}개` }; if (p.k === 'fix') { const t = tipText({ ...p.f, s: p.s }, short(p.s), this.engine(p.s)); return { ic: t.ic, i: levelOf(p.s, p.f.id).i, title: t.title, small: t.small }; }
    const e = this.engine(p.s), i = p.k === 'gate' ? e.gates()[0] ?? e.state.current : e.state.current, l = e.levels[i], [ic, word] = TASK[p.k], L = p.u && lessonOf(p.u);
    return { ic, i, title: p.k === 'learn' ? L.title : p.k === 'review' ? '배운 것 되짚어 보기' : l.label, small: `${short(p.s)} · ${word}` };
  }
  plan() { return P.today(this.state, (s) => this.engine(s), dayKey()); }
  // 오늘 쉬는지: 쉬는 날이고, 그래도 하겠다고 한 공부가 없다
  resting(plan) { const key = dayKey(); return T.isRest(this.state, key) && !this.room.stamps[key] && !plan.some((p) => !p.ok); }
  // 오늘 하는 과목들(쉬는 날인데 공부하겠다고 했으면 그 과목들)
  subjects(plan = this.plan()) { const l = T.dayOf(this.state, dayKey()); return l.includes(T.RV) || !plan.length || this.resting(plan) ? l : T.tidy(plan.map((p) => p.s)); }
  tomorrow() { return T.dayOf(this.state, T.shift(dayKey(), 1)); }
  // 이번 주 한 줄: 날마다 무슨 과목을 하는지. 다 한 날에는 도장
  strip(plan) {
    const s = this.state, key = dayKey(), pic = (l, off) => l.slice(0, 6).map((x) => `<u class="${x === 'hanja' ? 'hj' : ''}${off.includes(x) ? ' no' : ''}" style="--hue:${x === T.RV ? '#e08a1e' : hue(x)}">${x === T.RV ? '🔁' : SUB[x].emoji}</u>`).join('');
    return `<div class="sr-wk">${T.weekOf(key).map((d, i) => { const x = T.look(s, d, key), now = d === key, l = now ? this.subjects(plan) : x.list.map((y) => y[0]), rest = !l.length && !x.ok && (now ? this.resting(plan) : x.rest); return `<button data-d="${d}" class="${now ? 'now' : d > key ? 'later' : 'past'}${x.ok ? ' ok' : ''}" aria-label="${dayName(d)} ${l.map(nameOf).join(', ') || (rest ? '쉬는 날' : '')}${x.ok ? ' 도장 받음' : ''}"><small>${T.WEEK[i]}</small><i class="n${Math.min(6, l.length)}">${x.ok ? `<img src="${itemArt('poke')}" alt="">` : rest ? '<b>🌴</b>' : pic(l, d < key ? x.list.filter((y) => !y[1]).map((y) => y[0]) : [])}</i></button>`; }).join('')}</div><p class="sr-wk-say hidden"></p>`;
  }
  // 이번 주 줄에서 하루를 눌렀다: 그날 무엇을 했는지, 무엇을 할지 말해 준다
  about(d, plan) {
    const s = this.state, key = dayKey(), x = T.look(s, d, key), w = `*${dayName(d)}*`, l = d === key ? this.subjects(plan) : x.list.map((y) => y[0]), did = x.list.filter((y) => y[1]).map((y) => y[0]), not = x.list.filter((y) => !y[1]).map((y) => y[0]);
    if (d > key) return l.length && l.join() !== T.RV ? `${w}! ${work(l)}할 거야!` : `${w}! ${dayIs(l)}이야! ${l.length ? '배운 것을 다시 보자!' : '푹 쉬자!'}`;
    if (d === key) return x.ok ? '오늘의 공부는 벌써 *다 했어!* 최고야!' : `오늘은 ${w}! ${dayIs(l)}이야!`;
    if (x.ok) return `${w}! ${did.length ? work(did) : '하루 공부를 다 '}하고 *도장*을 받았어!`;
    if (did.length) return `${w}! ${work(did)}했어!${not.length ? ` *${joined(not)}*${C.josa(nameOf(not[not.length - 1]), '은', '는').slice(nameOf(not[not.length - 1]).length)} 시간 날 때 해 보자.` : ''}`; return x.rest ? `${w}은 *쉬는 날*이었어.` : not.length ? `${w}! ${with을(not)} 못 했어. 괜찮아, 시간 날 때 해 보자!` : `${w}에는 아직 시간표가 없었어.`;
  }
  // 처음 만났을 때, 하던 중, 다 했을 때의 말
  hello(plan) {
    const s = this.state, left = plan.filter((p) => !p.ok), nm = this.g.kidName(), r = this.room, n = left[0] && this.taskOf(left[0]), day = `오늘은 *${dayName(dayKey())}*! ${dayIs(this.subjects(plan))}`, next = this.tomorrow(); if (!r.met) return `안녕, ${nm}! 여기는 우리 *공부방*이야. 같이 배우고, 익히고, 그 힘으로 강한 포켓몬에게 도전하자!`;
    if (r.met < 2) return `공부를 하나 마칠 때마다 ${this.on ? '*배틀이 한 번* 열리고 ' : ''}*경험사탕*${this.on ? '도 받아' : '을 받아'}! 사탕을 먹이면 포켓몬이 쑥쑥 자라.`;
    if (r.met < 3) return `*시간표*가 생겼어! 요일마다 배우는 과목이 달라. ${day}이야!`;
    if (this.resting(plan)) return `${day}이야! 푹 쉬면서 포켓몬이랑 놀자.`;
    if (!left.length) return `오늘 공부를 모두 끝냈어! *최고야!* ${P.fights(s).left ? '이제 포켓몬을 만나러 가자!' : next.length ? `내일은 무슨 날일까? ${dayIs(next)}이야! 또 만나자!` : '내일은 *쉬는 날*이야. 푹 쉬자!'}`;
    const say = { learn: `*${n.title}*${C.josa(n.title, '을', '를').slice(n.title.length)} 배워 보자!`, practice: `*${n.title}*${C.josa(n.title, '을', '를').slice(n.title.length)} 연습할 차례야!`, review: '전에 배운 것, 아직 기억나? 한번 *되짚어 보자!*', wrong: '전에 틀린 문제를 *다시* 풀어 보자! 이제는 맞힐 수 있을걸?', gate: `*우두머리*가 기다리고 있어! 배운 힘을 보여 주자!`, fix: { base: `요즘 조금 어려웠지? *${n.title}*${C.josa(n.title, '을', '를').slice(n.title.length)} 먼저 배우면 훨씬 쉬워져!`, again: '요즘 조금 어려웠지? *수업*을 한 번 더 들어 보자!', drill: '자꾸 헷갈리는 문제가 있었지? *그것만 모아서* 풀어 보자!' }[(left[0].f || {}).k] }[left[0].k]; return left.length < plan.length ? `잘하고 있어! 다음은 이거야! ${say}` : `${s.streak > 2 && s.streak % 5 === 0 ? `벌써 *${s.streak}일째* 만나는구나! ` : ''}${day}이야! ${say}`;
  }
  // 내일 무엇을 하는지 한 줄
  soon() { const l = this.tomorrow(); return `<p class="sr-next">내일은 ${!l.length ? '<b>🌴 쉬는 날</b>' : l.map((x) => `<b>${x === T.RV ? '🔁 복습' : `${x === 'hanja' ? '<i>漢</i>' : SUB[x].emoji} ${short(x)}`}</b>`).join(' · ')}</p>`; }
  // 날이 바뀌면 남은 배틀을, 예전 앱에서 모은 도전권을 경험사탕으로 바꿔 둔다 → 알려 줄 말. 이번 주 도장을 이미 다 모았는데 아직 아무도 안 왔으면 환상의 포켓몬도 부른다(예전 앱, 다른 기기)
  settle() { const s = this.state, { left, old } = P.settle(s), n = left + old; if (!P.rareNow(s)) P.invite(s); if (!n) return ''; addItem(s, 'expcandy', n); this.g.bag.badge(); return `${left ? '지난번에 남은 배틀' : '모아 둔 도전권'}은 *경험사탕 ${num(n)} 개*로 바꿔 뒀어!`; }
  home(say = '') {
    const g = this.g, s = this.state, r = this.room, cur = s.currentSubject || 'math', first = !r.met, old = this.settle(); g.ensureStarter(cur); if (!g.activeOwned()) s.activeUid = s.owned[0].uid;
    for (const x of COURSE_SUBJECTS) if (s.subjects[x]) g.alpha.level(x, this.engine(x).state.current);      // 지금 배우는 단원의 우두머리가 얼마나 센지 적어 둔다 → 그때부터 키운 만큼 유리해진다
    const plan = this.plan(), left = plan.filter((p) => !p.ok), text = [say || this.hello(plan), old].filter(Boolean).join(' '), who = this.waiting(cur), foe = this.foeArt(cur), f = P.fights(s), now = plan.findIndex((p) => !p.ok), key = dayKey(), candy = countOf(s, 'expcandy');
    const rest = this.resting(plan), lost = left.length || rest ? [] : T.missed(s, key).slice(0, 2).map((x) => ({ ...x, p: P.nextOf(s, (y) => this.engine(y), x.s) })), today = this.subjects(plan).filter((x) => x !== T.RV), away = today.length && !today.includes(cur) ? today[0] : '', rare = P.rareNow(s), rd = rare && rare.on ? C.getCreatureDef('rare', rare.id) : null, wish = nextRare(s, () => 0), gates = COURSE_SUBJECTS.flatMap((x) => (s.subjects[x] ? this.engine(x).gates().map((i) => [x, i]) : []));
    this.page('home', `${this.top(`${esc(g.kidName())}의 공부방`)}<div class="sr-in">${this.bubble(text)}
      ${(r.box || []).length ? `<button class="sr-call gift"><img src="${boxUrl(false)}" alt=""><span><b>선물 상자를 열어 봐!</b><small>공부를 다 해서 받았어요</small></span><u>열기 ▶</u></button>` : ''}
      ${rd ? `<button class="sr-call rare"><img src="${artUrl(artOf({ ...rd, shiny: rare.shiny }))}" alt="" class="${rare.miss ? '' : 'dark'}"><span><b>✨ ${rare.miss ? `${C.josa(rd.name, '이', '가')} 또 왔어!` : '환상의 포켓몬이 찾아왔어!'}</b><small>${rare.miss ? '이번에는 더 잘 잡혀요' : '누굴까요? 어서 만나러 가요'}</small></span><u>만나기 ▶</u></button>` : ''}
      <section class="sr-card sr-today">${this.strip(plan)}${rest ? `<div class="sr-rest"><i>🌴</i><b>오늘은 쉬는 날</b><small>푹 쉬면서 포켓몬이랑 놀아요</small></div><button class="sr-extra">📚 그래도 공부할래!</button>` : `<h2>오늘의 공부 <small>${plan.length - left.length} / ${plan.length}</small></h2><div class="sr-plan">${plan.map((p, k) => { const t = this.taskOf(p); return `<button class="sr-task${p.ok ? ' ok' : k === now ? ' now' : ''}" data-k="${k}" style="--hue:${hue(p.s)}"><i>${p.ok ? '✅' : t.ic}</i><span><b>${esc(t.title)}</b><small>${t.small}</small></span><u>${p.ok ? '' : '▶'}</u></button>`; }).join('')}</div>
        ${left.length ? `<button class="big sr-start">${left.length < plan.length ? '이어서 공부하기' : '오늘의 공부 시작'} ▶</button>` : '<p class="sr-done">🎉 오늘의 공부 끝!</p>'}`}${left.length ? '' : this.soon()}</section>
      ${lost.length ? `<section class="sr-card sr-lost"><h2>🧩 못 한 공부도 해 볼까?</h2>${lost.map((x) => { const t = this.taskOf(x.p); return `<button class="sr-task" data-s="${x.s}" style="--hue:${hue(x.s)}"><i>${t.ic}</i><span><b>${esc(t.title)}</b><small>${short(x.s)} · ${dayName(x.d)}에 못 했어요</small></span><u>▶</u></button>`; }).join('')}</section>` : ''}
      ${gates.map(([x, i]) => { const a = g.alpha.defOf(x, i); return `<button class="sr-gate" data-s="${x}" data-i="${i}"><img src="${artUrl(artOf(a))}" alt="" class="dark"><span><b>🔥 우두머리가 기다려!</b><small>${short(x)} · ${esc(this.engine(x).levels[i].label)}</small></span><u>도전 ▶</u></button>`; }).join('')}
      <div class="sr-tips"></div>
      <button class="sr-fight${who || f.left ? '' : ' no'}">${foe ? `<img src="${foe}" alt="">` : '<i>⚔️</i>'}<span><b>${who ? `${esc(who)}${C.josa(who, '과', '와').slice(who.length)} 이어서 싸우기` : '포켓몬 만나러 가기'}</b><small>${who ? '싸우던 배틀이 기다려요' : f.left ? `${Number.isFinite(f.left) ? `지금 ${f.left}번 싸울 수 있어요 · ` : ''}${SUB[cur].region}지방` : f.used >= f.max ? '오늘의 배틀 끝! 내일 또 만나요' : '공부를 하나 마치면 열려요!'}</small>${this.pips(f)}</span></button>
      <div class="sr-pair"><button class="sr-candy${candy ? '' : ' no'}">${CANDY}<span><b>사탕 주기</b><small>${candy ? `경험사탕 ${candy}개` : '공부하면 받아요'}</small></span></button><button class="sr-quiz${this.on && !r.quiz ? ' no' : ''}"><i>🎓</i><span><b>포켓몬 퀴즈</b><small>${!this.on ? '다섯 문제' : r.quiz ? `${r.quiz}판 풀 수 있어요` : '공부하면 열려요'}</small></span></button></div>
      <button class="sr-region">🗺️ 다른 지방으로 가기${away ? `<small>오늘 과목은 ${SUB[away].region}지방(${short(away)})</small>` : ''}</button>
      <section class="sr-card sr-week"><h2>이번 주 도장 <small>${P.weekStamps(s, key)} / ${T.goal(s, key)}</small></h2><button class="sr-wish"><img src="${artUrl(rare ? rare.id : wish.id)}" alt="" class="${rare && rare.miss ? '' : 'dark'}"><span>${this.wish()}</span><u>›</u></button></section>
      <h2 class="sr-h">무엇이든 배워 보자</h2><div class="sr-subs">${COURSE_SUBJECTS.map((x) => this.subCard(x)).join('')}</div></div>
      <nav class="sr-nav">${[['party-btn', '🎒', '가방'], ['dex-btn', '📕', '도감'], ['collection-btn', '🏅', '업적'], ['wrong', '📝', `오답${(s.review || []).length ? `<em>${s.review.length}</em>` : ''}`], ['parent-btn', '👨‍👩‍👦', '부모님']].map(([id, ic, w]) => `<button data-go="${id}"><i>${ic}</i>${w}</button>`).join('')}</nav>`);
    r.met = Math.max(r.met || 0, say || first ? 1 : Math.min(3, r.met + 1)); this.lost = lost.length; this.save(); this.tell(text, !!say || first || this.greeted !== key, first && !say ? [text.replace(`안녕, ${g.kidName()}!`, '안녕!')][0] : ''); this.greeted = key;
    this.advise(); AI.coach(s, (x) => this.engine(x)).then((ok) => { if (ok) this.advise(); });
    this.tap('.sr-back', () => g.exit.open()); this.tap('.sr-plan .sr-task', (b) => { const p = plan[+b.dataset.k]; this.go(p); }, true); this.tap('.sr-start', () => this.go(left[0])); this.tap('.sr-lost .sr-task', (b) => this.go(lost.find((x) => x.s === b.dataset.s).p), true);
    this.tap('.sr-extra', () => { P.extra(s, (x) => this.engine(x)); this.home('좋아! 쉬는 날에도 배우고 싶다니 정말 *멋져!* 하고 싶은 만큼만 하자.'); });
    this.tap('.sr-wk button', (b) => { const t = this.about(b.dataset.d, plan), p = this.root.querySelector('.sr-wk-say'); this.root.querySelectorAll('.sr-wk button').forEach((x) => x.classList.toggle('on', x === b)); p.innerHTML = talk(t); p.classList.remove('hidden'); p.scrollIntoView({ block: 'nearest' }); hush(); g.speakTeach(speakable(t)); }, true);
    this.tap('.sr-gate', (b) => this.gate(b.dataset.s, +b.dataset.i), true); this.tap('.sr-fight', () => this.fight()); this.tap('.sr-quiz', () => this.quiz()); this.tap('.sr-region', () => { if (P.fights(s).left || C.SUBJECTS.some((x) => this.waiting(x.key))) g.openSubjectSelect(); else this.noFight(); });
    this.tap('.sr-call.gift', () => this.box()); this.tap('.sr-call.rare', () => this.meet()); this.tap('.sr-wish', () => this.rares()); this.tap('.sr-candy', () => this.feed());
    this.tap('.sr-sub', (b) => this.map(b.dataset.s), true); this.tap('.sr-nav button', (b) => { const id = b.dataset.go; if (id === 'wrong') this.wrongs(); else $(id).click(); }, true);
  }
  // 도움말: 지금 하면 좋은 공부 하나(advice.js가 기록을 보고 고른다. NAS가 있으면 하루에 한 번 AI 선생님이 골라 준다)
  advise() {
    const box = this.isOpen && this.root.querySelector('.sr-tips'); if (!box) return; const { list, kid } = AI.tips(this.state, (x) => this.engine(x)), t = this.lost ? null : list[0]; if (!t && !kid) { box.replaceChildren(); return; }
    const x = t && tipText(t, t.s ? short(t.s) : '', t.s ? this.engine(t.s) : null); box.innerHTML = `<section class="sr-card sr-tip"><h2>${kid ? '🤖 AI 선생님의 한마디' : '🧭 이것도 해 보면 좋아'}</h2>${kid ? `<p>${esc(kid)}</p>` : ''}${x ? `<button class="sr-task"${t.s ? ` style="--hue:${hue(t.s)}"` : ''}><i>${x.ic}</i><span><b>${esc(x.title)}</b><small>${esc(x.small)}</small></span><u>▶</u></button>` : ''}</section>`; const b = box.querySelector('button'); if (b) b.onclick = () => { sfx.tap(); this.tip(t); };
  }
  // 도움말대로 한다
  tip(t) {
    AI.did(this.state, t); const s = t.s, i = t.id ? levelOf(s, t.id).i : 0; if (t.k === 'wrong') this.wrongs(); else if (t.k === 'review') this.review(s); else if (t.k === 'place') this.place(s); else if (t.k === 'skip') this.skip(s, i); else if (t.k === 'again') this.learn(s, t.u); else if (t.k === 'drill') this.drill(s, i, t.q); else this.practice(s, i);
  }
  subCard(x) { const has = !!this.state.subjects[x], e = this.engine(x), l = e.here, n = e.levels.filter((y) => e.known(y.i)).length; return `<button class="sr-sub" data-s="${x}" style="--hue:${hue(x)}">${ring(has ? e.progress() : 0, `<i class="s-${x}">${SUB[x].emoji}</i>`)}<b>${short(x)}</b><small>${has && n ? `⭐ ${n}개 통과` : has ? esc(l.label) : '새로 시작!'}</small></button>`; }
  foeArt(s) { const b = this.state.battle && this.state.battle[s]; if (!b || !b.id) return ''; const d = C.getCreatureDef(b.from, b.id) || C.findDefAnywhere(b.id); return d ? artUrl(artOf(b.shiny ? { ...d, shiny: true } : d)) : ''; }
  // 할 수 있는 배틀이 없다: 오늘 것을 다 했거나, 공부하면 더 열린다
  rest() { const f = P.fights(this.state); return f.used >= f.max ? '오늘의 배틀은 여기까지! 정말 잘 싸웠어. *내일* 또 만나자!' : T.isRest(this.state, dayKey()) ? '쉬는 날의 배틀을 다 했어! 더 싸우고 싶으면 *공부를 하나* 해 보자.' : '열린 배틀을 다 했어! *공부를 하나* 마치면 배틀이 또 열려.'; }
  noFight() { this.lift(); this.home(this.rest()); }

  // 포켓몬 퀴즈 한 판(다섯 문제, pquiz.js). 공부 먼저가 켜져 있으면 사탕을 받을 만한 공부를 하나 마칠 때마다 한 판씩 열린다
  quiz() {
    const r = this.room; if (this.on && !r.quiz) { this.home('포켓몬 퀴즈는 *공부를 하나 마치면* 열려! 무엇부터 해 볼까?'); return; }
    this.g.pquiz.round({ start: () => { const s = this.room; if (this.on) s.quiz = Math.max(0, s.quiz - 1); this.save(); }, done: () => this.home() });
  }

  // ---- 배틀로 -------------------------------------------------------------
  fight() {
    const g = this.g, s = this.state, cur = s.currentSubject || 'math'; if (g.engine && g.enemy && this.waiting(cur)) { this.close(); return; }
    if (!this.waiting(cur) && !P.fights(s).left && !(s.currentSubject && g.graduating(this.engine(cur)))) { this.noFight(); return; } this.shut(); if (g.engine) g.wild(); else g.enterSubject(cur);
  }
  // 그 과목에 싸우던 배틀이 있으면 먼저 끝내야 한다
  first(s, then) { const who = this.waiting(s); if (!who) return false; this.home(`먼저 *${who}*${C.josa(who, '과', '와').slice(who.length)} 싸우던 것부터 끝내자! 그다음에 ${then}`); return true; }
  // 우두머리에게 도전한다
  gate(s, i) { if (!this.first(s, '우두머리에게 도전하는 거야.')) this.ready(s, i); }
  // 도전할 준비: 함께 갈 포켓몬을 고르고, 사탕을 먹여 더 키울 수도 있다. uid: 고른 포켓몬, again: 고르거나 키우고 다시 그린다
  ready(s, i, uid = null, again = false) {
    const g = this.g, A = g.alpha, e = this.keep(s), a = A.defOf(s, i), boss = A.level(s, i), nm = e.levels ? e.levels[i].label : e.currentSkill().label, lead = g.swap.leadUid, old = again && this.root.querySelector('.sr-pick'), x = old ? old.scrollLeft : 0, y = again ? this.root.scrollTop : 0;
    const list = this.state.owned.map((o) => ({ o, d: g.displayDef(o) })).filter((p) => p.d).map((p) => ({ ...p, e: C.effectiveness(p.d.type, a.type), t: A.turns(p.o.lv, boss) })).sort((p, q) => q.t - p.t || (q.e >= 2) - (p.e >= 2) || (q.o.uid === lead) - (p.o.uid === lead) || q.o.lv - p.o.lv);
    const me = list.find((p) => p.o.uid === uid) || list[0], best = list.slice(0, 40), n = countOf(this.state, 'expcandy'), next = A.steps(boss).find((l) => me.o.lv < l), more = me.t - TURNS, need = me.e >= 2 ? HITS - 1 : HITS, name = me.d.name.replace(' 💎', ''), chip = (t) => `<i class="lg-type" style="background:${C.typeColor(t)}">${C.typeLabel(t)}</i>`; if (!best.includes(me)) best.unshift(me);
    const grow = next ? ` *레벨 ${next}*${C.josa(`Lv.${next}`, '이', '가').slice(`Lv.${next}`.length)} 되면 기회가 ${more ? '한 번 더 ' : '한 번 '}늘어나!` : '', text = more ? `*${name}*${C.josa(name, '이', '가').slice(name.length)} 강해져서 기회가 *${num(more)} 번* 늘었어!${next ? grow : ' 자신 있게 도전하자!'}` : `포켓몬을 키우면 틀려도 되는 *기회*가 늘어나.${grow}`, alt = more ? `포켓몬이 강해져서 기회가 *${num(more)} 번* 늘었어! 자신 있게 도전하자!` : '포켓몬을 키우면 틀려도 되는 *기회*가 늘어나.';
    this.page('ready', `${this.top(`🔥 ${esc(nm)}의 우두머리`, true)}<div class="sr-in" style="--hue:#c9356f"><div class="sr-vs"><div class="me"><img src="${artUrl(artOf(me.d))}" alt="" class="${facesRight(artOf(me.d)) ? '' : 'flip'}"><b>${esc(name)}</b><small>Lv.${me.o.lv}</small>${chip(me.d.type)}</div><u>VS</u><div class="foe"><img src="${artUrl(artOf(a))}" alt="" class="${A.won(a) ? '' : 'dark'}${facesRight(artOf(a)) ? ' flip' : ''}"><b>${A.won(a) ? esc(a.name) : '우두머리'}</b><small>Lv.${boss}</small>${chip(a.type)}</div></div>
      <h2 class="sr-h">누구와 함께 갈까?</h2><div class="sr-pick">${best.map((p) => `<button data-uid="${p.o.uid}" class="${p === me ? 'on' : ''}" aria-label="${esc(p.d.name)} Lv.${p.o.lv}${p.t > TURNS ? ` 기회 +${p.t - TURNS}` : ''}${p.e >= 2 ? ' 유리해!' : ''}"><img src="${artUrl(artOf(p.d))}" loading="lazy" alt=""><b>Lv.${p.o.lv}</b>${p.t > TURNS ? `<em>기회 +${p.t - TURNS}</em>` : ''}${p.e >= 2 ? '<em class="good">유리해!</em>' : ''}</button>`).join('')}</div>
      <section class="sr-card sr-luck"><h2>기회 <b>${me.t}번</b></h2><div>${Array.from({ length: TURNS }, () => '<i class="on"></i>').join('')}${A.steps(boss).map((l) => `<i class="plus${me.o.lv >= l ? ' on' : ''}"><small>${me.o.lv >= l ? '+1' : `Lv.${l}`}</small></i>`).join('')}</div><p>${need < HITS ? '유리한 타입이라 ' : ''}어려운 문제 <b>${num(need)} 개</b>${need < HITS ? '만' : '를'} 맞히면 이겨요</p></section>${this.bubble(text)}
      <div class="sr-two"><button class="sr-feed">${CANDY} 사탕 주기 <b>${n}</b></button><button class="big sr-main">🔥 도전!</button></div></div>`);
    const row = this.root.querySelector('.sr-pick'); row.scrollLeft = x; this.root.scrollTop = y; this.tell(text, !again, alt); this.tap('.sr-back', () => (e.levels ? this.unit(s, i) : this.home())); this.tap('.sr-pick button', (b) => this.ready(s, i, +b.dataset.uid, true), true); this.tap('.sr-feed', () => this.feed(me.o.uid, (u) => this.ready(s, i, u, true)));
    this.tap('.sr-main', () => { this.save(); this.shut(); g.enterSubject(s, () => A.begin(i, me.o.uid)); });
  }
  // 사탕을 주러 간다(돌보기 창의 '키우기'). after(마지막에 보던 포켓몬): 창을 닫은 뒤에 할 일. 없으면 보던 화면 그대로 남은 개수만 고친다
  feed(uid = null, after = null) { hush(); this.g.care.open(uid, null, { tab: 'grow', back: after || (() => { this.refresh(); const b = this.root.querySelector('.sr-feed b'); if (b) b.textContent = countOf(this.state, 'expcandy'); }) }); }

  // ---- 선물 상자와 환상의 포켓몬 ------------------------------------------------
  // 오늘의 공부를 다 했다: 사탕과 아이템과 스티커. 한 주의 도장을 다 모았으면 아이템이 하나 더 있고, 환상의 포켓몬도 찾아온다
  // 받은 것은 곧바로 가방에 넣고 room.box에는 보여 줄 것만 적는다 → 상자를 열기 전에 꺼도 잃지 않는다
  treat() {
    const g = this.g, s = this.state, r = this.room, got = [['expcandy', 2], g.bag.present('day')]; addItem(s, 'expcandy', 2); if (P.weekDone(s)) got.push(g.bag.present('week')); got.push(['*', g._grantSticker(1.5, true).id]);
    r.box = [...(r.box || []), ...got].slice(-12); P.invite(s);
  }
  box() {
    const r = this.room, list = r.box || [], all = new Map(); if (!list.length) { this.home(); return; } for (const [id, n] of list) if (id === '*') all.set(`*${n}`, 1); else all.set(id, (all.get(id) || 0) + n);
    const text = '오늘의 공부를 *모두* 해낸 선물이야! 상자를 눌러 봐.'; this.page('end gift', `<div class="sr-in sr-end"><h1>🎉 오늘의 공부 완성!</h1><button class="sr-open" aria-label="선물 상자 열기"><img src="${boxUrl(false)}" alt=""></button>${this.bubble(text)}</div>`); this.tell(text);
    this.tap('.sr-open', () => {
      delete r.box; this.save(); sfx.fanfare(); const s = this.state, rare = P.rareNow(s), come = !!rare && !!rare.on, gate = COURSE_SUBJECTS.flatMap((x) => (s.subjects[x] ? this.engine(x).gates().map((i) => [x, i]) : []))[0], n = countOf(s, 'expcandy');
      const say = come ? `선물이 가득해! 그리고 *환상의 포켓몬*${rare.miss ? '이 다시 왔어!' : '이 찾아왔어!'}` : `와, 선물이 가득해! ${this.tomorrow().length ? `내일은 무슨 날일까? ${dayIs(this.tomorrow())}이야! 내일도 다 하면 또 받을 수 있어.` : '내일은 *쉬는 날*이야. 푹 쉬고 또 만나자!'}`, main = come ? ['✨ 환상의 포켓몬 만나러 가기', () => this.meet()] : gate ? ['🔥 우두머리에게 도전!', () => this.gate(...gate)] : P.fights(s).left ? ['⚔️ 포켓몬 만나러 가기', () => this.fight()] : ['좋아! ▶', () => this.home()];
      this.page('end gift', `<div class="sr-in sr-end"><h1>🎁 선물이다!</h1><div class="sr-open on"><img src="${boxUrl(true)}" alt=""></div><div class="sr-got">${[...all].map(([id, k]) => { const st = id[0] === '*' && stickerById(id.slice(1)); return st ? `<span class="stk"><i>${st.emoji}</i><small>${esc(st.name)}<br>${rarityLabel(st.rarity)} 스티커</small></span>` : id[0] === '*' ? '' : `<span>${itemImg(id)}<b>×${k}</b><small>${itemById(id).name}</small></span>`; }).join('')}</div>${this.bubble(say)}<button class="big sr-main">${main[0]}</button><div class="sr-two">${n ? `<button class="sr-feed">${CANDY} 사탕 주기 <b>${n}</b></button>` : ''}<button class="sr-home">🏠 공부방으로</button></div></div>`);
      this.tell(say); this.tap('.sr-main', main[1]); this.tap('.sr-feed', () => this.feed()); this.tap('.sr-home', () => this.home());
    });
  }
  // 찾아온 환상의 포켓몬을 만나러 간다
  meet() { const g = this.g, cur = this.state.currentSubject || 'math'; if (this.first(cur, '환상의 포켓몬을 만나러 가자.')) return; this.shut(); if (g.engine) g.meetRare(); else g.enterSubject(cur, () => g.meetRare()); }
  // 이번 주 도장 아래의 한 줄: 환상의 포켓몬이 언제 찾아오는지
  wish() {
    const s = this.state, r = this.room, key = dayKey(), week = T.weekOf(key), rare = P.rareNow(s), need = T.goal(s, key) - P.weekStamps(s, key), days = week.filter((k) => k >= key && !r.stamps[k]).length, later = `다음 주에 도장 <b>${T.goal(s, T.shift(key, 7))}개</b>를 모으면 환상의 포켓몬이 찾아와요`;
    if (rare) return rare.on ? '환상의 포켓몬이 <b>기다리고 있어요!</b>' : `다음에 오늘의 공부를 다 하면 <b>${C.josa(C.getCreatureDef('rare', rare.id).name, '이', '가')}</b> 또 찾아와요!`;
    return (r.rare && r.rare.w === week[0]) || days < need || !days ? later : need > 0 ? `도장 <b>${need}개</b>만 더 모으면 환상의 포켓몬이 찾아와요!` : '오늘의 공부를 다 하면 환상의 포켓몬이 <b>찾아와요!</b>';
  }
  // 지금까지 만난 환상의 포켓몬
  rares() {
    const s = this.state, n = rareKinds(s), glow = s.dexShiny || {}, text = n ? `환상의 포켓몬 *${num(n)} 마리*와 친구가 됐어! 다음에는 누가 찾아올까?` : `한 주에 도장을 *${num(T.goal(s, dayKey()))} 개* 모으면 환상의 포켓몬이 한 마리씩 찾아와!`;
    this.page('rares', `${this.top('✨ 환상의 포켓몬', true)}<div class="sr-in">${this.bubble(text)}<p class="sr-sum">친구가 된 포켓몬 <b>${n}</b> / ${RARES.length}</p><div class="sr-units">${RARES.map((e) => { const has = !!(s.dexCaught || {})[e.id]; return `<div class="sr-rm${has ? ' on' : ''}"><img src="${artUrl(glow[e.id] ? `${e.id}*` : e.id)}" loading="lazy" alt="${has ? e.ko : ''}" class="${has ? '' : 'dark'}"><b>${has ? `${glow[e.id] ? '✨ ' : ''}${e.ko}` : '?'}</b></div>`; }).join('')}</div></div>`);
    this.tell(text, false); this.tap('.sr-back', () => this.home());
  }

  // ---- 과목 지도 -----------------------------------------------------------
  // 단원의 상태: 통과·지금·지금 배울 수 있는 곳(앞 단원을 다 안다)·아직
  stateOf(e, i) { if (e.known(i)) return 'done'; if (i === e.state.current) return 'here'; return e.levels[i].need.every((id) => { const k = e.levels.findIndex((l) => l.id === id); return k < 0 || e.known(k); }) ? 'open' : 'later'; }
  map(s) {
    const e = this.engine(s), g = this.g, n = e.levels.filter((l) => e.known(l.i)).length, grades = []; for (const l of e.levels) { const q = grades.find((x) => x[0] === l.grade); if (q) q[1].push(l); else grades.push([l.grade, [l]]); }
    const fresh = !e.levels.some((l) => e.st(l.i).attempts || e.st(l.i).les || e.known(l.i)), text = fresh ? `${short(s)} 공부를 시작해 볼까? 이미 아는 것이 많으면 *실력 알아보기*를 눌러 봐!` : `지금은 여기야! *${e.here.label}*${C.josa(e.here.label, '을', '를').slice(e.here.label.length)} 배워 보자!`;
    this.page('map', `${this.top(`${SUB[s].emoji} ${short(s)}`, true)}<div class="sr-in" style="--hue:${hue(s)}">${this.bubble(text)}
      <div class="sr-two"><button class="big sr-go">${esc(e.here.label)} ▶</button><button class="sr-test">🔍 실력 알아보기</button></div><p class="sr-sum">⭐ 통과한 단원 <b>${n}</b> / ${e.levels.length}</p>
      ${grades.map(([k, ls]) => `<h2 class="sr-h">${/^\d|^중/.test(k) ? `${k} 단원` : k}</h2><div class="sr-units">${ls.map((l) => { const st = this.stateOf(e, l.i), y = e.st(l.i), a = g.alpha.defOf(s, l.i), won = g.alpha.won(a), gate = e.examWaiting(l.i); return `<button class="sr-u ${st}${gate ? ' gate' : ''}" data-i="${l.i}">${ring(st === 'done' ? 1 : M.bar(y), `<img src="${artUrl(artOf(a))}" loading="lazy" alt="" class="${won ? '' : 'dark'}">`)}${gate ? '<em>🔥</em>' : st === 'done' ? '<em>⭐</em>' : ''}<b>${esc(l.label)}</b><small>${gate ? '도전!' : st === 'done' ? '통과' : st === 'here' ? `${M.GROW[M.grow(y)][0]} 지금 여기` : y.attempts || y.les ? `${M.GROW[M.grow(y)][0]} ${M.GROW[M.grow(y)][1]}` : st === 'open' ? '배울 수 있어' : '나중에'}</small></button>`; }).join('')}</div>`).join('')}</div>`);
    this.tell(text, false); this.tap('.sr-back', () => this.home()); this.tap('.sr-go', () => this.unit(s, e.state.current)); this.tap('.sr-test', () => this.place(s)); this.tap('.sr-u', (b) => this.unit(s, +b.dataset.i), true);
    const at = this.root.querySelector('.sr-u.here'); if (at && !fresh) setTimeout(() => at.scrollIntoView({ block: 'center' }), 0);
  }

  // ---- 단원 ---------------------------------------------------------------
  unit(s, i) {
    const e = this.engine(s), l = e.levels[i], st = e.st(i), g = this.g, r = this.room, mode = this.stateOf(e, i), a = g.alpha.defOf(s, i), won = g.alpha.won(a), gate = e.examWaiting(i), key = dayKey(), nm = l.label, sweet = (n) => `${CANDY}+${n}`, ob = C.josa(nm, '을', '를').slice(nm.length);
    const need = l.need.map((id) => e.levels.find((x) => x.id === id)).filter((x) => x && !e.known(x.i)), weak = M.weak(st).filter(([k]) => look(l).kinds.includes(k)).slice(0, 3), grow = M.GROW[mode === 'done' ? 4 : M.grow(st)], notes = l.lessons.filter((k) => (r.lessons[k] || {}).n), can = mode !== 'done' && !gate && i <= e.state.current + SKIP.ahead, again = mode === 'done' && !gate && !won;
    const text = gate ? `준비됐어? *${nm}*의 우두머리가 기다려!` : mode === 'done' ? (again ? '벌써 *통과한* 단원이야! 이제 우두머리에게 도전해서 친구로 만들어 보자.' : '*다 배운* 단원이야! 다시 보고 싶으면 언제든지 골라 봐.') : need.length ? `아직 조금 어려울 수 있어. *${need[0].label}*${C.josa(need[0].label, '을', '를').slice(need[0].label.length)} 먼저 배우면 훨씬 쉬워져!` : !st.les && l.lessons.length ? (st.attempts ? '아직 *배우기*를 안 했네! 배우고 나면 훨씬 쉬워져.' : `*${nm}*, 처음이지? *배우기*부터 해 보자!`) : st.m >= 70 ? '거의 다 됐어! 조금만 더 연습하면 우두머리에게 도전할 수 있어.' : '연습할수록 나무가 쑥쑥 자라! 다 자라면 우두머리에게 도전하자.';
    const les = l.lessons.map((k) => { const L = lessonOf(k), d = r.lessons[k] || {}; return `<button class="sr-do learn" data-l="${k}"><i>📖</i><span><b>${esc(L.title)}</b><small>${d.n ? (d.d === key ? '오늘 배웠어요' : '다시 배우기') : d.p ? '이어서 배우기' : '새로 배우기'}</small></span><u>${P.lessonCandy(d.n ? d : null, key) ? sweet(P.lessonCandy(d.n ? d : null, key)) : '✅'}</u></button>`; }).join('');
    this.page('unit', `${this.top(`${SUB[s].emoji} ${esc(nm)}`, true)}<div class="sr-in" style="--hue:${hue(s)}"><div class="sr-hero ${mode}">${ring(mode === 'done' ? 1 : M.bar(st), `<img src="${artUrl(artOf(a))}" alt="" class="${won ? '' : 'dark'}">`, 'xl')}<div><small>${l.grade} · ${short(s)}</small><b>${esc(nm)}</b><p>${grow[0]} ${grow[1]}</p><p class="sr-boss">${won ? `🔥 우두머리 ${esc(a.name)}` : '🔥 우두머리는 누구일까?'}${gate || again || mode === 'here' ? ` <b>Lv.${g.alpha.level(s, i)}</b>` : ''}</p></div></div>${this.bubble(text)}
      ${gate || again ? `<button class="sr-do gate"><i>🔥</i><span><b>우두머리에게 도전!</b><small>키운 포켓몬과 함께 도전해요</small></span><u>▶</u></button>` : ''}${les}
      <button class="sr-do go"><i>✏️</i><span><b>연습하기</b><small>여덟 문제 · 쉬운 것부터 차근차근</small></span><u>${sweet('1~2')}</u></button>
      ${can ? `<button class="sr-do skip"><i>⏩</i><span><b>이미 잘 아는 단원이야!</b><small>${SKIP.n}문제 중 ${SKIP.need}개를 맞히면 통과</small></span><u>▶</u></button>` : ''}
      ${AI.can(l) && i <= e.state.current ? `<button class="sr-do ai"><i>🤖</i><span><b>AI 선생님의 맞춤 문제</b><small>${this.made[l.key] ? '새 문제가 다 됐어요!' : weak.length ? '자주 틀린 유형을 보고 새로 만들어 줘요' : '세상에 하나뿐인 새 문제를 만들어 줘요'}</small></span><u>${sweet('1~2')}</u></button>` : ''}
      ${weak.length ? `<section class="sr-card"><h2>모아서 풀면 좋은 유형</h2><div class="sr-chips">${weak.map((w) => `<button data-q="${esc(w[0])}">🎯 ${esc(w[0])} ›</button>`).join('')}</div></section>` : ''}
      ${need.length ? `<section class="sr-card"><h2>먼저 배우면 쉬워져요</h2><div class="sr-chips">${need.map((x) => `<button data-i="${x.i}">${esc(x.label)} ›</button>`).join('')}</div></section>` : ''}
      ${notes.length ? `<h2 class="sr-h">📒 내 공책</h2>${notes.map((k) => noteHtml(lessonOf(k))).join('')}` : ''}</div>`);
    this.tell(text, !st.les || gate); this.tap('.sr-back', () => this.map(s)); this.tap('.sr-do.learn', (b) => this.learn(s, b.dataset.l), true); this.tap('.sr-do.go', () => this.practice(s, i)); this.tap('.sr-do.gate', () => this.gate(s, i)); this.tap('.sr-do.skip', () => this.skip(s, i)); this.tap('.sr-do.ai', () => this.ai(s, i)); this.tap('.sr-chips button[data-i]', (b) => this.unit(s, +b.dataset.i), true); this.tap('.sr-chips button[data-q]', (b) => this.drill(s, i, b.dataset.q), true);
  }

  // ---- 공부 하나씩 -----------------------------------------------------------
  // 오늘의 공부 한 칸을 시작한다. 이미 끝낸 칸은 그 단원으로
  go(p) {
    if (p.k === 'wrong') { this.wrongs(); return; } const e = this.engine(p.s), t = this.taskOf(p); if (p.ok) { if (p.k === 'learn') this.unit(p.s, this.ofLesson(p.u).i); else this.unit(p.s, e.state.current); return; }
    if (p.k === 'fix') this.tip({ ...p.f, s: p.s }); else if (p.k === 'learn') this.learn(p.s, p.u); else if (p.k === 'review') this.review(p.s); else if (p.k === 'gate' && e.gates().length) this.gate(p.s, t.i); else this.practice(p.s, e.state.current, p.k);
  }
  ofLesson(key) { const s = key.split(':')[0]; return COURSE[s].find((l) => l.lessons.includes(key)) || COURSE[s][0]; }
  learn(s, key) {
    const e = this.keep(s), L = lessonOf(key), l = this.ofLesson(key), r = this.room, d = r.lessons[key] || (r.lessons[key] = {}), before = d.n ? { ...d } : null, my = this.page('se lesson', '<div class="sr-host"></div>'); if (!L) { this.unit(s, l.i); return; }
    playLesson(this.root.querySelector('.sr-host'), L, {
      art: this.mon, sfx, hush, from: d.p || 0, fast: this.fast, voice: () => this.voice(), setVoice: (v) => { r.set.voice = v ? 1 : 0; if (v && sfx.isMuted()) sfx.setMuted(false); this.save(); }, speak: (t, lang) => (lang && lang !== 'ko-KR' ? speak(t, lang) : this.g.speakTeach(t)), step: (n) => { d.p = n; storage.saveLocal(this.state); }, warm: (list) => warm(list, false),
    }).then((x) => {
      if (this.tok !== my) return; if (!x.done) { d.p = x.at; this.save(); this.unit(s, l.i); return; }
      const n = P.lessonCandy(before, dayKey()); d.n = (d.n || 0) + 1; d.d = dayKey(); d.p = 0; d.s = Math.max(d.s || 0, !x.total ? 3 : x.right >= x.total ? 3 : x.right >= x.total / 2 ? 2 : 1); e.own(l.i).les = 1;
      this.finish({ k: 'learn', s, i: l.i, u: key, right: x.right, total: x.total, stars: d.s, candy: n, note: L });
    });
  }
  // 연습 한 번: 8문제. k: 오늘의 공부에서 어떤 칸으로 왔는지
  practice(s, i, k = 'practice', made = null) {
    const e = this.keep(s), st = e.own(i), was = { bar: M.bar(st), grow: M.grow(st), m: st.m }, gated = e.examWaiting(i), items = made || e.practice(i, 8).map((x) => (x.act != null ? { ...x, i } : x)), l = e.levels[i];
    this.play({ s, e, items, title: l.label, end: (x) => this.finish({ k, s, i, ...x, was, gate: !gated && e.examWaiting(i), candy: P.solveCandy(x.right, x.total) }) });
  }
  // 약한 유형만 모아서 여섯 문제
  drill(s, i, kind) { this.practice(s, i, 'practice', this.keep(s).drill(i, kind, 6)); }
  // AI 선생님의 맞춤 문제: 만드는 동안 공책을 보며 기다린다. 기다리다 나가도 다 만든 것은 남겨 둔다
  async ai(s, i) {
    const e = this.keep(s), l = e.levels[i], k = l.key, go = () => { const list = this.made[k]; delete this.made[k]; this.practice(s, i, 'practice', list.map((q) => ({ q }))); }; if (this.made[k]) { go(); return; }
    const notes = l.lessons.filter((x) => (this.room.lessons[x] || {}).n), text = `AI 선생님이 *새 문제*를 만들고 있어! ${notes.length ? '기다리는 동안 공책을 다시 볼까?' : '조금만 기다려 줘.'}`, my = this.page('end wait', `${this.top('🤖 AI 선생님', true)}<div class="sr-in sr-end" style="--hue:${hue(s)}">${this.bubble(text)}<div class="sr-spin"><i></i><i></i><i></i></div>${notes.map((x) => noteHtml(lessonOf(x))).join('')}</div>`);
    this.tell(text); this.tap('.sr-back', () => this.unit(s, i)); const r = await (this.making[k] || (this.making[k] = AI.practice(this.state, e, s, i, this.g.kidName()))); delete this.making[k]; if (r.list && r.list.length) this.made[k] = r.list; if (this.tok !== my) return;
    const ok = !!this.made[k], say = ok ? `다 됐어! 너만을 위한 문제 *${r.list.length}개*야.` : '이번에는 잘 안 됐어. 내가 가진 문제로 연습하자!'; sfx[ok ? 'levelup' : 'tap'](); this.page('end', `${this.top('🤖 AI 선생님', true)}<div class="sr-in sr-end" style="--hue:${hue(s)}">${this.bubble(say)}${ok ? '' : `<p class="sr-sorry">${esc(r.error || '')}</p>`}<button class="big sr-main">${ok ? '풀어 보기 ▶' : '✏️ 연습하기 ▶'}</button></div>`);
    this.tell(say); this.tap('.sr-back', () => this.unit(s, i)); this.tap('.sr-main', () => (ok ? go() : this.practice(s, i)));
  }
  // 되짚기: 되짚을 때가 된 단원들에서 다섯 문제. 없으면 지나온 단원에서
  review(s) {
    const e = this.keep(s), due = e.dues(), past = e.levels.filter((l) => e.known(l.i)).map((l) => l.i), list = (due.length ? due : past.slice(-5).reverse()).slice(0, 5); if (!list.length) { this.practice(s, e.state.current, 'review'); return; }
    const items = e.review(list, Math.max(5, list.length)); this.play({ s, e, items, title: '배운 것 되짚기', end: (x) => {
      for (const i of list) { const a = x.list.filter((y) => y.first && y.q.skillIdx === i); if (a.length) M.reviewed(e.own(i), a.filter((y) => y.ok).length, a.length); } const miss = list.filter((i) => x.list.some((y) => y.first && !y.ok && y.q.skillIdx === i)).map((i) => e.levels[i].label); this.finish({ k: 'review', s, i: list[0], ...x, miss, candy: P.solveCandy(x.right, x.total) });
    } });
  }
  // 오답 다시 풀기: 맞히면 목록에서 빠진다
  wrongs() {
    const s = this.state, list = [...(s.review || [])].slice(0, 10); if (!list.length) { const t = '틀린 문제가 하나도 없어! 정말 잘하고 있어.'; this.home(t); return; }
    const plan = this.plan().some((p) => p.k === 'wrong' && !p.ok);      // 다 맞히면 오답이 없어지므로 먼저 본다
    this.play({ s: null, items: list.map((q) => ({ q: { ...q, wrong: 1 } })), title: '오답 다시 풀기', solved: (q) => { s.review = (s.review || []).filter((x) => x.key !== q.key); this.g.mission.hit('review'); this.g.updateReviewBadge(); }, end: (x) => this.finish({ k: 'wrong', s: null, ...x, plan, candy: x.right >= Math.min(3, x.total) ? 1 : 0 }) });
  }

  // ---- 문제 풀기 ------------------------------------------------------------
  // o: { s, e, items | more() 다음 문제를 그때그때, title, test 시험(틀려도 알려 주지 않는다), idk '모르겠어요' 단추, mark(q, 'yes'|'no'|'pass') 직접 적기, solved(q), end(결과) }
  play(o) {
    const g = this.g, my = this.page(`se play${o.test ? ' exam' : ''}`, `<div class="ls-top"><button class="ls-x" aria-label="그만하기">✕</button><div class="ls-bar"><i></i></div><button class="ls-voice" aria-label="문제 읽어 주기"></button></div><div class="ls-body se-body"><div class="se-in"></div><div class="se-why"></div></div>
      <div class="ls-foot">${this.mon ? `<img class="se-mon" src="${this.mon}" alt="">` : ''}${o.test ? (o.idk ? '<button class="se-tip">🤔 모르겠어요</button>' : '') : '<button class="se-tip">💡 힌트</button>'}<button class="big se-next hidden">다음 ▶</button></div>`);
    const el = (x) => this.root.querySelector(x), box = el('.se-in'), why = el('.se-why'), next = el('.se-next'), tip = el('.se-tip'), vo = el('.ls-voice'), items = o.items ? [...o.items] : null, list = [], live = () => this.tok === my; let n = 0, it = null, card = null, q = null, t0 = 0, miss = 0, aided = false, twins = 0, timer = 0;
    const put = (cls, title, html, text) => { why.className = `se-why ${cls}`; why.innerHTML = `<b>${title}</b>${html || ''}`; if (text && this.voice()) setTimeout(() => { if (live()) g.speakTeach(text); }, 200); if (cls) setTimeout(() => { if (live()) why.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 60); };
    const hop = () => { const m = el('.se-mon'); if (m) { m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop'); } }, voice = () => { vo.textContent = this.voice() ? '🔊' : '🔇'; };
    // k번째로 낼 문제를 어떻게 읽고 물을지
    const plan = (q, k) => { const l = o.e && q.skillIdx != null ? o.e.levels[q.skillIdx] : null, sp = g.questionSpeak(q), st = l && o.e.st(l.i), early = !!l && EARLY.has(l.grade), pad = !o.test && !q.twin && !!st && st.m >= 40 && k % 2 === 0 && canPad(q), words = early && !pad && ALOUD.has(o.s) && (q.choices || []).some((c) => /[가-힣]{2}/.test(c) && !/\d/.test(c)) ? ` 보기는‖${q.choices.map((c) => speakable(c)).join('‖')}` : ''; return { pad, say: sp && { ...sp, text: sp.text + words, auto: this.voice() && (sp.auto || early) } }; };
    // 이 문제를 푸는 동안 다음 문제와 힌트를 읽을 소리를 준비해 둔다
    const ahead = () => { const my2 = n, x = items && items[0] && items[0].q, a = x && plan(x, n + 1).say, h = !o.test && this.voice() && hintQuestion(q, 1); setTimeout(() => { if (live() && n === my2) warm([a && a.auto && [a.text, a.lang], h && h.speak && speakable(h.speak)].filter(Boolean)); }, 900); };
    const go = (label = '다음 ▶', wait = 0) => { next.textContent = label; next.classList.remove('hidden'); if (tip) tip.classList.add('hidden'); clearTimeout(timer); if (wait) timer = setTimeout(() => { if (live()) step(); }, this.fast ? 0 : wait); };
    const step = () => {
      clearTimeout(timer); hush(); if (card) card.off(); it = items ? items.shift() : o.more(); if (!it) { const f = list.filter((x) => x.first); this.busy = false; o.end({ right: f.filter((x) => x.ok).length, total: f.length, list }); return; }
      n++; miss = 0; aided = false; put('', ''); next.classList.add('hidden'); if (tip) tip.classList.remove('hidden'); el('.ls-bar i').style.width = `${items ? ((n - 0.4) / (n + items.length)) * 100 : Math.min(94, 100 * (1 - Math.exp(-n / 6)))}%`; el('.se-body').scrollTop = 0; t0 = performance.now();
      if (it.act != null) {
        const l = o.e.levels[it.i]; let a = null; for (let k = 0; k < 20 && !a; k++) a = l.acts[it.act](kit(Math.random, g.kidName())); q = { skillId: l.id, skillIdx: l.i, lv: 2, kl: a.kl || '손으로 해 보기', form: 'act', text: a.say }; if (tip) tip.classList.add('hidden');
        card = actCard(box, a, { sfx, art: this.mon, fast: this.fast, speak: (t) => (/[가-힣]/.test(t) ? g.speakTeach(speakable(t)) : speak(t, 'en-US')), tell: (t, cls) => put(cls || 'tip', talk(t)), done: (first) => { this.mark(o, q, first, performance.now() - t0, { act: 1 }); list.push({ q, ok: first, first: true }); hop(); put('good', PRAISE[n % PRAISE.length], a.ok ? `<p>${talk(a.ok)}</p>` : '', a.ok && speakable(a.ok)); go('다음 ▶', a.ok ? READ * 2 : AUTO); } }); if (this.voice()) setTimeout(() => { if (live() && it.act != null) g.speakTeach(speakable(a.say)); }, 350); return;
      }
      q = it.q; const l = o.e && q.skillIdx != null ? o.e.levels[q.skillIdx] : null, how = plan(q, n); card = askCard(box, q, { pad: how.pad, test: o.test, sfx, art: this.mon, fast: this.fast, tag: q.twin ? '👯 쌍둥이 문제 · 이번엔 맞혀 보자!' : q.ai ? '🤖 AI 선생님이 만든 문제 <button class="se-odd">🚩 이상해요</button>' : '', say: how.say, speak: (t, lang) => (lang && lang !== 'ko-KR' ? speak(t, lang) : g.speakTeach(t)), pick: answer }); ahead();
      if (q.ai) { const was = JSON.stringify(o.e.own(l.i)), odd = q; this.tap('.se-odd', () => { o.e.state.skills[l.id] = JSON.parse(was); const k = list.findIndex((x) => x.q === odd); if (k >= 0) list.splice(k, 1); this.state.review = (this.state.review || []).filter((x) => x.text !== odd.text); this.save(); step(); }); }      // AI가 만든 문제가 이상하면 없던 일로 하고 넘어간다
    };
    const answer = (ok, value) => {
      const ms = performance.now() - t0, first = !miss; clearTimeout(timer); if (first) list.push({ q, ok, first: true, value }); if (o.mark) o.mark(q, ok ? 'yes' : 'no'); else this.mark(o, q, ok, ms, { again: !first, aided, w: value });
      if (o.test) { if (tip) tip.classList.add('hidden'); timer = setTimeout(() => { if (live()) step(); }, this.fast ? 0 : 420); return; }
      if (ok) { sfx.correct(); hop(); if (o.solved) o.solved(q);
        if (miss) { const x = explainQuestion(q); put('good', '맞았어! 이제 알겠지?', x ? `<div class="se-ex">${/정답을 같이/.test(x.title) ? '' : `<b>${x.title}</b>`}${x.html}</div>` : '', x && `맞았어! ${x.speak}`); go('다음 ▶', x ? 0 : AUTO); return; }      // 헷갈렸던 문제는 맞힌 바로 그때 까닭까지 보고 넘어간다
        const why = q.x && q.lv > 1 && q.x.length < 60; put('good', PRAISE[n % PRAISE.length], why ? `<p>${talk(q.x)}</p>` : ''); go('다음 ▶', why ? READ : AUTO); return; }
      sfx.wrong(); miss++; if (first && o.e && items && twins < 2 && !q.twin) { const t = o.e.twin(q); if (t) { twins++; items.push({ q: t }); } }
      const few = !q.choices || q.choices.length <= 2; if (miss < 2 && !few) { const h = hintQuestion(q, 1, value); if (h) put('tip', bulb(h.title), h.html, h.speak); else put('tip', '💡 천천히 다시 생각해 보자!'); card.retry(); if (tip) tip.classList.add('hidden'); const y = this.voice() && explainQuestion(q); if (y && y.speak) setTimeout(() => { if (live() && miss) warm([speakable(y.speak)]); }, 900); return; }
      const x = explainQuestion(q); card.show(); put('tell', x ? x.title : '정답을 같이 볼까?', x ? x.html : `<p>정답은 <b>${esc(q.answer)}</b></p>`, x && x.speak); go('알겠어! ▶'); if (AI.ready() && !q.clock) again(q, value, x ? x.speak : '', o.e && o.e.levels[q.skillIdx] ? o.e.levels[q.skillIdx].label : '');
    };
    // 풀이를 읽고도 모르겠으면 AI 선생님이 더 쉽게, 그다음에는 다른 방법으로 설명한다
    const again = (q, picked, given, unit, way = 'easy') => {
      const b = document.createElement('button'); b.className = 'se-more'; b.textContent = way === 'easy' ? '🤖 더 쉽게 설명해 줘' : '🤖 다른 방법으로 설명해 줘'; why.append(b); b.onclick = async () => {
        sfx.tap(); b.disabled = true; b.textContent = '🤖 생각하는 중…'; const n0 = n, r = await AI.explain(q, { s: o.s, unit, picked, given, way, name: this.g.kidName() }); if (!live() || n !== n0) return; const p = document.createElement('p'); p.className = `se-ai${r.text ? '' : ' no'}`; p.textContent = r.text || r.error; b.replaceWith(p); p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); if (r.text && this.voice()) g.speakTeach(speakable(r.text)); if (r.text && way === 'easy') again(q, picked, r.text, unit, 'other');
      };
    };
    voice(); this.tap('.ls-x', () => { if (list.length && !confirm('여기서 그만할까요? 지금까지 푼 것은 저장돼요.')) return; clearTimeout(timer); if (card) card.off(); this.save(); if (o.quit) o.quit(); else if (o.s && o.items) this.unit(o.s, items0); else if (o.s) this.map(o.s); else this.home(); });
    const items0 = o.items && o.items[0] ? (o.items.find((x) => x.q && x.q.skillIdx != null) || { q: { skillIdx: 0 } }).q.skillIdx : 0;
    this.tap('.se-next', () => step()); vo.onclick = () => { const v = !this.voice(); this.room.set.voice = v ? 1 : 0; if (v && sfx.isMuted()) sfx.setMuted(false); voice(); hush(); if (v && q) g.speakTeach(speakable(q.text)); };
    if (tip) tip.onclick = () => { if (!q || it.act != null) return; sfx.tap(); if (o.test) { tip.classList.add('hidden'); card.off(); list.push({ q, ok: false, first: true, pass: true }); if (o.mark) o.mark(q, 'pass'); step(); return; } const h = hintQuestion(q, 1); aided = true; tip.classList.add('hidden'); put('tip', h ? bulb(h.title) : '💡 천천히 다시 읽어 보자!', h ? h.html : '', h && h.speak); };
    step(); this.root._t = { card: () => card, item: () => it, q: () => q, next, step, list };      // 시험용
  }
  // 결과 하나를 능숙도와 기록에 적는다. 힌트를 보고 맞힌 것은 한 칸 쉬운 문제로 친다
  mark(o, q, ok, ms, { again = false, aided = false, act = 0, w = null } = {}) {
    const s = o.s || q.subject || this.state.currentSubject || 'math', e = o.e || this.engine(s); if (o.e || this.state.subjects[s]) e.record(q.skillId, ok, ms, again ? { ...q, again: true } : aided ? { ...q, lv: Math.max(1, (q.lv || 1) - 1) } : q); this.g.tally(q, ok, ms, { subject: s, study: 1, keep: !act && !again && !o.test && !q.wrong, w }); this.save();
  }

  // ---- 끝낸 뒤 ---------------------------------------------------------------
  // x: { k, s, i, u, right, total, was, gate, candy 경험사탕, stars, miss, note }. 사탕을 받을 만한 공부면 배틀도 한 번 열린다(오답 다시 풀기는 오늘의 공부에 있을 때만: plan)
  finish(x) {
    const g = this.g, r = this.room, s = this.state, real = x.candy && (x.k !== 'wrong' || x.plan), quiz = this.on && real && r.quiz < P.QUIZ.max ? 1 : 0, all = this.earn(x.candy || 0, real, () => P.tick(s, x.k, x.s, x.u, x.i != null && x.s ? COURSE[x.s][x.i].id : null)), e = x.s ? this.engine(x.s) : null, ratio = x.total ? x.right / x.total : 1; r.quiz += quiz; this.save(); sfx.levelup();
    const l = e && x.i != null ? e.levels[x.i] : null, st = l && e.st(x.i), stars = x.stars || (ratio >= 0.85 ? 3 : ratio >= 0.6 ? 2 : 1), plan = this.plan(), left = plan.filter((p) => !p.ok), n = left[0] && all ? this.taskOf(left[0]) : null, weak = st && x.k === 'practice' ? M.weak(st, 2).slice(0, 2) : [], have = countOf(s, 'expcandy');
    const head = x.k === 'learn' ? '다 배웠어!' : x.k === 'review' ? '되짚기 끝!' : x.k === 'wrong' ? '오답 정리 끝!' : ratio >= 0.85 ? '와, 정말 잘했어!' : ratio >= 0.6 ? '잘했어!' : '끝까지 해냈어!';
    const text = x.gate ? `나무가 다 자랐어! 이제 *${l.label}*의 *우두머리*에게 도전할 수 있어!` : all === 'all' ? '오늘의 공부를 *모두* 끝냈어! 도장을 찍어 줄게. 정말 자랑스러워!' : x.k === 'learn' ? '이제 배운 것을 연습해 보면 진짜 내 것이 돼!' : x.k === 'wrong' ? (x.right === x.total ? '틀렸던 문제를 모두 맞혔어! 이제 확실히 알겠지?' : '남은 문제는 다음에 또 풀어 보자!') : ratio < 0.5 ? '조금 어려웠지? *배우기*를 한 번 더 보고 오면 훨씬 쉬워질 거야.' : weak.length ? `*${weak[0][0]}*${C.josa(weak[0][0], '을', '를').slice(weak[0][0].length)} 조금만 더 연습하면 완벽해!` : (x.miss || []).length ? `*${x.miss[0]}*${C.josa(x.miss[0], '은', '는').slice(x.miss[0].length)} 내일 한 번 더 보자. 나머지는 잘 기억하고 있어!` : '차근차근 잘하고 있어. 이대로 계속 가 보자!', alt = x.gate || all === 'all' || ratio < 0.5 ? '' : weak.length ? '조금만 더 연습하면 완벽해!' : (x.miss || []).length ? '틀린 것은 내일 한 번 더 보자. 나머지는 잘 기억하고 있어!' : '';
    const main = all === 'all' ? ['🎁 선물 상자 열기 ▶', () => this.box()] : x.gate ? ['🔥 우두머리에게 도전!', () => this.gate(x.s, x.i)] : n ? [`다음: ${n.title} ▶`, () => this.go(left[0])] : x.k === 'learn' ? ['✏️ 연습하기 ▶', () => this.practice(x.s, x.i)] : ratio < 0.5 && l && l.lessons.length ? ['📖 다시 배우기 ▶', () => this.learn(x.s, l.lessons[0])] : !left.length && P.fights(s).left ? ['⚔️ 포켓몬 만나러 가기', () => this.fight()] : left.length ? ['오늘의 공부 이어 하기 ▶', () => this.home()] : l ? ['✏️ 한 번 더 연습 ▶', () => this.practice(x.s, x.i)] : ['좋아! ▶', () => this.home()];
    this.page('end', `<div class="sr-in sr-end" style="--hue:${hue(x.s)}"><div class="sr-stars">${[1, 2, 3].map((k) => `<i class="${k <= stars ? 'on' : ''}" style="--d:${k * 0.18}s">⭐</i>`).join('')}</div><h1>${head}</h1>${x.total ? `<p class="sr-score">${x.k === 'learn' ? '확인 문제' : '문제'} ${x.total}개 중 <b>${x.right}개</b>를 한 번에 맞혔어요</p>` : ''}
      ${st && x.was ? `<button class="sr-grow">${ring(M.bar(st), `<i>${M.GROW[M.grow(st)][0]}</i>`, 'mid')}<div><b>${esc(l.label)}</b><small>${M.grow(st) > x.was.grow ? `${M.GROW[x.was.grow][0]} → ${M.GROW[M.grow(st)][0]} ` : ''}${M.GROW[M.grow(st)][1]}</small></div><u>›</u></button>` : ''}
      <div class="sr-got">${this.gains()}${quiz ? '<span>🎓<b>+1</b><small>포켓몬 퀴즈</small></span>' : ''}${all === 'all' ? `<span class="stamp"><img src="${itemArt('poke')}" alt=""><small>오늘의 도장</small></span>` : ''}</div>
      ${this.bubble(text)}<button class="big sr-main">${main[0]}</button><div class="sr-two">${have ? `<button class="sr-feed">${CANDY} 사탕 주기 <b>${have}</b></button>` : l && !x.gate ? '<button class="sr-unit">📖 이 단원 보기</button>' : ''}<button class="sr-home">🏠 공부방으로</button></div></div>`);
    this.tell(text, true, alt); this.tap('.sr-main', main[1]); this.tap('.sr-unit', () => this.unit(x.s, x.i)); this.tap('.sr-grow', () => this.unit(x.s, x.i)); this.tap('.sr-feed', () => this.feed()); this.tap('.sr-home', () => this.home()); g._award({ ...(all === 'all' ? { planDone: true } : {}) });
  }
  // 공부의 보상을 준다: 경험사탕 n개, real이면 배틀 한 번. tick: 오늘의 공부에 표시하는 일(plan.js) → 그 결과를 돌려준다
  earn(n, real, tick) {
    const s = this.state, was = P.fights(s).left; if (real) P.unlock(s); if (n) addItem(s, 'expcandy', n); const all = tick(); this.got = { n, more: P.fights(s).left - was, all }; if (all === 'all') this.treat(); this.g.bag.badge(); return all;
  }
  // 방금 받은 것: 결과 화면의 칸
  gains() { const { n, more, all } = this.got; return `${n ? `<span>${CANDY}<b>+${n}</b><small>경험사탕</small></span>` : ''}${more > 0 ? `<span>⚔️<b>${Number.isFinite(more) ? `+${more}` : '∞'}</b><small>${all === 'all' ? '배틀 모두 열림' : '배틀'}</small></span>` : ''}`; }

  // ---- 시험 ----------------------------------------------------------------
  // 건너뛰기: 이미 아는 단원이면 시험으로 통과한다
  skip(s, i) {
    const e = this.keep(s), l = e.levels[i], nm = l.label; this.play({ s, e, items: e.test(i, SKIP.n).map((q) => ({ q })), title: nm, test: true, idk: true, quit: () => this.unit(s, i), end: (x) => {
      const ok = x.right >= SKIP.need, bad = x.list.filter((y) => !y.ok), at = e.state.current; if (ok) { if (i === e.state.current) e.passExam(i); else M.pass(e.own(i)); this.save(); sfx.fanfare(); this.g._award({ examPassed: true, perfectExam: x.right === x.total }); } else sfx.levelup();
      const up = ok && e.state.current !== at ? this.risen(e) : ['', ''], text = ok ? `우와! *${nm}*${C.josa(nm, '은', '는').slice(nm.length)} 벌써 다 알고 있었구나!${up[1] || ' 다음 단원으로 가자!'}` : `${x.right}개를 맞혔어! 틀린 것만 다시 배우면 금방 통과할 거야.`, alt = ok ? `우와! 벌써 다 알고 있었구나!${up[1] || ' 다음 단원으로 가자!'}` : '';
      this.page('end', `<div class="sr-in sr-end" style="--hue:${hue(s)}"><h1>${ok ? '⏩ 통과!' : '조금만 더!'}</h1><p class="sr-score">${x.total}문제 중 <b>${x.right}개</b>를 맞혔어요</p>${up[0]}${this.bubble(text)}<button class="big sr-main">${ok ? '다음 단원으로 ▶' : '📖 배우러 가기 ▶'}</button><div class="sr-two"><button class="sr-home">🏠 공부방으로</button></div>${bad.length ? `<h2 class="sr-h">다시 볼 문제</h2>${bad.map((y) => { const h = explainQuestion(y.q); return `<details class="sr-card sr-bad"><summary>${qText(y.q).replace(/\n+/g, '<br>')}</summary><div class="se-why tell"><b>${h ? h.title : '정답'}</b>${h ? h.html : `<p>${esc(y.q.answer)}</p>`}</div></details>`; }).join('')}` : ''}</div>`);
      this.tell(text, true, alt); this.tap('.sr-main', () => (ok ? this.unit(s, e.state.current) : l.lessons.length ? this.learn(s, l.lessons[0]) : this.practice(s, i))); this.tap('.sr-home', () => this.home());
    } });
  }
  // 진단: 몇 문제로 어디부터 하면 좋을지 찾는다. 결과가 지금보다 뒤면 거기로 갈지 아이(어른)가 고른다
  place(s) {
    const e = this.keep(s), t = new P.Placement(e), text = '몇 문제만 풀어 보면 어디부터 배우면 좋을지 알 수 있어! 모르는 문제는 *모르겠어요*를 누르면 돼. 틀려도 괜찮아.';
    this.page('end', `${this.top(`🔍 ${short(s)} 실력 알아보기`, true)}<div class="sr-in sr-end">${this.bubble(text)}<button class="big sr-main">시작하기 ▶</button></div>`); this.tell(text); this.tap('.sr-back', () => this.map(s));
    this.tap('.sr-main', () => this.play({ s, e, test: true, idk: true, quit: () => this.map(s), more: () => { const q = t.next(); return q ? { q } : null; }, mark: (q, how) => t.answer(how), end: (x) => {
      const to = t.result, cur = e.state.current, l = e.levels[Math.max(to, cur)], up = to > cur; this.room.place[s] = { d: dayKey(), to }; this.save(); sfx.fanfare();
      const say = up ? `알아냈어! *${l.label}*${C.josa(l.label, '을', '를').slice(l.label.length)} 배워 보자! 앞의 단원은 이미 잘 알고 있네!` : cur === 0 || to >= cur - 1 ? `알아냈어! *${e.here.label}*${C.josa(e.here.label, '을', '를').slice(e.here.label.length)} 배워 보자!` : `*${e.here.label}*${C.josa(e.here.label, '을', '를').slice(e.here.label.length)} 배워 보자! 앞에서 배운 것도 같이 되짚으면 더 쉬워져.`;
      this.page('end', `<div class="sr-in sr-end" style="--hue:${hue(s)}"><h1>🔍 알아냈어!</h1><p class="sr-score">${x.total}문제 중 <b>${x.right}개</b>를 맞혔어요</p><div class="sr-here"><small>${l.grade}</small><b>${esc(l.label)}</b></div>${this.bubble(say)}<button class="big sr-main">${up ? '여기서 시작하기 ▶' : '공부하러 가기 ▶'}</button><div class="sr-two">${up ? '<button class="sr-stay">지금 하던 곳에서 계속</button>' : ''}<button class="sr-home">🏠 공부방으로</button></div></div>`);
      this.tell(say); this.tap('.sr-main', () => { if (up) { e.jump(to); P.replan(this.state, (x) => this.engine(x), s); this.g.keep.drop(s); this.save(); this.g.refreshTop(); } this.unit(s, e.state.current); }); this.tap('.sr-stay', () => this.unit(s, e.state.current)); this.tap('.sr-home', () => this.home());
    } }));
  }
  // 새 학년에 처음 들어서면 축하한다 → [화면에 넣을 칸, 덧붙일 말]
  risen(e) { const gr = e.levels ? newGrade(e.levels, e.state.current) : ''; if (!gr) return ['', '']; const w = gr.endsWith('급') ? `${gr} 한자` : gr === '도전' ? '도전 단계' : `${gr === '중1' ? '중학교 1학년' : gr} 공부`; return [`<div class="sr-here up"><small>🎓 새로운 시작!</small><b>${w}</b></div>`, ` 드디어 *${w}*를 시작해!`]; }
  // 우두머리를 이겼다 / 졌다(alpha.js가 배틀을 마치고 부른다)
  passed({ s, i, def, to, perfect }) {
    const e = this.engine(s), l = e.levels ? e.levels[i] : null, nm = l ? l.label : to.from, next = l && e.state.current !== i ? e.here : null, up = next ? this.risen(e) : ['', ''], all = this.earn(WON, true, () => P.tick(this.state, 'gate', s)), text = (next ? `*${def.name}*${C.josa(def.name, '이', '가').slice(def.name.length)} 우리 친구가 됐어! 다음은 이거야! *${next.label}*${C.josa(next.label, '을', '를').slice(next.label.length)} 배워 보자!` : `*${def.name}*${C.josa(def.name, '이', '가').slice(def.name.length)} 우리 친구가 됐어! 네 실력을 인정한 거야!`) + up[1];
    this.save(); this.lift(); sfx.fanfare(); const gift = all === 'all';
    this.page(`end won${up[0] ? ' rise' : ''}`, `<div class="sr-in sr-end" style="--hue:${hue(s)}"><h1>⭐ ${esc(nm)} 통과!</h1><img class="sr-new" src="${artUrl(artOf(def))}" alt=""><p class="sr-score">${perfect ? '한 문제도 틀리지 않았어요! ' : ''}<b>${esc(def.name)}</b>${C.josa(def.name, '이', '가').slice(def.name.length)} 함께해요</p>${up[0]}<div class="sr-got">${this.gains()}</div>${this.bubble(text)}<button class="big sr-main">${gift ? '🎁 선물 상자 열기 ▶' : next ? '다음 단원 보기 ▶' : '공부방으로 ▶'}</button><div class="sr-two"><button class="sr-home">🏠 공부방으로</button></div></div>`);
    this.tell(text); this.tap('.sr-main', () => (gift ? this.box() : next ? this.unit(s, e.state.current) : this.home())); this.tap('.sr-home', () => this.home());
  }
  failed({ s, i, def, kind }) {
    const g = this.g, e = this.engine(s), l = e.levels ? e.levels[i] : null, me = g.activeOwned(), steps = g.alpha.steps(g.alpha.level(s, i)), n = countOf(this.state, 'expcandy'), text = `아깝다! ${kind ? `*${kind}*${C.josa(kind, '을', '를').slice(kind.length)} 조금 더 연습하면 이길 수 있어!` : '조금만 더 연습하면 꼭 이길 수 있어!'}${me && steps.some((x) => me.lv < x) ? ' 포켓몬을 키우면 *기회*도 늘어나!' : ''}`, alt = `아깝다! 조금만 더 연습하면 꼭 이길 수 있어!${me && steps.some((x) => me.lv < x) ? ' 포켓몬을 키우면 *기회*도 늘어나!' : ''}`; this.lift();
    this.page('end', `<div class="sr-in sr-end" style="--hue:${hue(s)}"><h1>💪 다음엔 이길 거야!</h1><img class="sr-new dark" src="${artUrl(artOf(def))}" alt="">${this.bubble(text)}<button class="big sr-main">${l ? '✏️ 연습하러 가기 ▶' : '공부방으로 ▶'}</button><div class="sr-two">${l && l.lessons.length ? '<button class="sr-re">📖 다시 배우기</button>' : ''}${n ? `<button class="sr-feed">${CANDY} 사탕 주기 <b>${n}</b></button>` : ''}<button class="sr-home">🏠 공부방으로</button></div></div>`);
    this.tell(text, true, alt); this.tap('.sr-feed', () => this.feed(me && me.uid)); this.tap('.sr-main', () => (l ? this.practice(s, i) : this.home())); this.tap('.sr-re', () => this.learn(s, l.lessons[0])); this.tap('.sr-home', () => this.home());
  }
  lift() { if (this.isOpen) return; this.t0 = performance.now(); this.root.classList.remove('hidden'); this.g.scene.rest = true; hush(); sfx.mood('quiz'); }

  // ---- 배틀 사이 --------------------------------------------------------------
  // 배틀이 하나 끝났다: 한 번 더 싸울지 공부할지 고른다. 할 수 있는 배틀이 없으면 공부방으로
  between(fight) {
    const g = this.g, box = $('next-modal'), s = this.state, grad = g.graduating(), { left: can } = P.fights(s); if (!can && !grad) { this.open(this.rest()); return; } const lesson = !this.on && s.currentSubject !== 'random' ? P.newLesson(s, g.engine.here) : null; if (!this.on && (!lesson || this.offered === lesson)) { fight(); return; } this.offered = lesson;
    const plan = this.plan(), left = plan.filter((p) => !p.ok).length; $('next-body').innerHTML = `<button class="nx fight"><i>${grad ? '👑' : '⚔️'}</i><span><b>${grad ? '졸업 시험에 도전!' : '한 번 더 싸우기'}</b><small>${grad ? '전설의 포켓몬이 기다려요' : Number.isFinite(can) ? `지금 ${can}번 더 할 수 있어요` : '다음 포켓몬을 만나요'}</small></span></button><button class="nx study"><i>📚</i><span><b>공부방으로</b><small>${lesson ? `새로 배울 것이 있어요: ${esc(lessonOf(lesson).title)}` : left ? `오늘의 공부가 ${left}개 남았어요` : this.resting(plan) ? '오늘은 쉬는 날이에요' : '오늘의 공부를 다 했어요!'}</small></span></button>`;
    const end = (fn) => () => { sfx.tap(); box.classList.add('hidden'); fn(); }; box.querySelector('.fight').onclick = end(fight); box.querySelector('.study').onclick = end(() => this.open()); box.classList.remove('hidden');
  }
}
