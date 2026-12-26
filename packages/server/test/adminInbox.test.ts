import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildInbox,
  goldSurges,
  serverHealth,
  SURGE_MIN,
  type InboxInput,
} from '../src/admin/inbox.ts';
import {
  buildTimeline,
  goldRows,
  GROUP_MS,
  kstDayRange,
  MOVE_MS,
  visitRows,
} from '../src/admin/timeline.ts';
import { VISIT_KEEP_MS, VISIT_MAX, VISIT_STATE_KEY, VisitLog } from '../src/admin/visitLog.ts';
import { MemoryStore, type GoldLogRow, type ReportRecord } from '../src/store.ts';
import { itemById } from '@mmo/shared';
import { bootTestServer } from './helpers.ts';
import { Client } from '@colyseus/sdk';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-26T12:00:00+09:00');

const calm = (over: Partial<InboxInput> = {}): InboxInput => ({
  now: NOW,
  reports: [],
  lastBackupAt: new Date(NOW - 8 * HOUR).toISOString(),
  db: { pingMs: 2 },
  errors: { count: 0, last: '', lastAt: 0 },
  stats: [],
  gains: [],
  economyWarnings: [],
  feedback: [],
  logins: [],
  maintenanceAt: null,
  failed: [],
  ...over,
});
const report = (id: number, targetName: string): ReportRecord => ({
  id,
  reporterName: 'a',
  targetName,
  reason: '욕설',
  createdAt: new Date(NOW - 3 * HOUR),
  status: 'open',
  handledBy: null,
  handledAt: null,
  note: null,
});

describe('먼저 볼 것', () => {
  it('아무 일 없으면 비어 있음', () => {
    expect(buildInbox(calm())).toEqual([]);
    expect(serverHealth([])).toBe('good');
  });

  it('급한 것부터: 신고·늦은 백업 → 살펴볼 것 → 알림', () => {
    const items = buildInbox(
      calm({
        reports: [report(1, '도토리'), report(2, '도토리'), report(3, '새벽')],
        lastBackupAt: new Date(NOW - 27 * HOUR).toISOString(),
        errors: { count: 2, last: 'boom', lastAt: NOW - HOUR },
        maintenanceAt: NOW + HOUR,
      }),
    );
    expect(items.map((i) => i.kind)).toEqual(['report', 'backup', 'error', 'maintenance']);
    expect(items[0]).toMatchObject({ level: 'bad', title: '새 신고 3건', tab: 'reports' });
    expect(items[0]!.text).toBe('여러 번 신고된 사람: 도토리 2건');
    expect(serverHealth(items)).toBe('watch');
  });

  it('DB가 대답하지 않으면 서버 상태가 나쁨', () => {
    const items = buildInbox(calm({ db: null }));
    expect(items[0]!.kind).toBe('db');
    expect(serverHealth(items)).toBe('bad');
  });

  it('읽지 못한 것은 "없음"이 아니라 확인하지 못했다고 알림', () => {
    const items = buildInbox(calm({ lastBackupAt: undefined, failed: ['백업', '골드'] }));
    expect(items.map((i) => i.kind)).toEqual(['unknown']);
    expect(items[0]!.text).toContain('백업·골드');
    expect(serverHealth(items)).toBe('watch');
  });

  it('하루가 지난 오류와 지나간 점검은 알리지 않음', () => {
    expect(
      buildInbox(
        calm({
          errors: { count: 1, last: 'x', lastAt: NOW - 25 * HOUR },
          maintenanceAt: NOW - HOUR,
        }),
      ),
    ).toEqual([]);
  });

  it('잠깐 튄 지연은 넘기고, 5분 내내 밀리면 알림', () => {
    const lag = (...v: number[]) => v.map((lagP99Ms) => ({ lagP99Ms }));
    expect(buildInbox(calm({ stats: lag(12, 12, 900, 12, 12) }))).toEqual([]);
    expect(buildInbox(calm({ stats: lag(80, 90, 85, 90, 95) }))[0]!.kind).toBe('lag');
  });

  it('갑자기 번 골드: 기준 금액과 평소의 배수를 모두 넘어야', () => {
    const gain = (name: string, recent: number, before: number) => ({
      name,
      recent,
      before,
      topReason: 'sell',
    });
    const out = goldSurges([
      gain('적게', SURGE_MIN - 1, 0),
      gain('늘', SURGE_MIN * 2, SURGE_MIN * 2 * 7),
      gain('처음', SURGE_MIN, 0),
      gain('갑자기', SURGE_MIN * 2, 7000),
    ]);
    expect(out.map((x) => x.name)).toEqual(['갑자기', '처음']);
    expect(out[0]!.times).toBe(60);
    expect(buildInbox(calm({ gains: [gain('갑자기', SURGE_MIN * 2, 7000)] }))[0]).toMatchObject({
      target: '갑자기',
      reason: 'sell',
    });
  });
});

