// 집 안 빽빽한 도트 벽·바닥 (art/houseArt.ts, world/housePaint.ts)
import { describe, expect, it } from 'vitest';
import { HOUSE_BASE_TILES, HOUSE_STYLES } from '@mmo/shared';
import {
  HOUSE_TILE,
  WALL_BAND_H,
  drawFloor,
  drawWallBand,
  knownFloor,
  knownWall,
} from '../src/art/houseArt.ts';
import { PAINTED_BASE_TILES, houseFloorCells, houseWallLayout } from '../src/world/housePaint.ts';

const px = (b: { w: number; data: Uint8ClampedArray }, x: number, y: number) =>
  Array.from(b.data.subarray((y * b.w + x) * 4, (y * b.w + x) * 4 + 4));

describe('집 안 벽·바닥 그림', () => {
  it('덮는 처음 타일은 houseStyle의 처음 벽지·바닥과 같음', () => {
    expect(new Set(PAINTED_BASE_TILES)).toEqual(HOUSE_BASE_TILES);
  });

  it('모든 벽지·바닥에 그림이 있음', () => {
    for (const s of HOUSE_STYLES.filter((d) => d.part === 'wall' || d.part === 'floor'))
      expect(s.part === 'wall' ? knownWall(s.id) : knownFloor(s.id), s.id).toBe(true);
  });

  it('벽은 1~2줄의 안쪽 칸, 창문은 두 칸', () => {
    const { cols, windows, row } = houseWallLayout();
    expect(row).toBe(1);
    expect(cols).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(windows).toEqual([4, 13]);
  });

  it('바닥은 벽·가장자리를 빼고 칠함 (방명록 받침대 아래·문 매트는 칠함)', () => {
    const cells = houseFloorCells();
    expect(cells(5, 5)).toBe(true);
    expect(cells(5, 2)).toBe(false); // 벽
    expect(cells(0, 5)).toBe(false); // 가장자리
    expect(cells(11, 10)).toBe(true); // 방명록 받침대 아래도 (투명한 장식)
    expect(cells(9, 11)).toBe(true); // 문 매트 (새 바닥 위에 매트)
    expect(cells(8, 11)).toBe(false); // 아래 가장자리 천장
    expect(cells(-1, 3)).toBe(false);
  });

  it('벽 그림: 크기, 칠하지 않는 칸은 비움, 창문은 벽과 다름, 걸레받이는 한 번', () => {
    const { cols, windows } = houseWallLayout();
    for (const s of HOUSE_STYLES.filter((d) => d.part === 'wall')) {
      const b = drawWallBand(s.id, 18, cols, windows);
      expect([b.w, b.h]).toEqual([18 * HOUSE_TILE, WALL_BAND_H]);
      expect(b.clipped).toBe(0);
      expect(px(b, 3, 10)[3]).toBe(0); // 가장자리 칸 x=0
      expect(px(b, 20, 10)[3]).toBe(255);
      // 창문 유리(4칸 가운데)는 옆 벽(5칸 가운데)과 다른 색
      expect(px(b, 4 * 16 + 4, 8)).not.toEqual(px(b, 5 * 16 + 4, 8));
      // 위 칸(16줄 아래)에는 걸레받이 색이 없음: 13~15줄은 벽지
      expect(px(b, 40, 13)).not.toEqual(px(b, 40, 30));
      // 창문 없는 칸끼리 16px마다 똑같이 되풀이되지 않음 (6·7칸 벽지)
      let same = true;
      for (let y = 3; y < 20 && same; y++)
        for (let x = 0; x < 16; x++)
          if (px(b, 6 * 16 + x, y).join() !== px(b, 7 * 16 + x, y).join()) same = false;
      expect(same, s.id).toBe(false);
    }
  });

  it('바닥 그림: 같은 값이면 늘 같은 그림, 벽 바로 아래는 그늘', () => {
    const cells = houseFloorCells();
    for (const s of HOUSE_STYLES.filter((d) => d.part === 'floor')) {
      const a = drawFloor(s.id, 18, 12, cells);
      const b = drawFloor(s.id, 18, 12, cells);
      expect(a.data).toEqual(b.data);
      expect(px(a, 5 * 16, 1 * 16)[3]).toBe(0); // 벽 칸은 비움
      // 3줄 맨 위(벽 밑)는 한 줄 아래보다 어두움 (밝기 합)
      const sum = (p: number[]) => p[0]! + p[1]! + p[2]!;
      let darker = 0;
      for (let x = 16; x < 17 * 16; x++)
        if (sum(px(a, x, 3 * 16)) < sum(px(a, x, 3 * 16 + 3))) darker++;
      expect(darker, s.id).toBeGreaterThan(16 * 16 * 0.6);
    }
  });
});

describe('넓은 거실 (집 넓히기 1단계)', () => {
  it('벽은 처음 방 오른쪽 벽 자리까지 이어지고, 바닥도 넓어짐', async () => {
    const { houseMapFor } = await import('@mmo/shared');
    const map = houseMapFor(1);
    const { cols, windows } = houseWallLayout(map);
    expect(cols).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(windows).toEqual([4, 13, 21]);
    const cells = houseFloorCells(map);
    expect(cells(17, 6)).toBe(true);
    expect(cells(24, 10)).toBe(true);
    expect(cells(25, 6)).toBe(false);
  });
});
