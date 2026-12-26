// MapRoom 기능: 함께 채집 (shared/src/spawns.ts) ──────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import { treeNightOf } from './leafLantern.ts';
import {
  INTERACT_RANGE,
  MESSAGE,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  isSlotIndex,
  itemById,
  type SpawnHitMessage,
  type SpawnPickedMessage,
  GIANTS,
  RARE_LINGER_MS,
  RARE_RESPAWN_MS,
  RARE_SPAWNS,
  DIG_SPOTS,
  type Weather,
  wanderStep,
  WANDER_RADIUS,
  rainWalkStop,
  morningWalkStop,
  residentAnchor,
  residentActivity,
  gatheringSeat,
  residentStays,
  residentMap,
  HEART_CALL_RANGE,
  RESIDENTS,
  RESIDENT_MAPS,
  nearestSpot,
  walkableTiles,
  distanceField,
  stepToward,
  RARE_XP,
  giantRegen,
  pickSpot,
  spawnSpots,
} from '@mmo/shared';
import { Spawn } from '../schema.ts';
import { type Sim } from '../roomTypes.ts';
import { queueEconomySave, noteDid } from './collection.ts';
import { notice } from './guestbook.ts';
import { careForPet } from './pet.ts';
import { brushSpawn } from './barn.ts';
import { petHen } from './coop.ts';
import { palWalking } from './bestie.ts';
import {
  callResident,
  dig,
  feedCritter,
  gainXp,
  grantLuck,
  hitGiant,
  talkResident,
} from './residents.ts';
import { talkVisitor } from './palVisit.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 함께 채집 (shared/src/spawns.ts) ────────────────────
export function spawnTaken(room: RoomCore) {
  const out: { x: number; y: number }[] = [];
  room.state.spawns.forEach((s) => out.push({ x: s.x, y: s.y }));
  return out;
}

/** 반짝이는 자리(item = 기본 보상 아이템)·땅 파기 자리(item 없음) 하나를 빈 곳에 */
export function spawnRare(room: RoomCore, kind: 'rare' | 'dig') {
  const ok = kind === 'rare' ? RARE_SPAWNS[room.mapId] : DIG_SPOTS[room.mapId];
  const spot = ok && pickSpot(room.mapId, spawnTaken(room), room.ctx.rand);
  if (!spot) return false;
  const s = new Spawn();
  s.kind = kind;
  s.item = kind === 'rare' ? RARE_SPAWNS[room.mapId]!.base.itemId : '';
  s.x = spot.x;
  s.y = spot.y;
  s.hp = 0;
  s.maxHp = 0;
  const id = `${kind === 'rare' ? 'r' : 'd'}${++room.spawnSeq}`;
  room.state.spawns.set(id, s);
  room.rares.set(id, { kind, firstPickAt: null, pickedBy: new Set() });
  return true;
}

/** 친해지기 동물 하나 (item = 동물 id). 주민은 지금 시간대의 일과 자리에서 시작 */
export function spawnCritter(
  room: RoomCore,
  critterId: string,
  kind: 'critter' | 'resident' = 'critter',
) {
  const spot =
    (kind === 'resident' && residentTarget(room, critterId)) ||
    pickSpot(room.mapId, spawnTaken(room), room.ctx.rand);
  if (!spot) return;
  const s = new Spawn();
  s.kind = kind;
  s.item = critterId;
  s.x = spot.x;
  s.y = spot.y;
  s.hp = 0;
  s.maxHp = 0;
  const id = `c${++room.spawnSeq}`;
  room.state.spawns.set(id, s);
  room.critterHomes.set(id, spot);
}

