// 움직이는 맵 장식 (life.png, 16×16 칸 8×2) — client src/world/mapLife.ts의 LIFE 번호와 같은 순서
// 0 굴뚝 · 1·2 노랑 나비(편 날개·접은 날개) · 3·4 분홍 나비 · 5·6 하늘 나비 · 7·8·9 연기 (작음→큼)
// 10·11·12 키 큰 풀 (왼쪽·가운데·오른쪽으로 기움) · 13·14 물결 (생김·다 핌) · 15 물방울
import { Pixels } from './pixels.mjs';
import { C, GROUND, TREE } from './palette.mjs';

const S = 16;
export const LIFE_COLS = 8;
export const LIFE_ROWS = 2;

/** 나비 한 마리: 날개 색 [빛, 바탕, 그늘] */
function butterfly(p, wing, open) {
  const body = TREE.ink;
  p.rect(7, 6, 1, 4, body);
  p.set(6, 5, body);
  p.set(8, 5, body);
  if (open) {
    // 위 날개 큼·아래 날개 작음, 양쪽
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? 3 : 8;
      p.rect(x0, 5, 4, 3, wing[1]);
      p.set(side < 0 ? 3 : 11, 5, wing[0]);
      p.set(side < 0 ? 4 : 10, 6, wing[0]);
      p.rect(side < 0 ? 4 : 8, 8, 3, 2, wing[2]);
      p.set(side < 0 ? 3 : 11, 7, wing[2]);
    }
  } else {
    // 접은 날개: 몸 양옆에 좁게 위로
    p.rect(5, 4, 2, 4, wing[1]);
    p.rect(8, 4, 2, 4, wing[1]);
    p.set(5, 4, wing[0]);
    p.set(9, 4, wing[0]);
    p.rect(6, 8, 1, 1, wing[2]);
    p.rect(8, 8, 1, 1, wing[2]);
  }
  p.outline(0, 0, S, S, TREE.ink + 'aa');
}

/** 연기 한 덩이: 반지름 r, 위는 밝게 */
function puff(p, r) {
  const cx = 8;
  const cy = 9;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > r) continue;
      const top = y + 0.5 < cy - r * 0.3;
      p.set(x, y, d > r - 1 ? '#c9c4cccc' : top ? '#f4f1f4dd' : '#dedae0dd');
    }
}

/** 키 큰 풀 한 포기: 잎 세 장, lean = -1 왼쪽 · 0 · 1 오른쪽 */
function tallGrass(p, lean) {
  const blades = [
    [6, 9, -1],
    [8, 12, 0],
    [10, 8, 1],
  ];
  for (const [bx, h, dir] of blades)
    for (let i = 0; i < h; i++) {
      const t = i / h;
      const x = Math.round(bx + dir * t * 1.5 + lean * t * t * 2.5);
      const c = t < 0.35 ? C.leafDark : t < 0.8 ? C.leaf : C.leafLight;
      p.set(x, 15 - i, c);
    }
  p.set(8 + lean * 2, 3, TREE.leaf[4]);
}

/** 물결: 가운데의 가는 줄이 양쪽으로 퍼지고 옅은 뒷선이 생긴다. */
function wave(p, full) {
  const water = GROUND.water;
  if (!full) {
    p.set(6, 8, water[4]);
    p.rect(7, 8, 2, 1, water[5]);
    p.set(9, 8, water[4]);
    return;
  }

  p.set(3, 8, water[4]);
  p.set(4, 8, water[5]);
  p.set(7, 7, water[5]);
  p.set(8, 8, water[6]);
  p.set(9, 8, water[5]);
  p.set(11, 7, water[5]);
  p.set(12, 8, water[4]);

  p.rect(6, 9, 2, 1, water[4]);
}

export function buildLife() {
  const sheet = new Pixels(S * LIFE_COLS, S * LIFE_ROWS);
  const at = (i, draw) => {
    const p = new Pixels(S, S);
    draw(p);
    sheet.blit(p, (i % LIFE_COLS) * S, Math.floor(i / LIFE_COLS) * S);
  };
  // 0 굴뚝: 돌 벽돌 (엇갈린 줄눈), 위는 넓은 돌 테두리와 어두운 구멍
  at(0, (p) => {
    for (let y = 5; y < 16; y++)
      for (let x = 5; x < 11; x++) {
        const row = Math.floor((y - 5) / 3);
        const joint = (y - 5) % 3 === 2 || (x + (row % 2) * 2) % 4 === 0;
        let c = joint ? C.stoneDark : C.stone;
        if (x === 5 && !joint) c = C.stoneLight;
        if (x === 10) c = C.stoneDark;
        p.set(x, y, c);
      }
    p.rect(4, 3, 8, 2, C.stoneLight);
    p.rect(4, 4, 8, 1, C.stone);
    p.rect(5, 3, 6, 1, '#4a4440');
    p.outline(0, 0, S, S, C.ink);
  });
  const wings = [
    [C.white, C.yellow, '#e8c45a'],
    ['#fde6ee', C.pink, '#e08aa6'],
    [C.white, '#a8d4f0', '#7fb2d8'],
  ];
  wings.forEach((w, i) => {
    at(1 + i * 2, (p) => butterfly(p, w, true));
    at(2 + i * 2, (p) => butterfly(p, w, false));
  });
  [2.5, 3.5, 4.5].forEach((r, i) => at(7 + i, (p) => puff(p, r)));
  [-1, 0, 1].forEach((lean, i) => at(10 + i, (p) => tallGrass(p, lean)));
  at(13, (p) => wave(p, false));
  at(14, (p) => wave(p, true));
  // 15 물방울
  at(15, (p) => {
    p.rect(7, 7, 2, 2, C.waterLight);
    p.set(7, 7, C.white);
    p.set(7, 6, GROUND.water[5]);
  });
  return sheet;
}
