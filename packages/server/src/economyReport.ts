// 하루 골드 들어옴·나감 (scripts/economy.ts, 운영자용). 골드 기록(GoldLog)을 날짜·이유별로 모음
import { FRUIT_TREES, RECIPES, itemById } from '@mmo/shared';
export interface GoldRow {
  /** YYYY-MM-DD (서버 시각) */
  day: string;
  reason: string;
  delta: number;
}

export interface DaySummary {
  day: string;
  in: number;
  out: number;
  net: number;
  /** 이유별 합계 (큰 순) */
  reasons: { reason: string; total: number }[];
}

/** 날짜별 들어옴(+)·나감(-)·순증가, 이유별 합계 (날짜 오름차순) */
export function summarizeGold(rows: readonly GoldRow[]): DaySummary[] {
  const days = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const m = days.get(r.day) ?? new Map<string, number>();
    m.set(r.reason, (m.get(r.reason) ?? 0) + r.delta);
    days.set(r.day, m);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, m]) => {
      const reasons = [...m]
        .map(([reason, total]) => ({ reason, total }))
        .sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
      const income = reasons.filter((r) => r.total > 0).reduce((s, r) => s + r.total, 0);
      const spent = reasons.filter((r) => r.total < 0).reduce((s, r) => s + r.total, 0);
      return { day, in: income, out: spent, net: income + spent, reasons };
    });
}

/** 한 줄씩: "2026-12-08  +12,300 / -4,500 = +7,800  (sell +9,000, buy -3,000, …)" */
export function formatSummary(days: readonly DaySummary[]): string[] {
  const n = (v: number) => `${v >= 0 ? '+' : ''}${v.toLocaleString('ko-KR')}`;
  return days.map(
    (d) =>
      `${d.day}  ${n(d.in)} / ${n(d.out)} = ${n(d.net)}  (${d.reasons
        .slice(0, 5)
        .map((r) => `${r.reason} ${n(r.total)}`)
        .join(', ')})`,
  );
}

// ── 운영자 경제 모니터링 (웹 "경제" 탭) ─────────────────────────

/** 플레이어끼리 오가는 골드 (거래·선물·편지): 합(순)만 새로 생기거나 사라진 골드, 오간 양은 시장 규모 */
export const TRANSFER_REASONS = ['trade', 'gift', 'mail'] as const;
const isTransfer = (r: string) => (TRANSFER_REASONS as readonly string[]).includes(r);

export interface DayReasonRow {
  day: string;
  reason: string;
  /** 그날 그 이유로 들어온 골드 합 (+) */
  pos: number;
  /** 나간 골드 합 (−, 음수) */
  neg: number;
  count: number;
}

export interface ItemLogRow {
  reason: string;
  detail: string;
  delta: number;
}

export interface EconomyRaw {
  days: DayReasonRow[];
  items: ItemLogRow[];
  /** 모든 캐릭터의 지금 골드 */
  golds: number[];
  /** 최근 7일 안에 접속한 계정 수 */
  active7d: number;
  /** 지금 섬에 심긴 열매나무 (종류별 그루 수·심은 섬 수) */
  fruitTrees?: { kind: string; count: number; islands: number }[];
}

export interface EconomyDay {
  day: string;
  /** 새로 생긴 골드 (판매·출하·부탁·의뢰·도감·운영자+·시스템 편지 등, 첫 접속 선물은 빼고) */
  created: number;
  /** 사라진 골드 (구매·업그레이드·확장·옷·우표·운영자− 등, 양수) */
  removed: number;
  net: number;
  /** 플레이어끼리 오간 골드 (거래·선물·편지, 받은 쪽 합) */
  transferred: number;
}

/** "potato x3, carrot x2 (상인)" → [[potato, 3], [carrot, 2]] */
export function parseItemDetail(detail: string): [string, number][] {
  const out: [string, number][] = [];
  for (const part of detail.split(',')) {
    const m = /^\s*([a-z0-9_]+) x(\d+)/.exec(part);
    if (m) out.push([m[1]!, Number(m[2])]);
  }
  return out;
}