describe('접속 기록', () => {
  it('저장했다가 다시 켜면 이어지고, 켠 때를 적음', async () => {
    const store = new MemoryStore();
    let now = NOW;
    const a = new VisitLog(store, () => now);
    await a.load();
    a.enter('acc', '마을 광장');
    now += 1000;
    a.leave('acc');
    a.enter('other', '바람숲');
    await a.stop();
    now += 1000;
    const b = new VisitLog(store, () => now);
    await b.load();
    expect(b.of('acc').map((r) => r.k)).toEqual(['boot', 'in', 'out', 'boot']);
    expect(b.since()).toBe(NOW);
  });

  it('읽기 전에는 저장하지 않아 옛 기록을 덮어쓰지 않음', async () => {
    const store = new MemoryStore();
    await store.setServerState(VISIT_STATE_KEY, [{ t: NOW - 1, k: 'in', a: 'acc', w: '마을' }]);
    const log = new VisitLog(store, () => NOW);
    log.enter('acc', '바람숲');
    await log.flush();
    expect(await store.getServerState(VISIT_STATE_KEY)).toHaveLength(1);
    await log.stop();
    expect(await store.getServerState(VISIT_STATE_KEY)).toHaveLength(3);
  });

  it('읽는 중에 겹쳐 불러도 옛 기록을 한 번만 붙이고, 실패하면 다시 읽음', async () => {
    const store = new MemoryStore();
    await store.setServerState(VISIT_STATE_KEY, [{ t: NOW - 1, k: 'in', a: 'acc', w: '마을' }]);
    const log = new VisitLog(store, () => NOW);
    await Promise.all([log.load(), log.stop(), log.load()]);
    expect(log.of('acc').map((r) => r.k)).toEqual(['in', 'boot']);
    expect(await store.getServerState(VISIT_STATE_KEY)).toHaveLength(2);
    let broken = true;
    const flaky = new VisitLog(
      {
        getServerState: (k) => (broken ? Promise.reject(new Error('x')) : store.getServerState(k)),
        setServerState: (k, v) => store.setServerState(k, v),
      },
      () => NOW,
    );
    await expect(flaky.load()).rejects.toThrow('x');
    broken = false;
    await flaky.load();
    expect(flaky.of('acc')).toHaveLength(3);
  });

  it('새 접속이 없어도 14일이 지나면 DB에서도 지움', async () => {
    const store = new MemoryStore();
    let now = NOW;
    const log = new VisitLog(store, () => now);
    await log.load();
    log.enter('acc', '마을');
    await log.flush();
    now += VISIT_KEEP_MS + 1;
    expect(log.of('acc')).toEqual([]);
    await log.flush();
    expect(await store.getServerState(VISIT_STATE_KEY)).toEqual([]);
  });

  it('망가진 값은 버리고, 오래된 것·너무 많은 것은 앞부터 지움', async () => {
    const store = new MemoryStore();
    await store.setServerState(VISIT_STATE_KEY, [
      null,
      { t: 'x', k: 'in', a: 'acc' },
      { t: NOW - VISIT_KEEP_MS - 1, k: 'in', a: 'acc', w: '옛날' },
      { t: NOW - 5, k: 'in', a: 'acc', w: '요즘' },
    ]);
    const log = new VisitLog(store, () => NOW);
    await log.load();
    expect(log.of('acc').map((r) => r.w)).toEqual(['요즘', undefined]);
    for (let i = 0; i < VISIT_MAX + 10; i++) log.leave('acc');
    expect(log.of('acc')).toHaveLength(VISIT_MAX);
  });
});

