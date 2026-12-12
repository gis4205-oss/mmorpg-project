// 캐릭터 그림: 옷 조합(Outfit)대로 16×32 프레임(머리·몸·다리, 발밑이 맨 아랫줄)을 그림 — docs/ART_STYLE.md 5장
// 게임(옷장·다른 사람 옷)과 그림 생성 스크립트(scripts/gen-art.mjs → player.png) 둘 다 이 파일을 씀
// 그리는 순서: 뒷머리 → 다리·아래옷 → 윗옷 → 팔 → 얼굴 → 앞머리 → 모자 → (도구) → 외곽선
// TypeScript 매개변수 속성(constructor(private x)) 금지: 스크립트가 Node 타입 지우기로 읽음
import {
  CLOTH_COLORS,
  HAIR_COLORS,
  SKINS,
  TOOL_POSES,
  type BottomKind,
  type HairStyle,
  type HatKind,
  type Outfit,
  type Tone,
  type ToolPose,
  type TopKind,
} from '@mmo/shared';

/** 캐릭터 프레임 크기 (발밑이 프레임 맨 아랫줄에 닿음) */
export const CHAR_W = 16;
export const CHAR_H = 32;
export const INK = '#2b2233';
const BLUSH = '#f4a6a0';
const WHITE = '#fbf6ea';
const SHOE = '#3b2a20';
const SHOE_LIGHT = '#5a4234';
/** 신발 밑창 (맨 아랫줄) */
const SOLE = '#2a1d17';
const LEAF = '#5aa648';
const TOOL = { handle: '#86603f' };

/** RGBA 픽셀 그림 (브라우저·Node 둘 다) */
export class PixelBuf {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8ClampedArray;
  /** 칸 밖이라 버려진 점 수 (도구 그림이 잘리는지 테스트) */
  clipped = 0;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  set(x: number, y: number, color: string) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) {
      this.clipped++;
      return;
    }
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

  /** (x, y) 픽셀 색 ('#rrggbb', 투명이면 null) */
  colorAt(x: number, y: number): string | null {
    if (this.alpha(x, y) === 0) return null;
    const i = (y * this.w + x) * 4;
    return `#${[0, 1, 2].map((k) => this.data[i + k]!.toString(16).padStart(2, '0')).join('')}`;
  }

  /**
   * 색 입힌 외곽선: 재질의 그늘색이 있으면 그 색, 그 밖에는 잉크와 가장 어두운 옆 색을 섞음
   */
  outlineTint(x0: number, y0: number, w: number, h: number, ink: string) {
    const k = parseInt(ink.slice(1, 7), 16);
    const ir = ((k >> 16) & 255) * 0.65;
    const ig = ((k >> 8) & 255) * 0.65;
    const ib = (k & 255) * 0.65;
    const d = this.data;
    const W = this.w;
    // 칠할 자리와 색을 먼저 모두 정함 (칠하면서 옆 칸이 바뀌지 않게) — 옷마다 여러 번 그려서 배열·문자열을 만들지 않음
    const at: number[] = [];
    const rgb: number[] = [];
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        if (d[(y * W + x) * 4 + 3]) continue;
        let best = -1;
        let bestLum = Infinity;
        for (let n = 0; n < 4; n++) {
          const nx = x + (n === 1 ? -1 : n === 2 ? 1 : 0);
          const ny = y + (n === 0 ? 1 : n === 3 ? -1 : 0);
          if (nx < x0 || ny < y0 || nx >= x0 + w || ny >= y0 + h) continue;
          const i = (ny * W + nx) * 4;
          if (!d[i + 3]) continue;
          const lum = d[i]! * 0.3 + d[i + 1]! * 0.59 + d[i + 2]! * 0.11;
          if (lum < bestLum) {
            bestLum = lum;
            best = i;
          }
        }
        if (best < 0) continue;
        at.push((y * W + x) * 4);
        rgb.push(
          Math.round(ir + d[best]! * 0.21),
          Math.round(ig + d[best + 1]! * 0.21),
          Math.round(ib + d[best + 2]! * 0.21),
        );
      }
    at.forEach((i, j) => {
      d[i] = rgb[j * 3]!;
      d[i + 1] = rgb[j * 3 + 1]!;
      d[i + 2] = rgb[j * 3 + 2]!;
      d[i + 3] = 255;
    });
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
  /** 목도리 색 (눈 오는 날 바깥 — 그림만) */
  scarf?: Tone;
  /** 오른쪽을 보는 옆모습은 뒤집기 전 좌표의 오른쪽에서 빛을 받음 */
  lightFromRight?: boolean;
}

/** 날씨에 따라 덧입는 것 (그림만, 서버 바뀜 없음) */
export interface Wear {
  scarf?: boolean;
}

/** 목도리·우산 색: 윗옷과 다른 따뜻한 색 (옷마다 정해짐) */
const ACCENTS = ['red', 'straw', 'white', 'green'] as const;
export function accentTone(o: Outfit): Tone {
  const key = ACCENTS.find((k) => k !== o.topColor) ?? 'red';
  return CLOTH_COLORS[key];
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

function shoe(p: P, x: number, y: number, w: number) {
  p.rect(x, y, w, 1, SHOE);
  p.set(x, y, SHOE_LIGHT);
  p.rect(x, y + 1, w, 1, SOLE);
}

/** 바짓단까지 이어지는 옆선과 무릎 위의 한 칸 반사광 */
function trouserLeg(p: P, L: Look, x: number, y: number, w: number, h: number, knee: number) {
  const { bottom, lightFromRight } = L;
  p.rect(x, y, w, h, bottom.base);
  p.rect(lightFromRight ? x : x + w - 1, y, 1, h, bottom.dark);
  p.set(lightFromRight ? x + w - 1 : x, knee, bottom.light);
}

function skirtPanel(p: P, L: Look, x: number, w: number, y: number, h: number) {
  const { bottom, lightFromRight } = L;
  const lightX = lightFromRight ? x + w - 1 : x;
  const darkX = lightFromRight ? x : x + w - 1;
  p.rect(x, y, w, h, bottom.base);
  p.rect(lightFromRight ? lightX - 1 : lightX, y, 2, 1, bottom.light);
  p.rect(lightX, y + 1, 1, h - 1, bottom.light);
  p.rect(darkX, y, 1, h, bottom.dark);
  p.rect(lightFromRight ? x + 1 : x + w - 3, y + 1, 1, h - 1, bottom.dark);
}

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
      trouserLeg(p, L, x, 24, 3, 2, 24);
      p.rect(bare, 26, 2, foot - 26, L.skin);
      p.rect(bare + 1, 26, 1, foot - 26, L.skinDark);
    } else {
      trouserLeg(p, L, x, 24, 3, foot - 24, 26);
    }
    shoe(p, x, foot, 3);
  }
  if (skirt) {
    skirtPanel(p, L, 4, 8, WAIST_Y, 3);
    p.rect(3, 26, 10, 1, bottom.dark); // 퍼진 치맛단
  }
}

