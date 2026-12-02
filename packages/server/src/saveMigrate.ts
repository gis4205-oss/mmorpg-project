// 저장 데이터 올리기: 옛 버전 → SAVE_VERSION, 옛 아이템 id → 새 id (shared/src/saveData.ts)
// DB에서 불러올 때(prismaStore.loadEconomy)와 스냅샷을 되돌릴 때(snapshot.ts) 부름
import {
  ITEM_ID_RENAMES,
  SAVE_VERSION,
  isDecorKind,
  itemById,
  renameItemId,
  type Inventory,
} from '@mmo/shared';
import type { Economy } from './store.ts';

/** 버전 n → n+1 (경제를 그 자리에서 고침). 저장 모양을 바꿀 때 한 줄씩 더함 */
const MIGRATIONS: Record<number, (e: Economy) => void> = {
  // 0 → 1: 버전을 적기 시작 (모양은 그대로)
  0: () => {},
};

export interface UpgradeResult {
  economy: Economy;
  /** 무엇이든 바뀌었는지 (버전이 올랐거나 id를 바꿈) */
  changed: boolean;
  /** 아이템 목록에 없는 id (지우지 않고 남겨 둠, 로그용) */
  unknown: string[];
}

/** 경제를 지금 버전으로. from = 저장된 버전 (없으면 0) */
export function upgradeEconomy(
  e: Economy,
  from: number,
  renames: Readonly<Record<string, string>> = ITEM_ID_RENAMES,
): UpgradeResult {
  let changed = false;
  for (let v = Math.max(0, from); v < SAVE_VERSION; v++) {
    MIGRATIONS[v]?.(e);
    changed = true;
  }
  const re = (id: string) => {
    const next = renameItemId(id, renames);
    if (next !== id) changed = true;
    return next;
  };
  const unknown = new Set<string>();
  const slots = (inv: Inventory) =>
    inv.map((s) => {
      if (!s) return s;
      const itemId = re(s.itemId);
      if (!itemById(itemId)) unknown.add(itemId);
      return itemId === s.itemId ? s : { ...s, itemId };
    });

  e.inventory = slots(e.inventory);
  e.shipping = e.shipping.map((s) => {
    const itemId = re(s.itemId);
    if (!itemById(itemId)) unknown.add(itemId);
    return itemId === s.itemId ? s : { ...s, itemId };
  });
  e.decor = e.decor.map((d) => {
    const kind = re(d.kind);
    const next = kind === d.kind ? d : { ...d, kind: isDecorKind(kind) ? kind : d.kind };
    return next.items ? { ...next, items: slots(next.items) } : next;
  });
  if (e.collection) {
    const found: Record<string, number> = {};
    for (const [id, at] of Object.entries(e.collection.found)) {
      const k = re(id);
      // 옛 id·새 id를 둘 다 가졌으면 먼저 얻은 시각
      found[k] = Math.min(found[k] ?? Infinity, at);
    }
    e.collection = { ...e.collection, found };
  }
  if (e.smelting) e.smelting = e.smelting.map((j) => ({ ...j, itemId: re(j.itemId) }));
  if (e.requests)
    e.requests = {
      ...e.requests,
      list: e.requests.list.map((r) => ({ ...r, itemId: re(r.itemId) })),
    };
  const progress: Record<string, number> = {};
  for (const [id, n] of Object.entries(e.bag.progress)) {
    const k = re(id);
    progress[k] = (progress[k] ?? 0) + n;
  }
  e.bag = { ...e.bag, progress };
  return { economy: e, changed, unknown: [...unknown] };
}
