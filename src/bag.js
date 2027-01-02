// 가방: 아이템 찾기(확률) → 모으기 → 쓰기, 그리고 포획할 때 볼 고르기. 종류와 확률은 data/items.js 한 곳에 있다.
import {
  ITEMS, KINDS, FIND, RAZZ, BOOST, CALM, START_KIT, itemById, drawItem, rarityOdds, correctChance, ballMult,
  ensureBag, countOf, addItem, takeItem, kindsFound, ownedBalls, defaultBall,
} from './data/items.js';
import { itemImg } from './data/itemart.js';
import { ballLook } from './data/balls.js';
import { rarityColor, rarityLabel } from './stickers.js';
import { effectiveness, josa } from './creatures.js';
import { hasMotion, motionGranted, armThrow, disarmThrow } from './motion.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const RANK = ['common', 'rare', 'epic', 'legend'];
const pct = (v) => Math.round(v * 100);
const CANDY = new Set(['expcandy', 'rarecandy']);          // 돌보기 창의 '키우기'에서 먹인다(care.js). 배틀 중이 아니어도 된다
// 공부 선물 [아이템, 개수]. day: 오늘의 공부를 다 했을 때, week: 한 주에 도장 다섯 개를 모았을 때
const PRESENT = {
  day: [['great', 2], ['great', 2], ['razz', 2], ['quick', 2], ['timer', 2], ['ultra', 1], ['maxpotion', 1], ['revive', 1], ['xattack', 1], ['pinap', 1]],
  week: [['ultra', 3], ['great', 5], ['maxpotion', 2], ['revive', 2], ['quick', 3], ['timer', 3]],
};

export class Bag {
  constructor(game) {
    this.g = game; ensureBag(game.state);
    this.combo = 0;                       // 연속 정답(아이템을 찾을 확률이 올라간다)
    this.ball = null; this.sel = 'potion';
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('tab-item', () => { sfx.tap(); this.tab('item'); });
    on('tab-mon', () => { sfx.tap(); this.tab('mon'); });
    on('find-chip', () => { sfx.tap(); this.open('item'); const d = $('find-info'); if (d) { d.open = true; d.scrollIntoView(); } });
    on('quick-item', () => this.use(this.quick));
    on('razz-btn', () => this.use('razz'));
    this.badge();
  }
  get state() { return this.g.state; }
  has(id) { return countOf(this.state, id) > 0; }

  // ---- 찾기 -----------------------------------------------------------------
  // percent(%)로 찾아 보고, 찾으면 하나를 뽑아 가방에 넣고 화면에 보여 준다.
  // quiet: 화면 연출 없이 가방에만 넣는다(결과 창에서 따로 보여 줄 때)
  roll(percent, { lucky = false, side = 'enemy', quiet = false } = {}) {
    if (Math.random() * 100 >= percent) return null;
    const s = this.state, it = drawItem(Math.random, lucky), fresh = !s.itemsFound[it.id], rank = RANK.indexOf(it.rarity);
    addItem(s, it.id, it.n); storage.save(s); if (quiet) { this.badge(); return it; }
    this.g.hud.loot({ img: itemImg(it.id, ''), name: it.name + (it.n > 1 ? ` ×${it.n}` : ''), rank, color: rarityColor(it.rarity), fresh, side }, () => {
      sfx.cue('loot', rank); this.badge();
    }, () => this.g._award({}));          // 아이템 업적은 연출이 끝난 뒤에 알린다
    return it;
  }
  // 문제에 답했다 / 맞혀서 공격까지 끝났다 / 야생을 기절시켰다
  answered(correct, hard) { this.combo = correct ? this.combo + 1 : hard ? this.combo : 0; const f = this.g.enemy; if (f) f.used = (f.used || 0) + 1; }
  hit() { this.roll(correctChance(this.combo)); }
  won(foe) {
    foe.looted = true; this.g.mission.hit('win'); this.g.care.won(); this.g.boss.tick(); if (foe.boss) this.g.boss.won(foe); const lucky = !!foe.isLegendary; this.roll(foe.fainted ? FIND.winFaint : FIND.win, { lucky });
    if (foe.pinap) this.roll(100, { lucky });
  }

