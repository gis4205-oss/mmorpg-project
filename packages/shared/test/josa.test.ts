import { describe, expect, it } from 'vitest';
import { josa } from '../src/josa.ts';

describe('josa', () => {
  it('받침에 맞는 조사', () => {
    expect(josa('당근', '을')).toBe('을');
    expect(josa('괭이', '을')).toBe('를');
    expect(josa('철 괭이', '이')).toBe('가');
    expect(josa('나무', '은')).toBe('는');
    expect(josa('사과', '와')).toBe('와');
    expect(josa('딸기잼', '와')).toBe('과');
  });
  it('으로: ㄹ 받침과 받침 없음은 "로"', () => {
    expect(josa('보관 상자', '으로')).toBe('로');
    expect(josa('마을', '으로')).toBe('로');
    expect(josa('농장', '으로')).toBe('으로');
  });
  it('숫자·영어·따옴표', () => {
    expect(josa('10', '을')).toBe('을'); // 십을
    expect(josa('2', '이')).toBe('가'); // 이가
    expect(josa('3', '으로')).toBe('으로'); // 삼으로
    expect(josa('7', '으로')).toBe('로'); // 칠로
    expect(josa('500G', '을')).toBe('를'); // 지를
    expect(josa('"민트"', '이')).toBe('가');
  });
  it('모르면 둘 다', () => {
    expect(josa('', '을')).toBe('을(를)');
    expect(josa('★', '으로')).toBe('(으)로');
  });
});
