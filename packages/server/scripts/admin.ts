// 운영자 지정·해제, 운영자 목록, 운영자 기록 보기 (docs/GM_GUIDE.md)
// 사용: pnpm --silent --filter @mmo/server admin 운영자 <아이디>
// 운영(mmo-prod): docker compose run --rm -T migrate pnpm --silent --filter @mmo/server admin 운영자 <아이디>
import { randomUUID } from 'node:crypto';
import { normalizeUsername, type Role } from '@mmo/shared';
import { createDb } from '../src/db.ts';
import { PrismaStore } from '../src/prismaStore.ts';
import { describeAction } from '../src/admin/service.ts';

const USAGE = [
  '사용법: pnpm --silent --filter @mmo/server admin <명령>',
  '  운영자 <아이디>   (grant)   운영자로 지정',
  '  해제 <아이디>     (revoke)  운영자 역할 빼기',
  '  목록              (list)    운영자 계정 목록',
  '  기록 [개수]       (log)     최근 운영자 기록 (기본 20개)',
].join('\n');

const COMMANDS: Record<string, 'grant' | 'revoke' | 'list' | 'log'> = {
  운영자: 'grant',
  grant: 'grant',
  해제: 'revoke',
  revoke: 'revoke',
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
if ((cmd === 'grant' || cmd === 'revoke') && !arg) {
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
  if (cmd === 'grant' || cmd === 'revoke') {
    code = await setRole(cmd === 'grant' ? 'gm' : 'player', arg!);
  } else if (cmd === 'list') {
    const gms = await db.account.findMany({
      where: { role: 'gm' },
      orderBy: { username: 'asc' },
      select: { username: true, character: { select: { name: true } } },
    });
    if (gms.length === 0) console.log('운영자 계정이 없어요.');
    else {
      console.log(`운영자 ${gms.length}명`);
      for (const g of gms) console.log(`· ${g.username} — ${g.character?.name ?? '(캐릭터 없음)'}`);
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
    console.log(`${who}은(는) 이미 ${role === 'gm' ? '운영자예요' : '운영자가 아니에요'}.`);
    return 0;
  }
  await store.setRole(account.id, role);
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
    role === 'gm'
      ? `#${id} ${who}을(를) 운영자로 지정했어요. 다음 명령부터 바로 적용돼요.`
      : `#${id} ${who}의 운영자 역할을 뺐어요.`,
  );
  return 0;
}
