// MapRoom 기능: 꾸미기·보관 상자 ───────────────────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  type ChestLabelMessage,
  cleanChestLabel,
  type DecorTurnMessage,
  type DecorPushMessage,
  canPush,
  isPushDir,
  pushedDecor,
  canTurn,
  PHOTO_FRAME,
  isPhoto,
  photoKey,
  weekKey,
  type PhotoFrameMessage,
  isFlowerBed,
  bouquetColor,
  encodeVaseBloom,
  vaseBloom,
  putInVase,
  emptyCollection,
  nextFlower,
  FLOWER_COLORS,
  FLOWER_WATER_MAX,
  crossesAround,
  rollBloom,
  recordBloom,
  canPaint,
  nextPaint,
  FURNITURE_PAINTS,
  nextRot,
  CHEST_SIZE,
  DECOR_BLOCKS,
  PLAYER_BOX,
  chestEmpty,
  BARN,
  COOP,
  GREENHOUSE,
  greenhouseLook,
  decorGrid,
  emptyChest,
  decorAllowed,
  decorDistance,
  decorFoot,
  decorKey,
  decorTiles,
  isUnderlay,
  isWallDecor,
  decorOf,
  TOOL_RANGE,
  decorMapOf,
  isDecorKind,
  placeProblem,
  putInChest,
  reservedTiles,
  ATTIC_LEVEL,
  houseGuardLevel,
  houseReserved as stairReserved,
  atticDecorPathOk,
  takeFromChest,
  tileBlocked,
  type ChestMessage,
  type ChestMoveMessage,
  type ChestOpenMessage,
  type DecorRecord,
  INTERACT_RANGE,
  MESSAGE,
  type TreeShakenMessage,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  groundOf,
  isSlotIndex,
  itemById,
  removeAt,
  tileKey,
  FRUIT_TREES,
  SEASON_NAMES,
  isFruitTree,
  treeDaysLeft,
  treeFruitToday,
  treeGrown,
  addTankFish,
  decorFish,
  decorFishText,
  encodeDecorFish,
  fishById,
  tankCapacity,
  tankFishes,
  josa,
  nextPrintFish,
  SNOWBALL_ENERGY,
  SNOWMAN_STYLES,
  type SnowGatheredMessage,
  type PhotoLikeMessage,
  bouquetFor,
  BOUQUET_MAX,
  canPickBouquet,
  recordPaint,
  BEEHIVE,
  WORK_MAX,
  isIslandWork,
  petWaiting,
  type FarmTileRecord,
} from '@mmo/shared';
import type { Player } from '../schema.ts';
import { Decor } from '../schema.ts';
import { isLive, type Sim } from '../roomTypes.ts';
import { grantBookStyles, queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { broadcastGuestbook, notice } from './guestbook.ts';
import { workPickup } from './islandWorks.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';
import type { Economy } from '../../store.ts';

// ── 꾸미기·보관 상자 ─────────────────────────────────
/** 꾸미기 상태·충돌을 room.decor에 맞춤 */
export function syncDecor(room: RoomCore) {
  room.grid = decorGrid(room.info.grid, room.decor.values());
  for (const key of [...room.state.decor.keys()])
    if (!room.decor.has(key)) room.state.decor.delete(key);
  for (const [key, d] of room.decor) {
    const cur = room.state.decor.get(key);
    if (cur?.kind === d.kind) {
      // 돌리기·이름표: 같은 꾸미기의 값만 바꿈 (클라이언트는 onChange로 다시 그림)
      if (cur.rot !== (d.rot ?? 0)) cur.rot = d.rot ?? 0;
      if (cur.label !== labelOf(room, d)) cur.label = labelOf(room, d);
      if (cur.planted !== (d.planted ?? -1)) cur.planted = d.planted ?? -1;
      if (cur.paint !== paintOf(room, d)) cur.paint = paintOf(room, d);
      if (cur.hearts !== heartsOf(room, d)) cur.hearts = heartsOf(room, d);
      continue;
    }
    const v = new Decor();
    v.x = d.x;
    v.y = d.y;
    v.kind = d.kind;
    v.rot = d.rot ?? 0;
    v.label = labelOf(room, d);
    v.planted = d.planted ?? -1;
    v.paint = paintOf(room, d);
    v.hearts = heartsOf(room, d);
    v.shaken = -1;
    room.state.decor.set(key, v);
  }
}

/** 화면에 보일 칠. 닭장·온실·외양간은 단계 (바뀌면 features/coop.ts tickHens·greenhouse.ts tickGreenhouse·barn.ts tickBarn이 맞춤) */
const paintOf = (room: RoomCore, d: DecorRecord): number =>
  d.kind === COOP
    ? (room.coop?.level ?? 1)
    : d.kind === GREENHOUSE
      ? (room.greenhouse?.level ?? 1)
      : d.kind === BARN
        ? (room.barn?.level ?? 1)
        : (d.paint ?? 0);

/** 화면에 보일 글. 온실은 유리 너머로 자라는 것 (저장하는 기록에는 적지 않음) */
const labelOf = (room: RoomCore, d: DecorRecord): string =>
  d.kind === GREENHOUSE
    ? room.greenhouse
      ? greenhouseLook(room.greenhouse)
      : ''
    : (d.label ?? '');

/** 놓인 꾸미기 하나의 칠·글을 지금 것으로 */
export function showDecorLook(room: RoomCore, d: DecorRecord) {
  const v = room.state.decor.get(decorKey(d));
  if (!v) return;
  if (v.paint !== paintOf(room, d)) v.paint = paintOf(room, d);
  if (v.label !== labelOf(room, d)) v.label = labelOf(room, d);
}

/** 사진 액자에 걸린 사진이 받은 ♥ (사진이 아니면 0) */
function heartsOf(room: RoomCore, d: DecorRecord): number {
  if (d.kind !== PHOTO_FRAME || !isPhoto(d.label)) return 0;
  return Math.min(65535, room.photoHearts.get(photoKey(d.label)) ?? 0);
}

/** 사진 ♥가 바뀜: 액자 상태의 ♥만 다시 */
export function syncPhotoHearts(room: RoomCore) {
  for (const [key, d] of room.decor) {
    const st = room.state.decor.get(key);
    if (st && st.hearts !== heartsOf(room, d)) st.hearts = heartsOf(room, d);
  }
}

/** 열매나무를 오늘 흔들었는지(마지막으로 흔든 날)를 상태에 (손님도 떨어진 열매 그림을 맞게 봄) */
export function syncTreeShaken(room: RoomCore, gathered: Record<string, number>) {
  for (const [key, d] of room.decor) {
    if (!isFruitTree(d.kind)) continue;
    const st = room.state.decor.get(key);
    const day = gathered[`tree:${d.x},${d.y}`] ?? -1;
    if (st && st.shaken !== day) st.shaken = day;
  }
}

/** 주인 경제의 꾸미기 중 이 맵 것만 이 룸의 것으로 바꿈 (다른 맵 것은 그대로) */
export function withRoomDecor(room: RoomCore, all: DecorRecord[]): DecorRecord[] {
  const here = room.mapId === 'house' ? 'house' : 'farm';
  return [...all.filter((d) => decorMapOf(d) !== here), ...room.decor.values()];
}

/** 운영자가 주인을 스냅샷으로 되돌림: 열려 있는 룸의 꾸미기·상자·섬 넓이·반려동물도 그때 것으로 */
export function showRestored(room: RoomCore, eco: Economy, tiles?: FarmTileRecord[]) {
  const here = room.mapId === 'house' ? 'house' : 'farm';
  room.decor.clear();
  for (const d of structuredClone(eco.decor))
    if (decorMapOf(d) === here) room.decor.set(decorKey(d), d);
  room.state.farmLevel = eco.farmLevel;
  room.pet = eco.pet;
  room.petWaits = petWaiting(eco.pet, eco.skills);
  room.coop = eco.coop;
  room.greenhouse = eco.greenhouse;
  room.barn = eco.barn;
  syncDecor(room);
  syncTreeShaken(room, eco.gathered);
  if (!tiles || room.mapId !== 'farm') return;
  room.farm.clear();
  room.state.tiles.clear();
  room.farmDirty = false;
  room.putFarm(tiles);
}

/** 꾸미기가 바뀜: 주인 경제에 넣고 가방과 한 트랜잭션으로 바로 저장 */
export function decorChanged(room: RoomCore, sim: Sim) {
  syncDecor(room);
  sim.eco.decor = withRoomDecor(room, sim.eco.decor);
  sim.decorDirty = true;
  void queueEconomySave(room, sim, []);
}

/** (x, y) 칸을 차지한 가구·꾸미기 (러그는 빼고) */
export function objectAt(room: RoomCore, x: number, y: number): DecorRecord | undefined {
  const one = room.decor.get(tileKey(x, y));
  if (one && decorFoot(one.kind)[0] * decorFoot(one.kind)[1] === 1) return one;
  for (const d of room.decor.values())
    if (!isUnderlay(d.kind) && decorTiles(d).some(([tx, ty]) => tx === x && ty === y)) return d;
  return undefined;
}

/** (x, y) 칸에 깔린 러그 */
export function underAt(room: RoomCore, x: number, y: number): DecorRecord | undefined {
  for (const d of room.decor.values())
    if (isUnderlay(d.kind) && decorTiles(d).some(([tx, ty]) => tx === x && ty === y)) return d;
  return undefined;
}

/** (x, y) 칸의 꾸미기: 위에 놓인 가구가 먼저, 없으면 러그 */
export function decorAt(room: RoomCore, x: number, y: number): DecorRecord | undefined {
  return objectAt(room, x, y) ?? underAt(room, x, y);
}

/** 누가 (x, y) 칸에 발을 걸치고 서 있는지 */
export function someoneOn(room: RoomCore, x: number, y: number): boolean {
  const { halfW, halfH } = PLAYER_BOX;
  let found = false;
  room.state.players.forEach((p) => {
    const x0 = Math.floor((p.x - halfW) / TILE_SIZE);
    const x1 = Math.ceil((p.x + halfW) / TILE_SIZE) - 1;
    const y0 = Math.floor((p.y - halfH) / TILE_SIZE);
    const y1 = Math.ceil((p.y + halfH) / TILE_SIZE) - 1;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) found = true;
  });
  return found;
}

