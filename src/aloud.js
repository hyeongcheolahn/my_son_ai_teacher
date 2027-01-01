// 글 → 목소리가 읽을 말. 사람 같은 목소리(voicebox.js)와 미리 만들어 둔 소리(voice/)가 함께 쓴다. 화면 글자를 말로 바꾸는 speakable(teach.js)을 거친 글을 받는다
//   숫자는 뒤에 오는 말에 맞게(7개 → 일곱 개, 12살 → 열두 살, 7분 → 칠 분, 347 → 삼백사십칠), 한자는 소리로(山 → 산), ㄱ은 기역으로, 기호는 쉼이나 이름으로 바꾸고, 문장마다 나눈다.
//   한 문장에 영어가 섞이면 영어만 떼어 영어로 읽게 한다: aloud('frog는 개구리예요.') → [[['en', 'frog'], ['ko', '는 개구리예요.']]]
const D = '영일이삼사오육칠팔구', U4 = ['', '십', '백', '천'], BIG = ['', '만', '억', '조'], ONE = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'], TEN = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
const each = (s) => [...s].map((c) => D[c]).join(' ');
// 한자어 수: 347 → 삼백사십칠, 35200 → 삼만 오천이백
export function sino(s) {
  s = String(s).replace(/^0+(?=\d)/, ''); if (s === '0') return D[0]; if (s.length > 16) return each(s); const out = [];
  for (let i = 0; i * 4 < s.length; i++) { const g = s.slice(Math.max(0, s.length - 4 * i - 4), s.length - 4 * i), t = [...g].map((c, k) => { const u = U4[g.length - 1 - k]; return c === '0' ? '' : (c === '1' && u ? '' : D[c]) + u; }).join(''); if (t) out.unshift((t === '일' && i === 1 && s.length === 5 ? '' : t) + BIG[i]); } return out.join(' ');
}
// 우리말 수(세는 말 앞): 1 → 한, 20 → 스무, 35 → 서른다섯
export const native = (n) => (n === 20 ? '스무' : TEN[Math.floor(n / 10)] + ONE[n % 10]);
const dec = (s) => { const [a, b] = s.split('.'); return b == null ? sino(a) : `${sino(a)} 점 ${[...b].map((c) => D[c]).join('')}`; };
// 하나, 둘, 셋으로 세는 말과 어디까지 그렇게 세는지(그보다 크면 한자어: 스물네 개, 이십사 시간, 이십사 배)
const MOST = { 배: 19, 시간: 20, 쪽: 9, 시: 12 };
const COUNT = '개(?!월|년|국)|마리|명|살|시간|장|권|자루|그루|송이|봉지|병|컵|잔|그릇|접시|상자|팩|바구니|모둠|묶음|판|조각|도막|토막|방울|가지|군데|곳|갈래|골(?!고)|글자|자리|걸음|뼘|바퀴|칸|줄|짝|켤레|쌍|다발|포기|통|척|채|벌|대|달|곡|문제|낱말|사람|팀|끼(?!리)|숟가락|타|알|톨|마디|배|쪽|번째|번|시(?![가-힣])|시(?=(?:[가는에를의로도와야인면]|부터|까지|예요|쯤|니까|라)(?![가-힣]{2}))';
const LABEL = '^ (?:줄(?!넘기)|버스|문제|칸|전구|친구|선수|길|방|카드|단추|그림|식(?!사)|말(?!했)|보기|사람|집|자리|블록|명령)';      // 3번 버스 → 삼 번 버스
function numbers(t) {
  const bits = /0과 1|이진수|(^|[^\d.])0\d+(?![\d.])/.test(t), names = /번호|(^|\D)0번/.test(t), only = (t.match(/\d+(?:\.\d+)?/g) || []), twin = only.length > 1 && only.every((x) => /^[01]{3,}$/.test(x) && x.length === only[0].length) && only.some((x) => !/^10+$/.test(x));
  return t.replace(/(\d+(?:\.\d+)?)([가-힣]+)?/g, (all, n, word, at) => {
    const part = /분의 ?$/.test(t.slice(0, at)), rest = t.slice(at + all.length), w = word || '', v = +n; if (/^[01]{3,}$/.test(n) && (bits || twin || (n.length > 4 && !/^10*$/.test(n)))) return each(n) + w; if (/^0\d/.test(n)) return each(n) + w;
    if (w === '월' || /^월(?!요)/.test(w)) { if (v === 6) return `유${w}`; if (v === 10) return `시${w}`; }
    const m = !part && Number.isInteger(v) && !n.includes('.') && v > 0 && v < 100 && w.match(new RegExp(`^(${COUNT})`)); if (m) {
      const c = m[1]; let k = v <= (MOST[c] || 99); if (c === '번') k = !(names || new RegExp(LABEL).test(w.slice(1) + rest) || /^번부터/.test(w) || (/^번(?:은|이)?$/.test(w) && (/^[\t:.,]/.test(rest) && at === 0)) || /버스/.test(t)); if (c === '쪽' && /^쪽(?:부터|까지|에서|을 펴)/.test(w + rest)) k = false;
      if (k) return `${c === '번째' && v === 1 ? '첫' : native(v)} ${w}`;
    }
    return dec(n) + (!w || /^(?:분의|은|는|이|가|을|를|과|와|의|에|로|으로|도|만(?!큼)|보다|까지|부터|씩|예요|이에요|야|이야|이고|고|이면|면|라|이라|인|이니|니까|에서|처럼|마다|이나|나|이든|이죠|지|였|이었|쯤|뿐|짜리|끼리|해|까|이요|요|억|조)/.test(w) ? '' : ' ') + w;
  });
}
const ABC = { a: '에이', b: '비', c: '씨', d: '디', e: '이', f: '에프', g: '지', h: '에이치', i: '아이', j: '제이', k: '케이', l: '엘', m: '엠', n: '엔', o: '오', p: '피', q: '큐', r: '알', s: '에스', t: '티', u: '유', v: '브이', w: '더블유', x: '엑스', y: '와이', z: '제트' }, letters = (s) => [...s.toLowerCase()].map((c) => ABC[c]).join('');
const JAMO = { ㄱ: '기역', ㄴ: '니은', ㄷ: '디귿', ㄹ: '리을', ㅁ: '미음', ㅂ: '비읍', ㅅ: '시옷', ㅇ: '이응', ㅈ: '지읒', ㅊ: '치읓', ㅋ: '키읔', ㅌ: '티읕', ㅍ: '피읖', ㅎ: '히읗', ㄲ: '쌍기역', ㄸ: '쌍디귿', ㅃ: '쌍비읍', ㅆ: '쌍시옷', ㅉ: '쌍지읒', ㄳ: '기역시옷', ㄵ: '니은지읒', ㄶ: '니은히읗', ㄺ: '리을기역', ㄻ: '리을미음', ㄼ: '리을비읍', ㄾ: '리을티읕', ㅀ: '리을히읗', ㅄ: '비읍시옷' }, VOWEL = '아애야얘어에여예오와왜외요우워웨위유으의이';
const jamo = (c) => JAMO[c] || VOWEL[c.charCodeAt(0) - 0x314f] || c;
const HAN = new Map(), RAD = { 艹: '초두머리', 亻: '사람인변', 氵: '삼수변', 辶: '책받침', 扌: '재방변', 忄: '심방변', 刂: '칼도방', 犭: '개사슴록변', 衤: '옷의변', 彳: '두인변', 癶: '필발머리', 飠: '밥식변', 灬: '연화발', 宀: '갓머리' };
for (const w of '가加可家歌 각各 간看肝間 감甘 강江鋼 개開 객客 거去擧 건巾 견犬 경冂鏡鯨 계界計鷄 고古庫故枯考苦高 곡曲 공公工空貢 과果科菓誇課過 관官貫館 광光 교交敎校鮫 구九具口球究舊鳩 국囗國菊 군裙 규叫 근根近 금金錦 급及給 기其器基己技期棋機氣記起飢騎 남南男 내內 녀女 년年 농農 능能 다多 담談 답答 대大對待 도刀圖導島度桃逃道都 독獨讀 동冬凍動同東桐棟洞童銅 두亠豆頭 득得 등燈登等 락樂落 람藍 랑狼 래來 랭冷 량糧 력力 련蓮 로老露 롱籠 뢰雷 룡龍 루淚 류流 리利里鯉 림林 립立 마馬 막莫 만晩萬鰻 말襪 망望 매妹梅每 멱糸 면眠面 명名命明皿鳴 모母 목木目 몰沒 묘猫苗 무無霧 문問文紋聞蚊門 물物 미味尾未眉米 박博 반伴半反返飯 발發 방房放方訪防 배俳 백伯白百 병丙餠 보步補 본本 봉蜂 부否夫富父阝 북北 분分噴盆粉 불不 붕朋 비備匕碑非飛 빙冫 사事四士寫寺師思沙獅砂蛇謝辭 산傘山算 삼三森 상上商常想相箱賞霜 색色 생生 서書西 석夕席惜石 선仙先扇蟬選 설舌雪 성城成星聲誠 세洗 소小少掃消燒訴 속速 송松送 수壽帥手數水袖首 습拾習 승乘 시侍匙始市時柿示詩豕 식植殖食 신信新 실室 심心 십十 아芽 악握 안安眼顔 암岩 압押鴨 애愛 야也夜野 약弱 양洋羊陽養 어於漁語魚 언言 업業 역易 연延演煙硯 열悅熱 염炎 엽葉 영永泳詠迎 오五午 옥玉 온溫 왕往王 외外 욕浴 용用 우友右愚牛雨 운雲 원員猿遠 월月 위位 유有油猶 육六肉育 음音飮 의意疑蟻衣議醫 이二以異移耳 인人 일一日 입入 자子字磁者自 작作鵲 잠潛 장場將藏長 재在才材災財 저底貯 전傳典前田轉錢電顚 점店點 접蝶 정定正淨 제弟除 조早祖鳥 족族足 종種終鐘 좌左 주主住柱注走駐 죽竹 중中重 증憎 지之地指枝池紙 직直 진盡眞辰進 차且茶車 착着 창唱窓 채菜 책冊 천千天川泉 첨尖添 청晴淸請靑 체體 초艸草 촌寸村 추推秋追 축蹴 춘春 출出 취吹就 측側 치値致 친親 칠七 침針 쾌快 타他打 탁卓濯 탄炭 탕湯 태太 토土 통筒通 투投 파波 팔八 패貝 편偏 포包怖抱砲飽 폭爆 품品 풍風 피避 필筆 하下夏 학學鶴 한汗漢 함艦 합合 해咳海 행幸行 향向 혈穴 형兄形 호好戶湖狐 홍洪 화化和火禾花話貨 환患 활活 황皇 회回悔會 효孝 후後 훼虫 휴休 흠欠 흡吸'.split(' ')) for (const c of [...w].slice(1)) HAN.set(c, w[0]);
const FIRST = { 녀: '여', 뇨: '요', 뉴: '유', 니: '이', 랴: '야', 려: '여', 력: '역', 련: '연', 렬: '열', 렴: '염', 령: '영', 례: '예', 료: '요', 룡: '용', 류: '유', 륙: '육', 륜: '윤', 률: '율', 륭: '융', 리: '이', 린: '인', 림: '임', 립: '입', 라: '나', 락: '낙', 란: '난', 람: '남', 랑: '낭', 래: '내', 랭: '냉', 량: '양', 로: '노', 록: '녹', 론: '논', 롱: '농', 뢰: '뇌', 루: '누', 릉: '능' };
const han = (s) => (RAD[s] ? RAD[s] : [...s].map((c, i) => { const h = HAN.get(c) || ''; return i === 0 && [...s].length > 1 ? FIRST[h] || h : h; }).join(''));
const H = '\u3400-\u9fff', fin = (c) => (/[가-힣]/.test(c) ? (c.charCodeAt(0) - 0xac00) % 28 : /[036]/.test(c) ? 1 : /[178]/.test(c) ? 8 : 0), PAIR = [['은', '는'], ['이', '가'], ['을', '를'], ['과', '와'], ['으로', '로'], ['이에요', '예요'], ['이야', '야'], ['이라고', '라고'], ['이라서', '라서'], ['이니까', '니까'], ['이나', '나'], ['이라', '라'], ['이고', '고']];
// 괄호를 읽고 난 뒤의 조사를 괄호 속 끝말에 맞춘다: 절댓값(0에서 떨어진 거리)이 → 절댓값, 0에서 떨어진 거리가
const fit = (last, j) => { const p = PAIR.find((x) => x.includes(j)); if (!p || !/[가-힣\d]/.test(last)) return j; const f = fin(last); return p[0] === '으로' ? (f && f !== 8 ? p[0] : p[1]) : p[f ? 0 : 1]; };
const JO = '(으로|로|이에요|예요|이라고|라고|이라서|라서|이니까|니까|이나|나|이라|라|이고|고|이야|야|은|는|이|가|을|를|과|와)', re = (s, f = 'g') => new RegExp(s, f);
const METRIC = { mm: '밀리미터', cm: '센티미터', km: '킬로미터', mL: '밀리리터', kg: '킬로그램', m: '미터', L: '리터', g: '그램', t: '톤' };
function tidy(t) {
  t = t.replace(/[✕✖]/g, '엑스').replace(/▲/g, '위쪽 화살표').replace(/▼/g, '아래쪽 화살표').replace(/(?:\s*…+|:)(?=(?:을|를|의|이라고|라고|처럼)(?![가-힣]))/g, '').replace(/([^\s"])"(?=[가-힣])/g, '$1');
  if (/(^|[^A-Za-z])(mm|cm|km|mL|kg)(?![A-Za-z])/.test(t)) t = t.replace(/(^|[^A-Za-z])(mm|cm|km|mL|kg|m|L|g|t)(?![A-Za-z'’])/g, (_, a, u) => a + METRIC[u]); t = t.replace(/(\d) ?(mm|cm|km|mL|kg|m|L|g|t)(?![A-Za-z'’])/g, (_, n, u) => n + METRIC[u]);
  t = t.replace(/\((?:\+|＋)\) ?/g, '플러스').replace(/\([-−]\) ?/g, '마이너스').replace(/＋/g, '더하기 단추').replace(/\+(?=\d)/g, '플러스 ').replace(/[-−](?=끼리)/g, '빼기').replace(/([기]) (?=끼리)/g, '$1').replace(/(^|[^\d가-힣A-Za-z])[-−](?=\d)/g, '$1마이너스 ');
  t = t.replace(/(^|[^\dA-Za-z])[-−](?=[a-z](?![A-Za-z]))/g, (_, a) => (/부호|빼기|더하기|양쪽/.test(t) ? `${a}마이너스 ` : a)).replace(/(^|[\s“"])[-−](?=[a-z]{1,3}(?![A-Za-z]))/g, '$1').replace(/(^|[^A-Za-z-])((?:[A-Za-z]-)+[A-Za-z])(?![A-Za-z-])/g, (_, a, s) => a + s.toUpperCase().split('-').join(', ').replace(/$/, '\u0003')).replace(/(^|[^A-Za-z·])((?:[A-Za-z]·)+[A-Za-z])(?![A-Za-z·])/g, (_, a, s) => `${a}${s.split('·').join(', ')}\u0003`).replace(/\u0003(?=(?:은|는|이|가|을|를|의|로|으로|라고|이라고|예요|이에요)(?![가-힣]))/g, '').replace(/\u0003[, ]*(?=[A-Za-z])/g, '. ').replace(/\u0003/g, ', ').replace(/④/g, '4번').replace(/⑤/g, '5번');
  // 글자(읽는 법)은 읽는 법만, 우리말(한자)는 우리말만, 나머지 괄호는 쉬었다가
  const read = (s) => (/[艹亻氵辶扌忄刂犭衤彳癶飠灬宀]/.test(s) ? [...s].map(han).join(' ') : han(s));
  t = t.replace(re(`([가-힣])\\([${H}, ]+\\)`), '$1').replace(re(`([${H}]+)(?:\\(([가-힣][가-힣 ]*)\\))?(?:${JO}(?![가-힣]))?`), (_, h, r, j) => { const x = r || read(h); return x + (j ? fit(x[x.length - 1], j) : ''); }).replace(re(`[ㄱ-ㅎㅏ-ㅣ]\\(([가-힣][가-힣 ]*)\\)`), '$1').replace(/([A-Za-z])\([가-힣][^()]*\)(?=의(?![가-힣]))/g, '$1').replace(re(`\\(([^()]*)\\)(?:${JO}(?![가-힣])|(?=(?:의|에|에서|에게|에는|도|만|부터|까지|처럼|보다)(?![가-힣]))|(?![가-힣]))`), (_, b, j) => { const x = b.trim().replace(/[.!?]$/, ''); return x ? `, ${x}${j ? fit(x[x.length - 1], j) : '\u0002'}` : j || ' '; }).replace(/\u0002(?=(?:의|에|에서|에게|에는|도|만|부터|까지|처럼|보다)(?![가-힣]))/g, '').replace(/\u0002/g, ', ');
  t = t.replace(/([ㄱ-ㅎㅏ-ㅣ])(?=[ㄱ-ㅎㅏ-ㅣ])/g, (_, c) => `${jamo(c)} `).replace(re(`([ㄱ-ㅎㅏ-ㅣ])(?:${JO}(?![가-힣]))?`), (_, c, j) => { const x = jamo(c); return x + (j ? fit(x[x.length - 1], j) : ''); });
  t = t.replace(/[⚀-⚅](이|가)?/g, (_, j) => `이 눈${j ? '이' : ''}`);
  return t.replace(/[.!?]+(?=(?:의|은|는|이|가|을|를|과|와|에|에서|에게|라는|이라는|라고|이라고|하고|처럼|보다|로|으로|도|만|부터|까지|란|이란|야|이야|예요|이에요)(?![가-힣]))/g, '').replace(/둘 중 하나야[:!] ?/g, '둘 중 하나야. ').replace(/ 아니면 /g, ', 아니면 ').replace(/[\t:;·|]+/g, ', ').replace(/(\d)\s*…\s*(\d)/g, '$1, $2').replace(/^[\s…]+/, '').replace(/\s*…+[.!?]?\s*$/, '.').replace(/\s*…+/g, ',').replace(/ ?\/ ?/g, ', ').replace(/\?!|!\?/g, '?').replace(/([!?.])\1+/g, '$1');
}
// 글자 이름과 영어: 셈에 쓰는 글자(5x, x 더하기 4)와 붙여 쓴 큰 글자(CD, N극)는 우리말 이름으로, 나머지 영어는 영어로
function english(t) {
  const sum = /\d[a-z]|더하기|빼기|곱하기|나누기|방정식|값|엑스/.test(t); t = t.replace(/(\d)([a-z]{1,2})(?![A-Za-z])/g, (_, n, s) => `${n} ${letters(s)}`).replace(/(^|[^A-Za-z'’])([A-Z])(?=극)/g, (_, a, s) => a + letters(s)).replace(/(^|[^A-Za-z'’])(CD|TV|LED|DNA|USB|AI|PC|KTX|NAS)(?![A-Za-z])/g, (_, a, s) => a + letters(s));
  return sum ? t.replace(/(^|[^A-Za-z'’])([a-z])(?![A-Za-z'’])/g, (_, a, s) => a + letters(s)) : t;
}
// 글자 하나씩을 토씨로 이은 문장(W와 V는 닮았지만)은 토막이 너무 짧아 어색하다 → 글자 이름도 우리말로 읽는다
const thin = (s) => (/(^|[^A-Za-z'’])[A-Za-z](?:와|과|는|은|를|을|가|이|에|의|랑|로)? [A-Za-z](?![A-Za-z'’])/.test(s) || /^[A-Za-z](?:와|과|는|은|를|을|가|이)? /.test(s)) && /[가-힣]/.test(s) ? s.replace(/(^|[^A-Za-z'’ ]|(?:^|[^A-Za-z'’,]) )([A-Za-z])(?![A-Za-z'’]| [A-Za-z])/g, (_, a, c) => a + letters(c)) : s;
const E1 = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), E10 = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' '), ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const enNum = (n) => (n < 20 ? E1[n] : n < 100 ? E10[Math.floor(n / 10)] + (n % 10 ? `-${E1[n % 10]}` : '') : n < 1000 ? `${E1[Math.floor(n / 100)]} hundred${n % 100 ? ` ${enNum(n % 100)}` : ''}` : n < 1e6 ? `${enNum(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${enNum(n % 1000)}` : ''}` : String(n));
const enWords = (t) => t.replace(/(\d{1,2}):(\d{2})/g, (_, h, m) => `${enNum(+h)} ${+m ? (+m < 10 ? `oh ${enNum(+m)}` : enNum(+m)) : "o'clock"}`).replace(/(\d+)(?:st|nd|rd|th)(?![a-z])/g, (_, n) => enNum(+n).replace(/[a-z]+$/, (w) => ORD[w] || (w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`))).replace(/(^|[^\d])((?:19|20)\d\d)(?!\d)/g, (_, a, y) => a + (+y >= 2000 && +y < 2010 ? enNum(+y) : `${enNum(Math.floor(y / 100))} ${y % 100 < 10 ? `oh ${enNum(y % 100)}` : enNum(y % 100)}`)).replace(/\d+/g, (n) => enNum(+n));
const EN = /[A-Za-z][A-Za-z'’]*(?:(?: |, ?)[A-Za-z][A-Za-z'’]*)*/g;
// 문장 하나를 언어마다 나눈다
function runs(s) {
  s = thin(s); const out = []; let at = 0; const ko = (x) => { x = x.replace(/^의 /, at ? '' : '의 ').trim(); if (out.length && x[0] === ',') { const p = out[out.length - 1]; if (!/[,.!?]$/.test(p[1])) p[1] += ','; x = x.replace(/^[, ]+/, ''); } if (/[가-힣]/.test(x)) out.push(['ko', x]); else if (out.length && /[.!?]/.test(x) && !/[.!?]$/.test(out[out.length - 1][1])) out[out.length - 1][1] += x.replace(/[^.!?]/g, '')[0]; }; if (!/[A-Za-z]/.test(s)) { ko(s); return out; }
  for (const m of s.matchAll(EN)) { ko(s.slice(at, m.index).replace(/[\s,]+$/, (c) => (c.includes(',') ? ',' : ''))); at = m.index + m[0].length; const w = m[0].replace(/’/g, "'"); out.push(['en', w.replace(/(^|[ ,])([a-z])(?=$|,)/g, (_, a, c) => a + c.toUpperCase())]); } ko(s.slice(at)); return out;
}
// 글을 문장으로 나누고, 긴 문장은 가운데 쉼표에서 한 번 더 나눈다
const MAX = 90;
function cut(t) {
  const out = []; for (const s of t.match(/[^.!?]+(?:[.!?]+(?![\s가-힣A-Za-z\d]|$)[^.!?]*)*[.!?]*/g) || []) { let x = s.replace(/^[\s,]+/, '').replace(/[\s,]+$/, ''); while (x.length > MAX) { const c = [...x.matchAll(/, /g)].map((m) => m.index).filter((k) => k > 20 && k < x.length - 12), k = c.length ? c.reduce((a, b) => (Math.abs(b - MAX * 0.6) < Math.abs(a - MAX * 0.6) ? b : a)) : -1; if (k < 0) break; out.push(x.slice(0, k + 1)); x = x.slice(k + 2); } if (/[가-힣A-Za-z]/.test(x)) out.push(x); } return out;
}
// 우리말 글을 문장으로. ‖로 끊어 온 토막(보기 하나, ‘아니면’)은 하나씩 따로 읽는다
const lines = (part, k, all) => { const l = cut(numbers(english(tidy(part))).replace(/[\]”](?=[가-힣])/g, '').replace(/([가-힣])&(?=[가-힣])/g, (_, c) => `${c}${fit(c, '과')} `).replace(/[^가-힣A-Za-z0-9 ,.!?'\n-]/g, (c) => (c === '’' ? "'" : ' ')).replace(/(^|[^A-Za-z])['-]+|['-]+(?![A-Za-z])/g, '$1').replace(/\s+/g, ' ').replace(/ (?=[,.!?])/g, '').replace(/,(?=[.!?])/g, '').replace(/([,.!?]),+/g, '$1').replace(/,(?=\S)/g, ', ').trim()).map(runs).filter((r) => r.length), z = l.length && all.length > 1 && l[l.length - 1], e = z && z[z.length - 1]; if (e && e[0] === 'ko') { if (/^(?:아니면|.*보기는|[일이삼사오] 번)$/.test(e[1])) z[z.length - 1] = [e[0], `${e[1]},`]; else if (k && !/[.!?]$/.test(e[1])) z[z.length - 1] = [e[0], `${e[1].replace(/,$/, '')}.`]; } return l; };
// 알파벳을 죽 이은 말(B, C, D!)은 뭉개지지 않게 글자마다 따로 읽는다(Am I a boy의 I a, It is a B의 a B는 글자를 이은 말이 아니다)
function spell(r) {
  const out = []; for (const [l, t] of r) {
    const w = l === 'en' ? t.match(/[A-Za-z][A-Za-z'-]*[^A-Za-z]*/g) || [t] : [t], one = w.map((x) => l === 'en' && /^[A-Za-z][^A-Za-z]*$/.test(x)), lone = w.map((x, i) => one[i] && [i - 1, i].some((k) => one[k] && one[k + 1] && (one[k - 1] || one[k + 2] || /,/.test(w[k]) || !/^[IAa]\s/.test(w[k]))));
    w.forEach((x, i) => { if (i && !lone[i] && !lone[i - 1]) out[out.length - 1][1] += x; else out.push([l, lone[i] ? x.toUpperCase() : x, lone[i]]); });
  }
  if (!out.some((x) => x[2])) return [r]; const list = [[]];
  out.forEach(([l, t, lone], i) => { const n = out[i + 1]; if (l === 'en') t = t.trim(); if (l === 'en' && n && n[0] === 'en' && !/[,.!?]$/.test(t)) t += ','; list[list.length - 1].push([l, t]); if (n && (lone || n[2]) && /[,.!?]$/.test(t)) list.push([]); }); return list;
}
// 죽 이은 수(십, 구, 팔)는 다른 수(십구)로 들리지 않게, 낱글자만 늘어놓은 말(크, 애, 트)은 뭉개지지 않게 하나씩 끊어 읽는다
const DIGIT = /^(?:[영공일이삼사오육칠팔구]|네모|빈칸|[이삼사오육칠팔구]?십[일이삼사오육칠팔구]?)[.,!?]?$/, LONE = /^[가-힣][.,!?]?$/;
function count(r) {
  if (r.length > 1 || r[0][0] !== 'ko' || !r[0][1].includes(', ')) return [r]; const p = r[0][1].split(', '), all = p.length > 2 && p.every((x) => DIGIT.test(x) || LONE.test(x)), s = p.map((x) => all || DIGIT.test(x)), on = s.map((x, i) => x && (s[i - 1] || s[i + 1] || false)), out = [];
  p.forEach((x, i) => { if (i && !on[i] && !on[i - 1]) out[out.length - 1] += `, ${x}`; else out.push(x); }); return out.map((x, i) => [['ko', i < out.length - 1 ? `${x},` : x]]);
}
// 모두 큰 글자인 낱말(BOOK)은 글자 이름처럼 읽혀서 Book으로, 목소리가 peer처럼 읽는 pear는 소리가 같은 pair로, 닿소리 이름은 표준 발음대로(히읗이 → 히으시, 키읔을 → 키으글, 피읖 → 피읍) 적어 준다
const CAPS = /^(?:ABC|USA|USB|UFO|SOS|DNA|LED|GPS|PDF|CCTV)$/, STOP = { 읒: '읃', 읓: '읃', 읕: '읃', 읗: '읃', 읔: '윽', 읖: '읍' }, CARRY = { 읃: 9, 윽: 0, 읍: 7 };
const sound = ([l, t]) => [l, l === 'en' ? t.replace(/[A-Za-z]{3,}|YO(?![A-Za-z])/g, (w) => (/[A-Z]/.test(w.slice(1)) && /[AEIOUY]/i.test(w) && !CAPS.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w)).replace(/(^|[^A-Za-z'])(p)ear(s?)(?![A-Za-z'])/gi, '$1$2air$3')
  : t.replace(/([지치티히키피])([읒읓읕읗읔읖])([가-힣])?/g, (_, a, b, c) => { const e = STOP[b], o = c && Math.floor((c.charCodeAt(0) - 0xac00) / 588) === 11; return o ? `${a}으${String.fromCharCode((c === '의' ? '에' : c).charCodeAt(0) + (CARRY[e] - 11) * 588)}` : a + e + (c || ''); })];
const memo = new Map();
// text: speakable을 거친 글(‖: 여기서 끊어 읽기). lang: 'en-US'면 통째로 영어. → 문장마다 [[언어, 글] …]
export function aloud(text, lang) {
  const id = `${lang === 'en-US' ? 'e' : 'k'}${text}`; if (memo.has(id)) return memo.get(id); let list;
  if (lang === 'en-US') list = cut(enWords(String(text)).replace(/’/g, "'").replace(/^\s*\.{2,}\s*/, '').replace(/,?\s*\.{2,}\s*,?\s*$/, '~').replace(/,?\s*\.{2,}\s*,?\s*/g, '~ ').replace(/[^A-Za-z0-9' ,.!?~-]/g, ' ').replace(/\s+/g, ' ').trim()).map((s) => s.split('~ ').map((x, i, l) => ['en', i < l.length - 1 ? `${x},,` : /^[a-z][.!?]?$/.test(x) ? x.toUpperCase() : x.replace(/([.!?])~$/, '$1').replace(/~$/, ',')]));
  else list = String(text).replace(/(둘 중 하나야)[:!.] ?([^\n]+?) 아니면 ([^\n]+)$/, '$1.‖$2‖아니면‖$3').split('‖').flatMap(lines);
  list = list.flatMap(spell).flatMap(count).map((r) => r.map(sound)); if (memo.size > 400) memo.clear(); memo.set(id, list); return list;
}
// 미리 만들어 둔 소리를 찾는 이름표(같은 말이면 같은 값, 여섯 자쯤)
export function tagOf(r) { const s = r.map(([l, t]) => `${l}:${t}`).join('|'); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
