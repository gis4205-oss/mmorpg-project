// 세트 가구 장면 효과 (shared furnitureSets.ts): 세트 하나를 한 방에 다 놓으면 그 가구들 둘레에
// 반딧불·물빛·김·천장 별·꽃잎·눈솜·솔잎·음표·비눗방울이 떠다님. 그림만 (판정·온기는 shared houseWarmth.ts). 집 안에서만
import Phaser from 'phaser';
import {
  TILE_SIZE,
  decorFoot,
  setOfKind,
  warmthRoomOf,
  type DecorKind,
  type FurnitureSet,
  type SetEffect,
  type WarmthRoom,
} from '@mmo/shared';
import { motion } from '../ui/motion.ts';

/** 가구·사람 위, 이름표(100001)·다른 층 가리개(150000) 아래 */
const GLOW_DEPTH = 90000;
/** 효과 하나의 알갱이 수 */
const COUNT = 14;
/** 집에 들어온 뒤 이만큼은 가구가 채워지는 중이라 새로 다 모은 세트를 알리지 않음 (ms) */
const LOAD_MS = 2500;

interface Look {
  colors: number[];
  w: number;
  h: number;
  add: boolean;
}

const LOOKS: Record<SetEffect, Look> = {
  fireflies: { colors: [0xd8f060, 0xffe84a], w: 2, h: 2, add: false },
  ripples: { colors: [0x9ad8f0, 0xd8f4ff], w: 4, h: 1, add: false },
  steam: { colors: [0xfff4e0, 0xf0d8b0], w: 2, h: 2, add: false },
  stars: { colors: [0xfff3a0, 0xe8f6ff], w: 2, h: 2, add: false },
  petals: { colors: [0xf4a6c0, 0xffd0dc], w: 2, h: 2, add: false },
  fluff: { colors: [0xffffff, 0xdcecf8], w: 2, h: 2, add: false },
  needles: { colors: [0x6aa84f, 0x9ad07a], w: 3, h: 1, add: false },
  notes: { colors: [0xffe38a, 0xf4b6c8, 0xa8dcea], w: 2, h: 3, add: false },
  bubbles: { colors: [0xe0f4ff, 0xf4e0ff], w: 3, h: 3, add: false },
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class SetGlow {
  private objs: Phaser.GameObjects.Rectangle[] = [];
  private sig = '';
  /** 처음 그린 뒤부터 새로 다 모은 세트를 알림 */
  private seen: Set<string> | null = null;
  /** 만든 때: 들어온 직후 가구가 하나씩 들어오는 동안은 알리지 않음 */
  private bornAt: number;

  /** 마지막으로 놓은 효과 (움직임 줄이기를 바꾸면 같은 자리에 다시) */
  private last: { effect: SetEffect; box: Box }[] = [];
  private offMotion: () => void;

  constructor(private scene: Phaser.Scene) {
    this.bornAt = scene.time.now;
    // 움직임 줄이기를 켜고 끄면 같은 자리에 새 모드로 다시 그림
    this.offMotion = motion.onChange(() => this.redraw());
  }

  private redraw() {
    this.clear();
    for (const b of this.last) this.spawn(b.effect, b.box, motion.reduced);
  }

  /**
   * 온기 계산 결과(방마다 다 모은 세트)로 효과를 다시 놓음 (같으면 그대로).
   * 돌려주는 것: 이번에 새로 다 모은 세트 (처음 그릴 때는 없음)
   */
  set(
    rooms: readonly WarmthRoom[],
    records: readonly { kind: DecorKind; x: number; y: number; rot?: number }[],
    houseLevel: number,
  ): FurnitureSet[] {
    const boxes: { key: string; set: FurnitureSet; box: Box }[] = [];
    rooms.forEach((room, i) => {
      for (const set of room.sets) {
        let x0 = Infinity;
        let y0 = Infinity;
        let x1 = -Infinity;
        let y1 = -Infinity;
        for (const d of records) {
          if (setOfKind(d.kind)?.id !== set.id || warmthRoomOf(houseLevel, d) !== i) continue;
          const [fw, fh] = decorFoot(d.kind, d.rot);
          x0 = Math.min(x0, d.x);
          y0 = Math.min(y0, d.y);
          x1 = Math.max(x1, d.x + fw);
          y1 = Math.max(y1, d.y + fh);
        }
        if (!Number.isFinite(x0)) continue;
        // 가구 둘레 한 칸 + 위로 한 칸 더 (키 큰 가구 그림)
        boxes.push({
          key: `${i}:${set.id}`,
          set,
          box: {
            x: (x0 - 1) * TILE_SIZE,
            y: (y0 - 2) * TILE_SIZE,
            w: (x1 - x0 + 2) * TILE_SIZE,
            h: (y1 - y0 + 3) * TILE_SIZE,
          },
        });
      }
    });
    const sig = boxes.map((b) => `${b.key}@${b.box.x},${b.box.y},${b.box.w},${b.box.h}`).join('|');
    const settled = this.scene.time.now - this.bornAt > LOAD_MS;
    const fresh =
      this.seen && settled ? boxes.filter((b) => !this.seen!.has(b.key)).map((b) => b.set) : [];
    this.seen = new Set(boxes.map((b) => b.key));
    if (sig === this.sig) return fresh;
    this.sig = sig;
    this.last = boxes.map((b) => ({ effect: b.set.effect, box: b.box }));
    this.redraw();
    return fresh;
  }

  private spawn(effect: SetEffect, box: Box, still: boolean) {
    const look = LOOKS[effect];
    const rnd = (a: number, b: number) => Phaser.Math.FloatBetween(a, b);
    for (let n = 0; n < COUNT; n++) {
      const x = box.x + rnd(0, box.w);
      // 천장 별은 위쪽에만
      const y = box.y + (effect === 'stars' ? rnd(0, box.h * 0.35) : rnd(0, box.h));
      const r = this.scene.add
        .rectangle(
          Math.round(x),
          Math.round(y),
          look.w,
          look.h,
          look.colors[n % look.colors.length]!,
        )
        .setOrigin(0, 0)
        .setDepth(GLOW_DEPTH)
        .setAlpha(0);
      if (look.add) r.setBlendMode(Phaser.BlendModes.ADD);
      // 밝은 바닥·벽지 위에서도 보이게 옅은 테두리 (그림 외곽선 색)
      r.setStrokeStyle(1, 0x1b2430, 0.3);
      this.objs.push(r);
      if (still) {
        r.setAlpha(0.7);
        continue;
      }
      const delay = rnd(0, 2400);
      const dur = rnd(1800, 3200);
      switch (effect) {
        case 'fireflies':
          this.scene.tweens.add({
            targets: r,
            x: x + rnd(-10, 10),
            y: y + rnd(-8, 8),
            alpha: { from: 0.15, to: 1 },
            duration: dur,
            delay,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
          break;
        case 'ripples':
        case 'stars':
          this.scene.tweens.add({
            targets: r,
            x: effect === 'ripples' ? x + rnd(-4, 4) : x,
            alpha: { from: 0, to: effect === 'stars' ? 1 : 0.8 },
            duration: dur * 0.6,
            delay,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
          break;
        case 'notes':
        case 'bubbles':
          // 음표·비눗방울: 아래에서 천천히 오르며 좌우로 흔들림
          this.scene.tweens.add({
            targets: r,
            y: { from: box.y + box.h - rnd(0, 10), to: box.y + rnd(0, 14) },
            alpha: { from: 0.95, to: 0 },
            duration: dur * (effect === 'bubbles' ? 2 : 1.6),
            delay,
            repeat: -1,
          });
          this.scene.tweens.add({
            targets: r,
            x: x + rnd(3, 6) * (n % 2 ? 1 : -1),
            duration: dur * 0.5,
            delay,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
          break;
        case 'steam':
          // 아래에서 위로 오르며 사라짐
          this.scene.tweens.add({
            targets: r,
            y: { from: box.y + box.h - rnd(0, 12), to: box.y + rnd(0, 10) },
            x: x + rnd(-4, 4),
            alpha: { from: 0.8, to: 0 },
            duration: dur * 1.3,
            delay,
            repeat: -1,
          });
          break;
        case 'petals':
        case 'fluff':
        case 'needles':
          // 위에서 아래로 흔들리며 내려옴
          this.scene.tweens.add({
            targets: r,
            y: { from: box.y + rnd(0, 8), to: box.y + box.h - rnd(0, 8) },
            alpha: { from: 0.9, to: 0 },
            duration: dur * (effect === 'fluff' ? 1.8 : 1.4),
            delay,
            repeat: -1,
          });
          this.scene.tweens.add({
            targets: r,
            x: x + rnd(5, 9) * (n % 2 ? 1 : -1),
            duration: dur * 0.4,
            delay,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
          break;
      }
    }
  }

  private clear() {
    for (const o of this.objs) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
    this.objs = [];
  }

  destroy() {
    this.offMotion();
    this.last = [];
    this.clear();
    this.sig = '';
    this.seen = null;
  }
}
