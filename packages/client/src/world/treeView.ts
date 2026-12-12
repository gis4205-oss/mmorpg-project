// 큰 나무 (docs/ART_STYLE.md 6장): 맵의 나무 밑동(TREE_TRUNK) 칸마다 3칸 폭 그림(trees.png 48×64) 하나를 세움.
// 그림의 깊이는 밑동 칸 아래 끝 → 캐릭터(깊이 = 발 y)가 나무 뒤로 걸어가면 잎에 가려지고, 앞에 서면 나무를 가림.
// 내 캐릭터가 잎 뒤에 있으면 그 나무만 반투명하게. 장식 레이어의 나무 칸(밑동·바로 위 잎)은 굽기 전에 지움 (충돌은 shared 그대로)
import type Phaser from 'phaser';
import { TILE, mapLayer, type Season, type TiledMap } from '@mmo/shared';
import { hash } from './noise.ts';
import { motion } from '../ui/motion.ts';

/** trees.png 한 칸 (scripts/lib/treeArt.mjs의 TREE_W·TREE_H) */
export const TREE_FRAME = { w: 48, h: 64 } as const;
export const TREE_VARIANTS = 4;
/** trees.png 줄 순서 (treeArt.mjs TREE_LOOK_ROWS) */
export const TREE_LOOKS = ['spring', 'summer', 'autumn', 'snow'] as const;
export type TreeLook = (typeof TREE_LOOKS)[number];
/** 마지막 줄 0칸: 나무 그늘 */
export const TREE_SHADOW_FRAME = TREE_LOOKS.length * TREE_VARIANTS;
/** 바람 자세 칸: 계절 줄마다 모양 4 (treeArt.mjs TREE_WIND_ROW_START 5 — 그늘 줄 다음) */
export const TREE_WIND_START = (TREE_LOOKS.length + 1) * TREE_VARIANTS;
export const treeWindFrame = (look: TreeLook, variant: number) =>
  TREE_WIND_START + TREE_LOOKS.indexOf(look) * TREE_VARIANTS + variant;
/** 바람 부는 날 한 번 흔들리는 주기(ms) — 이 중 일부만 바람 자세 (나무마다 때가 다름) */
export const WIND_SWAY_MS = 1400;
const WIND_SHARE = 0.35;
/** 바람 부는 날, 이 시각(ms)에 이 나무가 바람 자세인지 (자리마다 다른 때) */
export function windPose(now: number, x: number, y: number): boolean {
  const phase = hash(x * 5 + 11, y * 3 + 7) % 1000;
  return ((now + phase * 1.7) % WIND_SWAY_MS) / WIND_SWAY_MS < WIND_SHARE;
}
/** 잎 뒤에 있을 때 투명도 */
export const BEHIND_ALPHA = 0.45;

export interface TreeSpot {
  /** 밑동 칸 */
  x: number;
  y: number;
  variant: number;
  /** 바로 위 칸이 나무 윗부분(TREE_TOP)이라 함께 지울 칸 */
  top: boolean;
}

/** 맵의 큰 나무 자리 (장식 레이어의 밑동 칸). 모양은 칸마다 늘 같음 */
export function treeSpots(map: TiledMap): TreeSpot[] {
  const decor = mapLayer(map, 'decor').data ?? [];
  const out: TreeSpot[] = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      if (decor[y * map.width + x] !== TILE.TREE_TRUNK) continue;
      const top = y > 0 && decor[(y - 1) * map.width + x] === TILE.TREE_TOP;
      out.push({ x, y, variant: hash(x * 7 + 3, y * 13 + 5) % TREE_VARIANTS, top });
    }
  return out;
}

/** 계절·날씨에 맞는 그림 줄. 겨울은 눈이 올 때만 눈 덮인 그림, 아니면 늘푸른 잎 */
export function treeLook(season: Season, snowing: boolean): TreeLook {
  if (snowing) return 'snow';
  if (season === 'spring') return 'spring';
  if (season === 'autumn') return 'autumn';
  return 'summer';
}

export const treeFrame = (look: TreeLook, variant: number) =>
  TREE_LOOKS.indexOf(look) * TREE_VARIANTS + variant;

/** 잎 덩어리 반폭 (그림 가운데에서) + 캐릭터 그림 반폭 — 발 중심이 아니라 그림이 잎에 걸치면 뒤로 봄 */
const CANOPY_HALF = 21;
const BODY_HALF = 6;
/** 모양마다 잎이 밑동 가운데에서 왼쪽·오른쪽으로 뻗는 거리 (scripts/lib/treeArt.mjs canopySpan과 같음 — treeView.test가 확인) */
export const CANOPY_SPAN: readonly (readonly [number, number])[] = [
  [20, 20],
  [22, 22],
  [12, 12],
  [20, 22],
];

/**
 * 발 위치 (fx, fy)(월드 px)의 캐릭터가 밑동 칸 (tx, ty) 나무의 잎 뒤에 가려지는지: 캐릭터 그림(발 양옆 6px)이 잎 폭에
 * 걸치고, 밑동보다 위(뒤 — 깊이가 나무보다 작음)이며 잎 높이 안. 밑동 칸 옆에 선 것도 뒤 — 머리가 잎 아래쪽에 들어가므로
 */
