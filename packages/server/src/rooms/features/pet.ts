// MapRoom 기능: 반려동물 (shared pet.ts, docs/GAME_DATA.md 31장) — 섬·집 룸에 한 마리.
// 주인의 경제(sim.eco.pet)가 원본이고, 룸은 보여 주기만 함. 주인이 없으면 룸을 열 때 읽은 값(room.pet)으로 보임.
// 반기러 달려와 잠시 따라다니다가, 집 앞(반려동물 집이 놓였으면 그 앞)으로 돌아가 놀고, 밤에는 잠
import { type Client } from 'colyseus';
import {
  INTERACT_RANGE,
  MESSAGE,
  PET_BASKET,
  PET_FEED_XP,
  PET_FOLLOW_MS,
  PET_GIFTS,
  PET_GREET_MS,
  PET_HOUSE_HEARTS,
  PET_HOUSE_ITEM,
  PET_KINDS,
  PET_MAX_HEARTS,
  PET_POSE,
  PET_SIT_MS,
  PET_STEP_MS,
  PET_COLLARS,
  PET_TRICK_MS,
  TILE_SIZE,
  addItem,
  addPetClothes,
  cleanPetName,
  collarProblem,
  distanceField,
  feedPet,
  isPetCoat,
  isPetKind,
  itemById,
  josa,
  nearestSpot,
  patPet,
  petAsleep,
  petClothesById,
  petClothesProblem,
  petGiftDue,
  petHeartNews,
  petLook,
  petNameProblem,
  petTrick,
  petTricksDone,
  petWaiting,
  petWearProblem,
  practiceProblem,
  practiceTrick,
  removeAt,
  stepToward,
  tileBlocked,
  trickKnown,
  wanderStep,
  wearPet,
  type CollisionGrid,
  type PetAdoptMessage,
  type PetClothesBuyMessage,
  type PetCollarMessage,
  type PetHappyMessage,
  type PetMessage,
  type PetTrickMessage,
  type PetTrickShow,
  type PetWearMessage,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import { isLive, isReq, type Sim } from '../roomTypes.ts';
import { Spawn } from '../schema.ts';
import { queueEconomySave, refreshTitle, noteDid } from './collection.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import { atKeeper } from './shopKeepers.ts';

interface Tile {
  x: number;
  y: number;
}

/** 룸마다 반려동물 한 마리의 움직임 (저장하지 않음) */
interface PetRun {
  id: string;
  spawn: Spawn;
  /** 이 충돌로 셈한 갈 수 있는 칸·쉬는 자리 (꾸미기를 놓거나 집이 넓어지면 새 충돌이 옴) */
  grid: CollisionGrid;
  tiles: Set<string>;
  home: Tile;
  /** 마지막으로 셈한 목적지까지의 걸음 수 */
  goal: { key: string; field: Map<string, number> } | null;
  /** 여기 와 있는 주인 (새로 들어오면 반김) */
  owner: Sim | null;
  followUntil: number;
  sitUntil: number;
  /** 재주를 보이는 중 (다음 재주는 그 뒤에) */
  trickUntil: number;
  /** 쉬는 자리로 돌아가는 중 (따라다닌 뒤·쉬는 자리가 바뀐 뒤). 다 가야 다시 놂 */
  back: boolean;
  steps: number;
}

const runs = new WeakMap<RoomCore, PetRun>();
/** 바구니가 있다고 알려 준 접속 */
const told = new WeakSet<Sim>();
/** 혼자 놀 때는 이만큼 걸음마다 한 번 (1초) */
const WANDER_EVERY = Math.round(1000 / PET_STEP_MS);

const key = (t: Tile) => `${t.x},${t.y}`;

/** 이 룸에 와 있는 주인 */
const ownerHere = (room: RoomCore): Sim | null =>
  [...room.sims.entries()].find(
    ([id, s]) => s.accountId === room.owner && isLive(room.ctx, s, id),
  )?.[1] ?? null;

const tileOf = (room: RoomCore, sim: Sim): Tile | null => {
  const p = room.state.players.get(sim.client.sessionId);
  return p ? { x: Math.floor(p.x / TILE_SIZE), y: Math.floor(p.y / TILE_SIZE) } : null;
};

/** 문 앞에서 걸어서 닿는 칸과 쉬는 자리. 문(포털) 칸은 막아서지 않음 (놀러 온 단짝도 이 칸으로 — palVisit.ts) */
export function walkPlaces(room: RoomCore): { tiles: Set<string>; home: Tile } | null {
  const door = room.info.portals.find((p) =>
    room.mapId === 'farm' ? p.targetMap === 'house' : p.targetMap === 'farm',
  );
  if (!door) return null;
  const doors = new Set<string>();
  for (const p of room.info.portals)
    for (let y = p.y; y < p.y + p.height; y += TILE_SIZE)
      for (let x = p.x; x < p.x + p.width; x += TILE_SIZE)
        doors.add(`${Math.floor(x / TILE_SIZE)},${Math.floor(y / TILE_SIZE)}`);
  const dx = Math.floor(door.x / TILE_SIZE);
  const dy = Math.floor(door.y / TILE_SIZE);
  // 섬은 문 아래, 집 안은 문 위가 안쪽
  const start: Tile = { x: dx, y: dy + (room.mapId === 'farm' ? 1 : -1) };
  if (tileBlocked(room.grid, start.x, start.y)) return null;
  const tiles = new Set<string>([key(start)]);
  const spots: Tile[] = [start];
  for (let i = 0; i < spots.length; i++) {
    const t = spots[i]!;
    for (const n of [
      { x: t.x + 1, y: t.y },
      { x: t.x - 1, y: t.y },
      { x: t.x, y: t.y + 1 },
      { x: t.x, y: t.y - 1 },
    ]) {
      if (tiles.has(key(n)) || doors.has(key(n)) || tileBlocked(room.grid, n.x, n.y)) continue;
      tiles.add(key(n));
      spots.push(n);
    }
  }
  const bed = [...room.decor.values()].find((d) => d.kind === PET_HOUSE_ITEM);
  const want = bed ? { x: bed.x, y: bed.y + 1 } : { x: start.x + 2, y: start.y };
  // 반려동물 집 앞은 주인이 고른 자리라 그대로
  if (bed && tiles.has(key(want))) return { tiles, home: want };
  // 화면은 남쪽에서 내려다보므로, 바로 아래에 화덕·가구처럼 높은 것이 있으면 뒤에 가려 안 보임 → 앞이 트인 칸부터
  // (화덕·출하함 같은 지점은 막힌 칸이 아니라 따로 봄 — 곁 칸까지 덮음). 문 바로 앞도 비켜 줌
  const points = Object.values(room.info.points);
  const open = spots.filter(
    (s) =>
      s !== start &&
      [1, 2].every((d) => !tileBlocked(room.grid, s.x, s.y + d)) &&
      !points.some((p) => Math.abs(p.tileX - s.x) <= 1 && p.tileY >= s.y - 1 && p.tileY <= s.y + 2),
  );
  return { tiles, home: nearestSpot(open, want) ?? nearestSpot(spots, want) ?? start };
}

/** 지금 이 룸에 보여야 하는 모습 (Spawn.item). 없으면 null */
function lookNow(room: RoomCore): string | null {
  const pet = room.pet;
  if (room.mapId === 'house') return pet && pet.hearts >= PET_HOUSE_HEARTS ? petLook(pet) : null;
  return pet ? petLook(pet) : room.petWaits ? PET_BASKET : null;
}

function remove(room: RoomCore, run: PetRun) {
  room.state.spawns.delete(run.id);
  runs.delete(room);
}

/** 룸 상태의 반려동물을 지금 값으로 (만남·하트·이름·꾸미기 놓기 뒤에도) */
function sync(room: RoomCore, owner: Sim | null): PetRun | null {
  if (owner) {
    room.pet = owner.eco.pet;
    room.petWaits = petWaiting(owner.eco.pet, owner.eco.skills);
  }
  const look = lookNow(room);
  let run = runs.get(room);
  const name = look && look !== PET_BASKET ? room.pet!.name : '';
  if (room.state.petName !== name) room.state.petName = name;
  if (!look) {
    if (run) remove(room, run);
    return null;
  }
  if (!run || run.grid !== room.grid) {
    const p = walkPlaces(room);
    if (!p) {
      if (run) remove(room, run);
      return null;
    }
    if (run) Object.assign(run, p, { grid: room.grid, goal: null, back: true });
    else {
      const spawn = new Spawn();
      spawn.kind = 'pet';
      spawn.item = look;
      spawn.x = p.home.x;
      spawn.y = p.home.y;
      spawn.hp = PET_POSE.stand;
      spawn.maxHp = 0;
      run = {
        id: `p${++room.spawnSeq}`,
        spawn,
        ...p,
        grid: room.grid,
        goal: null,
        owner: null,
        followUntil: 0,
        sitUntil: 0,
        trickUntil: 0,
        back: false,
        steps: 0,
      };
      room.state.spawns.set(run.id, spawn);
      runs.set(room, run);
    }
    // 서 있던 칸에 꾸미기가 놓였거나 바구니면 쉬는 자리로
    if (!run.tiles.has(key(run.spawn)) || look === PET_BASKET) {
      run.spawn.x = run.home.x;
      run.spawn.y = run.home.y;
    }
  }
  if (run.spawn.item !== look) run.spawn.item = look;
  const hearts = room.pet?.hearts ?? 0;
  if (run.spawn.maxHp !== hearts) run.spawn.maxHp = hearts;
  return run;
}

/** 목적지 쪽으로 한 칸 (갈 길이 없으면 그대로) */
function walkTo(run: PetRun, to: Tile) {
  if (run.goal?.key !== key(to)) run.goal = { key: key(to), field: distanceField(run.tiles, to) };
  move(
    run,
    stepToward(run.spawn, run.goal.field, () => false),
  );
}

function move(run: PetRun, to: Tile) {
  if (to.x !== run.spawn.x) run.spawn.x = to.x;
  if (to.y !== run.spawn.y) run.spawn.y = to.y;
}

/** 주인 곁에 앉으러 갈 칸. 이미 옆이나 앞이면 null. 주인 뒤(위쪽)에 앉으면 몸에 가려 안 보이므로 되도록 옆으로 */
function besideOf(run: PetRun, at: Tile): Tile | null {
  if (gap(run.spawn, at) === 1 && run.spawn.y >= at.y) return null;
  const sides = [-1, 1]
    .map((d) => ({ x: at.x + d, y: at.y }))
    .filter((t) => run.tiles.has(key(t)))
    .sort((a, b) => gap(run.spawn, a) - gap(run.spawn, b));
  if (sides[0]) return sides[0];
  return gap(run.spawn, at) > 1 ? at : null;
}

const pose = (run: PetRun, p: number) => {
  if (run.spawn.hp !== p) run.spawn.hp = p;
};

const gap = (a: Tile, b: Tile) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** 반려동물이 주인을 따라다니는 중인지 (그동안 외양간 동물은 따라 걷지 않음 — barn.ts) */
export const petFollowing = (room: RoomCore, now = Date.now()): boolean => {
  const run = runs.get(room);
  return !!run && run.spawn.item !== PET_BASKET && now < run.followUntil;
};

/** PET_STEP_MS마다: 반기기·따라가기·집 앞에서 놀기·잠 */
export function tickPet(room: RoomCore, now = Date.now()) {
  if (!room.owner || !room.ownerCharacterId) return;
  const owner = ownerHere(room);
  const run = sync(room, owner);
  if (!run) return;
  if (run.spawn.item === PET_BASKET) {
    if (owner && !told.has(owner) && owner.helloed) {
      told.add(owner);
      notice(
        room,
        owner.client,
        '집 앞에 작은 바구니가 놓여 있어요. 안에서 뭔가 꼼지락거려요.',
        'town',
      );
    }
    return;
  }
  if (run.owner !== owner) {
    run.owner = owner;
    run.followUntil = owner ? now + PET_GREET_MS : 0;
  }
  run.steps++;
  if (now < run.sitUntil) return pose(run, PET_POSE.sit);
  const at = owner && now < run.followUntil ? tileOf(room, owner) : null;
  // 갈 수 없는 곳(다락·얼음 위)에 있으면 기다리지 않고 하던 대로
  if (at && run.tiles.has(key(at))) {
    run.back = true;
    const to = besideOf(run, at);
    if (to) {
      pose(run, PET_POSE.stand);
      return walkTo(run, to);
    }
    bringGift(room, owner!, run);
    return pose(run, PET_POSE.sit);
  }
  const asleep = petAsleep(room.worldClock.time().hour);
  // wanderStep은 반경 안에서만 움직이므로, 멀리서나 울타리 너머에서 놀기 시작하면 갇힘 → 쉬는 자리까지 다 간 뒤에 놂
  const home = gap(run.spawn, run.home) === 0;
  if (home) run.back = false;
  if (!home && (asleep || run.back)) {
    pose(run, PET_POSE.stand);
    return walkTo(run, run.home);
  }
  if (asleep) return pose(run, PET_POSE.sleep);
  pose(run, PET_POSE.stand);
  if (run.steps % WANDER_EVERY) return;
  move(
    run,
    wanderStep(run.spawn, run.home, room.ctx.rand, (x, y) => !run.tiles.has(key({ x, y }))),
  );
}

/** 하트 6부터 하루 한 번, 섬에서 주인 곁에 오면 작은 것을 물고 옴. 가방이 꽉 찼으면 다음에 */
function bringGift(room: RoomCore, owner: Sim, run: PetRun) {
  const pet = owner.eco.pet;
  const today = room.worldClock.today();
  // 편지 받기처럼 저장이 끝나야 확정되는 일이 진행 중이면 가방을 건드리지 않음
  if (room.mapId !== 'farm' || !pet || owner.hold || !petGiftDue(pet, today)) return;
  const itemId = PET_GIFTS[Math.floor(room.ctx.rand() * PET_GIFTS.length) % PET_GIFTS.length]!;
  const added = addItem(owner.eco.inventory, itemId, 1);
  if (!added.ok) return;
  owner.eco.inventory = added.inventory;
  owner.eco.pet = { ...pet, giftDay: today };
  noteDid(room, owner, [[itemId, 1]]);
  const item = itemById(itemId)?.name ?? itemId;
  notice(
    room,
    owner.client,
    `${pet.name}${josa(pet.name, '이')} ${item}${josa(item, '을')} 물고 와서 발치에 내려놓았어요.`,
    'harvest',
  );
  void queueEconomySave(room, owner, []);
  // pet 먼저: 화면이 뒤따르는 가방 갱신을 다른 요청(옮기기·정리)의 답으로 세지 않게
  sendPet(owner);
  sendUpdate(room, owner, { slots: added.changed });
  happy(room, run.id);
}

export function sendPet(sim: Sim, meet = false) {
  sim.client.send(MESSAGE.pet, {
    pet: sim.eco.pet ?? null,
    ...(meet ? { meet: true as const } : {}),
  } satisfies PetMessage);
}

const happy = (room: RoomCore, id: string) =>
  room.broadcast(MESSAGE.petHappy, { id } satisfies PetHappyMessage);

/** 바구니의 아이를 가족으로 (주인, 섬에서 바구니 곁) */
export function handlePetAdopt(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<PetAdoptMessage>;
  if (!sim || !isReq(m.req) || !isPetKind(m.kind) || !isPetCoat(m.kind, m.coat)) return;
  if (room.seen(sim, m.req)) return;
  if (room.mapId !== 'farm' || sim.accountId !== room.owner) return;
  if (!petWaiting(sim.eco.pet, sim.eco.skills)) return sendPet(sim);
  const run = sync(room, sim);
  const at = tileOf(room, sim);
  if (!run || !at || !inReach(at, run.spawn))
    return notice(room, client, '바구니 가까이로 가 주세요.', 'error');
  const name = cleanPetName(m.name);
  const problem = petNameProblem(name);
  if (problem) return notice(room, client, problem, 'error');
  const { coat, kind } = m;
  sim.eco.pet = { kind, coat, name, hearts: 0, petDay: -1, fedDay: -1, giftDay: -1 };
  void queueEconomySave(room, sim, []);
  sync(room, sim);
  run.owner = sim;
  run.followUntil = Date.now() + PET_GREET_MS;
  sendPet(sim);
  happy(room, run.id);
  notice(room, client, `${PET_KINDS[kind].name} ${name}${josa(name, '이')} 가족이 됐어요!`, 'town');
  notice(room, client, '하루에 한 번 쓰다듬고 좋아하는 간식을 주면 하트가 올라요.', 'info');
}

/** 내 반려동물과 이 룸에서 보이는 모습 (주인이 곁에 있을 때만, 아니면 까닭을 알림) */
function mineHere(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim || sim.accountId !== room.owner || !sim.eco.pet) return null;
  const run = sync(room, sim);
  const at = tileOf(room, sim);
  if (!run || !at || !inReach(at, run.spawn)) {
    notice(room, client, `${sim.eco.pet.name} 가까이로 가 주세요.`, 'error');
    return null;
  }
  return { sim, pet: sim.eco.pet, run };
}

