// 큰 소품 (docs/ART_STYLE.md 6장): 장식 레이어의 가로등·안내판·게시판·우체통·화분·덤불과 큰 소품 칸(나무통·상자·그루터기·
// 우물·장작더미·큰 바위·꽃밭 상자·건초)마다 props2.png(32×48) 그림 하나를 세움. 충돌은 맵 그대로 (shared) — 그림만 큼.
// 깊이는 발 디딘 칸 아래 끝 → 캐릭터가 위쪽(뒤)으로 지나가면 가려지고, 앞에 서면 소품을 가림 (treeView.ts와 같은 규칙)
import type Phaser from 'phaser';
import { TILE, mapLayer, type Season, type TiledMap } from '@mmo/shared';
import { hash } from './noise.ts';
import { treeOnScreen } from './treeView.ts';

/** props2.png 한 칸 (scripts/lib/propArt.mjs의 PROP_W·PROP_H) */
export const PROP_FRAME = { w: 32, h: 48 } as const;
/** props2.png 칸 번호 (propArt.mjs buildProps 순서) */
export const PROP = {
  lamp: 0,
  sign: 1,
  board: 2,
  mailbox: 3,
  flowerPot: 4,
  bush: 5,
  barrel: 6,
  crates: 7,
  stump: 8,
  well: 9,
  logPile: 10,
  boulder: 11,
  planter: 12,
  planterWinter: 13,
  hay: 14,
  bushFlowers: 15,
} as const;
export const PROP_FRAMES = 16;

/** 장식 칸 번호 → 그림 칸, 발 디딘 칸 폭 (2칸 넘는 소품은 왼쪽 아래 칸에 번호가 있음) */
export const PROP_TILES: ReadonlyMap<number, { frame: number; w: number }> = new Map([
  [TILE.LAMP, { frame: PROP.lamp, w: 1 }],
  [TILE.SIGN, { frame: PROP.sign, w: 1 }],
  [TILE.BOARD, { frame: PROP.board, w: 1 }],
  [TILE.MAILBOX, { frame: PROP.mailbox, w: 1 }],
  [TILE.FLOWER_POT, { frame: PROP.flowerPot, w: 1 }],
  [TILE.BUSH, { frame: PROP.bush, w: 1 }],
  [TILE.BARREL, { frame: PROP.barrel, w: 1 }],
  [TILE.CRATES, { frame: PROP.crates, w: 1 }],
  [TILE.STUMP, { frame: PROP.stump, w: 1 }],
  [TILE.WELL, { frame: PROP.well, w: 2 }],
  [TILE.LOG_PILE, { frame: PROP.logPile, w: 2 }],
  [TILE.BOULDER, { frame: PROP.boulder, w: 2 }],
  [TILE.PLANTER, { frame: PROP.planter, w: 2 }],
  [TILE.HAY, { frame: PROP.hay, w: 2 }],
]);

/** 집 안은 타일 그대로 (가구는 decorView) */
export const UNPROPPED_MAPS: readonly string[] = ['house', 'shops'];

export interface PropSpot {
  /** 번호가 있는 칸 (2칸 소품은 왼쪽 아래) */
  x: number;
  y: number;
  frame: number;
  w: number;
}

/** 맵의 큰 소품 자리. 덤불은 칸마다 정해진 대로 꽃 덤불 그림과 섞음 */
export function propSpots(map: TiledMap): PropSpot[] {
  const decor = mapLayer(map, 'decor').data ?? [];
  const out: PropSpot[] = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const t = PROP_TILES.get(decor[y * map.width + x] ?? 0);
      if (!t) continue;
      const frame =
        t.frame === PROP.bush && hash(x * 5 + 1, y * 3 + 7) % 3 === 0 ? PROP.bushFlowers : t.frame;
      out.push({ x, y, frame, w: t.w });
    }
  return out;
}

/** 계절에 맞는 그림 칸 (꽃밭 상자는 겨울에 늘푸른 잎과 눈) */
export function propFrame(frame: number, season: Season): number {
  return frame === PROP.planter && season === 'winter' ? PROP.planterWinter : frame;
}

/** 가로등 불빛 자리: 칸 가운데에서 위로 (props2.png 가로등 유리 가운데) */
export const LAMP_LIGHT_DY = -31;

export class PropView {
  readonly spots: PropSpot[];
  private imgs: Phaser.GameObjects.Image[] = [];
  private season: Season | null = null;
  private tile: number;

  constructor(scene: Phaser.Scene, map: TiledMap, tile: number) {
    this.tile = tile;
    this.spots = propSpots(map);
    for (const s of this.spots) {
      const bottom = (s.y + 1) * tile;
      this.imgs.push(
        scene.add
          .image((s.x + s.w / 2) * tile, bottom, 'props2', s.frame)
          .setOrigin(0.5, 1)
          // 나무와 같이 칸 아래 끝보다 조금 위: 바로 아래 칸에 선 사람은 늘 앞
          .setDepth(bottom - 2),
      );
    }
  }

  /** 장식 레이어에서 소품 칸을 지움 (굽기 전에) — 2칸 소품의 나머지 칸은 보이지 않는 막힘 칸이라 그대로 */
  clearTiles(layer: Phaser.Tilemaps.TilemapLayer) {
    for (const s of this.spots) layer.removeTileAt(s.x, s.y);
  }

  /** 계절이 바뀌면 그림을 바꿈 (매 프레임 불러도 바뀔 때만 일함) */
  setSeason(season: Season) {
    if (season === this.season) return;
    this.season = season;
    this.imgs.forEach((img, i) => img.setFrame(propFrame(this.spots[i]!.frame, season)));
  }

  /** 화면 밖 소품은 그리지 않음 (Phaser 3.90은 카메라 밖이라고 저절로 빼지 않음) */
  update(view: { x: number; y: number; width: number; height: number }) {
    const t = this.tile;
    const wide = {
      x: view.x - t,
      y: view.y - t,
      width: view.width + t * 2,
      height: view.height + t * 2,
    };
    for (let i = 0; i < this.imgs.length; i++) {
      const img = this.imgs[i]!;
      const s = this.spots[i]!;
      // 소품 칸(32×48)은 나무 칸(48×64)보다 작으니 나무 기준으로 보면 조금 넉넉하게 남김
      const on = treeOnScreen((s.x + s.w / 2) * t, (s.y + 1) * t, wide);
      if (img.visible !== on) img.setVisible(on);
    }
  }

  destroy() {
    for (const img of this.imgs) img.destroy();
    this.imgs = [];
  }
}