describe('한 사람의 하루', () => {
  const day = kstDayRange('2026-12-26')!;
  const at = (min: number) => day.from + min * 60_000;

  it('날짜는 한국 시각 하루, 없는 날짜는 거절', () => {
    expect(new Date(day.from).toISOString()).toBe('2026-12-25T15:00:00.000Z');
    expect(day.to - day.from).toBe(24 * HOUR);
    for (const bad of ['', '2026-2-1', '2026-02-31', "2026-12-26' or 1=1"])
      expect(kstDayRange(bad)).toBeNull();
  });

  it('바로 다시 들어오면 이동, 늦으면 나감 뒤 접속, 서버가 꺼지면 끊김', () => {
    const rows = visitRows(
      [
        { t: at(-10), k: 'in', a: 'x', w: '내 농장' },
        { t: at(-1), k: 'out', a: 'x' },
        { t: at(10), k: 'in', a: 'x', w: '마을 광장' },
        { t: at(20), k: 'out', a: 'x' },
        { t: at(20) + MOVE_MS, k: 'in', a: 'x', w: '바람숲' },
        { t: at(30), k: 'boot' },
        { t: at(31), k: 'in', a: 'x', w: '바람숲' },
        { t: at(40), k: 'out', a: 'x' },
      ],
      day.from,
      day.to,
    );
    expect(rows.map((r) => r.text)).toEqual([
      '접속 · 마을 광장',
      '이동 · 바람숲',
      '서버가 다시 켜짐 — 바람숲에서 접속이 끊김',
      '접속 · 바람숲',
      '나감 · 바람숲',
    ]);
    expect(rows[2]!.alert).toBe(true);
  });

  it('밀려난 접속(나감 없이 다시 들어옴)은 다시 이어짐', () => {
    const rows = visitRows(
      [
        { t: at(1), k: 'in', a: 'x', w: '마을 광장' },
        { t: at(5), k: 'in', a: 'x', w: '마을 광장' },
      ],
      day.from,
      day.to,
    );
    expect(rows.map((r) => r.text)).toEqual(['접속 · 마을 광장', '다시 이어짐 · 마을 광장']);
  });

  it('이어진 같은 이유의 골드는 한 줄, 다른 이유·늦은 것·반대 방향은 따로', () => {
    const log = (id: number, t: number, reason: string, delta: number): GoldLogRow => ({
      id,
      at: new Date(t),
      reason: reason as GoldLogRow['reason'],
      delta,
      balance: 100 + id,
    });
    const rows = goldRows([
      log(2, at(1), 'sell', 20),
      log(1, at(0), 'sell', 10),
      log(3, at(2), 'buy', -5),
      log(4, at(3), 'sell', 1),
      log(5, at(3) + GROUP_MS + 1, 'sell', 2),
    ]);
    expect(rows.map((r) => [r.gold!.reason, r.gold!.delta, r.gold!.count])).toEqual([
      ['sell', 30, 2],
      ['buy', -5, 1],
      ['sell', 1, 1],
      ['sell', 2, 1],
    ]);
    expect(rows[0]).toMatchObject({ at: at(0), gold: { balance: 102 } });
  });

  it('사이에 다른 일(신고)이 있으면 그 앞뒤를 묶지 않음', () => {
    const log = (id: number, min: number): GoldLogRow => ({
      id,
      at: new Date(at(min)),
      reason: 'sell',
      delta: 6000,
      balance: 6000 * id,
    });
    const rows = buildTimeline(
      '도토리',
      day,
      {
        gold: [log(1, 0), log(2, 4), log(3, 8), log(4, 12)],
        goldCut: false,
        mails: [],
        reports: [{ ...report(1, '도토리'), createdAt: new Date(at(6)) }],
        actions: [],
        snapshots: [],
        feedback: [],
      },
      [],
      () => '',
    );
    expect(rows.map((r) => [r.kind, r.gold?.delta, r.gold?.until])).toEqual([
      ['gold', 12000, at(4)],
      ['report', undefined, undefined],
      ['gold', 12000, at(12)],
    ]);
  });

  it('판 물건은 이름으로 더하고, 거래 글은 이름만 바꿔 그대로', () => {
    const wood = itemById('wood')!.name;
    const row = (id: number, reason: 'sell' | 'trade', detail: string): GoldLogRow => ({
      id,
      at: new Date(at(id)),
      reason,
      delta: 1,
      balance: 1,
      detail,
    });
    const rows = goldRows([
      row(1, 'sell', 'wood x3 @5 +1'),
      row(2, 'sell', 'wood x2'),
      row(3, 'trade', '준 것 wood x3, 받은 것 wood x1'),
    ]);
    expect(rows.map((r) => r.gold!.detail)).toEqual([
      `${wood} ×5`,
      `준 것 ${wood} ×3, 받은 것 ${wood} ×1`,
    ]);
  });

  it('편지의 글은 보여 주지 않고, 신고는 받은 것과 한 것을 가름', () => {
    const rows = buildTimeline(
      '도토리',
      day,
      {
        gold: [],
        goldCut: false,
        mails: [
          {
            id: 1,
            toCharacterId: 'c',
            fromCharacterId: 'f',
            fromName: '새벽',
            text: '비밀 이야기',
            quantity: 0,
            gold: 500,
            createdAt: new Date(at(1)),
            readAt: null,
            claimedAt: new Date(at(9)),
          },
        ],
        reports: [
          { ...report(1, '도토리'), createdAt: new Date(at(3)) },
          { ...report(2, '새벽'), createdAt: new Date(at(2)) },
        ],
        actions: [],
        snapshots: [],
        feedback: [],
      },
      [],
      () => '',
    );
    expect(rows.map((r) => r.text)).toEqual([
      '편지가 옴 · 새벽 (500G)',
      '신고함 #2 · 새벽: 욕설',
      '신고를 받음 #1 · a: 욕설',
      '편지에서 꺼냄 · 새벽 (500G)',
    ]);
    expect(JSON.stringify(rows)).not.toContain('비밀');
  });
});

