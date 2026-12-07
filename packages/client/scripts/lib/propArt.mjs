// 큰 소품 (props2.png, 칸 32×48 — 8열 × 2줄)와 땅 장식 (scatter.png, 칸 16×16 — 8열 × 2줄). docs/ART_STYLE.md 6장
// 소품은 칸 아래 끝이 발 디딘 칸(맵의 막힌 칸) 아래 끝, 가운데가 막힌 칸들의 가운데 — client src/world/propView.ts
// 번호는 propView.ts의 PROP·scatter.ts의 SCATTER와 같은 순서 (test/propView.test.ts가 칸 수를 확인)
import { Pixels, ditherLevel } from './pixels.mjs';
import { C, TREE } from './palette.mjs';

export const PROP_W = 32;
export const PROP_H = 48;
export const PROP_COLS = 8;
export const PROP_ROWS = 2;
export const SCATTER_COLS = 8;
export const SCATTER_ROWS = 3;

const IRON = ['#34343e', '#4a4a55', '#6a6a78', '#8a8a98'];
const STONE = ['#5f5c58', '#7a7670', '#8d8a85', '#a9a6a0', '#c8c5bf'];
const BARK = TREE.trunk;
const HAY = ['#9a7a2a', '#c49a3a', '#e0bc52', '#f2d77a', '#fbe9a6'];

/** 바닥 그늘 타원 (외곽선 바깥, 그림이 없는 곳에만) */
function groundShadow(p, cx, cy, rx, ry) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
      if (d <= 1 && p.inside(x, y) && !p.alpha(x, y))
        p.set(x, y, d < 0.45 ? '#00000038' : '#00000024');
    }
}

/** 둥근 덩어리 여럿 (잎·돌): 덩어리마다 왼쪽 위에서 빛. pal은 어두움 → 밝음 */
function blobs(p, list, pal, { floor = 99, bias = 2 } = {}) {
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      if (y > floor) continue;
      let best = null;
      let bv = -1;
      for (const b of list) {
        const v = b[2] - Math.hypot((x + 0.5 - b[0]) / (b[3] ?? 1), y + 0.5 - b[1]);
        if (v > bv) {
          bv = v;
          best = b;
        }
      }
      if (bv < 0) continue;
      const lam = -((x + 0.5 - best[0]) * 0.6 + (y + 0.5 - best[1]) * 0.8) / best[2];
      // 덩어리 가장자리 1px 안쪽은 반 단계 어둡게 (둥근 몸이 바닥에서 떠 보이지 않게)
      let sf = bias + lam * 1.7 - (bv < 1.2 ? 0.5 : 0);
      if ((x * 7 + y * 5) % 13 === 0) sf--;
      // 단계 사이는 반올림 대신 4×4 점찍기 (ART_STYLE 1장)
      p.set(x, y, pal[ditherLevel(sf, x, y, 0, pal.length - 1)]);
    }
}

/** 나무판 하나 (가로): 빛 줄·나뭇결·그늘 줄 */
function plank(p, x, y, w, h, light = C.woodLight, base = C.wood, dark = C.woodDark) {
  p.rect(x, y, w, h, base);
  p.rect(x, y, w, 1, light);
  p.rect(x, y + h - 1, w, 1, dark);
  for (let i = x + 3; i < x + w - 2; i += 7) p.set(i, y + Math.floor(h / 2), dark);
}

// ── 큰 소품 ────────────────────────────────────────────
// 0 가로등: 받침·기둥(빛 쪽 한 줄, 가운데 고리)·유리 등(불빛)·지붕과 꼭지
function lamp(p) {
  p.rect(12, 43, 8, 3, IRON[1]);
  p.rect(12, 43, 8, 1, IRON[2]);
  p.rect(13, 41, 6, 2, IRON[1]);
  p.rect(15, 13, 2, 28, IRON[1]);
  p.rect(15, 13, 1, 28, IRON[2]);
  p.rect(14, 29, 4, 2, IRON[0]);
  p.rect(14, 29, 4, 1, IRON[2]);
  // 팔 장식
  p.set(13, 14, IRON[1]);
  p.set(18, 14, IRON[1]);
  // 등
  p.rect(11, 12, 10, 1, IRON[0]);
  p.rect(11, 5, 10, 7, IRON[0]);
  p.rect(12, 6, 8, 5, C.yellow);
  p.rect(12, 6, 3, 2, C.white);
  p.rect(15, 6, 1, 5, '#e8c45a');
  p.rect(19, 7, 1, 4, '#e8c45a');
  // 지붕
  p.rect(10, 4, 12, 1, IRON[1]);
  p.rect(11, 3, 10, 1, IRON[2]);
  p.rect(13, 2, 6, 1, IRON[1]);
  p.rect(15, 0, 2, 2, IRON[1]);
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 6, 1.6);
}

