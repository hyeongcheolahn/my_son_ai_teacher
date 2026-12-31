// 눈으로 보는 그림(교구) — 수업·문제·힌트·풀이가 함께 쓴다.
// 그림 하나는 ['이름', 값…, {옵션}] 꼴의 글자·숫자뿐인 표현이다(저장하거나 AI가 만들어도 그대로 그릴 수 있다).
//   viz(['blocks', 234])  →  HTML 글자(SVG 또는 작은 표)
// 그림마다 쓰는 법은 바로 위의 한 줄에 적었다. 글자 속의 {3/4}는 분수로 그린다.

export const HUES = ['#257de0', '#f47230', '#00a884', '#e39a00', '#e2649a', '#6a4ce2', '#d93d3e', '#7b879e'];      // 0 파랑 1 주황 2 초록 3 노랑 4 분홍 5 보라 6 빨강 7 회색
const PALE = ['#dcebfd', '#fee6d9', '#d3f3ea', '#fdf0cf', '#fce3ed', '#e6e0fb', '#fadcdc', '#e8ebf1'], INK = '#22304f', SOFT = '#66728c', LINE = '#c9d2e2';
const hue = (c) => HUES[(c || 0) % HUES.length], pale = (c) => PALE[(c || 0) % PALE.length];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 글자 속의 {3/4}, {1 3/4} → 위아래로 쌓은 분수
export const stack = (html) => html.replace(/\{(?:(-?\d+) )?([^{}/\s]+)\/([^{}/\s]+)\}/g, (_, w, n, d) => `<f-r>${w ? `<f-w>${w}</f-w>` : ''}<f-s><f-n>${n}</f-n><f-d>${d}</f-d></f-s></f-r>`);
// 문장 부호·단위·분수 뒤의 조사가 혼자 다음 줄로 떨어지지 않게 보이지 않는 글자(U+FEFF)로 묶는다: ‘얼음’이라고, 3/4을
export const glue = (html) => html.replace(/((?:<\/f-r>|[)\]’”'%°☐]|&quot;)(?:<\/(?:em|b)>)?)(?=[가-힣])/g, '$1\uFEFF').replace(/▶ (?=[가-힣])/g, '▶\u00A0');
export const rich = (s) => glue(stack(esc(s)));
// 문제 글 속의 *강조* → 도드라지게 / 별표만 떼기. 파이썬의 곱하기(9 * 3)처럼 띄어 쓴 별표는 그대로 둔다
const STAR = /\*([^*\s](?:[^*\n]*[^*\s])?)\*/g;
export const bold = (html) => glue(html.replace(STAR, '<em class="q-em">$1</em>')), bare = (t) => String(t).replace(STAR, '$1');
const R = (n) => Math.round(n * 100) / 100;
const opt = (a) => { const o = a[a.length - 1]; return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };
const svg = (w, h, body, cls = '') => `<svg class="vz ${cls}" viewBox="0 0 ${R(w)} ${R(h)}" style="--w:${Math.round(w)}px">${body}</svg>`;
const T = (x, y, s, size = 14, fill = INK, anchor = 'middle', weight = 800) => `<text x="${R(x)}" y="${R(y)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${esc(s)}</text>`;
const box = (x, y, w, h, fill, r = 4, more = '') => `<rect x="${R(x)}" y="${R(y)}" width="${R(w)}" height="${R(h)}" rx="${r}" fill="${fill}" ${more}/>`;
const ln = (x1, y1, x2, y2, c = INK, w = 2, more = '') => `<line x1="${R(x1)}" y1="${R(y1)}" x2="${R(x2)}" y2="${R(y2)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${more}/>`;
const dot = (x, y, r, fill, more = '') => `<circle cx="${R(x)}" cy="${R(y)}" r="${R(r)}" fill="${fill}" ${more}/>`;
const pop = (i, body) => `<g class="p" style="--i:${i}">${body}</g>`;      // 수업에서 하나씩 톡톡 나타난다
const wide = (s, k = 0.62) => [...String(s)].reduce((a, c) => a + (/[ㄱ-힣一-鿿]/.test(c) ? 1 : k), 0);      // 글자 폭(글씨 크기 1일 때)
// 보기 가운데 가장 긴 낱말의 폭. 화면이 이 값으로 글씨 크기를 맞춰 낱말이나 수가 중간에서 끊기지 않게 한다
export const textW = (s, k = 0.68) => [...String(s).replace(/\{[^}]*\}/g, '00')].reduce((a, c) => a + (/[\uFE0F\u200D]/.test(c) ? 0 : /\p{Extended_Pictographic}/u.test(c) ? 1.45 : /[ㄱ-힣一-鿿]/.test(c) ? 1 : k), 0);
export const wordW = (list) => Math.max(1, ...(list || []).flatMap((c) => String(c).replace(/\{[^}]*\}/g, '00').split(/[\s→]+/).map((t) => textW(t)))).toFixed(1);
// 글자 속 분수를 SVG 안에 그린다('3/4' → 위아래)
const F = (x, y, s, size = 14, fill = INK) => { const m = /^(?:(-?\d+) )?(\S+)\/(\S+)$/.exec(String(s)); if (!m) return T(x, y, s, size, fill); const w = Math.max(wide(m[2]), wide(m[3])) * size * 0.95, dx = m[1] ? size * 0.36 : 0; return `${m[1] ? T(x - w / 2 - 1, y, m[1], size * 1.15, fill) : ''}${T(x + dx, y - size * 0.62, m[2], size * 0.9, fill)}${ln(x + dx - w / 2, y - size * 0.36, x + dx + w / 2, y - size * 0.36, fill, 1.6)}${T(x + dx, y + size * 0.52, m[3], size * 0.9, fill)}`; };
const pie = (cx, cy, r, a0, a1) => { const p = (a) => [cx + r * Math.sin(a * 2 * Math.PI), cy - r * Math.cos(a * 2 * Math.PI)], [x0, y0] = p(a0), [x1, y1] = p(a1); return a1 - a0 >= 0.9999 ? `M${R(cx)} ${R(cy - r)}A${r} ${r} 0 1 1 ${R(cx - 0.01)} ${R(cy - r)}Z` : `M${R(cx)} ${R(cy)}L${R(x0)} ${R(y0)}A${r} ${r} 0 ${a1 - a0 > 0.5 ? 1 : 0} 1 ${R(x1)} ${R(y1)}Z`; };

