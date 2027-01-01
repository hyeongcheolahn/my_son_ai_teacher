# 목소리 만들기

수업이나 문제의 글을 고치면 그 문장은 미리 만든 소리가 없어져서 휴대폰 목소리로 읽어요(앱은 그대로 잘 돌아가요). 아래처럼 하면 **새로 생긴 문장만** 같은 목소리로 만들어 `voice/`에 더해요.

```bash
# 한 번만: 준비 (리눅스, Node.js, Python 3, libopus0)
python3 -m venv ~/voice-env && ~/voice-env/bin/pip install numpy scipy openvino

# 읽을 문장 고르기 → out/list.json  (1~2분)
node tools/voice/list.mjs

# 모자란 소리를 만들어 voice/ 에 담기
~/voice-env/bin/python tools/voice/make.py
```

- `list.mjs`: 수업, 공부방, 배틀에서 하는 정해진 말은 모두 담고, 문제·힌트·풀이는 단원마다 많이 뽑아 보고 자주 나오는 문장부터 담아요. 뒤에 숫자를 주면 문제 소리의 양을 정해요(그냥 쓰면 14시간어치).
- `make.py`: 목소리 모델(140MB쯤)을 npm에서 받아 `src/data/voiceparts.js`의 지문과 맞는지 확인하고 써요. 멈췄다가 다시 하면 이어서 해요. 끝나면 `src/voice.js`의 목록 이름도 바꿔 줘요.
- `seeds.json`: 짧은 말(가, 팔, A, B, 포켓몬 이름 …)은 만들 때마다 또렷함이 조금씩 달라요. 여러 번 만들어 받아쓰기로 견주어 보고, 가장 또렷했던 것을 다시 만들 수 있게 번호를 적어 두었어요.
- `out/`은 만드는 중인 파일이라 저장소에 올리지 않아요.
