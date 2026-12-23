// 땅 장식 (docs/ART_STYLE.md 6장): 빈 풀밭 칸(해변은 모래 칸도) 몇 개마다 들꽃·고사리·버섯·조약돌·낙엽 같은 작은 그림(scatter.png 16×16)을 흩뿌림.
// 지나갈 수 있고 맵 파일은 그대로 — 바닥·장식 레이어를 보고 칸마다 정해진 대로(같은 맵은 늘 같은 자리) 계산.
// 계절마다 그림이 바뀜 (봄 들꽃, 가을 낙엽·버섯, 겨울 눈 덮인 풀). Blitter 하나로 그려 가벼움
import type Phaser from 'phaser';
import { TILE, mapLayer, type Season, type TiledMap } from '@mmo/shared';
import { hash, rand01 } from './noise.ts';

/** scatter.png 칸 번호 (scripts/lib/propArt.mjs buildScatter 순서) */
export const SCATTER = {
  fern: 0,
  redMushroom: 1,
  brownMushroom: 2,
  pebbles: 3,
  whiteFlowers: 4,
  yellowFlowers: 5,
  purpleFlowers: 6,
  clover: 7,
  leavesA: 8,
  leavesB: 9,
  twig: 10,
  mossStone: 11,
  snowTuft: 12,
  dandelion: 13,
  pinkFlowers: 14,
  tuft: 15,
  shell: 16,
  starfish: 17,
  driftwood: 18,
  conch: 19,
  sandPebbles: 20,
} as const;
export const SCATTER_FRAMES = 24;

/** 모래 칸에 고를 그림 (계절과 상관없음) */
export const SAND_SET: readonly number[] = [
  SCATTER.shell,
  SCATTER.starfish,
  SCATTER.driftwood,
  SCATTER.conch,
  SCATTER.sandPebbles,
  SCATTER.shell,
  SCATTER.sandPebbles,
  SCATTER.conch,
];

/** 계절마다 고를 그림 (같은 칸은 늘 같은 순번 → 계절이 바뀌면 그 순번의 다른 그림) */
export const SCATTER_SETS: Record<Season, readonly number[]> = {
  spring: [
    SCATTER.whiteFlowers,
    SCATTER.yellowFlowers,
    SCATTER.pinkFlowers,
    SCATTER.dandelion,
    SCATTER.clover,
    SCATTER.fern,
    SCATTER.pebbles,
    SCATTER.tuft,
  ],
  summer: [
    SCATTER.fern,
    SCATTER.yellowFlowers,
    SCATTER.purpleFlowers,
    SCATTER.whiteFlowers,
    SCATTER.clover,
    SCATTER.tuft,
    SCATTER.pebbles,
    SCATTER.mossStone,
  ],
  autumn: [
    SCATTER.leavesA,
    SCATTER.leavesB,
    SCATTER.brownMushroom,
    SCATTER.leavesA,
    SCATTER.redMushroom,
    SCATTER.fern,
    SCATTER.twig,
    SCATTER.pebbles,
  ],
  winter: [
    SCATTER.snowTuft,
    SCATTER.snowTuft,
    SCATTER.pebbles,
    SCATTER.twig,
    SCATTER.mossStone,
    SCATTER.snowTuft,
    SCATTER.tuft,
    SCATTER.pebbles,
  ],
};

/** 흩뿌리지 않는 맵: 집 안·동굴, 내 섬(꾸미기를 놓는 땅이라 비워 둠) */
export const UNSCATTERED_MAPS: readonly string[] = [
  'house',
  'cave',
  'cave2',
  'cave3',
  'farm',
  'shops',
];
/** 숲 맵은 더 빽빽하게 */
const DENSE_MAPS: readonly string[] = ['forest', 'deep_forest', 'marsh'];
export const SCATTER_RATE = 0.1;
export const SCATTER_RATE_DENSE = 0.17;
/** 모래에도 흩뿌리는 맵 (조개·불가사리·떠밀려 온 나무)과 그 비율 */
const SANDY_MAPS: readonly string[] = ['beach'];
export const SCATTER_RATE_SAND = 0.07;

export interface ScatterSpot {
  /** 그림 왼쪽 위 (월드 px) */
  px: number;
  py: number;
  /** SCATTER_SETS(모래면 SAND_SET) 안 순번 */
  pick: number;
  /** 모래 칸 (계절과 상관없는 해변 그림) */
  sand: boolean;
}

const GRASS = new Set<number>([TILE.GRASS, TILE.GRASS_FLOWERS]);

