// 수치 점검 (docs/GAME_DATA.md 8·9·38장): 손해 보는 요리·거의 안 남는 설비·사서 되파는 순환이 생기지 않게
import { describe, expect, it } from 'vitest';
import {
  DRY_RECIPES,
  DRY_SET,
  ITEMS,
  RARE_SPAWNS,
  RECIPES,
  SMELT_RECIPES,
  fishAvailable,
  itemById,
  rareChance,
  type Ingredient,
} from '../src/index.ts';

const sell = (id: string) => itemById(id)?.sellPrice ?? 0;
const buy = (id: string) => itemById(id)?.buyPrice ?? Infinity;

/** 재료 하나에 쓸 수 있는 물건들 (fish:common = 일반 물고기 아무거나) */
function idsOf(ing: Ingredient): string[] {
  if (ing.itemId) return [ing.itemId];
  const [kind, grade] = ing.tag!.split(':');
  return ITEMS.filter((i) => i.kind === kind && (!grade || i.grade === grade)).map((i) => i.id);
}

describe('수치 점검', () => {
  it('요리는 어느 재료로 만들어도 재료를 그냥 파는 것보다 값이 높음', () => {
    // 버터는 요리가 아니라 재료 (우유값 그대로 — barn.test.ts)
    for (const r of RECIPES.filter((x) => x.station === 'cook' && x.id !== 'butter'))
      for (const option of r.options) {
        const most = option.reduce(
          (sum, ing) => sum + Math.max(...idsOf(ing).map(sell)) * ing.quantity,
          0,
        );
        expect(sell(r.output.itemId) * r.output.quantity, r.id).toBeGreaterThan(most);
      }
  });

  it('하루 넘게 기다리는 설비는 넣은 것보다 15% 넘게, 세 배 아래로 남음', () => {
    const rows = [
      ...SMELT_RECIPES.map((r) => ({ id: r.id, input: r.input })),
      ...DRY_RECIPES.map((r) => ({
        id: r.id,
        input: [{ itemId: r.input, quantity: DRY_SET }],
      })),
    ];
    for (const r of rows) {
      const cost = r.input.reduce((sum, i) => sum + sell(i.itemId) * i.quantity, 0);
      expect(sell(r.id) / cost, r.id).toBeGreaterThan(1.15);
      expect(sell(r.id) / cost, r.id).toBeLessThan(3);
    }
  });

  it('항아리·건조대에서 기다린 것은 그 재료로 바로 하는 요리보다 재료 하나 값이 높음', () => {
    const waited = [
      ...SMELT_RECIPES.filter((r) => r.device === 'jar').map((r) => ({ id: r.id, ...r.input[0]! })),
      ...DRY_RECIPES.map((r) => ({ id: r.id, itemId: r.input, quantity: DRY_SET })),
    ];
    for (const w of waited)
      for (const r of RECIPES.filter((x) => x.station === 'cook'))
        for (const option of r.options) {
          if (option.length !== 1 || option[0]!.itemId !== w.itemId) continue;
          const quick = (sell(r.output.itemId) * r.output.quantity) / option[0]!.quantity;
          expect(sell(w.id) / w.quantity, `${w.id} > ${r.id}`).toBeGreaterThan(quick);
        }
  });

  it('작업대에서 만든 것은 재료값보다 싸게 매입 (HOUSE_ECONOMY 4-3)', () => {
    for (const r of RECIPES.filter((x) => x.station === 'craft'))
      for (const option of r.options) {
        const least = option.reduce(
          (sum, ing) => sum + Math.min(...idsOf(ing).map(sell)) * ing.quantity,
          0,
        );
        expect(sell(r.output.itemId) * r.output.quantity, r.id).toBeLessThanOrEqual(least);
      }
  });

  it('낚시는 횟수 제한이 없으므로 던질 때마다 그냥 팔면 65G, 일반 물고기를 구워 팔면 85G 아래', () => {
    const grilled = sell('grilled_fish');
    const rare = rareChance(1e9); // Lv10
    const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    for (const spot of ['pond', 'sea', 'dock', 'marsh', 'cave'] as const)
      for (const season of ['spring', 'summer', 'autumn', 'winter'] as const)
        for (const weather of ['sunny', 'rain'] as const)
          for (const hour of [12, 22]) {
            const pool = fishAvailable(spot, { weather, season, hour, unlocks: ['lighthouse'] });
            /** 그 등급이 없으면 한 단계 낮은 등급 (rollFish와 같음) */
            const worth = (grades: string[], cook: boolean) => {
              const g = grades.map((x) => pool.filter((f) => f.grade === x)).find((l) => l.length)!;
              return avg(
                g.map((f) =>
                  cook && f.grade === 'common' ? Math.max(grilled, sell(f.id)) : sell(f.id),
                ),
              );
            };
            const cast = (cook: boolean) =>
              rare * worth(['rare', 'fine', 'common'], cook) +
              0.25 * worth(['fine', 'common'], cook) +
              (0.75 - rare) * worth(['common'], cook);
            const when = `${spot} ${season} ${weather} ${hour}`;
            expect(cast(false), when).toBeLessThan(65);
            expect(cast(true), when).toBeLessThan(85);
          }
  });

  it('반짝이는 자리의 기본 보상은 맵마다 비슷함 (몇 분마다 다시 나타나므로)', () => {
    for (const [map, def] of Object.entries(RARE_SPAWNS))
      expect(sell(def.base.itemId) * def.base.quantity, map).toBeLessThanOrEqual(70);
  });

  it('가게에서 산 것을 그대로, 또는 만들어서 팔아 이득이 나는 순환이 없음', () => {
    for (const i of ITEMS)
      if (i.buyPrice && i.sellPrice) expect(i.sellPrice, i.id).toBeLessThan(i.buyPrice);
    for (const r of RECIPES)
      for (const option of r.options) {
        const cost = option.reduce(
          (sum, ing) => sum + Math.min(...idsOf(ing).map(buy)) * ing.quantity,
          0,
        );
        expect(sell(r.output.itemId) * r.output.quantity, r.id).toBeLessThan(cost);
      }
  });
});
