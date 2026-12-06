import { describe, expect, it } from 'vitest';
import {
  MARKET_BONUS_CAP,
  itemById,
  marketCandidates,
  marketDay,
  marketDayStart,
  marketLine,
  marketMult,
  marketPicks,
  marketSale,
  marketUnit,
  marketBonusLeft,
  MARKET_START_DAY,
  addMarketBonus,
  marketHintLine,
  marketNotice,
  marketEvening,
  nextMarketChange,
  type Season,
} from '../src/index.ts';

const spring = (): Season => 'spring';

describe('시세 날짜', () => {
  it('한국 시간 오전 6시마다 바뀜', () => {
    // 2026-12-06 05:59 KST = 12-05 20:59 UTC
    const before = Date.UTC(2026, 11, 5, 20, 59);
    const after = Date.UTC(2026, 11, 5, 21, 0);
    expect(marketDay(after)).toBe(marketDay(before) + 1);
    expect(marketDayStart(marketDay(after))).toBe(after);
    expect(nextMarketChange(before)).toBe(after);
  });
});

describe('오늘의 귀한 것', () => {
  it('시작 날은 2026-12-07 06:00 (한국 시간)', () => {
    expect(marketDayStart(MARKET_START_DAY)).toBe(Date.UTC(2026, 9, 31, 21, 0));
  });
  it('종류마다 하나, 배수 1.3~1.5, 씨앗·날이 같으면 같음', () => {
    const a = marketPicks('seed-a', 100, spring);
    expect(a.map((p) => p.kind)).toEqual(['crop', 'fish', 'forage']);
    for (const p of a) expect([1.3, 1.4, 1.5]).toContain(p.mult);
    expect(marketPicks('seed-a', 100, spring)).toEqual(a);
  });
  it('가게에서 파는 것·희귀·150G 이상·귀속은 고르지 않음', () => {
    for (const s of ['spring', 'summer', 'autumn', 'winter'] as Season[]) {
      const pool = marketCandidates(s);
      for (const ids of Object.values(pool))
        for (const id of ids) {
          const item = itemById(id)!;
          expect(item.buyPrice).toBeUndefined();
          expect(item.bound).toBeFalsy();
          expect(item.sellPrice).toBeLessThan(150);
          expect(item.sellPrice).toBeGreaterThanOrEqual(10);
        }
      expect(pool.crop.length).toBeGreaterThan(0);
    }
  });
  it('그 계절에 구할 수 있는 것만', () => {
    for (let d = 0; d < 60; d++) {
      const season: Season = d % 2 ? 'winter' : 'summer';
      const pool = marketCandidates(season);
      for (const p of marketPicks('x', d, () => season)) expect(pool[p.kind]).toContain(p.itemId);
    }
  });
  it('같은 물건이 이틀 잇달아 오지 않음 (후보가 둘 이상이면)', () => {
    let repeats = 0;
    let prev: string[] = [];
    for (let d = MARKET_START_DAY; d < MARKET_START_DAY + 120; d++) {
      const ids = marketPicks('y', d, spring).map((p) => p.itemId);
      repeats += ids.filter((id) => prev.includes(id)).length;
      prev = ids;
    }
    expect(repeats).toBe(0);
  });
  it('주민 한마디·저녁 단서·아침 알림에 물건 이름', () => {
    const picks = marketPicks('z', 5, spring);
    for (const p of picks) {
      const name = itemById(p.itemId)!.name;
      expect(marketLine(p, 5)).toContain(name);
      expect(marketLine(p, 6)).toContain(name);
      expect(marketHintLine(p)).toContain(name);
      expect(marketNotice(picks)).toContain(name);
    }
    expect(marketNotice([])).toBeNull();
  });
  it('저녁 단서는 한국 시간 18시~다음 06시 전', () => {
    expect(marketEvening(Date.UTC(2026, 11, 6, 8, 59))).toBe(false); // 17:59 KST
    expect(marketEvening(Date.UTC(2026, 11, 6, 9, 0))).toBe(true); // 18:00
    expect(marketEvening(Date.UTC(2026, 11, 6, 20, 59))).toBe(true); // 05:59
    expect(marketEvening(Date.UTC(2026, 11, 6, 21, 0))).toBe(false); // 06:00
  });
});

describe('판매값·웃돈 상한', () => {
  it('귀하지 않으면 기준가, 귀하면 내림한 값', () => {
    const picks = [{ itemId: 'potato', kind: 'crop' as const, mult: 1.4 }];
    expect(marketMult(picks, 'potato')).toBe(1.4);
    expect(marketMult(picks, 'carrot')).toBe(1);
    expect(marketSale(80, 3, 1, 800)).toEqual({ unit: 80, total: 240, bonus: 0 });
    expect(marketSale(80, 3, 1.4, 800)).toEqual({ unit: 112, total: 336, bonus: 96 });
  });
  it('하루 웃돈은 상한까지, 넘는 것은 기준가 (내려가지 않음)', () => {
    expect(marketSale(80, 100, 1.5, 100)).toEqual({ unit: 120, total: 8100, bonus: 100 });
    expect(marketSale(80, 5, 1.5, 0)).toEqual({ unit: 120, total: 400, bonus: 0 });
    // 소수 오차 없이: 45 × 1.4 = 63
    expect(marketUnit(45, 1.4)).toBe(63);
    expect(marketUnit(45, 1)).toBe(45);
  });
  it('웃돈 더하기: 같은 날이면 쌓이고 날이 바뀌면 새로', () => {
    expect(addMarketBonus(undefined, 3, 100)).toEqual({ day: 3, bonus: 100 });
    expect(addMarketBonus({ day: 3, bonus: 100 }, 3, 50)).toEqual({ day: 3, bonus: 150 });
    expect(addMarketBonus({ day: 2, bonus: 700 }, 3, 50)).toEqual({ day: 3, bonus: 50 });
  });
  it('남은 웃돈: 날이 바뀌면 다시 가득', () => {
    expect(marketBonusLeft(undefined, 3)).toBe(MARKET_BONUS_CAP);
    expect(marketBonusLeft({ day: 3, bonus: 300 }, 3)).toBe(MARKET_BONUS_CAP - 300);
    expect(marketBonusLeft({ day: 2, bonus: 800 }, 3)).toBe(MARKET_BONUS_CAP);
    // 운영자가 시계를 되돌려도 이미 받은 날의 상한이 다시 열리지 않음
    expect(marketBonusLeft({ day: 4, bonus: 100 }, 3)).toBe(0);
    expect(addMarketBonus({ day: 4, bonus: 100 }, 3, 50)).toEqual({ day: 4, bonus: 100 });
  });
});