/**
 * 맵의 땅 장식 자리: 장식이 없는 풀밭 칸 중 일부. 키 큰 풀 칸(GRASS_TUFT — mapLife.ts)·채집 지점·처음 서는 자리는 뺌.
 * 칸 안에서 몇 px씩 비껴 놓아 줄 맞춘 티가 나지 않게
 */
export function scatterSpots(map: TiledMap, mapId: string, tile: number): ScatterSpot[] {
  if (UNSCATTERED_MAPS.includes(mapId)) return [];
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const objects = map.layers.find((l) => l.type === 'objectgroup')?.objects ?? [];
  const busy = new Set<number>();
  for (const o of objects) {
    if (o.type !== 'gather' && o.name !== 'spawn') continue;
    busy.add(Math.floor(o.y / tile) * map.width + Math.floor(o.x / tile));
  }
  const rate = DENSE_MAPS.includes(mapId) ? SCATTER_RATE_DENSE : SCATTER_RATE;
  const sandy = SANDY_MAPS.includes(mapId);
  const out: ScatterSpot[] = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x;
      const sand = sandy && ground[i] === TILE.SAND;
      if ((!GRASS.has(ground[i] ?? 0) && !sand) || (decor[i] ?? 0) !== 0 || busy.has(i)) continue;
      if (rand01(x, y, 61) >= (sand ? SCATTER_RATE_SAND : rate)) continue;
      const h = hash(x * 11 + 3, y * 17 + 9);
      out.push({
        px: x * tile + ((h % 7) - 3),
        py: y * tile + ((Math.floor(h / 7) % 5) - 3),
        pick: Math.floor(h / 35) % 8,
        sand,
      });
    }
  return out;
}

export const scatterFrame = (pick: number, season: Season, sand = false) => {
  const set = sand ? SAND_SET : SCATTER_SETS[season];
  return set[pick % set.length]!;
};

export class ScatterView {
  readonly spots: ScatterSpot[];
  private blitter: Phaser.GameObjects.Blitter | null = null;
  private bobs: Phaser.GameObjects.Bob[] = [];
  private season: Season | null = null;
  private tile: number;
  /** 마지막으로 보이기를 정한 화면 (칸 단위) — 한 칸 넘게 움직였을 때만 다시 정함 */
  private lastView = '';

  constructor(scene: Phaser.Scene, map: TiledMap, mapId: string, tile: number) {
    this.tile = tile;
    this.spots = scatterSpots(map, mapId, tile);
    if (!this.spots.length) return;
    // 바닥 꾸밈(-2)·땅의 눈(-1.9) 사이: 눈 오는 날은 눈이 덮음
    this.blitter = scene.add.blitter(0, 0, 'scatter').setDepth(-1.95);
    for (const s of this.spots) this.bobs.push(this.blitter.create(s.px, s.py, 0));
  }

  /** 계절이 바뀌면 그림을 바꿈 (매 프레임 불러도 바뀔 때만 일함) */
  setSeason(season: Season) {
    if (season === this.season || !this.blitter) return;
    this.season = season;
    this.bobs.forEach((b, i) => {
      const s = this.spots[i]!;
      b.setFrame(scatterFrame(s.pick, season, s.sand));
    });
  }

  /**
   * 화면 밖 장식은 숨김: Phaser 3.90 Blitter는 카메라 밖 Bob도 매 프레임 그리므로 (보이는 것만 renderList에 듦).
   * 화면이 한 칸 넘게 움직였을 때만 다시 정함 (가장자리 두 칸 넉넉히)
   */
  update(view: { x: number; y: number; width: number; height: number }) {
    if (!this.blitter) return;
    const t = this.tile;
    const key = `${Math.floor(view.x / t)},${Math.floor(view.y / t)},${Math.ceil(view.width / t)},${Math.ceil(view.height / t)}`;
    if (key === this.lastView) return;
    this.lastView = key;
    const x0 = view.x - t * 2;
    const y0 = view.y - t * 2;
    const x1 = view.x + view.width + t * 2;
    const y1 = view.y + view.height + t * 2;
    for (let i = 0; i < this.bobs.length; i++) {
      const s = this.spots[i]!;
      const on = s.px + t > x0 && s.px < x1 && s.py + t > y0 && s.py < y1;
      const b = this.bobs[i]!;
      if (b.visible !== on) b.setVisible(on);
    }
  }

  destroy() {
    this.blitter?.destroy();
    this.blitter = null;
    this.bobs = [];
  }
}