// 1 길 안내판: 기둥 하나에 끝이 뾰족한 판 둘 (위는 오른쪽, 아래는 왼쪽)
function sign(p) {
  p.rect(15, 10, 3, 36, C.woodDark);
  p.rect(15, 10, 1, 36, C.wood);
  p.rect(14, 8, 5, 2, C.woodDark);
  const arrow = (y, dir) => {
    const x0 = dir > 0 ? 7 : 4;
    plank(p, x0, y, 21, 7);
    // 뾰족한 끝
    const tip = dir > 0 ? x0 + 21 : x0 - 1;
    for (let k = 0; k < 3; k++) {
      p.rect(tip + dir * k, y + 1 + k, 1, 5 - k * 2, C.wood);
    }
    p.set(x0 + 3, y + 3, C.woodDark);
    p.set(x0 + 17, y + 3, C.woodDark);
  };
  arrow(12, 1);
  arrow(21, -1);
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 5, 1.6);
}

// 2 마을 게시판: 지붕 얹은 넓은 코르크 판, 쪽지 넷과 압정
function board(p) {
  p.rect(5, 14, 2, 32, C.woodDark);
  p.rect(25, 14, 2, 32, C.woodDark);
  p.rect(5, 14, 1, 32, C.wood);
  p.rect(25, 14, 1, 32, C.wood);
  // 지붕
  p.rect(2, 9, 28, 2, TREE.roof[3]);
  p.rect(3, 8, 26, 1, TREE.roof[4]);
  p.rect(2, 11, 28, 1, TREE.roof[1]);
  p.rect(4, 7, 24, 1, TREE.roof[2]);
  // 판
  p.rect(5, 13, 22, 21, C.woodDark);
  p.rect(6, 14, 20, 19, '#c8925a');
  for (let y = 15; y < 33; y += 3) p.set(7 + ((y * 5) % 17), y, '#b07a48');
  const note = (x, y, w, h, c) => {
    p.rect(x, y, w, h, c);
    p.rect(x, y + h - 1, w, 1, '#00000022');
    p.set(x + Math.floor(w / 2), y, C.red);
  };
  note(8, 16, 6, 7, C.white);
  note(16, 15, 8, 5, C.yellow);
  note(16, 22, 7, 8, '#fde6ee');
  note(9, 25, 5, 6, '#d8ecf4');
  for (let i = 0; i < 3; i++) p.rect(9, 18 + i * 2, 4, 1, '#9a9aa8');
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 12, 1.6);
}

// 3 우체통: 나무 기둥 위 둥근 지붕의 빨간 통, 노란 깃발
function mailbox(p) {
  p.rect(15, 30, 3, 16, C.woodDark);
  p.rect(15, 30, 1, 16, C.wood);
  p.rect(9, 20, 14, 11, C.red);
  p.rect(10, 18, 12, 2, C.red);
  p.rect(11, 17, 10, 1, C.red);
  p.rect(10, 18, 5, 1, '#f07a6a');
  p.rect(9, 20, 1, 10, '#f07a6a');
  p.rect(22, 20, 1, 11, '#a8443a');
  p.rect(9, 30, 14, 1, '#a8443a');
  p.rect(12, 24, 8, 1, '#7e2f28');
  // 깃발
  p.rect(23, 15, 1, 9, IRON[1]);
  p.rect(24, 15, 4, 3, C.yellow);
  p.set(24, 17, '#e8c45a');
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 6, 1.6);
}

// 4 큰 화분: 테라코타 항아리 + 둥근 잎 덩어리 + 꽃
function flowerPot(p) {
  for (let y = 34; y < 46; y++) {
    const w = y < 36 ? 14 : Math.round(12 - (y - 36) * 0.3);
    const x0 = 16 - Math.floor(w / 2);
    p.rect(x0, y, w, 1, '#c07a4f');
    p.set(x0, y, '#d98a62');
    p.set(x0 + 1, y, '#d98a62');
    p.set(x0 + w - 1, y, '#9c5a3c');
  }
  p.rect(9, 34, 14, 2, '#d98a62');
  p.rect(9, 36, 14, 1, '#a0613c');
  p.rect(11, 40, 10, 1, '#a0613c');
  blobs(
    p,
    [
      [12, 29, 5],
      [20, 29, 5],
      [16, 24, 6],
    ],
    TREE.leaf,
    { floor: 34 },
  );
  for (const [x, y, c] of [
    [12, 24, C.pink],
    [18, 21, C.yellow],
    [21, 27, C.pink],
    [13, 30, C.white],
    [17, 28, '#b9a6e8'],
  ]) {
    p.set(x, y, c);
    p.set(x + 1, y, c);
    p.set(x, y + 1, c);
    p.set(x + 1, y + 1, C.white);
  }
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 7, 1.6);
}

