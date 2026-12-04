// 등대언덕의 등대 (lighthouse.png 48×96, 탑이 선 3칸 폭이 보이지 않는 막힌 칸). 밤에는 등실에 불빛:
// 의뢰 4 "등대 복구" 전에는 등대지기 너울의 작은 등불, 복구 뒤에는 큰 불빛 + 천천히 도는 빛줄기 두 갈래.
// 빛줄기는 땅에 비친 것처럼 위아래를 납작하게 (움직임 줄이기면 멈춘 채로)
import type Phaser from 'phaser';
import { TILE_SIZE } from '@mmo/shared';
import { motion } from '../ui/motion.ts';
import type { LightSource } from './ambience.ts';

/** 그림 위쪽 끝에서 등실(유리) 가운데까지 */
const LAMP_FROM_TOP = 19;
const IMG_H = 96;
/** 한 바퀴 (ms) */
const TURN_MS = 9000;
const BEAM_LEN = 260;
const BEAM_HALF = 0.11;
/** 빛줄기를 위아래로 납작하게 (땅에 비친 느낌) */
const FLAT = 0.55;

/** 지금 빛줄기 각도 (라디안). 움직임 줄이기면 0 (좌우로 멈춤) */
export function beamAngle(timeMs: number, reduced: boolean): number {
  return reduced ? 0 : ((timeMs % TURN_MS) / TURN_MS) * Math.PI * 2;
}

export class LighthouseView {
  readonly lamp: { x: number; y: number };
  private img: Phaser.GameObjects.Image;
  private beam: Phaser.GameObjects.Graphics;

  /** door = 맵 point 'lighthouse' (탑 아래 가운데 칸) */
  constructor(scene: Phaser.Scene, door: { x: number; y: number }) {
    const x = door.x * TILE_SIZE + TILE_SIZE / 2;
    const bottom = (door.y + 1) * TILE_SIZE;
    this.img = scene.add.image(x, bottom, 'lighthouse').setOrigin(0.5, 1).setDepth(bottom);
    this.lamp = { x, y: bottom - IMG_H + LAMP_FROM_TOP };
    this.beam = scene.add.graphics().setBlendMode('ADD').setDepth(99991).setVisible(false);
  }

  /** 밤 불빛 (HUD 화면 효과가 lightLevel만큼 켬): 복구 전엔 작은 등불, 뒤엔 크게 */
  lights(restored: boolean): LightSource[] {
    return [{ ...this.lamp, size: restored ? 3 : 1.2 }];
  }

  /** 매 프레임: level = 불빛 밝기 0~1 (ambience lightLevel) */
  update(timeMs: number, level: number, restored: boolean) {
    const g = this.beam;
    if (!restored || level <= 0) {
      if (g.visible) g.clear().setVisible(false);
      return;
    }
    g.clear().setVisible(true);
    const a = beamAngle(timeMs, motion.reduced);
    const { x, y } = this.lamp;
    for (const side of [0, Math.PI]) {
      const cone = (half: number, alpha: number) => {
        const p1 = a + side - half;
        const p2 = a + side + half;
        g.fillStyle(0xfff3a0, alpha * level);
        g.fillTriangle(
          x,
          y,
          x + Math.cos(p1) * BEAM_LEN,
          y + Math.sin(p1) * BEAM_LEN * FLAT,
          x + Math.cos(p2) * BEAM_LEN,
          y + Math.sin(p2) * BEAM_LEN * FLAT,
        );
      };
      cone(BEAM_HALF, 0.1);
      cone(BEAM_HALF * 0.45, 0.12);
    }
  }

  destroy() {
    this.img.destroy();
    this.beam.destroy();
  }
}
