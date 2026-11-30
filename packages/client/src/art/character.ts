// 캐릭터 그림: 옷 조합(Outfit)대로 16×16 프레임을 그림 — docs/ART_STYLE.md 5장
// 게임(옷장·다른 사람 옷)과 그림 생성 스크립트(scripts/gen-art.mjs → player.png) 둘 다 이 파일을 씀
// 그리는 순서: 뒷머리 → 다리·아래옷 → 윗옷 → 팔 → 얼굴 → 앞머리 → 모자 → (도구) → 외곽선
// TypeScript 매개변수 속성(constructor(private x)) 금지: 스크립트가 Node 타입 지우기로 읽음
import {
  CLOTH_COLORS,
  HAIR_COLORS,
  SKINS,
  type BottomKind,
  type HairStyle,
  type HatKind,
  type Outfit,
  type Tone,
  type TopKind,
} from '@mmo/shared';

const S = 16;
const INK = '#2b2233';
const BLUSH = '#f4a6a0';
const WHITE = '#fbf6ea';
const SHOE = '#3b2a20';
const TOOL = { handle: '#86603f', head: '#9aa3ad', headDark: '#6b7480' };

/** RGBA 픽셀 그림 (브라우저·Node 둘 다) */
export class PixelBuf {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8ClampedArray;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  set(x: number, y: number, color: string) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const n = parseInt(color.slice(1), 16);
    const i = (y * this.w + x) * 4;
    if (color.length === 9) {
      this.data[i] = (n >>> 24) & 255;
      this.data[i + 1] = (n >>> 16) & 255;
      this.data[i + 2] = (n >>> 8) & 255;
      this.data[i + 3] = n & 255;
    } else {
      this.data[i] = (n >>> 16) & 255;
      this.data[i + 1] = (n >>> 8) & 255;
      this.data[i + 2] = n & 255;
      this.data[i + 3] = 255;
    }
  }

  rect(x: number, y: number, w: number, h: number, color: string) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, color);
  }

  alpha(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[(y * this.w + x) * 4 + 3]!;
  }

  /** 다른 그림을 (dx, dy)에 복사 (투명은 건너뜀) */
  blit(src: PixelBuf, dx: number, dy: number, flipX = false) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const sx = flipX ? src.w - 1 - x : x;
        const i = (y * src.w + sx) * 4;
        if (!src.data[i + 3]) continue;
        const tx = dx + x;
        const ty = dy + y;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        this.data.set(src.data.subarray(i, i + 4), (ty * this.w + tx) * 4);
      }
  }

  /** (x0, y0, w, h) 칸 안에서 불투명 픽셀 둘레에 외곽선 */
  outline(x0: number, y0: number, w: number, h: number, color: string) {
    const marks: [number, number][] = [];
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        if (this.alpha(x, y) > 0) continue;
        const near = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([ox, oy]) => {
          const nx = x + ox!;
          const ny = y + oy!;
          return nx >= x0 && ny >= y0 && nx < x0 + w && ny < y0 + h && this.alpha(nx, ny) > 0;
        });
        if (near) marks.push([x, y]);
      }
    for (const [x, y] of marks) this.set(x, y, color);
  }
}

type P = PixelBuf;

/** 옷 조합을 그릴 색으로 */
interface Look {
  skin: string;
  hair: Tone & { style: HairStyle };
  top: Tone & { kind: TopKind };
  bottom: Tone & { kind: BottomKind };
  hat: (Tone & { kind: Exclude<HatKind, 'none'> }) | null;
}

export function resolveLook(o: Outfit): Look {
  return {
    skin: SKINS[o.skin] ?? SKINS[0],
    hair: { ...HAIR_COLORS[o.hairColor], style: o.hair },
    top: { ...CLOTH_COLORS[o.topColor], kind: o.top },
    bottom: { ...CLOTH_COLORS[o.bottomColor], kind: o.bottom },
    hat: o.hat === 'none' ? null : { ...CLOTH_COLORS[o.hatColor], kind: o.hat },
  };
}

// ── 층 함수 (s = 걸음: 0 서기, 1 왼발 앞, -1 오른발 앞) ──

