// 포켓몬 돌보기: 쓰다듬고 열매를 주면 하트가 늘고, 하트가 3개부터는 배틀에서 쓰러질 공격을 가끔 버틴다. 숫자와 그림은 data/care.js.
//  - 저장: owned[].heart 친밀도 0~100 / owned[].care { d 날짜, p 그날 쓰다듬은 횟수, e 그날 먹은 열매 } / state.pets 지금까지 쓰다듬은 횟수 / state.careDay 놀고 싶어 한다고 알린 날
//  - 배틀마다 한 번 버틴 것은 foe.endured에 적힌다(keep.js가 배틀과 함께 저장).
import * as C from './creatures.js';
import { artOf, artUrl } from './data/dex.js';
import { BERRIES, EAT, EATS, ENDURE_FROM, HEARTS, HELLO, LEFT, LIKE, PET, PETS, PURR, TICKS, TITLES, TOP, WON, enduring, heartOf, heartsOf, likes, row, timeOf, yardUrl } from './data/care.js';
import { countOf, itemById, takeItem } from './data/items.js';
import { itemImg } from './data/itemart.js';
import { dayKey } from './analytics.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id), any = (l) => l[Math.floor(Math.random() * l.length)];
const STEP = 32;                     // 이만큼(px) 문지를 때마다 한 번 쓰다듬은 것
const WAIT = 3;                      // 하루에 한 번, 이만큼 배틀한 뒤에 놀고 싶어 한다
const FRIENDS = 40;                  // 아래에 늘어놓는 친구 수