/** 주민이 지금 가야 할 칸 (일과 자리에 가장 가까운 지나갈 수 있는 칸) */
export function residentTarget(
  room: RoomCore,
  residentId: string,
): { x: number; y: number } | undefined {
  const night = treeNightOf(room);
  const anchor = residentAnchor(
    residentId,
    room.worldClock.time().hour,
    room.state.weather as Weather,
    night,
  );
  if (!anchor || (anchor.map ?? 'town') !== room.mapId) return undefined;
  // 모닥불 자리는 맵 점 바로 옆이라 등장 칸이 아님 → 그 칸으로 바로 (걸어서 닿는 칸인 것은 shared 테스트로 고정)
  const seat = gatheringSeat(
    residentId,
    room.worldClock.time().hour,
    room.state.weather as Weather,
    night,
  );
  if (seat) return { x: seat.x, y: seat.y };
  const k = `${anchor.x},${anchor.y}`;
  let spot = room.anchorSpots.get(k);
  if (!spot) {
    // 등장 칸은 모두 걸어서 닿음 (shared 테스트로 고정)
    spot = nearestSpot(spawnSpots(room.mapId), anchor);
    if (!spot) return undefined;
    room.anchorSpots.set(k, spot);
  }
  return spot;
}

/**
 * 주민이 이 맵에 있을 시간이면 나타나고, 아니면 사라짐 (등대지기: 낮엔 마을, 저녁·밤엔 등대언덕).
 * 처음 열 때와 1초마다
 */
export function syncResidents(room: RoomCore) {
  const hour = room.worldClock.time().hour;
  const weather = room.state.weather as Weather;
  const night = treeNightOf(room);
  for (const r of RESIDENTS) {
    let id: string | undefined;
    room.state.spawns.forEach((s, sid) => {
      if (s.kind === 'resident' && s.item === r.id) id = sid;
    });
    const here = residentMap(r.id, hour, weather, night) === room.mapId;
    if (here && !id) spawnCritter(room, r.id, 'resident');
    else if (!here && id) {
      room.state.spawns.delete(id);
      room.critterHomes.delete(id);
    }
  }
}

/** 이 칸까지 걸음 수 (플레이어가 걸을 수 있는 칸 위로, 자리마다 한 번만 계산) */
export function fieldTo(room: RoomCore, target: { x: number; y: number }) {
  const k = `${target.x},${target.y}`;
  let f = room.fields.get(k);
  if (!f) room.fields.set(k, (f = distanceField(walkableTiles(room.mapId), target)));
  return f;
}

/**
 * 동물이 한 칸씩 돌아다님 (처음 자리 근처, 지나갈 수 있는 칸만).
 * 주민은 일과 자리가 멀면 그쪽으로 한 칸씩 걸어가고(1초에 한 칸), 가까우면 그 자리 근처를 돌아다님
 */
export function wanderCritters(room: RoomCore) {
  const ok = (room.walkable ??= new Set(spawnSpots(room.mapId).map((p) => `${p.x},${p.y}`)));
  for (const [id, start] of room.critterHomes) {
    const s = room.state.spawns.get(id);
    if (!s) continue;
    // 단짝과 함께 걷는 주민은 그 사람 곁으로 (bestie.ts tickPalWalks)
    if (s.kind === 'resident' && palWalking(room, s.item)) continue;
    const taken = new Set<string>();
    room.state.spawns.forEach((o, oid) => {
      if (oid !== id) taken.add(`${o.x},${o.y}`);
    });
    const blocked = (x: number, y: number) => !ok.has(`${x},${y}`) || taken.has(`${x},${y}`);
    let home = start;
    const target = s.kind === 'resident' ? residentTarget(room, s.item) : undefined;
    if (target) {
      home = target;
      // 낚시·앉기는 일과 자리 그 칸까지 가서 가만히 (그림: 낚싯대·접이 의자)
      const time = room.worldClock.time();
      const stays = residentStays(
        residentActivity(s.item, time.hour, room.state.weather as Weather, treeNightOf(room)),
      );
      const far = Math.abs(s.x - target.x) + Math.abs(s.y - target.y);
      // 그 칸에 다른 것(땅 파기 자리 등)이 있으면 가로막지 않게 평소처럼 근처만
      const settle = stays && !taken.has(`${target.x},${target.y}`);
      if (settle && far === 0) continue;
      // 우산 산책은 웅덩이 바로 옆까지 가서 그 둘레만 (멀리 떨어져 돌아다니지 않게)
      // 아침 인사 산책도 같이 (morningWalk.ts — 손 흔들어 인사할 수 있게 길가 자리 둘레에)
      const walk =
        rainWalkStop(s.item, time.hour, room.state.weather as Weather) ??
        morningWalkStop(s.item, time.hour, room.state.weather as Weather, room.worldClock.today());
      if (far > (settle ? 0 : walk ? 1 : WANDER_RADIUS)) {
        // 걸어갈 때는 벽만 피함 (다른 주민·반짝이는 자리가 길목에 있어도 지나감, 멈춰 버리지 않게)
        const next = stepToward({ x: s.x, y: s.y }, fieldTo(room, target), () => false);
        s.x = next.x;
        s.y = next.y;
        continue;
      }
    }
    const next = wanderStep({ x: s.x, y: s.y }, home, room.ctx.rand, blocked);
    if (next.x !== s.x || next.y !== s.y) {
      s.x = next.x;
      s.y = next.y;
    }
  }
}