/** 다리·아래옷 (정면·뒷면) */
function legsFront(p: P, L: Look, s: number) {
  const { bottom } = L;
  for (const [x, side] of [
    [6, 1],
    [8, -1],
  ] as const) {
    const n = s === side ? 2 : 3;
    if (bottom.kind === 'skirt') {
      if (n > 2) p.rect(x, 14, 2, 1, L.skin);
    } else if (bottom.kind === 'shorts') {
      p.rect(x, 12, 2, 1, bottom.base);
      p.set(x + 1, 12, bottom.dark);
      p.rect(x, 13, 2, n - 1, L.skin);
    } else {
      p.rect(x, 12, 2, n, bottom.base);
      p.rect(x + 1, 12, 1, n, bottom.dark);
    }
    p.rect(x, 12 + n, 2, 1, SHOE);
  }
  if (bottom.kind === 'skirt') {
    p.rect(5, 12, 6, 2, bottom.base);
    p.rect(5, 13, 6, 1, bottom.dark);
  }
}

/** 다리·아래옷 (옆모습, 왼쪽을 봄) */
function legsSide(p: P, L: Look, s: number) {
  const { bottom } = L;
  const skirt = bottom.kind === 'skirt';
  const shorts = bottom.kind === 'shorts';
  const leg = (x: number, w: number, dark: boolean) => {
    if (skirt) p.rect(x, 14, w, 1, L.skin);
    else if (shorts) {
      p.rect(x, 12, w, 1, dark ? bottom.dark : bottom.base);
      p.rect(x, 13, w, 2, L.skin);
    } else p.rect(x, 12, w, 3, dark ? bottom.dark : bottom.base);
  };
  if (s === 0) {
    leg(7, 3, false);
    if (!skirt && !shorts) p.rect(9, 12, 1, 3, bottom.dark);
    p.rect(6, 15, 4, 1, SHOE);
  } else {
    leg(6, 2, false);
    leg(9, 2, true);
    p.rect(5, 15, 3, 1, SHOE);
    p.rect(9, 15, 3, 1, SHOE);
  }
  if (skirt) {
    p.rect(6, 12, 5, 2, bottom.base);
    p.rect(6, 13, 5, 1, bottom.dark);
  }
}

/** 윗옷: 빛은 왼쪽 위 → 왼쪽 줄 밝게, 오른쪽 줄·밑단 어둡게 */
function torso(p: P, L: Look, x0: number, w: number, view: 'front' | 'back' | 'side') {
  const { top, bottom } = L;
  p.rect(x0, 7, w, 5, top.base);
  p.rect(x0, 7, 1, 4, top.light);
  p.rect(x0 + w - 1, 7, 1, 5, top.dark);
  p.rect(x0, 11, w, 1, top.dark);
  const mid = x0 + Math.floor(w / 2) - 1;
  switch (top.kind) {
    case 'jacket':
      if (view === 'front') p.rect(mid, 7, 2, 5, WHITE);
      if (view === 'side') p.rect(x0, 7, 1, 5, WHITE);
      break;
    case 'overalls':
      p.rect(x0, 9, w, 3, bottom.base);
      p.rect(x0 + w - 1, 9, 1, 3, bottom.dark);
      for (const x of [x0 + 1, x0 + w - 2]) {
        p.set(x, 7, bottom.base);
        p.set(x, 8, bottom.base);
      }
      break;
    case 'hoodie':
      if (view === 'front') {
        p.rect(mid, 7, 2, 1, top.dark); // 후드 끈 자리
        p.rect(x0 + 1, 10, w - 2, 1, top.dark); // 앞주머니
      }
      break;
    case 'sweater':
      p.rect(x0, 9, w, 1, top.light); // 가로 줄무늬
      if (view === 'front') p.rect(mid, 7, 2, 1, top.dark); // 목 둘레
      break;
    case 'tee':
      if (view === 'front') p.rect(x0 + 2, 7, 2, 1, L.skin); // 목
      break;
  }
}

/** 후드: 머리 뒤로 내려온 모자 부분 (뒷면·옆모습, 머리를 그린 뒤) */
function hood(p: P, L: Look, view: 'back' | 'side') {
  if (L.top.kind !== 'hoodie') return;
  if (view === 'back') {
    p.rect(5, 6, 6, 2, L.top.base);
    p.rect(5, 7, 6, 1, L.top.dark);
  } else {
    p.rect(9, 6, 2, 2, L.top.base);
    p.set(10, 7, L.top.dark);
  }
}

function arm(p: P, L: Look, x: number, y: number) {
  p.rect(x, y, 1, 2, L.top.dark);
  p.set(x, y + 2, L.skin);
}

