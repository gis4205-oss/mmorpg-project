// 캐릭터 그림 (player.png, player_act.png) — docs/ART_STYLE.md 1·4장
// 외형 하나 = 층(layer) 조합: 피부 · 머리 모양/색 · 윗옷 종류/색 · 아래옷 종류/색 · 신발
// 그리는 순서: 뒷머리 → 다리·아래옷 → 윗옷 → 팔 → 얼굴 → 앞머리 → (도구) → 외곽선
// 나중에 "캐릭터 옷" 기능은 같은 층 함수에 다른 옷 종류·색을 넣어 그리면 됨
import { Pixels } from './pixels.mjs';
import { C } from './palette.mjs';

const S = 16;
const INK = C.ink;
const BLUSH = '#f4a6a0';
const TOOL = { handle: C.woodDark, head: '#9aa3ad', headDark: '#6b7480' };

/**
 * 외형 프리셋 (캐릭터 만들 때 고름). 순서 = look 번호 (shared LOOK_COUNT와 같아야 함)
 * 색은 v0의 외형과 같게 두어 이미 고른 캐릭터가 알아보기 쉽게
 */
export const LOOKS = [
  {
    skin: '#f2c9a0',
    hair: { style: 'short', base: '#5b3a29', light: '#7a503a', dark: '#40281c' },
    top: { kind: 'tee', base: '#6fa8dc', light: '#9cc6ec', dark: '#4f86b8' },
    bottom: { kind: 'pants', base: '#4a5a7a', dark: '#36425c' },
    shoe: '#3b2a20',
  },
  {
    skin: '#e8b98e',
    hair: { style: 'long', base: '#2e2a33', light: '#4a4552', dark: '#1e1b22' },
    top: { kind: 'tee', base: '#7fbf7a', light: '#a6d8a0', dark: '#5c9a58' },
    bottom: { kind: 'skirt', base: '#7a5a42', dark: '#5a4232' },
    shoe: '#3b2a20',
  },
  {
    skin: '#f6d2b0',
    hair: { style: 'pony', base: '#e0b85a', light: '#f2d488', dark: '#b8903a' },
    top: { kind: 'overalls', base: '#e07a6e', light: '#f0a096', dark: '#bf5a50' },
    bottom: { kind: 'pants', base: '#3f5f6f', dark: '#2e4652' },
    shoe: '#5a3a2a',
  },
  {
    skin: '#d9a47a',
    hair: { style: 'curly', base: '#b0563e', light: '#d0785c', dark: '#843e2c' },
    top: { kind: 'jacket', base: '#f0d070', light: '#fae6a0', dark: '#c9a84a' },
    bottom: { kind: 'pants', base: '#6a5a8a', dark: '#4e4268' },
    shoe: '#3b2a20',
  },
];

// ── 층 함수: p = 16×16 Pixels, L = 외형, s = 걸음(0 서기, 1 왼발 앞, -1 오른발 앞) ──

/** 다리·아래옷 (정면·뒷면) */
function legsFront(p, L, s) {
  const { bottom, shoe } = L;
  const len = (side) => (s === side ? 2 : 3);
  for (const [x, side] of [
    [6, 1],
    [8, -1],
  ]) {
    const n = len(side);
    if (bottom.kind === 'skirt') {
      // 치마 아래로 다리(피부) → 신발
      if (n > 2) p.rect(x, 14, 2, 1, L.skin);
    } else {
      p.rect(x, 12, 2, n, bottom.base);
      p.rect(x + 1, 12, 1, n, bottom.dark);
    }
    p.rect(x, 12 + n, 2, 1, shoe);
  }
  if (bottom.kind === 'skirt') {
    p.rect(5, 12, 6, 2, bottom.base);
    p.rect(5, 13, 6, 1, bottom.dark);
  }
}