  // ---- 쓰기 -----------------------------------------------------------------
  // 지금 쓸 수 없는 까닭. 쓸 수 있으면 ''
  why(id) {
    const g = this.g, f = g.enemy, x = itemById(id), ko = !!f && f.energy <= 0;
    if (x.kind === 'ball') return '야생 포켓몬이 기절 직전일 때 골라서 던져요';
    if (id === 'revive') return '내 포켓몬이 쓰러질 때 저절로 써져요';
    if (!this.has(id)) return '지금은 하나도 없어요';
    if (CANDY.has(id)) return '';
    if (!f || (g.locked && !this.catching)) return '문제를 풀 차례에 쓸 수 있어요';
    if (f.trainer && x.kind === 'berry') return '야생 포켓몬에게만 줄 수 있어요';
    if (x.hp) return g.allyHP >= 100 ? '체력이 이미 가득해요' : '';
    if (id === 'razz') return f.razz ? '이미 라즈열매를 먹었어요' : '';
    if (ko && (x.kind === 'berry' || id === 'xattack')) return '다음 배틀에서 쓸 수 있어요';
    if (id === 'pinap') return f.pinap ? '이미 파인열매를 먹었어요' : '';
    if (id === 'xattack') return f.boost ? '이미 힘이 세졌어요' : '';
    return '';
  }

  use(id) {
    const g = this.g, f = g.enemy, x = itemById(id); if (!x || this.why(id)) return false;
    if (CANDY.has(id)) { sfx.tap(); $('party-modal').classList.add('hidden'); g.care.open(null, null, { tab: 'grow' }); return true; } if (!takeItem(this.state, id)) return false;
    const foe = josa(f.def.name, '이', '가'), say = (t, c, d = 1500) => g.showMessage(t, c, d); $('party-modal').classList.add('hidden'); sfx.tap();
    if (x.hp) this.heal(x.hp, x.hp >= 60);                                          // 체력바가 차오르고 +숫자가 뜬다(메시지는 체력바를 가려서 띄우지 않는다)
    else if (id === 'razz') { f.razz = true; g.scene.useItem('love'); say(`${foe} 라즈열매를 먹었다! 더 잘 잡혀요!`, '#ff9ab8', 1700); }
    else if (id === 'nanab') { f.turnsLeft += CALM; f.maxTurns += CALM; g.setEnemyTurns(); g.scene.useItem('calm'); say(`${foe} 얌전해졌다! 남은 기회 +${CALM}`, '#d9b8ff', 1700); }
    else if (id === 'pinap') { f.pinap = true; g.scene.useItem('lucky'); say('파인열매! 이기면 아이템을 하나 더 찾아요!', '#ffe14d', 1700); }
    else if (id === 'xattack') { f.boost = BOOST; g.scene.useItem('power'); say('플러스파워! 이번 배틀 공격이 세졌다!', '#ffb14a', 1700); }
    if (x.kind === 'berry') g.mission.hit('berry');
    storage.save(this.state); this.refresh(); if (this.catching) this.drawDock(); this.spent(id);
    return true;
  }
  // 방금 쓴 것이 몇 개 남았는지 가방 단추 밑에 잠깐 보여 준다
  spent(id) { this.g.hud.spent(itemImg(id, ''), itemById(id).name, countOf(this.state, id)); }
  heal(hp, big = false) { const g = this.g, before = g.allyHP; g.allyHP = Math.min(100, before + hp); g.hud.heal(g.allyHP / 100, g.allyHP - before); g.scene.useItem('heal', big); }
  // 내 포켓몬이 쓰러지는 순간: 기력의조각이 있으면 저절로 써서 버틴다(쓰러지지 않은 것으로 친다)
  revive() {
    if (!takeItem(this.state, 'revive')) return false;
    const g = this.g; g.allyHP = 100; g.hud.heal(1, 100); g.scene.useItem('revive'); g.showMessage('기력의조각! 쓰러지지 않고 버텼다!', '#ffe27a', 1700); storage.save(this.state); this.spent('revive'); return true;
  }

