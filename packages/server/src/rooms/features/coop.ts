// MapRoom 기능: 닭장 (shared coop.ts, docs/GAME_DATA.md 40장) — 짓기·넓히기(목공방)·병아리·모이·알·쓰다듬기·보내기.
// 주인의 경제(sim.eco.coop)가 원본이고 룸은 보여 주기만 함. 주인이 없으면 룸을 열 때 읽은 값(room.coop)으로 닭을 보임.
// 지난 날 셈(advanceCoop)은 정해진 값으로만 구르므로, 만질 때마다·1초마다 오늘까지 당겨 놓기만 함
import { type Client } from 'colyseus';
import {
  BIG_EGG,
  CHICK_DAYS,
  CHICK_PRICE,
  COOP,
  COOP_LEVELS,
  EGG,
  EGG_XP,
  FEED_PORTIONS,
  HEN_GIFT_ITEM,
  HEN_MAX_HEARTS,
  INTERACT_RANGE,
  MESSAGE,
  TILE_SIZE,
  WANDER_RADIUS,
  addChick,
  addFeed,
  addItem,
  advanceCoop,
  canPay,
  chickDaysLeft,
  chickProblem,
  cleanPetName,
  coopRoom,
  countItem,
  decorDistance,
  eggCount,
  feedKind,
  feedLeft,
  henGrown,
  henHeartNews,
  henLook,
  hensOutside,
  isHenCoat,
  itemById,
  josa,
  newCoop,
  nextCoopLevel,
  patHen,
  payItems,
  petNameProblem,
  removeItem,
  sendHen,
  takeEggs,
  tileBlocked,
  tileKey,
  wanderStep,
  type Coop,
  type CoopActMessage,
  type CoopMessage,
  type DecorRecord,
  type Hen,
  type PetHappyMessage,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import type { GoldLogEntry } from '../../store.ts';
import { isLive, isReq, type Sim } from '../roomTypes.ts';
import { Spawn } from '../schema.ts';
import {
  noteFound,
  ownedItemIds,
  placedKinds,
  queueEconomySave,
  refreshTitle,
  noteDid,
} from './collection.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import { atKeeper } from './shopKeepers.ts';

const nameOf = (id: string) => itemById(id)?.name ?? id;
const UNREADABLE = '지금은 닭장을 볼 수 없어요. 잠시 뒤 다시 들어와 주세요.';

/** 닭장(온실) 건물을 가졌는지 (가방·상자·놓은 것) */
export const hasBuilding = (room: RoomCore, sim: Sim, kind = COOP) =>
  ownedItemIds(room, sim).includes(kind) || placedKinds(room, sim).includes(kind);

/** 이 룸에 놓인 닭장 */
const placedCoop = (room: RoomCore): DecorRecord | undefined =>
  [...room.decor.values()].find((d) => d.kind === COOP);

/** 내 닭장을 오늘까지 셈해서 돌려줌 (null 없음, undefined 읽을 수 없음). 바뀌었으면 화면에도 */
function settle(room: RoomCore, sim: Sim): Coop | null | undefined {
  const c = sim.eco.coop;
  const today = room.worldClock.today();
  // 건물은 있는데 닭장 기록이 없으면 (되돌리기 등) 빈 닭장부터
  const next = c
    ? advanceCoop(c, today, sim.characterId)
    : c === null && hasBuilding(room, sim)
      ? newCoop(today)
      : c;
  if (next === c) return c;
  sim.eco.coop = next;
  sim.ecoDirty = true;
  if (sim.accountId === room.owner) room.coop = next;
  sendCoop(sim);
  return next;
}

export function sendCoop(sim: Sim) {
  sim.client.send(MESSAGE.coop, { coop: sim.eco.coop ?? null } satisfies CoopMessage);
}

/** 바뀐 닭장을 가방·골드와 한 저장으로 (가방 갱신보다 coop이 먼저 — pet.ts bringGift와 같은 까닭) */
function commit(room: RoomCore, sim: Sim, coop: Coop, logs: GoldLogEntry[] = []) {
  sim.eco.coop = coop;
  if (sim.accountId === room.owner) room.coop = coop;
  sendCoop(sim);
  void queueEconomySave(room, sim, logs);
}

/** 화면이 내 닭장을 물음 (맵에 들어갈 때마다) */
export function handleCoop(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  settle(room, sim);
  sendCoop(sim);
}

export function handleCoopAct(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<CoopActMessage>;
  if (!sim || !isReq(m.req)) return;
  if (room.seen(sim, m.req)) return;
  if (m.act === 'build') return build(room, client, sim);
  if (m.act === 'upgrade') return upgrade(room, client, sim, m.level);
  if (m.act !== 'chick' && m.act !== 'feed' && m.act !== 'collect' && m.act !== 'send') return;
  if (room.mapId !== 'farm' || sim.accountId !== room.owner) return;
  const d = placedCoop(room);
  const p = room.state.players.get(client.sessionId);
  if (
    !d ||
    !p ||
    decorDistance(Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE), d) > INTERACT_RANGE
  )
    return notice(room, client, '닭장 가까이로 가 주세요.', 'error');
  const coop = settle(room, sim);
  if (!coop) return notice(room, client, UNREADABLE, 'error');
  if (m.act === 'chick') return bringChick(room, client, sim, coop, m);
  if (m.act === 'feed') return feed(room, client, sim, coop, m.itemId);
  if (m.act === 'collect') return collect(room, client, sim, coop);
  return send(room, client, sim, coop, m.hen);
}