export function placeDecor(
  room: RoomCore,
  client: Client,
  sim: Sim,
  slot: number,
  x: number,
  y: number,
  guest: boolean,
) {
  if (guest || !room.owner)
    return notice(
      room,
      client,
      room.mapId === 'house'
        ? '가구는 내 집에만 놓을 수 있어요.'
        : '꾸미기는 내 농장에만 놓을 수 있어요.',
      'error',
    );
  const kind = sim.eco.inventory[slot]?.itemId;
  if (!isDecorKind(kind)) return;
  const here = room.mapId === 'house' ? 'house' : 'farm';
  // 여러 칸 가구: 차지하는 칸 모두 검사. 러그 위에는 가구를 놓을 수 있고, 러그끼리는 안 겹침
  const tiles = decorTiles({ x, y, kind });
  const under = isUnderlay(kind);
  const wrong = decorAllowed(kind, here)
    ? {}
    : { wrongMap: here === 'house' ? ('farm' as const) : ('house' as const) };
  const occupied = tiles.some(([tx, ty]) =>
    under ? underAt(room, tx, ty) : objectAt(room, tx, ty),
  );
  const problem = isWallDecor(kind)
    ? // 벽에 거는 것: 벽지 칸에만 (벽은 원래 막힌 칸이라 다른 검사는 없음)
      placeProblem({
        ...wrong,
        notWall: tiles.some(([tx, ty]) => decorOf(room.mapData, tx, ty) !== TILE_GID.IN_WALL),
        mapBlocked: false,
        water: false,
        // 다락 계단이 지나가는 벽에는 걸 수 없음
        reserved: tiles.some(([tx, ty]) => houseReserved(room, tx, ty)),
        tilled: false,
        occupied,
        someoneThere: false,
        count: room.decor.size,
      })
    : placeProblem({
        ...wrong,
        mapBlocked: tiles.some(([tx, ty]) => tileBlocked(room.info.grid, tx, ty)),
        water: tiles.some(([tx, ty]) => groundOf(room.mapData, tx, ty) === TILE_GID.WATER),
        reserved: tiles.some(([tx, ty]) => reservedAt(room, tx, ty)),
        tilled: tiles.some(([tx, ty]) => room.farm.has(tileKey(tx, ty))),
        occupied,
        someoneThere: DECOR_BLOCKS[kind] && tiles.some(([tx, ty]) => someoneOn(room, tx, ty)),
        stairPath: cutsStairPath(room, { x, y, kind, map: 'house' }),
        count: room.decor.size,
        notWinter: kind === 'snowman' && room.worldClock.time().season !== 'winter',
        ...(isFruitTree(kind)
          ? { trees: [...room.decor.values()].filter((d) => isFruitTree(d.kind)).length }
          : {}),
        ...(isIslandWork(kind)
          ? {
              works: {
                name: itemById(kind)?.name ?? kind,
                count: [...room.decor.values()].filter((d) => d.kind === kind).length,
                max: WORK_MAX[kind]!,
              },
            }
          : {}),
      });
  if (problem) return notice(room, client, problem, 'error');
  room.decor.set(decorKey({ x, y, kind }), {
    x,
    y,
    kind,
    ...(here === 'house' ? { map: 'house' as const } : {}),
    ...(kind === 'chest' ? { items: emptyChest() } : {}),
    // 어린 나무: 심은 날부터 TREE_GROW_DAYS일 뒤 열매나무
    // 벌통: 놓은 날부터 꿀을 모음
    ...(isFruitTree(kind) || kind === BEEHIVE ? { planted: room.state.day } : {}),
  });
  sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
  sendUpdate(room, sim, { slots: [slot] });
  decorChanged(room, sim);
}