// 5·15 둥근 덤불 (줄로 놓으면 옆 덤불과 살짝 겹쳐 울타리처럼). flowers: 꽃 색 (15는 흰 꽃·열매)
function bush(p, dots) {
  blobs(
    p,
    [
      [10, 38, 6.5],
      [22, 38, 6.5],
      [16, 32, 7.5],
      [16, 39, 6],
    ],
    TREE.leaf,
    { floor: 44 },
  );
  // 잎 결
  for (const [x, y] of [
    [12, 31],
    [19, 34],
    [8, 37],
    [24, 38],
    [15, 40],
  ]) {
    p.set(x, y, TREE.leaf[1]);
    p.set(x + 1, y - 1, TREE.leaf[4]);
  }
  for (const [x, y, c] of dots) {
    p.set(x, y, c);
    p.set(x + 1, y, c);
  }
  p.outline(0, 0, PROP_W, PROP_H, TREE.ink);
  groundShadow(p, 16, 45.5, 13, 2);
}

// 6 나무통: 세로 널빤지(둥근 명암)·쇠테 둘·뚜껑
function barrel(p) {
  for (let y = 26; y < 46; y++)
    for (let x = 9; x < 23; x++) {
      const nx = (x + 0.5 - 16) / 7;
      const bulge = y > 29 && y < 43 ? 0 : 1;
      if (Math.abs(nx) > 1 - bulge * 0.08) continue;
      let c = nx < -0.5 ? C.woodLight : nx < 0.3 ? C.wood : C.woodDark;
      if ((x - 9) % 4 === 0) c = C.woodDark;
      p.set(x, y, c);
    }
  for (const y of [29, 30, 40, 41]) {
    p.rect(9, y, 14, 1, y % 2 ? IRON[1] : IRON[2]);
  }
  // 뚜껑
  p.rect(10, 24, 12, 3, C.woodDark);
  p.rect(11, 24, 10, 2, C.woodLight);
  p.rect(12, 25, 8, 1, C.wood);
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 8, 1.6);
}

// 7 쌓은 나무 상자 둘 (아래 큰 것, 위 작은 것 조금 비껴)
function crates(p) {
  const crate = (x, y, w, h) => {
    p.rect(x, y, w, h, C.woodDark);
    p.rect(x + 1, y + 1, w - 2, h - 2, C.wood);
    for (let j = y + 1; j < y + h - 1; j += 3) p.rect(x + 1, j, w - 2, 1, C.woodLight);
    // 엇갈린 버팀목
    for (let k = 0; k < w - 2; k++) {
      const j = y + 1 + Math.round((k / (w - 3)) * (h - 3));
      p.set(x + 1 + k, j, C.woodDark);
    }
    p.rect(x, y, w, 1, '#e0b88c');
  };
  crate(7, 33, 18, 13);
  crate(10, 22, 13, 11);
  // 위 상자 안의 사과
  p.rect(12, 21, 3, 2, C.red);
  p.rect(16, 21, 3, 2, '#e88a3a');
  p.set(12, 21, '#f07a6a');
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 10, 1.6);
}

// 8 그루터기: 위는 나이테, 옆은 나무껍질, 아래 뿌리
function stump(p) {
  for (let y = 36; y < 45; y++)
    for (let x = 8; x < 24; x++) {
      const nx = (x + 0.5 - 16) / 8;
      if (Math.abs(nx) > 1) continue;
      p.set(x, y, nx < -0.4 ? BARK[3] : nx < 0.4 ? BARK[2] : BARK[1]);
      if ((x + y) % 5 === 0) p.set(x, y, BARK[1]);
    }
  // 뿌리
  p.rect(5, 43, 4, 2, BARK[1]);
  p.rect(23, 43, 4, 2, BARK[1]);
  p.rect(13, 44, 3, 2, BARK[2]);
  // 나이테 (위 타원)
  for (let y = 32; y < 39; y++)
    for (let x = 8; x < 24; x++) {
      const d = Math.hypot((x + 0.5 - 16) / 8, (y + 0.5 - 35.5) / 3.5);
      if (d > 1) continue;
      p.set(x, y, d > 0.85 ? BARK[1] : Math.round(d * 4) % 2 ? '#d9b088' : '#e8c89e');
    }
  p.set(16, 35, BARK[2]);
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 11, 1.6);
}

