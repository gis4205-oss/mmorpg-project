import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ICON_SHEETS } from '@mmo/shared';

// PNG 머리(IHDR)의 너비·높이
const pngSize = (file: string) => {
  const b = readFileSync(join(__dirname, '../public/assets', file));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

describe('아이콘 그림판 크기', () => {
  it('ICON_SHEETS의 칸 수가 실제 그림 크기와 같음 (다르면 가방 아이콘이 찌그러짐)', () => {
    for (const [name, sheet] of Object.entries(ICON_SHEETS)) {
      const { w, h } = pngSize(sheet.file);
      expect({ name, w, h }).toEqual({ name, w: sheet.cols * 16, h: sheet.rows * 16 });
    }
  });
});
