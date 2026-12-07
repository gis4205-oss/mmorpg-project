// 모닥불에 함께 앉기 (campfireSit.ts)
import { describe, expect, it } from 'vitest';
import {
  FIRE_WARM_DAILY,
  FIRE_WARM_ENERGY,
  faceFire,
  fireWarmth,
  mapInfo,
  nearFireToSit,
  tileCenter,
} from '../src/index.ts';

const fire = mapInfo('beach').points.campfire!;
const at = (tileX: number, tileY: number) => tileCenter({ tileX, tileY });

describe('모닥불에 앉기', () => {
  it('불 바로 옆 8칸에서만 앉고, 두 칸 떨어지면 안 됨', () => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if (dx || dy) expect(nearFireToSit(at(fire.tileX + dx, fire.tileY + dy), fire)).toBe(true);
    expect(nearFireToSit(at(fire.tileX + 2, fire.tileY), fire)).toBe(false);
    expect(nearFireToSit(at(fire.tileX, fire.tileY + 2), fire)).toBe(false);
  });

  it('불 쪽을 봄 (대각선이면 위·아래)', () => {
    expect(faceFire(at(fire.tileX - 1, fire.tileY), fire)).toBe('right');
    expect(faceFire(at(fire.tileX + 1, fire.tileY), fire)).toBe('left');
    expect(faceFire(at(fire.tileX, fire.tileY + 1), fire)).toBe('up');
    expect(faceFire(at(fire.tileX, fire.tileY - 1), fire)).toBe('down');
    expect(faceFire(at(fire.tileX + 1, fire.tileY + 1), fire)).toBe('up');
  });

  it('온기: 한 번에 FIRE_WARM_ENERGY, 하루 한도·최대치까지만', () => {
    expect(fireWarmth(0, 100, 150)).toBe(FIRE_WARM_ENERGY);
    expect(fireWarmth(FIRE_WARM_DAILY - 2, 100, 150)).toBe(2);
    expect(fireWarmth(FIRE_WARM_DAILY, 100, 150)).toBe(0);
    expect(fireWarmth(0, 148, 150)).toBe(2);
    expect(fireWarmth(0, 160, 150)).toBe(0); // 아침 덤으로 넘친 기력은 그대로
  });
});