  // ---- 포획: 볼 고르기 ---------------------------------------------------------
  get catching() { const d = $('catch-dock'); return !!d && !d.classList.contains('hidden'); }
  // 이 볼을 지금 던지면 잡힐 확률(0~1)
  chance(id) {
    const f = this.g.enemy; if (id === 'master') return 1;
    return Math.min(0.98, this.g.catchChance(f) * ballMult(id, { first: !f.thrown, type: f.def.type, used: f.used || 0 }) * (f.razz ? RAZZ : 1));
  }
  openCatch() {
    const s = this.state, f = this.g.enemy;
    if (!ownedBalls(s).length) { addItem(s, 'poke', 3); storage.save(s); this.g.showMessage('오박사님이 몬스터볼 3개를 보내 줬어!', '#ffd23f', 2000); }
    if (!this.has(this.ball) || !f.thrown || this.ball === 'quick') this.ball = this.firstBall();
    $('catch-btn').classList.remove('hidden'); $('catch-dock').classList.remove('hidden'); this.drawDock(); this.refresh();
    $('ball-row').scrollLeft = 0;
    if (hasMotion()) armThrow(() => { if (document.querySelector('.modal:not(.hidden)')) return; this.g.showMessage('📱 휙! 던졌다!', '#ffd23f', 800); this.g.throwBall(); });
  }
  // 처음에 골라져 있을 볼: 보통은 가장 흔한 볼(귀한 볼을 저절로 쓰지 않게), 전설이면 가장 잘 잡히는 볼. 마스터볼은 직접 고를 때만.
  firstBall() {
    const own = ownedBalls(this.state).map((x) => x.id).filter((id) => id !== 'master');
    return this.g.enemy.isLegendary && own.length ? own.reduce((a, b) => (this.chance(b) > this.chance(a) ? b : a)) : defaultBall(this.state);
  }
  closeCatch() { disarmThrow(); $('catch-btn').classList.add('hidden'); $('catch-dock').classList.add('hidden'); }
  drawDock() {
    const f = this.g.enemy, row = $('ball-row'), at = row.scrollLeft;
    row.innerHTML = ownedBalls(this.state).map((x) => {
      const c = this.chance(x.id), lv = c >= 0.6 ? 'hi' : c >= 0.3 ? 'mid' : 'low';
      return `<button class="ball" data-id="${x.id}">${itemImg(x.id)}<i>×${countOf(this.state, x.id)}</i><span>${x.name}</span><b class="${lv}">${pct(c)}%</b></button>`;
    }).join('');
    row.scrollLeft = at;
    row.querySelectorAll('.ball').forEach((b) => { b.onclick = () => { sfx.tap(); this.ball = b.dataset.id; this.pick(); }; }); this.pick();
    const rz = $('razz-btn'), n = countOf(this.state, 'razz'); rz.classList.toggle('hidden', !n && !f.razz); rz.disabled = !!f.razz;
    rz.innerHTML = `${itemImg('razz')}<span>${f.razz ? '잘 잡혀요!' : '열매 주기'}<b>${n}개${f.razz ? ' 남음' : ''}</b></span>`;      // 이 자리의 숫자는 언제나 개수다(몇 배 잘 잡히는지는 볼마다 적힌 %로 보인다)
    this.g.hud.layout();
  }
  pick() {
    const f = this.g.enemy; $('ball-row').querySelectorAll('.ball').forEach((b) => b.classList.toggle('on', b.dataset.id === this.ball));
    $('catch-btn').innerHTML = `${itemById(this.ball).name} 던지기!<small>기회 ${f.throwsLeft}번${motionGranted() ? ' · 📱 휙 던져도 돼요' : ''}</small>`;
  }
  // 고른 볼을 하나 꺼낸다 → { id, name, chance, look }
  takeBall() {
    const id = this.has(this.ball) ? this.ball : defaultBall(this.state), f = this.g.enemy; if (!id) return null;
    const out = { id, name: itemById(id).name, chance: this.chance(id), look: ballLook(id) }; takeItem(this.state, id); f.thrown = (f.thrown || 0) + 1; f.razz = false; this.spent(id); return out;       // 저장은 결과까지 정한 뒤 throwBall에서
  }

