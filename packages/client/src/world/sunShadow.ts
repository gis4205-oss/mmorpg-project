// 해 그림자 (빛과 그림자): 큰 나무·큰 소품 밑에 해를 따라 움직이는 땅 그림자 (그림만, 서버 바뀜 없음).
// 해는 06시에 동쪽(오른쪽)에서 떠 18시에 서쪽(왼쪽)으로 짐 → 아침 그림자는 왼쪽으로 길게, 한낮은 짧게 발밑에, 저녁은 오른쪽으로 길게.
// 맑은 날 또렷, 바람 부는 날 조금 옅게, 비·눈 오는 날은 거의 없음, 밤·집·동굴 안은 없음.
// 소품 그림에 그려 둔 발밑 그림자(propArt groundShadow·treeArt drawShadow)는 그대로 두고 그 위에 얹음 — 한낮엔 거의 겹침.
// 매 프레임 불러도 해 자리(0.25시간 단위)·날씨가 바뀔 때만 일함. 화면 밖 그림자는 숨김.
// 그림자 모양은 물체 모양을 닮게 (SHADOW_SHAPES): 나무는 가는 줄기 그림자 끝에 둥근 잎 그림자, 가로등·안내판·우체통은 가는 기둥 끝에 작은 머리,
// 게시판은 두 기둥 끝에 넓은 판, 나머지는 타원. 그림은 밑동(왼쪽)→끝(오른쪽)으로 그려 두고 해가 오른쪽에 있으면 뒤집음
import type Phaser from 'phaser';
import { DAY_START_HOUR, NIGHT_START_HOUR, type Weather } from '@mmo/shared';
import type { TreeSpot } from './treeView.ts';
import { PROP, type PropSpot } from './propView.ts';

/** 해가 떠 있는 시각 (게임 시) — HUD 하루 시계와 같은 낮 (06~20시) */
export const SUN_RISE = DAY_START_HOUR;
export const SUN_SET = NIGHT_START_HOUR;
/** 그림자 가장 진할 때 (맑은 날 한낮 무렵) */
export const SUN_SHADOW_ALPHA = 0.4;
/** 날씨마다 진하기 배율 */
const WEATHER_K: Record<Weather, number> = { sunny: 1, wind: 0.75, rain: 0.12, snow: 0.25 };
/** 그림자 그림 크기 (늘여 씀) */
const TEX_W = 48;
const TEX_H = 12;
const KEY = 'sun-shadow';

/** 그림자 모양 */
export type ShadowShape = 'blob' | 'tree' | 'pole' | 'board';
export const SHADOW_SHAPES: readonly ShadowShape[] = ['blob', 'tree', 'pole', 'board'];
/** 해 방향(dirX)이 이보다 작으면 한낮 — 모양 그림자 대신 타원 */
export const NOON_DIR = 0.3;
const keyOf = (shape: ShadowShape) => (shape === 'blob' ? KEY : `${KEY}-${shape}`);

/** 타원 (cx, cy 가운데, rx·ry 반지름 — 그림 칸 0~1 비율) 안에서 0~1 (가운데 1, 가장자리 0) */
function ellipse(u: number, v: number, cx: number, cy: number, rx: number, ry: number) {
  const d = Math.hypot((u - cx) / rx, (v - cy) / ry);
  return d > 1 ? 0 : 1 - d;
}

/**
 * 그림자 모양의 진하기 0~1 (u = 밑동 0 → 끝 1, v = 위 0 ~ 아래 1). 가운데 진하고 가장자리는 점찍기로 옅어지게 (ensureTexture)
 */
