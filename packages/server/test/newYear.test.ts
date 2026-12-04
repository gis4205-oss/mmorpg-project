// 새해 첫날 인사 (shared newYear.ts): 봄 1~3일 처음 들어오면 다섯 주민의 편지, 모락의 떡국. 한 해에 한 번
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  DAYS_PER_YEAR,
  MESSAGE,
  NEW_YEAR_DAYS,
  NEW_YEAR_DISH,
  NEW_YEAR_LETTERS,
  residentById,
} from '@mmo/shared';
import { WorldClock } from '../src/worldClock.ts';
import { NEW_YEAR_RETRY } from '../src/rooms/features/residents.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2652;

describe('새해 첫날 인사', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  const clock = new WorldClock(Date.now() - 60 * 5000);

  beforeAll(async () => {
    t = await bootTestServer(PORT, { clock, saveIntervalMs: 60_000 });
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });

  it('새해 기간에 들어오면 편지 다섯 통 (떡국 한 그릇), 다시 들어와도 또 오지 않음, 기간 밖은 없음', async () => {
    const u = await t.makeUser('ny1');
    const join = async () => {
      const sdk = new Client(`http://localhost:${PORT}`);
      sdk.auth.token = u.token;
      const room: Room = await sdk.joinOrCreate('town', {});
      const notices: string[] = [];
      room.onMessage('*', () => {});
      room.onMessage(MESSAGE.notice, (m: { text: string }) => notices.push(m.text));
      room.send(MESSAGE.hello, {});
      return { room, notices };
    };
    // 첫해 봄은 새해가 아님
    const first = await join();
    await new Promise((r) => setTimeout(r, 400));
    expect(first.notices.some((n) => n.includes('새해'))).toBe(false);
    expect(await t.store.listMail(u.character.id)).toHaveLength(0);
    await first.room.leave();

    // 2년차 봄 2일
    clock.addDays(DAYS_PER_YEAR + 1 - clock.today());
    const a = await join();
    await vi.waitFor(() => expect(a.notices.some((n) => n.includes('2년차 봄'))).toBe(true));
    const mails = await t.store.listMail(u.character.id);
    expect(mails).toHaveLength(NEW_YEAR_LETTERS.length);
    expect(mails.map((m) => m.fromName).sort()).toEqual(
      NEW_YEAR_LETTERS.map((l) => residentById(l.resident)!.name).sort(),
    );
    const gift = mails.filter((m) => m.itemId);
    expect(gift).toHaveLength(1);
    expect(gift[0]).toMatchObject({ itemId: NEW_YEAR_DISH, quantity: 1, gold: 0 });
    await a.room.leave();

    const b = await join();
    await new Promise((r) => setTimeout(r, 400));
    expect(b.notices.some((n) => n.includes('새해'))).toBe(false);
    expect(await t.store.listMail(u.character.id)).toHaveLength(NEW_YEAR_LETTERS.length);
    await b.room.leave();

    // 기간이 지나면 (같은 해) 없음
    clock.addDays(DAYS_PER_YEAR + NEW_YEAR_DAYS - clock.today());
    const c = await join();
    await new Promise((r) => setTimeout(r, 400));
    expect(c.notices.some((n) => n.includes('새해'))).toBe(false);
    await c.room.leave();
    expect(await t.store.listMail(u.character.id)).toHaveLength(NEW_YEAR_LETTERS.length);
  });

  it('봄 3일에 저장이 실패해도 조금 뒤 같은 해 편지를 다시 보냄 (기간이 지나도)', async () => {
    // 다음 해 봄 3일 (마지막 날)
    const year = Math.floor(clock.today() / DAYS_PER_YEAR) + 1;
    clock.addDays(year * DAYS_PER_YEAR + NEW_YEAR_DAYS - 1 - clock.today());
    const u = await t.makeUser('ny2');
    const real = t.store.claimServerState.bind(t.store);
    let failed = 0;
    t.store.claimServerState = (async (...args: Parameters<typeof real>) => {
      if (String(args[0]).startsWith('newyear:') && failed === 0) {
        failed++;
        throw new Error('테스트: 저장 실패');
      }
      return real(...args);
    }) as typeof real;
    const ms = NEW_YEAR_RETRY.ms;
    NEW_YEAR_RETRY.ms = 300;
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const sdk = new Client(`http://localhost:${PORT}`);
      sdk.auth.token = u.token;
      const room: Room = await sdk.joinOrCreate('town', {});
      room.onMessage('*', () => {});
      room.send(MESSAGE.hello, {});
      await vi.waitFor(() => expect(failed).toBe(1));
      // 실패한 뒤 날이 바뀌어 기간이 끝나도
      clock.addDays(1);
      await vi.waitFor(async () =>
        expect(await t.store.listMail(u.character.id)).toHaveLength(NEW_YEAR_LETTERS.length),
      );
      await room.leave();
    } finally {
      t.store.claimServerState = real;
      NEW_YEAR_RETRY.ms = ms;
      errors.mockRestore();
    }
  });

  it('저장이 실패한 채 기간이 지나고 맵을 옮겨도 그 해 편지를 이어서 보냄', async () => {
    const year = Math.floor(clock.today() / DAYS_PER_YEAR) + 1;
    clock.addDays(year * DAYS_PER_YEAR + NEW_YEAR_DAYS - 1 - clock.today());
    const u = await t.makeUser('ny3');
    const real = t.store.claimServerState.bind(t.store);
    let failed = 0;
    // 첫 접속에서는 계속 실패 (다시 시도도 모두)
    t.store.claimServerState = (async (...args: Parameters<typeof real>) => {
      if (String(args[0]).startsWith('newyear:') && failed < 100) {
        failed++;
        throw new Error('테스트: 저장 실패');
      }
      return real(...args);
    }) as typeof real;
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const join = async () => {
      const sdk = new Client(`http://localhost:${PORT}`);
      sdk.auth.token = u.token;
      const room: Room = await sdk.joinOrCreate('town', {});
      room.onMessage('*', () => {});
      room.send(MESSAGE.hello, {});
      return room;
    };
    try {
      const a = await join();
      await vi.waitFor(() => expect(failed).toBeGreaterThan(0));
      await a.leave();
      // 봄 4일 (기간 밖), DB가 돌아옴 → 다시 들어오면 그 해 편지
      clock.addDays(1);
      failed = 100;
      const b = await join();
      await vi.waitFor(async () =>
        expect(await t.store.listMail(u.character.id)).toHaveLength(NEW_YEAR_LETTERS.length),
      );
      await b.leave();
    } finally {
      t.store.claimServerState = real;
      errors.mockRestore();
    }
  });
});
