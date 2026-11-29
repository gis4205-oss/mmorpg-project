import { describe, expect, it } from 'vitest';
import {
  characterNameError,
  isLook,
  normalizeUsername,
  passwordError,
  usernameError,
} from '../src/auth.ts';

describe('입력 규칙', () => {
  it('아이디: 4~16자 영문·숫자, 소문자로 통일', () => {
    expect(normalizeUsername('  Alice01 ')).toBe('alice01');
    expect(usernameError('Alice01')).toBeNull();
    expect(usernameError('abc')).not.toBeNull();
    expect(usernameError('a'.repeat(17))).not.toBeNull();
    expect(usernameError('한글아이디')).not.toBeNull();
    expect(usernameError('a b c d')).not.toBeNull();
  });

  it('비밀번호: 8~128자', () => {
    expect(passwordError('12345678')).toBeNull();
    expect(passwordError('1234567')).not.toBeNull();
    expect(passwordError('x'.repeat(129))).not.toBeNull();
    expect(passwordError(undefined)).not.toBeNull();
  });

  it('캐릭터 이름: 2~12자 한글·영문·숫자', () => {
    expect(characterNameError('바다')).toBeNull();
    expect(characterNameError('Sea2')).toBeNull();
    expect(characterNameError('가')).not.toBeNull();
    expect(characterNameError('이름에 공백')).not.toBeNull();
    expect(characterNameError('<b>')).not.toBeNull();
  });

  it('외형 번호 0~3', () => {
    expect([0, 3].every(isLook)).toBe(true);
    expect([4, -1, 1.5, '1'].some(isLook)).toBe(false);
  });
});
