import { describe, expect, it, vi } from 'vitest';
import { PAD_KEYS, STICK_DEADZONE, nearestInDirection, stickMove } from '../src/ui/gamepad.ts';
import { padKeyParts } from '../src/ui/keyGuide.ts';

describe('게임패드 스틱', () => {
  it('데드존 안은 가만히', () => {
    expect(stickMove(0.2, -0.2)).toEqual({ up: false, down: false, left: false, right: false });
    expect(Math.hypot(0.2, 0.2)).toBeLessThan(STICK_DEADZONE);
  });
  it('한쪽으로 기울이면 한 방향, 대각선은 두 방향', () => {
    expect(stickMove(0.9, 0.1)).toEqual({ up: false, down: false, left: false, right: true });
    expect(stickMove(0, -1)).toEqual({ up: true, down: false, left: false, right: false });
    expect(stickMove(-0.7, 0.7)).toEqual({ up: false, down: true, left: true, right: false });
  });
});

describe('게임패드 창 안 고르기', () => {
  const box = (id: string, x: number, y: number) => ({ id, rect: { x, y, w: 10, h: 10 } });
  // 3×2 칸: a b c / d e f
  const grid = [
    box('a', 0, 0),
    box('b', 20, 0),
    box('c', 40, 0),
    box('d', 0, 20),
    box('e', 20, 20),
    box('f', 40, 20),
  ];
  const from = (id: string) => grid.find((g) => g.id === id)!.rect;
  const others = (id: string) => grid.filter((g) => g.id !== id);
  it('그 방향으로 가장 가까운 칸, 끝이면 그대로', () => {
    expect(nearestInDirection(from('a'), others('a'), 'right')?.id).toBe('b');
    expect(nearestInDirection(from('b'), others('b'), 'down')?.id).toBe('e');
    expect(nearestInDirection(from('f'), others('f'), 'left')?.id).toBe('e');
    expect(nearestInDirection(from('c'), others('c'), 'right')).toBeNull();
  });
});

describe('키 안내 패드 버튼 그림', () => {
  it('버튼 이름만 그림으로, 나머지 글은 그대로', () => {
    expect(padKeyParts('LB / RB')).toEqual([{ btn: 'LB' }, ' / ', { btn: 'RB' }]);
    expect(padKeyParts('A')).toEqual([{ btn: 'A' }]);
    expect(padKeyParts('왼쪽 스틱·십자키')).toEqual(['왼쪽 스틱·십자키']);
    // 낱말 속 글자는 버튼이 아님
    expect(padKeyParts('XBOX')).toEqual(['XBOX']);
  });
  it('키 안내의 패드 줄은 모두 버튼 그림이나 설명', () => {
    const btns = PAD_KEYS.flatMap(([k]) => padKeyParts(k)).filter((p) => typeof p !== 'string');
    expect(btns.map((b) => (b as { btn: string }).btn)).toEqual(
      expect.arrayContaining(['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT']),
    );
  });
});

describe('게임패드: 글 칸에서 나올 때', () => {
  it('채팅에서 A를 누른 채 B로 나오면, A를 한 번 뗄 때까지 사용하지 않음', async () => {
    const { pollGamepad } = await import('../src/ui/gamepad.ts');
    const { keyBinds } = await import('../src/ui/keyBinds.ts');
    const field = {
      matches: () => true,
      closest: () => field,
      blur: () => (doc.activeElement = null),
    };
    const doc: { activeElement: unknown } = { activeElement: field };
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    const pad = { connected: true, buttons, axes: [0, 0] };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    let uses = 0;
    const off = keyBinds.onPress('use', () => uses++);
    const hooks = { bag: () => {}, slot: () => {} };
    try {
      const press = (i: number, on: boolean) => {
        buttons[i] = { pressed: on, value: on ? 1 : 0 };
      };
      press(0, true); // A (채팅 중)
      pollGamepad(hooks);
      press(1, true); // B → 글 칸에서 나옴
      pollGamepad(hooks);
      expect(doc.activeElement).toBe(null);
      press(1, false);
      pollGamepad(hooks); // A는 아직 누르고 있음
      pollGamepad(hooks);
      expect(uses).toBe(0);
      press(0, false);
      pollGamepad(hooks);
      press(0, true);
      pollGamepad(hooks);
      expect(uses).toBe(1);
    } finally {
      off();
      press0Reset(buttons);
      vi.unstubAllGlobals();
    }
  });
});

function press0Reset(buttons: { pressed: boolean; value: number }[]) {
  for (let i = 0; i < buttons.length; i++) buttons[i] = { pressed: false, value: 0 };
}
