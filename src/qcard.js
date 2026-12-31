// 문제 한 장: 글·그림·보기를 그리고 답을 받는다. 공부방의 연습·되짚기·시험(study.js)이 쓰고, 글 꾸미기와 시계 그림은 배틀 문제창(game.js)도 함께 쓴다.
import { bare, bold, pics, rich, wordW } from './viz.js';
import { hand } from './hands.js';
import { tracePad } from './trace.js';
import { cols, talk } from './lesson.js';

// 문제 글의 길이에 맞는 글씨 크기(분수 {3/4}는 두 글자로 센다)
export const textSize = (t) => { const s = bare(t).replace(/\{[^}]*\}/g, '00'), n = [...s].length + 5 * (s.split('\n').length - 1); return n > 62 ? 'tiny long' : n > 34 ? 'tiny' : n > 12 || (n > 9 && /[가-힣]{3}/.test(s)) ? 'small' : ''; };
// '\t'이 든 줄은 표처럼 칸을 맞춘다(그림그래프, 친구들의 말, 풀이 ①②③)
export const lined = (t) => t.replace(/(?:[^\n]*\t[^\n]*\n)+/g, (m) => `<span class="q-rows">${m.trim().split(/[\t\n]/).map((c) => `<i>${c}</i>`).join('')}</span>\n`);
export const qText = (q) => lined(bold(rich(String(q.text))));
export const longChoices = (cs) => ((cs || []).some((c) => String(c).replace(/\{[^}]*\}/g, '00').length > 13) ? ' long' : '');

export function drawClock(canvas, clock) {
  if (!canvas || !clock) return; const ctx = canvas.getContext('2d'), W = canvas.width, R = W / 2, turn = Math.PI * 2, u = W / 220; ctx.clearRect(0, 0, W, W); ctx.lineCap = 'butt';
  const line = (a, r1, r2, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * u; ctx.beginPath(); ctx.moveTo(R + Math.cos(a) * r1, R + Math.sin(a) * r1); ctx.lineTo(R + Math.cos(a) * r2, R + Math.sin(a) * r2); ctx.stroke(); };
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1b2a4a'; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.arc(R, R, R - 6 * u, 0, turn); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 60; i++) line((i / 60) * turn, R - 12 * u, i % 5 ? R - 16 * u : R - 22 * u, i % 5 ? 1 : 2.5, '#9aa6c4');      // 분 눈금
  ctx.fillStyle = '#1b2a4a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold ${Math.floor(W * 0.1)}px system-ui, sans-serif`; for (let n = 1; n <= 12; n++) { const a = (n / 12) * turn - Math.PI / 2; ctx.fillText(String(n), R + Math.cos(a) * (R - 34 * u), R + Math.sin(a) * (R - 34 * u)); }
  const { h, m = 0, s, hand: kind } = clock, top = Math.PI / 2; ctx.lineCap = 'round'; line((m / 60) * turn - top, 0, R * 0.72, 5, '#2e6bff'); line((((h % 12) + m / 60) / 12) * turn - top, 0, R * 0.48, 7, '#1b2a4a');      // 긴바늘(분), 짧은바늘(시)은 겹쳐도 보이게 위에
  if (kind === 'hms' && s != null) line((s / 60) * turn - top, 0, R * 0.8, 2, '#e53935'); ctx.fillStyle = '#1b2a4a'; ctx.beginPath(); ctx.arc(R, R, 7 * u, 0, turn); ctx.fill();
}

const mk = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; }, now = () => performance.now();
// 숫자판으로 직접 쓸 수 있는 문제인지(고르기보다 어렵다)
const WRITE = new Set(['계산하기', '이야기 문제', '두 번 생각하는 이야기']);      // 예전 수학 문제 가운데 보기 없이도 물음이 또렷한 유형('가장 큰 수는?' 같은 문제는 보기가 있어야 한다)
export const canPad = (q) => { const n = q.num != null ? q.num : WRITE.has(q.kl) ? q.answer : null; return typeof n === 'number' && Number.isFinite(n) && String(Math.abs(n)).length <= 7 && !q.keep; };

