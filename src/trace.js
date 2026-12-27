// 손가락으로 글자 따라 쓰기(배틀 문제와 개념 수업이 함께 쓴다): 연한 글자 위에 덧쓴다. 쓰는 순서를 보여 주고, 빠뜨린 획이 있으면 알려 준다.
import { writing } from './data/strokes.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NEED = 0.4, EACH = 0.45;      // 글자의 40%를 덮고, 획마다 (다른 획과 겹치지 않는 곳의) 45%는 지나가야 통과

// opt: { note 글자 설명, sfx, busy() 지금은 누를 수 없는지, done() 다 썼을 때 } → { off, fill(다 쓴 것처럼 채우고 끝내기: 보여 주기·시험용) }
export function tracePad(box, glyph, opt = {}) {
  const how = writing(glyph), wrap = document.createElement('div'), tap = () => { try { if (opt.sfx && opt.sfx.tap) opt.sfx.tap(); } catch { /* 소리는 없어도 된다 */ } }; wrap.className = 'trace-wrap'; let raf = null, over = false;
  wrap.innerHTML = `<div class="trace-pad"><canvas class="trace-paper"></canvas><canvas class="trace-guide"></canvas><canvas class="trace-demo"></canvas><canvas class="trace-ink"></canvas></div>
    <div class="trace-btns">${how ? '<button class="trace-demo-btn">👀 순서 보기</button>' : ''}<button class="trace-clear">↺ 지우기</button><button class="trace-done">✏️ 다 썼어요!</button></div>
    <div class="trace-hint">${opt.note ? `${esc(opt.note)}<br>` : ''}${how ? '쓰는 순서를 보고 따라 써 보자' : '글자를 손가락으로 따라 써 보자'}</div>`; box.appendChild(wrap);
  const $ = (s) => wrap.querySelector(s), paper = $('.trace-paper'), guide = $('.trace-guide'), demo = $('.trace-demo'), ink = $('.trace-ink'), hint = $('.trace-hint'), SIZE = Math.min(260, Math.max(180, Math.floor((box.clientWidth || 300) * 0.7))), D = Math.min(3, Math.ceil(window.devicePixelRatio || 1));
  for (const cv of [guide, ink]) { cv.width = SIZE; cv.height = SIZE; } for (const cv of [paper, demo]) { cv.width = cv.height = SIZE * D; cv.getContext('2d').scale(D, D); }      // 보여 주기만 하는 그림은 화면에 맞춰 또렷하게

  // 연한 글자(겹친 정도를 잴 때도 쓴다): 쓰는 길을 굵게 그린다. 길을 모르는 글자만 글꼴로
  const g = guide.getContext('2d', { willReadFrequently: true }), k = ink.getContext('2d', { willReadFrequently: true }), d = demo.getContext('2d'), at100 = (v) => SIZE * (0.07 + v * 0.0086), path = how && how.strokes.map((s) => s.map(([x, y]) => [at100(x), at100(y)]));
  if (how) { drawPaper(paper.getContext('2d'), how, SIZE, at100); Object.assign(g, { lineCap: 'round', lineJoin: 'round', lineWidth: SIZE * how.w, strokeStyle: '#000' }); for (const s of path) line(g, s); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(120,124,150,0.42)'; g.fillRect(0, 0, SIZE, SIZE); }
  else { g.fillStyle = 'rgba(120,124,150,0.40)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${Math.floor(SIZE * 0.72)}px "Apple SD Gothic Neo", system-ui, sans-serif`; g.fillText(glyph, SIZE / 2, SIZE / 2 + SIZE * 0.02); }
  Object.assign(k, { lineCap: 'round', lineJoin: 'round', lineWidth: Math.max(12, SIZE * Math.min(0.08, how ? how.w : 0.07)), strokeStyle: '#ff5a5f' });
  const play = (only = -1) => { cancelAnimationFrame(raf); raf = playStrokes(demo, d, path, SIZE, (r) => { raf = r; }, only); }; if (how) { play(); $('.trace-demo-btn').onclick = () => { tap(); play(); }; }

  // 획마다 확인할 점들: 다른 획과 멀리 떨어진 곳만 본다(겹치는 곳은 다른 획을 쓰다가도 칠해지니까)
  const dots = (path || []).map((s) => s.slice(1).flatMap((q, i) => { const p = s[i], m = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4)); return Array.from({ length: m + (i ? 0 : 1) }, (_, j) => { const t = (j + (i ? 1 : 0)) / m; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }); })), far = SIZE * 0.095;
  const own = dots.map((s, i) => { const o = s.filter(([x, y]) => dots.every((r, j) => j === i || r.every(([a, b]) => Math.hypot(a - x, b - y) > far))); return o.length > 2 ? o : s; });

  let last = null, wrote = false; const at = (e) => { const r = ink.getBoundingClientRect(), t = e.touches ? e.touches[0] : e; return { x: (t.clientX - r.left) * (SIZE / r.width), y: (t.clientY - r.top) * (SIZE / r.height) }; };
  const down = (e) => { e.preventDefault(); last = at(e); k.beginPath(); k.moveTo(last.x, last.y); k.lineTo(last.x + 0.1, last.y); k.stroke(); }, move = (e) => { if (!last) return; e.preventDefault(); const p = at(e); k.beginPath(); k.moveTo(last.x, last.y); k.lineTo(p.x, p.y); k.stroke(); last = p; wrote = true; }, up = () => { last = null; };
  ink.addEventListener('touchstart', down, { passive: false }); ink.addEventListener('touchmove', move, { passive: false }); ink.addEventListener('touchend', up); ink.addEventListener('mousedown', down); ink.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  const off = () => { over = true; cancelAnimationFrame(raf); window.removeEventListener('mouseup', up); };
  // 얼마나 덮었는지(전체, 그리고 덜 쓴 첫 획의 번호)
  const check = () => {
    const a = g.getImageData(0, 0, SIZE, SIZE).data, b = k.getImageData(0, 0, SIZE, SIZE).data; let need = 0, hit = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 20) { need++; if (b[i] > 20) hit++; }
    const R = SIZE * 0.04, near = (x, y) => [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]].some(([p, q]) => { const X = Math.round(x + p), Y = Math.round(y + q); return X >= 0 && Y >= 0 && X < SIZE && Y < SIZE && b[(Y * SIZE + X) * 4 + 3] > 20; });
    const miss = own.findIndex((s) => s.filter(([x, y]) => near(x, y)).length / s.length < EACH);
    return { all: need ? hit / need : 0, miss };
  };
  $('.trace-clear').onclick = () => { if (over) return; tap(); k.clearRect(0, 0, SIZE, SIZE); wrote = false; hint.textContent = '글자를 손가락으로 따라 써 보자'; };
  let tries = 0, left = -1; const done = $('.trace-done'); done.onclick = () => {
    if (over || (opt.busy && opt.busy())) return; if (!wrote) { if (!tries) hint.textContent = '글자 위를 손가락으로 따라 써 보자!'; else if (how) play(left); return; }
    const { all, miss } = check(); left = miss;
    if (++tries < 4 || all < 0.2) {      // 세 번 더 써 봤으면 조금 모자라도 넘어간다(서툰 손으로 막히지 않게)
      if (miss >= 0) { wrote = false; hint.textContent = path.length > 1 ? `${miss + 1}번 획이 아직 비어 있어. 노란 길을 따라 써 볼까? ✏️` : '글자를 끝까지 따라 써 볼까? ✏️'; play(miss); return; }
      if (all < NEED) { wrote = false; hint.textContent = '조금만 더 진하게 따라 써 볼까? ✏️'; return; }
    }
    off(); d.clearRect(0, 0, SIZE, SIZE); done.disabled = true; opt.done();
  };
  return { off, fill() { k.drawImage(guide, 0, 0); k.globalCompositeOperation = 'source-in'; k.fillStyle = '#ff5a5f'; k.fillRect(0, 0, SIZE, SIZE); k.globalCompositeOperation = 'source-over'; wrote = true; done.click(); } };
}

