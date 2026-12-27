// 예전부터 있던 문제의 형식 이름(form) → 부모와 아이에게 보여 주는 유형 이름. 새 단원의 문제는 스스로 이름(kl)을 갖고 있다.
const T = (name, forms) => forms.split(' ').map((f) => [f, name]);
const MAP = {
  math: [
    ...T('계산하기', 'plain'), ...T('수의 차례와 크기', 'mid seq big pm next'), ...T('빈칸과 짝 식', 'blankA blankB bal fam swap ten same'), ...T('수 읽기와 세기', 'word count cards'), ...T('틀린 곳 고치기', 'fix ask:bug ask:weird'),
    ...T('이야기 문제', 'add left part share pack groups rows legs me table grow enough'), ...T('식 세우기', 'which tale wonder ask:able'), ...T('두 번 생각하는 이야기', 'three updown downup twice sharesub shareadd plusone duel'), ...T('견주는 이야기', 'more less diff rank howtimes times'), ...T('거꾸로 생각하기', 'before back need lost legsback'),
    ...T('까닭과 방법', 'ask:why ask:how ask:sense ask:mean ask:reply ask:need'), ...T('추리하기', 'ask:riddle ask:race ask:hats ask:know ask:facts ask:who'), ...T('상황 판단', 'ask:judge ask:notice ask:extra ask:buy ask:same'), ...T('표와 그래프', 'ask:graph'), ...T('규칙 찾기', 'ask:rule shrepeat'), ...T('가능성', 'ask:chance ask:marble'),
    ...T('모양 알기', 'shface shodd shwhich shsolid shfeel shview shoddsolid sh'), ...T('모양 세기', 'shplace shtally shtower'), ...T('시계 보기', 'clkhour clkstory clkafter clkhands clklong clkbefore clkminstory clkmin clkto clkfrom clkhalf clkban clksec'), ...T('시간과 달력', 'calendar timespan timecross timeunit'),
  ],
  korean: [
    ...T('자음과 모음', 'kletter kname korder kvshape kvsound kaddline'), ...T('첫소리', 'kstart kstartword ksamefirst kchosung'), ...T('받침', 'kbatchim ksamefinal knofinal kfinal kdrop'), ...T('글자 짜 맞추기', 'ksplit kswapv'), ...T('낱말 쓰기', 'kpic kmissing kshuffled'), ...T('낱말 무리', 'kgroup kgroupodd kanalogy kcounter'), ...T('수수께끼·끝말잇기', 'kriddle kchain'),
    ...T('흉내 내는 말', 'kmimic'), ...T('사전 찾기', 'kdict'), ...T('반대말', 'kopp kopppair koppsent'), ...T('비슷한말', 'ksyn'), ...T('높임말', 'khonor'), ...T('글 읽기', 'kread'), ...T('은/는·을/를', 'kjosa'), ...T('맞춤법', 'kspell'), ...T('따라 쓰기', 'trace'),
  ],
  english: [...T('글자 알아보기', 'look looklow oddletter upper countletter'), ...T('알파벳 차례', 'filllow'), ...T('첫소리', 'first startword missfirst'), ...T('대문자·소문자 짝', 'pair pairbad up low wordup'), ...T('소리 읽기', 'rhyme vowel blend'), ...T('낱말 쓰기', 'scramble pic'), ...T('낱말 뜻', 'mean riddle oddword opp'), ...T('영어 숫자', 'numcalc numnext'), ...T('따라 쓰기', 'trace')],
  hanja: [...T('글자의 뜻', 'hmean hchar hmatch hpic'), ...T('글자의 소리', 'hsound'), ...T('글자의 모양', 'hstory'), ...T('숫자 한자', 'hdigit hteen hbig hcalc hnext hcount'), ...T('글자의 쓰임', 'hsent hopp hodd'), ...T('한자어 뜻', 'hwordmean hwordpart hwordmake'), ...T('요일', 'hweekday htomorrow'), ...T('따라 쓰기', 'trace')],
  science: [...T('동물', 'wing sea baby milk legs legsum egg night meat grass bug nobug'), ...T('물건과 물질', 'scale magnet light state'), ...T('계절', 'season'), ...T('식물', 'plant'), ...T('도구', 'tool tooluse'), ...T('태양계', 'planet'), ...T('규칙과 순서', 'pattern repeat robot')],
};
const OF = Object.fromEntries(Object.entries(MAP).map(([s, l]) => [s, Object.fromEntries(l)]));
export const kindOf = (subject, q) => q.kl || (OF[subject] && OF[subject][String(q.form || '').split(/:(?=.*[?.])/)[0]]) || '생각하는 문제';
