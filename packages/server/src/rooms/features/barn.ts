// MapRoom 기능: 외양간 (shared barn.ts, docs/GAME_DATA.md 47장) — 짓기·넓히기(목공방)·데려오기·여물·거두기·빗질·보내기.
// 닭장(coop.ts)과 같은 짜임: 주인의 경제(sim.eco.barn)가 원본이고, 주인이 없으면 룸을 열 때 읽은 값(room.barn)으로 보임.
// 빗질한 동물은 잠깐 주인 뒤를 따라 걷다가 외양간으로 돌아감 (한 마리만, 반려동물이 따라올 때는 제자리에서)
import { type Client } from 'colyseus';
import {
  BARN,
  BARN_LEVELS,
  FODDER_PORTIONS,
  INTERACT_RANGE,
  MESSAGE,
  MILK_XP,
  STOCK_MAX_HEARTS,
  TILE_SIZE,
  WANDER_RADIUS,
  YOUNG_DAYS,
  addFodder,
  addItem,
  addStock,
  advanceBarn,
  barnLocked,
  barnReady,
  barnRoom,
  barnYield,
  brushStock,
  canPay,
  cleanPetName,
  countItem,
  decorDistance,
  distanceField,
  hensOutside,
  isFodder,
  isStockCoat,
  isStockKind,
  itemById,
  josa,
  newBarn,
  nextBarnLevel,
  payItems,
  petNameProblem,
  removeItem,
  sendStock,
  stepToward,
  stockDaysLeft,
  stockDef,
  stockFollowMs,
  stockGrown,
  stockHeartNews,
  stockLook,
  stockProblem,
  takeBarn,
  tileKey,
  wanderStep,
  youngDaysLeft,
  type Barn,
  type BarnActMessage,
  type BarnMessage,
  type DecorRecord,
  type PetHappyMessage,
  type Stock,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import type { GoldLogEntry } from '../../store.ts';
import { isReq, type Sim } from '../roomTypes.ts';
import { Spawn } from '../schema.ts';
import { noteDid, noteFound, queueEconomySave, refreshTitle } from './collection.ts';
import { hasBuilding, offLimits, ownerHere, yard } from './coop.ts';
import { showDecorLook } from './decor.ts';
import { notice } from './guestbook.ts';
import { petFollowing } from './pet.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import { atKeeper } from './shopKeepers.ts';

interface Tile {
  x: number;
  y: number;
}

const nameOf = (id: string) => itemById(id)?.name ?? id;
const UNREADABLE = '지금은 외양간을 볼 수 없어요. 잠시 뒤 다시 들어와 주세요.';
const NO_STOCK = '아직 동물이 없어요. 외양간 창에서 송아지나 새끼 양을 데려와 주세요.';
/** 함께 사는 동물에게서 얻는 것 이름 (우유·양털) */
const yields = (animals: readonly Stock[]) =>
  [...new Set(animals.map((a) => nameOf(stockDef(a.kind).product)))].join('·');

/** 이 룸에 놓인 외양간 */
const placedBarn = (room: RoomCore): DecorRecord | undefined =>
  [...room.decor.values()].find((d) => d.kind === BARN);

/** 내 외양간을 오늘까지 셈해서 돌려줌 (null 없음, undefined 읽을 수 없음). 바뀌었으면 화면에도 */
function settle(room: RoomCore, sim: Sim): Barn | null | undefined {
  const b = sim.eco.barn;
  const today = room.worldClock.today();
  // 건물은 있는데 기록이 없으면 (되돌리기 등) 빈 외양간부터
  const next = b
    ? advanceBarn(b, today)
    : b === null && hasBuilding(room, sim, BARN)
      ? newBarn(today)
      : b;
  if (next === b) return b;
  sim.eco.barn = next;
  sim.ecoDirty = true;
  if (sim.accountId === room.owner) room.barn = next;
  sendBarn(sim);
  return next;
}

export function sendBarn(sim: Sim) {
  sim.client.send(MESSAGE.barn, { barn: sim.eco.barn ?? null } satisfies BarnMessage);
}

/** 바뀐 외양간을 가방·골드와 한 저장으로 (가방 갱신보다 barn이 먼저 — coop.ts commit과 같은 까닭) */
function commit(room: RoomCore, sim: Sim, barn: Barn, logs: GoldLogEntry[] = []) {
  sim.eco.barn = barn;
  if (sim.accountId === room.owner) room.barn = barn;
  sendBarn(sim);
  void queueEconomySave(room, sim, logs);
}

/** 화면이 내 외양간을 물음 (맵에 들어갈 때마다) */
export function handleBarn(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  settle(room, sim);
  sendBarn(sim);
}

export function handleBarnAct(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<BarnActMessage>;
  if (!sim || !isReq(m.req)) return;
  if (room.seen(sim, m.req)) return;
  if (m.act === 'build') return build(room, client, sim);
  if (m.act === 'upgrade') return upgrade(room, client, sim, m.level);
  if (m.act !== 'bring' && m.act !== 'feed' && m.act !== 'collect' && m.act !== 'send') return;
  if (room.mapId !== 'farm' || sim.accountId !== room.owner) return;
  const d = placedBarn(room);
  const p = room.state.players.get(client.sessionId);
  if (
    !d ||
    !p ||
    decorDistance(Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE), d) > INTERACT_RANGE
  )
    return notice(room, client, '외양간 가까이로 가 주세요.', 'error');
  const barn = settle(room, sim);
  if (!barn) return notice(room, client, UNREADABLE, 'error');
  if (m.act === 'bring') return bring(room, client, sim, barn, m);
  if (m.act === 'feed') return feed(room, client, sim, barn, m.itemId);
  if (m.act === 'collect') return collect(room, client, sim, barn);
  return send(room, client, sim, barn, m.animal);
}

