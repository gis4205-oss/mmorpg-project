// 집 안 다락·지하 (집 3·4단계 — shared houseLevel.ts ATTIC_*·CELLAR_*): 작은 방 구석 계단, 다락 벽·둥근 창, 다락 바닥 문,
// 거실 바닥 문, 지하 돌벽·돌바닥·사다리를 그림.
// 맵 타일·충돌은 그대로 (계단·바닥 문을 밟으면 옮기는 것은 houseStairWarp — 서버·예측 같은 함수). 장면 create에서 한 번
import type Phaser from 'phaser';
import {
  ATTIC_AREA,
  ATTIC_HATCH,
  ATTIC_LEVEL,
  ATTIC_STAIRS,
  CELLAR_AREA,
  CELLAR_LADDER,
  CELLAR_LEVEL,
  CELLAR_TRAPDOOR,
  TILE_SIZE,
} from '@mmo/shared';
import { PixelBuf } from '../art/character.ts';
import { drawAtticWall, drawHatch, drawStairs } from '../art/atticArt.ts';
import {
  drawCellarFloor,
  drawCellarLadder,
  drawCellarWall,
  drawTrapdoor,
} from '../art/cellarArt.ts';

/** 계단: 벽 그림(0.05)·대들보(0.06) 위, 사람·가구(깊이 = 발 y)보다 아래 */
const STAIRS_DEPTH = 0.07;
/** 다락 벽: 집 벽 그림과 같은 높이 */
const WALL_DEPTH = 0.05;
/** 다락 바닥 문: 바닥 그림(-2.9) 바로 위 */
const HATCH_DEPTH = -2.8;
/** 지하 돌바닥: 집 바닥 그림(-2.9)을 덮고 바닥 문(-2.8)보다 아래 */
const CELLAR_FLOOR_DEPTH = -2.85;

/** 다락 안쪽 첫 열 (테두리 다음) */
const ATTIC_INNER_X = ATTIC_AREA.x + 1;
/** 다락 벽 첫 줄 (천장 다음) */
const ATTIC_WALL_Y = ATTIC_AREA.y + 1;

export function addAttic(scene: Phaser.Scene, houseLevel: number): Phaser.GameObjects.Image[] {
  if (houseLevel < ATTIC_LEVEL) return [];
  const put = (key: string, draw: () => PixelBuf, tx: number, ty: number, depth: number) => {
    if (!scene.textures.exists(key)) {
      const buf = draw();
      const tex = scene.textures.createCanvas(key, buf.w, buf.h);
      if (tex) {
        tex.context.putImageData(
          new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h),
          0,
          0,
        );
        tex.refresh();
      }
    }
    return scene.add
      .image(tx * TILE_SIZE, ty * TILE_SIZE, key)
      .setOrigin(0, 0)
      .setDepth(depth);
  };
  const out = [
    put('attic-stairs', drawStairs, ATTIC_STAIRS.x, ATTIC_STAIRS.y, STAIRS_DEPTH),
    put('attic-wall', drawAtticWall, ATTIC_INNER_X, ATTIC_WALL_Y, WALL_DEPTH),
    put('attic-hatch', drawHatch, ATTIC_HATCH.x, ATTIC_HATCH.y, HATCH_DEPTH),
  ];
  if (houseLevel >= CELLAR_LEVEL) {
    const cx = CELLAR_AREA.x + 1;
    out.push(
      put('cellar-trapdoor', drawTrapdoor, CELLAR_TRAPDOOR.x, CELLAR_TRAPDOOR.y, HATCH_DEPTH),
      put('cellar-wall', drawCellarWall, cx, CELLAR_AREA.y + 1, WALL_DEPTH),
      put('cellar-floor', drawCellarFloor, cx, CELLAR_AREA.y + 3, CELLAR_FLOOR_DEPTH),
      // 사다리는 돌벽 두 줄을 타고 바닥 한 줄(밟는 칸)까지
      put('cellar-ladder', drawCellarLadder, CELLAR_LADDER.x, CELLAR_LADDER.y - 2, STAIRS_DEPTH),
    );
  }
  return out;
}

/** 다른 층 가리개 색 (main.ts backgroundColor와 같게 — 화면 밖과 구분 없이) */
const VEIL_COLOR = 0x1b2430;
/** 가구·사람·이름표(100001~)보다 위, 말풍선(200000)보다 아래 */
const VEIL_DEPTH = 150000;

/**
 * 다락 집에서 화면이 지금 층보다 크면(세로 휴대폰 등) 다른 층이 보임 → 지금 서 있는 구역 밖을 어둡게 덮음.
 * 거실·작은 방이면 다락·지하 구역(12줄~)을, 다락·지하면 그 밖 전부를 가림 (houseLevel.ts houseAreaAt)
 */
export class AtticVeil {
  private rects: Phaser.GameObjects.Rectangle[] = [];

  constructor(private scene: Phaser.Scene) {}

  /** area = 지금 구역 (px), mapW·mapH = 집 안 지도 크기 (px). 다락 단계가 아니면 부르지 않음 */
  set(area: { x: number; y: number; w: number; h: number }, mapW: number, mapH: number) {
    for (const r of this.rects) r.destroy();
    // 지도 바깥까지 넉넉히 (화면이 지도보다 넓을 때도 가려지게)
    const pad = 2000;
    const L = -pad;
    const R = mapW + pad;
    const B = mapH + pad;
    const boxes: [number, number, number, number][] = [
      [L, -pad, R - L, area.y + pad], // 위
      [L, area.y + area.h, R - L, B - area.y - area.h], // 아래
      [L, area.y, area.x - L, area.h], // 왼쪽
      [area.x + area.w, area.y, R - area.x - area.w, area.h], // 오른쪽
    ];
    this.rects = boxes
      .filter(([, , w, h]) => w > 0 && h > 0)
      .map(([x, y, w, h]) =>
        this.scene.add.rectangle(x, y, w, h, VEIL_COLOR).setOrigin(0, 0).setDepth(VEIL_DEPTH),
      );
  }
}
