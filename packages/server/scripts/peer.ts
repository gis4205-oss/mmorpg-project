// 소셜 기능 수동 확인용 상대 플레이어 (개발 서버 전용).
// 사용: pnpm --filter @mmo/server peer <상대 이름>
// 마을에 들어가 근처 채팅·이모트·귓속말을 보내고, 상대를 친구로 추가하고, 거래를 신청한 뒤
// 상대가 확인하면 따라서 확인함. 받은 메시지는 모두 출력
import { Client } from '@colyseus/sdk';
import {
  DEFAULT_SERVER_PORT,
  MESSAGE,
  type SessionInfo,
  type TradeStateMessage,
} from '@mmo/shared';

const target = process.argv[2] ?? '';
const url = process.env.SERVER_URL ?? `http://localhost:${DEFAULT_SERVER_PORT}`;
const USER = 'peer01';
const PASS = 'botpassword';

async function post<T>(
  path: string,
  body: unknown,
  token?: string,
): Promise<{ status: number; data: T }> {
  const res = await fetch(`${url}/api${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as T };
}

let login = await post<SessionInfo>('/login', { username: USER, password: PASS });
if (login.status !== 200)
  login = await post<SessionInfo>('/signup', { username: USER, password: PASS });
let session = login.data;
if (!session.character) {
  await post('/character', { name: '이웃테스트', look: 1 }, session.token);
  session = (await post<SessionInfo>('/login', { username: USER, password: PASS })).data;
}
const sdk = new Client(url);
sdk.auth.token = session.token;
const room = await sdk.joinOrCreate('town', {});
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);
for (const type of Object.values(MESSAGE)) {
  if (type === MESSAGE.tradeState) continue;
  room.onMessage(type, (m: unknown) => log('←', type, JSON.stringify(m)));
}
let confirmed = false;
room.onMessage(MESSAGE.tradeState, (m: TradeStateMessage) => {
  log('← tradeState', JSON.stringify(m));
  if (m.mine.items.length === 0 && !m.myConfirm) {
    room.send(MESSAGE.tradeOffer, { items: [{ itemId: 'spinach_seed', quantity: 3 }], gold: 10 });
  } else if (m.theirConfirm && !m.myConfirm && !confirmed) {
    confirmed = true;
    room.send(MESSAGE.tradeConfirm);
  }
  if (!m.theirConfirm) confirmed = false;
});
room.send(MESSAGE.hello);
room.send(MESSAGE.inventory);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);

const findTarget = () => {
  let id = '';
  (room.state as { players: Map<string, { name: string }> }).players.forEach((p, k) => {
    if (p.name === target) id = k;
  });
  return id;
};
log('→ near chat');
room.send(MESSAGE.chat, { channel: 'near', text: '안녕하세요! 근처 채팅 테스트예요' });
await sleep(1200);
room.send(MESSAGE.emote, { id: 'heart' });
await sleep(1200);
room.send(MESSAGE.chat, { channel: 'all', text: '전체 채팅도 보이나요?' });
await sleep(800);
if (target) {
  room.send(MESSAGE.chat, { channel: 'whisper', to: target, text: '이건 귓속말이에요' });
  room.send(MESSAGE.friendAdd, { name: target });
  await sleep(1500);
  const id = findTarget();
  log('target session', id || '(같은 맵에 없음)');
  if (id) room.send(MESSAGE.tradeRequest, { target: id });
}
await sleep(Number(process.env.STAY_MS ?? 120_000));
await room.leave();
process.exit(0);
