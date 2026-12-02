// 주민 대화: 그날의 일에 맞는 말, 하트 2·4 고르기 대화
import { describe, expect, it } from 'vitest';
import {
  CHAT_BEST_POINTS,
  CHAT_HEARTS,
  CHAT_POINTS,
  RESIDENTS,
  RESIDENT_CHATS,
  RESIDENT_TOPICS,
  cleanResidentBonds,
  pendingChat,
  residentLine,
  residentLineFor,
} from '../src/index.ts';

const bori = RESIDENTS.find((r) => r.id === 'bori')!;
const none = { helpedToday: false, festivalActive: false, sameField: false };

describe('주민 대화', () => {
  it('주민마다 이야깃거리와 하트 2·4 대화(대답 셋, 마음에 드는 대답 하나)가 있음', () => {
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
    expect(pendingChat('bori', { points: 150, talkDay: 0, gifted: 1 })).toBeNull();
    expect(pendingChat('bori', { points: 450, talkDay: 0, gifted: 4 })?.heart).toBe(2);
    expect(pendingChat('bori', { points: 450, talkDay: 0, gifted: 4, chats: [2] })?.heart).toBe(4);
    expect(pendingChat('bori', { points: 450, talkDay: 0, gifted: 4, chats: [2, 4] })).toBeNull();
  });

  it('저장된 대화 기록 정리: 2·4만, 겹치면 하나', () => {
    expect(
      cleanResidentBonds({
        bori: { points: 450, talkDay: 1, gifted: 4, chats: [2, 2, 3, 'x', 4] },
      }),
    ).toEqual({ bori: { points: 450, talkDay: 1, gifted: 4, chats: [2, 4] } });
    expect(cleanResidentBonds({ bori: { points: 50, talkDay: 1, gifted: 0 } }).bori).toEqual({
      points: 50,
      talkDay: 1,
      gifted: 0,
    });
  });
});