function build(room: RoomCore, client: Client, sim: Sim) {
  if (!atKeeper(room, client, 'carpenter', '외양간을 지을 수 있어요')) return;
  if (sim.eco.barn === undefined) return notice(room, client, UNREADABLE, 'error');
  if (hasBuilding(room, sim, BARN))
    return notice(room, client, '외양간은 이미 있어요. 가방이나 내 섬을 봐 주세요.', 'info');
  // 외양간을 지었던 사람인데 건물만 없으면 (되돌리기 등) 값 없이 다시 세워 줌
  const again = !!sim.eco.barn;
  const locked = again ? null : barnLocked(sim.eco.coop);
  if (locked) return notice(room, client, locked, 'info');
  const level = BARN_LEVELS[0]!;
  const cost = again ? { gold: 0, items: [] } : level;
  const short = canPay(sim.eco.inventory, sim.eco.gold, cost);
  if (short) return notice(room, client, short, 'error');
  const paid = payItems(sim.eco.inventory, cost.items);
  const added = addItem(paid.inventory, BARN, 1);
  if (!added.ok) return notice(room, client, '가방에 자리가 없어요.', 'error');
  sim.eco.inventory = added.inventory;
  sim.eco.gold -= cost.gold;
  commit(
    room,
    sim,
    sim.eco.barn ?? newBarn(room.worldClock.today()),
    cost.gold
      ? [{ reason: 'barn', delta: -cost.gold, balance: sim.eco.gold, detail: 'build 1' }]
      : [],
  );
  sendUpdate(room, sim, { slots: [...paid.changed, ...added.changed], gold: true });
  notice(
    room,
    client,
    again ? '외양간을 다시 세워 드렸어요.' : `${level.name}을 지었어요!`,
    'town',
  );
  notice(room, client, '가방에서 외양간을 들고 내 섬의 너른 자리에 놓아 주세요.', 'info');
}

/** 외양간 넓히기: 건물은 그대로 두고 단계만 올림 (섬에 놓여 있어도 됨). 동물·여물·모아 둔 것도 그대로 */
function upgrade(room: RoomCore, client: Client, sim: Sim, want: unknown) {
  if (!atKeeper(room, client, 'carpenter', '외양간을 넓힐 수 있어요')) return;
  const barn = settle(room, sim);
  if (barn === undefined) return notice(room, client, UNREADABLE, 'error');
  if (!barn || !hasBuilding(room, sim, BARN))
    return notice(room, client, '먼저 외양간을 지어 주세요.', 'info');
  const next = nextBarnLevel(barn);
  if (!next) return notice(room, client, '더 넓힐 곳이 없어요. 가장 좋은 외양간이에요!', 'info');
  // 이미 넓힌 뒤에 늦게 온 요청
  if (want !== barn.level + 1) return sendBarn(sim);
  const short = canPay(sim.eco.inventory, sim.eco.gold, next);
  if (short) return notice(room, client, short, 'error');
  const paid = payItems(sim.eco.inventory, next.items);
  sim.eco.inventory = paid.inventory;
  sim.eco.gold -= next.gold;
  const level = barn.level + 1;
  const wide: Barn = { ...barn, level };
  commit(room, sim, wide, [
    { reason: 'barn', delta: -next.gold, balance: sim.eco.gold, detail: `build ${level}` },
  ]);
  // 저장되는 사이에 옛 값을 읽고 열린 섬도 맞게 저장이 끝나면 한 번 더
  const tell = () => room.ctx.farms.setBarn(sim.accountId, sim.eco.barn ?? wide);
  tell();
  void sim.saveChain.then(tell, () => {});
  sendUpdate(room, sim, { slots: paid.changed, gold: true });
  notice(
    room,
    client,
    `${next.name}${josa(next.name, '이')} 됐어요! 소와 양을 ${next.animals}마리까지 키울 수 있어요.`,
    'town',
  );
}

