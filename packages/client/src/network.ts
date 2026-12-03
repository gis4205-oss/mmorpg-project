import { Client, type Room } from '@colyseus/sdk';
import {
  isOwnedMap,
  isPrivateMap,
  MESSAGE,
  type JoinOptions,
  type MapId,
  type SessionInfo,
  type WelcomeMessage,
} from '@mmo/shared';
import { gameServerUrl } from './api.ts';

let sdk: Client | null = null;

export interface MapConnection {
  room: Room;
  welcome: WelcomeMessage;
}

/** 맵 룸에 들어가기 (로그인 토큰을 함께 보냄). 맵 이동 = 이전 룸 나가기 + 이 함수 */
export async function joinMap(
  session: SessionInfo,
  map: MapId,
  from?: MapId,
  /** farm·house: 들어갈 농장·집 주인 (없으면 내 것) */
  owner?: string,
): Promise<MapConnection> {
  sdk ??= new Client(gameServerUrl());
  sdk.auth.token = session.token;
  const options: JoinOptions = {
    from,
    owner: isOwnedMap(map)
      ? (owner ?? session.accountId)
      : isPrivateMap(map)
        ? session.accountId
        : undefined,
  };
  const room = await sdk.joinOrCreate(map, options);
  // 서버가 입장 직후 보낸 메시지는 핸들러 등록 전에 버려질 수 있어서, 준비된 뒤 hello → welcome
  const welcome = await new Promise<WelcomeMessage>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('welcome message timeout')), 5000);
    room.onMessage(MESSAGE.welcome, (msg: WelcomeMessage) => {
      clearTimeout(timer);
      resolve(msg);
    });
    room.send(MESSAGE.hello);
  });
  return { room, welcome };
}

/** HUD가 읽는 연결 상태 (registry 'net') */
export interface NetStatus {
  state: 'connecting' | 'online' | 'offline' | 'lost' | 'version';
  players: number;
  db: WelcomeMessage['db'] | null;
}
