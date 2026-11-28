import { defineRoom, defineServer } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ROOMS, type WelcomeMessage } from '@mmo/shared';
import { LobbyRoom } from './rooms/LobbyRoom.ts';

export interface AppOptions {
  worldEpochMs: number;
  dbStatus: () => WelcomeMessage['db'];
}

/** 서버 구성. index.ts(실행)와 테스트가 같이 사용 */
export function createGameServer(options: AppOptions) {
  return defineServer({
    // 기본 transport는 require로 불러와서 ESM에서 실패하므로 직접 지정
    transport: new WebSocketTransport(),
    rooms: {
      [ROOMS.lobby]: defineRoom(LobbyRoom, {
        worldEpochMs: options.worldEpochMs,
        dbStatus: options.dbStatus,
      }),
    },
    express: (app) => {
      app.get('/health', (_req, res) => {
        res.json({ ok: true, db: options.dbStatus() });
      });
    },
  });
}
