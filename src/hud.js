// 전투 화면 위에 겹치는 HTML 연출(3D 장면은 scene.js).
//  - 화면 배치: 공격·등장·포획 동안에는 문제창을 내려 전투를 화면 가득 보여 준다
//  - 체력바(뒤따라 줄어드는 흰 막대, 남은 양에 따른 색), 피해 숫자, 필살기 컷인
import { TYPE_COLORS } from './creatures.js';
import { artOf, artUrl, facesRight } from './data/dex.js';

const $ = (id) => document.getElementById(id);
const SPOT = [[-62, 26], [60, 6], [-30, 66], [66, 52], [6, 88], [-74, -18], [44, -30]];      // 작은 숫자가 뜨는 자리(큰 숫자를 비켜 돌아가며)
// 총 대미지를 잔매와 큰 한 방으로 나눈다. 모두 1 이상이고 더하면 정확히 총 대미지. 대미지가 작으면 잔매 숫자를 줄인다
export function share(total, taps, pops, fin) {
  let a = taps, b = pops; while (a + b && total < (a + b + 2) * 3) { if (a) a--; else b--; }
  const w = [...Array(a).fill(0.34), ...Array(b).fill(0.4)]; if (fin && b) w[a + b - 1] = 1.25;                          // 마지막에 쿵 떨어질 때는 제법 크게
  const main = 1.8 + 0.2 * (a + b), sum = w.reduce((x, y) => x + y, main), v = w.map((x) => Math.max(1, Math.round((total * x * (0.8 + Math.random() * 0.4)) / sum)));
  return { taps: v.slice(0, a), pops: v.slice(a), main: total - v.reduce((x, y) => x + y, 0) };
}

export class BattleHud {
  constructor(scene) {
    this.scene = scene; this.app = $('app'); this.quiz = $('quiz'); this.top = $('topbar'); this.mode = '';
    const again = () => this.layout(); window.addEventListener('resize', again); $('q-top').addEventListener('scroll', again, { passive: true });
    if (window.ResizeObserver) { const ro = new ResizeObserver(again); for (const e of [this.quiz, $('q-top'), this.top, $('catch-dock'), $('swap-dock'), $('ally-panel')]) ro.observe(e); }
    this.show('battle');
  }

  // 화면 모드: 'quiz' 문제 풀기 / 'battle' 전투만 크게 / 'catch' 전투 + 볼 고르는 창 / 'swap' 전투 + 포켓몬 고르는 창. delay(ms) 뒤에 바뀐다.
  show(mode, delay = 0) {
    clearTimeout(this._modeT);
    if (delay > 0) { this._modeT = setTimeout(() => this.show(mode), delay); return; }
    this.mode = mode; if (this.onMode) this.onMode(mode); this.app.classList.toggle('cine', mode !== 'quiz'); this.app.classList.toggle('catching', mode === 'catch' || mode === 'swap'); this.layout();
    if (mode === 'quiz' && this._off && ['tight', 'slim', 'full'].some((k) => this.app.classList.contains(k))) this._off();      // 좁은 화면에서는 다음 문제가 뜨면 총 대미지 띠가 바로 비켜 준다
  }

  // 아래에 떠 있는 고르는 창의 높이(볼 또는 포켓몬, 한 번에 하나만 보인다)
  dockH() { return Math.round($('catch-dock').offsetHeight + $('swap-dock').offsetHeight); }
  // 상단바·문제창 크기를 재서 CSS와 3D 카메라에 알려 준다(전투가 항상 빈 곳 한가운데에 오게).
  layout() {
    const long = $('q-top'); if (long) long.classList.toggle('more', long.scrollHeight - long.clientHeight - long.scrollTop > 16);      // 아직 아래에 더 있다
    const H = this.app.clientHeight, top = Math.round(this.top.offsetHeight), q = Math.round(this.quiz.offsetHeight), d = this.dockH(); if (!H) return;
    this.app.style.setProperty('--top-h', top + 'px'); this.app.style.setProperty('--quiz-h', q + 'px'); this.app.style.setProperty('--dock-h', d + 'px'); this.app.style.setProperty('--ally-w', $('ally-panel').offsetWidth + 'px');
    const room = this.mode === 'quiz' ? H - q - top : 999; for (const [k, h] of [['tight', this.app.clientWidth < H ? 225 : 185], ['slim', 146], ['full', 62]]) this.app.classList.toggle(k, room < h);      // 시계·따라쓰기처럼 키 큰 문제: 체력바를 얇게 / 더 좁으면 단추들도 한 줄로 / 자리가 없으면 단추를 감춘다
    const bottom = this.mode === 'quiz' ? H - q : d ? H - d : H - 62;
    const foe = this.mode === 'quiz' || this.mode === 'swap' ? $('enemy-panel') : null;
    this.scene.setSafeArea(top, Math.max(top + 150, bottom), foe ? { x: foe.offsetLeft, y: foe.offsetTop + foe.offsetHeight } : null);
  }

