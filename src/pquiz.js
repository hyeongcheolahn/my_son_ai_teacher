// 포켓몬 퀴즈 창(🎓). 문제는 pokequiz.js가 만들고, 여기는 보여 주고 답을 받는 일만 한다.
//  - one(cb): 배틀 사이에 가끔 나오는 한 문제 / round(done): 공부방에서 푸는 다섯 문제(저마다 다른 무리)
//  - 틀리면 힌트를 보고 다시, 또 틀리면 답과 까닭을 보여 준다. 저절로 닫히지 않아서 풀이를 천천히 읽을 수 있다.
//  - 기록: state.pq = { m 실력(0~100), n { 종류: 나온 횟수 }, r { 종류: 한 번에 맞힌 횟수 }, last 최근에 나온 무리, seen 최근에 나온 포켓몬 }
import { badgeOf, F, GROUPS, makeQuiz, seenIn } from './pokequiz.js';
import { typeColor, typeLabel } from './creatures.js';
import { artUrl, DEX, spareUrl } from './data/dex.js';
import { itemArt, itemImg } from './data/itemart.js';
import { FIND } from './data/items.js';
import { talk } from './lesson.js';
import { speakable } from './teach.js';
import { textW } from './viz.js';
import { sfx, stopUrl } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id), any = (l) => l[Math.floor(Math.random() * l.length)], sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const mix = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hush = () => { try { window.speechSynthesis.cancel(); } catch { /* 소리가 없는 기기 */ } stopUrl(); };
const CHANCE = 0.2, ROUND = 5, XP = [0, 1, 3], STEP = [-4, -1, 5], SEEN = 60, HUE = ['#257de0', '#f47230', '#00a884', '#a24ce2'];      // XP·STEP: [못 맞힘, 다시 해서 맞힘, 한 번에 맞힘]
const WHITE = ['fighting', 'poison', 'dragon', 'dark'];      // 짙은 색이라 흰 글씨가 잘 보이는 타입
const YAY = ['딩동댕! 정답이에요!', '맞았어요! 대단해요!', '정답! 포켓몬 박사님이네요!', '와, 바로 알아봤네요!'];
const level = (m) => (m < 34 ? 1 : m < 67 ? 2 : 3), within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

// ---- 그림 ----
// 크게 보거나 나누어 보는 그림은 자리를 재어 둔 공식 일러스트로, 나머지는 고른 그림 종류로
const paint = (n) => { const u = artUrl(n); return u.includes('/other/home/') ? spareUrl(u) : u; }, art = (c) => (c.m === 'ball' ? itemArt('poke') : c.m === 'shiny' ? artUrl(`${c.d}*`) : ['zoom', 'cover', 'left', 'right'].includes(c.m) ? paint(c.d) : artUrl(c.d));
const pics = (q) => { const s = q.stage || {}; return [...new Set([...q.cells, ...(s.row || s.grid || []), ...((q.pre && q.pre.cells) || []), s, ...(q.ui === 'swap' ? [{ d: q.d, m: 'cover' }] : [])].filter((c) => c.d && c.m !== 'ball').map(art))]; };
// 그림들을 미리 받는다 → { all: 다 끝나면, rate(): 지금까지 받은 비율 }. 색이 다른 그림을 못 받았을 때 보통 그림으로 바꾸면 답이 사라지므로 그것만은 실패로 친다
function load(list) {
  let n = 0; const one = (u) => new Promise((end) => { const i = new Image(), go = (ok) => { if (ok) n++; end(ok); }; i.onload = () => go(true); i.onerror = () => { const s = spareUrl(i.src); if (s && u.includes('/shiny/') === s.includes('/shiny/')) i.src = s; else go(false); }; i.src = u; });
  return { all: Promise.all(list.map(one)), rate: () => (list.length ? n / list.length : 1) };
}
const chips = (n) => F.get(n).types.map((t) => `<span class="lg-type" style="background:${typeColor(t)}">${typeLabel(t)}</span>`).join('');
const pic = (c) => { const i = `<img src="${art(c)}" alt="" draggable="false"${['dark', 'flip', 'ball'].includes(c.m) ? ` class="${c.m}"` : ''}>`; return `<span class="pq-p">${c.m === 'left' || c.m === 'right' ? `<span class="pq-hf ${c.m}">${i}</span>` : i}</span>`; };
const name = (c, i) => (c.nm === 0 ? `${i + 1}번` : `${i + 1}. ${F.get(c.d).name}`);
const cell = (c, i, tag = 'button') => (c.d ? `<${tag} class="pq-c" data-i="${i}" data-d="${c.d}">${pic(c)}${c.chip ? `<span class="pq-bd">${chips(c.d)}</span>` : ''}<small>${name(c, i)}</small></${tag}>` : c.ty ? `<button class="pq-c ty${WHITE.includes(c.ty) ? ' wh' : ''}" data-i="${i}" style="background:${typeColor(c.ty)}"><b>${typeLabel(c.ty)}</b></button>` : `<button class="pq-c tx" data-i="${i}"${c.say ? ` aria-label="${c.say}"` : ''}><b>${talk(c.t)}</b></button>`);
const grid = (cells, cols, cls = '', tag) => `<div class="pq-cells ${cls}" style="--cols:${cols}">${cells.map((c, i) => cell(c, i, tag)).join('')}</div>`;
// 확대해서 보기: at을 가운데로 그림의 f만큼만 보이게
const lens = (at, f) => { const [x, y] = at.map((v) => Math.min(1 - f, Math.max(0, v - f / 2)) * 100); return `scale(${(1 / f).toFixed(3)}) translate(${-x.toFixed(2)}%, ${-y.toFixed(2)}%)`; };

