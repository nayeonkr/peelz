// 귤 생김새. 색은 [밝은 곳, 진한 곳, 꼭지 둘레] (sRGB), 나머지는 0~1 안팎의 세기.
// pore: 1 단위 길이에 들어가는 무늬 수(클수록 촘촘), bump: 오돌토돌, gloss: 윤기, lump: 울퉁불퉁, squash: 납작한 정도,
// neck: 꼭지 쪽이 솟은 정도, spots: 흠집, green: 덜 익은 초록, pleat: 꼭지 둘레 주름, calyx: 별 모양 꼭지(0 이면 떨어진 자국만)
export const looks = {
  jeju: { name: '갓 딴 제주귤', colors: ['#f99a10', '#f07e04', '#f0a020'], pore: 1.25, bump: 0.9, gloss: 0.55, lump: 0.9, squash: 0.19, neck: 0.3, spots: 0.25, green: 0.1, pleat: 0.6, calyx: 1 },
  field: { name: '초록이 남은 노지귤', colors: ['#f89c12', '#ee8006', '#dca01c'], pore: 1.15, bump: 1.1, gloss: 0.4, lump: 1.4, squash: 0.17, neck: 0.45, spots: 0.8, green: 0.72, pleat: 0.9, calyx: 1 },
  ripe: { name: '푹 익은 진한귤', colors: ['#f47a08', '#e65c02', '#f07c0a'], pore: 1.35, bump: 0.8, gloss: 0.85, lump: 0.9, squash: 0.24, neck: 0.1, spots: 0.15, green: 0, pleat: 0.6, calyx: 1 },
  halla: { name: '울퉁불퉁 한라봉', colors: ['#f9a01c', '#f1860a', '#f2a024'], pore: 0.85, bump: 1.5, gloss: 0.45, lump: 2, squash: 0.04, neck: 4.2, spots: 0.3, green: 0, pleat: 1.5, calyx: 1 },
  house: { name: '반질반질 하우스귤', colors: ['#f99208', '#f27402', '#f99c12'], pore: 1.35, bump: 0.75, gloss: 0.85, lump: 0.7, squash: 0.2, neck: 0.15, spots: 0.08, green: 0, pleat: 0.5, calyx: 1 },
  early: { name: '바로 딴 조생귤', colors: ['#f89a0a', '#ef7a02', '#f2a614'], pore: 1.25, bump: 1, gloss: 0.55, lump: 1.3, squash: 0.18, neck: 0.4, spots: 0.35, green: 0.12, pleat: 0.9, calyx: 1 },
  ugly: { name: '껍질 들뜬 못난이귤', colors: ['#f6960e', '#e87604', '#e69a1a'], pore: 1.05, bump: 1.4, gloss: 0.35, lump: 3, squash: 0.2, neck: 1.1, spots: 1, green: 0.1, pleat: 1.8, calyx: 1 },
  mottled: { name: '초록 얼룩 극조생귤', colors: ['#f8a40c', '#f08a04', '#d4a81e'], pore: 1.25, bump: 1, gloss: 0.5, lump: 1.2, squash: 0.19, neck: 0.3, spots: 0.5, green: 1, pleat: 0.8, calyx: 1 },
  cheon: { name: '납작한 천혜향', colors: ['#f88e08', '#ec7002', '#f49010'], pore: 1.6, bump: 0.7, gloss: 0.6, lump: 1, squash: 0.29, neck: 0, spots: 0.45, green: 0.05, pleat: 0.35, calyx: 0 },
  red: { name: '붉은 레드향', colors: ['#f26c04', '#de4a02', '#ee6c08'], pore: 1.15, bump: 1.2, gloss: 0.7, lump: 1.8, squash: 0.24, neck: 0.6, spots: 0.3, green: 0, pleat: 1.4, calyx: 1 },
};
export const LOOK = 'field'; // 처음 들어왔을 때의 귤. 그다음부터는 고른 귤을 기억한다
