// 포켓몬 돌보기와 키우기. 돌보기: 쓰다듬고 열매를 주면 하트가 늘고, 하트가 3개부터는 배틀에서 쓰러질 공격을 가끔 버틴다. 숫자와 그림은 data/care.js.
//  - 키우기: 공부해서 받은 경험사탕을 골라 준 포켓몬에게 먹인다 → 레벨이 오르고, 새 기술을 배우고, 진화한다. 공부방에서도 가방에서도 언제든 열 수 있다.
//  - 먹이기(열매·사탕)는 누를 때마다 바로 하나씩 쓰고 저장한다. 먹는 모습을 기다리지 않으므로 빨리 여러 번 눌러도 누른 만큼 줄어든다. 얼마나 자랐는지는 다 먹고 나서 한 번에 알려 준다(eat → ate).
//  - 저장: owned[].heart 친밀도 0~100 / owned[].care { d 날짜, p 그날 쓰다듬은 횟수, e 그날 먹은 열매 } / state.pets 지금까지 쓰다듬은 횟수 / state.careDay 놀고 싶어 한다고 알린 날
//  - 배틀마다 한 번 버틴 것은 foe.endured에 적힌다(keep.js가 배틀과 함께 저장).
import * as C from './creatures.js';
import { artOf, artUrl } from './data/dex.js';
import { BERRIES, EAT, EATS, ENDURE_FROM, HEARTS, HELLO, LEFT, LIKE, PET, PETS, PURR, TICKS, TITLES, TOP, WON, enduring, heartOf, heartsOf, likes, row, timeOf, yardUrl } from './data/care.js';
import { countOf, itemById, takeItem } from './data/items.js';
import { itemArt, itemImg } from './data/itemart.js';
import { fresh } from './data/moves.js';
import { TOP_LV } from './merge.js';
import { dayKey } from './analytics.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id), any = (l) => l[Math.floor(Math.random() * l.length)];
const STEP = 32;                     // 이만큼(px) 문지를 때마다 한 번 쓰다듬은 것
const WAIT = 3;                      // 하루에 한 번, 이만큼 배틀한 뒤에 놀고 싶어 한다
const FRIENDS = 40;                  // 아래에 늘어놓는 친구 수
const BITE = 1250;                   // 마지막으로 준 것을 다 먹을 때까지(ms)
const TWICE = 400;                   // 같은 레벨 업 단추를 이 안에(ms) 또 누르면 실수로 두 번 누른 것으로 보고 한 번만 쓴다

