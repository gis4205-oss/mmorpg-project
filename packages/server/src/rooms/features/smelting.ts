// MapRoom 기능: 화로 제련 (shared/src/smelting.ts) ───────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  FARM_EXPANSIONS,
  UPGRADES,
  SKILL_NAMES,
  BREAKFAST_BONUS,
  BOOST_EFFECT,
  breakfastEnergy,
  mealBoostOf,
  MEAL_BOOST_MS,
  mealBoostText,
  mealPerkMult,
  mealMinutes,
  mealOnlyText,
  isBreakfast,
  suitsWeather,
  WEATHER_BONUS,
  type BreakfastMessage,
  MESSAGE,
  canPay,
  foodEnergy,
  levelOf,
  payItems,
  isSlotIndex,
  itemById,
  removeAt,
  type Weather,
  startSmelt,
  collectSmelts,
  smeltGotText,
  SMELT_DEVICES,
  type SmeltMessage,
  type SmeltingMessage,
  type EatMessage,
  type ExpandMessage,
  type UpgradeMessage,
  josa,
} from '@mmo/shared';
import { type Sim, isQty, isReq } from '../roomTypes.ts';
import { sendBoosts } from './boosts.ts';
import { noteFound, queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { gainXp } from './residents.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';
import { atKeeper } from './shopKeepers.ts';

// ── 화로 제련 (shared/src/smelting.ts) ─────────────────
export function sendSmelting(room: RoomCore, sim: Sim) {
  sim.client.send(MESSAGE.smelting, {
    jobs: sim.eco.smelting ?? [],
  } satisfies SmeltingMessage);
}

/** 광장 작업대 옆 화로(광석 + 나무)·절임 항아리(작물·열매)에 넣기 → 내일 06:00에 나옴 */
export function handleSmelt(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<SmeltMessage>;
  if (!sim || !isReq(m.req) || typeof m.recipeId !== 'string' || !isQty(m.quantity)) return;
  if (room.seen(sim, m.req)) return;
  if (!room.near(client, 'workbench'))
    return notice(room, client, '광장 작업대 옆 화로·항아리에서 할 수 있어요.', 'error');
  const before = sim.eco.smelting ?? [];
  const r = startSmelt(sim.eco.inventory, before, m.recipeId, m.quantity, room.worldClock.today());
  if (!r.ok) return notice(room, client, r.reason, 'error');
  const dev = SMELT_DEVICES[r.device];
  sim.eco.inventory = r.inventory;
  sim.eco.smelting = r.jobs;
  gainXp(room, sim, dev.skill, r.xp, false);
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: r.changed });
  sendSmelting(room, sim);
  const name = itemById(m.recipeId)?.name ?? m.recipeId;
  notice(
    room,
    client,
    `${dev.name}에 넣었어요. 내일 아침이면 ${name} ${r.added}개가 돼요.`,
    'harvest',
  );
}

/** 다 된 주괴를 가방으로 (접속할 때·날이 바뀔 때). 가방이 가득하면 화로에 그대로 */
export function collectSmelting(room: RoomCore, sim: Sim, today: number, live: boolean) {
  const jobs = sim.eco.smelting ?? [];
  if (!jobs.some((j) => j.readyDay <= today)) return;
  const r = collectSmelts(sim.eco.inventory, jobs, today);
  if (r.got.length === 0) {
    notice(
      room,
      sim.client,
      '화로·항아리에 다 된 것이 있는데 가방이 가득 찼어요. 자리를 비우면 다음에 꺼내 드려요.',
      'error',
    );
    return;
  }
  sim.eco.inventory = r.inventory;
  sim.eco.smelting = r.jobs;
  noteFound(
    room,
    sim,
    r.got.map((g) => g.itemId),
    false,
  );
  void queueEconomySave(room, sim, []);
  if (live) sendUpdate(room, sim, { slots: r.changed });
  sendSmelting(room, sim);
  notice(room, sim.client, `${smeltGotText(r.got)}를 꺼냈어요.`, 'harvest');
}