function bring(room: RoomCore, client: Client, sim: Sim, barn: Barn, m: Partial<BarnActMessage>) {
  if (!isStockKind(m.kind) || !isStockCoat(m.kind, m.coat)) return;
  const def = stockDef(m.kind);
  const name = cleanPetName(m.name);
  const problem =
    stockProblem(barn) ??
    petNameProblem(name) ??
    (barn.animals.some((a) => a.name === name) ? '이미 그 이름을 가진 친구가 있어요.' : null) ??
    canPay(sim.eco.inventory, sim.eco.gold, { gold: def.price, items: [] });
  if (problem) return notice(room, client, problem, 'error');
  sim.eco.gold -= def.price;
  commit(room, sim, addStock(barn, m.kind, name, m.coat, room.worldClock.today()), [
    {
      reason: 'barn',
      delta: -def.price,
      balance: sim.eco.gold,
      detail: `${m.kind} ${m.coat}`,
    },
  ]);
  sendUpdate(room, sim, { gold: true });
  notice(
    room,
    client,
    `${def.young} ${name}${josa(name, '이')} 왔어요! ${YOUNG_DAYS}일 뒤면 다 자라요.`,
    'town',
  );
  tickBarn(room);
}

function feed(room: RoomCore, client: Client, sim: Sim, barn: Barn, itemId: unknown) {
  if (typeof itemId !== 'string' || !isFodder(itemById(itemId))) return;
  if (!barn.animals.length) return notice(room, client, NO_STOCK, 'info');
  const have = countItem(sim.eco.inventory, itemId);
  if (!have)
    return notice(room, client, `${nameOf(itemId)}${josa(nameOf(itemId), '이')} 없어요.`, 'error');
  const put = addFodder(barn, have, room.worldClock.today());
  if (!put.n) return notice(room, client, '여물통이 가득해요.', 'info');
  const paid = removeItem(sim.eco.inventory, itemId, put.n);
  sim.eco.inventory = paid.inventory;
  commit(room, sim, put.barn);
  sendUpdate(room, sim, { slots: paid.changed });
  notice(
    room,
    client,
    `${nameOf(itemId)} ${put.n}개를 여물통에 넣었어요. (${yields(barn.animals)} ${put.barn.feed}개 몫)`,
    'info',
  );
}

function collect(room: RoomCore, client: Client, sim: Sim, barn: Barn) {
  const got = barnYield(barn);
  if (!got.length) return notice(room, client, waitText(room, barn), 'info');
  const changed: number[] = [];
  let inv = sim.eco.inventory;
  for (const [id, n] of got) {
    const r = addItem(inv, id, n);
    if (!r.ok)
      return notice(
        room,
        client,
        '가방에 자리가 모자라요. 비우고 오면 그대로 거둘 수 있어요.',
        'error',
      );
    inv = r.inventory;
    changed.push(...r.changed);
  }
  // 거둔 것과 비운 외양간을 먼저 적고 (경험치·도감이 먼저 저장해도 어긋나지 않게), 저장은 경험치까지 다 적은 뒤에
  const next = takeBarn(barn, room.worldClock.today());
  sim.eco.inventory = inv;
  sim.eco.barn = next;
  noteDid(room, sim, got);
  gainXp(room, sim, 'foraging', MILK_XP * barnReady(barn), false);
  noteFound(
    room,
    sim,
    got.map(([id]) => id),
    false,
  );
  commit(room, sim, next);
  sendUpdate(room, sim, { slots: changed });
  const text = got.map(([id, n]) => `${nameOf(id)} ${n}개`).join('와 ');
  notice(room, client, `${text}를 거뒀어요!`, 'harvest');
}

