// 이동·충돌 계산. 클라이언트(예측)와 서버(판정)가 같은 함수를 써서 결과가 똑같이 나옴
import { TILE_SIZE, WALK_SPEED, type MapId } from '../constants.ts';
import { velocityFromInput, type Facing, type MoveInput } from '../movement.ts';
import { MAP_DATA, mapLayer, mapObjects, type TiledMap } from './maps.ts';
import {
  readGatherPoints,
  readPoints,
  readPortals,
  readSpawn,
  type Portal,
  type TilePoint,
} from './tiled.ts';
import type { GatherPoint } from '../gathering.ts';

export interface Vec {
  x: number;
  y: number;
}

/** 플레이어 위치 = 발밑 충돌 상자의 중심. 상자 크기 10 × 5px */
export const PLAYER_BOX = { halfW: 5, halfH: 2.5 } as const;

export interface CollisionGrid {
  width: number;
  height: number;
  blocked: Uint8Array;
}

export function collisionGrid(map: TiledMap): CollisionGrid {
  const data = mapLayer(map, 'collision').data ?? [];
  return {
    width: map.width,
    height: map.height,
    blocked: Uint8Array.from(data, (g) => (g ? 1 : 0)),
  };
}

/** 타일이 막혔는지. 맵 밖은 막힘 */
export function tileBlocked(grid: CollisionGrid, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) return true;
  return grid.blocked[ty * grid.width + tx] === 1;
}

/** (x, y) 중심 상자가 막힌 타일과 겹치는지. 상자 오른쪽·아래 끝이 타일 경계와 딱 맞으면 겹치지 않은 것으로 봄 */
export function boxBlocked(grid: CollisionGrid, x: number, y: number): boolean {
  const { halfW, halfH } = PLAYER_BOX;
  const x0 = Math.floor((x - halfW) / TILE_SIZE);
  const x1 = Math.ceil((x + halfW) / TILE_SIZE) - 1;
  const y0 = Math.floor((y - halfH) / TILE_SIZE);
  const y1 = Math.ceil((y + halfH) / TILE_SIZE) - 1;
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) if (tileBlocked(grid, tx, ty)) return true;
  return false;
}

export interface StepResult extends Vec {
  facing: Facing | null;
  moving: boolean;
}

/**
 * 한 틱 이동. x축 → y축 순서로 따로 움직여서 벽에 비스듬히 부딪히면 벽을 따라 미끄러짐.
 * 막히면 타일 경계에 딱 붙임. 한 틱 이동 거리는 타일 크기보다 작아야 함 (80px/s × 0.05s = 4px).
 */
export function stepMove(
  grid: CollisionGrid,
  pos: Vec,
  input: MoveInput,
  dtSec: number,
  speed = WALK_SPEED,
): StepResult {
  const { vx, vy, facing } = velocityFromInput(input, speed);
  const { x, y } = moveBox(grid, pos, vx, vy, dtSec);
  return { x, y, facing, moving: facing !== null };
}

/**
 * 속도 (vx, vy)로 한 틱 움직이기 (stepMove·얼음 미끄럼 ice.ts가 같이 씀).
 * hitX·hitY = 그 축으로 가다가 막혔는지 (얼음에서 부딪히면 그 축 속도를 0으로)
 */
export function moveBox(
  grid: CollisionGrid,
  pos: Vec,
  vx: number,
  vy: number,
  dtSec: number,
): Vec & { hitX: boolean; hitY: boolean } {
  const { halfW, halfH } = PLAYER_BOX;
  let { x, y } = pos;
  let hitX = false;
  let hitY = false;

  if (vx !== 0) {
    const nx = x + vx * dtSec;
    if (!boxBlocked(grid, nx, y)) x = nx;
    else {
      hitX = true;
      if (vx > 0) x = Math.ceil((nx + halfW) / TILE_SIZE - 1) * TILE_SIZE - halfW;
      else x = Math.floor((nx - halfW) / TILE_SIZE + 1) * TILE_SIZE + halfW;
    }
  }
  if (vy !== 0) {
    const ny = y + vy * dtSec;
    if (!boxBlocked(grid, x, ny)) y = ny;
    else {
      hitY = true;
      if (vy > 0) y = Math.ceil((ny + halfH) / TILE_SIZE - 1) * TILE_SIZE - halfH;
      else y = Math.floor((ny - halfH) / TILE_SIZE + 1) * TILE_SIZE + halfH;
    }
  }
  // 경계에 붙이는 계산이 원래 위치보다 뒤로 가면 제자리 (이미 붙어 있던 경우)
  if (vx > 0 && x < pos.x) x = pos.x;
  if (vx < 0 && x > pos.x) x = pos.x;
  if (vy > 0 && y < pos.y) y = pos.y;
  if (vy < 0 && y > pos.y) y = pos.y;
  return { x, y, hitX, hitY };
}

