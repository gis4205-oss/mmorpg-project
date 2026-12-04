// 낚시 손맛 (그림만, 규칙·판정은 그대로): 물에 뜬 찌와 낚싯줄, 입질 전에 톡톡 건드리는 찌, 입질에 쑥 잠기는 찌와
// 머리 위 "!", 잡으면 물보라와 함께 물고기가 날아옴, 놓치면 찌가 떠오르고 잔물결만.
// 찌·줄·물결은 Graphics로 그림 (그림 파일 없음). 움직임 줄이기면 흔들림·화면 흔들기·날아오기는 뺌
import type Phaser from 'phaser';
import { TILE_SIZE, itemById } from '@mmo/shared';
import { motion } from '../ui/motion.ts';
import { WORLD_FONT, WORLD_STROKE, textResolution } from './worldText.ts';

const C = { red: 0xe0524a, white: 0xfff6ee, ink: 0x2b2233, line: 0xe8e2d0, ripple: 0xcfefff };

/** 입질 전 톡톡: 입질 몇 ms 전에 (너무 짧게 기다리면 하나만) */
export function nibbleTimes(biteMs: number, seed: number): number[] {
  const out: number[] = [];
  if (biteMs > 1400) out.push(biteMs - 900 - (seed % 300));
  if (biteMs > 2600) out.push(biteMs - 1900 - (seed % 500));
  return out.filter((t) => t > 400).sort((a, b) => a - b);
}

type Phase = 'float' | 'nibble' | 'bite' | 'fight' | 'done';

export class FishingFx {
  private g: Phaser.GameObjects.Graphics;
  private at: { x: number; y: number } | null = null;
  private phase: Phase = 'float';
  /** 찌가 잠긴 정도 (0 떠 있음 ~ 1 쑥) */
  private dip = 0;
  private t = 0;
  private ripples: { r: number; a: number }[] = [];
  private nibbles: number[] = [];
  private castAt = 0;
  private alert: Phaser.GameObjects.Text | null = null;

  constructor(private scene: Phaser.Scene) {
    this.g = scene.add.graphics().setVisible(false);
  }

  /** 던짐: 바라보는 물 칸 가운데에 찌 */
  cast(tileX: number, tileY: number, biteMs: number, seed: number) {
    this.clearAlert();
    this.at = { x: tileX * TILE_SIZE + TILE_SIZE / 2, y: tileY * TILE_SIZE + TILE_SIZE / 2 };
    this.phase = 'float';
    this.dip = 0;
    this.castAt = performance.now();
    this.nibbles = nibbleTimes(biteMs, seed).map((ms) => this.castAt + ms);
    this.ripples = [{ r: 2, a: 0.9 }];
    this.g.setVisible(true).setDepth(this.at.y + 1);
  }

  /** 입질! 찌가 쑥, 머리 위 "!", 화면 살짝 흔들림 */
  bite(head: { x: number; y: number }) {
    if (!this.at) return;
    this.phase = 'bite';
    this.dip = 1;
    this.ripples.push({ r: 2, a: 1 }, { r: 5, a: 0.8 });
    if (!motion.reduced) this.scene.cameras.main.shake(120, 0.0025);
    const zoom = this.scene.cameras.main.zoom;
    this.alert = this.scene.add
      .text(head.x, head.y - 6, '!', {
        fontFamily: WORLD_FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffd84a',
        stroke: '#1b2430',
        strokeThickness: WORLD_STROKE + 1,
        resolution: textResolution(zoom),
      })
      .setOrigin(0.5, 1)
      .setDepth(100002);
    if (!motion.reduced)
      this.scene.tweens.add({
        targets: this.alert,
        y: this.alert.y - 4,
        duration: 120,
        yoyo: true,
        repeat: 1,
      });
    this.scene.time.delayedCall(700, () => this.clearAlert());
  }

  /** 미니게임 중: 물고기가 끌수록(칸 밖) 찌가 더 흔들림 */
  fight(onFish: boolean) {
    if (!this.at || this.phase === 'done') return;
    this.phase = 'fight';
    this.dip = onFish ? 0.45 : 0.85;
  }