// 9 우물 (2×2 칸): 돌 둘레·검은 물·나무 기둥 둘·기와 지붕·도르래와 두레박
function well(p) {
  // 돌 둘레 (원통)
  for (let y = 30; y < 46; y++)
    for (let x = 3; x < 29; x++) {
      const row = Math.floor((y - 30) / 4);
      const joint = (y - 30) % 4 === 3 || (x + row * 3) % 7 === 0;
      const nx = (x + 0.5 - 16) / 13;
      let c = nx < -0.5 ? STONE[4] : nx < 0.4 ? STONE[3] : STONE[2];
      if (joint) c = STONE[1];
      p.set(x, y, c);
    }
  // 위 가장자리 + 물
  for (let y = 26; y < 34; y++)
    for (let x = 3; x < 29; x++) {
      const d = Math.hypot((x + 0.5 - 16) / 13, (y + 0.5 - 30) / 4);
      if (d > 1) continue;
      p.set(x, y, d > 0.72 ? (y < 30 ? STONE[4] : STONE[3]) : d > 0.6 ? STONE[1] : '#1f3a52');
    }
  p.set(12, 30, '#3f6f8f');
  p.set(13, 30, '#3f6f8f');
  // 기둥
  for (const x of [4, 26]) {
    p.rect(x, 9, 2, 21, C.woodDark);
    p.rect(x, 9, 1, 21, C.wood);
  }
  // 도르래 막대·밧줄·두레박
  p.rect(6, 15, 20, 2, C.woodDark);
  p.rect(6, 15, 20, 1, C.wood);
  p.rect(15, 17, 1, 7, '#d8c49a');
  p.rect(13, 23, 5, 4, C.wood);
  p.rect(13, 23, 5, 1, IRON[2]);
  p.rect(17, 24, 1, 3, C.woodDark);
  // 지붕 (기와)
  for (let y = 2; y < 11; y++) {
    const half = 4 + Math.round((y - 2) * 1.45);
    const x0 = 16 - half;
    for (let x = x0; x < 16 + half; x++) {
      const band = Math.floor((y - 2) / 3);
      const edge = (x - x0 + band * 2) % 5 === 0;
      p.set(x, y, edge ? TREE.roof[1] : y % 3 === 0 ? TREE.roof[4] : TREE.roof[3]);
    }
  }
  p.rect(2, 11, 28, 1, TREE.roof[0]);
  p.rect(14, 1, 4, 1, TREE.roof[2]);
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 15, 1.8);
}

// 10 장작더미 (2×1 칸): 통나무 셋 (아래 둘, 위 하나), 왼쪽 끝에 나이테
function logPile(p) {
  const log = (x, y, w) => {
    p.rect(x, y, w, 7, BARK[2]);
    p.rect(x, y, w, 1, BARK[3]);
    p.rect(x, y + 5, w, 2, BARK[1]);
    for (let i = x + 4; i < x + w; i += 6) p.set(i, y + 3, BARK[1]);
    // 끝 나이테
    p.rect(x - 1, y, 5, 7, '#d9b088');
    p.rect(x, y + 2, 3, 3, '#e8c89e');
    p.set(x + 1, y + 3, BARK[2]);
    p.rect(x - 1, y, 1, 7, BARK[1]);
  };
  log(4, 39, 25);
  log(6, 32, 23);
  log(10, 25, 17);
  // 도끼 자국 나뭇조각
  p.set(28, 45, '#d9b088');
  p.set(2, 46, '#d9b088');
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 15, 1.6);
}

// 11 큰 바위 (2×1 칸): 둥근 덩어리 둘 + 이끼 + 금
function boulder(p) {
  blobs(
    p,
    [
      [13, 34, 11, 1.2],
      [22, 38, 8, 1.1],
    ],
    STONE,
    { floor: 45 },
  );
  for (const [x, y] of [
    [10, 27],
    [11, 27],
    [12, 26],
    [13, 26],
    [9, 28],
    [14, 27],
    [20, 31],
    [21, 31],
  ])
    p.set(x, y, C.leafLight);
  p.rect(11, 28, 3, 1, C.leaf);
  // 금
  for (const [x, y] of [
    [18, 33],
    [19, 34],
    [19, 35],
    [20, 36],
  ])
    p.set(x, y, STONE[0]);
  p.outline(0, 0, PROP_W, PROP_H, '#3e3b38');
  groundShadow(p, 16, 46, 15, 1.8);
}

// 12·13 꽃밭 상자 (2×1 칸): 나무틀 + 흙 + 꽃 (13은 겨울 — 늘푸른 잎에 눈)
function planter(p, winter) {
  plank(p, 1, 37, 30, 9);
  p.rect(1, 37, 1, 9, C.woodDark);
  p.rect(30, 37, 1, 9, C.woodDark);
  p.rect(15, 38, 1, 8, C.woodDark);
  p.rect(2, 35, 28, 2, C.soil);
  blobs(
    p,
    [
      [6, 31, 4.5],
      [13, 30, 5],
      [20, 31, 4.5],
      [26, 31, 4.5],
    ],
    TREE.leaf,
    { floor: 36, bias: winter ? 1 : 2 },
  );
  if (winter) {
    for (const [x, w] of [
      [3, 6],
      [9, 8],
      [17, 6],
      [23, 6],
    ]) {
      p.rect(x, 27, w, 2, C.snow);
      p.rect(x + 1, 29, w - 2, 1, C.snowShade);
    }
  } else {
    const fl = [C.pink, C.yellow, C.white, '#b9a6e8', C.red];
    let k = 0;
    for (const [x, y] of [
      [4, 28],
      [9, 31],
      [12, 26],
      [16, 30],
      [19, 27],
      [23, 30],
      [27, 28],
      [7, 33],
      [25, 33],
    ]) {
      const c = fl[k++ % fl.length];
      p.rect(x, y, 2, 2, c);
      p.set(x + 1, y + 1, C.yellow === c ? '#e8a23a' : C.yellow);
    }
  }
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 15, 1.6);
}