/** 큰 나무 등 (오늘 것): 새 자리, 체력 가득 */
export function spawnGiant(room: RoomCore) {
  const def = GIANTS[room.mapId];
  if (!def) return;
  if (room.giant) room.state.spawns.delete(room.giant.id);
  const spot = pickSpot(room.mapId, spawnTaken(room), room.ctx.rand);
  if (!spot) return;
  const s = new Spawn();
  s.kind = 'giant';
  s.item = def.id;
  s.x = spot.x;
  s.y = spot.y;
  s.hp = def.hp;
  s.maxHp = def.hp;
  const id = `g${++room.spawnSeq}`;
  room.state.spawns.set(id, s);
  room.giant = { id, hp: def.hp, hitBy: new Set(), down: false };
}

/** 1초마다: 날짜 확인, 남은 시간이 지난 희귀 채집물 치우기·다시 놓기, 큰 나무 회복 */
export function updateSpawns(room: RoomCore) {
  room.checkDay();
  if (RESIDENT_MAPS.includes(room.mapId)) syncResidents(room);
  wanderCritters(room);
  const now = Date.now();
  for (const [id, r] of room.rares) {
    if (r.firstPickAt === null || now - r.firstPickAt < RARE_LINGER_MS) continue;
    room.rares.delete(id);
    room.state.spawns.delete(id);
    const [lo, hi] = RARE_RESPAWN_MS;
    room.rareRespawns.push({
      at: now + lo + Math.floor(room.ctx.rand() * (hi - lo)),
      kind: r.kind,
    });
  }
  const due = room.rareRespawns.filter((r) => r.at <= now);
  room.rareRespawns = room.rareRespawns.filter((r) => r.at > now);
  for (const r of due)
    if (!spawnRare(room, r.kind)) room.rareRespawns.push({ at: now + 30_000, kind: r.kind });
  const g = room.giant;
  const def = GIANTS[room.mapId];
  if (g && def && !g.down && g.hp < def.hp) {
    g.hp = giantRegen(g.hp, def, 1);
    const s = room.state.spawns.get(g.id);
    if (s) s.hp = Math.ceil(g.hp);
  }
}

