// 저장 데이터 올리기: 버전, 옛 아이템 id → 새 id (가방·출하함·상자·꾸미기·도감·화로·부탁·가방 의뢰)
import { describe, expect, it } from 'vitest';
import { SAVE_VERSION, countItem, emptyChest, emptyInventory } from '@mmo/shared';
import { upgradeEconomy } from '../src/saveMigrate.ts';
import { economyFromJson, economyToJson } from '../src/snapshot.ts';
import { emptyEconomy, type Economy } from '../src/store.ts';

const RENAMES = { test_log: 'wood', test_box: 'chest', test_bar: 'copper_bar' };

function oldEconomy(): Economy {
  const e = emptyEconomy();
  e.inventory = emptyInventory();
  e.inventory[0] = { itemId: 'test_log', quantity: 5 };
  e.inventory[3] = { itemId: 'gone_item', quantity: 1 };
  e.shipping = [{ itemId: 'test_log', quantity: 2, day: 4 }];
  const chest = emptyChest();
  chest[0] = { itemId: 'test_log', quantity: 9 };
  e.decor = [{ x: 1, y: 2, kind: 'test_box' as 'chest', items: chest }];
  e.collection = { found: { test_log: 500, wood: 900 }, rewarded: 0, filled: true };
  e.smelting = [{ itemId: 'test_bar', quantity: 1, readyDay: 3 }];
  e.bag = { ...e.bag, progress: { test_log: 4 } };
  return e;
}

describe('저장 데이터 올리기', () => {
  it('옛 id를 모두 새 id로, 모르는 id는 지우지 않고 알려 줌', () => {
    const { economy: e, changed, unknown } = upgradeEconomy(oldEconomy(), SAVE_VERSION, RENAMES);
    expect(changed).toBe(true);
    expect(countItem(e.inventory, 'wood')).toBe(5);
    expect(e.inventory[3]).toEqual({ itemId: 'gone_item', quantity: 1 });
    expect(unknown).toEqual(['gone_item']);
    expect(e.shipping).toEqual([{ itemId: 'wood', quantity: 2, day: 4 }]);
    expect(e.decor[0]!.kind).toBe('chest');
    expect(e.decor[0]!.items![0]).toEqual({ itemId: 'wood', quantity: 9 });
    // 옛·새 id를 둘 다 가졌으면 먼저 얻은 시각
    expect(e.collection!.found).toEqual({ wood: 500 });
    expect(e.smelting).toEqual([{ itemId: 'copper_bar', quantity: 1, readyDay: 3 }]);
    expect(e.bag.progress).toEqual({ wood: 4 });
  });

  it('바뀐 것이 없으면 changed false, 옛 버전이면 true', () => {
    const e = emptyEconomy();
    expect(upgradeEconomy(e, SAVE_VERSION, RENAMES).changed).toBe(false);
    expect(upgradeEconomy(emptyEconomy(), 0, RENAMES).changed).toBe(true);
  });

  it('스냅샷에 버전이 남고, 되돌릴 때 올림', () => {
    const json = economyToJson(emptyEconomy());
    expect(json.v).toBe(SAVE_VERSION);
    const back = economyFromJson(json)!;
    expect(back).not.toHaveProperty('v');
    expect(back.gold).toBe(0);
  });
});
