import Phaser from 'phaser';
import { MAP_DATA, MAP_IDS, type SessionInfo } from '@mmo/shared';
import type { WorldData } from './WorldScene.ts';
import { WALK_COLS } from '../art/character.ts';

export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;

/** player.png(외형 프리셋, NPC용)에서 서 있는 그림의 프레임 번호. 플레이어는 입은 옷대로 그림(art/outfitSprites.ts) */
export const idleFrame = (look: number, dir: (typeof DIRECTIONS)[number]) =>
  (look * 4 + DIRECTIONS.indexOf(dir)) * WALK_COLS;

/** 그림·맵을 모두 불러온 뒤 월드 시작 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('preload');
  }

  preload() {
    // 캐릭터 프레임 16×32 (art/character.ts CHAR_W × CHAR_H)
    this.load.spritesheet('player', 'assets/player.png', { frameWidth: 16, frameHeight: 32 });
    this.load.spritesheet('crops', 'assets/crops.png', { frameWidth: 16, frameHeight: 16 });
    // 키 큰 작물 (옥수수·토마토의 자라는 중·다 자람, world/tallCrops.ts)
    this.load.spritesheet('cropstall', 'assets/crops_tall.png', {
      frameWidth: 16,
      frameHeight: 32,
    });
    this.load.spritesheet('ui', 'assets/ui.png', { frameWidth: 16, frameHeight: 16 });
    // HUD 정보 판 나무 틀 (scripts/lib/uiFrameArt.mjs — 창 CSS와 같은 그림)
    this.load.image('ui_wood', 'assets/ui_wood.png');
    this.load.spritesheet('emotes', 'assets/emotes.png', { frameWidth: 16, frameHeight: 16 });
    this.load.image('props', 'assets/props.png');
    this.load.spritesheet('nodes', 'assets/nodes.png', { frameWidth: 16, frameHeight: 32 });
    this.load.spritesheet('tilesheet', 'assets/tiles.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('itemsheet', 'assets/items.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('decor', 'assets/decor.png', { frameWidth: 16, frameHeight: 16 });
    // 집 안 가구 (여러 칸): 48 × 48 칸에 아래 가운데 맞춤
    this.load.spritesheet('furniture', 'assets/furniture.png', { frameWidth: 48, frameHeight: 48 });
    // 맵 꾸밈 조각 (풀 가장자리·물가·그림자·물 반짝임)
    this.load.spritesheet('edges', 'assets/edges.png', { frameWidth: 16, frameHeight: 16 });
    // 화면 효과: 날씨 파티클(8×8), 밤 불빛
    this.load.spritesheet('fx', 'assets/fx.png', { frameWidth: 8, frameHeight: 8 });
    this.load.image('glow', 'assets/glow.png');
    this.load.image('lighthouse', 'assets/lighthouse.png');
    this.load.image('party_mat', 'assets/party_mat.png');
    this.load.image('party_bunting', 'assets/party_bunting.png');
    this.load.image('harvest_deco', 'assets/harvest_deco.png');
    this.load.spritesheet('starlight_tree', 'assets/starlight_tree.png', {
      frameWidth: 48,
      frameHeight: 64,
    });
    // 봄 꽃 축제 꽃수레·여름 바닷가 축제 모래성 (48×32 × 4단계)
    this.load.spritesheet('blossom_cart', 'assets/blossom_cart.png', {
      frameWidth: 48,
      frameHeight: 32,
    });
    this.load.spritesheet('sandcastle', 'assets/sandcastle.png', {
      frameWidth: 48,
      frameHeight: 32,
    });
    // 함께 채집: 큰 나무·큰 바위·큰 수정 (32×48)
    this.load.spritesheet('life', 'assets/life.png', { frameWidth: 16, frameHeight: 16 });
    // 큰 소품(가로등·우물…)과 땅 장식 (world/propView.ts·scatter.ts)
    this.load.spritesheet('props2', 'assets/props2.png', { frameWidth: 32, frameHeight: 48 });
    this.load.spritesheet('scatter', 'assets/scatter.png', { frameWidth: 16, frameHeight: 16 });
    // 큰 채집 지점 (나무·바위·광맥 — world/nodeArt.ts)
    this.load.spritesheet('nodes2', 'assets/nodes2.png', { frameWidth: 32, frameHeight: 48 });
    this.load.spritesheet('trees', 'assets/trees.png', { frameWidth: 48, frameHeight: 64 });
    this.load.spritesheet('giants', 'assets/giants.png', { frameWidth: 32, frameHeight: 48 });
    this.load.spritesheet('critters', 'assets/critters.png', { frameWidth: 16, frameHeight: 16 });
    for (const id of MAP_IDS) this.load.tilemapTiledJSON(id, MAP_DATA[id]);
  }

  create() {
    // 로그인한 캐릭터가 마지막으로 있던 맵에서 시작 (정확한 위치는 서버가 알려 줌)
    const session = this.registry.get('session') as SessionInfo;
    const start: WorldData = { map: session.character?.currentMap ?? 'town' };
    this.scene.start('world', start);
    this.scene.launch('hud');
  }
}