/** 재주: 배운 것은 바로 보여 주고, 아직이면 오늘 한 번 연습 */
export function handlePetTrick(room: RoomCore, client: Client, msg: unknown) {
  const trick = petTrick((msg as Partial<PetTrickMessage> | null | undefined)?.trick);
  const here = trick && mineHere(room, client);
  if (!here) return;
  const { sim, pet, run } = here;
  const now = Date.now();
  if (now < run.trickUntil) return;
  const known = trickKnown(pet, trick);
  if (!known) {
    const today = room.worldClock.today();
    const problem = practiceProblem(pet, trick, today);
    if (problem) return notice(room, client, problem, 'info');
    sim.eco.pet = practiceTrick(pet, trick, today);
    sync(room, sim);
    void queueEconomySave(room, sim, []);
    sendPet(sim);
  }
  const learned = !known && trickKnown(sim.eco.pet!, trick);
  run.trickUntil = now + PET_TRICK_MS;
  run.sitUntil = Math.max(run.sitUntil, now + PET_TRICK_MS + 400);
  run.followUntil = Math.max(run.followUntil, now + PET_TRICK_MS + PET_FOLLOW_MS);
  pose(run, PET_POSE.sit);
  room.broadcast(MESSAGE.petTrick, {
    id: run.id,
    trick: trick.id,
    ...(known || learned ? {} : { learning: true as const }),
  } satisfies PetTrickShow);
  if (known) return;
  const who = `${pet.name}${josa(pet.name, '이')}`;
  if (!learned)
    return notice(
      room,
      client,
      `${who} 고개를 갸우뚱해요. '${trick.name}' 연습 ${sim.eco.pet!.tricks![trick.id]}/${trick.need} — 내일 또 해 봐요.`,
      'harvest',
    );
  notice(room, client, `${who} '${trick.name}'${josa(trick.name, '을')} 배웠어요!`, 'town');
  if (!petTricksDone(sim.eco.pet)) return;
  notice(room, client, '재주를 다 배웠어요! 이제 별 목줄을 맬 수 있어요.', 'town');
  refreshTitle(room, sim);
}

