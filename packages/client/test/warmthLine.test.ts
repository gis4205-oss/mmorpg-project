// 집 안 HUD 집 온기 한 줄 (ui/warmthLine.ts)
import { describe, expect, it } from 'vitest';
import { warmthLine } from '../src/ui/warmthLine.ts';

describe('집 온기 HUD 한 줄', () => {
  it('등불 칸과 이름만, 숫자 없음', () => {
    expect(warmthLine(3, '아늑한 집')).toBe('✦ 집 온기 ◆◆◆◇◇ 아늑한 집 (누르면 자세히)');
    expect(warmthLine(1, '갓 지은 집', true)).toBe('✦ 집 온기 ◆◇◇◇◇ 갓 지은 집');
    expect(warmthLine(9, '온기 가득한 집', true)).toBe('✦ 집 온기 ◆◆◆◆◆ 온기 가득한 집');
    expect(warmthLine(0, 'x', true)).toContain('◆◇◇◇◇');
  });
});
