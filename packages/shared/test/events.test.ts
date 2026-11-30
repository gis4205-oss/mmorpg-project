import { describe, expect, it } from 'vitest';
import {
  EVENT_LIMITS,
  LUCK_ODDS,
  cleanEvents,
  eventBoost,
  eventEffectText,
  eventProblem,
  remainText,
  rollLuck,
  type GameEvent,
} from '../src/index.ts';

const ev = (o: Partial<GameEvent>): GameEvent => ({
  id: 'a',
  name: '축제',
  luck: 2,
  xp: 1,
  startsAt: 0,
  endsAt: 1000,
  ...o,
});

describe('운영자 이벤트', () => {
  it('진행 중인 것 중 가장 큰 배수, 일찍 끝낸 것은 빠짐', () => {
    const list = [
      ev({ id: 'a', luck: 2 }),
      ev({ id: 'b', luck: 3, xp: 1.5 }),
      ev({ id: 'c', luck: 5, endedAt: 10 }),
    ];
    expect(eventBoost(list, 500)).toMatchObject({ luck: 3, xp: 1.5 });
    expect(eventBoost(list, 1000)).toMatchObject({ luck: 1, xp: 1, active: [] });
    expect(eventBoost([ev({ startsAt: 600 })], 500).luck).toBe(1);
  });

  it('잘못된 값 거부', () => {
    const ok = { name: '축제', luck: 2, xp: 1, startsAt: 0, endsAt: 1000 };
    expect(eventProblem(ok, 0)).toBeNull();
    expect(eventProblem({ ...ok, name: ' ' }, 0)).toContain('이름');
    expect(eventProblem({ ...ok, luck: EVENT_LIMITS.luck.max + 1 }, 0)).toContain('행운');
    expect(eventProblem({ ...ok, luck: 1, xp: 1 }, 0)).toContain('1배보다');
    expect(eventProblem({ ...ok, endsAt: 0 }, 0)).toContain('뒤여야');
    expect(eventProblem({ ...ok, endsAt: 15 * 86_400_000 }, 0)).toContain('14일');
    expect(eventProblem(ok, 2000)).toContain('지난');
  });

  it('행운 배수만큼 희귀템 확률이 오름', () => {
    const o = LUCK_ODDS.normal;
    // 희귀 구간 끝(전설+진귀+희귀)의 1.5배 자리 → 배수 2에서만 희귀
    const at = (o.legendary + o.epic + o.rare) * 1.5;
    expect(rollLuck('forest', 'normal', () => at)).toBeNull();
    expect(rollLuck('forest', 'normal', () => at, 1, 2)?.grade).toBe('rare');
  });

  it('저장 값 정리와 글자', () => {
    expect(cleanEvents([ev({ luck: 99 }), { id: 1 }, null])).toEqual([
      ev({ luck: EVENT_LIMITS.luck.max }),
    ]);
    expect(eventEffectText({ luck: 2, xp: 1.5 })).toBe('행운 ×2 · 숙련도 XP ×1.5');
    expect(remainText(26 * 3_600_000)).toBe('1일 2시간');
    expect(remainText(45 * 60_000)).toBe('45분');
  });
});
