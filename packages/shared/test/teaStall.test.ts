// 비 오는 저녁 처마 모임·찻집 (residentSchedule.ts EAVES_SEATS·eavesEvening, teaStall.ts)
import { describe, expect, it } from 'vitest';
import {
  EAVES_BENCH,
  EAVES_SEATS,
  SEASONS,
  SEASON_TEAS,
  canSitFrom,
  freeEavesBench,
  onEavesBench,
  RESIDENTS,
  RESIDENT_TOPICS,
  TEA_PRICE,
  TEA_STALL,
  eavesEvening,
  gatheringSeat,
  mapInfo,
  eavesKeepClear,
  nearTeaStall,
  pickSpot,
  spawnSpots,
  residentActivity,
  residentAnchor,
  residentLineFor,
  residentMap,
  residentRestSpot,
  teaProblem,
  tileBlocked,
  walkableTiles,
  TEA_STAMP_REWARD,
  cleanCollection,
  emptyCollection,
  itemById,
  recordTeaStamp,
  teaStampCount,
  teaStampDue,
} from '../src/index.ts';

describe('비 오는 저녁 처마 모임', () => {
  it('비·눈 오는 저녁(17~21시)에만, 맑은 저녁은 모닥불', () => {
    expect(eavesEvening(17, 'rain')).toBe(true);
    expect(eavesEvening(20, 'snow')).toBe(true);
    expect(eavesEvening(21, 'rain')).toBe(false);
    expect(eavesEvening(12, 'rain')).toBe(false);
    expect(eavesEvening(18, 'sunny')).toBe(false);
    expect(gatheringSeat('bori', 18, 'sunny')?.map).toBe('beach');
    expect(gatheringSeat('bori', 18, 'rain')).toEqual(EAVES_SEATS.bori);
    expect(gatheringSeat('mulgyeol', 18, 'rain')).toBeUndefined(); // 어부는 비 와도 연못
    expect(gatheringSeat('neoul', 18, 'rain')).toBeUndefined(); // 등대지기는 등대
  });

  it('자리는 마을의 걸어서 닿는 칸이고, 앉아서 정한 쪽을 봄 (보리는 찻집 쪽)', () => {
    const info = mapInfo('town');
    const walk = walkableTiles('town');
    for (const [id, seat] of Object.entries(EAVES_SEATS)) {
      expect(tileBlocked(info.grid, seat.x, seat.y), id).toBe(false);
      expect(walk.has(`${seat.x},${seat.y}`), id).toBe(true);
      expect(residentMap(id, 18, 'rain')).toBe('town');
      expect(residentActivity(id, 18, 'rain')).toBe('sit');
      expect(residentAnchor(id, 18, 'rain')).toEqual({ x: seat.x, y: seat.y });
      expect(residentRestSpot(id, 18, 'rain', 'town')).toEqual({
        x: seat.x,
        y: seat.y,
        face: seat.face,
      });
    }
    // 찻집은 막히지 않은 칸, 보리 바로 왼쪽
    expect(tileBlocked(info.grid, TEA_STALL.tileX, TEA_STALL.tileY)).toBe(false);
    expect(EAVES_SEATS.bori!.x - 1).toBe(TEA_STALL.tileX);
    expect(EAVES_SEATS.bori!.face).toBe('left');
    // 자리끼리 겹치지 않고 찻집 칸에 앉지 않음
    const keys = Object.values(EAVES_SEATS).map((s) => `${s.x},${s.y}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).not.toContain(`${TEA_STALL.tileX},${TEA_STALL.tileY}`);
  });

  it('땅 파기 자리·동물은 처마 자리·찻집 둘레에 새로 놓이지 않음 (설 수 있는 칸에는 그대로)', () => {
    const all = spawnSpots('town');
    const n = all.length;
    for (let i = 0; i < n; i++) {
      const spot = pickSpot('town', [], () => (i + 0.5) / n);
      expect(spot && eavesKeepClear(spot.x, spot.y)).toBeFalsy();
    }
    // 보리 자리(22,11)는 설 수 있는 칸 — 전에는 땅 파기 자리가 여기 놓여 보리가 못 앉았음
    expect(all.some((p) => p.x === EAVES_SEATS.bori!.x && p.y === EAVES_SEATS.bori!.y)).toBe(true);
  });

  it('처마에 앉은 주민은 비 이야기 (시세 단서와 시마다 번갈아)', () => {
    for (const def of RESIDENTS) {
      const base = { helpedToday: false, festivalActive: false, sameField: false };
      const t = RESIDENT_TOPICS[def.id]!;
      expect(t.eaves.length).toBeGreaterThan(10);
      expect(
        residentLineFor(def, undefined, 4, 'spring', 'rain', { ...base, eaves: true, hour: 18 }),
      ).toSatisfy((l: string) => l === t.eaves || l === t.eaves2);
      expect(
        residentLineFor(def, undefined, 4, 'spring', 'rain', {
          ...base,
          eaves: true,
          hour: 19,
          marketHint: '내일',
        }),
      ).toBe('내일');
    }
  });
});

describe('처마 찻집', () => {
  const ok = { open: true, near: true, drankToday: false, gold: 100, energy: 50, energyMax: 150 };
  it('열려 있고 가까이, 오늘 안 마셨고, 기력이 덜 찼고, 골드가 있으면 마심', () => {
    expect(teaProblem(ok)).toBeNull();
    expect(teaProblem({ ...ok, open: false })).toContain('저녁');
    expect(teaProblem({ ...ok, near: false })).toContain('가까이');
    expect(teaProblem({ ...ok, drankToday: true })).toContain('벌써');
    expect(teaProblem({ ...ok, energy: 150 })).toContain('가득');
    expect(teaProblem({ ...ok, gold: TEA_PRICE - 1 })).toContain('골드');
  });

  it('찻집 가까이 = 다른 E 지점과 같은 2칸', () => {
    expect(nearTeaStall({ x: TEA_STALL.tileX, y: TEA_STALL.tileY + 1 })).toBe(true);
    expect(nearTeaStall({ x: TEA_STALL.tileX - 2, y: TEA_STALL.tileY + 2 })).toBe(true);
    expect(nearTeaStall({ x: TEA_STALL.tileX + 3, y: TEA_STALL.tileY })).toBe(false);
  });
});

describe('처마 밑 빈 의자·계절 차', () => {
  it('빈 의자는 처마 밑 걸을 수 있는 칸, 주민 자리·찻집과 겹치지 않고 비워 둠', () => {
    const info = mapInfo('town');
    const walk = walkableTiles('town');
    const others = [...Object.values(EAVES_SEATS), { x: TEA_STALL.tileX, y: TEA_STALL.tileY }];
    for (const b of EAVES_BENCH) {
      expect(tileBlocked(info.grid, b.x, b.y)).toBe(false);
      expect(walk.has(`${b.x},${b.y}`)).toBe(true);
      // 바로 위가 잡화점 (처마 밑)
      expect(tileBlocked(info.grid, b.x, b.y - 1)).toBe(true);
      expect(others.some((o) => o.x === b.x && o.y === b.y)).toBe(false);
      expect(eavesKeepClear(b.x, b.y)).toBe(true);
      expect(onEavesBench(b)).toBe(true);
    }
    expect(onEavesBench({ x: TEA_STALL.tileX, y: TEA_STALL.tileY })).toBe(false);
    // 늘 서 있는 사람(잡화점 주인 등 맵 점)과 겹치지 않음
    for (const pt of Object.values(info.points))
      expect(EAVES_BENCH.some((b) => b.x === pt.tileX && b.y === pt.tileY)).toBe(false);
  });

  it('찻집 앞에서만 앉으러 감 (잡화점 벽 뒤 9줄은 안 됨)', () => {
    expect(canSitFrom({ x: TEA_STALL.tileX, y: TEA_STALL.tileY + 2 })).toBe(true);
    expect(canSitFrom({ x: 18, y: 11 })).toBe(true);
    expect(canSitFrom({ x: TEA_STALL.tileX, y: TEA_STALL.tileY - 2 })).toBe(false);
    expect(canSitFrom({ x: TEA_STALL.tileX + 1, y: TEA_STALL.tileY - 1 })).toBe(false);
  });

  it('가장 가까운 빈 의자부터, 다 차면 없음', () => {
    const from = { x: TEA_STALL.tileX, y: TEA_STALL.tileY + 1 };
    expect(freeEavesBench(from, [])).toEqual({ x: 19, y: 11 });
    expect(freeEavesBench(from, [{ x: 19, y: 11 }])).toEqual({ x: 18, y: 11 });
    expect(freeEavesBench({ x: 16, y: 12 }, [])).toEqual({ x: 18, y: 11 });
    expect(freeEavesBench(from, EAVES_BENCH)).toBeNull();
  });

  it('계절마다 다른 차', () => {
    const names = SEASONS.map((s) => SEASON_TEAS[s].name);
    expect(new Set(names).size).toBe(SEASONS.length);
    for (const s of SEASONS) expect(SEASON_TEAS[s].taste.length).toBeGreaterThan(5);
  });
});

describe('찻집 단골 수첩', () => {
  it('계절 첫 잔마다 도장 (계절 차례), 네 도장이면 찻상 한 번', () => {
    const c = emptyCollection();
    expect(recordTeaStamp(c, 'winter')).toBe(true);
    expect(recordTeaStamp(c, 'winter')).toBe(false);
    expect(recordTeaStamp(c, 'spring')).toBe(true);
    expect(c.teas).toEqual(['spring', 'winter']);
    expect(teaStampDue(c)).toBe(false);
    recordTeaStamp(c, 'autumn');
    recordTeaStamp(c, 'summer');
    expect(teaStampCount(c)).toBe(4);
    expect(teaStampDue(c)).toBe(true);
    c.teaRewarded = true;
    expect(teaStampDue(c)).toBe(false);
    expect(itemById(TEA_STAMP_REWARD)?.kind).toBe('decor');
    expect(itemById(TEA_STAMP_REWARD)?.sellPrice).toBe(0);
  });

  it('저장된 수첩 다듬기: 모르는 계절·겹친 계절은 버림', () => {
    const c = cleanCollection({
      found: {},
      rewarded: 0,
      filled: true,
      teas: ['autumn', 'monsoon', 'spring', 'autumn', 3],
      teaRewarded: 'yes',
    });
    expect(c.teas).toEqual(['spring', 'autumn']);
    expect(c.teaRewarded).toBeUndefined();
    expect(cleanCollection({ teas: [], teaRewarded: true })).toMatchObject({ teaRewarded: true });
    expect(cleanCollection({ teas: [] }).teas).toBeUndefined();
  });
});