/** 0(모두 같음) ~ 1(한 사람이 다 가짐) */
export function gini(values: readonly number[]): number {
  const v = values.filter((x) => x > 0).sort((a, b) => a - b);
  const n = v.length;
  const sum = v.reduce((a, b) => a + b, 0);
  if (n === 0 || sum === 0) return 0;
  let weighted = 0;
  v.forEach((x, i) => (weighted += (i + 1) * x));
  return Math.max(0, (2 * weighted) / (n * sum) - (n + 1) / n);
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** 원자료 → 대시보드 한 장 (통화량·흐름·회수율·시장·쏠림·경고) */
export function buildEconomyReport(raw: EconomyRaw) {
  // 날짜별 생성·회수
  const byDay = new Map<string, EconomyDay & { transferNet: number; fundNet: number }>();
  const byReason = new Map<string, { reason: string; pos: number; neg: number; count: number }>();
  let startGold = 0;
  for (const r of raw.days) {
    const d =
      byDay.get(r.day) ??
      byDay
        .set(r.day, {
          day: r.day,
          created: 0,
          removed: 0,
          net: 0,
          transferred: 0,
          transferNet: 0,
          fundNet: 0,
        })
        .get(r.day)!;
    if (r.reason === 'start') {
      // 첫 접속 선물은 경제 흐름이 아니라 새 사람 몫 → 따로 셈 (회수율에서 뺌)
      startGold += r.pos;
    } else if (isTransfer(r.reason)) {
      d.transferred += r.pos;
      d.transferNet += r.pos + r.neg;
    } else if (r.reason === 'houseFund') {
      // 집 저금통 넣기·꺼내기는 같은 사람 안에서 옮긴 것 → 그날 순합만 (넣은 채 남은·공사에 쓴 골드 = 회수)
      d.fundNet += r.pos + r.neg;
    } else {
      d.created += r.pos;
      d.removed += -r.neg;
    }
    const x =
      byReason.get(r.reason) ??
      byReason.set(r.reason, { reason: r.reason, pos: 0, neg: 0, count: 0 }).get(r.reason)!;
    x.pos += r.pos;
    x.neg += r.neg;
    x.count += r.count;
  }
  const sortedDays = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
  const days: EconomyDay[] = sortedDays.map(({ transferNet, fundNet, ...d }) => {
    // 오간 골드의 순합: +면 시스템 편지(축제 상금·감사 선물 등)로 생긴 골드, −면 우표로 사라진 골드
    // 저금통 순합: −면 저금통에 들어가 통화량 밖으로, +면 꺼내서 다시 돌아옴
    const created = d.created + Math.max(0, transferNet) + Math.max(0, fundNet);
    const removed = d.removed + Math.max(0, -transferNet) + Math.max(0, -fundNet);
    return { ...d, created, removed, net: created - removed };
  });
  // 기간 합계: 저금통은 기간 전체의 순합으로 (밤을 넘겨 넣었다 빼면 날마다는 생성·회수가 둘 다 잡히지만 기간으로는 0)
  const periodFund = sortedDays.reduce((s, d) => s + d.fundNet, 0);
  const dayFund = (d: { fundNet: number }) => ({
    pos: Math.max(0, d.fundNet),
    neg: Math.max(0, -d.fundNet),
  });
  const created =
    days.reduce((s, d) => s + d.created, 0) -
    sortedDays.reduce((s, d) => s + dayFund(d).pos, 0) +
    Math.max(0, periodFund);
  const removed =
    days.reduce((s, d) => s + d.removed, 0) -
    sortedDays.reduce((s, d) => s + dayFund(d).neg, 0) +
    Math.max(0, -periodFund);

  // 통화량·쏠림
  const golds = [...raw.golds].sort((a, b) => b - a);
  const supply = golds.reduce((a, b) => a + b, 0);
  const top10n = Math.max(1, Math.ceil(golds.length * 0.1));
  const top10 = golds.slice(0, top10n).reduce((a, b) => a + b, 0);
  const median = golds.length ? golds[Math.floor((golds.length - 1) / 2)]! : 0;

  // 시장: 잡화점에 판 것(판매·출하)·산 것, 플레이어끼리
  const itemTotals = (reasons: string[]) => {
    const m = new Map<string, { itemId: string; quantity: number; gold: number }>();
    for (const r of raw.items) {
      if (!reasons.includes(r.reason)) continue;
      const parts = parseItemDetail(r.detail);
      const qty = parts.reduce((s, [, q]) => s + q, 0) || 1;
      for (const [itemId, q] of parts) {
        const x = m.get(itemId) ?? m.set(itemId, { itemId, quantity: 0, gold: 0 }).get(itemId)!;
        x.quantity += q;
        x.gold += Math.round((Math.abs(r.delta) * q) / qty);
      }
    }
    return [...m.values()].sort((a, b) => b.gold - a.gold).slice(0, 10);
  };
  const reason = (id: string) => byReason.get(id) ?? { reason: id, pos: 0, neg: 0, count: 0 };
  const trade = reason('trade');
  const gift = reason('gift');
  const mail = reason('mail');

  // 섬 보상 흐름: 별점·도장 보상(+, 도장은 예전엔 island stamps:N, 지금은 여행 수첩 편지), 예쁜 섬 1등 편지(+), 섬 이사(−) (GAME_DATA.md 26~28장)
  const island = {
    stars: { gold: 0, count: 0 },
    stamps: { gold: 0, count: 0 },
    pretty: { gold: 0, count: 0 },
    move: { gold: 0, count: 0 },
  };
  for (const r of raw.items) {
    const slot =
      r.reason === 'island'
        ? r.detail.startsWith('stars:')
          ? island.stars
          : r.detail.startsWith('stamps:')
            ? island.stamps
            : r.delta < 0
              ? island.move
              : null
        : r.reason === 'mail' && r.delta > 0 && r.detail.startsWith(PRETTY_MAIL_PREFIX)
          ? island.pretty
          : r.reason === 'mail' && r.delta > 0 && r.detail.startsWith(STAMP_MAIL_PREFIX)
            ? island.stamps
            : null;
    if (!slot) continue;
    slot.gold += r.delta;
    slot.count++;
  }

  // 열매나무 흐름 (GAME_DATA.md 28장): 묘목을 산 골드(−), 열매·열매 요리를 판 골드(+), 심긴 나무
  const flowOf = (reasons: string[], ids: ReadonlySet<string>) => {
    let quantity = 0;
    let goldSum = 0;
    for (const r of raw.items) {
      if (!reasons.includes(r.reason)) continue;
      const parts = parseItemDetail(r.detail);
      const qty = parts.reduce((s, [, q]) => s + q, 0) || 1;
      for (const [itemId, q] of parts)
        if (ids.has(itemId)) {
          quantity += q;
          goldSum += Math.round((Math.abs(r.delta) * q) / qty);
        }
    }
    return { quantity, gold: goldSum };
  };
  const fruit = {
    saplings: flowOf(['buy'], SAPLING_IDS),
    fruitSold: flowOf(['sell', 'ship'], FRUIT_IDS),
    dishSold: flowOf(['sell', 'ship'], FRUIT_DISH_IDS),
    trees: (raw.fruitTrees ?? []).map((t) => ({ ...t, name: itemById(t.kind)?.name ?? t.kind })),
  };

  // 오늘의 귀한 것 (market.ts): 골드 기록 detail 끝의 "+웃돈" (판매 "potato x2 @120 +80", 출하 "potato x4 =480 +160")
  const marketBonus = { sell: { gold: 0, count: 0 }, ship: { gold: 0, count: 0 } };
  for (const r of raw.items) {
    if (r.reason !== 'sell' && r.reason !== 'ship') continue;
    // 횟수는 기록(판매 한 번·정산 한 번)마다 한 번
    let any = false;
    for (const part of r.detail.split(',')) {
      const m = /[@=]\d+ \+(\d+)\s*$/.exec(part);
      if (!m) continue;
      marketBonus[r.reason].gold += Number(m[1]);
      any = true;
    }
    if (any) marketBonus[r.reason].count++;
  }

  const recovery = created > 0 ? removed / created : 0;
  const top10Share = supply > 0 ? top10 / supply : 0;
  const warnings: string[] = [];
  if (created > 0 && recovery < 0.3)
    warnings.push(
      `골드가 빠르게 쌓이고 있어요: 새로 생긴 골드의 ${Math.round(recovery * 100)}%만 다시 쓰임 (소모처 필요)`,
    );
  if (golds.length >= 5 && top10Share > 0.5)
    warnings.push(`골드 쏠림: 상위 10%가 전체 골드의 ${Math.round(top10Share * 100)}%를 가짐`);
  const added = created + startGold - removed;
  const growth = supply - added > 0 ? added / (supply - added) : 0;

  return {
    supply: {
      total: supply,
      characters: golds.length,
      active7d: raw.active7d,
      mean: golds.length ? Math.round(supply / golds.length) : 0,
      median,
      top10Share: round2(top10Share),
      gini: round2(gini(golds)),
    },
    flow: {
      created,
      removed,
      net: created - removed,
      /** 첫 접속 선물 (새 캐릭터 × 500G, created에 안 넣음) */
      startGold,
      /** 회수율: 새로 생긴 골드 중 다시 사라진 비율 (1 = 균형) */
      recovery: round2(recovery),
      /** 기간 동안 통화량이 늘어난 비율 */
      growth: round2(growth),
    },
    days,
    reasons: [...byReason.values()].sort(
      (a, b) => Math.abs(b.pos + b.neg) - Math.abs(a.pos + a.neg),
    ),
    market: {
      trades: Math.round(trade.count / 2),
      tradeGold: trade.pos,
      gifts: Math.round(gift.count / 2),
      giftGold: gift.pos,
      mailGold: mail.pos,
      topSold: itemTotals(['sell', 'ship']),
      topBought: itemTotals(['buy']),
    },
    island,
    fruit,
    /** 시세로 기준가보다 더 받은 골드 (생성에 들어 있음) */
    marketBonus,
    warnings,
  };
}

/** 열매나무 묘목(어린 나무 포함) */
export const SAPLING_IDS: ReadonlySet<string> = new Set(Object.keys(FRUIT_TREES));
/** 묘목 나무의 열매 (어린 나무의 산딸기·버섯·솔방울은 숲에서도 나서 뺌) */
export const FRUIT_IDS: ReadonlySet<string> = new Set(
  Object.entries(FRUIT_TREES)
    .filter(([kind]) => kind !== 'young_tree')
    .flatMap(([, t]) => Object.values(t!.fruit).map((d) => d!.itemId)),
);
/** 열매가 들어가는 요리 */
export const FRUIT_DISH_IDS: ReadonlySet<string> = new Set(
  RECIPES.filter((r) =>
    r.options.some((o) => o.some((i) => i.itemId && FRUIT_IDS.has(i.itemId))),
  ).map((r) => r.output.itemId),
);

/** 예쁜 섬 1등 편지를 받을 때 골드 기록 내용의 앞부분 (prettyIsland.ts 보낸 이 "마을 게시판") */
export const PRETTY_MAIL_PREFIX = '마을 게시판의 편지';
/** 여행 수첩 도장 보상 편지를 보낸 이 (받을 때 골드 기록 "여행 수첩의 편지: …" → 섬 보상 도장) */
export const STAMP_MAIL_FROM = '여행 수첩';
export const STAMP_MAIL_PREFIX = `${STAMP_MAIL_FROM}의 편지`;
