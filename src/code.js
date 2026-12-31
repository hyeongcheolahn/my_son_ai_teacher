// 코딩 놀이판: 명령 블록을 쌓아 포켓몬을 깃발까지 보낸다(수업·연습이 함께 쓴다). 계산(runCode)과 화면(codeBoard)이 나뉘어 있다.
// 문제 = { w, h, at:[x,y], dir(0위 1오른쪽 2아래 3왼쪽), to:[x,y], wall:[[x,y]], berry:[[x,y]], use:[쓸 수 있는 블록], max: 블록 수, start: 처음부터 놓인 명령(버그 잡기), sol: 답 하나, box: 답의 묶음 }
//        또는 무늬 찍기 = { draw:'🔴🔵/🔴🔵'(/는 줄 바꾸기), use:['🔴','🔵','/','반복'], max, sol }
// 명령 = '앞' '왼' '오른' '줍기' '묶음' | ['반복', 3, [명령…]] | ['만약', '막힘', [명령…], [아니면…]] | ['동안', '도착아님', [명령…]]
import { viz, CODE, CONDS } from './viz.js';

const D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const count = (list) => (list || []).reduce((n, b) => n + 1 + (Array.isArray(b) ? count(b[2]) + count(b[3]) : 0), 0);
// 명령을 끝까지 해 본다 → { end: 'ok'|'wall'|'short'|'berry'|'none'|'long'|'draw', steps: [한 걸음마다 모습], x, y, dir, out }
export function runCode(p, prog, box = [], limit = 400) {
  let [x, y] = p.at || [0, 0], d = p.dir == null ? 1 : p.dir, n = 0, end = null, out = ''; const left = new Set((p.berry || []).map(String)), steps = [], wall = (a, b) => a < 0 || b < 0 || a >= p.w || b >= p.h || (p.wall || []).some(([i, j]) => i === a && j === b), front = () => [x + D[d][0], y + D[d][1]];
  const is = { 막힘: () => wall(...front()), 열림: () => !wall(...front()), 열매: () => left.has(`${x},${y}`), 도착아님: () => !(p.to && x === p.to[0] && y === p.to[1]) }, note = (at, more) => steps.push({ x, y, d, at, out, left: [...left], ...more });
  const go = (list, path) => {
    for (let i = 0; i < list.length && !end; i++) {
      const b = list[i], at = [...path, i].join('.'); if (++n > limit) { end = 'long'; return; }
      if (b === '앞') { const [a, c] = front(); if (wall(a, c)) { note(at, { hit: [a, c] }); end = 'wall'; } else { x = a; y = c; note(at); } }
      else if (b === '왼' || b === '오른') { d = (d + (b === '왼' ? 3 : 1)) % 4; note(at); }
      else if (b === '줍기') { if (left.delete(`${x},${y}`)) note(at, { got: true }); else { note(at); end = 'none'; } }
      else if (b === '묶음') { note(at); if (!box.length) end = 'empty'; else go(box, ['b']); }
      else if (!Array.isArray(b)) { out += b; note(at); }
      else { const [k, v, body, more] = b; if (k === '반복') { for (let j = 0; j < v && !end; j++) go(body, [...path, i]); } else if (k === '만약') { note(at); go(is[v]() ? body : more || [], [...path, i, is[v]() ? '' : 'e'].filter((z) => z !== '')); } else if (k === '동안') { while (is[v]() && !end) { if (++n > limit || !body.length) { end = 'long'; return; } go(body, [...path, i]); } } }
    }
  };
  go(prog, []); if (!end) end = p.draw != null ? (out === p.draw ? 'ok' : 'draw') : p.to && (x !== p.to[0] || y !== p.to[1]) ? 'short' : left.size ? 'berry' : 'ok'; return { end, steps, x, y, dir: d, out };
}
export const SAY = { wall: '쿵! 부딪혔어. 어디서 돌아야 할까?', short: '아직 깃발에 못 갔어. 어느 명령이 모자랄까?', berry: '열매가 남았어! 열매 위에서 ‘줍기’를 해 봐.', none: '여기에는 열매가 없어. 줍는 곳을 다시 볼까?', long: '끝나지 않아! 반복을 다시 살펴볼까?', draw: '무늬가 조금 달라. 차례를 다시 볼까?', empty: '📦 묶음이 비어 있어. 먼저 묶음을 채워 줘!' };

