import Phaser from 'phaser';
import {
  MAP_LAYERS,
  TILE_SIZE,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WALK_SPEED,
  velocityFromInput,
  type Facing,
  type MapId,
} from '@mmo/shared';
import { DIRECTIONS } from './PreloadScene.ts';
import { pixelZoom, readPortals, readSpawn, type TiledObject } from '../world/tiled.ts';

export interface WorldData {
  map: MapId;
  /** 없으면 맵의 spawn 오브젝트 위치 */
  tileX?: number;
  tileY?: number;
  facing?: Facing;
}

// 충돌 상자: 발밑 10 × 5px만 (머리는 나무·지붕 앞을 지나갈 수 있게)
const BODY = { w: 10, h: 5, offsetX: 3, offsetY: 11 };
/** 스프라이트 중심 → 충돌 상자 중심까지 거리 */
const FEET_DY = BODY.offsetY + BODY.h / 2 - TILE_SIZE / 2;

type KeyName = 'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd';

export class WorldScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private keys!: Record<KeyName, Phaser.Input.Keyboard.Key>;
  private facing: Facing = 'down';
  private leaving = false;

  constructor() {
    super('world');
  }

  create(data: WorldData) {
    this.leaving = false;
    const map = this.make.tilemap({ key: data.map });
    const tiles = map.addTilesetImage('tiles', 'tiles');
    if (!tiles) throw new Error('tiles 타일셋을 찾을 수 없음');

    const layerNames = [...map.layers.map((l) => l.name), ...map.objects.map((o) => o.name)];
    for (const name of MAP_LAYERS) {
      if (!layerNames.includes(name)) throw new Error(`${data.map} 맵에 ${name} 레이어가 없음`);
    }
    map.createLayer('ground', tiles);
    map.createLayer('decor', tiles);
    const collision = map.createLayer('collision', tiles);
    if (!collision) throw new Error('collision 레이어를 만들 수 없음');
    collision.setVisible(false).setCollisionByExclusion([-1]);

    const objects = (map.getObjectLayer('objects')?.objects ?? []) as TiledObject[];
    const spawn =
      data.tileX !== undefined && data.tileY !== undefined
        ? { tileX: data.tileX, tileY: data.tileY }
        : readSpawn(objects);

    this.facing = data.facing ?? 'down';
    this.player = this.physics.add.sprite(
      spawn.tileX * TILE_SIZE + TILE_SIZE / 2,
      spawn.tileY * TILE_SIZE + TILE_SIZE / 2 - FEET_DY,
      'player',
      DIRECTIONS.indexOf(this.facing) * 4,
    );
    this.player.body!.setSize(BODY.w, BODY.h).setOffset(BODY.offsetX, BODY.offsetY);
    this.player.setCollideWorldBounds(true);
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    this.physics.add.collider(this.player, collision);

    // 포털: 밟으면 페이드 아웃 후 다른 맵으로
    for (const portal of readPortals(objects)) {
      const zone = this.add.zone(
        portal.x + portal.width / 2,
        portal.y + portal.height / 2,
        portal.width,
        portal.height,
      );
      this.physics.add.existing(zone, true);
      this.physics.add.overlap(this.player, zone, () => {
        this.travel({
          map: portal.targetMap,
          tileX: portal.targetX,
          tileY: portal.targetY,
          facing: this.facing,
        });
      });
    }

    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = this.input.keyboard!.addKeys({
      up: K.UP,
      down: K.DOWN,
      left: K.LEFT,
      right: K.RIGHT,
      w: K.W,
      a: K.A,
      s: K.S,
      d: K.D,
    }) as Record<KeyName, Phaser.Input.Keyboard.Key>;

    const cam = this.cameras.main;
    cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    cam.startFollow(this.player, true);
    cam.setRoundPixels(true);
    this.applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    });
    cam.fadeIn(150);

    this.registry.set('map', data.map);
  }

  override update() {
    if (this.leaving) return;
    const k = this.keys;
    const move = velocityFromInput(
      {
        up: k.up.isDown || k.w.isDown,
        down: k.down.isDown || k.s.isDown,
        left: k.left.isDown || k.a.isDown,
        right: k.right.isDown || k.d.isDown,
      },
      WALK_SPEED,
    );
    this.player.setVelocity(move.vx, move.vy);
    if (move.facing) {
      this.facing = move.facing;
      this.player.anims.play(`walk-${move.facing}`, true);
    } else {
      this.player.anims.stop();
      this.player.setFrame(DIRECTIONS.indexOf(this.facing) * 4);
    }
  }

  private travel(next: WorldData) {
    if (this.leaving) return;
    this.leaving = true;
    this.player.setVelocity(0, 0);
    this.player.anims.stop();
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(next));
    cam.fadeOut(150);
  }

  private applyZoom() {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(pixelZoom(width, height, VIEW_WIDTH, VIEW_HEIGHT));
  }
}
