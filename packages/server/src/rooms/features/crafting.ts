// MapRoom 기능: 낚시·요리·제작·업그레이드·확장 ─────────────────── (MapRoom.ts에서 나눔)
import { type Client } from 'colyseus';
import {
  emptyCollection,
  derbyCatchText,
  derbyOn,
  derbyScore,
  recordDerby,
  DERBY_PRIZE_MIN_XP,
  type Collection,
  fishSize,
  recordSize,
  sizeLabel,
  CAST_ENERGY,
  CATCH_MAX_TICKS,
  CATCH_TICK_MS,
  FISH_SPEED,
  FISH_XP,
  FISH_REST_TEXT,
  fishRestDelay,
  waterOf,
  isDish,
  isFrozenWater,
  MESSAGE,
  TILE_GID,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  barSize,
  countItem,
  craftOnce,
  recipeById,
  removeItem,
  rollFish,
  simulateCatch,
  skillGauge,
  fishGaugePerkBonus,
  pairPerkChance,
  potPerkChance,
  sparePerkChance,
  validToggles,
  groundOf,
  inToolRange,
  isSlotIndex,
  itemById,
  type Weather,
  type CatchParams,
  type CraftMessage,
  type FishCastMessage,
  type FishEndMessage,
  type FishResultMessage,
  type FishSpot,
  type FishStartMessage,
  type Station,
  campfireBurning,
  stationHas,
  josa,
  slidingOnIce,
  isCaveMap,
  logFish,
} from '@mmo/shared';
import {
  type Cast,
  type Sim,
  FISH_CLOCK_SLACK_MS,
  FISH_TIMEOUT_MS,
  isQty,
  isReq,
} from '../roomTypes.ts';
import { dayLog, queueEconomySave, sendCollection, noteDid } from './collection.ts';
import { notice } from './guestbook.ts';
import { boostFor } from './boosts.ts';
import { gainXp, grantLuck, spend } from './residents.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

// ── 낚시·요리·제작·업그레이드·확장 ───────────────────
/** 이 맵에서 낚시하는 곳: 해변은 바다(선착장 끝 근처면 선착장), 나머지는 연못 */
export function fishSpot(room: RoomCore, px: number, py: number): FishSpot {
  // 습지·동굴 호수는 그 맵만의 물고기
  if (room.mapId === 'marsh') return 'marsh';
  if (isCaveMap(room.mapId)) return 'cave';
  if (room.mapId !== 'beach') return 'pond';
  const end = room.info.points.dock_end;
  if (end && Math.max(Math.abs(px - end.tileX), Math.abs(py - end.tileY)) <= 1) return 'dock';
  return 'sea';
}

/** 낚싯대 던지기: 서버가 물고기와 미니게임 시드를 정함 */
export function handleFishCast(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<FishCastMessage>;
  if (!sim || !player || !isSlotIndex(m.slot) || !Number.isInteger(m.x) || !Number.isInteger(m.y))
    return;
  const rod = itemById(sim.eco.inventory[m.slot]?.itemId);
  if (!rod?.rod) return notice(room, client, '툴바에서 낚싯대를 고르세요.', 'error');
  // 얼음 위에서 미끄러지는 중 (shared ice.ts): 멈춘 뒤에
  if (slidingOnIce(room.grid, room.ice(), player, player))
    return notice(
      room,
      client,
      '미끄러지는 중에는 낚싯대를 던질 수 없어요. 멈춘 뒤에 던지세요.',
      'error',
    );
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const px = Math.floor(player.x / TILE_SIZE);
  const py = Math.floor(player.y / TILE_SIZE);
  if (!inToolRange(px, py, m.x!, m.y!) || groundOf(room.mapData, m.x!, m.y!) !== TILE_GID.WATER)
    return notice(room, client, '물을 바라보고 던지세요.', 'error');
  if (player.energy < CAST_ENERGY)
    return notice(room, client, '기력이 없어요. 음식을 먹거나 내일 아침이면 회복돼요.', 'error');

  room.checkDay();
  const t = room.worldClock.time();
  const spot = fishSpot(room, px, py);
  const fish = rollFish(
    spot,
    {
      weather: room.worldClock.weather(room.state.day),
      season: t.season,
      hour: t.hour,
      unlocks: room.ctx.board.unlocks(),
    },
    sim.eco.skills.fishing,
    room.ctx.rand,
  );
  if (!fish) return notice(room, client, '여기서는 아무것도 물지 않아요.', 'error');
  spend(room, sim, player, 'fishing', CAST_ENERGY);
  room.broadcastAct(client, player, rod.id);
  // 눈 오는 날 얼어붙은 연못·습지: 얼음낚시
  if (isFrozenWater(room.mapId, room.state.weather as Weather))
    notice(room, client, '얼음 구멍을 뚫고 낚싯줄을 내렸어요.', 'info');
  // 미끼가 있으면 하나 써서 잡기 칸 +5%
  let bait = false;
  if (countItem(sim.eco.inventory, 'bait') > 0) {
    // 특기 「알뜰한 낚시꾼」: 절반은 미끼가 그대로
    const spare = sparePerkChance(sim.eco.perks, 'fishing');
    if (!(spare > 0 && room.ctx.rand() < spare)) {
      const r = removeItem(sim.eco.inventory, 'bait', 1);
      sim.eco.inventory = r.inventory;
      sim.ecoDirty = true;
      sendUpdate(room, sim, { slots: r.changed });
    }
    bait = true;
  }
  const params: CatchParams = {
    seed: Math.floor(room.ctx.rand() * 2 ** 31),
    speed: FISH_SPEED[fish.grade],
    bar: barSize(
      skillGauge(sim.eco.skills.fishing) +
        fishGaugePerkBonus(sim.eco.perks) +
        boostFor(room, sim, 'fishing') +
        (rod.gauge ?? 0) +
        (bait ? 0.05 : 0),
    ),
  };
  const water = waterOf(spot);
  const cast: Cast = {
    id: Math.floor(room.ctx.rand() * 2 ** 31).toString(36),
    fish: fish.id,
    params,
    // 한 물가에서 오래 낚았으면 입질이 늦음 (shared fishRest.ts)
    biteMs: Math.round(
      1000 + room.ctx.rand() * 2000 + fishRestDelay(room.ctx.fishRest.of(sim.characterId, water)),
    ),
    startedAt: now,
    water,
  };
  sim.cast = cast;
  client.send(MESSAGE.fishStart, {
    castId: cast.id,
    biteMs: cast.biteMs,
    ...params,
    bait,
  } satisfies FishStartMessage);
  const news = room.ctx.fishRest.news(sim.characterId, water);
  if (news) notice(room, client, FISH_REST_TEXT[news], 'info');
}

