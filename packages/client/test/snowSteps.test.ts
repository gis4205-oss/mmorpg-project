// 눈 발자국 (src/world/snowSteps.ts)
import { describe, expect, it } from 'vitest';
import { SNOW_SWEEP_SPOT, TILE_SIZE } from '@mmo/shared';
import {
  STEP_FADE_MS,
  STEP_PX,
  drawStep,
  nextStep,
  stepAlpha,
  sweepingAt,
} from '../src/world/snowSteps.ts';
import { PROP_GRIP, drawHeldProp } from '../src/art/residentPropArt.ts';
import { SNOW_PX, snowHeapAt } from '../src/world/winterView.ts';

describe('눈 발자국', () => {
  it('처음 본 사람은 자리만, 걸음마다 왼발·오른발 번갈아', () => {
    const a = nextStep(undefined, { x: 100, y: 100 });
    expect(a.print).toBeNull();
    // 조금 움직이면 아직 없음
    const b = nextStep(a.trail, { x: 102, y: 100 });
    expect(b.print).toBeNull();
    expect(b.trail).toBe(a.trail);
    // 오른쪽으로 한 걸음: 발자국은 걷는 쪽에 수직(위·아래)으로 벌어짐
    const c = nextStep(b.trail, { x: 100 + STEP_PX, y: 100 });
    const d = nextStep(c.trail, { x: 100 + STEP_PX * 2, y: 100 });
    expect(c.print).not.toBeNull();
    expect(d.print).not.toBeNull();
    expect(Math.sign(c.print!.y - 100)).toBe(-Math.sign(d.print!.y - 100));
    expect(c.print!.x).toBe(100 + STEP_PX);
  });

  it('순간이동(포털)은 발자국 없이 자리만', () => {
    const a = nextStep({ x: 0, y: 0, side: 1 }, { x: 300, y: 0 });
    expect(a.print).toBeNull();
    expect(a.trail).toMatchObject({ x: 300, y: 0 });
  });

  it('발자국은 눈 더미 안쪽에만 (흩어진 눈송이·둘레 그늘 위엔 없음)', () => {
    const W = 8;
    const px = new Uint8Array(W * 6);
    // 3×3 더미 (2~4, 1~3) + 떨어진 눈송이 하나 (6,4)
    for (let y = 1; y <= 3; y++) for (let x = 2; x <= 4; x++) px[y * W + x] = SNOW_PX.snow;
    px[4 * W + 6] = SNOW_PX.snow;
    expect(snowHeapAt(px, W, 3.5, 2.2)).toBe(true);
    expect(snowHeapAt(px, W, 2, 2)).toBe(false); // 가장자리
    expect(snowHeapAt(px, W, 6, 4)).toBe(false); // 눈송이
    expect(snowHeapAt(px, W, 0, 0)).toBe(false);
  });

  it('눈가루는 광장 쓰는 자리 5칸 안에서만', () => {
    const foot = (tx: number, ty: number) => ({
      x: tx * TILE_SIZE + TILE_SIZE / 2,
      y: ty * TILE_SIZE + TILE_SIZE,
    });
    expect(sweepingAt(foot(SNOW_SWEEP_SPOT.x, SNOW_SWEEP_SPOT.y))).toBe(true);
    expect(sweepingAt(foot(SNOW_SWEEP_SPOT.x + 5, SNOW_SWEEP_SPOT.y - 5))).toBe(true);
    expect(sweepingAt(foot(SNOW_SWEEP_SPOT.x - 6, SNOW_SWEEP_SPOT.y))).toBe(false);
  });

  it('내리는 눈에 천천히 덮임', () => {
    expect(stepAlpha(0)).toBeGreaterThan(0.5);
    expect(stepAlpha(STEP_FADE_MS / 2)).toBeLessThan(stepAlpha(0));
    expect(stepAlpha(STEP_FADE_MS)).toBe(0);
  });

  it('그림: 발자국 2×2는 다 칠함, 빗자루 손잡이는 그림 안', () => {
    const s = drawStep();
    expect([s.w, s.h]).toEqual([2, 2]);
    for (let i = 0; i < 4; i++) expect(s.data[i * 4 + 3]).toBe(255);
    const b = drawHeldProp('broom');
    const [gx, gy] = PROP_GRIP.broom;
    expect(gx).toBeLessThan(b.w);
    expect(gy).toBeLessThan(b.h);
    expect(b.data[(gy * b.w + gx) * 4 + 3]).toBe(255);
  });
});
