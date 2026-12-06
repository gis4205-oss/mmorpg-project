// 도구가 닿는 순간 튀는 부스러기 (괭이 흙 · 도끼 나무 조각 · 곡괭이 돌가루 · 낫 풀잎). 그림만 (판정 없음)
// 도구 동작(art/outfitSprites.ts actKey 'act:<옷>:<모양>:<방향>')의 마지막 단계(닿음)에서
import type Phaser from 'phaser';
import type { ToolPose } from '@mmo/shared';
import { motion } from '../ui/motion.ts';
import { actContact } from '../art/character.ts';

/** 부스러기 색 (모양마다 두 색을 번갈아). 없는 모양(물뿌리개·낚싯대·맨손)은 안 튐 */
export const CHIP_COLORS: Partial<Record<ToolPose, readonly [number, number]>> = {
  hoe: [0x8a6040, 0x6a4628],
  axe: [0xd8b070, 0xa07840],
  pick: [0xb8b8c0, 0x80808c],
  sickle: [0x7cc45c, 0x4f9a3f],
};

/** 발 위치에서 도구 머리가 닿는 자리 (방향마다, px) */
export const HIT_OFFSET: Record<string, readonly [number, number]> = {
  down: [0, 5],
  left: [-9, -1],
  right: [9, -1],
  up: [0, -7],
};

const CHIPS = 4;
const POOL = 24;
const CHIP_MS = 300;

/** act 애니메이션 키 → [모양, 방향] (옷 코드 안에 ':'가 있어도 뒤의 두 칸만 봄) */
export function parseActKey(key: string): [string, string] | null {
  if (!key.startsWith('act:')) return null;
  const parts = key.split(':');
  if (parts.length < 4) return null;
  return [parts[parts.length - 2]!, parts[parts.length - 1]!];
}

interface Chip {
  r: Phaser.GameObjects.Rectangle;
  born: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** 이 사람의 도구 동작이 닿을 때 부스러기 (show(): 지금 낼지 — 화면 밖·집 안 등) */
export function attachToolFx(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  show: () => boolean = () => true,
) {
  // 한 번 휘두를 때 한 번만: 닿음 칸에서, 프레임이 느려 그 칸을 건너뛰고 끝나면 끝날 때
  let done = true;
  const hit = (anim: Phaser.Animations.Animation) => {
    if (done) return;
    // 장면이 끝나는 중(스프라이트를 치우며 animationstop)이면 아무것도 안 만듦
    if (!scene.sys.isActive()) return;
    done = true;
    if (motion.reduced) return;
    const parsed = parseActKey(anim.key);
    if (!parsed) return;
    const colors = CHIP_COLORS[parsed[0] as ToolPose];
    const off = HIT_OFFSET[parsed[1]];
    if (!colors || !off || !show()) return;
    const at = hitPoint(sprite, parsed[0] as ToolPose, parsed[1]) ?? [
      sprite.x + off[0],
      sprite.y + sprite.displayHeight * (1 - sprite.originY) - 2.5 + off[1],
    ];
    burst(scene, at[0], at[1], colors, sprite.depth + 0.2);
  };
  sprite.on('animationstart', (anim: Phaser.Animations.Animation) => {
    done = !parseActKey(anim.key);
  });
  sprite.on(
    'animationupdate',
    (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      // 마지막 단계(닿음) = 세 번째 칸
      if (frame.index === 3) hit(anim);
    },
  );
  sprite.on('animationcomplete', hit);
  // 느린 프레임에서 다음 동작이 닿기 전에 끊어도 한 번은 튐
  sprite.on('animationstop', hit);
}

/**
 * 그림 속 도구 머리가 닿는 자리 (월드 좌표). 뒷모습은 몸에 가려 null → 방향별 자리(HIT_OFFSET)
 * 옆모습 그림은 왼쪽을 보고 그렸으므로 오른쪽이면 뒤집음
 */
function hitPoint(
  sprite: Phaser.GameObjects.Sprite,
  pose: ToolPose,
  dir: string,
): readonly [number, number] | null {
  if (dir === 'up') return null;
  const c = actContact(dir === 'down' ? 'front' : 'side', pose);
  if (!c) return null;
  const left = sprite.x - sprite.displayWidth * sprite.originX;
  const top = sprite.y - sprite.displayHeight * sprite.originY;
  const cx = dir === 'right' ? sprite.width - 1 - c[0] : c[0];
  return [left + cx + 0.5, top + c[1] + 0.5];
}

function burst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  colors: readonly [number, number],
  depth: number,
) {
  const pool = chipPool(scene);
  const now = scene.time.now;
  for (let i = 0; i < CHIPS; i++) {
    // 빈 조각만 씀 (모자라면 건너뜀)
    const c = pool.find((it) => !it.r.visible);
    if (!c) return;
    const a = -Math.PI / 2 + (i - (CHIPS - 1) / 2) * 0.7;
    const speed = 22 + (i % 2) * 10;
    c.born = now;
    c.x = x;
    c.y = y;
    c.vx = Math.cos(a) * speed;
    c.vy = Math.sin(a) * speed;
    c.r
      .setFillStyle(colors[i % 2])
      .setPosition(Math.round(x), Math.round(y))
      .setAlpha(1)
      .setDepth(depth)
      .setVisible(true);
  }
}

/** 보이는 조각만: 위로 튀었다가 떨어지며 흐려짐 */
function stepChips(pool: Chip[], now: number) {
  for (const c of pool) {
    if (!c.r.visible) continue;
    const t = (now - c.born) / 1000;
    if (t * 1000 >= CHIP_MS) {
      c.r.setVisible(false);
      continue;
    }
    const g = 160; // 아래로 끌어당김 (px/s²)
    c.r.setPosition(Math.round(c.x + c.vx * t), Math.round(c.y + c.vy * t + 0.5 * g * t * t));
    c.r.setAlpha(1 - (t * 1000) / CHIP_MS);
  }
}

/** 장면마다 조각 묶음 (장면이 끝나면 갱신도 함께 치움) */
function chipPool(scene: Phaser.Scene): Chip[] {
  const key = 'toolFx.chips';
  const had = scene.data.get(key) as Chip[] | undefined;
  if (had && had[0]?.r.active) return had;
  const pool: Chip[] = Array.from({ length: POOL }, () => ({
    r: scene.add.rectangle(0, 0, 1, 1, 0xffffff).setVisible(false),
    born: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  }));
  const tick = () => stepChips(pool, scene.time.now);
  scene.events.on('update', tick);
  scene.events.once('shutdown', () => {
    scene.events.off('update', tick);
    scene.data.remove(key);
  });
  scene.data.set(key, pool);
  return pool;
}