export function shadowDensity(shape: ShadowShape, u: number, v: number): number {
  switch (shape) {
    case 'tree':
      // 밑동 둘레 작은 타원 + 가는 줄기 띠 + 끝쪽 큰 잎 그림자
      return Math.max(
        ellipse(u, v, 0.1, 0.5, 0.1, 0.42),
        u < 0.5 && Math.abs(v - 0.5) < 0.14 ? 0.8 : 0,
        ellipse(u, v, 0.7, 0.5, 0.3, 0.5),
      );
    case 'pole':
      // 가는 기둥 + 끝의 작은 머리 (가로등 등·안내판·우체통)
      return Math.max(
        ellipse(u, v, 0.06, 0.5, 0.06, 0.4),
        u < 0.82 && Math.abs(v - 0.5) < 0.12 ? 0.8 : 0,
        ellipse(u, v, 0.86, 0.5, 0.14, 0.42),
      );
    case 'board':
      // 두 기둥 + 넓은 판
      return Math.max(
        u < 0.45 && (Math.abs(v - 0.25) < 0.1 || Math.abs(v - 0.75) < 0.1) ? 0.8 : 0,
        u >= 0.4 && u < 0.96 && Math.abs(v - 0.5) < 0.46 ? 0.75 : 0,
      );
    default:
      return ellipse(u, v, 0.5, 0.5, 0.5, 0.5);
  }
}
/** 바닥 장식(scatter -1.95)·땅의 눈(-1.9)·얼음(-1.89) 위, 눈 발자국(-1.88)·소품(깊이 = 발 y) 아래 */
const DEPTH = -1.885;

export interface SunCast {
  /** 그림자가 뻗는 쪽 (-1 왼쪽 ~ 1 오른쪽) */
  dirX: number;
  /** 키 1px당 그림자 길이 (px) */
  stretch: number;
  /** 0이면 그림자 없음 */
  alpha: number;
}

/** 게임 시각(소수 시)·날씨 → 그림자 방향·길이·진하기. indoor면 없음 */
export function sunCast(hour: number, weather: Weather | undefined, indoor = false): SunCast {
  const t = (hour - SUN_RISE) / (SUN_SET - SUN_RISE);
  if (indoor || t <= 0 || t >= 1) return { dirX: 0, stretch: 0, alpha: 0 };
  const elev = Math.sin(Math.PI * t);
  // 해 뜰 녘·질 녘엔 빨리 옅어짐 (빛이 약함)
  const fade = Math.min(1, elev * 4);
  const k = WEATHER_K[weather ?? 'sunny'] ?? 1;
  return {
    dirX: Math.round(-Math.cos(Math.PI * t) * 20) / 20,
    stretch: Math.round(Math.min(1.4, 0.18 + (1 - elev) * 1.3) * 20) / 20,
    alpha: Math.round(SUN_SHADOW_ALPHA * fade * k * 50) / 50,
  };
}

export interface ShadowCaster {
  /** 밑동·발 가운데 (월드 px) */
  x: number;
  y: number;
  /** 그림자 폭 (px, 밑동·소품 너비) */
  w: number;
  /** 키 (px) — 그림자 길이 */
  h: number;
  /** 그림자 모양 (없으면 타원) */
  shape?: ShadowShape;
}

export class SunShadows {
  private imgs: Phaser.GameObjects.Image[] = [];
  private casters: ShadowCaster[];
  private key = '';

  constructor(scene: Phaser.Scene, casters: ShadowCaster[]) {
    for (const shape of SHADOW_SHAPES) ensureTexture(scene, shape);
    this.casters = casters;
    for (const c of casters)
      this.imgs.push(
        scene.add
          .image(c.x, c.y, keyOf(c.shape ?? 'blob'))
          .setDepth(DEPTH)
          .setVisible(false)
          .setAlpha(0),
      );
  }

  /** 매 프레임: 해 자리가 바뀌면 다시 놓고, 화면 밖은 숨김 */
  update(cast: SunCast, view: { x: number; y: number; width: number; height: number }) {
    const key = `${cast.dirX}|${cast.stretch}|${cast.alpha}`;
    if (key !== this.key) {
      this.key = key;
      // 해가 거의 머리 위면(방향이 바뀌는 한낮) 모양 그림자 대신 타원 — 비대칭 그림이 뒤집혀 튀지 않게
      const overhead = Math.abs(cast.dirX) < NOON_DIR;
      this.casters.forEach((c, i) => {
        const img = this.imgs[i]!;
        const tex = keyOf(overhead ? 'blob' : (c.shape ?? 'blob'));
        if (img.texture.key !== tex) img.setTexture(tex);
        const len = c.h * cast.stretch;
        // 밑동에서 dirX 쪽으로 뻗는 타원: 가운데는 밑동에서 len/2, 폭은 밑동 폭 + 길이
        const w = c.w + len * Math.abs(cast.dirX);
        // 그림은 밑동이 왼쪽 — 해가 왼쪽에 있어 그림자가 오른쪽으로 뻗을 때 그대로, 왼쪽으로 뻗으면 뒤집음
        img
          .setFlipX(cast.dirX < 0)
          .setPosition(Math.round(c.x + (cast.dirX * len) / 2), c.y - 1)
          .setScale(w / TEX_W, Math.min(12, Math.max(5, c.w * 0.55)) / TEX_H)
          .setAlpha(cast.alpha);
      });
    }
    if (cast.alpha <= 0) {
      for (const img of this.imgs) if (img.visible) img.setVisible(false);
      return;
    }
    // 카메라 영역은 지난 프레임 것이라 가장자리에서 한 프레임 늦지 않게 조금만 넓게
    const m = 8;
    for (const img of this.imgs) {
      const hw = img.displayWidth / 2;
      const hh = img.displayHeight / 2;
      const on =
        img.x + hw > view.x - m &&
        img.x - hw < view.x + view.width + m &&
        img.y + hh > view.y - m &&
        img.y - hh < view.y + view.height + m;
      if (img.visible !== on) img.setVisible(on);
    }
  }

