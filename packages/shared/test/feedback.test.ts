import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_COOLDOWN_MS,
  FEEDBACK_MAX,
  FEEDBACK_PER_HOUR,
  FeedbackLimiter,
  cleanFeedback,
  cleanFeedbackClient,
  isFeedbackKind,
} from '../src/index.ts';

describe('플레이테스트 의견', () => {
  it('종류 확인과 글 정리', () => {
    expect(isFeedbackKind('bug')).toBe(true);
    expect(isFeedbackKind('spam')).toBe(false);
    expect(cleanFeedback('  가\r\n\n\n\n나\u0000  ')).toBe('가\n\n나');
    expect(cleanFeedback('가\t나\u202e다\u2067라\u2060마\n❤️')).toBe('가\t나다라마\n❤️');
    expect(cleanFeedback('\u2060\u3164')).toBeNull();
    expect(cleanFeedbackClient(' Chrome\u202e\n## 제목  1280x720 ')).toBe(
      'Chrome ## 제목 1280x720',
    );
    expect(cleanFeedbackClient('\u2067\n')).toBeUndefined();
    expect(cleanFeedbackClient(3)).toBeUndefined();
    expect(cleanFeedback('   ')).toBeNull();
    expect(cleanFeedback(3)).toBeNull();
    expect(cleanFeedback('a'.repeat(FEEDBACK_MAX + 50))).toHaveLength(FEEDBACK_MAX);
  });

  it('계정마다 20초 간격, 1시간에 20개', () => {
    const lim = new FeedbackLimiter();
    let now = 0;
    expect(lim.check('a', now)).toBeNull();
    expect(lim.check('a', now + 1000)).toContain('19초');
    expect(lim.check('b', now + 1000)).toBeNull();
    for (let i = 1; i < FEEDBACK_PER_HOUR; i++) {
      now += FEEDBACK_COOLDOWN_MS;
      expect(lim.check('a', now)).toBeNull();
    }
    now += FEEDBACK_COOLDOWN_MS;
    expect(lim.check('a', now)).toContain('많이');
    // 1시간이 지나면 다시
    expect(lim.check('a', now + 3_600_000)).toBeNull();
  });
});
