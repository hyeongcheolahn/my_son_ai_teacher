// 배움(힌트·풀이) 엔진 — 문제 하나하나에 맞는 힌트를 만든다.
//   hintQuestion(q, 1)  처음 틀렸을 때: 상황 그림 + 어떻게 생각할지 (답은 알려 주지 않는다)
//   hintQuestion(q, 2)  또 틀렸을 때 : 식의 첫걸음, 또는 보기를 둘로 줄여 준다
//   explainQuestion(q)  세 번째·새 단계 첫 설명: 왜 그런지와 정답
// 출력: { title, html, speak } 또는 null(따라쓰기처럼 설명이 없는 문제)
//
// 글 안에서 *굵게*, [[정답]] 표시를 쓴다. 읽어 주는 말(speak)은 같은 글에서 자동으로 만든다.
import { jo, boxed } from './mathq.js';
import { glue, stack, pics } from './viz.js';
import { eun } from './unitkit.js';

const COLORS = ['#3b9eff', '#ff6b35'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const md = (s) => glue(stack(esc(s)).replace(/\[\[(.+?)\]\]/g, '<b class="td-ans">$1</b>').replace(/\*(.+?)\*/g, '<b>$1</b>')).replace(/\n/g, '<br>');

// 말 사이에 낀 그림은 이름으로 읽는다(“🔊를 눌러” → 소리 단추를 눌러). 따로 떨어진 그림은 읽지 않는다
const CALL = new Map('🔵 파란 동그라미|🔴 빨간 동그라미|🟡 노란 동그라미|🟢 초록 동그라미|🟠 주황 동그라미|🟣 보라 동그라미|🟦 파란 네모|🟥 빨간 네모|🟨 노란 네모|🟩 초록 네모|🟧 주황 네모|🟪 보라 네모|⭐ 별|❤ 빨간 하트|🧡 주황 하트|💛 노란 하트|💚 초록 하트|💙 파란 하트|💜 보라 하트|🔷 파란 마름모|🔊 소리 단추|▶ 세모 단추|🐰 토끼|🐦 새|🐸 개구리|🐭 쥐|🐱 고양이|🐶 강아지|🐵 원숭이|🐟 물고기|🐙 문어|🪑 의자|📦 상자|🛏 침대|🚗 자동차|🍌 바나나|🍎 사과|🍇 포도|🍓 딸기|🍬 사탕|🍪 쿠키|🍄 버섯|🍀 네잎클로버|🌸 꽃|🌙 달|⚡ 번개|🚌 버스|🚲 자전거|👏 손뼉|🙌 만세|👋 손 흔들기|🦶 발 구르기|🙇 인사|😉 윙크|🌀 빙글|⬛ 까만 칸|⬜ 하얀 칸|→ 오른쪽|← 왼쪽|↑ 위쪽|↓ 아래쪽|↘ 오른쪽 아래|↗ 오른쪽 위|↙ 왼쪽 아래|↖ 왼쪽 위'.split('|').map((x) => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]));
const TAIL = [['은', '는'], ['이', '가'], ['을', '를'], ['과', '와'], ['으로', '로']];
const named = (t) => t.replace(/((?:[\p{Extended_Pictographic}\u2190-\u2199]\ufe0f?)+)( 묶음[이은을]|은|는|이|가|을|를|과|와|으로|로|의|에|에서|에만|에는|처럼|도|만|보다|까지|부터)(?![가-힣])/gu, (all, run, end) => {
  const l = [...run].filter((c) => c !== '\ufe0f').map((c) => CALL.get(c)); if (l.some((w) => !w)) return all; const w = l.join(', '), two = TAIL.find((p) => p.includes(end)); return two ? jo(w, ...two) : w + end;
}).replace(/○ ?[×✕]/g, '오엑스 ').replace(/○+(?=에 들어)/g, '빈칸').replace(/○+/g, (m) => '땡'.repeat(Math.min(4, m.length)));      // 가린 글자 ○○는 ‘땡땡’