/** 다리·아래옷 (옆모습, 왼쪽을 봄) */
function legsSide(p: P, L: Look, s: number) {
  const { bottom } = L;
  const skirt = bottom.kind === 'skirt';
  const shorts = bottom.kind === 'shorts';
  const leg = (x: number, w: number, dark: boolean) => {
    if (!skirt) {
      const h = shorts ? 2 : 6;
      if (dark) p.rect(x, 24, w, h, bottom.dark);
      else trouserLeg(p, L, x, 24, w, h, shorts ? 24 : 26);
    }
    if (skirt || shorts) {
      const y = skirt ? 27 : 26;
      p.rect(w > 2 ? x + 1 : x, y, 2, FOOT_Y - y, dark ? L.skinDark : L.skin);
    }
  };
  if (!skirt) {
    p.rect(6, WAIST_Y, 4, 1, bottom.base);
    p.set(L.lightFromRight ? 6 : 9, WAIST_Y, bottom.dark);
  }
  if (s === 0) {
    leg(6, 4, false);
    shoe(p, 5, FOOT_Y, 5);
  } else {
    // 뒷다리 먼저 (앞다리가 덮음)
    leg(8, 2, true);
    leg(5, 2, false);
    shoe(p, 8, FOOT_Y, 3);
    shoe(p, 3, FOOT_Y, 3);
  }
  if (skirt) {
    skirtPanel(p, L, 5, 6, WAIST_Y, 3);
    p.rect(4, 26, 8, 1, bottom.dark);
  }
}

/** 윗옷 (15~22줄): 빛은 왼쪽 위 → 왼쪽 줄 밝게, 오른쪽 줄·밑단 어둡게 */
function torso(p: P, L: Look, x0: number, w: number, view: 'front' | 'back' | 'side') {
  torsoCloth(p, L, x0, w, view);
  p.rect(neckX(view), TOP_Y, 2, 1, L.skinDark);
  if (L.scarf) scarf(p, L.scarf, view, L.lightFromRight);
}

const neckX = (view: View) => (view === 'side' ? 6 : 7);

/**
 * 목도리 (눈 오는 날): 목둘레 TOP_Y 줄을 한 칸씩 넓게 감고 아랫줄은 그늘,
 * 정면은 오른쪽 가슴으로, 옆모습은 등 뒤로 끝이 늘어짐 (끝 술은 진한 색)
 */
function scarf(p: P, t: Tone, view: View, lightFromRight = false) {
  if (view === 'side') {
    p.rect(4, TOP_Y, 7, 1, t.base);
    p.rect(lightFromRight ? 9 : 4, TOP_Y, 2, 1, t.light);
    p.rect(5, TOP_Y + 1, 6, 1, t.dark);
    p.rect(10, TOP_Y + 1, 1, 3, t.base); // 등 뒤로 늘어진 끝
    p.set(11, TOP_Y + 2, t.base);
    p.set(10, TOP_Y + 4, t.dark);
    p.set(11, TOP_Y + 3, t.dark);
    return;
  }
  p.rect(4, TOP_Y, 8, 1, t.base);
  p.rect(4, TOP_Y, 2, 1, t.light);
  p.rect(5, TOP_Y + 1, 6, 1, t.dark);
  if (view === 'front') {
    p.rect(9, TOP_Y + 1, 2, 3, t.base); // 가슴으로 늘어진 끝
    p.set(9, TOP_Y + 1, t.light);
    p.set(9, TOP_Y + 4, t.dark);
    p.set(10, TOP_Y + 4, t.dark);
  }
}

