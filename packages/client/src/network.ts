import { Client, type Room } from '@colyseus/sdk';
import { DEFAULT_SERVER_PORT, MESSAGE, ROOMS, type WelcomeMessage } from '@mmo/shared';

/** 서버 주소. 운영에서는 VITE_SERVER_URL로 지정 (예: wss://game.chillguy.co.kr) */
export function serverUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv;
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${location.hostname}:${DEFAULT_SERVER_PORT}`;
}

export interface LobbyConnection {
  room: Room;
  welcome: WelcomeMessage;
}

export async function joinLobby(): Promise<LobbyConnection> {
  const client = new Client(serverUrl());
  const room = await client.joinOrCreate(ROOMS.lobby);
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
