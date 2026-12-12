// 캐릭터 발밑: 그림자(키 큰 그림이 땅에 붙어 보이게)·걸음마다 흙먼지·내 발소리. 그림·소리만 (판정 없음)
// 그림자는 사람(나·다른 사람·주민·상점 NPC) 발밑, 깊이는 그 사람 바로 아래 (scenes/WorldScene.place)
import type Phaser from 'phaser';
import { audio } from '../audio/engine.ts';
import { motion } from '../ui/motion.ts';
import { WALK_STEP_COLS } from '../art/character.ts';
import { TILE, mapLayer, type TiledMap } from '@mmo/shared';
import { GROUND_HEX } from './groundPaint.ts';

export const SHADOW_KEY = 'char-shadow';
/** 그림자 가운데: 발 위치에서 아래로 px (16×32 그림 발밑은 발 위치 + 2.5px) */
export const SHADOW_DY = 1;
/** 그림자 깊이: 그 사람(깊이 = 발 y) 바로 아래 */
export const SHADOW_DEPTH = -0.5;

/** 12×4 픽셀 타원 — 가운데가 조금 더 진함 (ART_STYLE 1장 그림자보다 조금 진하게 — 키 큰 그림이 땅에 붙어 보이게) */
const SHADOW_ROWS: readonly (readonly [number, number, number])[] = [
  // [시작 x, 폭, 알파]
  [3, 6, 0.2],
  [1, 10, 0.3],
  [1, 10, 0.3],
  [3, 6, 0.2],
];

/** 그림자 픽셀 (RGBA, 12×4) — 테스트에서도 씀 */
export function shadowPixels(): Uint8ClampedArray {
  const w = 12;
  const out = new Uint8ClampedArray(w * SHADOW_ROWS.length * 4);
  SHADOW_ROWS.forEach(([x0, n, a], y) => {
    for (let x = x0; x < x0 + n; x++) out[(y * w + x) * 4 + 3] = Math.round(a * 255);
  });
  // 가운데 네 칸은 조금 더 진하게
  for (const y of [1, 2])
    for (let x = 4; x < 8; x++) out[(y * w + x) * 4 + 3] = Math.round(0.38 * 255);
  return out;
}

function ensureShadow(scene: Phaser.Scene) {
  if (scene.textures.exists(SHADOW_KEY)) return;
  const tex = scene.textures.createCanvas(SHADOW_KEY, 12, SHADOW_ROWS.length);
  if (!tex) return;
  tex.context.putImageData(
    new ImageData(new Uint8ClampedArray(shadowPixels()), 12, SHADOW_ROWS.length),
    0,
    0,
  );
  tex.refresh();
}

/** 발 위치 (x, y)에 그림자를 놓음 (sprite를 주면 place()가 따라 옮김) */
export function addShadow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  sprite?: Phaser.GameObjects.Sprite,
): Phaser.GameObjects.Image {
  ensureShadow(scene);
  const img = scene.add
    .image(Math.round(x), Math.round(y) + SHADOW_DY, SHADOW_KEY)
    .setDepth(y + SHADOW_DEPTH);
  sprite?.setData('shadow', img);
  return img;
}

/** 그림자를 발 위치로 (매 프레임 부름 — 바뀔 때만 깊이를 다시 정함) */
export function placeShadow(sprite: Phaser.GameObjects.Sprite, x: number, y: number) {
  const sh = sprite.getData('shadow') as Phaser.GameObjects.Image | undefined;
  if (!sh) return;
  sh.setPosition(Math.round(x), Math.round(y) + SHADOW_DY);
  const depth = y + SHADOW_DEPTH;
  if (sh.depth !== depth) sh.setDepth(depth);
  if (sh.visible !== sprite.visible) sh.setVisible(sprite.visible);
  if (sh.alpha !== sprite.alpha) sh.setAlpha(sprite.alpha);
}

// ── 걸음: 흙먼지 + 발소리 ──

/** 발밑이 화면 안인지 (흙먼지가 움직이는 만큼 여유) */
export function feetOnScreen(
  view: { x: number; y: number; width: number; height: number },
  sprite: Phaser.GameObjects.Sprite,
): boolean {
  const fx = sprite.x;
  const fy = sprite.y + sprite.displayHeight * (1 - sprite.originY);
  const m = 4;
  return (
    fx > view.x - m &&
    fx < view.x + view.width + m &&
    fy > view.y - m &&
    fy < view.y + view.height + m
  );
}

/** 흙먼지 조각 (돌려 씀 — 걸을 때마다 새로 만들지 않음) */
const DUST_POOL = 24;
const DUST_MS = 320;

/** 발밑 땅 종류 — 걸음 조각의 색·모양이 다름 */
export type DustKind = 'dirt' | 'grass' | 'stone' | 'sand';
const hex = (h: string) => parseInt(h.slice(1), 16);
/** 땅 종류마다 조각: 색 두 가지(번갈아)·조각 수·떠오르는 높이(px)·옆으로 퍼지는 거리(px) */
export const DUST_LOOK: Record<
  DustKind,
  { colors: readonly [number, number]; count: number; rise: number; spread: number }
> = {
  // 흙길: 밝은 흙가루가 살짝 피어오름
  dirt: {
    colors: [hex(GROUND_HEX.path[3]), hex(GROUND_HEX.path[4])],
    count: 2,
    rise: 2,
    spread: 2,
  },
  // 풀밭: 짙은 풀잎 조각이 옆으로 튐 (거의 안 뜸)
  grass: {
    colors: [hex(GROUND_HEX.grass[0]), hex(GROUND_HEX.grass[1])],
    count: 2,
    rise: 1,
    spread: 3,
  },
  // 돌바닥: 짧은 점 하나만 (먼지가 거의 없음)
  stone: {
    colors: [hex(GROUND_HEX.stone[3]), hex(GROUND_HEX.stone[2])],
    count: 1,
    rise: 0,
    spread: 1,
  },
  // 모래: 옅은 모래가 조금 더 높이
  sand: {
    colors: [hex(GROUND_HEX.sand[3]), hex(GROUND_HEX.sand[2])],
    count: 2,
    rise: 3,
    spread: 2,
  },
};