function torsoCloth(p: P, L: Look, x0: number, w: number, view: 'front' | 'back' | 'side') {
  const { top, bottom, lightFromRight } = L;
  const h = HEM_Y - TOP_Y;
  const left = lightFromRight ? x0 + w - 1 : x0;
  const right = lightFromRight ? x0 : x0 + w - 1;
  const inward = lightFromRight ? -1 : 1;
  p.rect(x0 + 1, TOP_Y, w - 2, 1, top.base); // 둥근 어깨
  p.rect(x0, TOP_Y + 1, w, h, top.base);
  p.rect(left, TOP_Y + 2, 1, h - 2, top.dark); // 팔과 몸통 사이
  p.rect(right, TOP_Y + 1, 1, h, top.dark);
  p.rect(lightFromRight ? left - 1 : left, TOP_Y + 1, 2, 1, top.light);
  p.rect(left + inward, TOP_Y, 1, 3, top.light); // 어깨에서 소매 경계까지 이어지는 빛
  p.rect(x0, HEM_Y, w, 1, top.dark);
  const mid = x0 + Math.floor(w / 2) - 1;
  p.rect(right - inward, HEM_Y - 2, 1, 2, top.dark); // 옆구리에서 아랫단으로 이어지는 주름
  switch (top.kind) {
    case 'jacket':
      if (view === 'front') {
        p.rect(mid, TOP_Y + 1, 2, h - 1, WHITE); // 안에 입은 흰 셔츠
        p.set(mid - 1, TOP_Y + 1, top.light); // 깃
        p.set(mid + 2, TOP_Y + 1, top.light);
      }
      // 옆모습: 가슴 앞 가장자리 (팔이 앞으로 나와도 가려지지 않게 맨 앞 줄)
      if (view === 'side') p.rect(x0, TOP_Y + 1, 1, h, WHITE);
      break;
    case 'overalls':
      // 가슴판 + 멜빵 (아래옷 색)
      p.rect(x0, 19, w, HEM_Y - 19 + 1, bottom.base);
      p.rect(left, 19, 1, HEM_Y - 19, bottom.dark);
      p.rect(right, 19, 1, HEM_Y - 19, bottom.dark);
      p.rect(x0, HEM_Y, w, 1, bottom.dark);
      for (const x of [x0 + 1, x0 + w - 2]) p.rect(x, TOP_Y, 1, 4, bottom.base);
      p.rect(left + inward, TOP_Y, 1, 2, bottom.light);
      p.rect(lightFromRight ? left - 2 : left + 1, 19, 2, 1, bottom.light);
      if (view === 'front') {
        p.set(x0 + 1, 19, bottom.light); // 단추
        p.set(x0 + w - 2, 19, bottom.light);
        p.rect(mid, 20, 2, 1, bottom.dark); // 가슴 주머니
      }
      break;
    case 'hoodie':
      if (view === 'front') {
        p.rect(mid - 1, TOP_Y, 4, 1, top.dark); // 후드 목둘레
        p.rect(mid, TOP_Y + 1, 1, 2, WHITE); // 끈
        p.rect(mid + 1, TOP_Y + 1, 1, 2, WHITE);
        p.rect(x0 + 1, 20, w - 2, 1, top.dark); // 앞주머니
      }
      break;
    case 'sweater':
      for (const y of [18, 20]) p.rect(x0 + 1, y, w - 2, 1, top.light); // 가로 줄무늬
      if (view === 'front') p.rect(mid - 1, TOP_Y, 4, 1, top.dark); // 목 둘레
      break;
    case 'tee':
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
    p.rect(L.lightFromRight ? 9 : 11, 14, 1, 3, L.top.dark);
    p.set(L.lightFromRight ? 11 : 9, 14, L.top.light);
  }
}

/** 팔 (정면·뒷면): y = 어깨 줄. 티셔츠는 짧은 소매 */
function arm(p: P, L: Look, x: number, y: number, lit: boolean) {
  const short = L.top.kind === 'tee';
  p.rect(x, y, 1, short ? 2 : 5, L.top.base);
  if (lit) p.set(x, y, L.top.light);
  if (short) p.rect(x, y + 2, 1, 3, L.skin);
  else p.set(x, y + 4, L.top.dark); // 소매 끝동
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

/** 앞머리 밑 이마 그늘: 앞머리 바로 아래 피부 한 줄을 어둡게 (x0~x1칸) */
function fringeShadow(p: P, L: Look, x0: number, x1: number) {
  const hair = new Set([L.hair.base, L.hair.dark, L.hair.light]);
  for (let x = x0; x <= x1; x++)
    for (let y = 7; y <= 9; y++) {
      if (p.colorAt(x, y) !== L.skin) continue;
      const above = p.colorAt(x, y - 1);
      if (above && hair.has(above)) p.set(x, y, L.skinDark);
    }
}

/** 머리카락 (정면). behind = 몸 뒤로 내려오는 부분만 */
function hairFront(p: P, L: Look, behind: boolean) {
  const { style, base, light, dark } = L.hair;
  if (behind) {
    if (style === 'long') {
      // 어깨 너머로 내려온 머리 (몸·팔이 가운데를 덮음)
      p.rect(2, 10, 12, 9, dark);
      p.rect(2, 10, 1, 8, base);
      p.rect(2, 11, 1, 3, light);
    }
    if (style === 'pony') {
      p.rect(12, 6, 2, 7, base);
      p.rect(13, 9, 1, 4, dark);
      p.rect(12, 10, 1, 2, light);
      p.rect(12, 12, 2, 1, dark);
    }
    return;
  }
  // 정수리·옆머리 (모든 머리 모양 공통)
  p.rect(5, 3, 6, 1, base);
  p.rect(4, 4, 8, 1, base);
  p.rect(3, 5, 10, 2, base);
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
      p.rect(3, 5, 1, 3, light);
      p.rect(2, 11, 2, 1, dark);
      p.set(12, 11, dark);
      p.set(11, 8, dark);
      break;
    case 'bob':
      // 일자 앞머리 + 턱까지 오는 옆머리
      p.rect(4, 7, 8, 1, base);
      p.rect(3, 7, 2, 7, base);
      p.rect(11, 7, 2, 7, base);
      p.rect(12, 7, 1, 6, dark);
      p.rect(3, 13, 2, 1, dark);
      p.rect(11, 13, 2, 1, dark);
      p.rect(3, 7, 1, 3, light);
      p.rect(8, 7, 3, 1, dark);
      break;
    case 'spiky':
      // 위로 솟은 머리끝
      for (const x of [4, 7, 10]) p.set(x, 2, light);
      for (const x of [5, 8, 11]) p.set(x, 2, base);
      p.rect(4, 3, 8, 1, base);
      for (const x of [4, 5, 7, 9, 10, 11]) p.set(x, 7, base);
      p.set(4, 8, base);
      p.set(10, 8, dark);
      p.set(3, 9, dark);
      break;
    default:
      // short·long·pony: 가르마 앞머리
      p.rect(4, 7, 4, 1, base);
      p.rect(10, 7, 2, 1, base);
      p.set(4, 8, base);
      p.set(11, 8, dark);
      p.set(7, 7, dark); // 앞머리 끝 결
      if (style === 'long') {
        p.rect(3, 7, 1, 7, base);
        p.rect(12, 7, 1, 7, dark);
        p.set(3, 13, dark);
      } else p.set(3, 9, dark);
  }
  p.rect(5, 4, 3, 1, light);
  p.rect(4, 5, 3, 1, light);
  p.rect(9, 4, 2, 1, light);
  p.rect(3, 6, 1, 2, light);
  p.rect(11, 6, 2, 1, dark);
}