  // ---- 체력바 ---------------------------------------------------------------
  // hurt: 맞아서 줄어든 경우(흰 막대가 뒤늦게 따라오고 패널이 흔들린다)
  hp(barId, ratio, hurt = false) {
    const bar = $(barId); if (!bar) return; const r = Math.max(0, Math.min(1, ratio)), w = r * 100 + '%', box = bar.parentNode, panel = bar.closest('.mon-panel');
    box.classList.toggle('snap', !hurt); bar.style.width = w; bar.dataset.lv = r > 0.5 ? 'hi' : r > 0.2 ? 'mid' : 'low'; const g = box.querySelector('.ghost'); if (g) g.style.width = w;
    box.classList.remove('heal'); if (hurt && panel) { panel.classList.remove('hit'); void panel.offsetWidth; panel.classList.add('hit'); }
  }
  // 회복: 체력바가 천천히 차오르고 초록 숫자가 뜬다
  heal(ratio, amount) { this.hp('ally-hp', ratio); $('ally-hp').parentNode.classList.add('heal'); if (amount > 0.5) this.pop('ally', '+' + Math.round(amount), ' up'); }
  // 패널 테두리를 그 포켓몬의 타입 색으로
  tint(panelId, type) { const p = $(panelId); if (p) p.style.setProperty('--tc', TYPE_COLORS[type] || '#9fb3e0'); }

  // ---- 피해 숫자 -------------------------------------------------------------
  damage(side, amount, eff = 1) { this.pop(side, '-' + Math.max(1, Math.round(amount)), (side === 'ally' ? ' me' : '') + (eff >= 2 ? ' big' : eff <= 0.5 ? ' weak' : '')); }
  // dx·dy: 옆으로 비켜 띄우기, ms: 떠 있는 시간, seen: 함께 떠 있는 숫자들의 자리(겹치면 조금씩 아래로 비켜 적고, 띄운 자리를 여기에 더한다)
  pop(side, text, cls, dx = 0, dy = 0, ms = 1150, seen = null) {
    const at = this.scene.screenPos(side); if (!at) return; const el = document.createElement('div'); el.className = 'dmg' + cls; el.textContent = text;
    const x = Math.max(56, Math.min(this.app.clientWidth - 56, at.x + dx)); let y = Math.max(this.top.offsetHeight + 26, at.y + dy);
    if (seen) { const now = performance.now(), hit = (b) => b.till > now && Math.abs(x - b.x) < b.w && y - b.y > -b.up && y - b.y < b.dn; for (let i = 0; i < 6 && seen.some(hit); i++) y += 24; seen.push({ x, y, till: now + ms * 0.8, ...(cls === ' sm' ? { w: 40, up: 32, dn: 27 } : { w: 78, up: 80, dn: 48 }) }); }      // 큰 숫자는 떠오르므로 위쪽을 더 비워 둔다
    el.style.left = x + 'px'; el.style.top = y + 'px'; this.app.appendChild(el); setTimeout(() => el.remove(), ms);
  }

