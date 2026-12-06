// 집 넓히기 (docs/HOUSE_ECONOMY.md 3장, docs/GAME_DATA.md 10장): 잡화점 "집 늘리기" 탭의 집 저금통에 골드를 모으고,
// 다 차면 재료를 내고 공사 시작 → 다음 게임 날 06:00에 집 안이 넓어짐. 이자·기한·빚 없음, 공사 전엔 넣은 골드를 꺼낼 수 있음.
// 집 안 맵(maps/house.json)은 가장 넓은 단계로 만들고, 단계마다 왼쪽부터 그 너비만큼 잘라 씀 → 지금 방의 좌표는 그대로
// (이미 놓인 가구는 제자리). 저장은 Character.house JSON(houseStyle.ts HouseStyle의 level·fund·build) — DB 표 바꿈 없음
import { mapInfoOf, type MapInfo } from './world/collision.ts';
import { MAP_DATA, type TiledMap } from './world/maps.ts';
import { canPay, payItems } from './crafting.ts';
import type { Inventory } from './items.ts';
import type { HouseStyle } from './houseStyle.ts';

export interface HouseLevelDef {
  level: number;
  name: string;
  /** 집 안 가로 칸 수 (오른쪽 끝 한 줄은 천장 테두리) */
  width: number;
  /** 저금통에 모을 골드 (0단계는 0) */
  gold: number;
  /** 공사 시작 때 내는 재료 */
  items: { itemId: string; quantity: number }[];
  /** 잡화점 탭에 보이는 한 줄 */
  blurb: string;
}

export const HOUSE_LEVELS: readonly HouseLevelDef[] = [
  { level: 0, name: '처음 집', width: 18, gold: 0, items: [], blurb: '아늑한 방 한 칸' },
  {
    level: 1,
    name: '넓은 거실',
    width: 26,
    gold: 3_000,
    items: [{ itemId: 'wood', quantity: 30 }],
    blurb: '방을 동쪽으로 8칸 넓히고, 창문을 하나 더 내요',
  },
];

export const HOUSE_MAX_LEVEL = HOUSE_LEVELS.length - 1;

const levelDef = (level: number): HouseLevelDef =>
  HOUSE_LEVELS[Math.max(0, Math.min(HOUSE_MAX_LEVEL, level))]!;

/** 저장된 단계 (build는 빼고) */
const storedLevel = (h: Pick<HouseStyle, 'level'>): number =>
  Math.max(0, Math.min(HOUSE_MAX_LEVEL, h.level ?? 0));

/** 오늘 기준 집 단계: 공사가 오늘 06:00 이전에 끝났으면 그 단계 (저장 전에도 화면·충돌은 이것으로) */
export function houseLevelOf(h: Pick<HouseStyle, 'level' | 'build'>, today: number): number {
  const level = storedLevel(h);
  const b = h.build;
  return b && b.readyDay <= today ? Math.max(level, Math.min(HOUSE_MAX_LEVEL, b.level)) : level;
}

/** 공사 중인지 (시작했고 아직 06:00이 안 지남) */
export function houseBuilding(h: Pick<HouseStyle, 'build'>, today: number): boolean {
  return !!h.build && h.build.readyDay > today;
}

/** 다음 단계 (끝까지 넓혔으면 undefined) */
export function nextHouseLevel(
  h: Pick<HouseStyle, 'level' | 'build'>,
  today: number,
): HouseLevelDef | undefined {
  const lv = houseLevelOf(h, today);
  return lv < HOUSE_MAX_LEVEL ? levelDef(lv + 1) : undefined;
}

/**
 * 끝난 공사를 저장할 모양으로: "+1"이 아니라 공사한 단계로 맞춤 → 여러 번 불러도(06:00과 접속이 겹쳐도) 같음.
 * done = 이번에 완성된 단계 (아무것도 안 바뀌면 null)
 */
export function settleHouse(
  h: HouseStyle,
  today: number,
): { style: HouseStyle; done: number | null } {
  const b = h.build;
  if (!b || b.readyDay > today) return { style: h, done: null };
  const level = houseLevelOf(h, today);
  const style: HouseStyle = { ...h, level };
  delete style.build;
  return { style, done: level > storedLevel(h) ? level : null };
}

export type HouseFundResult =
  { ok: true; style: HouseStyle; moved: number } | { ok: false; error: string };

/** 저금통에 넣기: 다음 단계 골드까지만, 가진 골드까지만. moved만큼 골드를 빼는 것은 부르는 쪽 */
export function depositHouse(
  h: HouseStyle,
  gold: number,
  amount: number,
  today: number,
): HouseFundResult {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    return { ok: false, error: '넣을 골드를 골라 주세요.' };
  if (houseBuilding(h, today))
    return { ok: false, error: '공사 중이에요. 내일 아침 06:00에 다 지어져요.' };
  const next = nextHouseLevel(h, today);
  if (!next) return { ok: false, error: '집을 끝까지 넓혔어요.' };
  const fund = h.fund ?? 0;
  const room = Math.max(0, next.gold - fund);
  if (room === 0) return { ok: false, error: '저금통이 다 찼어요. 공사를 시작할 수 있어요!' };
  const moved = Math.min(amount, room, Math.max(0, gold));
  if (moved <= 0) return { ok: false, error: '골드가 없어요.' };
  return { ok: true, moved, style: { ...h, fund: fund + moved } };
}