export function behindTree(
  fx: number,
  fy: number,
  tx: number,
  ty: number,
  tile: number,
  variant?: number,
): boolean {
  const cx = (tx + 0.5) * tile;
  const bottom = (ty + 1) * tile;
  // 모양을 모르면 예전 반폭 (양쪽 같음)
  const [left, right] = (variant !== undefined && CANOPY_SPAN[variant]) || [
    CANOPY_HALF,
    CANOPY_HALF,
  ];
  const dx = fx - cx;
  const inside = dx < 0 ? -dx < left + BODY_HALF : dx < right + BODY_HALF;
  return inside && fy < bottom - 2 && fy > bottom - TREE_FRAME.h + 2;
}

/** 밑동 가운데 cx·아래 끝 bottom인 나무 그림(48×64)이 화면 view에 조금이라도 걸치는지 */
export function treeOnScreen(
  cx: number,
  bottom: number,
  view: { x: number; y: number; width: number; height: number },
): boolean {
  const half = TREE_FRAME.w / 2;
  return (
    cx + half > view.x &&
    cx - half < view.x + view.width &&
    bottom > view.y &&
    bottom - TREE_FRAME.h < view.y + view.height
  );
}

export class TreeView {
  readonly spots: TreeSpot[];
  private imgs: Phaser.GameObjects.Image[] = [];
  private look: TreeLook | null = null;
  private tile: number;

  constructor(scene: Phaser.Scene, map: TiledMap, tile: number) {
    this.tile = tile;
    this.spots = treeSpots(map);
    for (const s of this.spots) {
      const bottom = (s.y + 1) * tile;
      // 깊이는 밑동 칸 아래 끝보다 조금 위: 바로 아래 칸에 선 사람(발 y = 아래 칸 가운데)은 늘 나무 앞
      this.imgs.push(
        scene.add
          .image((s.x + 0.5) * tile, bottom, 'trees', treeFrame('summer', s.variant))
          .setOrigin(0.5, 1)
          .setDepth(bottom - 2),
      );
    }
  }

  /** 장식 레이어에서 나무 칸을 지움 (굽기 전에) */
  clearTiles(layer: Phaser.Tilemaps.TilemapLayer) {
    for (const s of this.spots) {
      layer.removeTileAt(s.x, s.y);
      if (s.top) layer.removeTileAt(s.x, s.y - 1);
    }
  }

  /** 계절·날씨가 바뀌면 그림 줄을 바꿈 (매 프레임 불러도 바뀔 때만 일함) */
  setLook(look: TreeLook) {
    if (look === this.look) return;
    this.look = look;
    this.imgs.forEach((img, i) => img.setFrame(treeFrame(look, this.spots[i]!.variant)));
  }

  /** 바람 부는 날이면 화면 안 나무의 바깥 잎이 번갈아 흔들림 (움직임 줄이기면 안 흔들림) */
  setWind(on: boolean) {
    this.wind = on && !motion.reduced;
  }
  private wind = false;
  private windNow = 0;

  /** 바람 시각 (ms) — update 전에 */
  tickWind(now: number) {
    this.windNow = now;
  }

  /**
   * 매 프레임: 화면(view, 카메라 worldView) 밖 나무는 그리지 않고, 내 발 위치 (fx, fy) 뒤의 나무만 반투명하게 (부드럽게 바뀜).
   * Phaser 3.90의 그림은 카메라 밖이라고 저절로 빠지지 않음 — 휴대폰에서 맵 전체 나무를 매번 그리지 않게
   */
  update(
    fx: number,
    fy: number,
    delta: number,
    view: { x: number; y: number; width: number; height: number },
  ) {
    const k = Math.min(1, delta / 90);
    const t = this.tile;
    // 카메라 영역은 지난 프레임 것이라 가장자리 나무가 한 프레임 늦게 나타나지 않게 한 칸 넓게
    const m = t;
    const wide = {
      x: view.x - m,
      y: view.y - m,
      width: view.width + m * 2,
      height: view.height + m * 2,
    };
    for (let i = 0; i < this.imgs.length; i++) {
      const img = this.imgs[i]!;
      const s = this.spots[i]!;
      const cx = (s.x + 0.5) * t;
      const bottom = (s.y + 1) * t;
      const onScreen = treeOnScreen(cx, bottom, wide);
      if (img.visible !== onScreen) img.setVisible(onScreen);
      if (!onScreen) continue;
      // 바람: 바뀔 때만 칸을 바꿈
      const look = this.look ?? 'summer';
      const frame =
        this.wind && windPose(this.windNow, s.x, s.y)
          ? treeWindFrame(look, s.variant)
          : treeFrame(look, s.variant);
      // 칸 이름은 실행 중 숫자 (타입은 string) — 바뀔 때만 바꿈
      if (String(img.frame.name) !== String(frame)) img.setFrame(frame);
      // 멀리 있는 나무는 계산하지 않음 (투명도가 이미 1이면)
      const near = Math.abs(fx - cx) < 34 && Math.abs(fy - bottom) < 70;
      if (!near && img.alpha === 1) continue;
      const want = near && behindTree(fx, fy, s.x, s.y, t, s.variant) ? BEHIND_ALPHA : 1;
      const a = img.alpha + (want - img.alpha) * k;
      img.setAlpha(Math.abs(a - want) < 0.02 ? want : a);
    }
  }

  destroy() {
    for (const img of this.imgs) img.destroy();
    this.imgs = [];
  }
}
