// 새 섬의 첫 밭: 밭 입구 옆에 다 자란 제철 작물 몇 칸 — 첫 수확을 여섯 시간(게임 사흘) 기다리지 않고
// 섬에 처음 온 날 거두기 → 출하 → 그 자리에 심기를 바로 해 보게 (캐릭터를 만들 때 한 번만, 서버 api.ts)
import { cropById } from './data/crops.ts';
import type { FarmTileRecord } from './farm.ts';
import { islandLayout } from './island.ts';
import { itemById, startItemsFor } from './items.ts';
import { GIVE_MIN_XP } from './mail.ts';
import { seasonOfDay } from './weather.ts';

/** 가로 3칸 × 세로 2칸 (숙련도를 많이 주는 작물이면 가로를 줄임) */
export const STARTER_FIELD = { w: 3, h: 2 } as const;
/** 첫 밭을 다 거둬 얻는 숙련도 상한: XP 2배 이벤트에서도 이것만으로 거래·우편이 열리지 않게 (GIVE_MIN_XP의 절반 아래) */
export const STARTER_MAX_XP = Math.floor((GIVE_MIN_XP - 1) / 2);

/** 밭 입구(울타리가 열린 두 칸)의 왼쪽 칸 x 와, 입구에 맞닿은 밭 줄 y, 밭 안쪽 방향 */
export function fieldGate(seed: string): { x: number; y: number; into: 1 | -1 } {
  const layout = islandLayout(seed);
  const [x, y, w, h] = layout.field;
  const decor = layout.map.layers.find((l) => l.name === 'decor')!.data!;
  const at = (tx: number, ty: number) => decor[ty * layout.map.width + tx] ?? 0;
  for (const [edge, row, into] of [
    [y - 1, y, 1],
    [y + h, y + h - 1, -1],
  ] as const)
    for (let k = x; k < x + w - 1; k++)
      if (!at(k, edge) && !at(k + 1, edge)) return { x: k, y: row, into };
  // 울타리 없는 밭: 가운데 위쪽
  return { x: x + Math.floor(w / 2) - 1, y, into: 1 };
}

export function starterField(seed: string, today: number): FarmTileRecord[] {
  const seedItem = startItemsFor(seasonOfDay(today))
    .map((s) => itemById(s.itemId))
    .find((i) => i?.kind === 'seed');
  const crop = cropById(seedItem?.crop);
  if (!crop) return [];
  const [fx, , fw] = islandLayout(seed).field;
  const gate = fieldGate(seed);
  // 입구 앞은 비우고 오른쪽 옆부터 (오른쪽이 좁으면 왼쪽)
  const w = Math.min(STARTER_FIELD.w, Math.floor(STARTER_MAX_XP / (crop.xp * STARTER_FIELD.h)));
  const right = gate.x + 2 + w <= fx + fw;
  const x0 = right ? gate.x + 2 : gate.x - w;
  const out: FarmTileRecord[] = [];
  for (let j = 0; j < STARTER_FIELD.h; j++)
    for (let i = 0; i < w; i++)
      out.push({
        x: x0 + i,
        y: gate.y + j * gate.into,
        crop: crop.id,
        growth: crop.growDays,
        wateredDay: today,
        withered: false,
        day: today,
      });
  return out;
}
