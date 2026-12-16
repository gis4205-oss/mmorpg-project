// 주민 대화: 그날의 일에 맞는 말, 하트 1~5 고르기 대화, 시간대·날씨 말, 작은 선물
import { describe, expect, it } from 'vitest';
import {
  CHAT_BEST_POINTS,
  CHAT_HEARTS,
  CHAT_POINTS,
  RESIDENTS,
  RESIDENT_CHATS,
  RESIDENT_TOPICS,
  TREAT_EVERY_DAYS,
  cleanResidentBonds,
  itemById,
  treatDue,
  pendingChat,
  residentLine,
  residentLineFor,
} from '../src/index.ts';

const bori = RESIDENTS.find((r) => r.id === 'bori')!;
const none = { helpedToday: false, festivalActive: false, sameField: false };

describe('주민 대화', () => {
  it('주민마다 이야깃거리와 하트 1~5 대화(대답 셋, 마음에 드는 대답 하나)가 있음', () => {
    for (const r of RESIDENTS) {
      expect(RESIDENT_TOPICS[r.id], r.id).toBeDefined();
      for (const h of CHAT_HEARTS) {
        const chat = RESIDENT_CHATS[r.id]?.[h];
        expect(chat?.options, `${r.id} ${h}`).toHaveLength(3);
        expect(chat!.options.filter((o) => o.points === CHAT_BEST_POINTS)).toHaveLength(1);
        expect(chat!.options.filter((o) => o.points === CHAT_POINTS)).toHaveLength(2);
      }
    }
  });

  it('오늘 부탁을 들어줬으면 먼저 고마워함', () => {
    expect(
      residentLineFor(bori, undefined, 3, 'summer', 'sunny', { ...none, helpedToday: true }),
    ).toBe(RESIDENT_TOPICS.bori!.helped);
  });

  it('이야깃거리가 없으면 원래 말, 있으면 이틀에 하루쯤 그 이야기 (같은 날엔 같은 말)', () => {
    for (let day = 0; day < 6; day++)
      expect(residentLineFor(bori, undefined, day, 'spring', 'sunny', none)).toBe(
        residentLine(bori, undefined, day, 'spring', 'sunny'),
      );
    const ctx = { ...none, festivalActive: true, projectName: '다리 놓기' };
    const lines = Array.from({ length: 8 }, (_, day) =>
      residentLineFor(bori, undefined, day, 'spring', 'sunny', ctx),
    );
    const topical = lines.filter(
      (l) => l === RESIDENT_TOPICS.bori!.festival || l.includes('다리 놓기'),
    );
    expect(topical.length).toBe(4);
    expect(residentLineFor(bori, undefined, 2, 'spring', 'sunny', ctx)).toBe(lines[2]);
  });

  it('고르기 대화: 하트가 닿은 것 중 아직 안 한 낮은 것부터, 다 하면 없음', () => {
    expect(pendingChat('bori', { points: 50, talkDay: 0, gifted: 0 })).toBeNull();
    expect(pendingChat('bori', { points: 150, talkDay: 0, gifted: 1 })?.heart).toBe(1);
    expect(pendingChat('bori', { points: 450, talkDay: 0, gifted: 4 })?.heart).toBe(1);
    // 예전에 2·4만 했던 사람은 1·3이 새로 열림
    expect(pendingChat('bori', { points: 450, talkDay: 0, gifted: 4, chats: [2, 4] })?.heart).toBe(
      1,
    );
    expect(
      pendingChat('bori', { points: 450, talkDay: 0, gifted: 4, chats: [1, 2, 4] })?.heart,
    ).toBe(3);
    // 하트 5는 하트 5가 돼야
    expect(
      pendingChat('bori', { points: 450, talkDay: 0, gifted: 4, chats: [1, 2, 3, 4] }),
    ).toBeNull();
    expect(
      pendingChat('bori', { points: 500, talkDay: 0, gifted: 5, chats: [1, 2, 3, 4] })?.heart,
    ).toBe(5);
  });

  it('저장된 대화 기록 정리: 1~5만, 겹치면 하나', () => {
    expect(
      cleanResidentBonds({
        bori: { points: 450, talkDay: 1, gifted: 4, chats: [2, 2, 3, 'x', 4, 6, 0] },
      }),
    ).toEqual({ bori: { points: 450, talkDay: 1, gifted: 4, chats: [2, 3, 4] } });
    expect(cleanResidentBonds({ bori: { points: 50, talkDay: 1, gifted: 0 } }).bori).toEqual({
      points: 50,
      talkDay: 1,
      gifted: 0,
    });
  });

  it('시간대 말: 시각을 주면 그 시간대 말이 섞이고, 날씨(비·눈·바람)마다 그날 말', () => {
    const at = (hour: number) =>
      new Set(
        Array.from({ length: 60 }, (_, d) =>
          residentLine(bori, undefined, d, 'summer', 'sunny', hour),
        ),
      );
    expect(at(8).has(bori.timeLines.morning)).toBe(true);
    expect(at(8).has(bori.timeLines.night)).toBe(false);
    expect(at(23).has(bori.timeLines.night)).toBe(true);
    for (const [w, line] of [
      ['rain', bori.wetLine],
      ['snow', bori.snowLine],
      ['wind', bori.windLine],
    ] as const) {
      const seen = Array.from({ length: 60 }, (_, d) =>
        residentLine(bori, undefined, d, 'winter', w),
      );
      expect(seen, w).toContain(line);
    }
    // 하트 5에만 나오는 말
    const best = (points: number) =>
      Array.from({ length: 80 }, (_, d) =>
        residentLine(bori, { points, talkDay: 0, gifted: 0 }, d, 'spring', 'sunny'),
      );
    expect(best(400).some((l) => bori.bestLines.includes(l))).toBe(false);
    expect(best(500).some((l) => bori.bestLines.includes(l))).toBe(true);
  });

  it('작은 선물: 하트 3부터, 주민마다 4일에 한 번 (날이 엇갈림), 계절 물건은 모두 있는 아이템', () => {
    const b3 = { points: 300, talkDay: 0, gifted: 3 };
    expect(treatDue(bori, { points: 299, talkDay: 0, gifted: 2 }, 0, 'spring')).toBeNull();
    const days = Array.from({ length: TREAT_EVERY_DAYS * 3 }, (_, d) => d).filter(
      (d) => treatDue(bori, b3, d, 'spring') !== null,
    );
    expect(days).toHaveLength(3);
    // 같은 날 네 주민이 한꺼번에 주지 않음
    for (let d = 0; d < TREAT_EVERY_DAYS; d++)
      expect(RESIDENTS.filter((r) => treatDue(r, b3, d, 'summer')).length).toBe(1);
    for (const r of RESIDENTS)
      for (const t of Object.values(r.treats)) {
        expect(itemById(t.itemId), `${r.id} ${t.itemId}`).toBeDefined();
        // 작은 선물이라 판매가 합이 60G를 넘지 않음
        expect((itemById(t.itemId)?.sellPrice ?? 0) * t.quantity, t.itemId).toBeLessThanOrEqual(60);
      }
  });
});

describe('모닥불 이야기', () => {
  it('모닥불 모임 중엔 불 이야기, 시세 단서가 있으면 시마다 번갈아', () => {
    for (const def of RESIDENTS) {
      const base = { helpedToday: false, festivalActive: false, sameField: false };
      const t = RESIDENT_TOPICS[def.id]!;
      expect(t.campfire.length).toBeGreaterThan(10);
      expect(
        residentLineFor(def, undefined, 4, 'spring', 'sunny', {
          ...base,
          campfire: true,
          hour: 18,
        }),
      ).toSatisfy((l: string) => l === t.campfire || l === t.campfire2);
      expect(
        residentLineFor(def, undefined, 4, 'spring', 'sunny', {
          ...base,
          campfire: true,
          hour: 19,
          marketHint: '내일',
        }),
      ).toBe('내일');
      expect(
        residentLineFor(def, undefined, 4, 'spring', 'sunny', {
          ...base,
          campfire: true,
          hour: 20,
          marketHint: '내일',
        }),
      ).toSatisfy((l: string) => l === t.campfire || l === t.campfire2);
    }
  });
});
