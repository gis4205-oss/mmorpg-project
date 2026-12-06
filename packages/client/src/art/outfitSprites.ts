// 입은 옷대로 캐릭터 스프라이트 시트·애니메이션을 만들어 둠 (옷 조합마다 한 번, 캐시)
// 텍스처 'outfit:<코드>': walk 16칸(4줄 × 4열) + act 8칸(4줄 × 2열) + extra 16칸(4줄 × 4열), 칸은 16×32 — art/character.ts의 drawOutfit
import type Phaser from 'phaser';
import { decodeOutfit, encodeOutfit, outfitFromLook } from '@mmo/shared';
import { CHAR_H, CHAR_W, EXTRA, drawOutfit, type PixelBuf } from './character.ts';
import { motion } from '../ui/motion.ts';

export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;
export type Dir = (typeof DIRECTIONS)[number];

/** 도구 쓰는 동작 길이 (ms). 이 동안은 서 있는 그림으로 덮지 않음 */
export const ACT_MS = 260;

/** 주민 몸짓: 끄덕임 · 기뻐하기 */
export type Gesture = 'nod' | 'cheer';

/** 주민 말에 맞는 몸짓: 느낌표가 있고 묻는 말이 아니면 기뻐하기, 아니면 끄덕임 */
export function gestureFor(text: string): Gesture {
  return /[!♥]/.test(text) && !text.includes('?') ? 'cheer' : 'nod';
}

const texKey = (code: string) => `outfit:${code}`;
export const walkKey = (code: string, dir: string) => `walk:${code}:${dir}`;
export const actKey = (code: string, dir: string) => `act:${code}:${dir}`;
export const idleKey = (code: string, dir: string) => `idle:${code}:${dir}`;
export const gestureKey = (code: string, dir: string, g: Gesture) => `${g}:${code}:${dir}`;
/** 서 있는 그림 (walk 시트에서 그 방향 줄의 첫 칸) */
export const idle = (code: string, dir: Dir) => ({
  key: texKey(code),
  frame: DIRECTIONS.indexOf(dir) * 4,
});

/** 외형 번호의 기본 옷 코드 (옷 정보가 오기 전) */
export const lookCode = (look: number) => encodeOutfit(outfitFromLook(look));

/** walk 칸 0~15, act 칸 16~23, extra 칸 24~39 */
const ACT_BASE = 16;
const EXTRA_BASE = 24;

/**
 * 가만히 서 있기: 숨쉬기 두 번 뒤 눈 깜빡임 (ms). 사람마다 시작 칸을 달리해 함께 숨쉬지 않게.
 * 'stand'는 walk 첫 칸, 나머지는 extra 열
 */
export const IDLE_STEPS: readonly (readonly ['stand' | 'breathe' | 'blink', number])[] = [
  ['stand', 1100],
  ['breathe', 700],
  ['stand', 1100],
  ['breathe', 700],
  ['stand', 400],
  ['blink', 120],
];

