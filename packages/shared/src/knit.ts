// 털실로 짠 입을 것 (docs/GAME_DATA.md 47장): 작업대에서 만들면 가방에 들어오고, 들고 사용하면 옷장(반려동물 옷장)에 들어감.
// 가게에서는 팔지 않고, 옷장에 넣기 전에는 친구에게 선물할 수 있음
import { itemById } from './items.ts';
import { outfitItemById } from './outfit.ts';
import { petClothesById, type Pet } from './pet.ts';

/** 가방 물건 → 옷장에 들어가는 옷 (OUTFIT_ITEMS id) 또는 반려동물 옷 (PET_CLOTHES id) */
export const KNIT_WEAR: Readonly<Record<string, { outfit: string } | { pet: string }>> = {
  wool_earmuffs: { outfit: 'earmuffs_white' },
  pet_beanie: { pet: 'beanie' },
};
export const isKnitWear = (itemId: unknown): itemId is string =>
  typeof itemId === 'string' && Object.hasOwn(KNIT_WEAR, itemId);

/** 옷장에 넣을 수 없는 까닭 (넣을 수 있으면 null). 이미 있으면 물건은 그대로 남아 선물할 수 있음 */
export function knitWearProblem(
  itemId: string,
  owned: readonly string[],
  pet: Pet | null | undefined,
): string | null {
  const w = isKnitWear(itemId) ? KNIT_WEAR[itemId]! : null;
  if (!w) return '입을 수 있는 물건이 아니에요.';
  const name = itemById(itemId)?.name ?? itemId;
  if ('outfit' in w) {
    if (!outfitItemById(w.outfit)) return '입을 수 있는 물건이 아니에요.';
    return owned.includes(w.outfit) ? `${name}: 이미 옷장에 있어요. 친구에게 선물해 보세요.` : null;
  }
  if (!petClothesById(w.pet)) return '입을 수 있는 물건이 아니에요.';
  if (!pet) return '함께 사는 반려동물이 생기면 씌워 줄 수 있어요.';
  return pet.clothes?.includes(w.pet)
    ? `${name}: ${pet.name}에게 이미 있어요. 친구에게 선물해 보세요.`
    : null;
}
