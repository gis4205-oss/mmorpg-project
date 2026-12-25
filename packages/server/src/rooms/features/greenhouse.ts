// MapRoom 기능: 유리 온실 (shared greenhouse.ts, docs/GAME_DATA.md 42장) — 짓기·넓히기(목공방)·심기·과일나무 화분·물통·거두기·뽑기.
// 닭장(coop.ts)과 같은 짜임: 주인의 경제(sim.eco.greenhouse)가 원본이고, 주인이 없으면 룸을 열 때 읽은 값(room.greenhouse)으로 보임.
// 지난 날 셈(advanceGreenhouse)은 날짜만으로 정해지므로, 만질 때마다·1초마다 오늘까지 당겨 놓기만 함
import { type Client } from 'colyseus';
import {
  GREENHOUSE,
  GREENHOUSE_LEVELS,
  GREENHOUSE_WATER_DAYS,
  INTERACT_RANGE,
  MESSAGE,
  TILE_SIZE,
  addItem,
  advanceGreenhouse,
  bedDaysLeft,
  bedRipe,
  canPay,
  countItem,
  decorDistance,
  emptyBeds,
  greenhouseCrop,
  greenhousePlant,
  greenhousePot,
  itemById,
  josa,
  newGreenhouse,
  nextGreenhouseLevel,
  payItems,
  pickedBed,
  plantBeds,
  potProblem,
  removeItem,
  ripeBeds,
  widenGreenhouse,
  type DecorRecord,
  type Greenhouse,
  type GreenhouseActMessage,
  type GreenhouseMessage,
} from '@mmo/shared';
import type { GoldLogEntry } from '../../store.ts';
import type { RoomCore } from '../MapRoom.ts';
import { isReq, type Sim } from '../roomTypes.ts';
import { noteFound, queueEconomySave, refreshTitle, noteDid } from './collection.ts';
import { hasBuilding, ownerHere } from './coop.ts';
import { showDecorLook } from './decor.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import { atKeeper } from './shopKeepers.ts';

const nameOf = (id: string) => itemById(id)?.name ?? id;
const UNREADABLE = '지금은 온실을 볼 수 없어요. 잠시 뒤 다시 들어와 주세요.';

/** 이 룸에 놓인 온실 */
const placed = (room: RoomCore): DecorRecord | undefined =>
  [...room.decor.values()].find((d) => d.kind === GREENHOUSE);

/** 내 온실을 오늘까지 셈해서 돌려줌 (null 없음, undefined 읽을 수 없음). 바뀌었으면 화면에도 */
function settle(room: RoomCore, sim: Sim): Greenhouse | null | undefined {
  const g = sim.eco.greenhouse;
  const today = room.worldClock.today();
  // 건물은 있는데 온실 기록이 없으면 (되돌리기 등) 빈 온실부터
  const next = g
    ? advanceGreenhouse(g, today)
    : g === null && hasBuilding(room, sim, GREENHOUSE)
      ? newGreenhouse(today)
      : g;
  if (next === g) return g;
  sim.eco.greenhouse = next;
  sim.ecoDirty = true;
  if (sim.accountId === room.owner) room.greenhouse = next;
  send(sim);
  return next;
}

const send = (sim: Sim) =>
  sim.client.send(MESSAGE.greenhouse, {
    greenhouse: sim.eco.greenhouse ?? null,
  } satisfies GreenhouseMessage);

/** 바뀐 온실을 가방·골드와 한 저장으로 (가방 갱신보다 온실이 먼저 — coop.ts commit과 같은 까닭) */
function commit(room: RoomCore, sim: Sim, g: Greenhouse, logs: GoldLogEntry[] = []) {
  sim.eco.greenhouse = g;
  send(sim);
  void queueEconomySave(room, sim, logs);
  tickGreenhouse(room);
}

/** 화면이 내 온실을 물음 (맵에 들어갈 때마다) */
export function handleGreenhouse(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  settle(room, sim);
  send(sim);
}

