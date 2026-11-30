// 운영자 이벤트 (docs/GAME_DATA.md 17장): 정한 기간 동안 행운 굴림 확률·숙련도 XP를 몇 배로.
// 운영자 페이지에서 만들고 끝냄. 기간이 겹치면 배수는 곱하지 않고 가장 큰 것만 씀
export interface GameEvent {
  id: string;
  /** 보여 줄 이름 ("주말 행운 축제") */
  name: string;
  /** 행운 굴림(희귀·진귀·전설) 확률 배수 */
  luck: number;
  /** 숙련도 XP 배수 */
  xp: number;
  /** 시작·끝 (ms) */
  startsAt: number;
  endsAt: number;
  /** 운영자가 일찍 끝낸 시각 (ms). 있으면 그때 끝남 */
  endedAt?: number;
}

/** 배수·기간 범위 (실수로 너무 크게 하지 않게) */
export const EVENT_LIMITS = {
  luck: { min: 1, max: 5 },
  xp: { min: 1, max: 3 },
  /** 최대 기간 */
  maxDays: 14,
  nameMax: 30,
} as const;

/** 실제로 끝나는 시각 (일찍 끝냈으면 그때) */
export const eventEnd = (e: GameEvent) => Math.min(e.endsAt, e.endedAt ?? Infinity);

export const isEventActive = (e: GameEvent, now: number) => e.startsAt <= now && now < eventEnd(e);

/** 지금 적용할 배수 (진행 중인 이벤트 중 가장 큰 것, 없으면 1) */
export interface EventBoost {
  luck: number;
  xp: number;
  /** 진행 중인 이벤트 (끝나는 순) */
  active: GameEvent[];
}

export function eventBoost(events: readonly GameEvent[], now: number): EventBoost {
  const active = events
    .filter((e) => isEventActive(e, now))
    .sort((a, b) => eventEnd(a) - eventEnd(b));
  return {
    luck: Math.max(1, ...active.map((e) => e.luck)),
    xp: Math.max(1, ...active.map((e) => e.xp)),
    active,
  };
}

/** 새 이벤트의 문제 (없으면 null) */
export function eventProblem(e: Omit<GameEvent, 'id'>, now: number): string | null {
  const name = e.name.trim();
  if (!name) return '이벤트 이름을 적어 주세요.';
  if (name.length > EVENT_LIMITS.nameMax) return `이름은 ${EVENT_LIMITS.nameMax}자까지예요.`;
  const { luck, xp } = EVENT_LIMITS;
  if (!(e.luck >= luck.min && e.luck <= luck.max))
    return `행운 배수는 ${luck.min}~${luck.max}배예요.`;
  if (!(e.xp >= xp.min && e.xp <= xp.max)) return `XP 배수는 ${xp.min}~${xp.max}배예요.`;
  if (e.luck === 1 && e.xp === 1) return '행운이나 XP 중 하나는 1배보다 커야 해요.';
  if (!Number.isFinite(e.startsAt) || !Number.isFinite(e.endsAt)) return '기간을 골라 주세요.';
  if (e.endsAt <= e.startsAt) return '끝나는 시각이 시작보다 뒤여야 해요.';
  if (e.endsAt <= now) return '이미 지난 기간이에요.';
  if (e.endsAt - e.startsAt > EVENT_LIMITS.maxDays * 86_400_000)
    return `기간은 ${EVENT_LIMITS.maxDays}일까지예요.`;
  return null;
}

/** 저장된 값 → 이벤트 목록 (이상한 값은 버림) */
export function cleanEvents(raw: unknown): GameEvent[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return raw.flatMap((r): GameEvent[] => {
    if (!r || typeof r !== 'object') return [];
    const o = r as Record<string, unknown>;
    const [luck, xp, startsAt, endsAt] = [num(o.luck), num(o.xp), num(o.startsAt), num(o.endsAt)];
    if (typeof o.id !== 'string' || typeof o.name !== 'string') return [];
    if (luck === null || xp === null || startsAt === null || endsAt === null) return [];
    const endedAt = num(o.endedAt);
    return [
      {
        id: o.id,
        name: o.name,
        luck: Math.min(EVENT_LIMITS.luck.max, Math.max(1, luck)),
        xp: Math.min(EVENT_LIMITS.xp.max, Math.max(1, xp)),
        startsAt,
        endsAt,
        ...(endedAt !== null ? { endedAt } : {}),
      },
    ];
  });
}

/** "×2" "×1.5" */
export const multText = (m: number) => `×${+m.toFixed(2)}`;

/** 이벤트 효과 한 줄: "행운 ×2 · XP ×1.5" */
export function eventEffectText(e: Pick<GameEvent, 'luck' | 'xp'>): string {
  return [
    e.luck > 1 ? `행운 ${multText(e.luck)}` : '',
    e.xp > 1 ? `숙련도 XP ${multText(e.xp)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** 남은 시간 "1일 3시간" "45분" */
export function remainText(ms: number): string {
  const m = Math.max(0, Math.ceil(ms / 60_000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const min = m % 60;
  if (d) return `${d}일${h ? ` ${h}시간` : ''}`;
  if (h) return `${h}시간${min ? ` ${min}분` : ''}`;
  return `${min}분`;
}