function build(room: RoomCore, client: Client, sim: Sim) {
  if (!atKeeper(room, client, 'carpenter', '닭장을 지을 수 있어요')) return;
  if (sim.eco.coop === undefined) return notice(room, client, UNREADABLE, 'error');
  if (hasBuilding(room, sim))
    return notice(room, client, '닭장은 이미 있어요. 가방이나 내 섬을 봐 주세요.', 'info');
  const level = COOP_LEVELS[0]!;
  // 닭장을 지었던 사람인데 건물만 없으면 (되돌리기 등) 값 없이 다시 세워 줌
  const again = !!sim.eco.coop;
  const cost = again ? { gold: 0, items: [] } : level;
  const short = canPay(sim.eco.inventory, sim.eco.gold, cost);
  if (short) return notice(room, client, short, 'error');
  const paid = payItems(sim.eco.inventory, cost.items);
  const added = addItem(paid.inventory, COOP, 1);
  if (!added.ok) return notice(room, client, '가방에 자리가 없어요.', 'error');
  sim.eco.inventory = added.inventory;
  sim.eco.gold -= cost.gold;
  commit(
    room,
    sim,
    sim.eco.coop ?? newCoop(room.worldClock.today()),
    cost.gold
      ? [{ reason: 'coop', delta: -cost.gold, balance: sim.eco.gold, detail: 'build 1' }]
      : [],
  );
  sendUpdate(room, sim, { slots: [...paid.changed, ...added.changed], gold: true });
  notice(room, client, again ? '닭장을 다시 세워 드렸어요.' : `${level.name}을 지었어요!`, 'town');
  notice(room, client, '가방에서 닭장을 들고 내 섬의 너른 자리에 놓아 주세요.', 'info');
}

/** 닭장 넓히기: 건물은 그대로 두고 단계만 올림 (섬에 놓여 있어도 됨). 닭·모이·알도 그대로 */
function upgrade(room: RoomCore, client: Client, sim: Sim, want: unknown) {
  if (!atKeeper(room, client, 'carpenter', '닭장을 넓힐 수 있어요')) return;
  // 오늘까지는 지금 단계로 셈한 뒤에 넓힘 (포근한 닭장의 겨울이 지난 날까지 거슬러 가지 않게)
  const coop = settle(room, sim);
  if (coop === undefined) return notice(room, client, UNREADABLE, 'error');
  if (!coop || !hasBuilding(room, sim))
    return notice(room, client, '먼저 닭장을 지어 주세요.', 'info');
  const next = nextCoopLevel(coop);
  if (!next) return notice(room, client, '더 넓힐 곳이 없어요. 가장 좋은 닭장이에요!', 'info');
  // 이미 넓힌 뒤에 늦게 온 요청
  if (want !== coop.level + 1) return sendCoop(sim);
  const short = canPay(sim.eco.inventory, sim.eco.gold, next);
  if (short) return notice(room, client, short, 'error');
  const paid = payItems(sim.eco.inventory, next.items);
  sim.eco.inventory = paid.inventory;
  sim.eco.gold -= next.gold;
  const level = coop.level + 1;
  commit(room, sim, { ...coop, level }, [
    { reason: 'coop', delta: -next.gold, balance: sim.eco.gold, detail: `build ${level}` },
  ]);
  // 저장되는 사이에 옛 값을 읽고 열린 섬도 맞게 저장이 끝나면 한 번 더
  const tell = () => room.ctx.farms.setCoop(sim.accountId, sim.eco.coop!);
  tell();
  void sim.saveChain.then(tell, () => {});
  sendUpdate(room, sim, { slots: paid.changed, gold: true });
  notice(
    room,
    client,
    `${next.name}${josa(next.name, '이')} 됐어요! 닭을 ${next.hens}마리까지 키울 수 있어요.`,
    'town',
  );
}