  // ---- 문제 푸는 동안의 작은 도우미 ------------------------------------------------
  // 이번 문제를 맞히면 아이템을 찾을 확률 + 지금 쓰면 좋은 아이템 하나
  refresh() {
    const chip = $('find-chip'); if (chip) chip.innerHTML = `${this.combo > 1 ? `<b>🔥${this.combo}</b>` : ''}🎁 ${correctChance(this.combo + 1)}%`;
    const id = (this.quick = this.suggest()), el = $('quick-item');
    if (el) { el.classList.toggle('hidden', !id); if (id) el.innerHTML = `${itemImg(id)}<i>×${countOf(this.state, id)}</i><span>${id === 'nanab' ? '붙잡기' : id === 'xattack' ? '힘내기' : '회복'}</span>`; }
    if (!$('party-modal').classList.contains('hidden')) this.detail();
  }
  suggest() {
    const g = this.g, f = g.enemy; if (!f || f.energy <= 0 || g.locked) return null;
    if (g.allyHP <= 60) {                                                          // 모자란 만큼을 채우는 가장 작은 약, 없으면 가장 센 약
      const own = ['potion', 'superpotion', 'maxpotion'].filter((id) => this.has(id)), id = own.find((k) => itemById(k).hp >= 100 - g.allyHP) || own.pop(); if (id) return id;
    }
    if (f.turnsLeft <= 3 && !f.trainer && this.has('nanab')) return 'nanab';
    const me = g.activeDef(); if (this.has('xattack') && !f.boost && (f.isLegendary || (me && effectiveness(me.type, f.def.type) < 1))) return 'xattack';
    return null;
  }

