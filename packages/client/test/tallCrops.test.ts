// 키 큰 작물 (world/tallCrops.ts, crops_tall.png 16×32)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CROP_INDEX } from '@mmo/shared';
import { TALL_CROPS, TALL_FROM_STAGE, tallCropFrame } from '../src/world/tallCrops.ts';

describe('키 큰 작물', () => {
  it('목록의 작물은 모두 실제 작물', () => {
    for (const c of TALL_CROPS) expect(CROP_INDEX[c.id]).toBeTypeOf('number');
  });

  it('씨앗·새싹은 작은 그림, 자라는 중부터 키 큰 그림', () => {
    expect(tallCropFrame('corn', 0)).toBeNull();
    expect(tallCropFrame('corn', TALL_FROM_STAGE - 1)).toBeNull();
    expect(tallCropFrame('corn', 2)).toBe(0);
    expect(tallCropFrame('corn', 3)).toBe(1);
    expect(tallCropFrame('tomato', 3)).toBe(TALL_CROPS.findIndex((c) => c.id === 'tomato') * 2 + 1);
    expect(tallCropFrame('spinach', 3)).toBeNull();
  });

  it('crops_tall.png: 16×32 칸 2열 × 작물 수', () => {
    const b = readFileSync(join(__dirname, '../public/assets/crops_tall.png'));
    expect({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) }).toEqual({
      w: 32,
      h: 32 * TALL_CROPS.length,
    });
  });
});