export function pickUpDecor(
  room: RoomCore,
  client: Client,
  sim: Sim,
  d: DecorRecord,
  guest: boolean,
) {
  if (guest) return notice(room, client, '친구 농장의 꾸미기는 거둘 수 없어요.', 'error');
  if (d.kind === 'chest' && !chestEmpty(d.items))
    return notice(room, client, '상자를 비운 뒤에 거둘 수 있어요.', 'error');
  // 섬 설비: 다 된 것은 먼저 거둬야 하고, 마르는 중인 것은 널었던 것 그대로 돌려받음
  const work = isIslandWork(d.kind) ? workPickup(room, sim, d) : { back: null };
  if ('problem' in work) return notice(room, client, work.problem, 'error');
  // 어항 안 물고기도 같이 가방으로 (모두 들어갈 자리가 있어야)
  const inTank = tankFishes(d.kind, d.label);
  let inv = sim.eco.inventory;
  const changed = new Set<number>();
  for (const [id, n] of [
    [d.kind, 1],
    ...inTank.map((f) => [f, 1]),
    ...(work.back ? [[work.back.itemId, work.back.quantity]] : []),
  ] as [string, number][]) {
    const r = addItem(inv, id, n);
    if (!r.ok) return notice(room, client, '가방이 가득 찼어요.', 'error');
    inv = r.inventory;
    r.changed.forEach((i) => changed.add(i));
  }
  room.decor.delete(decorKey(d));
  sim.eco.inventory = inv;
  // 거둔 꾸미기·어항 물고기는 원래 가진 것이 돌아온 것 (상자에서 꺼낸 것처럼 도감에 새로 기록하지 않음)
  sendUpdate(room, sim, { slots: [...changed], collect: false });
  decorChanged(room, sim);
  const fishName = inTank.map((id) => ` · +1 ${itemById(id)?.name ?? id}`).join('');
  const hung = work.back
    ? ` · +${work.back.quantity} ${itemById(work.back.itemId)?.name ?? work.back.itemId}`
    : '';
  notice(room, client, `+1 ${itemById(d.kind)?.name ?? d.kind}${fishName}${hung}`, 'harvest');
}

/** 어항에 물고기 넣기 (주인만, 물고기를 들고 Space). 가득 차 있으면 가장 먼저 넣은 물고기를 놓아줌 (작은 어항 1, 큰 어항 BIG_TANK_MAX) */
export function putFishInTank(
  room: RoomCore,
  client: Client,
  sim: Sim,
  d: DecorRecord,
  slot: number,
  guest: boolean,
) {
  if (guest) return notice(room, client, '친구 집 어항에는 넣을 수 없어요.', 'error');
  const held = sim.eco.inventory[slot];
  if (!held || !fishById(held.itemId)) return;
  const next = addTankFish(d.kind, d.label, held.itemId);
  sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
  d.label = next.label;
  sendUpdate(room, sim, { slots: [slot] });
  decorChanged(room, sim);
  const name = itemById(held.itemId)?.name ?? held.itemId;
  const cap = tankCapacity(d.kind);
  const freedName = next.freed ? (itemById(next.freed)?.name ?? next.freed) : '';
  const freed = freedName
    ? ` (${cap > 1 ? '먼저 넣은 ' : ''}${freedName}${josa(freedName, '은')} 놓아줬어요)`
    : cap > 1
      ? ` (${next.count}/${cap})`
      : '';
  const tank = itemById(d.kind)?.name ?? '어항';
  notice(room, client, `${tank}에 ${name}${josa(name, '을')} 넣었어요${freed}`, 'info');
}

