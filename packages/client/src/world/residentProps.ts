// 주민 일과 소품 (그림만): 손에 든 바구니·책·등불·빗자루, 앉을 때 접이 의자.
// 하는 일은 shared residentActivity (시간대·날씨), 서 있는 모양(앉기·낚싯대 드리움·물 주기)은 world/spawnView.ts rest
import type Phaser from 'phaser';
import type { ResidentActivity } from '@mmo/shared';
import {
  CHAR_H,
  CHAR_W,
  EXTRA,
  EXTRA_COLS,
  SIT_DROP,
  WALK_COLS,
  WALK_CYCLE,
} from '../art/character.ts';
import { ACT_BASE, EXTRA_BASE, type Dir } from '../art/outfitSprites.ts';
import {
  PROP_GRIP,
  STOOL_TOP,
  STOOL_W,
  drawHeldProp,
  drawStool,
  type HeldProp,
} from '../art/residentPropArt.ts';

/** 손에 드는 하는 일 → 소품 (낚싯대·물뿌리개는 도구 동작 그림, 앉기는 의자) */
export function heldProp(a: ResidentActivity | null): HeldProp | null {
  return a === 'basket' || a === 'book' || a === 'lantern' || a === 'broom' ? a : null;
}

/**
 * 그 칸에서 소품을 드는 손의 자리 (사람 그림 [x, y], 오른쪽을 볼 때는 뒤집힌 그림 기준).
 * 정면은 오른손(그림 오른쪽 팔), 옆모습은 앞팔. 뒷모습·기뻐하기·도구 동작은 null (소품 숨김)
 */
export function handPoint(frame: number, dir: Dir): readonly [number, number] | null {
  if (dir === 'up') return null;
  let s = 0;
  let dy = 0;
  if (frame < EXTRA_BASE) {
    // 걷기: 윗몸이 오르내리고(body) 팔이 앞뒤로(s) — art/character.ts WALK_CYCLE
    const step = WALK_CYCLE[frame % WALK_COLS]!;
    s = step.s;
    dy = step.body;
  } else if (frame < ACT_BASE) {
    const col = (frame - EXTRA_BASE) % EXTRA_COLS;
    if (col === EXTRA.cheer) return null;
    if (col === EXTRA.breathe) dy = 1;
    if (col === EXTRA.sit) dy = SIT_DROP;
  } else return null;
  // 정면: 오른팔(12칸) 손은 어깨 줄(16 + s) + 5 / 옆모습: 팔 칸 7 + s, 손은 21줄
  if (dir === 'down') return [12, 21 + s + dy];
  const x = 7 + s;
  return [dir === 'right' ? CHAR_W - 1 - x : x, 21 + dy];
}

interface PropImages {
  held: Phaser.GameObjects.Image | null;
  stool: Phaser.GameObjects.Image | null;
}

const DATA_KEY = 'residentProps';

/** 이 주민의 소품을 지금 하는 일·그림 칸에 맞춤 (매 프레임) */
export function placeResidentProps(
  scene: Phaser.Scene,
  spr: Phaser.GameObjects.Sprite,
  activity: ResidentActivity | null,
  walking: boolean,
  /** 일과 칸의 발 자리 (의자는 깡충 뛰어도 바닥에) */
  foot?: { x: number; y: number },
) {
  let st = spr.getData(DATA_KEY) as PropImages | undefined;
  if (!st) {
    const made: PropImages = { held: null, stool: null };
    st = made;
    spr.setData(DATA_KEY, made);
    // 주민이 사라지면 소품도 (destroy는 데이터를 먼저 지우므로 여기서 들고 있음)
    spr.once('destroy', () => {
      made.held?.destroy();
      made.stool?.destroy();
    });
  }
  const left = spr.x - CHAR_W * spr.originX;
  const top = spr.y - CHAR_H * spr.originY;
  // 손에 든 것
  const kind = heldProp(activity);
  const dir = frameDir(spr);
  const hand = kind && spr.visible ? handPoint(Number(spr.frame.name), dir) : null;
  if (!kind || !hand) {
    st.held?.setVisible(false);
  } else {
    const key = propTexture(scene, kind);
    if (!st.held) st.held = scene.add.image(0, 0, key).setOrigin(0, 0);
    else if (st.held.texture.key !== key) st.held.setTexture(key);
    const img = st.held;
    const flip = dir === 'right';
    const [gx, gy] = PROP_GRIP[kind];
    const gripX = flip ? img.width - 1 - gx : gx;
    img
      .setFlipX(flip)
      .setPosition(Math.round(left) + hand[0] - gripX, Math.round(top) + hand[1] - gy)
      .setVisible(true);
    const depth = spr.depth + 0.01;
    if (img.depth !== depth) img.setDepth(depth);
  }
  // 앉는 접이 의자: 일과 자리에 있는 동안 (일어나서 인사해도 의자는 그대로)
  if (activity !== 'sit' || walking || !spr.visible) {
    st.stool?.setVisible(false);
  } else {
    const key = stoolTexture(scene);
    if (!st.stool) st.stool = scene.add.image(0, 0, key).setOrigin(0, 0);
    const img = st.stool;
    // 사람 그림 맨 윗줄 = 발 자리 − CHAR_H (주민 스프라이트는 아래 끝이 발 자리)
    const fx = foot ? foot.x - CHAR_W / 2 : left;
    const fy = foot ? foot.y - CHAR_H : top;
    img
      .setPosition(Math.round(fx) + Math.floor((CHAR_W - STOOL_W) / 2), Math.round(fy) + STOOL_TOP)
      .setVisible(true);
    const depth = spr.depth - 0.02;
    if (img.depth !== depth) img.setDepth(depth);
  }
}

/** 스프라이트 그림 칸의 줄 → 보는 쪽 (오른쪽 줄은 그림이 이미 뒤집혀 있음) */
function frameDir(spr: Phaser.GameObjects.Sprite): Dir {
  const f = Number(spr.frame.name);
  const dirs: readonly Dir[] = ['down', 'left', 'right', 'up'];
  if (f < EXTRA_BASE) return dirs[Math.floor(f / WALK_COLS)] ?? 'down';
  if (f < ACT_BASE) return dirs[Math.floor((f - EXTRA_BASE) / EXTRA_COLS)] ?? 'down';
  return 'down';
}

function propTexture(scene: Phaser.Scene, kind: HeldProp): string {
  const key = `resident-prop:${kind}`;
  if (!scene.textures.exists(key)) put(scene, key, drawHeldProp(kind));
  return key;
}

function stoolTexture(scene: Phaser.Scene): string {
  const key = 'resident-stool';
  if (!scene.textures.exists(key)) put(scene, key, drawStool());
  return key;
}

function put(
  scene: Phaser.Scene,
  key: string,
  buf: { w: number; h: number; data: Uint8ClampedArray },
) {
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
}
