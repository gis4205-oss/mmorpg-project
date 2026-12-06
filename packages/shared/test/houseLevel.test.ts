import { describe, expect, it } from 'vitest';
import {
  cleanHouseStyle,
  depositHouse,
  emptyHouseStyle,
  houseBuilding,
  houseGoalText,
  houseInfo,
  houseLevelOf,
  houseMapFor,
  HOUSE_LEVELS,
  HOUSE_MAX_LEVEL,
  MAP_DATA,
  mapLayer,
  nextHouseLevel,
  settleHouse,
  startHouseBuild,
  tileBlocked,
  withdrawHouse,
  emptyInventory,
  addItem,
  countItem,
  applyHouseStyle,
} from '../src/index.ts';

const withWood = (n: number) => addItem(emptyInventory(), 'wood', n).inventory;

describe('집 넓히기 단계 표', () => {
  it('0단계는 지금 집(18칸), 단계는 차례대로 넓어지고 값이 오름', () => {
    expect(HOUSE_LEVELS[0]).toMatchObject({ level: 0, width: 18, gold: 0 });
    HOUSE_LEVELS.forEach((d, i) => expect(d.level).toBe(i));
    for (let i = 1; i <= HOUSE_MAX_LEVEL; i++) {
      expect(HOUSE_LEVELS[i]!.width).toBeGreaterThan(HOUSE_LEVELS[i - 1]!.width);
      expect(HOUSE_LEVELS[i]!.gold).toBeGreaterThan(HOUSE_LEVELS[i - 1]!.gold);
    }
    // 집 안 맵은 가장 넓은 단계 너비로 만듦 (gen-maps house())
    expect(MAP_DATA.house.width).toBe(HOUSE_LEVELS[HOUSE_MAX_LEVEL]!.width);
  });
  it('첫 단계는 첫날 이틀 안에 닿는 값 (3,000~4,000G)', () => {
    expect(HOUSE_LEVELS[1]!.gold).toBeGreaterThanOrEqual(3000);
    expect(HOUSE_LEVELS[1]!.gold).toBeLessThanOrEqual(4000);
  });
});

describe('단계별 집 안 맵', () => {
  it('0단계: 18칸, 오른쪽 끝은 천장 테두리로 막힘, 창문 둘', () => {
    const m = houseMapFor(0);
    expect(m.width).toBe(18);
    const decor = mapLayer(m, 'decor').data!;
    for (let y = 0; y < 12; y++) expect(decor[y * 18 + 17]).toBe(36);
    const windows = [...Array(18).keys()].filter((x) => decor[18 + x] === 35);
    expect(windows).toEqual([4, 13]);
    const info = houseInfo(0);
    for (let y = 0; y < 12; y++) expect(tileBlocked(info.grid, 17, y)).toBe(true);
    expect(info.widthPx).toBe(18 * 16);
  });
  it('처음 방의 문·방명록·처음 자리는 단계와 상관없이 같은 칸', () => {
    for (let lv = 0; lv <= HOUSE_MAX_LEVEL; lv++) {
      const info = houseInfo(lv);
      expect(info.spawn).toEqual({ tileX: 9, tileY: 9 });
      expect(info.points.guestbook).toEqual({ tileX: 11, tileY: 10 });
      expect(info.portals.map((p) => [p.targetMap, p.x, p.y])).toEqual([['farm', 144, 176]]);
    }
  });
  it('1단계: 처음 방 오른쪽 벽이 열려 바닥이 이어짐, 창문 하나 더', () => {
    const info = houseInfo(1);
    expect(info.widthPx).toBe(26 * 16);
    for (let x = 1; x < 25; x++) expect(tileBlocked(info.grid, x, 6)).toBe(false);
    expect(tileBlocked(info.grid, 25, 6)).toBe(true);
    const decor = mapLayer(houseMapFor(1), 'decor').data!;
    expect([...Array(26).keys()].filter((x) => decor[26 + x] === 35)).toEqual([4, 13, 21]);
  });
  it('같은 단계는 같은 지도 (캐시)', () => {
    expect(houseMapFor(0)).toBe(houseMapFor(0));
    expect(houseInfo(1)).toBe(houseInfo(1));
  });
});

describe('집 저금통', () => {
  const today = 50;
  it('넣기: 다음 단계 골드까지만, 가진 골드까지만', () => {
    const h = emptyHouseStyle();
    const a = depositHouse(h, 1000, 500, today);
    expect(a).toMatchObject({ ok: true, moved: 500 });
    const b = depositHouse(a.ok ? a.style : h, 10_000, 99_999, today);
    expect(b).toMatchObject({ ok: true, moved: 2500 });
    if (!b.ok) throw new Error();
    expect(b.style.fund).toBe(3000);
    expect(depositHouse(b.style, 10_000, 1, today)).toMatchObject({ ok: false });
    expect(depositHouse(h, 300, 1000, today)).toMatchObject({ ok: true, moved: 300 });
    expect(depositHouse(h, 0, 100, today)).toMatchObject({ ok: false });
  });
  it('이상한 양은 거절 (0·음수·소수·NaN)', () => {
    const h = emptyHouseStyle();
    for (const n of [0, -5, 1.5, NaN, Infinity])
      expect(depositHouse(h, 1000, n, today).ok).toBe(false);
    for (const n of [0, -5, 1.5, NaN]) expect(withdrawHouse({ ...h, fund: 100 }, n).ok).toBe(false);
  });
  it('꺼내기: 넣은 만큼까지', () => {
    const h = { ...emptyHouseStyle(), fund: 700 };
    expect(withdrawHouse(h, 200)).toMatchObject({ ok: true, moved: 200, style: { fund: 500 } });
    expect(withdrawHouse(h, 5000)).toMatchObject({ ok: true, moved: 700, style: { fund: 0 } });
    expect(withdrawHouse(emptyHouseStyle(), 1).ok).toBe(false);
  });
  it('공사 중에는 넣지 못함, 끝까지 넓혔으면 넣지 못함', () => {
    const building = { ...emptyHouseStyle(), build: { level: 1, readyDay: today + 1 } };
    expect(depositHouse(building, 1000, 100, today).ok).toBe(false);
    const max = { ...emptyHouseStyle(), level: HOUSE_MAX_LEVEL };
    expect(depositHouse(max, 1000, 100, today).ok).toBe(false);
    expect(nextHouseLevel(max, today)).toBeUndefined();
  });
});

