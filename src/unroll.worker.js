// 화면이 멈추지 않도록 자르고 펴는 계산은 따로 돌린다
import { cut, ball } from './cut.js';
import { unroll } from './unroll.js';

onmessage = ({ data: { id, paths } }) => {
  const pieces = cut(paths, ball()).map((p) => ({ ...p, ...unroll(p) }));
  postMessage({ id, pieces });
};
