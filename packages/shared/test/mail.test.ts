import { describe, expect, it } from 'vitest';
import {
  GIVE_MIN_XP,
  giveProblem,
  MAIL_POSTAGE,
  MAIL_TEXT_MAX,
  MailLimiter,
  attachProblem,
  cleanLetter,
  describeAttachment,
  hasAttachment,
  itemById,
  mailCost,
} from '../src/index.ts';

describe('우편함', () => {
  it('편지 글 정리: 공백·빈 줄 정리, 4줄·200자까지', () => {
    expect(cleanLetter('  안녕\r\n\r\n\r\n잘   지내?  ')).toBe('안녕\n\n잘 지내?');
    expect(cleanLetter('1\n2\n3\n4\n5')).toBe('1\n2\n3\n4');
    expect(cleanLetter('가'.repeat(500))).toHaveLength(MAIL_TEXT_MAX);
    expect(cleanLetter('   ')).toBe('');
    expect(cleanLetter(42)).toBe('');
    // 보이지 않는 문자·방향 바꾸기는 채팅과 같은 규칙, 줄바꿈과 그림 글자는 그대로
    expect(cleanLetter('시\u2060발\n가\u2067나\u2069\n❤️')).toBe('***\n가 나\n❤️');
    // 끝에 걸친 그림 글자 묶음은 통째로 빠짐
    expect(cleanLetter('가'.repeat(MAIL_TEXT_MAX - 3) + '👩\u200d🌾')).toBe(
      '가'.repeat(MAIL_TEXT_MAX - 3),
    );
    // 줄바꿈을 끼워도 금칙어를 가리고, 줄은 그대로
    expect(cleanLetter('안녕 시\u2060\n발 잘 지내')).toBe('안녕 *\n* 잘 지내');
  });

  it('도구·귀속 물건은 넣을 수 없음', () => {
    expect(attachProblem(itemById('wild_berry'))).toBeNull();
    expect(attachProblem(itemById('hoe'))).toContain('도구');
    expect(attachProblem(itemById('bag_ticket'))).toContain('줄 수 없는');
    expect(attachProblem(undefined)).toContain('골라');
  });

  it('우표값과 넣은 것 설명', () => {
    expect(mailCost(0)).toBe(MAIL_POSTAGE);
    expect(mailCost(100)).toBe(MAIL_POSTAGE + 100);
    const m = { itemId: 'wild_berry', quantity: 5, gold: 100 };
    expect(hasAttachment(m)).toBe(true);
    expect(hasAttachment({ quantity: 0, gold: 0 })).toBe(false);
    expect(describeAttachment(m)).toBe(`${itemById('wild_berry')!.name} ×5 + 100G`);
  });

  it('10초 간격으로 보낼 수 있음', () => {
    const lim = new MailLimiter();
    expect(lim.check('a', 0)).toBeNull();
    expect(lim.check('a', 5000)).toContain('5초');
    expect(lim.check('a', 10_000)).toBeNull();
  });
});

describe('물건·골드 주기 (부캐 막기)', () => {
  it('숙련도 합이 GIVE_MIN_XP 이상이어야 줄 수 있음', () => {
    expect(giveProblem({ farming: 0, gathering: 0 })).toContain('숙련도 합이');
    expect(giveProblem({ farming: GIVE_MIN_XP - 1 })).toContain(`지금 ${GIVE_MIN_XP - 1}`);
    expect(giveProblem({ farming: 60, fishing: 40 })).toBeNull();
  });
});
