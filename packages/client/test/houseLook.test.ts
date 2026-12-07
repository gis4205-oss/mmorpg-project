// 바깥 꾸밈(shared houseStyle.ts)의 처음 지붕·벽 색이 집 타일 그림 색(scripts/lib/palette.mjs)과 같은지
// — 다르면 화면이 지붕·벽 색을 못 바꿈 (world/houseExterior.ts는 처음 색을 찾아 산 색으로 바꿈)
import { describe, expect, it } from 'vitest';
import { DEFAULT_EXTERIOR, houseStyleById } from '@mmo/shared';
import { C, TREE } from '../scripts/lib/palette.mjs';

describe('바깥 꾸밈 처음 색', () => {
  it('붉은 기와 = 기와 5단계, 크림 회벽 = 회벽·그늘', () => {
    expect(houseStyleById(DEFAULT_EXTERIOR.roof)?.colors).toEqual(TREE.roof);
    expect(houseStyleById(DEFAULT_EXTERIOR.siding)?.colors).toEqual([C.wall, C.wallDark]);
  });
});
