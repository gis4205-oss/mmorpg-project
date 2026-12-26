// 운영자 지정·해제, 운영자 목록, 운영자 기록 보기 (docs/GM_GUIDE.md)
// 사용: pnpm --silent --filter @mmo/server admin 운영자 <아이디>
// 운영(mmo-prod): docker compose run --rm -T migrate pnpm --silent --filter @mmo/server admin 운영자 <아이디>
import { randomUUID } from 'node:crypto';
import { normalizeUsername, ROLE_LABEL, type Role } from '@mmo/shared';
import { createDb } from '../src/db.ts';
import { PrismaStore } from '../src/prismaStore.ts';
import { describeAction } from '../src/admin/service.ts';

const USAGE = [
  '사용법: pnpm --silent --filter @mmo/server admin <명령>',
  '  운영자 <아이디>   (grant)   운영자 페이지 전용 계정으로 지정 (게임 캐릭터가 없는 계정)',
  '  게임운영자 <아이디> (play)  게임 안 운영자로 지정 (운영자 페이지에서 운영 모드를 켜 준 동안만 명령)',
  '  해제 <아이디>     (revoke)  운영자 역할 빼기',
  '  (역할을 바꾸면 그 계정의 로그인도 모두 끊김)',
  '  로그아웃 <아이디> (logout)  그 계정의 로그인 토큰을 모두 무효로 (비밀번호가 새었을 때)',
  '  목록              (list)    운영자 계정 목록',
  '  기록 [개수]       (log)     최근 운영자 기록 (기본 20개)',
].join('\n');

const COMMANDS: Record<string, 'grant' | 'play' | 'revoke' | 'logout' | 'list' | 'log'> = {
  운영자: 'grant',
  grant: 'grant',
  게임운영자: 'play',
  play: 'play',
  해제: 'revoke',
  revoke: 'revoke',
  로그아웃: 'logout',
  logout: 'logout',
  목록: 'list',
  list: 'list',
  기록: 'log',
  log: 'log',
};

const [cmdArg, arg] = process.argv.slice(2);
const cmd = cmdArg ? COMMANDS[cmdArg.toLowerCase()] : undefined;
if (!cmd) {
  if (cmdArg) console.error(`모르는 명령이에요: ${cmdArg}\n`);
  console.error(USAGE);
  process.exit(1);
}
if (['grant', 'play', 'revoke', 'logout'].includes(cmd) && !arg) {
  console.error('아이디를 적어 주세요.\n');
  console.error(USAGE);
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL이 필요해요 (.env 또는 환경 변수)');
  process.exit(1);
}

const db = createDb(url);
const store = new PrismaStore(db);
let code = 0;
try {
  if (cmd === 'grant' || cmd === 'play' || cmd === 'revoke') {
    code = await setRole(cmd === 'grant' ? 'gm' : cmd === 'play' ? 'gmplay' : 'player', arg!);
  } else if (cmd === 'logout') {
    code = await logout(arg!);
  } else if (cmd === 'list') {
    const gms = await db.account.findMany({
      where: { role: { in: ['gm', 'gmplay'] } },
      orderBy: [{ role: 'asc' }, { username: 'asc' }],
      select: { username: true, role: true, character: { select: { name: true } } },
    });
    if (gms.length === 0) console.log('운영자 계정이 없어요.');
    else {
      console.log(`운영자 ${gms.length}명`);
      for (const g of gms) {
        const warn =
          g.role === 'gm' && g.character
            ? ' ※ 캐릭터가 있어 운영 서버의 운영자 페이지에는 못 들어가요'
            : '';
        console.log(
          `· ${g.username} — ${g.character?.name ?? '(캐릭터 없음)'} · ${ROLE_LABEL[g.role as Role]}${warn}`,
        );
      }
    }
  } else {
    const n = arg ? Number(arg) : 20;
    if (!Number.isInteger(n) || n < 1) {
      console.error(`개수는 숫자로 적어 주세요: ${arg}`);
      code = 1;
    } else {
      const rows = await store.listAdminActions(Math.min(n, 200));
      if (rows.length === 0) console.log('운영자 기록이 없어요.');
      for (const r of rows) {
        const role = r.action === 'role' ? (r.params as { role?: string }).role : undefined;
        console.log(`${describeAction(r)}${role ? ` → ${role}` : ''} · ${r.source}`);
      }
    }
  }
} finally {
  await db.$disconnect();
}
process.exit(code);

