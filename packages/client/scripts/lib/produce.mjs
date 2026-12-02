// 수확한 작물 아이콘 (produce.png, 16×16 × 8열) — docs/ART_STYLE.md 1·4장
// 순서 = packages/shared/data/crops.json (shared items.ts의 작물 아이템 icon.frame)
// 빛은 왼쪽 위: 둥근 것은 ball()로 3단계(빛·기본·그늘) + 반짝임 한 점, 외곽선은 아이템과 같은 색
import { Pixels } from './pixels.mjs';

const S = 16;
const OUTLINE = '#1b2430';
const LEAF = { base: '#5aa648', light: '#86cc68', dark: '#3a7a2e' };

/** 두 색을 t(0~1)만큼 섞음 */
export function mix(a, b, t) {
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(n(a, i) * (1 - t) + n(b, i) * t));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** 기본색에서 빛·그늘 색 */
const tones = (base, light) => ({ base, light, dark: mix(base, '#2b2233', 0.35) });

/** 타원을 빛 방향에 맞춰 3단계로 칠함 (+ 반짝임 한 점) */
function ball(p, cx, cy, rx, ry, t, shine = true) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const d = dx + dy;
      p.set(x, y, d < -0.75 ? t.light : d > 0.6 ? t.dark : t.base);
    }
  if (shine) p.set(Math.round(cx - rx * 0.5), Math.round(cy - ry * 0.55), '#ffffffcc');
}

/** 잎 (작은 타원 3단계, 반짝임 없음) */
const leaf = (p, cx, cy, rx, ry, t = LEAF) => ball(p, cx, cy, rx, ry, t, false);

/** 옥수수: 낟알 격자 + 아래쪽 껍질 */
function corn(p, kernel, kernelLight) {
  const t = tones(kernel, kernelLight);
  ball(p, 8, 7, 3.2, 6, t, false);
  for (let y = 2; y <= 12; y += 2)
    for (let x = 6; x <= 10; x += 2) if (p.alpha(x, y)) p.set(x, y, t.dark);
  p.set(6, 3, '#ffffffcc');
  leaf(p, 5, 12, 2.2, 3.2);
  leaf(p, 11, 12, 2.2, 3.2);
  p.rect(7, 13, 2, 2, LEAF.dark);
}

/** 뿌리채소 꼭대기 잎 */
function rootLeaves(p, y = 1) {
  p.rect(7, y + 1, 1, 3, LEAF.dark);
  p.rect(9, y + 1, 1, 3, LEAF.dark);
  leaf(p, 6, y + 1.5, 1.6, 2);
  leaf(p, 10, y + 1.5, 1.6, 2);
  leaf(p, 8, y + 0.8, 1.4, 1.8);
}