export function handleSpawnHit(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<SpawnHitMessage>;
  if (!sim || !player || typeof m.id !== 'string' || !isSlotIndex(m.slot)) return;
  const spawn = room.state.spawns.get(m.id);
  if (!spawn) return notice(room, client, '벌써 사라졌어요.', 'error');
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  // 동물은 움직이므로 한 칸 더 (화면에 보이는 자리와 조금 어긋날 수 있음)
  const reach =
    INTERACT_RANGE +
    (['critter', 'resident', 'pet', 'hen', 'livestock'].includes(spawn.kind) ? 1 : 0);
  const far = Math.max(Math.abs(px - spawn.x), Math.abs(py - spawn.y));
  // 하트 고르기 대화가 남은 주민은 몇 칸 밖에서도 부름 (화면에서 걸어옴)
  // (섬에 놀러 온 단짝은 부르지 않음 — 손님이 섬에서 하트 대화를 열지 않게)
  const call = m.call === true && spawn.kind === 'resident' && room.mapId !== 'farm';
  if (call && far <= HEART_CALL_RANGE && callResident(sim, m.id, spawn)) {
    sim.lastToolAt = now;
    return;
  }
  if (far > reach) return notice(room, client, '너무 멀어요. 가까이 가세요.', 'error');
  sim.lastToolAt = now;
  // 주민과 말하기·반려동물 돌보기는 도구 동작이 아님 (본인 화면도 동작 없음)
  if (!['resident', 'pet', 'hen', 'livestock'].includes(spawn.kind))
    room.broadcastAct(client, player, sim.eco.inventory[m.slot]?.itemId);
  if (spawn.kind === 'rare') pickRare(room, sim, m.id, spawn);
  else if (spawn.kind === 'dig') dig(room, sim, player, m.slot, m.id);
  else if (spawn.kind === 'critter') feedCritter(room, sim, m.slot, m.id, spawn);
  // 섬에 있는 주민은 놀러 온 단짝 (palVisit.ts)
  else if (spawn.kind === 'resident' && room.mapId === 'farm') talkVisitor(room, sim, m.id);
  else if (spawn.kind === 'resident') talkResident(room, sim, m.id, spawn, call ? -1 : m.slot);
  else if (spawn.kind === 'pet') careForPet(room, sim, m.slot, m.id);
  else if (spawn.kind === 'hen') petHen(room, sim, m.id);
  else if (spawn.kind === 'livestock') brushSpawn(room, sim, m.id);
  else hitGiant(room, sim, player, m.slot, m.id);
}

/** 반짝이는 자리: 한 사람이 한 번씩 (기본 보상 + 사람마다 행운 굴림), 처음 주우면 2분 뒤 사라짐 */
export function pickRare(room: RoomCore, sim: Sim, id: string, spawn: Spawn) {
  const rec = room.rares.get(id);
  const def = RARE_SPAWNS[room.mapId];
  if (!rec || !def) return;
  if (rec.pickedBy.has(sim.characterId))
    return notice(
      room,
      sim.client,
      '이미 주웠어요. 다른 사람도 주울 수 있게 남겨 둘게요.',
      'error',
    );
  const added = addItem(sim.eco.inventory, def.base.itemId, def.base.quantity);
  if (!added.ok)
    return notice(room, sim.client, '가방이 가득 찼어요. 자리를 비우고 다시 주우세요.', 'error');
  sim.eco.inventory = added.inventory;
  noteDid(room, sim, [[def.base.itemId, def.base.quantity]]);
  rec.pickedBy.add(sim.characterId);
  if (rec.firstPickAt === null) {
    rec.firstPickAt = Date.now();
    for (const [sid, other] of room.sims)
      if (sid !== sim.client.sessionId)
        notice(
          room,
          other.client,
          `${sim.name}님이 반짝이는 자리를 찾았어요! 2분 동안 근처에서 함께 주울 수 있어요. (희귀템은 운!)`,
          'social',
        );
  }
  gainXp(room, sim, 'foraging', RARE_XP, false);
  const name = itemById(def.base.itemId)?.name ?? def.base.itemId;
  notice(room, sim.client, `반짝이는 자리: +${def.base.quantity} ${name}`, 'harvest');
  const lucky = grantLuck(room, sim, 'sparkle', 'foraging');
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [...added.changed, ...lucky] });
  sim.client.send(MESSAGE.spawnPicked, { id } satisfies SpawnPickedMessage);
  void spawn;
}