export function handleGreenhouseAct(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<GreenhouseActMessage>;
  if (!sim || !isReq(m.req)) return;
  if (room.seen(sim, m.req)) return;
  if (m.act === 'build') return build(room, client, sim);
  if (m.act === 'upgrade') return upgrade(room, client, sim, m.level);
  if (!['plant', 'pot', 'water', 'harvest', 'clear'].includes(m.act as string)) return;
  if (room.mapId !== 'farm' || sim.accountId !== room.owner) return;
  const d = placed(room);
  const p = room.state.players.get(client.sessionId);
  if (
    !d ||
    !p ||
    decorDistance(Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE), d) > INTERACT_RANGE
  )
    return notice(room, client, '온실 가까이로 가 주세요.', 'error');
  const g = settle(room, sim);
  if (!g) return notice(room, client, UNREADABLE, 'error');
  if (m.act === 'plant') return plant(room, client, sim, g, m.itemId, m.bed);
  if (m.act === 'pot') return bringPot(room, client, sim, g, m.itemId, m.bed);
  if (m.act === 'water') return water(room, client, sim, g);
  if (m.act === 'harvest') return harvest(room, client, sim, g);
  return clear(room, client, sim, g, m.bed, m.crop);
}

function build(room: RoomCore, client: Client, sim: Sim) {
  if (!atKeeper(room, client, 'carpenter', '온실을 지을 수 있어요')) return;
  if (sim.eco.greenhouse === undefined) return notice(room, client, UNREADABLE, 'error');
  if (hasBuilding(room, sim, GREENHOUSE))
    return notice(room, client, '온실은 이미 있어요. 가방이나 내 섬을 봐 주세요.', 'info');
  const level = GREENHOUSE_LEVELS[0]!;
  // 온실을 지었던 사람인데 건물만 없으면 (되돌리기 등) 값 없이 다시 세워 줌
  const again = !!sim.eco.greenhouse;
  const cost = again ? { gold: 0, items: [] } : level;
  const short = canPay(sim.eco.inventory, sim.eco.gold, cost);
  if (short) return notice(room, client, short, 'error');
  const paid = payItems(sim.eco.inventory, cost.items);
  const added = addItem(paid.inventory, GREENHOUSE, 1);
  if (!added.ok) return notice(room, client, '가방에 자리가 없어요.', 'error');
  sim.eco.inventory = added.inventory;
  sim.eco.gold -= cost.gold;
  commit(
    room,
    sim,
    sim.eco.greenhouse ?? newGreenhouse(room.worldClock.today()),
    cost.gold
      ? [{ reason: 'greenhouse', delta: -cost.gold, balance: sim.eco.gold, detail: 'build 1' }]
      : [],
  );
  sendUpdate(room, sim, { slots: [...paid.changed, ...added.changed], gold: true });
  notice(room, client, again ? '온실을 다시 세워 드렸어요.' : `${level.name}을 지었어요!`, 'town');
  notice(room, client, '가방에서 온실을 들고 내 섬의 너른 자리에 놓아 주세요.', 'info');
}

/** 온실 넓히기: 건물은 그대로 두고 단계만 올림 (섬에 놓여 있어도 됨). 심은 것·물도 그대로 */
function upgrade(room: RoomCore, client: Client, sim: Sim, want: unknown) {
  if (!atKeeper(room, client, 'carpenter', '온실을 넓힐 수 있어요')) return;
  const g = settle(room, sim);
  if (g === undefined) return notice(room, client, UNREADABLE, 'error');
  if (!g || !hasBuilding(room, sim, GREENHOUSE))
    return notice(room, client, '먼저 온실을 지어 주세요.', 'info');
  const next = nextGreenhouseLevel(g);
  if (!next) return notice(room, client, '더 넓힐 곳이 없어요. 가장 좋은 온실이에요!', 'info');
  // 이미 넓힌 뒤에 늦게 온 요청
  if (want !== g.level + 1) return send(sim);
  const short = canPay(sim.eco.inventory, sim.eco.gold, next);
  if (short) return notice(room, client, short, 'error');
  const paid = payItems(sim.eco.inventory, next.items);
  sim.eco.inventory = paid.inventory;
  sim.eco.gold -= next.gold;
  const wide = widenGreenhouse(g);
  commit(room, sim, wide, [
    {
      reason: 'greenhouse',
      delta: -next.gold,
      balance: sim.eco.gold,
      detail: `build ${wide.level}`,
    },
  ]);
  // 손님만 있는 섬에도 바로. 저장되는 사이에 옛 값을 읽고 열린 섬도 맞게 저장이 끝나면 한 번 더
  const tell = () => room.ctx.farms.setGreenhouse(sim.accountId, sim.eco.greenhouse ?? wide);
  tell();
  void sim.saveChain.then(tell, () => {});
  sendUpdate(room, sim, { slots: paid.changed, gold: true });
  notice(
    room,
    client,
    `${next.name}${josa(next.name, '이')} 됐어요! 이제 ${next.beds}자리에 심을 수 있어요.`,
    'town',
  );
  refreshTitle(room, sim);
}

