import { describe, expect, it } from 'vitest';
import {
  HOUSE_STYLES,
  applyHouseStyle,
  cleanHouseStyle,
  emptyHouseStyle,
  houseTileSwap,
  ownsStyle,
} from '../src/houseStyle.ts';

describe('집 고치기', () => {
  it('처음에는 크림 벽지·밝은 마루를 가지고 있음', () => {
    const h = emptyHouseStyle();
    expect(ownsStyle(h, 'wall_cream')).toBe(true);
    expect(ownsStyle(h, 'floor_wood')).toBe(true);
    expect(ownsStyle(h, 'wall_mint')).toBe(false);
    expect(houseTileSwap(h.wall, h.floor).size).toBe(0);
  });

  it('사면 골드만큼 비용, 가진 것으로 바꾸면 무료', () => {
    const bought = applyHouseStyle(emptyHouseStyle(), 'wall_mint', 5_000);
    expect(bought).toMatchObject({ ok: true, cost: 3_000 });
    if (!bought.ok) return;
    expect(bought.style).toMatchObject({ owned: ['wall_mint'], wall: 'wall_mint' });
    const back = applyHouseStyle(bought.style, 'wall_cream', 0);
    expect(back).toMatchObject({ ok: true, cost: 0 });
    if (!back.ok) return;
    const again = applyHouseStyle(back.style, 'wall_mint', 0);
    expect(again).toMatchObject({ ok: true, cost: 0, style: { wall: 'wall_mint' } });
  });

  it('골드가 모자라거나, 이미 쓰는 것이거나, 없는 것이면 안 됨', () => {
    expect(applyHouseStyle(emptyHouseStyle(), 'floor_carpet', 7_999).ok).toBe(false);
    expect(applyHouseStyle(emptyHouseStyle(), 'floor_wood', 0).ok).toBe(false);
    expect(applyHouseStyle(emptyHouseStyle(), 'roof_gold', 1e9).ok).toBe(false);
  });

  it('저장값 정리: 모르는 id·안 가진 것을 쓰고 있으면 처음 것', () => {
    expect(
      cleanHouseStyle({
        owned: ['wall_sky', 'x', 'wall_sky', 'wall_cream'],
        wall: 'wall_rose',
        floor: 5,
      }),
    ).toEqual({ owned: ['wall_sky'], wall: 'wall_cream', floor: 'floor_wood' });
    expect(cleanHouseStyle({ owned: ['floor_stone'], floor: 'floor_stone' }).floor).toBe(
      'floor_stone',
    );
    // 벽지 자리에 바닥을 적어 두면 무시
    expect(cleanHouseStyle({ owned: ['floor_stone'], wall: 'floor_stone' }).wall).toBe(
      'wall_cream',
    );
    expect(cleanHouseStyle(null)).toEqual(emptyHouseStyle());
  });

  it('바꿔 그릴 타일: 벽·창문·바닥', () => {
    const swap = houseTileSwap('wall_panel', 'floor_carpet');
    expect([...swap]).toEqual([
      [34, 47],
      [35, 48],
      [33, 52],
    ]);
  });

  it('id는 하나씩, 벽지는 타일 둘·바닥은 하나', () => {
    expect(new Set(HOUSE_STYLES.map((s) => s.id)).size).toBe(HOUSE_STYLES.length);
    for (const s of HOUSE_STYLES) expect(s.tiles.length, s.id).toBe(s.part === 'wall' ? 2 : 1);
  });
});
