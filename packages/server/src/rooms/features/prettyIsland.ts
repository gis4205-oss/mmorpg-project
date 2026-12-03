// MapRoom 기능: 이번 주 예쁜 섬·섬 여행 수첩 도장 (shared/prettyIsland.ts, docs/GAME_DATA.md 28장)
import { type Client } from 'colyseus';
import { MESSAGE, PRETTY_PRIZE, PRETTY_TOP, weekKey, type PrettyIslandsMessage } from '@mmo/shared';
import type { Sim } from '../roomTypes.ts';
import type { RoomCore } from '../MapRoom.ts';

const WEEK_MS = 7 * 24 * 60 * 60_000;
/** 이 서버가 정산을 확인한 마지막 주 (주마다 한 번만 DB를 봄) */
let settledWeek = '';

/** 지난주 1등 정산: 아직이면 기록하고 1등에게 편지로 골드 (기록이 있으면 두 번 주지 않음) */
export async function settlePrettyWeek(room: RoomCore, now = Date.now()) {
  const last = weekKey(now - WEEK_MS);
  if (settledWeek === last) return;
  const { store, social } = room.ctx;
  try {
    if ((await store.findWeeklyIsland(last)) === undefined) {
      const [top] = await store.prettyIslands(last, 1);
      const saved = await store.saveWeeklyIsland(
        last,
        top?.characterId ?? null,
        top?.visitors ?? 0,
      );
      if (saved && top) {
        await store.sendSystemMail({
          toCharacterId: top.characterId,
          fromCharacterId: 'system',
          fromName: '마을 게시판',
          text: `지난주 예쁜 섬 1등이에요! 구경 온 사람 ${top.visitors}명. 축하 선물을 보내요.`,
          quantity: 0,
          gold: PRETTY_PRIZE,
        });
        social.notice(
          top.characterId,
          `✦ 지난주 예쁜 섬 1등! 우편함에 ${PRETTY_PRIZE.toLocaleString('ko-KR')}G 선물이 왔어요.`,
        );
      }
    }
    settledWeek = last;
  } catch (err) {
    console.error('[pretty] 지난주 정산 실패', err);
  }
}

/** 손님이 남의 섬(농장·집)에 들어옴: 이번 주 방문 기록 + 처음이면 여행 수첩 도장 */
export async function recordIslandVisit(room: RoomCore, sim: Sim) {
  if (!room.owner || sim.accountId === room.owner || !room.ownerCharacterId) return;
  try {
    await room.ctx.store.recordIslandVisit(sim.characterId, room.ownerCharacterId, weekKey());
  } catch (err) {
    console.error('[pretty] 방문 기록 실패', err);
  }
}

export async function handlePrettyIslands(room: RoomCore, client: Client) {
  const sim = room.sims.get(client.sessionId);
  if (!sim) return;
  const { store } = room.ctx;
  try {
    await settlePrettyWeek(room);
    const now = Date.now();
    const [top, [last], stamps] = await Promise.all([
      store.prettyIslands(weekKey(now), PRETTY_TOP),
      store.prettyIslands(weekKey(now - WEEK_MS), 1),
      store.countStamps(sim.characterId),
    ]);
    client.send(MESSAGE.prettyIslands, {
      week: weekKey(now),
      top: top.map(({ name, stars, visitors }) => ({ name, stars, visitors })),
      last: last ? { name: last.name, visitors: last.visitors } : null,
      stamps,
    } satisfies PrettyIslandsMessage);
  } catch (err) {
    console.error('[pretty] 목록 실패', err);
  }
}
