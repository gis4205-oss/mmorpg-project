// 주민 생일 잔치 (shared residents.ts birthdaysOn): 오늘 생일인 주민이 있으면 마을 광장 분수 오른쪽에
// 돗자리(케이크·선물)와 깃발 줄. 그림만 — 칸은 막지 않음 (위를 걸어 다닐 수 있음). 촛불은 은은하게 깜빡임
import type Phaser from 'phaser';
import { TILE_SIZE } from '@mmo/shared';
import { motion } from '../ui/motion.ts';

/** 돗자리 왼쪽 위 칸 (3×2칸, 분수 29–30,18–19 오른쪽 빈자리) */
export const PARTY_TILE = { x: 32, y: 18 } as const;
const MAT_W = 48;
/** 돗자리 그림 안 촛불 줄 (위에서) */
const CANDLE_Y = 4;

export class PartyView {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {}

  get shown() {
    return this.objects.length > 0;
  }

  show(on: boolean) {
    if (on && !this.objects.length) this.build();
    if (!on) this.clear();
  }

  private build() {
    const left = PARTY_TILE.x * TILE_SIZE;
    const top = PARTY_TILE.y * TILE_SIZE;
    // 돗자리: 땅 바로 위 (캐릭터·꽃 아래)
    const mat = this.scene.add.image(left, top, 'party_mat').setOrigin(0).setDepth(0.2);
    // 깃발 줄: 막대가 돗자리 뒤쪽 끝에 서 있음 → 그 줄보다 아래(앞)에 선 캐릭터가 앞에 그려짐
    const poleFoot = top + 6;
    const bunting = this.scene.add
      .image(left, poleFoot, 'party_bunting')
      .setOrigin(0, 1)
      .setDepth(poleFoot);
    const glow = this.scene.add
      .image(left + MAT_W / 2, top + CANDLE_Y, 'glow')
      .setScale(0.25)
      .setBlendMode('ADD')
      .setTint(0xffc060)
      .setAlpha(0.55)
      .setDepth(top + 1);
    if (!motion.reduced)
      this.scene.tweens.add({
        targets: glow,
        alpha: 0.3,
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    this.objects.push(mat, bunting, glow);
  }

  private clear() {
    for (const o of this.objects) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
    this.objects = [];
  }

  destroy() {
    this.clear();
  }
}