/** 저금통에서 꺼내기 (공사 전에는 언제든, 넣은 만큼까지). moved만큼 골드를 더하는 것은 부르는 쪽 */
export function withdrawHouse(h: HouseStyle, amount: number): HouseFundResult {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    return { ok: false, error: '꺼낼 골드를 골라 주세요.' };
  const fund = h.fund ?? 0;
  const moved = Math.min(amount, fund);
  if (moved <= 0) return { ok: false, error: '저금통이 비어 있어요.' };
  return { ok: true, moved, style: { ...h, fund: fund - moved } };
}

export type HouseBuildResult =
  | { ok: true; style: HouseStyle; inventory: Inventory; changed: number[]; def: HouseLevelDef }
  | { ok: false; error: string };

/** 공사 시작: 저금통이 다 찼고 재료가 가방에 있으면 재료를 내고 저금통을 비움 → 다음 날 06:00 완성 */
export function startHouseBuild(h: HouseStyle, inv: Inventory, today: number): HouseBuildResult {
  if (houseBuilding(h, today))
    return { ok: false, error: '이미 공사 중이에요. 내일 아침 06:00에 다 지어져요.' };
  const next = nextHouseLevel(h, today);
  if (!next) return { ok: false, error: '집을 끝까지 넓혔어요.' };
  const fund = h.fund ?? 0;
  if (fund < next.gold)
    return {
      ok: false,
      error: `저금통이 아직 덜 찼어요. (${fund.toLocaleString('ko-KR')} / ${next.gold.toLocaleString('ko-KR')}G)`,
    };
  const short = canPay(inv, 0, { gold: 0, items: next.items });
  if (short) return { ok: false, error: short };
  const paid = payItems(inv, next.items);
  // 끝난 공사가 저장되지 않은 채 남아 있으면 먼저 단계로 맞춘 뒤 새 공사
  const base = settleHouse(h, today).style;
  return {
    ok: true,
    def: next,
    inventory: paid.inventory,
    changed: paid.changed,
    style: { ...base, fund: fund - next.gold, build: { level: next.level, readyDay: today + 1 } },
  };
}

/** 판매 창 띠: "넓은 거실까지 2,140G 더 (저금통 860 / 3,000G)". 끝까지 넓혔으면 null */
export function houseGoalText(h: HouseStyle, gold: number, today: number): string | null {
  if (houseBuilding(h, today)) return '🔨 집 공사 중 — 내일 아침 06:00에 다 지어져요';
  const next = nextHouseLevel(h, today);
  if (!next) return null;
  const fund = h.fund ?? 0;
  const left = Math.max(0, next.gold - fund);
  if (left === 0)
    return `🏠 ${next.name} 저금통이 다 찼어요! 잡화점 "집 늘리기"에서 공사를 시작해요`;
  const pocket = gold >= left ? ' · 지금 골드로 채울 수 있어요' : '';
  return `🏠 ${next.name}까지 ${left.toLocaleString('ko-KR')}G 더 (저금통 ${fund.toLocaleString('ko-KR')} / ${next.gold.toLocaleString('ko-KR')}G)${pocket}`;
}

// ── 단계별 집 안 맵 ─────────────────────────────────────────

/** 천장(벽 밖) 테두리 장식 타일·충돌 타일 (client/scripts/lib/tiles.mjs IN_TOP·COLLIDE) */
const IN_TOP = 36;
const COLLIDE = 32;

const maps = new Map<number, TiledMap>();
const infos = new Map<number, MapInfo>();

/** 이 단계의 집 안 맵: 가장 넓은 맵을 왼쪽부터 단계 너비로 자르고, 오른쪽 끝 한 줄을 천장 테두리로 막음 */
export function houseMapFor(level: number): TiledMap {
  const def = levelDef(level);
  const hit = maps.get(def.level);
  if (hit) return hit;
  const base = MAP_DATA.house;
  const w = Math.min(def.width, base.width);
  const map: TiledMap =
    w === base.width
      ? base
      : {
          ...base,
          width: w,
          layers: base.layers.map((l) => {
            if (!l.data) return l;
            const data: number[] = [];
            for (let y = 0; y < base.height; y++)
              for (let x = 0; x < w; x++) {
                const g = l.data[y * base.width + x] ?? 0;
                if (x < w - 1) data.push(g);
                else if (l.name === 'decor') data.push(IN_TOP);
                else if (l.name === 'collision') data.push(COLLIDE);
                else data.push(g);
              }
            return { ...l, width: w, data };
          }),
        };
  maps.set(def.level, map);
  return map;
}

/** 이 단계의 집 안 충돌·지점 */
export function houseInfo(level: number): MapInfo {
  const def = levelDef(level);
  let info = infos.get(def.level);
  if (!info) {
    info = mapInfoOf('house', houseMapFor(def.level));
    infos.set(def.level, info);
  }
  return info;
}
