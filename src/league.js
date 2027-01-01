// 포켓몬 리그: 지방을 졸업하면 열리는 도전. 체육관 배지 8개 → 사천왕 → 챔피언 → 더 강해진 새 시즌.
// 대결은 야생 배틀과 같은 화면에서 한다. 다른 점: 상대가 여러 마리를 차례로 내보내고, 잡는 대신 쓰러뜨리며, 기회(⏳)를 대결 내내 함께 쓴다.
import { GYMS, ELITE, STEPS, LINES, hasLeague, leagueOpen, leagueText, opponent, peek, record, regionOf, stageRange, strongTypes } from './data/league.js';
import { badgeImg } from './data/badgeart.js';
import { itemImg } from './data/itemart.js';
import { artOf, artUrl, facesRight } from './data/dex.js';
import { effectiveness, findDefAnywhere, josa, superForm, typeColor, typeLabel } from './creatures.js';
import { rarityColor } from './stickers.js';
import { dayKey } from './analytics.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pic = (d, cls = 'lg-mon') => `<img class="${cls}" src="${artUrl(artOf(d))}" alt="${esc(d.name)}" />`;
// 명예의 전당에 적어 둔 포켓몬: '종:폼:색이 다르면 1'
const fame = (t) => { const [id, f, s] = t.split(':'), d = findDefAnywhere(id), x = d && f && superForm(id, f); return d ? pic({ ...d, ...(x ? { formArt: x.art, name: x.name } : {}), shiny: !!s }, 'lg-mini') : ''; };
const chip = (t) => `<i class="lg-type" style="background:${typeColor(t)}">${typeLabel(t)}</i>`;
const SHOWN = 10;                                            // 처음에 보여 줄 내 포켓몬 수

export class League {
  constructor(game) {
    this.g = game;
    this.match = null;                                       // 지금 하는 대결 { o: 상대, k: 몇 번째 포켓몬, right, wrong, again }
    this.resume = null;                                      // 리그 창을 닫으면 이어서 할 일(뒤에 진행 중인 야생 배틀이 있으면 null)
    this.ending = null;                                      // 대결이 끝나고 결과 창이 뜨기 전까지 { }. 그 사이에 과목을 바꾸면 비워져 결과 창이 뜨지 않는다
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('league-btn', () => { sfx.tap(); this.open(); });
    on('league-x', () => { sfx.tap(); this.close(); });
    const m = $('league-modal'); if (m) m.addEventListener('click', (e) => { if (e.target === m && !m.classList.contains('must')) this.close(); });
  }
  get state() { return this.g.state; }
  get subject() { return this.state.currentSubject; }
  get isOpen() { return hasLeague(this.subject) && leagueOpen(this.state, this.subject); }

  // ---- 들어오고 나가기 ---------------------------------------------------------
  // 과목을 옮기면 하던 대결을 그만둔다
  cancel() { this.match = this.resume = this.ending = null; const v = $('vs'); if (v) v.classList.remove('on'); }
  open() {
    const f = this.g.enemy; if (!this.isOpen || this.ending) return; if (this.match) { this.pause(); return; }
    if (f && !f.over && (f.throwing || f.caught)) { this.g.showMessage('포켓몬을 데려온 다음에 가요!', '#ffd23f', 1500); return; }      // 볼이 날아가는 중에 떠나면 잡은 포켓몬을 놓친다
    if (this.g.boss.on && !f.over) { this.g.showMessage('보스 배틀이 끝난 다음에 가요!', '#ffd23f', 1500); return; }
    this.board();
  }
  close() { $('league-modal').classList.add('hidden'); const r = this.resume; this.resume = null; if (r) r(); }

