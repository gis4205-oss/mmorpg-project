import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { MESSAGE, ROOMS, type WelcomeMessage } from '@mmo/shared';
import { createGameServer } from '../src/app.ts';

describe('LobbyRoom', () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    colyseus = await boot(
      createGameServer({ worldEpochMs: Date.now(), dbStatus: () => 'unavailable' }),
      2599,
    );
  });
  afterAll(async () => {
    await colyseus.shutdown();
  });

  it('접속하면 welcome 메시지를 받고 접속자 수가 늘어남', async () => {
    const room = await colyseus.createRoom(ROOMS.lobby, {});
    const client = await colyseus.connectTo(room);

    const welcome = await new Promise<WelcomeMessage>((resolve) => {
      client.onMessage(MESSAGE.welcome, resolve);
      client.send(MESSAGE.hello);
    });
    expect(welcome.sessionId).toBe(client.sessionId);
    expect(welcome.db).toBe('unavailable');
    expect(welcome.gameTime).toMatchObject({ year: 1, season: 'spring', day: 1, hour: 6 });

    expect(room.state.onlineCount).toBe(1);

    await client.leave();
    await vi.waitFor(() => expect(room.state.onlineCount).toBe(0));
  });

  it('/health 응답', async () => {
    const res = await colyseus.http.get('/health');
    expect(res.data).toEqual({ ok: true, db: 'unavailable' });
  });
});