/** 다리·아래옷 (옆모습, 왼쪽을 봄) */
function legsSide(p, L, s) {
  const { bottom, shoe } = L;
  const skirt = bottom.kind === 'skirt';
  if (s === 0) {
    if (!skirt) p.rect(7, 12, 3, 3, bottom.base);
    else p.rect(7, 14, 3, 1, L.skin);
    if (!skirt) p.rect(9, 12, 1, 3, bottom.dark);
    p.rect(6, 15, 4, 1, shoe);
  } else {
    for (const x of [6, 9]) {
      if (!skirt) p.rect(x, 12, 2, 3, x === 9 ? bottom.dark : bottom.base);
      else p.rect(x, 14, 2, 1, L.skin);
    }
    p.rect(5, 15, 3, 1, shoe);
    p.rect(9, 15, 3, 1, shoe);
  }
  if (skirt) {
    p.rect(6, 12, 5, 2, bottom.base);
    p.rect(6, 13, 5, 1, bottom.dark);
  }
}

/** 윗옷: 빛은 왼쪽 위 → 왼쪽 줄 밝게, 오른쪽 줄·밑단 어둡게. view = 'front' | 'back' | 'side'(왼쪽을 봄) */
function torso(p, L, x0, w, view) {
  const { top, bottom } = L;
  p.rect(x0, 7, w, 5, top.base);
  p.rect(x0, 7, 1, 4, top.light);
  p.rect(x0 + w - 1, 7, 1, 5, top.dark);
  p.rect(x0, 11, w, 1, top.dark);
  if (top.kind === 'jacket' && view === 'front') {
    // 열린 앞섶: 가운데 흰 속옷
    p.rect(x0 + Math.floor(w / 2) - 1, 7, 2, 5, C.white);
  }
  if (top.kind === 'jacket' && view === 'side') p.rect(x0, 7, 1, 5, C.white);
  if (top.kind === 'overalls') {
    // 멜빵바지: 가슴 아래는 아래옷 색, 어깨끈 두 줄
    p.rect(x0, 9, w, 3, bottom.base);
    p.rect(x0 + w - 1, 9, 1, 3, bottom.dark);
    p.set(x0 + 1, 7, bottom.base);
    p.set(x0 + 1, 8, bottom.base);
    p.set(x0 + w - 2, 7, bottom.base);
    p.set(x0 + w - 2, 8, bottom.base);
  }
  if (top.kind === 'tee' && view === 'front') p.rect(x0 + 2, 7, 2, 1, L.skin); // 목
}

/** 팔 한쪽: 소매 2칸 + 손 1칸 */
function arm(p, L, x, y) {
  p.rect(x, y, 1, 2, L.top.dark);
  p.set(x, y + 2, L.skin);
}

/** 정면 얼굴 */
function faceFront(p, L) {
  p.rect(5, 2, 6, 5, L.skin);
  for (const x of [6, 9]) p.rect(x, 4, 1, 2, INK);
  p.set(5, 6, BLUSH);
  p.set(10, 6, BLUSH);
}

/** 머리카락 (정면). behind = 몸 뒤로 내려오는 부분만 */
function hairFront(p, L, behind) {
  const { style, base, light, dark } = L.hair;
  if (behind) {
    if (style === 'long') {
      p.rect(4, 6, 1, 3, dark);
      p.rect(11, 6, 1, 3, dark);
    }
    if (style === 'pony') p.rect(11, 3, 2, 3, dark);
    return;
  }
  p.rect(5, 1, 6, 1, base);
  p.rect(4, 2, 8, 1, base);
  p.rect(4, 3, 1, 3, base);
  p.rect(11, 3, 1, 3, base);
  if (style === 'curly') {
    p.rect(4, 3, 8, 1, base);
    p.rect(3, 3, 1, 3, base);
    p.rect(12, 3, 1, 3, base);
    for (const [x, y] of [
      [5, 1],
      [8, 2],
      [10, 1],
      [4, 4],
    ])
      p.set(x, y, light);
    p.set(3, 5, dark);
    p.set(12, 5, dark);
  } else {
    // 앞머리: 왼쪽으로 넘김
    p.rect(5, 3, 3, 1, base);
    p.set(10, 3, base);
    p.rect(6, 1, 2, 1, light);
    if (style === 'long') {
      p.rect(4, 6, 1, 1, base);
      p.rect(11, 6, 1, 1, base);
    }
  }
  p.set(4, 5, dark);
  p.set(11, 5, dark);
}

