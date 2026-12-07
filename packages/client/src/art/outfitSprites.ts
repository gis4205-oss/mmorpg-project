// 입은 옷대로 캐릭터 스프라이트 시트·애니메이션을 만들어 둠 (옷 조합마다 한 번, 캐시)
// 텍스처 'outfit:<코드>': walk 16칸(4줄 × 4열) + act 84칸(4줄 × 도구 모양 7 × 3단계) + extra 16칸(4줄 × 4열), 칸은 16×32 — art/character.ts의 drawOutfit
import type Phaser from 'phaser';
import {
  TOOL_POSES,
  decodeOutfit,
  encodeOutfit,
  outfitFromLook,
  type Outfit,
  type ToolPose,
} from '@mmo/shared';
import {
  ACT_COLS,
  ACT_PHASE_MS,
  CHAR_H,
  CHAR_W,
  EXTRA,
  EXTRA_COLS,
  WALK_COLS,
  WALK_CYCLE,
  drawOutfit,
  type PixelBuf,
  type Wear,
} from './character.ts';
import { motion } from '../ui/motion.ts';

export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;
export type Dir = (typeof DIRECTIONS)[number];

/** 도구 쓰는 동작 길이 (ms). 이 동안은 서 있는 그림으로 덮지 않음 */
export const ACT_MS = ACT_PHASE_MS.reduce((a, b) => a + b, 0);

/** 주민 몸짓: 끄덕임 · 기뻐하기 */
export type Gesture = 'nod' | 'cheer';

/** 주민 말에 맞는 몸짓: 느낌표가 있고 묻는 말이 아니면 기뻐하기, 아니면 끄덕임 */
export function gestureFor(text: string): Gesture {
  return /[!♥]/.test(text) && !text.includes('?') ? 'cheer' : 'nod';
}

const texKey = (code: string) => `outfit:${code}`;
export const walkKey = (code: string, dir: string) => `walk:${code}:${dir}`;
/** 도구 쓰는 동작 (도구 모양마다 — shared toolPose) */
export const actKey = (code: string, dir: string, pose: ToolPose) => `act:${code}:${pose}:${dir}`;
export const idleKey = (code: string, dir: string) => `idle:${code}:${dir}`;
export const gestureKey = (code: string, dir: string, g: Gesture) => `${g}:${code}:${dir}`;
/** 서 있는 그림 (walk 시트에서 그 방향 줄의 첫 칸) */
export const idle = (code: string, dir: Dir) => ({
  key: texKey(code),
  frame: DIRECTIONS.indexOf(dir) * WALK_COLS,
});

/** 외형 번호의 기본 옷 코드 (옷 정보가 오기 전) */
export const lookCode = (look: number) => encodeOutfit(outfitFromLook(look));

/** walk 칸 0~ (방향마다 WALK_COLS칸), extra 칸 그다음 (방향마다 EXTRA_COLS칸), act 칸 그다음 (방향마다 ACT_COLS칸) */
export const EXTRA_BASE = WALK_COLS * 4;
export const ACT_BASE = EXTRA_BASE + EXTRA_COLS * 4;

/** 앉은 그림 (주민 일과 — 접이 의자) */
export const sitFrame = (code: string, dir: Dir) => ({
  key: texKey(code),
  frame: EXTRA_BASE + DIRECTIONS.indexOf(dir) * EXTRA_COLS + EXTRA.sit,
});

/** 도구 동작 한 칸 (모양·단계) — 낚싯대를 드리운 채 가만히 등 */
export const actFrame = (code: string, dir: Dir, pose: ToolPose, phase: number) => ({
  key: texKey(code),
  frame: ACT_BASE + DIRECTIONS.indexOf(dir) * ACT_COLS + TOOL_POSES.indexOf(pose) * 3 + phase,
});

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

/**
 * 지금 덧입는 것 (눈 오는 날 바깥이면 목도리). 한 화면에 한 맵만 보이므로 모든 옷에 같이 —
 * 바뀌면 지금 쓰는 옷 텍스처만 그때그때 다시 그림 (syncOutfitWear, 프레임·애니메이션 키는 그대로)
 */
let wearing: Wear = {};
/** 만든 옷 텍스처 키 → 옷과 그때 그린 목도리 상태 */
const made = new Map<string, { outfit: Outfit; scarf: boolean }>();

