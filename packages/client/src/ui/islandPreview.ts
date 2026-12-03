// 섬 미리보기 그림 (섬 고르기 화면): 지도 한 칸을 px칸 색 네모로. 그림 파일 없이 canvas로
import { TILE, type TiledMap } from '@mmo/shared';

const GROUND: Record<number, string> = {
  [TILE.WATER]: '#5aaad0',
  [TILE.SAND]: '#eedca4',
  [TILE.SOIL]: '#a87c53',
  [TILE.PATH]: '#d9bd8f',
  [TILE.GRASS_FLOWERS]: '#9cc97f',
};
const DECOR: Record<number, string> = {
  [TILE.TREE_TOP]: '#3b713c',
  [TILE.TREE_TRUNK]: '#4f8f4d',
  [TILE.ROOF]: '#cf6b5c',
  [TILE.ROOF_EAVE]: '#a9514a',
  [TILE.WALL]: '#efe2c9',
  [TILE.WINDOW]: '#efe2c9',
  [TILE.DOOR_OPEN]: '#86603f',
  [TILE.FENCE]: '#86603f',
  [TILE.ROCK]: '#aea594',
  [TILE.BUSH]: '#6a9c58',
  [TILE.BIN]: '#86603f',
  [TILE.CHEST]: '#86603f',
};
const GRASS = '#7fb069';

/** 섬 지도 → 미리보기 canvas (칸 하나 = px × px) */
export function islandPreview(map: TiledMap, px = 3): HTMLCanvasElement {
  const ground = map.layers.find((l) => l.name === 'ground')?.data ?? [];
  const decor = map.layers.find((l) => l.name === 'decor')?.data ?? [];
  const c = document.createElement('canvas');
  c.width = map.width * px;
  c.height = map.height * px;
  const g = c.getContext('2d');
  if (!g) return c;
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x;
      g.fillStyle = DECOR[decor[i] ?? 0] ?? GROUND[ground[i] ?? 0] ?? GRASS;
      g.fillRect(x * px, y * px, px, px);
    }
  return c;
}
