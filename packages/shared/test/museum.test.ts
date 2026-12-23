// 마을 전시실 규칙 (museum.ts)
import { describe, expect, it } from 'vitest';
import {
  EXHIBITS,
  MAP_DATA,
  FISH,
  MUSEUM_FRIEND_AT,
  MUSEUM_FRIEND_TITLE,
  MUSEUM_STYLE,
  MUSEUM_STYLE_AT,
  MUSEUM_TITLE,
  MUSEUM_WINGS,
  cleanCollection,
  cleanMuseum,
  collisionGrid,
  emptySkills,
  exhibitProblem,
  houseStyleById,
  isCollectible,
  itemById,
  itemUses,
  mapInfo,
  museumCount,
  museumShown,
  playerTitle,
  type MuseumRecord,
} from '../src/index.ts';

const first = (n: number): MuseumRecord =>
  Object.fromEntries(EXHIBITS.slice(0, n).map((id, i) => [id, i + 1]));
const u = undefined;
const title = (m: MuseumRecord | undefined) =>
  playerTitle(emptySkills(), u, u, u, u, u, u, u, u, u, u, u, u, m);

describe('마을 전시실', () => {
  it('전시품은 겹치지 않고 모두 도감에 있는 물건, 귀속 아님', () => {
    expect(new Set(EXHIBITS).size).toBe(EXHIBITS.length);
    for (const id of EXHIBITS) {
      expect(isCollectible(id), id).toBe(true);
      expect(itemById(id)!.bound, id).toBeFalsy();
    }
  });

  it('물고기 칸은 게임의 물고기 전부', () => {
    const wing = MUSEUM_WINGS.find((w) => w.id === 'fish')!;
    expect([...wing.items].sort()).toEqual(FISH.map((f) => f.id).sort());
  });

  it('종류마다 하나, 전시품이 아니면 거절', () => {
    expect(exhibitProblem(u, 'old_coin')).toBeNull();
    expect(exhibitProblem({ old_coin: 1 }, 'old_coin')).toContain('이미');
    expect(exhibitProblem({ old_coin: 1 }, 'pearl')).toBeNull();
    expect(exhibitProblem(u, 'wood')).toContain('맡는 물건이 아니');
  });

  it('DB 값 정리: 모르는 것·이상한 시각은 버리고 도감에 실려 남음', () => {
    expect(cleanMuseum({ old_coin: 5, wood: 5, pearl: 'x', geode: -1, carp: NaN })).toEqual({
      old_coin: 5,
    });
    for (const bad of [null, 'x', [], {}, { wood: 1 }]) expect(cleanMuseum(bad)).toBeUndefined();
    expect(cleanCollection({ found: {}, museum: { carp: 7 } }).museum).toEqual({ carp: 7 });
    expect(cleanCollection({ found: {} }).museum).toBeUndefined();
  });

  it('마을 전시는 가장 먼저 맡긴 사람 (읽은 순서와 상관없이)', () => {
    const rows: { characterId: string; name: string; museum: MuseumRecord }[] = [
      { characterId: 'b', name: '둘째', museum: { carp: 20, pearl: 5 } },
      { characterId: 'a', name: '첫째', museum: { carp: 10, pearl: 5, wood: 1 } },
    ];
    const want = { carp: { name: '첫째', at: 10 }, pearl: { name: '첫째', at: 5 } };
    expect(museumShown(rows)).toEqual(want);
    expect(museumShown([...rows].reverse())).toEqual(want);
    expect(museumShown([])).toEqual({});
  });

  it('보상: 칭호 둘과 한정 벽지, 벽지 글의 수가 규칙과 같음', () => {
    expect(title(first(MUSEUM_FRIEND_AT - 1))).toBe('');
    expect(title(first(MUSEUM_FRIEND_AT))).toBe(MUSEUM_FRIEND_TITLE);
    expect(title(first(EXHIBITS.length))).toBe(MUSEUM_TITLE);
    expect(museumCount({ ...first(3), wood: 1 })).toBe(3);
    const style = houseStyleById(MUSEUM_STYLE)!;
    expect(style.rewardText).toContain(`${MUSEUM_STYLE_AT}종`);
  });

  it('마을회관 앞 길이 전시실 자리 (진열장은 막힘), 물건 설명에도 나옴', () => {
    const town = mapInfo('town');
    expect(town.points.museum).toMatchObject({ tileX: 42, tileY: 12 });
    const grid = collisionGrid(MAP_DATA.town);
    const blocked = (x: number, y: number) => grid.blocked[y * grid.width + x] !== 0;
    for (const y of [11, 12, 13, 14]) expect(blocked(42, y), `길 ${y}`).toBe(false);
    for (const x of [38, 39, 40, 41, 43, 44, 45, 46, 47]) expect(blocked(x, 13), `${x}`).toBe(true);
    expect(itemUses('old_coin').some((l) => l.includes('전시실'))).toBe(true);
    expect(itemUses('wood').some((l) => l.includes('전시실'))).toBe(false);
  });
});
