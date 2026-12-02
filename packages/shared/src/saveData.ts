// 저장 데이터 버전과 아이템 id 바뀜 처리 (서버 server/src/saveMigrate.ts)
//
// - 저장 모양이 바뀌면 SAVE_VERSION을 올리고, 서버 saveMigrate.ts MIGRATIONS에 옛 버전 → 새 버전 함수를 더함
// - 아이템 id를 바꾸면 ITEM_ID_RENAMES에 "옛 id: 새 id" 한 줄을 더함 (지우지 않음).
//   불러올 때 가방·출하함·상자·꾸미기·도감·화로·가방 의뢰·주민 부탁·편지의 옛 id가 새 id로 바뀜
//   (바꾸지 않고 그냥 지우면 상자·꾸미기에 있던 것이 사라질 수 있음)
// - 작물 id(data/crops.ts)를 바꾸면 CROP_ID_RENAMES에 한 줄. 농장 밭을 불러올 때 바뀜.
//   목록에 없는 작물(없앤 작물)은 시든 덩굴이 되어 낫으로 치울 수 있음 (씨앗 그대로 멈추지 않게)

/** 지금 저장 데이터 버전 (Character.saveVersion, 스냅샷 v) */
export const SAVE_VERSION = 1;

/** 바뀐 아이템 id: 옛 id → 새 id */
export const ITEM_ID_RENAMES: Readonly<Record<string, string>> = {};

/** 바뀐 작물 id: 옛 id → 새 id (농장 밭 FarmTile.crop) */
export const CROP_ID_RENAMES: Readonly<Record<string, string>> = {};

/** 옛 id면 새 id로 (여러 번 바뀌었어도 끝까지, 고리가 있어도 멈춤) */
export function renameItemId(
  id: string,
  renames: Readonly<Record<string, string>> = ITEM_ID_RENAMES,
): string {
  let cur = id;
  for (let i = 0; i < 16 && Object.hasOwn(renames, cur); i++) cur = renames[cur]!;
  return cur;
}
