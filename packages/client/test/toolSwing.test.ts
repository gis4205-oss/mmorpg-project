// 도구 동작 (shared toolPose, art/character.ts act, world/toolFx.ts)
import { describe, expect, it } from 'vitest';
import { TOOL_POSES, outfitFromLook, toolPose } from '@mmo/shared';
import { ACT_COLS, ACT_PHASE_MS, CHAR_H, CHAR_W, drawOutfit } from '../src/art/character.ts';
import { ACT_MS, actKey } from '../src/art/outfitSprites.ts';
import { CHIP_COLORS, HIT_OFFSET, parseActKey } from '../src/world/toolFx.ts';

describe('도구 동작', () => {
  it('들고 있는 아이템 → 동작 모양', () => {
    expect(toolPose('hoe')).toBe('hoe');
    expect(toolPose('iron_hoe')).toBe('hoe');
    expect(toolPose('copper_watering_can')).toBe('water');
    expect(toolPose('axe')).toBe('axe');
    expect(toolPose('iron_pickaxe')).toBe('pick');
    expect(toolPose('sickle')).toBe('sickle');
    expect(toolPose('good_rod')).toBe('rod');
    expect(toolPose('spinach_seed')).toBe('hand');
    expect(toolPose(undefined)).toBe('hand');
  });

  it('act 시트: 모양마다 3단계, 같은 방향 안에서 칸마다 그림이 다름', () => {
    const { act, walk } = drawOutfit(outfitFromLook(0));
    expect(ACT_COLS).toBe(TOOL_POSES.length * 3);
    const cell = (buf: typeof act, c: number, r: number) => {
      const out: number[] = [];
      for (let y = 0; y < CHAR_H; y++)
        for (let x = 0; x < CHAR_W; x++) {
          const i = ((r * CHAR_H + y) * buf.w + c * CHAR_W + x) * 4;
          out.push(buf.data[i + 3]!, buf.data[i]!);
        }
      return out.join(',');
    };
    for (let r = 0; r < 4; r++) {
      const stand = cell(walk, 0, r);
      // 뒷모습의 물뿌리개는 몸에 가려 단계마다 같을 수 있음 → 서 있는 그림과만 비교
      for (let c = 0; c < ACT_COLS; c++) expect(cell(act, c, r)).not.toBe(stand);
    }
  });

  it('동작 길이·애니메이션 키', () => {
    expect(ACT_MS).toBe(ACT_PHASE_MS.reduce((a, b) => a + b, 0));
    expect(parseActKey(actKey('a:b', 'left', 'axe'))).toEqual(['axe', 'left']);
    expect(parseActKey('walk:x:down')).toBeNull();
  });

  it('부스러기: 휘두르는 도구만, 네 방향 모두 닿는 자리', () => {
    expect(Object.keys(CHIP_COLORS).sort()).toEqual(['axe', 'hoe', 'pick', 'sickle']);
    expect(Object.keys(HIT_OFFSET).sort()).toEqual(['down', 'left', 'right', 'up']);
  });
});

describe('도구 그림이 칸 안에', () => {
  it('어느 방향·모양·단계도 칸 밖으로 잘리는 점이 없음', async () => {
    const { actFrame } = await import('../src/art/character.ts');
    const bad: string[] = [];
    for (const view of ['front', 'side', 'back'] as const)
      for (const pose of TOOL_POSES)
        for (let phase = 0; phase < 3; phase++) {
          const n = actFrame(outfitFromLook(0), view, pose, phase).clipped;
          if (n) bad.push(`${view}/${pose}/${phase}: ${n}`);
        }
    expect(bad).toEqual([]);
  });
});