/**
 * 답례 꽃병에 색 꽃다발 꽂기 (shared flowerBreed.ts vaseBloom): 꽃다발 하나를 쓰고, 꽂은 날부터
 * VASE_FRESH_DAYS일 싱싱함 (집 온기 '초록'). 이미 꽂힌 꽃은 새 꽃으로 바꿈. 주인만
 */
export function putBouquetInVase(
  room: RoomCore,
  client: Client,
  sim: Sim,
  d: DecorRecord,
  slot: number,
  guest: boolean,
) {
  if (guest) return notice(room, client, '친구 집 꽃병에는 꽂을 수 없어요.', 'error');
  const held = sim.eco.inventory[slot];
  if (!held) return;
  const color = bouquetColor(held.itemId);
  if (!color) return notice(room, client, '색이 있는 꽃다발만 꽂을 수 있어요.', 'error');
  const today = room.state.day;
  const before = vaseBloom(d.kind, d.label);
  const put = putInVase(before, color, today);
  if ('problem' in put) return notice(room, client, put.problem, 'info');
  sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
  d.label = encodeVaseBloom(put.bloom);
  sendUpdate(room, sim, { slots: [slot] });
  decorChanged(room, sim);
  const vase = itemById(d.kind)?.name ?? '꽃병';
  const colorName = (c: number) => FLOWER_COLORS[c]?.name ?? '꽃';
  const name = colorName(color);
  const text = !put.mixed
    ? `${vase}에 ${name}${josa(name, '을')} 꽂았어요${before ? ' (전에 꽂은 꽃은 정리했어요)' : ''}`
    : put.dropped
      ? `${vase}에서 먼저 꽂은 ${colorName(put.dropped)}${josa(colorName(put.dropped), '은')} 정리하고 ${name}${josa(name, '을')} 섞어 꽂았어요`
      : `${vase}의 ${colorName(put.bloom.color)} 곁에 ${name}${josa(name, '을')} 섞어 꽂았어요`;
  notice(room, client, `${text} — 일주일쯤 싱싱해요`, 'info');
}

/**
 * 물뿌리개로 꽃 화단에 물 주기 (shared flowerBreed.ts): 화단마다 하루 한 번, 섬 하루 FLOWER_WATER_MAX번.
 * 바로 옆 화단과 색 짝이 맞으면 가끔 새 색이 피어 이 화단이 그 색으로 바뀜 (처음 피운 색은 도감)
 */
export function waterFlowerBed(
  room: RoomCore,
  client: Client,
  sim: Sim,
  d: DecorRecord,
  guest: boolean,
) {
  if (guest) return notice(room, client, '섬 주인만 화단을 돌볼 수 있어요.', 'error');
  const today = room.state.day;
  const key = `bloom:${d.x},${d.y}`;
  if ((sim.eco.gathered[key] ?? -1) >= today)
    return notice(room, client, '오늘은 이 화단에 물을 줬어요. 내일 또 주세요.', 'info');
  // 섬 하루 횟수: bloom#1..N 칸에 날짜를 적음 (gathered 값은 날짜로만 다뤄짐 — 채집 정리가 지난 날 값을 지움)
  let count = 0;
  while (count < FLOWER_WATER_MAX && sim.eco.gathered[`bloom#${count + 1}`] === today) count++;
  if (count >= FLOWER_WATER_MAX)
    return notice(room, client, '오늘은 화단에 물을 충분히 줬어요. 내일 또 주세요.', 'info');
  const neighbors: number[] = [];
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const n = objectAt(room, d.x + dx, d.y + dy);
    if (n && isFlowerBed(n.kind)) neighbors.push(n.paint ?? 0);
  }
  const crosses = crossesAround(d.paint ?? 0, neighbors);
  const child = rollBloom(crosses, room.ctx.rand);
  sim.eco.gathered = {
    ...sim.eco.gathered,
    [key]: today,
    [`bloom#${count + 1}`]: today,
  };
  if (child === null) {
    void queueEconomySave(room, sim, []);
    return notice(
      room,
      client,
      crosses.length
        ? '꽃 화단에 물을 줬어요. 옆 화단과 어울려 새 색이 필지도 몰라요.'
        : '꽃 화단에 물을 줬어요. 색이 다른 화단을 바로 옆에 두면 새 색이 필 수도 있어요.',
      'info',
    );
  }
  d.paint = child;
  const first = recordBloom((sim.eco.collection ??= emptyCollection()), child, Date.now());
  decorChanged(room, sim);
  if (first) sendCollection(room, sim);
  const name = FLOWER_COLORS[child]!.name;
  notice(
    room,
    client,
    `꽃 화단에 ${name}${josa(name, '이')} 피었어요!${first ? ' 처음 피운 색이에요 (도감).' : ''}`,
    'info',
  );
}

/** 내 집 사진 액자에 사진 걸기 (shared photoFrame.ts): 주인만, 2칸 안, 같은 사진도 다시 걸 수 있음 */
export function handlePhotoFrame(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player) return;
  const m = msg as Partial<PhotoFrameMessage> | null;
  if (!Number.isInteger(m?.x) || !Number.isInteger(m?.y)) return;
  if (room.mapId !== 'house' || !room.owner || sim.accountId !== room.owner)
    return notice(room, client, '사진은 내 집 액자에만 걸 수 있어요.', 'error');
  if (!isPhoto(m!.photo)) return notice(room, client, '사진을 읽지 못했어요.', 'error');
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const d = objectAt(room, m!.x!, m!.y!);
  if (!d || d.kind !== PHOTO_FRAME) return;
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  if (decorDistance(px, py, d) > TOOL_RANGE)
    return notice(room, client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
  d.label = m!.photo!;
  room.broadcastAct(client, player);
  decorChanged(room, sim);
  notice(room, client, '사진 액자에 사진을 걸었어요.', 'info');
}

