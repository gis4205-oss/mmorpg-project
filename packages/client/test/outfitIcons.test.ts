// 옷 아이콘·분류 탭 — 상점·가방
import { describe, expect, it } from 'vitest';
import { ITEMS, OUTFIT_ITEMS } from '@mmo/shared';
import { drawOutfitIcon } from '../src/art/outfitIcons.ts';
import { ITEM_TABS, inItemTab } from '../src/ui/tabs.ts';

const opaque = (data: Uint8ClampedArray) => {
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) n++;
  return n;
};

/** 장신구(장식·가방)는 새 화면(Godot)에서만 그림 */
const DRAWN = OUTFIT_ITEMS.filter((i) => i.slot !== 'acc' && i.slot !== 'pack');

describe('옷 아이콘', () => {
  it('모든 옷이 칸을 적당히 채운 그림 (외곽선 포함)', () => {
    for (const item of DRAWN) {
      const n = opaque(drawOutfitIcon(item).data);
      expect(n, item.id).toBeGreaterThan(40);
      expect(n, item.id).toBeLessThan(256);
    }
  });

  it('종류마다 그림이 다름 (같은 색이어도)', () => {
    const kinds = [...new Set(DRAWN.map((i) => i.kind))];
    const pics = kinds.map((kind) =>
      Array.from(drawOutfitIcon({ kind, color: 'white' }).data).join(),
    );
    expect(new Set(pics).size).toBe(kinds.length);
  });

  it('같은 종류는 색만 다름', () => {
    const a = drawOutfitIcon({ kind: 'tee', color: 'blue' }).data;
    const b = drawOutfitIcon({ kind: 'tee', color: 'red' }).data;
    expect(a.filter((_, i) => i % 4 === 3)).toEqual(b.filter((_, i) => i % 4 === 3));
    expect(a).not.toEqual(b);
  });
});

describe('가방 분류 탭', () => {
  it('모든 아이템이 전체와 정확히 한 분류에 들어감', () => {
    const tabs = ITEM_TABS.filter((t) => t.id !== 'all');
    for (const item of ITEMS) {
      expect(inItemTab(item.kind, 'all')).toBe(true);
      expect(
        tabs.filter((t) => inItemTab(item.kind, t.id)),
        item.id,
      ).toHaveLength(1);
    }
    // 빈 칸은 전체에서만
    expect(inItemTab(undefined, 'all')).toBe(true);
    expect(inItemTab(undefined, 'seed')).toBe(false);
  });
});
