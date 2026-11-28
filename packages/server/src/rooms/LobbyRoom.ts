import { Room, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import { MESSAGE, PROTOCOL_VERSION, toGameTime, type WelcomeMessage } from '@mmo/shared';

export const LobbyState = schema(
  {
    onlineCount: t.number(),
  },
  'LobbyState',
);
export type LobbyState = InstanceType<typeof LobbyState>;

export interface LobbyOptions {
  worldEpochMs: number;
  dbStatus: () => WelcomeMessage['db'];
}

/** M0 연결 확인용 룸. hello를 받으면 서버 시간·DB 상태를 알려 줌 */
export class LobbyRoom extends Room<{ state: LobbyState }> {
  override maxClients = 100;
  override state = new LobbyState();
  private options!: LobbyOptions;

  override onCreate(options: LobbyOptions) {
    this.options = options;
    this.state.onlineCount = 0;
    this.onMessage(MESSAGE.hello, (client) => {
      client.send(MESSAGE.welcome, this.welcomeFor(client));
    });
  }

  override onJoin() {
    this.state.onlineCount += 1;
  }

  override onLeave() {
    this.state.onlineCount -= 1;
  }

  private welcomeFor(client: Client): WelcomeMessage {
    const now = Date.now();
    return {
      protocolVersion: PROTOCOL_VERSION,
      sessionId: client.sessionId,
      serverTimeMs: now,
      worldEpochMs: this.options.worldEpochMs,
      gameTime: toGameTime(now, this.options.worldEpochMs),
      db: this.options.dbStatus(),
    };
  }
}
