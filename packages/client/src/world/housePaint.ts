// 집 안 벽·바닥을 빽빽한 도트 그림 두 장으로 덮음 (art/houseArt.ts). 맵 타일·충돌은 그대로, 화면만.
// 벽 그림은 벽 두 줄(1~2줄) 위 — 장식 레이어(깊이 0) 바로 위, 가구·벽걸이(깊이 = 발 y)보다 아래.
// 바닥 그림은 바닥 타일 위(깊이 -2.9) — 방명록 받침대 등 장식 타일보다 아래. 벽지·바닥을 바꾸면 다시 그림
import type Phaser from 'phaser';
import { houseMapFor, mapLayer, TILE_SIZE, type TiledMap } from '@mmo/shared';
import { drawFloor, drawWallBand, knownFloor, knownWall } from '../art/houseArt.ts';

/** 처음 벽지의 [벽, 창문] 타일 번호 (client/scripts/lib/tiles.mjs IN_WALL·IN_WINDOW) */
const IN_WALL = 34;
const IN_WINDOW = 35;
const FLOOR = 33;

/** 집 안 지도에서 벽 그림이 덮을 칸 (1줄이 벽·창문이고 2줄이 벽인 칸)과 창문 칸 */
export function houseWallLayout(map: TiledMap = houseMapFor(0)): {
  cols: number[];
  windows: number[];
  row: number;
} {
  const decor = mapLayer(map, 'decor').data ?? [];
  const at = (x: number, y: number) => decor[y * map.width + x] ?? 0;
  const cols: number[] = [];
  const windows: number[] = [];
  for (let x = 0; x < map.width; x++) {
    const top = at(x, 1);
    if ((top === IN_WALL || top === IN_WINDOW) && at(x, 2) === IN_WALL) {
      cols.push(x);
      if (top === IN_WINDOW) windows.push(x);
    }
  }
  return { cols, windows, row: 1 };
}

/** 문 매트 칸 (바닥 레이어 DOORMAT — 새 바닥 위에 매트만 그림) */
const DOORMAT = 37;
/** 벽·천장 장식 (이 칸은 바닥을 칠하지 않음). 방명록 받침대처럼 투명한 장식 아래는 칠함 */
const WALL_DECOR = new Set([IN_WALL, IN_WINDOW, 36]);

/** 바닥 그림이 덮을 칸: 바닥 레이어가 처음 바닥·문 매트이고 벽·천장 장식이 없는 칸 */
export function houseFloorCells(
  map: TiledMap = houseMapFor(0),
): (tx: number, ty: number) => boolean {
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  return (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
    const k = ty * map.width + tx;
    return (ground[k] === FLOOR || ground[k] === DOORMAT) && !WALL_DECOR.has(decor[k] ?? 0);
  };
}

/** 문 매트 칸 목록 */
export function houseDoormats(map: TiledMap = houseMapFor(0)): [number, number][] {
  const ground = mapLayer(map, 'ground').data ?? [];
  const out: [number, number][] = [];
  ground.forEach((g, k) => {
    if (g === DOORMAT) out.push([k % map.width, Math.floor(k / map.width)]);
  });
  return out;
}

export class HousePaint {
  private wall: Phaser.GameObjects.Image | null = null;
  private floor: Phaser.GameObjects.Image | null = null;

  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /** 지금 벽지·바닥으로 (같은 그림이면 텍스처를 다시 만들지 않음). map = 그린 단계의 집 안 지도 (houseLevel.ts).
   *  tag = 텍스처 이름 앞머리 (마을 상점은 'shops' — 같은 너비의 집 그림과 섞이지 않게) */
  paint(wallId: string, floorId: string, map: TiledMap = houseMapFor(0), tag = 'house') {
    const w = knownWall(wallId) ? wallId : 'wall_cream';
    const f = knownFloor(floorId) ? floorId : 'floor_wood';
    const layout = houseWallLayout(map);
    const wallKey = `${tag}-wall:${w}:${map.width}`;
    if (!this.scene.textures.exists(wallKey))
      put(this.scene, wallKey, drawWallBand(w, map.width, layout.cols, layout.windows));
    const floorKey = `${tag}-floor:${f}:${map.width}x${map.height}`;
    if (!this.scene.textures.exists(floorKey))
      put(
        this.scene,
        floorKey,
        drawFloor(f, map.width, map.height, houseFloorCells(map), houseDoormats(map)),
      );
    if (!this.wall)
      this.wall = this.scene.add
        .image(0, layout.row * TILE_SIZE, wallKey)
        .setOrigin(0, 0)
        .setDepth(0.05);
    else this.wall.setTexture(wallKey);
    if (!this.floor)
      this.floor = this.scene.add.image(0, 0, floorKey).setOrigin(0, 0).setDepth(-2.9);
    else this.floor.setTexture(floorKey);
  }
}

function put(
  scene: Phaser.Scene,
  key: string,
  buf: { w: number; h: number; data: Uint8ClampedArray },
) {
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
}

/** 벽 그림이 바꾸는 처음 타일 (houseStyle의 처음 벽지·바닥과 같은지 테스트) */
export const PAINTED_BASE_TILES: readonly number[] = [FLOOR, IN_WALL, IN_WINDOW];