/** 맵의 바닥 칸 → 걸음 조각 종류 (바닥 칸이 없거나 모르는 칸은 흙) */
export function dustKindAt(
  map: TiledMap | undefined,
  x: number,
  y: number,
  tile: number,
): DustKind {
  if (!map) return 'dirt';
  const tx = Math.floor(x / tile);
  const ty = Math.floor(y / tile);
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 'dirt';
  const gid = mapLayer(map, 'ground').data?.[ty * map.width + tx];
  switch (gid) {
    case TILE.GRASS:
    case TILE.GRASS_FLOWERS:
    case TILE.GRASS_TUFT:
      return 'grass';
    case TILE.PLAZA:
      return 'stone';
    case TILE.SAND:
      return 'sand';
    default:
      return 'dirt';
  }
}

export interface StepOpts {
  /** 발소리 (나만) */
  sound: boolean;
  /** 지금 흙먼지를 낼지 (집 안·멀리 있는 사람은 안 냄) */
  dust: () => boolean;
  /** 발소리 종류: 'step' 바깥 · 'stepWood' 집 안 나무 바닥 */
  floor: () => 'step' | 'stepWood';
  /** 발밑 땅 종류 (발 위치 월드 px). 없으면 흙 */
  ground?: (x: number, y: number) => DustKind;
}

/** 걷기 애니메이션의 발 디딤 칸(art/character.ts WALK_STEP_COLS — 왼발·오른발)에서 흙먼지·발소리 */
export function attachSteps(scene: Phaser.Scene, sprite: Phaser.GameObjects.Sprite, o: StepOpts) {
  sprite.on(
    'animationupdate',
    (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      // frame.index는 1부터
      const col = frame.index - 1;
      if (!anim.key.startsWith('walk:') || !WALK_STEP_COLS.includes(col)) return;
      if (o.sound) audio.play(o.floor());
      if (!motion.reduced && o.dust()) {
        const bottom = sprite.y + sprite.displayHeight * (1 - sprite.originY);
        const kind = o.ground?.(sprite.x, bottom - 2) ?? 'dirt';
        puff(scene, sprite, col === WALK_STEP_COLS[0] ? -1 : 1, kind);
      }
    },
  );
}

/** 흙먼지 조각 하나 (태어난 시각·시작 자리·날아갈 쪽) */
interface Dust {
  r: Phaser.GameObjects.Rectangle;
  born: number;
  x: number;
  y: number;
  side: number;
  rise: number;
  spread: number;
}

interface DustPool {
  items: Dust[];
}

function puff(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  side: number,
  kind: DustKind,
) {
  const pool = dustPool(scene);
  const look = DUST_LOOK[kind];
  // 발밑 (그림 아래 끝) 옆
  const bottom = sprite.y + sprite.displayHeight * (1 - sprite.originY);
  const now = scene.time.now;
  for (let i = 0; i < look.count; i++) {
    // 빈 조각만 씀 — 모자라면 이번 흙먼지는 건너뜀 (그려지는 중인 조각을 덮어쓰지 않음)
    const d = pool.items.find((it) => !it.r.visible);
    if (!d) return;
    d.born = now;
    d.x = Math.round(sprite.x + side * (2 + i * 2));
    d.y = Math.round(bottom - 1 - i);
    d.side = side;
    d.rise = look.rise;
    d.spread = look.spread;
    d.r
      .setFillStyle(look.colors[i % 2]!)
      .setPosition(d.x, d.y)
      .setAlpha(0.75)
      .setVisible(true)
      .setDepth(sprite.depth + 0.1);
  }
}

/** 보이는 조각만 움직이고 흐리게 (트윈·배열을 새로 만들지 않음) */
function stepDust(pool: DustPool, now: number) {
  for (const d of pool.items) {
    if (!d.r.visible) continue;
    const t = (now - d.born) / DUST_MS;
    if (t >= 1) {
      d.r.setVisible(false);
      continue;
    }
    const k = 1 - (1 - t) * (1 - t); // 처음에 빠르고 끝에 느리게
    d.r.setPosition(Math.round(d.x + d.side * d.spread * k), Math.round(d.y - d.rise * k));
    d.r.setAlpha(0.75 * (1 - t));
  }
}

/** 장면마다 흙먼지 조각 묶음 (장면이 끝나면 조각과 갱신이 함께 사라짐) */
function dustPool(scene: Phaser.Scene): DustPool {
  const key = 'footFx.dust';
  let pool = scene.data.get(key) as DustPool | undefined;
  if (pool && pool.items[0]?.r.active) return pool;
  const made: DustPool = {
    items: Array.from({ length: DUST_POOL }, (_, i) => ({
      // 큰 조각·작은 조각을 번갈아
      r: scene.add.rectangle(0, 0, i % 2 ? 1 : 2, 1, DUST_LOOK.dirt.colors[0]).setVisible(false),
      born: 0,
      x: 0,
      y: 0,
      side: 1,
      rise: 2,
      spread: 2,
    })),
  };
  pool = made;
  const tick = () => stepDust(made, scene.time.now);
  scene.events.on('update', tick);
  scene.events.once('shutdown', () => {
    scene.events.off('update', tick);
    scene.data.remove(key);
  });
  scene.data.set(key, pool);
  return pool;
}