  // ---- 가방 화면 -------------------------------------------------------------
  badge() { const b = $('bag-badge'), n = kindsFound(this.state) - (this.state.bagSeen || 0); if (b) { b.textContent = n; b.classList.toggle('hidden', n <= 0); } }
  open(tab) {
    $('party-modal').classList.remove('hidden');
    this.tab(tab || (kindsFound(this.state) > (this.state.bagSeen || 0) ? 'item' : this._tab || 'mon'));     // 새로 찾은 종류가 있으면 아이템부터
  }
  tab(t) {
    this._tab = t; for (const k of ['item', 'mon']) { $('tab-' + k).classList.toggle('active', k === t); $('bag-' + k).classList.toggle('hidden', k !== t); }
    const box = $('party-modal').querySelector('.modal-box'); if (box) box.scrollTop = 0;
    if (t === 'item') { this.state.bagSeen = kindsFound(this.state); storage.save(this.state); this.badge(); this.render(); } else this.g.renderParty();
  }
  render() {
    const s = this.state; $('bag-count').innerHTML = `찾은 종류 <b>${kindsFound(s)}</b> / ${ITEMS.length}`;
    const cell = (x) => { const n = countOf(s, x.id), known = !!s.itemsFound[x.id]; return `<button class="item-cell${known ? (n ? '' : ' none') : ' secret'}" data-id="${x.id}" style="--rc:${rarityColor(x.rarity)}">${itemImg(x.id)}<span>${known ? x.name : '???'}</span>${known ? `<b>×${n}</b>` : ''}</button>`; };
    const grid = $('bag-grid'); grid.innerHTML = KINDS.map(([k, label]) => `<h3>${label}</h3><div class="item-grid">${ITEMS.filter((x) => x.kind === k).map(cell).join('')}</div>`).join('');
    grid.querySelectorAll('.item-cell').forEach((b) => { b.onclick = () => { sfx.tap(); this.sel = b.dataset.id; this.detail(); }; }); this.detail(); this.odds();
  }
  detail() {
    const x = itemById(this.sel), known = !!this.state.itemsFound[x.id], why = known ? this.why(x.id) : '아직 찾지 못한 아이템이에요', auto = x.kind === 'ball' || x.id === 'revive';
    $('bag-grid').querySelectorAll('.item-cell').forEach((b) => b.classList.toggle('on', b.dataset.id === x.id));
    const el = $('bag-detail'); el.style.setProperty('--rc', rarityColor(x.rarity));
    el.innerHTML = `<div class="it-pic${known ? '' : ' secret'}">${itemImg(x.id)}</div><div class="it-tx"><b>${known ? x.name : '???'}</b><em>${rarityLabel(x.rarity)} · 나올 확률 ${x.p}%</em><p>${known ? x.desc : why}</p>${known && why ? `<small>${why}</small>` : ''}</div>${known && !auto ? `<button class="use-btn"${why ? ' disabled' : ''}>${CANDY.has(x.id) ? '먹이기' : '쓰기'}</button>` : ''}`;
    const b = el.querySelector('.use-btn'); if (b) b.onclick = () => this.use(x.id);
  }
  // 확률 설명(실제 뽑기와 같은 숫자)
  odds() {
    const up = []; for (let i = 2; !up.length || up[up.length - 1] < FIND.correctMax; i++) up.push(correctChance(i));
    const row = (t, v) => `<div><span>${t}</span><b>${v}</b></div>`, o = rarityOdds();
    $('find-odds').innerHTML = row('✏️ 문제를 맞히면', FIND.correct + '%') + row('🔥 연속으로 맞힐수록', up.join(' → ') + '%') + row('🏆 배틀에서 이기면', FIND.win + '%') + row('💫 내 포켓몬이 쓰러졌던 배틀은', FIND.winFaint + '%')
      + row('🔥 우두머리를 이겨 단원을 통과하면', '100%') + row('🕹️ 미니게임에 성공하면', FIND.minigame + '%') + row('🎓 포켓몬 퀴즈를 한 번에 맞히면(다섯 문제 한 판은 넷 이상)', FIND.quiz + '%')
      + `<p>아이템을 100번 찾으면 이만큼 나와요</p><div class="odds-bar">${RANK.map((r) => `<i style="flex:${Math.max(6, o[r])};background:${rarityColor(r)}">${o[r]}</i>`).join('')}</div><div class="odds-key">${RANK.map((r) => `<span style="--rc:${rarityColor(r)}">${rarityLabel(r)} ${o[r]}%</span>`).join('')}</div>`
      + '<p>전설의 포켓몬을 이기거나 우두머리를 한 문제도 안 틀리고 이기면<br>매우 귀함과 전설이 2배 잘 나와요!</p>';
  }

  // 공부 선물 하나를 가방에 넣는다 → [아이템, 개수]. kind: day | week
  present(kind) { const l = PRESENT[kind], x = l[Math.floor(Math.random() * l.length)]; addItem(this.state, x[0], x[1]); this.badge(); return x; }
  // 가방이 처음 생겼을 때 한 번: 시작 선물 소개(bagSeen이 아직 없으면 소개 전)
  gift(done) {
    if (this.state.bagSeen != null) { done(); return; } this.state.bagSeen = 0; storage.save(this.state);
    const list = Object.entries(START_KIT).map(([id, n]) => `<div class="item-cell" style="--rc:${rarityColor(itemById(id).rarity)}">${itemImg(id)}<span>${itemById(id).name}</span><b>×${n}</b></div>`).join('');
    this.g._openTeach('🎁 오박사님의 선물!', `<div class="item-grid gift">${list}</div><div class="teach-explain td-text">문제를 맞히면 아이템이 나올 때가 있어요.<br><b>연속으로</b> 맞히면 더 잘 나와요!<br>모은 볼은 포켓몬을 잡을 때 <b>골라서</b> 던져요.</div>`,
      '좋아, 출발! ▶', done, null, null, '오박사님의 선물이야! 문제를 맞히면 아이템이 나올 때가 있어. 연속으로 맞히면 더 잘 나와! 모은 볼은 포켓몬을 잡을 때 골라서 던져 봐!');
  }
}
