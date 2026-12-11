// MapRoom 기능: 겨울 밤 별자리 보기 (shared/src/stars.ts) — 등대언덕 등대 옆, 겨울 맑은 밤
import { type Client } from 'colyseus';
import {
  CONSTELLATIONS,
  MESSAGE,
  STARGAZE_MAP,
  STAR_REWARD,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  addItem,
  emptyCollection,
  itemById,
  josa,
  mapInfo,
  nearStargazeSpot,
  recordStar,
  stargazeProblem,
  starCount,
  starRewardDue,
  tonightConstellation,
  type StargazeMessage,
  type Weather,
  RESIDENT_CONSTELLATIONS,
  RESIDENT_STAR_REWARD,
  pendingResidentStar,
  residentById,
  residentStarCount,
  residentStarRewardDue,
  residentStarStep,
} from '@mmo/shared';
import type { Sim } from '../roomTypes.ts';
import { sendResidents } from './residents.ts';
import { queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';

/** 별 보기 (MESSAGE.stargaze, 내용 없음): 오늘 밤의 별자리를 보여 주고, 처음 보면 도감에. 다 보면 망원경 */
export function handleStargaze(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player) return;
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const tile = { x: Math.floor(player.x / TILE_SIZE), y: Math.floor(player.y / TILE_SIZE) };
  if (
    room.mapId !== STARGAZE_MAP ||
    !nearStargazeSpot(tile, mapInfo(STARGAZE_MAP).points.lighthouse)
  )
    return notice(room, client, '별은 등대언덕 등대 옆에서 잘 보여요.', 'error');
  const t = room.ctx.clock.time();
  const c = (sim.eco.collection ??= emptyCollection());
  // 주민이 알려 준 못 본 별자리가 있으면 그것 먼저 (계절과 상관없이)
  const told = pendingResidentStar(sim.eco.residents, c.stars);
  const why = stargazeProblem(t, room.state.weather as Weather, !!told);
  if (why) return notice(room, client, why, 'error');

  if (told) return seeResidentStar(room, sim, told.id, now);
  const con = tonightConstellation(t.absoluteDay, room.ctx.clock.weather);
  const isNew = recordStar(c, con.id, now);
  const changed: number[] = [];
  let rewarded = false;
  if (starRewardDue(c)) {
    const r = addItem(sim.eco.inventory, STAR_REWARD, 1);
    if (r.ok) {
      // 가방과 "받았음"을 같은 경제 저장에 (한 번만)
      sim.eco.inventory = r.inventory;
      c.starsRewarded = true;
      changed.push(...r.changed);
      rewarded = true;
    } else {
      notice(
        room,
        client,
        '별자리를 다 봤어요! 가방에 한 칸을 비우고 다시 별을 보면 선물을 받아요.',
        'error',
      );
    }
  }
  if (isNew || rewarded) {
    sim.ecoDirty = true;
    void queueEconomySave(room, sim, []);
    sendCollection(room, sim);
  }
  if (rewarded) sendUpdate(room, sim, { slots: changed });
  const count = starCount(c);
  client.send(MESSAGE.stargaze, { id: con.id, isNew, count } satisfies StargazeMessage);
  notice(
    room,
    client,
    isNew
      ? `별자리를 찾았어요: ${con.name} (${count}/${CONSTELLATIONS.length})`
      : `오늘 밤은 ${con.name}${josa(con.name, '이')} 떠 있어요. (${count}/${CONSTELLATIONS.length})`,
    'info',
  );
  if (rewarded) {
    const name = itemById(STAR_REWARD)?.name ?? STAR_REWARD;
    notice(
      room,
      client,
      `별자리를 모두 봤어요! 선물로 ${name}${josa(name, '을')} 받았어요.`,
      'info',
    );
  }
}

/** 주민 별자리를 봄: 도감에 기록, 다섯을 다 보면 이웃별 병 (가방이 차면 다음에 주민에게 말을 걸 때) */
function seeResidentStar(room: RoomCore, sim: Sim, id: string, now: number) {
  const c = (sim.eco.collection ??= emptyCollection());
  const con = RESIDENT_CONSTELLATIONS.find((r) => r.id === id);
  if (!con) return;
  const isNew = recordStar(c, id, now);
  if (isNew) {
    sim.ecoDirty = true;
    sendCollection(room, sim);
    refreshTitle(room, sim);
  }
  const count = residentStarCount(c.stars);
  const who = residentById(con.resident)?.name ?? '주민';
  sim.client.send(MESSAGE.stargaze, {
    id,
    isNew,
    count,
    resident: con.resident,
  } satisfies StargazeMessage);
  notice(
    room,
    sim.client,
    `${who}${josa(who, '이')} 알려 준 별자리를 찾았어요: ${con.name} (이웃 별자리 ${count}/${RESIDENT_CONSTELLATIONS.length})`,
    'info',
  );
  giveResidentStarReward(room, sim);
  if (isNew) void queueEconomySave(room, sim, []);
}

/** 주민 별자리를 다 봤고 아직 이웃별 병을 안 받았으면 줌 (가방이 차면 알림만) */
export function giveResidentStarReward(room: RoomCore, sim: Sim): boolean {
  const c = sim.eco.collection;
  if (!c || !residentStarRewardDue(c)) return false;
  const name = itemById(RESIDENT_STAR_REWARD)?.name ?? RESIDENT_STAR_REWARD;
  const r = addItem(sim.eco.inventory, RESIDENT_STAR_REWARD, 1);
  if (!r.ok) {
    notice(
      room,
      sim.client,
      `이웃 별자리를 다 찾았어요! 가방에 한 칸을 비우고 주민에게 말을 걸면 ${name}${josa(name, '을')} 받아요.`,
      'error',
    );
    return false;
  }
  // 가방과 "받았음"을 같은 경제 저장에 (한 번만)
  sim.eco.inventory = r.inventory;
  c.residentStarsRewarded = true;
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendCollection(room, sim);
  sendUpdate(room, sim, { slots: r.changed });
  notice(
    room,
    sim.client,
    `이웃 별자리 다섯을 모두 찾았어요! 선물로 ${name}${josa(name, '을')} 받았어요.`,
    'harvest',
  );
  return true;
}

/**
 * 말을 걸 때 별 이야기 (residents.ts talkResident가 다른 이야기 뒤에 부름): 하트 4면 자기 별자리를 알려 주고,
 * 본 뒤엔 반가운 말 한 번. 말할 것이 있으면 그 말(주민 이름 뺀), 없으면 null
 */
export function tellResidentStar(
  room: RoomCore,
  sim: Sim,
  residentId: string,
  day: number,
): string | null {
  // 가방이 차서 못 받은 이웃별 병은 주민에게 말을 걸 때 다시
  giveResidentStarReward(room, sim);
  const bonds = (sim.eco.residents ??= {});
  const bond = bonds[residentId];
  const step = residentStarStep(residentId, bond, sim.eco.collection?.stars);
  if (!step || !bond) return null;
  bonds[residentId] =
    step.kind === 'told' ? { ...bond, starTold: day } : { ...bond, starSaid: true };
  if (step.kind === 'told') {
    const con = RESIDENT_CONSTELLATIONS.find((r) => r.resident === residentId);
    if (con)
      notice(
        room,
        sim.client,
        `${con.name}${josa(con.name, '을')} 알게 됐어요. 맑은 밤(20~06시) 등대언덕 등대 옆에서 봐요.`,
        'town',
      );
  }
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendResidents(room, sim);
  return step.line;
}
