import { defineRoom, defineServer } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { createMapRoom, type ServerContext } from './rooms/MapRoom.ts';

export type AppOptions = ServerContext;

/** 서버 구성. index.ts(실행)와 테스트가 같이 사용 */
export function createGameServer(options: AppOptions) {
  return defineServer({
    // 기본 transport는 require로 불러와서 ESM에서 실패하므로 직접 지정
    transport: new WebSocketTransport(),
    rooms: {
      // 룸 이름 = 맵 id. town은 모두 함께, farm은 주인(owner)마다 따로
      town: defineRoom(createMapRoom('town', options)),
      farm: defineRoom(createMapRoom('farm', options)).filterBy(['owner']),
    },
    express: (app) => {
      app.get('/health', (_req, res) => {
        res.json({ ok: true, db: options.dbStatus() });
      });
    },
  });
}
