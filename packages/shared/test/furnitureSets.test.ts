// 세트 가구·가구 도감 (furnitureSets.ts): 세트 구성, 한 방에 다 모으면 온기 덤, 도감 기록·정리
import { describe, expect, it } from 'vitest';
import {
  FURNITURE,
  FURNITURE_CATALOG,
  FURNITURE_BOOK_STYLES,
  FURNITURE_SETS,
  FURNITURE_TITLE,
  RECIPES,
  SKILL_TITLES,
  allSetsRecorded,
  applyHouseStyle,
  bookStylesDue,
  cleanHouseStyle,
  emptyHouseStyle,
  emptySkills,
  furnitureCount,
  houseStyleById,
  playerTitle,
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
  'paper_lantern',
  'floor_cushion',
  'ink_scroll',
  'piano',
  'gramophone',
  'rocking_horse',
  'toy_chest',
  'star_mobile',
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
  it('세트 아홉, 가구는 한 세트에만, 모두 집 안에 놓을 수 있고 온기 쓰임이 있음', () => {
    expect(FURNITURE_SETS).toHaveLength(9);
    const all = FURNITURE_SETS.flatMap((s) => s.pieces);
    expect(new Set(all).size).toBe(all.length);
    for (const k of all) {
      expect(decorAllowed(k, 'house')).toBe(true);
      expect(WARMTH_PART_OF[k]).toBeDefined();
      expect(itemById(k)?.kind).toBe('decor');
    }
  });

  it('새 가구 열일곱: 집 안 가구, 벽걸이 넷, 목공방이 아니면 작업대에서 만들고 판매가는 재료값보다 낮음', () => {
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
    expect(WALL_DECOR).toContain('ink_scroll');
    expect(WALL_DECOR).toContain('star_mobile');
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

  it('가구 도감 보상: 모은 수마다 한정 벽지·바닥·우체통·문패 (산 목록에 없는 것만), 세트를 다 모으면 칭호', () => {
    const book = (n: number) =>
      Object.fromEntries(FURNITURE_CATALOG.slice(0, n).map((id, i) => [id, i]));
    expect(FURNITURE_BOOK_STYLES.map((b) => b.count)).toEqual([12, 18, 24, 30, 36]);
    expect(FURNITURE_CATALOG.length).toBeGreaterThanOrEqual(36);
    expect(bookStylesDue(book(11), [])).toEqual([]);
    expect(bookStylesDue(book(12), [])).toEqual(['wall_acorn']);
    expect(bookStylesDue(book(30), ['wall_acorn', 'mailbox_star'])).toEqual([
      'floor_petal',
      'nameplate_acorn',
    ]);
    expect(bookStylesDue(book(36), [])).toEqual([
      'wall_acorn',
      'mailbox_star',
      'floor_petal',
      'nameplate_acorn',
      'wall_starry',
    ]);
    // 한정 우체통·문패도 살 수 없고 받으면 바꿔 쓸 수 있음
    expect(applyHouseStyle(emptyHouseStyle(), 'nameplate_acorn', 1_000_000).ok).toBe(false);
    expect(
      applyHouseStyle({ ...emptyHouseStyle(), owned: ['nameplate_acorn'] }, 'nameplate_acorn', 0),
    ).toMatchObject({ ok: true, cost: 0, style: { nameplate: 'nameplate_acorn' } });
    // 도감에 실리지 않는 값은 세지 않음
    expect(furnitureCount({ ...book(11), fence: 1, wood: 2 })).toBe(11);
    // 상 받은 벽지는 살 수 없고, 받으면 바꿔 쓸 수 있음. DB 정리에서 지워지지 않음
    for (const b of FURNITURE_BOOK_STYLES) expect(houseStyleById(b.style)?.reward).toBe(b.count);
    const h = emptyHouseStyle();
    const no = applyHouseStyle(h, 'wall_acorn', 1_000_000);
    expect(no.ok).toBe(false);
    if (!no.ok) expect(no.error).toContain('가구 도감을 12종');
    const yes = applyHouseStyle({ ...h, owned: ['wall_acorn'] }, 'wall_acorn', 0);
    expect(yes.ok && yes.cost).toBe(0);
    expect(
      cleanHouseStyle({ owned: ['wall_acorn'], wall: 'wall_acorn', floor: 'floor_wood' }),
    ).toMatchObject({
      owned: ['wall_acorn'],
      wall: 'wall_acorn',
    });
    expect(cleanHouseStyle({ owned: [], wall: 'wall_acorn', floor: 'floor_petal' })).toMatchObject({
      wall: 'wall_cream',
      floor: 'floor_wood',
    });
    // 칭호: 모든 세트의 가구를 기록 (큰 어항은 어항 자리), 숙련도 Lv10 칭호가 먼저
    const all = Object.fromEntries(
      FURNITURE_SETS.flatMap((s) => s.pieces)
        .map((id) => (id === 'fish_tank' ? 'big_tank' : id))
        .map((id) => [id, 1]),
    );
    expect(allSetsRecorded(all)).toBe(true);
    const noPiano = Object.fromEntries(Object.entries(all).filter(([id]) => id !== 'piano'));
    expect(allSetsRecorded(noPiano)).toBe(false);
    expect(playerTitle(emptySkills(), all)).toBe(FURNITURE_TITLE);
    expect(playerTitle(emptySkills(), noPiano)).toBe('');
    expect(playerTitle({ ...emptySkills(), fishing: 999_999 }, all)).toBe(SKILL_TITLES.fishing);
  });
});
