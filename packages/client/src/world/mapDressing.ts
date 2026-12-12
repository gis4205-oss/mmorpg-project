// 맵 꾸밈: 타일 위에 풀 가장자리·물가·그림자·물 반짝임을 겹쳐 그림 (docs/ART_STYLE.md 6장)
// 맵 파일(Tiled)은 그대로 두고, 바닥·장식 레이어를 보고 자동으로 계산함 → 어느 맵이든 같은 규칙
import type Phaser from 'phaser';
import { mapLayer, type TiledMap } from '@mmo/shared';
import type { LightSource } from './ambience.ts';
import { TREE_SHADOW_FRAME } from './treeView.ts';
import { LAMP_LIGHT_DY } from './propView.ts';

/** 타일 번호 (client/scripts/lib/tiles.mjs의 T와 같음, test/mapDressing.test.ts가 확인) */
export const TILE = {
  GRASS: 1,
  GRASS_FLOWERS: 2,
  GRASS_TUFT: 3,
  PATH: 4,
  PLAZA: 5,
  WATER: 6,
  SAND: 7,
  SOIL: 8,
  WALL: 9,
  WINDOW: 10,
  DOOR: 11,
  ROOF: 12,
  ROOF_EAVE: 13,
  TREE_TOP: 14,
  TREE_TRUNK: 15,
  LAMP: 30,
  BUSH: 22,
  ROCK: 23,
} as const;

/** edges.png 칸 (scripts/lib/mapArt.mjs의 buildEdgeSheet 순서) */
export const EDGE = {
  /** + 방향(0 위, 1 오른쪽, 2 아래, 3 왼쪽) */
  grass: 0,
  /** + 방향 */
  shore: 4,
  blobShadow: 8,
  wallShadow: 9,
  sparkleSmall: 10,
  sparkleBig: 11,
  /** 눈 오는 날 (winterView.ts): 지붕·처마·나무 꼭대기의 눈, 땅의 눈 셋, 얼음 */
  snowRoof: 12,
  snowEave: 13,
  snowTree: 14,
  snowGroundA: 15,
  snowGroundB: 16,
  snowGroundC: 17,
  ice: 18,
} as const;

const GRASS = new Set<number>([TILE.GRASS, TILE.GRASS_FLOWERS, TILE.GRASS_TUFT]);
/** 풀보다 낮아 보이는 바닥 (풀이 가장자리를 살짝 덮음) */
const LOW = new Set<number>([TILE.PATH, TILE.PLAZA, TILE.SAND, TILE.SOIL]);
const WALLS = new Set<number>([TILE.WALL, TILE.WINDOW, TILE.DOOR]);
// 덤불은 큰 소품 그림(propView.ts)에 그늘이 있음
const ROUND_SHADOW = new Set<number>([TILE.TREE_TRUNK, TILE.ROCK]);
/** 위·오른쪽·아래·왼쪽 */
const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
/** 반짝임은 맵마다 이 개수까지 */
export const SPARKLE_MAX = 40;

export interface Dressing {
  /** 바닥 바로 위에 한 번 그려 두는 조각 (풀 가장자리·물가·그림자) */
  pieces: { x: number; y: number; frame: number }[];
  /** 반짝이는 물 칸 */
  sparkles: { x: number; y: number }[];
}

/** 칸마다 정해진 값 (같은 맵은 언제나 같은 자리에 반짝임) */
const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

/** 가로등 빛 웅덩이: 유리에서 이만큼 아래 (칸 가운데 조금 위 — 타원 가운데가 받침 둘레에) */
export const LAMP_POOL_DY = -LAMP_LIGHT_DY - 4;

/** 밤에 불이 켜지는 맵 장식 (가로등·창문). 월드 좌표(px)와 크기 */
export function mapLights(map: TiledMap, tileSize: number): LightSource[] {
  const decor = mapLayer(map, 'decor').data ?? [];
  const out: LightSource[] = [];
  decor.forEach((gid, i) => {
    const x = (i % map.width) * tileSize + tileSize / 2;
    const y = Math.floor(i / map.width) * tileSize + tileSize / 2;
    // 가로등은 키 큰 그림(propView.ts)의 유리 등 자리
    // 빛 웅덩이는 유리가 아니라 가로등 받침 둘레 땅에 (후광은 유리에 그대로)
    if (gid === TILE.LAMP)
      out.push({ x, y: y + LAMP_LIGHT_DY, size: 1.3, shape: 'lamp', poolDy: LAMP_POOL_DY });
    else if (gid === TILE.WINDOW) out.push({ x, y, size: 0.7, shape: 'window' });
  });
  return out;
}

