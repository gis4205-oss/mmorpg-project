// 키 큰 작물 (16×32, crops_tall.png): 자라는 중·다 자람 — src/world/tallCrops.ts 목록 순서
const leaf = '#4f9a3f';
const leafDark = '#3a7a2e';
const leafLight = '#7ccf5c';
const STAKE = '#8a6038';
const STAKE_DARK = '#6a4628';

/** 옥수수 잎: 줄기 (x, y)에서 바깥으로 휘어 내려감. dir -1 왼쪽, 1 오른쪽 */
function cornLeaf(p, x, y, dir, len) {
  for (let i = 0; i < len; i++) {
    const lx = x + dir * (i + 1);
    const ly = y + Math.floor((i * i) / 5) - (i < 2 ? 1 : 0);
    p.set(lx, ly, i < len - 1 ? leaf : leafDark);
    if (i < len - 2) p.set(lx, ly + 1, leafDark);
  }
  p.set(x + dir, y - 1, leafLight);
}

/** shape: corn·tomato, stage: 2 자라는 중 · 3 다 자람, c: { fruit, light } */
export function drawTallCrop(p, shape, stage, c) {
  const base = 29; // 줄기 밑동 줄 (칸 맨 아래는 흙 칸 아래 끝)
  if (shape === 'corn') {
    const top = stage === 3 ? 5 : 13;
    p.rect(7, top, 2, base - top + 1, leafDark);
    p.rect(7, top, 1, base - top + 1, leaf);
    const leaves =
      stage === 3
        ? [
            [25, -1, 6],
            [22, 1, 6],
            [18, -1, 6],
            [14, 1, 5],
            [10, -1, 4],
            [8, 1, 3],
          ]
        : [
            [25, -1, 4],
            [21, 1, 4],
            [17, -1, 3],
          ];
    for (const [y, d, n] of leaves) cornLeaf(p, d < 0 ? 7 : 8, y, d, n);
    if (stage === 3) {
      // 수염(꼭대기 이삭)
      p.set(7, 3, '#d8c070');
      p.set(8, 2, '#e8d488');
      p.set(6, 4, '#d8c070');
      p.set(9, 4, '#c8b060');
      p.set(8, 4, '#e8d488');
      // 알 맺은 이삭 두 개 (껍질 사이로 알이 보임)
      for (const [x, y, d] of [
        [9, 15, 1],
        [4, 19, -1],
      ]) {
        // 껍질(초록) 안에 알 — 줄기 쪽은 껍질, 바깥쪽에 알이 보임
        p.rect(x, y, 3, 6, '#8ac060');
        p.rect(x + (d > 0 ? 1 : 0), y + 1, 2, 4, c.fruit);
        p.set(x + (d > 0 ? 1 : 0), y + 1, c.light);
        p.set(x + (d > 0 ? 1 : 0), y + 3, c.light);
        p.set(x + (d > 0 ? 2 : 0), y + 5, '#6aa848');
        p.set(x + 1, y - 1, '#d8c070');
        p.set(x + 1 + d, y - 2, '#c8a858');
      }
    } else {
      p.rect(9, 17, 2, 3, '#8ac060');
      p.set(8, 12, leafLight);
    }
    return;
  }
  // 토마토: 지지대에 묶인 덩굴
  const top = stage === 3 ? 6 : 13;
  p.rect(10, top, 1, base - top + 1, STAKE);
  p.rect(11, top + 1, 1, base - top, STAKE_DARK);
  p.rect(7, top + 2, 1, base - top - 1, leafDark); // 줄기
  const clumps =
    stage === 3
      ? [
          [6, 9, 3],
          [10, 13, 3],
          [5, 16, 3.2],
          [9, 20, 3],
          [6, 24, 2.8],
        ]
      : [
          [7, 16, 2.6],
          [9, 20, 2.4],
          [6, 24, 2.4],
        ];
  for (const [x, y, r] of clumps) {
    p.circle(x, y, r, leafDark);
    p.circle(x - 0.5, y - 0.5, r - 0.9, leaf);
    p.set(Math.round(x - 1), Math.round(y - 1), leafLight);
  }
  p.rect(9, top + 3, 3, 1, '#e8dcb0'); // 묶은 끈
  p.rect(9, top + 11, 3, 1, '#e8dcb0');
  const fruits =
    stage === 3
      ? [
          [4, 12],
          [10, 16],
          [7, 19],
          [3, 21],
          [10, 25],
        ]
      : [
          [9, 22],
          [5, 25],
        ];
  for (const [x, y] of fruits) {
    const col = stage === 3 ? c.fruit : '#8cc860';
    const lit = stage === 3 ? c.light : '#b8e890';
    p.rect(x, y, 2, 2, col);
    p.set(x, y, lit);
    p.set(x + 1, y - 1, leafDark);
  }
}
