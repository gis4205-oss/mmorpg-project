// MapRoom 기능: 곤충 채집 (shared bugs.ts, 잡은 기록은 bugBoard.ts) ───────────
// - 시간대(실제 10분)마다 방에 나올 곤충을 한 번 정해 두고, 사람마다 아직 안 잡은 것만 보냄
// - 잠자리채로 휘두르면(bugCatch) 서버가 거리·기력·확률로 판정. 세 번 놓치면 그 사람에게서만 날아감
import { type Client } from 'colyseus';
import {
  BUG_MAPS,
  BUG_XP,
  MESSAGE,
  NET_ENERGY,
  NET_REACH,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  bugById,
  bugSlot,
  bugsAt,
  groundOf,
  isSlotIndex,
  itemById,
  josa,
  netChance,
  spawnSpots,
  tileBlocked,
  type BugCatchMessage,
  type BugResultMessage,
  type BugSeen,
  type BugsMessage,
  type Weather,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import type { Sim } from '../roomTypes.ts';
import { noteDid, noteFound, queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { gainXp, spend } from './residents.ts';
import { sendUpdate } from './safety.ts';

/** 방마다 지금 시간대의 곤충 */
export interface RoomBugs {
  slot: number;
  weather: string;
  list: BugSeen[];
}

/** 곤충이 사는 곳 이름: 섬은 주인마다 다름 */
export const placeOf = (room: RoomCore) =>
  room.owner ? `${room.mapId}:${room.owner}` : (room.mapId as string);

/** 섬에서 곤충이 나올 수 있는 칸: 꾸미기·밭이 없는 풀밭 */
export function farmSpots(room: RoomCore): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const { width, height } = room.grid;
  for (let y = 2; y < height - 2; y++)
    for (let x = 2; x < width - 2; x++) {
      const g = groundOf(room.mapData, x, y);
      if (g === 0 || g === TILE_GID.WATER || g === TILE_GID.SOIL) continue;
      if (tileBlocked(room.grid, x, y) || tileBlocked(room.grid, x, y + 1)) continue;
      out.push({ x, y });
    }
  return out;
}

/** 지금 시간대의 곤충 (시간대나 날씨가 바뀌었으면 다시 정함) */
export function roomBugs(room: RoomCore): RoomBugs {
  const t = room.worldClock.time();
  const slot = bugSlot(t);
  const weather = room.worldClock.weather(t.absoluteDay);
  if (room.bugs?.slot === slot && room.bugs.weather === weather) return room.bugs;
  const list = BUG_MAPS.has(room.mapId)
    ? bugsAt(
        placeOf(room),
        room.mapId,
        slot,
        { season: t.season, hour: t.hour, weather: weather as Weather },
        room.mapId === 'farm' ? farmSpots(room) : spawnSpots(room.mapId),
      )
    : [];
  return (room.bugs = { slot, weather, list });
}

export function sendBugs(room: RoomCore, sim: Sim) {
  if (!BUG_MAPS.has(room.mapId)) return;
  const b = roomBugs(room);
  sim.client.send(MESSAGE.bugs, {
    slot: b.slot,
    list: b.list.filter((s) => !room.ctx.bugs.gone(b.slot, sim.characterId, placeOf(room), s.i)),
  } satisfies BugsMessage);
}

/** 1초마다: 시간대가 바뀌었으면 모두에게 새 곤충 */
export function tickBugs(room: RoomCore) {
  const b = roomBugs(room);
  if (room.bugsTold === b) return;
  room.bugsTold = b;
  for (const sim of room.sims.values()) if (sim.helloed) sendBugs(room, sim);
}

/** C→S 잠자리채 휘두르기 */
export function handleBugCatch(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<BugCatchMessage>;
  if (!sim || !player || !isSlotIndex(m.slot)) return;
  const net = itemById(sim.eco.inventory[m.slot]?.itemId);
  if (!net?.net) return notice(room, client, '툴바에서 잠자리채를 고르세요.', 'error');
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  room.broadcastAct(client, player, net.id);
  const b = roomBugs(room);
  const bug = b.list.find((s) => s.i === m.i);
  const place = placeOf(room);
  // 막 시간대가 바뀌었거나 이미 잡은 것: 새 목록을 보내 화면을 맞춤
  if (m.at !== b.slot || !bug || room.ctx.bugs.gone(b.slot, sim.characterId, place, bug.i))
    return sendBugs(room, sim);
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  if (Math.max(Math.abs(px - bug.x), Math.abs(py - bug.y)) > NET_REACH)
    return notice(room, client, '채가 닿지 않아요. 조금 더 다가가세요.', 'error');
  if (player.energy < NET_ENERGY)
    return notice(room, client, '기력이 없어요. 음식을 먹거나 내일 아침이면 회복돼요.', 'error');
  const def = bugById(bug.id)!;
  // 자리가 없으면 휘두르기 전에 알림 (기력도 놓친 수도 그대로)
  const added = addItem(sim.eco.inventory, def.id, 1);
  if (!added.ok)
    return notice(room, client, '가방이 가득 찼어요. 자리를 비우고 잡으세요.', 'error');
  spend(room, sim, player, 'foraging', NET_ENERGY);
  if (room.ctx.rand() >= netChance(def.grade, sim.eco.skills.foraging)) {
    const gone = room.ctx.bugs.missed(b.slot, sim.characterId, place, bug.i);
    client.send(MESSAGE.bugResult, { i: bug.i, caught: false, gone } satisfies BugResultMessage);
    if (gone) notice(room, client, `${def.name}${josa(def.name, '이')} 멀리 가 버렸어요…`, 'info');
    return;
  }
  room.ctx.bugs.caught(b.slot, sim.characterId, place, bug.i);
  sim.eco.inventory = added.inventory;
  noteDid(room, sim, [[def.id, 1]]);
  gainXp(room, sim, 'foraging', BUG_XP[def.grade], false);
  // 도감도 가방과 같은 저장본에 (저장 직후 서버가 꺼져도 곤충만 남지 않게)
  noteFound(room, sim, [def.id], false);
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: added.changed });
  client.send(MESSAGE.bugResult, {
    i: bug.i,
    caught: true,
    gone: true,
    itemId: def.id,
  } satisfies BugResultMessage);
  const label = def.grade === 'rare' ? ' (희귀!)' : def.grade === 'fine' ? ' (고급)' : '';
  notice(room, client, `+1 ${def.name}${label}`, 'harvest');
}