export class PokeQuiz {
  constructor(game) { this.g = game; this.root = $('pquiz-modal'); this.box = $('pq'); this.tok = 0; this.due = null; this.next = null; this.timer = 0; this.calm = 350; this.since = 0; if (this.box) window.addEventListener('resize', () => { if (this.isOpen) this.fit(); }); }
  get isOpen() { return !!this.root && !this.root.classList.contains('hidden'); }
  get rec() { const s = this.g.state, p = s.pq && typeof s.pq === 'object' ? s.pq : (s.pq = {}); if (!Number.isFinite(p.m)) p.m = 20; for (const k of ['n', 'r']) if (!p[k] || typeof p[k] !== 'object') p[k] = {}; for (const k of ['last', 'seen']) if (!Array.isArray(p[k])) p[k] = []; return p; }
  get right() { return sum(this.rec.r); }

  // ---- 문제 준비 -------------------------------------------------------------
  // 한글을 이제 막 배우는 아이에게는 이름을 읽어야 하는 문제를 내지 않는다
  get reads() { const k = (this.g.state.subjects || {}).korean; return !k || (k.current || 0) >= 2; }
  // 문제 하나를 만들고 그림을 받기 시작한다. 맨 처음은 '혼자만 타입이 다른 포켓몬'
  make(o = {}) {
    const s = this.g.state, p = this.rec, known = Object.keys({ ...s.dexSeen, ...s.dexCaught }).map((k) => DEX[k]), q = makeQuiz({ lv: level(p.m), known, recent: new Set(p.seen), read: this.reads, n: p.n, not: p.last, ...(sum(p.n) ? {} : { kind: 'type9' }), ...o }); return { q, got: load(pics(q)) };
  }
  // 풀 수 있는 문제: 그림이 꼭 필요한데 다 받지 못했으면 이름만 보고도 풀 수 있는 문제로 바꾼다. 그림을 거의 못 받으면 null
  async take(o = {}) {
    let x = this.next || this.make(o); this.next = null;
    for (let k = 0; k < 2; k++) { await within(x.got.all, k ? 5000 : 8000); const r = x.got.rate(); if (r === 1 || (!x.q.need && r >= 0.7)) return x.q; if (!k) x = this.make({ ...o, kind: undefined, need: false }); } return null;
  }
  // 새 야생을 만나면 이번 배틀 뒤에 퀴즈가 나올지 정해 두고, 나올 거면 싸우는 동안 그림을 미리 받는다
  warm() { this.due = Math.random() < CHANCE; this.next = null; if (this.due) setTimeout(() => { if (this.due && !this.next && !this.isOpen) this.next = this.make(); }, 5000); }
  maybe(cb) { const yes = this.due == null ? Math.random() < CHANCE : this.due; this.due = null; if (yes) this.one(cb); else cb(); }