/** 미니게임 결과: 클라이언트가 보낸 "누르고 뗀 틱"으로 서버가 다시 돌려서 판정 */
export function handleFishResult(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<FishResultMessage>;
  if (!sim || !sim.cast || m.castId !== sim.cast.id || !validToggles(m.toggles)) return;
  const cast = sim.cast;
  sim.cast = null;
  const elapsed = Date.now() - cast.startedAt;
  const r = simulateCatch(cast.params, m.toggles);
  // 실제로 그만큼 시간이 지났는지 (입질 + 미니게임 틱). 늦게 오는 것(지연)은 괜찮음
  const tooFast = elapsed < cast.biteMs + r.ticks * CATCH_TICK_MS - FISH_CLOCK_SLACK_MS;
  const tooLate = elapsed > cast.biteMs + CATCH_MAX_TICKS * CATCH_TICK_MS + FISH_TIMEOUT_MS;
  const fish = itemById(cast.fish)!;
  if (!r.caught || tooFast || tooLate) {
    client.send(MESSAGE.fishEnd, { caught: false } satisfies FishEndMessage);
    return notice(room, client, `${fish.name}${josa(fish.name, '을')} 놓쳤어요…`, 'info');
  }
  const added = addItem(sim.eco.inventory, fish.id, 1);
  if (!added.ok) {
    client.send(MESSAGE.fishEnd, { caught: false } satisfies FishEndMessage);
    return notice(room, client, '가방이 가득 차서 놓아줬어요.', 'error');
  }
  sim.eco.inventory = added.inventory;
  room.ctx.fishRest.caught(sim.characterId, cast.water);
  const slots = [...added.changed];
  // 특기 「겹입질」: 가끔 두 마리 (가방에 자리가 있을 때. 크기·대회 기록은 한 마리로)
  let caught = 1;
  const pair = pairPerkChance(sim.eco.perks);
  if (pair > 0 && room.ctx.rand() < pair) {
    const more = addItem(sim.eco.inventory, fish.id, 1);
    if (more.ok) {
      sim.eco.inventory = more.inventory;
      slots.push(...more.changed);
      caught = 2;
    }
  }
  noteDid(room, sim, [[fish.id, caught]]);
  gainXp(room, sim, 'fishing', FISH_XP[fish.grade!], false);
  const lucky = grantLuck(room, sim, 'normal', 'fishing');
  // 크기: 기록만 (판매가는 그대로). 그 물고기의 가장 큰 기록을 넘으면 "새 기록!".
  // 저장 큐에 넣기 전에 기록 → 물고기·XP·크기 기록이 같은 저장본에 들어감
  const size = fishSize(fish.id, room.ctx.rand());
  const c = (sim.eco.collection ??= emptyCollection());
  const first = !c.sizes?.[fish.id];
  const record = recordSize(c, fish.id, size) && !first;
  logFish(dayLog(room, sim), fish.id, size);
  // 낚시 대회 중이면 도감 기록에 (그날 가장 좋은 한 마리 — 물고기·XP와 같은 저장본, 실패하면 함께 다시 실림)
  const derby = derbyCatch(room, sim, c, fish.id, size);
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [...slots, ...lucky] });
  client.send(MESSAGE.fishEnd, {
    caught: true,
    itemId: fish.id,
    size,
    ...(record ? { record: true } : {}),
  } satisfies FishEndMessage);
  sendCollection(room, sim);
  const label = fish.grade === 'rare' ? ' (희귀!)' : fish.grade === 'fine' ? ' (고급)' : '';
  notice(
    room,
    client,
    `+${caught} ${fish.name} ${sizeLabel(size)}${label}${caught > 1 ? ' (겹입질!)' : ''}${record ? ' — 새 기록!' : ''}`,
    'harvest',
  );
  if (derby)
    notice(
      room,
      client,
      derbyCatchText(fish.id, size, derby.score, derby.best, derby.rank, derby.n, derby.improved),
      'info',
    );
}