function headBack(p: P, L: Look) {
  const { style, base, light, dark } = L.hair;
  p.rect(5, 3, 6, 1, base);
  p.rect(4, 4, 8, 1, base);
  p.rect(3, 5, 10, 9, base);
  p.rect(12, 6, 1, 8, dark);
  p.rect(4, 14, 8, 1, dark); // 목 위 머리끝
  // 끊어지는 반사 띠와 아래쪽에서 모이는 머리 결
  p.rect(5, 4, 3, 1, light);
  p.rect(4, 5, 3, 1, light);
  p.rect(9, 5, 2, 1, light);
  p.rect(4, 6, 1, 2, light);
  for (const [x, y, n] of [
    [5, 10, 3],
    [8, 9, 3],
    [10, 11, 2],
    [7, 12, 2],
  ] as const)
    p.rect(x, y, 1, n, dark);
  if (style === 'long') {
    p.rect(2, 10, 12, 9, base);
    p.rect(13, 10, 1, 9, dark);
    p.rect(2, 19, 12, 1, dark);
    for (const [x, y, n] of [
      [4, 14, 4],
      [7, 15, 4],
      [10, 13, 5],
    ] as const)
      p.rect(x, y, 1, n, dark);
    p.rect(3, 10, 2, 1, light);
    p.rect(3, 11, 1, 3, light);
  }
  if (style === 'pony') {
    p.rect(7, 13, 2, 1, L.top.dark); // 머리끈
    p.rect(7, 14, 2, 5, base);
    p.rect(8, 15, 1, 4, dark);
    p.rect(7, 14, 1, 2, light);
    p.rect(7, 18, 2, 1, dark);
  }
  if (style === 'curly') {
    p.rect(2, 5, 1, 7, base);
    p.rect(13, 5, 1, 7, dark);
    p.rect(3, 6, 2, 2, light);
    p.set(2, 11, dark);
  }
  if (style === 'bob') p.rect(3, 13, 10, 1, dark);
  if (style === 'spiky') {
    for (const x of [4, 7, 10]) p.set(x, 2, light);
    p.rect(4, 3, 8, 1, base);
  }
}

function headSide(p: P, L: Look) {
  const { style, base, light, dark } = L.hair;
  const { lightFromRight } = L;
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
  if (style !== 'bob') {
    p.rect(8, 9, 1, 2, L.skin); // 귀
    p.set(8, 10, L.skinDark);
  }
  if (style === 'long') {
    p.rect(9, 13, 4, 6, base);
    p.rect(lightFromRight ? 9 : 12, 13, 1, 6, dark);
    p.rect(9, 18, 4, 1, dark);
    p.rect(lightFromRight ? 12 : 10, 13, 1, 2, light);
  }
  if (style === 'pony') {
    p.set(12, 7, L.top.dark); // 머리끈
    p.rect(13, 6, 2, 6, base);
    p.rect(lightFromRight ? 13 : 14, 8, 1, 4, dark);
    p.rect(lightFromRight ? 14 : 13, 6, 1, 2, light);
    p.rect(13, 11, 2, 1, dark);
  }
  if (style === 'curly') {
    p.rect(5, 3, 7, 1, base);
    p.rect(13, 5, 1, 7, lightFromRight ? base : dark);
    p.rect(3, 5, 1, 2, lightFromRight ? dark : base);
    p.set(lightFromRight ? 13 : 3, 6, light);
    p.set(13, 11, dark);
  }
  if (style === 'bob') {
    p.rect(8, 7, 5, 7, base);
    p.rect(8, 13, 5, 1, dark);
    p.rect(4, 7, 3, 1, base);
  }
  if (style === 'spiky') for (const x of [6, 8, 10]) p.set(x, 2, light);
  p.rect(lightFromRight ? 8 : 6, 4, 3, 1, light);
  p.rect(lightFromRight ? 9 : 5, 5, 3, 1, light);
  p.rect(lightFromRight ? 5 : 9, 5, 2, 1, light);
  if (lightFromRight) {
    p.rect(4, 6, 1, 2, dark);
    p.rect(11, 6, 1, 2, light);
    p.set(8, 12, dark);
  } else {
    // 머리끈이 있는 포니테일은 끈 아래부터 그늘을 넣음
    p.rect(12, style === 'pony' ? 8 : 6, 1, style === 'pony' ? 5 : 7, dark);
    p.set(4, 7, dark);
    p.set(5, 7, light);
  }
}

