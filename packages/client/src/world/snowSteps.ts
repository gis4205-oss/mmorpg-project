// 눈 오는 날 발자국 (그림만, 바깥 맵): 눈 더미 위를 걸으면 걸음마다 작은 발자국이 왼발·오른발로 찍히고,
// 내리는 눈에 천천히 덮여 사라짐. 나·다른 사람·주민 모두. 눈이 그치면 땅의 눈과 함께 숨김.
// 눈 오는 아침 광장에서 모락이 빗자루로 눈을 쓸면(shared snowSweep.ts) 눈가루가 날림
// (광장·길은 이미 쓸린 듯 눈송이만 앉아서 발자국은 없음 — winterView.ts)
import type Phaser from 'phaser';
import { SNOW_SWEEP_SPOT, TILE_SIZE } from '@mmo/shared';
import { PixelBuf } from '../art/character.ts';
import { motion } from '../ui/motion.ts';

/** 걸음 사이 (월드 px) */
export const STEP_PX = 5;
/** 발자국이 눈에 덮여 사라지는 시간(ms) */
export const STEP_FADE_MS = 45000;
/** 한 맵에 많아도 이만큼 (오래된 것부터 다시 씀 — 휴대폰) */
export const MAX_STEPS = 200;
/** 걷다 멈춘 사람의 자리를 잊는 시간(ms) — 다시 걸으면 그 자리부터 새로 */
const TRAIL_FORGET_MS = 2000;
/** 눈가루가 날리는 사이(ms)·한 번 날리는 시간·알갱이 수 */
const PUFF_EVERY_MS = 900;
const PUFF_MS = 500;
const PUFF_BITS = 5;
/** 땅의 눈(-1.9)·얼음(-1.89) 위, 창 불빛 번짐(-1.85) 아래 */
const DEPTH = -1.88;
/** 한 걸음에서 왼발·오른발이 벌어진 거리 (걷는 쪽에 수직, px) */
const FOOT_GAP = 1.5;
/** 발자국 알파 (눈 위에 옅은 그늘) */
const STEP_ALPHA = 0.85;

/** 발자국 그림 2×2: 눌린 눈의 그늘 (가운데는 조금 더 진함) */
export function drawStep(): PixelBuf {
  const p = new PixelBuf(2, 2);
  p.set(0, 0, '#b9c8d9');
  p.set(1, 0, '#c6d3e2');
  p.set(0, 1, '#a9bace');
  p.set(1, 1, '#b9c8d9');
  return p;
}

type Pt = { x: number; y: number };

/** 걷는 사람의 지난 발자국 자리 (다음 발은 반대쪽) */
export interface StepTrail extends Pt {
  side: 1 | -1;
}

/**
 * 발이 지난 발자국에서 STEP_PX 넘게 움직였으면 새 발자국 자리 (걷는 쪽에 수직으로 왼발·오른발 번갈아).
 * 처음 보는 사람은 자리만 기억 (발자국 없음 — 맵에 들어오자마자 찍히지 않게)
 */
export function nextStep(
  last: StepTrail | undefined,
  foot: Pt,
): { trail: StepTrail; print: Pt | null } {
  if (!last) return { trail: { x: foot.x, y: foot.y, side: 1 }, print: null };
  const dx = foot.x - last.x;
  const dy = foot.y - last.y;
  const d = Math.hypot(dx, dy);
  // 순간이동(포털·밀림)은 발자국 없이 자리만
  if (d > STEP_PX * 6) return { trail: { x: foot.x, y: foot.y, side: last.side }, print: null };
  if (d < STEP_PX) return { trail: last, print: null };
  const side = last.side === 1 ? -1 : 1;
  const nx = (-dy / d) * FOOT_GAP * side;
  const ny = (dx / d) * FOOT_GAP * side;
  return {
    trail: { x: foot.x, y: foot.y, side },
    print: { x: Math.round(foot.x + nx), y: Math.round(foot.y + ny) },
  };
}

/** 빗자루를 든 주민이 광장 쓰는 자리 5칸 안에 왔는지 (발 자리 월드 px — 서버 쓸기 이야기와 같은 거리) */
export const sweepingAt = (foot: Pt): boolean =>
  Math.max(
    Math.abs(Math.floor(foot.x / TILE_SIZE) - SNOW_SWEEP_SPOT.x),
    Math.abs(Math.floor((foot.y - 1) / TILE_SIZE) - SNOW_SWEEP_SPOT.y),
  ) <= 5;

/** 이 발자국이 지금 보이는 정도 (0이면 다 덮임) */
export const stepAlpha = (age: number): number =>
  age >= STEP_FADE_MS ? 0 : STEP_ALPHA * (1 - age / STEP_FADE_MS);

export interface SnowStepContext {
  /** 지금 눈이 오는지 (WinterView.snowing) */
  snowing: boolean;
  /** 이 자리에 눈이 쌓였는지 (WinterView.snowyAt) */
  snowyAt: (x: number, y: number) => boolean;
  /** 걷고 있는 사람들(나·다른 사람·주민)의 발 자리 (id마다) */
  walkers: readonly (Pt & { id: string })[];
  /** 빗자루로 눈을 쓰는 주민의 발 자리 */
  sweepers: readonly Pt[];
}

