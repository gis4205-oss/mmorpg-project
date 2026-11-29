// Tiled JSON의 objects 레이어 해석 (Phaser 없이도 쓰도록 순수 함수로 둠 → 테스트·서버 재사용)
import { isMapId, TILE_SIZE, type MapId } from '../constants.ts';

export interface TiledProperty {
  name: string;
  type?: string;
  value: unknown;
}

export interface TiledObject {
  name: string;
  type?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  properties?: TiledProperty[];
}

export interface Portal {
  name: string;
  /** 영역 (px) */
  x: number;
  y: number;
  width: number;
  height: number;
  targetMap: MapId;
  /** 도착 타일 좌표 */
  targetX: number;
  targetY: number;
}

export interface TilePoint {
  tileX: number;
  tileY: number;
}

const prop = (o: TiledObject, name: string) => o.properties?.find((p) => p.name === name)?.value;

export function readPortals(objects: TiledObject[]): Portal[] {
  return objects.flatMap((o) => {
    const targetMap = prop(o, 'target_map');
    if (targetMap === undefined) return [];
    const targetX = prop(o, 'target_x');
    const targetY = prop(o, 'target_y');
    if (!isMapId(targetMap) || typeof targetX !== 'number' || typeof targetY !== 'number') {
      throw new Error(`포털 "${o.name}" 속성이 잘못됨: ${JSON.stringify(o.properties)}`);
    }
    return [
      {
        name: o.name,
        x: o.x,
        y: o.y,
        width: o.width ?? TILE_SIZE,
        height: o.height ?? TILE_SIZE,
        targetMap,
        targetX,
        targetY,
      },
    ];
  });
}

export function readSpawn(objects: TiledObject[]): TilePoint {
  const s = objects.find((o) => o.name === 'spawn');
  if (!s) throw new Error('spawn 오브젝트가 없음');
  return { tileX: Math.floor(s.x / TILE_SIZE), tileY: Math.floor(s.y / TILE_SIZE) };
}

/** 포털·spawn이 아닌 이름 붙은 오브젝트의 타일 좌표 (예: npc_shop, shipping_bin) */
export function readPoints(objects: TiledObject[]): Record<string, TilePoint> {
  const points: Record<string, TilePoint> = {};
  for (const o of objects) {
    if (o.name === 'spawn' || o.type === 'gather' || prop(o, 'target_map') !== undefined) continue;
    points[o.name] = { tileX: Math.floor(o.x / TILE_SIZE), tileY: Math.floor(o.y / TILE_SIZE) };
  }
  return points;
}

/** 채집 지점 (type gather, kind 속성) */
export function readGatherPoints(
  objects: TiledObject[],
): { id: string; kind: string; tileX: number; tileY: number }[] {
  return objects.flatMap((o) => {
    if (o.type !== 'gather') return [];
    const kind = prop(o, 'kind');
    if (typeof kind !== 'string') throw new Error(`채집 지점 "${o.name}"에 kind가 없음`);
    return [
      { id: o.name, kind, tileX: Math.floor(o.x / TILE_SIZE), tileY: Math.floor(o.y / TILE_SIZE) },
    ];
  });
}

/** 창 크기에 맞는 정수 배율 (기준 480 × 270을 최대한 크게, 최소 1) */
export function pixelZoom(width: number, height: number, baseW: number, baseH: number): number {
  return Math.max(1, Math.floor(Math.min(width / baseW, height / baseH)));
}