/** 모자 (머리를 다 그린 뒤). view: 정면·뒷면은 같은 모양, 옆모습은 왼쪽을 봄 */
function hat(p: P, L: Look, view: 'front' | 'back' | 'side') {
  const h = L.hat;
  if (!h) return;
  const side = view === 'side';
  // 오른쪽 보기(그린 뒤 뒤집음)에서도 빛은 화면 왼쪽 위: 빛 점을 모자 폭 안에서 좌우로 뒤집어 찍음
  const lx = (x: number, a: number, b: number) => (side && L.lightFromRight ? a + b - x : x);
  switch (h.kind) {
    case 'straw': {
      p.rect(6, 2, 4, 1, h.base);
      p.rect(5, 3, 6, 2, h.base);
      p.set(lx(5, 5, 10), 3, h.light);
      p.set(lx(6, 6, 9), 2, h.light);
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
      p.set(lx(x + 3, x + 2, x + w - 3), 2, h.light);
      p.set(lx(x + 2, x + 1, x + w - 2), 3, h.light);
      p.rect(x, 6, w, 1, h.dark); // 접은 단
      break;
    }
    case 'cap': {
      const [x, w] = side ? [4, 9] : [3, 10];
      p.rect(x + 2, 2, w - 4, 1, h.base);
      p.rect(x + 1, 3, w - 2, 1, h.base);
      p.rect(x, 4, w, 2, h.base);
      p.set(lx(x + 2, x + 1, x + w - 2), 3, h.light);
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
  if (arms[0] !== null) arm(p, L, 3, arms[0], true);
  if (arms[1] !== null) arm(p, L, 12, arms[1], false);
  if (back) {
    headBack(p, L);
    hood(p, L, 'back');
    hat(p, L, 'back');
  } else {
    faceFront(p, L);
    hairFront(p, L, false);
    fringeShadow(p, L, 4, 11);
    hat(p, L, 'front');
  }
}

/** 옆모습(왼쪽을 봄). armX = 팔 위치 (걸을 때 앞뒤로), null이면 안 그림 */
function drawSide(p: P, L: Look, s: number, armX: number | null = 7 + s, armY = 16) {
  legsSide(p, L, s);
  torso(p, L, 5, 6, 'side');
  headSide(p, L);
  fringeShadow(p, L, 4, 7);
  hood(p, L, 'side');
  hat(p, L, 'side');
  if (armX !== null) {
    const short = L.top.kind === 'tee';
    const litX = L.lightFromRight ? armX + 1 : armX;
    const seamX = L.lightFromRight ? armX : armX + 1;
    p.rect(armX, armY, 2, short ? 2 : 5, L.top.base);
    p.rect(seamX, armY, 1, short ? 2 : 5, L.top.dark);
    p.set(litX, armY, L.top.light);
    if (short) p.rect(armX, armY + 2, 2, 3, L.skin);
    else p.rect(armX, armY + 4, 2, 1, L.top.dark); // 소매 끝동
    p.rect(armX, armY + 5, 2, 1, L.skin);
  }
}

type XY = readonly (readonly [number, number])[];

// ── 도구 쓰는 동작 (도구마다 모양, 3단계: 들어 올림 · 휘두름 · 닿음) ──

/** 직선 (브레즌햄) */
function line(
  p: P,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string | ((i: number) => string),
) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (let i = 0; ; i++) {
    p.set(x, y, typeof color === 'string' ? color : color(i));
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/** 한 단계: 손 위치, 자루 방향(도, 0 = 오른쪽, 90 = 아래), 자루 길이, behind = 몸보다 먼저(뒤에) */
interface Grip {
  hand: readonly [number, number];
  deg: number;
  len: number;
  behind?: boolean;
}
type View = 'front' | 'side' | 'back';
const grip = (x: number, y: number, deg: number, len: number, behind = false): Grip => ({
  hand: [x, y],
  deg,
  len,
  behind,
});

/** 휘두르는 도구(괭이·도끼·곡괭이): 머리 위로 → 앞으로 → 땅에 닿음. 옆모습은 왼쪽을 봄 */
const SWING: Record<View, readonly Grip[]> = {
  side: [grip(10, 10, -80, 7), grip(7, 12, -140, 6), grip(5, 19, 110, 7)],
  front: [grip(12, 9, -95, 7), grip(11, 13, -60, 4), grip(10, 21, 100, 6)],
  back: [grip(12, 9, -95, 7, true), grip(12, 11, -100, 5, true), grip(11, 14, -90, 3, true)],
};
/** 낫: 낮게 옆으로 쓸어 넘김 */
const SWEEP: Record<View, readonly Grip[]> = {
  side: [grip(9, 18, 30, 3), grip(6, 19, 90, 3), grip(5, 19, 150, 2)],
  front: [grip(10, 17, 20, 2), grip(11, 20, 90, 3), grip(6, 20, 160, 3)],
  back: [grip(10, 17, 20, 2, true), grip(11, 19, 90, 3, true), grip(6, 19, 160, 3, true)],
};
/** 낚싯대: 어깨 뒤로 → 위로 → 앞으로 던짐 */
const CAST: Record<View, readonly Grip[]> = {
  side: [grip(8, 14, -60, 11), grip(7, 12, -100, 11), grip(4, 14, -125, 7)],
  front: [grip(12, 13, -80, 10, true), grip(12, 12, -95, 11), grip(11, 16, -110, 6)],
  back: [grip(12, 13, -75, 11, true), grip(12, 11, -90, 11, true), grip(12, 10, -95, 10)],
};
/** 맨손(던지기·놓기·건네기): 손을 뒤로 → 위로 → 앞으로 */
const REACH: Record<View, readonly (readonly [number, number])[]> = {
  side: [
    [10, 11],
    [7, 9],
    [2, 17],
  ],
  front: [
    [13, 10],
    [13, 12],
    [10, 19],
  ],
  back: [
    [13, 10],
    [12, 9],
    [12, 12],
  ],
};
/** 물뿌리개를 든 손 */
const CAN_HAND: Record<View, readonly [number, number]> = {
  side: [6, 18],
  front: [13, 23],
  back: [13, 17],
};

const STEEL = { base: '#a8b0ba', dark: '#6b7480', light: '#d8dee6' };
const ROD = { grip: '#5a3a24', cane: '#c8a868', tip: '#efe2b8' };
const CAN = { base: '#5fb08a', light: '#8fd4ac', dark: '#3a7a5e' };
const WATER_DROP = '#9fdcff';

/** 어깨 (팔이 시작하는 칸): 정면·뒷면은 오른팔(12칸), 옆모습은 앞팔 */
const SHOULDER: Record<View, readonly [number, number]> = {
  front: [12, 16],
  side: [7, 16],
  back: [12, 16],
};

/** 어깨에서 손까지 팔 (티셔츠는 소매 두 칸 뒤 맨살), 손은 맨살 */
function armTo(p: P, L: Look, view: View, hx: number, hy: number) {
  const [sx, sy] = SHOULDER[view];
  const short = L.top.kind === 'tee';
  const lit = view === 'side' && (L.lightFromRight ? hx >= sx : hx <= sx);
  line(p, sx, sy, hx, hy, (i) => {
    if (short && i >= 2) return L.skin;
    if (lit && i === 0) return L.top.light;
    return L.top.dark;
  });
  p.set(hx, hy, L.skin);
}

/** 자루 끝(머리 자리)과 방향 */
function shaft(gr: Grip) {
  const r = (gr.deg * Math.PI) / 180;
  const d = { x: Math.cos(r), y: Math.sin(r) };
  const [hx, hy] = gr.hand;
  const ex = Math.round(hx + d.x * gr.len);
  const ey = Math.round(hy + d.y * gr.len);
  // n: 자루에 수직 (날이 향하는 쪽)
  return { d, n: { x: d.y, y: -d.x }, ex, ey };
}

/** 도구 머리 (끝 (ex, ey)에서 t = 자루 방향, k = 날 쪽 칸 수) */
function toolHead(p: P, pose: ToolPose, gr: Grip) {
  const { d, n, ex, ey } = shaft(gr);
  const put = (t: number, k: number, c: string) =>
    p.set(Math.round(ex + d.x * t + n.x * k), Math.round(ey + d.y * t + n.y * k), c);
  switch (pose) {
    case 'hoe':
      for (const k of [1, 2]) put(0, k, STEEL.base);
      put(0, 3, STEEL.dark);
      put(-1, 3, STEEL.dark);
      put(0, 1, STEEL.light);
      break;
    case 'axe':
      for (const t of [-2, -1, 0]) {
        put(t, 1, STEEL.base);
        put(t, 2, t === -1 ? STEEL.light : STEEL.base);
        put(t, 3, STEEL.dark);
      }
      break;
    case 'pick':
      for (const k of [-2, -1, 1, 2]) put(0, k, STEEL.base);
      put(-1, 3, STEEL.dark);
      put(-1, -3, STEEL.dark);
      put(0, 1, STEEL.light);
      break;
    case 'sickle':
      put(1, 0, STEEL.base);
      put(2, 1, STEEL.light);
      put(2, 2, STEEL.base);
      put(1, 3, STEEL.base);
      put(0, 3, STEEL.dark);
      break;
    case 'rod':
      p.set(ex, ey, ROD.tip);
      break;
  }
}

/** 자루 (낚싯대는 손잡이 두 칸 뒤 대나무 색) */
function toolHandle(p: P, pose: ToolPose, gr: Grip) {
  const { ex, ey } = shaft(gr);
  const [hx, hy] = gr.hand;
  if (pose === 'rod') line(p, hx, hy, ex, ey, (i) => (i < 2 ? ROD.grip : ROD.cane));
  else line(p, hx, hy, ex, ey, TOOL.handle);
}

/** 물뿌리개 (손 (hx, hy) 왼쪽에 몸통, 왼쪽에 주둥이). tilt 0·1·2 → 주둥이가 내려가고 2에서 물방울 */
function wateringCan(p: P, hx: number, hy: number, tilt: number) {
  const x0 = hx - 4;
  const y0 = hy - 1;
  p.rect(x0, y0, 4, 3, CAN.base);
  p.rect(x0, y0, 4, 1, CAN.light);
  p.rect(x0 + 3, y0, 1, 3, CAN.dark);
  p.rect(x0 + 1, y0 - 1, 2, 1, CAN.dark); // 손잡이
  // 주둥이: 기울수록 아래로
  const sy = y0 + tilt;
  p.set(x0 - 1, sy, CAN.dark);
  p.set(x0 - 2, sy - (tilt === 0 ? 1 : 0), CAN.base);
  if (tilt === 2) {
    p.set(x0 - 2, sy + 2, WATER_DROP);
    p.set(x0 - 1, sy + 4, WATER_DROP);
    p.set(x0 - 2, sy + 6, WATER_DROP);
  }
}

/** 한 칸: 방향(view)·도구 모양(pose)·단계(0 들어 올림 · 1 휘두름 · 2 닿음) */
function drawAct(p: P, L: Look, view: View, pose: ToolPose, phase: number) {
  const body = () => {
    if (view === 'side') drawSide(p, L, 0, null);
    else drawFrontBack(p, L, 0, view === 'back', [16, null]);
  };
  if (pose === 'hand') {
    body();
    const [hx, hy] = REACH[view][phase]!;
    armTo(p, L, view, hx, hy);
    return;
  }
  if (pose === 'water') {
    body();
    const [hx, hy0] = CAN_HAND[view];
    if (view === 'back') {
      // 뒷모습: 몸 옆으로 살짝 보이는 물뿌리개 (주둥이는 앞쪽이라 안 보임)
      p.rect(hx, hy0, 2, 3, CAN.base);
      p.set(hx + 1, hy0, CAN.light);
      armTo(p, L, view, hx, hy0);
      return;
    }
    const hy = hy0 - (phase === 0 ? 0 : 1);
    wateringCan(p, hx, hy, phase);
    armTo(p, L, view, hx, hy);
    return;
  }
  const grips = pose === 'sickle' ? SWEEP : pose === 'rod' ? CAST : SWING;
  const gr = grips[view][phase]!;
  const tool = () => {
    toolHandle(p, pose, gr);
    toolHead(p, pose, gr);
  };
  if (gr.behind) tool();
  body();
  if (!gr.behind) tool();
  armTo(p, L, view, gr.hand[0], gr.hand[1]);
}

/** 도구 동작 한 칸 (테스트: 잘리는 점이 없는지) */
export function actFrame(o: Outfit, view: View, pose: ToolPose, phase: number): PixelBuf {
  const p = new PixelBuf(CHAR_W, CHAR_H);
  drawAct(p, resolveLook(o), view, pose, phase);
  return p;
}

/**
 * 휘두르는 도구가 닿는 자리 (마지막 단계 도구 머리, 프레임 안 좌표 — 옆모습은 왼쪽을 봄).
 * 휘두르지 않는 모양(물뿌리개·낚싯대·맨손)은 null
 */
export function actContact(view: View, pose: ToolPose): readonly [number, number] | null {
  if (pose !== 'hoe' && pose !== 'axe' && pose !== 'pick' && pose !== 'sickle') return null;
  const { ex, ey } = shaft((pose === 'sickle' ? SWEEP : SWING)[view][2]!);
  return [ex, ey];
}

export type { View as ActView };

/** 도구 동작 한 단계의 길이 (ms): 들어 올림 · 휘두름 · 닿음 */
export const ACT_PHASE_MS = [80, 70, 110] as const;

// ── 가만히 있을 때·주민 몸짓 ──

/** 0~toY줄을 1px 위로 (toY줄은 두 번 — 윗몸이 1px 늘어남) — 걸을 때 몸이 올라가는 칸 */
function raised(src: PixelBuf, toY: number): PixelBuf {
  const out = new PixelBuf(src.w, src.h);
  const upper = new PixelBuf(src.w, src.h);
  for (let y = 0; y < src.h; y++) {
    const row = src.data.subarray(y * src.w * 4, (y + 1) * src.w * 4);
    if (y >= toY) out.data.set(row, y * src.w * 4);
    if (y <= toY) upper.data.set(row, y * src.w * 4);
  }
  out.blit(upper, 0, -1);
  return out;
}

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
  const raise = (pts: XY, lit: boolean) => {
    const short = L.top.kind === 'tee';
    pts.forEach(([x, y], i) => {
      const hand = i >= pts.length - 2;
      const sleeve = lit ? (i === 1 ? L.top.light : L.top.base) : L.top.dark;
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
      !L.lightFromRight,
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
  raise(left, true);
  raise(
    left.map(([x, y]) => [CHAR_W - 1 - x, y] as const),
    false,
  );
}

/** 추가 그림 열: 숨쉬기 · 눈 깜빡임 · 끄덕임 · 기뻐하기 */
export const EXTRA = { breathe: 0, blink: 1, nod: 2, cheer: 3, sit: 4 } as const;
/** extra 시트 열 수 */
export const EXTRA_COLS = Object.keys(EXTRA).length;
/** 앉으면 윗몸이 내려가는 줄 수 (접이 의자에 앉기 — 주민 일과) */
export const SIT_DROP = 4;

/**
 * 앉기 (접이 의자 위): 서 있는 그림의 허리 위를 SIT_DROP줄 내리고 그 아래에 굽힌 다리.
 * 정면·뒷면은 무릎이 앞으로 나와 짧게, 옆모습은 허벅지가 앞으로 뻗고 정강이가 내려옴
 */
function sitting(p: P, L: Look, row: number) {
  const up = new PixelBuf(CHAR_W, CHAR_H);
  standing(up, { ...L, bottom: { ...L.bottom, kind: 'pants' } }, row);
  for (let y = 0; y <= WAIST_Y; y++)
    for (let x = 0; x < CHAR_W; x++) {
      const i = (y * CHAR_W + x) * 4;
      if (!up.data[i + 3]) continue;
      p.data.set(up.data.subarray(i, i + 4), ((y + SIT_DROP) * CHAR_W + x) * 4);
    }
  const { bottom } = L;
  const skirt = bottom.kind === 'skirt';
  const bare = skirt || bottom.kind === 'shorts';
  const lap = WAIST_Y + SIT_DROP + 1;
  if (row === 1 || row === 2) {
    // 옆모습(왼쪽을 봄): 허벅지 앞으로, 정강이 아래로, 발끝은 앞
    p.rect(3, lap, 7, 2, bottom.base);
    p.rect(3, lap + 1, 7, 1, bottom.dark);
    p.set(L.lightFromRight ? 3 : 9, lap, bottom.dark);
    p.set(L.lightFromRight ? 8 : 4, lap, bottom.light);
    if (skirt) skirtPanel(p, L, 3, 8, lap - 1, 1);
    shoe(p, 1, FOOT_Y, 4);
    return;
  }
  // 정면·뒷면: 무릎(앞으로 나온 허벅지) 한 줄 + 정강이 + 신발
  p.rect(4, lap, 8, 1, skirt ? bottom.dark : bottom.base);
  if (skirt) {
    skirtPanel(p, L, 4, 8, lap - 1, 1);
  } else {
    p.set(7, lap, bottom.dark);
    p.set(11, lap, bottom.dark);
  }
  for (const x of [4, 9]) {
    p.rect(x, lap + 1, 3, 1, bare ? L.skin : bottom.base);
    p.set(x + 2, lap + 1, bare ? L.skinDark : bottom.dark);
    if (!skirt) p.set(x, lap, bottom.light);
    shoe(p, x, FOOT_Y, 3);
  }
}

/**
 * 걷기 한 바퀴 8칸: 서기 → 몸 올라감 → 왼발 디딤 → 몸 내려감 → 서기 → 올라감 → 오른발 디딤 → 내려감.
 * s = 걸음(0 서기, 1 왼발 앞, -1 오른발 앞 — 팔도 따라 흔들림), body = 윗몸 높이(-1 올라감, 1 내려감 — 발은 늘 맨 아랫줄)
 */
export const WALK_CYCLE: readonly { s: number; body: number }[] = [
  { s: 0, body: 0 },
  { s: 0, body: -1 },
  { s: 1, body: 0 },
  { s: 1, body: 1 },
  { s: 0, body: 0 },
  { s: 0, body: -1 },
  { s: -1, body: 0 },
  { s: -1, body: 1 },
];
/** walk 시트 열 수 */
export const WALK_COLS = WALK_CYCLE.length;
/** 발이 땅에 닿는 칸 (흙먼지·발소리 — world/footFx.ts) */
export const WALK_STEP_COLS: readonly number[] = WALK_CYCLE.flatMap((f, c) =>
  f.s !== 0 && f.body === 0 ? [c] : [],
);

/** act 시트 열 수: 도구 모양마다 3단계 */
export const ACT_COLS = TOOL_POSES.length * 3;

/**
 * 옷 한 벌의 그림 (프레임 CHAR_W × CHAR_H).
 * walk: 128×128, 4줄(아래·왼쪽·오른쪽·위) × 8열(WALK_CYCLE)
 * act: 336×128, 4줄(같은 방향 순서) × 열(TOOL_POSES 순서마다 3단계: 들어 올림·휘두름·닿음)
 * extra: 80×128, 4줄(같은 방향 순서) × 열(EXTRA: 숨쉬기·깜빡임·끄덕임·기뻐하기·앉기)
 */
export function drawOutfit(
  o: Outfit,
  wear: Wear = {},
): { walk: PixelBuf; act: PixelBuf; extra: PixelBuf } {
  const L: Look = { ...resolveLook(o), scarf: wear.scarf ? accentTone(o) : undefined };
  const right: Look = { ...L, lightFromRight: true };
  const W = CHAR_W;
  const H = CHAR_H;
  const walk = new PixelBuf(W * WALK_COLS, H * 4);
  const act = new PixelBuf(W * ACT_COLS, H * 4);
  for (let col = 0; col < WALK_COLS; col++) {
    const { s, body } = WALK_CYCLE[col]!;
    const frames: { row: number; draw: (p: P) => void; flip?: boolean }[] = [
      { row: 0, draw: (p) => drawFrontBack(p, L, s, false) },
      { row: 1, draw: (p) => drawSide(p, L, s) },
      { row: 2, draw: (p) => drawSide(p, right, s), flip: true },
      { row: 3, draw: (p) => drawFrontBack(p, L, s, true) },
    ];
    for (const f of frames) {
      const p = new PixelBuf(W, H);
      f.draw(p);
      // 윗몸(머리~윗옷 밑단)만 1px 오르내림 — 발은 땅에 (서 있는 그림 맨 윗줄은 비어 있어 올려도 안 잘림)
      const moved = body < 0 ? raised(p, HEM_Y) : body > 0 ? lowered(p, HEM_Y) : p;
      walk.blit(moved, col * W, f.row * H, !!f.flip);
    }
  }
  const views: readonly View[] = ['front', 'side', 'side', 'back'];
  views.forEach((view, row) =>
    TOOL_POSES.forEach((pose, pi) => {
      for (let phase = 0; phase < 3; phase++) {
        const p = new PixelBuf(W, H);
        drawAct(p, row === 2 ? right : L, view, pose, phase);
        act.blit(p, (pi * 3 + phase) * W, row * H, row === 2);
      }
    }),
  );
  const extra = new PixelBuf(W * EXTRA_COLS, H * 4);
  for (let row = 0; row < 4; row++) {
    const flip = row === 2;
    const look = flip ? right : L;
    const shut: Look = { ...look, shut: true };
    const draw = (look: Look) => {
      const p = new PixelBuf(W, H);
      standing(p, look, row);
      return p;
    };
    // 숨쉬기: 윗몸(머리~윗옷 밑단)이 1px 내려감
    extra.blit(lowered(draw(look), HEM_Y), EXTRA.breathe * W, row * H, flip);
    extra.blit(draw(shut), EXTRA.blink * W, row * H, flip);
    // 끄덕임: 머리만 1px 내려가고 눈을 감음
    const nod = lowered(draw(shut), TOP_Y - 1);
    const neck = neckX(views[row]!);
    for (let x = neck; x < neck + 2; x++) {
      if (nod.colorAt(x, TOP_Y) === L.skin) nod.set(x, TOP_Y, L.skinDark);
    }
    extra.blit(nod, EXTRA.nod * W, row * H, flip);
    const c = new PixelBuf(W, H);
    cheer(c, shut, row);
    extra.blit(c, EXTRA.cheer * W, row * H, flip);
    const sit = new PixelBuf(W, H);
    sitting(sit, look, row);
    extra.blit(sit, EXTRA.sit * W, row * H, flip);
  }
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < WALK_COLS; c++) walk.outlineTint(c * W, r * H, W, H, INK);
    for (let c = 0; c < ACT_COLS; c++) act.outlineTint(c * W, r * H, W, H, INK);
    for (let c = 0; c < EXTRA_COLS; c++) extra.outlineTint(c * W, r * H, W, H, INK);
  }
  return { walk, act, extra };
}

// ── 우산 (비 오는 날 바깥 — 그림만) ──

/** 우산 그림 크기: 사람 그림(16칸)보다 넓어 따로 그려 사람 뒤에 겹침 (world/weatherWear.ts) */
export const UMBRELLA_W = 20;
export const UMBRELLA_H = 13;
/** 우산 그림 k줄 = 사람 그림 (k − UMBRELLA_LIFT)줄. 가운데를 맞춤 (덮개 끝이 머리 위, 자루가 2~3줄 보임) */
export const UMBRELLA_LIFT = 9;

/**
 * 둥근 덮개 + 꼭지 + 자루 (사람 뒤라 머리 아래는 가려짐).
 * 덮개는 살 세 쪽: 왼쪽 밝게 · 가운데 · 오른쪽 그늘, 아래 끝은 살 사이가 처진 물결
 */
export function drawUmbrella(t: Tone): PixelBuf {
  const p = new PixelBuf(UMBRELLA_W, UMBRELLA_H);
  const cx = (UMBRELLA_W - 1) / 2;
  // [줄, 가운데에서 반 폭]
  const rows: readonly (readonly [number, number])[] = [
    [2, 2.5],
    [3, 4.5],
    [4, 6.5],
    [5, 7.5],
    [6, 8.5],
    [7, 8.5],
  ];
  for (const [y, half] of rows)
    for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) {
      const k = (x - cx) / half;
      p.set(x, y, k < -0.4 ? t.light : k > 0.4 ? t.dark : t.base);
    }
  p.rect(9, 1, 2, 1, t.dark); // 꼭지
  // 물결 끝: 살 끝마다 한 줄 처짐
  for (const [x0, x1] of [
    [1, 3],
    [6, 8],
    [11, 13],
    [16, 18],
  ] as const)
    p.rect(x0, 8, x1 - x0 + 1, 1, t.dark);
  p.outline(0, 0, UMBRELLA_W, UMBRELLA_H, INK);
  // 자루 (테두리 없이 — 머리 위로 잠깐 보임)
  p.rect(9, 9, 1, UMBRELLA_H - 9, TOOL.handle);
  return p;
}