/** 옷 한 벌을 캔버스에: walk · act · extra를 차례로 */
function paint(tex: Phaser.Textures.CanvasTexture, outfit: Outfit, key: string) {
  made.set(key, { outfit, scarf: !!wearing.scarf });
  const { walk, act, extra } = drawOutfit(outfit, wearing);
  const put = (buf: PixelBuf, x: number) =>
    tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), x, 0);
  put(walk, 0);
  put(act, walk.w);
  put(extra, walk.w + act.w);
  tex.refresh();
}

/** 덧입는 것을 바꿈 (그리기는 syncOutfitWear가 쓰는 옷만) */
export function setOutfitWear(wear: Wear) {
  wearing = { ...wear };
}

/** 이 옷 텍스처(키 'outfit:<코드>')를 지금 덧입는 것에 맞춤 — 같으면 아무것도 안 함. 다시 그렸으면 true */
export function syncOutfitWear(scene: Phaser.Scene, key: string): boolean {
  const m = made.get(key);
  if (!m || m.scarf === !!wearing.scarf) return false;
  // 텍스처를 누가 지웠으면 잊음 (캔버스 텍스처만 다시 그릴 수 있음)
  const tex = scene.textures.exists(key)
    ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture)
    : null;
  if (!tex || !('context' in tex)) {
    made.delete(key);
    return false;
  }
  paint(tex, m.outfit, key);
  return true;
}

/** 이 옷 조합의 텍스처·애니메이션을 준비하고 코드를 돌려줌 (깨진 코드면 외형 0) */
export function ensureOutfit(scene: Phaser.Scene, code: string): string {
  const outfit = decodeOutfit(code);
  const safe = outfit ? code : lookCode(0);
  const key = texKey(safe);
  if (scene.textures.exists(key)) {
    syncOutfitWear(scene, key);
    return safe;
  }
  const dress = outfit ?? outfitFromLook(0);
  // 한 캔버스에 walk(128×128) · act(336×128) · extra(80×128)를 차례로
  const tex = scene.textures.createCanvas(
    key,
    CHAR_W * (WALK_COLS + ACT_COLS + EXTRA_COLS),
    CHAR_H * DIRECTIONS.length,
  );
  if (!tex) return safe;
  paint(tex, dress, key);
  const walk = { w: CHAR_W * WALK_COLS };
  const act = { w: CHAR_W * ACT_COLS };
  const W = CHAR_W;
  const H = CHAR_H;
  for (let i = 0; i < WALK_COLS * 4; i++)
    tex.add(i, 0, (i % WALK_COLS) * W, Math.floor(i / WALK_COLS) * H, W, H);
  for (let i = 0; i < ACT_COLS * 4; i++)
    tex.add(ACT_BASE + i, 0, walk.w + (i % ACT_COLS) * W, Math.floor(i / ACT_COLS) * H, W, H);
  for (let i = 0; i < EXTRA_COLS * 4; i++)
    tex.add(
      EXTRA_BASE + i,
      0,
      walk.w + act.w + (i % EXTRA_COLS) * W,
      Math.floor(i / EXTRA_COLS) * H,
      W,
      H,
    );
  DIRECTIONS.forEach((dir, row) => {
    const stand = row * WALK_COLS;
    const ex = (col: number) => EXTRA_BASE + row * EXTRA_COLS + col;
    scene.anims.create({
      key: walkKey(safe, dir),
      // 8칸을 초당 16칸 — 한 바퀴(두 걸음) 0.5초는 예전 4칸과 같음
      frames: WALK_CYCLE.map((_, c) => ({ key, frame: row * WALK_COLS + c })),
      frameRate: 16,
      repeat: -1,
    });
    TOOL_POSES.forEach((pose, pi) =>
      scene.anims.create({
        key: actKey(safe, dir, pose),
        frames: ACT_PHASE_MS.map((duration, phase) => ({
          key,
          frame: ACT_BASE + row * ACT_COLS + pi * 3 + phase,
          duration,
        })),
        repeat: 0,
      }),
    );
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
    // 프레임 이름은 숫자로 등록됨 (같은 칸이면 다시 정하지 않음)
    if (sprite.texture.key !== stand.key || String(sprite.frame.name) !== String(stand.frame))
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