function send(room: RoomCore, client: Client, sim: Sim, barn: Barn, id: unknown) {
  const a = barn.animals.find((x) => x.id === id);
  if (!a) return notice(room, client, '그 친구는 이미 없어요.', 'error');
  if (a.ready)
    return notice(
      room,
      client,
      `${nameOf(stockDef(a.kind).product)}${josa(nameOf(stockDef(a.kind).product), '을')} 먼저 거둔 뒤에 보내 주세요.`,
      'info',
    );
  commit(room, sim, sendStock(barn, a.id));
  notice(
    room,
    client,
    `${a.name}${josa(a.name, '이')} 이웃 농장으로 갔어요. 너른 풀밭에서 잘 지낼 거예요.`,
    'town',
  );
  tickBarn(room);
}

/** 거둘 것이 없을 때의 까닭 */
function waitText(room: RoomCore, b: Barn): string {
  const today = room.worldClock.today();
  if (!b.animals.length) return NO_STOCK;
  /** 먼저 되는 동물 */
  const soonest = (days: (a: Stock) => number | null) =>
    b.animals
      .flatMap((a) => {
        const left = days(a);
        return left === null ? [] : [{ def: stockDef(a.kind), left }];
      })
      .sort((x, y) => x.left - y.left)[0];
  const next = soonest(stockDaysLeft);
  if (next) {
    const got = nameOf(next.def.product);
    return `${next.def.name}${josa(next.def.name, '이')} 여물을 되새기고 있어요. ${next.left}일 뒤면 ${got}${josa(got, '이')} 나와요.`;
  }
  if (b.animals.some((a) => stockGrown(a, today)))
    return `여물통이 비었어요. 여물이나 작물을 들고 사용하면 채워요. (하나에 ${yields(b.animals)} ${FODDER_PORTIONS}개 몫)`;
  const baby = soonest((a) => youngDaysLeft(a, today))!;
  return `${baby.def.young}${josa(baby.def.young, '이')} ${baby.def.cry} 하고 울어요. ${baby.left}일 뒤면 다 자라요.`;
}

/** 외양간을 바라보고 사용: 여물·작물을 들었으면 채우고, 아니면 거둠 */
export function useBarn(room: RoomCore, client: Client, sim: Sim, slot: number, guest: boolean) {
  if (guest)
    return notice(
      room,
      client,
      '외양간에서 따뜻한 풀 냄새가 나요. 돌보기는 섬 주인만 해요.',
      'info',
    );
  const barn = settle(room, sim);
  if (!barn) return notice(room, client, UNREADABLE, 'error');
  const held = sim.eco.inventory[slot]?.itemId;
  // 가득 찬 여물통에 또 넣으려는 것이면 거둠
  if (isFodder(itemById(held)) && barn.animals.length && barn.feed < barnRoom(barn))
    return feed(room, client, sim, barn, held);
  return collect(room, client, sim, barn);
}

/** 낫으로 거둘 때: 모아 둔 것이 있으면 먼저 거두게. 동물·여물은 그대로 들고 다님 */
export function barnPickup(room: RoomCore, sim: Sim): { problem: string } | { back: null } {
  const barn = settle(room, sim);
  if (barn === undefined) return { problem: UNREADABLE };
  if (!barn || !barnReady(barn)) return { back: null };
  const got = yields(barn.animals.filter((a) => a.ready));
  return { problem: `모아 둔 ${got}${josa(got, '이')} 있어요. 먼저 거둔 뒤에 옮겨 주세요.` };
}

// ── 섬에서 거니는 동물 (Spawn kind 'livestock') ────────────

interface StockRun {
  id: string;
  spawn: Spawn;
  /** 이때까지 주인을 따라 걸음 */
  followUntil: number;
  /** 따라 걸은 뒤 외양간으로 돌아가는 중 */
  back: boolean;
}
/** 룸마다 동물 번호 → 보이는 동물 (저장하지 않음) */
const runs = new WeakMap<RoomCore, Map<number, StockRun>>();
/** 걷는 걸음 수 (tickBarnWalk) */
const walks = new WeakMap<RoomCore, number>();
/** 소와 양은 반려동물 두 걸음에 한 걸음 */
const WALK_EVERY = 2;
/** 따라 걷다 이만큼 가까우면 멈춰 섬 (바로 곁에 붙으면 말 걸기·사용을 가리므로) */
const FOLLOW_GAP = 2;
/** 길을 찾는 넓이 (동물에서 이 칸 수 안) */
const WALK_RANGE = 14;

