import { describe, expect, it } from 'vitest';
import {
  MORNING_WALKERS,
  RAIN_WALK_ROUTE,
  cleanResidentBonds,
  morningHiProblem,
  morningWalkNotice,
  morningNews,
  morningWalkStop,
  morningWalker,
  residentActivity,
  residentAnchor,
} from '../src/index.ts';

describe('아침 인사 산책', () => {
  it('날짜마다 한 명씩 차례로, 맑은 아침 6~9시만', () => {
    expect(MORNING_WALKERS.map((_, i) => morningWalker(i))).toEqual([...MORNING_WALKERS]);
    expect(morningWalker(MORNING_WALKERS.length)).toBe(MORNING_WALKERS[0]);
    const w = morningWalker(3);
    expect(morningWalkStop(w, 6, 'sunny', 3)).toBeDefined();
    expect(morningWalkStop(w, 8, 'wind', 3)).toBeDefined();
    expect(morningWalkStop(w, 9, 'sunny', 3)).toBeUndefined();
    expect(morningWalkStop(w, 5, 'sunny', 3)).toBeUndefined();
    expect(morningWalkStop(w, 7, 'rain', 3)).toBeUndefined();
    expect(morningWalkStop(w, 7, 'snow', 3)).toBeUndefined();
    expect(morningWalkStop(w, 7, 'sunny', undefined)).toBeUndefined();
    expect(morningWalkStop(morningWalker(4), 7, 'sunny', 3)).toBeUndefined();
  });

  it('한 시간마다 다음 자리 (우산 산책 길), 일과 자리·소품도 따라감', () => {
    const day = 1;
    const w = morningWalker(day);
    const stands = RAIN_WALK_ROUTE.map((s) => `${s.stand.x},${s.stand.y}`);
    const seen = [6, 7, 8].map((h) => morningWalkStop(w, h, 'sunny', day)!);
    for (const s of seen) expect(stands).toContain(`${s.x},${s.y}`);
    expect(new Set(seen.map((s) => `${s.x},${s.y}`)).size).toBe(3);
    const night = { lit: 0, leaf: false, day };
    expect(residentAnchor(w, 7, 'sunny', night)).toEqual(seen[1]);
    // 날짜를 모르면(밤마실 정보 없음) 평소 일과
    expect(residentAnchor(w, 7, 'sunny', undefined)).not.toEqual(seen[1]);
    // 낚싯대·의자 같은 제자리 일은 걷는 동안 빈손
    const a = residentActivity(w, 7, 'sunny', night);
    expect(a === null || (a !== 'rod' && a !== 'sit')).toBe(true);
  });

  it('소식: 날씨·오늘 일·내일 날씨', () => {
    const text = morningNews('bori', {
      weather: 'sunny',
      tomorrow: 'rain',
      marks: [{ kind: 'picnic', icon: '🧺', text: '계절 소풍 11~15시' }],
    });
    expect(text).toContain('맑아요');
    expect(text).toContain('계절 소풍 11~15시');
    expect(text).toContain('내일은 비가');
    expect(morningNews('solip', { weather: 'wind', tomorrow: 'wind', marks: [] })).toContain(
      '내일도',
    );
    expect(morningNews('solip', { weather: 'wind', tomorrow: 'wind', marks: [] })).toContain(
      '조용한 날',
    );
  });

  it('아침 알림: 산책 시간에만 누가 도는지', () => {
    expect(morningWalkNotice(6, 'sunny', 0)).toContain('솔잎이');
    expect(morningWalkNotice(6, 'sunny', 2)).toContain('보리가');
    expect(morningWalkNotice(9, 'sunny', 0)).toBeNull();
    expect(morningWalkNotice(7, 'rain', 0)).toBeNull();
  });

  it('하루 한 번 (hiDay), 저장 정리에서 남음', () => {
    expect(morningHiProblem(7, 'sunny', undefined, 5)).toBeNull();
    expect(morningHiProblem(7, 'sunny', 5, 5)).toContain('벌써');
    expect(morningHiProblem(10, 'sunny', undefined, 5)).toContain('아니에요');
    const bonds = cleanResidentBonds({ solip: { points: 3, talkDay: 1, gifted: 0, hiDay: 7 } });
    expect(bonds.solip?.hiDay).toBe(7);
  });
});
