// MapRoom 기능: 요리 대회에 접시 내기 (shared cookoff.ts, 순위·정산은 src/cookoff.ts) — 마을 룸만.
// 대회 시각·심사 상 2칸 안(서버가 아는 내 칸)·든 칸이 요리·오늘 낸 접시가 셋보다 적음 → 요리 하나를 빼고 점수를 매겨 도감 기록과 한 저장으로
import { type Client } from 'colyseus';
import {
  COOKOFF_PRIZE_MIN_XP,
  COOKOFF_TO,
  COOKOFF_TRIES,
  MESSAGE,
  TILE_SIZE,
  TOOL_COOLDOWN_MS,
  cookScore,
  cookoffOn,
  cookoffPlateText,
  emptyCollection,
  isDish,
  isSlotIndex,
  nearCookoff,
  recordCookoff,
  removeAt,
  residentById,
  type CookoffEnterMessage,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import { queueEconomySave, sendCollection } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';

/** 알림에는 이름만 ("빵집 보리" → "보리") */
const shortName = (id: string) => residentById(id)?.name.split(' ').at(-1) ?? id;

export function handleCookoffEnter(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const m = (msg ?? {}) as Partial<CookoffEnterMessage>;
  if (!sim || !player || room.mapId !== 'town' || !isSlotIndex(m.slot)) return;
  const now = Date.now();
  if (now - sim.lastToolAt < TOOL_COOLDOWN_MS) return;
  sim.lastToolAt = now;
  const no = (text: string) => notice(room, client, text, 'error');
  const tile = { x: Math.floor(player.x / TILE_SIZE), y: Math.floor(player.y / TILE_SIZE) };
  if (!nearCookoff(tile)) return no('요리는 광장 심사 상 가까이에서 내요.');
  // 게임 시각은 한 번만 읽음 (판정과 기록이 같은 날)
  const t = room.worldClock.time();
  const day = t.absoluteDay;
  const board = room.ctx.cookoff;
  if (!cookoffOn(day, t.hour) || board.closed(day))
    return no('지금은 요리 대회가 열려 있지 않아요.');
  const dish = sim.eco.inventory[m.slot]?.itemId;
  if (!dish || !isDish(dish)) return no('직접 만든 요리를 들고 내 주세요.');
  const c = (sim.eco.collection ??= emptyCollection());
  if (c.cookoff?.day === day && c.cookoff.tries >= COOKOFF_TRIES)
    return no(`오늘은 세 접시를 다 냈어요. 결과는 ${COOKOFF_TO}시가 지나면 편지로 와요.`);
  const r = removeAt(sim.eco.inventory, m.slot, 1);
  if (!r.ok) return;
  sim.eco.inventory = r.inventory;
  const s = cookScore(dish, day, board.sameDish(day, dish, sim.characterId));
  board.served(day, dish, sim.characterId);
  const xp = Object.values(sim.eco.skills).reduce((a, b) => a + b, 0);
  const { rec, improved } = recordCookoff(
    c.cookoff,
    day,
    dish,
    s.score,
    now,
    xp >= COOKOFF_PRIZE_MIN_XP,
  );
  c.cookoff = rec;
  sim.ecoDirty = true;
  void queueEconomySave(room, sim, []);
  sendUpdate(room, sim, { slots: [m.slot] });
  sendCollection(room, sim);
  const { rank, n } = board.record(sim.characterId, sim.name, rec);
  notice(
    room,
    client,
    cookoffPlateText(dish, s, rec.score, rank, n, improved, COOKOFF_TRIES - rec.tries, shortName),
    'town',
  );
  client.send(MESSAGE.cookoff, board.message());
}
