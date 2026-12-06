// 집 고치기: 잡화점에서 벽지·바닥을 사서 내 집 안을 바꿈 (docs/GAME_DATA.md 10장)
// 한 번 산 것은 언제든 다시 바꿔 쓸 수 있음 (잡화점 "집 고치기" 탭). 큰 골드 소모처

export type HousePart = 'wall' | 'floor';

export interface HouseStyleDef {
  id: string;
  part: HousePart;
  name: string;
  /** 0이면 처음부터 있음 */
  price: number;
  /** tiles.png 타일 번호 (client/scripts/lib/tiles.mjs와 같아야 함). 벽지는 [벽, 창문] */
  tiles: readonly number[];
}

export const HOUSE_STYLES: readonly HouseStyleDef[] = [
  { id: 'wall_cream', part: 'wall', name: '크림 줄무늬 벽지', price: 0, tiles: [34, 35] },
  { id: 'wall_mint', part: 'wall', name: '민트 줄무늬 벽지', price: 3_000, tiles: [41, 42] },
  { id: 'wall_sky', part: 'wall', name: '하늘 물방울 벽지', price: 4_000, tiles: [43, 44] },
  { id: 'wall_rose', part: 'wall', name: '장미 꽃무늬 벽지', price: 5_000, tiles: [45, 46] },
  { id: 'wall_panel', part: 'wall', name: '나무 판벽', price: 7_000, tiles: [47, 48] },
  { id: 'floor_wood', part: 'floor', name: '밝은 마룻바닥', price: 0, tiles: [33] },
  { id: 'floor_check', part: 'floor', name: '체크무늬 타일', price: 3_000, tiles: [49] },
  { id: 'floor_dark', part: 'floor', name: '짙은 마룻바닥', price: 4_000, tiles: [50] },
  { id: 'floor_stone', part: 'floor', name: '돌바닥', price: 5_000, tiles: [51] },
  { id: 'floor_carpet', part: 'floor', name: '보랏빛 카펫', price: 8_000, tiles: [52] },
];

export const DEFAULT_HOUSE_STYLE = { wall: 'wall_cream', floor: 'floor_wood' } as const;

/** 저장하는 것: 산 것 목록(처음 것은 빼고) + 지금 쓰는 벽지·바닥 + 집 넓히기 (houseLevel.ts) */
export interface HouseStyle {
  owned: string[];
  wall: string;
  floor: string;
  /** 집 단계 (houseLevel.ts HOUSE_LEVELS, 없으면 0) */
  level?: number;
  /** 집 저금통에 모은 골드 (없으면 0) */
  fund?: number;
  /** 공사 중: 이 단계가 readyDay(게임 날짜) 06:00에 완성 */
  build?: { level: number; readyDay: number };
  /** 상량한 날 (작은 방이 완성된 게임 날짜 — 대들보 글씨, houseLevel.ts) */
  raised?: number;
}

export const houseStyleById = (id: string): HouseStyleDef | undefined =>
  HOUSE_STYLES.find((s) => s.id === id);

export const emptyHouseStyle = (): HouseStyle => ({ owned: [], ...DEFAULT_HOUSE_STYLE });

/** 가지고 있는지 (값이 0인 처음 것은 늘 있음) */
export const ownsStyle = (h: HouseStyle, id: string): boolean => {
  const def = houseStyleById(id);
  return !!def && (def.price === 0 || h.owned.includes(id));
};

/** DB에서 읽은 값 정리: 모르는 id는 빼고, 쓰는 것이 없거나 안 가진 것이면 처음 것 */
export function cleanHouseStyle(raw: unknown): HouseStyle {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<
    Record<keyof HouseStyle, unknown>
  >;
  const owned = Array.isArray(r.owned)
    ? [...new Set(r.owned.filter((v): v is string => typeof v === 'string'))].filter(
        (id) => (houseStyleById(id)?.price ?? 0) > 0,
      )
    : [];
  const h: HouseStyle = { owned, ...DEFAULT_HOUSE_STYLE };
  for (const part of ['wall', 'floor'] as const) {
    const id = r[part];
    if (typeof id === 'string' && houseStyleById(id)?.part === part && ownsStyle(h, id))
      h[part] = id;
  }
  // 집 넓히기: 0 이상 정수만 (모르는 값은 버림 — 단계 상한은 houseLevel.ts가 읽을 때 자름)
  const nat = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);
  if (nat(r.level) > 0) h.level = nat(r.level);
  if (nat(r.fund) > 0) h.fund = nat(r.fund);
  const b = r.build as Partial<{ level: unknown; readyDay: unknown }> | undefined;
  if (b && typeof b === 'object' && nat(b.level) > 0 && Number.isSafeInteger(b.readyDay))
    h.build = { level: nat(b.level), readyDay: b.readyDay as number };
  if (Number.isSafeInteger(r.raised) && (r.raised as number) >= 0) h.raised = r.raised as number;
  return h;
}

/** 맵에 그려진 처음 벽지·창문·바닥 타일 (집 안 화면에서 이것만 바꿔 그림) */
export const HOUSE_BASE_TILES: ReadonlySet<number> = new Set(
  HOUSE_STYLES.filter((s) => s.price === 0).flatMap((s) => s.tiles),
);

/** 집 안 화면에서 바꿔 그릴 타일: 원래 타일 번호 → 새 타일 번호 */
export function houseTileSwap(wall: string, floor: string): Map<number, number> {
  const swap = new Map<number, number>();
  const base = (part: HousePart) => houseStyleById(DEFAULT_HOUSE_STYLE[part])!.tiles;
  const w = houseStyleById(wall);
  const f = houseStyleById(floor);
  if (w?.part === 'wall')
    base('wall').forEach((t, i) => t !== w.tiles[i] && swap.set(t, w.tiles[i]!));
  if (f?.part === 'floor')
    base('floor').forEach((t, i) => t !== f.tiles[i] && swap.set(t, f.tiles[i]!));
  return swap;
}

export type HouseStyleResult =
  { ok: true; style: HouseStyle; cost: number } | { ok: false; error: string };

/** 사기(안 가진 것) 또는 바꾸기(가진 것). 골드는 부르는 쪽에서 cost만큼 뺌 */
export function applyHouseStyle(h: HouseStyle, id: string, gold: number): HouseStyleResult {
  const def = houseStyleById(id);
  if (!def) return { ok: false, error: '없는 벽지·바닥이에요.' };
  if (h[def.part] === id) return { ok: false, error: '이미 쓰고 있어요.' };
  const have = ownsStyle(h, id);
  if (!have && gold < def.price)
    return { ok: false, error: `골드가 모자라요. (${def.price.toLocaleString('ko-KR')}G 필요)` };
  return {
    ok: true,
    cost: have ? 0 : def.price,
    style: { ...h, owned: have ? h.owned : [...h.owned, id], [def.part]: id },
  };
}
