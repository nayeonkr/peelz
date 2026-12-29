#!/bin/sh
# 사용법: npm run bake [-- horse dino]
# 동물마다 프로세스를 나눠 동시에 굽는다. PREVIEW_DIR 을 주면 미리보기 SVG 도 남긴다.
cd "$(dirname "$0")/.." || exit 1
pids=""
for a in ${*:-$(node -e "import('./tools/animals.mjs').then(m=>console.log(m.animals.map(a=>a.id).join(' ')))")}; do
  PREVIEW=${PREVIEW_DIR:+$PREVIEW_DIR/$a.svg} node tools/bake.mjs "$a" & pids="$pids $!"
done
st=0; for p in $pids; do wait "$p" || st=1; done; exit $st
