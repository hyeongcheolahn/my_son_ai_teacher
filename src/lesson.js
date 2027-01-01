// 개념 배우기: 이야기 → 그림으로 보기 → 손으로 해 보기 → 바로 확인 → 내 공책에 정리. 화면만 맡고, 기록과 보상은 study.js가 한다.
//   수업 = { title, goal, steps: [{ say, v } | { say, do: 도구, ok, h } | { ask, a, bad, h, x, v }], note: ['한 줄', …] }
import { glue, pics, rich, textW, wordW } from './viz.js';
import { hand } from './hands.js';
import { speakable } from './teach.js';
import { shuffle } from './mathq.js';

// 글 → 화면: *굵게*, {3/4}, 줄 바꿈
export const talk = (s) => glue(rich(s).replace(/\*([^*]+)\*/g, '<em>$1</em>')).replace(/\n/g, '<br>');
const PRAISE = ['맞아! 잘했어!', '바로 그거야!', '와, 정말 잘하는데?', '딱 맞혔어!', '좋아, 완벽해!'], RETRY = ['괜찮아, 다시 해 보자!', '아깝다! 한 번 더!', '천천히 다시 볼까?'];
const mk = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
export const cols = (list) => (Math.max(...list.map((c) => textW(c, 0.55))) > 9 ? 1 : 2);

