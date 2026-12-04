// 머리 위 이름·말풍선이 서로 가리지 않게: 겹치면 위로 조금씩 올림 (가까이 선 사람끼리, 주민 옆 말풍선)
// Phaser 없이 상자(왼쪽 위 x·y, 폭·높이)로만 계산 → 시험할 수 있게

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * fixed = 움직이지 않는 상자(주민 이름표·말풍선 등), items = 차례로 놓을 상자 (앞이 먼저 자리를 차지).
 * 이미 놓인 상자와 겹치면 그 위로 올림. 돌려줌: item마다 올라간 양 (0 또는 음수, 월드 px)
 */
export function liftOverlaps(fixed: readonly Box[], items: readonly Box[], gap = 1): number[] {
  const placed: Box[] = [...fixed];
  return items.map((item) => {
    const b = { ...item };
    // 위로 올리다 또 겹치면 한 번 더 (사람이 많아도 끝나게 횟수 제한)
    for (let n = 0; n < 24; n++) {
      const hit = placed.find((p) => overlap(p, b));
      if (!hit) break;
      b.y = hit.y - b.h - gap;
    }
    placed.push(b);
    return b.y - item.y;
  });
}

/** 가운데 아래 기준(origin 0.5, 1)으로 놓인 글자·그림의 상자 */
export function boxOf(o: {
  x: number;
  y: number;
  displayWidth: number;
  displayHeight: number;
  originX: number;
  originY: number;
}): Box {
  return {
    x: o.x - o.displayWidth * o.originX,
    y: o.y - o.displayHeight * o.originY,
    w: o.displayWidth,
    h: o.displayHeight,
  };
}
