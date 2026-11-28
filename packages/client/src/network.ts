import { Client, type Room } from '@colyseus/sdk';
import {
  DEFAULT_SERVER_PORT,
  MESSAGE,
  NAME_MAX_LENGTH,
  type JoinOptions,
  type MapId,
  type WelcomeMessage,
} from '@mmo/shared';

/** 서버 주소. 운영에서는 VITE_SERVER_URL로 지정 (예: wss://game.chillguy.co.kr) */
export function serverUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv;
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${location.hostname}:${DEFAULT_SERVER_PORT}`;
}

export interface Guest {
  /** 개인 농장 주인 id (M3에서 계정 id로 바뀜) */
  id: string;
  name: string;
}

const GUEST_KEY = 'mmo.guest';

/**
 * M3(계정) 전까지 쓰는 임시 신분. 브라우저마다 저장해서 새로고침해도 같은 농장으로 감.
 * 주소 끝에 ?guest=2 처럼 붙이면 같은 브라우저에서 다른 사람으로 테스트 가능.
 */
export function guest(): Guest {
  const slot = new URLSearchParams(location.search).get('guest') ?? '';
  const key = slot ? `${GUEST_KEY}.${slot}` : GUEST_KEY;
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Guest | null;
    if (saved?.id && saved.name) return saved;
  } catch {
    // 저장소를 못 쓰면 매번 새 임시 신분
  }
  const id = crypto.randomUUID();
  const made = { id, name: `여행자${id.slice(0, 4)}`.slice(0, NAME_MAX_LENGTH) };
  try {
    localStorage.setItem(key, JSON.stringify(made));
  } catch {
    // 무시
  }
  return made;
}

let sdk: Client | null = null;

export interface MapConnection {
  room: Room;
  welcome: WelcomeMessage;
}

/** 맵 룸에 들어가기. 맵 이동 = 이전 룸 나가기 + 이 함수 */
export async function joinMap(map: MapId, from?: MapId): Promise<MapConnection> {
  sdk ??= new Client(serverUrl());
  const me = guest();
  const options: JoinOptions = { name: me.name, from, owner: map === 'farm' ? me.id : undefined };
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
