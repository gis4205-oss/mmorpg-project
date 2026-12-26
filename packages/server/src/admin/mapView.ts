// 운영자 페이지의 접속자 지도: 맵을 칸마다 글자 하나로 (색은 화면이 고름 — admin.js MAP_COLORS)
import {
  BLOCKING_DECOR_TILES,
  MAP_DATA,
  MAP_NAMES,
  TILE,
  TILE_SIZE,
  islandCodes,
  islandLayout,
  readPortals,
  mapObjects,
  type MapId,
  type TiledMap,
} from '@mmo/shared';

export interface MapView {
  width: number;
  height: number;
  /** 섬 미리보기 글자(shared islandCodes) + z 광장·마루 · r 벽 · x 그 밖에 막힌 것 */
  codes: string;
  /** 다른 맵으로 가는 문 (칸) */
  exits: { x: number; y: number; w: number; h: number; name: string }[];
}

/** 실내 벽·동굴 벽, 마루·동굴 바닥 (client world/minimapTiles.ts와 같은 번호) */
const INNER_WALL = new Set([34, 35, 36]);
const FLOOR = new Set<number>([33, 37, 49, 50, 51, 52, TILE.PLAZA]);
const FOUNTAIN = new Set([17, 18, 19, 20]);

export function mapCodes(map: TiledMap): string {
  const layer = (n: string) => map.layers.find((l) => l.name === n)?.data ?? [];
  const [ground, decor] = [layer('ground'), layer('decor')];
  return [...islandCodes(map)]
    .map((c, i) => {
      const d = decor[i] ?? 0;
      if (INNER_WALL.has(d)) return 'r';
      // 열린 문은 지나갈 수 있음
      if (d === TILE.DOOR_OPEN) return 'p';
      if (FOUNTAIN.has(d)) return 'w';
      // 섬 글자가 모르는 막힌 물건은 땅 색이 아니라 "막힘"으로
      if ('gwsdpl'.includes(c) && BLOCKING_DECOR_TILES.has(d)) return 'x';
      return c === 'g' && FLOOR.has(ground[i] ?? 0) ? 'z' : c;
    })
    .join('');
}

/** 맵 한 장 (농장은 주인의 섬). 집 안은 단계마다 방 크기가 달라 그리지 않음 */
export function mapView(id: MapId, island?: string | null): MapView | null {
  if (id === 'house') return null;
  const map = id === 'farm' ? islandLayout(island).map : MAP_DATA[id];
  const t = (px: number) => Math.floor(px / TILE_SIZE);
  return {
    width: map.width,
    height: map.height,
    codes: mapCodes(map),
    exits: readPortals(mapObjects(map)).map((p) => ({
      x: t(p.x),
      y: t(p.y),
      w: Math.max(1, t(p.width)),
      h: Math.max(1, t(p.height)),
      name: MAP_NAMES[p.targetMap],
    })),
  };
}
