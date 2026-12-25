// 곤충 채집 규칙 (bugs.ts)
import { describe, expect, it } from 'vitest';
import {
  BUGS,
  BUGS_PER_MAP,
  BUG_MAPS,
  BUG_SLOT_HOURS,
  COLLECTION_TABS,
  EXHIBITS,
  MUSEUM_WINGS,
  buyerOf,
  bugById,
  bugSlot,
  bugsAt,
  bugsAvailable,
  giftTaste,
  itemById,
  itemGrade,
  itemSources,
  itemUses,
  actPose,
  toolPose,
  netChance,
  RESIDENTS,
  sellerOf,
  spawnSpots,
  type MapId,
  type Season,
  type Weather,
} from '../src/index.ts';

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const FAIR: Weather[] = ['sunny', 'wind'];

describe('곤충 목록', () => {
  it('물건·도감·전시실·얻는 곳에 모두 실림', () => {
    expect(BUGS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(BUGS.map((b) => b.id)).size).toBe(BUGS.length);
    const wing = MUSEUM_WINGS.find((w) => w.id === 'bug')!;
    expect(wing.items).toEqual(BUGS.map((b) => b.id));
    expect(COLLECTION_TABS.some((t) => t.id === 'bug')).toBe(true);
    for (const b of BUGS) {
      const item = itemById(b.id)!;
      expect(item.kind).toBe('bug');
      expect(item.name).toBe(b.name);
      expect(EXHIBITS).toContain(b.id);
      expect(itemSources(b.id)[0]).toMatch(/^곤충 채집: /);
      expect(buyerOf(item)).toBe('produce');
      // 산 것은 선물하지 않음
      expect(giftTaste(RESIDENTS[0]!, b.id)).toBeNull();
    }
  });

  it('등급이 높을수록 비싸고, 값은 그 등급의 물고기보다 높지 않음', () => {
    const range = (g: string) => BUGS.filter((b) => b.grade === g).map((b) => b.sellPrice);
    expect(Math.max(...range('common'))).toBeLessThan(Math.min(...range('fine')));
    expect(Math.max(...range('fine'))).toBeLessThan(Math.min(...range('rare')));
    expect(Math.max(...range('rare'))).toBeLessThanOrEqual(100);
    expect(itemGrade(itemById('luna_moth'))).toBe('rare');
  });

  it('비 오는 겨울 말고는 어느 맵·계절·시각에도 일반 곤충이 있음', () => {
    for (const map of BUG_MAPS)
      for (const season of SEASONS)
        for (const hour of [6, 12, 19, 20, 0, 5]) {
          for (const weather of FAIR) {
            const has = bugsAvailable(map, { season, hour, weather });
            expect(
              has.some((b) => b.grade === 'common'),
              `${map} ${season} ${hour}`,
            ).toBe(true);
          }
          if (season !== 'winter')
            expect(
              bugsAvailable(map, { season, hour, weather: 'rain' }).map((b) => b.id),
            ).toContain('snail');
          else
            expect(bugsAvailable(map, { season, hour, weather: 'snow' }).length).toBeGreaterThan(0);
        }
  });
});

describe('나타나는 자리', () => {
  it('시간대는 두 시간마다 바뀌고, 낮밤 경계(6시·20시)와 맞고, 늘기만 함', () => {
    let last = -1;
    for (let d = 3; d < 5; d++)
      for (let k = 0; k < 24; k++) {
        const s = bugSlot({ absoluteDay: d, hour: (k + 6) % 24 });
        expect(s === last || s === last + 1 || last < 0).toBe(true);
        expect(k % BUG_SLOT_HOURS === 0 ? s !== last : s === last).toBe(true);
        last = s;
      }
  });

  it('같은 곳·시간대면 늘 같고, 설 수 있는 칸에 떨어져 나타남', () => {
    for (const map of ['town', 'forest', 'deep_forest', 'beach', 'hill', 'marsh'] as MapId[]) {
      const spots = spawnSpots(map);
      const c = { season: 'summer', hour: 12, weather: 'sunny' } as const;
      const a = bugsAt(map, map, 100, c, spots);
      expect(a).toEqual(bugsAt(map, map, 100, c, spots));
      expect(a).not.toEqual(bugsAt(map, map, 101, c, spots));
      expect(a).toHaveLength(BUGS_PER_MAP);
      const keys = new Set(spots.map((s) => `${s.x},${s.y}`));
      for (const b of a) {
        expect(keys.has(`${b.x},${b.y}`)).toBe(true);
        expect(bugById(b.id)!.maps).toContain(map);
      }
    }
    expect(bugsAt('x', 'forest', 1, { season: 'winter', hour: 1, weather: 'rain' }, [])).toEqual(
      [],
    );
  });

  it('드문 것은 드물게 (여름밤 바람숲 2,000번)', () => {
    const n = { common: 0, fine: 0, rare: 0 };
    const c = { season: 'summer', hour: 22, weather: 'sunny' } as const;
    for (let s = 0; s < 500; s++)
      for (const b of bugsAt('forest', 'forest', s, c, spawnSpots('forest')))
        n[bugById(b.id)!.grade]++;
    expect(n.rare / 2000).toBeGreaterThan(0.025);
    expect(n.rare / 2000).toBeLessThan(0.08);
    expect(n.fine / 2000).toBeGreaterThan(0.2);
    expect(n.fine / 2000).toBeLessThan(0.3);
  });
});

describe('잠자리채', () => {
  it('낚시 가게에서 팔고, 휘두르는 모양이 따로 있음', () => {
    const net = itemById('bug_net')!;
    expect(sellerOf(net)).toBe('fish');
    expect(itemUses('bug_net').join()).toContain('곤충');
    expect(actPose('bug_net')).toBe('net');
    expect(actPose('axe')).toBe('axe');
    expect(toolPose('bug_net')).toBe('hand');
  });

  it('숙련될수록 잘 잡힘', () => {
    expect(netChance('rare', 0)).toBeLessThan(netChance('fine', 0));
    expect(netChance('fine', 0)).toBeLessThan(netChance('common', 0));
    expect(netChance('rare', 1e9)).toBeGreaterThan(netChance('rare', 0));
    expect(netChance('common', 1e9)).toBeLessThanOrEqual(0.98);
  });
});