/** 색이 있는 꽃 화단에서 Space: 꽃다발 (화단마다 하루 한 번 `pick:x,y`, 섬 하루 BOUQUET_MAX개 `bouquet#n`) */
export function pickBouquet(
  room: RoomCore,
  client: Client,
  sim: Sim,
  d: DecorRecord,
  guest: boolean,
) {
  if (guest) return notice(room, client, '섬 주인만 꽃을 꺾을 수 있어요.', 'error');
  if (!canPickBouquet(d.paint))
    return notice(
      room,
      client,
      '섞어 심은 화단은 꽃다발로 꺾기 어려워요. E로 색을 골라 주세요.',
      'info',
    );
  const today = room.state.day;
  const key = `pick:${d.x},${d.y}`;
  if ((sim.eco.gathered[key] ?? -1) >= today)
    return notice(room, client, '오늘은 이 화단 꽃을 꺾었어요. 내일 또 펴요.', 'info');
  let count = 0;
  while (count < BOUQUET_MAX && sim.eco.gathered[`bouquet#${count + 1}`] === today) count++;
  if (count >= BOUQUET_MAX)
    return notice(room, client, '오늘은 꽃을 충분히 꺾었어요. 화단도 쉬어야죠.', 'info');
  const added = addItem(sim.eco.inventory, bouquetFor(d.paint!), 1);
  if (!added.ok) return notice(room, client, '가방이 가득 찼어요.', 'error');
  sim.eco.inventory = added.inventory;
  sim.eco.gathered = { ...sim.eco.gathered, [key]: today, [`bouquet#${count + 1}`]: today };
  sendUpdate(room, sim, { slots: added.changed });
  void queueEconomySave(room, sim, []);
  notice(room, client, `+1 ${itemById(bouquetFor(d.paint!))?.name ?? '꽃다발'}`, 'harvest');
}

const liking = new WeakSet<Sim>();

