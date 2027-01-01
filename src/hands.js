// 손으로 해 보는 도구(교구) — 개념 수업과 연습이 함께 쓴다.
// 도구 하나는 ['이름', 값…, {옵션}] 꼴의 글자·숫자뿐인 표현이다(그림 viz.js와 같은 방식).
//   const h = hand(그릴 곳, ['fill', 7], { ok, bad(말), sfx, rng })   →   h.solve() 차례대로 보여 주기, h.off() 그만하기
// 도구마다 하는 법과 쓰는 법을 바로 위의 한 줄에 적었다. 모든 조작은 '누르기'만으로 된다(끌기 없음).
import { viz, rich, CODE } from './viz.js';
import { shuffle } from './mathq.js';
import { ya, eul } from './unitkit.js';
import { tracePad } from './trace.js';
import { codeBoard } from './code.js';

const mk = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const press = (e) => (typeof e === 'function' ? e() : e.dispatchEvent(new MouseEvent('click', { bubbles: true })));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 카드 한 장의 앞면: '글', ['큰 글(그림 글자)', '작은 글'], { v: 그림 }
export const face = (x, s) => (x && x.v ? viz(x.v) : Array.isArray(x) ? `<b class="${s || size(x[0])}">${rich(x[0])}</b>${x[1] ? `<small>${rich(x[1])}</small>` : ''}` : `<b class="${s || size(x)}">${rich(x)}</b>`);
const size = (t) => { const s = String(t).replace(/\{[^}]*\}/g, '0'), n = [...s].reduce((a, c) => a + (/[ㄱ-힣一-鿿]/.test(c) ? 1 : 0.6), 0); return n <= 2.4 ? 'l' : n <= 7 ? 'm' : 's'; };
// 함께 놓이는 카드는 글자 크기를 맞춘다(가장 긴 것에)
const faces = (items) => { const s = items.filter((x) => !(x && x.v)).map((x) => size(Array.isArray(x) ? x[0] : x)).sort((a, b) => 'lms'.indexOf(b) - 'lms'.indexOf(a))[0]; return (x) => face(x, s); };
// '#'이 든 표현에 값을 넣는다: '=#*2' → 수, '<#*2>개' → 글
const calc = (s, x) => { const t = s.replace(/#/g, `(${x})`); if (!/^[\d+\-*/(). ]+$/.test(t)) return NaN; return Math.round(Function(`return ${t}`)() * 1000) / 1000; };
const put = (t, x) => (Array.isArray(t) ? t.map((y) => put(y, x)) : t && typeof t === 'object' ? Object.fromEntries(Object.entries(t).map(([k, y]) => [k, put(y, x)])) : typeof t !== 'string' ? t : t === '#' ? x : t[0] === '=' ? calc(t.slice(1), x) : t.replace(/<([^<>]*#[^<>]*)>/g, (_, e) => calc(e, x)));

const H = {
  // ['tap', ['🍎','🚗','🍌'], [0,2]]  맞는 것을 모두 찾아 누르기. 카드는 섞여 나온다
  tap(c, items, right) {
    const left = new Set(right), at = [], f = faces(items), g = c.add('div', 'hd-cards'); g.style.setProperty('--k', c.o.cols || (items.length <= 4 ? 2 : 3));
    for (const i of c.mix(items.map((_, i) => i))) { const b = at[i] = c.btn(g, 'hd-card', f(items[i]), () => { if (left.delete(i)) { b.classList.add('on'); b.disabled = true; c.tick(); if (left.size) c.tell(`좋아! ${left.size}개 더 찾아봐.`); else c.ok(); } else if (!right.includes(i)) c.bad('', b); }); }
    return () => (left.size ? at[[...left][0]] : null);
  },
  // ['fill', 7, { of: 10, have: 0 }]  열 칸 상자에 수만큼 채우기. have: 처음부터 있는 것
  fill(c, goal) {
    const of = c.o.of || 10, have = c.o.have || 0, g = c.add('div', 'hd-ten'), cells = []; let n = have;
    const draw = () => { cells.forEach((b, i) => { b.className = `hd-cell${i < n ? (i < have ? ' a' : ' b') : ''}`; b.innerHTML = i < n && c.o.emoji ? c.o.emoji : ''; }); c.num(`${n}개`); };
    for (let i = 0; i < of; i++) cells.push(c.btn(g, 'hd-cell', '', () => { n = i < n ? Math.max(have, n - 1) : n + 1; c.tap(); draw(); }, `${i + 1}번째 칸`)); g.style.setProperty('--k', of <= 5 ? of : 5);
    const go = c.check(() => n === goal || (n < goal ? `지금은 ${n}개야. 더 놓아 볼까?` : `지금은 ${n}개야. 조금 빼 볼까?`)); draw();
    return () => (n < goal ? cells[n] : n > goal ? cells[n - 1] : go);
  },
  // ['build', 243]  백·십·일 모형을 더하고 빼서 수 만들기
  build(c, goal) {
    const unit = [1000, 100, 10, 1].slice(-String(c.o.max || goal).length), name = { 1000: '천', 100: '백', 10: '십', 1: '일' }; let n = c.o.from || 0; const pic = c.add('div', 'hd-pic'), row = c.add('div', 'hd-build'), up = {}, down = {}, val = {}, dig = (u, x = n) => Math.floor(x / u) % 10;
    const draw = () => { pic.innerHTML = n ? `<div class="vz-one">${viz(['blocks', n])}</div>` : '<div class="hd-none">아래의 ＋를 눌러 봐</div>'; for (const u of unit) val[u].textContent = dig(u); c.num(n); };
    for (const u of unit) { const w = mk('div', `u${u}`); row.append(w); up[u] = c.btn(w, 'hd-pm', '＋', () => { if (dig(u) < 9) { n += u; c.tap(); draw(); } }, `${name[u]} 하나 더하기`); val[u] = mk('b'); w.append(val[u], mk('small', '', name[u])); down[u] = c.btn(w, 'hd-pm', '－', () => { if (dig(u)) { n -= u; c.tap(); draw(); } }, `${name[u]} 하나 빼기`); }
    const go = c.check(() => n === goal || `지금은 ${ya(n)}. ${unit.filter((u) => dig(u) !== dig(u, goal)).map((u) => name[u])[0]}의 자리를 다시 볼까?`); draw();
    return () => { const u = unit.find((v) => dig(v) !== dig(v, goal)); return u ? (dig(u) < dig(u, goal) ? up[u] : down[u]) : go; };
  },
  // ['hop', 0, 10, 3, 7, { by: [1], line: {} }]  수직선(0~10)의 3에서 뛰어 7에 가기. by: 한 번에 뛰는 칸
  hop(c, from, to, start, goal) {
    let at = start; const hops = [], by = c.o.by || [1], pic = c.add('div', 'hd-pic'), row = c.add('div', 'hd-row'), b = {}, draw = () => { pic.innerHTML = `<div class="vz-one">${viz(['line', from, to, { ...(c.o.line || {}), hops: hops.map(([x, y]) => [x, y, y > x ? `+${r3(y - x)}` : `${r3(y - x)}`]), marks: [[at, '']] }])}</div>`; c.num(`지금 ${at}`); }, r3 = (x) => Math.round(x * 1000) / 1000;
    const move = (d) => { const y = r3(at + d); if (y < from || y > to) return c.bad('거기는 수직선 밖이야!'); const last = hops[hops.length - 1]; if (last && last[0] === y) hops.pop(); else hops.push([at, y]); at = y; c.tap(); draw(); };
    for (const d of [...by].reverse()) b[-d] = c.btn(row, 'hd-jump', `◀ ${d}칸`, () => move(-d)); for (const d of by) b[d] = c.btn(row, 'hd-jump go', `${d}칸 ▶`, () => move(d));
    const go = c.check(() => at === goal || `지금은 ${at}에 있어. 어디로 가야 할까?`); draw();
    return () => { const d = r3(goal - at), s = Math.sign(d); return d ? b[s * [...by].sort((x, y) => y - x).find((x) => x <= Math.abs(d) + 1e-9)] || go : go; };
  },
  // ['share', 13, 4, { emoji: '🍓' }]  접시마다 똑같이 나누기(남는 것은 남긴다)
  share(c, total, plates) {
    const e = c.o.emoji || '🍓', q = Math.floor(total / plates), n = Array(plates).fill(0), pile = c.add('div', 'hd-pile'), g = c.add('div', 'hd-plates'), ps = [], left = () => total - n.reduce((a, b) => a + b, 0); g.style.setProperty('--k', plates > 4 ? Math.ceil(plates / 2) : plates);
    const draw = () => { pile.innerHTML = left() ? e.repeat(left()) : '<small>다 나누었어</small>'; ps.forEach((p, i) => { p.innerHTML = `<span>${e.repeat(n[i])}</span><b>${n[i]}</b>`; }); };
    for (let i = 0; i < plates; i++) ps.push(c.btn(g, 'hd-plate', '', () => { if (!left()) return c.bad('남은 게 없어. 다시 하려면 ↺ *처음부터* 단추를 눌러!'); n[i]++; c.tap(); draw(); }, `${i + 1}번 접시`)); const re = c.btn(c.root, 'hd-re', '↺ 처음부터', () => { n.fill(0); draw(); });
    const go = c.check(() => (n.some((x) => x !== n[0]) ? '접시마다 개수가 달라. 똑같이 나눠 볼까?' : left() >= plates ? '아직 하나씩 더 나눌 수 있어!' : true)); draw();
    return () => { const i = n.findIndex((x) => x < q); return n.some((x) => x > q) ? re : i >= 0 ? ps[n.indexOf(Math.min(...n))] : go; };
  },
  // ['take', 13, 4, { emoji: '🍓' }]  4개씩 묶어 덜어 내기(몇 묶음, 남은 것은 몇 개)
  take(c, total, per) {
    let k = 0; const e = c.o.emoji || '🍓', pic = c.add('div', 'hd-take'), b = c.btn(c.root, 'hd-jump go', `${per}개 묶기`, () => { if (total - k * per < per) return c.bad(`${total - k * per}개로는 ${per}개를 못 묶어!`, b); k++; c.tap(); draw(); }), draw = () => { pic.innerHTML = Array.from({ length: k }, () => `<span class="g">${e.repeat(per)}</span>`).join('') + (total - k * per ? `<span>${e.repeat(total - k * per)}</span>` : ''); c.num(`${k}묶음${total - k * per ? ` · 남은 것 ${total - k * per}개` : ''}`); };
    const go = c.check(() => total - k * per < per || `아직 ${eul(`${per}개`)} 더 묶을 수 있어!`, '더는 못 묶어!'); draw(); return () => (total - k * per >= per ? b : go);
  },
  // ['paint', 3, 4, { pie: true }]  4칸 가운데 3칸 색칠하기. 칸이 20개보다 많으면 누른 칸까지 한꺼번에 칠한다
  paint(c, n, d) {
    const on = new Set(), many = d > 20, w = c.add('div', 'hd-pic'), W = 280, parts = [], cols = many ? 10 : d, at = (i) => { const a = (i / d) * 2 * Math.PI - Math.PI / 2, z = ((i + 1) / d) * 2 * Math.PI - Math.PI / 2, p = (t) => `${100 + 92 * Math.cos(t)} ${100 + 92 * Math.sin(t)}`; return `<path data-i="${i}" d="M100 100L${p(a)}A92 92 0 ${1 / d > 0.5 ? 1 : 0} 1 ${p(z)}Z"/>`; }, S = many ? 26 : W / d, Hh = many ? 26 : 70;
    w.innerHTML = c.o.pie ? `<svg class="hd-svg" viewBox="0 0 200 200">${Array.from({ length: d }, (_, i) => at(i)).join('')}</svg>` : `<svg class="hd-svg wide" viewBox="-2 -2 ${cols * S + 4} ${Math.ceil(d / cols) * Hh + 4}">${Array.from({ length: d }, (_, i) => `<rect data-i="${i}" x="${(i % cols) * S}" y="${Math.floor(i / cols) * Hh}" width="${S}" height="${Hh}"/>`).join('')}</svg>`;
    const draw = () => { parts.forEach((p, i) => p.classList.toggle('on', on.has(i))); c.num(many ? `${on.size}칸` : `${on.size}칸 색칠`); }; w.querySelectorAll('[data-i]').forEach((p, i) => { parts.push(p); p.addEventListener('click', () => { if (c.over()) return; if (many) { const keep = on.size === i + 1 ? i : i + 1; on.clear(); for (let k = 0; k < keep; k++) on.add(k); } else if (!on.delete(i)) on.add(i); c.tap(); draw(); }); });
    const go = c.check(() => on.size === n || `지금은 ${on.size}칸이야. ${on.size < n ? '더 칠해' : '조금 지워'} 볼까?`); draw();
    return () => (on.size === n ? go : many ? parts[n - 1] : on.size < n ? parts.find((_, i) => !on.has(i)) : parts[[...on][0]]);
  },
  // ['slide', { min: 10, max: 170, step: 10, start: 30, goal: 90, v: ['angle', '#'], label: '<#>도' }]  막대를 움직여 그림을 바꾸며 찾기. '#' 자리에 지금 값이 들어간다('=#*2'처럼 셈도 된다)
  slide(c) {
    const o = c.o, st = o.step || 1, pic = c.add('div', 'hd-pic'), lab = c.add('div', 'hd-lab'), row = c.add('div', 'hd-slide'); let x = o.start == null ? o.min : o.start; const set = (v) => { x = Math.min(o.max, Math.max(o.min, Math.round((o.min + Math.round((v - o.min) / st) * st) * 1000) / 1000)); r.value = x; draw(); }, down = c.btn(row, 'hd-pm', '－', () => { c.tap(); set(x - st); }, '줄이기'), r = mk('input'), up = c.btn(row, 'hd-pm', '＋', () => { c.tap(); set(x + st); }, '늘리기'), draw = () => { pic.innerHTML = o.v ? `<div class="vz-one">${viz(put(o.v, x))}</div>` : ''; lab.innerHTML = rich(put(o.label || '<#>', x)); };
    Object.assign(r, { type: 'range', min: o.min, max: o.max, step: st, value: x, ariaLabel: '값 바꾸기' }); r.oninput = () => { if (!c.over()) set(+r.value); }; row.insertBefore(r, up);
    const go = c.check(() => Math.abs(x - o.goal) <= (o.tol || 0) + 1e-9 || (o.miss ? rich(put(o.miss, x)) : x < o.goal ? '조금 더 늘려 볼까?' : '조금 더 줄여 볼까?')); draw(); return () => (Math.abs(x - o.goal) <= (o.tol || 0) + 1e-9 ? go : () => set(o.goal));
  },
  // ['order', ['알', '애벌레', '번데기', '나비']]  차례대로 누르기(맞는 순서로 적으면 섞여 나온다)
  order(c, items) {
    const key = (x) => JSON.stringify(x), f = faces(items), line = c.add('div', 'hd-line'), g = c.add('div', 'hd-cards'), at = []; let k = 0; g.style.setProperty('--k', c.o.cols || (items.length <= 4 ? 2 : 3)); const slots = items.map((_, i) => { const s = mk('span', '', `<i>${i + 1}</i>`); line.append(s); return s; });
    for (const i of c.mix(items.map((_, i) => i), true)) { const b = at[i] = c.btn(g, 'hd-card', f(items[i]), () => { if (key(items[i]) !== key(items[k])) return c.bad(k ? '그다음은 무엇일까?' : '맨 처음은 무엇일까?', b); slots[k].innerHTML = f(items[i]); slots[k].classList.add('on'); b.disabled = true; b.classList.add('gone'); c.tick(); if (++k === items.length) c.ok(); }); }
    return () => (k < items.length ? at.find((b, i) => !b.disabled && key(items[i]) === key(items[k])) : null);
  },
  // ['match', [['山', '메 산'], ['水', '물 수']]]  왼쪽과 오른쪽의 짝 찾기
  match(c, pairs) {
    const g = c.add('div', 'hd-match'), fl = faces(pairs.map((p) => p[0])), fr = faces(pairs.map((p) => p[1])), L = [], R = [], text = (x) => JSON.stringify(x); let a = null, z = null, n = 0; const pick = (side, i) => {
      if (side) z = z === i ? null : i; else a = a === i ? null : i; L.forEach((b, j) => b.classList.toggle('pick', j === a)); R.forEach((b, j) => b.classList.toggle('pick', j === z)); if (a == null || z == null) return c.tap();
      const p = L[a], q = R[z]; p.classList.remove('pick'); q.classList.remove('pick'); if (a === z || text(pairs[a][1]) === text(pairs[z][1]) || text(pairs[a][0]) === text(pairs[z][0])) { for (const b of [p, q]) { b.disabled = true; b.classList.add('on'); b.style.setProperty('--h', n); b.insertAdjacentHTML('beforeend', `<u>${n + 1}</u>`); } c.tick(); if (++n === pairs.length) c.ok(); } else { c.bad('', q); p.classList.add('no'); setTimeout(() => p.classList.remove('no'), 420); } a = z = null;
    };
    const l = c.mix(pairs.map((_, i) => i)), r = c.mix(pairs.map((_, i) => i), true); l.forEach((i, k) => { L[i] = c.btn(g, 'hd-card', fl(pairs[i][0]), () => pick(0, i)); R[r[k]] = c.btn(g, 'hd-card', fr(pairs[r[k]][1]), () => pick(1, r[k])); });
    return () => { if (n === pairs.length) return null; if (a != null) return R.find((b, j) => !b.disabled && (j === a || text(pairs[j][1]) === text(pairs[a][1]))); return L.find((b) => !b.disabled); };
  },
  // ['sort', ['고체', '액체'], [['얼음', 0], ['물', 1]]]  카드를 알맞은 바구니에 넣기
  sort(c, bins, cards) {
    const q = c.mix(cards.map((_, i) => i)), f = faces(cards.map((x) => x[0])), top = c.add('div', 'hd-now'), g = c.add('div', 'hd-bins'), bs = []; let k = 0; g.style.setProperty('--k', bins.length === 4 ? 2 : bins.length);
    const draw = () => { top.innerHTML = k < q.length ? `<div class="hd-card">${f(cards[q[k]][0])}</div><small>${q.length - k}장 남았어</small>` : ''; };
    bins.forEach((t, i) => { const b = c.btn(g, 'hd-bin', `<b>${rich(t)}</b><div></div>`, () => { if (k >= q.length) return; const x = cards[q[k]]; if (x[1] !== i) return c.bad(x[2] || '', top.firstChild); b.lastChild.insertAdjacentHTML('beforeend', `<span>${rich(Array.isArray(x[0]) ? x[0].filter(Boolean).join(' ') : x[0])}</span>`); k++; c.tick(); draw(); if (k === q.length) c.ok(); }); bs.push(b); }); draw();
    return () => (k < q.length ? bs[cards[q[k]][1]] : null);
  },
  // ['pick', ['큰 개', { v: ['frac', [[1, 4]]] }], 0, { say: 'cat' }]  하나 고르기(그림도 된다). say: 들려줄 소리(영어 듣기)
  pick(c, items, right) {
    if (c.o.say) { const s = c.btn(c.root, 'hd-hear', '🔊 듣기', () => c.speak(c.o.say)); s.dataset.say = c.o.say; setTimeout(() => c.speak(c.o.say), 350); }
    const g = c.add('div', 'hd-cards'), f = faces(items), at = []; g.style.setProperty('--k', c.o.cols || (items.length === 3 && items.every((x) => !x.v) ? 3 : items.some((x) => x.v && ['line', 'bars', 'code', 'text'].includes(x.v[0])) ? 1 : 2)); for (const i of c.o.keep ? items.map((_, i) => i) : c.mix(items.map((_, i) => i))) { const b = at[i] = c.btn(g, 'hd-card', f(items[i]), () => { if (i === right) { b.classList.add('on'); c.ok(); } else { c.bad((c.o.miss || [])[i] || '', b); b.classList.add('dim'); } }); }
    return () => at[right];
  },
  // ['spell', '나비', { extra: '고래' }] 또는 ['spell', ['I', 'like', 'apples.'], { extra: ['apple'] }]  글자·낱말 조각을 눌러 완성하기. extra: 섞어 놓을 틀린 조각
  spell(c, word) {
    const parts = typeof word === 'string' ? [...word] : word, extra = c.o.extra ? (typeof c.o.extra === 'string' ? [...c.o.extra] : c.o.extra) : [], tiles = [...parts, ...extra], line = c.add('div', `hd-line${typeof word === 'string' ? '' : ' words'}`), g = c.add('div', 'hd-tiles'), at = [], put = Array(parts.length).fill(null);
    const slots = parts.map((_, i) => c.btn(line, 'hd-slot', '', () => { if (put[i] == null) return; at[put[i]].disabled = false; put[i] = null; c.tap(); draw(); }, `${i + 1}번째 칸`)), draw = () => slots.forEach((s, i) => { s.innerHTML = put[i] == null ? '&nbsp;' : rich(tiles[put[i]]); s.classList.toggle('on', put[i] != null); });
    for (const i of c.mix(tiles.map((_, i) => i), true)) at[i] = c.btn(g, 'hd-tile', rich(tiles[i]), () => { const k = put.indexOf(null); if (k < 0) return; put[k] = i; at[i].disabled = true; c.tap(); draw(); if (put.includes(null)) return; const no = put.map((t, j) => tiles[t] !== parts[j]); if (!no.includes(true)) { slots.forEach((s) => s.classList.add('good')); return c.ok(); } c.bad('조금 달라. 다시 놓아 볼까?', line); put.forEach((t, j) => { if (no[j]) { at[t].disabled = false; put[j] = null; } }); setTimeout(draw, 450); }); draw();
    return () => { const bad = put.findIndex((t, j) => t != null && tiles[t] !== parts[j]); if (bad >= 0) return slots[bad]; const k = put.indexOf(null); return k < 0 ? null : at.find((b, i) => !b.disabled && tiles[i] === parts[k]); };
  },
  // ['balance', 2, 3, 11]  2x + 3 = 11 저울: 양쪽에 똑같이 해서 x만 남기기
  balance(c, a, b, r) {
    const pic = c.add('div', 'hd-pic'), eq = c.add('div', 'hd-lab'), row = c.add('div', 'hd-row wrap'), a0 = a, by = b >= 6 ? 3 : 1; let one = null, div = null;
    const bs = [[`양쪽에서 ${by} 빼기`, () => { if (b < by) return c.bad(b ? '왼쪽에 그만큼 없어!' : '왼쪽에는 이제 뺄 수가 없어!'); b -= by; r -= by; c.tick(); draw(); }], [`왼쪽에서만 ${by} 빼기`, () => c.bad('한쪽만 빼면 저울이 기울어져! 양쪽에서 똑같이 빼야 해.', pic)]]; if (by > 1) bs.splice(1, 0, ['양쪽에서 1 빼기', () => { if (!b) return c.bad('왼쪽에는 이제 뺄 수가 없어!'); b--; r--; c.tick(); draw(); }]);
    const made = bs.map(([t, f]) => c.btn(row, 'hd-jump', t, f)); if (a > 1) div = c.btn(row, 'hd-jump go', `양쪽을 ${eul(a0).replace(/[을를]$/, '')}로 나누기`, () => { if (a === 1) return; if (b) return c.bad(`먼저 더해진 ${eul(b)} 없애 볼까?`); a = 1; r /= a0; c.tick(); draw(); }); one = made[0];
    const draw = () => { pic.innerHTML = `<div class="vz-one">${viz(['scale', [...Array(a).fill('x'), ...(b ? [b] : [])], [r]])}</div>`; eq.innerHTML = `${a > 1 ? a : ''}x${b ? ` + ${b}` : ''} = ${r}`; if (a === 1 && !b) c.ok(); }; draw(); return () => (c.over() ? null : b >= by ? one : b ? made[1] : div);
  },
  // ['clock', 3, 30, { step: 30 }]  시곗바늘을 돌려 시각 맞추기. step: 분을 몇 분씩 옮길지
  clock(c, h, m) {
    const st = c.o.step || 30; let [x, y] = c.o.from || [12, 0]; const pic = c.add('div', 'hd-pic'), row = c.add('div', 'hd-row'), draw = () => { pic.innerHTML = `<div class="vz-one">${viz(['clock', x, y])}</div>`; c.num(`${x}시${y ? ` ${y}분` : ''}`); }, mv = (dh, dm) => () => { const t = (((x % 12) * 60 + y + dh * 60 + dm) % 720 + 720) % 720; x = Math.floor(t / 60) || 12; y = t % 60; c.tap(); draw(); };
    const hb = c.btn(row, 'hd-jump', '짧은바늘 ↻', mv(1, 0)), mb = c.btn(row, 'hd-jump go', '긴바늘 ↻', mv(0, st)); const go = c.check(() => (x === h && y === m) || `지금은 ${x}시${y ? ` ${y}분` : ''}이야.`); draw(); return () => (y !== m ? mb : x !== h ? hb : go);
  },
  // ['type', 42, { v: 그림, u: 'cm' }]  답을 숫자판으로 쓰기
  type(c, ans) {
    let s = ''; const goal = String(ans); if (c.o.v) c.add('div', 'hd-pic', `<div class="vz-one">${viz(c.o.v)}</div>`); const out = c.add('div', 'hd-out'), draw = () => { out.innerHTML = `<b>${s || '?'}</b>${c.o.u ? `<small>${rich(c.o.u)}</small>` : ''}`; }, keys = pad(c, goal, (k) => { if (k === '⌫') s = s.slice(0, -1); else if (s.length < 9 && !(k === '.' && s.includes('.'))) s = k === '-' ? (s[0] === '-' ? s.slice(1) : `-${s}`) : s + k; c.tap(); draw(); });
    const go = c.check(() => (s === '' || s === '-' ? '숫자를 눌러 답을 써 봐.' : Number(s) === Number(goal) || c.o.miss || '다시 한번 생각해 볼까?')); draw(); return () => (s === goal ? go : goal.startsWith(s) ? keys[goal[s.length]] : keys['⌫']);
  },
  // ['col', 247, 385, '+']  세로셈을 일의 자리부터 한 자리씩(+, −, × 한 자리 수). 받아올림·받아내림을 말로 알려 준다
  col(c, a, b, op) {
    const A = String(a), B = String(b), ans = String(op === '+' ? a + b : op === '-' ? a - b : a * b), n = Math.max(A.length, B.length, ans.length), dig = (s, i) => (s.length > i ? +s[s.length - 1 - i] : null), got = [], over = []; let carry = 0; const pic = c.add('div', 'hd-col'), sayer = c.add('div', 'hd-lab small'), name = ['일', '십', '백', '천', '만'];
    const draw = () => { const i = got.length, cell = (t, cls = '') => `<b class="${cls}">${t == null ? '' : t}</b>`, row = (f) => Array.from({ length: n }, (_, k) => f(n - 1 - k)).join(''); pic.style.setProperty('--k', n + 1); pic.innerHTML = `<i></i>${row((k) => cell(over[k], 'up'))}<i></i>${row((k) => cell(dig(A, k), op === '-' && over[k] != null && over[k] !== 10 + dig(A, k) ? 'cut' : ''))}<i>${op === '-' ? '−' : op}</i>${row((k) => cell(dig(B, k)))}<hr>`.concat('<i></i>', row((k) => cell(got[k] != null ? got[k] : k === i && k < ans.length ? '?' : '', got[k] != null ? 'ans' : k === i ? 'now' : 'none'))); if (i < ans.length) sayer.innerHTML = say(i); };
    const val = (i) => { const x = dig(A, i) || 0, y = op === '×' ? b : dig(B, i) || 0; return op === '+' ? x + y + carry : op === '×' ? x * y + carry : x - y - carry; };
    const say = (i) => { const x = dig(A, i), y = dig(B, i), t = val(i), nm = `${name[i]}의 자리: `; if (op === '×') return x == null ? `올린 수 ${eul(carry)} 그대로 써.` : `${nm}${x} × ${b}${carry ? ` + 올린 수 ${carry}` : ''} = ?`; if (x == null && y == null) return `올린 수 ${eul(carry)} 그대로 써.`; if (op === '+') return `${nm}${[x, y, carry || null].filter((v) => v != null).join(' + ')} = ?`; const base = (x || 0) - carry; return t < 0 ? `${nm}${base < 0 ? `0에서 1을 빌려주고 9가 되었어(10 - 1). 9` : `${base}에서 ${eul(y || 0)} 못 빼니까 윗자리에서 10을 받아! ${base + 10}`} - ${y || 0} = ?` : `${nm}${base} - ${y || 0} = ?`; };
    const keys = pad(c, '0123456789', (k) => { const i = got.length; if (i >= ans.length || k === '⌫') return; const t = val(i), want = op === '-' ? (t < 0 ? t + 10 : t) : i === ans.length - 1 ? t : t % 10; if (+k !== want % 10) return c.bad(op !== '-' && t >= 10 ? `${t}에서 일의 자리 숫자만 써. 앞의 수는 윗자리로 올려!` : '', pic); got[i] = want % 10; if (op === '-') { if (t < 0) { over[i] = (dig(A, i) || 0) - carry + 10; carry = 1; if (i + 1 < A.length) over[i + 1] = Math.max(0, dig(A, i + 1) - 1); } else carry = 0; } else { carry = Math.floor(t / 10); if (carry && i + 1 < ans.length) over[i + 1] = carry; } c.tick(); draw(); if (got.length === ans.length) { sayer.innerHTML = `${a} ${op === '-' ? '−' : op} ${b} = ${ans}`; c.ok(); } }, true);
    draw(); return () => (got.length < ans.length ? keys[ans[ans.length - 1 - got.length]] : null);
  },
  // ['bits', 13, { n: 4 }]  8·4·2·1 전구를 켜서 수 만들기
  bits(c, goal) {
    const n = c.o.n || 4, on = Array(n).fill(0), g = c.add('div', 'hd-bits'), sum = () => on.reduce((a, x, i) => a + x * 2 ** (n - 1 - i), 0), bs = on.map((_, i) => c.btn(g, 'hd-bit', '', () => { on[i] ^= 1; c.tap(); draw(); }, `${2 ** (n - 1 - i)} 전구`)), draw = () => { bs.forEach((b, i) => { b.innerHTML = `<b>${on[i]}</b><small>${2 ** (n - 1 - i)}</small>`; b.classList.toggle('on', !!on[i]); }); c.num(`${on.join('')} = ${sum()}`); };
    const go = c.check(() => sum() === goal || `지금은 ${ya(sum())}. ${sum() < goal ? '더 켜' : '하나 꺼'} 볼까?`); draw(); return () => { const i = on.findIndex((x, k) => x !== ((goal >> (n - 1 - k)) & 1)); return i < 0 ? go : bs[i]; };
  },
  // ['pixel', ['01010', '11111', '01110']]  0은 하양, 1은 검정: 숫자를 보고 그림 그리기
  pixel(c, rows) {
    const w = rows[0].length, g = c.add('div', 'hd-pix'), on = rows.map((r) => [...r].map(() => '0')), cs = []; g.style.setProperty('--k', w); rows.forEach((r, y) => { g.append(mk('small', '', r)); [...r].forEach((_, x) => { const b = c.btn(g, 'hd-px', '', () => { on[y][x] = on[y][x] === '1' ? '0' : '1'; b.classList.toggle('on', on[y][x] === '1'); c.tap(); }, `${y + 1}줄 ${x + 1}칸`); cs.push([b, x, y]); }); });
    const go = c.check(() => { const y = rows.findIndex((r, i) => r !== on[i].join('')); return y < 0 || `${y + 1}번째 줄을 다시 볼까? ${rows[y]} 이야.`; }); return () => { const x = cs.find(([, x, y]) => on[y][x] !== rows[y][x]); return x ? x[0] : go; };
  },
  // ['coin', 1350, [1000, 500, 100, 50]]  돈을 골라 값에 꼭 맞추기
  coin(c, goal, kinds) {
    const got = [], tray = c.add('div', 'hd-tray'), g = c.add('div', 'hd-coins'), sum = () => got.reduce((a, b) => a + b, 0), one = (v) => `<span class="${v >= 1000 ? 'bill' : 'coin'} c${v}">${v}</span>`, draw = () => { tray.innerHTML = got.length ? got.map((v, i) => `<button class="hd-money" data-i="${i}">${one(v)}</button>`).join('') : '<small>돈을 눌러 여기에 놓아</small>'; tray.querySelectorAll('button').forEach((b) => { b.onclick = () => { if (c.over()) return; got.splice(+b.dataset.i, 1); c.tap(); draw(); }; }); c.num(`${sum()}원`); }, bs = kinds.map((v) => c.btn(g, 'hd-money', one(v), () => { if (got.length > 14) return c.bad('놓을 자리가 없어. 큰돈으로 바꿔 볼까?'); got.push(v); got.sort((a, b) => b - a); c.tap(); draw(); }, `${v}원`));
    const go = c.check(() => sum() === goal || `지금은 ${sum()}원이야. ${sum() < goal ? `${goal - sum()}원이 더 있어야 해.` : '너무 많아!'}`); draw(); return () => { const d = goal - sum(); if (!d) return go; if (d < 0) return tray.querySelector('button'); return bs[kinds.indexOf([...kinds].sort((a, b) => b - a).find((v) => v <= d))]; };
  },
  // ['point', 3, 2, { max: 5, neg: false }]  좌표평면에서 (3, 2) 자리 누르기
  point(c, x, y) {
    const o = c.o, m = o.max || 5, lo = o.neg ? -m : 0, S = 190 / (m - lo), pic = c.add('div', 'hd-pic'); let at = null; const draw = () => { pic.innerHTML = `<div class="vz-one">${viz(['coord', at ? [[...at, `(${at.join(', ')})`]] : [], { max: m, neg: !!o.neg }])}</div>`; const s = pic.querySelector('svg'); s.style.cursor = 'pointer'; s.addEventListener('click', (e) => { if (c.over()) return; const r = s.getBoundingClientRect(), k = 222 / r.width; go2(Math.round(((e.clientX - r.left) * k - 18) / S + lo), Math.round((208 - (e.clientY - r.top) * k) / S + lo)); }); }, go2 = (a, b) => { at = [a, b].map((v) => Math.min(m, Math.max(lo, v))); c.tap(); draw(); };
    const go = c.check(() => (!at ? '자리를 눌러 봐.' : (at[0] === x && at[1] === y) || (at[0] === y && at[1] === x && x !== y ? '앞의 수는 가로, 뒤의 수는 세로야!' : `거기는 (${at.join(', ')})이야.`))); draw(); return () => (at && at[0] === x && at[1] === y ? go : () => go2(x, y));
  },
  // ['trace', '가']  글자를 손가락으로 따라 쓰기(쓰는 순서 보기)
  trace(c, glyph) { const t = tracePad(c.root, glyph, { sfx: c.sfx, done: () => c.ok() }); c.offs.push(t.off); return () => (c.over() ? null : () => t.fill()); },
  // ['code', { w, h, at, dir, to, wall, berry, use, max, start, sol }]  명령 블록으로 포켓몬 움직이기(code.js)
  code(c, p) { const t = codeBoard(c.root, p, { sfx: c.sfx, art: c.on.art, fast: c.on.fast, ok: () => c.ok(), bad: (m) => c.bad(m) }); c.offs.push(t.off); return () => (c.over() ? null : t.next()); },
};
// 숫자판: 답에 필요한 글쇠만(소수점·음수 부호)
function pad(c, need, hit, plain) {
  const g = c.add('div', 'hd-pad'), keys = {}, extra = plain ? [] : [need.includes('-') || c.o.neg ? '-' : '', need.includes('.') || c.o.dot ? '.' : ''].filter(Boolean); for (const k of ['1', '2', '3', '4', '5', ...(plain ? [] : ['⌫']), '6', '7', '8', '9', '0', ...extra]) keys[k] = c.btn(g, `hd-key${k === '⌫' ? ' del' : ''}`, k === '-' ? '−' : k, () => hit(k), k === '⌫' ? '지우기' : k); g.style.setProperty('--k', plain ? 5 : 6); return keys;
}

export const HANDS = Object.keys(H);
const TAKES = Object.fromEntries(HANDS.map((k) => [k, H[k].length - 1]));
export function hand(host, spec, on = {}) {
  const [k, ...a] = spec, last = a[a.length - 1], o = last && typeof last === 'object' && !Array.isArray(last) && k !== 'code' ? a.pop() : {}, root = mk('div', `hd hd-is-${k}`); if (!H[k]) throw new Error(`모르는 도구: ${k}`); if (a.length !== TAKES[k]) throw new Error(`${k} 도구의 값은 ${TAKES[k]}개인데 ${a.length}개예요`); host.append(root);
  let over = false, num = null; const sfx = on.sfx || {}, play = (n) => { try { if (sfx[n]) sfx[n](); } catch { /* 소리는 없어도 된다 */ } }, rng = on.rng || Math.random;
  const c = {
    root, o, on, sfx, offs: [], over: () => over, tap: () => play('tap'), tick: () => play('correct'), speak: (t) => on.speak && on.speak(t), tell: (t) => on.tell && on.tell(t),
    add: (tag, cls, html) => { const e = mk(tag, cls, html); root.append(e); return e; }, num: (t) => { if (!num) { num = mk('div', 'hd-num'); } root.append(num); if (root._go) root.append(root._go); num.innerHTML = rich(t); },
    btn: (to, cls, html, fn, label) => { const b = mk('button', cls, html); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.onclick = () => { if (!over) fn(); }; to.append(b); return b; },
    // move: 원래 순서 그대로가 나오면 한 번 더 섞는다
    mix: (l, move) => { let r = shuffle([...l], rng); for (let i = 0; move && i < 9 && r.length > 1 && r.every((x, j) => x === l[j]); i++) r = shuffle([...l], rng); return r; },
    ok: () => { if (over) return; over = true; root.classList.add('done'); play('correct'); if (on.ok) on.ok(); }, bad: (t, node) => { if (over) return; play('wrong'); const n = node || root; n.classList.remove('no'); void n.offsetWidth; n.classList.add('no'); setTimeout(() => n.classList.remove('no'), 420); if (on.bad) on.bad(t || ''); },
    check: (test, label = '다 했어!') => { const b = c.btn(root, 'hd-go', `✔ ${label}`, () => { const r = test(); if (r === true) c.ok(); else c.bad(r); }); root._go = b; return b; },
  };
  const next = H[k](c, ...a);
  return {
    next, over: () => over, off() { for (const f of c.offs) f(); over = true; },
    // 어떻게 하는지 보여 주기(시험에서는 ms를 0으로)
    async solve(ms = 480) { for (let i = 0; i < 900 && !over; i++) { const s = next(); if (!s) break; if (ms && s.classList) { s.classList.add('show'); await wait(ms * 0.6); s.classList.remove('show'); } if (over || !root.isConnected) break; press(s); await wait(ms ? ms * 0.5 : 4); } return over; },
  };
}
export { CODE };
