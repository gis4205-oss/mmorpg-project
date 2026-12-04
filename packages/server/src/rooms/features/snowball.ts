// MapRoom 기능: 눈싸움 (shared/src/snowball.ts). 들고 있는 눈덩이 하나를 써서 바라보는 쪽으로 던짐.
// 맞히기는 서버 위치로 판정, 차단 사이(어느 쪽이든)는 맞지 않고 그 사람에게는 보이지도 않음. 피해·보상 없음
import { type Client } from 'colyseus';
import {
  MESSAGE,
  SNOWBALL_COOLDOWN_MS,
  SNOWBALL_INDOOR_MAPS,
  isNear,
  isSlotIndex,
  removeAt,
  snowFlight,
  withIce,
  type SnowThrowMessage,
  type SnowThrownMessage,
} from '@mmo/shared';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';
import type { RoomCore } from '../MapRoom.ts';
import type { Sim } from '../roomTypes.ts';

const FACINGS = ['up', 'down', 'left', 'right'] as const;

/** 마지막으로 던진 때 (접속마다) */
const lastThrow = new WeakMap<Sim, number>();

export function handleSnowball(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const me = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<SnowThrowMessage>;
  const slot = m.slot;
  if (!sim || !me || !isSlotIndex(slot)) return;
  if (SNOWBALL_INDOOR_MAPS.includes(room.mapId))
    return notice(room, client, '눈싸움은 밖에서 해요.', 'error');
  const now = Date.now();
  if (now - (lastThrow.get(sim) ?? 0) < SNOWBALL_COOLDOWN_MS) return;
  if (sim.eco.inventory[slot]?.itemId !== 'snowball')
    return notice(room, client, '눈덩이를 들고 던져 주세요.', 'error');
  lastThrow.set(sim, now);

  const { social } = room.ctx;
  const blockedEither = (a: string, b: string) => social.blocks(a, b) || social.blocks(b, a);
  const targets: { id: string; x: number; y: number }[] = [];
  for (const [sid, other] of room.sims) {
    if (sid === client.sessionId || blockedEither(sim.characterId, other.characterId)) continue;
    const p = room.state.players.get(sid);
    if (p) targets.push({ id: sid, x: p.x, y: p.y });
  }
  // 방향은 누른 순간 클라이언트가 본 쪽 (서버는 다음 틱에야 돌아봄 — 보상 없는 놀이라 믿어도 됨), 위치는 서버 것
  const facing = FACINGS.includes(m.facing as never) ? m.facing! : me.facing;
  // 언 연못 위에서도 던지고 맞음 (얼음 칸은 지나감, shared ice.ts)
  const ice = room.ice();
  const flight = snowFlight(ice ? withIce(room.grid, ice) : room.grid, me, facing, targets);

  sim.eco.inventory = removeAt(sim.eco.inventory, slot, 1).inventory;
  sim.ecoDirty = true;
  sendUpdate(room, sim, { slots: [slot] });

  const out: SnowThrownMessage = {
    session: client.sessionId,
    x: Math.round(me.x),
    y: Math.round(me.y),
    ...flight,
  };
  // 던진 사람과 근처 사람에게 (나를 차단한 사람에게는 보내지 않음 — 이모트와 같음)
  for (const [sid, other] of room.sims) {
    const p = room.state.players.get(sid);
    if (!p) continue;
    if (sid !== client.sessionId && !isNear(me, p)) continue;
    if (social.blocks(other.characterId, sim.characterId)) continue;
    other.client.send(MESSAGE.snowball, out);
  }
}