describe('공사', () => {
  const today = 50;
  const full = { ...emptyHouseStyle(), fund: 3000 };
  it('저금통이 덜 찼거나 재료가 없으면 못 시작', () => {
    expect(startHouseBuild({ ...full, fund: 2999 }, withWood(30), today).ok).toBe(false);
    expect(startHouseBuild(full, withWood(29), today).ok).toBe(false);
  });
  it('시작: 재료를 내고 저금통을 비우고 내일 완성', () => {
    const r = startHouseBuild(full, withWood(45), today);
    if (!r.ok) throw new Error(r.error);
    expect(countItem(r.inventory, 'wood')).toBe(15);
    expect(r.style.fund).toBe(0);
    expect(r.style.build).toEqual({ level: 1, readyDay: today + 1 });
    expect(houseBuilding(r.style, today)).toBe(true);
    expect(houseLevelOf(r.style, today)).toBe(0);
    // 같은 날 두 번 시작 못 함
    expect(startHouseBuild({ ...r.style, fund: 3000 }, withWood(30), today).ok).toBe(false);
    // 다음 날 06:00부터는 완성된 단계 (저장 전에도)
    expect(houseBuilding(r.style, today + 1)).toBe(false);
    expect(houseLevelOf(r.style, today + 1)).toBe(1);
  });
  it('완성 저장은 여러 번 불러도 한 단계만 (06:00과 접속이 겹쳐도)', () => {
    const r = startHouseBuild(full, withWood(30), today);
    if (!r.ok) throw new Error(r.error);
    const early = settleHouse(r.style, today);
    expect(early.done).toBeNull();
    expect(early.style).toBe(r.style);
    const a = settleHouse(r.style, today + 1);
    expect(a.done).toBe(1);
    expect(a.style.level).toBe(1);
    expect(a.style.build).toBeUndefined();
    const b = settleHouse(a.style, today + 2);
    expect(b.done).toBeNull();
    expect(b.style.level).toBe(1);
    // 같은 공사 기록으로 다시 맞춰도 단계는 그대로
    const again = settleHouse({ ...a.style, build: { level: 1, readyDay: today + 1 } }, today + 3);
    expect(again.done).toBeNull();
    expect(again.style.level).toBe(1);
  });
  it('벽지·바닥을 사도 단계·저금통·공사는 그대로', () => {
    const h = { ...emptyHouseStyle(), level: 1, fund: 200, build: { level: 1, readyDay: 3 } };
    const r = applyHouseStyle(h, 'wall_mint', 10_000);
    if (!r.ok) throw new Error(r.error);
    expect(r.style).toMatchObject({ level: 1, fund: 200, build: { level: 1, readyDay: 3 } });
  });
});

describe('저장 값 정리 (cleanHouseStyle)', () => {
  it('단계·저금통·공사를 읽고, 이상한 값은 버림', () => {
    expect(
      cleanHouseStyle({ owned: [], wall: 'wall_cream', floor: 'floor_wood', level: 1, fund: 120 }),
    ).toMatchObject({ level: 1, fund: 120 });
    const bad = cleanHouseStyle({ level: -1, fund: 1.5, build: { level: 'x', readyDay: 3 } });
    expect(bad.level).toBeUndefined();
    expect(bad.fund).toBeUndefined();
    expect(bad.build).toBeUndefined();
    expect(cleanHouseStyle({ build: { level: 1, readyDay: 9 } }).build).toEqual({
      level: 1,
      readyDay: 9,
    });
    // 예전 저장(넓히기 전)은 0단계
    expect(
      houseLevelOf(cleanHouseStyle({ owned: [], wall: 'wall_cream', floor: 'floor_wood' }), 1),
    ).toBe(0);
  });
  it('모르는 큰 단계는 가장 넓은 단계로 자름', () => {
    expect(houseLevelOf({ level: 99 }, 1)).toBe(HOUSE_MAX_LEVEL);
    expect(houseMapFor(99).width).toBe(HOUSE_LEVELS[HOUSE_MAX_LEVEL]!.width);
  });
});

describe('판매 창 띠', () => {
  it('남은 골드·저금통·공사 중·끝까지', () => {
    const t = houseGoalText({ ...emptyHouseStyle(), fund: 860 }, 100, 1)!;
    expect(t).toContain('넓은 거실까지 2,140G');
    expect(t).toContain('860 / 3,000G');
    expect(houseGoalText({ ...emptyHouseStyle(), fund: 860 }, 5000, 1)).toContain('채울 수 있어요');
    expect(
      houseGoalText({ ...emptyHouseStyle(), build: { level: 1, readyDay: 5 } }, 0, 4),
    ).toContain('공사 중');
    expect(houseGoalText({ ...emptyHouseStyle(), level: HOUSE_MAX_LEVEL }, 0, 1)).toBeNull();
  });
});
