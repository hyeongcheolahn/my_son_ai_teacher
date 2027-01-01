// 부모 화면 '한눈에'의 읽어 주는 목소리 칸(stages.js가 부른다): 어떤 목소리로 읽을지, 들어 보기, 휴대폰이 그 자리에서 만드는 목소리 받기·시험·지우기
import * as voice from './voice.js';
import { sfx } from './audio.js';
import { speakable } from './teach.js';

export const SAMPLE = '안녕! 오늘은 무엇을 배워 볼까? 사과 7개 가운데 3개를 먹으면 몇 개가 남을까?';
const call = (name) => { const c = name.charCodeAt(name.length - 1) - 0xac00; return `${name}${c >= 0 && c < 11172 && c % 28 ? '아' : '야'}`; };
const COPY = {
  none: '수업과 자주 나오는 말은 이미 담겨 있어요. 아이 이름이 들어간 말과 새로 나오는 문제까지 같은 목소리로 읽게 하려면, 목소리 파일을 한 번 받아 주세요.<br><b>약 160MB</b>라서 와이파이에서 받는 게 좋아요.',
  get: '받는 동안 화면을 켜 두세요. 앱을 닫거나 끊겨도 받은 데부터 이어서 받을 수 있어요.', test: '다 받았어요! 이 휴대폰에서 잘 되는지 한마디 만들어 보고 있어요.',
  on: '아이 이름과 새로 나오는 문제까지 모두 같은 목소리로 읽어요. 말과 소리는 휴대폰 밖으로 나가지 않아요.', off: '지금은 꺼 두었어요. 이름이 들어간 말과 새 문제는 휴대폰 목소리로 읽어요.',
  slow: '이 휴대폰에서는 목소리를 만드는 데 시간이 오래 걸려서 쓰지 않기로 했어요. 미리 담아 둔 말은 그대로 사람 같은 목소리로 읽어요. 받은 파일은 지워도 괜찮아요.', weak: '목소리를 만들다가 앱이 꺼진 일이 있어서 꺼 두었어요. 미리 담아 둔 말은 그대로 사람 같은 목소리로 읽어요.',
};
let lib = null, box = null, job = null, tip = '', have = 0, busy = false;      // job: 받는 중 { ctl, step, f }. 화면을 닫아도 앱이 켜져 있으면 이어서 받는다
const bar = () => { const i = box && box.querySelector('.vk-bar i'); if (i && job) { i.style.width = `${job.f * 100}%`; box.querySelector('.vk-n').textContent = job.step === 'get' ? `${Math.floor(job.f * 100)}% (${Math.round(job.f * lib.BYTES / 1e6)}MB)` : '시험하는 중…'; } };