// opt: { art 함께하는 포켓몬 그림, sfx, speak(글, 말), hush(), voice() 자동으로 읽을지, from 이어서 할 곳, step(번호), warm(글들) 읽을 소리 미리 받기, fast 시험용, rng }
//   → Promise<{ done, at, right: 바로 맞힌 확인 문제 수, total: 확인 문제 수 }>
export function playLesson(host, L, opt = {}) {
  const steps = L.steps, total = steps.filter((s) => s.ask).length, seen = new Set(), rng = opt.rng || Math.random, sfx = (k) => { try { if (opt.sfx && opt.sfx[k]) opt.sfx[k](); } catch { /* 소리는 없어도 된다 */ } };
  const root = mk('div', 'ls', `<div class="ls-top"><button class="ls-x" aria-label="그만 배우기">✕</button><div class="ls-bar"><i></i></div><button class="ls-voice" aria-label="자동으로 읽어 주기"></button></div>
    <div class="ls-body"><div class="ls-say">${opt.art ? `<img class="ls-mon" src="${opt.art}" alt="">` : ''}<div class="ls-bub"><p></p><div class="ls-hint hidden"></div><button class="ls-hear" aria-label="다시 듣기">🔊</button></div></div><div class="ls-pic"></div><div class="ls-do"></div></div>
    <div class="ls-foot"><button class="ls-back" aria-label="앞으로">◀</button><button class="ls-next big">다음 ▶</button></div>`); host.replaceChildren(root);
  const $ = (s) => root.querySelector(s), bub = $('.ls-bub p'), hint = $('.ls-hint'), pic = $('.ls-pic'), act = $('.ls-do'), next = $('.ls-next'), back = $('.ls-back'), vo = $('.ls-voice'), body = $('.ls-body'); let i = Math.min(opt.from || 0, steps.length - 1), tool = null, right = 0, said = '', timer = 0;
  return new Promise((resolve) => {
    const quiet = () => { clearTimeout(timer); if (opt.hush) opt.hush(); }, say = (t, auto = true) => { said = t; if (auto && opt.voice && opt.voice()) { clearTimeout(timer); timer = setTimeout(() => opt.speak(speakable(t)), 260); } };
    const end = (r) => { quiet(); if (tool) tool.off(); resolve({ at: i, right, total, ...r }); }, voice = () => { vo.textContent = opt.voice && opt.voice() ? '🔊' : '🔇'; };
    const cheer = () => { const m = $('.ls-mon'); if (m) { m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop'); } }, tell = (t, cls = '') => { hint.className = `ls-hint ${cls}`; hint.innerHTML = talk(t); }, open = (label = '다음 ▶') => { next.textContent = label; next.classList.remove('hidden'); next.disabled = false; seen.add(i); };
    const down = (e) => setTimeout(() => { if (e.isConnected) e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 60);
    function show(n) {
      quiet(); if (tool) { tool.off(); tool = null; } i = n; if (opt.step) opt.step(i); const s = steps[i], old = seen.has(i); $('.ls-bar i').style.width = `${((i + 1) / (steps.length + 1)) * 100}%`; back.classList.toggle('off', i === 0); hint.className = 'ls-hint hidden'; act.innerHTML = ''; act.className = 'ls-do'; body.scrollTop = 0; next.classList.add('hidden');
      bub.innerHTML = talk(s.ask || s.say || '손으로 해 보자!'); const p = pics(s.v), many = (p.match(/class="p[ "]/g) || []).length; pic.innerHTML = p ? `<div class="vz-box play" style="--many:${Math.max(1, many)}">${p}</div>` : ''; say(s.ask || s.say || '');
      if (s.do) return doIt(s, old); if (s.ask) return askIt(s, old); open(i === steps.length - 1 ? '정리하기 ▶' : undefined); if (!old && !opt.fast) { next.disabled = true; setTimeout(() => { next.disabled = false; }, 650); }
    }
    function doIt(s, old) {
      const list = Array.isArray(s.do[0]) ? s.do : [s.do]; let k = 0, miss = 0; const aid = mk('button', 'ls-aid hidden', '👀 어떻게 하는지 보여 줘');
      const run = () => {
        act.replaceChildren(); miss = 0; aid.classList.add('hidden'); tool = hand(act, list[k], { sfx: opt.sfx, art: opt.art, speak: (t) => opt.speak(t, /[가-힣]/.test(t) ? 'ko-KR' : 'en-US'), tell: (t) => tell(t, 'good'), rng, fast: opt.fast, bad: (t) => { miss++; const m = t || (miss > 1 && s.h) || RETRY[miss % RETRY.length]; tell(m); say(m, !!t || miss > 1); if (miss > 2) { aid.classList.remove('hidden'); down(aid); } },
          ok: () => { aid.classList.add('hidden'); cheer(); if (++k < list.length) { tell('좋아! 하나 더 해 보자!', 'good'); setTimeout(run, opt.fast ? 0 : 750); return; } const t = s.ok || PRAISE[Math.floor(rng() * PRAISE.length)]; tell(t, 'good'); say(t); open(i === steps.length - 1 ? '정리하기 ▶' : undefined); down(next); } });
        act.append(aid); aid.onclick = () => { sfx('tap'); aid.classList.add('hidden'); tell('잘 봐! 이렇게 하는 거야.', 'good'); tool.solve(); };
      }; run(); if (old) open(i === steps.length - 1 ? '정리하기 ▶' : undefined);
    }
    function askIt(s, old) {
      let miss = 0; const all = s.keep ? s.keep : shuffle([s.a, ...s.bad], rng), g = mk('div', 'ls-opts'), made = []; g.style.setProperty('--k', all.length === 2 && cols(all) === 2 ? 2 : cols(all)); g.style.setProperty('--w', wordW(all)); act.append(g);
      for (const c of all) { const b = mk('button', 'ls-opt', rich(c)); b.type = 'button'; made.push([b, c]); g.append(b); b.onclick = () => {
        if (b.disabled) return; const ok = c === s.a; if (!ok) { miss++; b.disabled = true; b.classList.add('no'); sfx('wrong'); if (miss >= Math.min(2, all.length - 1)) return over(false); const t = s.h || RETRY[miss % RETRY.length]; tell(`💡 ${t}`); say(t); return; } over(true);
      }; }
      const over = (ok) => { for (const [b, c] of made) { b.disabled = true; if (c === s.a) b.classList.add('yes'); } if (ok) { sfx('correct'); cheer(); if (!miss && !old) right++; } const t = ok ? `${miss ? '맞았어!' : PRAISE[Math.floor(rng() * PRAISE.length)]}${s.x ? ` ${s.x}` : ''}` : `정답은 *${s.a}*. ${s.x || ''}`; tell(t, ok ? 'good' : 'tell'); say(t); if (s.xv) { pic.innerHTML = `<div class="vz-box">${pics(s.xv)}</div>`; } open(i === steps.length - 1 ? '정리하기 ▶' : undefined); }; if (old) open(i === steps.length - 1 ? '정리하기 ▶' : undefined);
    }
    function notes() {
      quiet(); if (tool) { tool.off(); tool = null; } i = steps.length; $('.ls-bar i').style.width = '100%'; hint.className = 'ls-hint hidden'; act.innerHTML = ''; back.classList.add('off'); bub.innerHTML = talk('다 배웠어! 오늘 배운 것을 공책에 적어 둘게.'); pic.innerHTML = noteHtml(L); say(`오늘 배운 것! ${L.note.join('\n')}`); next.classList.remove('hidden'); next.disabled = false; next.textContent = '다 배웠어! 🎉'; cheer(); sfx('levelup');
    }
    next.onclick = () => { if (next.disabled) return; sfx('tap'); if (i >= steps.length) return end({ done: true, at: 0 }); if (i === steps.length - 1) notes(); else show(i + 1); };
    back.onclick = () => { if (i > 0) { sfx('tap'); show(Math.min(i, steps.length) - 1); } }; $('.ls-x').onclick = () => { sfx('tap'); end({ done: false }); }; $('.ls-hear').onclick = () => { sfx('tap'); clearTimeout(timer); opt.speak(speakable(said)); };
    vo.onclick = () => { if (opt.setVoice) opt.setVoice(!opt.voice()); voice(); quiet(); if (opt.voice()) opt.speak(speakable(said)); }; voice(); show(i); if (opt.warm) opt.warm([...steps.flatMap((s) => [s.ask || s.say, s.ok, s.h, s.x]), ...L.note].filter(Boolean).map((t) => speakable(t)));
    root._t = { step: () => i, tool: () => tool, steps, next };      // 시험용
  });
}
export const noteHtml = (L) => `<div class="ls-note"><h3>📒 ${rich(L.title)}</h3><ul>${L.note.map((n) => `<li>${talk(n)}</li>`).join('')}</ul>${L.nv ? pics(L.nv) : ''}</div>`;
