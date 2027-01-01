# 다른 사람이 만든 부품

손대지 않고 그대로 넣어 둔 파일들이에요. 고칠 일이 있으면 새 버전으로 통째로 바꿉니다.

| 파일 | 무엇 | 나온 곳 | 이용 조건 |
|---|---|---|---|
| `opus-decoder.min.js` | 눌러 담은 목소리(Opus)를 푸는 부품 | [opus-decoder 0.7.12](https://github.com/eshaz/wasm-audio-decoders), © Ethan Halsall. 안에 든 [libopus](https://opus-codec.org/license/)는 © Xiph.Org 외 | MIT / BSD |
| `ort.js`, `ort-wasm.js` | 휴대폰이 그 자리에서 목소리를 만들 때 쓰는 계산기. `ort.wasm.min.mjs`와 `ort-wasm-simd-threaded.mjs`의 이름만 바꾸고 맨 끝의 소스맵 줄을 뺐어요. 짝이 되는 `.wasm`(15MB)은 부모가 설정에서 받을 때 함께 받아요(`src/data/voiceparts.js`) | [onnxruntime-web 1.31.1](https://github.com/microsoft/onnxruntime), © Microsoft Corporation | MIT |

이용 조건 원문은 `LICENSES.txt`에 있어요.