/** 머리 (뒷면): 머리카락이 머리 전체를 덮음 */
function headBack(p, L) {
  const { style, base, light, dark } = L.hair;
  p.rect(5, 1, 6, 1, base);
  p.rect(4, 2, 8, 5, base);
  p.rect(6, 1, 2, 1, light);
  p.rect(4, 6, 8, 1, dark);
  if (style === 'long') {
    p.rect(4, 6, 8, 3, base);
    p.rect(4, 8, 8, 1, dark);
  }
  if (style === 'pony') {
    p.rect(7, 6, 2, 3, base);
    p.set(8, 8, dark);
    p.rect(7, 5, 2, 1, L.top.dark); // 머리끈
  }
  if (style === 'curly') {
    p.rect(3, 3, 1, 3, base);
    p.rect(12, 3, 1, 3, base);
    p.set(6, 3, light);
    p.set(9, 5, light);
  }
}

/** 머리 (옆모습, 왼쪽을 봄) */
function headSide(p, L) {
  const { style, base, light, dark } = L.hair;
  p.rect(5, 2, 5, 5, L.skin);
  p.set(4, 5, L.skin); // 코
  p.rect(6, 4, 1, 2, INK);
  p.set(6, 6, BLUSH);
  p.rect(6, 1, 5, 1, base);
  p.rect(5, 2, 7, 1, base);
  p.rect(8, 3, 4, 3, base);
  p.rect(5, 3, 2, 1, base);
  p.set(7, 1, light);
  p.set(8, 2, light);
  p.rect(11, 3, 1, 3, dark);
  if (style === 'long') {
    p.rect(9, 6, 3, 3, base);
    p.rect(11, 6, 1, 3, dark);
  }
  if (style === 'pony') {
    p.rect(12, 3, 2, 3, base);
    p.set(13, 5, dark);
    p.set(12, 3, L.top.dark);
  }
  if (style === 'curly') {
    p.rect(5, 1, 7, 1, base);
    p.rect(12, 2, 1, 4, base);
    p.set(9, 1, light);
    p.set(10, 4, light);
  }
}

// ── 한 프레임 그리기 ──

/** 정면(back=false)·뒷면(back=true). arms = [왼팔 y, 오른팔 y] (null이면 그리지 않음) */
function drawFrontBack(p, L, s, back, arms = [8 - s, 8 + s]) {
  if (!back) hairFront(p, L, true);
  legsFront(p, L, s);
  torso(p, L, 5, 6, back ? 'back' : 'front');
  if (arms[0] !== null) arm(p, L, 4, arms[0]);
  if (arms[1] !== null) arm(p, L, 11, arms[1]);
  if (back) headBack(p, L);
  else {
    faceFront(p, L);
    hairFront(p, L, false);
  }
}

/** 옆모습(왼쪽을 봄). armX = 팔 위치 (걸을 때 앞뒤로) */
function drawSide(p, L, s, armX = 8 + s, armY = 8) {
  legsSide(p, L, s);
  torso(p, L, 6, 5, 'side');
  headSide(p, L);
  if (armX !== null) {
    p.rect(armX, armY, 2, 2, L.top.dark);
    p.set(armX, armY + 2, L.skin);
  }
}

/** 도구 (손잡이 + 머리). 칸 좌표 목록으로 */
function tool(p, handle, head) {
  for (const [x, y] of handle) p.set(x, y, TOOL.handle);
  head.forEach(([x, y], i) => p.set(x, y, i === head.length - 1 ? TOOL.headDark : TOOL.head));
}

