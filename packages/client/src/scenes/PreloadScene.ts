import Phaser from 'phaser';
import { LOOK_COUNT, MAP_DATA, MAP_IDS, type SessionInfo } from '@mmo/shared';
import type { WorldData } from './WorldScene.ts';

export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;

export const walkAnim = (look: number, dir: string) => `walk-${look}-${dir}`;
/** 도구 쓰는 동작 (player_act.png): 들어 올림 → 내려침 */
export const actAnim = (look: number, dir: string) => `act-${look}-${dir}`;
/** 도구 쓰는 동작 길이 (ms). 이 동안은 서 있는 그림으로 덮지 않음 */
export const ACT_MS = 260;
/** 서 있는 그림의 프레임 번호 */
export const idleFrame = (look: number, dir: (typeof DIRECTIONS)[number]) =>
  (look * 4 + DIRECTIONS.indexOf(dir)) * 4;

/** 그림·맵을 모두 불러오고 걷기 애니메이션을 만든 뒤 월드 시작 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('preload');
  }

  preload() {
    this.load.image('tiles', 'assets/tiles.png');
    this.load.spritesheet('player', 'assets/player.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('player-act', 'assets/player_act.png', {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.load.spritesheet('crops', 'assets/crops.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('ui', 'assets/ui.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('emotes', 'assets/emotes.png', { frameWidth: 16, frameHeight: 16 });
    this.load.image('props', 'assets/props.png');
    this.load.spritesheet('nodes', 'assets/nodes.png', { frameWidth: 16, frameHeight: 32 });
    this.load.spritesheet('tilesheet', 'assets/tiles.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('itemsheet', 'assets/items.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('decor', 'assets/decor.png', { frameWidth: 16, frameHeight: 16 });
    // 맵 꾸밈 조각 (풀 가장자리·물가·그림자·물 반짝임)
    this.load.spritesheet('edges', 'assets/edges.png', { frameWidth: 16, frameHeight: 16 });
    // 화면 효과: 날씨 파티클(8×8), 밤 불빛
    this.load.spritesheet('fx', 'assets/fx.png', { frameWidth: 8, frameHeight: 8 });
    this.load.image('glow', 'assets/glow.png');
    for (const id of MAP_IDS) this.load.tilemapTiledJSON(id, MAP_DATA[id]);
  }

  create() {
    // player.png: 외형마다 4줄(아래·왼쪽·오른쪽·위), 열 = 서기·걸음1·서기·걸음2
    for (let look = 0; look < LOOK_COUNT; look++) {
      DIRECTIONS.forEach((dir, row) => {
        const start = (look * 4 + row) * 4;
        this.anims.create({
          key: walkAnim(look, dir),
          frames: this.anims.generateFrameNumbers('player', { start, end: start + 3 }),
          frameRate: 8,
          repeat: -1,
        });
        // player_act.png: 외형마다 4줄(같은 방향 순서), 열 = 들어 올림·내려침
        const act = (look * 4 + row) * 2;
        this.anims.create({
          key: actAnim(look, dir),
          frames: [
            { key: 'player-act', frame: act, duration: 110 },
            { key: 'player-act', frame: act + 1, duration: ACT_MS - 110 },
          ],
          repeat: 0,
        });
      });
    }

    // 로그인한 캐릭터가 마지막으로 있던 맵에서 시작 (정확한 위치는 서버가 알려 줌)
    const session = this.registry.get('session') as SessionInfo;
    const start: WorldData = { map: session.character?.currentMap ?? 'town' };
    this.scene.start('world', start);
    this.scene.launch('hud');
  }
}
