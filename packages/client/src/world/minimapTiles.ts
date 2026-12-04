// 지도(미니맵) 그림 재료: 칸마다 종류 → 색. 그림 파일 없이 canvas로 그림 (scenes/hudMinimap.ts)
// 작게(구석) = 칸을 색으로 채움, 크게(반투명) = 걸을 수 있는 땅만 어둡게 깔고 가장자리에 선
import {
  decorOf,
  groundOf,
  tileBlocked,
  TILE,
  type CollisionGrid,
  type TiledMap,
} from '@mmo/shared';

export type CellKind =
  'grass' | 'path' | 'plaza' | 'sand' | 'soil' | 'water' | 'tree' | 'building' | 'rock' | 'thing';

/** 작게(구석) 모드의 칸 색 — 섬 미리보기(ui/islandPreview.ts)와 같은 계열 */
export const CORNER_COLOR: Record<CellKind, string> = {
  grass: '#7fb069',
  path: '#d9bd8f',
  plaza: '#c9bfae',
  sand: '#eedca4',
  soil: '#a87c53',
  water: '#5aaad0',
  tree: '#3b713c',
  building: '#cf6b5c',
  rock: '#8f877a',
  thing: '#86603f',
};

// 타일 번호 (client/scripts/lib/tiles.mjs). shared TILE에 없는 것만 여기서
const FOUNTAIN = [17, 18, 19, 20];
const INDOOR_WALL = [34, 35, 36];
const FLOORS = [33, 37, 49, 50, 51, 52];
const TREES: number[] = [TILE.TREE_TOP, TILE.TREE_TRUNK, TILE.BUSH];
const BUILDING: number[] = [
  TILE.WALL,
  TILE.WINDOW,
  TILE.DOOR,
  TILE.ROOF,
  TILE.ROOF_EAVE,
  TILE.DOOR_OPEN,
  ...INDOOR_WALL,
];

/** 한 칸의 종류. blocked = 충돌 격자(놓은 꾸미기 포함)에서 막힌 칸 */
export function cellKind(ground: number, decor: number, blocked: boolean): CellKind {
  if (TREES.includes(decor)) return 'tree';
  if (BUILDING.includes(decor)) return 'building';
  if (FOUNTAIN.includes(decor) || ground === TILE.WATER) return 'water';
  if (decor === TILE.ROCK) return 'rock';
  if (blocked) return 'thing';
  if (ground === TILE.PATH) return 'path';
  if (ground === TILE.PLAZA || FLOORS.includes(ground)) return 'plaza';
  if (ground === TILE.SAND) return 'sand';
  if (ground === TILE.SOIL) return 'soil';
  return 'grass';
}

/** 지도 전체의 칸 종류 (y * width + x) */
export function mapKinds(map: TiledMap, grid: CollisionGrid): CellKind[] {
  const out: CellKind[] = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++)
      out.push(cellKind(groundOf(map, x, y), decorOf(map, x, y), tileBlocked(grid, x, y)));
  return out;
}

/** 걸을 수 있는 칸이 막힌 칸(맵 밖 포함)과 맞닿은 변: [x, y, 변] (변 0 위 · 1 오른쪽 · 2 아래 · 3 왼쪽) */
export function walkableEdges(grid: CollisionGrid): [number, number, 0 | 1 | 2 | 3][] {
  const out: [number, number, 0 | 1 | 2 | 3][] = [];
  const sides = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ] as const;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      if (tileBlocked(grid, x, y)) continue;
      sides.forEach(([dx, dy], s) => {
        if (tileBlocked(grid, x + dx, y + dy)) out.push([x, y, s as 0 | 1 | 2 | 3]);
      });
    }
  return out;
}

/** 작게: 칸 하나 = t × t px 색 네모 + 1px 잉크 테두리 (canvas 크기 = 지도 × t + 2) */
export function paintCorner(
  g: CanvasRenderingContext2D,
  map: TiledMap,
  kinds: readonly CellKind[],
  t: number,
) {
  const w = map.width * t + 2;
  const h = map.height * t + 2;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#2b2233';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      g.fillStyle = CORNER_COLOR[kinds[y * map.width + x]!];
      g.fillRect(1 + x * t, 1 + y * t, t, t);
    }
}

/**
 * 크게(반투명): 걸을 수 있는 땅은 어둡게(밝은 눈·모래 위에서도 선이 보이게), 물·집은 옅은 색,
 * 나무·바위는 비워 둠. 걷는 땅의 가장자리에 크림색 선. canvas 크기 = 지도 × t
 */
export function paintOverlay(
  g: CanvasRenderingContext2D,
  map: TiledMap,
  grid: CollisionGrid,
  kinds: readonly CellKind[],
  t: number,
) {
  g.clearRect(0, 0, map.width * t, map.height * t);
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const k = kinds[y * map.width + x]!;
      const fill = tileBlocked(grid, x, y)
        ? k === 'water'
          ? 'rgba(90, 170, 208, 0.75)'
          : k === 'building'
            ? 'rgba(207, 107, 92, 0.6)'
            : null
        : 'rgba(27, 36, 48, 0.62)';
      if (!fill) continue;
      g.fillStyle = fill;
      g.fillRect(x * t, y * t, t, t);
    }
  // 선 두께: 칸이 크면 2px (1px은 작은 화면에서 잘 안 보임)
  const lw = t >= 7 ? 2 : 1;
  g.fillStyle = '#fff6c8';
  for (const [x, y, s] of walkableEdges(grid)) {
    const px = x * t;
    const py = y * t;
    if (s === 0) g.fillRect(px, py, t, lw);
    else if (s === 1) g.fillRect(px + t - lw, py, lw, t);
    else if (s === 2) g.fillRect(px, py + t - lw, t, lw);
    else g.fillRect(px, py, lw, t);
  }
}