  destroy() {
    for (const img of this.imgs) img.destroy();
    this.imgs = [];
  }
}

/** 그림자 그림 (가운데 진하고 가장자리 점찍기로 옅어짐) — 색은 건물 그늘과 같은 차가운 보라 */
function ensureTexture(scene: Phaser.Scene, shape: ShadowShape) {
  const key = keyOf(shape);
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, TEX_W, TEX_H);
  if (!tex) return;
  const img = tex.context.createImageData(TEX_W, TEX_H);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < TEX_H; y++)
    for (let x = 0; x < TEX_W; x++) {
      const k = shadowDensity(shape, (x + 0.5) / TEX_W, (y + 0.5) / TEX_H);
      if (k <= 0) continue;
      // 진한 곳 1, 가장자리 0.7 → 점찍기로 반은 비움
      const a = k > 0.4 ? 1 : (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 < k / 0.4 ? 0.7 : 0;
      if (!a) continue;
      const i = (y * TEX_W + x) * 4;
      img.data[i] = 40;
      img.data[i + 1] = 24;
      img.data[i + 2] = 58;
      img.data[i + 3] = Math.round(a * 255);
    }
  tex.context.putImageData(img, 0, 0);
  tex.refresh();
}

/** 큰 소품 그림 칸마다 그림자 폭·키 (px, props2.png 32×48 칸 안의 그림 크기) */
const PROP_CAST: Record<number, { w: number; h: number; shape?: ShadowShape }> = {
  [PROP.lamp]: { w: 6, h: 40, shape: 'pole' },
  [PROP.sign]: { w: 8, h: 18, shape: 'pole' },
  [PROP.board]: { w: 16, h: 26, shape: 'board' },
  [PROP.mailbox]: { w: 6, h: 18, shape: 'pole' },
  [PROP.flowerPot]: { w: 10, h: 12 },
  [PROP.bush]: { w: 14, h: 14 },
  [PROP.bushFlowers]: { w: 14, h: 14 },
  [PROP.barrel]: { w: 10, h: 14 },
  [PROP.crates]: { w: 14, h: 16 },
  [PROP.stump]: { w: 12, h: 8 },
  [PROP.well]: { w: 26, h: 30 },
  [PROP.logPile]: { w: 26, h: 14 },
  [PROP.boulder]: { w: 26, h: 18 },
  [PROP.planter]: { w: 26, h: 14 },
  [PROP.planterWinter]: { w: 26, h: 14 },
  [PROP.hay]: { w: 26, h: 16 },
};
/** 큰 나무: 밑동에서 잎 그늘 폭·키 */
export const TREE_CAST = { w: 18, h: 56, shape: 'tree' } as const;

/** 맵의 큰 나무·큰 소품 → 그림자 드리우는 것 (밑동 가운데, 칸 아래 끝에서 3px 위) */
export function shadowCasters(trees: TreeSpot[], props: PropSpot[], tile: number): ShadowCaster[] {
  const out: ShadowCaster[] = trees.map((s) => ({
    x: (s.x + 0.5) * tile,
    y: (s.y + 1) * tile - 3,
    ...TREE_CAST,
  }));
  for (const p of props) {
    const c = PROP_CAST[p.frame];
    if (c) out.push({ x: (p.x + p.w / 2) * tile, y: (p.y + 1) * tile - 3, ...c });
  }
  return out;
}
