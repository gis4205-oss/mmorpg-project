// 모닥불 (world/campfire.ts)·바닷가 맵 자리, 별 보기 하늘 띠 (ui/stargaze.ts skyBand)
import { describe, expect, it } from 'vitest';
import { mapInfo, tileBlocked } from '@mmo/shared';
import {
  BASE_H,
  BASE_W,
  FLAME_FRAMES,
  FLAME_H,
  FLAME_W,
  GLOW_H,
  GLOW_W,
  campfireLit,
  drawCampfireBase,
  drawFireGlow,
  drawFlame,
} from '../src/world/campfire.ts';
import { SKY_SEEN, skyBand } from '../src/ui/stargaze.ts';
import type { PixelBuf } from '../src/art/character.ts';

const filled = (p: PixelBuf, y: number) =>
  Array.from({ length: p.w }, (_, x) => p.alpha(x, y)).filter((a) => a > 0).length;

describe('모닥불 그림', () => {
  it('바닥·불꽃·번짐이 칸 안에 맞음', () => {
    for (const lit of [false, true]) {
      const b = drawCampfireBase(lit);
      expect([b.w, b.h, b.clipped]).toEqual([BASE_W, BASE_H, 0]);
    }
    for (let f = 0; f < FLAME_FRAMES; f++) {
      const p = drawFlame(f);
      expect([p.w, p.h, p.clipped]).toEqual([FLAME_W, FLAME_H, 0]);
    }
    const g = drawFireGlow();
    expect([g.w, g.h, g.clipped]).toEqual([GLOW_W, GLOW_H, 0]);
  });

  it('불꽃은 아래가 넓고 위로 좁아지며, 네 칸이 서로 다름', () => {
    const frames = Array.from({ length: FLAME_FRAMES }, (_, f) => drawFlame(f));
    for (const p of frames) {
      expect(filled(p, FLAME_H - 2)).toBeGreaterThan(filled(p, 4));
      expect(filled(p, FLAME_H - 2)).toBeGreaterThanOrEqual(6);
    }
    const keys = new Set(frames.map((p) => Buffer.from(p.data).toString('base64')));
    expect(keys.size).toBe(FLAME_FRAMES);
  });

  it('불이 붙으면 재 속에 불씨 (바닥 그림이 달라짐)', () => {
    const off = drawCampfireBase(false);
    const on = drawCampfireBase(true);
    expect(Buffer.from(on.data).equals(Buffer.from(off.data))).toBe(false);
  });

  it('불은 17:30~06:30, 비 오는 날은 꺼짐 (서버 굽기와 같은 shared campfireBurning)', () => {
    expect(campfireLit(12, 0, 'sunny')).toBe(false);
    expect(campfireLit(17, 30, 'sunny')).toBe(true);
    expect(campfireLit(1, 0, 'snow')).toBe(true);
    expect(campfireLit(20, 0, 'wind')).toBe(true);
    expect(campfireLit(20, 0, undefined)).toBe(true);
    expect(campfireLit(20, 0, 'rain')).toBe(false);
    expect(campfireLit(6, 30, 'sunny')).toBe(false);
  });
});

describe('바닷가 모닥불 자리', () => {
  it('점 campfire가 있고 그 칸은 막힘, 둘레 네 칸은 지나갈 수 있음', () => {
    const info = mapInfo('beach');
    const p = info.points.campfire;
    expect(p).toBeDefined();
    expect(tileBlocked(info.grid, p!.tileX, p!.tileY)).toBe(true);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      expect(tileBlocked(info.grid, p!.tileX + dx!, p!.tileY + dy!)).toBe(false);
  });
});

describe('별 보기 하늘 띠', () => {
  it('맨 위는 가장 어두운 띠, 맨 아래는 가장 밝은 띠, 아래로 갈수록 밝아짐', () => {
    const H = 96;
    for (let x = 0; x < 8; x++) {
      expect(skyBand(x, 0, H)).toBe(0);
      expect(skyBand(x, H - 1, H)).toBe(SKY_SEEN.length - 1);
    }
    const avg = (y: number) => {
      let s = 0;
      for (let x = 0; x < 16; x++) for (let k = 0; k < 4; k++) s += skyBand(x, y + k, H);
      return s / 64;
    };
    for (let y = 0; y + 8 < H - 4; y += 8) expect(avg(y + 8)).toBeGreaterThanOrEqual(avg(y));
  });

  it('띠 사이 줄은 점찍기: 같은 줄에서 4×4 문턱에 따라 두 띠가 섞임', () => {
    const H = 96;
    // 0단계와 1단계 한가운데 줄 (level ≈ 0.5)
    const y = Math.round((0.5 / (SKY_SEEN.length - 1)) * (H - 1));
    const row = new Set(Array.from({ length: 8 }, (_, x) => skyBand(x, y, H)));
    expect([...row].sort()).toEqual([0, 1]);
  });
});