function faceFront(p: P, L: Look) {
  p.rect(5, 2, 6, 5, L.skin);
  for (const x of [6, 9]) p.rect(x, 4, 1, 2, INK);
  p.set(5, 6, BLUSH);
  p.set(10, 6, BLUSH);
}

/** 머리카락 (정면). behind = 몸 뒤로 내려오는 부분만 */
function hairFront(p: P, L: Look, behind: boolean) {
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
  switch (style) {
    case 'curly':
      p.rect(4, 3, 8, 1, base);
      p.rect(3, 3, 1, 3, base);
      p.rect(12, 3, 1, 3, base);
      for (const [x, y] of [
        [5, 1],
        [8, 2],
        [10, 1],
        [4, 4],
      ] as const)
        p.set(x, y, light);
      p.set(3, 5, dark);
      p.set(12, 5, dark);
      break;
    case 'bob':
      // 일자 앞머리 + 턱까지 오는 옆머리
      p.rect(5, 3, 6, 1, base);
      p.rect(4, 3, 1, 4, base);
      p.rect(11, 3, 1, 4, base);
      p.rect(6, 1, 3, 1, light);
      p.set(4, 6, dark);
      p.set(11, 6, dark);
      break;
    case 'spiky':
      // 위로 솟은 머리끝
      for (const x of [5, 7, 9]) p.set(x, 1, light);
      p.set(6, 1, base);
      p.rect(5, 3, 2, 1, base);
      p.set(9, 3, base);
      break;
    default:
      p.rect(5, 3, 3, 1, base);
      p.set(10, 3, base);
      p.rect(6, 1, 2, 1, light);
      if (style === 'long') {
        p.rect(4, 6, 1, 1, base);
        p.rect(11, 6, 1, 1, base);
      }
  }
  if (style !== 'bob') {
    p.set(4, 5, dark);
    p.set(11, 5, dark);
  }
}

function headBack(p: P, L: Look) {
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
    p.rect(7, 5, 2, 1, L.top.dark);
  }
  if (style === 'curly') {
    p.rect(3, 3, 1, 3, base);
    p.rect(12, 3, 1, 3, base);
    p.set(6, 3, light);
    p.set(9, 5, light);
  }
  if (style === 'spiky') for (const x of [5, 7, 9]) p.set(x, 1, light);
}

function headSide(p: P, L: Look) {
  const { style, base, light, dark } = L.hair;
  p.rect(5, 2, 5, 5, L.skin);
  p.set(4, 5, L.skin);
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
  if (style === 'bob') {
    p.rect(8, 3, 4, 4, base);
    p.set(11, 6, dark);
  }
  if (style === 'spiky') for (const x of [6, 8, 10]) p.set(x, 1, light);
}

/** 모자 (머리를 다 그린 뒤). view: 정면·뒷면은 같은 모양, 옆모습은 왼쪽을 봄 */
function hat(p: P, L: Look, view: 'front' | 'back' | 'side') {
  const h = L.hat;
  if (!h) return;
  const side = view === 'side';
  switch (h.kind) {
    case 'straw': {
      const [cx, cw] = side ? [6, 5] : [5, 6];
      p.rect(cx, 1, cw, 1, h.base);
      p.set(cx, 1, h.light);
      p.rect(side ? 3 : 2, 2, side ? 10 : 12, 1, h.base);
      p.set(side ? 3 : 2, 2, h.dark);
      p.set(side ? 12 : 13, 2, h.dark);
      p.rect(cx, 2, cw, 1, '#c05a4a'); // 띠
      break;
    }
    case 'flower': {
      const xs = side ? [6, 7, 8, 9, 10] : [5, 6, 7, 8, 9, 10];
      xs.forEach((x, i) => p.set(x, 1, i % 2 ? WHITE : h.base));
      p.set(side ? 11 : 4, 2, '#5aa648');
      if (!side) p.set(11, 2, '#5aa648');
      break;
    }
    case 'beanie': {
      const [x, w] = side ? [5, 7] : [4, 8];
      p.rect(x + 1, 1, w - 2, 1, h.base);
      p.rect(x, 2, w, 1, h.base);
      p.set(x + 2, 1, h.light);
      p.rect(x, 3, w, 1, h.dark); // 접은 단
      break;
    }
    case 'cap': {
      const [x, w] = side ? [5, 7] : [4, 8];
      p.rect(x + 1, 1, w - 2, 1, h.base);
      p.rect(x, 2, w, 1, h.base);
      p.set(x + 1, 1, h.light);
      if (view === 'front') p.rect(4, 3, 8, 1, h.dark); // 챙
      if (view === 'side') p.rect(2, 3, 5, 1, h.dark);
      if (view === 'back') p.rect(6, 3, 4, 1, h.dark); // 뒤 끈
      break;
    }
  }
}

