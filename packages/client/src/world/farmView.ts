// 농장 칸 그리기: 갈아 둔 흙(마름·젖음), 작물 단계, 시든 덩굴. 서버 상태(tiles)를 그대로 따라 그림
import Phaser from 'phaser';
import { CROP_INDEX, TILE_SIZE, cropStage, tileKey } from '@mmo/shared';

/** 서버가 보내는 농장 칸 (MapRoom.ts의 FarmTile) */
export interface FarmTileState {
  x: number;
  y: number;
  crop: string;
  growth: number;
  watered: boolean;
  withered: boolean;
  sprinkler?: boolean;
}

// crops.png 프레임 번호 (4열): 0줄 = 흙·덩굴, 1줄부터 작물
const FRAME = { dry: 0, wet: 1, withered: 2 } as const;
const cropFrame = (crop: string, stage: number) => ((CROP_INDEX[crop] ?? 0) + 1) * 4 + stage;

interface TileSprites {
  soil: Phaser.GameObjects.Image;
  plant: Phaser.GameObjects.Image;
}

export class FarmView {
  private tiles = new Map<string, TileSprites>();

  constructor(private scene: Phaser.Scene) {}

  set(t: FarmTileState) {
    const key = tileKey(t.x, t.y);
    let s = this.tiles.get(key);
    if (!s) {
      const cx = t.x * TILE_SIZE + TILE_SIZE / 2;
      const cy = t.y * TILE_SIZE + TILE_SIZE / 2;
      s = {
        soil: this.scene.add.image(cx, cy, 'crops', FRAME.dry).setDepth(0.2),
        plant: this.scene.add.image(cx, cy, 'crops', 0).setDepth(0.3),
      };
      this.tiles.set(key, s);
    }
    s.soil.setFrame(t.watered ? FRAME.wet : FRAME.dry);
    // 스프링클러: items.png 31번
    if (t.sprinkler) s.plant.setTexture('itemsheet', 31).setVisible(true);
    else if (s.plant.texture.key !== 'crops') s.plant.setTexture('crops', 0);
    if (t.sprinkler) return;
    if (t.withered) s.plant.setFrame(FRAME.withered).setVisible(true);
    else if (t.crop)
      s.plant
        .setFrame(cropFrame(t.crop, cropStage({ crop: t.crop, growth: t.growth })))
        .setVisible(true);
    else s.plant.setVisible(false);
  }

  remove(x: number, y: number) {
    const key = tileKey(x, y);
    const s = this.tiles.get(key);
    if (!s) return;
    s.soil.destroy();
    s.plant.destroy();
    this.tiles.delete(key);
  }
}