/** 이 옷 조합의 텍스처·애니메이션을 준비하고 코드를 돌려줌 (깨진 코드면 외형 0) */
export function ensureOutfit(scene: Phaser.Scene, code: string): string {
  const outfit = decodeOutfit(code);
  const safe = outfit ? code : lookCode(0);
  const key = texKey(safe);
  if (scene.textures.exists(key)) return safe;
  const { walk, act, extra } = drawOutfit(outfit ?? outfitFromLook(0));
  // 한 캔버스에 walk(64×128) · act(32×128) · extra(64×128)를 차례로
  const tex = scene.textures.createCanvas(key, walk.w + act.w + extra.w, walk.h);
  if (!tex) return safe;
  const put = (buf: PixelBuf, x: number) =>
    tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), x, 0);
  put(walk, 0);
  put(act, walk.w);
  put(extra, walk.w + act.w);
  tex.refresh();
  const W = CHAR_W;
  const H = CHAR_H;
  for (let i = 0; i < 16; i++) tex.add(i, 0, (i % 4) * W, Math.floor(i / 4) * H, W, H);
  for (let i = 0; i < 8; i++)
    tex.add(ACT_BASE + i, 0, walk.w + (i % 2) * W, Math.floor(i / 2) * H, W, H);
  for (let i = 0; i < 16; i++)
    tex.add(EXTRA_BASE + i, 0, walk.w + act.w + (i % 4) * W, Math.floor(i / 4) * H, W, H);
  DIRECTIONS.forEach((dir, row) => {
    const stand = row * 4;
    const ex = (col: number) => EXTRA_BASE + row * 4 + col;
    scene.anims.create({
      key: walkKey(safe, dir),
      frames: [0, 1, 2, 3].map((c) => ({ key, frame: row * 4 + c })),
      frameRate: 8,
      repeat: -1,
    });
    scene.anims.create({
      key: actKey(safe, dir),
      frames: [
        { key, frame: ACT_BASE + row * 2, duration: 110 },
        { key, frame: ACT_BASE + row * 2 + 1, duration: ACT_MS - 110 },
      ],
      repeat: 0,
    });
    scene.anims.create({
      key: idleKey(safe, dir),
      frames: IDLE_STEPS.map(([what, duration]) => ({
        key,
        frame: what === 'stand' ? stand : ex(EXTRA[what]),
        duration,
      })),
      repeat: -1,
    });
    scene.anims.create({
      key: gestureKey(safe, dir, 'nod'),
      frames: [
        { key, frame: ex(EXTRA.nod), duration: 170 },
        { key, frame: stand, duration: 130 },
        { key, frame: ex(EXTRA.nod), duration: 170 },
        { key, frame: stand, duration: 80 },
      ],
      repeat: 0,
    });
    scene.anims.create({
      key: gestureKey(safe, dir, 'cheer'),
      frames: [
        { key, frame: ex(EXTRA.cheer), duration: 420 },
        { key, frame: stand, duration: 110 },
        { key, frame: ex(EXTRA.cheer), duration: 380 },
        { key, frame: stand, duration: 80 },
      ],
      repeat: 0,
    });
  });
  return safe;
}

/**
 * 가만히 서 있기 (숨쉬기·깜빡임). 매 프레임 불러도 됨 — 이미 그 애니메이션이면 그대로.
 * 움직임 줄이기 설정이면 서 있는 그림 한 장
 */
export function playIdle(sprite: Phaser.GameObjects.Sprite, code: string, dir: Dir) {
  if (motion.reduced) {
    if (sprite.anims.isPlaying) sprite.anims.stop();
    const stand = idle(code, dir);
    if (sprite.texture.key !== stand.key || sprite.frame.name !== String(stand.frame))
      sprite.setTexture(stand.key, stand.frame);
    return;
  }
  const key = idleKey(code, dir);
  if (sprite.anims.isPlaying && sprite.anims.currentAnim?.key === key) return;
  sprite.anims.play({ key, startFrame: Math.floor(Math.random() * IDLE_STEPS.length) });
}

/** 주민 몸짓 한 번 (끝나면 다시 가만히 서 있기) */
export function playGesture(sprite: Phaser.GameObjects.Sprite, code: string, dir: Dir, g: Gesture) {
  // 움직임 줄이기: 몸짓 없이 그쪽을 보고 서 있기만
  if (motion.reduced) return playIdle(sprite, code, dir);
  const key = gestureKey(code, dir, g);
  sprite.anims.play(key);
  // 끝나면 다시 서 있기. 걷기·다른 몸짓이 끊으면(animationstop) 리스너만 치움
  const done = (anim: Phaser.Animations.Animation) => {
    if (anim.key !== key) return;
    sprite.off('animationcomplete', done).off('animationstop', done);
    if (sprite.active && sprite.anims.currentAnim?.key === key && !sprite.anims.isPlaying)
      playIdle(sprite, code, dir);
  };
  sprite.on('animationcomplete', done).on('animationstop', done);
}