/** 도구 쓰는 동작: phase 0 = 들어 올림, 1 = 내려침 */
const ACT = {
  down: (p, L, phase) => {
    if (phase === 0) {
      drawFrontBack(p, L, 0, false, [8, null]);
      p.rect(11, 6, 1, 2, L.top.dark);
      p.set(11, 5, L.skin);
      tool(
        p,
        [
          [12, 3],
          [12, 4],
          [12, 5],
        ],
        [
          [11, 2],
          [12, 2],
          [13, 2],
        ],
      );
    } else {
      drawFrontBack(p, L, 0, false, [8, 9]);
      tool(
        p,
        [
          [10, 11],
          [9, 12],
        ],
        [
          [7, 13],
          [8, 13],
          [9, 13],
        ],
      );
    }
  },
  left: (p, L, phase) => {
    if (phase === 0) {
      drawSide(p, L, 0, null);
      p.rect(9, 5, 2, 2, L.top.dark);
      p.set(10, 4, L.skin);
      tool(
        p,
        [
          [11, 3],
          [11, 2],
        ],
        [
          [10, 1],
          [11, 1],
          [12, 1],
        ],
      );
    } else {
      drawSide(p, L, 0, null);
      p.rect(5, 9, 2, 1, L.top.dark);
      p.set(4, 9, L.skin);
      tool(
        p,
        [
          [3, 10],
          [3, 11],
        ],
        [
          [2, 12],
          [3, 12],
          [4, 12],
        ],
      );
    }
  },
  up: (p, L, phase) => {
    if (phase === 0) {
      // 도구가 머리 뒤로 올라감 (머리보다 먼저 그려서 가려지게)
      tool(
        p,
        [
          [12, 3],
          [12, 4],
          [12, 5],
        ],
        [
          [11, 2],
          [12, 2],
          [13, 2],
        ],
      );
      drawFrontBack(p, L, 0, true, [8, null]);
      p.rect(11, 6, 1, 2, L.top.dark);
      p.set(11, 5, L.skin);
    } else {
      drawFrontBack(p, L, 0, true, [8, 7]);
      tool(p, [[12, 7]], [[12, 6]]);
    }
  },
};

/**
 * player.png: 외형마다 4줄(아래·왼쪽·오른쪽·위), 열 = 서기·걸음1·서기·걸음2 (PreloadScene과 같은 순서)
 * player_act.png: 외형마다 4줄(같은 방향 순서), 열 = 들어 올림·내려침
 */
export function buildPlayerSheets() {
  const player = new Pixels(S * 4, S * 4 * LOOKS.length);
  const act = new Pixels(S * 2, S * 4 * LOOKS.length);
  const steps = [0, 1, 0, -1];
  LOOKS.forEach((L, li) => {
    for (let col = 0; col < 4; col++) {
      const s = steps[col];
      const frames = [
        { row: 0, draw: (p) => drawFrontBack(p, L, s, false) },
        { row: 1, draw: (p) => drawSide(p, L, s) },
        { row: 2, draw: (p) => drawSide(p, L, s), flip: true },
        { row: 3, draw: (p) => drawFrontBack(p, L, s, true) },
      ];
      for (const f of frames) {
        const p = new Pixels(S, S);
        f.draw(p);
        // 걸을 때 몸이 1px 올라감 (프레임 맨 윗줄은 비어 있어서 옆 칸을 침범하지 않음)
        const bob = s === 0 ? 0 : -1;
        player.blit(p, col * S, (li * 4 + f.row) * S + bob, { flipX: !!f.flip });
      }
    }
    const dirs = [
      { row: 0, draw: ACT.down },
      { row: 1, draw: ACT.left },
      { row: 2, draw: ACT.left, flip: true },
      { row: 3, draw: ACT.up },
    ];
    for (const d of dirs)
      for (const phase of [0, 1]) {
        const p = new Pixels(S, S);
        d.draw(p, L, phase);
        act.blit(p, phase * S, (li * 4 + d.row) * S, { flipX: !!d.flip });
      }
  });
  for (let r = 0; r < 4 * LOOKS.length; r++) {
    for (let c = 0; c < 4; c++) player.outline(c * S, r * S, S, S, INK);
    for (let c = 0; c < 2; c++) act.outline(c * S, r * S, S, S, INK);
  }
  return { player, act };
}
