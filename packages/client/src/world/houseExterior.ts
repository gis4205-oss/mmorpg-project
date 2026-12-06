// 섬의 집 겉모습 (집 넓히기 — shared houseLevel.ts): 공사 중이면 비계, 넓힌 집은 굴뚝·꽃 상자·문 위 등.
// 그림은 art/houseGrowArt.ts, 자리는 어느 섬이든 같은 집 칸 (타일 6~12 × 3~7). 맵 타일·충돌은 그대로
import type Phaser from 'phaser';
import { TILE_SIZE } from '@mmo/shared';
import type { PixelBuf } from '../art/character.ts';
import {
  drawGrowth1,
  drawGrowth2,
  drawGrowth3,
  drawScaffold,
  EXTERIOR_TILE,
} from '../art/houseGrowArt.ts';

/** 집 타일·밤 창문(0.06) 바로 위, 집 앞을 걷는 사람(깊이 = 발 y)보다 아래 */
const DEPTH = 0.07;

const KEYS = {
  scaffold: 'house-scaffold',
  grow1: 'house-grow-1',
  grow2: 'house-grow-2',
  grow3: 'house-grow-3',
} as const;

export class HouseExterior {
  private grow: Phaser.GameObjects.Image | null = null;
  private grow2: Phaser.GameObjects.Image | null = null;
  private grow3: Phaser.GameObjects.Image | null = null;
  private scaffold: Phaser.GameObjects.Image | null = null;

  constructor(private scene: Phaser.Scene) {}

  /** 주인 집 단계·공사 중 (룸 상태가 바뀔 때마다 불러도 됨) */
  update(level: number, building: boolean) {
    this.grow = this.toggle(this.grow, KEYS.grow1, level >= 1, drawGrowth1);
    this.grow2 = this.toggle(this.grow2, KEYS.grow2, level >= 2, drawGrowth2);
    this.grow3 = this.toggle(this.grow3, KEYS.grow3, level >= 3, drawGrowth3);
    this.scaffold = this.toggle(this.scaffold, KEYS.scaffold, building, drawScaffold);
  }

  private toggle(
    img: Phaser.GameObjects.Image | null,
    key: string,
    on: boolean,
    draw: () => PixelBuf,
  ): Phaser.GameObjects.Image | null {
    if (!on) {
      img?.setVisible(false);
      return img;
    }
    if (img) return img.setVisible(true);
    ensureTexture(this.scene, key, draw);
    return this.scene.add
      .image(EXTERIOR_TILE.x * TILE_SIZE, EXTERIOR_TILE.y * TILE_SIZE, key)
      .setOrigin(0, 0)
      .setDepth(DEPTH);
  }
}

function ensureTexture(scene: Phaser.Scene, key: string, draw: () => PixelBuf) {
  if (scene.textures.exists(key)) return;
  const buf = draw();
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
}
