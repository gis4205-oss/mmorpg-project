// 눈 오는 날 (shared weather.ts의 'snow'): 지붕·처마·나무 꼭대기에 쌓인 눈, 땅을 덮은 눈, 얼어붙은 연못.
// 맵 파일은 그대로 두고 바닥·장식 레이어를 보고 자동으로 계산 (mapDressing.ts와 같은 방식) → 어느 맵이든 같은 규칙.
// 지붕·나무·얼음 그림은 edges.png의 눈·얼음 칸 (scripts/lib/mapArt.mjs의 buildEdgeSheet).
// 땅의 눈은 칸 그림을 붙이지 않고 픽셀마다 계산한 눈 더미 (칸마다 같은 무늬를 붙이면 화면 전체가
// 하얀 바둑판·지글지글한 무늬가 되어 오류처럼 보여서): 풀밭은 큰 눈 더미 사이로 풀이 보이고, 길·광장은 눈송이만
import type Phaser from 'phaser';
import { iceMask, mapLayer, type TiledMap } from '@mmo/shared';
import { EDGE, TILE } from './mapDressing.ts';
import { rand01, valueNoise } from './noise.ts';
import { KIND } from './groundPaint.ts';

/** 눈이 쌓이는 땅 (밭흙·물은 빼고. 밭흙은 작물이 덮고, 물은 얼음) */
const SNOWY_GROUND = new Set<number>([TILE.GRASS, TILE.GRASS_FLOWERS, TILE.GRASS_TUFT, TILE.SAND]);
/** 사람이 다니는 바닥: 눈송이만 (길 모양이 그대로 보이게) */
const TRODDEN = new Set<number>([TILE.PATH, TILE.PLAZA]);

/** 땅의 눈 한 픽셀 */
export const SNOW_PX = { none: 0, snow: 1, shade: 2, light: 3 } as const;
/** 눈 더미 문턱: 눈 양(snowAmount)이 이보다 많으면 눈, SNOW_RIM만큼 아래까지는 둘레(점점이 그늘) */
export const SNOW_EDGE = 0.47;
const SNOW_RIM = 0.035;
/** 길·광장(그리고 눈 더미 사이 풀밭)에 눈송이가 앉는 비율 */
const FLAKE_RATE = 0.03;

/** 눈 색 (scripts/lib/palette.mjs snow·snowShade·snowLight와 같음) */
const SNOW_RGB: Record<number, readonly [number, number, number]> = {
  [SNOW_PX.snow]: [0xf4, 0xf8, 0xfc],
  [SNOW_PX.shade]: [0xcf, 0xdb, 0xe8],
  [SNOW_PX.light]: [0xff, 0xff, 0xff],
};

export interface SnowCover {
  /** 장식 레이어 바로 위 (지붕·처마·나무 꼭대기) */
  top: { x: number; y: number; frame: number }[];
  /** 얼음으로 덮는 물 칸 (iceMask와 같음) */
  ice: { x: number; y: number }[];
}

/**
 * 이 픽셀(맵 픽셀 좌표, 칸 16px)의 눈 양 0~1: 몇 칸 크기의 큰 덩어리 + 한 칸 크기의 굴곡 + 작은 들쭉날쭉.
 * 맵마다 늘 같음
 */
export function snowAmount(px: number, py: number): number {
  return (
    valueNoise(px, py, 88, 1) * 0.6 +
    valueNoise(px, py, 20, 2) * 0.3 +
    valueNoise(px, py, 5, 3) * 0.1
  );
}

/** 맵을 보고 지붕·나무의 눈 모자와 얼음 칸을 계산 (그리지 않음, 테스트용으로 따로) */
export function snowCover(map: TiledMap): SnowCover {
  const { width: w, height: h } = map;
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const out: SnowCover = { top: [], ice: [] };
  // 얼음은 걸을 수 있는 언 물과 같은 칸 (shared ice.ts — 섬을 둘러싼 바다는 얼지 않음)
  const frozen = iceMask(map);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const d = decor[i] ?? 0;
      if (d === TILE.ROOF) out.top.push({ x, y, frame: EDGE.snowRoof });
      else if (d === TILE.ROOF_EAVE) out.top.push({ x, y, frame: EDGE.snowEave });
      // 큰 나무(밑동 바로 위 잎 칸)는 treeView.ts가 눈 덮인 그림으로 바꿈 — 따로 놓인 잎 칸만
      else if (d === TILE.TREE_TOP && decor[i + w] !== TILE.TREE_TRUNK)
        out.top.push({ x, y, frame: EDGE.snowTree });
      if ((ground[i] ?? 0) === TILE.WATER && frozen[i]) out.ice.push({ x, y });
    }
  return out;
}

/**
 * 땅의 눈 픽셀 (맵 크기 × tileSize, 한 줄씩 SNOW_PX 값). 장식 밑도 계산함 (표지판·가로등처럼 비치는
 * 장식 둘레만 초록 네모로 남지 않게 — 벽·지붕은 어차피 위에 그려짐).
 * kinds(땅 칠하기 groundPaint.ts의 픽셀 종류)가 있으면 칸 대신 칠한 픽셀을 따름 — 구불구불한 길 가장자리·둥근 물가와 맞게
 */