// 14 건초 더미 (2×1 칸): 둥근 사각 덩어리, 짚 결, 노끈 둘
function hay(p) {
  for (let y = 30; y < 46; y++)
    for (let x = 3; x < 29; x++) {
      const nx = (x + 0.5 - 16) / 13;
      const ny = (y + 0.5 - 38) / 8;
      if (nx ** 4 + ny ** 4 > 1) continue;
      const lam = -(nx * 0.6 + ny * 0.8);
      let sf = 2 + lam * 1.6;
      if ((x * 3 + y * 7) % 9 === 0) sf--;
      p.set(x, y, HAY[ditherLevel(sf, x, y, 0, 4)]);
    }
  for (let i = 0; i < 14; i++) {
    const x = 5 + ((i * 11) % 22);
    const y = 32 + ((i * 7) % 12);
    p.set(x, y, HAY[1]);
    p.set(x + 1, y, HAY[3]);
  }
  for (const x of [10, 21]) {
    p.rect(x, 30, 1, 16, '#8a5a3a');
    p.set(x, 31, '#a8744a');
  }
  // 삐져나온 짚
  p.set(5, 29, HAY[3]);
  p.set(24, 29, HAY[2]);
  p.set(28, 35, HAY[3]);
  p.outline(0, 0, PROP_W, PROP_H, C.ink);
  groundShadow(p, 16, 46, 15, 1.6);
}

export function buildProps() {
  const sheet = new Pixels(PROP_W * PROP_COLS, PROP_H * PROP_ROWS);
  const at = (i, draw) => {
    const p = new Pixels(PROP_W, PROP_H);
    draw(p);
    sheet.blit(p, (i % PROP_COLS) * PROP_W, Math.floor(i / PROP_COLS) * PROP_H);
  };
  at(0, lamp);
  at(1, sign);
  at(2, board);
  at(3, mailbox);
  at(4, flowerPot);
  at(5, (p) =>
    bush(p, [
      [12, 33, C.pink],
      [21, 36, C.pink],
      [9, 40, C.white],
    ]),
  );
  at(6, barrel);
  at(7, crates);
  at(8, stump);
  at(9, well);
  at(10, logPile);
  at(11, boulder);
  at(12, (p) => planter(p, false));
  at(13, (p) => planter(p, true));
  at(14, hay);
  at(15, (p) =>
    bush(p, [
      [13, 32, C.white],
      [20, 35, TREE.berry],
      [10, 39, TREE.berry],
      [23, 40, C.white],
    ]),
  );
  return sheet;
}

// ── 땅 장식 (지나갈 수 있는 작은 것들, 16×16) ───────────
// 0 고사리 · 1 빨간 버섯 · 2 갈색 버섯 무리 · 3 조약돌 · 4 흰 들꽃 · 5 노란 들꽃 · 6 보라 들꽃 · 7 토끼풀
// 8·9 낙엽 (가을) · 10 나뭇가지 · 11 이끼 돌 · 12 눈 덮인 풀 (겨울) · 13 민들레 · 14 들꽃 (봄 분홍) · 15 풀포기
function fern(p) {
  for (const [dx, len] of [
    [-1, 6],
    [0, 8],
    [1, 6],
  ])
    for (let i = 0; i < len; i++) {
      const x = 8 + Math.round(dx * i * 0.8);
      const y = 14 - i;
      p.set(x, y, i < 2 ? TREE.leaf[1] : TREE.leaf[2 + (i % 2)]);
      if (i > 1 && i < len - 1) {
        p.set(x - 1, y - (dx < 0 ? 0 : 1), TREE.leaf[3]);
        p.set(x + 1, y - (dx > 0 ? 0 : 1), TREE.leaf[2]);
      }
    }
}

function flowerBunch(p, petal, mid) {
  for (const [x, h] of [
    [5, 5],
    [8, 7],
    [11, 5],
    [7, 4],
  ]) {
    p.rect(x, 15 - h, 1, h, TREE.leaf[2]);
  }
  for (const [x, y] of [
    [5, 9],
    [8, 7],
    [11, 9],
    [7, 10],
  ]) {
    p.set(x - 1, y, petal);
    p.set(x + 1, y, petal);
    p.set(x, y - 1, petal);
    p.set(x, y + 1, petal);
    p.set(x, y, mid);
  }
  p.set(4, 14, TREE.leaf[3]);
  p.set(12, 14, TREE.leaf[3]);
}