function part() {
  if (voice.kind() !== 'human' || !lib || !lib.can()) return ''; const n = lib.note(), full = have >= lib.BYTES, st = job ? job.step : !have ? 'none' : !full ? 'part' : n.why || (n.ok ? (n.on ? 'on' : 'off') : 'again'), b = (c, t) => `<button class="${c}">${t}</button>`, no = b('vk-del vk-no', '지우기');
  const text = COPY[st] || (st === 'part' ? `${Math.floor(have / lib.BYTES * 100)}%까지 받아 두었어요. 이어서 받으면 돼요.` : '파일은 다 받았어요. 이 휴대폰에서 잘 되는지 시험해 보면 끝나요.');
  return `<div class="vk-box"><h4>모든 말을 같은 목소리로${st === 'on' ? ' <em>켜짐</em>' : ''}</h4><p>${text}</p>${tip ? `<p class="vk-tip">${tip}</p>` : ''}${job ? `<div class="vk-bar"><i></i></div><div class="vk-row"><span class="vk-n"></span>${job.step === 'get' ? b('vk-stop vk-no', '잠깐 멈추기') : ''}</div>`
    : `<div class="vk-row">${{ none: b('vk-get', '받기'), part: b('vk-get', '이어서 받기') + no, again: b('vk-get', '시험해 보기') + no, slow: b('vk-get vk-no', '다시 시험하기') + no, weak: b('vk-on vk-no', '다시 켜기') + no, off: b('vk-on', '켜기') + no, on: b('vk-off vk-no', '끄기') + no }[st]}</div>`}</div>`;
}
function paint(g) {
  const el = box; if (!el || !el.isConnected) return; const kind = voice.kind(), all = lib && lib.can() && lib.note().on;
  el.innerHTML = `<label>목소리</label><div class="pv-seg vk-kind">${[['human', '사람 같은 목소리'], ['phone', '휴대폰 목소리']].map(([v, t]) => `<button data-v="${v}" class="${v === kind ? 'on' : ''}">${t}</button>`).join('')}</div>
    <button class="pv-go vk-try"${busy ? ' disabled' : ''}>${busy ? '잠깐만요…' : '🔊 들어 보기'}</button>${part()}${kind === 'human' ? '<p class="vk-by">사람 같은 목소리는 실제 사람이 아니라 AI가 만든 목소리예요. (Supertone의 Supertonic 3)</p>' : ''}`; bar();
  const on = (s, fn) => el.querySelectorAll(s).forEach((b) => { b.onclick = () => { sfx.tap(); fn(b); }; }), again = async () => { have = lib ? await lib.held() : 0; paint(g); };
  const hear = async (t, alt = '') => { const r = await voice.say(speakable(t), 'ko-KR', alt && speakable(alt)); tip = r === 'phone' && voice.kind() === 'human' ? '지금은 소리를 가져오지 못해서 휴대폰 목소리로 읽었어요. 인터넷을 확인해 주세요.' : ''; if (tip) paint(g); };
  on('.vk-kind button', (b) => { voice.setKind(b.dataset.v); tip = ''; paint(g); hear(SAMPLE); });
  on('.vk-try', async () => { if (kind === 'human' && all) { busy = true; paint(g); await lib.join(); busy = false; paint(g); hear(`${call(g.kidName())}, 안녕! 이제 네 이름도 부를 수 있어. ${SAMPLE.slice(4)}`, SAMPLE); } else hear(SAMPLE); });
  on('.vk-get', () => {
    const ctl = new AbortController(); job = { ctl, step: 'get', f: have / lib.BYTES }; tip = ''; paint(g);
    lib.setUp(ctl.signal, (step, f) => { if (!job) return; const next = job.step !== step; job.step = step; job.f = f; if (next) paint(g); else bar(); }).then((r) => { job = null; if (r.good) voice.say(lib.HELLO); }, (e) => { const s = job && job.step; job = null; tip = e && e.name === 'AbortError' ? '' : e && /Quota/.test(e.name || '') ? '휴대폰에 남은 자리가 모자라요. 자리를 비우고 이어서 받아 주세요.' : s === 'test' ? '이 휴대폰에서는 목소리를 만들지 못했어요. 앱을 닫았다가 다시 열고 한 번 더 시험해 주세요.' : '받다가 끊겼어요. 인터넷을 확인하고 이어서 받아 주세요.'; }).then(again);
  });
  on('.vk-stop', () => { if (job) job.ctl.abort(); }); on('.vk-off', () => { voice.hush(); lib.turn(false); paint(g); }); on('.vk-on', () => { tip = ''; lib.turn(true).catch(() => {}); paint(g); });
  on('.vk-del', () => { if (!confirm('받아 둔 목소리 파일을 지울까요? 나중에 다시 받을 수 있어요.')) return; voice.hush(); lib.remove().catch(() => {}).then(again); });
}
export async function voiceCard(el, g) { box = el; tip = ''; paint(g); if (!lib) lib = await import('./voicebox.js').catch(() => null); if (lib) have = await lib.held(); if (box === el) paint(g); }
