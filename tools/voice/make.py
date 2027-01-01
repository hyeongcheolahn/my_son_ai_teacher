#!/usr/bin/env python3
"""사람 같은 목소리로 읽은 소리를 만들어 앱의 voice/ 폴더에 담는다.

  python3 -m venv 어딘가 && 어딘가/bin/pip install numpy scipy openvino      (시스템에 libopus0, npm도 있어야 한다)
  node tools/voice/list.mjs                          읽을 문장 고르기 → out/list.json
  어딘가/bin/python tools/voice/make.py [make|pack]   make: 모자란 것만 만들고 묶기(그냥 쓰면 이것), pack: 만들어 둔 것을 묶기만

voice/ 에 이미 있는 소리는 그대로 쓰고, 목록에 새로 생긴 문장만 만든다. 만드는 도중에 멈춰도 다음에 이어서 한다(out/clips/).
목소리 모델은 Supertone의 Supertonic 3(OpenRAIL-M). src/data/voiceparts.js에 적힌 파일을 npm에서 받아 지문(sha256)을 확인하고 쓴다.
"""
import base64, ctypes as C, glob, hashlib, json, os, re, shutil, struct, subprocess, sys, tarfile, time, zlib
from multiprocessing import Process, Queue
from unicodedata import normalize
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(os.path.dirname(HERE)); OUT = os.environ.get('VOICE_WORK', HERE + '/out'); CLIPS = OUT + '/clips/'; MODEL = OUT + '/model/'
VOICE = 1                                  # 밝은 여자 목소리(모델에 들어 있는 열 가지 가운데 하나)
SPEED = {'ko': 0.84, 'en': 0.86}           # 아이가 따라 듣기 좋은 빠르기: 1초에 다섯 글자쯤
RATE = {'fine': 20000, 'plain': 16000}     # 소리를 눌러 담는 크기(초당 비트)
SEEDS = json.load(open(HERE + '/seeds.json', encoding='utf-8')) if os.path.exists(HERE + '/seeds.json') else {}      # 한 글자짜리 말은 만들 때마다 또렷함이 달라서, 여러 번 만들어 보고 가장 또렷했던 씨앗을 적어 두었다
PACK = 80000                               # 묶음 하나의 크기(바이트). 휴대폰은 필요한 묶음만 받는다


# ---- 목소리 모델 받기 ----
def fetch():
    js = open(APP + '/src/data/voiceparts.js', encoding='utf-8').read(); files = {m[1]: re.findall(r"\['(@[^']+)', (\d+), '([^']+)'\]", m[2]) for m in re.finditer(r"'([\w.]+)': \[\n(.*?)\n  \],", js, re.S)}
    os.makedirs(MODEL, exist_ok=True); tars = {}
    for f, parts in files.items():
        if not parts or (os.path.exists(MODEL + f) and os.path.getsize(MODEL + f) == sum(int(n) for _, n, _ in parts)): continue
        data = b''
        for path, n, sha in parts:
            pkg, inner = re.match(r'(@[^/]+/[^/]+)/(.+)', path).groups()
            if pkg not in tars: d = OUT + '/npm'; os.makedirs(d, exist_ok=True); name = subprocess.run(['npm', 'pack', '--silent', pkg], cwd=d, capture_output=True, text=True, check=True).stdout.strip().split('\n')[-1]; tars[pkg] = tarfile.open(f'{d}/{name}')
            t = tars[pkg].extractfile('package/' + inner).read(); b = base64.b64decode(t[t.index(b'"') + 1:t.rindex(b'"')], validate=True)
            assert len(b) == int(n) and base64.b64encode(hashlib.sha256(b).digest()).decode() == sha, path; data += b
        open(MODEL + f + '.tmp', 'wb').write(data); os.replace(MODEL + f + '.tmp', MODEL + f); print('받음', f, len(data), flush=True)


# ---- 글을 소리로 ----
class Net:
    def __init__(s, f, n): import openvino as ov; c = ov.Core(); s.q = c.compile_model(c.read_model(MODEL + f + '.onnx'), 'CPU', {'INFERENCE_NUM_THREADS': n, 'NUM_STREAMS': 1, 'PERFORMANCE_HINT': 'LATENCY', 'ENABLE_CPU_PINNING': False}).create_infer_request()
    def __call__(s, **x): s.q.infer({k: np.ascontiguousarray(v) for k, v in x.items()}); return s.q.get_output_tensor(0).data.copy()
