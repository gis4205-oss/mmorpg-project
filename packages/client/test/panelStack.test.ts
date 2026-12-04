import { afterAll, describe, expect, it, vi } from 'vitest';

// DOM 없이: 창 요소·MutationObserver·window를 흉내 냄
class FakeObserver {
  constructor(private cb: (r: { target: unknown }[]) => void) {}
  observe() {}
  fire(target: unknown) {
    this.cb([{ target }]);
  }
}
vi.stubGlobal('MutationObserver', FakeObserver);
vi.stubGlobal('window', { addEventListener: () => {} });
afterAll(() => vi.unstubAllGlobals());

const fakeEl = () => ({ isConnected: true, hidden: true, parentElement: null });

describe('창 순서 (panelStack)', () => {
  it('등록을 풀면 목록에서 빠지고, 떼어 낸 창은 다음 등록 때 버림', async () => {
    const ps = await import('../src/ui/panelStack.ts');
    const before = ps.panelCount();
    const a = fakeEl();
    const b = fakeEl();
    const offA = ps.registerPanel(a as never, () => {});
    ps.registerPanel(b as never, () => {});
    expect(ps.panelCount()).toBe(before + 2);
    offA();
    expect(ps.panelCount()).toBe(before + 1);
    // 장면이 바뀌어 DOM에서 지운 창: 다음 등록 때 정리됨 (창·닫기 함수를 붙잡지 않게)
    b.isConnected = false;
    const offC = ps.registerPanel(fakeEl() as never, () => {});
    expect(ps.panelCount()).toBe(before + 1);
    offC();
    expect(ps.panelCount()).toBe(before);
  });

  it('열린 창이 있으면 월드 입력을 막고, Esc는 맨 위 창 하나만 닫음', async () => {
    const ps = await import('../src/ui/panelStack.ts');
    const closed: string[] = [];
    const a = fakeEl();
    const b = fakeEl();
    const offA = ps.registerPanel(a as never, () => {
      a.hidden = true;
      closed.push('a');
    });
    const offB = ps.registerPanel(b as never, () => {
      b.hidden = true;
      closed.push('b');
    });
    expect(ps.panelOpen()).toBe(false);
    expect(ps.worldInputBlocked()).toBe(false);
    a.hidden = false;
    b.hidden = false;
    expect(ps.panelOpen()).toBe(true);
    expect(ps.worldInputBlocked()).toBe(true);
    expect(ps.closeTopPanel()).toBe(true);
    expect(closed).toHaveLength(1);
    expect(ps.closeTopPanel()).toBe(true);
    expect(closed.sort()).toEqual(['a', 'b']);
    expect(ps.closeTopPanel()).toBe(false);
    expect(ps.worldInputBlocked()).toBe(false);
    offA();
    offB();
  });
});
