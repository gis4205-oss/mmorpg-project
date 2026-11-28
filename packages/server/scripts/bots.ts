// 테스트 봇: 서버에 여러 명을 접속시켜 이리저리 걷게 함 (부하 확인용)
// 사용: pnpm --filter @mmo/server bots [봇 수=30] [맵=town] [초=60]
// 봇도 사람처럼 가입·로그인해서 토큰으로 들어가고, 이동 입력만 보냄
// (계정 bot01… / 비밀번호 botpassword — 개발 서버에서만 쓰세요)
import { Client } from '@colyseus/sdk';
import {
  DEFAULT_SERVER_PORT,
  MESSAGE,
  TICK_MS,
  encodeInput,
  isMapId,
  type MoveMessage,
  type SessionInfo,
} from '@mmo/shared';

const count = Number(process.argv[2] ?? 30);
const map = process.argv[3] ?? 'town';
const seconds = Number(process.argv[4] ?? 60);
const url = process.env.SERVER_URL ?? `http://localhost:${DEFAULT_SERVER_PORT}`;
if (!isMapId(map)) throw new Error(`알 수 없는 맵: ${map}`);
// 운영처럼 /ws 뒤에 있으면 API는 그 앞 주소 (예: SERVER_URL=https://game.chillguy.co.kr/ws)
const apiBase = url.replace(/^ws/, 'http').replace(/\/ws\/?$/, '');

const DIRS = [
  { up: true },
  { down: true },
  { left: true },
  { right: true },
  { up: true, left: true },
  { up: true, right: true },
  { down: true, left: true },
  { down: true, right: true },
  {},
  {},
];
const none = { up: false, down: false, left: false, right: false };

async function post<T>(path: string, body: unknown, token?: string) {
  const res = await fetch(`${apiBase}/api${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as T };
}

/** 봇 계정 준비: 가입(이미 있으면 로그인) → 캐릭터가 없으면 만들기 */
async function botSession(i: number): Promise<SessionInfo> {
  const no = String(i + 1).padStart(2, '0');
  const creds = { username: `bot${no}`, password: 'botpassword' };
  let r = await post<SessionInfo>('/signup', creds);
  if (r.status === 409) r = await post<SessionInfo>('/login', creds);
  if (r.status >= 400) throw new Error(`bot${no} 로그인 실패: ${JSON.stringify(r.data)}`);
  if (!r.data.character) await post('/character', { name: `봇${no}`, look: i % 4 }, r.data.token);
  return r.data;
}

async function bot(i: number) {
  const session = await botSession(i);
  const client = new Client(url);
  client.auth.token = session.token;
  const room = await client.joinOrCreate(map, {
    owner: map === 'farm' ? session.accountId : undefined,
  });
  let seq = 0;
  let input = 0;
  let changeAt = 0;
  const timer = setInterval(() => {
    const now = Date.now();
    if (now >= changeAt) {
      input = encodeInput({ ...none, ...DIRS[Math.floor(Math.random() * DIRS.length)] });
      changeAt = now + 500 + Math.random() * 2000;
    }
    room.send(MESSAGE.move, { seq: ++seq, input } satisfies MoveMessage);
  }, TICK_MS);
  return async () => {
    clearInterval(timer);
    await room.leave();
  };
}

const stops: Array<() => Promise<void>> = [];
for (let i = 0; i < count; i++) {
  stops.push(await bot(i));
  await new Promise((r) => setTimeout(r, 30));
}
console.log(`봇 ${count}개가 ${map}에 접속 (${seconds}초 동안). Ctrl+C로 중단`);

const cpu0 = process.cpuUsage();
const t0 = Date.now();
const end = async () => {
  const cpu = process.cpuUsage(cpu0);
  const pct = ((cpu.user + cpu.system) / 1000 / (Date.now() - t0)) * 100;
  console.log(`봇 프로세스 CPU 평균 ${pct.toFixed(1)}%`);
  await Promise.all(stops.map((s) => s()));
  process.exit(0);
};
setTimeout(end, seconds * 1000);
process.on('SIGINT', end);
