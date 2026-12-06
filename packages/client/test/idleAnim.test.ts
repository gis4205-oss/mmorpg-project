// 가만히 서 있기·주민 몸짓 그림 (art/character.ts extra, art/outfitSprites.ts)
import { describe, expect, it } from 'vitest';
import { outfitFromLook } from '@mmo/shared';
import { CHAR_H, CHAR_W, EXTRA, drawOutfit, type PixelBuf } from '../src/art/character.ts';
import { IDLE_STEPS, gestureFor } from '../src/art/outfitSprites.ts';

/** (col, row) 칸의 픽셀 (RGBA 배열) */
const cell = (buf: PixelBuf, col: number, row: number) => {
  const out: number[] = [];
  for (let y = 0; y < CHAR_H; y++)
    for (let x = 0; x < CHAR_W; x++) {
      const i = ((row * CHAR_H + y) * buf.w + col * CHAR_W + x) * 4;
      out.push(...buf.data.subarray(i, i + 4));
    }
  return out;
};
/** 칸 안에서 처음 불투명 픽셀이 있는 줄 */
const topRow = (px: number[]) => {
  for (let y = 0; y < CHAR_H; y++)
    for (let x = 0; x < CHAR_W; x++) if (px[(y * CHAR_W + x) * 4 + 3]) return y;
  return -1;
};
const rowsOf = (px: number[], from: number, to: number) =>
  px.slice(from * CHAR_W * 4, (to + 1) * CHAR_W * 4);

describe('가만히 서 있기·몸짓 그림', () => {
  const { walk, extra } = drawOutfit(outfitFromLook(0));

  it('extra 시트: EXTRA 열 × 4방향', () => {
    expect([extra.w, extra.h]).toEqual([CHAR_W * Object.keys(EXTRA).length, CHAR_H * 4]);
  });

  it('숨쉬기: 윗몸만 1px 내려가고 신발은 그대로', () => {
    for (let r = 0; r < 4; r++) {
      const stand = cell(walk, 0, r);
      const breathe = cell(extra, EXTRA.breathe, r);
      expect(topRow(breathe)).toBe(topRow(stand) + 1);
      expect(rowsOf(breathe, 28, CHAR_H - 1)).toEqual(rowsOf(stand, 28, CHAR_H - 1));
    }
  });

  it('깜빡임: 얼굴이 보이면 눈만 바뀌고, 뒷모습은 서 있는 그림과 같음', () => {
    const stand = cell(walk, 0, 0);
    const blink = cell(extra, EXTRA.blink, 0);
    expect(blink).not.toEqual(stand);
    expect(rowsOf(blink, 12, CHAR_H - 1)).toEqual(rowsOf(stand, 12, CHAR_H - 1));
    expect(cell(extra, EXTRA.blink, 3)).toEqual(cell(walk, 0, 3));
  });

  it('끄덕임은 머리만 내려감, 기뻐하기는 서 있는 그림과 다름', () => {
    for (let r = 0; r < 4; r++) {
      const stand = cell(walk, 0, r);
      const nod = cell(extra, EXTRA.nod, r);
      expect(topRow(nod)).toBe(topRow(stand) + 1);
      expect(rowsOf(nod, 24, CHAR_H - 1)).toEqual(rowsOf(stand, 24, CHAR_H - 1));
      expect(cell(extra, EXTRA.cheer, r)).not.toEqual(stand);
    }
  });

  it('숨쉬기 한 바퀴는 5초 안, 눈 깜빡임은 짧게', () => {
    const total = IDLE_STEPS.reduce((n, [, ms]) => n + ms, 0);
    expect(total).toBeLessThan(5000);
    const blink = IDLE_STEPS.find(([w]) => w === 'blink');
    expect(blink?.[1]).toBeLessThanOrEqual(150);
  });

  it('주민 몸짓: 느낌표 말은 기뻐하기, 묻는 말·보통 말은 끄덕임', () => {
    expect(gestureFor('고마워!')).toBe('cheer');
    expect(gestureFor('정말이야?!')).toBe('nod');
    expect(gestureFor('오늘은 바람이 좋네.')).toBe('nod');
  });
});
