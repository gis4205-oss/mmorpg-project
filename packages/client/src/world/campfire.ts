// 모닥불 (바닷가 모래밭, 맵 점 'campfire' — 칸은 보이지 않는 막힘). 그림만, 판정·서버 바뀜 없음:
// - 낮: 돌 둘레 + 엇갈린 장작 + 재 (꺼진 불)
// - 저녁~새벽(ambience.ts lightLevel > 0)이고 비가 오지 않으면: 네 칸 불꽃이 흔들리고 불티가 오르며,
//   땅에 따뜻한 빛이 번지고(더하기 섞기) 어둠에 불빛 자리가 뚫림 (조금씩 일렁임)
// 움직임 줄이기면 불꽃은 한 칸, 불티·일렁임 없음
import type Phaser from 'phaser';
import { TILE_SIZE, campfireBurning, type Weather } from '@mmo/shared';
import { PixelBuf } from '../art/character.ts';
import { motion } from '../ui/motion.ts';
import type { LightSource } from './ambience.ts';
import { bayer4 } from './noise.ts';

export const BASE_W = 20;
export const BASE_H = 10;
export const FLAME_W = 12;
export const FLAME_H = 16;
export const FLAME_FRAMES = 4;
export const GLOW_W = 44;
export const GLOW_H = 22;
/** 불꽃 한 칸 시간 (ms) */
const FLAME_MS = 130;
/** 불티 수·오르는 높이(px)·한 번 오르는 시간(ms) */
const SPARKS = 3;
const SPARK_RISE = 20;
const SPARK_MS = 1400;
/** 땅 번짐 깊이: 땅 장식·눈(-1.9) 위, 장식(0) 아래 (nightGlow.ts 번짐과 같음) */
const GLOW_DEPTH = -1.85;
/** 땅 번짐 진하기 (밤 한가운데) */
export const FIRE_GLOW_ALPHA = 0.55;
/** 어둠에 뚫리는 불빛 크기 (가로등 1.3보다 조금 큼) */
export const FIRE_LIGHT_SIZE = 1.5;

/** 불이 붙어 있는지: 17:30~06:30이고 비가 오지 않을 때 (shared campfireBurning — 서버가 굽기를 허락하는 때와 같음) */
export function campfireLit(hour: number, minute: number, weather: Weather | undefined): boolean {
  return campfireBurning(hour, minute, weather);
}

const STONE = ['#3e3a44', '#6b707a', '#8a8f99', '#b4b8c0'] as const;
const LOG = { bark: '#5a3a28', barkLight: '#7a5236', cut: '#c79a6a', ring: '#9a7048' } as const;

/** 바닥 (20×10): 돌 둘레 타원 + 가운데 재 + 엇갈린 장작 두 개. lit이면 재 속 불씨 */
export function drawCampfireBase(lit: boolean): PixelBuf {
  const p = new PixelBuf(BASE_W, BASE_H);
  const cx = BASE_W / 2;
  const cy = 6;
  // 재 (둘레 안쪽)
  for (let y = 0; y < BASE_H; y++)
    for (let x = 0; x < BASE_W; x++) {
      const d = ((x + 0.5 - cx) / 7) ** 2 + ((y + 0.5 - cy) / 2.6) ** 2;
      if (d <= 1) p.set(x, y, lit && d < 0.45 && bayer4(x, y) < 0.5 ? '#c2502a' : '#4a4048');
    }
  // 장작: 왼쪽 아래 → 오른쪽 위, 오른쪽 아래 → 왼쪽 위 (2px 굵기, 끝은 나이테)
  const log = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      const end = i === 0 || i === n;
      p.set(x, y, end ? LOG.cut : LOG.barkLight);
      p.set(x, y + 1, end ? LOG.ring : LOG.bark);
    }
  };
  log(5, 6, 14, 3);
  log(15, 6, 6, 3);
  // 돌 둘레: 타원 둘레에 2px 돌, 위·왼쪽은 밝게 (빛이 왼쪽 위)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * 8.4 - 1);
    const y = Math.round(cy + Math.sin(a) * 3.2 - 1);
    const lightSide = Math.cos(a) < 0.2 && Math.sin(a) < 0.3;
    p.set(x, y, lightSide ? STONE[3] : STONE[2]);
    p.set(x + 1, y, STONE[2]);
    p.set(x, y + 1, STONE[1]);
    p.set(x + 1, y + 1, i % 3 === 0 ? STONE[0] : STONE[1]);
  }
  return p;
}

