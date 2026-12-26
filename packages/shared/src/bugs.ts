// 곤충 채집 (docs/GAME_DATA.md 48장). 바깥 맵마다 게임 시간 두 시간(실제 10분)에 한 번 몇 마리가 나타남.
// 같은 방에서는 누구에게나 같은 곤충이 보이고, 잡는 것은 사람마다 따로 (남이 잡아도 내 것은 남아 있음 — 먼저 잡기 경쟁 없음).
// 무엇이 어디에 나올지·잡혔는지는 서버가 정함. 잡은 기록은 그 시간대가 지나면 필요 없어 저장하지 않음 (bugBoard.ts)
import data from '../data/bugs.json' with { type: 'json' };
import type { MapId } from './constants.ts';
import type { GameTime, Season } from './gameClock.ts';
import type { FishGrade } from './items.ts';
import { levelOf } from './skills.ts';
import type { Weather } from './weather.ts';

export interface BugDef {
  id: string;
  name: string;
  grade: FishGrade;
  sellPrice: number;
  maps: readonly MapId[];
  seasons: readonly Season[];
  /** 낮(06~20시)·밤(20~06시)만 (없으면 언제나) */
  when?: 'day' | 'night';
  /** 비 오는 날만. 없는 것은 비 오는 날에 안 나옴 */
  rain?: boolean;
}

export const BUGS: readonly BugDef[] = data.bugs as BugDef[];
const byId = new Map(BUGS.map((b) => [b.id, b]));
export const bugById = (id: string | undefined) => (id ? byId.get(id) : undefined);

/** 곤충이 나오는 맵 */
export const BUG_MAPS: ReadonlySet<MapId> = new Set(BUGS.flatMap((b) => b.maps));

/** 한 맵에 한꺼번에 나타나는 수 */
export const BUGS_PER_MAP = 4;
/** 게임 시간 몇 시간마다 새로 나타나는지 (밤이 되는 20시와 아침 6시가 경계에 맞음) */
export const BUG_SLOT_HOURS = 2;
/** 채를 휘두를 때 기력 */
export const NET_ENERGY = 2;
/** 곤충 자리에서 이만큼(칸) 안이면 채가 닿음 */
export const NET_REACH = 2;
/** 이만큼 놓치면 날아가 버림 */
export const BUG_TRIES = 3;
/** 채집 XP */
export const BUG_XP: Record<FishGrade, number> = { common: 6, fine: 12, rare: 25 };
const RARE_CHANCE = 0.05;
const FINE_CHANCE = 0.25;
const CATCH: Record<FishGrade, number> = { common: 0.85, fine: 0.65, rare: 0.45 };

/** 시간대 번호 (게임 날과 시각으로 정해짐) */
export const bugSlot = (t: Pick<GameTime, 'absoluteDay' | 'hour'>): number =>
  Math.floor((t.absoluteDay * 24 + ((t.hour + 18) % 24)) / BUG_SLOT_HOURS);

export interface BugConditions {
  season: Season;
  hour: number;
  weather: Weather;
}

const isNight = (hour: number) => hour >= 20 || hour < 6;

/** 지금 이 맵에 나올 수 있는 곤충 */
export const bugsAvailable = (map: MapId, c: BugConditions): BugDef[] =>
  BUGS.filter(
    (b) =>
      b.maps.includes(map) &&
      b.seasons.includes(c.season) &&
      (!b.when || (b.when === 'night') === isNight(c.hour)) &&
      !!b.rain === (c.weather === 'rain'),
  );

/** 글 → 0~1 난수 여럿 (FNV-1a + mulberry32). 잡히는지는 서버가 따로 굴리므로 맞혀도 얻는 것이 없음 */
export function seededRand(key: string) {
  let a = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) a = Math.imul(a ^ key.charCodeAt(i), 0x01000193);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BugSeen {
  /** 이 시간대에서 몇 번째 */
  i: number;
  id: string;
  /** 칸 */
  x: number;
  y: number;
}

/** 이 시간대에 나타나는 곤충들. place = 맵(섬이면 주인까지), spots = 나올 수 있는 칸 */
export function bugsAt(
  place: string,
  map: MapId,
  slot: number,
  c: BugConditions,
  spots: readonly { x: number; y: number }[],
): BugSeen[] {
  const pool = bugsAvailable(map, c);
  if (!pool.length || !spots.length) return [];
  const rand = seededRand(`${place}:${slot}`);
  const out: BugSeen[] = [];
  for (let i = 0; i < BUGS_PER_MAP; i++) {
    const r = rand();
    const order: FishGrade[] =
      r < RARE_CHANCE
        ? ['rare', 'fine', 'common']
        : r < RARE_CHANCE + FINE_CHANCE
          ? ['fine', 'common']
          : ['common'];
    const from = order.map((g) => pool.filter((b) => b.grade === g)).find((l) => l.length) ?? pool;
    const id = from[Math.floor(rand() * from.length)]!.id;
    // 서로 다섯 칸은 떨어지게 (여러 번 골라도 안 되면 그냥 그 자리)
    let at = spots[Math.floor(rand() * spots.length)]!;
    for (let k = 0; k < 8; k++) {
      if (out.every((o) => Math.max(Math.abs(o.x - at.x), Math.abs(o.y - at.y)) >= 5)) break;
      at = spots[Math.floor(rand() * spots.length)]!;
    }
    out.push({ i, id, x: at.x, y: at.y });
  }
  return out;
}

/** 한 번 휘둘러 잡힐 확률: 등급마다 다르고, 채집 숙련도 한 레벨마다 +2%p */
export const netChance = (grade: FishGrade, foragingXp: number): number =>
  Math.min(0.98, CATCH[grade] + 0.02 * (levelOf(foragingXp) - 1));
