// 캐릭터 그림: 옷 조합(Outfit)대로 16×32 프레임(머리·몸·다리, 발밑이 맨 아랫줄)을 그림 — docs/ART_STYLE.md 5장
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

/** 캐릭터 프레임 크기 (발밑이 프레임 맨 아랫줄에 닿음) */
export const CHAR_W = 16;
export const CHAR_H = 32;
const INK = '#2b2233';
const BLUSH = '#f4a6a0';
const WHITE = '#fbf6ea';
const SHOE = '#3b2a20';
const SHOE_LIGHT = '#5a4234';
const LEAF = '#5aa648';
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

/** 색을 f배로 (1보다 작으면 어둡게) */
function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `#${[16, 8, 0]
    .map((s) =>
      Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** 옷 조합을 그릴 색으로 */
interface Look {
  skin: string;
  /** 얼굴 오른쪽 그늘·뒷다리 */
  skinDark: string;
  mouth: string;
  hair: Tone & { style: HairStyle };
  top: Tone & { kind: TopKind };
  bottom: Tone & { kind: BottomKind };
  hat: (Tone & { kind: Exclude<HatKind, 'none'> }) | null;
  /** 눈 감음 (깜빡임·끄덕임·기뻐하기) */
  shut?: boolean;
}

export function resolveLook(o: Outfit): Look {
  const skin = SKINS[o.skin] ?? SKINS[0];
  return {
    skin,
    skinDark: shade(skin, 0.88),
    mouth: shade(skin, 0.72),
    hair: { ...HAIR_COLORS[o.hairColor], style: o.hair },
    top: { ...CLOTH_COLORS[o.topColor], kind: o.top },
    bottom: { ...CLOTH_COLORS[o.bottomColor], kind: o.bottom },
    hat: o.hat === 'none' ? null : { ...CLOTH_COLORS[o.hatColor], kind: o.hat },
  };
}

// ── 몸의 줄 (16×32 프레임, 발밑이 맨 아랫줄) ──
// 머리 3~14줄 · 윗옷 15~22줄 · 허리 23줄 · 다리 24~29줄 · 신발 30~31줄
const TOP_Y = 15;
const HEM_Y = 22;
const WAIST_Y = 23;
const FOOT_Y = 30;

// ── 층 함수 (s = 걸음: 0 서기, 1 왼발 앞, -1 오른발 앞) ──

/** 다리·아래옷 (정면·뒷면): 왼다리 5~7칸, 오른다리 8~10칸. 든 발은 1px 위 */
function legsFront(p: P, L: Look, s: number) {
  const { bottom } = L;
  const skirt = bottom.kind === 'skirt';
  const shorts = bottom.kind === 'shorts';
  if (!skirt) {
    p.rect(4, WAIST_Y, 8, 1, bottom.base);
    p.set(11, WAIST_Y, bottom.dark);
  }
  for (const [x, side] of [
    [5, 1],
    [8, -1],
  ] as const) {
    const foot = FOOT_Y - (s === side ? 1 : 0);
    // 맨다리는 2칸 (바깥쪽)
    const bare = side === 1 ? x : x + 1;
    if (skirt) {
      p.rect(bare, 27, 2, foot - 27, L.skin);
      p.rect(bare + 1, 27, 1, foot - 27, L.skinDark);
    } else if (shorts) {
      p.rect(x, 24, 3, 2, bottom.base);
      p.rect(x + 2, 24, 1, 2, bottom.dark);
      p.rect(bare, 26, 2, foot - 26, L.skin);
      p.rect(bare + 1, 26, 1, foot - 26, L.skinDark);
    } else {
      p.rect(x, 24, 3, foot - 24, bottom.base);
      p.rect(x + 2, 24, 1, foot - 24, bottom.dark);
    }
    p.rect(x, foot, 3, 2, SHOE);
    p.set(x, foot, SHOE_LIGHT);
  }
  if (skirt) {
    p.rect(4, WAIST_Y, 8, 3, bottom.base);
    p.rect(4, 24, 1, 2, bottom.light);
    p.rect(11, WAIST_Y, 1, 3, bottom.dark);
    p.rect(3, 26, 10, 1, bottom.dark); // 퍼진 치맛단
  }
}

/** 다리·아래옷 (옆모습, 왼쪽을 봄) */
function legsSide(p: P, L: Look, s: number) {
  const { bottom } = L;
  const skirt = bottom.kind === 'skirt';
  const shorts = bottom.kind === 'shorts';
  const leg = (x: number, w: number, dark: boolean) => {
    const cloth = dark ? bottom.dark : bottom.base;
    const skin = dark ? L.skinDark : L.skin;
    if (skirt) p.rect(w > 2 ? x + 1 : x, 27, 2, 3, skin);
    else if (shorts) {
      p.rect(x, 24, w, 2, cloth);
      p.rect(w > 2 ? x + 1 : x, 26, 2, 4, skin);
    } else p.rect(x, 24, w, 6, cloth);
  };
  if (!skirt) {
    p.rect(6, WAIST_Y, 4, 1, bottom.base);
    p.set(9, WAIST_Y, bottom.dark);
  }
  if (s === 0) {
    leg(6, 4, false);
    if (!skirt && !shorts) p.rect(9, 24, 1, 6, bottom.dark);
    p.rect(5, FOOT_Y, 5, 2, SHOE);
    p.set(5, FOOT_Y, SHOE_LIGHT);
  } else {
    // 뒷다리 먼저 (앞다리가 덮음)
    leg(8, 2, true);
    leg(5, 2, false);
    p.rect(8, FOOT_Y, 3, 2, SHOE);
    p.rect(3, FOOT_Y, 3, 2, SHOE);
    p.set(3, FOOT_Y, SHOE_LIGHT);
  }
  if (skirt) {
    p.rect(5, WAIST_Y, 6, 3, bottom.base);
    p.rect(5, 24, 1, 2, bottom.light);
    p.rect(10, WAIST_Y, 1, 3, bottom.dark);
    p.rect(4, 26, 8, 1, bottom.dark);
  }
}

/** 윗옷 (15~22줄): 빛은 왼쪽 위 → 왼쪽 줄 밝게, 오른쪽 줄·밑단 어둡게 */
function torso(p: P, L: Look, x0: number, w: number, view: 'front' | 'back' | 'side') {
  const { top, bottom } = L;
  const h = HEM_Y - TOP_Y;
  p.rect(x0 + 1, TOP_Y, w - 2, 1, top.base); // 둥근 어깨
  p.rect(x0, TOP_Y + 1, w, h, top.base);
  p.rect(x0, TOP_Y + 1, 1, h - 1, top.light);
  p.rect(x0 + w - 1, TOP_Y + 1, 1, h, top.dark);
  p.rect(x0, HEM_Y, w, 1, top.dark);
  const mid = x0 + Math.floor(w / 2) - 1;
  switch (top.kind) {
    case 'jacket':
      if (view === 'front') {
        p.rect(mid, TOP_Y, 2, h + 1, WHITE); // 안에 입은 흰 셔츠
        p.set(mid - 1, TOP_Y + 1, top.light); // 깃
        p.set(mid + 2, TOP_Y + 1, top.light);
      }
      if (view === 'side') p.rect(x0, TOP_Y + 1, 1, h, WHITE);
      if (view === 'back') p.rect(mid, TOP_Y, 2, 1, top.dark);
      break;
    case 'overalls':
      // 가슴판 + 멜빵 (아래옷 색)
      p.rect(x0, 19, w, HEM_Y - 19 + 1, bottom.base);
      p.rect(x0 + w - 1, 19, 1, HEM_Y - 19 + 1, bottom.dark);
      for (const x of [x0 + 1, x0 + w - 2]) p.rect(x, TOP_Y, 1, 4, bottom.base);
      if (view === 'front') {
        p.set(x0 + 1, 19, bottom.light); // 단추
        p.set(x0 + w - 2, 19, bottom.light);
        p.rect(mid, 20, 2, 1, bottom.dark); // 가슴 주머니
      }
      break;
    case 'hoodie':
      if (view === 'front') {
        p.rect(x0 + 1, TOP_Y, w - 2, 1, top.dark); // 후드 목둘레
        p.rect(mid, TOP_Y + 1, 1, 2, WHITE); // 끈
        p.rect(mid + 1, TOP_Y + 1, 1, 2, WHITE);
        p.rect(x0 + 1, 20, w - 2, 1, top.dark); // 앞주머니
      }
      break;
    case 'sweater':
      for (const y of [18, 20]) p.rect(x0, y, w - 1, 1, top.light); // 가로 줄무늬
      if (view === 'front') p.rect(mid - 1, TOP_Y, 4, 1, top.dark); // 목 둘레
      break;
    case 'tee':
      if (view === 'front') p.rect(mid, TOP_Y, 2, 1, L.skin); // 목
      break;
  }
}

/** 후드: 머리 뒤로 내려온 모자 부분 (뒷면·옆모습, 머리를 그린 뒤) */
function hood(p: P, L: Look, view: 'back' | 'side') {
  if (L.top.kind !== 'hoodie') return;
  if (view === 'back') {
    p.rect(5, 14, 6, 3, L.top.base);
    p.rect(5, 16, 6, 1, L.top.dark);
    p.set(5, 14, L.top.light);
  } else {
    p.rect(9, 14, 3, 3, L.top.base);
    p.rect(11, 14, 1, 3, L.top.dark);
  }
}

/** 팔 (정면·뒷면): y = 어깨 줄. 티셔츠는 짧은 소매 */
function arm(p: P, L: Look, x: number, y: number, sleeve: string) {
  const short = L.top.kind === 'tee';
  p.rect(x, y, 1, short ? 2 : 5, sleeve);
  if (short) p.rect(x, y + 2, 1, 3, L.skin);
  p.set(x, y + 5, L.skin);
}

function faceFront(p: P, L: Look) {
  p.rect(4, 6, 8, 8, L.skin);
  p.rect(5, 14, 6, 1, L.skin); // 턱
  p.rect(11, 7, 1, 7, L.skinDark);
  p.set(10, 14, L.skinDark);
  // 감은 눈은 아랫줄 한 칸만
  for (const x of [6, 9]) {
    if (L.shut) p.set(x, 10, INK);
    else p.rect(x, 9, 1, 2, INK);
  }
  p.set(5, 11, BLUSH);
  p.set(10, 11, BLUSH);
  p.rect(7, 12, 2, 1, L.mouth);
}

/** 머리카락 (정면). behind = 몸 뒤로 내려오는 부분만 */
function hairFront(p: P, L: Look, behind: boolean) {
  const { style, base, light, dark } = L.hair;
  if (behind) {
    if (style === 'long') {
      // 어깨 너머로 내려온 머리 (몸·팔이 가운데를 덮음)
      p.rect(2, 10, 12, 9, dark);
      p.rect(2, 10, 1, 8, base);
    }
    if (style === 'pony') {
      p.rect(12, 6, 2, 7, base);
      p.rect(13, 9, 1, 4, dark);
    }
    return;
  }
  // 정수리·옆머리 (모든 머리 모양 공통)
  p.rect(5, 3, 6, 1, base);
  p.rect(4, 4, 8, 1, base);
  p.rect(3, 5, 10, 2, base);
  p.set(6, 3, light);
  p.rect(5, 4, 2, 1, light);
  p.rect(3, 7, 1, 3, base);
  p.rect(12, 6, 1, 4, dark);
  switch (style) {
    case 'curly':
      p.rect(4, 3, 8, 1, base);
      p.rect(3, 4, 10, 1, base);
      p.rect(2, 5, 12, 2, base);
      p.rect(2, 7, 2, 5, base);
      p.rect(12, 7, 2, 5, base);
      p.rect(13, 6, 1, 6, dark);
      p.rect(4, 7, 8, 1, base);
      for (const x of [4, 6, 9, 11]) p.set(x, 8, base);
      for (const [x, y] of [
        [5, 3],
        [8, 4],
        [10, 3],
        [3, 6],
        [6, 5],
        [2, 9],
        [12, 9],
      ] as const)
        p.set(x, y, light);
      p.set(2, 11, dark);
      break;
    case 'bob':
      // 일자 앞머리 + 턱까지 오는 옆머리
      p.rect(4, 7, 8, 1, base);
      p.rect(3, 7, 2, 7, base);
      p.rect(11, 7, 2, 7, base);
      p.rect(12, 7, 1, 6, dark);
      p.rect(3, 13, 2, 1, dark);
      p.rect(11, 13, 2, 1, dark);
      p.rect(6, 3, 3, 1, light);
      break;
    case 'spiky':
      // 위로 솟은 머리끝
      for (const x of [4, 7, 10]) p.set(x, 2, light);
      for (const x of [5, 8, 11]) p.set(x, 2, base);
      p.rect(4, 3, 8, 1, base);
      for (const x of [4, 5, 7, 9, 10, 11]) p.set(x, 7, base);
      p.set(4, 8, base);
      p.set(10, 8, base);
      p.set(3, 9, dark);
      break;
    default:
      // short·long·pony: 가르마 앞머리
      p.rect(4, 7, 4, 1, base);
      p.rect(10, 7, 2, 1, base);
      p.set(4, 8, base);
      p.set(11, 8, base);
      if (style === 'long') {
        p.rect(3, 7, 1, 7, base);
        p.rect(12, 7, 1, 7, dark);
        p.set(3, 13, dark);
      } else p.set(3, 9, dark);
  }
}

function headBack(p: P, L: Look) {
  const { style, base, light, dark } = L.hair;
  p.rect(5, 3, 6, 1, base);
  p.rect(4, 4, 8, 1, base);
  p.rect(3, 5, 10, 9, base);
  p.rect(12, 6, 1, 8, dark);
  p.rect(4, 14, 8, 1, dark); // 목 위 머리끝
  p.set(6, 3, light);
  p.rect(5, 4, 3, 1, light);
  p.set(4, 6, light);
  if (style === 'long') {
    p.rect(2, 10, 12, 9, base);
    p.rect(13, 10, 1, 9, dark);
    p.rect(2, 19, 12, 1, dark);
  }
  if (style === 'pony') {
    p.rect(7, 13, 2, 1, L.top.dark); // 머리끈
    p.rect(7, 14, 2, 5, base);
    p.rect(8, 15, 1, 4, dark);
  }
  if (style === 'curly') {
    p.rect(2, 5, 1, 7, base);
    p.rect(13, 5, 1, 7, dark);
    for (const [x, y] of [
      [6, 7],
      [9, 9],
      [5, 11],
      [10, 5],
    ] as const)
      p.set(x, y, light);
  }
  if (style === 'bob') p.rect(3, 13, 10, 1, dark);
  if (style === 'spiky') {
    for (const x of [4, 7, 10]) p.set(x, 2, light);
    p.rect(4, 3, 8, 1, base);
  }
}

function headSide(p: P, L: Look) {
  const { style, base, light, dark } = L.hair;
  p.rect(4, 6, 6, 8, L.skin);
  p.rect(5, 14, 4, 1, L.skin); // 턱
  p.set(3, 10, L.skin); // 코
  if (L.shut) p.set(5, 10, INK);
  else p.rect(5, 9, 1, 2, INK);
  p.set(6, 11, BLUSH);
  p.set(4, 12, L.mouth);
  p.rect(6, 3, 5, 1, base);
  p.rect(5, 4, 7, 1, base);
  p.rect(4, 5, 9, 2, base);
  p.rect(8, 7, 5, 6, base); // 뒷머리
  p.rect(9, 13, 3, 1, dark);
  p.rect(4, 7, 2, 1, base); // 앞머리
  p.rect(12, 6, 1, 7, dark);
  p.set(7, 3, light);
  p.rect(6, 4, 2, 1, light);
  if (style !== 'bob') {
    p.rect(8, 9, 1, 2, L.skin); // 귀
    p.set(8, 10, L.skinDark);
  }
  if (style === 'long') {
    p.rect(9, 13, 4, 6, base);
    p.rect(12, 13, 1, 6, dark);
    p.rect(9, 18, 4, 1, dark);
  }
  if (style === 'pony') {
    p.set(12, 7, L.top.dark); // 머리끈
    p.rect(13, 6, 2, 6, base);
    p.rect(14, 8, 1, 4, dark);
  }
  if (style === 'curly') {
    p.rect(5, 3, 7, 1, base);
    p.rect(13, 5, 1, 7, dark);
    p.rect(3, 5, 1, 2, base);
    p.set(9, 4, light);
    p.set(10, 8, light);
    p.set(5, 5, light);
  }
  if (style === 'bob') {
    p.rect(8, 7, 5, 7, base);
    p.rect(8, 13, 5, 1, dark);
    p.rect(4, 7, 3, 1, base);
  }
  if (style === 'spiky') for (const x of [6, 8, 10]) p.set(x, 2, light);
}

/** 모자 (머리를 다 그린 뒤). view: 정면·뒷면은 같은 모양, 옆모습은 왼쪽을 봄 */
function hat(p: P, L: Look, view: 'front' | 'back' | 'side') {
  const h = L.hat;
  if (!h) return;
  const side = view === 'side';
  switch (h.kind) {
    case 'straw': {
      p.rect(6, 2, 4, 1, h.base);
      p.rect(5, 3, 6, 2, h.base);
      p.set(5, 3, h.light);
      p.set(6, 2, h.light);
      p.rect(5, 4, 6, 1, '#c05a4a'); // 띠
      p.rect(1, 5, 14, 1, h.base); // 챙
      p.set(1, 5, h.dark);
      p.set(14, 5, h.dark);
      break;
    }
    case 'flower': {
      const [x0, x1] = side ? [4, 11] : [3, 12];
      for (let x = x0; x <= x1; x++) p.set(x, 4, (x - x0) % 2 ? WHITE : h.base);
      for (let x = x0 + 1; x <= x1; x += 3) p.set(x, 3, h.light);
      p.set(side ? 12 : 2, 5, LEAF);
      if (!side) p.set(13, 5, LEAF);
      break;
    }
    case 'beanie': {
      const [x, w] = side ? [4, 9] : [3, 10];
      p.rect(x + 2, 2, w - 4, 1, h.base);
      p.rect(x + 1, 3, w - 2, 1, h.base);
      p.rect(x, 4, w, 2, h.base);
      p.set(x + 3, 2, h.light);
      p.set(x + 2, 3, h.light);
      p.rect(x, 6, w, 1, h.dark); // 접은 단
      break;
    }
    case 'cap': {
      const [x, w] = side ? [4, 9] : [3, 10];
      p.rect(x + 2, 2, w - 4, 1, h.base);
      p.rect(x + 1, 3, w - 2, 1, h.base);
      p.rect(x, 4, w, 2, h.base);
      p.set(x + 2, 3, h.light);
      if (view === 'front') {
        p.rect(7, 4, 2, 1, h.light); // 앞 무늬
        p.rect(3, 6, 10, 1, h.dark); // 챙
      }
      if (side) p.rect(1, 6, 6, 1, h.dark);
      if (view === 'back') p.rect(6, 6, 4, 1, h.dark); // 뒤 끈
      break;
    }
  }
}

// ── 한 프레임 ──

/** 정면(back=false)·뒷면(back=true). arms = [왼팔 어깨 줄, 오른팔 어깨 줄] (null이면 안 그림) */
function drawFrontBack(
  p: P,
  L: Look,
  s: number,
  back: boolean,
  arms: [number | null, number | null] = [16 - s, 16 + s],
) {
  if (!back) hairFront(p, L, true);
  legsFront(p, L, s);
  torso(p, L, 4, 8, back ? 'back' : 'front');
  if (arms[0] !== null) arm(p, L, 3, arms[0], L.top.base);
  if (arms[1] !== null) arm(p, L, 12, arms[1], L.top.dark);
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
function drawSide(p: P, L: Look, s: number, armX: number | null = 7 + s, armY = 16) {
  legsSide(p, L, s);
  torso(p, L, 5, 6, 'side');
  headSide(p, L);
  hood(p, L, 'side');
  hat(p, L, 'side');
  if (armX !== null) {
    const short = L.top.kind === 'tee';
    p.rect(armX, armY, 2, short ? 2 : 5, L.top.dark);
    if (short) p.rect(armX, armY + 2, 2, 3, L.skin);
    p.rect(armX, armY + 5, 2, 1, L.skin);
  }
}

type XY = readonly (readonly [number, number])[];
function tool(p: P, handle: XY, head: XY) {
  for (const [x, y] of handle) p.set(x, y, TOOL.handle);
  head.forEach(([x, y], i) => p.set(x, y, i === head.length - 1 ? TOOL.headDark : TOOL.head));
}

/** 머리 오른쪽 위로 들어 올린 도구 */
const RAISED: [XY, XY] = [
  [
    [13, 5],
    [13, 6],
    [13, 7],
    [13, 8],
    [13, 9],
  ],
  [
    [12, 4],
    [13, 4],
    [14, 4],
  ],
];

/** 오른팔을 들어 올림 (정면·뒷면) */
function raisedArm(p: P, L: Look) {
  p.rect(12, 11, 1, 5, L.top.dark);
  p.set(12, 10, L.skin);
}

/** 도구 쓰는 동작: phase 0 = 들어 올림, 1 = 내려침 */
const ACT = {
  down(p: P, L: Look, phase: number) {
    if (phase === 0) {
      drawFrontBack(p, L, 0, false, [16, null]);
      raisedArm(p, L);
      tool(p, ...RAISED);
    } else {
      drawFrontBack(p, L, 0, false, [16, 17]);
      tool(
        p,
        [
          [11, 23],
          [10, 24],
          [10, 25],
        ],
        [
          [8, 26],
          [9, 26],
          [10, 26],
        ],
      );
    }
  },
  left(p: P, L: Look, phase: number) {
    drawSide(p, L, 0, null);
    if (phase === 0) {
      p.rect(9, 11, 2, 5, L.top.dark);
      p.set(10, 10, L.skin);
      tool(
        p,
        [
          [11, 9],
          [11, 8],
          [11, 7],
          [11, 6],
        ],
        [
          [10, 5],
          [11, 5],
          [12, 5],
        ],
      );
    } else {
      p.rect(4, 18, 4, 2, L.top.dark);
      p.rect(3, 18, 1, 2, L.skin);
      tool(
        p,
        [
          [2, 20],
          [2, 21],
          [2, 22],
          [2, 23],
        ],
        [
          [1, 24],
          [2, 24],
          [3, 24],
        ],
      );
    }
  },
  up(p: P, L: Look, phase: number) {
    if (phase === 0) {
      tool(p, ...RAISED); // 머리 뒤로 올라감 (먼저 그려서 가려지게)
      drawFrontBack(p, L, 0, true, [16, null]);
      raisedArm(p, L);
    } else {
      drawFrontBack(p, L, 0, true, [16, 15]);
      tool(
        p,
        [
          [12, 14],
          [12, 13],
        ],
        [[12, 12]],
      );
    }
  },
};

// ── 가만히 있을 때·주민 몸짓 ──

/** 0~toY줄을 1px 아래로 (그 아래 줄은 그대로, 위 그림이 덮음) — 숨쉬기·끄덕임 */
function lowered(src: PixelBuf, toY: number): PixelBuf {
  const out = new PixelBuf(src.w, src.h);
  const upper = new PixelBuf(src.w, src.h);
  for (let y = 0; y < src.h; y++) {
    const row = src.data.subarray(y * src.w * 4, (y + 1) * src.w * 4);
    (y > toY ? out : upper).data.set(row, y * src.w * 4);
  }
  out.blit(upper, 0, 1);
  return out;
}

/** 서 있는 그림 (방향 줄 0 아래·1 왼쪽·3 위, 오른쪽은 왼쪽을 뒤집어 씀) */
function standing(p: P, L: Look, row: number) {
  if (row === 0 || row === 3) drawFrontBack(p, L, 0, row === 3);
  else drawSide(p, L, 0);
}

/** 기뻐하기: 정면·뒷면은 두 팔을 번쩍, 옆모습은 앞팔을 듦 */
function cheer(p: P, L: Look, row: number) {
  // 팔 한 쪽: 어깨에서 위로 비스듬히 뻗음 (아래 → 위 순서), 손은 맨 위 두 칸
  const raise = (pts: XY, sleeve: string) => {
    const short = L.top.kind === 'tee';
    pts.forEach(([x, y], i) => {
      const hand = i >= pts.length - 2;
      p.set(x, y, hand || (short && i >= 2) ? L.skin : sleeve);
    });
  };
  if (row === 1 || row === 2) {
    // 옆모습: 앞팔을 앞쪽 위로 흔듦 (얼굴 앞을 지나지 않게 바깥으로)
    drawSide(p, L, 0, null);
    raise(
      [
        [6, 16],
        [5, 15],
        [4, 14],
        [3, 13],
        [2, 12],
        [2, 11],
        [1, 10],
        [1, 9],
      ],
      L.top.dark,
    );
    return;
  }
  // 정면·뒷면: 두 팔을 머리 위로 번쩍 (V)
  drawFrontBack(p, L, 0, row === 3, [null, null]);
  const left: XY = [
    [3, 15],
    [3, 14],
    [2, 13],
    [2, 12],
    [2, 11],
    [1, 10],
    [1, 9],
    [1, 8],
    [1, 7],
  ];
  raise(left, L.top.base);
  raise(
    left.map(([x, y]) => [CHAR_W - 1 - x, y] as const),
    L.top.dark,
  );
}

/** 추가 그림 열: 숨쉬기 · 눈 깜빡임 · 끄덕임 · 기뻐하기 */
export const EXTRA = { breathe: 0, blink: 1, nod: 2, cheer: 3 } as const;

/**
 * 옷 한 벌의 그림 (프레임 CHAR_W × CHAR_H).
 * walk: 64×128, 4줄(아래·왼쪽·오른쪽·위) × 열(서기·걸음1·서기·걸음2)
 * act: 32×128, 4줄(같은 방향 순서) × 열(들어 올림·내려침)
 * extra: 64×128, 4줄(같은 방향 순서) × 열(EXTRA: 숨쉬기·깜빡임·끄덕임·기뻐하기)
 */
export function drawOutfit(o: Outfit): { walk: PixelBuf; act: PixelBuf; extra: PixelBuf } {
  const L = resolveLook(o);
  const W = CHAR_W;
  const H = CHAR_H;
  const walk = new PixelBuf(W * 4, H * 4);
  const act = new PixelBuf(W * 2, H * 4);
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
      const p = new PixelBuf(W, H);
      f.draw(p);
      // 걸을 때 몸이 1px 올라감 (프레임 맨 윗줄은 비워 두어 옆 칸을 침범하지 않음)
      walk.blit(p, col * W, f.row * H + (s === 0 ? 0 : -1), !!f.flip);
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
      const p = new PixelBuf(W, H);
      d.draw(p, L, phase);
      act.blit(p, phase * W, d.row * H, !!d.flip);
    }
  const extra = new PixelBuf(W * 4, H * 4);
  const shut: Look = { ...L, shut: true };
  for (let row = 0; row < 4; row++) {
    const flip = row === 2;
    const draw = (look: Look) => {
      const p = new PixelBuf(W, H);
      standing(p, look, row);
      return p;
    };
    // 숨쉬기: 윗몸(머리~윗옷 밑단)이 1px 내려감
    extra.blit(lowered(draw(L), HEM_Y), EXTRA.breathe * W, row * H, flip);
    extra.blit(draw(shut), EXTRA.blink * W, row * H, flip);
    // 끄덕임: 머리만 1px 내려가고 눈을 감음
    extra.blit(lowered(draw(shut), TOP_Y - 1), EXTRA.nod * W, row * H, flip);
    const c = new PixelBuf(W, H);
    cheer(c, shut, row);
    extra.blit(c, EXTRA.cheer * W, row * H, flip);
  }
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) walk.outline(c * W, r * H, W, H, INK);
    for (let c = 0; c < 2; c++) act.outline(c * W, r * H, W, H, INK);
    for (let c = 0; c < 4; c++) extra.outline(c * W, r * H, W, H, INK);
  }
  return { walk, act, extra };
}