const gap = (a: Tile, b: Tile) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
/** 외양간 문 앞 */
const doorOf = (d: DecorRecord): Tile => ({ x: d.x + 1, y: d.y + 3 });

/** 1초마다: 낮에 날이 좋으면 외양간 둘레를 거닒. 밤·비·눈에는 외양간 안에 */
export function tickBarn(room: RoomCore) {
  if (!room.owner || !room.ownerCharacterId || room.mapId !== 'farm') return;
  const owner = ownerHere(room);
  if (owner) {
    settle(room, owner);
    room.barn = owner.eco.barn;
  }
  let map = runs.get(room);
  if (!map) runs.set(room, (map = new Map()));
  const d = placedBarn(room);
  // 목공방에서 넓히고 돌아왔을 때 (손님에게도)
  if (d) showDecorLook(room, d);
  const out = d && hensOutside(room.worldClock.time().hour, room.state.weather);
  const animals: Stock[] = out ? (room.barn?.animals ?? []) : [];
  for (const [id, run] of map)
    if (!animals.some((a) => a.id === id)) {
      room.state.spawns.delete(run.id);
      map.delete(id);
    }
  if (!d || !animals.length) return;
  const off = offLimits(room);
  const home = doorOf(d);
  const today = room.worldClock.today();
  let spots: Tile[] | null = null;
  for (const a of animals) {
    let run = map.get(a.id);
    const walking = !!run && (run.back || run.followUntil > 0);
    const lost =
      !run ||
      off(run.spawn.x, run.spawn.y) ||
      (!walking &&
        (Math.abs(run.spawn.x - home.x) > WANDER_RADIUS ||
          Math.abs(run.spawn.y - home.y) > WANDER_RADIUS));
    const taken = (x: number, y: number) =>
      [...map.values()].some((r) => r !== run && r.spawn.x === x && r.spawn.y === y);
    if (lost) {
      spots ??= yard(room, home);
      const at = spots.find((t) => t.y >= home.y && !taken(t.x, t.y)) ?? spots[0];
      if (!at) {
        // 둘레가 꽉 막혔으면 안에 있음
        if (run) room.state.spawns.delete(run.id);
        map.delete(a.id);
        continue;
      }
      if (!run) {
        const spawn = new Spawn();
        spawn.kind = 'livestock';
        spawn.item = stockLook(a, today);
        spawn.hp = 0;
        spawn.maxHp = a.hearts;
        run = { id: `b${++room.spawnSeq}`, spawn, followUntil: 0, back: false };
      }
      run.back = false;
      run.spawn.x = at.x;
      run.spawn.y = at.y;
      if (!map.has(a.id)) {
        room.state.spawns.set(run.id, run.spawn);
        map.set(a.id, run);
      }
    } else if (!walking) {
      // 닭보다 느긋하게 (두 번에 한 번)
      const to =
        room.ctx.rand() < 0.5
          ? wanderStep(run!.spawn, home, room.ctx.rand, (x, y) => off(x, y) || taken(x, y))
          : run!.spawn;
      moveTo(run!, to);
    }
    const look = stockLook(a, today);
    if (run!.spawn.item !== look) run!.spawn.item = look;
    if (run!.spawn.maxHp !== a.hearts) run!.spawn.maxHp = a.hearts;
  }
}

function moveTo(run: StockRun, to: Tile) {
  if (to.x !== run.spawn.x) run.spawn.x = to.x;
  if (to.y !== run.spawn.y) run.spawn.y = to.y;
}

/** 동물 둘레에서 걸을 수 있는 칸으로 to까지 한 칸. 갈 길이 없으면 false */
function walkToward(room: RoomCore, run: StockRun, to: Tile): boolean {
  const off = offLimits(room);
  const at = run.spawn;
  const tiles = new Set<string>();
  for (let y = at.y - WALK_RANGE; y <= at.y + WALK_RANGE; y++)
    for (let x = at.x - WALK_RANGE; x <= at.x + WALK_RANGE; x++)
      if (!off(x, y)) tiles.add(tileKey(x, y));
  const field = distanceField(tiles, to);
  if (!field.has(tileKey(at.x, at.y))) return false;
  moveTo(
    run,
    stepToward(at, field, () => false),
  );
  return true;
}

