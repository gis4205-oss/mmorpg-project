import { describe, expect, it } from 'vitest';
import { pixelZoom, readPortals, readSpawn } from '../src/world/tiled.ts';

describe('pixelZoom', () => {
  it('기준 해상도의 정수배', () => {
    expect(pixelZoom(1440, 810, 480, 270)).toBe(3);
    expect(pixelZoom(1920, 1080, 480, 270)).toBe(4);
    expect(pixelZoom(1700, 900, 480, 270)).toBe(3);
  });
  it('작은 창에서도 최소 1', () => {
    expect(pixelZoom(300, 200, 480, 270)).toBe(1);
  });
});

describe('Tiled 오브젝트', () => {
  it('포털 속성을 읽는다', () => {
    const [p] = readPortals([
      {
        name: 'to_farm',
        x: 0,
        y: 304,
        width: 16,
        height: 32,
        properties: [
          { name: 'target_map', value: 'farm' },
          { name: 'target_x', value: 37 },
          { name: 'target_y', value: 15 },
        ],
      },
      { name: 'spawn', x: 32, y: 48 },
    ]);
    expect(p).toMatchObject({
      name: 'to_farm',
      targetMap: 'farm',
      targetX: 37,
      targetY: 15,
      height: 32,
    });
  });

  it('잘못된 포털은 에러', () => {
    expect(() =>
      readPortals([
        { name: 'bad', x: 0, y: 0, properties: [{ name: 'target_map', value: 'moon' }] },
      ]),
    ).toThrow(/bad/);
  });

  it('spawn은 타일 좌표', () => {
    expect(readSpawn([{ name: 'spawn', x: 464, y: 352 }])).toEqual({ tileX: 29, tileY: 22 });
  });
});
