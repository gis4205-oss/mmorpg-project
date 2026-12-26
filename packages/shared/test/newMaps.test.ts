// 물안개 습지·바람골 동굴: 아이콘 칸, 물고기, 채집물, 맵 연결
import { describe, expect, it } from 'vitest';
import {
  GATHER_KINDS,
  ITEMS,
  ICON_SHEETS,
  MAP_DATA,
  fishAvailable,
  itemById,
  mapInfo,
  type FishSpot,
} from '../src/index.ts';

describe('새 맵 (습지·동굴)', () => {
  it('아이템 아이콘 칸이 겹치지 않음 (items.png 칸 수 안 — ICON_SHEETS)', () => {
    const used = new Map<string, string>();
    for (const item of ITEMS) {
      // 반짝 작물·비료 갈래·넓은 스프링클러·닭장 물건은 바탕 그림을 같이 씀 (화면에서 별·색을 얹음)
      if (
        item.star ||
        /^(fertilizer|sprinkler)_|^(egg|big_egg|hen_feed|coop|greenhouse|barn|milk|cheese|butter|fodder|wool|yarn|wool_earmuffs|pet_beanie|wool_rug|knit_hanging|yarn_basket)$/.test(
          item.id,
        )
      )
        continue;
      // 달걀 요리·깃털 꽂이·온실 과일도 옛 화면에서는 비슷한 그림을 같이 씀
      if (
        /^(steamed_egg|egg_roll|mushroom_omelet|strawberry_cake|mushroom_cream_soup|potato_gratin|spinach_quiche|strawberry_milk|feather_stand|cow_bell|sheep_doll|wish_cairn|song_chime|sprout_lamp|bird_feeder|wooden_duck|golden_ladle|pal_(page|plate|mold|bowl|switch)|(tangerine|lemon)(_syrup)?)$/.test(
          item.id,
        )
      )
        continue;
      // 나중에 더한 물고기 여덟도 옛 화면에서는 닮은 물고기 그림
      if (/^(minnow|mandarin_fish|cherry_trout|sturgeon|anchovy|mullet|cod|squid)$/.test(item.id))
        continue;
      // 곤충과 잠자리채는 Godot 화면에만 그림이 있음
      if (item.kind === 'bug' || item.net || item.binoculars) continue;
      // 악기도 (칠 붓 칸을 같이 씀)
      if (item.instrument || item.kite) continue;
      const key = `${item.icon.sheet}:${item.icon.frame}`;
      expect(used.get(key), `${item.id}와 ${used.get(key)}`).toBeUndefined();
      used.set(key, item.id);
      if (item.icon.sheet === 'items')
        expect(item.icon.frame).toBeLessThan(ICON_SHEETS.items.cols * ICON_SHEETS.items.rows);
    }
  });

  it('습지·동굴 물가에는 언제나 잡을 물고기가 있고, 그 맵만의 물고기', () => {
    for (const spot of ['marsh', 'cave'] as FishSpot[]) {
      const day = fishAvailable(spot, {
        weather: 'sunny',
        season: 'spring',
        hour: 12,
        unlocks: [],
      });
      expect(day.length, spot).toBeGreaterThan(0);
      expect(day.some((f) => f.grade === 'common')).toBe(true);
      for (const f of day) expect(f.spots).toEqual([spot]);
    }
    // 뱀장어는 밤에만
    const night = fishAvailable('marsh', {
      weather: 'sunny',
      season: 'spring',
      hour: 22,
      unlocks: [],
    });
    expect(night.map((f) => f.id)).toContain('eel');
  });

  it('새 채집 지점은 맵에 있고, 떨어뜨리는 아이템이 모두 있음', () => {
    const want: Record<string, string[]> = {
      marsh: ['reed', 'lotus'],
      cave: ['iron', 'crystal', 'cave_mushroom'],
    };
    for (const [map, kinds] of Object.entries(want)) {
      const info = mapInfo(map as 'marsh' | 'cave');
      for (const k of kinds)
        expect(
          info.gather.some((g) => g.kind === k),
          `${map} ${k}`,
        ).toBe(true);
    }
    for (const k of GATHER_KINDS)
      for (const d of k.drops) expect(itemById(d.itemId), `${k.id} → ${d.itemId}`).toBeDefined();
  });

  it('바람숲 ↔ 습지, 등대언덕 ↔ 동굴이 서로 이어짐', () => {
    const portal = (from: 'forest' | 'marsh' | 'hill' | 'cave', to: string) =>
      mapInfo(from).portals.find((p) => p.targetMap === to);
    expect(portal('forest', 'marsh')).toBeDefined();
    expect(portal('marsh', 'forest')).toBeDefined();
    expect(portal('hill', 'cave')).toBeDefined();
    expect(portal('cave', 'hill')).toBeDefined();
    expect(MAP_DATA.cave.width).toBe(40);
  });
});