  // 졸업한 지방에 처음 왔을 때 한 번: 초대장
  greet(cb) {
    const s = this.subject; if (!this.isOpen || (this.state.league && this.state.league[s])) { cb(); return; }
    record(this.state, s); storage.save(this.state); const o = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => opponent(s, i));
    this.g._openTeach('🏆 포켓몬 리그 초대장!', `<div class="lg-case small">${o.map((x) => `<div class="lg-cell won" style="--tc:${x.color}">${badgeImg(s, x)}</div>`).join('')}</div>
      <div class="teach-explain td-text">${regionOf(s)}지방 졸업을 축하해요!<br>체육관 관장 여덟 명을 이기고 <b>배지 8개</b>를 모아요. 그다음은 <b>사천왕</b>, 마지막은 <b>챔피언</b>이에요!<br>생각하는 문제가 많이 나와요.</div>`,
      '리그 보러 가기 ▶', () => { this.resume = cb; this.board(); }, null, null, `${regionOf(s)}지방 졸업을 축하해! 포켓몬 리그에서 초대장이 왔어. 체육관 관장 여덟 명을 이기고 배지를 모아 봐! 그다음은 사천왕, 마지막은 챔피언이야!`);
  }

  // 위쪽 막대에 리그 진행 상황
  top() {
    const b = $('league-btn'), m = this.match; if (!b) return; b.classList.toggle('hidden', !this.isOpen); if (!this.isOpen) return;
    const r = peek(this.state, this.subject); b.textContent = `🏆 리그${r.n < GYMS ? ` ${r.n}/${GYMS}` : r.n >= STEPS ? ' 챔피언' : ''}`;
    if (m) { $('stage-name').textContent = `⚔️ ${m.o.name}`; $('stage-fill').style.width = (m.k / m.o.team.length) * 100 + '%'; }
    else if (this.g.engine.graduationReady()) { $('stage-name').textContent = r.n >= STEPS ? '' : `다음: ${opponent(this.subject, r.n, r.round).name}`; $('stage-fill').style.width = (r.n / STEPS) * 100 + '%'; }
  }

  // ---- 화면 -------------------------------------------------------------------
  // must: ✕나 바깥을 눌러 닫을 수 없는 화면(대결 결과)
  show(html, acts, must = false) {
    const m = $('league-modal'), b = $('league-body'); b.innerHTML = html; m.classList.toggle('must', must); m.classList.remove('hidden'); b.parentNode.scrollTop = 0;
    for (const [sel, fn] of Object.entries(acts)) b.querySelectorAll(sel).forEach((el) => { el.onclick = () => { sfx.tap(); fn(el); }; });
  }

  // 배지 상자와 다음 상대
  board(note = '') {
    const s = this.subject, r = record(this.state, s), all = Array.from({ length: STEPS }, (_, i) => opponent(s, i, r.round)), done = r.n >= STEPS;
    const cell = (o) => `<button class="lg-cell${o.i < r.n ? ' won' : o.i === r.n ? ' next' : ''}" data-i="${o.i}" style="--tc:${o.color}">${badgeImg(s, o)}<b>${esc(o.name)}</b><span>${o.type ? typeLabel(o.type) : '챔피언'}</span></button>`;
    const sub = done ? `${regionOf(s)}지방의 챔피언이에요! 새 시즌에는 모두 더 강해져서 돌아와요.` : r.n < GYMS ? '배지 8개를 모으면 사천왕에게 도전할 수 있어요!' : r.n < GYMS + ELITE ? '사천왕 네 명을 차례로 이기면 챔피언이 기다려요!' : '드디어 챔피언! 마지막 대결이에요!';
    const hall = r.hall.length ? `<h3>🏆 명예의 전당</h3>${[...r.hall].reverse().slice(0, 5).map((h) => `<div class="lg-fame"><span>시즌 ${h.round}<br><small>${dayKey(h.t)}</small></span>${h.team.map(fame).join('')}</div>`).join('')}` : '';
    this.show(`<h2 class="lg-title">🏆 ${regionOf(s)} 포켓몬 리그${r.round > 1 ? ` <small>시즌 ${r.round}</small>` : ''}</h2><p class="modal-sub${note ? ' lg-note' : ''}">${note || sub}</p>
      <div class="lg-case">${all.slice(0, GYMS).map(cell).join('')}</div><h3>사천왕과 챔피언</h3><div class="lg-case five">${all.slice(GYMS).map(cell).join('')}</div>
      ${hall}<div class="lg-foot"><button class="big-action lg-go">${done ? `⭐ 시즌 ${r.round + 1} 시작!` : `⚔️ 다음 상대: ${esc(all[r.n].name)}`}</button></div>`, {
      '.lg-cell': (el) => { const i = +el.dataset.i; if (i <= r.n) this.prep(i); else this.board(`먼저 <b>${esc(all[r.n].name)}</b>${josa(all[r.n].name, '을', '를').slice(all[r.n].name.length)} 이겨야 만날 수 있어요!`); },
      '.lg-go': () => { if (done) { r.round++; r.n = 0; storage.save(this.state); this.g.refreshTop(); this.board(); } else this.prep(r.n); },
    });
  }

  // 상대를 살펴보고 내보낼 포켓몬 고르기
  prep(i, pick = null, more = false) {
    const g = this.g, s = this.subject, r = record(this.state, s), o = opponent(s, i, r.round), [lo, hi] = stageRange(i, g.engine.baseCount()), strong = o.type ? strongTypes(o.type) : [];
    const mine = this.state.owned.map((x) => ({ o: x, d: g.displayDef(x) })).filter((x) => x.d).map((x) => ({ ...x, m: this.match2(x.d, o) })).sort((a, b) => b.m - a.m || b.o.lv - a.o.lv);
    const at = mine.findIndex((x) => x.o.uid === g.swap.leadUid), me = at >= 0 ? mine.splice(at, 1)[0] : null, best = mine[0]; if (me) mine.unshift(me);     // 지금 함께 다니는 포켓몬이 맨 앞
    const sel = mine.find((x) => x.o.uid === pick) || (me && (me.m >= 1 || !best || best.m <= me.m) ? me : best) || me, list = more ? mine : mine.slice(0, SHOWN); if (!sel) return; if (!list.includes(sel)) list.push(sel);
    const tag = (m) => (m >= 1.5 ? '<em class="hi">효과 굉장!</em>' : m > 1 ? '<em class="hi">유리해요</em>' : m === 1 ? '<em>보통</em>' : '<em class="low">불리해요</em>');
    const n = Math.round(o.team.reduce((a, d) => a + this.hits(sel.o, sel.d, d), 0) / o.team.length);
    const again = (u, all) => { const at = () => [$('league-body').parentNode, $('league-body').querySelector('.lg-mine')], [a, b] = at(), y = a.scrollTop, x = b.scrollLeft; this.prep(i, u, all); const [c, d] = at(); c.scrollTop = y; d.scrollLeft = x; };   // 고른 뒤에도 보던 자리 그대로
    const say = `${o.type ? `${typeLabel(o.type)} 타입에는 ${strong.map(typeLabel).join(', ')} 타입이 강해.` : '챔피언은 여러 타입을 써.'} 누구를 내보낼까?`;
    this.show(`<button class="lg-back" aria-label="리그로 돌아가기">‹</button><div class="lg-who">${badgeImg(s, o)}<div><small>${o.title}</small><h2>${esc(o.name)}</h2><p>“${LINES[o.type]}”</p></div></div>
      <div class="lg-foes${o.team.length > 3 ? ' four' : ''}">${o.team.map((d) => `<div>${pic(d)}<b>${d.name}</b><span>Lv.${d.lv} ${chip(d.type)}</span></div>`).join('')}</div>
      <p class="lg-info">📚 ${lo === hi ? `${lo + 1}단계` : `${lo + 1}~${hi + 1}단계`} 생각하는 문제 · ⏳ 기회 <b>${o.turns}번</b>${this.g.study.leftText()}</p>
      <h3>누구를 내보낼까? <button class="lg-say" aria-label="읽어 주기">🔊</button></h3>${strong.length ? `<p class="lg-strong">${strong.map(chip).join('')} 타입이 강해요!</p>` : '<p class="lg-strong">여러 타입이 나와요. 대결 중에도 🔄 교체할 수 있어요!</p>'}
      <div class="lg-mine">${list.map((x) => `<button class="lg-pick${x === sel ? ' on' : ''}" data-u="${x.o.uid}">${pic(x.d, 'lg-mini')}<b>${x.d.name}${x === me ? ' ⭐' : ''}</b><span>Lv.${x.o.lv} ${chip(x.d.type)}</span>${tag(x.m)}</button>`).join('')}${!more && mine.length > list.length ? `<button class="lg-pick lg-more">모두 보기<br>${mine.length}마리</button>` : ''}</div>
      <div class="lg-foot"><p><b>${sel.d.name}</b>: 정답 ${n}번쯤에 한 마리!</p><button class="big-action lg-go">⚔️ 도전!</button></div>`, {
      '.lg-back': () => this.board(),
      '.lg-say': () => g.speakTeach(say),
      '.lg-pick[data-u]': (el) => again(+el.dataset.u, more),
      '.lg-more': () => again(sel.o.uid, true),
      '.lg-go': () => this.start(o, sel.o.uid),
    });
  }
  // 내 포켓몬이 상대 팀에게 평균 몇 배로 강한지
  match2(def, o) { return o.team.reduce((a, f) => a + effectiveness(def.type, f.type), 0) / o.team.length; }
  // 상대 포켓몬의 체력: 정답 몇 번에 쓰러질지에 맞춘다(상성이 좋으면 더 빨리, 나쁘면 조금 더. 레벨이 훨씬 높으면 한 번 덜, 훨씬 낮으면 한 번 더)
  energy(own, def, foe) { const e = effectiveness(def.type, foe.type), gap = own.lv - foe.lv, n = Math.max(2, foe.hits + (gap >= 10 ? -1 : gap <= -15 ? 1 : 0)); return this.g.avgDmg(own, foe.lv) * n * (e > 1 ? 1.25 : e < 1 ? 0.65 : 1); }
  hits(own, def, foe) { return Math.ceil(this.energy(own, def, foe) / (24 * this.g._power(own, foe.lv) * effectiveness(def.type, foe.type))); }

  // 대결 도중에 🏆를 눌렀을 때
  pause() {
    const m = this.match;
    this.show(`<h2>⚔️ ${esc(josa(m.o.name, '과', '와'))} 대결 중!</h2><div class="lg-foes">${m.o.team.map((d, j) => `<div class="${j < m.k ? 'out' : ''}">${pic(d)}<b>${d.name}</b></div>`).join('')}</div>
      <p class="lg-info">⏳ 남은 기회 <b>${this.g.enemy.turnsLeft}번</b></p><button class="big-action lg-go">대결로 돌아가기 ▶</button><button class="lg-wild">그만하고 공부방으로 가기</button>`, {
      '.lg-go': () => this.close(),
      '.lg-wild': () => { this.cancel(); this.close(); this.g.refreshTop(); this.g.study.open(); },
    });
  }

  // ---- 대결 -------------------------------------------------------------------
  start(o, uid) {
    const g = this.g, was = this.state.activeUid; if (!g.study.pay()) { this.close(); g.study.noFight(); return; } this.resume = null; g.hideAllModals(); const moved = g.swap.home() != null; this.state.activeUid = uid; if (moved || uid !== was) g.setActiveAlly(); else { g.allyHP = 100; g.setAllyHP(); }   // 대결은 가득 찬 체력으로 시작
    const m = this.match = { o, k: 0, right: 0, wrong: 0, mine: new Set([uid]), again: o.i < peek(this.state, this.subject).n };       // mine: 이 대결에서 싸운 내 포켓몬
    g.locked = true; g.bag.closeCatch(); $('transform-btn').classList.add('hidden'); g.enemy = this.foe(0, null); storage.save(this.state); g.hud.show('battle'); g.refreshTop();
    const ms = this.versus(o); setTimeout(() => { if (this.match === m) this.sendOut(); }, ms);
  }
  // k번째 상대 포켓몬. 남은 기회와 플러스파워는 앞 포켓몬에서 이어진다.
  foe(k, prev) {
    const m = this.match, def = m.o.team[k], g = this.g, e = this.energy(g.activeOwned(), g.activeDef(), def);
    return { at: this.subject, def, energy: e, maxEnergy: e, isLegendary: false, lv: def.lv, trainer: true, turnsLeft: prev ? prev.turnsLeft : m.o.turns, maxTurns: m.o.turns, throwsLeft: 0, maxThrows: 0, ...(prev && prev.boost ? { boost: prev.boost } : {}) };
  }
  sendOut() {
    const g = this.g, m = this.match, foe = g.enemy; g.scene.spawnEnemy(foe.def, m.o.type || foe.def.type); g.hud.show('battle'); g.showEnemy(); g.refreshTop();
    const last = m.k === m.o.team.length - 1; g.showMessage(`${m.o.name}: ${last && m.k ? '마지막이다! ' : ''}가라, ${foe.def.name}!`, '#ffd23f', 1300);
    setTimeout(() => { if (g.enemy === foe) g.nextQuestion(); }, 1300);
  }
  // 상대의 남은 포켓몬 표시(볼 모양)
  balls() { const m = this.match; return m ? `<b>${esc(m.o.name)}</b>${m.o.team.map((_, j) => `<i${j < m.k ? ' class="out"' : ''}></i>`).join('')}` : ''; }
  question() { const m = this.match, [lo, hi] = stageRange(m.o.i, this.g.engine.baseCount()); return this.g.engine.leagueQuestion(lo, hi); }
  hard() { const g = this.g; return g.engine.hardQuestion(stageRange(this.match.o.i, g.engine.baseCount())[1]); }                    // 센 기술 도전 문제
  answered(ok) { if (this.match) this.match[ok ? 'right' : 'wrong']++; }

  // 상대 포켓몬이 쓰러졌다 → 다음 포켓몬 또는 승리
  down(foe) {
    const g = this.g, m = this.match; if (!m) return; g.showMessage(`${josa(foe.def.name, '은', '는')} 쓰러졌다!`, '#36d36e', 1200);
    g.scene.faint(g.scene.enemy, () => setTimeout(() => {
      if (g.enemy !== foe || this.match !== m) return; m.k++; $('enemy-team').innerHTML = this.balls();
      if (m.k < m.o.team.length) { g.enemy = this.foe(m.k, foe); this.sendOut(); } else this.win();
    }, 260));
  }

  win() {
    const g = this.g, s = this.subject, st = this.state, r = record(st, s), m = this.match, o = m.o, first = !m.again, champ = o.kind === 'champ'; this.match = null; r.wins++; g.mission.hit('win'); g.care.won(); g.boss.tick();
    const keys = [...m.mine].map((u) => st.owned.find((x) => x.uid === u)).filter(Boolean).map((x) => x.speciesId + (x.form || x.shiny ? ':' + (x.form || '') : '') + (x.shiny ? ':1' : '')); if (first) { r.n = o.i + 1; r.used = [...new Set([...r.used.filter((x) => !keys.includes(x)), ...keys])].slice(-6); }
    if (first && champ) { r.hall.push({ t: Date.now(), round: r.round, team: r.used }); r.used = []; }
    const items = []; if (first) for (let i = 0; i < (champ ? 3 : 1); i++) items.push(g.bag.roll(100, { lucky: true, quiet: true })); else { const x = g.bag.roll(50, { quiet: true }); if (x) items.push(x); }
    const xp = !first ? 5 : champ ? 25 : o.kind === 'elite' ? 15 : 10, sticker = first ? g._grantSticker(champ ? 3 : 2, true) : null;
    sfx.fanfare(); g.showMessage(`🎉 ${josa(o.name, '을', '를')} 이겼다!`, '#ffd23f', 1900); g.scene.screenShake(0.2, 0.4); g.gainXp(xp); g._award({}); g.refreshTop(); storage.save(st);
    const end = this.ending = {}; setTimeout(() => { if (this.ending !== end) return; this.ending = null; this.resume = () => g.betweenBattle(); g.exit.later(() => this.won(o, m, { items, xp, sticker }, first)); }, 1700);
  }
  won(o, m, got, first) {
    const g = this.g, s = this.subject, r = record(this.state, s), champ = o.kind === 'champ', gym = o.kind === 'gym', nx = r.n < STEPS ? opponent(s, r.n, r.round) : null, hall = r.hall[r.hall.length - 1];
    const title = !first ? `${josa(o.name, '을', '를')} 또 이겼다!` : champ ? `${regionOf(s)} 챔피언이 됐다!` : gym ? `${josa(o.badge, '을', '를')} 얻었다!` : `사천왕 ${josa(o.name, '을', '를')} 이겼다!`;
    const more = !first ? '' : champ ? '명예의 전당에 이름을 올렸어요!' : r.n === GYMS ? '배지 8개를 모두 모았어요! 이제 사천왕이에요!' : r.n === GYMS + ELITE ? '사천왕을 모두 이겼어요! 이제 챔피언이에요!' : gym ? `모은 배지 ${r.n} / ${GYMS}` : `사천왕 ${r.n - GYMS} / ${ELITE}`;
    if (!sfx.isMuted()) g.speakTeach(`축하해! ${title} ${!first || champ || r.n === GYMS || r.n === GYMS + ELITE ? more : gym ? `배지를 ${r.n}개 모았어요!` : `사천왕을 ${r.n - GYMS}명 이겼어요!`}`);
    this.show(`<div class="lg-prize"><i></i>${badgeImg(s, o)}</div><h2>${esc(title)}</h2>${more ? `<p class="lg-more-txt">${more}</p>` : ''}
      ${first && champ && hall ? `<div class="lg-fame big">${hall.team.map(fame).join('')}</div>` : ''}
      <p class="modal-sub">맞힌 문제 ${m.right}개${m.wrong ? ` · 틀린 문제 ${m.wrong}개` : ' · 하나도 안 틀렸어요!'}</p>
      <div class="lg-got">${got.items.map((x) => `<div style="--rc:${rarityColor(x.rarity)}">${itemImg(x.id)}<span>${x.name}${x.n > 1 ? ` ×${x.n}` : ''}</span></div>`).join('')}${got.sticker ? `<div style="--rc:${rarityColor(got.sticker.rarity)}"><u>${got.sticker.emoji}</u><span>${esc(got.sticker.name)} 스티커</span></div>` : ''}<div><u>💪</u><span>경험치 +${got.xp}</span></div></div>
      <button class="big-action lg-go">${nx ? `⚔️ 다음 상대: ${esc(nx.name)}` : '🏆 리그 보기'}</button><button class="lg-wild">🌿 야생 포켓몬 만나러 가기</button>`, {
      '.lg-go': () => { if (nx) this.prep(nx.i); else this.board(); },
      '.lg-wild': () => this.close(),
    }, true);
  }

  // 기회를 다 썼다. 잃는 것은 없다.
  lose() {
    const g = this.g, m = this.match; if (!m) return; const o = m.o, used = g.activeOwned(), mine = this.state.owned.map((x) => ({ x, d: g.displayDef(x) })).filter((y) => y.d).sort((a, b) => this.match2(b.d, o) - this.match2(a.d, o) || b.x.lv - a.x.lv)[0], now = this.match2(g.activeDef(), o);
    this.match = null; g.locked = true; g.hud.show('battle'); $('transform-btn').classList.add('hidden'); sfx.escape(); g.showMessage('⏳ 기회를 다 썼어요!', '#ff9a8a', 1500); g.refreshTop(); storage.save(this.state);
    const tip = mine && mine.x !== used && this.match2(mine.d, o) > now ? `<b>${mine.d.name}</b>${josa(mine.d.name, '을', '를').slice(mine.d.name.length)} 내보내면 더 유리해요!` : '틀린 문제는 위쪽 📝 복습에서 다시 볼 수 있어요. 한 번 보고 다시 도전해 봐요!';
    const end = this.ending = {};
    setTimeout(() => {
      if (this.ending !== end) return; this.ending = null; this.resume = () => g.betweenBattle();
      this.show(`<div class="lg-prize off">${badgeImg(this.subject, o)}</div><h2>아쉽다! 다음엔 이길 수 있어!</h2><p class="lg-more-txt">쓰러뜨린 포켓몬 ${m.k} / ${o.team.length}</p><div class="teach-explain td-text">💡 ${tip}</div>
        <button class="big-action lg-go">💪 다시 도전!</button><button class="lg-wild">🌿 연습하고 올래요</button>`, { '.lg-go': () => this.prep(o.i), '.lg-wild': () => this.close() }, true);
    }, 1400);
  }

  // 대결 시작 연출: 내 포켓몬 VS 상대의 가장 강한 포켓몬. 끝나는 시점(ms)을 돌려준다.
  versus(o) {
    const el = $('vs'); if (!el) return 200; const me = this.g.activeDef(), ace = o.team[o.team.length - 1], set = (id, d, right) => { const i = $(id); i.src = artUrl(artOf(d)); i.classList.toggle('flip', facesRight(artOf(d)) !== right); };
    set('vs-me', me, true); set('vs-foe', ace, false); $('vs-me-name').textContent = me.name; $('vs-foe-name').innerHTML = `<small>${o.title}</small>${esc(o.name)}`;
    el.style.setProperty('--a', typeColor(me.type)); el.style.setProperty('--b', o.color); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); sfx.cutin();
    clearTimeout(this._vsT); this._vsT = setTimeout(() => el.classList.remove('on'), 2100); return 1850;
  }
}
export { leagueText };