export function buildScatter() {
  const S = 16;
  const sheet = new Pixels(S * SCATTER_COLS, S * SCATTER_ROWS);
  const at = (i, draw) => {
    const p = new Pixels(S, S);
    draw(p);
    sheet.blit(p, (i % SCATTER_COLS) * S, Math.floor(i / SCATTER_COLS) * S);
  };
  at(0, fern);
  at(1, (p) => {
    p.rect(7, 10, 2, 4, '#efe2c9');
    p.rect(5, 7, 6, 3, C.red);
    p.rect(6, 6, 4, 1, C.red);
    p.set(6, 7, C.white);
    p.set(9, 8, C.white);
    p.rect(5, 10, 6, 1, '#a8443a');
    p.outline(0, 0, S, S, '#2b223388');
  });
  at(2, (p) => {
    // 갓은 위쪽 반달만 (줄기가 보이게), 크기가 다른 셋
    for (const [x, y, r, h] of [
      [4, 10, 2, 4],
      [9, 8, 3, 6],
      [13, 11, 1.5, 3],
    ]) {
      p.rect(x, y, 1, h, '#efe2c9');
      for (let j = -Math.ceil(r); j <= 0; j++)
        for (let i = -Math.ceil(r); i <= Math.ceil(r); i++)
          if (Math.hypot(i, j * 1.3) <= r + 0.3)
            p.set(x + i, y + j, j === 0 ? '#86583a' : '#a8744a');
      p.set(x - 1, y - Math.round(r * 0.6), '#d0a074');
    }
    p.outline(0, 0, S, S, '#2b223388');
  });
  at(3, (p) => {
    for (const [x, y, w] of [
      [3, 11, 3],
      [8, 12, 2],
      [11, 10, 3],
      [6, 9, 2],
    ]) {
      p.rect(x, y, w, 2, STONE[3]);
      p.rect(x, y, w, 1, STONE[4]);
      p.set(x + w - 1, y + 1, STONE[1]);
    }
  });
  at(4, (p) => flowerBunch(p, C.white, C.yellow));
  at(5, (p) => flowerBunch(p, C.yellow, '#e8a23a'));
  at(6, (p) => flowerBunch(p, '#b9a6e8', C.white));
  at(7, (p) => {
    for (const [x, y] of [
      [4, 10],
      [9, 8],
      [11, 12],
    ]) {
      p.rect(x, y, 2, 2, TREE.leaf[3]);
      p.rect(x + 2, y, 2, 2, TREE.leaf[2]);
      p.rect(x + 1, y - 2, 2, 2, TREE.leaf[4]);
      p.set(x + 2, y + 2, TREE.leaf[1]);
    }
  });
  const leaves = (p, cols) => {
    for (const [x, y, k] of [
      [3, 10, 0],
      [8, 12, 1],
      [11, 8, 2],
      [6, 7, 1],
      [12, 13, 0],
    ]) {
      p.rect(x, y, 2, 1, cols[k]);
      p.set(x + 1, y + 1, cols[(k + 1) % 3]);
    }
  };
  at(8, (p) => leaves(p, [TREE.autumn[2], TREE.autumn[4], TREE.autumn[1]]));
  at(9, (p) => leaves(p, [TREE.autumn[3], TREE.autumn[1], TREE.autumn[5]]));
  at(10, (p) => {
    for (let i = 0; i < 10; i++) p.set(3 + i, 12 - Math.round(i * 0.3), BARK[i % 3 === 0 ? 1 : 2]);
    p.set(7, 9, BARK[2]);
    p.set(8, 8, BARK[3]);
  });
  at(11, (p) => {
    blobs(p, [[8, 11, 4, 1.3]], STONE, { floor: 14 });
    p.rect(5, 8, 4, 1, C.leafLight);
    p.set(6, 9, C.leaf);
    p.outline(0, 0, S, S, '#3e3b38aa');
  });
  at(12, (p) => {
    for (const [x, h] of [
      [5, 4],
      [8, 6],
      [11, 4],
    ])
      p.rect(x, 15 - h, 1, h, TREE.leaf[1]);
    p.rect(4, 9, 3, 1, C.snow);
    p.rect(7, 8, 3, 1, C.snowLight);
    p.rect(10, 10, 3, 1, C.snow);
    p.rect(4, 14, 9, 1, C.snowShade);
  });
  at(13, (p) => {
    p.rect(8, 9, 1, 6, TREE.leaf[2]);
    p.circle(8, 7, 2.5, C.white);
    p.set(8, 7, '#e2dccf');
    p.rect(5, 13, 3, 1, TREE.leaf[3]);
    p.rect(9, 12, 3, 1, TREE.leaf[2]);
  });
  at(14, (p) => flowerBunch(p, C.pink, C.white));
  at(15, (p) => {
    for (const [x, h, lean] of [
      [5, 5, -1],
      [7, 7, 0],
      [9, 6, 1],
      [11, 4, 1],
    ])
      for (let i = 0; i < h; i++)
        p.set(x + Math.round((lean * i) / 3), 15 - i, TREE.leaf[i < 2 ? 1 : i < 4 ? 2 : 3]);
  });
  // ── 모래 (해변): 16 분홍 조개 · 17 불가사리 · 18 떠밀려 온 나무 · 19 고둥 · 20 모래 조약돌 · 21~23 빈칸 ──
  at(16, (p) => {
    // 부채꼴 조개: 줄무늬
    for (let y = 8; y < 13; y++)
      for (let x = 5; x < 12; x++) {
        const d = Math.hypot(x + 0.5 - 8.5, (y + 0.5 - 13) * 1.3);
        if (d > 5) continue;
        p.set(x, y, (x - 5) % 2 ? '#f4b6c8' : '#fde6ee');
      }
    p.rect(7, 13, 3, 1, '#e08aa6');
    p.set(6, 9, '#ffffff');
  });
  at(17, (p) => {
    const c = '#e88a5a';
    // 다섯 팔: 위, 왼·오른, 왼아래·오른아래
    for (let k = 1; k <= 3; k++) {
      p.set(8, 10 - k, c);
      p.set(8 - k, 10, c);
      p.set(8 + k, 10, c);
      p.set(8 - k, 10 + Math.ceil(k / 1.5), c);
      p.set(8 + k, 10 + Math.ceil(k / 1.5), c);
    }
    p.rect(7, 9, 3, 3, c);
    p.set(8, 10, '#f8c8a0');
    p.set(7, 9, '#f8b080');
  });
  at(18, (p) => {
    p.rect(2, 10, 12, 2, '#a89078');
    p.rect(2, 10, 12, 1, '#c8b49a');
    p.rect(3, 12, 10, 1, '#7a6450');
    p.rect(11, 8, 2, 2, '#a89078');
    p.set(5, 11, '#7a6450');
    p.set(9, 11, '#7a6450');
  });
  at(19, (p) => {
    // 고둥: 나선 껍데기
    p.rect(5, 9, 6, 4, '#e8d0b0');
    p.rect(6, 8, 4, 1, '#e8d0b0');
    p.rect(10, 10, 2, 3, '#f4e4cc');
    p.set(7, 10, '#b89070');
    p.set(8, 11, '#b89070');
    p.set(6, 11, '#c8a080');
    p.rect(5, 13, 6, 1, '#c8a888');
  });
  at(20, (p) => {
    for (const [x, y, c] of [
      [4, 11, '#cfc7b8'],
      [8, 12, '#aea594'],
      [11, 10, '#e2dccf'],
      [6, 9, '#bdb4a2'],
    ]) {
      p.rect(x, y, 2, 1, c);
      p.set(x, y + 1, '#9a917f');
    }
  });
  return sheet;
}