interface Step {
  img: Phaser.GameObjects.Image;
  at: number;
}

export class SnowSteps {
  private steps: Step[] = [];
  /** 다음에 다시 쓸 발자국 (가득 차면 가장 오래된 것) */
  private next = 0;
  private trails = new Map<string, StepTrail>();
  /** 사람마다 마지막으로 걸은 시각 (멈춘 지 오래면 자리를 잊음) */
  private seenAt = new Map<string, number>();
  private lastForget = 0;
  private bits: Phaser.GameObjects.Rectangle[] = [];
  private puffAt = -Infinity;
  private puff: Pt = { x: 0, y: 0 };
  private shown = false;
  private lastFade = 0;

  constructor(private scene: Phaser.Scene) {
    if (!scene.textures.exists('snow_step')) {
      const buf = drawStep();
      const tex = scene.textures.createCanvas('snow_step', buf.w, buf.h);
      if (tex) {
        tex.context.putImageData(
          new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h),
          0,
          0,
        );
        tex.refresh();
      }
    }
    for (let i = 0; i < PUFF_BITS; i++)
      this.bits.push(
        scene.add
          .rectangle(0, 0, 1, 1, 0xf4f8fc)
          .setOrigin(0)
          .setDepth(DEPTH + 0.001)
          .setVisible(false),
      );
  }

  /** 찍힌 발자국 수 (테스트·확인용) */
  get count() {
    return this.steps.filter((s) => s.img.visible).length;
  }

  update(now: number, ctx: SnowStepContext) {
    if (!ctx.snowing) {
      // 눈이 그치면 땅의 눈과 함께 숨기고 처음부터 (다음 눈엔 새 발자국)
      if (this.shown) {
        for (const s of this.steps) s.img.setVisible(false);
        for (const b of this.bits) b.setVisible(false);
        this.trails.clear();
        this.seenAt.clear();
        this.shown = false;
      }
      return;
    }
    this.shown = true;
    // 새 발자국
    for (const w of ctx.walkers) {
      this.seenAt.set(w.id, now);
      const last = this.trails.get(w.id);
      const { trail, print } = nextStep(last, w);
      if (trail !== last) this.trails.set(w.id, trail);
      if (print && ctx.snowyAt(print.x, print.y)) this.add(print, now);
    }
    // 멈춘 지 오래됐거나 맵을 떠난 사람의 자리는 잊음 (가끔만)
    if (now - this.lastForget > TRAIL_FORGET_MS) {
      this.lastForget = now;
      for (const [id, t] of this.seenAt)
        if (now - t > TRAIL_FORGET_MS) {
          this.seenAt.delete(id);
          this.trails.delete(id);
        }
    }
    // 빗자루: 몇 초마다 눈가루
    const sweeper = ctx.sweepers[0];
    if (sweeper && !motion.reduced && now - this.puffAt > PUFF_EVERY_MS) {
      this.puffAt = now;
      this.puff = { x: sweeper.x, y: sweeper.y };
    }
    this.drawPuff(now);
    // 덮여 가는 발자국 (4번에 1번만 — 천천히 변해서)
    if (now - this.lastFade < 250) return;
    this.lastFade = now;
    for (const s of this.steps) {
      if (!s.img.visible) continue;
      const a = stepAlpha(now - s.at);
      if (a <= 0) s.img.setVisible(false);
      else s.img.setAlpha(a);
    }
  }

  private add(p: Pt, now: number) {
    let s = this.steps.length < MAX_STEPS ? undefined : this.steps[this.next];
    if (!s) {
      s = {
        img: this.scene.add.image(0, 0, 'snow_step').setOrigin(0.5).setDepth(DEPTH),
        at: now,
      };
      this.steps.push(s);
    } else this.next = (this.next + 1) % MAX_STEPS;
    s.at = now;
    s.img.setPosition(p.x, p.y).setAlpha(STEP_ALPHA).setVisible(true);
  }

  /** 눈가루: 빗자루 끝에서 앞으로 튀었다 떨어짐 (움직임 줄이기면 숨김) */
  private drawPuff(now: number) {
    const t = (now - this.puffAt) / PUFF_MS;
    this.bits.forEach((b, i) => {
      if (motion.reduced || t < 0 || t >= 1) {
        b.setVisible(false);
        return;
      }
      const dir = (i / (PUFF_BITS - 1)) * 2 - 1;
      b.setPosition(
        Math.round(this.puff.x + dir * 7 * t),
        Math.round(this.puff.y - 5 * Math.sin(t * Math.PI) * (1 - Math.abs(dir) * 0.5)),
      )
        .setAlpha(1 - t * 0.6)
        .setVisible(true);
    });
  }

  destroy() {
    for (const s of this.steps) s.img.destroy();
    for (const b of this.bits) b.destroy();
    this.steps = [];
    this.bits = [];
    this.trails.clear();
    this.seenAt.clear();
  }
}
