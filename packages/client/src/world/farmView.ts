// 농장 칸 그리기: 갈아 둔 흙(마름·젖음), 작물 단계, 시든 덩굴. 서버 상태(tiles)를 그대로 따라 그림
import Phaser from 'phaser';
import { CROP_INDEX, TILE_SIZE, cropStage, tileKey } from '@mmo/shared';
import { floatText, pop, splash } from './effects.ts';
import { audio } from '../audio/engine.ts';

/** 서버가 보내는 농장 칸 (MapRoom.ts의 FarmTile) */
export interface FarmTileState {
  x: number;
  y: number;
  crop: string;
  growth: number;
  watered: boolean;
  withered: boolean;
  sprinkler?: boolean;
  /** 비료를 뿌린 칸 */
  fertilized?: boolean;
}

/** 비료 뿌린 흙: 짙고 살짝 붉은 갈색으로 (그림을 새로 그리지 않고 색만 곱함) */
export const FERTILIZED_TINT = 0xb8907a;

// crops.png 프레임 번호 (4열): 0줄 = 흙·덩굴, 1줄부터 작물
const FRAME = { dry: 0, wet: 1, withered: 2 } as const;
const cropFrame = (crop: string, stage: number) => ((CROP_INDEX[crop] ?? 0) + 1) * 4 + stage;

interface TileSprites {
  soil: Phaser.GameObjects.Image;
  plant: Phaser.GameObjects.Image;
  /** 지난번에 그린 상태 (바뀐 것만 효과) */
  look: string;
  watered: boolean;
}

export class FarmView {
  private tiles = new Map<string, TileSprites>();
  /**
   * 처음 받은 칸들을 다 그린 뒤 true → 그 뒤로 바뀌는 칸에만 효과 (갈기·심기·자라기·물주기).
   * 접속하자마자 농장 전체가 튀지 않게
   */
  live = false;

  constructor(private scene: Phaser.Scene) {}

  set(t: FarmTileState) {
    const key = tileKey(t.x, t.y);
    let s = this.tiles.get(key);
    const cx = t.x * TILE_SIZE + TILE_SIZE / 2;
    const cy = t.y * TILE_SIZE + TILE_SIZE / 2;
    const fresh = !s;
    if (!s) {
      s = {
        soil: this.scene.add.image(cx, cy, 'crops', FRAME.dry).setDepth(0.2),
        plant: this.scene.add.image(cx, cy, 'crops', 0).setDepth(0.3),
        look: '',
        watered: false,
      };
      this.tiles.set(key, s);
    }
    // 무엇이 보여야 하는지 (스프링클러 / 시든 덩굴 / 작물·단계 / 빈 흙)
    const look = t.sprinkler
      ? 'sprinkler'
      : t.withered
        ? 'withered'
        : t.crop
          ? `${t.crop}:${cropStage({ crop: t.crop, growth: t.growth })}`
          : '';
    if (this.live) {
      // 새로 간 흙, 새로 심은 작물·자란 단계·놓은 스프링클러
      if (fresh) {
        pop(this.scene, s.soil);
        audio.play('till');
      }
      if (look && look !== s.look) pop(this.scene, s.plant);
      // 막 심었으면 글자로도 (새싹이 캐릭터 발밑에 가려질 수 있음)
      if (t.crop && !t.withered && t.growth === 0 && !s.look.startsWith(`${t.crop}:`)) {
        floatText(this.scene, cx, cy, '새싹을 심었어요', '#b8f08a');
        audio.play('plant');
      }
      if (t.watered && !s.watered) {
        splash(this.scene, cx, cy);
        audio.play('water');
      }
    }
    s.look = look;
    s.watered = t.watered;
    s.soil.setFrame(t.watered ? FRAME.wet : FRAME.dry);
    if (t.fertilized) s.soil.setTint(FERTILIZED_TINT);
    else s.soil.clearTint();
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
