import { describe, expect, it } from 'vitest';
import {
  DAY_LOG_KINDS,
  cleanCollection,
  cleanDayLog,
  dayLogOf,
  emptyCollection,
  logFish,
  logGains,
  logGold,
  logNear,
  type DayLog,
} from '../src/index.ts';

describe('「오늘 하루」 기록', () => {
  it('같은 날은 이어서, 날이 바뀌면 새로', () => {
    const c = emptyCollection();
    logGains(dayLogOf(c, 5), [['potato', 2]]);
    logGains(dayLogOf(c, 5), [
      ['potato', 1],
      ['wood', 3],
    ]);
    expect(c.day).toEqual({ d: 5, got: { potato: 3, wood: 3 } });
    expect(dayLogOf(c, 6)).toEqual({ d: 6 });
    expect(c.day).toEqual({ d: 6 });
  });

  it('꾸미기·모르는 것은 적지 않고, 가짓수에 한도가 있음', () => {
    const log: DayLog = { d: 1 };
    logGains(log, [
      ['chest', 1],
      ['없는것', 2],
    ]);
    expect(log.got).toBeUndefined();
    log.got = Object.fromEntries(Array.from({ length: DAY_LOG_KINDS }, (_, i) => [`x${i}`, 1]));
    logGains(log, [['potato', 1]]);
    expect(log.got.potato).toBeUndefined();
  });

  it('골드: 번 것과 쓴 것을 따로, 옮기거나 받은 골드는 빼고', () => {
    const log: DayLog = { d: 1 };
    logGold(log, 'ship', 300);
    logGold(log, 'sell', 50);
    logGold(log, 'buy', -120);
    for (const r of ['houseFund', 'mail', 'trade', 'admin', 'start']) logGold(log, r, 999);
    logGold(log, 'coop', 0);
    expect(log).toEqual({ d: 1, in: 350, out: 120 });
  });

  it('친해진 주민과 가장 큰 물고기', () => {
    const log: DayLog = { d: 1 };
    logNear(log, 'morak', 3);
    logNear(log, 'morak', 2);
    logNear(log, 'smith', 0);
    logFish(log, 'crucian', 12);
    logFish(log, 'crucian', 9);
    expect(log).toEqual({ d: 1, near: { morak: 5 }, fish: { id: 'crucian', cm: 12 } });
  });

  it('저장했다 읽어도 그대로, 이상한 값은 버림', () => {
    const day: DayLog = { d: 9, got: { potato: 2 }, in: 5, fish: { id: 'crucian', cm: 12.5 } };
    const saved = JSON.parse(JSON.stringify({ ...emptyCollection(), day }));
    expect(cleanCollection(saved).day).toEqual(day);
    const odd = { d: 1, got: { 없는것: 1, potato: -1 }, in: -3, near: [], fish: 3 };
    expect(cleanDayLog(odd)).toEqual({ d: 1 });
    for (const bad of [null, 3, [], {}, { d: -1 }]) expect(cleanDayLog(bad)).toBeUndefined();
  });
});
