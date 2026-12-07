// 세트 가구·가구 도감 (furnitureSets.ts): 세트 구성, 한 방에 다 모으면 온기 덤, 도감 기록·정리
import { describe, expect, it } from 'vitest';
import {
  FURNITURE,
  FURNITURE_CATALOG,
  FURNITURE_SETS,
  RECIPES,
  WARMTH_PART_OF,
  WARMTH_ROOM_MAX,
  WARMTH_SET_BONUS,
  WALL_DECOR,
  cleanCollection,
  completeSets,
  decorAllowed,
  discoverFurniture,
  houseWarmth,
  itemById,
  setOfKind,
  setProgress,
  warmthDetail,
  warmthRoomOf,
  type DecorKind,
} from '../src/index.ts';

const NEW: DecorKind[] = [
  'stump_stool',
  'mushroom_lamp',
  'wave_painting',
  'bread_oven',
  'cupboard',
  'star_chart',
  'study_desk',
  'flower_stand',
  'knit_armchair',
];

describe('세트 가구', () => {
  it('세트 여섯, 가구는 한 세트에만, 모두 집 안에 놓을 수 있고 온기 쓰임이 있음', () => {
    expect(FURNITURE_SETS).toHaveLength(6);
    const all = FURNITURE_SETS.flatMap((s) => s.pieces);
    expect(new Set(all).size).toBe(all.length);
    for (const k of all) {
      expect(decorAllowed(k, 'house')).toBe(true);
      expect(WARMTH_PART_OF[k]).toBeDefined();
      expect(itemById(k)?.kind).toBe('decor');
    }
  });

  it('새 가구 아홉: 집 안 가구, 벽걸이 둘, 잡화점이 아니면 작업대에서 만들고 판매가는 재료값보다 낮음', () => {
    for (const k of NEW) {
      expect(FURNITURE).toContain(k);
      const item = itemById(k)!;
      if (item.buyPrice) {
        expect(item.sellPrice).toBe(Math.floor(item.buyPrice / 2));
        continue;
      }
      const r = RECIPES.find((x) => x.output.itemId === k);
      expect(r, k).toBeDefined();
      const cost = r!.options[0]!.reduce(
        (s, m) =>
          s + ('itemId' in m && m.itemId ? (itemById(m.itemId)?.sellPrice ?? 0) * m.quantity : 0),
        0,
      );
      expect(item.sellPrice, k).toBeLessThan(cost);
    }
    expect(WALL_DECOR).toContain('wave_painting');
    expect(WALL_DECOR).toContain('star_chart');
  });

  it('세트를 다 모았는지 (큰 어항은 어항 자리를 채움)', () => {
    const moss = FURNITURE_SETS.find((s) => s.id === 'moss_cabin')!;
    expect(completeSets(moss.pieces)).toEqual([moss]);
    expect(completeSets(moss.pieces.slice(1))).toEqual([]);
    expect(completeSets(['big_tank', 'shell_lamp', 'hammock', 'wave_painting'])[0]?.id).toBe(
      'water_attic',
    );
    expect(setOfKind('big_tank')?.id).toBe('water_attic');
    expect(setOfKind('bed')).toBeUndefined();
  });

  it('한 방에 다 있어야 온기 덤 (방이 나뉘면 없음), 방 최고 점수 안에서', () => {
    const moss = FURNITURE_SETS.find((s) => s.id === 'moss_cabin')!;
    const inRoom = (x0: number) =>
      moss.pieces.map((kind, i) => ({ kind, x: x0 + i, y: 4, map: 'house' }));
    const none = houseWarmth(inRoom(2).slice(1), 2);
    const all = houseWarmth(inRoom(2), 2);
    expect(all.rooms[0]!.sets.map((s) => s.id)).toEqual(['moss_cabin']);
    // 버섯 등(불빛 — 난로로 이미 있는 쓰임) 한 개의 점수 + 세트 덤
    expect(all.rooms[0]!.points - none.rooms[0]!.points).toBe(7 + WARMTH_SET_BONUS);
    expect(warmthDetail(all)).toContain('세트: 이끼숲 오두막');
    // 둘은 거실, 둘은 작은 방 (칸막이 25열 너머)
    const split = moss.pieces.map((kind, i) => ({ kind, x: i < 2 ? 3 + i : 28 + i, y: 4 }));
    expect(houseWarmth(split, 2).rooms.every((r) => r.sets.length === 0)).toBe(true);
    expect(warmthRoomOf(2, { x: 30, y: 4 })).toBe(1);
    expect(warmthRoomOf(3, { x: 12, y: 16 })).toBe(2);
    expect(warmthRoomOf(0, { x: 30, y: 16 })).toBe(0);
    // 세트를 여럿 모아도 방 최고 점수를 넘지 않음
    const many = FURNITURE_SETS.flatMap((s) => s.pieces.map((kind, i) => ({ kind, x: i, y: 4 })));
    expect(houseWarmth(many, 0).rooms[0]!.points).toBe(WARMTH_ROOM_MAX);
  });

  it('가구 도감: 가구만 한 번씩 기록, 세트 진행, DB 값 정리', () => {
    expect(FURNITURE_CATALOG).toContain('telescope');
    expect(FURNITURE_CATALOG).toContain('flower_pot');
    expect(FURNITURE_CATALOG).toContain('bed');
    expect(FURNITURE_CATALOG).not.toContain('fence');
    expect(new Set(FURNITURE_CATALOG).size).toBe(FURNITURE_CATALOG.length);
    const book: Record<string, number> = {};
    expect(discoverFurniture(book, ['bed', 'wood', 'bed', 'big_tank'], 5)).toEqual([
      'bed',
      'big_tank',
    ]);
    expect(discoverFurniture(book, ['bed'], 9)).toEqual([]);
    expect(book.bed).toBe(5);
    const water = FURNITURE_SETS.find((s) => s.id === 'water_attic')!;
    expect(setProgress(water, book)).toBe(1);
    const c = cleanCollection({
      found: {},
      rewarded: 0,
      furniture: { bed: 3, fence: 4, cupboard: 'x', study_desk: 7 },
    });
    expect(c.furniture).toEqual({ bed: 3, study_desk: 7 });
    expect(cleanCollection({ found: {} }).furniture).toBeUndefined();
  });
});