/** 작물 id → 그리기 */
const DRAW = {
  spinach: (p) => {
    // 잎 세 장을 부채꼴로 (잎맥이 보이게), 아래는 줄기를 끈으로 묶음
    const t = tones('#3f8f3a', '#62b04f');
    p.rect(6, 10, 1, 4, '#9ac87a');
    p.rect(9, 10, 1, 4, '#9ac87a');
    p.rect(7, 9, 2, 5, '#b4d88e');
    leaf(p, 4.5, 6.5, 2.4, 4, t);
    leaf(p, 11.5, 6.5, 2.4, 4, t);
    leaf(p, 8, 5, 2.6, 4.5, tones('#4a9c42', '#72c05c'));
    for (let y = 2; y <= 8; y++) p.set(8, y, '#9ad07a');
    for (const [x, y] of [
      [4, 4],
      [4, 6],
      [5, 8],
      [12, 4],
      [12, 6],
      [11, 8],
    ])
      p.set(x, y, '#78b85c');
    p.rect(6, 12, 4, 1, '#d9a85a'); // 묶은 끈
  },
  potato: (p) => {
    ball(p, 8, 9, 6, 4.5, tones('#c9a06a', '#e8c894'));
    for (const [x, y] of [
      [6, 8],
      [10, 10],
      [11, 7],
    ])
      p.set(x, y, '#8a6a3c');
  },
  strawberry: (p) => {
    const t = tones('#e0443c', '#ff7a6e');
    ball(p, 8, 8, 5.5, 4.5, t);
    ball(p, 8, 11, 3.5, 3, t, false);
    for (const [x, y] of [
      [6, 9],
      [9, 8],
      [11, 9],
      [7, 11],
      [9, 12],
    ])
      p.set(x, y, '#ffe38a');
    leaf(p, 6, 4, 2.2, 1.4);
    leaf(p, 10, 4, 2.2, 1.4);
    p.rect(8, 2, 1, 2, LEAF.dark);
  },
  tomato: (p) => {
    ball(p, 8, 9, 6, 5.2, tones('#e04a3a', '#ff8068'));
    for (const [x, y] of [
      [6, 4],
      [7, 4],
      [9, 4],
      [10, 4],
      [8, 3],
      [8, 5],
    ])
      p.set(x, y, LEAF.dark);
    p.set(8, 2, LEAF.base);
  },
  corn: (p) => corn(p, '#f2cf4a', '#ffe68a'),
  watermelon: (p) => {
    ball(p, 8, 8.5, 6.5, 5.5, tones('#3f8f45', '#7cc46c'));
    for (const x of [4, 7, 10, 13])
      for (let y = 4; y <= 13; y++) if (p.alpha(x, y) && (x + y) % 3) p.set(x, y, '#2a6a30');
    p.set(5, 5, '#ffffffcc');
  },
  carrot: (p) => {
    const t = tones('#ee8a2c', '#ffb060');
    for (let y = 5; y <= 14; y++) {
      const w = Math.max(1, Math.round(5 - (y - 5) * 0.5));
      for (let x = 8 - Math.ceil(w / 2); x < 8 - Math.ceil(w / 2) + w; x++)
        p.set(
          x,
          y,
          x === 8 - Math.ceil(w / 2) ? t.light : x >= 8 + Math.floor(w / 2) - 1 ? t.dark : t.base,
        );
    }
    for (const y of [7, 10]) p.set(7, y, t.dark);
    rootLeaves(p, 0);
  },
  sweet_potato: (p) => {
    const t = tones('#a0507a', '#c8789e');
    ball(p, 6.5, 9.5, 4, 3.5, t);
    ball(p, 10, 7.5, 4, 3.5, t, false);
    p.set(3, 12, '#7a3a5a');
    p.set(13, 5, '#7a3a5a');
  },
  pumpkin: (p) => {
    const t = tones('#e8862a', '#ffae58');
    ball(p, 8, 9, 6.5, 5.2, t);
    for (const x of [6, 10]) for (let y = 5; y <= 13; y++) if (p.alpha(x, y)) p.set(x, y, t.dark);
    p.rect(7, 2, 2, 3, '#7a5236');
    leaf(p, 11, 3.5, 2, 1.3);
  },
  winter_radish: (p) => {
    const t = tones('#f2efe6', '#ffffff');
    ball(p, 8, 10, 3.5, 5, { ...t, dark: '#cfc8b8' });
    p.rect(7, 5, 3, 2, '#c8e0a0');
    rootLeaves(p, 0.5);
  },
  napa_cabbage: (p) => {
    ball(p, 8, 8, 4.5, 6.5, tones('#b8dc8a', '#e2f4c0'), false);
    ball(p, 8, 11, 3.5, 3.5, { base: '#f2f4e6', light: '#ffffff', dark: '#d8dcc4' }, false);
    for (let y = 3; y <= 12; y++) if (p.alpha(8, y)) p.set(8, y, '#e8f2d0');
    p.set(6, 3, '#ffffffcc');
  },
  broccoli: (p) => {
    p.rect(7, 9, 3, 6, '#9ac87a');
    p.rect(9, 9, 1, 6, '#78a85c');
    const t = tones('#4f8f3e', '#78b85c');
    for (const [x, y, r] of [
      [5, 7, 3],
      [11, 7, 3],
      [8, 5, 3.3],
      [8, 8.5, 2.6],
    ])
      ball(p, x, y, r, r, t, false);
    p.set(6, 4, '#a8d88a');
  },
  cherry_radish: (p) => {
    ball(p, 8, 10, 4.5, 4, tones('#f07aa8', '#ffc0d8'));
    p.set(8, 14, '#f2efe6');
    rootLeaves(p, 1);
  },
  star_melon: (p) => {
    ball(p, 8, 8.5, 6, 5.5, tones('#e8c83a', '#fff08a'), false);
    // 별 무늬
    for (const [x, y] of [
      [8, 6],
      [7, 8],
      [8, 8],
      [9, 8],
      [6, 8],
      [10, 8],
      [8, 9],
      [7, 10],
      [9, 10],
    ])
      p.set(x, y, '#fffbe0');
    p.rect(7, 2, 2, 2, '#7a5236');
  },
  violet_corn: (p) => corn(p, '#8a4ac8', '#c09af0'),
  green_onion: (p) => {
    // 가는 초록 줄기 셋, 아래 흰 뿌리, 가운데를 끈으로 묶음
    for (const [x, top] of [
      [5, 2],
      [8, 1],
      [11, 3],
    ]) {
      p.rect(x, top, 2, 9 - top, '#5fae4e');
      p.set(x, top, '#a8dc8a');
      p.rect(x, 10, 2, 3, '#f4f4ea');
      p.set(x, 13, '#d8d0c0');
    }
    p.rect(4, 8, 9, 1, '#d9a85a');
  },
  snow_cabbage: (p) => {
    const t = tones('#bcdcee', '#ffffff');
    ball(p, 8, 9, 6, 5.5, t, false);
    ball(p, 8, 9, 3.5, 3.2, { base: '#e6f4fb', light: '#ffffff', dark: '#a8cce0' }, false);
    p.set(5, 6, '#ffffffcc');
    for (const [x, y] of [
      [4, 10],
      [12, 9],
      [8, 14],
    ])
      p.set(x, y, '#8ab8d0');
  },
};

/** produce.png 만들기. ids = crops.json 순서의 작물 id */
export function buildProduceSheet(ids) {
  const cols = 8;
  const sheet = new Pixels(S * cols, S * Math.ceil(ids.length / cols));
  ids.forEach((id, i) => {
    const draw = DRAW[id];
    if (!draw) throw new Error(`수확물 그림 없음: ${id}`);
    const p = new Pixels(S, S);
    draw(p);
    p.outline(0, 0, S, S, OUTLINE);
    sheet.blit(p, (i % cols) * S, Math.floor(i / cols) * S);
  });
  return sheet;
}
