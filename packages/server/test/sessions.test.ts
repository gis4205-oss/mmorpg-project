import { describe, expect, it } from 'vitest';
import { SessionRegistry, type ActiveSession } from '../src/sessions.ts';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('SessionRegistry 인계', () => {
  it('A → B → C가 빠르게 들어와도 C는 A의 저장이 끝난 뒤에 진행', async () => {
    const reg = new SessionRegistry();
    const log: string[] = [];
    let finishA!: () => void;
    const sess = (id: string, save: () => Promise<void> = async () => {}): ActiveSession => ({
      sessionId: id,
      save: async () => {
        log.push(`save ${id} 시작`);
        await save();
        log.push(`save ${id} 끝`);
      },
      kick: () => log.push(`kick ${id}`),
    });
    await reg.claim(
      'acc',
      sess('A', () => new Promise<void>((r) => (finishA = r))),
    );
    const b = reg.claim('acc', sess('B')).then(() => log.push('B 진행'));
    await tick();
    const c = reg.claim('acc', sess('C')).then(() => log.push('C 진행'));
    await tick();
    // A의 저장이 아직이면 C도 진행하지 않음
    expect(log).not.toContain('C 진행');
    finishA();
    await Promise.all([b, c]);
    expect(log.indexOf('save A 끝')).toBeLessThan(log.indexOf('C 진행'));
    expect(log).toContain('kick A');
    expect(log).toContain('kick B');
    // 마지막 접속만 살아 있음 (B는 진행해도 isActive가 false → onJoin이 멈춤)
    expect(reg.isActive('acc', 'C')).toBe(true);
    expect(reg.isActive('acc', 'B')).toBe(false);
  });

  it('저장이 실패해도 끊고 다음 인계는 이어감', async () => {
    const reg = new SessionRegistry();
    const kicked: string[] = [];
    await reg.claim('acc', {
      sessionId: 'A',
      save: () => Promise.reject(new Error('db')),
      kick: () => kicked.push('A'),
    });
    await expect(
      reg.claim('acc', { sessionId: 'B', save: async () => {}, kick: () => kicked.push('B') }),
    ).rejects.toThrow('db');
    await reg.claim('acc', { sessionId: 'C', save: async () => {}, kick: () => kicked.push('C') });
    expect(kicked).toEqual(['A', 'B']);
    expect(reg.isActive('acc', 'C')).toBe(true);
  });
});