/** 과일나무 화분 하나를 골드로 화면이 고른 자리에 들임 (자리가 꼭 있어야 — 같은 요청이 다시 와도 두 번 사지 않게) */
function bringPot(
  room: RoomCore,
  client: Client,
  sim: Sim,
  g: Greenhouse,
  id: unknown,
  bed: unknown,
) {
  const pot = greenhousePot(id);
  if (!pot || !Number.isInteger(bed)) return;
  const problem =
    potProblem(g) ?? canPay(sim.eco.inventory, sim.eco.gold, { gold: pot.price, items: [] });
  if (problem) return notice(room, client, problem, 'error');
  const put = plantBeds(g, pot.id, 1, bed as number);
  if (!put.n) return notice(room, client, '빈 자리가 없어요.', 'error');
  sim.eco.gold -= pot.price;
  commit(room, sim, put.greenhouse, [
    {
      reason: 'greenhouse',
      delta: -pot.price,
      balance: sim.eco.gold,
      detail: `pot ${pot.id}`,
    },
  ]);
  sendUpdate(room, sim, { gold: true });
  const dry = g.water ? '' : ' 물통이 비어 있으니 물도 채워 주세요.';
  notice(
    room,
    client,
    `${pot.pot}${josa(pot.pot, '을')} 온실에 들였어요. ${pot.growDays}일 뒤면 첫 열매가 열려요.${dry}`,
    'town',
  );
}

/** 씨앗 심기: bed가 있으면 그 자리 하나, 없으면 빈 자리에 가진 만큼 */
function plant(
  room: RoomCore,
  client: Client,
  sim: Sim,
  g: Greenhouse,
  itemId: unknown,
  bed?: unknown,
) {
  if (typeof itemId !== 'string' || (bed !== undefined && !Number.isInteger(bed))) return;
  const item = itemById(itemId);
  const crop = greenhouseCrop(item);
  if (!crop) {
    if (item?.kind === 'seed')
      notice(
        room,
        client,
        '이 희귀한 씨앗은 온실에서 싹이 트지 않아요. 제철 밭에 심어 주세요.',
        'error',
      );
    return;
  }
  const have = countItem(sim.eco.inventory, itemId);
  if (!have)
    return notice(room, client, `${nameOf(itemId)}${josa(nameOf(itemId), '이')} 없어요.`, 'error');
  const put = plantBeds(g, crop.id, have, bed as number | undefined);
  if (!put.n) return notice(room, client, '빈 자리가 없어요.', 'error');
  const paid = removeItem(sim.eco.inventory, itemId, put.n);
  sim.eco.inventory = paid.inventory;
  commit(room, sim, put.greenhouse);
  sendUpdate(room, sim, { slots: paid.changed });
  const dry = g.water ? '' : ' 물통이 비어 있으니 물도 채워 주세요.';
  notice(
    room,
    client,
    `${nameOf(itemId)} ${put.n}개를 온실에 심었어요. ${crop.growDays}일 뒤면 다 자라요.${dry}`,
    'info',
  );
}

function water(room: RoomCore, client: Client, sim: Sim, g: Greenhouse) {
  if (g.water >= GREENHOUSE_WATER_DAYS)
    return notice(room, client, '온실 물통이 가득해요.', 'info');
  commit(room, sim, { ...g, water: GREENHOUSE_WATER_DAYS });
  notice(
    room,
    client,
    `온실 물통을 채웠어요. ${GREENHOUSE_WATER_DAYS}일 동안 저절로 물을 줘요.`,
    'info',
  );
}

