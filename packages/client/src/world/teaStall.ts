// 처마 찻집 (마을 잡화점 처마 밑 TEA_STALL 칸 — shared teaStall.ts). 그림만, 판정은 서버:
// 비·눈 오는 저녁(eavesEvening)에만 나무 상자 위 무쇠 주전자·찻잔 두 개·작은 등불이 놓이고
// 주전자 주둥이에서 김이 오름. 등불은 어둠에 작은 불빛 자리 (움직임 줄이기면 김 없음)
import type Phaser from 'phaser';
import { TEA_STALL, TILE_SIZE, eavesEvening, type Weather } from '@mmo/shared';
import { PixelBuf } from '../art/character.ts';
import { motion } from '../ui/motion.ts';
import type { LightSource } from './ambience.ts';
import { bayer4 } from './noise.ts';

export const STALL_W = 18;
export const STALL_H = 15;
/** 김 점 수·오르는 높이(px)·한 번 오르는 시간(ms) */
const STEAM = 3;
const STEAM_RISE = 9;
const STEAM_MS = 1800;
/** 등불 불빛 크기 (가로등 1.3보다 작게) */
export const TEA_LIGHT_SIZE = 0.7;

/** 찻집이 열려 있는지: 비·눈 오는 저녁, 마을 (서버가 차를 파는 때와 같음) */
export function teaStallOpen(mapId: string, hour: number, weather: Weather | undefined): boolean {
  return mapId === 'town' && !!weather && eavesEvening(hour, weather);
}

const WOOD = { top: '#b07c4f', topLight: '#c99566', face: '#8a5a3a', dark: '#5e3b26' } as const;
const IRON = { body: '#3c3c48', light: '#6b6f7c', dark: '#24242c' } as const;
const CUP = { rim: '#f4eedf', body: '#e2d6bd', shade: '#b9a986', tea: '#a8743a' } as const;
const LAMP = { frame: '#4a3a2a', glass: '#ffd86e', core: '#fff4c2' } as const;

/** 상자 (아래 7줄) + 주전자·찻잔·등불 (위). 빛은 왼쪽 위 */
export function drawTeaStall(): PixelBuf {
  const p = new PixelBuf(STALL_W, STALL_H);
  const top = 8;
  // 상자 윗면 2줄 + 앞면 5줄 (판자 줄눈, 오른쪽으로 갈수록 그늘 — 점찍기)
  for (let x = 1; x < STALL_W - 1; x++) {
    p.set(x, top, x < 5 ? WOOD.topLight : WOOD.top);
    p.set(x, top + 1, WOOD.top);
    for (let y = top + 2; y < STALL_H; y++) {
      const shade = (x - 1) / (STALL_W - 3);
      let c: string = shade * 0.8 > bayer4(x, y) ? WOOD.dark : WOOD.face;
      if (y === top + 4 || x === 1 || x === STALL_W - 2) c = WOOD.dark;
      if (y === STALL_H - 1) c = WOOD.dark;
      p.set(x, y, c);
    }
  }
  // 무쇠 주전자 (왼쪽): 둥근 몸 6×4, 뚜껑 꼭지, 오른쪽으로 주둥이, 왼쪽 손잡이
  const kx = 3;
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 6; x++) {
      if ((y === 0 || y === 3) && (x === 0 || x === 5)) continue;
      p.set(kx + x, top - 4 + y, x < 2 && y < 2 ? IRON.light : y === 3 ? IRON.dark : IRON.body);
    }
  p.set(kx + 2, top - 5, IRON.dark);
  p.set(kx + 3, top - 5, IRON.light);
  p.set(kx + 6, top - 3, IRON.body);
  p.set(kx + 7, top - 4, IRON.body);
  p.set(kx - 1, top - 3, IRON.dark);
  p.set(kx - 1, top - 2, IRON.dark);
  // 찻잔 두 개 (가운데): 3×3, 윗줄은 차
  for (const cx of [10, 13]) {
    p.set(cx, top - 3, CUP.rim);
    p.set(cx + 1, top - 3, CUP.tea);
    p.set(cx + 2, top - 3, CUP.rim);
    p.set(cx, top - 2, CUP.body);
    p.set(cx + 1, top - 2, CUP.body);
    p.set(cx + 2, top - 2, CUP.shade);
    p.set(cx, top - 1, CUP.shade);
    p.set(cx + 1, top - 1, CUP.body);
    p.set(cx + 2, top - 1, CUP.shade);
  }
  // 작은 등불 (오른쪽 뒤): 틀 + 노란 유리 + 가운데 밝은 불
  const lx = 15;
  p.set(lx, top - 7, LAMP.frame);
  for (let y = top - 6; y < top - 1; y++) {
    p.set(lx - 1, y, LAMP.frame);
    p.set(lx, y, y === top - 4 ? LAMP.core : LAMP.glass);
    p.set(lx + 1, y, LAMP.frame);
  }
  p.set(lx - 1, top - 1, LAMP.frame);
  p.set(lx, top - 1, LAMP.frame);
  p.set(lx + 1, top - 1, LAMP.frame);
  return p;
}