/**
 * 불꽃 한 칸 (12×16, 아래 가운데가 불 밑): 아래가 넓고 위로 좁아지는 혀 모양이 칸마다 좌우로 흔들림.
 * 속은 흰 노랑 → 노랑 → 주황 → 가장자리 붉은 주황, 경계는 4×4 점찍기
 */
export function drawFlame(frame: number): PixelBuf {
  const p = new PixelBuf(FLAME_W, FLAME_H);
  const phase = (frame % FLAME_FRAMES) * (Math.PI / 2);
  for (let y = 0; y < FLAME_H; y++) {
    // v: 0 = 밑, 1 = 꼭대기
    const v = (FLAME_H - 1 - y) / (FLAME_H - 1);
    const half = 5.2 * Math.pow(1 - v, 0.85) * (v < 0.12 ? 0.8 + v * 1.6 : 1);
    const sway = Math.sin(phase + v * 3.2) * v * 1.8;
    for (let x = 0; x < FLAME_W; x++) {
      const dx = Math.abs(x + 0.5 - FLAME_W / 2 - sway);
      if (dx > half) continue;
      // 가장자리 1px는 점찍기로 듬성듬성 (꼭대기 쪽일수록 더)
      const edge = (half - dx) / Math.max(0.6, half);
      if (edge < 0.25 && bayer4(x, y + frame) > edge * 3 + 0.2 - v * 0.2) continue;
      const heat = (1 - dx / Math.max(0.6, half)) * (1 - v * 0.75);
      const t = heat + (bayer4(x, y) - 0.5) * 0.18;
      p.set(x, y, t > 0.62 ? '#fff4c2' : t > 0.42 ? '#ffd25a' : t > 0.22 ? '#f59a34' : '#e0582a');
    }
  }
  // 위로 떨어져 나간 작은 불꽃 한 점 (칸마다 자리가 다름)
  const fx = [5, 7, 4, 6][frame % FLAME_FRAMES]!;
  const fy = [1, 0, 2, 1][frame % FLAME_FRAMES]!;
  p.set(fx, fy, '#ffb040');
  return p;
}

/** 땅에 번지는 빛 (44×22): 가운데가 진한 납작한 타원, 4×4 점찍기 */
export function drawFireGlow(): PixelBuf {
  const p = new PixelBuf(GLOW_W, GLOW_H);
  for (let y = 0; y < GLOW_H; y++)
    for (let x = 0; x < GLOW_W; x++) {
      const d = Math.hypot(
        (x + 0.5 - GLOW_W / 2) / (GLOW_W / 2),
        (y + 0.5 - GLOW_H / 2) / (GLOW_H / 2),
      );
      if (d >= 1) continue;
      const density = (1 - d) * 1.1;
      if (density > bayer4(x, y)) p.set(x, y, d < 0.4 ? '#ffe0a0' : '#ffb868');
    }
  return p;
}

export class CampfireView {
  readonly x: number;
  /** 불 밑 (월드 px) */
  readonly y: number;
  private base: Phaser.GameObjects.Image;
  private flame: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private sparks: Phaser.GameObjects.Rectangle[] = [];
  private lit = false;
  private level = 0;