  // ---- 연타 숫자와 총 대미지 띠 ------------------------------------------------
  // 맞을 때마다 그만큼의 숫자가 튀고 오른쪽 띠의 '총 대미지'가 올라간다(숫자를 모두 더하면 정확히 총 대미지).
  // o: { taps·pops 맞기 전·뒤의 잔매 수, type 띠의 색, big 큰 숫자, fin 결정타, was→now 상대 체력의 비율, rest 맞은 뒤 연출이 끝날 때까지(ms), live() 아직 그 상대인지 }
  // 돌려주는 것: beat(kind) 잔매 하나 / hit() 큰 한 방. 실제 체력은 게임이 정하고 여기서는 막대가 숫자를 따라 줄어들기만 한다.
  combo(amount, o) {
    const total = Math.max(1, Math.round(amount)), part = share(total, o.taps || 0, o.pops || 0, o.fin), at = { taps: 0, pops: 0 }, box = $('dmg-total'), sum = box.lastElementChild, id = (this._run = {}), seen = []; let got = 0, k = 0, hide = 0, shut = false; box.classList.replace('on', 'off');      // 앞 공격의 띠가 남아 있으면 치우고 시작
    const mine = () => this._run === id && o.live(), bar = () => this.hp('enemy-energy', o.was + (o.now - o.was) * (got / total), true);
    const off = this._off = () => { if (this._run !== id || shut) return; shut = true; clearTimeout(hide); if (box.classList.contains('on')) { box.classList.remove('on'); box.classList.add('off'); } };      // 한 번 물러난 띠는 이번 공격에서 다시 나오지 않는다
    const add = (v, last) => {
      got += v; bar(); sum.textContent = got; if (shut) return; clearTimeout(hide); hide = setTimeout(off, last ? 1000 : 1500);
      if (!box.classList.contains('on')) { const low = Math.max(...['enemy-panel', 'enemy-team'].map((n) => { const e = $(n); return e && e.offsetParent ? e.getBoundingClientRect().bottom : 0; })); box.style.top = Math.round(low - this.app.getBoundingClientRect().top + 12) + 'px'; box.style.setProperty('--c', TYPE_COLORS[o.type] || '#ff8a3d'); box.classList.remove('off', 'end'); void box.offsetWidth; box.classList.add('on'); }
      box.classList.toggle('end', !!last); if (!sum.animate || this.scene.calm) return; sum.animate([{ transform: `scale(${last ? 1.5 : 1.28})` }, { transform: 'scale(1)' }], { duration: last ? 300 : 140, easing: 'cubic-bezier(.2,.8,.3,1)' }); if (last) box.animate([{ filter: 'brightness(1.7)' }, { filter: 'brightness(1)' }], { duration: 320 });
    };
    return {
      beat: (kind) => {
        const i = at[kind]++, v = part[kind][i]; if (v == null || !mine()) return; const last = kind === 'pops' && i === part.pops.length - 1, [dx, dy] = SPOT[k++ % SPOT.length]; add(v, last);
        if (last && o.fin) this.pop('enemy', v, ' last', 0, 18, 1150, seen); else this.pop('enemy', v, ' sm', dx, dy, 700, seen);
      },
      hit: () => {
        if (!mine()) return; add(part.main, !part.pops.length); this.pop('enemy', part.main, o.big ? ' big' : '', 0, 0, 1150, seen);
        setTimeout(() => { if (mine() && got !== total) add(total - got, true); }, Math.max(700, o.rest || 0));                    // 연출이 건너뛰어져도(앱 전환 등) 끝 숫자와 체력은 맞게
      },
    };
  }

  // ---- 아이템 발견 -----------------------------------------------------------
  // 그 자리에서 튀어나와 이름을 보여 주고 가방(🎒)으로 날아간다. 여러 개면 차례로. rank: 0 흔함 ~ 3 전설
  loot(it, onShow, onDone) {
    const now = performance.now(), wait = Math.max(0, (this._lootT || 0) - now), hold = [900, 1100, 1500, 2100][it.rank], fly = 620; this._lootT = now + wait + hold * 0.75;
    setTimeout(() => {
      const el = document.createElement('div'), bag = $('party-btn'), b = bag.getBoundingClientRect(), W = this.app.clientWidth, H = this.app.clientHeight, at = (it.side !== 'center' && this.scene.screenPos(it.side, 0.55)) || { x: W / 2, y: H * 0.4 };
      let x = Math.max(80, Math.min(W - 80, at.x)), y = Math.min(H * 0.5, at.y), low = this.top.offsetHeight + 74;
      el.className = `loot r${it.rank}`;
      el.innerHTML = `<div class="loot-y"><i class="loot-ray"></i><div class="loot-pic">${it.img}</div><b>${it.rank > 2 ? '<em>🌟 전설의 아이템! 🌟</em>' : it.fresh ? '<em>새 아이템!</em>' : ''}${it.name}</b></div>`; this.app.appendChild(el);
      if (this.dockH()) {                                                   // 고르는 창과 안내 문구를 가리지 않게. 자리가 모자라면(가로 화면) 옆으로 비킨다
        const t = el.querySelector('b'), end = H - this.dockH() - 6 - t.offsetTop - t.offsetHeight, up = end - $('message-banner').offsetHeight - 8; low -= 34;
        if (up < low) x = Math.min(x, 110); y = Math.min(y, up < low ? end : up);
      }
      y = Math.max(low, y);
      el.style.cssText = `left:${x}px;top:${y}px;--rc:${it.color};--dx:${b.left + b.width / 2 - x}px;--dy:${b.top + b.height / 2 - y}px;--hold:${hold}ms`; if (onShow) onShow();
      setTimeout(() => { bag.classList.remove('bump'); void bag.offsetWidth; bag.classList.add('bump'); }, hold + fly - 60); setTimeout(() => { el.remove(); if (onDone) onDone(); }, hold + fly + 60);
    }, wait);
  }