/** 손님이 사진이 걸린 액자에 ♥: 이 집에 게임 하루 한 번 (손님 gathered `photo-like:<주인>`), 주인에게 알림, 방 모두에게 ♥ */
export async function handlePhotoLike(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player) return;
  const m = msg as Partial<PhotoLikeMessage> | null;
  if (!Number.isInteger(m?.x) || !Number.isInteger(m?.y)) return;
  const owner = room.ownerCharacterId;
  if (room.mapId !== 'house' || !owner || sim.accountId === room.owner)
    return notice(room, client, '♥는 놀러 간 집의 사진 액자에 남겨요.', 'error');
  const d = objectAt(room, m!.x!, m!.y!);
  if (!d || d.kind !== PHOTO_FRAME || !isPhoto(d.label)) return;
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  if (decorDistance(px, py, d) > TOOL_RANGE)
    return notice(room, client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
  const today = room.state.day;
  const key = `photo-like:${owner}`;
  if (sim.eco.gathered[key] === today)
    return notice(room, client, '오늘은 이 집 사진에 ♥를 남겼어요. 내일 또 와요.', 'info');
  // 확인을 기다리는 동안 또 눌러도 한 번만
  if (liking.has(sim)) return;
  // 이 사진의 ♥ (기다리는 사이 사진을 바꿔도 누른 사진에)
  const photo = photoKey(d.label!);
  const label = d.label!;
  liking.add(sim);
  let counted: boolean;
  try {
    if (await room.ctx.social.blocksAsync(owner, sim.characterId))
      return notice(room, client, '이 집 사진에는 ♥를 남길 수 없어요.', 'error');
    // 기다리는 사이 나갔거나·밀려났거나·내보내졌으면 하지 않음
    if (!isLive(room.ctx, sim, client.sessionId) || sim.evicted) return;
    // 하루 한 번과 방명록 수는 DB 한 줄이 함께 정함 (HouseGuest.photoLikeDay·photoLikes) — gathered는 빠른 확인용
    counted = await room.ctx.store.addPhotoLike(owner, sim.characterId, today, photo, {
      week: weekKey(),
      label,
    });
  } catch (err) {
    console.error('[house] 사진 ♥ 실패', err);
    return notice(room, client, '♥를 남기지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
  } finally {
    liking.delete(sim);
  }
  // DB가 셈한 ♥는 누른 손님이 그사이 나갔어도 이 집 사진 수에 (리본·사진 모음)
  if (counted) {
    room.photoHearts.set(photo, (room.photoHearts.get(photo) ?? 0) + 1);
    syncPhotoHearts(room);
  }
  // 기다리는 사이 나간 접속의 경제는 건드리지 않음 (새 접속의 저장을 덮지 않게 — 하루 한 번은 DB가 지킴)
  if (!isLive(room.ctx, sim, client.sessionId) || sim.dead) return;
  sim.eco.gathered = { ...sim.eco.gathered, [key]: today };
  sim.ecoDirty = true;
  if (!counted)
    return notice(room, client, '오늘은 이 집 사진에 ♥를 남겼어요. 내일 또 와요.', 'info');
  // 방의 사람마다: 누른 사람을 차단한 사람에게는 보내지 않음 (이모트와 같음)
  const out = { x: d.x, y: d.y, name: sim.name } satisfies PhotoLikeMessage;
  for (const other of room.sims.values())
    if (!room.ctx.social.blocks(other.characterId, sim.characterId))
      other.client.send(MESSAGE.photoLike, out);
  notice(room, client, '사진에 ♥를 남겼어요!', 'info');
  room.ctx.social.notice(owner, `${sim.name}님이 내 사진 액자에 ♥를 남겼어요.`);
  void broadcastGuestbook(room).catch((err: unknown) =>
    console.error('[house] 방명록 보내기 실패', err),
  );
}

/** 칠 붓을 들고 내 집 가구를 바라보고 Space: 다음 색 (shared furniturePaint.ts, 값 없음) */
export function paintDecor(
  room: RoomCore,
  client: Client,
  sim: Sim,
  d: DecorRecord,
  guest: boolean,
) {
  if (guest) return notice(room, client, '친구 집 가구는 칠할 수 없어요.', 'error');
  if (!canPaint(d.kind))
    return notice(room, client, '칠 붓으로는 집 안 가구만 칠할 수 있어요.', 'error');
  const paint = nextPaint(d.paint);
  if (paint) d.paint = paint;
  else delete d.paint;
  // 처음 칠해 본 색은 도감에 (가구 탭) — 먼저 적어 가구 색과 한 저장(decorChanged)에
  const first = recordPaint((sim.eco.collection ??= emptyCollection()), paint, Date.now());
  decorChanged(room, sim);
  const name = itemById(d.kind)?.name ?? d.kind;
  if (first) {
    sendCollection(room, sim);
    // 일곱 색을 다 칠해 봤으면 한정 벽지·칭호 (알림은 칠 알림 뒤에)
    queueMicrotask(() => {
      grantBookStyles(room, sim);
      refreshTitle(room, sim);
    });
  }
  notice(
    room,
    client,
    `${name}: ${FURNITURE_PAINTS[paint]}${first ? ' (처음 칠한 색 · 도감에 기록)' : ''}`,
    'info',
  );
}

/** 내 집 가구 돌리기: 앞모습 → 옆으로 → (좌우가 다르면) 반대쪽 옆 → 앞모습 */
export function handleDecorTurn(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player) return;
  const m = msg as Partial<DecorTurnMessage> | null;
  if (!Number.isInteger(m?.x) || !Number.isInteger(m?.y)) return;
  if (!room.owner || sim.accountId !== room.owner)
    return notice(
      room,
      client,
      room.mapId === 'house' ? '가구는 내 집에서만 돌릴 수 있어요.' : '내 섬에서만 꾸밀 수 있어요.',
      'error',
    );
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const d = objectAt(room, m!.x!, m!.y!) ?? underAt(room, m!.x!, m!.y!);
  if (!d) return;
  // 꽃 화단: E로 꽃 색 (섞어 심기 → 빨강·노랑·하양 → 피워 본 색)
  if (isFlowerBed(d.kind)) {
    const px = Math.floor(player.x / TILE_SIZE);
    const py = Math.floor(player.y / TILE_SIZE);
    if (decorDistance(px, py, d) > TOOL_RANGE)
      return notice(room, client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
    const next = nextFlower(d.paint ?? 0, sim.eco.collection?.blooms);
    if (next) d.paint = next;
    else delete d.paint;
    room.broadcastAct(client, player);
    decorChanged(room, sim);
    return notice(room, client, `꽃 화단: ${FLOWER_COLORS[next]!.name}`, 'info');
  }
  if (!canTurn(d.kind) && d.kind !== 'fish_print')
    return notice(room, client, '이 가구는 돌릴 수 없어요.', 'error');
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  if (decorDistance(px, py, d) > TOOL_RANGE)
    return notice(room, client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
  // 물고기 탁본: E로 크기 기록이 있는 다음 물고기 (그 순간의 기록을 그대로 걸어 둠)
  if (d.kind === 'fish_print') {
    const next = nextPrintFish(sim.eco.collection?.sizes, decorFish(d.kind, d.label));
    if (!next)
      return notice(room, client, '아직 크기 기록이 없어요. 물고기를 잡으면 기록돼요.', 'error');
    d.label = encodeDecorFish(next);
    room.broadcastAct(client, player);
    decorChanged(room, sim);
    return notice(room, client, `탁본: ${decorFishText(next)}`, 'info');
  }
  const rot = nextRot(d.kind, d.rot);
  const problem = moveProblem(room, d, { ...d, rot });
  if (problem) return notice(room, client, `돌릴 자리가 없어요. ${problem}`, 'error');
  if (rot) d.rot = rot;
  else delete d.rot;
  room.broadcastAct(client, player);
  decorChanged(room, sim);
  if (d.kind === 'snowman') notice(room, client, `눈사람 꾸밈: ${SNOWMAN_STYLES[rot]}`, 'info');
}

/**
 * 눈 오는 날 섬(내 섬·친구 섬)에서 맨손으로 빈 땅에 서서 쓰면 눈덩이 하나 (기력 1, 눈사람 재료, 팔 수 없음).
 * 도구처럼 발밑 칸 (클라이언트 targetTile).
 * 눈이 아니거나 빈 땅이 아니면 false (원래 도구 처리로)
 */
export function gatherSnow(
  room: RoomCore,
  client: Client,
  sim: Sim,
  player: Player,
  x: number,
  y: number,
): boolean {
  if (room.mapId !== 'farm' || room.state.weather !== 'snow') return false;
  if (
    room.farm.has(tileKey(x, y)) ||
    decorAt(room, x, y) ||
    tileBlocked(room.info.grid, x, y) ||
    groundOf(room.mapData, x, y) === TILE_GID.WATER
  )
    return false;
  if (player.energy < SNOWBALL_ENERGY) {
    notice(room, client, '기력이 없어요. 내일 아침이면 회복돼요.', 'error');
    return true;
  }
  const added = addItem(sim.eco.inventory, 'snowball', 1);
  if (!added.ok) {
    notice(room, client, '가방이 가득 찼어요.', 'error');
    return true;
  }
  player.energy -= SNOWBALL_ENERGY;
  sim.eco.inventory = added.inventory;
  sim.ecoDirty = true;
  sendUpdate(room, sim, { slots: added.changed });
  client.send(MESSAGE.snowGathered, { x, y } satisfies SnowGatheredMessage);
  return true;
}

/** 집 안 다락·지하 단계의 계단·바닥 문·사다리 자리 (houseLevel.ts houseReserved — 공사 중 단계도) */
const houseReserved = (room: RoomCore, tx: number, ty: number): boolean =>
  room.mapId === 'house' && stairReserved(houseGuardLevel(room.ownerHouse), tx, ty);

/**
 * 다락·지하 집(공사 중 포함)에서 지나갈 수 없는 가구를 놓거나 옮긴 뒤에도 계단·바닥 문·사다리로 오가는 길이 이어지는지
 * (houseLevel.ts atticPathOk). before = 빼고 볼 지금 자리 (옮길 때), after = 새 자리
 */
function cutsStairPath(room: RoomCore, after: DecorRecord, before?: DecorRecord): boolean {
  const guard = houseGuardLevel(room.ownerHouse);
  if (room.mapId !== 'house' || !DECOR_BLOCKS[after.kind] || guard < ATTIC_LEVEL) return false;
  const rest = [...room.decor.values()].filter((d) => d !== before);
  return !atticDecorPathOk([...rest, after], guard);
}

/** 가구를 놓을 수 없는 길목·시설 자리 (맵 점·포털 둘레 + 다락 계단) */
const reservedAt = (room: RoomCore, tx: number, ty: number): boolean =>
  reservedTiles(room.mapId).has(tileKey(tx, ty)) || houseReserved(room, tx, ty);

/** 꾸미기가 자리를 바꿀 때(돌리기·밀기): 새로 차지하는 칸을 놓을 때처럼 검사 (자기 자신은 빼고) */
export function moveProblem(room: RoomCore, d: DecorRecord, next: DecorRecord): string | null {
  const before = new Set(decorTiles(d).map(([tx, ty]) => tileKey(tx, ty)));
  const added = decorTiles(next).filter(([tx, ty]) => !before.has(tileKey(tx, ty)));
  const under = isUnderlay(d.kind);
  return placeProblem({
    mapBlocked: added.some(([tx, ty]) => tileBlocked(room.info.grid, tx, ty)),
    water: added.some(([tx, ty]) => groundOf(room.mapData, tx, ty) === TILE_GID.WATER),
    reserved: added.some(([tx, ty]) => reservedAt(room, tx, ty)),
    // 농장: 갈아 둔 땅·작물·스프링클러 칸으로는 못 밂
    tilled: added.some(([tx, ty]) => room.farm.has(tileKey(tx, ty))),
    occupied: added.some(([tx, ty]) => (under ? underAt(room, tx, ty) : objectAt(room, tx, ty))),
    someoneThere: DECOR_BLOCKS[d.kind] && added.some(([tx, ty]) => someoneOn(room, tx, ty)),
    stairPath: cutsStairPath(room, next, d),
    count: 0,
  });
}

/** 내 집 가구·내 농장 꾸미기를 바라보는 쪽으로 한 칸 밀기 (상자 내용·방향은 그대로) */
export function handleDecorPush(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player) return;
  const m = msg as Partial<DecorPushMessage> | null;
  if (!Number.isInteger(m?.x) || !Number.isInteger(m?.y)) return;
  if (!isPushDir(m!.dir)) return;
  if (!room.owner || sim.accountId !== room.owner)
    return notice(
      room,
      client,
      room.mapId === 'house'
        ? '가구는 내 집에서만 옮길 수 있어요.'
        : '꾸미기는 내 농장에서만 옮길 수 있어요.',
      'error',
    );
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const d = objectAt(room, m!.x!, m!.y!) ?? underAt(room, m!.x!, m!.y!);
  if (!d) return;
  if (!canPush(d.kind))
    return notice(room, client, '벽에 건 것은 낫으로 거둔 뒤 다시 걸어 주세요.', 'error');
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  if (decorDistance(px, py, d) > TOOL_RANGE)
    return notice(room, client, '너무 멀어요. 2칸 안으로 다가가세요.', 'error');
  const next = pushedDecor(d, m!.dir);
  const problem = moveProblem(room, d, next);
  if (problem) return notice(room, client, `더 밀 수 없어요. ${problem}`, 'error');
  room.decor.delete(decorKey(d));
  room.decor.set(decorKey(next), next);
  // 열매나무: 오늘 흔든 기록도 같이 옮김 (밀어서 같은 날 또 흔들지 못하게)
  // 꽃 화단: 오늘 물 준·꺾은 기록도 같이 옮김 (밀어서 같은 날 또 하지 못하게)
  const marks = isFruitTree(d.kind) ? ['tree'] : isFlowerBed(d.kind) ? ['bloom', 'pick'] : [];
  for (const mark of marks) {
    const { [`${mark}:${d.x},${d.y}`]: was, ...rest } = sim.eco.gathered;
    sim.eco.gathered = was === undefined ? rest : { ...rest, [`${mark}:${next.x},${next.y}`]: was };
  }
  room.broadcastAct(client, player);
  decorChanged(room, sim);
  syncTreeShaken(room, sim.eco.gathered);
}

/** 내 농장의 상자 가까이(2칸)에 있으면 그 상자 */
export function chestFor(
  room: RoomCore,
  client: Client,
  x: unknown,
  y: unknown,
): DecorRecord | null {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player || !Number.isInteger(x) || !Number.isInteger(y)) return null;
  const d = objectAt(room, x as number, y as number);
  if (d?.kind !== 'chest') return null;
  if (sim.accountId !== room.owner) {
    notice(room, client, '보관 상자는 농장 주인만 열 수 있어요.', 'error');
    return null;
  }
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  if (Math.max(Math.abs(px - d.x), Math.abs(py - d.y)) > INTERACT_RANGE) {
    notice(room, client, '상자 가까이에서 열 수 있어요.', 'error');
    return null;
  }
  d.items ??= emptyChest();
  return d;
}

