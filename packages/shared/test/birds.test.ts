// 새 관찰 규칙 (birds.ts)
import { describe, expect, it } from 'vitest';
import {
  BIRDS,
  BIRDS_PER_MAP,
  BIRD_GIFTS,
  BIRD_MAPS,
  BIRD_SCARE,
  BIRD_SEE,
  BIRD_TITLE,
  allBirds,
  allTitles,
  birdById,
  birdCount,
  birdGiftDue,
  birdRange,
  birdSlot,
  birdsAt,
  birdsAvailable,
  bugSlot,
  buyerOf,
  cleanBirds,
  cleanCollection,
  itemById,
  itemSources,
  itemUses,
  sellerOf,
  spawnSpots,
  type BirdSpot,
  type Season,
  type Weather,
} from '../src/index.ts';

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const WEATHERS: Weather[] = ['sunny', 'rain', 'wind', 'snow'];

describe('새 목록', () => {
  it('이름·글이 다 있고 겹치지 않음, 모두 어디선가 볼 수 있음', () => {
    expect(BIRDS).toHaveLength(24);
    expect(new Set(BIRDS.map((b) => b.id)).size).toBe(BIRDS.length);
    expect(new Set(BIRDS.map((b) => b.name)).size).toBe(BIRDS.length);
    for (const b of BIRDS) {
      expect(b.note.length, b.id).toBeGreaterThan(10);
      const hours = b.when === 'night' ? [20, 0, 5] : [6, 12, 19];
      const weather = b.rain === 'only' ? 'rain' : 'sunny';
      for (const map of b.maps)
        for (const season of b.seasons)
          for (const hour of hours)
            expect(birdsAvailable(map, { season, hour, weather }), b.id).toContain(b);
    }
  });

  it('맑은 낮에는 어느 맵·계절에도 흔한 새가 있음', () => {
    for (const map of BIRD_MAPS)
      for (const season of SEASONS)
        expect(
          birdsAvailable(map, { season, hour: 10, weather: 'sunny' }).some(
            (b) => b.grade === 'common',
          ),
          `${map} ${season}`,
        ).toBe(true);
  });

  it('낮 새는 밤에, 밤 새는 낮에 없고 비 오는 날에는 비를 견디는 새만', () => {
    for (const map of BIRD_MAPS)
      for (const season of SEASONS)
        for (const weather of WEATHERS)
          for (const hour of [12, 22])
            for (const b of birdsAvailable(map, { season, hour, weather })) {
              expect(b.when).toBe(hour === 12 ? 'day' : 'night');
              if (weather === 'rain') expect(b.rain).toBeDefined();
              else expect(b.rain).not.toBe('only');
            }
  });
});