  /** 잡았다: 물보라 + 물고기가 내 쪽으로 날아옴 */
  caught(itemId: string | undefined, to: { x: number; y: number }) {
    const at = this.at;
    this.end();
    if (!at) return;
    this.splashAt(at.x, at.y, 7);
    const icon = itemById(itemId)?.icon;
    const key = icon?.sheet === 'items' ? 'itemsheet' : icon?.sheet === 'crops' ? 'crops' : null;
    if (!icon || !key) return;
    const fish = this.scene.add.image(at.x, at.y, key, icon.frame).setDepth(100001);
    if (motion.reduced) {
      fish.setPosition(to.x, to.y - 18);
      this.scene.time.delayedCall(500, () => fish.destroy());
      return;
    }
    // 포물선: x는 곧게, y는 위로 솟았다 내려옴
    const sx = at.x;
    const sy = at.y;
    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 420,
      ease: 'Sine.Out',
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 0;
        fish.setPosition(
          sx + (to.x - sx) * k,
          sy + (to.y - 18 - sy) * k - Math.sin(k * Math.PI) * 18,
        );
        fish.setAngle(k * 360);
      },
      onComplete: () => {
        fish.setAngle(0);
        this.scene.tweens.add({
          targets: fish,
          y: fish.y - 6,
          alpha: 0,
          delay: 250,
          duration: 300,
          onComplete: () => fish.destroy(),
        });
      },
    });
  }

  /** 놓쳤다: 찌가 톡 떠오르고 잔물결 */
  escaped() {
    const at = this.at;
    this.end();
    if (at) this.splashAt(at.x, at.y, 3);
  }

  /** 그만둠·맵 이동 */
  end() {
    this.phase = 'done';
    this.at = null;
    this.g.clear().setVisible(false);
    this.clearAlert();
  }

  /** 매 프레임: 찌 흔들림·물결·줄 (from = 낚싯대 끝 근처) */
  update(delta: number, from: { x: number; y: number }) {
    if (!this.at) return;
    const now = performance.now();
    this.t += delta;
    // 입질 전 톡톡
    if (this.phase === 'float' && this.nibbles.length && now >= this.nibbles[0]!) {
      this.nibbles.shift();
      this.phase = 'nibble';
      this.dip = 0.5;
      this.ripples.push({ r: 2, a: 0.7 });
    }
    // 잠긴 찌는 천천히 떠오름 (입질·싸움 중에는 fight가 다시 눌러 줌)
    this.dip = Math.max(0, this.dip - delta / (this.phase === 'nibble' ? 180 : 600));
    if (this.phase === 'nibble' && this.dip === 0) this.phase = 'float';
    const calm = motion.reduced;
    const bob = calm ? 0 : Math.sin(this.t / 260) * 0.8;
    const shake = !calm && this.phase === 'fight' ? Math.sin(this.t / 35) * this.dip * 1.5 : 0;
    const x = this.at.x + shake;
    const y = this.at.y + bob + this.dip * 3;
    const g = this.g.clear();
    // 물결 (퍼지며 옅어짐)
    for (const r of this.ripples) {
      r.r += delta / 90;
      r.a -= delta / 900;
    }
    this.ripples = this.ripples.filter((r) => r.a > 0);
    if (
      this.phase === 'float' &&
      !calm &&
      Math.floor(this.t / 1600) !== Math.floor((this.t - delta) / 1600)
    )
      this.ripples.push({ r: 2, a: 0.5 });
    for (const r of this.ripples) {
      g.lineStyle(1, C.ripple, r.a);
      g.strokeEllipse(this.at.x, this.at.y + 2, r.r * 2.4, r.r);
    }
    // 낚싯줄: 손 쪽에서 찌까지 살짝 처지게
    g.lineStyle(1, C.line, 0.7);
    const mx = (from.x + x) / 2;
    const my = Math.max(from.y, y) + 3 - this.dip * 3;
    g.beginPath();
    g.moveTo(from.x, from.y);
    for (let i = 1; i <= 8; i++) {
      const k = i / 8;
      const qx = (1 - k) * (1 - k) * from.x + 2 * (1 - k) * k * mx + k * k * x;
      const qy = (1 - k) * (1 - k) * from.y + 2 * (1 - k) * k * my + k * k * (y - 3);
      g.lineTo(qx, qy);
    }
    g.strokePath();
    // 찌: 잉크 테두리 + 위 빨강·아래 흰색 (잠기면 아래가 물에 가려 짧아짐)
    const h = Math.max(1, Math.round(4 - this.dip * 3));
    g.fillStyle(C.ink, 1).fillRect(Math.round(x) - 2, Math.round(y) - h - 1, 4, h + 2);
    g.fillStyle(C.red, 1).fillRect(Math.round(x) - 1, Math.round(y) - h, 2, Math.ceil(h / 2));
    g.fillStyle(C.white, 1).fillRect(
      Math.round(x) - 1,
      Math.round(y) - h + Math.ceil(h / 2),
      2,
      Math.floor(h / 2) || 1,
    );
  }

  destroy() {
    this.end();
    this.g.destroy();
  }

  private splashAt(x: number, y: number, n: number) {
    if (motion.reduced) return;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const drop = this.scene.add
        .rectangle(x + Math.cos(a) * 2, y, 2, 2, 0x9fdcff)
        .setDepth(y + 50);
      this.scene.tweens.add({
        targets: drop,
        x: drop.x + Math.cos(a) * 6,
        y: drop.y - 6 - (i % 3) * 2,
        alpha: 0,
        duration: 420,
        ease: 'Quad.Out',
        onComplete: () => drop.destroy(),
      });
    }
  }

  private clearAlert() {
    this.alert?.destroy();
    this.alert = null;
  }
}