/** 목줄 고르기 */
export function handlePetCollar(room: RoomCore, client: Client, msg: unknown) {
  const id = (msg as Partial<PetCollarMessage> | null | undefined)?.collar;
  const here = mineHere(room, client);
  if (!here) return;
  const { sim, pet, run } = here;
  const problem = collarProblem(pet, id);
  if (problem) return notice(room, client, problem, 'error');
  if (pet.collar === id) return sendPet(sim);
  sim.eco.pet = { ...pet, collar: id };
  sync(room, sim);
  // 색을 이리저리 골라 볼 때마다 저장하지 않게 다음 경제 저장에 실림
  sim.ecoDirty = true;
  sendPet(sim);
  // 색을 고르는 동안 곁을 떠나지 않게
  const now = Date.now();
  run.sitUntil = Math.max(run.sitUntil, now + PET_SIT_MS);
  run.followUntil = Math.max(run.followUntil, now + PET_SIT_MS + PET_FOLLOW_MS);
  happy(room, run.id);
  const name = PET_COLLARS.find((c) => c.id === id)!.name;
  notice(room, client, `${pet.name}에게 ${name} 목줄을 매 줬어요.`, 'harvest');
}

/** 옷 입히기·벗기기 (목줄과 같은 식 — 곁에서, 다음 경제 저장에 실림) */
export function handlePetWear(room: RoomCore, client: Client, msg: unknown) {
  const id = (msg as Partial<PetWearMessage> | null | undefined)?.wear;
  const here = mineHere(room, client);
  if (!here) return;
  const { sim, pet, run } = here;
  const problem = petWearProblem(pet, id);
  if (problem) return notice(room, client, problem, 'error');
  if ((pet.wear ?? '') === id) return sendPet(sim);
  sim.eco.pet = wearPet(pet, id as string);
  sync(room, sim);
  sim.ecoDirty = true;
  sendPet(sim);
  const now = Date.now();
  run.sitUntil = Math.max(run.sitUntil, now + PET_SIT_MS);
  run.followUntil = Math.max(run.followUntil, now + PET_SIT_MS + PET_FOLLOW_MS);
  happy(room, run.id);
  const name = petClothesById(id)?.name;
  notice(
    room,
    client,
    name
      ? `${pet.name}에게 ${name}${josa(name, '을')} 입혀 줬어요.`
      : `${pet.name}의 옷을 벗겨 줬어요.`,
    'harvest',
  );
}