  // ---- 아이템을 썼다 ----------------------------------------------------------
  // 가방(🎒) 밑에 남은 개수를 말풍선으로 잠깐 보여 준다. 잇달아 쓰면 그 자리에서 내용만 바뀐다
  spent(img, name, left) {
    const a = this.app.getBoundingClientRect(), b = $('party-btn').getBoundingClientRect(), f = $('enemy-panel').getBoundingClientRect(), W = this.app.clientWidth, x = b.width ? b.left + b.width / 2 - a.left : W / 2, y = (b.width ? b.bottom - a.top : this.top.offsetHeight) + 9; let el = $('spent');
    if (!el) { el = document.createElement('div'); el.id = 'spent'; el.setAttribute('role', 'status'); this.app.appendChild(el); } el.innerHTML = `${img}<span>${name}<b>${left}개 남음</b></span>`;
    const w = el.offsetWidth, end = f.width && f.top - a.top < y + el.offsetHeight ? f.left - a.left - 6 : W - 8, at = Math.max(8, Math.min(end - w, x - w / 2)); el.style.left = at + 'px'; el.style.top = y + 'px'; el.style.setProperty('--tip', Math.round(Math.min(w - 20, x - at)) + 'px');      // 상대의 이름표는 가리지 않는다
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(this._spentT); this._spentT = setTimeout(() => el.classList.remove('on'), 2000);
  }

  // ---- 필살기 컷인 -----------------------------------------------------------
  // 출전 포켓몬이 바뀔 때 그림을 미리 받아 둔다(필살기 순간에 빈 띠가 나오지 않게).
  setAlly(def) {
    if (def) $('ally-panel').classList.toggle('long', def.name.length > 7);
    const img = $('cut-art'); if (!img || !def) return; const a = artOf(def), url = artUrl(a); img.classList.toggle('flip', facesRight(a));
    if (url && img.getAttribute('src') !== url) { img.style.visibility = 'hidden'; img.onload = () => { img.style.visibility = ''; }; img.src = url; }
  }
  // 합동 공격: 셋이 나란히 나오는 컷인
  cutTeam(defs, name) {
    const box = $('cut-team'); if (!box) return 0; box.innerHTML = defs.map((d) => { const a = artOf(d); return `<img${facesRight(a) ? ' class="flip"' : ''} src="${artUrl(a)}" alt="" />`; }).join('');
    return this.cutIn(['', '힘을 모아', '둘이 함께', '셋이 함께'][defs.length] || '', name, defs[0].teraType || defs[0].type, true);
  }
  // 컷인을 재생하고, 공격을 시작하면 좋은 시점(ms)을 돌려준다.
  cutIn(who, name, type, team = false) {
    const el = $('cutin'); if (!el) return 0; el.classList.toggle('team', team); el.style.setProperty('--c', TYPE_COLORS[type] || '#ffb347'); $('cut-who').textContent = who; $('cut-name').textContent = name + '!'; $('cut-name').style.fontSize = `min(clamp(36px, 11.4vw, 66px), ${(87 / (name.length + 0.45)).toFixed(2)}vw)`;      // 이름이 긴 기술도 화면 안에
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(this._cutT); this._cutT = setTimeout(() => el.classList.remove('on'), 1050); return 560;
  }
}
