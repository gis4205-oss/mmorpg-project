// 캐릭터 그림(art/character.ts): 16×32 프레임, 발밑이 맨 아랫줄, 맨 윗줄은 비움 (걸을 때 1px 올라감)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  HAIR_STYLES,
  LOOK_COUNT,
  outfitFromLook,
  type HatKind,
  type Outfit,
  type TopKind,
  type BottomKind,
} from '@mmo/shared';
import {
  ACT_COLS,
  CHAR_H,
  CHAR_W,
  WALK_COLS,
  WALK_CYCLE,
  WALK_STEP_COLS,
  drawOutfit,
  resolveLook,
  type PixelBuf,
} from '../src/art/character.ts';

/** (x0, y0) 칸에서 불투명 픽셀이 있는 줄 */
const rows = (buf: PixelBuf, x0: number, y0: number) => {
  const out: number[] = [];
  for (let y = 0; y < CHAR_H; y++)
    for (let x = 0; x < CHAR_W; x++)
      if (buf.data[((y0 + y) * buf.w + x0 + x) * 4 + 3]) {
        out.push(y);
        break;
      }
  return out;
};

const HATS: HatKind[] = ['none', 'straw', 'flower', 'beanie', 'cap'];
const TOPS: TopKind[] = ['tee', 'jacket', 'overalls', 'hoodie', 'sweater'];
const BOTTOMS: BottomKind[] = ['pants', 'skirt', 'shorts'];

/** 머리 모양·모자·윗옷·아래옷을 한 번씩은 다 지나가는 조합 */
const outfits: Outfit[] = HAIR_STYLES.flatMap((hair, i) =>
  HATS.map((hat, j) => ({
    ...outfitFromLook(i % LOOK_COUNT),
    hair,
    hat,
    top: TOPS[(i + j) % TOPS.length]!,
    bottom: BOTTOMS[(i + j) % BOTTOMS.length]!,
  })),
);

describe('캐릭터 그림 16×32', () => {
  it('시트 크기: walk 8×4칸, act (도구 모양 × 3단계)×4칸', () => {
    const { walk, act } = drawOutfit(outfitFromLook(0));
    expect([walk.w, walk.h, act.w, act.h]).toEqual([
      CHAR_W * WALK_COLS,
      CHAR_H * 4,
      CHAR_W * ACT_COLS,
      CHAR_H * 4,
    ]);
  });

  it('발밑이 맨 아랫줄, 서 있는 그림은 맨 윗줄이 비어 있음', () => {
    for (const o of outfits) {
      const { walk, act } = drawOutfit(o);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < WALK_COLS; c++) {
          const ys = rows(walk, c * CHAR_W, r * CHAR_H);
          // 걷기는 윗몸만 오르내림 → 어느 칸이든 발(신발 외곽선)이 맨 아랫줄
          expect(ys.at(-1)).toBe(CHAR_H - 1);
          if (WALK_CYCLE[c]!.body >= 0) expect(ys[0]).toBeGreaterThan(0);
          // 키 큰 그림: 머리끝부터 발까지 27줄 넘게
          expect(ys.length).toBeGreaterThan(27);
        }
        // 도구 동작: 발은 그대로 맨 아랫줄 (낚싯대 끝은 맨 윗줄까지 닿을 수 있음)
        for (let c = 0; c < ACT_COLS; c++) {
          const ys = rows(act, c * CHAR_W, r * CHAR_H);
          expect(ys.at(-1)).toBe(CHAR_H - 1);
        }
      }
    }
  });

  it('player.png(외형 프리셋)가 16×32 칸 8열 × 외형마다 4줄', () => {
    const b = readFileSync(join(__dirname, '../public/assets/player.png'));
    expect({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) }).toEqual({
      w: CHAR_W * WALK_COLS,
      h: CHAR_H * 4 * LOOK_COUNT,
    });
  });
});

describe('걷기 8칸', () => {
  const { walk } = drawOutfit(outfitFromLook(0));
  /** (열, 줄) 칸에서 불투명 픽셀이 있는 첫 줄 */
  const topRow = (c: number, r: number) => rows(walk, c * CHAR_W, r * CHAR_H)[0]!;

  it('한 바퀴에 왼발·오른발 디딤이 하나씩, 서기 칸은 0·4열', () => {
    expect(WALK_STEP_COLS).toEqual([2, 6]);
    expect(WALK_CYCLE[0]).toEqual({ s: 0, body: 0 });
    expect(WALK_CYCLE[4]).toEqual({ s: 0, body: 0 });
  });

  it('올라가는 칸은 머리끝이 1px 위, 내려가는 칸은 1px 아래 (발은 그대로)', () => {
    for (let r = 0; r < 4; r++) {
      const stand = topRow(0, r);
      expect(topRow(1, r)).toBe(stand - 1);
      expect(topRow(3, r)).toBe(stand + 1);
    }
  });

  it('올라가는 칸의 얼굴은 늘어나지 않음 (눈 줄 수가 서 있을 때와 같음)', () => {
    const inkRows = (c: number) => {
      const out = new Set<number>();
      // 정면 줄의 눈 자리 (6열)
      for (let y = 4; y < 14; y++) {
        const i = (y * walk.w + c * CHAR_W + 6) * 4;
        if (walk.data[i] === 0x2b && walk.data[i + 1] === 0x22 && walk.data[i + 2] === 0x33)
          out.add(y);
      }
      return out.size;
    };
    expect(inkRows(1)).toBe(inkRows(0));
  });
});

describe('음영 빛 방향 (그래픽 4단계)', () => {
  const at = (b: PixelBuf, x: number, y: number) => {
    const k = (y * b.w + x) * 4;
    return b.data[k + 3]
      ? '#' +
          [b.data[k]!, b.data[k + 1]!, b.data[k + 2]!]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('')
      : '';
  };
  const litXs = (b: PixelBuf, row: number, col: number, color: string, y0: number, y1: number) => {
    const xs: string[] = [];
    for (let y = y0; y <= y1; y++)
      for (let x = 0; x < CHAR_W; x++)
        if (at(b, col * CHAR_W + x, row * CHAR_H + y) === color) xs.push(`${x},${y}`);
    return xs.sort();
  };

  it('모자 빛 점은 왼쪽 보기·오른쪽 보기 모두 화면 왼쪽 (왼쪽 위에서 빛)', () => {
    for (const hat of ['straw', 'beanie', 'cap'] as HatKind[]) {
      const o: Outfit = { ...outfitFromLook(0), hat };
      const light = resolveLook(o).hat!.light.toLowerCase();
      const { walk } = drawOutfit(o);
      // 왼쪽 보기(1줄)·오른쪽 보기(2줄, 뒤집은 그림) 모두 빛 점이 화면 왼쪽 절반에
      for (const row of [1, 2]) {
        const xs = litXs(walk, row, 0, light, 1, 4).map((k) => Number(k.split(',')[0]));
        expect(xs.length).toBeGreaterThan(0);
        for (const x of xs) expect(x).toBeLessThan(CHAR_W / 2);
      }
    }
  });

  it('재킷 옆모습: 걷는 모든 칸에서 흰 속셔츠가 보임', () => {
    const o: Outfit = { ...outfitFromLook(0), top: 'jacket' as TopKind };
    const { walk } = drawOutfit(o);
    for (const row of [1, 2])
      for (let c = 0; c < WALK_COLS; c++)
        expect(litXs(walk, row, c, '#fbf6ea', 14, 23).length).toBeGreaterThan(0);
  });
});