/** 타일 중심 = 그 칸에 서 있을 때의 발 위치 */
export const tileCenter = (t: TilePoint): Vec => ({
  x: t.tileX * TILE_SIZE + TILE_SIZE / 2,
  y: t.tileY * TILE_SIZE + TILE_SIZE / 2,
});

/** 발 위치가 들어가 있는 포털 */
export function portalAt(portals: Portal[], pos: Vec): Portal | undefined {
  return portals.find(
    (p) => pos.x >= p.x && pos.x < p.x + p.width && pos.y >= p.y && pos.y < p.y + p.height,
  );
}

/** 맵 하나에 필요한 계산용 데이터를 미리 만들어 둠 */
export interface MapInfo {
  id: MapId;
  grid: CollisionGrid;
  portals: Portal[];
  spawn: TilePoint;
  /** objects 레이어의 이름 붙은 지점 (npc_shop, shipping_bin …) */
  points: Record<string, TilePoint>;
  /** 채집 지점 (gathering.json의 kind) */
  gather: GatherPoint[];
  widthPx: number;
  heightPx: number;
}

const cache = new Map<MapId, MapInfo>();

export function mapInfo(id: MapId): MapInfo {
  let info = cache.get(id);
  if (!info) {
    info = mapInfoOf(id, MAP_DATA[id]);
    cache.set(id, info);
  }
  return info;
}

/** 지도 데이터에서 MapInfo 만들기 (섬처럼 주인마다 다른 지도) */
export function mapInfoOf(id: MapId, map: TiledMap): MapInfo {
  const objects = mapObjects(map);
  return {
    id,
    grid: collisionGrid(map),
    portals: readPortals(objects),
    spawn: readSpawn(objects),
    points: readPoints(objects),
    gather: readGatherPoints(objects),
    widthPx: map.width * TILE_SIZE,
    heightPx: map.height * TILE_SIZE,
  };
}

/**
 * 장터가 열린 마을의 충돌: 노점(props.png 48×32, 아래 끝 = market 칸 아래 끝)의 카운터 줄 3칸을 막음.
 * 지붕 줄은 캐릭터가 뒤로 지나갈 수 있게 둠. 서버(판정)와 클라이언트(예측)가 같이 씀
 */
export function marketGrid(info: MapInfo, open: boolean): CollisionGrid {
  const p = info.points.market;
  if (!open || !p) return info.grid;
  const base = info.grid;
  const blocked = base.blocked.slice();
  for (const dx of [-1, 0, 1]) {
    const x = p.tileX + dx;
    if (x >= 0 && x < base.width) blocked[p.tileY * base.width + x] = 1;
  }
  return { width: base.width, height: base.height, blocked };
}

/** 지도 데이터의 바닥·장식 타일 (맵 밖이면 0) */
export function groundOf(map: TiledMap, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 0;
  return mapLayer(map, 'ground').data?.[ty * map.width + tx] ?? 0;
}
export function decorOf(map: TiledMap, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 0;
  return mapLayer(map, 'decor').data?.[ty * map.width + tx] ?? 0;
}

/**
 * `from` 맵에서 포털을 타고 `to` 맵에 들어왔을 때 서는 칸. 포털이 없으면 `to`의 spawn.
 * 서버가 계산하므로 클라이언트가 도착 좌표를 마음대로 정할 수 없음.
 */
export function arrivalTile(to: MapId, from?: MapId): TilePoint {
  if (from) {
    const portal = mapInfo(from).portals.find((p) => p.targetMap === to);
    if (portal) return { tileX: portal.targetX, tileY: portal.targetY };
  }
  return mapInfo(to).spawn;
}

/** 타일셋 번호 중 게임 규칙에 쓰는 것 (packages/client/scripts/lib/tiles.mjs와 같아야 함) */
export const TILE_GID = { WATER: 6, SOIL: 8, IN_WALL: 34 } as const;

/** 장식(decor) 레이어 타일 번호 (벽·나무 등). 맵 밖이면 0 */
export function decorLayerAt(id: MapId, tx: number, ty: number): number {
  const map = MAP_DATA[id];
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 0;
  return mapLayer(map, 'decor').data?.[ty * map.width + tx] ?? 0;
}

/** 바닥(ground) 레이어 타일 번호. 맵 밖이면 0 */
export function groundAt(id: MapId, tx: number, ty: number): number {
  const map = MAP_DATA[id];
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 0;
  return mapLayer(map, 'ground').data?.[ty * map.width + tx] ?? 0;
}
