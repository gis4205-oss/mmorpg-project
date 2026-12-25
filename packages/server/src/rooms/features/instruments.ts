// 악기 연주 (shared instruments.ts): 친 음을 근처 사람에게 알리고, 가까이에서 함께 치면(합주) 하루 한 번 기력을 조금.
import { type Client } from 'colyseus';
import {
  ENSEMBLE_ENERGY,
  ENSEMBLE_NEED_MS,
  ENSEMBLE_WINDOW_MS,
  MESSAGE,
  NOTE_BURST,
  inEnsemble,
  isNear,
  isNote,
  isSlotIndex,
  itemById,
  noteBudget,
  type NoteMessage,
  type NoteSendMessage,
} from '@mmo/shared';
import type { Sim } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { vitalsOf } from './smelting.ts';
import type { RoomCore } from '../MapRoom.ts';

interface Playing {
  /** 남은 몫 (noteBudget)과 마지막으로 친 때 */
  left: number;
  at: number;
  /** 함께 친 시간 (ms) */
  together: number;
}
/** 사람마다 연주 상태 (맵을 옮기면 새로) */
const playing = new WeakMap<Sim, Playing>();

/** 오늘 합주 기력을 받은 사람. 저장하지 않음 — 서버를 다시 켜면 그날 한 번 더 받을 수 있음 (작은 덤이라 괜찮음) */
export class EnsembleDay {
  private day = -1;
  private readonly got = new Set<string>();

  has(day: number, characterId: string): boolean {
    return this.day === day && this.got.has(characterId);
  }

  add(day: number, characterId: string) {
    if (this.day !== day) {
      this.day = day;
      this.got.clear();
    }
    this.got.add(characterId);
  }
}

/** C→S 악기 한 음 */
export function handleNote(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const me = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<NoteSendMessage>;
  if (!sim || !me || !isSlotIndex(m.slot) || !isNote(m.n)) return;
  const inst = itemById(sim.eco.inventory[m.slot]?.itemId)?.instrument;
  if (!inst) return;
  const now = Date.now();
  const p = playing.get(sim) ?? { left: NOTE_BURST, at: now, together: 0 };
  const left = noteBudget(p.left, p.at, now);
  if (left === null) return;
  const since = now - p.at;
  playing.set(sim, p);
  p.left = left;
  p.at = now;
  const out = { session: client.sessionId, inst, n: m.n } satisfies NoteMessage;
  let mates = 0;
  for (const [sid, other] of room.sims) {
    if (sid === client.sessionId) continue;
    const q = room.state.players.get(sid);
    // 나를 차단한 사람에게는 보내지 않음 (이모트와 같음)
    if (!q || !isNear(me, q) || room.ctx.social.blocks(other.characterId, sim.characterId))
      continue;
    other.client.send(MESSAGE.note, out);
    const op = playing.get(other);
    if (
      op &&
      now - op.at <= ENSEMBLE_WINDOW_MS &&
      inEnsemble(me, q) &&
      !room.ctx.social.blocks(sim.characterId, other.characterId)
    )
      mates++;
  }
  if (!mates || since > ENSEMBLE_WINDOW_MS) return;
  p.together += since;
  if (p.together >= ENSEMBLE_NEED_MS) reward(room, sim, me, p);
}

function reward(room: RoomCore, sim: Sim, me: { energy: number; energyMax: number }, p: Playing) {
  // 06:00 날짜 전환·아침 기력 회복을 먼저 (모닥불과 같음)
  room.checkDay();
  const day = room.worldClock.time().absoluteDay;
  const gain = Math.min(ENSEMBLE_ENERGY, me.energyMax - me.energy);
  // 기력이 가득이면 쓰고 난 뒤에 받게 남겨 둠
  if (gain <= 0 || room.ctx.ensemble.has(day, sim.characterId)) return;
  room.ctx.ensemble.add(day, sim.characterId);
  p.together = 0;
  me.energy += gain;
  const player = room.state.players.get(sim.client.sessionId)!;
  void queueEconomySave(room, sim, [], { vitals: vitalsOf(sim, player) });
  notice(room, sim.client, `함께 연주하니 마음이 넉넉해졌어요. 기력 +${gain}`, 'harvest');
}