function line(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }

// 공책 줄: 영어는 넉 줄(바닥줄은 진하게), 한글·한자는 네모 칸의 열십자 점선
function drawPaper(c, how, SIZE, at) {
  const L = (x0, y0, x1, y1, color, dash = []) => { c.strokeStyle = color; c.setLineDash(dash); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  if (how.paper === 'abc') { const [top, mid, base, low] = how.rows; for (const [y, color, dash] of [[top, '#9dc0ea', []], [mid, '#9dc0ea', [7, 6]], [base, '#ff9a9a', []], [low, '#9dc0ea', []]]) if (y != null && y > 0 && y < 100) L(0, at(y), SIZE, at(y), color, dash); return; }
  L(SIZE / 2, SIZE * 0.04, SIZE / 2, SIZE * 0.96, '#c4d3e8', [6, 6]); L(SIZE * 0.04, SIZE / 2, SIZE * 0.96, SIZE / 2, '#c4d3e8', [6, 6]);
}

// 쓰는 순서: 펜이 획을 차례대로 그리며 번호를 보여 준다. keep(r): 다음 장면 번호를 알려 준다(멈출 수 있게). only: 이 획만 다시 보여 주기
function playStrokes(canvas, ctx, path, SIZE, keep, only = -1) {
  const info = path.map((pts) => { const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])); return { pts, segs, total: segs.reduce((a, b) => a + b, 0) || 1 }; }), first = Math.max(0, only), end = only < 0 ? info.length : only + 1;
  Object.assign(ctx, { lineCap: 'round', lineJoin: 'round', lineWidth: Math.max(6, SIZE * 0.036) }); const REST = 0.22; let si = first, drawing = true, t0 = performance.now(); const dur = (n) => Math.min(1.1, Math.max(0.35, info[n].total / (SIZE * 1.5)));
  const num = (x, y, n) => { const r = SIZE * 0.044; ctx.fillStyle = '#ff5a5f'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.floor(r * 1.35)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), x, y + r * 0.06); };
  const upTo = (cur, frac) => {
    ctx.clearRect(0, 0, SIZE, SIZE); let tip = null;
    for (let n = first; n <= cur && n < end; n++) {
      const { pts, segs, total } = info[n], goal = total * (n < cur ? 1 : frac); let acc = 0, [px, py] = pts[0]; ctx.strokeStyle = n === cur ? '#ffd23f' : 'rgba(255,190,50,.85)'; ctx.beginPath(); ctx.moveTo(px, py);
      for (let i = 1; i < pts.length; i++) { const l = segs[i - 1]; if (acc + l <= goal) { [px, py] = pts[i]; ctx.lineTo(px, py); acc += l; } else { const r = (goal - acc) / l; px = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * r; py = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * r; ctx.lineTo(px, py); break; } }
      ctx.stroke(); if (n === cur) tip = [px, py];
    }
    for (let n = first; n <= cur && n < end; n++) num(info[n].pts[0][0], info[n].pts[0][1], n + 1); if (tip) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#ff5a5f'; const w = ctx.lineWidth; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tip[0], tip[1], SIZE * 0.03, 0, 7); ctx.fill(); ctx.stroke(); ctx.lineWidth = w; }
  };
  const step = () => {
    if (!canvas.isConnected) return; const now = performance.now(), dt = (now - t0) / 1000;
    if (drawing) { const f = Math.min(dt / dur(si), 1); upTo(si, f); if (f >= 1) { drawing = false; t0 = now; } }
    else { upTo(si, 1); if (dt >= REST) { if (si + 1 >= end) { if (dt >= 1.1) { ctx.clearRect(0, 0, SIZE, SIZE); return; } } else { si++; drawing = true; t0 = now; } } }
    keep(requestAnimationFrame(step));
  };
  return requestAnimationFrame(step);
}