function bringChick(
  room: RoomCore,
  client: Client,
  sim: Sim,
  coop: Coop,
  m: Partial<CoopActMessage>,
) {
  if (!isHenCoat(m.coat)) return;
  const name = cleanPetName(m.name);
  const problem =
    chickProblem(coop) ??
    petNameProblem(name) ??
    (coop.hens.some((h) => h.name === name) ? '이미 그 이름을 가진 닭이 있어요.' : null) ??
    canPay(sim.eco.inventory, sim.eco.gold, { gold: CHICK_PRICE, items: [] });
  if (problem) return notice(room, client, problem, 'error');
  sim.eco.gold -= CHICK_PRICE;
  commit(room, sim, addChick(coop, name, m.coat, room.worldClock.today()), [
    { reason: 'coop', delta: -CHICK_PRICE, balance: sim.eco.gold, detail: `chick ${m.coat}` },
  ]);
  sendUpdate(room, sim, { gold: true });
  notice(
    room,
    client,
    `병아리 ${name}${josa(name, '이')} 왔어요! ${CHICK_DAYS}일 뒤면 닭이 돼요.`,
    'town',
  );
  tickHens(room);
}

function feed(room: RoomCore, client: Client, sim: Sim, coop: Coop, itemId: unknown) {
  const kind = typeof itemId === 'string' ? feedKind(itemById(itemId)) : null;
  if (typeof itemId !== 'string' || !kind) return;
  if (!coop.hens.length)
    return notice(room, client, '아직 닭이 없어요. 닭장 창에서 병아리를 데려와 주세요.', 'info');
  const have = countItem(sim.eco.inventory, itemId);
  if (!have)
    return notice(room, client, `${nameOf(itemId)}${josa(nameOf(itemId), '이')} 없어요.`, 'error');
  const put = addFeed(coop, kind, have, room.worldClock.today());
  if (!put.n) return notice(room, client, '모이통이 가득해요.', 'info');
  const paid = removeItem(sim.eco.inventory, itemId, put.n);
  sim.eco.inventory = paid.inventory;
  commit(room, sim, put.coop);
  sendUpdate(room, sim, { slots: paid.changed });
  notice(
    room,
    client,
    `${nameOf(itemId)} ${put.n}개를 모이통에 넣었어요. (알 ${feedLeft(put.coop)}개 몫)`,
    'info',
  );
}