// ── 큰 채집 지점 (nodes2.png, 칸 32×48 — 8열 × 2줄). client src/scenes/worldGather.ts NODE_BIG가 nodes.png 번호를 이 칸으로 바꿈 ──
// 0 산딸기 덤불 · 1 버섯 덤불 · 2 솔방울 덤불 · 3 어린 나무 · 4 바위 · 5 구리 광맥 · 6 고목 · 7 그루터기(벤 뒤)
// 8 돌 부스러기(캔 뒤) · 9 철 광맥 · 10 수정 덩어리
export const NODE2_COLS = 8;
export const NODE2_ROWS = 2;

function gatherBush(p, leaf, dots) {
  blobs(
    p,
    [
      [10, 39, 6.5],
      [22, 39, 6.5],
      [16, 33, 7.5],
    ],
    leaf,
    { floor: 45 },
  );
  for (const [x, y, c, c2] of dots) {
    p.rect(x, y, 2, 2, c);
    p.set(x, y, c2);
  }
  p.outline(0, 0, PROP_W, PROP_H, TREE.ink);
  groundShadow(p, 16, 46, 12, 1.8);
}

function rockNode(p, spots, base = STONE) {
  blobs(
    p,
    [
      [14, 37, 9, 1.15],
      [21, 40, 6.5],
    ],
    base,
    { floor: 45 },
  );
  p.rect(10, 31, 4, 1, base[base.length - 1]);
  for (const [x, y, c, hi] of spots) {
    p.rect(x, y, 3, 2, c);
    p.set(x, y, hi);
  }
  p.outline(0, 0, PROP_W, PROP_H, '#3e3b38');
  groundShadow(p, 16, 46, 13, 1.8);
}

function smallTree(p, leaf, trunk, ink, mossy) {
  // 줄기 (아래로 벌어짐)
  for (let y = 26; y < 46; y++) {
    const half = y > 41 ? 2 + Math.floor((y - 41) * 0.8) : 2;
    for (let x = 16 - half; x < 16 + half; x++) {
      const lx = x - (16 - half);
      p.set(x, y, trunk[lx === 0 ? 3 : lx >= half * 2 - 1 ? 0 : lx === 1 ? 2 : 1]);
    }
  }
  if (mossy)
    for (const [x, y] of [
      [14, 36],
      [15, 37],
      [17, 40],
    ])
      p.set(x, y, C.leafLight);
  blobs(
    p,
    [
      [16, 16, 10],
      [9, 22, 7],
      [23, 22, 7],
      [16, 8, 7],
      [16, 25, 7],
    ],
    leaf,
    { floor: 31, bias: 3 },
  );
  for (const [x, y] of [
    [10, 14],
    [20, 11],
    [13, 24],
    [22, 20],
    [17, 18],
  ]) {
    p.set(x, y, leaf[1]);
    p.set(x + 1, y + 1, leaf[1]);
    p.set(x + 2, y, leaf[1]);
    p.set(x + 1, y - 1, leaf[5] ?? leaf[4]);
  }
  p.outline(0, 0, PROP_W, PROP_H, ink);
  groundShadow(p, 17, 46, 11, 1.8);
}