const mk = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; }, wait = (ms) => new Promise((r) => setTimeout(r, ms)), copy = (x) => JSON.parse(JSON.stringify(x || []));
const LOOP = { 반복: (v) => `🔁 <em>${v}</em>번 반복하기`, 만약: (v) => `❓ 만약 <em>${CONDS[v]}</em>`, 동안: (v) => `🔄 <em>${CONDS[v]}</em> 반복` };
const palName = (b) => (Array.isArray(b) ? LOOP[b[0]](b[1]).replace(/<\/?em>/g, '') : b === '/' ? '↵ 줄 바꾸기' : CODE[b] ? CODE[b][0] : `${b} 찍기`), palCls = (b) => (Array.isArray(b) ? (b[0] === '만약' ? 'if' : 'loop') : CODE[b] ? CODE[b][1] : 'do');
// 놀이판 화면. on: { sfx, art: 함께 다니는 포켓몬 그림 주소, ok(별 수), bad(말), fast: 시험용 } → { next, off, prog }
export function codeBoard(host, p, on = {}) {
  const root = mk('div', 'cb'), view = mk('div', 'cb-view'), list = mk('div', 'cb-prog'), pal = mk('div', 'cb-pal'), ctl = mk('div', 'cb-ctl'); root.append(view, list, pal, ctl); host.append(root); const play = (k) => { try { if (on.sfx && on.sfx[k]) on.sfx[k](); } catch { /* 소리는 없어도 된다 */ } };
  let prog = copy(p.start), box = [], busy = false, over = false, dead = false, hot = null, cur = { l: prog, i: prog.length }; const boxed = (p.use || []).includes('묶음'), max = p.max || 99, used = () => count(prog) + count(box);
  // ---- 놀이판 ----
  const draw = p.draw != null, tgt = (s) => s.split('/').map((r) => `<div>${[...r].join('') || '&nbsp;'}</div>`).join(''); let me = null;
  const board = (s = {}) => {
    if (draw) { view.innerHTML = `<div class="cb-draw"><small>만들 무늬</small><div class="d">${tgt(p.draw)}</div></div><div class="cb-draw"><small>내 무늬</small><div class="d">${tgt(s.out || '')}</div></div>`; return; }
    if (!me) { view.innerHTML = '<div class="cb-map"></div>'; const m = view.firstChild; m.append(mk('div', 'cb-floor'), me = mk('div', 'cb-me', `<i></i>${on.art ? `<img src="${on.art}" alt="">` : '<b>🐾</b>'}`)); me.style.setProperty('--w', 100 / p.w); me.style.setProperty('--h', 100 / p.h); }
    const left = s.left ? s.left.map((t) => t.split(',').map(Number)) : p.berry; view.querySelector('.cb-floor').innerHTML = viz(['board', { ...p, at: null, berry: left }]); const x = s.x == null ? p.at[0] : s.x, y = s.y == null ? p.at[1] : s.y, d = s.d == null ? (p.dir == null ? 1 : p.dir) : s.d; let r = +(me.dataset.r || d * 90); while (((r - d * 90) % 360 + 360) % 360) r += ((d * 90 - r) % 360 + 540) % 360 - 180; me.dataset.r = r; me.style.left = `${(x / p.w) * 100}%`; me.style.top = `${(y / p.h) * 100}%`; me.style.setProperty('--r', `${r}deg`); me.classList.toggle('hit', !!s.hit); if (s.hit) { me.style.setProperty('--dx', `${(s.hit[0] - x) * 30}%`); me.style.setProperty('--dy', `${(s.hit[1] - y) * 30}%`); }
  };
  // ---- 명령 목록: 누르면 고르고(✕로 지우기), 점선 칸이 다음 블록이 들어갈 자리다 ----
  const caret = () => mk('div', 'cb-caret', '여기에 블록이 들어가'), pick = (l, i) => { cur = { l, i }; play('tap'); show(); };
  const row = (l, path) => {
    const g = mk('div', 'cb-list'); l.forEach((b, i) => {
      if (cur.l === l && cur.i === i) g.append(caret()); const id = [...path, i].join('.'), e = mk('div', `cb-b ${palCls(b)}${hot === id ? ' hot' : ''}${cur.l === l && cur.i === i + 1 && !busy ? ' sel' : ''}`), h = mk('button', 'cb-h', Array.isArray(b) ? LOOP[b[0]](b[1]) : palName(b)); h.type = 'button'; h.onclick = (ev) => { if (busy || over) return; if (Array.isArray(b) && ev.target.tagName === 'EM') { play('tap'); if (b[0] === '반복') b[1] = b[1] >= 9 ? 2 : b[1] + 1; else { const c = p.cond || Object.keys(CONDS).filter((k) => (k === '도착아님') === (b[0] === '동안')); b[1] = c[(c.indexOf(b[1]) + 1) % c.length]; } return show(); } pick(l, i + 1); }; e.append(h);
      const x = mk('button', 'cb-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', '이 블록 지우기'); x.onclick = () => { if (busy || over) return; l.splice(i, 1); pick(l, i); }; h.after(x);
      if (Array.isArray(b)) { e.append(row(b[2], [...path, i])); if (b[0] === '만약' && (b[3] || p.els)) { b[3] = b[3] || []; e.append(mk('div', 'cb-else', '아니면'), row(b[3], [...path, i, 'e'])); } } g.append(e);
    });
    if (cur.l === l && cur.i >= l.length) g.append(caret()); else { const a = mk('button', 'cb-add', '＋'); a.type = 'button'; a.setAttribute('aria-label', '여기에 넣기'); a.onclick = () => { if (!busy && !over) pick(l, l.length); }; g.append(a); } return g;
  };
  const show = () => { list.innerHTML = ''; if (boxed) { const f = mk('div', 'cb-fn', '<b>📦 묶음 만들기</b>'); f.append(row(box, ['b'])); list.append(f, mk('div', 'cb-main', '▶ 시작하면')); } list.append(row(prog, [])); const n = used(); info.innerHTML = p.max ? `블록 <b class="${n > max ? 'no' : ''}">${n}</b> / ${max}` : `블록 <b>${n}</b>`; pal.querySelectorAll('button').forEach((b) => { b.disabled = busy || over; }); goB.disabled = busy || over; };
  const add = (b) => { if (busy || over) return; if (used() >= max + 4) { play('wrong'); return on.bad && on.bad('블록이 너무 많아. 안 쓰는 것을 ✕로 지워 볼까?'); } const v = copy([b])[0]; cur.l.splice(cur.i, 0, v); if (Array.isArray(v)) cur = { l: v[2], i: 0 }; else cur.i++; play('tap'); show(); const c = list.querySelector('.cb-caret'); if (c) c.scrollIntoView({ block: 'nearest' }); };
  for (const u of p.use || []) { const b = u === '반복' ? ['반복', 2, []] : u === '만약' ? ['만약', (p.cond || ['막힘'])[0], []] : u === '동안' ? ['동안', '도착아님', []] : u, e = mk('button', `cb-p ${palCls(b)}`, palName(b)); e.type = 'button'; e.onclick = () => add(b); e.dataset.k = Array.isArray(b) ? b[0] : b; pal.append(e); }
  const goB = mk('button', 'cb-go', '▶ 실행'), re = mk('button', 'cb-re', '↺ 처음으로'), info = mk('span', 'cb-n'); goB.type = re.type = 'button'; ctl.append(re, info, goB); re.onclick = () => { if (busy || over) return; play('tap'); prog = copy(p.start); box = []; cur = { l: prog, i: prog.length }; board(); show(); };
  goB.onclick = async () => {
    if (busy || over) return; if (!count(prog)) { play('wrong'); return on.bad && on.bad('아래의 블록을 눌러서 명령을 먼저 쌓아 봐!'); } busy = true; play('tap'); board(); show(); const r = runCode(p, prog, box), T = on.fast ? 0 : Math.max(150, Math.min(430, 7000 / (r.steps.length || 1))); await wait(T);
    for (const s of r.steps) { if (dead) return; hot = s.at; list.querySelectorAll('.hot').forEach((e) => e.classList.remove('hot')); show(); board(s); if (!on.fast) play(s.hit ? 'wrong' : s.got ? 'correct' : 'tap'); await wait(T); if (s.hit) me.classList.remove('hit'); }
    hot = null; busy = false; if (dead) return; const many = used() > max; if (r.end === 'ok' && !many) { over = true; show(); root.classList.add('done'); return on.ok && on.ok(used() <= (p.best || count(p.sol) + count(p.box)) ? 3 : 2); } show(); play('wrong'); if (on.bad) on.bad(r.end === 'ok' ? `도착했어! 그런데 블록은 ${max}개까지야. 반복으로 줄여 볼까?` : SAY[r.end]); await wait(on.fast ? 0 : 700); if (!dead && !busy) board();
  };
  board(); show();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return { off() { dead = true; }, state: () => ({ prog, box, busy, over }), next: () => (over ? null : busy ? () => {} : same(prog, p.sol) && same(box, p.box || []) ? goB : () => { prog = copy(p.sol); box = copy(p.box); cur = { l: prog, i: prog.length }; board(); show(); }) };
}
