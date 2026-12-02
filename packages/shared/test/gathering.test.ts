import { describe, expect, it } from 'vitest';
import {
  GATHER_KINDS,
  MAP_IDS,
  addXp,
  boxBlocked,
  emptySkills,
  gatherAvailableIn,
  gatherKind,
  harvestDoubleChance,
  itemById,
  levelOf,
  levelRange,
  mapInfo,
  rollGather,
  sellPriceFor,
  tileCenter,
} from '../src/index.ts';

describe('숙련도', () => {
  it('레벨 표 (GAME_DATA.md 6장)', () => {
    expect([0, 99, 100, 249, 250, 700, 3200, 99999].map(levelOf)).toEqual([
      1, 1, 2, 2, 3, 5, 10, 10,
    ]);
    expect(levelRange(120)).toEqual([100, 250]);
    expect(levelRange(5000)).toBeNull();
  });

  it('XP를 더하면 레벨이 오른 순간을 알려 줌', () => {
    const a = addXp(emptySkills(), 'foraging', 95);
    expect(a.levelUp).toBeNull();
    const b = addXp(a.xp, 'foraging', 5);
    expect(b.levelUp).toBe(2);
    expect(b.xp.foraging).toBe(100);
    expect(b.xp.farming).toBe(0);
  });

  it('레벨 보상: 농사 Lv5 수확 2배, 채집 Lv3 깊은숲 판매가 +10%', () => {
    expect(harvestDoubleChance(449)).toBe(0);
    expect(harvestDoubleChance(699)).toBe(0.03); // Lv4
    expect(harvestDoubleChance(700)).toBe(0.05);
    const xp = { ...emptySkills(), foraging: 250 };
    expect(sellPriceFor('moss_bloom', 60, xp)).toBe(66);
    expect(sellPriceFor('wood', 5, xp)).toBe(5);
    expect(sellPriceFor('moss_bloom', 60, emptySkills())).toBe(60);
  });
});

describe('채집', () => {
  const fixed =
    (...values: number[]) =>
    () =>
      values.shift() ?? 0.99;

  it('모든 채집물은 아이템이 있음', () => {
    for (const k of GATHER_KINDS)
      for (const d of k.drops) expect(itemById(d.itemId), d.itemId).toBeDefined();
  });

  it('덤불은 계절마다 다른 것, 들꽃 자리는 겨울에 동백꽃, 연꽃 자리는 봄에 미나리', () => {
    const bush = gatherKind('bush')!;
    expect(rollGather(bush, 'spring', emptySkills(), fixed(0.9))?.itemId).toBe('wild_berry');
    expect(rollGather(bush, 'autumn', emptySkills(), fixed(0.9))?.itemId).toBe('mushroom');
    expect(rollGather(bush, 'winter', emptySkills(), fixed(0.9))?.itemId).toBe('pinecone');
    const flower = gatherKind('flower')!;
    expect(gatherAvailableIn(flower, 'winter')).toBe(true);
    expect(rollGather(flower, 'winter', emptySkills(), fixed(0.9))?.itemId).toBe('camellia');
    expect(rollGather(flower, 'spring', emptySkills(), fixed(0.9))?.itemId).toBe('wildflower');
    const lotus = gatherKind('lotus')!;
    expect(rollGather(lotus, 'spring', emptySkills(), fixed(0.9))?.itemId).toBe('water_parsley');
    expect(rollGather(lotus, 'summer', emptySkills(), fixed(0.9))?.itemId).toBe('lotus_root');
  });

  it('조개 자리: 10% 확률로 소라(희귀, XP 15), 아니면 조개', () => {
    const shell = gatherKind('shell')!;
    expect(rollGather(shell, 'summer', emptySkills(), fixed(0.05, 0.9))).toMatchObject({
      itemId: 'conch',
      xp: 15,
      rare: true,
    });
    expect(rollGather(shell, 'summer', emptySkills(), fixed(0.5, 0.9))).toMatchObject({
      itemId: 'clam',
      xp: 5,
    });
  });

  it('채집 Lv2부터 가끔 2개', () => {
    const tree = gatherKind('tree')!;
    expect(rollGather(tree, 'spring', emptySkills(), fixed(0.1))?.quantity).toBe(3);
    const lv2 = { ...emptySkills(), foraging: 100 };
    expect(rollGather(tree, 'spring', lv2, fixed(0.1))).toMatchObject({
      quantity: 6,
      doubled: true,
    });
    expect(rollGather(tree, 'spring', lv2, fixed(0.5))?.doubled).toBe(false);
  });

  it.each(MAP_IDS)(
    '맵 %s: 채집 지점은 종류가 있고, 이름이 겹치지 않고, 지나갈 수 있는 칸',
    (id) => {
      const info = mapInfo(id);
      const ids = new Set<string>();
      for (const p of info.gather) {
        expect(gatherKind(p.kind), `${id}:${p.id} ${p.kind}`).toBeDefined();
        expect(ids.has(p.id)).toBe(false);
        ids.add(p.id);
        const c = tileCenter(p);
        expect(boxBlocked(info.grid, c.x, c.y), `${id}:${p.id}`).toBe(false);
      }
    },
  );

  it('새 지역에 채집 지점이 있음', () => {
    expect(mapInfo('forest').gather.filter((p) => p.kind === 'tree').length).toBeGreaterThan(10);
    expect(mapInfo('beach').gather.some((p) => p.kind === 'shell')).toBe(true);
    expect(mapInfo('hill').gather.some((p) => p.kind === 'copper')).toBe(true);
    expect(mapInfo('deep_forest').gather.some((p) => p.kind === 'old_tree')).toBe(true);
    expect(mapInfo('town').gather).toEqual([]);
  });
});
