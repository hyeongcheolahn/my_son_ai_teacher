// 전투 화면 위에 겹치는 HTML 연출(3D 장면은 scene.js).
//  - 화면 배치: 공격·등장·포획 동안에는 문제창을 내려 전투를 화면 가득 보여 준다
//  - 체력바(뒤따라 줄어드는 흰 막대, 남은 양에 따른 색), 피해 숫자, 필살기 컷인
import { TYPE_COLORS } from './creatures.js';
import { artOf, artUrl, facesRight } from './data/dex.js';

const $ = (id) => document.getElementById(id);

export class BattleHud {
  constructor(scene) {
    this.scene = scene; this.app = $('app'); this.quiz = $('quiz'); this.top = $('topbar'); this.mode = '';
    const again = () => this.layout(); window.addEventListener('resize', again);
    if (window.ResizeObserver) { const ro = new ResizeObserver(again); for (const e of [this.quiz, this.top, $('catch-dock'), $('swap-dock'), $('ally-panel')]) ro.observe(e); }
    this.show('battle');
  }

  // 화면 모드: 'quiz' 문제 풀기 / 'battle' 전투만 크게 / 'catch' 전투 + 볼 고르는 창 / 'swap' 전투 + 포켓몬 고르는 창. delay(ms) 뒤에 바뀐다.
  show(mode, delay = 0) {
    clearTimeout(this._modeT);
    if (delay > 0) { this._modeT = setTimeout(() => this.show(mode), delay); return; }
    this.mode = mode; if (this.onMode) this.onMode(mode); this.app.classList.toggle('cine', mode !== 'quiz'); this.app.classList.toggle('catching', mode === 'catch' || mode === 'swap'); this.layout();
  }

  // 아래에 떠 있는 고르는 창의 높이(볼 또는 포켓몬, 한 번에 하나만 보인다)
  dockH() { return Math.round($('catch-dock').offsetHeight + $('swap-dock').offsetHeight); }
  // 상단바·문제창 크기를 재서 CSS와 3D 카메라에 알려 준다(전투가 항상 빈 곳 한가운데에 오게).
  layout() {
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
  pop(side, text, cls) {
    const at = this.scene.screenPos(side); if (!at) return; const el = document.createElement('div'); el.className = 'dmg' + cls; el.textContent = text;
    el.style.left = Math.max(56, Math.min(this.app.clientWidth - 56, at.x)) + 'px'; el.style.top = Math.max(this.top.offsetHeight + 26, at.y) + 'px';
    this.app.appendChild(el); setTimeout(() => el.remove(), 1150);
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
