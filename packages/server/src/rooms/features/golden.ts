// MapRoom 기능: 황금섬 (shared/golden.ts, server/golden.ts) — 내 섬의 황금 워프, 황금섬 룸의 시간 제한
import { type Client } from 'colyseus';
import {
  GOLDEN_WARP_REACH,
  MESSAGE,
  TILE,
  TILE_SIZE,
  mmss,
  reachableFrom,
  type AdminMoveMessage,
  type GoldenMessage,
} from '@mmo/shared';
import type { RoomCore } from '../MapRoom.ts';
import { notice } from './guestbook.ts';

const OPEN_GROUND: ReadonlySet<number> = new Set([TILE.GRASS, TILE.GRASS_FLOWERS, TILE.GRASS_TUFT]);

/** 워프를 놓을 칸: 풀밭, 꾸미기·밭·물건이 없고, 처음 서는 자리에서 걸어서 닿는 곳 (집 앞·마을 문 근처는 피함) */
export function pickWarpSpot(room: RoomCore, rand: () => number): { x: number; y: number } | null {
  const map = room.mapData;
  const ground = map.layers.find((l) => l.name === 'ground')?.data ?? [];
  const decor = map.layers.find((l) => l.name === 'decor')?.data ?? [];
  const { tileX: sx, tileY: sy } = room.info.spawn;
  const reach = reachableFrom(map, sx, sy);
  const spots: { x: number; y: number }[] = [];
  for (let y = 2; y < map.height - 2; y++)
    for (let x = 2; x < map.width - 2; x++) {
      const i = y * map.width + x;
      if (!reach.has(i) || !OPEN_GROUND.has(ground[i]!) || decor[i]) continue;
      if (Math.abs(x - sx) + Math.abs(y - sy) < 5 || x >= map.width - 4) continue;
      if (room.farm.has(`${x},${y}`) || room.decor.has(`${x},${y}`)) continue;
      spots.push({ x, y });
    }
  return spots.length ? spots[Math.floor(rand() * spots.length)]! : null;
}

/** 내 섬 룸의 황금 워프 표시를 맞춤 (자리가 아직 없으면 정함). 주기적으로 */
export function syncGoldenWarp(room: RoomCore) {
  if (room.mapId !== 'farm' || !room.owner) return;
  const w = room.ctx.golden.warp(room.owner, Date.now());
  if (w && w.x < 0) {
    const spot = pickWarpSpot(room, room.ctx.rand);
    if (spot) room.ctx.golden.placeWarp(room.owner, spot.x, spot.y);
  }
  const value = w && w.x >= 0 ? `${w.x},${w.y},${w.until}` : '';
  if (room.state.goldenWarp !== value) room.state.goldenWarp = value;
}

/** 주인이 내 섬에 들어옴: 오늘 처음이면 굴림 */
export function goldenOnOwnerJoin(room: RoomCore, client: Client) {
  if (room.mapId !== 'farm' || !room.owner) return;
  if (room.ctx.golden.roll(room.owner, Date.now(), room.ctx.rand))
    notice(
      room,
      client,
      '✦ 섬 어딘가에 반짝이는 황금 워프가 생겼어요! 1시간 동안 열려 있어요.',
      'town',
    );
  syncGoldenWarp(room);
}

/** 황금섬 룸: 시간이 끝났으면 모두 내 섬으로 */
export function tickGoldenIsland(room: RoomCore) {
  if (room.mapId !== 'golden' || !room.goldenOwner) return;
  const until = room.ctx.golden.visitUntil(room.goldenOwner, Date.now());
  if (until !== null) {
    if (room.state.goldenUntil !== until) room.state.goldenUntil = until;
    return;
  }
  if (room.goldenEnded) return;
  room.goldenEnded = true;
  for (const sim of room.sims.values())
    sendHome(room, sim.client, '황금섬의 시간이 끝났어요. 내 섬으로 돌아가요.');
}

function sendHome(room: RoomCore, client: Client, text: string) {
  notice(room, client, text, 'info');
  client.send(MESSAGE.adminMove, { map: 'farm' } satisfies AdminMoveMessage);
}

export function handleGolden(room: RoomCore, client: Client, msg: unknown) {
  const sim = room.sims.get(client.sessionId);
  const player = room.state.players.get(client.sessionId);
  const action = (msg as Partial<GoldenMessage> | null)?.action;
  if (!sim || !player) return;
  const golden = room.ctx.golden;
  if (action === 'leave') {
    if (room.mapId !== 'golden' || sim.accountId !== room.goldenOwner) return;
    golden.end(sim.accountId);
    return sendHome(room, client, '내 섬으로 돌아가요.');
  }
  if (action !== 'enter') return;
  if (room.mapId !== 'farm' || sim.accountId !== room.owner)
    return notice(room, client, '황금 워프는 섬 주인만 쓸 수 있어요.', 'error');
  const now = Date.now();
  const w = golden.warp(sim.accountId, now);
  if (!w || w.x < 0) return notice(room, client, '황금 워프가 닫혔어요.', 'error');
  const tx = Math.floor(player.x / TILE_SIZE);
  const ty = Math.floor(player.y / TILE_SIZE);
  if (Math.max(Math.abs(tx - w.x), Math.abs(ty - w.y)) > GOLDEN_WARP_REACH)
    return notice(room, client, '황금 워프 위에 서 주세요.', 'error');
  const until = golden.enter(sim.accountId, now);
  if (until === null) return;
  syncGoldenWarp(room);
  notice(room, client, `✦ 황금섬으로! ${mmss(until - now)} 동안 반짝이를 주워요.`, 'town');
  client.send(MESSAGE.adminMove, { map: 'golden' } satisfies AdminMoveMessage);
}