describe('나타나는 자리', () => {
  it('시간대는 곤충과 같고, 같은 때면 늘 같은 새, 서로 떨어져 있음', () => {
    const t = { absoluteDay: 4, hour: 9 };
    expect(birdSlot(t)).toBe(bugSlot(t));
    const spots = spawnSpots('forest');
    const c = { season: 'spring', hour: 9, weather: 'sunny' } as const;
    const a = birdsAt('forest', 'forest', 7, c, spots);
    expect(a).toEqual(birdsAt('forest', 'forest', 7, c, spots));
    expect(a).toHaveLength(BIRDS_PER_MAP);
    const seen = new Set<string>();
    for (let slot = 0; slot < 60; slot++)
      seen.add(JSON.stringify(birdsAt('forest', 'forest', slot, c, spots)));
    expect(seen.size).toBeGreaterThan(50);
    expect(birdsAt('forest', 'forest', 7, c, spots, 4)).toHaveLength(4);
    expect(birdsAt('forest', 'forest', 7, c, [])).toEqual([]);
  });

  it('물새는 물가 자리에만', () => {
    const spots: BirdSpot[] = Array.from({ length: 200 }, (_, i) => ({
      x: i % 40,
      y: Math.floor(i / 40) * 8,
      ...(i % 5 === 0 ? { water: true } : {}),
    }));
    let water = 0;
    for (const map of BIRD_MAPS)
      for (let slot = 0; slot < 200; slot++)
        for (const s of birdsAt(
          map,
          map,
          slot,
          { season: 'summer', hour: 10, weather: 'sunny' },
          spots,
        )) {
          if (birdById(s.id)!.near !== 'water') continue;
          water++;
          expect(spots.find((p) => p.x === s.x && p.y === s.y)!.water).toBe(true);
        }
    expect(water).toBeGreaterThan(10);
  });

  it('희귀한 새는 드물게', () => {
    // 희귀한 새가 나올 수 있는 맵·계절·때를 하나 골라 (없는 때는 늘 0)
    const def = BIRDS.find((b) => b.grade === 'rare' && b.rain !== 'only')!;
    const map = def.maps[0]!;
    const c = {
      season: def.seasons[0]!,
      hour: def.when === 'night' ? 22 : 10,
      weather: 'sunny',
    } as const;
    let rare = 0;
    let all = 0;
    const spots: BirdSpot[] = spawnSpots(map).map((p) => ({ ...p, water: true }));
    for (let slot = 0; slot < 1000; slot++)
      for (const s of birdsAt(map, map, slot, c, spots)) {
        all++;
        if (birdById(s.id)!.grade === 'rare') rare++;
      }
    expect(rare / all).toBeGreaterThan(0.03);
    expect(rare / all).toBeLessThan(0.13);
  });

  it('두 칸 안은 놀라고, 일곱 칸까지 보임', () => {
    expect(birdRange(BIRD_SCARE)).toBe('scared');
    expect(birdRange(BIRD_SCARE + 1)).toBe('ok');
    expect(birdRange(BIRD_SEE)).toBe('ok');
    expect(birdRange(BIRD_SEE + 1)).toBe('far');
  });
});

describe('새 도감', () => {
  const rec = (n: number) => Object.fromEntries(BIRDS.slice(0, n).map((b, i) => [b.id, i + 1]));

  it('저장된 것을 다듬음', () => {
    expect(cleanBirds(null)).toBeUndefined();
    expect(cleanBirds({ dragon: 3, magpie: 'x' })).toBeUndefined();
    expect(cleanBirds({ dragon: 3, magpie: 5 })).toEqual({ magpie: 5 });
    const c = cleanCollection({ found: {}, birds: { magpie: 5 }, birdGifts: 9 });
    expect(c.birds).toEqual({ magpie: 5 });
    expect(c.birdGifts).toBe(BIRD_GIFTS.length);
    expect(cleanCollection({ found: {}, birdGifts: -1 }).birdGifts).toBeUndefined();
  });

  it('여덟·열여섯 종이면 꾸미기 하나씩, 다 보면 칭호', () => {
    expect(birdGiftDue(rec(7), 0)).toBeNull();
    expect(birdGiftDue(rec(8), 0)).toBe('bird_feeder');
    expect(birdGiftDue(rec(8), 1)).toBeNull();
    expect(birdGiftDue(rec(16), 1)).toBe('wooden_duck');
    expect(birdGiftDue(rec(24), 2)).toBeNull();
    expect(birdCount(rec(5))).toBe(5);
    expect(allBirds(rec(23))).toBe(false);
    expect(allBirds(rec(24))).toBe(true);
    expect(allTitles()).toContain(BIRD_TITLE);
  });

  it('선물은 팔 수 없고 귀속, 쌍안경은 낚시 가게에서', () => {
    for (const g of BIRD_GIFTS) {
      const item = itemById(g.item)!;
      expect(item.kind).toBe('decor');
      expect(item.sellPrice ?? 0).toBe(0);
      expect(item.bound).toBe(true);
      expect(itemSources(g.item).join()).toContain(`새 도감 ${g.count}종`);
    }
    const b = itemById('binoculars')!;
    expect(sellerOf(b)).toBe('fish');
    expect(buyerOf(b)).toBeNull();
    expect(itemUses(b.id).join()).toContain('쌍안경');
  });
});
