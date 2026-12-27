// 과목마다 무엇을 어떤 차례로 배우는지 한곳에 모은 지도: 단계의 이름·학년·앞서 알아야 할 단계·문제 만드는 법·수업·활동.
// 앞쪽(base)은 처음부터 있던 단계, 뒤쪽은 새 단원이다. 진도(current)는 차례 번호로 저장되므로 새 단계는 반드시 맨 뒤에만 붙인다.
import { SKILLS, mathQuestion, storyQuestion } from './mathq.js';
import { askQuestion } from './askq.js';
import { SHAPE_STAGES, shapeQuestion } from './shapes.js';
import { buildBank, bankQuestion } from './bankq.js';
import { unitQuestion } from './unitkit.js';
import { kindOf } from './data/kinds.js';
import * as math0 from './data/course/math0.js';
import * as math1 from './data/course/math1.js';
import * as math2 from './data/course/math2.js';
import * as math3 from './data/course/math3.js';
import * as math4 from './data/course/math4.js';
import * as math5 from './data/course/math5.js';
import * as korean1 from './data/course/korean1.js';
import * as korean2 from './data/course/korean2.js';
import * as english1 from './data/course/english1.js';
import * as hanja1 from './data/course/hanja1.js';
import * as science1 from './data/course/science1.js';
import * as science2 from './data/course/science2.js';
import * as coding1 from './data/course/coding1.js';

const FILES = [math0, math1, math2, math3, math4, math5, korean1, korean2, english1, hanja1, science1, science2, coding1];
const UNITS = Object.fromEntries(FILES.flatMap((f) => f.units || []).map((u) => [u.id, u])), LESSONS = Object.assign({}, ...FILES.map((f) => f.lessons || {})), ACTS = Object.assign({}, ...FILES.map((f) => f.acts || {}));

// [단계, 학년, 앞서 알아야 할 단계, 이름(예전 단계의 새 이름)]
const FIRST = {
  math: [['add1', '예비초'], ['add2', '예비초', 'add1'], ['add3', '1학년', 'add2'], ['sub1', '예비초', 'add1'], ['sub2', '1학년', 'sub1 add3'], ['addc', '2학년', 'add3'], ['subb', '2학년', 'sub2 addc'], ['mul1', '2학년', 'add3'], ['mul2', '2학년', 'mul1'], ['div1', '3학년', 'mul2']],
  korean: [['k1', '예비초', '', '자음과 모음'], ['k2', '예비초', 'k1', '글자 합치기'], ['k3', '1학년', 'k2', '낱말 읽기'], ['k4', '1학년', 'k3', '반대말·비슷한말'], ['k5', '1학년', 'k3', '문장과 짧은 글']],
  english: [['level1', '첫걸음', '', '알파벳 대문자'], ['level2', '첫걸음', 'level1', '알파벳 소문자'], ['level3', '첫걸음', 'level2', '파닉스와 낱말'], ['level4', '첫걸음', 'level3', '자주 보는 낱말']],
  hanja: [['level1', '첫걸음', '', '숫자 한자'], ['level2', '첫걸음', 'level1', '크기와 사람 한자'], ['level3', '첫걸음', 'level2', '자연 한자'], ['level4', '첫걸음', 'level3', '요일 한자'], ['level5', '8급', 'level4', '8급 한자']],
  science: [['lvl1', '1학년', '', '계절과 다섯 감각'], ['lvl2', '1학년', 'lvl1', '동물과 물건의 성질'], ['lvl3', '2학년', 'lvl2', '식물과 물질'], ['lvl4', '2학년', 'lvl2', '생물과 우리 몸'], ['lvl5', '2학년', 'lvl1', '지구와 우주'], ['lvl6', '2학년', 'lvl2', '생활 속 과학']],
  coding: [],
};
const NEXT = {
  math: [['num3', '2학년', 'addc'], ['time', '3학년', 'addc'], ['add3d', '3학년', 'num3 subb'], ['mul3', '3학년', 'mul2 addc'], ['div2', '3학년', 'div1 mul3'], ['frac1', '3학년', 'div1'], ['dec1', '3학년', 'frac1'], ['unit1', '3학년', 'num3 add3d'], ['big', '4학년', 'num3'], ['angle', '4학년', 'add3d'], ['graph', '4학년', 'add3d'], ['fracadd1', '4학년', 'frac1'], ['decadd', '4학년', 'dec1 add3d'], ['mixed', '5학년', 'mul3 div2'], ['factor', '5학년', 'mul2 div1'], ['fracadd2', '5학년', 'fracadd1 factor'], ['area', '5학년', 'mul3'], ['fracmul', '5학년', 'fracadd2'], ['decmul', '5학년', 'decadd mul3'], ['avg', '5학년', 'mixed div2'], ['fracdiv', '6학년', 'fracmul decmul'], ['ratio', '6학년', 'fracmul decmul'], ['volume', '6학년', 'area'], ['prop', '6학년', 'ratio'], ['circle', '6학년', 'area decmul'], ['neg', '중1', 'mixed'], ['algebra', '중1', 'neg'], ['equation', '중1', 'algebra']],
  korean: [['ksound', '2학년', 'k5'], ['kspell', '2학년', 'ksound'], ['kspace', '2학년', 'k5'], ['khonor', '3학년', 'k5'], ['ksent', '3학년', 'kspace'], ['kidiom', '3학년', 'k4'], ['kword', '4학년', 'k4'], ['kread', '4학년', 'ksent'], ['kopin', '5학년', 'kread'], ['kinfer', '6학년', 'kread kword']],
  english: [['eword', '3학년', 'level4'], ['ehello', '3학년', 'level4'], ['ebe', '4학년', 'eword'], ['eask', '4학년', 'ebe'], ['etense', '5학년', 'ebe'], ['eprep', '5학년', 'ebe'], ['eread', '6학년', 'eask etense'], ['egram', '중1', 'etense eask']],
  hanja: [['h7a', '7급', 'level5'], ['h7b', '7급', 'level5'], ['hrad', '6급', 'h7a'], ['hword', '6급', 'h7a h7b'], ['hsaja', '도전', 'hword']],
  science: [['slife', '3~4학년', 'lvl4'], ['sstate', '3~4학년', 'lvl3'], ['smag', '3~4학년', 'lvl2'], ['searth', '3~4학년', 'lvl5'], ['swater', '5~6학년', 'sstate'], ['seco', '5~6학년', 'slife'], ['selec', '5~6학년', 'sstate'], ['sspace', '5~6학년', 'lvl5'], ['sbody', '5~6학년', 'lvl4'], ['sforce', '5~6학년', 'smag']],
  coding: [['cseq', '1학년'], ['cdir', '1학년', 'cseq'], ['cloop', '2학년', 'cdir'], ['cbug', '2학년', 'cloop'], ['cif', '3학년', 'cloop'], ['cnest', '4학년', 'cloop'], ['cvar', '4학년', 'cloop'], ['cfn', '5학년', 'cnest'], ['cbit', '5학년', 'cvar'], ['clogic', '5학년', 'cif'], ['calgo', '6학년', 'cvar cif'], ['cpy1', '6학년', 'cvar'], ['cpy2', '중1', 'cpy1 cif']],
};
export const COURSE_SUBJECTS = Object.keys(FIRST);
// 처음부터 있던 단계 수: 졸업·리그·전설의 세기는 새 단원이 늘어도 이 수로 정한다(코딩은 앞의 8단원)
export const BASE = Object.fromEntries(COURSE_SUBJECTS.map((s) => [s, FIRST[s].length || 8]));
const EXTRA = { 'math:add1': ['math:shape1'], 'math:add3': ['math:shape2'], 'math:sub2': ['math:shape3'], 'math:subb': ['math:shape4'], 'math:mul2': ['math:shape5'] };      // 그 단계의 문제에 함께 나오는 모양·시계 수업

