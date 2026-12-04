// 행동이 먹혔다는 것을 눈으로 보여 주는 짧은 효과 (농장 칸·꾸미기가 바뀔 때)
import Phaser from 'phaser';
import { motion } from '../ui/motion.ts';
import { WORLD_FONT, WORLD_STROKE, worldTextSize, textResolution } from './worldText.ts';

/** 살짝 커졌다 돌아오기 (새로 생기거나 바뀐 그림) */
export function pop(scene: Phaser.Scene, img: Phaser.GameObjects.Image) {
  scene.tweens.killTweensOf(img);
  if (motion.reduced) {
    img.setScale(1);
    return;
  }
  img.setScale(1.35);
  scene.tweens.add({ targets: img, scale: 1, duration: 220, ease: 'Back.Out' });
}

/** 물방울 몇 개가 튀었다 사라지기 (물주기, 흰색이면 눈 가루) */
export function splash(scene: Phaser.Scene, cx: number, cy: number, color = 0x9fdcff) {
  if (motion.reduced) return;
  for (const [dx, dy] of [
    [-4, -2],
    [3, -4],
    [1, 2],
    [-2, 4],
  ] as const) {
    const drop = scene.add
      .rectangle(cx + dx, cy + dy, 2, 2, color)
      .setDepth(cy + 50)
      .setAlpha(0.95);
    scene.tweens.add({
      targets: drop,
      y: drop.y - 5,
      alpha: 0,
      duration: 380,
      ease: 'Quad.Out',
      onComplete: () => drop.destroy(),
    });
  }
}

/**
 * 칸 위로 짧은 글자가 떠올랐다 사라짐 (심기처럼 결과가 캐릭터 발밑에 가려지는 행동).
 * 이름표와 같은 글꼴, 캐릭터보다 위
 */
export function floatText(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  text: string,
  color: string,
) {
  const zoom = scene.cameras.main.zoom;
  const label = scene.add
    .text(cx, cy - 28, text, {
      fontFamily: WORLD_FONT,
      fontSize: worldTextSize('small'),
      color,
      stroke: '#1b2430',
      strokeThickness: WORLD_STROKE,
      resolution: textResolution(zoom),
    })
    .setOrigin(0.5, 1)
    .setDepth(100001);
  scene.tweens.add({
    targets: label,
    // 움직임 줄이기: 제자리에서 사라지기만
    y: motion.reduced ? label.y : label.y - 8,
    alpha: { from: 1, to: 0 },
    delay: 250,
    duration: 650,
    ease: 'Quad.Out',
    onComplete: () => label.destroy(),
  });
}
