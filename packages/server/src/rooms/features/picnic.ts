// MapRoom 기능: 계절 소풍 도시락 나누기 (shared/src/picnic.ts) — 마을 룸만.
// 소풍 날 11~15시·돗자리 2칸 안(서버가 아는 내 칸)·든 칸이 요리·오늘 아직 → 그 요리 하나를 빼고, 기력 +10,
// 돗자리 6칸 안 주민 친밀도 +8, 도감 기록을 한 저장(경제 + vitals)으로.
// 서로 다른 계절 넷이면 보리의 편지로 소풍 바구니 (claimServerState 키를 처음 넣은 트랜잭션에서만, 못 보냈으면 다음 접속에)
// 둘레 주민이 좋아하는 도시락이면 그 주민 친밀도 +12 더·한마디 (다섯 다 펼치면 칭호 소풍 단골), 룸 picnicSpread +1
import { type Client } from 'colyseus';
import {
  PICNIC_BASKET,
  PICNIC_BASKET_AT,
  PICNIC_BASKET_FROM,
  PICNIC_BASKET_LETTER,
  PICNIC_ENERGY,
  PICNIC_FAV_LINES,
  PICNIC_FAV_POINTS,
  PICNIC_FROM,
  PICNIC_MAT,
  PICNIC_POINTS,
  PICNIC_RESIDENT_NEAR,
  PICNIC_SEATS,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  emptyCollection,
  isDish,
  isPicnicDay,
  isSlotIndex,
  itemById,
  josa,
  nearPicnic,
  picnicBasketDue,
  picnicFansOf,
  picnicHour,
  picnicNotice,
  picnicProblem,
  picnicTitleDone,
  removeAt,
  residentById,
  sharePicnic,
  type Weather,
} from '@mmo/shared';
import { isLive, type Sim } from '../roomTypes.ts';
import type { RoomCore } from '../MapRoom.ts';
import { notice } from './guestbook.ts';
import { queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { addResidentPoints, sendResidents } from './residents.ts';
import { sendUpdate } from './safety.ts';
import { vitalsOf } from './smelting.ts';

/** 오늘이 소풍 날인지 (마을 룸 상태 picnicDay·주민 일과 TreeNight.picnic) */
export const picnicDayOf = (room: RoomCore) =>
  isPicnicDay(room.worldClock.today(), (d) => room.worldClock.weather(d));

export const PICNIC_BASKET_KEY = (characterId: string) => `picnic-basket:${characterId}`;

/** 돗자리 가운데 (칸) */
const MAT_CX = PICNIC_MAT.x + (PICNIC_MAT.w - 1) / 2;
const MAT_CY = PICNIC_MAT.y + (PICNIC_MAT.h - 1) / 2;

/** 도시락 나누기 (MESSAGE.picnic, { slot } — 든 요리 칸) */
export function handlePicnic(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  if (!sim || !player || room.mapId !== 'town') return;
  const m = (msg ?? {}) as { slot?: unknown };
  if (!isSlotIndex(m.slot)) return;
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const tile = { x: Math.floor(player.x / TILE_SIZE), y: Math.floor(player.y / TILE_SIZE) };
  if (!nearPicnic(tile))
    return notice(room, client, '도시락은 연못 북쪽 소풍 돗자리 가까이에서 나눠요.', 'error');
  // 게임 시각은 한 번만 읽음 (판정과 기록이 같은 날)
  const t = room.worldClock.time();
  const day = t.absoluteDay;
  const c = (sim.eco.collection ??= emptyCollection());
  const slot = sim.eco.inventory[m.slot];
  const why = picnicProblem(
    t.hour,
    room.state.weather as Weather,
    isPicnicDay(day, (d) => room.worldClock.weather(d)),
    !!slot && isDish(slot.itemId),
    c.picnic?.day === day,
  );
  if (why) return notice(room, client, why, 'error');
  const itemId = slot!.itemId;
  const r = removeAt(sim.eco.inventory, m.slot, 1);
  if (!r.ok) return;
  sim.eco.inventory = r.inventory;
  const before = player.energy;
  // 아침·잠 덤으로 최대보다 많은 기력은 그대로 (깎지 않음)
  if (player.energy < player.energyMax)
    player.energy = Math.min(player.energyMax, player.energy + PICNIC_ENERGY);
  const near: string[] = [];
  // 좋아하는 도시락 덤은 돗자리 둘레 제자리(PICNIC_SEATS)에 앉은 주민만 (걸어오는 중이면 기본 친밀도만)
  const seated: string[] = [];
  room.state.spawns.forEach((s) => {
    if (s.kind !== 'resident') return;
    if (Math.max(Math.abs(s.x - MAT_CX), Math.abs(s.y - MAT_CY)) <= PICNIC_RESIDENT_NEAR)
      near.push(s.item);
    const seat = PICNIC_SEATS[s.item];
    if (seat && s.x === seat.x && s.y === seat.y) seated.push(s.item);
  });
  for (const id of near) addResidentPoints(room, sim, id, PICNIC_POINTS);
  // 둘레에 앉은 주민이 좋아하는 도시락이면 그 주민만 더
  const fans = picnicFansOf(itemId, seated);
  for (const id of fans) addResidentPoints(room, sim, id, PICNIC_FAV_POINTS);
  // 기록·가방·기력·친밀도를 한 저장으로
  const titled = picnicTitleDone(c.picnic);
  c.picnic = sharePicnic(c.picnic, day, fans);
  room.state.picnicSpread = Math.min(room.state.picnicSpread + 1, 999);
  sim.ecoDirty = true;
  const saved = queueEconomySave(room, sim, [], { vitals: vitalsOf(sim, player) });
  sendUpdate(room, sim, { slots: [m.slot] });
  const name = itemById(itemId)?.name ?? itemId;
  notice(
    room,
    client,
    `🧺 ${name}${josa(name, '을')} 돗자리에 펼쳤어요. 기력 +${player.energy - before}` +
      (near.length ? ` · 함께 먹은 주민 친밀도 +${PICNIC_POINTS}` : ''),
    'harvest',
  );
  for (const id of fans) {
    const who = residentById(id)?.name ?? id;
    notice(
      room,
      client,
      `💬 ${who}: "${PICNIC_FAV_LINES[id] ?? ''}" (좋아하는 도시락 — 친밀도 +${PICNIC_FAV_POINTS} 더)`,
      'info',
    );
  }
  if (near.length) sendResidents(room, sim);
  sendCollection(room, sim);
  if (!titled && picnicTitleDone(c.picnic)) refreshTitle(room, sim);
  // 바구니 편지는 이 기록이 저장된 뒤에 (저장된 기록으로 다시 확인 — sendPicnicBasket)
  if (picnicBasketDue(c.picnic))
    void saved.then(() => sendPicnicBasket(room, sim, client.sessionId));
}

const basketing = new WeakSet<Sim>();

/** 서로 다른 계절 소풍 넷: 보리의 편지로 소풍 바구니 (키를 처음 넣은 트랜잭션에서만 — 한 번). 못 보냈으면 다음 접속(hello)에 다시 */
export async function sendPicnicBasket(room: RoomCore, sim: Sim, sessionId: string) {
  if (basketing.has(sim) || !picnicBasketDue(sim.eco.collection?.picnic)) return;
  basketing.add(sim);
  try {
    // 저장된 기록으로 다시 확인: 넷째 계절 기록의 저장이 실패했으면 보내지 않음 (다음 접속·다음 소풍에 다시)
    const stored = await room.ctx.store.loadEconomy(sim.characterId);
    if ((stored.collection?.picnic?.seasons.length ?? 0) < PICNIC_BASKET_AT) return;
    if (!isLive(room.ctx, sim, sessionId)) return;
    const from = residentById(PICNIC_BASKET_FROM);
    const fresh = await room.ctx.store.claimServerState(PICNIC_BASKET_KEY(sim.characterId), true, [
      {
        toCharacterId: sim.characterId,
        fromCharacterId: 'system',
        fromName: from?.name ?? '빵집 보리',
        text: PICNIC_BASKET_LETTER,
        itemId: PICNIC_BASKET,
        quantity: 1,
        gold: 0,
      },
    ]);
    if (!isLive(room.ctx, sim, sessionId)) return;
    const p = sim.eco.collection?.picnic;
    if (p) sim.eco.collection!.picnic = { ...p, basket: true };
    sim.ecoDirty = true;
    if (fresh) notice(room, sim.client, '보리에게서 편지가 왔어요. 우편함을 열어 봐요.', 'info');
  } catch (err) {
    console.error('[picnic] 소풍 바구니 편지 실패', err);
  } finally {
    basketing.delete(sim);
  }
}

/** 그 사람에게 지금 알릴 소풍 소식 (shared picnicNotice) */
export function picnicNoticeFor(room: RoomCore, sim: Sim, login: boolean): string | null {
  const t = room.worldClock.time();
  return picnicNotice({
    hour: t.hour,
    picnicDay: isPicnicDay(t.absoluteDay, (d) => room.worldClock.weather(d)),
    doneToday: sim.eco.collection?.picnic?.day === t.absoluteDay,
    login,
  });
}

/** 1초마다 (모든 맵): 게임 시각이 11시를 넘어가는 순간 그 맵 사람들에게 소풍 알림 */
export function checkPicnicNotice(room: RoomCore) {
  const hour = room.worldClock.time().hour;
  const prev = room.picnicHourSeen;
  room.picnicHourSeen = hour;
  if (prev < 0 || picnicHour(prev) || prev >= PICNIC_FROM || !picnicHour(hour)) return;
  for (const [id, sim] of room.sims) {
    if (!isLive(room.ctx, sim, id)) continue;
    const msg = picnicNoticeFor(room, sim, false);
    if (msg) notice(room, sim.client, msg, 'town');
  }
}