/** PET_STEP_MS마다: 빗질한 동물이 주인을 따라 걷고, 때가 지나면 외양간으로 돌아감 */
export function tickBarnWalk(room: RoomCore, now = Date.now()) {
  const map = runs.get(room);
  if (!map?.size) return;
  const step = (walks.get(room) ?? 0) + 1;
  walks.set(room, step);
  if (step % WALK_EVERY) return;
  for (const run of map.values()) {
    if (run.followUntil) {
      const owner = ownerHere(room);
      const p = owner && room.state.players.get(owner.client.sessionId);
      if (p && now < run.followUntil && !petFollowing(room, now)) {
        const at = { x: Math.floor(p.x / TILE_SIZE), y: Math.floor(p.y / TILE_SIZE) };
        // 갈 수 없는 곳에 있으면 그 자리에서 기다림
        if (gap(run.spawn, at) > FOLLOW_GAP) walkToward(room, run, at);
        continue;
      }
      run.followUntil = 0;
      run.back = true;
    }
    if (!run.back) continue;
    const d = placedBarn(room);
    // 길이 막혔으면 tickBarn이 외양간 앞으로 옮김
    if (!d || gap(run.spawn, doorOf(d)) <= FOLLOW_GAP || !walkToward(room, run, doorOf(d)))
      run.back = false;
  }
}

/** 곁에서 사용 키 (거리·간격은 handleSpawnHit이 봄): 빗질. 손님에게는 인사만 */
export function brushSpawn(room: RoomCore, sim: Sim, spawnId: string, now = Date.now()) {
  const map = runs.get(room);
  const [stockId, run] = [...(map ?? [])].find(([, r]) => r.id === spawnId) ?? [];
  const mine = sim.accountId === room.owner;
  const barn = mine ? settle(room, sim) : room.barn;
  const a = barn?.animals.find((x) => x.id === stockId);
  if (!barn || !a || !run) return;
  room.broadcast(MESSAGE.petHappy, { id: spawnId } satisfies PetHappyMessage);
  const who = `${a.name}${josa(a.name, '이')}`;
  if (!mine) return notice(room, sim.client, `${who} 큰 눈을 끔뻑이며 인사해요.`, 'info');
  const today = room.worldClock.today();
  const r = brushStock(barn, a.id, today);
  let changed: number[] = [];
  if (r?.reward) {
    // 선물이 들어갈 자리가 없으면 하트도 미룸 (한 번뿐인 선물을 잃지 않게 — coop.ts petHen과 같음)
    const added = addItem(sim.eco.inventory, r.reward, 1);
    if (!added.ok)
      return notice(
        room,
        sim.client,
        `${who} 뭔가 주고 싶어 해요! 가방을 한 칸 비우고 다시 와 주세요.`,
        'town',
      );
    sim.eco.inventory = added.inventory;
    changed = added.changed;
  }
  const follows = !petFollowing(room, now);
  if (follows) {
    // 한 마리만: 앞서 따라오던 친구는 외양간으로
    for (const r of map!.values())
      if (r !== run && r.followUntil) Object.assign(r, { followUntil: 0, back: true });
    run.back = false;
    run.followUntil = now + stockFollowMs(r?.animal ?? a);
  }
  const joy = follows
    ? stockGrown(a, today)
      ? '기분 좋게 고개를 끄덕이고 뒤를 따라와요.'
      : '폴짝거리며 뒤를 따라와요.'
    : '기분 좋게 고개를 끄덕여요.';
  if (!r) return notice(room, sim.client, `${who} ${joy}`, 'info');
  commit(room, sim, r.barn);
  if (changed.length) sendUpdate(room, sim, { slots: changed });
  run.spawn.maxHp = r.animal.hearts;
  notice(
    room,
    sim.client,
    `${who} ${joy} ♥ ${r.animal.hearts}/${STOCK_MAX_HEARTS}${r.gained > 1 ? ` (+${r.gained})` : ''}`,
    'harvest',
  );
  const news = stockHeartNews(r.animal, a.hearts);
  if (news) notice(room, sim.client, news, 'town');
  if (r.reward) {
    const gift = nameOf(r.reward);
    notice(
      room,
      sim.client,
      `${who} ${a.kind === 'cow' ? '제 것과 똑같은 워낭을 물어다 줬어요.' : '제 털로 만든 인형을 물어다 줬어요.'} ${gift}${josa(gift, '을')} 섬이나 집에 놓아 보세요.`,
      'info',
    );
    refreshTitle(room, sim);
  }
}
