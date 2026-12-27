// QR 코드 그림(SVG). 다른 기기의 카메라로 비추면 게임이 이 NAS 주소와 함께 열린다. 바깥 서비스에 주소를 보내지 않으려고 직접 그린다.
// 글자는 그대로(바이트 모드), 오류 복원 M(15%), 버전 1~10(213바이트까지).
const SPEC = [null, [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];      // 버전마다 [블록의 복원 바이트 수, [[블록 수, 데이터 바이트 수] …]]
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const MASK = [(y, x) => (y + x) % 2, (y) => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2, (y, x) => ((y * x) % 2) + ((y * x) % 3), (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2, (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2];
// 갈루아 체(256)의 곱셈
const EXP = [], LOG = []; for (let i = 0, v = 1; i < 255; i++) { EXP[i] = v; LOG[v] = i; v = v & 128 ? (v << 1) ^ 285 : v << 1; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
function rescue(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const h = [...g, 0]; g.forEach((v, j) => { h[j + 1] ^= mul(v, EXP[i]); }); g = h; }
  const r = [...data, ...Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) g.forEach((v, j) => { r[i + j] ^= mul(v, f); }); } return r.slice(data.length);
}
const bch = (v, poly, bits) => { let r = v << bits; const top = Math.floor(Math.log2(poly)); for (let i = 31; i >= top; i--) if ((r >>> i) & 1) r ^= poly << (i - top); return (v << bits) | r; };

// 칸의 표(true = 검은 칸)
export function qrGrid(text) {
  const bytes = [...new TextEncoder().encode(text)], room = (v) => SPEC[v][1].reduce((a, [n, d]) => a + n * d, 0), v = SPEC.findIndex((s, i) => s && room(i) - (i > 9 ? 3 : 2) >= bytes.length); if (v < 0) throw new Error('QR에 담기에는 너무 길어요');
  // 데이터: 방식(4비트) + 길이 + 내용 + 채움
  let bits = '0100' + bytes.length.toString(2).padStart(v > 9 ? 16 : 8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join(''); const cap = room(v) * 8; bits += '0'.repeat(Math.min(4, cap - bits.length)); bits += '0'.repeat((8 - (bits.length % 8)) % 8);
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2)); for (let i = 0; data.length < room(v); i++) data.push(i % 2 ? 17 : 236);
  const blocks = []; let at = 0; for (const [n, d] of SPEC[v][1]) for (let i = 0; i < n; i++) { blocks.push(data.slice(at, at + d)); at += d; } const ecc = blocks.map((b) => rescue(b, SPEC[v][0])), out = [];
  for (const set of [blocks, ecc]) for (let i = 0; i < Math.max(...set.map((b) => b.length)); i++) for (const b of set) if (i < b.length) out.push(b[i]);
  // 무늬: 세 귀퉁이, 작은 눈, 점선, 버전
  const N = 17 + 4 * v, m = Array.from({ length: N }, () => Array(N).fill(null)), set = (y, x, on) => { if (y >= 0 && x >= 0 && y < N && x < N) m[y][x] = !!on; };
  for (const [cy, cx] of [[3, 3], [3, N - 4], [N - 4, 3]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.max(Math.abs(y), Math.abs(x)); set(cy + y, cx + x, r !== 2 && r !== 4); }
  for (const y of ALIGN[v]) for (const x of ALIGN[v]) if (m[y][x] === null) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(y + i, x + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
  for (let i = 8; i < N - 8; i++) { if (m[6][i] === null) m[6][i] = i % 2 === 0; if (m[i][6] === null) m[i][6] = i % 2 === 0; }
  if (v > 6) { const w = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const on = (w >> i) & 1, a = Math.floor(i / 3), b = N - 11 + (i % 3); set(a, b, on); set(b, a, on); } }
  const format = (g, k) => { const f = bch(k, 0x537, 10) ^ 0x5412, put = (y, x, i) => { g[y][x] = !!((f >> i) & 1); }; for (let i = 0; i < 6; i++) { put(i, 8, i); put(8, 5 - i, 9 + i); } put(7, 8, 6); put(8, 8, 7); put(8, 7, 8); for (let i = 0; i < 8; i++) put(8, N - 1 - i, i); for (let i = 8; i < 15; i++) put(N - 15 + i, 8, i); g[N - 8][8] = true; };
  format(m, 0); const free = m.map((r) => r.map((c) => c === null));
  // 내용: 오른쪽 아래부터 두 줄씩 지그재그로
  const all = out.flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1)); let k = 0;
  for (let x = N - 1, up = true; x > 0; x -= 2, up = !up) { if (x === 6) x--; for (let i = 0; i < N; i++) for (const c of [x, x - 1]) { const y = up ? N - 1 - i : i; if (free[y][c]) m[y][c] = !!all[k++]; } }
  // 뒤집기 무늬 여덟 가지 가운데 가장 읽기 좋은 것
  let best = null, low = Infinity; for (let i = 0; i < 8; i++) { const g = m.map((r, y) => r.map((c, x) => (free[y][x] && MASK[i](y, x) === 0 ? !c : c))); format(g, i); const p = penalty(g); if (p < low) { low = p; best = g; } } return best;
}
function penalty(g) {
  const N = g.length; let p = 0, dark = 0; const line = (f) => { let s = ''; for (let i = 0; i < N; i++) s += f(i) ? '1' : '0'; for (const r of s.match(/0{5,}|1{5,}/g) || []) p += r.length - 2; for (const w of ['10111010000', '00001011101']) for (let i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) p += 40; };
  for (let i = 0; i < N; i++) { line((x) => g[i][x]); line((y) => g[y][i]); } for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (g[y][x]) dark++; if (y && x && g[y][x] === g[y - 1][x] && g[y][x] === g[y][x - 1] && g[y][x] === g[y - 1][x - 1]) p += 3; }
  return p + Math.floor(Math.abs((dark * 100) / (N * N) - 50) / 5) * 10;
}
export function qrSvg(text) {
  const g = qrGrid(text), N = g.length; let d = ''; g.forEach((r, y) => { for (let x = 0; x < N; x++) if (r[x]) { let w = 1; while (r[x + w]) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N + 8} ${N + 8}" shape-rendering="crispEdges" role="img" aria-label="다른 기기 연결용 QR 코드"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
