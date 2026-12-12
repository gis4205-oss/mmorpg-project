// 큰 나무 (trees.png): 맵의 나무 밑동(TREE_TRUNK) 칸마다 세우는 3칸 폭 그림.
// 한 칸 48×64 — 맨 아래 16줄이 밑동 칸, 잎 덩어리는 위로 3칸까지. 열 = 모양 4가지, 줄 = 봄·여름·가을·눈
// (client src/world/treeView.ts의 TREE_LOOKS와 같은 순서), 4번 줄의 0번 칸 = 나무 그늘, 5~8번 줄 = 같은 순서의 바람 자세
import { Pixels, ditherLevel } from './pixels.mjs';
import { TREE } from './palette.mjs';

export const TREE_W = 48;
export const TREE_H = 64;
export const TREE_VARIANTS = 4;
/** 줄 순서 — treeView.ts TREE_LOOKS */
export const TREE_LOOK_ROWS = ['spring', 'summer', 'autumn', 'snow'];
export const TREE_WIND_ROW_START = 5;

const CANOPY_H = TREE_H - 16;

const hash = (a, b, s) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** 칸 크기 cell의 부드러운 잡음 0~1 */
const vnoise = (x, y, cell, s) => {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(gx, gy, s);
  const b = hash(gx + 1, gy, s);
  const c = hash(gx, gy + 1, s);
  const d = hash(gx + 1, gy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

// 잎 덩어리 하나는 [중심 x, 중심 y, 가로 반지름, 세로 반지름].
const CANOPIES = [
  // 둥근 기본 나무
  [
    [24, 24, 15, 15],
    [13, 29, 9, 9],
    [35, 29, 9, 9],
    [24, 16, 10, 10],
    [15, 19, 8, 8],
    [33, 19, 8, 8],
    [24, 33, 9, 9],
  ],
  // 가운데가 한 단 높은 세 덩어리, 양옆 가지 위로 낮고 넓게 퍼짐
  [
    [24, 22, 9, 7],
    [19, 24, 6, 5],
    [29, 24, 6, 5.5],
    [11.5, 33, 9.5, 6],
    [8, 34, 6, 5],
    [16, 34, 5.5, 5.5],
    [37, 33, 8.5, 6],
    [40, 34, 5.5, 5],
    [32, 34, 5.5, 5.5],
  ],
  // 좁은 꼭대기에서 아래로 폭이 늘어나는 길쭉한 나무
  [
    [24, 9, 4.5, 7],
    [24, 21, 7.5, 14],
    [24, 31, 10, 12],
    [18, 32, 5.5, 8],
    [29, 29, 6.5, 9],
  ],
  // 오른쪽 위로 뻗은 큰 잎과 왼쪽 아래의 작은 잎 사이로 가지가 드러남
  [
    [34, 16, 9.5, 8],
    [29, 17, 7, 6.5],
    [35, 24, 10.5, 6.5],
    [17, 33, 8, 6],
    [11, 35, 7, 5],
    [20, 35, 4.5, 5],
  ],
];

/** 모양마다 잎이 밑동 가운데(x 24)에서 왼쪽·오른쪽으로 뻗는 거리 (px) — 화면의 잎 뒤 판정(treeView.ts CANOPY_SPAN)과 같아야 함 */
export function canopySpan(variant) {
  const c = CANOPIES[variant];
  return [
    Math.ceil(Math.max(...c.map(([x, , rx]) => TREE_W / 2 - (x - rx)))),
    Math.ceil(Math.max(...c.map(([x, , rx]) => x + rx - TREE_W / 2))),
  ];
}

// 가지를 위에서 아래로 잇는 [중심 x, y, 폭]. 가운데 줄기는 48줄에서 밑동에 닿음.
const BRANCHES = [
  [],
  [
    [
      [12, 35, 2],
      [16, 39, 2],
      [24, 45, 4],
    ],
    [
      [36, 35, 2],
      [32, 39, 2],
      [24, 44, 4],
    ],
    [
      [24, 27, 2],
      [24, 38, 3],
      [24, 48, 6],
    ],
  ],
  [],
  [
    [
      [17, 36, 2],
      [21, 40, 2],
      [25, 44, 4],
    ],
    [
      [33, 25, 2],
      [29, 31, 2],
      [26, 37, 3],
      [24, 46, 6],
      [24, 48, 6],
    ],
  ],
];

function drawWoodRow(p, cx, y, width, variant) {
  const left = Math.round(cx - width / 2);
  for (let x = left; x < left + width; x++) {
    const u = (x - left + 0.5) / width;
    let sf = 3.3 - u * 3.6;
    // 잎 밑과 땅에 닿는 뿌리 끝은 그늘짐
    if (y < 39) sf -= Math.min(5, 39 - y) * 0.35;
    if (y > 59) sf -= 0.5;
    let s = ditherLevel(sf, x, y, 0, 3);
    if ((y * 5 + x * 3 + variant) % 9 === 0 && s > 0) s--; // 나무껍질 결
    p.set(x, y, TREE.trunk[s]);
  }
}

/** 바람에 닿는 잎 테두리에만 왼쪽 픽셀의 색을 가져와 오른쪽으로 1px 옮긴다. */
function swayCanopy(tree, wood, onLeaf, variant) {
  const wind = new Pixels(TREE_W, TREE_H);
  wind.data.set(tree.data);
  const onEdge = (x, y) =>
    onLeaf(x, y) &&
    (!onLeaf(x - 1, y) || !onLeaf(x + 1, y) || !onLeaf(x, y - 1) || !onLeaf(x, y + 1));
  const onRim = (x, y, depth) =>
    onEdge(x, y) ||
    (depth === 2 && (onEdge(x - 1, y) || onEdge(x + 1, y) || onEdge(x, y - 1) || onEdge(x, y + 1)));

  for (let y = 1; y < CANOPY_H - 1; y++) {
    // 오른쪽 두 열은 외곽선과 프레임 여백으로 남긴다.
    for (let x = 1; x < TREE_W - 2; x++) {
      const fromLeaf = onLeaf(x - 1, y);
      const toLeaf = onLeaf(x, y);
      if (!fromLeaf && !toLeaf) continue;
      // 부드러운 잡음으로 잎 끝을 무리 지어 움직이고, 위쪽일수록 흔들리는 띠를 넓힌다.
      const bend = 1 - y / CANOPY_H + vnoise(x, y, 7, 41 + variant);
      if (bend < 0.9) continue;
      const depth = bend >= 1.2 ? 2 : 1;
      if ((fromLeaf && !onRim(x - 1, y, depth)) || (toLeaf && !onRim(x, y, depth))) continue;
      const to = (y * TREE_W + x) * 4;
      if (wood[to + 3]) continue;
      if (fromLeaf) wind.data.set(tree.data.subarray(to - 4, to), to);
      else wind.data.fill(0, to, to + 4);
    }
  }
  return wind;
}

/** 나무 한 그루의 기본 자세와 바람 자세를 그린다. */
function drawTree(variant, look) {
  const leaf = look === 'autumn' ? TREE.autumn : TREE.leaf;
  const one = new Pixels(TREE_W, TREE_H);
  const branches = BRANCHES[variant];
  for (const branch of branches) {
    for (let i = 1; i < branch.length; i++) {
      const [x0, y0, width0] = branch[i - 1];
      const [x1, y1, width1] = branch[i];
      for (let y = y0; y < y1; y++) {
        const t = (y - y0) / (y1 - y0);
        const cx = x0 + (x1 - x0) * t;
        const width = Math.round(width0 + (width1 - width0) * t);
        drawWoodRow(one, cx, y, width, variant);
      }
    }
  }
  // 밑동 16줄은 모양과 관계없이 기존 위치와 폭으로 그린다.
  for (let y = branches.length ? 48 : 34; y < 62; y++) {
    const half = y > 56 ? 3 + Math.floor((y - 56) * 0.8) : 3;
    drawWoodRow(one, 24, y, half * 2, variant);
  }
  const wood = one.data.slice();
  // 잎: 덩어리마다 왼쪽 위가 밝은 둥근 음영 + 잡음 얼룩
  const canopy = CANOPIES[variant];
  const leafMask = new Uint8Array(TREE_W * CANOPY_H);
  /** 덩어리 윗가장자리: 1 바깥 줄 · 2 안쪽 */
  const rim = new Uint8Array(TREE_W * CANOPY_H);
  // 외곽선이 둘러져도 프레임 가장자리 1px는 비운다.
  for (let y = 2; y < CANOPY_H; y++)
    for (let x = 2; x < TREE_W - 2; x++) {
      let nx = 0;
      let ny = 0;
      let edge = -Infinity;
      for (const [cx, cy, rx, ry] of canopy) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const v = (1 - Math.hypot(dx, dy)) * Math.min(rx, ry);
        if (v > edge) {
          edge = v;
          nx = dx;
          ny = dy;
        }
      }
      edge += (vnoise(x, y, 3, 40 + variant) - 0.5) * 1.6;
      if (edge < 0) continue;
      const lam = -(nx * 0.62 + ny * 0.78);
      let sf = 3 + lam * 1.8 + (vnoise(x + variant * 9, y, 3, 32) - 0.5) * 1.3;
      // 덩어리 아래 가장자리는 한 단계 어둡게 (겹친 잎 그늘)
      if (edge < 1.4 && ny > 0.2) sf--;
      if (edge < 3 && ny > 0.5) sf--;
      // 잎 덩어리 전체가 아래로 갈수록 그늘 (30줄부터 점점, 40줄 아래는 한 단계 넘게)
      if (y > 30) sf -= Math.min(1.4, (y - 30) * 0.12);
      // 단계 사이는 반올림 대신 점찍기 — 둥근 음영이 계단 없이 이어짐
      one.set(x, y, leaf[ditherLevel(sf, x, y, 1, 5)]);
      leafMask[y * TREE_W + x] = 1;
      // 덩어리마다 윗가장자리 (눈이 쌓이는 곳)
      if (ny < -0.4 && edge < 2.6 + (vnoise(x, y, 4, 39) > 0.5 ? 0.9 : 0))
        rim[y * TREE_W + x] = edge < 0.9 ? 1 : 2;
    }
  const on = (x, y) =>
    x >= 0 && y >= 0 && x < TREE_W && y < CANOPY_H && leafMask[y * TREE_W + x] === 1;
  // 잎 무늬: 작은 그늘 호 + 위쪽 빛 한 점
  for (let i = 0; i < 30; i++) {
    const x = 5 + Math.floor(hash(variant, i, 33) * 38);
    const y = 4 + Math.floor(hash(i, variant, 34) * 36);
    if (!on(x, y) || !on(x + 2, y) || !on(x + 1, y + 1) || !on(x + 1, y - 1)) continue;
    one.set(x, y, leaf[1]);
    one.set(x + 1, y + 1, leaf[1]);
    one.set(x + 2, y, leaf[1]);
    one.set(x + 1, y - 1, leaf[y < 24 ? 5 : 4]);
  }
  // 봄: 분홍 꽃 / 여름 모양 0·2: 빨간 열매 몇 알
  if (look === 'spring')
    for (let i = 0; i < 16; i++) {
      const x = 6 + Math.floor(hash(variant, i, 35) * 36);
      const y = 5 + Math.floor(hash(i, variant, 36) * 32);
      if (!on(x, y) || !on(x, y - 1)) continue;
      one.set(x, y, TREE.blossom[0]);
      one.set(x, y - 1, TREE.blossom[1]);
      if (on(x + 1, y)) one.set(x + 1, y, TREE.blossom[2]);
    }
  if (look === 'summer' && variant % 2 === 0)
    for (let i = 0; i < 6; i++) {
      const x = 8 + Math.floor(hash(variant, i, 37) * 32);
      const y = 10 + Math.floor(hash(i, variant, 38) * 24);
      if (!on(x, y) || !on(x + 1, y) || !on(x, y + 1)) continue;
      one.set(x, y, TREE.berryLight);
      one.set(x + 1, y, TREE.berry);
      one.set(x, y + 1, TREE.berry);
    }
  // 눈: 덩어리마다 윗가장자리에 눈 모자 (아래쪽 그늘진 덩어리는 조금만)
  if (look === 'snow')
    for (let y = 0; y < 44; y++)
      for (let x = 0; x < TREE_W; x++) {
        const r = rim[y * TREE_W + x];
        if (!r || (y > 30 && r === 2)) continue;
        const below = rim[(y + 1) * TREE_W + x];
        one.set(x, y, TREE.snow[r === 1 ? 2 : below ? 1 : 0]);
      }
  const wind = swayCanopy(one, wood, on, variant);
  // 잎·줄기 각각 진한 색 외곽선 (ART_STYLE 1장: 순수 검정은 쓰지 않음)
  const ink = look === 'autumn' ? TREE.autumnInk : TREE.ink;
  one.outline(0, 0, TREE_W, TREE_H, ink);
  wind.outline(0, 0, TREE_W, TREE_H, ink);
  return [one, wind];
}

/** 나무 그늘: 잎 덩어리 아래 납작한 타원 두 겹 (빛이 왼쪽 위라 오른쪽 아래로) */
function drawShadow(p, ox, oy) {
  for (let y = 0; y < TREE_H; y++)
    for (let x = 0; x < TREE_W; x++) {
      const d = ((x + 0.5 - 26) / 20.5) ** 2 + ((y + 0.5 - 59) / 6) ** 2;
      if (d <= 0.55) p.set(ox + x, oy + y, TREE.shadow[1]);
      else if (d <= 1) p.set(ox + x, oy + y, TREE.shadow[0]);
    }
}

export function buildTrees() {
  const p = new Pixels(
    TREE_W * TREE_VARIANTS,
    TREE_H * (TREE_WIND_ROW_START + TREE_LOOK_ROWS.length),
  );
  TREE_LOOK_ROWS.forEach((look, row) => {
    for (let v = 0; v < TREE_VARIANTS; v++) {
      const [still, wind] = drawTree(v, look);
      p.blit(still, v * TREE_W, row * TREE_H);
      p.blit(wind, v * TREE_W, (TREE_WIND_ROW_START + row) * TREE_H);
    }
  });
  drawShadow(p, 0, TREE_LOOK_ROWS.length * TREE_H);
  return p;
}