function collect(room: RoomCore, client: Client, sim: Sim, coop: Coop) {
  const { eggs, bigs } = coop;
  if (!eggs && !bigs) return notice(room, client, waitText(room, coop), 'info');
  const changed: number[] = [];
  let inv = sim.eco.inventory;
  for (const [id, n] of [
    [EGG, eggs],
    [BIG_EGG, bigs],
  ] as const) {
    if (!n) continue;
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
  // 알과 빈 둥지를 먼저 적고 (경험치·도감이 먼저 저장해도 어긋나지 않게), 저장은 경험치까지 다 적은 뒤에
  const next = takeEggs(coop, room.worldClock.today());
  sim.eco.inventory = inv;
  sim.eco.coop = next;
  noteDid(room, sim, [
    [EGG, eggs],
    [BIG_EGG, bigs],
  ]);
  gainXp(room, sim, 'foraging', EGG_XP * (eggs + bigs), false);
  noteFound(room, sim, [...(eggs ? [EGG] : []), ...(bigs ? [BIG_EGG] : [])], false);
  commit(room, sim, next);
  sendUpdate(room, sim, { slots: changed });
  const got = [eggs ? `달걀 ${eggs}개` : '', bigs ? `큰 달걀 ${bigs}개` : ''].filter(Boolean);
  notice(room, client, `${got.join('와 ')}를 거뒀어요!`, 'harvest');
}

function send(room: RoomCore, client: Client, sim: Sim, coop: Coop, id: unknown) {
  const hen = coop.hens.find((h) => h.id === id);
  if (!hen) return notice(room, client, '그 닭은 이미 없어요.', 'error');
  commit(room, sim, sendHen(coop, hen.id));
  notice(
    room,
    client,
    `${hen.name}${josa(hen.name, '이')} 이웃 농장으로 갔어요. 볕 좋은 마당에서 잘 지낼 거예요.`,
    'town',
  );
  tickHens(room);
}

/** 거둘 알이 없을 때의 까닭 */
function waitText(room: RoomCore, c: Coop): string {
  const today = room.worldClock.today();
  if (!c.hens.length) return '아직 닭이 없어요. 닭장 창에서 병아리를 데려와 주세요.';
  if (c.hens.some((h) => h.meal))
    return room.worldClock.time().season === 'winter'
      ? '닭이 알을 품은 듯 포근히 앉아 있어요. 겨울에는 알이 천천히 나와요.'
      : '아직 알이 없어요. 곧 하나 낳을 것 같아요.';
  if (c.hens.some((h) => henGrown(h, today)))
    return `모이통이 비었어요. 닭 모이나 작물을 들고 사용하면 채워요. (하나에 알 ${FEED_PORTIONS}개)`;
  return `병아리가 삐약거려요. ${Math.min(...c.hens.map((h) => chickDaysLeft(h, today)))}일 뒤면 닭이 돼요.`;
}

/** 닭장을 바라보고 사용: 모이·작물을 들었으면 채우고, 아니면 알을 거둠 */
export function useCoop(room: RoomCore, client: Client, sim: Sim, slot: number, guest: boolean) {
  if (guest)
    return notice(room, client, '닭장 안에서 꼬꼬 소리가 들려요. 돌보기는 섬 주인만 해요.', 'info');
  const coop = settle(room, sim);
  if (!coop) return notice(room, client, UNREADABLE, 'error');
  const held = sim.eco.inventory[slot]?.itemId;
  // 가득 찬 모이통에 또 넣으려는 것이면 알을 거둠
  if (feedKind(itemById(held)) && coop.hens.length && feedLeft(coop) < coopRoom(coop))
    return feed(room, client, sim, coop, held);
  return collect(room, client, sim, coop);
}

/** 낫으로 거둘 때: 알이 있으면 먼저 거두게. 닭·모이는 그대로 들고 다님 */
export function coopPickup(room: RoomCore, sim: Sim): { problem: string } | { back: null } {
  const coop = settle(room, sim);
  if (coop === undefined) return { problem: UNREADABLE };
  return coop && eggCount(coop)
    ? { problem: '둥지에 알이 있어요. 알을 먼저 거둔 뒤에 옮겨 주세요.' }
    : { back: null };
}

// ── 섬에서 노는 닭 (Spawn kind 'hen') ───────────────────────

interface HenRun {
  id: string;
  spawn: Spawn;
}
/** 룸마다 닭 번호 → 보이는 닭 (저장하지 않음) */
const runs = new WeakMap<RoomCore, Map<number, HenRun>>();

/** 이 섬에 와 있는 주인 */
export const ownerHere = (room: RoomCore): Sim | null =>
  [...room.sims.entries()].find(
    ([id, s]) => s.accountId === room.owner && isLive(room.ctx, s, id),
  )?.[1] ?? null;

/** 닭이 밟지 않는 칸: 막힌 곳과 밭 */
const offLimits = (room: RoomCore) => (x: number, y: number) =>
  tileBlocked(room.grid, x, y) || room.farm.has(tileKey(x, y));

/** 닭장 앞마당에서 설 수 있는 칸, 문 앞에서 가까운 차례 */
function yard(room: RoomCore, d: DecorRecord): { x: number; y: number }[] {
  const home = { x: d.x + 1, y: d.y + 2 };
  const off = offLimits(room);
  const out: { x: number; y: number }[] = [];
  for (let y = home.y - 1; y <= home.y + 2; y++)
    for (let x = home.x - 3; x <= home.x + 3; x++) if (!off(x, y)) out.push({ x, y });
  const far = (t: { x: number; y: number }) => Math.abs(t.x - home.x) + Math.abs(t.y - home.y);
  return out.sort((a, b) => far(a) - far(b));
}

/** 놓인 닭장의 단계를 모두에게 (목공방에서 넓히고 돌아왔을 때) */
function showLevel(room: RoomCore, d: DecorRecord | undefined) {
  const v = d && room.state.decor.get(`${d.x},${d.y}`);
  const level = room.coop?.level;
  if (v && level && v.paint !== level) v.paint = level;
}

/** 1초마다: 낮에 날이 좋으면 닭들이 닭장 둘레를 돌아다님. 밤·비·눈에는 닭장 안에 */
export function tickHens(room: RoomCore) {
  if (!room.owner || !room.ownerCharacterId || room.mapId !== 'farm') return;
  const owner = ownerHere(room);
  if (owner) {
    settle(room, owner);
    room.coop = owner.eco.coop;
  }
  let map = runs.get(room);
  if (!map) runs.set(room, (map = new Map()));
  const d = placedCoop(room);
  showLevel(room, d);
  const out = d && hensOutside(room.worldClock.time().hour, room.state.weather);
  const hens: Hen[] = out ? (room.coop?.hens ?? []) : [];
  for (const [id, run] of map)
    if (!hens.some((h) => h.id === id)) {
      room.state.spawns.delete(run.id);
      map.delete(id);
    }
  if (!d || !hens.length) return;
  const off = offLimits(room);
  const home = { x: d.x + 1, y: d.y + 2 };
  let spots: { x: number; y: number }[] | null = null;
  const today = room.worldClock.today();
  for (const [i, h] of hens.entries()) {
    let run = map.get(h.id);
    const lost =
      !run ||
      off(run.spawn.x, run.spawn.y) ||
      Math.abs(run.spawn.x - home.x) > WANDER_RADIUS ||
      Math.abs(run.spawn.y - home.y) > WANDER_RADIUS;
    if (lost) {
      spots ??= yard(room, d);
      const at = spots[i * 2] ?? spots[0];
      if (!at) {
        // 둘레가 꽉 막혔으면 안에 있음
        if (run) room.state.spawns.delete(run.id);
        map.delete(h.id);
        continue;
      }
      if (!run) {
        const spawn = new Spawn();
        spawn.kind = 'hen';
        spawn.item = henLook(h, today);
        spawn.hp = 0;
        spawn.maxHp = h.hearts;
        run = { id: `h${++room.spawnSeq}`, spawn };
      }
      run.spawn.x = at.x;
      run.spawn.y = at.y;
      if (!map.has(h.id)) {
        room.state.spawns.set(run.id, run.spawn);
        map.set(h.id, run);
      }
    } else {
      const to = wanderStep(run!.spawn, home, room.ctx.rand, off);
      if (to.x !== run!.spawn.x) run!.spawn.x = to.x;
      if (to.y !== run!.spawn.y) run!.spawn.y = to.y;
    }
    const look = henLook(h, today);
    if (run!.spawn.item !== look) run!.spawn.item = look;
    if (run!.spawn.maxHp !== h.hearts) run!.spawn.maxHp = h.hearts;
  }
}

/** 곁에서 사용 키 (거리·간격은 handleSpawnHit이 봄): 쓰다듬기. 손님에게는 인사만 */
export function petHen(room: RoomCore, sim: Sim, spawnId: string) {
  const henId = [...(runs.get(room) ?? [])].find(([, r]) => r.id === spawnId)?.[0];
  const mine = sim.accountId === room.owner;
  const coop = mine ? settle(room, sim) : room.coop;
  const hen = coop?.hens.find((h) => h.id === henId);
  if (!coop || !hen) return;
  room.broadcast(MESSAGE.petHappy, { id: spawnId } satisfies PetHappyMessage);
  const who = `${hen.name}${josa(hen.name, '이')}`;
  const today = room.worldClock.today();
  const joy = henGrown(hen, today) ? '꼬꼬꼬 하고 몸을 부풀려요.' : '삐약거리며 손에 볼을 비벼요.';
  const r = mine ? patHen(coop, hen.id, today) : null;
  if (!r) return notice(room, sim.client, `${who} ${joy}`, 'info');
  let changed: number[] = [];
  if (r.reward) {
    // 깃털이 들어갈 자리가 없으면 하트도 미룸 (한 번뿐인 선물을 잃지 않게 — pet.ts와 같음)
    const added = addItem(sim.eco.inventory, HEN_GIFT_ITEM, 1);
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
  commit(room, sim, r.coop);
  if (changed.length) sendUpdate(room, sim, { slots: changed });
  const run = runs.get(room)?.get(hen.id);
  if (run) run.spawn.maxHp = r.hen.hearts;
  const heart = r.gained ? ` ♥ ${r.hen.hearts}/${HEN_MAX_HEARTS}` : '';
  notice(room, sim.client, `${who} ${joy}${heart}`, 'harvest');
  const news = r.gained ? henHeartNews(r.hen) : null;
  if (news) notice(room, sim.client, news, 'town');
  if (r.reward) {
    const gift = nameOf(HEN_GIFT_ITEM);
    notice(
      room,
      sim.client,
      `${who} 고운 깃털을 물어다 줬어요. ${gift}${josa(gift, '을')} 섬이나 집에 놓아 보세요.`,
      'info',
    );
    refreshTitle(room, sim);
  }
}