const V = {
  // ── 세기 ────────────────────────────────────────────────────────────────
  // ['dots', 7, {emoji:'🍎', cols:5, gone:2, split:3}]  낱개. gone: 뒤의 몇 개를 지운다, split: 앞의 몇 개만 다른 색
  dots(n, o) {
    const cols = o.cols || (n > 20 ? 10 : 5), S = 30, rows = Math.max(1, Math.ceil(n / cols)), one = (i) => {
      const x = (i % cols) * S + S / 2, y = Math.floor(i / cols) * S + S / 2, gone = o.gone && i >= n - o.gone, c = o.split != null && i >= o.split ? 1 : 0;
      return pop(i, `<g${gone ? ' opacity=".35"' : ''}>${o.emoji ? T(x, y + 8, o.emoji, 22) : dot(x, y, 11, hue(c))}</g>${gone ? ln(x - 9, y - 9, x + 9, y + 9, HUES[6], 3) + ln(x + 9, y - 9, x - 9, y + 9, HUES[6], 3) : ''}`);
    };
    return svg(Math.min(n || 1, cols) * S, rows * S, Array.from({ length: n }, (_, i) => one(i)).join(''));
  },
  // ['ten', 8, 5]  열 칸 상자. 앞의 수는 파랑, 뒤의 수는 주황으로 이어서 채운다
  ten(a, b = 0) {
    const n = a + b, m = Math.max(1, Math.ceil(n / 10)), S = 30, W = 5 * S + 14, body = Array.from({ length: m }, (_, k) => {
      const cells = Array.from({ length: 10 }, (_, i) => { const at = k * 10 + i, x = k * W + (i % 5) * S + 2, y = Math.floor(i / 5) * S + 2; return box(x, y, S, S, '#fff', 0, `stroke="${LINE}" stroke-width="2"`) + (at < n ? pop(at, dot(x + S / 2, y + S / 2, 11, hue(at < a ? 0 : 1))) : ''); }).join(''); return cells;
    }).join(''); return svg(m * W - 10, S * 2 + 4, body);
  },
  // ['blocks', 1234]  천·백·십·일 모형
  blocks(n) {
    const d = [Math.floor(n / 1000), Math.floor(n / 100) % 10, Math.floor(n / 10) % 10, n % 10]; let x = 0, i = 0, out = '';
    const put = (count, w, h, per, draw, name, c) => { if (!count) return; const x0 = x; for (let k = 0; k < count; k++) { const cx = x0 + (k % per) * (w + 5), cy = 4 + Math.floor(k / per) * (h + 5); out += pop(i++, draw(cx, cy)); } const W = Math.min(count, per) * (w + 5); out += T(x0 + W / 2 - 2, 116, `${name} ${count}`, 13, c); x += W + 14; };
    const sq = (x0, y0, w, h, nx, ny, c) => { let g = box(x0, y0, w, h, c, 2); for (let k = 1; k < nx; k++) g += ln(x0 + (w / nx) * k, y0, x0 + (w / nx) * k, y0 + h, '#fff', 0.7); for (let k = 1; k < ny; k++) g += ln(x0, y0 + (h / ny) * k, x0 + w, y0 + (h / ny) * k, '#fff', 0.7); return g; };
    put(d[0], 48, 48, d[0] > 4 ? 5 : 2, (a, b) => `<path d="M${a} ${b + 10}l10 -10h36l-10 10z" fill="#9d86f0"/><path d="M${a + 36} ${b + 10}l10 -10v34l-10 12z" fill="#4c33b5"/>${sq(a, b + 10, 36, 36, 5, 5, HUES[5])}`, '천', HUES[5]);
    put(d[1], 44, 44, d[1] > 4 ? 5 : 2, (a, b) => sq(a, b, 44, 44, 10, 10, HUES[2]), '백', '#007a60');
    put(d[2], 8, 88, 10, (a, b) => sq(a, b, 8, 88, 1, 10, HUES[0]), '십', HUES[0]);
    put(d[3], 11, 11, 3, (a, b) => box(a, b, 11, 11, HUES[1], 2), '일', '#c2500f');
    return svg(Math.max(60, x - 12), 122, out || T(30, 60, '0', 40));
  },
  // ['place', '3.25', {hl:1, q:2}]  자릿값 표. hl: 왼쪽에서 몇 번째 칸을 칠할지(0부터), q: 물음표로 가릴 칸
  place(num, o) {
    const s = String(num), [a, b = ''] = s.split('.'), names = ['일', '십', '백', '천', '만', '십만', '백만', '천만', '억', '십억'], small = ['소수\n첫째', '소수\n둘째', '소수\n셋째'];
    const cells = [...a].map((c, i) => [names[a.length - 1 - i], c]), tail = [...b].map((c, i) => [small[i], c]), all = [...cells, ...tail];
    return `<div class="vz-place">${all.map(([nm, c], i) => `${i === cells.length ? '<i class="pt">.</i>' : ''}<div class="p${o.hl === i ? ' on' : ''}" style="--i:${i}"><small>${esc(nm).replace('\n', '<br>')}</small><b>${o.q === i ? '?' : esc(c)}</b></div>`).join('')}</div>`;
  },
  // ['line', 0, 10, {step:1, sub:2, hops:[[3,7,'+4']], marks:[[5,'가']], frac:4, labels:[0,5,10]}]  수직선. step: 큰 눈금, sub: 큰 눈금 사이를 몇으로 나눌지, hops: 뛰기, marks: 점, frac: 눈금을 분수로(분모), labels: 글자를 적을 눈금만
  line(from, to, o) {
    const step = o.step || 1, W = 340, L = 20, U = (W - L * 2) / (to - from), X = (v) => L + (v - from) * U, top = o.hops && o.hops.length ? 52 : 16, y = top + 14 + (o.marks && o.marks.some((m) => m[1] != null) ? 18 : 0); let g = ln(8, y, W - 8, y, INK, 2.5) + `<path d="M${W - 4} ${y}l-9 -5v10z" fill="${INK}"/>${from < 0 ? `<path d="M4 ${y}l9 -5v10z" fill="${INK}"/>` : ''}`;
    const n = Math.round((to - from) / step), every = o.labels ? null : Math.max(1, Math.ceil((n + 1) / (o.frac ? 13 : 12)));
    for (let k = 0; k <= n; k++) {
      const v = R(from + k * step); g += ln(X(v), y - 7, X(v), y + 7, INK, 2); if (o.sub && k < n) for (let j = 1; j < o.sub; j++) g += ln(X(v + (step / o.sub) * j), y - 4, X(v + (step / o.sub) * j), y + 4, SOFT, 1.3);
      if (o.labels ? o.labels.some((z) => Math.abs(z - v) < 1e-6) : k % every === 0) { const num = o.frac && !Number.isInteger(v) ? `${Math.round(v * o.frac)}/${o.frac}` : v; g += o.frac && typeof num === 'string' ? F(X(v), y + 32, num, 13) : T(X(v), y + 24, Math.abs(v) >= 1e4 ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : num, 14); }
    }
    (o.hops || []).forEach(([a, b, t], i) => { const x1 = X(a), x2 = X(b), h = Math.min(34, 14 + Math.abs(x2 - x1) * 0.28), c = b >= a ? HUES[1] : HUES[5]; g += pop(i * 3, `<path class="hop" d="M${R(x1)} ${y - 9}Q${R((x1 + x2) / 2)} ${R(y - 9 - h * 1.7)} ${R(x2)} ${y - 9}" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/><path d="M${R(x2)} ${y - 6}l${b >= a ? -9 : 9} -4l${b >= a ? 4 : -4} -7z" fill="${c}"/>${t != null ? T((x1 + x2) / 2, y - 14 - h * 0.85, t, 14, c) : ''}`); });
    (o.marks || []).forEach(([v, t], i) => { g += pop(i * 3, dot(X(v), y, 7, HUES[6], 'stroke="#fff" stroke-width="2"') + (t != null ? T(X(v), y - 14, t, 14, HUES[6]) : '')); });
    return svg(W, y + (o.frac ? 44 : 32), g);
  },
  // ['array', 3, 4, {emoji:'🍪', split:2}]  가로줄 3개, 한 줄에 4개. split: 세로로 나누어 두 색으로
  array(rows, cols, o) {
    const S = cols > 10 || rows > 8 ? 20 : 27; let g = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = 40 + c * S + S / 2, y = 24 + r * S + S / 2; g += pop(r * 2 + c * 0.4, o.emoji ? T(x, y + S * 0.27, o.emoji, S * 0.74) : dot(x, y, S * 0.36, hue(o.split != null && c >= o.split ? 1 : 0))); }
    g += T(40 + (cols * S) / 2, 16, `${cols}개씩`, 13, SOFT) + T(18, 29 + (rows * S) / 2, `${rows}줄`, 13, SOFT); if (o.split) g += ln(40 + o.split * S, 22, 40 + o.split * S, 26 + rows * S, HUES[6], 2, 'stroke-dasharray="5 4"');
    return svg(44 + cols * S, 28 + rows * S, g);
  },
  // ['share', 13, 4, {emoji:'🍓'}]  13개를 접시 4개에 똑같이. 남은 것은 따로 보인다
  share(total, plates, o) {
    const q = Math.floor(total / plates), rest = total % plates, per = Math.min(4, Math.ceil(plates / (plates > 4 ? 2 : 1))), e = o.emoji || '🍓', k = Math.max(1, Math.ceil(Math.sqrt(q))), S = 74;
    let g = ''; for (let i = 0; i < plates; i++) { const x = (i % per) * (S + 8) + S / 2 + 2, y = Math.floor(i / per) * (S + 8) + S / 2 + 2; g += dot(x, y, S / 2, '#fff', `stroke="${LINE}" stroke-width="3"`); for (let j = 0; j < q; j++) g += pop(j * plates + i, T(x + ((j % k) - (Math.min(k, q) - 1) / 2) * (46 / k), y + (Math.floor(j / k) - (Math.ceil(q / k) - 1) / 2) * (46 / k) + 6, e, Math.min(20, 44 / k))); }
    const rows = Math.ceil(plates / per), W = per * (S + 8), H = rows * (S + 8); if (rest) { g += T(W / 2 - 4, H + 18, `남은 것 ${rest}개`, 14, HUES[6]); for (let j = 0; j < rest; j++) g += pop(total + j, T(W / 2 - 4 + (j - (rest - 1) / 2) * 24, H + 42, e, 20)); }
    return svg(W - 4, H + (rest ? 48 : 0), g);
  },
  // ── 막대 ────────────────────────────────────────────────────────────────
  // ['bar', [[5,'5개'],[3,'?',1]], {total:'모두 8개'}]  한 줄 막대. [길이, 글, 색(0~7)]
  bar(parts, o) { return `<div class="vz-bars">${V._row(parts)}${o.total != null ? `<div class="brace">${rich(o.total)}</div>` : ''}</div>`; },
  // ['bars', [['지우',[[5,'5개']]],['이슬',[[5,''],[3,'+3',1]]]]]  이름표가 있는 여러 줄 막대(견주기)
  bars(rows, o) { const top = Math.max(...rows.map(([, p]) => p.reduce((a, x) => a + x[0], 0))); return `<div class="vz-bars two">${rows.map(([n, p]) => { const s = p.reduce((a, x) => a + x[0], 0); return `<span>${rich(n)}</span>${V._row(s < top ? [...p, [top - s, '', -1]] : p)}`; }).join('')}</div>${o.note ? `<div class="vz-note">${rich(o.note)}</div>` : ''}`; },
  _row(parts) { const sum = parts.reduce((a, x) => a + x[0], 0); return `<div class="row">${parts.map(([n, t, c = 0], i) => `<i class="p${t === '?' ? ' q' : ''}${c < 0 ? ' no' : ''}" style="--i:${i * 3};flex:${Math.max(n, c < 0 ? n : sum * Math.min(0.4, 0.05 * wide(String(t).replace(/[{}]/g, ''), 0.5) + 0.03))};--c:${hue(Math.max(0, c))}">${rich(t)}</i>`).join('')}</div>`; },
  // ['frac', [[3,4],'+',[1,4]], {pie:true}]  분수 그림. 1이 넘으면 여러 개로. 사이에 기호를 넣을 수 있다. 셋째 수는 색
  frac(list, o) {
    let x = 0, g = '', i = 0; const H = o.pie ? 74 : 40;
    for (const f of list) {
      if (!Array.isArray(f)) { g += T(x + 12, H / 2 + 8, f, 24); x += 30; continue; }
      const [n, d, c = 0] = f, whole = Math.max(1, Math.ceil(n / d)), W = o.pie ? 74 : Math.max(96, Math.min(150, d * 15)), x0 = x;
      for (let w = 0; w < whole; w++) { const on = Math.min(d, n - w * d); for (let k = 0; k < d; k++) { const fill = k < on ? hue(c) : '#fff'; g += o.pie ? `<path d="${pie(x + 37, 37, 34, k / d, (k + 1) / d)}" fill="#fff" stroke="${SOFT}" stroke-width="1.5"/>${k < on ? pop(i++, `<path d="${pie(x + 37, 37, 34, k / d, (k + 1) / d)}" fill="${fill}" stroke="#fff" stroke-width="2"/>`) : ''}` : box(x + (W / d) * k, 0, W / d, H, '#fff', 0, `stroke="${SOFT}" stroke-width="1.5"`) + (k < on ? pop(i++, box(x + (W / d) * k + 1.5, 1.5, W / d - 3, H - 3, fill, 2)) : ''); } x += W + 6; }
      if (!o.bare) g += F((x0 + x - 6) / 2, H + 26, `${n}/${d}`, 16); x += 8;
    }
    return svg(Math.max(40, x - 12), H + (o.bare ? 4 : 42), `<g transform="translate(1 1)">${g}</g>`);
  },
  // ['grid', 37, {of:100, cols:10}]  모눈 100칸 가운데 37칸(소수·백분율). of:10이면 한 줄 10칸
  grid(n, o) { const of = o.of || 100, cols = o.cols || 10, S = of <= 20 ? 28 : 15; let g = ''; for (let i = 0; i < of; i++) { const x = (i % cols) * S, y = Math.floor(i / cols) * S; g += box(x, y, S, S, '#fff', 0, `stroke="${LINE}" stroke-width="1"`) + (i < n ? pop(i * (of > 30 ? 0.25 : 1), box(x + 1, y + 1, S - 2, S - 2, HUES[0], 2)) : ''); } return svg(cols * S, Math.ceil(of / cols) * S, `<g transform="translate(.5 .5)">${g}</g>`); },
  // ── 세로셈 ──────────────────────────────────────────────────────────────
  // ['col', 247, 385, '+', {show:true}]  세로셈. show: 답과 받아올림·받아내림까지 보인다. 소수도 된다. × 는 곱하는 수가 한 자리나 두 자리
  col(a, b, op, o) {
    const dec = (v) => (String(v).split('.')[1] || '').length, p = op === '×' ? 0 : Math.max(dec(a), dec(b)), s = (v) => (p ? Number(v).toFixed(p) : String(v)), A = s(a), B = s(b), val = op === '+' ? +a + +b : op === '-' ? +a - +b : Math.round(+a * +b * 1e6) / 1e6, ans = p ? val.toFixed(p) : String(val);
    const part = op === '×' && B.replace('.', '').length === 2 ? [...B].reverse().map((d, i) => String(+A * +d) + ' '.repeat(i)) : [], n = Math.max(A.length, B.length + 1, ans.length, ...part.map((x) => x.length)) + (op === '×' ? 1 : 0), S = 26, X = (i) => (i + 0.5) * S, W = (n + 0.3) * S;
    const put = (t, y, c = INK) => [...t.padStart(n)].map((ch, i) => (ch === ' ' ? '' : T(X(i), y, ch, 25, c))).join(''); let g = '', y = 34, up = '';
    if (o.show && (op === '+' || op === '-')) { const x = A.padStart(n, ' '), z = B.padStart(n, ' '); let c = 0; for (let i = n - 1; i >= 0; i--) { if (x[i] === '.' || (x[i] === ' ' && z[i] === ' ')) continue; const u = +x[i] || 0, w = +z[i] || 0; if (op === '+') { c = u + w + c >= 10 ? 1 : 0; let j = i - 1; if (x[j] === '.') j--; if (c && j >= 0 && (x[j] !== ' ' || z[j] !== ' ')) up += T(X(j), 11, '1', 13, HUES[1]); } else { const need = u - c < w; if (need || c) up += T(X(i), 11, u - c + (need ? 10 : 0), 13, HUES[1]); if (c) up += ln(X(i) - 8, y - 1, X(i) + 8, y - 17, HUES[1], 2); c = need ? 1 : 0; } } }
    g += up + put(A, y) + T(X(0) - 2, y + 30, op === '-' ? '−' : op, 24, HUES[0]) + put(B, y + 30) + ln(2, y + 40, W - 4, y + 40, INK, 2.5); y += 68;
    if (o.show && part.length) { for (const t of part) { g += put(t, y, SOFT); y += 28; } g += ln(2, y - 19, W - 4, y - 19, INK, 2.5); y += 8; }
    g += o.show ? put(ans, y, HUES[0]) : box(W - S * Math.min(3, ans.length) - 8, y - 24, S * Math.min(3, ans.length), 30, PALE[3], 6) + T(W - (S * Math.min(3, ans.length)) / 2 - 8, y - 2, '?', 22, '#a86f00'); return svg(W, y + 10, g, 'tall');
  },
  // ['div', 75, 6, {show:true}]  나눗셈 세로셈(몫은 위, 아래에 뺀 과정). show:false면 빈 모양만
  div(a, b, o) {
    const A = String(a), S = 26, L = String(b).length * S + 22, X = (i) => L + (i + 0.5) * S; let g = T(L - 16, 66, b, 25, INK, 'end') + `<path d="M${L - 10} 74q9 -16 0 -32h${A.length * S + 16}" fill="none" stroke="${INK}" stroke-width="2.5"/>` + [...A].map((c, i) => T(X(i), 66, c, 25)).join(''), y = 66;
    if (o.show) { let cur = 0, on = false; [...A].forEach((c, i) => { cur = cur * 10 + +c; const q = Math.floor(cur / b); if (q || on || i === A.length - 1) { on = true; g += T(X(i), 32, q, 25, HUES[0]); const t = String(q * b); y += 30; g += [...t].map((ch, j) => T(X(i - t.length + 1 + j), y, ch, 23, HUES[1])).join('') + ln(X(i - Math.max(t.length, String(cur).length) + 1) - 12, y + 8, X(i) + 12, y + 8, INK, 2); cur -= q * b; y += 32; const down = String(cur) + (i < A.length - 1 ? A[i + 1] : ''); g += [...(i < A.length - 1 && !cur ? A[i + 1] : down)].map((ch, j, l) => T(X(i + (i < A.length - 1 ? 1 : 0) - l.length + 1 + j), y, ch, 23, i < A.length - 1 ? INK : HUES[2])).join(''); } }); } return svg(L + A.length * S + 16, y + 12, g, 'tall');
  },
  // ── 도형·재기 ────────────────────────────────────────────────────────────
  // ['angle', 60, {q:true}]  각도. q: 숫자 대신 ?
  angle(deg, o) { const r = 84, cx = deg > 90 ? 96 : 26, cy = 104, a = (deg * Math.PI) / 180, x = cx + r * Math.cos(a), y = cy - r * Math.sin(a), k = 30; return svg(200, 120, `<path d="M${cx} ${cy}L${cx + k} ${cy}A${k} ${k} 0 0 0 ${R(cx + k * Math.cos(a))} ${R(cy - k * Math.sin(a))}Z" fill="${PALE[1]}" stroke="${HUES[1]}" stroke-width="2"/>${ln(cx, cy, cx + r, cy, INK, 4)}${ln(cx, cy, x, y, INK, 4)}${deg === 90 ? `<path d="M${cx + 16} ${cy}v-16h-16" fill="none" stroke="${HUES[1]}" stroke-width="3"/>` : ''}${T(cx + 58 * Math.cos(a / 2), cy - 52 * Math.sin(a / 2) + 5, o.q ? '?' : `${deg}°`, 17, '#c2500f')}`); },
  // ['poly', [[0,0],[4,0],[4,3]], {sides:['4cm','3cm','5cm'], angles:['','',''], right:[1], names:['ㄱ','ㄴ','ㄷ'], fill:0}]  다각형. 점은 왼쪽 아래가 (0,0). sides: 이어지는 점 사이의 변에 적을 글, right: 직각 표시를 할 꼭짓점 번호
  poly(pts, o) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs) || 1, h = Math.max(...ys) - Math.min(...ys) || 1, k = Math.min(210 / w, 120 / h), P = pts.map(([x, y]) => [42 + (x - Math.min(...xs)) * k, 26 + (Math.max(...ys) - y) * k]), n = P.length, cx = P.reduce((a, p) => a + p[0], 0) / n, cy = P.reduce((a, p) => a + p[1], 0) / n;
    const out = (x, y, d) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / l) * d, y + ((y - cy) / l) * d]; }; let g = `<path d="M${P.map((p) => p.map(R).join(' ')).join('L')}Z" fill="${pale(o.fill)}" stroke="${hue(o.fill)}" stroke-width="3" stroke-linejoin="round"/>`;
    P.forEach((p, i) => { const q = P[(i + 1) % n], z = P[(i + n - 1) % n], u = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, s = o.sides && o.sides[i], [mx, my] = out((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 17), a = u(p, q), b = u(p, z); if (s) g += T(mx, my + 5, s, 14, INK); if ((o.right || []).includes(i)) g += `<path d="M${R(p[0] + a[0] * 12)} ${R(p[1] + a[1] * 12)}l${R(b[0] * 12)} ${R(b[1] * 12)}l${R(-a[0] * 12)} ${R(-a[1] * 12)}" fill="none" stroke="${HUES[1]}" stroke-width="2"/>`; const t = o.angles && o.angles[i]; if (t) { const m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...m) || 1; g += T(p[0] + (m[0] / l) * 28, p[1] + (m[1] / l) * 22 + 5, t, 13, '#c2500f'); } const nm = o.names && o.names[i]; if (nm) { const [nx, ny] = out(p[0], p[1], 14); g += T(nx, ny + 5, nm, 13, SOFT); } }); return svg(84 + w * k, 52 + h * k, g);
  },
  // ['area', 'rect', 6, 4, {unit:'cm', grid:true, top:3, q:'h'}]  넓이 그림. rect 직사각형, para 평행사변형, tri 삼각형, trap 사다리꼴(top: 윗변), rhom 마름모(두 대각선). q: 'w'|'h'이면 그 길이를 ?로
  area(kind, w, h, o) {
    const u = o.unit == null ? 'cm' : o.unit, k = Math.min(200 / Math.max(w, 1), 116 / Math.max(h, 1)), W = w * k, H = h * k, x = 40, y = 12, s = Math.min(34, W * 0.25), t = (o.top || w * 0.6) * k, P = { rect: [[0, 0], [W, 0], [W, H], [0, H]], para: [[s, 0], [W + s, 0], [W, H], [0, H]], tri: [[W * 0.36, 0], [W, H], [0, H]], trap: [[s * 0.6, 0], [s * 0.6 + t, 0], [W, H], [0, H]], rhom: [[W / 2, 0], [W, H / 2], [W / 2, H], [0, H / 2]] }[kind], hx = { rect: 0, para: s, tri: W * 0.36, trap: s * 0.6 }[kind];
    let g = `<path d="M${P.map(([a, b]) => `${R(x + a)} ${R(y + b)}`).join('L')}Z" fill="${PALE[0]}" stroke="${HUES[0]}" stroke-width="3" stroke-linejoin="round"/>`; if (o.grid && kind === 'rect') { for (let i = 1; i < w; i++) g += ln(x + i * k, y, x + i * k, y + H, HUES[0], 1); for (let j = 1; j < h; j++) g += ln(x, y + j * k, x + W, y + j * k, HUES[0], 1); }
    const lw = o.q === 'w' ? '?' : `${w}${u}`, lh = o.q === 'h' ? '?' : `${h}${u}`; if (kind === 'rhom') g += ln(x, y + H / 2, x + W, y + H / 2, HUES[1], 2, 'stroke-dasharray="6 4"') + ln(x + W / 2, y, x + W / 2, y + H, HUES[5], 2, 'stroke-dasharray="6 4"') + T(x + W * 0.74, y + H / 2 - 6, lw, 14, '#c2500f') + T(x + W / 2 + 6, y + H * 0.32, lh, 14, HUES[5], 'start');
    else { g += T(x + W / 2, y + H + 20, lw, 15) + (kind === 'rect' ? T(x - 6, y + H / 2 + 5, lh, 15, INK, 'end') : ln(x + hx, y, x + hx, y + H, HUES[1], 2, 'stroke-dasharray="6 4"') + `<path d="M${R(x + hx)} ${R(y + H - 9)}h9v9" fill="none" stroke="${HUES[1]}" stroke-width="2"/>` + T(x + hx + 6, y + H * 0.6, lh, 14, '#c2500f', 'start')) + (kind === 'trap' ? T(x + s * 0.6 + t / 2, y - 1 + 15, `${o.top}${u}`, 14) : ''); } return svg(x + W + (kind === 'para' ? s : 0) + 14, y + H + 28, g);
  },
  // ['circle', 5, {unit:'cm', show:'r'|'d', q:true}]  원. show: 반지름(r)이나 지름(d) 표시
  circle(r, o) { const u = o.unit == null ? 'cm' : o.unit, d = o.show === 'd', t = o.q ? '?' : `${d ? r * 2 : r}${u}`; return svg(150, 140, dot(75, 70, 62, PALE[0], `stroke="${HUES[0]}" stroke-width="3"`) + (d ? ln(13, 70, 137, 70, HUES[1], 3) : ln(75, 70, 137, 70, HUES[1], 3)) + dot(75, 70, 4, INK) + T(d ? 75 : 106, 62, t, 16, '#c2500f') + T(75, 92, d ? '지름' : '반지름', 12, SOFT)); },
  // ['cube', 4, 3, 2]  가로 4, 세로 3, 높이 2칸으로 쌓은 쌓기나무(부피). o.unit을 주면 길이를 적는다
  cube(w, d, h, o) { const S = Math.min(26, 150 / (w + d * 0.5)), e = S * 0.5; let g = ''; for (let z = 0; z < h; z++) for (let y = d - 1; y >= 0; y--) for (let x = 0; x < w; x++) { if (!(z === h - 1 || y === 0 || x === w - 1)) continue; const px = 26 + x * S + y * e, py = 8 + d * e + (h - 1 - z) * S - y * e; g += `<path d="M${R(px)} ${R(py)}l${R(e)} ${R(-e)}h${R(S)}l${R(-e)} ${R(e)}z" fill="#8fc0f7" stroke="#fff"/><path d="M${R(px + S)} ${R(py)}l${R(e)} ${R(-e)}v${R(S)}l${R(-e)} ${R(e)}z" fill="#1a5fb0" stroke="#fff"/>${box(px, py, S, S, HUES[0], 0, 'stroke="#fff"')}`; } const u = o.unit, W = 26 + w * S, H = 8 + d * e + h * S; if (u) g += T(26 + (w * S) / 2, H + 17, `${w}${u}`, 13) + T(W + (d * e) / 2 + 10, H - (d * e) / 2 + 12, `${d}${u}`, 13, INK, 'start') + T(20, H - (h * S) / 2 + 4, `${h}${u}`, 13, INK, 'end'); return svg(W + d * e + (u ? 38 : 8), H + (u ? 24 : 6), g); },
  // ['ruler', 6, {from:0, max:10, obj:'✏️', unit:'cm'}]  자로 재기. from부터 6cm짜리 물건
  ruler(len, o) { const max = o.max || Math.max(10, Math.ceil((o.from || 0) + len)), W = 330, u = (W - 24) / max, a = o.from || 0; let g = box(4, 40, W - 8, 34, PALE[3], 5, `stroke="${HUES[3]}" stroke-width="2"`); for (let i = 0; i <= max * 10; i++) { if (max > 12 && i % 5) continue; const x = 12 + (i / 10) * u; g += ln(x, 41, x, 41 + (i % 10 ? (i % 5 ? 5 : 9) : 14), INK, i % 10 ? 0.8 : 1.6); if (i % 10 === 0) g += T(x, 69, i / 10, 12); } g += pop(0, box(12 + a * u, 16, len * u, 16, HUES[0], 6)) + (o.obj ? T(12 + (a + len / 2) * u, 13, o.obj, 15) : ''); return svg(W, 80, g + T(W - 8, 34, o.unit || 'cm', 11, SOFT, 'end')); },
  // ['cup', 300, 1000, {unit:'mL'}]  눈금 있는 그릇(들이)
  cup(ml, max, o) { const H = 108, y = 122 - (ml / max) * H, k = max / (o.ticks || 5); let g = box(30, y, 74, 122 - y, '#7fc4f5', 0) + `<path d="M28 10v104q0 10 10 10h58q10 0 10 -10v-104" fill="none" stroke="${SOFT}" stroke-width="3.5"/>`; for (let i = 1; i <= (o.ticks || 5); i++) g += ln(90, 122 - (i * k * H) / max, 104, 122 - (i * k * H) / max, INK, 1.6) + T(112, 127 - (i * k * H) / max, `${R(i * k)}${o.unit || 'mL'}`, 11, SOFT, 'start'); return svg(174, 130, g); },
  // ['scale', ['x','x',2], [10]]  양팔저울(등식). 'x'는 모르는 상자, 숫자는 추
  scale(l, r) { const put = (list, cx) => list.map((t, i) => { const n = list.length, x = cx + (i - (n - 1) / 2) * 31, w = 28; return pop(i, typeof t === 'number' ? `<path d="M${R(x - 9)} 38h18l5 28h-28z" fill="${HUES[7]}"/>${dot(x, 34, 5, HUES[7])}${T(x, 58, t, String(t).length > 2 ? 11 : 14, '#fff')}` : box(x - w / 2, 38, w, 28, HUES[1], 5) + T(x, 58, t, 17, '#fff')); }).join(''), wL = Math.max(100, l.length * 32 + 16), wR = Math.max(100, r.length * 32 + 16), a = 10 + wL / 2, b = 34 + wL + wR / 2, m = 22 + wL; return svg(44 + wL + wR, 118, `${put(l, a)}${put(r, b)}<path d="M${a - wL / 2} 68h${wL}q-8 14 -${wL / 2} 14t-${wL / 2} -14z" fill="${LINE}"/><path d="M${b - wR / 2} 68h${wR}q-8 14 -${wR / 2} 14t-${wR / 2} -14z" fill="${LINE}"/>${ln(a, 86, b, 86, INK, 5)}<path d="M${m - 14} 114l14 -30l14 30z" fill="${INK}"/>`); },
  // ['clock', 3, 30]  시계
  clock(h, m = 0) { const c = 66, P = (a, r) => [c + r * Math.sin(a * 2 * Math.PI), c - r * Math.cos(a * 2 * Math.PI)]; let g = dot(c, c, 61, '#fff', `stroke="${INK}" stroke-width="4"`); for (let i = 0; i < 60; i++) { const [x1, y1] = P(i / 60, 57), [x2, y2] = P(i / 60, i % 5 ? 54 : 51); g += ln(x1, y1, x2, y2, i % 5 ? LINE : SOFT, i % 5 ? 1 : 2); } for (let n = 1; n <= 12; n++) { const [x, y] = P(n / 12, 42); g += T(x, y + 5, n, 13); } const [mx, my] = P(m / 60, 46), [hx, hy] = P(((h % 12) + m / 60) / 12, 29); return svg(132, 132, g + ln(c, c, mx, my, HUES[0], 4) + ln(c, c, hx, hy, INK, 6) + dot(c, c, 5, INK)); },
  // ['coord', [[2,3,'가'],[-1,2,'나']], {max:5, neg:true, line:[2,1]}]  좌표평면. line:[기울기, y절편], path:true면 점을 차례로 잇는다
  coord(pts, o) { const m = o.max || 5, lo = o.neg ? -m : 0, n = m - lo, S = 190 / n, X = (v) => 18 + (v - lo) * S, Y = (v) => 208 - (v - lo) * S; let g = ''; for (let i = lo; i <= m; i++) { g += ln(X(i), Y(lo), X(i), Y(m), i ? '#e3e8f1' : INK, i ? 1 : 2) + ln(X(lo), Y(i), X(m), Y(i), i ? '#e3e8f1' : INK, i ? 1 : 2); if (i && (n <= 10 || i % 2 === 0)) g += T(X(i), Y(0) + 13, i, 10, SOFT) + T(X(0) - 6, Y(i) + 4, i, 10, SOFT, 'end'); } g += T(X(0) - 6, Y(0) + 13, 0, 10, SOFT, 'end'); if (o.line) { const [a, b] = o.line, f = (x) => a * x + b, xs = []; for (let x = lo; x <= m + 1e-9; x += 0.05) if (f(x) >= lo && f(x) <= m) xs.push(x); if (xs.length) g += ln(X(xs[0]), Y(f(xs[0])), X(xs[xs.length - 1]), Y(f(xs[xs.length - 1])), HUES[0], 3); } if (o.path) g += `<path d="M${pts.map(([x, y]) => `${R(X(x))} ${R(Y(y))}`).join('L')}" fill="none" stroke="${HUES[0]}" stroke-width="2.5" stroke-linejoin="round"/>`; pts.forEach(([x, y, t], i) => { g += pop(i, dot(X(x), Y(y), 5.5, HUES[6], 'stroke="#fff" stroke-width="2"') + (t ? T(X(x) + 9, Y(y) - 7, t, 13, HUES[6], 'start').replace('<text', '<text stroke="#fff" stroke-width="4" paint-order="stroke"') : '')); }); return svg(222, 226, g); },
  // ['venn', '12의 약수', '18의 약수', [4,12], [1,2,3,6], [9,18]]  두 원이 겹친 그림(왼쪽만, 둘 다, 오른쪽만)
  venn(a, b, l, both, r) { const put = (list, x) => list.map((t, i) => T(x + (list.length > 3 ? (i % 2 ? 13 : -13) : 0), 62 + (list.length > 3 ? Math.floor(i / 2) : i) * 20, t, 14)).join(''); return svg(270, 136, dot(98, 76, 56, PALE[0], `stroke="${HUES[0]}" stroke-width="2.5"`) + dot(172, 76, 56, PALE[1], `stroke="${HUES[1]}" stroke-width="2.5" fill-opacity=".7"`) + T(70, 13, a, 13, HUES[0]) + T(200, 13, b, 13, '#c2500f') + put(l, 68) + put(both, 135) + put(r, 202)); },
  // ── 표·그래프 ────────────────────────────────────────────────────────────
  // ['chart', [['월',3],['화',5]], {type:'bar'|'line'|'pie', unit:'명', title:'읽은 책', q:1}]  그래프. pie의 값은 백분율. q: 값을 ?로 가릴 번호
  chart(rows, o) {
    const title = o.title ? `<div class="vz-title">${rich(o.title)}${o.unit ? ` <small>(단위: ${esc(o.unit)})</small>` : ''}</div>` : '', val = (i) => (o.q === i ? '?' : rows[i][1]);
    if (o.type === 'pie') { let at = 0, g = ''; rows.forEach(([n, v], i) => { const a = at / 100, b = (at + v) / 100, mid = (a + b) / 2, x = 80 + 46 * Math.sin(mid * 2 * Math.PI), y = 80 - 46 * Math.cos(mid * 2 * Math.PI); g += `<path d="${pie(80, 80, 74, a, b)}" fill="${pale(i)}" stroke="#fff" stroke-width="3"/>${T(x, y - 1, n, 12)}${T(x, y + 14, `${val(i)}%`, 12, SOFT)}`; at += v; }); return title + svg(160, 160, g); }
    const top = Math.max(...rows.map((r) => r[1])), nice = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000].find((k) => top / k <= 5) || 10000, max = Math.ceil(top / nice) * nice, n = rows.length, S = Math.min(56, 270 / n), W = 38 + n * S, Y = (v) => 128 - (v / max) * 108, X = (i) => 34 + (i + 0.5) * S; let g = '';
    for (let v = 0; v <= max; v += nice) g += ln(32, Y(v), W, Y(v), v ? '#e3e8f1' : SOFT, 1) + T(27, Y(v) + 4, v, 11, SOFT, 'end', 600); if (o.type === 'line') g += `<path d="M${rows.map((r, i) => `${R(X(i))} ${R(Y(r[1]))}`).join('L')}" fill="none" stroke="${HUES[0]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    rows.forEach(([nm, v], i) => { const w = Math.min(24, S * 0.6); g += pop(i, o.type === 'line' ? dot(X(i), Y(v), 5, HUES[0], 'stroke="#fff" stroke-width="2"') : o.q === i ? box(X(i) - w / 2, Y(max * 0.5), w, 128 - Y(max * 0.5), PALE[3], 4, `stroke="${HUES[3]}" stroke-dasharray="4 3"`) + T(X(i), Y(max * 0.25), '?', 16, '#a86f00') : `<path d="M${R(X(i) - w / 2)} 128V${R(Y(v) + 4)}q0 -4 4 -4h${R(w - 8)}q4 0 4 4V128z" fill="${HUES[0]}"/>`) + T(X(i), 145, nm, Math.min(13, (S * 0.95) / Math.max(1, wide(nm))), INK, 'middle', 700); }); return title + svg(W + 4, 152, g);
  },
  // ['table', [['','1','2'],['개수','3','6']], {q:[1,2]}]  표. 첫 줄은 제목 줄. q: ?로 가릴 칸 [줄, 칸]
  table(rows, o) { return `<table class="vz-table">${rows.map((r, i) => `<tr>${r.map((c, j) => { const t = o.q && o.q[0] === i && o.q[1] === j ? '<b class="q">?</b>' : rich(c); return i === 0 || j === 0 ? `<th>${t}</th>` : `<td>${t}</td>`; }).join('')}</tr>`).join('')}</table>`; },
  // ── 글자·낱말·글 ─────────────────────────────────────────────────────────
  // ['big', '가', {sub:'기역 + ㅏ', c:0}]  큰 글자·낱말·식 하나
  big(t, o) { return `<div class="vz-big p" style="--c:${hue(o.c)};--n:${Math.max(3, wide(t, 0.6)) }"><b>${rich(t)}</b>${o.sub ? `<span>${rich(o.sub)}</span>` : ''}</div>`; },
  // ['cards', [['🍎','사과'],['🍌','바나나']], {hl:0, cols:3}]  그림 낱말 카드. 첫 칸은 그림 글자나 짧은 글, 둘째 칸은 이름
  cards(list, o) { const k = o.cols || Math.min(list.length, list.length === 4 ? 2 : 3), long = (f) => Math.max(1.6, ...list.map(f)).toFixed(1); return `<div class="vz-cards${k > 4 ? ' many' : ''}" style="--k:${k};--n:${long(([a]) => (wide(a, 0.6) > 3 ? 0 : wide(a, 0.68)))};--m:${long(([, b]) => Math.max(0, ...String(b || '').split(' ').map((t) => wide(t, 0.6))))}">${list.map(([a, b], i) => `<div class="p${o.hl === i ? ' on' : ''}" style="--i:${i * 2}"><b${wide(a, 0.6) > 3 ? ' class="s"' : ''}>${rich(a)}</b>${b ? `<span>${rich(b)}</span>` : ''}</div>`).join('')}</div>`; },
  // ['flow', [['🥚','알'],['🐛','애벌레'],['🦋','나비']], {loop:true}]  차례대로 이어지는 일. loop: 다시 처음으로
  flow(list, o) { return `<div class="vz-flow">${list.map(([a, b], i) => `${i ? '<i>➜</i>' : ''}<div class="p" style="--i:${i * 3}"><b${wide(a, 0.6) > 3 ? ' class="s"' : ''}>${rich(a)}</b>${b ? `<span>${rich(b)}</span>` : ''}</div>`).join('')}${o.loop ? '<i>↩</i>' : ''}</div>`; },
  // ['row', ['🔴','🔵','🔴','?'], {}]  무늬·규칙 한 줄
  row(list) { return `<div class="vz-row">${list.map((t, i) => `<b class="p${t === '?' ? ' q' : ''}" style="--i:${i}">${rich(t)}</b>`).join('')}</div>`; },
  // ['syl', '강']  글자 하나를 자음·모음·받침으로 풀어 보이기
  syl(ch) { const c = ch.charCodeAt(0) - 0xac00, p = ['ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor(c / 588)], 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'[Math.floor((c % 588) / 28)], ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'][c % 28]].filter(Boolean); return `<div class="vz-syl">${p.map((t, i) => `${i ? '<i>+</i>' : ''}<b class="p" style="--i:${i * 3};--c:${hue(i)}">${t}</b>`).join('')}<i>=</i><b class="p all" style="--i:${p.length * 3}">${esc(ch)}</b></div>`; },
  // ['hanja', '山', '⛰️', '메 산']  그림 → 한자 → 뜻과 소리
  hanja(ch, pic, name) { return `<div class="vz-han">${pic ? `<span class="p">${esc(pic)}</span><i>➜</i>` : ''}<b class="p" style="--i:4">${esc(ch)}</b>${name ? `<em class="p" style="--i:8">${esc(name)}</em>` : ''}</div>`; },
  // ['sent', [['나는','누가'],['밥을','무엇을'],['먹는다','어찌하다']]]  문장을 도막내어 이름 붙이기(영어 문장도 된다)
  sent(parts) { return `<div class="vz-sent">${parts.map(([t, n], i) => `<div class="p" style="--i:${i * 3};--c:${hue(i)}"><b>${rich(t)}</b>${n ? `<span>${rich(n)}</span>` : ''}</div>`).join('')}</div>`; },
  // ['talk', [['🐭','안녕?'],['🐱','반가워!']]]  주고받는 말
  talk(list) { return `<div class="vz-talk">${list.map(([w, t], i) => `<div class="p${i % 2 ? ' r' : ''}" style="--i:${i * 4}"><i>${esc(w)}</i><b>${rich(t)}</b></div>`).join('')}</div>`; },
  // ['text', '긴 글…', {title:'제목'}]  읽을 글(여러 줄)
  text(t, o) { return `<div class="vz-text">${o.title ? `<h4>${rich(o.title)}</h4>` : ''}${rich(t).replace(/\n/g, '<br>')}</div>`; },
  // ['steps', ['3 × 4 = 12','12 + 5 = 17'], {hl:1}]  풀이를 한 줄씩
  steps(list, o) { return `<div class="vz-steps">${list.map((t, i) => `<div class="p${o.hl === i ? ' on' : ''}" style="--i:${i * 4}"><i>${i + 1}</i><b>${rich(t)}</b></div>`).join('')}</div>`; },
  // ── 과학 ────────────────────────────────────────────────────────────────
  // ['atoms', 'solid'|'liquid'|'gas']  고체·액체·기체의 알갱이
  atoms(kind) { const n = { solid: 25, liquid: 20, gas: 7 }[kind]; let g = `<path d="M12 8v104q0 8 8 8h110q8 0 8 -8V8" fill="none" stroke="${SOFT}" stroke-width="3"/>`; for (let i = 0; i < n; i++) { const [x, y] = kind === 'solid' ? [39 + (i % 5) * 18, 36 + Math.floor(i / 5) * 18] : kind === 'liquid' ? [24 + (i % 7) * 17 + (Math.floor(i / 7) % 2) * 6, 108 - Math.floor(i / 7) * 18 - (i % 3) * 3] : [[30, 26], [70, 18], [112, 34], [44, 62], [92, 68], [28, 98], [118, 102]][i]; g += pop(i, `<g class="${kind}" style="--k:${i % 5}">${dot(x, y, 8, kind === 'solid' ? HUES[0] : kind === 'liquid' ? HUES[2] : HUES[1])}</g>`); } return svg(150, 124, g); },
  // ['circuit', 2, 'series'|'parallel', {on:true}]  전지와 전구 회로
  circuit(n, kind, o) { const on = o.on !== false, bulb = (x, y, lit) => dot(x, y, 13, lit ? '#ffe37a' : '#fff', `stroke="${INK}" stroke-width="2.5"`) + ln(x - 7, y - 7, x + 7, y + 7, INK, 1.6) + ln(x + 7, y - 7, x - 7, y + 7, INK, 1.6) + (lit ? `<circle cx="${x}" cy="${y}" r="20" fill="none" stroke="#ffc93c" stroke-width="2.5" stroke-dasharray="3 7"/>` : ''); const wire = (d) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2.5"/>`, B = 104 + (kind === 'parallel' ? Math.max(0, n - 2) * 37 : 0); let g = wire(`M30 ${B}V30H210V${B}H150M90 ${B}H30`); g += box(90, B - 10, 52, 20, HUES[2], 4) + box(142, B - 5, 6, 10, INK, 1) + T(103, B + 5, '−', 15, '#fff') + T(131, B + 5, '+', 15, '#fff'); if (kind === 'parallel') for (let i = 0; i < n; i++) { const y = 30 + i * 37; if (i) g += wire(`M30 ${y}H210`); g += bulb(120, y, on); } else for (let i = 0; i < n; i++) g += bulb(210 / (n + 1) * (i + 1) + 16, 30, on); if (!on) g += box(14, 54, 32, 26, '#fff', 0) + ln(30, 80, 44, 58, INK, 2.5) + dot(30, 80, 3.5, INK) + dot(30, 54, 3.5, INK); return svg(232, B + 18, `<g transform="translate(0 4)">${g}</g>`); },
  // ['moon', 2]  달 모양. 0 삭 1 초승달 2 상현달 4 보름달 6 하현달 7 그믐달
  moon(k) { const c = 60, r = 50, a = (k / 8) * 2 * Math.PI, w = Math.abs(Math.cos(a)) * r, lit = k > 0 && k < 4 ? `M${c} ${c - r}A${r} ${r} 0 0 1 ${c} ${c + r}A${R(w)} ${r} 0 0 ${k < 2 ? 0 : 1} ${c} ${c - r}Z` : k > 4 ? `M${c} ${c - r}A${r} ${r} 0 0 0 ${c} ${c + r}A${R(w)} ${r} 0 0 ${k > 6 ? 1 : 0} ${c} ${c - r}Z` : ''; return svg(120, 120, box(0, 0, 120, 120, '#1b2547', 16) + dot(c, c, r, k === 4 ? '#ffe9a8' : '#33406b') + (lit ? `<path d="${lit}" fill="#ffe9a8"/>` : '')); },
  // ['layers', ['자갈','모래','진흙']]  쌓인 지층(맨 앞이 맨 아래)
  layers(names) { const C = ['#c9a06a', '#e2c48d', '#a97f55', '#d9b98a', '#8f6d4b', '#c7b299'], h = 26; return svg(240, names.length * h + 10, names.map((n, i) => { const y = 4 + (names.length - 1 - i) * h; return pop(i * 3, `<path d="M4 ${y + 4}Q62 ${y - 4} 120 ${y + 4}T236 ${y + 4}V${y + h + 4}Q178 ${y + h + 12} 120 ${y + h + 4}T4 ${y + h + 4}Z" fill="${C[i % C.length]}"/>`) + T(120, y + h / 2 + 9, n, 14, '#3b2a18'); }).join('')); },
  // ['light', 'straight'|'reflect'|'shadow'|'refract']  빛의 길
  light(kind) { const ray = (d) => `<path class="hop" d="${d}" fill="none" stroke="#f2a600" stroke-width="4" stroke-linecap="round"/>`, sun = T(22, 30, '🔦', 24); return svg(230, kind === 'straight' ? 72 : 116, { straight: sun + ray('M42 26H214') + T(130, 60, '빛은 곧게 나아가요', 13, SOFT), reflect: sun + ray('M44 32L118 94L192 32') + box(70, 98, 100, 8, HUES[7], 3) + T(120, 90, '거울', 0) + T(200, 108, '거울', 12, SOFT) + `<path d="M196 28l-13 3l8 9z" fill="#f2a600"/>`, shadow: sun + ray('M44 24H214') + ray('M44 40H104') + ray('M44 56H104') + T(118, 64, '🧍', 34) + box(196, 34, 12, 40, '#4b5570', 2) + T(202, 92, '그림자', 12, SOFT), refract: box(0, 58, 230, 58, '#cfe9fb', 0) + sun + ray('M44 30L112 58L140 108') + T(196, 50, '공기', 12, SOFT) + T(196, 78, '물', 12, SOFT) }[kind]); },
  // ['lever', 2, 4, {a:'🪨', b:'👇'}]  지레·시소. 받침점에서 왼쪽 거리와 오른쪽 거리(칸)
  lever(l, r, o) { const S = 26, x = 20 + l * S, W = 40 + (l + r) * S; let g = ln(20, 60, 20 + (l + r) * S, 60, INK, 7) + `<path d="M${x - 15} 92l15 -28l15 28z" fill="${HUES[1]}"/>`; for (let i = 0; i <= l + r; i++) g += ln(20 + i * S, 55, 20 + i * S, 65, '#fff', 1.6); return svg(W, 112, g + T(20, 50, o.a || '🪨', 26) + T(20 + (l + r) * S, 50, o.b || '👇', 26) + T(Math.min(20 + (l * S) / 2, x - 29), 84, `${l}칸`, 13, SOFT) + T(Math.max(x + (r * S) / 2, x + 29), 84, `${r}칸`, 13, SOFT) + T(x, 108, '받침점', 12, SOFT)); },
  // ['orbit', 0]  태양 둘레를 도는 지구(0 봄 1 여름 2 가을 3 겨울)
  orbit(k) { const P = [[125, 112], [212, 62], [125, 14], [38, 62]], N = ['봄', '여름', '가을', '겨울']; return svg(250, 132, `<ellipse cx="125" cy="62" rx="88" ry="46" fill="none" stroke="${LINE}" stroke-width="2"/>${T(125, 74, '☀️', 34)}${P.map(([x, y], i) => T(x, y + 8, '🌍', i === k ? 28 : 17) + T(x + (i === 1 ? 26 : i === 3 ? -26 : 28), y + 5, N[i], 12, i === k ? HUES[6] : SOFT)).join('')}`); },
  // ['magnet', 'N', 'S', {pull:true}]  마주 보는 두 자석의 극. pull: 당기면 true, 밀면 false
  magnet(a, b, o) { const bar = (x, l, r) => box(x, 14, 42, 34, l === 'N' ? HUES[6] : HUES[0], 4) + box(x + 42, 14, 42, 34, r === 'N' ? HUES[6] : HUES[0], 4) + T(x + 21, 37, l, 18, '#fff') + T(x + 63, 37, r, 18, '#fff'), other = (p) => (p === 'N' ? 'S' : 'N'), pull = o.pull != null ? o.pull : a !== b; return svg(250, 74, bar(2, other(a), a) + bar(164, b, other(b)) + T(125, 40, o.q ? '?' : pull ? '➡️⬅️' : '⬅️➡️', 20) + T(125, 68, o.q ? '' : pull ? '서로 당겨요' : '서로 밀어요', 13, SOFT)); },
  // ── 코딩 ────────────────────────────────────────────────────────────────
  // ['code', ['앞','앞','왼',['반복',3,['앞','오른']],['만약','막힘',['왼'],['앞']]], {hl:1}]  명령 블록. hl: 위에서 몇 번째 블록을 칠할지
  code(list, o) { let n = 0; const one = (b) => { const at = n++, on = o.hl === at ? ' on' : ''; if (!Array.isArray(b)) return `<div class="b ${CODE[b] ? CODE[b][1] : 'do'}${on}">${CODE[b] ? CODE[b][0] : rich(b)}</div>`; const [k, x, body, more] = b, head = k === '반복' ? `🔁 ${x}번 반복하기` : k === '만약' ? `❓ 만약 ${esc(CONDS[x] || x)}` : k === '동안' ? `🔄 ${esc(CONDS[x] || x)} 동안 반복` : k === '묶음' ? `📦 ${esc(x)}` : `${esc(k)} ${esc(x)}`; return `<div class="b loop ${k === '만약' ? 'if' : k === '묶음' ? 'fn' : ''}${on}"><u>${head}</u><div>${body.map(one).join('')}</div>${more ? `<u>아니면</u><div>${more.map(one).join('')}</div>` : ''}</div>`; }; return `<div class="vz-code">${list.map(one).join('')}</div>`; },
  // ['board', {w:5, h:4, at:[0,3], to:[4,0], dir:1, wall:[[2,2]], berry:[[1,1]], path:[[0,3],[1,3]], abc:[[4,0,'가'],[3,2,'나']]}]  코딩 놀이판. dir: 0 위 1 오른쪽 2 아래 3 왼쪽. abc: 도착할 곳 후보에 붙일 글자
  board(b) { const S = 34, X = (x) => x * S + S / 2 + 2, Y = (y) => y * S + S / 2 + 2; let g = ''; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) g += box(x * S + 2, y * S + 2, S - 2, S - 2, (x + y) % 2 ? '#d9f2c4' : '#c8eab0', 5); for (const [x, y] of b.wall || []) g += box(x * S + 2, y * S + 2, S - 2, S - 2, '#7fb069', 5) + T(X(x), Y(y) + 8, '🌲', 23); if (b.path && b.path.length > 1) g += `<path class="hop" d="M${b.path.map(([x, y]) => `${X(x)} ${Y(y)}`).join('L')}" fill="none" stroke="${HUES[1]}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/>`; for (const [x, y] of b.berry || []) g += T(X(x), Y(y) + 8, '🍓', 20); if (b.to) g += T(X(b.to[0]), Y(b.to[1]) + 9, '🚩', 23); for (const [x, y, t] of b.abc || []) g += dot(X(x), Y(y), 12, '#fff', `stroke="${INK}" stroke-width="2"`) + T(X(x), Y(y) + 5, t, 13); if (b.at) g += dot(X(b.at[0]), Y(b.at[1]), 13, '#ffd23f', `stroke="${INK}" stroke-width="2"`) + `<path transform="rotate(${(b.dir == null ? 1 : b.dir) * 90} ${X(b.at[0])} ${Y(b.at[1])})" d="M${X(b.at[0])} ${Y(b.at[1]) - 9}l7 12h-14z" fill="${INK}"/>`; return svg(b.w * S + 2, b.h * S + 2, g); },
  // ['py', 'x = 3\nprint(x + 2)', {out:'5'}]  글자로 쓰는 코드(파이썬). out: 실행 결과
  py(t, o) { return `<pre class="vz-py">${esc(t).replace(/\b(for|in|if|else|while|def|return|and|or|not|print|range|input|int|True|False)\b/g, '<b>$1</b>')}${o.out != null ? `<i>${o.out === '?' ? '▶ ?' : `▶ ${esc(o.out)}`}</i>` : ''}</pre>`; },
  // ['bits', '1011', {val:true}]  0과 1로 된 전구. val: 칸마다 8·4·2·1을 적는다
  bits(s, o) { const n = s.length; return svg(n * 44, 74, [...s].map((c, i) => pop(i, dot(i * 44 + 22, 24, 17, c === '1' ? '#ffd23f' : '#3b4666', `stroke="${INK}" stroke-width="2"`) + T(i * 44 + 22, 30, c, 17, c === '1' ? INK : '#fff')) + (o.val ? T(i * 44 + 22, 62, 2 ** (n - 1 - i), 14, SOFT) : '')).join('')); },
};
// 코딩 명령 블록의 이름과 색
export const CODE = { 앞: ['⬆️ 앞으로 가기', 'go'], 왼: ['↩️ 왼쪽으로 돌기', 'turn'], 오른: ['↪️ 오른쪽으로 돌기', 'turn'], 줍기: ['🍓 열매 줍기', 'pick'], 묶음: ['📦 묶음 부르기', 'fn'] };
export const CONDS = { 막힘: '앞이 막혔으면', 열림: '앞이 비었으면', 열매: '열매가 있으면', 도착아님: '도착할 때까지' };

