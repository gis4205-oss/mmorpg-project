// 눈 오는 날 (shared weather.ts의 'snow'): 지붕·처마·나무 꼭대기에 쌓인 눈, 땅을 덮은 눈, 얼어붙은 연못.
// 맵 파일은 그대로 두고 바닥·장식 레이어를 보고 자동으로 계산 (mapDressing.ts와 같은 방식) → 어느 맵이든 같은 규칙.
// 그림은 edges.png의 눈·얼음 칸 (scripts/lib/mapArt.mjs의 buildEdgeSheet)
import type Phaser from 'phaser';
import { iceMask, mapLayer, type TiledMap } from '@mmo/shared';
import { EDGE, TILE } from './mapDressing.ts';

/** 눈이 쌓이는 땅 (밭흙·물은 빼고. 밭흙은 작물이 덮고, 물은 얼음) */
const SNOWY_GROUND = new Set<number>([
  TILE.GRASS,
  TILE.GRASS_FLOWERS,
  TILE.GRASS_TUFT,
  TILE.PATH,
  TILE.PLAZA,
  TILE.SAND,
]);

export interface SnowCover {
  /** 장식 레이어 바로 위 (지붕·처마·나무 꼭대기) */
  top: { x: number; y: number; frame: number }[];
  /** 바닥 바로 위 (땅의 눈) */
  ground: { x: number; y: number; frame: number }[];
  /** 얼음으로 덮는 물 칸 (iceMask와 같음) */
  ice: { x: number; y: number }[];
}

const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

/** 맵을 보고 눈·얼음 조각을 계산 (그리지 않음, 테스트용으로 따로) */
export function snowCover(map: TiledMap): SnowCover {
  const { width: w, height: h } = map;
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const out: SnowCover = { top: [], ground: [], ice: [] };
  // 얼음은 걸을 수 있는 언 물과 같은 칸 (shared ice.ts — 섬을 둘러싼 바다는 얼지 않음)
  const frozen = iceMask(map);
  const snowGround = [EDGE.snowGroundA, EDGE.snowGroundB, EDGE.snowGroundC];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const d = decor[i] ?? 0;
      const g = ground[i] ?? 0;
      if (d === TILE.ROOF) out.top.push({ x, y, frame: EDGE.snowRoof });
      else if (d === TILE.ROOF_EAVE) out.top.push({ x, y, frame: EDGE.snowEave });
      else if (d === TILE.TREE_TOP) out.top.push({ x, y, frame: EDGE.snowTree });
      if (g === TILE.WATER) {
        if (frozen[i]) out.ice.push({ x, y });
      }
      // 장식이 없는 땅에만 (건물·나무 밑은 안 보임). 칸마다 정해진 무늬 셋 중 하나
      else if (SNOWY_GROUND.has(g) && d === 0)
        out.ground.push({ x, y, frame: snowGround[hash(x, y) % snowGround.length]! });
    }
  return out;
}

/**
 * 눈 덮개 그림: RenderTexture 둘에 한 번만 그려 두고 날씨에 따라 보이기·숨기기 (살짝 서서히).
 * depth: 바닥(-3) < 꾸밈 조각(-2) < 땅의 눈·얼음(-1.9) < 반짝임(-1) < 장식 레이어(0) < 지붕의 눈(0.1) < 밭(0.2)
 */
export class WinterView {
  private top: Phaser.GameObjects.RenderTexture | null = null;
  private under: Phaser.GameObjects.RenderTexture | null = null;
  private on = false;

  constructor(
    private scene: Phaser.Scene,
    private map: TiledMap,
    private tileSize: number,
    /** 이 맵의 물이 눈 오는 날 어는지 (바다·동굴은 안 얼음) */
    private freezes: boolean,
    /** 반짝이는 물 (얼면 숨김) */
    private sparkles: Phaser.GameObjects.Image[],
  ) {}

  /** 눈이 오면 true. 처음 켤 때 한 번 그림 */
  show(snowing: boolean) {
    if (snowing === this.on) return;
    this.on = snowing;
    if (snowing && !this.top) this.build();
    for (const rt of [this.top, this.under]) {
      if (!rt) continue;
      this.scene.tweens.killTweensOf(rt);
      this.scene.tweens.add({ targets: rt, alpha: snowing ? 1 : 0, duration: 1200 });
    }
    if (this.freezes) for (const s of this.sparkles) s.setVisible(!snowing);
  }

  private build() {
    const { top, ground, ice } = snowCover(this.map);
    const size = this.tileSize;
    const make = (depth: number) =>
      this.scene.add
        .renderTexture(0, 0, this.map.width * size, this.map.height * size)
        .setOrigin(0)
        .setDepth(depth)
        .setAlpha(0);
    this.under = make(-1.9);
    this.under.beginDraw();
    for (const p of ground) this.under.batchDrawFrame('edges', p.frame, p.x * size, p.y * size);
    if (this.freezes)
      for (const p of ice) this.under.batchDrawFrame('edges', EDGE.ice, p.x * size, p.y * size);
    this.under.endDraw();
    this.top = make(0.1);
    this.top.beginDraw();
    for (const p of top) this.top.batchDrawFrame('edges', p.frame, p.x * size, p.y * size);
    this.top.endDraw();
  }

  destroy() {
    this.top?.destroy();
    this.under?.destroy();
    this.top = this.under = null;
  }
}