describe('운영자 API: 먼저 볼 것·하루', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let gm: Awaited<ReturnType<typeof t.makeUser>>;
  let pc: Awaited<ReturnType<typeof t.makeUser>>;
  beforeAll(async () => {
    t = await bootTestServer(2602);
    gm = await t.makeUser('daygm');
    pc = await t.makeUser('daypc');
    await t.store.setRole(gm.account.id, 'gm');
  });
  afterAll(async () => {
    await t.colyseus.shutdown();
  });
  const call = (path: string, token: string, body?: unknown) =>
    fetch(`${t.url}/api/admin${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const today = () => new Date(Date.now() + 9 * HOUR).toISOString().slice(0, 10);

  it('운영자만 볼 수 있음', async () => {
    expect((await call('/inbox', pc.adminToken)).status).toBe(403);
    expect((await call('/inbox', gm.token)).status).toBe(401);
    expect((await call(`/characters/daypc/timeline?day=${today()}`, pc.adminToken)).status).toBe(
      403,
    );
    expect((await call('/feedback/seen', pc.adminToken, { id: 1 })).status).toBe(403);
  });

  it('새 신고와 새 의견이 뜨고, 의견을 보면 그 운영자에게서만 사라짐', async () => {
    await t.store.saveReport({
      reporterId: gm.character.id,
      targetId: pc.character.id,
      reason: '도배',
    });
    const say = (text: string) =>
      t.store.addFeedback({
        accountId: pc.account.id,
        characterName: 'daypc',
        kind: 'bug',
        text,
        map: 'town',
        tileX: 1,
        tileY: 1,
        gameTime: '',
        appVersion: 'test',
      });
    await say('이상해요');
    const kinds = async () => {
      const d = (await (await call('/inbox', gm.adminToken)).json()) as {
        items: { kind: string }[];
        online: number;
      };
      expect(d.online).toBe(0);
      return d.items.map((i) => i.kind);
    };
    expect(await kinds()).toEqual(['report', 'backup', 'feedback']);
    // 큰 번호를 보내도 지금 있는 의견까지만 본 것으로
    expect((await call('/feedback/seen', gm.adminToken, { id: 9999 })).status).toBe(200);
    expect(await kinds()).toEqual(['report', 'backup']);
    await say('또 이상해요');
    expect(await kinds()).toContain('feedback');
    // 겹친 요청이 번호를 되돌리지 않고, 다른 운영자 것도 지우지 않음
    const gm2 = await t.makeUser('daygm2');
    await t.store.setRole(gm2.account.id, 'gm');
    await Promise.all([
      call('/feedback/seen', gm.adminToken, { id: 2 }),
      call('/feedback/seen', gm2.adminToken, { id: 2 }),
      call('/feedback/seen', gm.adminToken, { id: 1 }),
    ]);
    expect(await kinds()).not.toContain('feedback');
    expect(await t.store.getServerState(`adminFeedbackSeen:${gm2.account.id}`)).toBe(2);
    // 더 보기
    const list = async (q: string) =>
      ((await (await call(`/feedback${q}`, gm.adminToken)).json()) as { id: number }[]).map(
        (f) => f.id,
      );
    expect(await list('')).toEqual([2, 1]);
    expect(await list('?before=2')).toEqual([1]);
    for (const bad of [{ id: -1 }, { id: 1.5 }, { id: '1' }, {}])
      expect((await call('/feedback/seen', gm.adminToken, bad)).status).toBe(400);
  });

  it('한 가지를 읽지 못해도 나머지는 보임', async () => {
    const old = [t.store.health, t.store.getServerState] as const;
    t.store.health = () => Promise.reject(new Error('db'));
    t.store.getServerState = () => Promise.reject(new Error('db'));
    try {
      const r = await call('/inbox', gm.adminToken);
      expect(r.status).toBe(200);
      const d = (await r.json()) as {
        items: { kind: string; text: string }[];
        health: string;
        backupKnown: boolean;
      };
      expect(d.items.map((i) => i.kind)).toEqual(['db', 'report', 'unknown']);
      expect(d.items[2]!.text).toContain('의견·백업');
      expect([d.health, d.backupKnown]).toEqual(['bad', false]);
    } finally {
      [t.store.health, t.store.getServerState] = old;
    }
  });

  it('들어왔다 나간 것이 그날에 남음', async () => {
    const sdk = new Client(t.url);
    sdk.auth.token = pc.token;
    const room = await sdk.joinOrCreate('town', {});
    room.onMessage('*', () => undefined);
    await room.leave();
    await expect
      .poll(async () => {
        const r = await call(`/characters/daypc/timeline?day=${today()}`, gm.adminToken);
        const d = (await r.json()) as { rows: { kind: string; text: string }[] };
        return d.rows.filter((x) => x.kind === 'visit').map((x) => x.text);
      })
      .toEqual(['접속 · 마을 광장', '나감 · 마을 광장']);
    expect((await call('/characters/daypc/timeline?day=2026-02-31', gm.adminToken)).status).toBe(
      400,
    );
    expect((await call(`/characters/nobody/timeline?day=${today()}`, gm.adminToken)).status).toBe(
      404,
    );
  });
});
