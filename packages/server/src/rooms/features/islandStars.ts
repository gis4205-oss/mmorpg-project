// MapRoom 기능: 섬 별점 (islandRating.ts, docs/GAME_DATA.md 27장) — 내 농장 룸에서 1초마다 점수를 매겨 상태에 싣고,
// 주인이 처음으로 별이 오르면 골드 보상 (최고 별 eco.islandStars는 내려가지 않음)
import { STAR_REWARD_MIN_XP, decorMapOf, islandRating, starRewards, starText } from '@mmo/shared';
import type { GoldLogEntry } from '../../store.ts';
import type { RoomCore } from '../MapRoom.ts';
import { isLive, type Sim } from '../roomTypes.ts';
import { queueEconomySave } from './collection.ts';
import { notice } from './guestbook.ts';
import { sendUpdate } from './safety.ts';

/** 보상을 미룬다고 이미 알려 준 접속 */
const told = new WeakSet<Sim>();

export function syncIslandStars(room: RoomCore) {
  if (room.mapId !== 'farm' || !room.owner) return;
  const decor = [...room.decor.values()].filter((d) => decorMapOf(d) === 'farm');
  let crops = 0;
  for (const t of room.farm.values()) if (t.crop && !t.withered) crops++;
  const r = islandRating(decor, crops);
  if (room.state.islandStars !== r.stars) room.state.islandStars = r.stars;
  if (room.state.islandPoints !== r.points) room.state.islandPoints = r.points;
  // 주인이 여기 있으면 별 보상 (처음 오른 별만)
  const owner = [...room.sims.entries()].find(
    ([id, s]) => s.accountId === room.owner && isLive(room.ctx, s, id),
  )?.[1];
  if (!owner) return;
  const best = owner.eco.islandStars ?? 0;
  if (r.stars <= best) return;
  // 갓 만든 캐릭터는 보상을 미룸 (숙련도를 쌓으면 그때 받음)
  const xp = Object.values(owner.eco.skills).reduce((a, b) => a + b, 0);
  if (xp < STAR_REWARD_MIN_XP) {
    if (r.stars >= 2 && !told.has(owner)) {
      told.add(owner);
      notice(
        room,
        owner.client,
        `섬 별점이 ${starText(r.stars)}! 별 보상은 숙련도를 조금 더 쌓으면 받아요 (숙련도 합 ${xp}/${STAR_REWARD_MIN_XP}).`,
        'town',
      );
    }
    return;
  }
  const rewards = starRewards(best, r.stars);
  owner.eco.islandStars = r.stars;
  const logs: GoldLogEntry[] = [];
  for (const w of rewards) {
    owner.eco.gold += w.gold;
    logs.push({
      reason: 'island',
      delta: w.gold,
      balance: owner.eco.gold,
      detail: `stars:${w.stars}`,
    });
  }
  void queueEconomySave(room, owner, logs);
  if (logs.length) sendUpdate(room, owner, { gold: true });
  room.ctx.openIslands.update(owner.accountId, { stars: r.stars });
  // 별 1개(처음)는 조용히 기록만
  const gold = rewards.reduce((a, w) => a + w.gold, 0);
  if (gold > 0)
    notice(
      room,
      owner.client,
      `✦ 섬 별점이 ${starText(r.stars)} (별 ${r.stars}개)로 올랐어요! 보상 ${gold.toLocaleString('ko-KR')}G`,
      'town',
    );
}
