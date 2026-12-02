// 아이템 등급과 행운 굴림 (rarity.ts)
import { describe, expect, it } from 'vitest';
import {
  GRADES,
  ITEMS,
  LEGENDARY_ITEM,
  LUCK_ODDS,
  MAP_TREASURE,
  gradeOf,
  itemGrade,
  luckMultiplier,
  rollLuck,
} from '../src/index.ts';

describe('아이템 등급', () => {
  it('모든 아이템에 등급이 있음', () => {
    for (const item of ITEMS) expect(GRADES).toContain(itemGrade(item));
  });

  it('맵의 희귀·진귀템과 전설템은 그 등급', () => {
    for (const t of Object.values(MAP_TREASURE)) {
      expect(gradeOf(t.rare), t.rare).toBe('rare');
      expect(gradeOf(t.epic), t.epic).toBe('epic');
    }
    expect(gradeOf(LEGENDARY_ITEM)).toBe('legendary');
  });

  it('도구는 업그레이드한 것만 고급, 물고기는 정해진 등급', () => {
    expect(gradeOf('hoe')).toBe('common');
    expect(gradeOf('copper_hoe')).toBe('uncommon');
    expect(gradeOf('iron_hoe')).toBe('rare');
    expect(gradeOf('iron_pickaxe')).toBe('rare');
    expect(gradeOf('golden_carp')).toBe('rare');
    expect(gradeOf('carp')).toBe('uncommon');
  });
});

describe('행운 굴림', () => {
  it('등급이 높을수록 확률이 낮고, 전설은 극악', () => {
    for (const odds of Object.values(LUCK_ODDS)) {
      expect(odds.epic).toBeLessThan(odds.rare);
      expect(odds.legendary).toBeLessThan(odds.epic);
    }
    expect(LUCK_ODDS.normal.legendary).toBeLessThanOrEqual(1 / 10000);
    // 반짝이는 자리·큰 나무는 보통보다 후함
    expect(LUCK_ODDS.sparkle.rare).toBeGreaterThan(LUCK_ODDS.normal.rare);
    expect(LUCK_ODDS.giant.rare).toBeGreaterThan(LUCK_ODDS.sparkle.rare);
  });

  it('난수 구간: 전설 → 진귀 → 희귀 → 꽝', () => {
    const o = LUCK_ODDS.sparkle;
    const at = (r: number) => rollLuck('forest', 'sparkle', () => r)?.grade ?? null;
    expect(at(0)).toBe('legendary');
    expect(at(o.legendary + o.epic / 2)).toBe('epic');
    expect(at(o.legendary + o.epic + o.rare / 2)).toBe('rare');
    expect(at(o.legendary + o.epic + o.rare + 0.001)).toBeNull();
    expect(rollLuck('forest', 'sparkle', () => 0.05)?.itemId).toBe('golden_mushroom');
  });

  it('희귀·진귀템이 없는 맵(마을·농장)은 전설만', () => {
    expect(rollLuck('town', 'normal', () => 0)?.itemId).toBe(LEGENDARY_ITEM);
    expect(rollLuck('farm', 'normal', () => 0.001)).toBeNull();
  });

  it('숙련도 보정은 레벨마다 조금씩, 1.5배까지', () => {
    expect(luckMultiplier(1)).toBe(1);
    expect(luckMultiplier(5)).toBeCloseTo(1.2);
    expect(luckMultiplier(30)).toBe(1.5);
  });

  it('많이 굴리면 대략 정한 확률대로 (보통 채집 20만 번)', () => {
    let s = 12345;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const count = { rare: 0, epic: 0, legendary: 0 };
    const N = 200_000;
    for (let i = 0; i < N; i++) {
      const r = rollLuck('beach', 'normal', rand);
      if (r) count[r.grade as keyof typeof count]++;
    }
    expect(count.rare / N).toBeGreaterThan(0.008);
    expect(count.rare / N).toBeLessThan(0.012);
    expect(count.epic / N).toBeGreaterThan(0.0006);
    expect(count.epic / N).toBeLessThan(0.0014);
    expect(count.legendary).toBeLessThan(40);
  });
});

describe('땅 파기 자리', () => {
  it('표의 무게대로 뽑고, 옛 물건은 드물수록 비쌈', async () => {
    const { DIG_SPOTS, rollDig, digChance, itemById } = await import('../src/index.ts');
    const forest = DIG_SPOTS.forest!;
    expect(rollDig(forest, () => 0).itemId).toBe('stone');
    expect(rollDig(forest, () => 0.999).itemId).toBe('pinecone');
    const order = ['pottery_shard', 'arrowhead', 'old_coin', 'shell_fossil'];
    for (let i = 1; i < order.length; i++) {
      expect(digChance(forest, order[i]!)).toBeLessThan(digChance(forest, order[i - 1]!));
      expect(itemById(order[i])!.sellPrice!).toBeGreaterThan(itemById(order[i - 1])!.sellPrice!);
    }
    for (const def of Object.values(DIG_SPOTS))
      for (const d of def!.drops) expect(itemById(d.itemId), d.itemId).toBeDefined();
  });
});
