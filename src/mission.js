// 오늘의 미션: 작은 목표 세 개와 상품, 모두 이루면 선물 상자. 종류와 뽑는 규칙은 data/missions.js.
//  - 저장: state.mission { day 만든 날, list: [{ k 종류, need, n, gift: [아이템, 개수], ok }], box 상자를 열었는지 } / state.missionWins 이룬 미션 수 / state.missionDays 셋을 모두 이룬 날 수
//  - 상품은 이룬 순간에 바로 가방에 넣고 저장한다 → 창을 안 열거나 도중에 꺼도 잃지 않는다. 상자는 여는 순간에 저장한다.
//  - 날짜가 바뀌면 새 미션을 받는다. 다 이루고 아직 안 연 상자가 있으면 상자부터 연다.
import * as C from './creatures.js';
import { artOf, artUrl } from './data/dex.js';
import { addItem, itemById } from './data/items.js';
import { itemImg } from './data/itemart.js';
import { BOX, BOX_LUCK, KINDS, LURE, LURE_WEAK, START, boxUrl, goodMission, homesOf, newMissions, textOf, wildOf } from './data/missions.js';
import { dayKey } from './analytics.js';
import { fights } from './plan.js';
import { rarityColor, rarityLabel } from './stickers.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const gift = ([id, n]) => `${itemById(id).name}${n > 1 ? ` ×${n}` : ''}`;

export class Mission {
  constructor(game) {
    this.g = game;
    this.after = null;               // 창을 닫으면 이어서 할 일(배틀 사이에 저절로 열렸을 때)
    this.news = null;                // 다음 문제를 낼 때 미션 단추가 보여 줄 말
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('mission-chip', () => { sfx.tap(); this.open(); }); on('mission-go', () => { sfx.tap(); this.close(); }); on('mission-x', () => { sfx.tap(); this.close(); });
    this.chip();
  }
  get state() { return this.g.state; }
  get now() { return goodMission(this.state.mission); }
  get ready() { const m = this.now; return !!m && !m.box && m.list.every((x) => x.ok); }        // 다 이루고 상자를 아직 안 열었다
  // 아직 안 이룬 미션 가운데 이 종류
  left(k) { const m = this.now; return m ? m.list.find((x) => x.k === k && !x.ok) : null; }

  // ---- 새 미션 받기 -------------------------------------------------------------
  // 오늘 미션이 아직 없으면 만든다
  fresh() {
    const s = this.state, today = dayKey(), m = this.now, d = this.g.activeDef(); if ((s.totalCorrect || 0) < START || this.ready || (m && m.day === today)) return false;
    s.mission = { day: today, list: newMissions(s, (d && d.type) || 'normal', fights(s).max) }; storage.save(s); this.news = null; this.chip(); return true;
  }
  // 게임을 시작할 때. busy: 이어 할 배틀이 있다(상자는 그 배틀이 끝난 다음에)
  gift(done, busy) {
    if (this.ready && !busy) { this.box(() => this.gift(done)); return; }
    if (this.g.egg.gave) { this.g.egg.gave = false; if (!this.now) { done(); return; } }        // 방금 첫 알을 받았으면 미션 소개는 첫 배틀이 끝난 다음에(창이 줄줄이 뜨지 않게)
    if (this.fresh()) this.open(done, true); else done();
  }
  // 배틀이 끝나고 다음 배틀로 가기 전에 부른다
  hold(then) {
    if (this.ready) { this.box(then); return true; }
    if (this.fresh()) { this.open(then, true); return true; }
    return false;
  }

  // ---- 세기 -------------------------------------------------------------------
  // 미션에 해당하는 일을 했다. tag: 타입이나 과목. 저장은 부른 쪽에서 한다(이룬 순간에는 여기서 바로)
  hit(kind, n = 1, tag = null) {
    const m = this.now; if (!m) return;
    for (const x of m.list) {
      if (x.ok || x.k !== kind || (x.t && x.t !== tag) || (x.s && x.s !== tag)) continue;
      const was = x.n; x.n = Math.min(x.need, kind === 'combo' ? n : x.n + n); if (x.n >= x.need) this.done(x); else if (x.n > was) this.news = { say: KINDS[x.k].say(x) };
    }
    this.chip();
  }
  right(subject) { this.hit('right'); this.hit('subject', 1, subject); }
  caught(def, first) { this.hit('catch'); this.hit('type', 1, def.type); if (first) this.hit('new'); }
  done(x) {
    const s = this.state, g = this.g, [id, n] = x.gift; x.ok = 1; addItem(s, id, n); s.missionWins = (s.missionWins || 0) + 1; if (this.ready) s.missionDays = (s.missionDays || 0) + 1; storage.save(s);
    this.news = { say: this.ready ? '선물 상자!' : '미션 성공!', big: true }; g.bag.badge(); g._enqueueToast({ icon: itemImg(id), title: `🎯 ${textOf(x)} 성공!`, name: `${gift(x.gift)} 받았다!`, color: '#7dffae' }); g._award({});
  }