export class TeaStallView {
  readonly x: number;
  readonly y: number;
  private img: Phaser.GameObjects.Image;
  private steam: Phaser.GameObjects.Rectangle[] = [];
  private shown = false;

  constructor(scene: Phaser.Scene) {
    this.x = (TEA_STALL.tileX + 0.5) * TILE_SIZE;
    const bottom = (TEA_STALL.tileY + 1) * TILE_SIZE;
    this.y = bottom - 1;
    // 깊이는 칸 아래 끝 − 2 (큰 소품·모닥불과 같은 규칙)
    const depth = bottom - 2;
    if (!scene.textures.exists('tea-stall')) {
      const buf = drawTeaStall();
      const tex = scene.textures.createCanvas('tea-stall', buf.w, buf.h);
      if (tex) {
        tex.context.putImageData(
          new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h),
          0,
          0,
        );
        tex.refresh();
      }
    }
    this.img = scene.add
      .image(this.x, this.y, 'tea-stall')
      .setOrigin(0.5, 1)
      .setDepth(depth)
      .setVisible(false);
    for (let i = 0; i < STEAM; i++)
      this.steam.push(
        scene.add
          .rectangle(0, 0, 1, 1, 0xf2f4f8)
          .setOrigin(0)
          .setDepth(depth + 0.01)
          .setVisible(false),
      );
  }

  /** 열려 있는지 (E 지점·서버 판정과 같은 규칙으로 화면이 정함) */
  get open() {
    return this.shown;
  }

  /** 주전자 주둥이 (월드 px) */
  private get spout() {
    return { x: this.x - STALL_W / 2 + 10, y: this.y - STALL_H + 3 };
  }

  /** 어둠에 등불 자리 (열려 있을 때만) */
  lights(): LightSource[] {
    if (!this.shown) return [];
    return [{ x: this.x + 6, y: this.y - 11, size: TEA_LIGHT_SIZE }];
  }

  /** 매 프레임: open = teaStallOpen */
  update(timeMs: number, open: boolean) {
    if (open !== this.shown) {
      this.shown = open;
      this.img.setVisible(open);
      if (!open) for (const s of this.steam) s.setVisible(false);
    }
    if (!open) return;
    const { x, y } = this.spout;
    this.steam.forEach((s, i) => {
      if (motion.reduced) {
        s.setVisible(false);
        return;
      }
      const t = ((timeMs + (i * STEAM_MS) / STEAM) % STEAM_MS) / STEAM_MS;
      s.setPosition(Math.round(x + Math.sin(t * 6 + i) * 1.5), Math.round(y - t * STEAM_RISE))
        .setAlpha(0.8 * (1 - t))
        .setVisible(true);
    });
  }

  destroy() {
    this.img.destroy();
    for (const s of this.steam) s.destroy();
    this.steam = [];
  }
}
