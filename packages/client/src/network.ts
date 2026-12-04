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

/** 룸에 들어간 뒤 welcome을 기다리는 시간 */
const WELCOME_TIMEOUT_MS = 5000;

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
  try {
    const welcome = await waitWelcome(room);
    return { room, welcome };
  } catch (err) {
    // welcome이 오지 않으면 들어간 룸도 나감 (화면은 오프라인인데 연결이 남아 있던 것)
    muteRoom(room);
    void room.leave();
    throw err;
  }
}

/**
 * 떠나는 룸의 받기를 모두 끊음 (leave가 끝나기 전에 온 메시지·상태가 새 맵에 적용되지 않게).
 * removeAllListeners는 SDK가 만들 때 건 정리(상태 해석기 풀기)까지 지워서 다시 걸어 둠
 */
export function muteRoom(room: Room) {
  room.removeAllListeners();
  room.onLeave(() => (room as unknown as { destroy(): void }).destroy());
}

/** hello를 보내고 welcome을 기다림. 시간 초과·연결 끊김이면 실패, 어느 쪽이든 임시 받기는 풂 */
function waitWelcome(room: Room, ms = WELCOME_TIMEOUT_MS): Promise<WelcomeMessage> {
  return new Promise<WelcomeMessage>((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      offWelcome();
      room.onLeave.remove(onLeave);
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error('welcome message timeout'))), ms);
    const offWelcome = room.onMessage(MESSAGE.welcome, (msg: WelcomeMessage) =>
      finish(() => resolve(msg)),
    );
    const onLeave = (code: number) =>
      finish(() => reject(new Error(`room left before welcome (${code})`)));
    room.onLeave(onLeave);
    room.send(MESSAGE.hello);
  });
}

/** HUD가 읽는 연결 상태 (registry 'net') */
export interface NetStatus {
  state: 'connecting' | 'online' | 'offline' | 'lost' | 'version';
  players: number;
  db: WelcomeMessage['db'] | null;
}