export function buildNodes2() {
  const sheet = new Pixels(PROP_W * NODE2_COLS, PROP_H * NODE2_ROWS);
  const at = (i, draw) => {
    const p = new Pixels(PROP_W, PROP_H);
    draw(p);
    sheet.blit(p, (i % NODE2_COLS) * PROP_W, Math.floor(i / NODE2_COLS) * PROP_H);
  };
  const berry = ['#c8324a', '#f07a8a'];
  at(0, (p) =>
    gatherBush(
      p,
      TREE.leaf,
      [
        [11, 32],
        [19, 30],
        [15, 37],
        [22, 38],
        [8, 39],
      ].map(([x, y]) => [x, y, berry[0], berry[1]]),
    ),
  );
  const shroom = ['#b8643c', '#e0a070'];
  at(1, (p) =>
    gatherBush(
      p,
      TREE.leaf,
      [
        [9, 41],
        [20, 42],
        [14, 35],
      ].map(([x, y]) => [x, y, shroom[0], shroom[1]]),
    ),
  );
  const cone = ['#8a5a34', '#b07a4a'];
  at(2, (p) =>
    gatherBush(
      p,
      ['#16432c', '#1f5a3a', '#2a6a44', '#3a7a54', '#4f8f64', '#6aa878'],
      [
        [11, 33],
        [20, 36],
        [14, 40],
      ].map(([x, y]) => [x, y, cone[0], cone[1]]),
    ),
  );
  at(3, (p) => smallTree(p, TREE.leaf, TREE.trunk, TREE.ink, false));
  at(4, (p) => rockNode(p, []));
  const copper = ['#e08a4a', '#f8b878'];
  at(5, (p) =>
    rockNode(
      p,
      [
        [10, 34],
        [17, 38],
        [12, 41],
        [22, 40],
      ].map(([x, y]) => [x, y, copper[0], copper[1]]),
    ),
  );
  at(6, (p) =>
    smallTree(
      p,
      ['#173a24', '#1f4f2a', '#2f5f3a', '#3f6f48', '#557f58', '#6f9a6a'],
      ['#2f2018', '#4a3426', '#5a4030', '#7a5a40'],
      '#14241a',
      true,
    ),
  );
  // 7 그루터기 (벤 뒤)
  at(7, (p) => {
    for (let y = 37; y < 45; y++) p.rect(11, y, 10, 1, y % 3 ? BARK[2] : BARK[1]);
    p.rect(11, 37, 2, 8, BARK[3]);
    p.rect(8, 43, 4, 2, BARK[1]);
    p.rect(20, 43, 4, 2, BARK[1]);
    for (let y = 34; y < 39; y++)
      for (let x = 11; x < 21; x++) {
        const d = Math.hypot((x + 0.5 - 16) / 5, (y + 0.5 - 36.5) / 2.5);
        if (d <= 1) p.set(x, y, d > 0.8 ? BARK[1] : Math.round(d * 3) % 2 ? '#d9b088' : '#e8c89e');
      }
    p.outline(0, 0, PROP_W, PROP_H, C.ink);
    groundShadow(p, 16, 46, 9, 1.6);
  });
  // 8 돌 부스러기 (캔 뒤)
  at(8, (p) => {
    for (const [x, y, w] of [
      [9, 41, 5],
      [15, 43, 4],
      [19, 40, 4],
      [13, 38, 3],
    ]) {
      p.rect(x, y, w, 3, STONE[2]);
      p.rect(x, y, w, 1, STONE[4]);
      p.rect(x + w - 1, y + 1, 1, 2, STONE[1]);
    }
    p.outline(0, 0, PROP_W, PROP_H, '#3e3b38');
    groundShadow(p, 16, 46, 9, 1.4);
  });
  const caveStone = ['#4a505a', '#5a626c', '#6a727c', '#7a828c', '#9aa2ac'];
  const iron = ['#c8ccd4', '#ffffff'];
  at(9, (p) =>
    rockNode(
      p,
      [
        [10, 34],
        [17, 38],
        [12, 41],
        [22, 40],
      ].map(([x, y]) => [x, y, iron[0], iron[1]]),
      caveStone,
    ),
  );
  // 10 수정 덩어리: 바위 위로 솟은 하늘빛 결정 셋
  at(10, (p) => {
    rockNode(p, [], caveStone);
    for (const [x, y, w, h] of [
      [10, 24, 4, 12],
      [15, 20, 5, 16],
      [21, 27, 4, 9],
    ])
      for (let j = 0; j < h; j++) {
        const ww = j < 3 ? Math.max(1, Math.round((w * (j + 1)) / 3)) : w;
        const x0 = x + Math.floor((w - ww) / 2);
        p.rect(x0, y + j, ww, 1, '#8fd0e8');
        p.set(x0, y + j, '#e4f8ff');
        if (ww > 2) p.set(x0 + ww - 1, y + j, '#5aa0c8');
      }
    p.outline(0, 0, PROP_W, PROP_H, '#2b3a4a');
  });
  return sheet;
}
