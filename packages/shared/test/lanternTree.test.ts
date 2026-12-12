import { describe, expect, it } from 'vitest';
import {
  LANTERN_TREE_MAX,
  lanternTreeLabel,
  lanternTreeLine,
  lanternTreeLit,
  lanternTreeStage,
} from '../src/index.ts';

describe('광장 첫 등불 나무', () => {
  it('마친 사람 수 → 단계·켤 등불 수·이름표', () => {
    expect(lanternTreeStage(0)).toBe(0);
    expect(lanternTreeStage(1)).toBe(1);
    expect(lanternTreeStage(3)).toBe(1);
    expect(lanternTreeStage(4)).toBe(2);
    expect(lanternTreeStage(8)).toBe(2);
    expect(lanternTreeStage(9)).toBe(3);
    expect(lanternTreeLit(-1)).toBe(0);
    expect(lanternTreeLit(5)).toBe(5);
    expect(lanternTreeLit(100)).toBe(LANTERN_TREE_MAX);
    expect(lanternTreeLabel(0)).toContain('씨앗');
    expect(lanternTreeLabel(27)).toContain('27');
  });

  it('주민 한마디는 등불 수 구간마다, 아무도 안 마쳤으면 없음', () => {
    expect(lanternTreeLine('solip', 0)).toBeUndefined();
    expect(lanternTreeLine('solip', 1)).toContain('풀 한 포기');
    expect(lanternTreeLine('mulgyeol', 5)).toContain('그물');
    expect(lanternTreeLine('morak', 12)).toContain('이어 켠');
    expect(lanternTreeLine('neoul', 5, 22)).toContain('등대가 쉬는 밤');
    expect(lanternTreeLine('neoul', 5, 12)).toBeUndefined();
  });
});