export function snowGroundPixels(map: TiledMap, tileSize: number, kinds?: Uint8Array): Uint8Array {
  const { width: w, height: h } = map;
  const ground = mapLayer(map, 'ground').data ?? [];
  const W = w * tileSize;
  const H = h * tileSize;
  const out = new Uint8Array(W * H);
  // 픽셀마다 0 눈 없음 · 1 눈이 쌓이는 땅 · 2 사람이 다니는 바닥(눈송이만)
  const cls = new Uint8Array(W * H);
  const usePaint = !!kinds && kinds.length === W * H;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      if (usePaint) {
        const k = kinds[i];
        cls[i] =
          k === KIND.grass || k === KIND.sand ? 1 : k === KIND.path || k === KIND.plaza ? 2 : 0;
      } else {
        const g = ground[Math.floor(py / tileSize) * w + Math.floor(px / tileSize)] ?? 0;
        cls[i] = SNOWY_GROUND.has(g) ? 1 : TRODDEN.has(g) ? 2 : 0;
      }
    }
  // 눈 양은 눈이 쌓이는 픽셀만 한 번씩 미리 (아래쪽 가장자리 판정에 바로 아래 픽셀도 쓰므로 — 휴대폰에서 두 번 계산하지 않게)
  const amount = new Float32Array(W * H).fill(-1);
  for (let i = 0; i < W * H; i++)
    if (cls[i] === 1) amount[i] = snowAmount(i % W, Math.floor(i / W));
  const amountAt = (px: number, py: number) => {
    const a = py < H ? amount[py * W + px]! : -1;
    return a >= 0 ? a : snowAmount(px, py);
  };
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const c = cls[py * W + px];
      if (!c) continue;
      let v: number = SNOW_PX.none;
      if (c === 2) {
        // 길·광장: 흩어진 눈송이
        if (rand01(px, py, 9) < FLAKE_RATE) v = SNOW_PX.snow;
      } else {
        const a = amount[py * W + px]!;
        if (a > SNOW_EDGE) {
          const r = rand01(px, py, 11);
          v = r < 0.012 ? SNOW_PX.light : r < 0.03 ? SNOW_PX.shade : SNOW_PX.snow;
          // 더미 아래쪽 가장자리는 그늘 (바로 아래가 눈이 아님)
          if (amountAt(px, py + 1) <= SNOW_EDGE) v = SNOW_PX.shade;
        } else if (a > SNOW_EDGE - SNOW_RIM && (px + py) % 2 === 0) v = SNOW_PX.shade;
        else if (rand01(px, py, 13) < FLAKE_RATE) v = SNOW_PX.snow;
      }
      out[py * W + px] = v;
    }
  return out;
}

/**
 * 땅의 눈 픽셀(snowGroundPixels, 한 줄 W)에서 이 자리가 눈 더미 안쪽인지: 그 픽셀과 위아래·양옆이 모두 눈
 * (풀밭의 흩어진 눈송이·더미 둘레 점점이 그늘은 아님 — 발자국이 찍히는 곳)
 */
export function snowHeapAt(px: Uint8Array, W: number, x: number, y: number): boolean {
  const H = px.length / W;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 1 || iy < 1 || ix >= W - 1 || iy >= H - 1) return false;
  const i = iy * W + ix;
  return (
    px[i] !== SNOW_PX.none &&
    px[i - 1] !== SNOW_PX.none &&
    px[i + 1] !== SNOW_PX.none &&
    px[i - W] !== SNOW_PX.none &&
    px[i + W] !== SNOW_PX.none
  );
}

/** 맵마다 계산해 둔 땅의 눈 픽셀 (같은 맵에 다시 들어오면 다시 계산하지 않음 — 휴대폰에서 수십 ms) */
const pixelCache = new Map<TiledMap, { kinds: Uint8Array | undefined; px: Uint8Array }>();
const PIXEL_CACHE_MAX = 6;
function cachedGroundPixels(map: TiledMap, tileSize: number, kinds?: Uint8Array): Uint8Array {
  const hit = pixelCache.get(map);
  if (
    hit &&
    hit.kinds === kinds &&
    hit.px.length === map.width * map.height * tileSize * tileSize
  ) {
    // 최근에 쓴 것을 뒤로 (오래 안 쓴 것부터 버림)
    pixelCache.delete(map);
    pixelCache.set(map, hit);
    return hit.px;
  }
  const px = snowGroundPixels(map, tileSize, kinds);
  pixelCache.delete(map);
  pixelCache.set(map, { kinds, px });
  while (pixelCache.size > PIXEL_CACHE_MAX) pixelCache.delete(pixelCache.keys().next().value!);
  return px;
}

/** 지금까지 만든 땅의 눈 텍스처 수 (키가 겹치지 않게) */
let groundKeySeq = 0;

