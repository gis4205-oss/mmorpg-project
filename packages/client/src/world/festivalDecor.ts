// 마을 축제 장식 (festival.ts): 축제 동안 광장 네 모서리에 등불 기둥, 위·아래 가장자리에 깃발 줄
import type Phaser from 'phaser';
import { TILE_SIZE } from '@mmo/shared';

/** 광장 모서리 (WorldScene의 화분 자리와 같은 사각형) */
const CORNERS = [
  [23, 14],
  [36, 14],
  [23, 25],
  [36, 25],
] as const;
const FLAG_COLORS = [0xe07a6e, 0xf0d070, 0x6fa8dc, 0x7fbf7a, 0xf0a8c0];

export class FestivalDecor {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {}

  show(on: boolean) {
    if (on && !this.objects.length) this.build();
    if (!on) this.clear();
  }

  private build() {
    const px = (t: number) => t * TILE_SIZE + TILE_SIZE / 2;
    const g = this.scene.add.graphics().setDepth(99999);
    // 깃발 줄: 위쪽 두 모서리, 아래쪽 두 모서리 사이 (조금 처지게)
    for (const [a, b] of [
      [CORNERS[0], CORNERS[1]],
      [CORNERS[2], CORNERS[3]],
    ] as const) {
      const x0 = px(a[0]);
      const x1 = px(b[0]);
      const y = px(a[1]) - 22;
      const sag = (t: number) => y + Math.sin(t * Math.PI) * 6;
      g.lineStyle(1, 0x5a3a24, 1);
      g.beginPath();
      g.moveTo(x0, y);
      for (let i = 1; i <= 20; i++) g.lineTo(x0 + ((x1 - x0) * i) / 20, sag(i / 20));
      g.strokePath();
      const flags = Math.floor((x1 - x0) / 10);
      for (let i = 1; i < flags; i++) {
        const t = i / flags;
        const fx = x0 + (x1 - x0) * t;
        const fy = sag(t);
        g.fillStyle(FLAG_COLORS[i % FLAG_COLORS.length]!, 1);
        g.fillTriangle(fx - 3, fy, fx + 3, fy, fx, fy + 6);
      }
    }
    this.objects.push(g);
    // 등불 기둥: 모서리마다, 밤에는 은은한 빛
    for (const [tx, ty] of CORNERS) {
      const x = px(tx);
      const y = px(ty);
      const post = this.scene.add.graphics().setDepth(y + 6);
      post.fillStyle(0x5a3a24, 1).fillRect(x - 1, y - 22, 2, 28);
      post.fillStyle(0xd8503a, 1).fillRect(x - 3, y - 27, 6, 6);
      post.fillStyle(0xffd24a, 1).fillRect(x - 2, y - 26, 4, 4);
      this.objects.push(post);
      const glow = this.scene.add
        .image(x, y - 24, 'glow')
        .setScale(0.35)
        .setBlendMode('ADD')
        .setTint(0xffb050)
        .setAlpha(0.7)
        .setDepth(y + 7);
      this.scene.tweens.add({ targets: glow, alpha: 0.4, duration: 1200, yoyo: true, repeat: -1 });
      this.objects.push(glow);
    }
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