/** 대회 중 낚은 물고기를 도감 기록·화면 순위에 (대회 중이 아니면 null). 상금 자격은 낚은 때 숙련도 합 */
function derbyCatch(room: RoomCore, sim: Sim, c: Collection, fishId: string, size: number) {
  const t = room.ctx.clock.time();
  if (!derbyOn(t.absoluteDay, t.hour) || room.ctx.derby.closed(t.absoluteDay)) return null;
  const xp = Object.values(sim.eco.skills).reduce((a, b) => a + b, 0);
  const { rec, improved } = recordDerby(
    c.derby,
    t.absoluteDay,
    fishId,
    size,
    Date.now(),
    xp >= DERBY_PRIZE_MIN_XP,
  );
  if (improved) c.derby = rec;
  const { rank, n } = room.ctx.derby.record(sim.characterId, sim.name, rec);
  return { score: derbyScore(fishId, size), best: rec.score, rank, n, improved };
}

/** 화덕(농장)·작업대(광장)에서 요리·제작 */
export function handleCraft(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const m = (msg ?? {}) as Partial<CraftMessage>;
  if (!sim || !isReq(m.req) || typeof m.recipeId !== 'string' || !isQty(m.quantity)) return;
  if (room.seen(sim, m.req)) return;
  const recipe = recipeById(m.recipeId);
  if (!recipe) return;
  const station: Station | null = room.near(client, 'stove')
    ? 'stove'
    : room.near(client, 'workbench')
      ? 'workbench'
      : room.near(client, 'campfire')
        ? 'campfire'
        : null;
  if (!station) return notice(room, client, '화덕이나 작업대 가까이에서 할 수 있어요.', 'error');
  if (station === 'campfire') {
    // 바닷가 모닥불: 불이 붙어 있을 때(저녁~새벽, 비 안 옴) 굽는 요리만
    // 시각과 날씨를 같은 날로 (06시 날짜가 바뀐 직후 룸 상태의 날씨는 1초 동안 어제 것일 수 있음)
    const t = room.worldClock.time();
    if (!campfireBurning(t.hour, t.minute, room.worldClock.weather(t.absoluteDay)))
      return notice(room, client, '모닥불이 꺼져 있어요. 저녁이 되면 불이 붙어요.', 'error');
    if (!stationHas(station, recipe))
      return notice(room, client, '모닥불에서는 굽는 요리만 할 수 있어요.', 'error');
  } else if (!stationHas(station, recipe))
    return notice(room, client, '제작은 광장 작업대에서 할 수 있어요.', 'error');

  let inv = sim.eco.inventory;
  const changed = new Set<number>();
  let made = 0;
  let reason = '';
  for (let i = 0; i < m.quantity; i++) {
    const r = craftOnce(recipe, inv, sim.eco.skills);
    if (!r.ok) {
      reason = r.reason;
      break;
    }
    inv = r.inventory;
    for (const c of r.changed) changed.add(c);
    made++;
  }
  if (made === 0) return notice(room, client, reason, 'error');
  // 특기 「넉넉한 솥」: 요리 하나마다 가끔 하나 더 (가방에 자리가 있을 때). 버터 같은 재료에는 없음
  let more = 0;
  const pot =
    recipe.station === 'cook' && isDish(recipe.output.itemId) ? potPerkChance(sim.eco.perks) : 0;
  if (pot > 0)
    for (let i = 0; i < made; i++) {
      if (room.ctx.rand() >= pot) continue;
      const r = addItem(inv, recipe.output.itemId, 1);
      if (!r.ok) break;
      inv = r.inventory;
      for (const c of r.changed) changed.add(c);
      more++;
    }
  sim.eco.inventory = inv;
  gainXp(room, sim, recipe.skill, recipe.xp * made, false);
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [...changed] });
  const out = itemById(recipe.output.itemId)!;
  notice(
    room,
    client,
    `${out.name} ${recipe.output.quantity * made + more}개를 만들었어요.${more ? ` (넉넉한 솥 +${more})` : ''}`,
    'harvest',
  );
}