/** 땅 칠하기(groundPaint.ts)가 풀 가장자리·물가를 직접 칠하는 바닥 (이 칸에는 조각을 붙이지 않음) */
const PAINTED_EDGE = new Set<number>([TILE.PATH, TILE.PLAZA, TILE.SAND]);

/**
 * 맵의 바닥·장식 레이어를 보고 꾸밈 조각을 계산 (그리지 않음, 테스트용으로 따로).
 * painted면 땅 칠하기가 칠하는 길·광장·모래의 풀 가장자리와 물가는 빼고 (밭흙의 풀 가장자리·그림자는 그대로)
 */
export function dressMap(map: TiledMap, painted = false): Dressing {
  const { width: w, height: h } = map;
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const at = (layer: number[], x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : (layer[y * w + x] ?? 0);
  const pieces: Dressing['pieces'] = [];
  const sparkles: Dressing['sparkles'] = [];

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const g = at(ground, x, y);
      const d = at(decor, x, y);
      if (LOW.has(g) && !(painted && PAINTED_EDGE.has(g))) {
        DIRS.forEach(([dx, dy], i) => {
          if (GRASS.has(at(ground, x + dx, y + dy))) pieces.push({ x, y, frame: EDGE.grass + i });
        });
      } else if (g === TILE.WATER) {
        let shore = false;
        DIRS.forEach(([dx, dy], i) => {
          const n = at(ground, x + dx, y + dy);
          if (n !== 0 && n !== TILE.WATER) {
            if (!painted) pieces.push({ x, y, frame: EDGE.shore + i });
            shore = true;
          }
        });
        if (!shore && hash(x, y) % 7 === 0 && sparkles.length < SPARKLE_MAX)
          sparkles.push({ x, y });
      }
      if (ROUND_SHADOW.has(d)) pieces.push({ x, y, frame: EDGE.blobShadow });
      if (WALLS.has(d) && !WALLS.has(at(decor, x, y + 1)) && y + 1 < h)
        pieces.push({ x, y: y + 1, frame: EDGE.wallShadow });
    }
  return { pieces, sparkles };
}

/**
 * 계산한 꾸밈을 화면에 그림. 조각은 RenderTexture 하나에 한 번만 그려서 가볍게.
 * depth: 바닥 레이어(-3) < 조각(-2) < 반짝임(-1) < 장식 레이어·밭(0 이상)
 */
export function drawDressing(
  scene: Phaser.Scene,
  map: TiledMap,
  tileSize: number,
  painted = false,
  /** 큰 나무 밑동 칸 (treeView.ts) — 잎 아래 넓은 그늘을 같이 굽기 */
  trees: readonly { x: number; y: number }[] = [],
): Phaser.GameObjects.Image[] {
  const { pieces, sparkles } = dressMap(map, painted);
  const rt = scene.add
    .renderTexture(0, 0, map.width * tileSize, map.height * tileSize)
    .setOrigin(0)
    .setDepth(-2);
  rt.beginDraw();
  for (const p of pieces) rt.batchDrawFrame('edges', p.frame, p.x * tileSize, p.y * tileSize);
  // trees.png 그늘 칸 (48×64, 밑동 칸 아래 끝에 맞춤 — treeView.ts TREE_SHADOW_FRAME)
  for (const t of trees)
    rt.batchDrawFrame('trees', TREE_SHADOW_FRAME, (t.x - 1) * tileSize, (t.y + 1) * tileSize - 64);
  rt.endDraw();

  const images: Phaser.GameObjects.Image[] = [];
  for (const s of sparkles) {
    const img = scene.add
      .image((s.x + 0.5) * tileSize, (s.y + 0.5) * tileSize, 'edges', EDGE.sparkleSmall)
      .setDepth(-1)
      .setAlpha(0);
    const wait = 600 + (hash(s.x, s.y) % 4000);
    scene.tweens.add({
      targets: img,
      alpha: 1,
      duration: 350,
      yoyo: true,
      hold: 250,
      delay: wait,
      repeat: -1,
      repeatDelay: 2500 + (hash(s.y, s.x) % 3000),
      onYoyo: () => img.setFrame(EDGE.sparkleBig),
      onRepeat: () => img.setFrame(EDGE.sparkleSmall),
    });
    images.push(img);
  }
  return images;
}