export class Care {
  constructor(game) {
    this.g = game;
    this.uid = null; this.after = null; this.joy = 0; this.done = 0; this.fights = 0; this.seen = null; this.at = null; this.t0 = 0; this.busy = false;
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('care-btn', (e) => { e.stopPropagation(); sfx.tap(); this.open(); }); on('lead-care', () => { sfx.tap(); this.open(this.g.swap.leadUid); }); on('care-go', () => { sfx.tap(); this.close(); }); on('care-x', () => { sfx.tap(); this.close(); });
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
  // then: 배틀 사이에 저절로 열렸을 때 닫으면 이어서 할 일
  open(uid = null, then = null) {
    const g = this.g, o = this.state.owned.find((x) => x.uid === uid) || g.activeOwned(); if (!o) { if (then) then(); return; }
    this.uid = o.uid; this.after = then; this.joy = 0; this.done = 0; this.busy = false; this.t0 = performance.now(); const h = new Date().getHours(), t = timeOf(h), y = $('care-yard');
    y.className = t; y.style.backgroundImage = `url("${yardUrl(t)}")`; $('care-modal').classList.remove('hidden'); const b = $('care-modal').querySelector('.modal-box'); if (b) b.scrollTop = 0; this.draw(); this.greet(!!then);
  }
  greet(want) {
    const o = this.o, d = this.g.displayDef(o), n = heartsOf(o), night = $('care-yard').className === 'night'; $('care-fx').innerHTML = ''; this.pose('hop');
    this.say(want ? `${C.josa(d.name, '이', '가')} 놀고 싶대요! 쓰다듬어 줄까요? 👆` : this.tired(o) ? '오늘은 실컷 놀았어요. 내일 또 놀아요!' : night ? '하암… 조금 졸린가 봐요.' : HELLO[n]);
  }
  tired(o) { const c = this.today(o); return c.p >= PETS && c.e >= EATS; }
  say(text) { const el = $('care-say'); el.textContent = text; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  pose(name) { const el = $('care-mon'); el.classList.remove('hop', 'pet', 'eat', 'joy'); void el.offsetWidth; if (name) el.classList.add(name); }
  lean(x) { const b = $('care-body'); if (x == null) { b.style.transform = ''; return; } const r = $('care-yard').getBoundingClientRect(), k = Math.max(-1, Math.min(1, ((x - r.left) / Math.max(1, r.width)) * 2 - 1)); b.style.transform = `translateX(${(k * 12).toFixed(1)}px) rotate(${(k * 5).toFixed(1)}deg)`; }
  draw() {
    const g = this.g, s = this.state, o = this.o, d = g.displayDef(o), n = heartsOf(o), c = this.today(o), v = heartOf(o), from = n ? HEARTS[n - 1] : 0, to = HEARTS[n] || TOP, best = n >= 5;
    const mon = $('care-mon'), src = artUrl(artOf(d)); if (mon.getAttribute('src') !== src) { mon.src = src; mon.alt = d.name; }
    $('care-info').innerHTML = `<h2>${d.name} <small>Lv.${o.lv}</small></h2><p class="care-hearts">${row(n)}<b>${TITLES[n]}</b></p><div class="care-bar"><i style="width:${best ? 100 : Math.max(3, ((v - from) / (to - from)) * 100)}%"></i><em>${best ? '하트가 가득해요!' : `다음 하트까지 ${to - v}`}</em></div>
      <p class="care-tip">🛡️ ${n >= ENDURE_FROM ? `배틀에서 쓰러질 때 <b>${Math.round(enduring(o) * 100)}%</b>로 버텨요!` : `하트가 <b>${ENDURE_FROM}개</b>가 되면 배틀에서 가끔 쓰러지지 않고 버텨요!`}</p>`;
    $('care-pets').innerHTML = `쓰다듬기 <b>${'●'.repeat(Math.min(PETS, c.p))}${'○'.repeat(Math.max(0, PETS - c.p))}</b><span><i style="width:${(this.joy / TICKS) * 100}%"></i></span>`;
    $('care-food').innerHTML = `<h3>열매 주기 <small>${c.e >= EATS ? '배가 불러요. 내일 또 주세요!' : `오늘 ${EATS - c.e}개 더 먹을 수 있어요`}</small></h3><div>${BERRIES.map((id) => { const k = countOf(s, id); return `<button data-id="${id}" class="${k && c.e < EATS ? '' : 'off'}">${itemImg(id)}<span>${itemById(id).name}</span><b>×${k}</b></button>`; }).join('')}</div>`;
    $('care-food').querySelectorAll('button').forEach((b) => { b.onclick = () => this.feed(b.dataset.id, b); });
    const lead = g.swap.leadUid, all = s.owned.map((x) => ({ x, d: g.displayDef(x) })).filter((y) => y.d).sort((a, b) => (b.x.uid === lead) - (a.x.uid === lead) || heartOf(b.x) - heartOf(a.x) || b.x.lv - a.x.lv).slice(0, FRIENDS);
    const box = $('care-row'), left = box.scrollLeft; box.classList.toggle('hidden', all.length < 2); box.innerHTML = all.map(({ x, d: e }) => `<button data-uid="${x.uid}" class="${x.uid === o.uid ? 'on' : ''}"><img src="${artUrl(artOf(e))}" alt="${e.name}" />${heartsOf(x) ? `<i>💗${heartsOf(x)}</i>` : ''}</button>`).join(''); box.scrollLeft = left;
    box.querySelectorAll('button').forEach((b) => { b.onclick = () => { if (+b.dataset.uid === this.uid) return; sfx.tap(); this.uid = +b.dataset.uid; this.joy = 0; this.draw(); this.greet(false); }; });
    const go = $('care-go'); go.textContent = this.after ? (this.done ? '좋아, 배틀하러 가자! ▶' : '다음에 놀자 ▶') : '닫기'; go.className = this.after && this.done ? 'big-action' : 'close-btn'; $('care-x').classList.toggle('hidden', !!this.after);
  }
  close() {
    const g = this.g, f = this.after; this.after = null; this.at = null; $('care-modal').classList.add('hidden'); if (g.qStart) g.qStart += performance.now() - this.t0;      // 돌보는 데 쓴 시간은 문제 푼 시간에서 뺀다
    if (!$('party-modal').classList.contains('hidden')) g.renderParty(); if (f) f();
  }
  stop() { this.after = null; this.at = null; }       // 다른 지방으로 갔다(창은 게임이 닫는다)

  // ---- 쓰다듬기 ----------------------------------------------------------------
  rub(x, y) {
    const o = this.o; if (!o || this.busy || !this.isOpen) return; this.joy++; this.puff(x, y, this.joy % 3 ? '💗' : any(['✨', '🎵', '💕'])); this.pose('pet'); sfx.cue('pet', this.joy / TICKS);
    if (this.joy === Math.round(TICKS / 2)) this.say(any(PURR)); const bar = $('care-pets').querySelector('span i'); if (bar) bar.style.width = `${(this.joy / TICKS) * 100}%`; if (this.joy < TICKS) return;
    // 기분이 좋아졌다!
    this.joy = 0; const s = this.state, c = this.today(o), more = c.p < PETS; let up = 0; if (more) { c.p++; up = this.add(o, PET); s.pets = (s.pets || 0) + 1; this.done++; this.g.mission.hit('care'); } storage.save(s); this.happy(up, more ? '기분이 아주 좋아졌어요!' : '행복해해요! 하트는 내일 또 자라요.'); if (more) this.g._award({});
  }
  feed(id, btn) {
    const o = this.o, s = this.state, c = this.today(o); if (this.busy) return; if (c.e >= EATS) { sfx.tap(); this.say('배가 불러요. 내일 또 주세요!'); return; } if (!takeItem(s, id)) { sfx.tap(); this.say(`${C.josa(itemById(id).name, '이', '가')} 없어요. 배틀에서 찾을 수 있어요!`); return; }
    c.e++; const best = likes(o) === id, up = this.add(o, best ? LIKE : EAT); this.done++; storage.save(s); this.busy = true; sfx.cue('eat');
    // 열매가 날아가 한 입씩 작아진다
    const f = document.createElement('img'), y = $('care-yard').getBoundingClientRect(), r = btn.getBoundingClientRect(); f.className = 'care-bite'; f.src = btn.querySelector('img').src; f.style.setProperty('--fx', `${r.left + r.width / 2 - y.left - y.width / 2}px`); f.style.setProperty('--fy', `${r.top - y.top - y.height * 0.55}px`); $('care-fx').appendChild(f); this.pose('eat');
    const uid = this.uid; setTimeout(() => { f.remove(); if (!this.isOpen || this.uid !== uid) { this.busy = false; return; } this.busy = false; this.happy(up, best ? '제일 좋아하는 열매래요! 😍' : '냠냠, 맛있게 먹었어요!'); this.g._award({}); }, 1250); this.draw();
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
