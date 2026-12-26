// 단짝이 놀러 오기·기념일 편지 규칙 (shared residentVisit.ts)
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_YEAR,
  DECOR_KINDS,
  PAL_KEEPSAKES,
  PAL_VISIT_DAYS,
  PAL_VISIT_STOPS,
  RESIDENTS,
  RESIDENT_PALS,
  VISIT_LINES,
  cleanPal,
  isDecorKind,
  palLetterDue,
  palYearLetter,
  palYears,
  pickVisitThings,
  visitLine,
  visitThing,
  visitorDue,
  type PalProgress,
  type ResidentBond,
} from '../src/index.ts';

const bond = (pal?: Partial<PalProgress>): ResidentBond => ({
  points: 500,
  talkDay: 1,
  gifted: 5,
  ...(pal ? { pal: { n: 4, day: 100, c: 0, g: 1, ...pal } } : {}),
});
const due = (bonds: Record<string, ResidentBond>, day: number, hour = 12) =>
  visitorDue(bonds, day, hour, 'sunny');

describe('단짝이 섬에 놀러 오기', () => {
  it('단짝이 된 다음 날부터, 맑은 낮에만', () => {
    const b = { solip: bond({}) };
    expect(due(b, 100)).toBeNull();
    expect(due(b, 101)).toBe('solip');
    expect(due(b, 101, 8)).toBeNull();
    expect(due(b, 101, 16)).toBeNull();
    expect(visitorDue(b, 101, 12, 'rain')).toBeNull();
    expect(visitorDue(b, 101, 12, 'snow')).toBeNull();
    expect(due({ solip: bond(), bori: bond({ n: 3 }) }, 101)).toBeNull();
    expect(visitorDue(undefined, 101, 12, 'sunny')).toBeNull();
  });

  it('누가 왔든 엿새 뒤에, 오래 안 온 단짝부터 돌아가며', () => {
    const b = { solip: bond({ visit: 110 }), bori: bond({ visit: 104 }), neoul: bond({}) };
    expect(due(b, 110 + PAL_VISIT_DAYS - 1)).toBeNull();
    expect(due(b, 110 + PAL_VISIT_DAYS)).toBe('neoul');
    expect(due({ solip: b.solip, bori: b.bori }, 116)).toBe('bori');
  });

  it('둘러볼 것: 준 꾸미기가 먼저, 셋까지, 적으면 섬 그 자체', () => {
    expect(visitThing('solip', 'pal_page')).toBe('mine');
    expect(visitThing('bori', 'pal_page')).toBeNull();
    expect(visitThing('bori', 'apple_tree')).toBe('tree');
    expect(visitThing('bori', 'fence')).toBeNull();
    // 건조대와 벌통은 다른 말
    expect(visitThing('bori', 'drying_rack')).toBe('works');
    expect(visitThing('bori', 'beehive')).toBe('hive');
    const all = pickVisitThings(['coop', 'mine', 'crop', 'tree', 'coop'], () => 0.3);
    expect(all).toHaveLength(PAL_VISIT_STOPS);
    expect(all[0]).toBe('mine');
    expect(pickVisitThings([], () => 0)).toEqual(['sea']);
    expect(pickVisitThings(['crop'], () => 0)).toEqual(['crop', 'sea']);
  });

  it('다섯 주민 모두 말이 있고 서로 겹치지 않음', () => {
    const seen = new Set<string>();
    for (const r of RESIDENTS) {
      const l = VISIT_LINES[r.id]!;
      const lines = [l.hello, l.bye, l.guest, ...l.chat, ...Object.values(l.about)];
      expect(lines).toHaveLength(18);
      for (const x of lines) {
        expect(x.length, x).toBeGreaterThan(5);
        expect(x.length, x).toBeLessThanOrEqual(90);
        expect(seen.has(x), x).toBe(false);
        seen.add(x);
      }
      expect(visitLine(r.id, 'pet', '초코')).toContain('초코');
      expect(PAL_KEEPSAKES[r.id]).toContain(RESIDENT_PALS[r.id]!.gift);
      for (const k of PAL_KEEPSAKES[r.id]!)
        expect(isDecorKind(k) && DECOR_KINDS.includes(k)).toBe(true);
    }
  });
});

describe('기념일 편지', () => {
  it('한 해마다 한 통, 오래 안 들어왔으면 마지막 해 것만', () => {
    expect(palYears(bond({}), 100 + DAYS_PER_YEAR - 1)).toBe(0);
    expect(palLetterDue(bond({}), 100 + DAYS_PER_YEAR)).toBe(1);
    expect(palLetterDue(bond({ year: 1 }), 100 + DAYS_PER_YEAR * 2 - 1)).toBe(0);
    expect(palLetterDue(bond({ year: 1 }), 100 + DAYS_PER_YEAR * 4)).toBe(4);
    expect(palLetterDue(bond({ n: 3 }), 9999)).toBe(0);
    expect(palLetterDue(undefined, 9999)).toBe(0);
  });

  it('그날 고른 것이 편지에 들어감', () => {
    const p = (o: Partial<PalProgress>): PalProgress => ({ n: 4, day: 1, ...o });
    expect(palYearLetter('bori', p({ pick: 'potato', c: 1 }), 1)).toContain('"감자빵"');
    expect(palYearLetter('mulgyeol', p({ pick: '1', c: 0 }), 1)).toContain('바다색 글씨');
    expect(palYearLetter('neoul', p({ c: 0 }), 1)).toContain('다들 잘 자요');
    expect(palYearLetter('neoul', p({ c: 2 }), 1)).toContain('아무 말 없이');
    for (const r of RESIDENTS)
      for (const years of [1, 2]) {
        const t = palYearLetter(r.id, p({ pick: r.id === 'mulgyeol' ? '0' : 'reed', c: 0 }), years);
        expect(t).not.toMatch(/undefined|\(/);
        // 우편 글자 수
        expect(t.length).toBeLessThanOrEqual(400);
      }
  });

  it('저장한 값을 그대로 읽고, 단짝이 되기 전 값은 버림', () => {
    const full = { n: 4 as const, day: 5, c: 1, g: 1 as const, visit: 9, year: 2 };
    expect(cleanPal(full)).toEqual(full);
    expect(cleanPal({ n: 2, day: 5, visit: 9, year: 2 })).toEqual({ n: 2, day: 5 });
    expect(cleanPal({ n: 4, day: 5, visit: 'x', year: -1 })).toEqual({ n: 4, day: 5 });
  });
});
