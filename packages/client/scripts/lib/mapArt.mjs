// 맵 꾸밈 그림 (edges.png, 16×16 × 8열) — docs/ART_STYLE.md 4·6장
// 타일 위에 겹쳐 그리는 반투명 조각: 풀 가장자리, 물가, 그림자, 물 반짝임
// 칸 순서는 client/src/world/mapDressing.ts의 EDGE와 같아야 함
import { Pixels, rng } from './pixels.mjs';
import { C } from './palette.mjs';

const S = 16;

/** 90°씩 시계 방향으로 돌림 (위쪽 그림 → 오른쪽·아래·왼쪽) */
function rotate(src, turns) {
  let p = src;
  for (let t = 0; t < turns; t++) {
    const q = new Pixels(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        if (!p.data[i + 3]) continue;
        // (x, y) → (S-1-y, x)
        q.data.set(p.data.subarray(i, i + 4), (x * S + (S - 1 - y)) * 4);
      }
    p = q;
  }
  return p;
}

/** 길·광장·모래·밭 칸의 위쪽에 풀이 살짝 덮인 모양 (위쪽 칸이 풀일 때) */
function grassFringeTop() {
  const p = new Pixels(S, S);
  const rand = rng(41);
  for (let x = 0; x < S; x++) {
    // 풀 끝이 들쭉날쭉: 1~3칸
    const len = 1 + Math.floor(rand() * 2.6);
    for (let y = 0; y < len; y++) p.set(x, y, y === len - 1 ? C.grassDark : C.grass);
    // 풀 아래 그늘 한 줄 (길이 풀보다 낮아 보이게)
    p.set(x, len, '#00000022');
    if (rand() < 0.25) p.set(x, 0, C.grassLight);
  }
  return p;
}

/** 물 칸의 위쪽 물가 (위쪽 칸이 땅일 때): 젖은 그늘 + 끊긴 물거품 */
function shoreTop() {
  const p = new Pixels(S, S);
  const rand = rng(77);
  p.rect(0, 0, S, 1, '#2f6f96aa');
  p.rect(0, 1, S, 1, '#3f86b066');
  for (let x = 0; x < S; x++) if (rand() < 0.55) p.set(x, 2, '#d8f0f8cc');
  for (let x = 0; x < S; x++) if (rand() < 0.2) p.set(x, 3, '#d8f0f888');
  return p;
}

/** 나무 밑동·덤불·바위 아래 둥근 그림자 */
function blobShadow() {
  const p = new Pixels(S, S);
  for (let y = 11; y <= 15; y++)
    for (let x = 1; x < 15; x++) {
      const dx = (x + 0.5 - 8) / 7;
      const dy = (y + 0.5 - 13.5) / 2.6;
      if (dx * dx + dy * dy <= 1) p.set(x, y, C.shadow);
    }
  return p;
}

/** 건물 벽 바로 아래 칸의 그림자 (위쪽이 진하고 아래로 옅어짐) */
function wallShadow() {
  const p = new Pixels(S, S);
  p.rect(0, 0, S, 2, '#00000040');
  p.rect(0, 2, S, 2, '#00000026');
  p.rect(0, 4, S, 1, '#00000014');
  return p;
}

/** 물 반짝임: 작게 → 크게 */
function sparkle(big) {
  const p = new Pixels(S, S);
  const c = '#f2fbffee';
  p.set(8, 8, '#ffffff');
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    p.set(8 + dx, 8 + dy, c);
  if (big)
    for (const [dx, dy] of [
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ])
      p.set(8 + dx, 8 + dy, '#cfeef8aa');
  return p;
}

/**
 * edges.png 칸 순서:
 * 0~3 풀 가장자리 (위·오른쪽·아래·왼쪽 칸이 풀), 4~7 물가 (같은 순서),
 * 8 둥근 그림자, 9 벽 그림자, 10·11 물 반짝임 (작게·크게)
 */
export function buildEdgeSheet() {
  const frames = [];
  const fringe = grassFringeTop();
  const shore = shoreTop();
  for (let t = 0; t < 4; t++) frames.push(rotate(fringe, t));
  for (let t = 0; t < 4; t++) frames.push(rotate(shore, t));
  frames.push(blobShadow(), wallShadow(), sparkle(false), sparkle(true));
  const cols = 8;
  const sheet = new Pixels(S * cols, S * Math.ceil(frames.length / cols));
  frames.forEach((f, i) => sheet.blit(f, (i % cols) * S, Math.floor(i / cols) * S));
  return sheet;
}