export function sendChest(room: RoomCore, client: Client, d: DecorRecord) {
  client.send(MESSAGE.chest, {
    x: d.x,
    y: d.y,
    items: d.items ?? emptyChest(),
    label: d.label ?? '',
  } satisfies ChestMessage);
}

/** 상자 이름표 붙이기·떼기 (주인만, 상자 가까이에서) */
export function handleChestLabel(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ChestLabelMessage>;
  if (!sim || typeof m.text !== 'string') return;
  const d = chestFor(room, client, m.x, m.y);
  if (!d) return;
  const label = cleanChestLabel(m.text);
  if (label) d.label = label;
  else delete d.label;
  decorChanged(room, sim);
  sendChest(room, client, d);
}

export function handleChestOpen(room: RoomCore, client: Client, msg: unknown) {
  const m = (msg ?? {}) as Partial<ChestOpenMessage>;
  const d = chestFor(room, client, m.x, m.y);
  if (d) sendChest(room, client, d);
}

/** 가방 칸 ↔ 상자 칸 (통째로). 가방과 상자를 한 트랜잭션으로 저장 → 복사·분실 없음 */
export function handleChestMove(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ChestMoveMessage>;
  if (!sim || (m.dir !== 'put' && m.dir !== 'take')) return;
  const slot = m.slot;
  const okSlot =
    m.dir === 'put'
      ? isSlotIndex(slot)
      : Number.isInteger(slot) && slot! >= 0 && slot! < CHEST_SIZE;
  if (!okSlot) return;
  const d = chestFor(room, client, m.x, m.y);
  if (!d) return;
  const r =
    m.dir === 'put'
      ? putInChest(sim.eco.inventory, d.items!, slot!)
      : takeFromChest(sim.eco.inventory, d.items!, slot!);
  if (!r.ok) return notice(room, client, r.reason, 'error');
  sim.eco.inventory = r.inventory;
  d.items = r.chest;
  sendUpdate(room, sim, { slots: r.bagSlots, collect: false });
  sendChest(room, client, d);
  decorChanged(room, sim);
}