// 먹일 것을 고르는 단추 줄. 단추를 새로 만들지 않고 글자만 바꾼다 → 누르는 도중에 다시 그려져도 그 누름이 사라지지 않는다
function buttons(box, list, on) {
  if (box.children.length !== list.length || list.some((x, i) => box.children[i].dataset.id !== x.id)) box.innerHTML = list.map((x) => `<button data-id="${x.id}">${itemImg(x.id)}<span></span><b></b></button>`).join('');
  list.forEach((x, i) => { const b = box.children[i], num = b.lastElementChild, was = num.textContent; b.className = x.cls; b.onclick = () => on(x, b); b.children[1].textContent = x.text; num.textContent = x.num; if (was && was !== x.num) { num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop'); } });
}

export class Care {
  constructor(game) {
    this.g = game;
    this.uid = null; this.after = null; this.back = null; this.tab = 'care'; this.joy = 0; this.done = 0; this.fights = 0; this.seen = null; this.at = null; this.t0 = 0; this.busy = false; this.big = {}; this.meal = null;      // big: 마지막으로 누른 레벨 업 단추 { id, uid, at }, meal: 지금 먹는 것 { uid, t 다 먹을 때를 재는 타이머, 사탕이면 lv·was·can 먹기 전의 레벨·기술·할 수 있던 변신, 열매면 hearts 새로 찬 하트·best 제일 좋아하는 열매 }
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('care-btn', (e) => { e.stopPropagation(); sfx.tap(); this.open(); }); on('lead-care', () => { sfx.tap(); this.open(this.g.swap.leadUid); }); on('care-go', () => { sfx.tap(); this.close(); }); on('care-x', () => { sfx.tap(); this.close(); });
    const tabs = $('care-tabs'); if (tabs) tabs.querySelectorAll('button').forEach((b) => { b.onclick = () => { if (b.dataset.t === this.tab || this.busy) return; this.ate(true); sfx.tap(); this.tab = b.dataset.t; this.draw(); this.greet(false); }; });
    const y = $('care-yard'); if (y) {
      y.addEventListener('pointerdown', (e) => { this.at = { x: e.clientX, y: e.clientY, d: 0 }; try { y.setPointerCapture(e.pointerId); } catch { /* 오래된 브라우저 */ } this.rub(e.clientX, e.clientY); });
      y.addEventListener('pointermove', (e) => { const a = this.at; if (!a) return; a.d += Math.hypot(e.clientX - a.x, e.clientY - a.y); a.x = e.clientX; a.y = e.clientY; this.lean(e.clientX); if (a.d >= STEP) { a.d = 0; this.rub(e.clientX, e.clientY); } });
      const off = () => { this.at = null; this.lean(null); }; y.addEventListener('pointerup', off); y.addEventListener('pointercancel', off);
    }
  }
  get state() { return this.g.state; }
  get o() { return this.state.owned.find((x) => x.uid === this.uid) || null; }
  get isOpen() { const m = $('care-modal'); return !!m && !m.classList.contains('hidden'); }
  // 오늘 이 포켓몬과 한 일
  today(o) { const d = dayKey(), c = o.care; if (!c || c.d !== d || !(c.p >= 0) || !(c.e >= 0)) o.care = { d, p: 0, e: 0 }; return o.care; }

  // ---- 친밀도 -----------------------------------------------------------------
  // 하트가 늘었으면 몇 개가 되었는지 돌려준다(아니면 0). 저장은 부른 쪽에서
  add(o, n) { const was = heartsOf(o); o.heart = Math.min(TOP, heartOf(o) + n); this.chip(); const now = heartsOf(o); return now > was ? now : 0; }
  // 함께 배틀에서 이겼다
  won() {
    const g = this.g, o = g.activeOwned(), d = o && g.displayDef(o); if (!d) return; const up = this.add(o, WON); if (!up) return;
    g._enqueueToast({ icon: '💗', title: `${C.josa(d.name, '과', '와')} 더 친해졌어요!`, name: `하트 ${up}개 · ${TITLES[up]}`, color: '#ff9ab8' }); g._award({});
  }
  // 쓰러지는 순간: 친해진 포켓몬은 가끔 버틴다(배틀마다 한 번)
  endure(foe) {
    const g = this.g, o = g.activeOwned(), d = o && g.displayDef(o); if (!d || foe.endured || Math.random() >= enduring(o)) return false;
    foe.endured = true; g.allyHP = LEFT; g.hud.heal(LEFT / 100, LEFT); g.scene.useItem('bond'); g.showMessage(`${C.josa(d.name, '은', '는')} 트레이너를 슬프게 하지 않으려고 버텼다!`, '#ffb3cf', 2100); storage.save(this.state); return true;
  }
  // 내 정보창의 하트 단추
  chip() { const el = $('care-btn'), o = this.g.activeOwned(); if (!el) return; el.classList.toggle('hidden', !o); if (!o) return; const n = heartsOf(o); el.textContent = `💗 ${n}`; el.classList.toggle('new', !this.state.pets); el.setAttribute('aria-label', `포켓몬 돌보기. 하트 ${n}개`); }

  // ---- 창 ---------------------------------------------------------------------
  // then: 배틀 사이에 저절로 열렸을 때 닫으면 이어서 할 일. tab: 'care' 돌보기 | 'grow' 키우기. back(마지막에 보던 포켓몬): 공부방에서 열었을 때 닫으면 할 일
  open(uid = null, then = null, { tab = 'care', back = null } = {}) {
    const g = this.g, o = this.state.owned.find((x) => x.uid === uid) || g.activeOwned(); if (!o) { if (then) then(); return; }
    this.ate(true); this.uid = o.uid; this.tab = tab; this.back = back; this.after = then; this.joy = 0; this.done = 0; this.busy = false; this.t0 = performance.now(); const h = new Date().getHours(), t = timeOf(h), y = $('care-yard');
    y.className = t; y.style.backgroundImage = `url("${yardUrl(t)}")`; $('care-modal').classList.remove('hidden'); const b = $('care-modal').querySelector('.modal-box'); if (b) b.scrollTop = 0; this.draw(); this.greet(!!then);
  }
  greet(want) {
    const o = this.o, d = this.g.displayDef(o), n = heartsOf(o), night = $('care-yard').className === 'night'; $('care-fx').innerHTML = ''; this.pose('hop');
    if (this.tab === 'grow') { this.say(countOf(this.state, 'expcandy') || countOf(this.state, 'rarecandy') ? `${d.name}에게 사탕을 줄까요?` : '공부를 하나 하면 경험사탕을 받아요!'); return; }
    this.say(want ? `${C.josa(d.name, '이', '가')} 놀고 싶대요! 쓰다듬어 줄까요? 👆` : this.tired(o) ? '오늘은 실컷 놀았어요. 내일 또 놀아요!' : night ? '하암… 조금 졸린가 봐요.' : HELLO[n]);
  }
  tired(o) { const c = this.today(o); return c.p >= PETS && c.e >= EATS; }
  say(text) { const el = $('care-say'); el.textContent = text; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  pose(name) { const el = $('care-mon'); el.classList.remove('hop', 'pet', 'eat', 'joy', 'evo'); void el.offsetWidth; if (name) el.classList.add(name); }
  lean(x) { const b = $('care-body'); if (x == null) { b.style.transform = ''; return; } const r = $('care-yard').getBoundingClientRect(), k = Math.max(-1, Math.min(1, ((x - r.left) / Math.max(1, r.width)) * 2 - 1)); b.style.transform = `translateX(${(k * 12).toFixed(1)}px) rotate(${(k * 5).toFixed(1)}deg)`; }
  draw() {
    const g = this.g, s = this.state, o = this.o, d = g.displayDef(o), n = heartsOf(o), c = this.today(o), v = heartOf(o), from = n ? HEARTS[n - 1] : 0, to = HEARTS[n] || TOP, best = n >= 5;
    const mon = $('care-mon'), src = artUrl(artOf(d)), grow = this.tab === 'grow'; if (mon.getAttribute('src') !== src) { mon.src = src; mon.alt = d.name; }
    $('care-modal').classList.toggle('grow', grow); $('care-tabs').querySelectorAll('button').forEach((b) => { const on = b.dataset.t === this.tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    if (grow) this.drawGrow(o, d); else $('care-info').innerHTML = `<h2>${d.name} <small>Lv.${o.lv}</small></h2><p class="care-hearts">${row(n)}<b>${TITLES[n]}</b></p><div class="care-bar"><i style="width:${best ? 100 : Math.max(3, ((v - from) / (to - from)) * 100)}%"></i><em>${best ? '하트가 가득해요!' : `다음 하트까지 ${to - v}`}</em></div>
      <p class="care-tip">🛡️ ${n >= ENDURE_FROM ? `배틀에서 쓰러질 때 <b>${Math.round(enduring(o) * 100)}%</b>로 버텨요!` : `하트가 <b>${ENDURE_FROM}개</b>가 되면 배틀에서 가끔 쓰러지지 않고 버텨요!`}</p>`;
    $('care-pets').innerHTML = `쓰다듬기 <b>${'●'.repeat(Math.min(PETS, c.p))}${'○'.repeat(Math.max(0, PETS - c.p))}</b><span><i style="width:${(this.joy / TICKS) * 100}%"></i></span>`;
    const food = $('care-food'); if (!food.firstElementChild) food.innerHTML = '<h3>열매 주기 <small></small></h3><div></div>'; food.querySelector('small').textContent = c.e >= EATS ? '배가 불러요. 내일 또 주세요!' : `오늘 ${EATS - c.e}개 더 먹을 수 있어요`;
    buttons(food.lastElementChild, BERRIES.map((id) => { const k = countOf(s, id); return { id, cls: k && c.e < EATS ? '' : 'off', text: itemById(id).name, num: `×${k}` }; }), (x, b) => this.feed(x.id, b));
    const lead = g.swap.leadUid, all = s.owned.map((x) => ({ x, d: g.displayDef(x) })).filter((y) => y.d).sort((a, b) => (b.x.uid === lead) - (a.x.uid === lead) || (grow ? 0 : heartOf(b.x) - heartOf(a.x)) || b.x.lv - a.x.lv).slice(0, FRIENDS), pick = all.findIndex((y) => y.x === o); if (pick < 0) all.unshift({ x: o, d });
    const box = $('care-row'), left = box.scrollLeft; box.classList.toggle('hidden', all.length < 2); box.innerHTML = all.map(({ x, d: e }) => `<button data-uid="${x.uid}" class="${x.uid === o.uid ? 'on' : ''}"><img src="${artUrl(artOf(e))}" alt="${e.name}" />${grow ? `<i>Lv.${x.lv}</i>` : heartsOf(x) ? `<i>💗${heartsOf(x)}</i>` : ''}</button>`).join(''); box.scrollLeft = left;
    box.querySelectorAll('button').forEach((b) => { b.onclick = () => { if (+b.dataset.uid === this.uid || this.busy) return; this.ate(true); sfx.tap(); this.uid = +b.dataset.uid; this.joy = 0; this.draw(); this.greet(false); }; });
    const go = $('care-go'); go.textContent = this.after ? (this.done ? '좋아, 배틀하러 가자! ▶' : '다음에 놀자 ▶') : '닫기'; go.className = this.after && this.done ? 'big-action' : 'close-btn'; $('care-x').classList.toggle('hidden', !!this.after);
  }
  close() {
    this.ate(true); const g = this.g, f = this.after, back = this.back; this.after = this.back = null; this.at = null; $('care-modal').classList.add('hidden'); if (g.qStart) g.qStart += performance.now() - this.t0;      // 돌보는 데 쓴 시간은 문제 푼 시간에서 뺀다
    if (!$('party-modal').classList.contains('hidden')) g.renderParty(); if (f) f(); else if (back) back(this.uid); else g.study.refresh();
  }
  stop() { this.ate(true); this.after = this.back = null; this.at = null; }       // 다른 지방으로 갔다(창은 게임이 닫는다)

  // ---- 키우기 ------------------------------------------------------------------
  drawGrow(o, d) {
    const g = this.g, s = this.state, need = g.xpNeeded(o.lv), xp = o.xp || 0, top = o.lv >= TOP_LV, n = countOf(s, 'expcandy'), m = countOf(s, 'rarecandy'), one = itemById('expcandy').xp, k = top ? 0 : Math.max(1, Math.ceil((need - xp) / one)), t = g.transformFor(o), soon = g.skill.soon(o);
    $('care-info').innerHTML = `<h2>${d.name} <small>Lv.${o.lv}</small></h2><div class="care-bar cg-xp"><i style="width:${top ? 100 : (xp / need) * 100}%"></i><em>${top ? '최고 레벨이에요!' : `다음 레벨까지 ${need - xp}`}</em></div>`;
    const tag = $('care-row').querySelector('.on i'), box = $('care-grow'); if (tag) tag.textContent = `Lv.${o.lv}`; if (!box.firstElementChild) box.innerHTML = '<div class="cg-row"></div><div></div>'; const list = box.firstElementChild, more = box.lastElementChild; list.classList.remove('off');
    buttons(list, [{ id: 'expcandy', n: 1, cls: n && !top ? '' : 'off', text: '사탕 하나 주기', num: `×${n}` }, ...(top ? [] : [{ id: 'expcandy', n: k, big: true, cls: n >= k ? 'up' : 'off', text: '⬆️ 레벨 업!', num: `사탕 ${k}개` }]), ...(m ? [{ id: 'rarecandy', n: 1, big: true, cls: top ? 'off' : '', text: '한 레벨 쑥!', num: `×${m}` }] : [])], (x, b) => this.candy(x.id, x.n, b, x.big));
    more.innerHTML = `${t && t.kind === 'evolve' ? `<button class="cg-evo">${t.icon} ${t.label}!</button>` : ''}<p class="care-tip">${t && t.kind !== 'evolve' ? `${t.icon} ${C.josa(t.label, '을', '를')} 할 수 있어요! 배틀에서 단추를 눌러요` : soon ? `🔒 ${soon}` : '🌟 배울 수 있는 기술을 모두 배웠어요!'}</p>`; const e = more.querySelector('.cg-evo'); if (e) e.onclick = () => this.evolve();
  }
  // 사탕 n개를 먹인다. big: 한 번에 한 레벨이 오르는 단추
  candy(id, n, btn, big = false) {
    const g = this.g, s = this.state, o = this.o, have = countOf(s, id), now = performance.now(); if (!o || this.busy || (big && this.big.id === id && this.big.uid === o.uid && now - this.big.at < TWICE)) return; if (big) this.big = { id, uid: o.uid, at: now }; if (o.lv >= TOP_LV) { sfx.tap(); this.say('최고 레벨이에요! 다른 친구에게 나눠 줄까요?'); return; }
    if (have < n) { sfx.tap(); this.say(have ? `사탕이 ${n - have}개 모자라요. 공부하면 또 받아요!` : '사탕이 없어요. 공부를 하나 하면 받아요!'); return; }
    const m = this.meal || { uid: o.uid, lv: o.lv, was: g.skill.kit(o), can: g.transformFor(o) }, lv = o.lv; for (let i = 0; i < n; i++) takeItem(s, id); if (id === 'rarecandy') { if (++o.lv >= TOP_LV) o.xp = 0; } else g.grow(o, n * itemById(id).xp);
    if (o.lv > lv) g.skill.turn[o.uid] = null; this.done++; g.bag.badge(); storage.save(s); this.eat(m, id, n, btn); this.drawGrow(o, g.displayDef(o));
  }
  // 먹는 모습: 누른 단추에서 n개가 날아가 한 입씩 작아진다. 잇달아 주면 마지막에 준 것을 다 먹었을 때가 끝이다
  eat(m, id, n, btn) {
    const now = performance.now(), y = $('care-yard').getBoundingClientRect(), r = btn.getBoundingClientRect(), fx = $('care-fx'); this.meal = m; clearTimeout(m.t); m.t = setTimeout(() => this.ate(), BITE); if (now - (this.ateAt || 0) > 450) { this.ateAt = now; sfx.cue('eat'); } else sfx.tap(); this.pose('eat');
    for (let i = 0; i < Math.min(n, 4) && fx.querySelectorAll('.care-bite').length < 8; i++) { const f = document.createElement('img'); f.className = 'care-bite'; f.src = itemArt(id); f.style.setProperty('--fx', `${r.left + r.width / 2 - y.left - y.width / 2}px`); f.style.setProperty('--fy', `${r.top - y.top - y.height * 0.55}px`); f.style.animationDelay = `${i * 0.13}s, ${0.42 + i * 0.13}s`; f.style.marginLeft = `${-29 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 20}px`; fx.appendChild(f); setTimeout(() => f.remove(), 1500); }
  }
  // 다 먹었다: 얼마나 자랐는지, 얼마나 친해졌는지 알려 준다. quiet: 먹는 중에 다른 포켓몬이나 다른 칸으로 가거나 창을 닫았다(보여 주기만 건너뛴다)
  ate(quiet = false) {
    const g = this.g, s = this.state, m = this.meal; if (!m) return; clearTimeout(m.t); this.meal = null; const o = s.owned.find((x) => x.uid === m.uid), show = !quiet && this.isOpen && this.uid === m.uid; if (!o) return;
    if (!m.lv) { if (show) this.happy(m.hearts, m.best ? '제일 좋아하는 열매래요! 😍' : '냠냠, 맛있게 먹었어요!'); g._award({}); return; }
    if (m.uid === s.activeUid) { g.refreshAllyName(o); g.setAllyXp(); g.refreshTransformBtn(); } if (o.lv === m.lv) { if (show) { this.pose('joy'); sfx.cue('happy'); this.say('냠냠! 경험치가 올랐어요!'); this.draw(); } return; }
    if (show) { const now = g.skill.kit(o), x = fresh(now.fin, m.was.fin)[0] || fresh(now.atk, m.was.atk)[0], t = g.transformFor(o); this.cheer(`레벨 ${o.lv}${C.josa(`Lv.${o.lv}`, '이', '가').slice(`Lv.${o.lv}`.length)} 됐어요!`, [x && `새 기술 ${C.josa(x.name, '을', '를')} 배웠어요!`, t && !m.can && (t.kind === 'evolve' ? '이제 진화할 수 있어요!' : `${C.josa(t.label, '을', '를')} 할 수 있어요!`)]); }
    if (Math.random() < 0.45) g._grantSticker(1); g._award({});
  }
  // 진화한다. 하얗게 빛나다가 새 모습이 된다
  evolve() {
    const g = this.g, s = this.state, o = this.o, t = o && g.transformFor(o), uid = this.uid; if (!t || t.kind !== 'evolve' || this.busy) return; if (g.boss.on) { this.say('보스 배틀이 끝나면 진화해요!'); return; } this.ate(true);
    const from = g.displayDef(o), was = g.skill.kit(o), next = C.evolveDef(o.subject, o.speciesId); o.speciesId = next.id; s.dexSeen[next.id] = true; if (o.shiny) g.markShiny(next.id); g.skill.turn[uid] = null; storage.save(s);
    this.busy = true; this.done++; this.say(`오잉? ${from.name}의 모습이…!`); this.pose('evo'); sfx.cue('learn'); $('care-grow').firstElementChild.classList.add('off');
    setTimeout(() => {
      this.busy = false; if (uid === s.activeUid) { const hp = g.allyHP; g.setActiveAlly(hp > 0 ? hp : 100); } if (this.isOpen && this.uid === uid) { const now = g.skill.kit(o), m = fresh(now.fin, was.fin)[0] || fresh(now.atk, was.atk)[0]; this.cheer(`축하해요! ${C.josa(next.name, '으로', '로')} 진화했어요!`, [m && `새 기술 ${C.josa(m.name, '을', '를')} 배웠어요!`]); } g._award({ evolved: true });
    }, 2100);
  }
  // 자랐다! 반짝이고, 소식을 말풍선에 차례로 띄우고(more: 이어서 알릴 것) 읽어 준다
  cheer(text, more = []) {
    const r = $('care-yard').getBoundingClientRect(), uid = this.uid, rest = more.filter(Boolean); this.draw(); this.pose('joy'); this.say(text); rest.forEach((t, i) => setTimeout(() => { if (this.isOpen && this.uid === uid && !this.busy && !this.meal && this.tab === 'grow') this.say(t); }, 2400 * (i + 1))); sfx.fanfare(); for (let i = 0; i < 14; i++) setTimeout(() => { if (this.isOpen) this.puff(r.left + r.width * (0.2 + Math.random() * 0.6), r.top + r.height * (0.3 + Math.random() * 0.45), any(['✨', '⭐', '🎉', '🌟'])); }, i * 60);
    if (this.g.study.voice()) setTimeout(() => { if (this.isOpen) this.g.speakTeach([text, ...rest].join(' '), [text.replace(/(축하해요! ).+ 진화했어요!/, '$1포켓몬이 진화했어요!'), ...rest].join(' ')); }, 700);
  }

  // ---- 쓰다듬기 ----------------------------------------------------------------
  rub(x, y) {
    const o = this.o; if (!o || this.busy || this.meal || !this.isOpen) return; this.joy++; this.puff(x, y, this.joy % 3 ? '💗' : any(['✨', '🎵', '💕'])); this.pose('pet'); sfx.cue('pet', this.joy / TICKS);
    if (this.joy === Math.round(TICKS / 2)) this.say(any(PURR)); const bar = $('care-pets').querySelector('span i'); if (bar) bar.style.width = `${(this.joy / TICKS) * 100}%`; if (this.joy < TICKS) return;
    // 기분이 좋아졌다!
    this.joy = 0; const s = this.state, c = this.today(o), more = c.p < PETS; let up = 0; if (more) { c.p++; up = this.add(o, PET); s.pets = (s.pets || 0) + 1; this.done++; this.g.mission.hit('care'); } storage.save(s); this.happy(up, more ? '기분이 아주 좋아졌어요!' : '행복해해요! 하트는 내일 또 자라요.'); if (more) this.g._award({});
  }
  feed(id, btn) {
    const o = this.o, s = this.state; if (!o || this.busy) return; const c = this.today(o); if (c.e >= EATS) { sfx.tap(); this.say('배가 불러요. 내일 또 주세요!'); return; } if (!takeItem(s, id)) { sfx.tap(); this.say(`${C.josa(itemById(id).name, '이', '가')} 없어요. 배틀에서 찾을 수 있어요!`); return; }
    c.e++; const best = likes(o) === id, m = this.meal || { uid: o.uid, hearts: 0 }; m.hearts = this.add(o, best ? LIKE : EAT) || m.hearts; m.best = m.best || best; this.done++; storage.save(s); this.eat(m, id, 1, btn); this.draw();
  }
  // 통통 뛰며 좋아한다. up: 새로 찬 하트 수
  happy(up, text) {
    const r = $('care-yard').getBoundingClientRect(); this.pose('joy'); this.say(up ? `하트가 ${up}개가 되었어요! ${up === ENDURE_FROM ? '이제 배틀에서 가끔 버텨요!' : up === 5 ? '최고의 단짝이에요!' : `우리는 ${TITLES[up]}!`}` : text); if (up) sfx.fanfare(); else sfx.cue('happy');
    for (let i = 0; i < (up ? 16 : 7); i++) setTimeout(() => { if (this.isOpen) this.puff(r.left + r.width * (0.24 + Math.random() * 0.52), r.top + r.height * (0.34 + Math.random() * 0.4), any(up ? ['💗', '💖', '✨', '🎉'] : ['💗', '💕'])); }, i * 55);
    this.draw();
  }
  puff(x, y, ch) { const box = $('care-fx'), r = box.getBoundingClientRect(), el = document.createElement('i'); if (box.childElementCount > 26) box.firstChild.remove(); el.textContent = ch; el.style.left = `${x - r.left}px`; el.style.top = `${y - r.top}px`; el.style.setProperty('--dx', `${(Math.random() * 50 - 25).toFixed(0)}px`); box.appendChild(el); setTimeout(() => el.remove(), 1000); }

  // ---- 하루에 한 번, 배틀 사이에 놀고 싶어 한다 --------------------------------------------
  hold(then) {
    const g = this.g, s = this.state, foe = g.enemy, day = dayKey(), o = this.state.owned.find((x) => x.uid === g.swap.leadUid) || g.activeOwned(); if (!foe || this.seen === foe) return false; this.seen = foe; this.fights++;
    if (this.fights < WAIT || s.careDay === day || !o || (s.totalCorrect || 0) < 15) return false; s.careDay = day; storage.save(s); if (this.today(o).p) return false; this.open(o.uid, then); return true;      // 오늘 벌써 놀았으면 부르지 않는다
  }
}