/** 경제 저장에 같이 실을 기력·아침 기록 */
export const vitalsOf = (sim: Sim, player: { energy: number }) => ({
  energy: player.energy,
  energyDay: sim.energyDay,
  breakfastDay: sim.breakfastDay,
  fireDay: sim.fireDay,
  fireWarmth: sim.fireWarmth,
  teaDay: sim.teaDay,
});

/** 음식 먹기: 기력 회복 (요리 Lv5부터 +10%), 요리면 20분 덤 (boosts.ts) */
export function handleEat(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const slot = (msg as Partial<EatMessage> | null)?.slot;
  if (!sim || !player || !isSlotIndex(slot)) return;
  const item = itemById(sim.eco.inventory[slot]?.itemId);
  if (item?.kind !== 'food') return notice(room, client, '먹을 수 있는 음식이 아니에요.', 'error');
  const boost = mealBoostOf(item.id);
  // 특기 「오래가는 온기」면 30분
  const mealMs = MEAL_BOOST_MS * mealPerkMult(sim.eco.perks);
  // 든든한 아침 (breakfast.ts): 아침에 그날 처음 먹는 요리. 가득해도 먹고, 최대치를 넘어 참
  const today = room.worldClock.today();
  if (
    isBreakfast({
      hour: room.worldClock.time().hour,
      itemId: item.id,
      eaten: sim.breakfastDay >= today,
    })
  ) {
    sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
    const before = player.energy;
    // 날씨에 맞는 요리면 날씨 덤 (비·바람·겨울엔 따뜻한 것, 여름 맑은 날엔 시원한 것)
    const weatherMatch = suitsWeather(
      item.id,
      room.state.weather as Weather,
      room.worldClock.time().season,
    );
    player.energy = breakfastEnergy(
      player.energy,
      player.energyMax,
      foodEnergy(item, sim.eco.skills.cooking, sim.eco.perks),
      weatherMatch,
    );
    sim.breakfastDay = today;
    // 먹은 음식과 찬 기력·아침 기록을 한 트랜잭션으로 (하루 한 번이라 바로 — 나갔다 들어와도 다시 못 받음)
    void queueEconomySave(room, sim, [], { vitals: vitalsOf(sim, player) });
    sendUpdate(room, sim, { slots: [slot] });
    if (boost) {
      room.ctx.meals.eat(sim.characterId, item.id, boost, mealMs);
      sendBoosts(room, sim);
    }
    client.send(MESSAGE.breakfast, {
      energy: player.energy,
      weatherMatch,
    } satisfies BreakfastMessage);
    // 집 온기 잠 덤으로 이미 넉넉하면 아침 상한(breakfastEnergy)에 걸려 덤을 다 못 받음 → 받은 만큼만 말함
    const gained = player.energy - before;
    const capped = gained < BREAKFAST_BONUS + (weatherMatch ? WEATHER_BONUS : 0);
    const what = capped
      ? '기력이 넉넉해서 최대치 위로 꽉 찼어요'
      : weatherMatch
        ? `아침 덤 +${BREAKFAST_BONUS}, 날씨 덤 +${WEATHER_BONUS} 포함`
        : `아침 덤 +${BREAKFAST_BONUS} 포함`;
    notice(
      room,
      client,
      `${weatherMatch ? '날씨에 딱 맞는 든든한 아침!' : '든든한 아침!'} ${item.name}${josa(item.name, '을')} 먹고 기력 +${gained} (${what})${boost ? ` · ${mealBoostText(boost, mealMs)}` : ''}`,
      'harvest',
    );
    return;
  }
  // 기력이 가득하면: 덤을 받거나 다른 덤으로 바꾸러만 먹음 (같은 덤·다시 구하기 어려운 귀속 음식은 아껴 둠)
  const full = player.energy >= player.energyMax;
  if (full) {
    const meal = room.ctx.meals.of(sim.characterId);
    if (meal && (!boost || item.bound || meal.kind === boost))
      return notice(
        room,
        client,
        `배불러요. 지금은 ${BOOST_EFFECT[meal.kind]} (${mealMinutes(room.ctx.meals.left(meal))} 남음)`,
        'info',
      );
    if (!boost || item.bound) return notice(room, client, '배불러요. 기력이 가득해요.', 'info');
  }
  sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
  const before = player.energy;
  if (!full)
    player.energy = Math.min(
      player.energyMax,
      player.energy + foodEnergy(item, sim.eco.skills.cooking, sim.eco.perks),
    );
  if (boost) {
    room.ctx.meals.eat(sim.characterId, item.id, boost, mealMs);
    sendBoosts(room, sim);
  }
  void queueEconomySave(room, sim, [], { vitals: vitalsOf(sim, player) });
  sendUpdate(room, sim, { slots: [slot] });
  notice(
    room,
    client,
    full && boost
      ? mealOnlyText(item.name, boost, mealMs)
      : `${item.name}${josa(item.name, '을')} 먹었어요. 기력 +${player.energy - before}${boost ? ` · ${mealBoostText(boost, mealMs)}` : ''}`,
    'harvest',
  );
}