  /** at = 맵 점 'campfire' (칸 좌표) */
  constructor(scene: Phaser.Scene, at: { x: number; y: number }) {
    this.x = (at.x + 0.5) * TILE_SIZE;
    const bottom = (at.y + 1) * TILE_SIZE;
    this.y = bottom - 4;
    // 깊이는 발 디딘 칸 아래 끝 (propView.ts·treeView.ts와 같은 규칙)
    const depth = bottom - 2;
    const off = ensure(scene, 'campfire-base', () => drawCampfireBase(false));
    ensure(scene, 'campfire-base-lit', () => drawCampfireBase(true));
    for (let f = 0; f < FLAME_FRAMES; f++) ensure(scene, `campfire-flame-${f}`, () => drawFlame(f));
    const glow = ensure(scene, 'campfire-glow', drawFireGlow);
    this.base = scene.add
      .image(this.x, bottom - 1, off)
      .setOrigin(0.5, 1)
      .setDepth(depth);
    this.flame = scene.add
      .image(this.x, this.y, 'campfire-flame-0')
      .setOrigin(0.5, 1)
      .setDepth(depth + 0.01)
      .setVisible(false);
    this.glow = scene.add
      .image(this.x, this.y - 2, glow)
      .setDepth(GLOW_DEPTH)
      .setBlendMode('ADD') // 문자열로 (phaser 값을 들이면 테스트에서 window가 없음)
      .setVisible(false);
    for (let i = 0; i < SPARKS; i++)
      this.sparks.push(
        scene.add
          .rectangle(this.x, this.y, 1, 1, 0xffc060)
          .setOrigin(0)
          .setDepth(depth + 0.02)
          .setVisible(false),
      );
  }

  /** 지금 불이 붙어 있는지 (가까운 소리 world/nearSounds.ts) */
  get isLit() {
    return this.lit;
  }

  /** 어둠에 뚫리는 불빛 (불이 붙어 있을 때만) */
  lights(timeMs: number): LightSource[] {
    if (!this.lit) return [];
    const flicker = motion.reduced
      ? 0
      : Math.sin(timeMs / 170) * 0.05 + Math.sin(timeMs / 61) * 0.03;
    return [{ x: this.x, y: this.y - 6, size: FIRE_LIGHT_SIZE + flicker, shape: 'fire' }];
  }

  /** 매 프레임: level = ambience.ts lightLevel (번짐 진하기), lit = campfireLit */
  update(timeMs: number, level: number, lit: boolean) {
    if (lit !== this.lit) {
      this.lit = lit;
      this.base.setTexture(lit ? 'campfire-base-lit' : 'campfire-base');
      this.flame.setVisible(lit);
      this.glow.setVisible(lit);
      if (!lit) for (const s of this.sparks) s.setVisible(false);
    }
    this.level = level;
    if (!lit) return;
    const reduced = motion.reduced;
    const frame = reduced ? 0 : Math.floor(timeMs / FLAME_MS) % FLAME_FRAMES;
    const key = `campfire-flame-${frame}`;
    if (this.flame.texture.key !== key) this.flame.setTexture(key);
    // 땅 번짐: 밤이 깊을수록 진하게, 조금씩 일렁임
    const wave = reduced ? 1 : 0.9 + Math.sin(timeMs / 130) * 0.06 + Math.sin(timeMs / 47) * 0.04;
    this.glow.setAlpha(Math.min(1, this.level) * FIRE_GLOW_ALPHA * wave);
    // 불티: 차례로 피어올라 좌우로 흔들리며 사라짐
    this.sparks.forEach((s, i) => {
      if (reduced) {
        s.setVisible(false);
        return;
      }
      const t = ((timeMs + (i * SPARK_MS) / SPARKS) % SPARK_MS) / SPARK_MS;
      s.setPosition(
        Math.round(this.x - 1 + Math.sin(t * 7 + i * 2) * 2.5 + (i - 1) * 2),
        Math.round(this.y - 10 - t * SPARK_RISE),
      )
        .setAlpha(1 - t)
        .setVisible(true);
    });
  }

  destroy() {
    this.base.destroy();
    this.flame.destroy();
    this.glow.destroy();
    for (const s of this.sparks) s.destroy();
    this.sparks = [];
  }
}

/** 그림은 장면을 넘어 텍스처 관리자에 남겨 둠 (작은 그림 몇 장, nightGlow.ts와 같음) */
function ensure(scene: Phaser.Scene, key: string, draw: () => PixelBuf) {
  if (scene.textures.exists(key)) return key;
  const buf = draw();
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return key;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
  return key;
}
