// MapRoom 기능: 연날리기 (shared kite.ts). 서버가 바람 신호를 보내고(kiteGust), 당긴 때를 보고 높이를 정함.
// 남에게는 Player.act('kite:연:높이')로 보임. 움직이거나, 연을 내려놓거나, 날씨가 바뀌면 줄을 감음
import { type Client } from 'colyseus';
import {
  KITE_ENERGY,
  KITE_ENERGY_AT,
  KITE_GIFT,
  KITE_GIFT_AT,
  KITE_GOOD_MS,
  KITE_LATE_MS,
  KITE_LEAD_MS,
  KITE_MISS,
  KITE_REST_MS,
  KITE_START,
  KITE_STEP,
  MESSAGE,
  addItem,
  emptyCollection,
  isKite,
  isSlotIndex,
  itemById,
  josa,
  kiteAct,
  kiteCap,
  kiteGrade,
  kiteMove,
  kiteProblem,
  type KiteGrade,
  type KiteGustMessage,
  type KiteId,
  type KiteMessage,
  type KitePullMessage,
  type KiteResultMessage,
  type Weather,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import { isLive, type Sim } from '../roomTypes.ts';
import { queueEconomySave, refreshTitle, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import { vitalsOf } from './smelting.ts';

interface Fly {
  id: KiteId;
  slot: number;
  /** 서 있던 자리 (움직이면 끝) */
  x: number;
  y: number;
  h: number;
  /** 이번 신호 번호와 바람이 닿는 때 (0 = 신호 사이 쉬는 중) */
  n: number;
  at: number;
  /** 다음 신호를 보낼 때 */
  next: number;
}
const flying = new WeakMap<Sim, Fly>();

const rest = (room: RoomCore) =>
  KITE_REST_MS[0] + room.ctx.rand() * (KITE_REST_MS[1] - KITE_REST_MS[0]);

/** 띄운 연 (없으면 undefined) */
export const flightOf = (sim: Sim) => flying.get(sim);

/** 줄을 감음 */
export function stopKite(room: RoomCore, sim: Sim, text?: string) {
  if (!flying.delete(sim)) return;
  const p = room.state.players.get(sim.client.sessionId);
  if (p?.act.startsWith('kite:')) p.act = '';
  if (text) notice(room, sim.client, text, 'info');
}

/** C→S 띄우기({slot})·감기({stop}) */
export function handleKite(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const p = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<KiteMessage>;
  if (!sim || !p) return;
  if (m.stop || flying.has(sim)) return stopKite(room, sim, '줄을 감아 연을 내렸어요.');
  if (!isSlotIndex(m.slot)) return;
  const id = itemById(sim.eco.inventory[m.slot]?.itemId)?.kite;
  if (!isKite(id)) return notice(room, client, '툴바에서 연을 고르세요.', 'error');
  const why = kiteProblem(room.mapId, room.state.weather as Weather);
  if (why) return notice(room, client, why, 'error');
  if (p.moving || p.act) return;
  p.seated = false;
  flying.set(sim, {
    id,
    slot: m.slot,
    x: p.x,
    y: p.y,
    h: KITE_START,
    n: 0,
    at: 0,
    next: Date.now() + 1000,
  });
  p.act = kiteAct(id, KITE_START);
}

/** 0.2초마다: 신호 보내기·놓친 신호·끝내기 */
export function tickKites(room: RoomCore, now = Date.now()) {
  for (const [sid, sim] of room.sims) {
    const f = flying.get(sim);
    if (!f) continue;
    const p = room.state.players.get(sid);
    if (!p || !isLive(room.ctx, sim, sid)) {
      stopKite(room, sim);
      continue;
    }
    if (p.x !== f.x || p.y !== f.y) {
      stopKite(room, sim, '걸음을 옮기며 연을 내렸어요.');
      continue;
    }
    if (sim.eco.inventory[f.slot]?.itemId !== f.id) {
      stopKite(room, sim, '연을 내렸어요.');
      continue;
    }
    const why = kiteProblem(room.mapId, room.state.weather as Weather);
    if (why) {
      stopKite(room, sim, why);
      continue;
    }
    if (!f.at) {
      if (now < f.next) continue;
      f.n++;
      f.at = now + KITE_LEAD_MS;
      sim.client.send(MESSAGE.kiteGust, { n: f.n, in: KITE_LEAD_MS } satisfies KiteGustMessage);
    } else if (now > f.at + KITE_GOOD_MS + KITE_LATE_MS) move(room, sim, p, f, KITE_MISS, null);
  }
}

/** C→S 줄 당기기. off = 화면에서 잰, 바람이 닿은 때와의 차이 */
export function handleKitePull(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const p = room.state.players.get(client.sessionId);
  const f = sim && flying.get(sim);
  const m = (msg ?? {}) as Partial<KitePullMessage>;
  if (!sim || !p || !f || !f.at || m.n !== f.n) return;
  if (typeof m.off !== 'number' || !Number.isFinite(m.off)) return;
  // 소식이 오가는 시간만큼은 봐주지만, 서버가 잰 때와 너무 다르면 빗나간 것
  const seen = Date.now() - f.at;
  const honest = seen >= m.off - 250 && seen <= m.off + KITE_LATE_MS;
  const grade = honest ? kiteGrade(m.off) : 0;
  move(room, sim, p, f, KITE_STEP[grade], grade);
}

type Body = { act: string; energy: number; energyMax: number };

function move(room: RoomCore, sim: Sim, p: Body, f: Fly, step: number, grade: KiteGrade | null) {
  const now = Date.now();
  const n = f.n;
  f.at = 0;
  f.next = now + rest(room);
  f.h = kiteMove(f.h, step, kiteCap(room.mapId, room.state.weather as Weather));
  p.act = kiteAct(f.id, f.h);
  // 그냥 보낸 신호는 내려오기만 하므로 기록할 것이 없음
  if (grade === null)
    return sim.client.send(MESSAGE.kiteResult, { n, grade, h: f.h } satisfies KiteResultMessage);
  const k = sim.eco.collection?.kite;
  const best = f.h > (k?.best ?? KITE_START);
  // 별연이 든 가방 갱신이 바로 뒤따름을 먼저 알림
  const gift = f.h >= KITE_GIFT_AT && !k?.gift && addItem(sim.eco.inventory, KITE_GIFT, 1).ok;
  sim.client.send(MESSAGE.kiteResult, {
    n,
    grade,
    h: f.h,
    ...(best ? { best } : {}),
    ...(gift ? { gift } : {}),
  } satisfies KiteResultMessage);
  record(room, sim, p, f.h);
}

/** 기록·하루 기력·별연·칭호 */
function record(room: RoomCore, sim: Sim, p: Body, h: number) {
  const c = (sim.eco.collection ??= emptyCollection());
  const k = (c.kite ??= { best: KITE_START });
  const best = h > k.best;
  if (best) k.best = h;
  let save = best;
  let gift = false;
  // 06:00 날짜 전환·아침 기력 회복을 먼저 (모닥불과 같음)
  if (h >= KITE_ENERGY_AT) {
    room.checkDay();
    const day = room.worldClock.time().absoluteDay;
    const gain = Math.min(KITE_ENERGY, p.energyMax - p.energy);
    // 기력이 가득이면 쓰고 난 뒤에 받게 남겨 둠
    if (k.day !== day && gain > 0) {
      k.day = day;
      p.energy += gain;
      save = true;
      notice(room, sim.client, `연이 높이 떠서 마음까지 시원해졌어요. 기력 +${gain}`, 'harvest');
    }
  }
  if (h >= KITE_GIFT_AT && !k.gift) {
    const r = addItem(sim.eco.inventory, KITE_GIFT, 1);
    if (r.ok) {
      k.gift = gift = true;
      sim.eco.inventory = r.inventory;
      sendUpdate(room, sim, { slots: r.changed });
      const name = itemById(KITE_GIFT)?.name ?? '별연';
      notice(
        room,
        sim.client,
        `${KITE_GIFT_AT}m를 넘었어요! 바람이 ${name}${josa(name, '을')} 데려다줬어요.`,
        'town',
      );
      save = true;
    } else if (best)
      notice(room, sim.client, '가방에 한 칸을 비우고 다시 높이 띄우면 선물을 받아요.', 'error');
  }
  if (save) {
    sim.ecoDirty = true;
    const player = room.state.players.get(sim.client.sessionId);
    void queueEconomySave(room, sim, [], player ? { vitals: vitalsOf(sim, player) } : {});
  }
  if (best || gift) {
    sendCollection(room, sim);
    refreshTitle(room, sim);
  }
}