/** 그 계정의 로그인 토큰을 모두 무효로 (다음 요청부터 다시 로그인) */
async function logout(rawUsername: string): Promise<number> {
  const username = normalizeUsername(rawUsername);
  const account = await store.findAccountByUsername(username);
  if (!account) {
    console.error(`'${username}' 아이디의 계정이 없어요.`);
    return 1;
  }
  await store.bumpTokenVersion(account.id);
  const character = await store.findCharacterByAccount(account.id);
  const id = await store.addAdminAction({
    actorAccountId: 'cli',
    actorName: 'cli',
    source: 'cli',
    action: 'logout',
    targetAccountId: account.id,
    targetName: character?.name ?? username,
    params: {},
    reason: '명령줄',
    requestId: randomUUID(),
    result: 'ok',
  });
  console.log(
    `#${id} ${username}의 로그인을 모두 끊었어요. 접속 중이면 다음 맵 이동·재접속부터 다시 로그인해야 해요.`,
  );
  return 0;
}

async function setRole(role: Role, rawUsername: string): Promise<number> {
  const username = normalizeUsername(rawUsername);
  const account = await store.findAccountByUsername(username);
  if (!account) {
    console.error(`'${username}' 아이디의 계정이 없어요. 먼저 게임에서 가입해 주세요.`);
    return 1;
  }
  const before = account.role ?? 'player';
  const character = await store.findCharacterByAccount(account.id);
  const who = character ? `${username} (${character.name})` : username;
  if (before === role) {
    console.log(`${who}은(는) 이미 ${ROLE_LABEL[role]}예요.`);
    return 0;
  }
  // 개발 서버에서는 게임도 하는 계정이 운영자 페이지에 들어갈 수 있음 (서버의 DEV_COMMANDS와 같은 규칙)
  const dev = process.env.DEV_COMMANDS
    ? process.env.DEV_COMMANDS === '1'
    : process.env.NODE_ENV !== 'production';
  if (role === 'gm' && character && dev)
    console.log(
      `※ ${who}은(는) 게임 캐릭터가 있어 개발 서버의 운영자 페이지에만 들어갈 수 있어요.`,
    );
  else if (role === 'gm' && character) {
    console.error(
      `${who}은(는) 게임 캐릭터가 있어요. 운영자 페이지는 캐릭터를 만들지 않은 계정으로만 들어가요.\n` +
        '새로 가입한 뒤 캐릭터를 만들지 말고 그 아이디로 지정해 주세요. 이 계정은 "게임운영자"로 지정할 수 있어요.',
    );
    return 1;
  }
  if (role === 'gmplay' && !character) {
    console.error(`${who}은(는) 게임 캐릭터가 없어요. 게임에서 캐릭터를 만든 뒤에 지정해 주세요.`);
    return 1;
  }
  // 이미 받은 토큰(관리 페이지·게임)도 한 번에 모두 무효: 뺀 사람이 남은 토큰을 쓰지 못하게, 새로 받은 사람은 다시 로그인
  await store.setRole(account.id, role, true);
  const id = await store.addAdminAction({
    actorAccountId: 'cli',
    actorName: 'cli',
    source: 'cli',
    action: 'role',
    targetAccountId: account.id,
    targetName: character?.name ?? username,
    params: { role },
    before: { role: before },
    after: { role },
    reason: '명령줄',
    requestId: randomUUID(),
    result: 'ok',
  });
  console.log(
    role === 'player'
      ? `#${id} ${who}의 운영자 역할을 뺐어요.`
      : `#${id} ${who}을(를) ${ROLE_LABEL[role]}(으)로 지정했어요. 다시 로그인하면 적용돼요.`,
  );
  return 0;
}
