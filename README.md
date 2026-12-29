# 귤 까기 공작

3D 귤에 그려진 선을 따라 칠하고 완료를 누르면 껍질이 한 장으로 펼쳐져 동물이 되는 웹 게임.

```bash
npm install
npm run dev
```

## 구조

- `src/main.js` 화면, 입력(칼/돌리기), 진행, 펼침 연출
- `src/peel.js` 껍질 메시: 자른 선과 펼침을 계산
- `src/pose.js` 구 → 평면으로 펴지는 수식 (게임과 bake 도구가 함께 사용)
- `src/trail.js` 선 위에 연하게 덧칠한 자국
- `src/looks.js` **귤 생김새**(색, 기름샘, 윤기, 모양). `LOOK` 은 처음 보이는 귤
- `src/follow.js` 칠한 자국을 자르는 선으로 삼아 껍질 모양을 바꾸는 계산
- `src/part.js` 일부만 칠하고 깠을 때 어디가 젖혀지고 어디가 붙어 있을지 정하는 계산
- `src/free.js` **내 맘대로** 모드의 귤: 갈라진 조각들의 메시와 책상에 놓일 자리
- `src/cut.js` 아무렇게나 그은 자국대로 껍질을 조각내는 계산, `src/unroll.js` 그 조각이 펴지는 모습을 구하는 계산 (`src/unroll.worker.js` 에서 따로 돌린다)
- `src/dent.js` 귤의 울퉁불퉁한 모양
- `src/paint.js` 다 깐 뒤 화면 전체(껍질 안팎)에 그리는 그림
- `src/materials.js` 껍질·알맹이 질감, `src/sound.js` 효과음
- `tools/animals.mjs` **동물 도안**. `tools/bake.mjs` 도안을 `src/data/*.json` 으로 굽는 도구
- `tools/autoplay.js` 개발용 자동 플레이
- `tools/looks.html` 귤 생김새 비교 (개발 서버에서 열기). 귤을 추가하거나 고치면 `node tools/save-looks.mjs` 를 켜고 `/tools/looks.html?save` 를 열어 고르기 그림(`src/looks/*.webp`)을 다시 만든다
- `src/tada.js` 짠! 연출 (글자, 햇살, 종잇조각, 폴짝)
- `src/stage.js` 조명과 껍질에 비치는 창
- `tools/check-part.mjs` 일부만 칠하고 깠을 때 찢어지거나 늘어나는 곳이 없는지 검사
- `tools/check-free.mjs` 아무 선이나 그었을 때 껍질이 사라지거나 늘어나지 않는지 검사 (`node tools/check-free.mjs 20` 은 낙서 20개)
- `tools/check-unfold.mjs` 펼치는 도중 튀거나 늘어나는 곳이 없는지 검사

## 동물 추가하기

1. `tools/animals.mjs` 에 마디(위치, 반지름)를 이어 동물을 적는다. `seed` 는 비워 둔다.
2. `npm run bake -- 새동물id` — 귤 위 배치를 여러 개 시도해 가장 잘 맞는 것을 고른다.
3. 출력된 `seed` 를 도안에 적어 두면 다음부터 몇 초 만에 구워진다.

카드 목록에는 저절로 나타난다. `PREVIEW_DIR=폴더 npm run bake` 로 미리보기 SVG 를 볼 수 있다.

## 원리

뼈대를 귤 표면에 최단 경로로 얹고, 표면의 모든 점을 가장 가까운 마디에 나눠 준다.
서로 먼 마디끼리 맞닿는 경계가 칼선이 된다. 그래서 버리는 조각 없이 껍질 한 장이 그대로 동물이 된다.
펼친 모양은 원래 크기를 최대한 지키면서 가장자리만 도안의 윤곽에 맞춘 것이다.

내 맘대로 모드에는 뼈대가 없다. 껍질을 뿌리에서 끝으로 조금씩 펴 보면서, 늘어나야만 더 펴지는 곳에서는 멈춘다.
그래서 많이 가른 조각은 납작해져 떨어지고, 조금만 가른 껍질은 칼집만 벌어진 채 귤에 남는다.
