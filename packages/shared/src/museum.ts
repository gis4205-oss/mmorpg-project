// 마을 전시실 (마을회관 앞, docs/GAME_DATA.md 34장): 찾은 것을 종류마다 하나씩 마을에 맡김.
// 내 기록은 도감 JSON(collection.museum: 아이템 id → 맡긴 시각)에 있고, 마을 전시는 모두의 기록에서 가장 이른 것 —
// 그래서 맡긴 물건(가방)과 기록이 늘 한 저장에 들어감. 보상은 골드가 아닌 것만 (칭호·한정 벽지)
import { BUGS } from './bugs.ts';
import { itemById } from './items.ts';

export type MuseumWingId = 'old' | 'fish' | 'bug' | 'shine';

export interface MuseumWing {
  id: MuseumWingId;
  name: string;
  items: readonly string[];
}

export const MUSEUM_WINGS: readonly MuseumWing[] = [
  {
    id: 'old',
    name: '땅속의 옛것',
    items: ['pottery_shard', 'arrowhead', 'old_coin', 'shell_fossil'],
  },
  {
    id: 'fish',
    name: '물에 사는 이웃',
    items: [
      'crucian',
      'carp',
      'golden_carp',
      'catfish',
      'loach',
      'snakehead',
      'eel',
      'horse_mackerel',
      'mackerel',
      'sea_bream',
      'flounder',
      'moon_ray',
      'blind_fish',
      'crystal_shrimp',
      'lantern_fish',
      'ice_smelt',
      'minnow',
      'mandarin_fish',
      'cherry_trout',
      'sturgeon',
      'anchovy',
      'mullet',
      'cod',
      'squid',
    ],
  },
  {
    id: 'bug',
    name: '풀숲의 이웃',
    items: BUGS.map((b) => b.id),
  },
  {
    id: 'shine',
    name: '반짝이는 것',
    items: ['crystal', 'geode', 'pearl', 'meteor_shard', 'rainbow_crystal', 'black_pearl'],
  },
];

export const EXHIBITS: readonly string[] = MUSEUM_WINGS.flatMap((w) => w.items);
const EXHIBIT_SET: ReadonlySet<string> = new Set(EXHIBITS);
export const isExhibit = (itemId: string) => EXHIBIT_SET.has(itemId);
export const wingOf = (itemId: string) => MUSEUM_WINGS.find((w) => w.items.includes(itemId));

/** 아이템 id → 맡긴 시각 (ms) */
export type MuseumRecord = Record<string, number>;

/** 마을 전시 하나: 처음 맡긴 사람과 시각 */
export interface MuseumShown {
  name: string;
  at: number;
}

/** 내가 맡긴 수 보상 */
export const MUSEUM_FRIEND_AT = 5;
export const MUSEUM_FRIEND_TITLE = '전시실 벗';
export const MUSEUM_STYLE_AT = 12;
export const MUSEUM_STYLE = 'wall_museum';
/** 전시 종류가 늘어도 이미 받은 칭호가 사라지지 않게, 처음 전시실의 종류 수로 정해 둠 */
export const MUSEUM_TITLE_AT = 26;
export const MUSEUM_TITLE = '전시실 지킴이';

export const museumCount = (r: MuseumRecord | undefined) =>
  Object.keys(r ?? {}).filter(isExhibit).length;
export const museumFriend = (r: MuseumRecord | undefined) => museumCount(r) >= MUSEUM_FRIEND_AT;
export const museumDone = (r: MuseumRecord | undefined) => museumCount(r) >= MUSEUM_TITLE_AT;

/** DB 값 → 내 기록 (모르는 아이템·이상한 값은 버림, 하나도 없으면 undefined) */
export function cleanMuseum(raw: unknown): MuseumRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: MuseumRecord = {};
  for (const [id, at] of Object.entries(raw as Record<string, unknown>))
    if (isExhibit(id) && typeof at === 'number' && Number.isFinite(at) && at > 0) out[id] = at;
  return Object.keys(out).length ? out : undefined;
}

/** 맡길 수 없는 까닭 (맡길 수 있으면 null) */
export function exhibitProblem(mine: MuseumRecord | undefined, itemId: string): string | null {
  if (!isExhibit(itemId)) return '전시실에서 맡는 물건이 아니에요.';
  if (mine?.[itemId] !== undefined)
    return `${itemById(itemId)?.name ?? itemId}: 이미 하나 맡겼어요. 종류마다 하나씩이에요.`;
  return null;
}

/** 모두의 기록 → 마을 전시 (가장 먼저 맡긴 사람, 같은 때면 캐릭터 id 순서) */
export function museumShown(
  rows: readonly { characterId: string; name: string; museum: MuseumRecord }[],
): Record<string, MuseumShown> {
  const best = new Map<string, MuseumShown & { by: string }>();
  for (const r of rows)
    for (const [id, at] of Object.entries(r.museum)) {
      if (!isExhibit(id)) continue;
      const b = best.get(id);
      if (!b || at < b.at || (at === b.at && r.characterId < b.by))
        best.set(id, { name: r.name, at, by: r.characterId });
    }
  return Object.fromEntries([...best].map(([id, b]) => [id, { name: b.name, at: b.at }]));
}
