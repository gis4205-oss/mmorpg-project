import { describe, expect, it } from 'vitest';
import {
  cleanDecorLabel,
  decorFish,
  decorFishText,
  encodeDecorFish,
  nextPrintFish,
  recipeById,
  itemById,
} from '../src/index.ts';

describe('물고기 탁본·어항', () => {
  it('label ↔ 물고기: 탁본은 크기까지, 어항은 이름만, 모르는 값은 없음', () => {
    expect(decorFish('fish_print', 'crucian:23.4')).toEqual({ id: 'crucian', cm: 23.4 });
    expect(decorFish('fish_tank', 'carp')).toEqual({ id: 'carp' });
    expect(decorFish('fish_tank', 'carp:40')).toEqual({ id: 'carp' });
    expect(decorFish('fish_print', 'crucian')).toBeUndefined();
    expect(decorFish('fish_print', 'hoe:3')).toBeUndefined();
    expect(decorFish('fish_print', 'crucian:-1')).toBeUndefined();
    expect(decorFish('chest', 'crucian:2')).toBeUndefined();
    expect(encodeDecorFish({ id: 'crucian', cm: 23.4 })).toBe('crucian:23.4');
    expect(decorFishText({ id: 'crucian', cm: 23.4 })).toBe('붕어 23.4cm');
    expect(decorFishText({ id: 'carp' })).toBe('잉어');
  });

  it('DB label 정리: 상자는 이름표, 탁본·어항은 물고기, 나머지는 빈 글', () => {
    expect(cleanDecorLabel('chest', '씨앗')).toBe('씨앗');
    expect(cleanDecorLabel('fish_print', 'carp:55')).toBe('carp:55');
    expect(cleanDecorLabel('fish_print', '<script>')).toBe('');
    expect(cleanDecorLabel('fish_tank', 'crucian')).toBe('crucian');
    expect(cleanDecorLabel('bed', 'crucian')).toBe('');
  });

  it('탁본 E: 기록 있는 물고기를 도감 순서로 돌고, 기록이 없으면 없음', () => {
    const sizes = { carp: 55, crucian: 21.5 };
    expect(nextPrintFish(undefined, undefined)).toBeUndefined();
    expect(nextPrintFish({}, undefined)).toBeUndefined();
    const a = nextPrintFish(sizes, undefined)!;
    const b = nextPrintFish(sizes, a)!;
    const c = nextPrintFish(sizes, b)!;
    expect([a.id, b.id, c.id]).toEqual(['crucian', 'carp', 'crucian']);
    expect(a.cm).toBe(21.5);
  });

  it('탁본은 작업대에서 만들고, 판매가가 재료값보다 낮음 (만들어 팔아 골드를 벌지 못하게)', () => {
    const r = recipeById('fish_print')!;
    expect(r.station).toBe('craft');
    const sell = itemById('fish_print')!.sellPrice!;
    // 재료 최저값: 나무 4 + 가장 싼 일반 물고기
    const wood = itemById('wood')!.sellPrice! * 4;
    expect(sell).toBeLessThan(wood + 30);
  });
});