  // ---- 문제창 위의 단추 ------------------------------------------------------------
  chip() {
    const el = $('mission-chip'), m = this.now; if (!el) return; el.classList.toggle('hidden', !m || !!m.box); if (!m) return; const n = m.list.filter((x) => x.ok).length;
    el.textContent = this.ready ? '🎁' : `🎯 ${n}/3`; el.classList.toggle('soon', this.ready); el.setAttribute('aria-label', this.ready ? '오늘의 미션을 모두 이뤘어요. 배틀이 끝나면 상자를 열어요' : `오늘의 미션 세 개 중 ${n}개 이뤘어요`);
  }
  // 새 문제가 나왔다: 진행된 것이 있으면 말풍선으로 알려 준다. quiet: 알이 먼저 말하고 있다
  show(quiet) {
    const el = $('mission-chip'), m = this.news; this.news = null; if (!m || !el) return; el.dataset.say = quiet ? '' : m.say; el.classList.remove('warm', 'crack'); void el.offsetWidth; el.classList.add(m.say && !quiet ? 'crack' : 'warm');
  }

  // ---- 야생 포켓몬 ----------------------------------------------------------------
  // 남은 미션에 맞는 타입을 가끔 부른다(없으면 null → 보통대로)
  lure(rnd = Math.random) {
    const t = this.left('type'), d = this.g.activeDef(), r = rnd(); if (t && r < LURE) return t.t; if (!d || !this.left('super') || r < (t ? LURE : 0) || r >= (t ? LURE : 0) + LURE_WEAK) return null;
    const weak = [...new Set(wildOf(this.state.currentSubject).map((w) => w.type))].filter((x) => C.effectiveness(d.type, x) >= 2); return weak.length ? weak[Math.floor(rnd() * weak.length)] : null;
  }
  wants(def) { const t = this.left('type'); return !!t && t.t === def.type; }

