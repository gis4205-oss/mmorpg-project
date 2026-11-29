import { describe, expect, it } from 'vitest';
import { LoginLimiter } from '../src/auth/limiter.ts';

describe('LoginLimiter', () => {
  const make = () => {
    let now = 0;
    const limiter = new LoginLimiter({
      maxFailures: 5,
      windowMs: 15 * 60_000,
      lockMs: 60_000,
      now: () => now,
    });
    return { limiter, advance: (ms: number) => (now += ms) };
  };

  it('4번 실패까지는 괜찮고, 5번째에 1분 잠김', () => {
    const { limiter } = make();
    for (let i = 0; i < 4; i++) limiter.recordFailure('1.2.3.4');
    expect(limiter.lockedFor('1.2.3.4')).toBe(0);
    limiter.recordFailure('1.2.3.4');
    expect(limiter.lockedFor('1.2.3.4')).toBe(60_000);
  });

  it('잠금은 시간이 지나면 풀림', () => {
    const { limiter, advance } = make();
    for (let i = 0; i < 5; i++) limiter.recordFailure('ip');
    advance(59_999);
    expect(limiter.lockedFor('ip')).toBe(1);
    advance(1);
    expect(limiter.lockedFor('ip')).toBe(0);
  });

  it('다른 IP는 영향 없음', () => {
    const { limiter } = make();
    for (let i = 0; i < 5; i++) limiter.recordFailure('a');
    expect(limiter.lockedFor('b')).toBe(0);
  });

  it('성공하면 실패 기록 초기화', () => {
    const { limiter } = make();
    for (let i = 0; i < 4; i++) limiter.recordFailure('ip');
    limiter.recordSuccess('ip');
    limiter.recordFailure('ip');
    expect(limiter.lockedFor('ip')).toBe(0);
  });

  it('15분이 지난 실패는 세지 않음', () => {
    const { limiter, advance } = make();
    for (let i = 0; i < 4; i++) limiter.recordFailure('ip');
    advance(15 * 60_000);
    limiter.recordFailure('ip');
    expect(limiter.lockedFor('ip')).toBe(0);
  });
});
