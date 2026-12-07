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
  carpenterLine,
  houseRaisedDay,
  raisedBeamText,
  smallRoomDoorBlocked,
  HOUSE_RAISE_LEVEL,
  ATTIC_LEVEL,
  ATTIC_LANDING,
  STAIRS_LANDING,
  atticReserved,
  atticStairsBlocked,
  atticGuarded,
  atticDecorPathOk,
  decorGrid,
  houseAreaAt,
  houseStairWarp,
  CELLAR_LEVEL,
  CELLAR_LANDING,
  TRAPDOOR_LANDING,
  houseGuardLevel,
  houseReserved,
  cellarTrapdoorBlocked,
} from '../src/index.ts';

const withWood = (n: number) => addItem(emptyInventory(), 'wood', n).inventory;

describe('집 넓히기 단계 표', () => {
  it('0단계는 지금 집(18칸), 단계는 차례대로 넓어지고 값이 오름', () => {
    expect(HOUSE_LEVELS[0]).toMatchObject({ level: 0, width: 18, gold: 0 });
    HOUSE_LEVELS.forEach((d, i) => expect(d.level).toBe(i));
    for (let i = 1; i <= HOUSE_MAX_LEVEL; i++) {
      const a = HOUSE_LEVELS[i - 1]!;
      const b = HOUSE_LEVELS[i]!;
      // 넓어지거나(가로) 아래 구역이 열리거나(세로) — 줄지는 않음
      expect(b.width * b.height).toBeGreaterThan(a.width * a.height);
      expect(b.width).toBeGreaterThanOrEqual(a.width);
      expect(b.gold).toBeGreaterThan(a.gold);
    }
    // 집 안 맵은 가장 넓은 단계로 만듦 (gen-maps house())
    expect(MAP_DATA.house.width).toBe(HOUSE_LEVELS[HOUSE_MAX_LEVEL]!.width);
    expect(MAP_DATA.house.height).toBe(HOUSE_LEVELS[HOUSE_MAX_LEVEL]!.height);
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
  it('2단계 작은 방: 25열 칸막이에 6~7줄 문틀, 오른쪽 끝 33열은 테두리, 창문 하나 더', () => {
    const info = houseInfo(2);
    expect(info.widthPx).toBe(34 * 16);
    for (let y = 1; y < 11; y++) expect(tileBlocked(info.grid, 25, y)).toBe(![6, 7].includes(y));
    for (let x = 26; x < 33; x++) expect(tileBlocked(info.grid, x, 6)).toBe(false);
    for (let y = 0; y < 12; y++) expect(tileBlocked(info.grid, 33, y)).toBe(true);
    const decor = mapLayer(houseMapFor(2), 'decor').data!;
    expect([...Array(34).keys()].filter((x) => decor[34 + x] === 35)).toEqual([4, 13, 21, 29]);
  });
  it('1단계 지도는 작은 방이 생겨도 그대로 (25열 전체가 막힘)', () => {
    const info = houseInfo(1);
    for (let y = 0; y < 12; y++) expect(tileBlocked(info.grid, 25, y)).toBe(true);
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

describe('상량 (작은 방)', () => {
  it('작은 방이 완성된 날로 상량, 다시 불러도 같은 날', () => {
    const h = { ...emptyHouseStyle(), level: 1, build: { level: 2, readyDay: 40 } };
    expect(houseRaisedDay(h, 39)).toBe(-1);
    expect(houseRaisedDay(h, 41)).toBe(40);
    const a = settleHouse(h, 41);
    expect(a.done).toBe(2);
    expect(a.style.raised).toBe(40);
    expect(houseRaisedDay(a.style, 50)).toBe(40);
    expect(settleHouse(a.style, 60).style.raised).toBe(40);
    // 1단계 완성에는 상량 없음
    expect(
      settleHouse({ ...emptyHouseStyle(), build: { level: 1, readyDay: 3 } }, 3).style.raised,
    ).toBeUndefined();
    expect(HOUSE_RAISE_LEVEL).toBe(2);
  });
  it('대들보 글씨: 주인 이름·게임 날짜', () => {
    expect(raisedBeamText('새내기', 0)).toBe('새내기의 집 · 1년차 봄 1일 상량');
    expect(raisedBeamText('새내기', 112 + 28 + 4)).toBe('새내기의 집 · 2년차 여름 5일 상량');
  });
  it('저장 값 정리: 상량한 날은 0 이상 정수만', () => {
    expect(cleanHouseStyle({ raised: 12 }).raised).toBe(12);
    expect(cleanHouseStyle({ raised: -1 }).raised).toBeUndefined();
    expect(cleanHouseStyle({ raised: 'x' }).raised).toBeUndefined();
  });
});

describe('목수 너울 이야기', () => {
  it('공사 중·저금통이 다 참은 늘, 모으는 중은 짝수 날만, 끝까지 넓혔으면 없음', () => {
    expect(carpenterLine(undefined, 2)).toBeUndefined();
    expect(carpenterLine({ ...emptyHouseStyle(), build: { level: 2, readyDay: 5 } }, 4)).toContain(
      '상량',
    );
    expect(carpenterLine({ ...emptyHouseStyle(), build: { level: 1, readyDay: 5 } }, 4)).toContain(
      '넓은 거실',
    );
    expect(carpenterLine({ ...emptyHouseStyle(), fund: 3000 }, 3)).toContain(
      '저금통이 다 찼다고요',
    );
    expect(carpenterLine({ ...emptyHouseStyle(), level: 1, fund: 100 }, 2)).toContain('나무·돌');
    expect(carpenterLine({ ...emptyHouseStyle(), level: 1, fund: 100 }, 3)).toBeUndefined();
    expect(carpenterLine(emptyHouseStyle(), 2)).toBeUndefined();
    expect(carpenterLine({ ...emptyHouseStyle(), level: HOUSE_MAX_LEVEL }, 2)).toBeUndefined();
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

  it('작은 방 공사 전: 문 앞(24열 6~7행)이 옛 가구로 다 막혔으면 공사를 시작하지 않음', () => {
    const chair = (y: number) => ({ x: 24, y, kind: 'chair', map: 'house' });
    expect(smallRoomDoorBlocked([chair(6)])).toBe(false);
    expect(smallRoomDoorBlocked([chair(6), chair(7)])).toBe(true);
    // 러그는 밟고 지나감, 섬(농장)의 꾸미기는 상관없음
    expect(smallRoomDoorBlocked([chair(6), { x: 22, y: 7, kind: 'rug', map: 'house' }])).toBe(
      false,
    );
    expect(smallRoomDoorBlocked([{ ...chair(6), map: 'farm' }, chair(7)])).toBe(false);
    // 여러 칸 가구가 걸쳐도 막힘 (침대 2×2를 23열에)
    expect(smallRoomDoorBlocked([{ x: 23, y: 6, kind: 'bed', map: 'house' }])).toBe(true);
    let inv = emptyInventory();
    inv = addItem(inv, 'wood', 120).inventory;
    inv = addItem(inv, 'stone', 80).inventory;
    const h = { ...emptyHouseStyle(), level: 1, fund: 15_000 };
    const r = startHouseBuild(h, inv, 10, [chair(6), chair(7)]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('작은 방 문');
    expect(startHouseBuild(h, inv, 10, [chair(6)]).ok).toBe(true);
  });
});

describe('다락 (3단계)', () => {
  it('3단계: 40,000G · 나무 200 · 철 주괴 4, 지도는 아래 다락 구역까지 (2단계까지는 12줄)', () => {
    expect(HOUSE_LEVELS[ATTIC_LEVEL]).toMatchObject({ name: '다락', gold: 40_000, height: 23 });
    expect(HOUSE_LEVELS[ATTIC_LEVEL]!.items).toEqual([
      { itemId: 'wood', quantity: 200 },
      { itemId: 'iron_bar', quantity: 4 },
    ]);
    for (let lv = 0; lv < ATTIC_LEVEL; lv++) expect(houseMapFor(lv).height).toBe(12);
    const info = houseInfo(ATTIC_LEVEL);
    expect(info.heightPx).toBe(23 * 16);
    // 다락 바닥 9~24열 15~21줄은 걸을 수 있고, 둘레는 막힘
    for (let x = 9; x < 25; x++)
      for (let y = 15; y < 22; y++) expect(tileBlocked(info.grid, x, y)).toBe(false);
    for (let y = 12; y < 23; y++) {
      expect(tileBlocked(info.grid, 8, y)).toBe(true);
      expect(tileBlocked(info.grid, 25, y)).toBe(true);
    }
    for (let x = 0; x < 34; x++) expect(tileBlocked(info.grid, x, 22)).toBe(true);
    // 거실·작은 방은 2단계와 같은 칸 (12줄 테두리가 두 구역을 가름)
    const two = houseInfo(2);
    for (let y = 0; y < 12; y++)
      for (let x = 0; x < 34; x++)
        expect(tileBlocked(info.grid, x, y)).toBe(tileBlocked(two.grid, x, y));
    for (let x = 0; x < 34; x++) expect(tileBlocked(info.grid, x, 12)).toBe(true);
  });

  it('계단 꼭대기를 밟으면 다락으로, 다락 바닥 문을 밟으면 계단 아래로 (닿는 자리는 걸을 수 있고 다시 옮기지 않음)', () => {
    const info = houseInfo(ATTIC_LEVEL);
    const up = houseStairWarp(ATTIC_LEVEL, { x: 31 * 16 + 4, y: 3 * 16 + 3 });
    expect(up).toMatchObject({ to: 'attic', x: ATTIC_LANDING.x, y: ATTIC_LANDING.y });
    expect(houseStairWarp(ATTIC_LEVEL, { x: 32 * 16 + 12, y: 3 * 16 + 14 })?.to).toBe('attic');
    const down = houseStairWarp(ATTIC_LEVEL, { x: 16 * 16 + 2, y: 21 * 16 + 9 });
    expect(down).toMatchObject({ to: 'down', x: STAIRS_LANDING.x, y: STAIRS_LANDING.y });
    for (const p of [ATTIC_LANDING, STAIRS_LANDING]) {
      expect(houseStairWarp(ATTIC_LEVEL, p)).toBeNull();
      expect(tileBlocked(info.grid, Math.floor((p.x - 5) / 16), Math.floor(p.y / 16))).toBe(false);
      expect(tileBlocked(info.grid, Math.floor((p.x + 5) / 16), Math.floor(p.y / 16))).toBe(false);
    }
    // 계단 중간·옆은 그대로, 다락 전에는 계단이 없음
    expect(houseStairWarp(ATTIC_LEVEL, { x: 31 * 16 + 8, y: 4 * 16 + 8 })).toBeNull();
    expect(houseStairWarp(ATTIC_LEVEL, { x: 30 * 16 + 8, y: 3 * 16 + 8 })).toBeNull();
    expect(houseStairWarp(2, { x: 31 * 16 + 8, y: 3 * 16 + 8 })).toBeNull();
  });

  it('카메라 구역: 다락에 서 있으면 다락 구역만, 그 밖은 거실·작은 방 12줄', () => {
    expect(houseAreaAt(ATTIC_LEVEL, ATTIC_LANDING)).toMatchObject({
      attic: true,
      x: 8 * 16,
      y: 12 * 16,
      w: 18 * 16,
      h: 11 * 16,
    });
    expect(houseAreaAt(ATTIC_LEVEL, STAIRS_LANDING)).toMatchObject({
      attic: false,
      w: 34 * 16,
      h: 12 * 16,
    });
    expect(houseAreaAt(0, { y: 100 })).toMatchObject({ attic: false, w: 18 * 16 });
  });

  it('다락을 지킬 때(다락이 생겼거나 다락 공사 중)는 계단·닿는 자리·바닥 문 둘레에 가구를 못 놓음', () => {
    expect(atticGuarded({ level: 3 })).toBe(true);
    expect(atticGuarded({ level: 2, build: { level: 3, readyDay: 9 } })).toBe(true);
    expect(atticGuarded({ level: 2 })).toBe(false);
    expect(atticGuarded({ level: 1, build: { level: 2, readyDay: 9 } })).toBe(false);
    expect(atticGuarded(null)).toBe(false);
    for (let y = 1; y <= 6; y++) {
      expect(atticReserved(true, 31, y)).toBe(true);
      expect(atticReserved(true, 32, y)).toBe(true);
      expect(atticReserved(false, 31, y)).toBe(false);
    }
    expect(atticReserved(true, 30, 4)).toBe(false);
    expect(atticReserved(true, 31, 7)).toBe(false);
    for (let x = 15; x <= 18; x++)
      for (let y = 19; y <= 21; y++) expect(atticReserved(true, x, y)).toBe(true);
    expect(atticReserved(true, 14, 20)).toBe(false);
  });

  it('닿는 자리가 가구로 막혀 있으면 옮기지 않음', () => {
    const top = { x: 31 * 16 + 8, y: 3 * 16 + 8 };
    const free = decorGrid(houseInfo(ATTIC_LEVEL).grid, []);
    expect(houseStairWarp(ATTIC_LEVEL, top, free)?.to).toBe('attic');
    const blocked = decorGrid(houseInfo(ATTIC_LEVEL).grid, [
      { x: 16, y: 19, kind: 'chair', map: 'house' },
    ]);
    expect(houseStairWarp(ATTIC_LEVEL, top, blocked)).toBeNull();
  });

  it('길: 문 앞 → 계단 아래가 이어지고, 다락은 어디서든 바닥 문까지 (가구로 끊으면 안 됨)', () => {
    const chair = (x: number, y: number) => ({
      x,
      y,
      kind: 'chair' as const,
      map: 'house' as const,
    });
    expect(atticDecorPathOk([])).toBe(true);
    // 계단(옆에서도 올라설 수 있음)과 계단 아래를 둘러싼 칸을 의자로 막음 → 문 앞에서 못 감
    const ring = [3, 4, 5, 6, 7].map((y) => chair(30, y)).concat([chair(31, 7), chair(32, 7)]);
    expect(atticDecorPathOk(ring)).toBe(false);
    expect(atticDecorPathOk(ring.slice(1))).toBe(true);
    // 다락 구석을 막아 빈 칸이 갇힘
    expect(atticDecorPathOk([chair(10, 15), chair(9, 16)])).toBe(false);
    expect(atticDecorPathOk([chair(10, 15)])).toBe(true);
    // 공사 접수도: 계단 아래로 가는 길이 막혀 있으면 안 됨
    let inv = emptyInventory();
    inv = addItem(inv, 'wood', 200).inventory;
    inv = addItem(inv, 'iron_bar', 4).inventory;
    const h = { ...emptyHouseStyle(), level: 2, raised: 3, fund: 40_000 };
    expect(startHouseBuild(h, inv, 10, ring).ok).toBe(false);
  });

  it('계단 자리에 가구가 있으면 다락 공사를 시작하지 않음 (벽걸이·러그도 — 계단 그림과 겹침)', () => {
    const at = (x: number, y: number, kind = 'chair') => ({ x, y, kind, map: 'house' });
    expect(atticStairsBlocked([at(30, 4)])).toBe(false);
    expect(atticStairsBlocked([at(32, 6)])).toBe(true);
    expect(atticStairsBlocked([at(31, 2, 'painting')])).toBe(true);
    expect(atticStairsBlocked([at(30, 5, 'rug')])).toBe(true); // 러그가 31열에 걸침
    expect(atticStairsBlocked([{ ...at(32, 6), map: 'farm' }])).toBe(false);
    let inv = emptyInventory();
    inv = addItem(inv, 'wood', 200).inventory;
    inv = addItem(inv, 'iron_bar', 4).inventory;
    const h = { ...emptyHouseStyle(), level: 2, raised: 3, fund: 40_000 };
    const r = startHouseBuild(h, inv, 10, [at(32, 6)]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('다락 계단');
    const ok = startHouseBuild(h, inv, 10, [at(30, 4)]);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.style.build).toEqual({ level: ATTIC_LEVEL, readyDay: 11 });
      expect(countItem(ok.inventory, 'iron_bar')).toBe(0);
      // 상량한 날은 작은 방 때 그대로
      expect(settleHouse(ok.style, 11).style).toMatchObject({ level: ATTIC_LEVEL, raised: 3 });
    }
  });

  it('목수 너울: 다락 공사 중엔 계단 이야기, 모으는 중엔 철 주괴도', () => {
    const building = {
      ...emptyHouseStyle(),
      level: 2,
      build: { level: ATTIC_LEVEL, readyDay: 11 },
    };
    expect(carpenterLine(building, 10)).toContain('다락 계단');
    const saving = { ...emptyHouseStyle(), level: 2, fund: 100 };
    expect(carpenterLine(saving, 10)).toContain('나무·철 주괴');
  });
});

describe('지하 (4단계)', () => {
  const at = (x: number, y: number, kind = 'chair') => ({ x, y, kind, map: 'house' });
  const cellarInv = () => {
    let inv = emptyInventory();
    inv = addItem(inv, 'stone', 300).inventory;
    inv = addItem(inv, 'iron_bar', 8).inventory;
    inv = addItem(inv, 'crystal', 5).inventory;
    return inv;
  };
  const three = { ...emptyHouseStyle(), level: 3, raised: 3, fund: 70_000 };

  it('4단계: 70,000G · 돌 300 · 철 주괴 8 · 수정 5, 지도는 지하 구역까지 (3단계는 23줄)', () => {
    expect(HOUSE_LEVELS[CELLAR_LEVEL]).toMatchObject({ name: '지하', gold: 70_000, height: 34 });
    expect(HOUSE_LEVELS[CELLAR_LEVEL]!.items).toEqual([
      { itemId: 'stone', quantity: 300 },
      { itemId: 'iron_bar', quantity: 8 },
      { itemId: 'crystal', quantity: 5 },
    ]);
    expect(houseMapFor(ATTIC_LEVEL).height).toBe(23);
    const info = houseInfo(CELLAR_LEVEL);
    expect(info.heightPx).toBe(34 * 16);
    // 지하 바닥 9~24열 26~32줄은 걸을 수 있고, 돌벽(24~25줄)·둘레는 막힘
    for (let x = 9; x < 25; x++) {
      for (let y = 26; y < 33; y++) expect(tileBlocked(info.grid, x, y)).toBe(false);
      for (const y of [23, 24, 25, 33]) expect(tileBlocked(info.grid, x, y)).toBe(true);
    }
    for (let y = 23; y < 34; y++) {
      expect(tileBlocked(info.grid, 8, y)).toBe(true);
      expect(tileBlocked(info.grid, 25, y)).toBe(true);
    }
    // 거실·작은 방·다락은 3단계와 같은 칸
    const attic = houseInfo(ATTIC_LEVEL);
    for (let y = 0; y < 23; y++)
      for (let x = 0; x < 34; x++)
        expect(tileBlocked(info.grid, x, y)).toBe(tileBlocked(attic.grid, x, y));
  });

  it('거실 바닥 문을 밟으면 지하로, 지하 사다리를 밟으면 바닥 문 위로 (3단계엔 없음, 닿는 자리는 다시 옮기지 않음)', () => {
    const info = houseInfo(CELLAR_LEVEL);
    expect(houseStairWarp(CELLAR_LEVEL, { x: 23 * 16 + 3, y: 10 * 16 + 4 })).toMatchObject({
      to: 'cellar',
      x: CELLAR_LANDING.x,
      y: CELLAR_LANDING.y,
    });
    expect(houseStairWarp(CELLAR_LEVEL, { x: 24 * 16 + 12, y: 10 * 16 + 12 })?.to).toBe('cellar');
    expect(houseStairWarp(CELLAR_LEVEL, { x: 17 * 16 + 8, y: 26 * 16 + 8 })).toMatchObject({
      to: 'up',
      x: TRAPDOOR_LANDING.x,
      y: TRAPDOOR_LANDING.y,
    });
    for (const p of [CELLAR_LANDING, TRAPDOOR_LANDING]) {
      expect(houseStairWarp(CELLAR_LEVEL, p)).toBeNull();
      expect(tileBlocked(info.grid, Math.floor((p.x - 5) / 16), Math.floor(p.y / 16))).toBe(false);
      expect(tileBlocked(info.grid, Math.floor((p.x + 5) / 16), Math.floor(p.y / 16))).toBe(false);
    }
    expect(houseStairWarp(ATTIC_LEVEL, { x: 23 * 16 + 8, y: 10 * 16 + 8 })).toBeNull();
    expect(houseStairWarp(CELLAR_LEVEL, { x: 22 * 16 + 8, y: 10 * 16 + 8 })).toBeNull();
    // 다락 계단은 4단계에도 그대로
    expect(houseStairWarp(CELLAR_LEVEL, { x: 31 * 16 + 8, y: 3 * 16 + 8 })?.to).toBe('attic');
    // 닿는 자리가 가구로 막히면 안 옮김
    const blocked = decorGrid(info.grid, [
      { x: 16, y: 28, kind: 'chair', map: 'house' },
      { x: 17, y: 28, kind: 'chair', map: 'house' },
    ]);
    expect(houseStairWarp(CELLAR_LEVEL, { x: 23 * 16 + 8, y: 10 * 16 + 8 }, blocked)).toBeNull();
  });

  it('카메라 구역: 지하에 서 있으면 지하 구역만 (층 floor)', () => {
    expect(houseAreaAt(CELLAR_LEVEL, CELLAR_LANDING)).toMatchObject({
      floor: 'cellar',
      attic: false,
      x: 8 * 16,
      y: 23 * 16,
      w: 18 * 16,
      h: 11 * 16,
    });
    expect(houseAreaAt(CELLAR_LEVEL, ATTIC_LANDING)).toMatchObject({ floor: 'attic' });
    expect(houseAreaAt(CELLAR_LEVEL, TRAPDOOR_LANDING)).toMatchObject({ floor: 'main' });
    // 3단계 집에선 23줄 아래가 없음 → 다락
    expect(houseAreaAt(ATTIC_LEVEL, { y: 25 * 16 })).toMatchObject({ floor: 'attic' });
  });

  it('지하를 지킬 때(지하가 생겼거나 공사 중)는 바닥 문·사다리 둘레에 가구를 못 놓음', () => {
    expect(houseGuardLevel({ level: 3, build: { level: 4, readyDay: 9 } })).toBe(4);
    expect(houseGuardLevel({ level: 3 })).toBe(3);
    expect(houseGuardLevel(null)).toBe(0);
    for (let x = 22; x <= 24; x++)
      for (let y = 8; y <= 10; y++) {
        expect(houseReserved(4, x, y)).toBe(true);
        expect(houseReserved(3, x, y)).toBe(false);
      }
    for (let x = 15; x <= 18; x++)
      for (let y = 24; y <= 28; y++) expect(houseReserved(4, x, y)).toBe(true);
    expect(houseReserved(4, 21, 9)).toBe(false);
    expect(houseReserved(4, 19, 27)).toBe(false);
    // 다락 자리도 그대로 지킴
    expect(houseReserved(4, 31, 3)).toBe(true);
  });

  it('길: 문 앞 → 바닥 문 위가 이어지고, 지하는 어디서든 사다리 아래까지', () => {
    const chairs = (xs: [number, number][]) =>
      xs.map(([x, y]) => ({ ...at(x, y), kind: 'chair' as const, map: 'house' as const }));
    expect(atticDecorPathOk([], CELLAR_LEVEL)).toBe(true);
    // 지하 구석을 막아 빈 칸이 갇힘
    expect(
      atticDecorPathOk(
        chairs([
          [10, 26],
          [9, 27],
        ]),
        CELLAR_LEVEL,
      ),
    ).toBe(false);
    expect(atticDecorPathOk(chairs([[10, 26]]), CELLAR_LEVEL)).toBe(true);
    // 3단계 지도에선 지하가 없으니 상관없음
    expect(
      atticDecorPathOk(
        chairs([
          [10, 26],
          [9, 27],
        ]),
      ),
    ).toBe(true);
    // 바닥 문 위(23~24열 9줄)로 가는 길을 둘러 막음
    const wall = chairs([
      [21, 7],
      [22, 7],
      [23, 7],
      [24, 7],
      [21, 8],
      [21, 9],
      [21, 10],
    ]);
    expect(atticDecorPathOk(wall, CELLAR_LEVEL)).toBe(false);
  });

  it('바닥 문 자리에 가구가 있거나 길이 막히면 지하 공사를 시작하지 않음', () => {
    expect(cellarTrapdoorBlocked([at(22, 8)])).toBe(true);
    expect(cellarTrapdoorBlocked([at(21, 8)])).toBe(false);
    expect(cellarTrapdoorBlocked([at(21, 9, 'rug')])).toBe(true); // 러그가 22열에 걸침
    expect(cellarTrapdoorBlocked([{ ...at(23, 9), map: 'farm' }])).toBe(false);
    const r = startHouseBuild(three, cellarInv(), 10, [at(23, 9)]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('지하 바닥 문');
    const ok = startHouseBuild(three, cellarInv(), 10, [at(21, 8)]);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.style.build).toEqual({ level: CELLAR_LEVEL, readyDay: 11 });
      expect(countItem(ok.inventory, 'crystal')).toBe(0);
      expect(ok.style.fund).toBe(0);
    }
  });

  it('목수 너울: 지하 공사 중엔 사다리 이야기, 모으는 중엔 돌·철 주괴·수정', () => {
    const building = {
      ...emptyHouseStyle(),
      level: 3,
      build: { level: CELLAR_LEVEL, readyDay: 11 },
    };
    expect(carpenterLine(building, 10)).toContain('사다리');
    expect(carpenterLine({ ...emptyHouseStyle(), level: 3, fund: 100 }, 10)).toContain(
      '돌·철 주괴·수정',
    );
  });
});

describe('모르는 단계의 공사 (서버를 되돌렸을 때)', () => {
  it('지우지 않고 그대로 두고, 새 공사도 받지 않음', () => {
    const h = {
      ...emptyHouseStyle(),
      level: HOUSE_MAX_LEVEL,
      build: { level: HOUSE_MAX_LEVEL + 1, readyDay: 5 },
    };
    expect(settleHouse(h, 9)).toEqual({ style: h, done: null });
    const r = startHouseBuild({ ...h, fund: 999_999 }, emptyInventory(), 9);
    expect(r.ok).toBe(false);
  });
});
