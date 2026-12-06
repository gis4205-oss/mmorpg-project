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
import { ACT_COLS, CHAR_H, CHAR_W, drawOutfit, type PixelBuf } from '../src/art/character.ts';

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
  it('시트 크기: walk 4×4칸, act (도구 모양 × 3단계)×4칸', () => {
    const { walk, act } = drawOutfit(outfitFromLook(0));
    expect([walk.w, walk.h, act.w, act.h]).toEqual([
      CHAR_W * 4,
      CHAR_H * 4,
      CHAR_W * ACT_COLS,
      CHAR_H * 4,
    ]);
  });

  it('발밑이 맨 아랫줄, 서 있는 그림은 맨 윗줄이 비어 있음', () => {
    for (const o of outfits) {
      const { walk, act } = drawOutfit(o);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const ys = rows(walk, c * CHAR_W, r * CHAR_H);
          // 걸음(1·3열)은 몸 전체가 1px 올라가고 그 아래 줄에 신발 외곽선 → 어느 칸이든 맨 아랫줄까지
          expect(ys.at(-1)).toBe(CHAR_H - 1);
          if (c % 2 === 0) expect(ys[0]).toBeGreaterThan(0);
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

  it('player.png(외형 프리셋)가 16×32 칸 4열 × 외형마다 4줄', () => {
    const b = readFileSync(join(__dirname, '../public/assets/player.png'));
    expect({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) }).toEqual({
      w: CHAR_W * 4,
      h: CHAR_H * 4 * LOOK_COUNT,
    });
  });
});