/** 옷가게에서 반려동물 옷 사기: 골드와 옷을 한 저장으로 */
export function handlePetClothesBuy(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<PetClothesBuyMessage>;
  if (!sim || !isReq(m.req) || typeof m.id !== 'string' || room.seen(sim, m.req)) return;
  if (!atKeeper(room, client, 'tailor', '살 수 있어요')) return;
  const problem = petClothesProblem(sim.eco.pet, m.id, room.worldClock.time().season);
  if (problem) return notice(room, client, problem, 'error');
  const c = petClothesById(m.id)!;
  if (sim.eco.gold < c.price)
    return notice(room, client, `골드가 모자라요. (${c.price}G 필요)`, 'error');
  sim.eco.gold -= c.price;
  sim.eco.pet = addPetClothes(sim.eco.pet!, c.id);
  void queueEconomySave(room, sim, [
    { reason: 'outfit', delta: -c.price, balance: sim.eco.gold, detail: `pet_${c.id}` },
  ]);
  sendUpdate(room, sim, { gold: true });
  sendPet(sim);
  notice(
    room,
    client,
    `${c.name}${josa(c.name, '을')} 샀어요. 섬에서 ${sim.eco.pet.name}에게 입혀 봐요. (-${c.price}G)`,
    'info',
  );
}