/** 스프링클러가 생기거나 없어지면 물 표시가 바뀌므로 전부 다시 */
export function syncAllTiles(room: RoomCore) {
  for (const rec of room.farm.values()) room.syncTile(rec);
}

/** 다 자란 어린 나무 흔들기: 하루 한 번 계절 열매 (주인만, docs/GAME_DATA.md 9장) */
export function shakeTree(
  room: RoomCore,
  client: Client,
  sim: Sim,
  d: DecorRecord,
  guest: boolean,
) {
  if (guest) return notice(room, client, '섬 주인만 나무를 흔들 수 있어요.', 'error');
  const today = room.state.day;
  if (!treeGrown(d, today))
    return notice(
      room,
      client,
      `어린 나무가 자라는 중이에요. ${treeDaysLeft(d, today)}일 뒤면 열매가 열려요.`,
      'info',
    );
  const key = `tree:${d.x},${d.y}`;
  // 흔든 모습은 맵 모두에게 (열매가 없어도 잎은 흔들림)
  const shaken = (fruit?: { itemId: string; quantity: number }) =>
    room.broadcast(MESSAGE.treeShaken, { x: d.x, y: d.y, ...fruit } satisfies TreeShakenMessage);
  if ((sim.eco.gathered[key] ?? -1) >= today) {
    shaken();
    return notice(
      room,
      client,
      '오늘은 열매가 다 떨어졌어요. 내일 아침에 다시 흔들어 보세요.',
      'info',
    );
  }
  const season = room.worldClock.time().season;
  const fruit = treeFruitToday(
    d.kind,
    season,
    room.worldClock.weather(today),
    room.worldClock.weather(today - 1),
  );
  if (!fruit) {
    shaken();
    const when = Object.keys(FRUIT_TREES[d.kind]?.fruit ?? {})
      .map((x) => SEASON_NAMES[x as keyof typeof SEASON_NAMES])
      .join('·');
    // 봄에 꽃이 피는 나무: 꽃 구경
    if (season === 'spring' && FRUIT_TREES[d.kind]?.blossomFrame !== undefined)
      return notice(
        room,
        client,
        `${itemById(d.kind)?.name.replace(' 묘목', '') ?? '나무'}에 꽃이 활짝 피었어요! ${when}에 열매가 열려요.`,
        'info',
      );
    // 겨울에 쉬는 나무: 눈이 후두둑
    if (season === 'winter' && FRUIT_TREES[d.kind]?.snowFrame !== undefined)
      return notice(
        room,
        client,
        `가지에 쌓인 눈이 후두둑 떨어졌어요. ${when}에 열매가 열려요.`,
        'info',
      );
    return notice(room, client, `이 나무는 ${when}에 열매가 열려요. 지금은 쉬는 중이에요.`, 'info');
  }
  const added = addItem(sim.eco.inventory, fruit.itemId, fruit.quantity);
  if (!added.ok) return notice(room, client, '가방이 가득 찼어요.', 'error');
  sim.eco.inventory = added.inventory;
  sim.eco.gathered = { ...sim.eco.gathered, [key]: today };
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: added.changed });
  const st = room.state.decor.get(decorKey(d));
  if (st) st.shaken = today;
  shaken({ itemId: fruit.itemId, quantity: fruit.quantity });
  const name = itemById(fruit.itemId)?.name ?? fruit.itemId;
  notice(
    room,
    client,
    fruit.bonus === 'wind'
      ? `바람에 떨어진 열매까지 주웠어요! ${name} ${fruit.quantity}개`
      : fruit.bonus === 'rain'
        ? `어제 내린 비 덕분에 열매가 탐스러워요! ${name} ${fruit.quantity}개`
        : `나무를 흔들었더니 ${name} ${fruit.quantity}개가 떨어졌어요!`,
    'harvest',
  );
}