  // ---- 창 ---------------------------------------------------------------------
  // hello: 오늘 미션을 새로 받았다(읽어 주고, 닫으면 then으로 이어 간다)
  open(then = null, hello = false) {
    const m = this.now; if (!m) { if (then) then(); return; } this.after = then; const s = this.state, days = s.missionDays || 0, combo = this.g.bag.combo;
    $('mission-body').innerHTML = `${hello ? `<p class="ms-hi">${s.missionWins ? '새로운 미션이 도착했어요!' : '오박사님이 미션을 보냈어요!<br> 하나 이룰 때마다 선물을 받아요.'}</p>` : ''}${m.list.map((x) => { const n = x.ok ? x.need : x.k === 'combo' ? Math.min(x.need, combo) : x.n; return `<div class="ms-row${x.ok ? ' ok' : ''}"><span class="ms-ic">${KINDS[x.k].icon(x)}</span><div><b>${textOf(x).replace(/^📝 /, '')}</b>${this.hint(x)}<div class="ms-bar"><i style="width:${(n / x.need) * 100}%"></i><em>${n} / ${x.need}</em></div></div><span class="ms-gift">${itemImg(x.gift[0])}<small>${gift(x.gift)}</small></span></div>`; }).join('')}
      <div class="ms-box${this.ready ? ' ok' : ''}"><img src="${boxUrl(false)}" alt="" /><span>${this.ready ? '<b>세 개 모두 성공!</b>배틀이 끝나면 상자를 열어요' : `세 개를 모두 이루면<br> <b>선물 상자</b>를 열어요!`}${days ? `<small>모두 이룬 날 ${days}일</small>` : ''}</span></div>${!hello && this.g.boss.hint ? `<p class="ms-boss">👑 ${this.g.boss.hint}</p>` : ''}`;
    const go = $('mission-go'); go.textContent = hello ? '좋아, 해 보자! ▶' : '닫기'; go.className = hello ? 'big-action' : 'close-btn'; $('mission-x').classList.toggle('hidden', hello); this.up();
    if (hello && !sfx.isMuted()) { const t = `오늘의 미션! ${m.list.map(textOf).join('. ').replace(/📝 /g, '')}. 세 개를 모두 이루면 선물 상자를 열어요!`; setTimeout(() => { if (!$('mission-modal').classList.contains('hidden')) this.g.speakTeach(t); }, 240); }
  }
  // 할 일 아래에 붙는 도움말: 타입은 그 타입 친구들의 그림으로, 나머지는 어디서 하는지
  hint(x) {
    if (x.ok) return '';
    if (x.k === 'type') { const sub = this.state.currentSubject, w = wildOf(sub).filter((e) => e.type === x.t).sort((a, b) => (a.stage || 1) - (b.stage || 1)); return w.length ? `<span class="ms-who">${w.slice(0, 4).map((e) => `<img src="${artUrl(artOf(C.getCreatureDef(e.subject, e.id)))}" alt="${e.name}" />`).join('')}</span>` : `<small>${homesOf(x.t).map((h) => `${h.region}(${h.label.split(' ')[0]})`).join(' · ')}에서 만나요</small>`; }
    if (x.k === 'subject') return `<small>🗺️ 단추로 ${C.SUBJECTS.find((s) => s.key === x.s).region}지방에 가요</small>`;
    const t = { review: '위쪽 📝 단추를 눌러요', power: '💥 단추를 누르고 어려운 문제를 맞혀요', super: '상대가 약한 타입으로 공격해요. 🔄 교체도 좋아요', berry: '볼을 던지기 전에 🎒 가방에서 줘요', care: '🎒 가방의 포켓몬 → 💗 돌보기' }[x.k]; return t ? `<small>${t}</small>` : '';
  }
  up(box) { const m = $('mission-modal'), b = m.querySelector('.modal-box'); m.classList.toggle('box', !!box); m.classList.remove('hidden'); if (b) b.scrollTop = 0; }
  close() { const f = this.after; this.after = null; try { window.speechSynthesis.cancel(); } catch { /* 소리 없는 기기 */ } $('mission-modal').classList.add('hidden'); if (f) f(); }
  stop() { this.after = null; }        // 다른 지방으로 갔다(창은 게임이 닫는다)

  // ---- 선물 상자 -----------------------------------------------------------------
  box(then) {
    const g = this.g, m = this.now; this.after = then; g.locked = true;
    $('mission-body').innerHTML = `<p class="ms-hi">오늘의 미션을 모두 이뤘어요! 🎉</p><button id="ms-open" class="ms-open" aria-label="선물 상자 열기"><img src="${boxUrl(false)}" alt="" /><span>상자를 눌러 봐 👆</span></button>`; const go = $('mission-go'); go.textContent = '좋아! ▶'; go.className = 'big-action hidden'; $('mission-x').classList.add('hidden'); this.up(true); sfx.cue('loot', 2);
    const el = $('ms-open'); el.onclick = () => {
      if (el.disabled) return; el.disabled = true; const s = this.state, x = BOX[Math.floor(Math.random() * BOX.length)]; m.box = 1; addItem(s, x[0], x[1]); const st = g._grantSticker(BOX_LUCK, true); storage.save(s); g.bag.badge(); this.chip();
      el.classList.add('open'); el.querySelector('img').src = boxUrl(true); el.querySelector('span').textContent = ''; sfx.fanfare(); g._award({});
      el.insertAdjacentHTML('afterend', `<div class="ms-got"><div class="ms-prize"><div class="item-cell" style="--rc:${rarityColor(itemById(x[0]).rarity)}">${itemImg(x[0])}<span>${itemById(x[0]).name}</span><b>×${x[1]}</b></div><div class="item-cell" style="--rc:${rarityColor(st.rarity)}"><i>${st.emoji}</i><span>${st.name}</span><b>${rarityLabel(st.rarity)} 스티커</b></div></div><p class="ms-days">모두 이룬 날 <b>${s.missionDays || 1}일</b><br>내일 또 새 미션이 와요!</p></div>`);
      go.classList.remove('hidden');
    };
  }
}
