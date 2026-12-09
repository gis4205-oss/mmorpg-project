// 주민끼리 심부름 (residentRelay.ts): 그날의 부탁 하나, 부탁하는 주민 하트 1부터, 전하면 끝
import { describe, expect, it } from 'vitest';
import {
  RELAY_MIN_HEARTS,
  RESIDENT_RELAYS,
  RESIDENTS,
  cleanResidentBonds,
  relayOfDay,
  relayState,
  residentById,
  type ResidentBonds,
} from '../src/index.ts';

describe('주민끼리 심부름', () => {
  it('있는 주민끼리, 자기에게는 부탁 안 함, 주민마다 부탁하고 받음, 말은 짧게', () => {
    for (const r of RESIDENT_RELAYS) {
      expect(residentById(r.from), r.from).toBeDefined();
      expect(residentById(r.to), r.to).toBeDefined();
      expect(r.from).not.toBe(r.to);
      for (const line of [r.ask, r.carry, r.reply]) expect(line.length).toBeLessThanOrEqual(60);
    }
    for (const def of RESIDENTS) {
      expect(RESIDENT_RELAYS.some((r) => r.from === def.id)).toBe(true);
      expect(RESIDENT_RELAYS.some((r) => r.to === def.id)).toBe(true);
    }
  });

  it('그날의 부탁은 날마다 정해지고 여러 날이면 골고루', () => {
    expect(relayOfDay(500)).toBe(relayOfDay(500));
    const seen = new Set<string>();
    for (let day = 0; day < 200; day++) seen.add(relayOfDay(day).ask);
    expect(seen.size).toBe(RESIDENT_RELAYS.length);
  });

  it('하트가 모자라면 잠김 → 맡으면 가는 중 → 전하면 끝 (그날만), 저장 정리', () => {
    const day = 321;
    const r = relayOfDay(day);
    const b = (o: object): ResidentBonds => ({
      [r.from]: { points: 0, talkDay: -1, gifted: 0, ...o },
    });
    expect(relayState(undefined, day)).toBe('locked');
    expect(relayState(b({ points: 100 * RELAY_MIN_HEARTS }), day)).toBe('offer');
    expect(relayState(b({ points: 100, relay: day }), day)).toBe('carry');
    expect(relayState(b({ points: 100, relay: day, relayDone: day }), day)).toBe('done');
    // 어제 맡은 것은 오늘과 상관없음
    expect(relayState(b({ points: 100, relay: day - 1 }), day)).toBe('offer');
    const clean = cleanResidentBonds({
      solip: { points: 1, talkDay: 1, gifted: 0, relay: 7, relayDone: 7.5 },
    });
    expect(clean.solip?.relay).toBe(7);
    expect(clean.solip?.relayDone).toBeUndefined();
  });
});