class Voice:
    SR = 44100; HOP = 3072
    def __init__(s, threads=1):
        s.dur, s.text, s.step, s.wave = (Net(f, threads) for f in ('duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder')); s.ix = np.fromfile(MODEL + 'unicode_indexer.bin', '<i4'); b = open(MODEL + 'voice.bin', 'rb').read()
        n, a, c, _, d, e = struct.unpack('<6q', b[:48]); f = np.frombuffer(b[48:], '<f4'); s.ttl = f[:n * a * c].reshape(n, a, c)[VOICE:VOICE + 1]; s.sdp = f[n * a * c:].reshape(n, d, e)[VOICE:VOICE + 1]
    def ids(s, t, lang): t = re.sub(r'\s+', ' ', re.sub(r" ([,.!?;:'])", r'\1', normalize('NFKD', t))).strip(); t = t if re.search(r"[.!?;:,'\"]$", t) else t + '.'; return s.ix[np.array([ord(c) for c in f'<{lang}>{t}</{lang}>'], np.uint16)]
    def many(s, items, steps):                     # [(언어, 글, 빠르기, 씨앗)] → 소리들
        xs = [s.ids(t, l) for l, t, _, _ in items]; B = len(xs); up = lambda n: (n + 7) // 8 * 8; n = up(max(map(len, xs))); ids = np.zeros((B, n), np.int64); tm = np.zeros((B, 1, n), np.float32); ttl, sdp = (np.repeat(a, B, 0) for a in (s.ttl, s.sdp))      # 길이를 여덟 칸씩 맞추면 계산기가 준비를 덜 한다
        for i, x in enumerate(xs): ids[i, :len(x)] = x; tm[i, 0, :len(x)] = 1
        N = [int(float(d) / x[2] * s.SR) for d, x in zip(s.dur(text_ids=ids, style_dp=sdp, text_mask=tm).reshape(-1), items)]; K = [(m + s.HOP - 1) // s.HOP for m in N]; T = up(max(K)); lm = np.zeros((B, 1, T), np.float32); z = np.zeros((B, 144, T), np.float32)
        for i, k in enumerate(K): lm[i, 0, :k] = 1; z[i, :, :k] = np.random.default_rng(items[i][3]).standard_normal((144, k))
        emb = s.text(text_ids=ids, style_ttl=ttl, text_mask=tm)
        for i in range(steps): z = s.step(noisy_latent=z, text_emb=emb, style_ttl=ttl, text_mask=tm, latent_mask=lm, current_step=np.full(B, i, np.float32), total_step=np.full(B, steps, np.float32))
        w = s.wave(latent=z).reshape(B, -1); return [w[i, :m] for i, m in enumerate(N)]
    def lines(s, todo, steps, crowd=8):            # [(토막들, 씨앗)] → 다 된 것부터 (몇 번째, 소리). 우리말과 영어가 섞인 문장은 토막마다 그 나라 말로 읽어 잇는다. 길이가 비슷한 토막을 여러 개씩(crowd) 한꺼번에 만들면 하나씩보다 훨씬 빠르다
        bits = sorted(((i, j, l, t) for i, (runs, _) in enumerate(todo) for j, (l, t) in enumerate(runs)), key=lambda b: size(b[3]) * (1 if b[2] == 'ko' else 0.4))
        gap = lambda runs, j: [np.zeros(int(s.SR * (0.16 if runs[j - 1][1][-1] == ',' else 0.05)), np.float32)] if j else []; got = {}; left = [len(runs) for runs, _ in todo]
        for k in range(0, len(bits), crowd):
            part = bits[k:k + crowd]
            for (i, j, _, _), w in zip(part, s.many([(l, t, SPEED[l] * pace(t), SEEDS.get(f'{l}:{t}', todo[i][1] + j)) for i, j, l, t in part], steps)):
                got[i, j] = level(trim(w)); left[i] -= 1; runs = todo[i][0]
                if not left[i]: yield i, np.concatenate([x for q in range(len(runs)) for x in gap(runs, q) + [got.pop((i, q))]])
    def line(s, runs, steps, seed): return next(s.lines([(runs, seed)], steps))[1]
def size(t): return len(re.sub(r'[^가-힣A-Za-z]', '', t))
def pace(t): n = size(t); return 0.9 if n <= 3 else 0.95 if n <= 6 else 1      # 짧은 말은 조금 천천히
def power(w, h): n = max(1, len(w) // h); return np.sqrt((w[:n * h].reshape(n, h) ** 2).mean(1)) if len(w) >= h else np.array([np.sqrt((w ** 2).mean())])
def trim(w, sr=44100):                             # 앞뒤의 조용한 곳을 자른다
    h = sr // 100; r = power(w, h); on = np.where(r > max(0.0042, r.max() * 0.03))[0]
    if len(w) < 3 * h or not len(on): return w
    a = max(0, on[0] - 3) * h; b = min(len(w) // h, on[-1] + 9) * h; w = w[a:b].copy(); f, g = int(sr * 0.012), int(sr * 0.05); w[:f] *= np.linspace(0, 1, f); w[-g:] *= np.linspace(1, 0, g); return w
def level(w, sr=44100, want=0.115, top=0.93, knee=0.7):      # 문장마다 크기를 똑같이. 튀어나온 곳만 부드럽게 누른다
    r = power(w, sr // 20); v = r[r > r.max() * 0.18]; w = w * (want / max(1e-4, np.sqrt((v ** 2).mean()))); a = np.abs(w)
    return np.sign(w) * np.where(a > knee, knee + (top - knee) * np.tanh((a - knee) / (top - knee)), a) if a.max() > top else w


# ---- 눌러 담기: Opus 조각(20ms)마다 앞에 길이 한 바이트(255가 넘으면 두 바이트) ----
class Squeeze:
    def __init__(s, rate):
        s.lib = L = C.CDLL('libopus.so.0'); L.opus_encoder_create.restype = C.c_void_p; L.opus_encoder_ctl.argtypes = [C.c_void_p]; L.opus_encode_float.argtypes = [C.c_void_p, C.POINTER(C.c_float), C.c_int, C.c_char_p, C.c_int]
        e = C.c_int(); s.e = C.c_void_p(L.opus_encoder_create(48000, 1, 2049, C.byref(e))); assert e.value == 0; s.buf = C.create_string_buffer(4000)
        for k, v in ((4002, rate), (4006, 1), (4010, 10), (4024, 3001)): L.opus_encoder_ctl(s.e, C.c_int(k), C.c_int(v))
    def __call__(s, w):
        s.lib.opus_encoder_ctl(s.e, C.c_int(4028)); w = np.concatenate([w, np.zeros(312 + 960, np.float32)]).astype(np.float32); out = bytearray(); n = 0
        for i in range(0, len(w) - 959, 960): k = s.lib.opus_encode_float(s.e, w[i:i + 960].ctypes.data_as(C.POINTER(C.c_float)), 960, s.buf, 4000); assert k > 0; out += bytes([k]) if k < 255 else bytes([255, k - 255]); out += s.buf.raw[:k]; n += 1
        return bytes(out), n


# ---- 만들어 둔 것 ----
def made():                                        # out/clips/ 에 있는 것. 나중에 다시 만든 것이 앞선 것을 덮는다
    d = {}
    for f in sorted(glob.glob(CLIPS + '*.jsonl')):
        for l in open(f, encoding='utf-8'):
            try: x = json.loads(l); d[x['k']] = (f[:-6] + '.dat', x['o'], x['b'])
            except ValueError: pass                # 쓰다가 멈춘 줄
    return d
b36 = lambda s: int(s, 36) % (1 << 40)
def packed():                                      # voice/ 에 이미 담긴 것: 이름표 → (파일, 자리, 크기)
    d = {}
    for f in glob.glob(APP + '/voice/i-*.bin'):
        b = open(f, 'rb').read(); np_, nc = struct.unpack('<HI', b[4:10]); at = 10 + np_ * 7
        for p in range(np_):
            name, k = b[10 + p * 7:15 + p * 7].hex(), struct.unpack('<H', b[15 + p * 7:17 + p * 7])[0]; o = 0
            for _ in range(k): t = int.from_bytes(b[at:at + 5], 'little'); n = struct.unpack('<H', b[at + 5:at + 7])[0]; d[t] = (f'{APP}/voice/p/{name}.bin', o, n); o += n; at += 7
    return d
def keeper(i, q):                                  # 만든 소리를 받아 눌러 담고 적어 둔다
    from scipy.signal import resample_poly
    os.nice(19); z = {k: Squeeze(r) for k, r in RATE.items()}; name = f'{CLIPS}{int(time.time())}_{i}'; dat = open(name + '.dat', 'ab'); ix = open(name + '.jsonl', 'a', encoding='utf-8')
    for k, runs, steps, w in iter(q.get, None): b, n = z['fine' if steps > 6 else 'plain'](resample_poly(w, 160, 147).astype(np.float32)); o = dat.tell(); dat.write(b); dat.flush(); ix.write(json.dumps({'k': k, 'o': o, 'b': len(b), 'n': n, 'r': runs}, ensure_ascii=False) + '\n'); ix.flush()
def make(P, crowd=32, lot=256):
    fetch(); os.makedirs(CLIPS, exist_ok=True); have, old = made(), packed(); todo = [x for x in P if x[0] not in have and b36(x[0]) not in old]; print(f'목록 {len(P)}문장, 새로 만들 것 {len(todo)}', flush=True)
    if not todo: return
    q = Queue(200); ps = [Process(target=keeper, args=(i, q)) for i in range(2)]; [p.start() for p in ps]; os.nice(19); v = Voice(os.cpu_count() or 1); t0 = time.time(); sec = 0
    for a in range(0, len(todo), lot):
        for steps in {x[3] for x in todo[a:a + lot]}:
            part = [x for x in todo[a:a + lot] if x[3] == steps]
            for i, w in v.lines([(x[2], zlib.crc32(x[0].encode()) % 100000) for x in part], steps, crowd): q.put((part[i][0], part[i][2], steps, w)); sec += len(w) / v.SR
        print(f'{min(a + lot, len(todo))}/{len(todo)} {sec / 60:.0f}분, 실시간의 {sec / (time.time() - t0):.1f}배', flush=True)
    [q.put(None) for _ in ps]; [p.join() for p in ps]; assert all(p.exitcode == 0 for p in ps)


# ---- 앱이 받을 묶음으로: voice/p/*.bin(문장 소리를 차례로 이은 것), voice/i-*.bin(목록) ----
#   목록: 'PV1\n' 묶음 수(2) 문장 수(4) | 묶음마다 이름(5) 문장 수(2) | 문장마다 이름표(5) 크기(2)
def pack(P):
    have, old = made(), packed(); group = {}; seen = set(); fh = {}
    for k, g, _, _ in P:
        t = b36(k); at = have.get(k) or old.get(t)
        if at and t not in seen: seen.add(t); group.setdefault(g, []).append((t, at))
    def take(at): f, o, n = at; h = fh.get(f) or fh.setdefault(f, open(f, 'rb')); h.seek(o); return h.read(n)
    new = APP + '/voice.new'; shutil.rmtree(new, ignore_errors=True); os.makedirs(new + '/p'); head = body = b''; packs = clips = size = 0
    def close(cur): nonlocal head, body, packs, clips, size; d = b''.join(take(at) for _, at in cur); name = hashlib.sha256(d).digest()[:5]; open(f'{new}/p/{name.hex()}.bin', 'wb').write(d); head += name + struct.pack('<H', len(cur)); body += b''.join(t.to_bytes(5, 'little') + struct.pack('<H', at[2]) for t, at in cur); packs += 1; clips += len(cur); size += len(d)
    for l in group.values():
        total = sum(at[2] for _, at in l); part = total / max(1, round(total / PACK)); cur = []; n = 0
        for t, at in l:
            cur.append((t, at)); n += at[2]
            if n >= part - 1: close(cur); cur = []; n = 0
        if cur: close(cur)
    ix = b'PV1\n' + struct.pack('<HI', packs, clips) + head + body; name = f'i-{hashlib.sha256(ix).hexdigest()[:8]}.bin'; open(f'{new}/{name}', 'wb').write(ix); [h.close() for h in fh.values()]
    for f in ('README.md',): os.path.exists(f'{APP}/voice/{f}') and shutil.copy(f'{APP}/voice/{f}', new)
    shutil.rmtree(APP + '/voice', ignore_errors=True); os.rename(new, APP + '/voice'); s = open(APP + '/src/voice.js', encoding='utf-8').read(); open(APP + '/src/voice.js', 'w', encoding='utf-8').write(re.sub(r'voice/i-[0-9a-f]+\.bin', 'voice/' + name, s))
    print(f'묶음 {packs}개, 문장 {clips}개(목록 {len(P)}개), {size / 1e6:.1f}MB, 목록 파일 {len(ix) / 1000:.0f}KB {name}')


if __name__ == '__main__':
    P = json.load(open(HERE + '/out/list.json', encoding='utf-8')); what = sys.argv[1] if len(sys.argv) > 1 else 'make'
    if what == 'make': make(P)
    pack(P)
