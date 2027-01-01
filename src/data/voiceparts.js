// 휴대폰이 그 자리에서 목소리를 만들 때 쓰는 파일들(voicebox.js). [주소, 크기, 지문] – 받은 것이 지문과 다르면 쓰지 않는다
//   목소리 모델: Supertone Supertonic 3 (OpenRAIL-M), npm의 @3sln/donki-lle-voice-multi 묶음에 든 그대로. 계산기: Microsoft ONNX Runtime Web (MIT)
export const SOURCES = ['https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/'];
export const FILES = {
  'duration_predictor.onnx': [
    ['@3sln/donki-lle-voice-multi@0.1.1/c/000.js', 3700147, 'w+uRQU1f+KeiObf+njTn4r+KgUDYN1/7FHGLHGOTJds='],
  ],
  'text_encoder.onnx': [
    ['@3sln/donki-lle-voice-multi@0.1.1/c/001.js', 9437184, 'pVpVzpWnGPkdEYDz563rvSqnfuGbMpOb5ippSALfSw0='],
    ['@3sln/donki-lle-voice-multi@0.1.1/c/002.js', 9437184, 'MHirsopdI76ashBnAkpa7zuVVK/ofZzECfSGgkaiWmM='],
    ['@3sln/donki-lle-voice-multi@0.1.1/c/003.js', 9437184, 'PBwSCPrDwACxk/Prqy89/QjV/G0m1vKA3iCg6DEDOO8='],
    ['@3sln/donki-lle-voice-multi@0.1.1/c/004.js', 8104598, 'JXWSCI0P3BuyGW2ScVw7dw/oFdniqYSRdxhvmuH6xZY='],
  ],
  'vector_estimator.onnx': [
    ['@3sln/donki-lle-voice-multi@0.1.1/c/005.js', 9437184, 'KxCJA00Zqsqq4keb1i3jSPBn8wzzz9N8nXs1Q42MEpc='],
    ['@3sln/donki-lle-voice-multi@0.1.1/c/006.js', 9437184, 'sTiDQwuVY+u3XztQzluCvI1m+nOZTSCmvCmMmZ50lAE='],
    ['@3sln/donki-lle-voice-multi@0.1.1/c/007.js', 9437184, 'o6DRATrX/gphbqLRAWkF+2DgoUNsX03VA4/sJz71HL8='],
    ['@3sln/donki-lle-voice-multi-2@0.1.1/c/000.js', 9437184, 'BR+WeY+dmlrsaMcjbtKQQ8cbkj9XRYTFR5aouLUKtr4='],
    ['@3sln/donki-lle-voice-multi-2@0.1.1/c/001.js', 9437184, 'neu2K9f25TrqKdHbXZYE2NZaW5VhQNAGReJscOKY3QA='],
    ['@3sln/donki-lle-voice-multi-2@0.1.1/c/002.js', 9437184, 'LWjcmNJ5aNFz7xFQM37rBVNpm+NoTkZTiBJT+oni7eg='],
    ['@3sln/donki-lle-voice-multi-2@0.1.1/c/003.js', 9437184, 'zXQf00cHshLB5sQhH/rBAuW+o5xFvcgGRWpKNsFlkp0='],
    ['@3sln/donki-lle-voice-multi-2@0.1.1/c/004.js', 9437184, '0XUP4+XyltfpX+lkSJ7xIqWHof9EEBATxOIbskkfTGg='],
    ['@3sln/donki-lle-voice-multi-2@0.1.1/c/005.js', 2903361, 'NYoyzMhV3e8fkolqePsr3sebCgrD2b3zfXLAAMIEenQ='],
  ],
  'vocoder.onnx': [
    ['@3sln/donki-lle-voice-multi-2@0.1.1/c/006.js', 9437184, 'vm5zWTRDMJHq1Jsof9s4uwos30r750zTQUqc/Ca7lTs='],
    ['@3sln/donki-lle-voice-multi-2@0.1.1/c/007.js', 9437184, 'X2xiDoe0S9EqAaSzumObNaMkkVV/xeyAHO7EPaVJH3s='],
    ['@3sln/donki-lle-voice-multi-3@0.1.1/c/000.js', 7116705, 'yW0+YHwYAh/aXrILl31gUtO/mN4L0cw0Lcz7//Kln6g='],
  ],
  'unicode_indexer.bin': [
    ['@3sln/donki-lle-voice-multi-3@0.1.1/c/002.js', 262144, 'hALKSOUYmolQE4WAsP/2TbbwcvJKwHzVS6iy+7mIOzA='],
  ],
  'voice.bin': [
    ['@3sln/donki-lle-voice-multi-3@0.1.1/c/003.js', 517168, 'Z9Ugmw7ozmx0EF/74S/mp2KK6jtLovyzCKSmeTipPOg='],
  ],
  'ort.wasm': [
    ['onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm', 14848852, 'S4hMIDsPpI0Fe+MzLGVRP/hao8W93WlGrMD6t+zaAB0='],
  ],
};