/** 다 자란 것을 모두: 가방에 들어가는 만큼 거두고 나머지는 그대로 둠 */
function harvest(room: RoomCore, client: Client, sim: Sim, g: Greenhouse) {
  if (!ripeBeds(g)) return notice(room, client, waitText(g), 'info');
  let inv = sim.eco.inventory;
  let xp = 0;
  const changed: number[] = [];
  const got = new Map<string, number>();
  const beds = g.beds.map((b) => {
    if (!bedRipe(b)) return b;
    const crop = greenhousePlant(b.crop)!;
    const r = addItem(inv, crop.id, 1);
    if (!r.ok) return b;
    inv = r.inventory;
    changed.push(...r.changed);
    got.set(crop.id, (got.get(crop.id) ?? 0) + 1);
    xp += crop.xp;
    return pickedBed(b);
  });
  if (!got.size)
    return notice(
      room,
      client,
      '가방에 자리가 모자라요. 비우고 오면 그대로 거둘 수 있어요.',
      'error',
    );
  // 거둔 것과 빈 자리를 먼저 적고 (경험치·도감이 먼저 저장해도 어긋나지 않게), 저장은 다 적은 뒤에.
  // 도감이 경험치보다 먼저: 레벨이 올라 확장권을 저장할 때 도감 기록·보상도 같이 실리게
  const next = { ...g, beds };
  sim.eco.inventory = inv;
  sim.eco.greenhouse = next;
  noteDid(room, sim, got);
  noteFound(room, sim, [...got.keys()], false);
  gainXp(room, sim, 'farming', xp, false);
  commit(room, sim, next);
  sendUpdate(room, sim, { slots: [...new Set(changed)] });
  const left = ripeBeds(next);
  notice(
    room,
    client,
    `온실에서 ${[...got].map(([id, n]) => `${nameOf(id)} ${n}개`).join(', ')}를 거뒀어요!${left ? ` 가방이 차서 ${left}개는 남겨 뒀어요.` : ''}`,
    'harvest',
  );
}

/** 심은 것을 뽑아 자리를 비움 (씨앗은 돌아오지 않음). crop = 화면이 본 작물 (그사이 바뀌었으면 그만) */
function clear(
  room: RoomCore,
  client: Client,
  sim: Sim,
  g: Greenhouse,
  bed: unknown,
  crop: unknown,
) {
  const b = Number.isInteger(bed) ? g.beds[bed as number] : undefined;
  if (!b?.crop || b.crop !== crop) {
    send(sim);
    return notice(room, client, '그사이 온실 자리가 바뀌었어요. 다시 골라 주세요.', 'info');
  }
  if (bedRipe(b)) return notice(room, client, '다 자란 것은 먼저 거둬 주세요.', 'error');
  const beds = g.beds.map((x, i) => (i === bed ? { crop: null, growth: 0 } : x));
  commit(room, sim, { ...g, beds });
  const name = greenhousePot(b.crop)?.pot ?? nameOf(b.crop);
  notice(
    room,
    client,
    `${name}${josa(name, '을')} ${greenhousePot(b.crop) ? '치우고' : '뽑고'} 온실 자리를 골랐어요.`,
    'info',
  );
}

/** 거둘 것이 없을 때의 까닭 */
function waitText(g: Greenhouse): string {
  const growing = g.beds.filter((b) => b.crop).sort((a, b) => bedDaysLeft(a) - bedDaysLeft(b));
  if (!growing.length)
    return '온실이 비어 있어요. 어느 계절 씨앗이든 들고 사용하면 심을 수 있어요.';
  if (!g.water) return '온실 물통이 비었어요. 물을 채우면 다시 자라요.';
  const name = nameOf(growing[0]!.crop!);
  return `온실의 ${name}${josa(name, '이')} ${bedDaysLeft(growing[0]!)}일 뒤면 다 자라요.`;
}

/** 온실을 바라보고 사용: 다 자란 것 거두기 → 들고 있는 씨앗 심기 → 물통 채우기 */
export function useGreenhouse(
  room: RoomCore,
  client: Client,
  sim: Sim,
  slot: number,
  guest: boolean,
) {
  if (guest)
    return notice(
      room,
      client,
      '유리 너머로 초록 잎이 보여요. 온실 돌보기는 섬 주인만 해요.',
      'info',
    );
  const g = settle(room, sim);
  if (!g) return notice(room, client, UNREADABLE, 'error');
  if (ripeBeds(g)) return harvest(room, client, sim, g);
  const held = sim.eco.inventory[slot]?.itemId;
  if (held && itemById(held)?.kind === 'seed' && emptyBeds(g))
    return plant(room, client, sim, g, held);
  if (g.water < GREENHOUSE_WATER_DAYS) return water(room, client, sim, g);
  notice(room, client, waitText(g), 'info');
}

/** 1초마다: 주인이 있으면 그 온실을, 없으면 읽어 둔 온실을 오늘까지 셈해 유리 너머 모습을 맞춤 */
export function tickGreenhouse(room: RoomCore) {
  if (!room.owner || !room.ownerCharacterId || room.mapId !== 'farm') return;
  const owner = ownerHere(room);
  if (owner) {
    settle(room, owner);
    room.greenhouse = owner.eco.greenhouse;
  } else if (room.greenhouse)
    room.greenhouse = advanceGreenhouse(room.greenhouse, room.worldClock.today());
  const d = placed(room);
  if (d) showDecorLook(room, d);
}