// 예전 수학 단계: 도형·시계 / 묻고 생각하기 / 이야기 / 계산을 섞는다
const oldMath = (i) => (r, name, t, low, o = {}) => {
  const x = o.think ? 0.2 + r() * 0.8 : r(), s = Math.min(SHAPE_STAGES - 1, i >> 1); if (x < 0.17 && !o.noShape) return shapeQuestion(s > 0 && r() < 0.25 ? Math.floor(r() * s) : s, r, Math.max(i % 2 ? 2 : 1, t), name);
  return x < 0.44 ? askQuestion(i, r, name, t, low) : x < 0.74 ? storyQuestion(i, r, name, t, low) : mathQuestion(i, r, t, null, name, low);
};
const banks = {}, oldBank = (s, i) => (r, name, t, low, o = {}) => bankQuestion((banks[s] || (banks[s] = buildBank(s))).levels[i], r, t, name, !o.noTrace, Math.min(low, 2));      // 가장 어려운 것만 고르면 몇 문제뿐이라 2부터

// 쉬운 학년부터 차례대로. 앞의 단계 어디에도 없던 더 높은 학년에 처음 들어서면 그 학년을 돌려준다(축하용)
const GRADES = ['첫걸음', '예비초', '1학년', '8급', '2학년', '7급', '3학년', '3~4학년', '6급', '4학년', '5학년', '5~6학년', '6학년', '도전', '중1'];
export const newGrade = (levels, to) => { const r = (l) => GRADES.indexOf(l.grade), top = Math.max(-1, ...levels.slice(0, to).map(r)); return to > 0 && levels[to] && r(levels[to]) > top ? levels[to].grade : ''; };
const level = (s, [id, grade, need, label], i, base) => {
  const u = base ? null : UNITS[id], raw = base ? (s === 'math' ? oldMath(i) : oldBank(s, i)) : (r, name, t, low, o = {}) => unitQuestion(u, r, t, name, low, o.only), key = `${s}:${id}`; if (!base && !u) throw new Error(`단원이 없어요: ${key}`);
  // make(난수, 이름, 어려움의 위, 어려움의 아래, 옵션) → 문제(어려움 lv·유형 이름 kl·단계 번호까지 붙인다)
  const make = (r, name, t = 3, low = 1, o) => { const q = raw(r, name, t, low, o); return q && { ...q, skillId: id, skillIdx: i, lv: q.form === 'trace' ? 1 : q.lv || (low >= t ? t : Math.max(1, t - 1)), kl: kindOf(s, q) }; };
  return { id, i, key, label: label || (u ? u.label : SKILLS[i].label), grade, need: need ? need.split(' ') : [], base, unit: u, make, lessons: [key, ...(EXTRA[key] || [])].filter((k) => LESSONS[k]), acts: (u ? u.acts : ACTS[key]) || [] };
};
export const COURSE = Object.fromEntries(COURSE_SUBJECTS.map((s) => [s, [...FIRST[s].map((x, i) => level(s, x, i, true)), ...NEXT[s].map((x, i) => level(s, x, FIRST[s].length + i, false))]]));
export const lessonOf = (key) => LESSONS[key] || null;
export const levelOf = (s, id) => (COURSE[s] || []).find((l) => l.id === id) || null;
export const unitForm = (l, q) => (l.unit && l.unit.forms[String(q.form || '').split(':')[1]] ? String(q.form).split(':')[1] : null);