  // ---- 창 ------------------------------------------------------------------
  open() { hush(); this.root.classList.remove('hidden'); }
  close() { hush(); clearTimeout(this.timer); this.tok++; this.next = null; this.root.classList.add('hidden'); this.box.replaceChildren(); this.q = null; }
  // 화면이 바뀐 바로 다음의 누름은 앞 화면의 단추를 두 번 누른 것이라 받지 않는다('다음 문제' 자리에 '힌트'가 나타난다)
  on(x, fn) { x.onclick = () => { if (performance.now() - this.since >= this.calm) fn(x); }; }
  tap(sel, fn) { this.box.querySelectorAll(sel).forEach((x) => this.on(x, fn)); }
  // 창의 뼈대: 위(제목·물음) / 가운데(그림판) / 아래(힌트와 풀이·단추). 가로로 돌리면 그림판이 오른쪽으로 간다
  page(o, { cls = '', head = '', mid = '', foot = '' }) {
    clearTimeout(this.timer); const r = o.res; this.box.className = `pq ${cls}`; this.box.innerHTML = `<div class="pq-a"><header class="pq-top"><button class="pq-x" aria-label="그만하기">✕</button><h2>${o.title}</h2><button class="pq-say${head ? '' : ' off'}" aria-label="다시 듣기">🔊</button></header>${r ? `<div class="pq-dots">${Array.from({ length: ROUND }, (_, i) => `<i class="${i < r.length ? `r${r[i]}` : i === r.length ? 'now' : ''}"></i>`).join('')}</div>` : ''}${head}</div><div class="pq-b">${mid}</div><div class="pq-d">${foot}</div>`;
    this.since = performance.now(); this.box.scrollTop = 0; this.box.dataset.cap = ''; this.tap('.pq-x', () => { sfx.tap(); o.quit(); }); return ++this.tok;
  }
  // 그림을 기다리는 동안(이미 받아 두었으면 보이지 않는다)
  wait(o) { return this.page(o, { cls: 'wait', mid: `<img class="pq-ball" src="${itemArt('poke')}" alt=""><p class="pq-q">포켓몬을 부르고 있어요…</p>` }); }
  // 화면에 딱 맞는 가장 큰 그림 크기를 찾는다: 물음부터 단추까지 넘기지 않고 한눈에 보이게. 작은 화면에서 그림이 너무 작아지면 글과 여백을 줄인다(tight)
  fit() {
    const b = this.box, cap = +b.dataset.cap || 0; if (!cap) return; const ok = (s) => { b.style.setProperty('--s', `${s}px`); return b.scrollHeight <= b.clientHeight + 1 && [b, ...b.children].every((x) => x.scrollWidth <= x.clientWidth + 1); };
    const sets = b.querySelectorAll('.pq-cells'); sets.forEach((g) => g.style.setProperty('--fs', '8px'));      // 재는 동안에는 이름이 칸을 넓히지 않게
    const best = () => { let lo = 40, hi = cap; if (ok(hi)) return hi; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ok(m)) lo = m; else hi = m; } return ok(lo) ? lo : 0; };
    b.classList.remove('tight'); let s = best(); if (s < 64 && s < cap) { b.classList.add('tight'); s = best(); } ok(s || 56);
    sets.forEach((g) => { const l = [...g.querySelectorAll('.pq-c small')]; if (l.length) g.style.setProperty('--fs', `${Math.min(cap > 150 ? 21 : 19, (l[0].parentNode.clientWidth - 8) / Math.max(4, ...l.map((x) => textW(x.textContent, 0.5)))).toFixed(1)}px`); });      // 이름도 칸에 맞게
    const ln = b.querySelector('.pq-ln'); if (ln) ln.innerHTML = (this.pairs || []).map(([x, y, c]) => `<line x1="${x.offsetLeft + x.offsetWidth}" y1="${x.offsetTop + x.offsetHeight / 2}" x2="${y.offsetLeft}" y2="${y.offsetTop + y.offsetHeight / 2}" stroke="${c}"/>`).join('');
  }
  say(text) { this.g.speakTeach(text); }
  voice() { return this.g.study.voice(); }

  // ---- 한 문제 / 한 판 ---------------------------------------------------------
  // 배틀 사이의 한 문제. ✕를 누르면 그냥 지나간다
  async one(cb) {
    let over = false; const end = (how = 0) => { if (over) return; over = true; this.close(); if (how) { this.g.gainXp(XP[how]); if (how === 2) this.g.bag.roll(FIND.quiz, { side: 'center' }); } cb(); };
    sfx.tap(); this.open(); const o = { title: '포켓몬 박사 퀴즈', quit: () => end(this.how || 0), next: end, label: '계속하기 ▶', xp: 1 }; this.how = 0; const my = this.wait(o), q = await this.take(); if (this.tok !== my) return; if (!q) { end(); return; } this.play(q, o);
  }
  // 공부방의 한 판: 다섯 문제가 모두 다른 무리에서 나온다. start: 첫 문제에 답했을 때(그때 한 판을 쓴 것으로 친다)
  async round({ start = () => {}, done }) {
    const res = [], groups = ['find', ...mix(GROUPS.filter((x) => x !== 'find' && (x !== 'word' || this.reads)))].slice(0, ROUND), end = () => { this.close(); done(); }, quit = () => { if (res.length && !confirm('여기서 그만할까요?')) return; end(); };
    this.next = null; this.open(); sfx.mood('quiz');
    const step = async () => {
      const i = res.length; if (i === ROUND) { this.result(res, end); return; } const o = { title: `${i + 1}번 문제`, res, quit, label: i + 1 < ROUND ? '다음 문제 ▶' : '결과 보기 ▶', next: (how) => { res.push(how); step(); }, answered: () => { if (!i) start(); } };
      const my = this.wait(o), q = await this.take({ group: groups[i] }); if (this.tok !== my) return; if (!q) { this.sorry(o, end); return; } this.play(q, o); if (i + 1 < ROUND) this.next = this.make({ group: groups[i + 1] });      // 푸는 동안 다음 문제의 그림을 받아 둔다
    }; step();
  }
  sorry(o, end) { this.page({ ...o, title: '포켓몬 퀴즈' }, { cls: 'wait', mid: `<img class="pq-ball" src="${itemArt('poke')}" alt=""><p class="pq-q">그림을 가져오지 못했어요.<br>인터넷이 될 때 다시 해 봐요!</p>`, foot: '<div class="pq-foot"><button class="big pq-next">알겠어요</button></div>' }); this.tap('.pq-next', () => { sfx.tap(); end(); }); }
  result(res, end) {
    const n = res.filter((x) => x === 2).length, ok = res.filter(Boolean).length, stars = n >= 4 ? 3 : ok >= 3 ? 2 : 1, it = n >= 4 ? this.g.bag.roll(FIND.quiz, { quiet: true }) : null, head = n === ROUND ? '모두 한 번에 맞혔어요!' : n >= 4 ? '정말 잘 알아요!' : ok >= 3 ? '잘했어요!' : '끝까지 풀었어요!', mon = this.g.study.mon;
    this.page({ title: '포켓몬 퀴즈', quit: end }, { cls: 'done', mid: `<div class="sr-stars">${[1, 2, 3].map((k) => `<i class="${k <= stars ? 'on' : ''}" style="--d:${k * 0.18}s">⭐</i>`).join('')}</div><h1>${head}</h1><p class="sr-score">${ROUND}문제 중 <b>${n}개</b>를 한 번에 맞혔어요</p>${mon ? `<img class="pq-pal" src="${mon}" alt="">` : ''}<div class="sr-got">${it ? `<span>${itemImg(it.id, '')}<b>+${it.n}</b><small>${it.name}</small></span>` : ''}<span>🎓<b>${this.right}</b><small>지금까지 맞힌 퀴즈</small></span></div>`, foot: '<div class="pq-foot"><button class="big pq-next">좋아요! ▶</button></div>' });
    this.tap('.pq-next', () => { sfx.tap(); end(); }); sfx[n >= 4 ? 'fanfare' : 'levelup'](); if (this.voice()) this.say(`${head} ${ROUND}문제 중 ${n}개를 한 번에 맞혔어요.`); this.g._award({});
  }

  // ---- 문제 풀기 -------------------------------------------------------------
  // o: { title, res 지금까지의 결과, label 다음 단추, xp 경험치를 보여 줄까, answered(how), next(how), quit() }. how: 2 한 번에, 1 힌트나 다시 풀어서, 0 못 맞힘
  play(q, o) {
    const p = this.rec; this.q = q; p.n[q.k] = (p.n[q.k] || 0) + 1; p.last = [...p.last, q.g].slice(-2); const now = seenIn(q); p.seen = [...p.seen.filter((x) => !now.includes(x)), ...now].slice(-SEEN); storage.save(this.g.state); if (q.pre) this.preview(q, o); else this.ask(q, o);
  }
  // 먼저 보고 외우기
  preview(q, o) {
    const p = q.pre, my = this.page(o, { cls: 'pre', head: `<p class="pq-q">${talk(p.text)}</p>`, mid: grid(p.cells, p.cols, '', 'div'), foot: `<div class="pq-time"><i style="animation-duration:${p.ms}ms"></i></div><div class="pq-foot"><button class="big pq-next">다 외웠어요! ▶</button></div>` }), go = () => { if (this.tok === my) this.ask(q, o); }, say = () => this.say(speakable(p.text));
    this.box.dataset.cap = 170; this.fit(); this.tap('.pq-next', () => { sfx.tap(); go(); }); this.tap('.pq-say', say); if (this.voice()) say(); this.timer = setTimeout(go, p.ms + 300);
  }
  stage(q) {
    const s = q.stage; if (!s) return q.face ? `<div class="pq-st face">${pic({ d: q.face })}</div>` : ''; if (s.grid) return '';
    if (s.row) return `<div class="pq-row${s.arrow ? ' arrow' : ''}" style="--n:${s.row.length}">${s.row.map((c) => (c.ask ? '<span class="pq-p ask">?</span>' : pic(c))).join(s.arrow ? '<i>➜</i>' : '')}</div>`;
    if (s.jamo) return `<div class="pq-jamo">${s.jamo.map((j) => `<b>${j}</b>`).join('')}</div>`;
    const in_ = s.m === 'zoom' ? `<span class="pq-p zoom"><img src="${art(s)}" alt="" draggable="false" style="transform:${lens(s.at, s.f)}"></span>` : s.m === 'cover' ? `<span class="pq-p cover" style="--n:${s.n}"><img src="${art(s)}" alt="" draggable="false">${Array.from({ length: s.n ** 2 }, (_, i) => `<button class="pq-lid" data-l="${i}" aria-label="${i + 1}번 칸 열기">?</button>`).join('')}</span>` : pic(s);
    return `<div class="pq-st${s.small ? ' small' : ''}">${in_}${s.nm || s.chip ? `<div class="pq-tag">${s.nm ? `<b>${F.get(s.d).name}</b>` : ''}${s.chip ? chips(s.d) : ''}</div>` : ''}${s.m === 'cover' ? '<div class="pq-left"></div>' : ''}</div>`;
  }
  // 퍼즐 조각 하나의 배경: 그림과 바탕을 함께 잘라서, 그림이 없는 조각도 제자리를 알 수 있게
  tile(q, x) { const c = x % q.n, r = Math.floor(x / q.n), at = `calc(var(--s) / ${q.n} * ${-c}) calc(var(--s) / ${q.n} * ${-r})`, hue = typeColor(F.get(q.d).types[0]); return `background-image:url(${paint(q.d)}),linear-gradient(135deg, ${hue}, #fff 38%, #fff 62%, #ffd23f);background-size:var(--s) var(--s);background-position:${at}`; }
  middle(q) {
    if (q.ui === 'swap') return `<div class="pq-board" style="--n:${q.n}">${q.at.map((x, i) => `<button class="pq-t${x === i ? ' ok' : ''}" data-i="${i}" aria-label="${i + 1}번 자리" style="${this.tile(q, x)}"></button>`).join('')}<img class="pq-full" src="${paint(q.d)}" alt="" draggable="false"></div>`;
    if (q.ui === 'link') return `<div class="pq-link"><svg class="pq-ln"></svg>${q.cells.map((c, i) => `<button class="pq-c" data-i="${i}" data-d="${c.d}">${pic(c)}</button><button class="pq-c tx" data-n="${i}"><b>${q.names[i]}</b></button>`).join('')}</div>`;
    if (q.stage && q.stage.grid) return grid(q.stage.grid, 3, 'show', 'div'); return grid(q.cells, q.ui === 'spell' ? (q.cells.length === 5 || q.cells.length === 6 ? 3 : Math.min(4, q.cells.length)) : q.cols, q.cells[0].d ? '' : `words${q.cols === 1 ? ' long' : ''}${q.ox ? ' ox' : ''}${q.ui === 'spell' ? ' abc' : ''}`);
  }
  ask(q, o) {
    const nums = q.stage && q.stage.grid ? grid(q.cells, q.cols, 'words nums') : '', slots = q.ui === 'spell' ? `<div class="pq-slots">${q.word.map(() => '<b></b>').join('')}</div>` : '', list = q.list ? `<ol class="pq-list">${q.list.map((t) => `<li><span>${talk(t)}</span></li>`).join('')}</ol>` : '';
    const my = this.page(o, { cls: `ui-${q.ui} k-${q.k}`, head: `<p class="pq-q">${talk(q.text)}</p>${q.sub ? `<p class="pq-sub">${talk(q.sub)}</p>` : ''}${list}${this.stage(q)}${slots}`, mid: this.middle(q), foot: `${nums}<div class="pq-note"></div><div class="pq-foot"><button class="pq-tip">💡 힌트</button><button class="big pq-next hidden">${o.label}</button></div>` });
    const b = this.box, el = (s) => b.querySelector(s), all = (s) => [...b.querySelectorAll(s)], live = () => this.tok === my, s = q.stage || {}, st = el('.pq-st'), cells = all('.pq-b > .pq-cells:not(.show) .pq-c, .nums .pq-c, .pq-link .pq-c[data-i]'), found = [], max = q.ui !== 'pick' ? 3 : q.cells.length > 2 ? 2 : 1; this.pairs = []; this.how = 0;
    b.dataset.cap = q.ui === 'swap' ? 400 : q.ui === 'link' ? 150 : s.small ? (q.ox ? 230 : 140) : q.cells[0] && !q.cells[0].d && !s.grid ? 250 : 186;
    let miss = 0, aided = false, over = false, lids = s.max || 0, sel = null;
    // 말은 짧게: 물음 → 이야기 → (글로 된 보기). 글자를 읽는 것이 문제인 종류는 보기를 읽어 주지 않는다
    const opts = q.ui === 'pick' && !q.ox && !['cho', 'count9'].includes(q.k) && q.cells.every((c) => c.t || c.ty) ? (q.cols === 1 ? q.cells.map((c, i) => `${i + 1}번, ${c.t}`).join(' ') : `보기는 ${q.cells.map((c) => c.t || typeLabel(c.ty)).join(', ')}.`) : ''; const asked = speakable([q.text, q.sub, ...(q.list || []), opts].filter(Boolean).join(' ').replace('⭕', '동그라미').replace('❌', '엑스')); let spoken = asked;
    const say = () => this.say(spoken); this.tap('.pq-say', say); if (this.voice()) setTimeout(() => { if (live() && !over) say(); }, 350);
    const note = (cls, title, text, gift = '') => { const n = el('.pq-note'), mon = this.g.study.mon; n.className = `pq-note ${cls}`; n.innerHTML = `${cls === 'tip' && mon ? `<img src="${mon}" alt="">` : ''}<div>${title ? `<b>${title}${gift}</b>` : ''}<p>${talk(text)}</p></div>`; this.fit(); const now = `${title} ${speakable(text)}`.trim(); spoken = over ? now : `${asked} ${now}`; if (this.voice()) setTimeout(() => { if (live()) this.say(now); }, 250); };      // 🔊를 다시 누르면 물음부터, 답한 뒤에는 풀이를
    const badge = (list, kind) => { const v = list.map((x) => badgeOf(kind, +x.dataset.d).v || 0), top = Math.max(...v); list.forEach((x, i) => { const y = badgeOf(kind, +x.dataset.d); if (!y || x.querySelector('.pq-bd')) return; x.insertAdjacentHTML('beforeend', `${y.types || y.t ? `<span class="pq-bd">${y.types ? chips(+x.dataset.d) : `<em>${y.t}</em>`}</span>` : ''}${v[i] ? `<i class="pq-bar" style="width:${Math.max(4, Math.round((v[i] / top) * 100))}%"></i>` : ''}`); }); };
    const lidsLeft = () => { const l = el('.pq-left'); if (l) l.textContent = lids > 0 && !over ? `더 열 수 있는 칸 ${lids}개` : over ? '' : '이제 누구인지 맞혀 봐요!'; }, lift = (x) => { x.classList.add('up'); x.disabled = true; };
    const show = () => {      // 답을 보여 준다
      cells.forEach((x, i) => { x.disabled = true; if (q.ui !== 'link' && q.ui !== 'spell' && q.ans.includes(i)) x.classList.add('yes'); }); if (q.badge && !s.grid) badge(cells, q.badge); if (s.grid) { badge(all('.show .pq-c'), s.badge); all('.show .pq-c').forEach((x, i) => { if (s.mark.includes(i)) x.classList.add('yes'); }); }
      if (q.ui === 'order') q.ans.forEach((i, k) => { cells[i].dataset.k = k + 1; }); if (q.ui === 'spell') all('.pq-slots b').forEach((x, i) => { x.textContent = q.word[i]; x.classList.add('on'); }); if (q.ui === 'link') q.ans.forEach((n, i) => join(i, n));
      all('img.dark').forEach((x) => x.classList.remove('dark')); all('.pq-lid').forEach(lift); lidsLeft(); const z = el('.zoom img'); if (z) z.style.transform = 'none'; const h = st && st.querySelector('.pq-hf'); if (h) h.classList.add('full');
      const ask = el('.pq-row .ask'); if (ask) { ask.className = 'pq-p new'; ask.innerHTML = `<img src="${artUrl(q.cells[q.ans[0]].d)}" alt="">`; } if (q.k === 'seat') cells.forEach((x, i) => { x.querySelector('.pq-p').outerHTML = pic(q.pre.cells[i]); x.querySelector('small').textContent = name(q.pre.cells[i], i); });
      if (q.k === 'shadow4') cells.forEach((x, i) => { x.querySelector('small').textContent = name({ d: q.cells[i].d }, i); });
    };
    const end = (how) => {
      if (over) return; over = true; this.how = how; this.since = performance.now(); hush(); const p = this.rec; if (how === 2) p.r[q.k] = (p.r[q.k] || 0) + 1; p.m = Math.max(0, Math.min(100, p.m + STEP[how])); storage.save(this.g.state); if (how) sfx.correct(); show(); el('.pq-tip').classList.add('hidden'); el('.pq-next').classList.remove('hidden'); if (o.answered) o.answered(how);
      note(how ? 'good' : 'tell', how === 2 ? any(YAY) : how ? '맞았어요! 이제 알겠지요?' : '정답을 같이 볼까요?', q.why, o.xp && how ? `<span class="pq-xp">✨ 경험치 +${XP[how]}</span>` : '');
    };
    const win = () => end(miss || aided ? 1 : 2), shake = (x) => { x.classList.remove('shake'); void x.offsetWidth; x.classList.add('shake'); };
    const help = (i, x = {}) => {      // 힌트: 글과 함께 화면도 조금 도와준다
      aided = true; if (q.k === 'zoom') el('.zoom img').style.transform = lens(s.at, Math.min(1, s.f * 1.7)); if (s.max && lids < 3) { const l = mix(all('.pq-lid:not(.up)')).slice(0, 2); l.forEach(lift); lids = Math.max(lids, 1); lidsLeft(); } if (q.peek) badge(all('.show .pq-c'), s.badge);
      if (q.ui === 'swap') { const f = el('.pq-full'); f.classList.add('on'); setTimeout(() => { if (live() && !over) f.classList.remove('on'); }, 1800); } note('tip', i == null ? '' : '앗, 다시 생각해 볼까?', q.hint(i, x));
    };
    const wrong = (i, x) => { miss++; sfx.wrong(); if (miss >= max) end(0); else help(i, x); };
    const join = (i, n) => { const a = cells[i], z = el(`[data-n="${n}"]`); if (a.classList.contains('ok')) return; const c = HUE[this.pairs.length % 4]; for (const x of [a, z]) { x.classList.remove('on'); x.classList.add('ok'); x.style.setProperty('--c', c); x.disabled = true; } this.pairs.push([a, z, c]); };
    this.tap('.pq-tip', () => { sfx.tap(); help(null, { k: found.length, found }); el('.pq-tip').classList.add('hidden'); }); this.tap('.pq-next', () => { sfx.tap(); o.next(this.how); });
    this.tap('.pq-lid', (x) => { if (over || lids < 1) return; sfx.tap(); lids--; lift(x); lidsLeft(); });
    const pick = {
      pick: (i, x) => { if (q.ans.includes(i)) win(); else { x.classList.add('no'); x.disabled = true; wrong(i); } },
      many: (i, x) => { if (found.includes(i)) return; if (q.ans.includes(i)) { found.push(i); x.classList.add('on'); if (found.length === q.ans.length) win(); else sfx.tap(); } else { x.classList.add('no'); x.disabled = true; wrong(i, { found }); } },
      two: (i, x) => { sfx.tap(); if (found.includes(i)) { found.length = 0; x.classList.remove('on'); return; } found.push(i); x.classList.add('on'); if (found.length < 2) return; if (found.every((y) => q.ans.includes(y))) { win(); return; } for (const y of found) { cells[y].classList.remove('on'); shake(cells[y]); } found.length = 0; wrong(i); },
      order: (i, x) => { const k = found.length; if (q.ans[k] !== i) { shake(x); wrong(i, { k }); return; } found.push(i); x.dataset.k = k + 1; x.classList.add('on'); x.disabled = true; if (found.length === q.ans.length) win(); else sfx.tap(); },
      spell: (i, x) => { const k = found.length; if (q.word[k] !== q.cells[i].t) { shake(x); wrong(i); return; } found.push(i); x.disabled = true; x.classList.add('used'); const y = all('.pq-slots b')[k]; y.textContent = q.word[k]; y.classList.add('on'); if (found.length === q.word.length) win(); else sfx.tap(); },
    }[q.ui]; if (pick) cells.forEach((x, i) => this.on(x, () => { if (!over) pick(i, x); }));
    if (q.ui === 'link') all('.pq-link .pq-c').forEach((x) => this.on(x, () => { if (over || x.classList.contains('ok')) return; const side = (y) => (y.dataset.i != null ? 'i' : 'n'); sfx.tap(); if (!sel || side(sel) === side(x)) { if (sel) sel.classList.remove('on'); sel = sel === x ? null : x; if (sel) x.classList.add('on'); return; } const [a, z] = side(x) === 'n' ? [sel, x] : [x, sel], y = sel; sel = null; y.classList.remove('on'); if (q.ans[+a.dataset.i] === +z.dataset.n) { join(+a.dataset.i, +z.dataset.n); this.fit(); if (this.pairs.length === q.cells.length) win(); } else { shake(a); shake(z); wrong(+a.dataset.i); } }));
    if (q.ui === 'swap') { const at = [...q.at], t = all('.pq-t'); t.forEach((x, i) => this.on(x, () => { if (over || at[i] === i) return; sfx.tap(); if (sel == null || sel === i) { x.classList.toggle('on', sel == null); sel = sel == null ? i : null; return; } const j = sel; sel = null; t[j].classList.remove('on'); [at[i], at[j]] = [at[j], at[i]]; for (const k of [i, j]) { t[k].style.cssText = this.tile(q, at[k]); if (at[k] === k) t[k].classList.add('ok'); } if (at.every((y, k) => y === k)) { el('.pq-board').classList.add('done'); win(); } })); }
    lidsLeft(); this.fit(); this.box._t = { q, o, cells, el, all, found, get over() { return over; } };      // 시험용
  }
}
