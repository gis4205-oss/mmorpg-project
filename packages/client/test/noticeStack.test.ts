import { describe, expect, it } from 'vitest';
import { LOGGED_TOAST_CHARS, stackToasts, toastPlan } from '../src/ui/noticeStack.ts';
import { liftOverlaps } from '../src/world/declutter.ts';
import { fitInSafeArea } from '../src/ui/safeArea.ts';

describe('가운데 알림', () => {
  it('채팅창에도 남는 긴 알림은 한 줄로 줄임, 아니면 그대로', () => {
    const long = '가'.repeat(80);
    const town = toastPlan({ text: long, kind: 'town', logged: true });
    expect(town.text.startsWith('가'.repeat(LOGGED_TOAST_CHARS))).toBe(true);
    expect(town.text.endsWith('… (채팅창)')).toBe(true);
    expect(toastPlan({ text: long, kind: 'info' }).text).toBe(long);
    expect(toastPlan({ text: '짧은 소식', kind: 'town', logged: true }).text).toBe('짧은 소식');
  });

  it('떠 있는 시간은 글 길이만큼, 상한이 있음', () => {
    expect(toastPlan({ text: '짧게', kind: 'info' }).ms).toBe(2200);
    expect(toastPlan({ text: '가'.repeat(500), kind: 'info' }).ms).toBe(5000);
    expect(toastPlan({ text: '가'.repeat(500), kind: 'town' }).ms).toBe(6000);
  });

  it('새것이 아래, 위로 넘치는 오래된 것은 뺌', () => {
    const o = { bottom: 300, minTop: 200, maxBottom: 400, gap: 2 };
    expect(stackToasts([40, 40], o)).toEqual({ ys: [258, 300], keep: 2 });
    // 셋째는 자리가 없음 → 가장 오래된 것을 뺌
    const r = stackToasts([40, 40, 40], o);
    expect(r.keep).toBe(2);
    expect(r.ys.slice(1)).toEqual([258, 300]);
  });

  it('새것 하나도 안 들어가면 아래로 내림 (최대 maxBottom)', () => {
    expect(stackToasts([150], { bottom: 300, minTop: 200, maxBottom: 400, gap: 2 }).ys).toEqual([
      350,
    ]);
    expect(stackToasts([300], { bottom: 300, minTop: 200, maxBottom: 400, gap: 2 }).ys).toEqual([
      400,
    ]);
  });
});

describe('머리 위 글자 겹침', () => {
  it('겹치는 것은 위로, 안 겹치면 그대로', () => {
    const fixed = [{ x: 0, y: 100, w: 40, h: 10 }];
    const lift = liftOverlaps(fixed, [
      { x: 20, y: 102, w: 40, h: 10 },
      { x: 200, y: 102, w: 40, h: 10 },
      { x: 30, y: 104, w: 20, h: 10 },
    ]);
    expect(lift[0]).toBe(100 - 10 - 1 - 102);
    expect(lift[1]).toBe(0);
    // 셋째는 고정 상자와 첫째(올라간 자리) 모두 피해서 더 위로
    expect(lift[2]).toBeLessThan(lift[0]!);
  });
});

describe('화면 안 자리 (노치 피하기)', () => {
  it('안전 영역 + 8px 안쪽', () => {
    const view = { width: 800, height: 400 };
    const safe = { top: 0, right: 44, bottom: 20, left: 44 };
    expect(fitInSafeArea(0, 0, 100, 50, view, safe)).toEqual({ left: 52, top: 8 });
    expect(fitInSafeArea(790, 390, 100, 50, view, safe)).toEqual({ left: 648, top: 322 });
    expect(fitInSafeArea(300, 100, 100, 50, view, safe)).toEqual({ left: 300, top: 100 });
  });
});