/**
 * 눈 덮개 그림: 처음 켤 때 한 번만 그려 두고 날씨에 따라 보이기·숨기기 (살짝 서서히).
 * depth: 바닥(-3) < 꾸밈 조각(-2) < 땅의 눈(-1.9) < 얼음(-1.89) < 반짝임(-1) < 장식 레이어(0) < 지붕의 눈(0.1) < 밭(0.2)
 */
export class WinterView {
  private top: Phaser.GameObjects.RenderTexture | null = null;
  private under: Phaser.GameObjects.RenderTexture | null = null;
  private groundImg: Phaser.GameObjects.Image | null = null;
  private groundKey = '';
  private on = false;
  /** 눈 덮개를 그렸는지 (지붕 눈 조각이 없는 맵은 top이 없어도 다시 그리지 않게) */
  private built = false;
  /** 땅 칠하기의 픽셀 종류 (칠한 맵이면 준비된 뒤 받음 — 땅의 눈을 칠한 경계에 맞춤) */
  private paintKinds: Uint8Array | undefined;
  /** 그린 땅의 눈 픽셀 (발자국이 찍히는 곳 — snowyAt) */
  private groundPx: Uint8Array | null = null;

  constructor(
    private scene: Phaser.Scene,
    private map: TiledMap,
    private tileSize: number,
    /** 이 맵의 물이 눈 오는 날 어는지 (바다·동굴은 안 얼음) */
    private freezes: boolean,
    /** 반짝이는 물 (얼면 숨김) */
    private sparkles: Phaser.GameObjects.Image[],
  ) {}

  /** 지금 눈이 오는지 (show로 받은 값) */
  get snowing() {
    return this.on;
  }

  /** 이 자리(월드 px)에 눈이 쌓였는지 (눈 더미 안쪽 — 흩어진 눈송이·둘레 그늘은 아님) */
  snowyAt(x: number, y: number): boolean {
    const px = this.groundPx;
    return !!px && snowHeapAt(px, this.map.width * this.tileSize, x, y);
  }

  /** 땅 칠하기가 준비되면 (이미 눈을 그렸으면 다음에 다시 그릴 때부터) */
  usePaintedGround(kinds: Uint8Array) {
    this.paintKinds = kinds;
  }

  /** 눈이 오면 true. 처음 켤 때 한 번 그림 */
  show(snowing: boolean) {
    if (snowing === this.on) return;
    this.on = snowing;
    if (snowing && !this.built) this.build();
    for (const o of [this.groundImg, this.top, this.under]) {
      if (!o) continue;
      this.scene.tweens.killTweensOf(o);
      this.scene.tweens.add({ targets: o, alpha: snowing ? 1 : 0, duration: 1200 });
    }
    if (this.freezes) for (const s of this.sparkles) s.setVisible(!snowing);
  }

  private build() {
    this.built = true;
    const { top, ice } = snowCover(this.map);
    const size = this.tileSize;
    const W = this.map.width * size;
    const H = this.map.height * size;
    // 땅의 눈: 캔버스 텍스처 하나에 픽셀로 한 번
    this.groundKey = `snow_ground_${++groundKeySeq}`;
    const tex = this.scene.textures.createCanvas(this.groundKey, W, H);
    if (tex) {
      const ctx = tex.getContext();
      const img = ctx.createImageData(W, H);
      const px = cachedGroundPixels(this.map, size, this.paintKinds);
      this.groundPx = px;
      for (let i = 0; i < px.length; i++) {
        const rgb = SNOW_RGB[px[i]!];
        if (!rgb) continue;
        img.data[i * 4] = rgb[0];
        img.data[i * 4 + 1] = rgb[1];
        img.data[i * 4 + 2] = rgb[2];
        img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      tex.refresh();
      this.groundImg = this.scene.add
        .image(0, 0, this.groundKey)
        .setOrigin(0)
        .setDepth(-1.9)
        .setAlpha(0);
    }
    const make = (depth: number) =>
      this.scene.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(depth).setAlpha(0);
    // 얼음: 어는 맵에 언 물이 있을 때만 (빈 맵 크기 텍스처를 만들지 않게)
    if (this.freezes && ice.length) {
      this.under = make(-1.89);
      this.under.beginDraw();
      for (const p of ice) this.under.batchDrawFrame('edges', EDGE.ice, p.x * size, p.y * size);
      this.under.endDraw();
    }
    // 지붕·처마·따로 놓인 잎의 눈: 조각이 있을 때만 (숲처럼 큰 나무뿐인 맵은 treeView가 눈 덮인 그림으로)
    if (top.length) {
      this.top = make(0.1);
      this.top.beginDraw();
      for (const p of top) this.top.batchDrawFrame('edges', p.frame, p.x * size, p.y * size);
      this.top.endDraw();
    }
  }

  destroy() {
    this.top?.destroy();
    this.under?.destroy();
    this.groundImg?.destroy();
    if (this.groundKey && this.scene.textures.exists(this.groundKey))
      this.scene.textures.remove(this.groundKey);
    this.top = this.under = this.groundImg = null;
    this.groundPx = null;
    this.groundKey = '';
    this.built = false;
  }
}
