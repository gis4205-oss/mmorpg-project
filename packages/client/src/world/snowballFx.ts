// 눈싸움 그림 (shared snowball.ts): 서버가 알려 준 눈덩이가 포물선으로 날아가 부서짐.
// 사람이 맞으면 "퍽!"·하얗게 번쩍·잠깐 머리에 눈이 묻음. 판정은 서버 — 여기는 그림·소리만
import type Phaser from 'phaser';
import { SNOWBALL_FACE_MS, TILE_SIZE, type SnowThrownMessage } from '@mmo/shared';
import { audio } from '../audio/engine.ts';
import { motion } from '../ui/motion.ts';
import { floatText, splash } from './effects.ts';

/** 던지는 손 높이 (발 위치에서 위로 px — 16×32 그림에서 머리 옆으로 든 손) */
const HAND = 19;
/** 맞는 높이 (가슴쯤 — 16×32 캐릭터 그림의 발밑에서 위로 px) */
const BODY = 14;
/** 그림 맨 위에서 머리끝까지 (art/character.ts: 머리카락은 3줄부터) */
const HAIR_TOP = 3;
/** 한 칸 나는 시간 */
const MS_PER_TILE = 55;

export interface SnowballHost {
  scene: Phaser.Scene;
  /** 세션 → 지금 그려진 캐릭터 (나 포함) */
  spriteOf(session: string): Phaser.GameObjects.Sprite | undefined;
  /** 던지는 동작 (다른 사람만 — 나는 누를 때 바로) */
  throwPose(session: string): void;
  mySession(): string | undefined;
  rumble(): void;
}

export function playSnowball(host: SnowballHost, m: SnowThrownMessage) {
  const { scene } = host;
  if (m.session !== host.mySession()) host.throwPose(m.session);
  audio.play('toss');
  const dist = Math.hypot(m.toX - m.x, m.toY - m.y);
  const duration = Math.max(120, (dist / TILE_SIZE) * MS_PER_TILE);
  const endLift = m.hit ? BODY : 2;
  const ball = scene.add.circle(m.x, m.y - HAND, 2.5, 0xf6faff).setStrokeStyle(1, 0xa9bfd6);
  ball.setDepth(m.y + 20);
  const arc = motion.reduced ? 0 : Math.min(6, 2 + dist / 20);
  const k = { t: 0 };
  scene.tweens.add({
    targets: k,
    t: 1,
    duration,
    onUpdate: () => {
      const x = m.x + (m.toX - m.x) * k.t;
      const ground = m.y + (m.toY - m.y) * k.t;
      const lift = HAND + (endLift - HAND) * k.t + Math.sin(Math.PI * k.t) * arc;
      ball.setPosition(x, ground - lift).setDepth(ground + 20);
    },
    onComplete: () => {
      ball.destroy();
      land(host, m);
    },
  });
}

function land(host: SnowballHost, m: SnowThrownMessage) {
  const { scene } = host;
  const target = m.hit ? host.spriteOf(m.hit) : undefined;
  audio.play('splat');
  if (!target) {
    splash(scene, m.toX, m.toY - 2, 0xf4f8ff);
    return;
  }
  const feetY = target.y + target.displayHeight * (1 - target.originY);
  splash(scene, target.x, feetY - BODY, 0xf4f8ff);
  // 머리 옆 (이름표·위 안내 글과 겹치지 않게)
  floatText(scene, target.x + 16, feetY - 2, '퍽!', '#e8f4ff');
  // 하얗게 번쩍 (눈이 터짐)
  target.setTintFill(0xffffff);
  scene.time.delayedCall(70, () => target.active && target.clearTint());
  if (m.hit === host.mySession()) host.rumble();
  snowOnHead(scene, target);
}

/** 머리 꼭대기에 작은 눈 덩어리가 잠깐 얹혀 따라다님 (흰 덩이 + 아래 푸른 그늘 — 밝은 머리색에도 보이게) */
function snowOnHead(scene: Phaser.Scene, target: Phaser.GameObjects.Sprite) {
  const bits = (
    [
      [0, 1.5, 6, 1, 0xa9bfd6],
      [0, 0, 6, 2, 0xf6faff],
      [0, -1.5, 3, 1, 0xf6faff],
    ] as const
  ).map(([dx, dy, w, h, color]) => ({
    dx,
    dy,
    obj: scene.add.rectangle(0, 0, w, h, color),
  }));
  const top = () => target.y - target.displayHeight * target.originY + HAIR_TOP;
  const follow = () => {
    if (!target.active) return stop();
    for (const b of bits)
      b.obj.setPosition(target.x + b.dx, top() + b.dy).setDepth(target.depth + 1);
  };
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    scene.events.off('postupdate', follow);
    scene.events.off('shutdown', stop);
    for (const b of bits) b.obj.destroy();
  };
  follow();
  scene.events.on('postupdate', follow);
  scene.time.delayedCall(SNOWBALL_FACE_MS, () => {
    scene.tweens.add({
      targets: bits.map((b) => b.obj),
      alpha: 0,
      duration: 300,
      onComplete: stop,
    });
  });
  scene.events.once('shutdown', stop);
}
