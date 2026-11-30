// 아이템 도감 (운영자 페이지): 모든 아이템이 얻는 곳을 하나 이상 가짐
import { describe, expect, it } from 'vitest';
import { ITEMS, itemCatalog, itemSources, oddsText } from '../src/index.ts';

describe('아이템 도감', () => {
  it('모든 아이템에 얻는 곳이 하나 이상', () => {
    const missing = ITEMS.filter((i) => itemSources(i.id).length === 0).map((i) => i.id);
    expect(missing).toEqual([]);
  });

  it('도감 항목에 등급·아이콘·가격', () => {
    const cat = itemCatalog();
    expect(cat).toHaveLength(ITEMS.length);
    const feather = cat.find((c) => c.id === 'rainbow_feather')!;
    expect(feather.grade).toBe('legendary');
    expect(feather.sources.join()).toContain('1/20,000');
  });

  it('얻는 곳 예시', () => {
    expect(itemSources('wood').join()).toContain('바람숲');
    expect(itemSources('eel').join()).toContain('물안개 습지');
    expect(itemSources('eel').join()).toContain('밤');
    expect(itemSources('golden_mushroom').join()).toContain('행운 굴림 (바람숲)');
    expect(itemSources('copper_axe').join()).toContain('업그레이드');
    expect(itemSources('cherry_radish_seed').join()).toContain('떠돌이 상인');
  });

  it('확률 글자', () => {
    expect(oddsText(0.01)).toBe('1/100 (1%)');
    expect(oddsText(0.00005)).toBe('1/20,000 (0.005%)');
  });
});