// 문제를 그린다. o: { pad 숫자판으로, test 시험(틀려도 알려 주지 않는다), sfx, art, rng, fast, speak(글, 말), say 읽어 줄 것 { text, lang }, pick(맞았나, 고른 답): 답할 때마다, tag 꼬리표 }
//   → { root, retry(): 다시 고르게 한다, show(): 정답을 보여 주고 끝, off() }
export function askCard(host, q, o = {}) {
  const root = mk('div', `qc${q.kind === 'clock' ? ' with-clock' : ''}`), v = q.v ? pics(q.v) : '', sfx = (k) => { try { if (o.sfx && o.sfx[k]) o.sfx[k](); } catch { /* 소리는 없어도 된다 */ } }; let busy = false, tool = null; const btns = [];
  root.innerHTML = `<div class="qc-q">${o.tag ? `<div class="qc-tag">${o.tag}</div>` : ''}<div class="qc-text ${textSize(q.text)}">${qText(q)}</div>${o.say ? '<button class="qc-hear" aria-label="읽어 주기">🔊</button>' : ''}${v ? `<div class="qc-pic vz-box">${v}</div>` : ''}${q.kind === 'clock' ? '<canvas class="qc-clock" width="440" height="440"></canvas>' : ''}</div><div class="qc-a"></div>`;
  host.replaceChildren(root); const box = root.querySelector('.qc-a'), hear = root.querySelector('.qc-hear'); if (hear) hear.onclick = () => { sfx('tap'); o.speak(o.say.text, o.say.lang); }; if (q.kind === 'clock') drawClock(root.querySelector('.qc-clock'), q.clock);
  const pick = (ok, value) => { if (busy) return; busy = true; o.pick(ok, value); };
  if (q.kind === 'trace') { tool = tracePad(box, q.glyph, { note: q.x, sfx: o.sfx, busy: () => busy, done: () => pick(true, q.glyph) }); box.classList.add('qc-trace'); }
  else if (o.pad && canPad(q)) {
    box.classList.add('qc-pad'); const mount = () => { const w = mk('div'); box.replaceChildren(w); tool = hand(w, ['type', q.num != null ? q.num : q.answer, ...(q.u ? [{ u: q.u }] : [])], { sfx: { ...o.sfx, wrong() {}, correct() {} }, rng: o.rng, fast: o.fast, ok: () => pick(true, q.answer), bad: () => pick(false, null) }); }; mount(); root._again = mount;
  } else {
    const k = q.choices.length === 2 ? 2 : cols(q.choices), g = mk('div', 'qc-opts'); g.style.setProperty('--k', k); g.style.setProperty('--w', wordW(q.choices)); if (k === 1) g.classList.add('rows'); box.append(g);
    for (const c of q.choices) { const b = mk('button', 'qc-opt', rich(String(c))); b.type = 'button'; b.dataset.c = c; btns.push(b); g.append(b); b.onclick = () => { if (busy || b.disabled) return; const ok = String(c) === String(q.answer); if (!o.test) b.classList.add(ok ? 'yes' : 'no'); else b.classList.add('on'); pick(ok, c); }; }
  }
  if (o.say && o.say.auto && o.speak) setTimeout(() => { if (root.isConnected && !busy) o.speak(o.say.text, o.say.lang); }, 300);
  return {
    root, retry() { busy = false; for (const b of btns) if (b.classList.contains('no')) b.disabled = true; if (root._again) root._again(); }, show() { busy = true; for (const b of btns) { b.disabled = true; if (String(b.dataset.c) === String(q.answer)) b.classList.add('yes'); } }, off() { busy = true; if (tool && tool.off) tool.off(); },
    // 시험용: 정답을 누른다 / 틀린 답을 누른다
    solve(ok = true) { if (btns.length) (btns.find((b) => !b.disabled && (String(b.dataset.c) === String(q.answer)) === ok) || btns[0]).click(); else if (tool && tool.fill && q.kind === 'trace') tool.fill(); else if (tool && tool.solve) return tool.solve(0); return null; },
  };
}

// 손으로 해 보기 한 장(단원의 활동): { say, do: 도구 또는 도구들, h, ok }. o: { sfx, art, rng, fast, speak, tell(글, 종류), done(한 번도 안 틀렸나) }
export function actCard(host, act, o = {}) {
  const root = mk('div', 'qc act', `<div class="qc-q"><div class="qc-tag">✋ 손으로 해 보기</div><div class="qc-text ${textSize(act.say.replace(/\*/g, ''))}">${talk(act.say)}</div><button class="qc-hear" aria-label="읽어 주기">🔊</button>${act.v ? `<div class="qc-pic vz-box">${pics(act.v)}</div>` : ''}</div><div class="qc-a"></div><button class="ls-aid hidden">👀 어떻게 하는지 보여 줘</button>`), list = Array.isArray(act.do[0]) ? act.do : [act.do]; host.replaceChildren(root);
  const box = root.querySelector('.qc-a'), aid = root.querySelector('.ls-aid'); let k = 0, miss = 0, all = 0, tool = null, shown = false; root.querySelector('.qc-hear').onclick = () => o.speak(act.say);
  const run = () => { box.replaceChildren(); miss = 0; aid.classList.add('hidden'); tool = hand(box, list[k], { sfx: o.sfx, art: o.art, rng: o.rng, fast: o.fast, speak: (t) => o.speak(t), tell: (t) => o.tell(t, 'good'), bad: (t) => { miss++; all++; o.tell(t || (miss > 1 && act.h) || '괜찮아, 다시 해 보자!', ''); if (miss > 2) aid.classList.remove('hidden'); }, ok: () => { aid.classList.add('hidden'); if (++k < list.length) { o.tell('좋아! 하나 더 해 보자!', 'good'); setTimeout(run, o.fast ? 0 : 700); } else o.done(!all && !shown); } }); };
  run(); aid.onclick = () => { shown = true; aid.classList.add('hidden'); o.tell('잘 봐! 이렇게 하는 거야.', 'good'); tool.solve(); }; return { root, off() { if (tool) tool.off(); }, solve: () => tool.solve(0) };
}