/** 마을 상점 대장간에서 도구 업그레이드: 그 칸의 도구가 구리 도구로 바뀜 */
export function handleUpgrade(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<UpgradeMessage>;
  if (!sim || !isReq(m.req) || typeof m.from !== 'string') return;
  if (room.seen(sim, m.req)) return;
  if (!atKeeper(room, client, 'smith')) return;
  const up = UPGRADES.find((u) => u.from === m.from);
  if (!up) return;
  const slot = sim.eco.inventory.findIndex((s) => s?.itemId === up.from);
  if (slot < 0) return notice(room, client, '가방에 그 도구가 없어요.', 'error');
  if (up.skill && levelOf(sim.eco.skills[up.skill]) < (up.level ?? 1))
    return notice(
      room,
      client,
      `${SKILL_NAMES[up.skill]} Lv${up.level}부터 할 수 있어요.`,
      'error',
    );
  const short = canPay(sim.eco.inventory, sim.eco.gold, up);
  if (short) return notice(room, client, short, 'error');
  const paid = payItems(sim.eco.inventory, up.items);
  const inv = [...paid.inventory];
  inv[slot] = { itemId: up.to, quantity: 1 };
  sim.eco.inventory = inv;
  sim.eco.gold -= up.gold;
  void queueEconomySave(room, sim, [
    {
      reason: 'upgrade',
      delta: -up.gold,
      balance: sim.eco.gold,
      detail: `${up.from} → ${up.to}`,
    },
  ]);
  sendUpdate(room, sim, { slots: [slot, ...paid.changed], gold: true });
  notice(
    room,
    client,
    `${itemById(up.to)!.name}${josa(itemById(up.to)!.name, '으로')} 업그레이드했어요!`,
    'town',
  );
}

/** 마을 상점 씨앗 가게에서 농장 확장 (내 농장) */
export function handleExpand(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<ExpandMessage>;
  if (!sim || !isReq(m.req)) return;
  if (room.seen(sim, m.req)) return;
  if (!atKeeper(room, client, 'produce')) return;
  const next = FARM_EXPANSIONS.find((e) => e.level === sim.eco.farmLevel + 1);
  if (!next) return notice(room, client, '농장을 끝까지 넓혔어요.', 'info');
  const short = canPay(sim.eco.inventory, sim.eco.gold, next);
  if (short) return notice(room, client, short, 'error');
  const paid = payItems(sim.eco.inventory, next.items);
  sim.eco.inventory = paid.inventory;
  sim.eco.gold -= next.gold;
  sim.eco.farmLevel = next.level;
  void queueEconomySave(room, sim, [
    {
      reason: 'expand',
      delta: -next.gold,
      balance: sim.eco.gold,
      detail: `farm ${next.level}`,
    },
  ]);
  sendUpdate(room, sim, { slots: paid.changed, gold: true, farm: true });
  room.ctx.farms.setLevel(sim.accountId, next.level);
  notice(room, client, `농장을 넓혔어요! (${next.level}차) 새 땅을 괭이로 갈 수 있어요.`, 'town');
}