// 화면 글 → 읽어 주는 말: 기호는 말로 바꾸고 그림 글자는 뺀다.
const UNIT = { mm: '밀리미터', cm: '센티미터', km: '킬로미터', m: '미터', mL: '밀리리터', L: '리터', kg: '킬로그램', g: '그램', t: '톤' }, sq = { '²': '제곱', '³': '세제곱' };
// 말 속에 낀 기호는 이름으로 읽는다: =로 → 등호로, 빗금 두 개(//)는 → 빗금 두 개는, ( ) 안 → 괄호 안, A > B > C → 큰 것부터 A, B, C, 4m/s → 초속 4미터
const NAME = { '+': '더하기', '-': '빼기', '−': '빼기', '×': '곱하기', '÷': '나누기', '*': '별표', '/': '빗금', '//': '빗금 두 개', '%': '퍼센트', '=': '등호', '==': '등호 두 개', '!=': '느낌표 등호', '>': '크다 표시', '<': '작다 표시', '>=': '크다 등호', '<=': '작다 등호', '.': '마침표', ',': '쉼표', '?': '물음표', '!': '느낌표', ':': '쌍점' };
const PER = { h: '시속', s: '초속', 시: '시속', 시간: '시속', 초: '초속', 분: '분속' }, END = '(?=(?:[은는이가을를의로와과야만면도에]|보다|처럼|까지)(?![가-힣]))', re = (s) => new RegExp(s, 'g');
const PIC = /(\[\[|\*)((?:[\p{Extended_Pictographic}\u2190-\u2199]\ufe0f?\s*)+)(?:\]\]|\*)/gu, called = (s) => { const l = [...s].filter((c) => c !== '\ufe0f' && c.trim()).map((c) => CALL.get(c)); return l.every(Boolean) ? l.join(', ') : ''; };      // 그림만 있는 보기도 이름으로: 🌙⚡ → 달, 번개
const signs = (t) => t.replace(/(^|\n)[\p{Extended_Pictographic}\ufe0f\s☐□]+(?=\n)/gu, '$1').replace(/‘([?!,.:])’/g, (_, c) => NAME[c])      // 그림만 늘어놓은 줄은 눈으로 본다
  .replace(PIC, (all, o, s) => called(s) || (o === '[[' ? '이 그림이에요' : all)).replace(/(?:\[\[|\*)([^\w\s가-힣*]{1,2}|\*)(?:, ([^\w\s가-힣*]))?(?:\]\]|\*)/g, (all, x, y) => (NAME[x] && (!y || NAME[y]) ? NAME[x] + (y ? `, ${NAME[y]}` : '') : all)).replace(/\*([^*\s](?:[^*\n]*[^*\s])?)\*/g, '$1')
  .replace(/둘 중 하나야([!:])\s*([^\n]+?)(?:\n| +\/ +)([^\n]+)$/, '둘 중 하나야$1 $2 아니면 $3').replace(/(^|[^=\s]\s+)\?(?=(?:에|에서|는|를|로|가|의|와)(?![가-힣])| [-+×÷=<>]| 표시| 자리)/g, '$1물음표').replace(/~번(?= )/g, '몇 번').replace(/([A-Za-z] )~로(?![가-힣])/g, '$1땡땡으로').replace(/([A-Za-z] )~(?=[가-힣])/g, '$1땡땡').replace(/그림은 (?:\p{Extended_Pictographic}\ufe0f?)+!/gu, '그림을 봐요!').replace(/(\d)…(\d)/g, '$1 나머지 $2')
  .replace(/([가-힣])\([^\w\s가-힣☐□○●?,.()]{1,2}\)/gu, '$1').replace(/(?:괄호 ?)?\(\s*\)/g, '괄호').replace(re(`(곱하기|더하기|빼기|나누기) ?[×+−÷-]${END}`), '$1').replace(re(`([×÷])${END}`), (_, c) => ` ${NAME[c]}`)
  .replace(/(^|[\s‘“/])-([가-힣]+)-(?=[\s,’”])/g, '$1$2').replace(/([‘“/])-(?=[가-힣])/g, '$1').replace(/([가-힣])-(?=[’”])/g, '$1, ').replace(re(`(^|[\\s(])([-+−])(?=, ?[-+−×÷]|[!?.,](?:\\s|$)|${END.slice(3, -1)})`), (_, a, c) => a + (/수직선|부호|음수|양수|반대되는/.test(t) ? (c === '+' ? '플러스' : '마이너스') : NAME[c]))
  .replace(/(?:(\d+(?:\.\d+)?|몇) ?)?(km|cm|m)\/(시간|[hs시초분])(?![A-Za-z])/g, (_, n, u, p) => `${PER[p]} ${n ? (n === '몇' ? '몇 ' : n) : ''}${UNIT[u]}`).replace(/몇 (mm|cm|km|mL|kg|m|L|g|t)(?![A-Za-z])/g, (_, u) => `몇 ${UNIT[u]}`)
  .replace(/(?:\{[^}]*\}|[^\s<>]+)(?: ([<>]) (?:\{[^}]*\}|[^\s<>]+)){2,}/g, (all) => (/ > /.test(all) && / < /.test(all) ? all : `${/차례/.test(t) ? '' : / > /.test(all) ? '큰 것부터 ' : '작은 것부터 '}${all.split(/ [<>] /).join(', ')}`))
  .replace(re(`(^|\\s)== ?${END}`), '$1등호 두 개').replace(re(`(^|[\\s[])= ${END}`), '$1등호 하나').replace(/(^|[\s[])= (?=하나|바로)/g, '$1등호 ').replace(re(`(^|[\\s(“‘])=${END}`), '$1등호').replace(re(`//${END}`), '빗금 두 개').replace(/ ?([!<>=]=|\/\/) ?/g, (_, c) => ` ${NAME[c]} `)
  .replace(re(`(^|[\\s(])’(?=${END.slice(3, -1)}| [+=])`), '$1아포스트로피').replace(re(`(^|\\s): ?${END}`), '$1쌍점').replace(/(결코|만약|왜냐하면|비록|마치) ~ ?(?=[가-힣])(면|기|지)?/g, (_, a, b) => `${a} 뭐뭐${b || ' '}`).replace(/(^|[\s‘“(])~([을를에])(?= [가-힣])/g, (_, a, j) => `${a}무엇${j === '에' ? j : '을'}`)
  .replace(/#/g, '샵').replace(/_{2,}(은|는|이|가|을|를|과|와|으로|로)(?![가-힣])/g, (_, j) => ` ${jo('빈칸', ...TAIL.find((p) => p.includes(j)))}`).replace(/_{2,}(?=[가-힣])/g, ' 빈칸').replace(/_{2,}/g, ' 빈칸 ').replace(/_/g, ' 밑줄 ').replace(/ +\/ +/g, ', ').replace(/([A-Za-z가-힣])\/(?=[A-Za-z가-힣])/g, '$1, ').replace(/(^|[!?.])\s*[—–]\s*/g, '$1 ').replace(/\s*[—–]\s*/g, ', ');

// 이어진 등호는 두 번째부터 ‘곧’으로(지름은 5 × 2 = 10 → 지름은 5 곱하기 2, 곧 10), 낱말 속 빈칸은 띄어 읽는다(고☐이 → 고, 네모, 이 / 벼☐를 → 벼, 네모를)
const SIDE = '(?:[^가-힣=,.!?→⇒\\n]|[.,](?=\\d))+?', HOLE = /^(?:[을를이가은는의에로와과도만]|에서|에는|으로|까지|부터|처럼|보다|라고|하고)$/;
const links = (t) => t.replace(/ ~(?=[?!.])/g, '').replace(/\s*↔\s*/g, ', ').replace(re(`([은는] ${SIDE}) = (?![?☐□])`), '$1, 곧 ').replace(re(` = (${SIDE.replace('가-힣', '')}) = (?![?☐□])`), (all, m) => (/\d(?:이?면|일|은|는|이|가|을|를|에서|부터)(?![가-힣])/.test(m) ? all : ` = ${m}, 곧 `)).replace(/([A-Za-z가-힣☐□]) = (-?\d+(?:\.\d+)?)(이?면|일 때)/g, (_, a, n, w) => `${/[가-힣]/.test(a) ? jo(a, '이', '가') : `${a}가`} ${n}${w}`)
  .replace(/([가-힣])([☐□])([가-힣]*)([\s\S]?)/g, (_, a, b, w, z) => `${a}, ${b}${!w ? '' : HOLE.test(w) && z && !/[\n’]/.test(z) ? w : `, ${w}`}${z}`).replace(/(^|[\s‘“])([☐□])([가-힣]+)(?=\n|$|’)/g, (_, a, b, w) => (/^(?:은|는|의|에|이야|예요|이에요|일까)/.test(w) ? _ : `${a}${b}, ${w}`));

export function speakable(text) {
  return named(signs(links(String(text).replace(/([A-Za-z])’(?=[a-z])/g, "$1'")))).replace(/(\{[^}]*\}|\S+) ([<>]) (\{[^}]*\}|\S+)/g, (_, a, o, b) => `${eun(a)} ${b}보다 ${o === '>' ? '커요' : '작아요'}`).replace(/\{(?:(-?\d+) )?([^{}/\s]+)\/([^{}/\s]+)\}/g, (_, w, n, d) => `${w ? `${jo(w, '과', '와')} ` : ''}${d}분의 ${n}`).replace(/(\d) ?(mm|cm|km|mL|kg|m|L|g|t)([²³]?)(?![A-Za-z])/g, (_, n, u, p) => `${n}${p ? sq[p] : ''}${UNIT[u]}`).replace(/²/g, ' 제곱').replace(/³/g, ' 세제곱').replace(/([\d☐□a-z]) : (?=[\d☐□a-z])/g, '$1 대 ').replace(/°/g, '도').replace(/%/g, ' 퍼센트').replace(/(\d)\s*~\s*(\d)/g, '$1에서 $2').replace(/~/g, '').replace(/(^|[\s(])[-−](\d)/g, '$1마이너스 $2').replace(/\((마이너스 [\d.]+)\)/g, '$1').replace(/−/g, '-').replace(/≈/g, ' 약 ').replace(/= \? ?(mm|cm|km|mL|kg|m|L|g)(?![A-Za-z])/g, (_, u) => `= 몇 ${UNIT[u]}일까요?`).replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/ \* /g, ' 곱하기 ').replace(/\[\[|\]\]|\*/g, '').replace(/[①②③]번?/g, (c) => `${'①②③'.indexOf(c[0]) + 1}번`).replace(/‘([-+×÷=])’/g, (_, c) => ({ '+': '더하기 표시', '-': '빼기 표시', '×': '곱하기 표시', '÷': '나누기 표시', '=': '등호' }[c])).replace(/[\p{Extended_Pictographic}\u200d\ufe0f‘’“”●○]/gu, '')
    .replace(/(\d+|[☐□])\s*=\s*\?/g, (_, n) => `${jo(n === '☐' || n === '□' ? '네모' : n, '은', '는')} 얼마일까요?`)
    .replace(/(\d+|[☐□])\s*=\s*/g, (_, n) => `${jo(n === '☐' || n === '□' ? '네모' : n, '은', '는')} `)
    .replace(/([^\s=]+)\s+=\s+/g, (_, a) => `${jo(a, '은', '는')} `).replace(/^[\s\S]*$/, (x) => boxed(/올 (?:모양|그림)/.test(x) ? x.replace(/[☐□](?=에)/g, '빈칸') : x)).replace(/×/g, ' 곱하기 ').replace(/÷/g, ' 나누기 ').replace(/ \+ /g, ' 더하기 ').replace(/ [-－] /g, ' 빼기 ')
    .replace(/(\d)\s*cm/g, '$1센티미터').replace(/(\d)\s*m(?![a-z])/g, '$1미터').replace(/\s*→\s*/g, ', ').replace(/\s*\n\s*/g, '. ').replace(/([.?!])\.\s/g, '$1 ').replace(/\s{2,}/g, ' ').replace(/ (?=[!?.,](?:\s|$))/g, '').replace(/(?:,\s*)+(?=[.,!?])/g, '').replace(/^[\s—,.]+/, '').trim();
}
const lo = (n) => n + (/[036]$/.test(String(n)) ? '으로' : '로');   // 0 영으로, 3 삼으로, 6 육으로 / 1 일로, 7 칠로, 8 팔로
const card = (title, pic, lines) => { const t = lines.filter(Boolean); return { title, html: `${pic ? `<div class="td-visual">${pic}</div>` : ''}<div class="td-text">${t.map(md).join('<br>')}</div>`, speak: speakable(t.join('\n')) }; };

// ── 그림 ────────────────────────────────────────────────────────────────
const dot = (c, gone) => `<span class="td-dot${gone ? ' td-gone' : ''}" style="background:${gone ? '#9aa6c4' : c}"></span>`;
const group = (n, c = COLORS[0]) => `<span class="td-group">${dot(c).repeat(n)}</span>`;
const op = (s) => `<span class="td-op">${s}</span>`;
const ansBox = (x) => `<b class="td-ans">${x}</b>`;
const takeAway = (a, b) => `<span class="td-group">${dot(COLORS[0]).repeat(a - b)}${dot('', true).repeat(b)}</span>`;
const grid = (a, b) => `<span class="td-grid" style="--n:${a}">${dot(COLORS[0]).repeat(a * b)}</span>`;
// 막대 한 줄: [[길이, 글, 모양] …] — 글이 잘리지 않게 짧은 칸은 조금 넓혀 그린다
const segs = (parts) => { const sum = parts.reduce((t, [n]) => t + n, 0); return `<div class="td-bar">${parts.map(([n, l, c = '']) => `<i class="${c}" style="flex:${Math.max(n, c === 'none' ? n : sum * Math.min(0.42, 0.06 * String(l).length + 0.08))}">${esc(l)}</i>`).join('')}</div>`; };
// 전체와 부분 막대: 부분들 + 아래에 전체
const bar = (parts, whole) => `${segs(parts)}${whole != null ? `<div class="td-brace">모두 ${esc(whole)}</div>` : ''}`;
// 두 쪽 견주기 막대: [[이름, [[길이, 글, 모양] …]] …]
const cmp = (rows) => `<div class="td-cmp">${rows.map(([name, parts]) => `<span>${esc(name)}</span>${segs(parts)}`).join('')}</div>`;
const chain = (xs) => `<div class="td-chain">${xs.map((x, i) => (i % 2 ? `<i>${x}</i>` : `<b>${x}</b>`)).join('')}</div>`;
const line = (n, marks) => `<div class="td-line">${Array.from({ length: n }, (_, i) => `<i class="${marks.includes(i) ? 'me' : ''}"></i>`).join('')}</div>`;

// ── 수마다 다른 계산 요령(답은 말하지 않는다) ───────────────────────────
function tip(o, a, b) {
  const oa = a % 10, ob = b % 10, ta = a - oa, tb = b - ob;
  if (o === '+') {
    if (!a || !b) return '0을 더하면 수가 그대로야.';
    if (a < 10 && b < 10 && a + b > 10) { const big = Math.max(a, b), sm = Math.min(a, b), p = 10 - big; return `${big}에 *${jo(p, '을', '를')}* 먼저 더하면 10! ${sm}에서 ${jo(p, '을', '를')} 떼어 냈으니, 남은 *${jo(sm - p, '을', '를')}* 10에 더해 봐.`; }
    if (a === b) return `똑같은 수를 *두 번* 더하는 거야. 양손에 ${a}씩!`;
    if (ta && tb && (!oa || !ob)) return `일의 자리는 *${oa + ob}* 그대로! 십의 자리끼리 *${ta} + ${tb}*만 더해 봐.`;
    if (ta && tb) return oa + ob >= 10 ? `십의 자리끼리 *${ta} + ${tb}*, 일의 자리끼리 *${oa} + ${ob}*. 일의 자리가 10을 넘으니까 십의 자리가 하나 늘어나!` : `십의 자리끼리 *${ta} + ${tb}*, 일의 자리끼리 *${oa} + ${ob}*를 따로 더해 봐.`;
    if (Math.max(a, b) > 10) return `일의 자리끼리 *${oa} + ${ob}*${jo(ob, '을', '를').slice(-1)} 먼저 더해 봐.`;
    return `큰 수 *${Math.max(a, b)}*에서 시작해서 *${Math.min(a, b)}번* 더 세어 봐.`;
  }
  if (o === '-') {
    if (a === b) return '똑같은 수를 빼면 무엇이 남을까?';
    if (tb && !ob) return `일의 자리는 그대로야! 십의 자리만 *${ta} - ${tb}* 해 봐.`;
    if (!oa && !tb && a > 10) return `${jo(a, '을', '를')} *${a - 10}과 10*으로 갈라 봐. 10에서 ${jo(b, '을', '를')} 빼고, 남은 것을 ${a - 10}에 더하면 돼.`;
    if (a - b <= 3) return `두 수가 아주 가까워! ${b} 다음부터 *${a}까지* 몇 번 세는지 봐.`;
    if (b < 4 || a <= 10) return `${a}에서 *거꾸로 ${b}번* 세어 봐.`;
    if (a < 20 && b < 10 && b > oa) return `${a}에서 *${jo(oa, '을', '를')}* 먼저 빼면 10! 아직 *${b - oa}*만큼 더 빼야 해.`;
    if (tb && ob) return ob <= oa ? `십의 자리끼리 *${ta} - ${tb}*, 일의 자리끼리 *${oa} - ${ob}*${jo(ob, '을', '를').slice(-1)} 따로 빼 봐.` : `${a}에서 *${jo(tb, '을', '를')}* 먼저 빼면 ${a - tb}. 거기서 *${ob}*만큼 더 빼 봐.`;
    return ob > oa ? `${a}에서 *${oa}*만큼 먼저 빼면 ${ta}. 거기서 *${b - oa}*만큼 더 빼 봐.` : `일의 자리 *${oa} - ${ob}*${jo(ob, '을', '를').slice(-1)} 먼저 빼 봐.`;
  }
  if (o === '×') {
    if (b === 1) return `${jo(a, '이', '가')} *한 번*만 있는 거야.`;
    if (a === 9 && b > 2) return `9단 요령: *${b}0에서 ${jo(b, '을', '를')} 빼면* 돼!`;
    if (a === 5 && b > 2) return `5단은 시계의 긴바늘처럼 5씩 뛰어. *5, 10…* 하고 ${b}번까지 세어 봐.`;
    return b > 2 ? `${a} × ${b - 1} = ${a * (b - 1)}${jo(a * (b - 1), '이', '').slice(String(a * (b - 1)).length)}야. 거기에 *${jo(a, '을', '를')} 한 번 더* 더하면?` : `${jo(a, '을', '를')} *두 번* 더해 봐: ${a} + ${a}`;
  }
  return `*${b}단*을 외워 봐: ${b} × □ = ${a}`;
}
// 같은 요령을 끝까지 보여 주는 풀이: 줄마다 한 걸음
function steps(o, a, b) {
  const oa = a % 10, ob = b % 10, ta = a - oa, tb = b - ob, cut = (n, p, goal) => `${jo(n, '을', '를')} ${jo(p, '과', '와')} ${lo(n - p)} 갈라서 먼저 ${jo(goal, '을', '를')} 만들어요.`;
  if (o === '×') return b === 1 ? [`${jo(a, '이', '가')} 한 번만 있어요.`] : [`${jo(a, '을', '를')} ${b}번 더해요.`, `${Array(b).fill(a).join(' + ')} = ${a * b}`];
  if (o === '÷') return [`${b} × ${a / b} = ${jo(a, '이니까', '니까')} ${a} ÷ ${b} = ${a / b}`];
  if (o === '+') {
    const s = a + b, big = Math.max(a, b), sm = Math.min(a, b), up = 10 - (big % 10), T = big - (big % 10);
    if (s <= 10 || !sm) return [`*${a}*에 *${jo(b, '을', '를')}* 더 모으면 ${s}!`];
    if (ta && tb) return !oa && !ob ? [`10개씩 ${ta / 10}묶음과 ${tb / 10}묶음을 모으면 ${s / 10}묶음이에요.`, `${a} + ${b} = ${s}`] : !oa || !ob ? [`십의 자리끼리 더하고, 일의 자리 ${jo(oa + ob, '은', '는')} 그대로예요.`, `${ta} + ${tb} = ${ta + tb}, ${ta + tb} + ${oa + ob} = ${s}`] : [`십의 자리끼리: ${ta} + ${tb} = ${ta + tb}`, `일의 자리끼리: ${oa} + ${ob} = ${oa + ob}`, `${ta + tb} + ${oa + ob} = ${s}`];
    if (up === 10) return [`${jo(big, '과', '와')} 낱개 ${sm}개를 모아요.`, `${big} + ${sm} = ${s}`];
    if (oa + ob === 10) return ['일의 자리끼리 더하면 딱 10이 돼요.', `${big} + ${sm} = ${s}`];
    return oa + ob > 10 ? [cut(sm, up, T + 10), `${big} + ${up} = ${T + 10}, ${T + 10} + ${sm - up} = ${s}`] : ['일의 자리끼리 더해요.', `${big % 10} + ${sm} = ${oa + ob}, ${T} + ${oa + ob} = ${s}`];
  }
  const d = a - b; if (!b) return ['0을 빼면 수가 그대로예요.', `${a} - 0 = ${a}`]; if (!d) return ['똑같은 수를 빼면 하나도 남지 않아요.', `${a} - ${b} = 0`]; if (a <= 10) return [`*${a}*에서 *${jo(b, '을', '를')}* 덜어 내면 ${jo(d, '이', '가')} 남아요.`];
  if (tb) return !oa && !ob ? [`10개씩 ${ta / 10}묶음에서 ${tb / 10}묶음을 덜어 내요.`, `${a} - ${b} = ${d}`] : ob > oa ? [`${jo(b, '을', '를')} ${jo(tb, '과', '와')} ${lo(ob)} 갈라서 차례로 빼요.`, `${a} - ${tb} = ${a - tb}, ${a - tb} - ${ob} = ${d}`] : ta === tb ? [`십의 자리는 같아서 없어지고, 일의 자리${ob ? '끼리만 빼요' : '만 남아요'}.`, ob ? `${oa} - ${ob} = ${d}` : `${a} - ${b} = ${d}`] : oa === ob ? ['일의 자리는 같아서 없어지고, 십의 자리끼리만 빼요.', `${ta} - ${tb} = ${d}`] : !ob ? [`십의 자리끼리 빼고, 일의 자리 ${jo(oa, '은', '는')} 그대로예요.`, `${ta} - ${tb} = ${ta - tb}, ${ta - tb} + ${oa} = ${d}`] : [`십의 자리끼리: ${ta} - ${tb} = ${ta - tb}`, `일의 자리끼리: ${oa} - ${ob} = ${oa - ob}`, `${ta - tb} + ${oa - ob} = ${d}`];
  if (!oa) return [`${ta}에서 10 하나를 풀어서 ${jo(b, '을', '를')} 빼요.`, `10 - ${b} = ${10 - b}, ${ta - 10} + ${10 - b} = ${d}`];
  if (ob > oa) return [cut(b, oa, ta), `${a} - ${oa} = ${ta}, ${ta} - ${b - oa} = ${d}`];
  return oa === ob ? ['일의 자리는 같아서 없어져요.', `${a} - ${b} = ${d}`] : ['일의 자리끼리 빼요.', `${oa} - ${ob} = ${oa - ob}, ${ta} + ${oa - ob} = ${d}`];
}
const val = (e) => { const [a, o, b] = String(e).split(' '); return o === '+' ? +a + +b : o === '-' ? a - b : o === '×' ? a * b : a / b; };
// 걸음 끝에 원래 식과 답을 다시 보여 준다
function how(o, a, b) {
  const e = `${a} ${o} ${b}`, r = val(e), L = steps(o, a, b), k = L.length - 1, full = `${e} = ${r}`, end = `${e} = [[${r}]]`;
  L[k] = L[k].endsWith(full) ? L[k].slice(0, -full.length) + end : `${L[k]}${/[.!]$/.test(L[k]) ? '' : '.'} 그래서 ${end}!`; return L;
}
// 이야기 문제에 붙이는 한 줄: 셈의 걸음만
function inBrief(e) { const [a, o, b] = String(e).split(' '), c = o === '×' || !o ? [] : (steps(o, +a, +b).join('\n').match(/\d+ [-+×÷] \d+ = \d+/g) || []).filter((x) => !x.startsWith(`${e} =`)); return c.length ? `이렇게 계산해요: ${c.join(', ')}` : ''; }
// 식 한 줄. 답을 가리면 '?'
const eq = (e, r) => `${e} = ${r}`;
const parse = (e) => { const m = String(e).match(/^(\d+) ([-+×÷]) (\d+)$/); return m ? tip(m[2], +m[1], +m[3]) : ''; };
const D = 20;   // 점 그림은 20개까지, 그보다 크면 막대

// ── 이야기 문제 ─────────────────────────────────────────────────────────
// t 제목 / h 첫 힌트 / w 왜 그 식인지 / s 식의 차례 [[식, 답] …] / pic(m, 답을 보일지) 그림
const plusPic = ({ v, u }, x) => (v.a + v.b <= D ? group(v.a) + op('＋') + group(v.b, COLORS[1]) + op('＝') + ansBox(x) : bar([[v.a, v.a + u], [v.b, v.b + u, 'b']], x + (x === '?' ? '' : u)));
const partPic = (known) => ({ v, u }, x) => bar([[v.b, `${known} ${v.b}${u}`.trim(), 'b'], [Math.max(v.a - v.b, v.a * 0.18), x, 'q']], v.a + u);
const more = (up) => ({ v, u, lab }, x) => cmp([[lab[0], [[v.a, v.a + u]]], [lab[1], up ? [[v.a, x, 'q'], [v.b, `+${v.b}`, 'b']] : [[v.a - v.b || 0.6, x, 'q'], [v.b, `-${v.b}`, 'gap']]]]);
const step = (f) => (m, x) => { const s = f(m), o = (e) => e.replace(/^\d+ /, '').replace(' ', ''); return chain([s[0][0].split(' ')[0], o(s[0][0]), x === '?' ? '□' : s[0][1], o(s[1][0]), x]); };
const S = {
  sum: ({ v }) => [[`${v.a} + ${v.b}`, v.a + v.b]], sub: ({ v }) => [[`${v.a} - ${v.b}`, v.a - v.b]], mul: ({ v }) => [[`${v.a} × ${v.b}`, v.a * v.b]], div: ({ v }) => [[`${v.a} ÷ ${v.b}`, v.a / v.b]],
  three: ({ v }) => { const [x, y, z] = v.a + v.b === 10 ? [v.a, v.b, v.c] : v.b + v.c === 10 ? [v.b, v.c, v.a] : v.a + v.c === 10 ? [v.a, v.c, v.b] : [v.a, v.b, v.c]; return [[`${x} + ${y}`, x + y], [`${x + y} + ${z}`, x + y + z]]; },
};
const two = (o1, o2) => ({ v }) => { const f = (o, a, b) => (o === '+' ? a + b : o === '-' ? a - b : o === '×' ? a * b : a / b), r = f(o1, v.a, v.b); return [[`${v.a} ${o1} ${v.b}`, r], [`${r} ${o2} ${v.c}`, f(o2, r, v.c)]]; };
const groupsPic = ({ v }, x) => (v.a * v.b <= 45 ? group(v.a).repeat(v.b) : `<div class="td-chain"><b>${Array(v.b).fill(v.a).join(' + ')}</b></div>`) + (x === '?' ? '' : op('＝') + ansBox(x));
const timesPic = ({ v, u, lab }, x) => { const b = v.a % v.b === 0 && v.k === 'q' ? v.a / v.b : v.b; return cmp([[lab[0], [[1, v.a + u], [b - 1, '', 'none']]], [lab[1], Array.from({ length: b }, () => [1, v.a, 'b'])]]) + (x === '?' ? '' : `<div class="td-brace">모두 ${x}${u}</div>`); };
const onward = (u) => ['시', '층', '살', '도'].includes(u);

const STORY = {
  add: { t: '한데 모으기', s: S.sum, pic: plusPic, h: ({ v, u }) => (onward(u) ? `${v.a}${u}에서 시작해서 *${v.b}번 더* 앞으로 세어 보자.` : `*${jo(v.a + u, '과', '와')} ${jo(v.b + u, '을', '를')}* 한데 모아서 세어 보자.`), w: ({ v, u }) => (onward(u) ? `${v.a}에서 ${v.b}만큼 더 커지니까 더해요.` : '두 수를 한데 모으는 이야기니까 더해요.') },
  more: { t: '더 많은 쪽 구하기', s: S.sum, pic: more(true), h: ({ v, u, lab }) => `*${lab[0]}*의 막대에 *${v.b}${u}*만큼 더 이어 붙이면 *${lab[1]}*의 막대가 돼.`, w: ({ v, u, lab }) => `${lab[1]} 쪽이 ${v.b}${u} 더 많으니까 ${lab[0]}의 수에 더해요.` },
  back: { t: '처음으로 되돌리기', s: S.sum, pic: ({ v, u }, x) => bar([[v.a, `남은 ${v.a}${u}`], [v.b, `없어진 ${v.b}${u}`, 'b']], x), h: ({ v, u }) => `처음에는 지금보다 *많았을까, 적었을까?* 없어진 ${jo(v.b + u, '을', '를')} 다시 돌려놓는다고 생각해 봐.`, w: ({ v, u }) => `없어진 ${jo(v.b + u, '을', '를')} 다시 돌려놓으면 처음 수가 돼요. 그래서 더해요.` },
  fewer: { t: '누가 더 많을까', s: S.sum, pic: ({ v, u, lab }, x) => cmp([[lab[0], [[v.a, v.a + u], [v.b, `${v.b} 적어`, 'gap']]], [lab[1], [[v.a + v.b, x, 'q']]]]), h: ({ v, lab }) => `적은 쪽은 *${lab[0]}*! 그러면 *${lab[1]}*의 수는 ${v.a}보다 *클까, 작을까?*`, w: ({ v, u, lab }) => `${jo(lab[0], '이', '가')} ${v.b}${u} 적으니까, ${jo(lab[1], '은', '는')} 거꾸로 ${v.b}${u} 더 많아요. 그래서 더해요.` },
  three: { t: '세 수 더하기', s: S.three, h: (m) => { const [[e, r]] = S.three(m); return `한 번에 다 더하지 말고 *두 수를 먼저* 더해 봐.${r === 10 ? ` *${e}*${jo(e, '은', '는').slice(-1)} 딱 10이야!` : ''}`; }, w: () => '두 수를 먼저 더하고, 그 답에 남은 수를 더해요.' },
  updown: { t: '두 번 바뀌는 이야기', s: two('+', '-'), h: () => '수가 *두 번* 바뀌어. 먼저 늘어난 다음이 얼마인지 구하고, 거기에서 줄어든 만큼 빼 봐.', w: () => '늘어난 만큼 더하고, 그다음 줄어든 만큼 빼요.' },
  order: { t: '두 번 세지 않기', s: ({ v }) => [[`${v.a} + ${v.b}`, v.a + v.b], [`${v.a + v.b} - 1`, v.a + v.b - 1]], hp: () => line(4, [2]), pic: ({ v }) => line(v.a + v.b - 1, [v.a - 1]), h: () => '작은 수로 먼저 해 보자. 색칠한 동그라미는 앞에서 *3번째*, 뒤에서 *2번째*야. 동그라미는 모두 3 + 2일까? 세어 봐!', w: () => '앞에서 셀 때도, 뒤에서 셀 때도 자기를 세었어요. 두 번 센 하나를 빼요.' },
  me: { t: '가운데도 세기', s: ({ v }) => [[`${v.a} + ${v.b}`, v.a + v.b], [`${v.a + v.b} + 1`, v.a + v.b + 1]], hp: () => line(5, [2]), pic: ({ v }) => line(v.a + v.b + 1, [v.a]), h: () => '그림처럼 앞에 있는 수, 뒤에 있는 수, 그리고 *가운데 색칠한 하나*도 잊지 말고 세어야 해!', w: () => '앞과 뒤를 더하고, 가운데 하나를 더 더해요.' },
  pickadd: { t: '필요한 수 고르기', s: S.sum, h: ({ lab }) => `물어보는 것은 *${lab[0]}*${jo(lab[0], '이야', '야').slice(lab[0].length)}. 글에 나온 수 셋 가운데 *필요 없는 수*가 하나 숨어 있어!`, w: ({ lab }) => `${jo(lab[1], '은', '는')} 물어보지 않았으니까 쓰지 않아요.` },
  left: { t: '덜어 내기', s: S.sub, pic: ({ v, u }, x) => (v.a <= D ? takeAway(v.a, v.b) + op('＝') + ansBox(x) : partPic('')({ v, u }, x)), h: ({ v }) => `*${v.a}*에서 *${v.b}*만큼 덜어 내면 얼마가 남을까?`, w: ({ v }) => `${v.a}에서 ${v.b}만큼 줄어드니까 빼요.` },
  diff: { t: '나란히 견주기', s: S.sub, pic: ({ v, lab }, x) => cmp([[lab[0], [[v.a, v.a]]], [lab[1], [[v.b, v.b, 'b'], [Math.max(v.a - v.b, v.a * 0.15), x, 'q']]]]), h: () => '둘을 *나란히 놓고* 하나씩 짝 지어 봐. 짝이 없는 만큼이 차이야.', w: () => '큰 수에서 작은 수를 빼면 차이가 나와요.' },
  less: { t: '더 적은 쪽 구하기', s: S.sub, pic: more(false), h: ({ v, u, lab }) => `*${lab[0]}*의 막대에서 *${v.b}${u}*만큼 잘라 내면 *${lab[1]}*의 막대가 돼.`, w: ({ v, u, lab }) => `${lab[1]} 쪽이 ${v.b}${u} 적으니까 ${lab[0]}의 수에서 빼요.` },
  over: { t: '누가 더 적을까', s: S.sub, pic: more(false), h: ({ v, lab }) => `많은 쪽은 *${lab[0]}*! 그러면 *${lab[1]}*의 수는 ${v.a}보다 *클까, 작을까?*`, w: ({ v, u, lab }) => `${jo(lab[0], '이', '가')} ${v.b}${u} 더 많으니까, ${jo(lab[1], '은', '는')} 그만큼 적어요. 그래서 빼요.` },
  part: { t: '둘로 가르기', s: S.sub, pic: partPic('한쪽'), h: ({ v, u }) => `모두 *${v.a}${u}*야. 둘로 갈랐을 때 한쪽이 *${v.b}${u}*면 나머지 한쪽은 얼마일까?`, w: () => '전체에서 한쪽을 빼면 나머지 한쪽이 나와요.' },
  grow: { t: '얼마나 늘었을까', s: S.sub, pic: partPic('처음'), h: ({ v }) => `*${v.b}* 다음부터 *${v.a}*까지 하나씩 세어 봐. 몇 번 세었을까?`, w: ({ v }) => `${v.b}에서 ${jo(v.a, '이', '가')} 됐으니까, 늘어난 만큼은 ${v.a}에서 ${jo(v.b, '을', '를')} 뺀 수예요.` },
  need: { t: '얼마나 더 필요할까', s: S.sub, pic: partPic('지금'), h: ({ v }) => `*${jo(v.a, '이', '가')}* 되려면 지금 있는 *${v.b}*에 얼마를 보태야 할까? ${v.b} 다음부터 세어 봐.`, w: () => '필요한 수에서 지금 있는 수를 빼면, 더 필요한 만큼이 나와요.' },
  lost: { t: '얼마나 줄었을까', s: S.sub, pic: partPic('남은'), h: ({ v }) => `*${v.a}*에서 *${v.b}*만 남았어. 그림에서 *없어진 만큼*은 얼마일까?`, w: () => '처음 수에서 남은 수를 빼면, 없어진 만큼이 나와요.' },
  before: { t: '늘어나기 전으로', s: S.sub, pic: partPic('늘어난'), h: ({ v }) => `늘어나기 *전*을 묻고 있어. *${v.a}*에서 늘어난 *${v.b}*만큼을 되돌려 봐.`, w: () => '늘어난 만큼을 다시 빼면 처음 수가 나와요.' },
  picksub: { t: '필요한 수 고르기', s: S.sub, h: ({ lab }) => `물어보는 것은 *${lab[0]}*${jo(lab[0], '이야', '야').slice(lab[0].length)}. 글에 나온 수 셋 가운데 *필요 없는 수*가 하나 숨어 있어!`, w: ({ lab }) => `${jo(lab[1], '은', '는')} 물어보지 않았으니까 쓰지 않아요.` },
  between: { t: '사이의 수 세기', s: ({ v }) => [[`${v.a} - ${v.b}`, v.a - v.b], [`${v.a - v.b} - 1`, v.a - v.b - 1]], hp: () => line(5, [1, 4]), pic: ({ v }) => line(v.a, [v.b - 1, v.a - 1]), h: () => '작은 수로 먼저 해 보자. 색칠한 둘은 *2번째*와 *5번째*야. 그 사이에는 몇이 있을까? 5 - 2와 같을까? 세어 봐!', w: () => '뺀 수에는 뒤쪽 하나도 들어 있어요. 사이에 있는 것만 세려면 1을 더 빼요.' },
  twice: { t: '두 번 덜어 내기', s: two('-', '-'), h: ({ v }) => `*${v.a}*에서 *두 번* 덜어 내는 이야기야. 한 번씩 차례로 빼 보자.`, w: ({ v }) => `${jo(v.b, '을', '를')} 빼고, 남은 수에서 ${jo(v.c, '을', '를')} 또 빼요.` },
  downup: { t: '두 번 바뀌는 이야기', s: two('-', '+'), h: () => '수가 *두 번* 바뀌어. 먼저 줄어든 다음이 얼마인지 구하고, 거기에 새로 생긴 만큼 더해 봐.', w: () => '줄어든 만큼 빼고, 그다음 새로 생긴 만큼 더해요.' },
  groups: { t: '똑같은 묶음 세기', s: S.mul, pic: groupsPic, h: ({ v, u }) => `*${v.a}${u}씩* 든 묶음이 *${v.b}개* 있어. ${jo(v.a, '을', '를')} 몇 번 더하면 될까?`, w: ({ v }) => `${v.a}씩 ${v.b}묶음이니까 곱해요.` },
  rows: { t: '줄 맞춰 세기', s: S.mul, pic: ({ v }, x) => grid(v.a, v.b) + (x === '?' ? '' : op('＝') + ansBox(x)), h: ({ v, u }) => `한 줄에 *${v.a}${u}씩*, 모두 *${v.b}줄*이야. 한 줄씩 더해 가 보자.`, w: ({ v }) => `${v.a}씩 ${v.b}줄이니까 곱해요.` },
  rate: { t: '되풀이해서 더하기', s: S.mul, pic: groupsPic, h: ({ v, u }) => `*${v.a}${u}씩*을 *${v.b}번* 되풀이하는 이야기야.`, w: ({ v }) => `${jo(v.a, '을', '를')} ${v.b}번 더하니까 곱해요.` },
  times: { t: '몇 배 구하기', s: S.mul, pic: timesPic, h: ({ v, lab }) => `*${lab[0]}*의 막대를 *${v.b}번* 이어 붙이면 *${lab[1]}*의 막대가 돼.`, w: ({ v }) => `${v.a}의 ${v.b}배는 ${v.a} × ${v.b}예요.` },
  plusone: { t: '묶음과 낱개', s: two('×', '+'), h: ({ v, u }) => `먼저 *${v.a}씩 ${v.b}묶음*이 얼마인지 구하고, 따로 있는 *${v.c}${u}*도 잊지 마!`, w: () => '묶음에 든 것을 곱해서 구하고, 남은 것을 더해요.' },
  minusone: { t: '묶음에서 덜어 내기', s: two('×', '-'), h: ({ v, u }) => `먼저 *${v.a}씩 ${v.b}묶음*이 얼마인지 구하고, 거기에서 *${v.c}${u}*만큼 덜어 내 봐.`, w: () => '묶음에 든 것을 곱해서 구하고, 없어진 만큼 빼요.' },
  share: { t: '똑같이 나누기', s: S.div, pic: ({ v }, x) => Array(v.b).fill(x === '?' ? '<span class="td-group td-empty">?</span>' : group(x)).join(''), h: ({ v }) => `*${v.a}*${jo(v.a, '을', '를').slice(-1)} *${v.b}곳*에 하나씩 차례로 나누어 놓는다고 생각해 봐. 한 곳에 얼마씩 놓일까?`, w: ({ v }) => `${jo(v.a, '을', '를')} ${v.b}곳에 똑같이 나누니까 나눠요.` },
  pack: { t: '몇 묶음일까', s: S.div, pic: ({ v }, x) => (x === '?' ? group(v.b) + op('…') : group(v.b).repeat(x)), h: ({ v }) => `*${v.a}*에서 *${v.b}씩* 덜어 내면 몇 번 만에 다 없어질까?`, w: ({ v }) => `${v.a} 안에 ${jo(v.b, '이', '가')} 몇 번 들어가는지 찾는 거니까 나눠요.` },
  howtimes: { t: '몇 배일까', s: S.div, h: ({ v, u, lab }) => `*${lab[0]}*의 수 *${v.b}*${jo(v.b, '을', '를').slice(-1)} 몇 번 더하면 *${lab[1]}*의 수 *${v.a}*${jo(v.a, '이', '가').slice(-1)} 될까?`, w: ({ v }) => `${v.a} 안에 ${jo(v.b, '이', '가')} 몇 번 들어가는지 찾으면 몇 배인지 알 수 있어요.` },
  sharesub: { t: '나눈 다음 빼기', s: two('÷', '-'), h: () => '먼저 *한 명이 받은 몫*을 구해 봐. 그다음에 없어진 만큼 빼면 돼.', w: () => '똑같이 나눈 몫을 구하고, 거기에서 빼요.' },
  shareadd: { t: '나눈 다음 더하기', s: two('÷', '+'), h: () => '먼저 똑같이 나눈 *하나의 몫*을 구해 봐. 그다음에 더 생긴 만큼 더하면 돼.', w: () => '똑같이 나눈 몫을 구하고, 거기에 더해요.' },
  table: { t: '표에서 찾기', s: (m) => (m.op === '+' ? S.sum : S.sub)(m), h: ({ lab }) => `물어보는 것은 *${jo(lab[0], '과', '와')} ${lab[1]}*${jo(lab[1], '이야', '야').slice(lab[1].length)}. 표에서 그 두 줄만 찾아봐!`, w: ({ lab, v, u, op: o }) => `${lab[0]} ${v.a}${u}, ${lab[1]} ${v.b}${u}${o === '+' ? '를 모으니까 더해요.' : '의 차이니까 빼요.'}` },
  enough: { t: '하나씩 짝 짓기', s: ({ v }) => [[`${v.a} - ${v.b}`, v.a - v.b]], pic: ({ v, what }, x) => cmp([[what, [[v.have, v.have], ...(v.want > v.have ? [[v.want - v.have, x, 'q']] : [])]], [what === '빵' ? '접시' : '친구', [[v.want, v.want, 'b'], ...(v.have > v.want ? [[v.have - v.want, x, 'q']] : [])]]]), h: ({ what }) => `${what === '빵' ? '빵과 접시' : '사탕과 친구'}를 *하나씩 짝 지어* 봐. 짝을 못 찾는 쪽은 어느 쪽일까?`, w: ({ v, what }) => (v.have < v.want ? `${jo(what, '이', '가')} 더 적으니까 모자라요.` : `${jo(what, '이', '가')} 더 많으니까 남아요.`) },
  duel: { t: '각자 구해서 견주기', pic: ({ v }) => cmp([[v.F, Array(v.b).fill([1, v.a])], [v.G, Array(v.d).fill([1, v.c, 'b'])]]), s: ({ v }) => [[`${v.a} × ${v.b}`, v.a * v.b], [`${v.c} × ${v.d}`, v.c * v.d]], h: () => '봉지 수나 한 봉지의 수만 보면 안 돼! *각자 모두 몇 개인지* 먼저 구해서 견주어 봐.', w: ({ v }) => `${v.F}는 ${v.a * v.b}개, ${v.G}는 ${v.c * v.d}개예요.` },
};

// 식 고르기·이야기 고르기·견주기처럼 답이 글인 문제
const OPWORD = { '+': '모으거나 *늘어나는* 이야기', '-': '덜어 내거나 *차이*를 보는 이야기', '×': '같은 수가 *‘~씩’* 되풀이되는 이야기', '÷': '*똑같이 나누는* 이야기' };
function storyCard(q, step2, reveal, pair) {
  const m = q.meta, k = STORY[m.k], x = reveal ? m.ans : '?', head = reveal ? '💡 ' : '💡 힌트: ';
  if (k) {
    const s = k.s(m), last = s.length - 1, shown = m.k === 'duel' && !reveal ? s.map(([e]) => eq(e, '?')) : s.map(([e, r], i) => eq(e, i < last || reveal ? (reveal && i === last ? `[[${r}]]` : r) : '?'));
    const num = m.k === 'enough' ? s[0][1] : m.ans, show = reveal ? num : '?', pic = reveal || step2 || !k.hp ? (k.pic || (s.length > 1 ? step(k.s) : null)) : k.hp;
    if (reveal) return card(head + k.t, pic && pic(m, show), [k.w(m), m.k === 'duel' ? s.map(([e, r]) => eq(e, r)).join('\n') : shown.join('  →  '), s.length === 1 && inBrief(s[0][0]), `정답은 [[${m.ans}${typeof m.ans === 'number' ? m.u : ''}]]!`]);
    return card(head + k.t, pic && m.k !== 'order' && m.k !== 'between' || (pic && !step2) ? pic(m, '?') : '', !step2 ? [k.h(m)] : m.k === 'duel' ? ['두 사람의 귤을 따로따로 곱셈으로 구해 봐.', `${m.v.F}: ${shown[0]}`, `${m.v.G}: ${shown[1]}`] : [k.w(m), shown.join('  →  '), parse(s[last][0])]);
  }
  const v = m.v;
  if (m.k === 'which') return reveal ? card(head + '알맞은 식', '', [`${plain(OPWORD[m.op])}니까 [[${m.ans}]]${josaEnd(m.ans)}!`]) : card(head + '알맞은 식', '', [m.tip, step2 && pair]);
  if (m.k === 'tale') return reveal ? card(head + '식과 이야기', '', [`‘${m.op}’는 ${plain(OPWORD[m.op])}예요.`, `그래서 정답은 [[${m.ans}]]!`]) : card(head + '식과 이야기', '', [`‘${m.op}’는 ${OPWORD[m.op]}야. 보기마다 수가 어떻게 되는지 상상해 봐.`, step2 && pair]);
  if (m.k === 'rank') {
    const fast = q.shape === 'rank3', big = m.sign > 0 ? '큰' : '작은';
    return reveal ? card(head + '수 견주기', '', [fast ? '빨리 들어온 사람은 걸린 시간이 가장 짧아요.' : `가장 ${m.sign > 0 ? '많은' : '적은'} 것은 가장 ${big} 수예요.`, `${v.a}, ${v.b}, ${v.c} 가운데 가장 ${big} 수는 ${m.best}. 정답은 [[${m.ans}]]!`])
      : card(head + '수 견주기', '', [fast ? '빨리 들어오면 걸린 시간이 *짧아*. 그러면 큰 수를 찾을까, 작은 수를 찾을까?' : `‘가장 ${m.sign > 0 ? '많이' : '적게'}’는 *가장 ${big} 수*를 찾으라는 말이야. 세 수를 차례로 견주어 봐.`, step2 && `가장 ${big} 수는 *${m.best}*! 누구의 수인지 글에서 찾아봐.`]);
  }
  return reveal ? card(head + '무엇이 필요할까', '', [m.why, `정답은 [[${m.ans}]]!`]) : card(head + '무엇이 필요할까', '', [m.tip, step2 && pair]);
}
const plain = (s) => s.replace(/\*/g, '');
const josaEnd = (s) => jo(s, '이에요', '예요').slice(String(s).length);

// ── 계산 문제(여러 가지 묻는 방식) ──────────────────────────────────────
// [제목, 첫 힌트, 두 번째 힌트, 풀이, 그림]
function calcCard(q, step2, reveal, pair) {
  const { k, op: o, v, ans } = q.meta, { a, b } = v, s = o === '+' ? a + b : o === '-' ? a - b : o === '×' ? a * b : a / b, J = (n, w, wo) => jo(n, w, wo), A = `[[${ans}]]`;
  const base = `${a} ${o} ${b}`, isare = (n) => J(n, '이에요', '예요');
  const T = {
    count: () => ['그림 세기', `윗줄 *${a}개*를 세고, 멈추지 말고 이어서 아랫줄을 세어 봐.`, `${base} = ?`, `윗줄 ${a}개와 아랫줄 ${b}개를 더해요.\n${base} = ${A}`],
    blankB: () => ({
      '+': ['빈칸 채우기', `*${a}*에서 시작해서 *${s}*까지 몇을 더 세면 될까?`, `${s} - ${a} = ?`, `${a}에 ${J(ans, '을', '를')} 더하면 ${s}. 그래서 ☐는 ${A}!`, bar([[a, a], [Math.max(b, s * 0.18), reveal ? ans : '?', 'q']], s)],
      '-': ['빈칸 채우기', `*${a}*에서 얼마를 덜어 내면 *${J(s, '이', '가')}* 남을까?`, `${a} - ${s} = ?`, `${a}에서 ${J(ans, '을', '를')} 빼면 ${s}. 그래서 ☐는 ${A}!`, bar([[s, `남은 ${s}`], [Math.max(b, a * 0.18), reveal ? ans : '?', 'q']], a)],
      '×': ['빈칸 채우기', `*${a}단*을 외워 봐. ${a} 곱하기 얼마가 *${s}*일까?`, `${a}씩 뛰어 세어 봐: ${a}, ${a * 2}, ${a * 3}… 몇 번째에 *${J(s, '이', '가')}* 나올까?`, `${a}단에서 ${J(s, '을', '를')} 찾아요.\n${a} × ${A} = ${s}`],
      '÷': ['빈칸 채우기', `${J(a, '을', '를')} 똑같이 나눴더니 *${s}씩*이 됐어. 몇 묶음으로 나눈 걸까?`, `${s} × □ = ${a}`, `${s} × ${ans} = ${J(a, '이니까', '니까')}, ${a} ÷ ${A} = ${s}`],
    }[o]),
    blankA: () => ({
      '+': ['빈칸 채우기', `더하기는 순서를 바꿔도 답이 같아: *${b} + ☐ = ${s}*`, `${s} - ${b} = ?`, `${ans} + ${b} = ${s}. 그래서 ☐는 ${A}!`, bar([[Math.max(a, s * 0.18), reveal ? ans : '?', 'q'], [b, b, 'b']], s)],
      '-': ['빈칸 채우기', `어떤 수에서 *${b}*만큼 덜어 냈더니 *${J(s, '이', '가')}* 남았어. 덜어 낸 것을 *다시 돌려놓으면*?`, `${s} + ${b} = ?`, `${s} + ${b} = ${A}. 다시 돌려놓으면 처음 수가 돼요.`, bar([[s, `남은 ${s}`], [b, `덜어 낸 ${b}`, 'b']], reveal ? ans : '?')],
      '×': ['빈칸 채우기', `곱하기는 순서를 바꿔도 답이 같아: *${b} × ☐ = ${s}*`, `*${b}단*에서 ${J(s, '을', '를')} 찾아봐: ${b}, ${b * 2}, ${b * 3}…`, `${b} × ${ans} = ${s}. 순서를 바꿔도 답이 같아요.\n${A} × ${b} = ${s}`],
      '÷': ['빈칸 채우기', `어떤 수를 *${b}묶음*으로 나눴더니 *${s}씩*이야. 다시 모두 모으면 얼마일까?`, `${s} × ${b} = ?`, `${s}씩 ${b}묶음을 다시 모으면 ${s} × ${b} = ${A}`],
    }[o]),
    seq: () => { const t = v.t, i = v.hole, w = v.down ? '작아져' : '커져'; return ['뛰어 세기', `옆의 수와 얼마나 차이 나는지 봐: *${t[0]} → ${t[1]}*. 다음도 똑같이 뛰어!`, `*${v.d}씩* ${w}. ${t[i - 1]}에서 ${v.d}만큼 더 ${v.down ? '내려가면' : '올라가면'}?`, `${v.d}씩 ${w.replace('져', '지는')} 규칙이에요. ${t[i - 1]} 다음은 ${A}!`]; },
    big: () => ['어느 식이 더 클까', `하나씩 계산해서 답을 견주어 봐. ${{ '+': '두 수가 모두 큰 식은 답도 커!', '-': '큰 수에서 *조금만* 빼면 많이 남아!', '×': '두 수를 바꿔 가며 구구단을 외워 봐!', '÷': '몇 묶음이 나오는지 구구단으로 찾아봐!' }[o]}`, pair, `${v.set.map(([e, r]) => `${e} = ${r}`).join('\n')}\n가장 ${v.up ? '큰' : '작은'} 것은 ${A}!`],
    same: () => ['같은 답 찾기', `보기를 하나씩 계산해서 답이 *${s}*${J(s, '이', '가').slice(-1)} 되는 것을 찾아봐.`, pair, `${(q.choices || [ans]).map((e) => `${e} = ${val(e)}`).join('\n')}\n답이 ${s}인 식은 ${A}!`],
    bal: () => ['양쪽을 똑같이', '‘=’는 *왼쪽과 오른쪽이 똑같다*는 뜻이야. 먼저 왼쪽을 계산해 봐.', `왼쪽은 *${a + b}*! 오른쪽 ${v.c} + ☐도 ${J(a + b, '이', '가')} 되어야 해.`, `왼쪽은 ${a} + ${b} = ${a + b}. 오른쪽도 ${v.c} + ${A} = ${a + b}`],
    word: () => (v.n <= 10 ? ['수를 나타내는 말', '하나, 둘, 셋… 손가락을 하나씩 펴면서 차례로 세어 봐.', pair, `‘${v.w}’${J(v.w, '은', '는').slice(-1)} ${A}!`] : ['수를 나타내는 말', v.t === 1 ? `‘열’은 10이야. 거기에 ${v.o ? `*‘${v.ow}’*만큼 더 세어 봐.` : '무엇을 더 더해야 할까?'}` : `열, 스물, 서른, 마흔, 쉰, 예순, 일흔, 여든, 아흔… *‘${v.tw}’*${J(v.tw, '은', '는').slice(-1)} 10이 몇 개일까?`, v.t === 1 ? pair : `*‘${v.tw}’*${J(v.tw, '은', '는').slice(-1)} 10이 ${v.t}개야.${v.o ? ` 뒤에 *‘${v.ow}’*도 붙여야 해.` : ''}`, v.o ? `‘${v.tw}’${J(v.tw, '은', '는').slice(-1)} ${v.t * 10}, ‘${v.ow}’${J(v.ow, '은', '는').slice(-1)} ${v.o}. 그래서 ${A}!` : `‘${v.w}’${J(v.w, '은', '는').slice(-1)} ${A}!`]),
    mid: () => ['수의 차례', `*${v.n}*부터 소리 내어 차례로 세어 봐.`, `${v.n > 1 ? `${v.n - 1}, ` : ''}${v.n}, ☐, ${v.n + 2}`, `차례로 세면 ${v.n}, ${A}, ${v.n + 2}!`],
    ten: () => ['10 만들기', `손가락 10개 가운데 *${v.a}개*를 접어 봐. 펴진 손가락은 몇 개일까?`, `10 - ${v.a} = ?`, `${v.a}에 ${J(ans, '을', '를')} 더하면 딱 10이에요.\n${v.a} + ${A} = 10`, group(v.a) + `<span class="td-group">${'<span class="td-dot td-hole"></span>'.repeat(10 - v.a)}</span>`],
    tens: () => ['묶음과 낱개', `10개씩 묶음이 *${v.t}개*면 얼마일까? 10, 20, 30… 하고 ${v.t}번 세어 봐.`, `10개씩 ${v.t}묶음은 *${v.t * 10}*. 여기에 낱개 ${v.o}개를 더하면?`, `10개씩 ${v.t}묶음은 ${v.t * 10}, 여기에 낱개 ${v.o}개를 더해요.\n${v.t * 10} + ${v.o} = ${A}`],
    pm: () => { const t = Math.floor(v.n / 10), u = v.n % 10; return v.k === 10 ? ['10 큰 수, 10 작은 수', `10만큼 ${v.up ? '커지면' : '작아지면'} *십의 자리*만 하나 ${v.up ? '늘어나' : '줄어'}. 일의 자리는 그대로야.`, `십의 자리 *${t}*${J(t, '이', '가').slice(-1)} 하나 ${v.up ? '늘고' : '줄고'}, 일의 자리 *${u}*${J(u, '은', '는').slice(-1)} 그대로!`, `십의 자리만 하나 ${v.up ? '늘어나요' : '줄어들어요'}.\n${v.n} ${v.up ? '+' : '-'} 10 = ${A}`] : ['1 큰 수, 1 작은 수', `${v.n}의 바로 *${v.up ? '다음' : '앞'}* 수를 찾으면 돼. 차례로 세어 봐.`, v.up ? `${v.n - 1}, ${v.n}, ☐` : `☐, ${v.n}, ${v.n + 1}`, `${v.n}의 바로 ${v.up ? '다음' : '앞'} 수예요.\n${v.n} ${v.up ? '+' : '-'} 1 = ${A}`]; },
    most: () => ['두 자리 수 견주기', '앞 숫자(*십의 자리*)부터 견주어 봐. 앞 숫자가 같으면 그때 뒤 숫자를 봐.', pair, `${[...v.set].sort((x, y) => (v.up ? y - x : x - y)).join(', ')} 순서예요. 가장 ${v.up ? '큰' : '작은'} 수는 ${A}!`],
    step: () => {
      if (q.skillIdx === 2) return ['10 만들어 더하기', `${b}에서 *${v.p}*만큼은 벌써 더했어(10을 만들 때 썼지!). 아직 더하지 않은 만큼은 얼마일까?`, `${b} - ${v.p} = ?`, `${J(b, '을', '를')} ${J(v.p, '과', '와')} ${lo(ans)} 갈라요. 10 + ${A} = ${a + b}`];
      if (q.skillIdx === 4) return ['10에서 빼기', `${b}만큼 빼야 하는데 *${v.p}*만큼은 벌써 뺐어. 아직 빼지 않은 만큼은 얼마일까?`, `${b} - ${v.p} = ?`, `${J(b, '을', '를')} ${J(v.p, '과', '와')} ${lo(ans)} 갈라요. 10 - ${A} = ${a - b}`];
      if (q.skillIdx === 5) return ['자리끼리 더하기', '십의 자리는 벌써 더했어. ☐는 *일의 자리끼리* 더한 수야.', tip('+', v.oa, v.ob), `${v.oa} + ${v.ob} = ${A}. 그래서 ${a} + ${b} = ${a + b}`];
      return ['나누어 빼기', `몇십은 벌써 뺐어. *${v.p}*에서 *${v.ob}*만큼만 더 빼면 돼.`, tip('-', v.p, v.ob), `${v.p} - ${v.ob} = ${A}`];
    },
    twin: () => ['똑같은 수 두 번', `*${2 * v.n}개*를 두 손에 *똑같이* 나누어 쥐면 한 손에 몇 개일까?`, `1 + 1 = 2, 2 + 2 = 4, 3 + 3 = 6… 차례로 해 봐.`, `${v.n} + ${v.n} = ${2 * v.n}. 그래서 ☐는 ${A}!`],
    fam: () => ['덧셈과 뺄셈은 짝꿍', `${J(b, '과', '와')} ${J(v.d, '을', '를')} 모으면 ${a}야. 그럼 ${a}에서 *${b}*${J(b, '을', '를').slice(-1)} 덜어 내면 무엇이 남을까?`, pair, `${b} + ${v.d} = ${J(a, '이니까', '니까')}, ${a} - ${b} = ${A}`, bar([[b, b, 'b'], [Math.max(v.d, a * 0.18), reveal ? ans : '?', 'q']], a)],
    fix: () => ['바르게 고치기', `${v.F}의 답은 잊어버리고 *처음부터 다시* 계산해 보자: *${base}*`, tip(o, a, b), `${v.F}가 쓴 ${J(v.w, '은', '는')} 틀렸어요.\n${how(o, a, b).join('\n')}`],
    odd: () => ['둘씩 짝 짓기', `그 수만큼 동그라미를 그리고 *둘씩* 묶어 봐. ${v.want ? '하나가 외톨이로 남는' : '모두 짝이 있는'} 수는?`, `뒤 숫자를 봐! *0, 2, 4, 6, 8*로 끝나면 남는 것이 없고, 1, 3, 5, 7, 9로 끝나면 하나가 남아.`, `${J(ans, '은', '는')} 둘씩 묶으면 ${v.want ? '하나가 남아요(홀수).' : '딱 맞아요(짝수).'} 정답은 ${A}!`],
    cards: () => ['두 자리 수 만들기', `앞에 오는 *십의 자리*가 수의 크기를 정해. ${v.up ? '큰' : '작은'} 수를 만들려면 앞에 어떤 카드를 놓을까?`, `앞자리에 *${v.up ? v.hi : v.lo}*, 뒷자리에 나머지 카드!`, `앞에 ${v.up ? `더 큰 ${J(v.hi, '을', '를')}` : `더 작은 ${J(v.lo, '을', '를')}`} 놓으면 ${A}!`],
    repeat: () => ['더하기를 곱하기로', `*${a}*${J(a, '이', '가').slice(-1)} 모두 *몇 번* 나오는지 세어 봐.`, `${J(a, '을', '를')} *${v.n}번* 더했어. ‘~번 더하기’를 짧게 쓰면 곱하기야!`, `${J(a, '을', '를')} ${v.n}번 더한 것은 ${A}${isare(ans).slice(ans.length)}.`],
    next: () => ['한 번 더 더하면', `${a} × ${b - 1}은 ${J(a, '을', '를')} ${b - 1}번, ${a} × ${b}는 ${J(a, '을', '를')} ${b}번 더한 거야. *한 번 더* 더한 수는 얼마일까?`, `${a} × ${b - 1} = ${a * (b - 1)}, ${a} × ${b} = ${a * b}. 얼마나 커졌을까?`, `${a}단은 하나 갈 때마다 ${a}씩 커져요. 정답은 ${A}!`],
    swap: () => ['순서를 바꾼 곱셈', '3명씩 2줄로 서도, 2명씩 3줄로 서도 사람 수는 같아. 곱하는 두 수의 *자리를 바꾼* 식을 찾아봐.', pair, `${base} = ${a * b}, ${b} × ${a} = ${a * b}. 정답은 ${A}!`],
    inv: () => ['곱셈으로 나누기', `*${b}개씩 ${v.q}묶음*이면 ${a}개야. 거꾸로 ${a}개를 ${b}개씩 묶으면 몇 묶음일까?`, `${b} × □ = ${a}에서 □가 바로 답이야.`, `${b} × ${v.q} = ${J(a, '이니까', '니까')}, ${a} ÷ ${b} = ${A}`],
  };
  const [t, h, h2, x, pic] = T[k]();
  return reveal ? card('💡 ' + t, pic, [x]) : card('💡 힌트: ' + t, pic, [h, step2 && h2]);
}

// 기본 계산 "3 + 2 = ?"
function arithCard({ op: o, a, b, answer }, step2, reveal) {
  const x = reveal ? answer : '?', J = (n, w, wo) => jo(n, w, wo), A = `[[${answer}]]`;
  if (o === '+') return card(reveal ? '💡 더하기는 "모으기"' : '💡 힌트: 모으기', plusPic({ v: { a, b }, u: '' }, x), reveal ? (a + b > 10 && a && b ? how(o, a, b) : [`*${a}*에 *${J(b, '을', '를')}* 더 모으면 ${A}!`, `${a} + ${b} = ${answer}`]) : [step2 || a + b > D ? tip(o, a, b) : `*${a}*개와 *${b}*개를 함께 세어 보자!`]);
  if (o === '-') return card(reveal ? '💡 빼기는 "덜어 내기"' : '💡 힌트: 덜어 내기', a <= D ? takeAway(a, b) + op('＝') + ansBox(x) : partPic('')({ v: { a, b }, u: '' }, x), reveal ? (a > 10 ? how(o, a, b) : [`*${a}*에서 *${J(b, '을', '를')}* 덜어 내면 ${A}${J(answer, '이', '가').slice(-1)} 남아요.`, `${a} - ${b} = ${answer}`]) : [step2 || a > D ? tip(o, a, b) : `*${a}*개에서 *${b}*개를 빼고 *남은 것*을 세어 봐!`]);
  if (o === '×') return card(reveal ? '💡 곱하기는 "같은 수 여러 번 더하기"' : '💡 힌트: 여러 번 더하기', groupsPic({ v: { a, b } }, x), reveal ? [`*${a} × ${b}*${J(b, '은', '는').slice(-1)} *${J(a, '을', '를')} ${b}번* 더한 거예요.`, `${b > 1 ? `${Array(b).fill(a).join(' + ')} = ` : ''}${A}`] : [step2 ? tip(o, a, b) : `*${J(a, '을', '를')} ${b}번* 더해 보자!`]);
  return card(reveal ? '💡 나누기는 "똑같이 나눠 담기"' : '💡 힌트: 똑같이 나누기', reveal ? (a <= 45 ? group(answer).repeat(b) : '') : Array(b).fill('<span class="td-group td-empty">?</span>').join(''), reveal ? [`*${a}*개를 *${b}묶음*으로 똑같이 나누면 한 묶음에 ${A}개씩!`, `${b} × ${answer} = ${J(a, '이니까', '니까')} ${a} ÷ ${b} = ${answer}`] : [step2 ? tip(o, a, b) : `*${a}*개를 *${b}묶음*으로 똑같이 나눠 담으면 한 묶음에 몇 개일까?`]);
}

// ── 다른 과목: 문제마다 달린 힌트(h)와 이유(x) ─────────────────────────
function bankCard(q, step2, reveal, pair) {
  if (reveal) return card('💡 정답을 같이 봐요', q.pic ? `<div class="td-shape">${esc(q.pic)}</div>` : pics(q.xv || q.v), [`정답은 [[${q.answer}]]!`, q.x || q.h]);
  return card(`💡 ${q.t || q.kl || '힌트'}`, pics(q.hv || q.v), [q.h || '문제를 소리 내어 읽고, 보기를 하나씩 넣어서 다시 읽어 봐.', step2 && (q.h2 || pair)]);   // h2: 그 문제만의 두 번째 힌트
}

// 보기를 둘로 줄여 준다(정답 + 방금 고르지 않은 틀린 보기 하나). 자리는 문제마다 달라진다.
function halves(q, wrong) {
  const other = (q.choices || []).filter((c) => String(c) !== String(q.answer) && String(c) !== String(wrong)); if (!other.length) return '';
  const two = [q.answer, other[String(q.text).length % other.length]]; if (String(q.text).length % 2) two.reverse();
  return two.join('').length > 8 ? `둘 중 하나야!\n*${two[0]}*\n*${two[1]}*` : `둘 중 하나야: *${two[0]}*  /  *${two[1]}*`;
}
function make(q, step2, reveal, wrong) {
  if (!q || q.kind === 'trace') return null;
  const pair = reveal ? '' : halves(q, wrong), kind = q.meta && q.meta.kind;
  if (kind === 'arith') return arithCard(q.meta, step2, reveal);
  if (kind === 'calc') return calcCard(q, step2, reveal, pair);
  if (kind === 'story') return storyCard(q, step2, reveal, pair);
  return bankCard(q, step2, reveal, pair);
}
export const hintQuestion = (q, step = 1, wrong = null) => make(q, step >= 2, false, wrong);
export const explainQuestion = (q) => make(q, true, true);
