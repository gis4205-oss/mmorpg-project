// 캐릭터 스냅샷: 경제(골드·가방·출하함·숙련도·꾸미기·상자·옷·도감·집 등)를 통째로 저장해 두고
// 문제가 생기면 그 캐릭터만 되돌림 (운영자 /스냅샷 · /복원, 웹 캐릭터 상세)
import {
  SAVE_VERSION,
  cleanBag,
  cleanHouseStyle,
  cleanPerks,
  emptyInventory,
  loadBarn,
  loadCoop,
  loadGreenhouse,
  loadPet,
} from '@mmo/shared';
import { upgradeEconomy } from './saveMigrate.ts';
import { emptyEconomy, type Economy } from './store.ts';

/** 캐릭터마다 남기는 스냅샷 수 (오래된 것부터 지움) */
export const SNAPSHOT_KEEP = 30;
/** 자동 스냅샷: 접속할 때, 마지막 자동 스냅샷이 이보다 오래됐으면 */
export const AUTO_SNAPSHOT_MS = 20 * 3600_000;

export type SnapshotKind = 'auto' | 'manual' | 'before-restore';
export const SNAPSHOT_KIND_LABEL: Record<SnapshotKind, string> = {
  auto: '자동',
  manual: '운영자',
  'before-restore': '복원 전',
};

export interface SnapshotRow {
  id: number;
  characterId: string;
  characterName: string;
  createdAt: Date;
  kind: SnapshotKind;
  /** 찍은 운영자 이름 (자동이면 null) */
  takenBy: string | null;
  note: string;
  gold: number;
  /** 가방 + 상자 아이템 개수 합 */
  items: number;
}

export interface SnapshotNew {
  characterId: string;
  characterName: string;
  kind: SnapshotKind;
  takenBy: string | null;
  note: string;
  economy: Economy;
}

/** 가방 + 보관 상자 안 아이템 개수 */
export function itemCount(e: Economy): number {
  let n = 0;
  for (const s of e.inventory) n += s?.quantity ?? 0;
  for (const d of e.decor) for (const s of d.items ?? []) n += s?.quantity ?? 0;
  return n;
}

/** 저장용 JSON (Date 등이 없는 순수 값) */
export const economyToJson = (e: Economy): Record<string, unknown> => ({
  ...(JSON.parse(JSON.stringify(e)) as Record<string, unknown>),
  // 읽을 수 없던 닭장·온실·외양간은 '?'로 적어 둠 (빠진 것 = 생기기 전과 헷갈리지 않게)
  ...(e.coop === undefined ? { coop: '?' } : {}),
  ...(e.greenhouse === undefined ? { greenhouse: '?' } : {}),
  ...(e.barn === undefined ? { barn: '?' } : {}),
  v: SAVE_VERSION,
});

/** 저장된 JSON → 경제. 모양이 깨졌으면 null (되돌리지 않음) */
export function economyFromJson(raw: unknown): Economy | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Economy>;
  if (typeof r.gold !== 'number' || !Number.isInteger(r.gold) || r.gold < 0) return null;
  if (!Array.isArray(r.inventory) || !Array.isArray(r.decor)) return null;
  const e: Economy = { ...emptyEconomy(), ...structuredClone(r) } as Economy;
  e.bag = cleanBag(e.bag);
  // 가방 길이 = 칸 수
  const inv = emptyInventory();
  while (inv.length < e.bag.size) inv.push(null);
  e.inventory.forEach((s, i) => {
    if (i < inv.length && s && typeof s.itemId === 'string' && s.quantity > 0) inv[i] = s;
  });
  e.inventory = inv;
  if (r.house !== undefined) e.house = cleanHouseStyle(r.house);
  if (typeof r.islandStars === 'number') e.islandStars = r.islandStars;
  // 특기가 없던 옛 스냅샷도 {} 로 (그냥 두면 DB의 지금 특기가 남음), 숙련도가 Lv5 아래인 특기는 뺌
  e.perks = cleanPerks(r.perks ?? {}, e.skills);
  // 반려동물이 생기기 전 스냅샷이면 지금 반려동물을 그대로 둠 (undefined는 저장하지 않음)
  e.pet = r.pet === undefined ? undefined : loadPet(r.pet);
  // 닭장·온실·외양간이 생기기 전 스냅샷이면 그것도 없던 때로 (지은 값이 골드로 돌아오므로). 읽을 수 없던 것은 그대로 둠
  e.coop = loadCoop(r.coop);
  e.greenhouse = loadGreenhouse(r.greenhouse);
  e.barn = loadBarn(r.barn);
  e.inventoryReady = true;
  delete (e as Partial<Economy> & { v?: unknown }).v;
  // 옛 스냅샷: 그때 버전·옛 아이템 id를 지금으로
  const v = (raw as { v?: unknown }).v;
  return upgradeEconomy(e, typeof v === 'number' && Number.isInteger(v) ? v : 0).economy;
}