/** 움직이는 것이라 한 칸 더 (spawns.ts handleSpawnHit과 같음) */
const inReach = (a: Tile, b: Tile) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= INTERACT_RANGE + 1;

/** 곁에서 사용 키 (거리·간격은 handleSpawnHit이 봄): 바구니 들여다보기 / 간식 / 쓰다듬기 */
export function careForPet(room: RoomCore, sim: Sim, slot: number, id: string) {
  const mine = sim.accountId === room.owner;
  const run = sync(room, ownerHere(room));
  if (!run || run.id !== id) return;
  if (run.spawn.item === PET_BASKET) {
    if (mine) return sendPet(sim, true);
    return notice(
      room,
      sim.client,
      '바구니 안에서 작은 숨소리가 들려요. 이 섬 주인을 기다리나 봐요.',
      'info',
    );
  }
  const pet = room.pet!;
  const who = `${pet.name}${josa(pet.name, '이')}`;
  const joy = pet.kind === 'dog' ? '꼬리를 살랑살랑 흔들어요.' : '골골골 기분 좋은 소리를 내요.';
  const now = Date.now();
  if (!mine || !sim.eco.pet) {
    run.sitUntil = now + PET_SIT_MS;
    happy(room, id);
    return notice(room, sim.client, `${who} ${joy}`, 'info');
  }
  const today = room.worldClock.today();
  const held = sim.eco.inventory[slot];
  const fed = feedPet(pet, held?.itemId, today);
  const r = fed ?? patPet(pet, today);
  if (r) {
    let inv = sim.eco.inventory;
    const changed: number[] = [];
    if (fed) {
      inv = removeAt(inv, slot, 1).inventory;
      changed.push(slot);
    }
    // 단짝 선물이 들어갈 자리가 없으면 돌보기를 미룸 (한 번뿐인 선물을 잃지 않게)
    if (r.reward) {
      const added = addItem(inv, PET_HOUSE_ITEM, 1);
      if (!added.ok)
        return notice(
          room,
          sim.client,
          `${who} 뭔가 보여 주고 싶어 해요! 가방을 한 칸 비우고 다시 와 주세요.`,
          'town',
        );
      inv = added.inventory;
      changed.push(...added.changed);
    }
    sim.eco.inventory = inv;
    sim.eco.pet = r.pet;
    sync(room, sim);
    // pet 먼저 (bringGift와 같은 까닭). 레벨이 오르면 gainXp도 가방 확장권으로 갱신을 보내므로 그 뒤에
    sendPet(sim);
    if (changed.length) sendUpdate(room, sim, { slots: changed });
    if (fed) gainXp(room, sim, 'foraging', PET_FEED_XP, false);
    void queueEconomySave(room, sim, []);
    const food = fed ? (itemById(held!.itemId)?.name ?? held!.itemId) : '';
    const heart = r.gained ? ` ♥ ${r.pet.hearts}/${PET_MAX_HEARTS}` : '';
    notice(
      room,
      sim.client,
      (fed ? `${who} ${food}${josa(food, '을')} 맛있게 먹었어요!` : `${who} ${joy}`) + heart,
      'harvest',
    );
    const news = r.gained ? petHeartNews(r.pet) : null;
    if (news) notice(room, sim.client, news, 'town');
    if (r.reward) {
      notice(
        room,
        sim.client,
        '반려동물 집을 선물로 받았어요. 섬이나 집에 놓으면 그 앞에서 쉬어요.',
        'info',
      );
      refreshTitle(room, sim);
    }
  } else notice(room, sim.client, `${who} ${joy}`, 'info');
  run.sitUntil = now + PET_SIT_MS;
  run.followUntil = Math.max(run.followUntil, now + PET_SIT_MS + PET_FOLLOW_MS);
  happy(room, id);
}
