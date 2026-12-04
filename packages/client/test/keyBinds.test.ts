import { describe, expect, it } from 'vitest';
import { DEFAULT_BINDS, keyBinds, keyLabel, reservedBy } from '../src/ui/keyBinds.ts';

describe('키 바꾸기', () => {
  it('키 이름', () => {
    expect(keyLabel('KeyW')).toBe('W');
    expect(keyLabel('Space')).toBe('Space');
    expect(keyLabel('ShiftLeft')).toBe('왼쪽 Shift');
  });

  it('다른 단축키 키는 못 씀', () => {
    expect(reservedBy('KeyI')).toBe('가방');
    expect(reservedBy('Digit3')).toBe('툴바 칸');
    expect(keyBinds.set('use', 'KeyM')).toContain('소리');
    expect(keyBinds.get('use')).toBe(DEFAULT_BINDS.use);
  });

  it('다른 행동이 쓰던 키면 서로 바꾸고, 기본 키로 돌리기', () => {
    expect(keyBinds.set('talk', 'KeyJ')).toBeNull();
    expect(keyBinds.label('talk')).toBe('J');
    expect(keyBinds.set('use', 'KeyJ')).toBeNull();
    expect(keyBinds.get('use')).toBe('KeyJ');
    expect(keyBinds.get('talk')).toBe('Space');
    keyBinds.reset();
    expect(keyBinds.get('use')).toBe('Space');
    expect(keyBinds.get('talk')).toBe('KeyE');
  });
});

describe('키 바꾸기 안내 글', () => {
  it('키 이름 뒤 조사 대신 "키는" (Tab는 → Tab 키는)', () => {
    expect(keyBinds.set('use', 'Tab')).toBe('Tab 키는 채팅 범위 키예요.');
  });
});
