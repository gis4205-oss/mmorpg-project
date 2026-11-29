import Phaser from 'phaser';
import { MAP_IDS } from '@mmo/shared';
import type { WorldData } from './WorldScene.ts';

export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;

/** 그림·맵을 모두 불러오고 걷기 애니메이션을 만든 뒤 월드 시작 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('preload');
  }

  preload() {
    this.load.image('tiles', 'assets/tiles.png');
    this.load.spritesheet('player', 'assets/player.png', { frameWidth: 16, frameHeight: 16 });
    for (const id of MAP_IDS) this.load.tilemapTiledJSON(id, `assets/maps/${id}.json`);
  }

  create() {
    // player.png: 행 = 아래·왼쪽·오른쪽·위, 열 = 서기·걸음1·서기·걸음2
    DIRECTIONS.forEach((dir, row) => {
      this.anims.create({
        key: `walk-${dir}`,
        frames: this.anims.generateFrameNumbers('player', { start: row * 4, end: row * 4 + 3 }),
        frameRate: 8,
        repeat: -1,
      });
    });

    const start: WorldData = { map: 'town' };
    this.scene.start('world', start);
    this.scene.launch('hud');
  }
}