export const VIZ = Object.keys(V).filter((k) => !k.startsWith('_'));
const TAKES = Object.fromEntries(VIZ.map((k) => { const head = String(V[k]).split(')')[0], o = /\bo$/.test(head.trim()); return [k, [o, V[k].length - (o ? 1 : 0)]]; }));      // [옵션을 받는지, 꼭 있어야 하는 값의 개수]
// 그림 하나를 HTML로. 모르는 그림이면 빈 글(만드는 사람은 검사 도구에서 오류를 본다)
export function viz(spec, strict = false) {
  try {
    const [k, ...a] = spec; if (!TAKES[k]) throw new Error(`모르는 그림: ${k}`); if (k === 'board') return V.board(a[0]); const [withO, need] = TAKES[k], o = opt(a), args = o === a[a.length - 1] ? a.slice(0, -1) : a;
    if (args.length < need || (withO && args.length > need)) throw new Error(`${k} 그림의 값은 ${need}개인데 ${args.length}개예요`); return withO ? V[k](...args, o) : V[k](...args);
  } catch (e) { if (strict) throw e; console.error('그림을 그리지 못했어요:', JSON.stringify(spec), e); return ''; }
}
// 여러 장을 나란히: [그림, 그림] 또는 그림 하나
export const pics = (v, strict) => (!v ? '' : Array.isArray(v[0]) ? v.map((x) => `<div class="vz-one">${viz(x, strict)}</div>`).join('') : `<div class="vz-one">${viz(v, strict)}</div>`);
