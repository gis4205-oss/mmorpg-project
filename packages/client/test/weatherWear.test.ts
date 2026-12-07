// 날씨 옷차림 (world/weatherWear.ts, art/character.ts 목도리·우산)
import { describe, expect, it } from 'vitest';
import { CLOTH_COLORS, outfitFromLook, type ClothColor } from '@mmo/shared';
import {
  CHAR_H,
  EXTRA,
  EXTRA_COLS,
  SIT_DROP,
  UMBRELLA_H,
  UMBRELLA_W,
  WALK_COLS,
  accentTone,
  drawOutfit,
  drawUmbrella,
  type PixelBuf,
} from '../src/art/character.ts';
import { ACT_BASE, EXTRA_BASE } from '../src/art/outfitSprites.ts';
import { bodyBob, wearFor } from '../src/world/weatherWear.ts';

/** 두 그림에서 다른 픽셀이 있는 줄 (프레임 안 줄 번호, 0~31) */
function changedRows(a: PixelBuf, b: PixelBuf): Set<number> {
  const rows = new Set<number>();
  for (let i = 0; i < a.data.length; i += 4) {
    if (
      a.data[i] !== b.data[i] ||
      a.data[i + 1] !== b.data[i + 1] ||
      a.data[i + 2] !== b.data[i + 2] ||
      a.data[i + 3] !== b.data[i + 3]
    )
      rows.add(Math.floor(i / 4 / a.w) % CHAR_H);
  }
  return rows;
}

describe('날씨 옷차림', () => {
  it('비 = 우산, 눈 = 목도리, 집·동굴 안은 없음', () => {
    expect(wearFor('rain', 'town')).toEqual({ umbrella: true, scarf: false });
    expect(wearFor('snow', 'farm')).toEqual({ umbrella: false, scarf: true });
    expect(wearFor('sunny', 'town')).toEqual({ umbrella: false, scarf: false });
    expect(wearFor('wind', 'town')).toEqual({ umbrella: false, scarf: false });
    expect(wearFor('rain', 'house')).toEqual({ umbrella: false, scarf: false });
    expect(wearFor('snow', 'cave')).toEqual({ umbrella: false, scarf: false });
    expect(wearFor(undefined, 'town')).toEqual({ umbrella: false, scarf: false });
  });

  it('목도리·우산 색은 윗옷과 다름', () => {
    for (const top of Object.keys(CLOTH_COLORS) as ClothColor[]) {
      const tone = accentTone({ ...outfitFromLook(0), topColor: top });
      expect(tone.base).not.toBe(CLOTH_COLORS[top].base);
    }
  });

  it('목도리는 목·가슴 줄만 바꾸고 칸 밖으로 나가지 않음', () => {
    for (let look = 0; look < 4; look++) {
      const o = outfitFromLook(look);
      const plain = drawOutfit(o);
      const warm = drawOutfit(o, { scarf: true });
      for (const sheet of ['walk', 'act', 'extra'] as const) {
        const rows = changedRows(plain[sheet], warm[sheet]);
        expect(rows.size).toBeGreaterThan(0);
        // 목둘레(15줄)부터 끝 술까지, 테두리·숨쉬기·걸음 1px를 더해 13~21줄 안 (앉기는 SIT_DROP 아래)
        for (const r of rows) {
          expect(r).toBeGreaterThanOrEqual(13);
          expect(r).toBeLessThanOrEqual(sheet === 'extra' ? 21 + SIT_DROP : 21);
        }
        expect(warm[sheet].clipped).toBe(plain[sheet].clipped);
      }
    }
  });

  it('우산 그림: 덮개가 사람보다 넓고 자루가 아래로', () => {
    const u = drawUmbrella(accentTone(outfitFromLook(0)));
    expect(u.w).toBe(UMBRELLA_W);
    expect(u.h).toBe(UMBRELLA_H);
    expect(u.clipped).toBe(0);
    const alpha = (x: number, y: number) => u.data[(y * u.w + x) * 4 + 3]!;
    // 덮개 가장 넓은 줄은 양 끝까지 (사람 16칸보다 넓음)
    expect(alpha(1, 7)).toBe(255);
    expect(alpha(18, 7)).toBe(255);
    // 자루: 맨 아랫줄에 한 칸
    const bottom = Array.from({ length: u.w }, (_, x) => alpha(x, u.h - 1)).filter((a) => a > 0);
    expect(bottom).toHaveLength(1);
  });

  it('우산 높이는 걷기·숨쉬기에 맞춰 1px', () => {
    // 걷기 칸 0~15 (2·4열이 위로), extra (숨쉬기 열이 아래로, 앉기는 SIT_DROP), act
    // 걷기 8칸: 서기·올라감·디딤·내려감 × 2, 다른 방향 줄도 같음
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(bodyBob)).toEqual([0, -1, 0, 1, 0, -1, 0, 1]);
    expect(bodyBob(WALK_COLS + 1)).toBe(-1);
    expect(bodyBob(EXTRA_BASE)).toBe(1);
    expect(bodyBob(EXTRA_BASE + 1)).toBe(0);
    expect(bodyBob(EXTRA_BASE + EXTRA_COLS)).toBe(1);
    expect(bodyBob(EXTRA_BASE + EXTRA.sit)).toBe(SIT_DROP);
    expect(bodyBob(ACT_BASE + 2)).toBe(0);
  });
});
