// 집 넓히기 (docs/HOUSE_ECONOMY.md 3장, docs/GAME_DATA.md 10장): 잡화점 "집 늘리기" 탭의 집 저금통에 골드를 모으고,
// 다 차면 재료를 내고 공사 시작 → 다음 게임 날 06:00에 집 안이 넓어짐. 이자·기한·빚 없음, 공사 전엔 넣은 골드를 꺼낼 수 있음.
// 집 안 맵(maps/house.json)은 가장 넓은 단계로 만들고, 단계마다 왼쪽부터 그 너비만큼 잘라 씀 → 지금 방의 좌표는 그대로
// (이미 놓인 가구는 제자리). 저장은 Character.house JSON(houseStyle.ts HouseStyle의 level·fund·build) — DB 표 바꿈 없음
import { mapInfoOf, type MapInfo } from './world/collision.ts';
import { MAP_DATA, type TiledMap } from './world/maps.ts';
import { canPay, payItems } from './crafting.ts';
import type { Inventory } from './items.ts';
import type { HouseStyle } from './houseStyle.ts';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, SEASONS, SEASON_NAMES } from './gameClock.ts';
import { DECOR_BLOCKS, decorFoot, isDecorKind } from './decor.ts';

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
  {
    level: 2,
    name: '작은 방',
    width: 34,
    gold: 15_000,
    items: [
      { itemId: 'wood', quantity: 120 },
      { itemId: 'stone', quantity: 80 },
    ],
    blurb: '칸막이 너머로 작은 방을 하나 더 들여요. 목수 너울이 대들보에 이름을 새겨 줘요 (상량)',
  },
];

/** 상량(대들보 올리기)을 하는 단계 — 작은 방부터 */
export const HOUSE_RAISE_LEVEL = 2;
/** 작은 방과 거실을 나누는 칸막이 열 (gen-maps.mjs house WALL_X). 이보다 오른쪽은 작은 방 */
export const HOUSE_PARTITION_X = 25;
/** 칸막이 문틀 행 (gen-maps.mjs DOOR_Y) */
export const SMALL_ROOM_DOOR_ROWS = [6, 7] as const;

/**
 * 작은 방 문 앞(칸막이 바로 왼쪽 열)이 이미 놓인 가구로 다 막혔는지. 새로 놓는 가구는 맵 점 small_room_door가
 * 막지만, 문틀이 생기기 전에 놓은 가구는 그대로라 공사 전에 확인 (막혔으면 옮기고 공사)
 */
export function smallRoomDoorBlocked(
  decor: readonly { x: number; y: number; kind: string; rot?: number; map?: string }[],
): boolean {
  const x = HOUSE_PARTITION_X - 1;
  return SMALL_ROOM_DOOR_ROWS.every((y) =>
    decor.some((d) => {
      if (d.map !== 'house' || !isDecorKind(d.kind) || !DECOR_BLOCKS[d.kind]) return false;
      const [w, h] = decorFoot(d.kind, d.rot ?? 0);
      return x >= d.x && x < d.x + w && y >= d.y && y < d.y + h;
    }),
  );
}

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
  // 상량: 작은 방이 완성된 날 (그날로 고정 — 다시 불러도 같음)
  if (level >= HOUSE_RAISE_LEVEL && style.raised === undefined && b.level >= HOUSE_RAISE_LEVEL)
    style.raised = b.readyDay;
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
export function startHouseBuild(
  h: HouseStyle,
  inv: Inventory,
  today: number,
  decor: Parameters<typeof smallRoomDoorBlocked>[0] = [],
): HouseBuildResult {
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
  if (next.level === HOUSE_RAISE_LEVEL && smallRoomDoorBlocked(decor))
    return {
      ok: false,
      error: `작은 방 문이 날 자리(거실 오른쪽 벽 ${SMALL_ROOM_DOOR_ROWS.length}칸 앞)를 가구가 막고 있어요. 한 칸이라도 비워 주세요.`,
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

/** 상량한 날 (게임 날짜): 작은 방이 끝났으면 그날 (저장 전 끝난 공사도), 아니면 -1 */
export function houseRaisedDay(
  h: Pick<HouseStyle, 'level' | 'build' | 'raised'>,
  today: number,
): number {
  if (houseLevelOf(h, today) < HOUSE_RAISE_LEVEL) return -1;
  if (h.raised !== undefined) return h.raised;
  const b = h.build;
  return b && b.readyDay <= today && b.level >= HOUSE_RAISE_LEVEL ? b.readyDay : -1;
}

/** 대들보 글씨: "새내기의 집 · 6년차 봄 18일 상량" */
export function raisedBeamText(ownerName: string, day: number): string {
  const year = Math.floor(day / DAYS_PER_YEAR) + 1;
  const ofYear = ((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;
  const season = SEASONS[Math.floor(ofYear / DAYS_PER_SEASON)]!;
  const date = `${year}년차 ${SEASON_NAMES[season]} ${(ofYear % DAYS_PER_SEASON) + 1}일`;
  return `${ownerName ? `${ownerName}의 집 · ` : ''}${date} 상량`;
}

/**
 * 목수 너울의 집 이야기 (주민 대화 — residentTalk.ts houseTalk). 할 말이 없으면 undefined.
 * 공사 중·저금통이 다 참은 늘, 모으는 중은 짝수 날만 (같은 말이 매번 나오지 않게)
 */
export function carpenterLine(h: HouseStyle | undefined, today: number): string | undefined {
  if (!h) return undefined;
  if (houseBuilding(h, today)) {
    const name = levelDef(h.build!.level).name;
    return h.build!.level >= HOUSE_RAISE_LEVEL
      ? `${name} 대들보는 제가 다듬어 뒀어요. 내일 아침 상량할 때 이름을 새겨 줄게요.`
      : `${name} 공사는 제가 밤새 지켜볼게요. 등대 불 보듯이요. 내일 아침이면 다 돼 있을 거예요.`;
  }
  const next = nextHouseLevel(h, today);
  if (!next) return undefined;
  const fund = h.fund ?? 0;
  if (fund >= next.gold)
    return `저금통이 다 찼다고요? 잡화점에서 공사를 시작하면 연장 챙겨서 바로 갈게요.`;
  if (fund > 0 && today % 2 === 0) {
    const mats = next.items
      .map((i) => (i.itemId === 'wood' ? '나무' : i.itemId === 'stone' ? '돌' : '재료'))
      .join('·');
    return `${next.name} 지을 저금통이 차오르고 있네요. ${mats}는 미리 넉넉히 모아 두세요.`;
  }
  return undefined;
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
