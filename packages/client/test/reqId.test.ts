import { describe, expect, it } from 'vitest';
import { newReqId } from '../src/reqId.ts';

describe('요청 번호', () => {
  it('보안 컨텍스트가 아니어도(crypto.randomUUID 없음) 만들 수 있음', () => {
    const original = crypto.randomUUID;
    // http://192.168.x.x 처럼 randomUUID가 없는 상황
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      const ids = new Set(Array.from({ length: 200 }, () => newReqId()));
      expect(ids.size).toBe(200);
      for (const id of ids) expect(id).toMatch(/^[0-9a-f]{24}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