// ── 한 프레임 ──

/** 정면(back=false)·뒷면(back=true). arms = [왼팔 y, 오른팔 y] (null이면 안 그림) */
function drawFrontBack(
  p: P,
  L: Look,
  s: number,
  back: boolean,
  arms: [number | null, number | null] = [8 - s, 8 + s],
) {
  if (!back) hairFront(p, L, true);
  legsFront(p, L, s);
  torso(p, L, 5, 6, back ? 'back' : 'front');
  if (arms[0] !== null) arm(p, L, 4, arms[0]);
  if (arms[1] !== null) arm(p, L, 11, arms[1]);
  if (back) {
    headBack(p, L);
    hood(p, L, 'back');
    hat(p, L, 'back');
  } else {
    faceFront(p, L);
    hairFront(p, L, false);
    hat(p, L, 'front');
  }
}

/** 옆모습(왼쪽을 봄). armX = 팔 위치 (걸을 때 앞뒤로), null이면 안 그림 */
function drawSide(p: P, L: Look, s: number, armX: number | null = 8 + s, armY = 8) {
  legsSide(p, L, s);
  torso(p, L, 6, 5, 'side');
  headSide(p, L);
  hood(p, L, 'side');
  hat(p, L, 'side');
  if (armX !== null) {
    p.rect(armX, armY, 2, 2, L.top.dark);
    p.set(armX, armY + 2, L.skin);
  }
}

type XY = readonly (readonly [number, number])[];
function tool(p: P, handle: XY, head: XY) {
  for (const [x, y] of handle) p.set(x, y, TOOL.handle);
  head.forEach(([x, y], i) => p.set(x, y, i === head.length - 1 ? TOOL.headDark : TOOL.head));
}

const RAISED: [XY, XY] = [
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
];

/** 도구 쓰는 동작: phase 0 = 들어 올림, 1 = 내려침 */
const ACT = {
  down(p: P, L: Look, phase: number) {
    if (phase === 0) {
      drawFrontBack(p, L, 0, false, [8, null]);
      p.rect(11, 6, 1, 2, L.top.dark);
      p.set(11, 5, L.skin);
      tool(p, ...RAISED);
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
  left(p: P, L: Look, phase: number) {
    drawSide(p, L, 0, null);
    if (phase === 0) {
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
  up(p: P, L: Look, phase: number) {
    if (phase === 0) {
      tool(p, ...RAISED); // 머리 뒤로 올라감 (먼저 그려서 가려지게)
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
 * 옷 한 벌의 그림.
 * walk: 64×64, 4줄(아래·왼쪽·오른쪽·위) × 열(서기·걸음1·서기·걸음2)
 * act: 32×64, 4줄(같은 방향 순서) × 열(들어 올림·내려침)
 */
export function drawOutfit(o: Outfit): { walk: PixelBuf; act: PixelBuf } {
  const L = resolveLook(o);
  const walk = new PixelBuf(S * 4, S * 4);
  const act = new PixelBuf(S * 2, S * 4);
  const steps = [0, 1, 0, -1];
  for (let col = 0; col < 4; col++) {
    const s = steps[col]!;
    const frames: { row: number; draw: (p: P) => void; flip?: boolean }[] = [
      { row: 0, draw: (p) => drawFrontBack(p, L, s, false) },
      { row: 1, draw: (p) => drawSide(p, L, s) },
      { row: 2, draw: (p) => drawSide(p, L, s), flip: true },
      { row: 3, draw: (p) => drawFrontBack(p, L, s, true) },
    ];
    for (const f of frames) {
      const p = new PixelBuf(S, S);
      f.draw(p);
      // 걸을 때 몸이 1px 올라감 (프레임 맨 윗줄은 비워 두어 옆 칸을 침범하지 않음)
      walk.blit(p, col * S, f.row * S + (s === 0 ? 0 : -1), !!f.flip);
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
      const p = new PixelBuf(S, S);
      d.draw(p, L, phase);
      act.blit(p, phase * S, d.row * S, !!d.flip);
    }
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) walk.outline(c * S, r * S, S, S, INK);
    for (let c = 0; c < 2; c++) act.outline(c * S, r * S, S, S, INK);
  }
  return { walk, act };
}
