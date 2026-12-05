// 봄 꽃 축제·여름 바닷가 축제 기간·낼 수 있는 것·그림 단계·알림, 네 계절 축제가 겹치지 않음
import { describe, expect, it } from 'vitest';
import {
  BLOSSOM_FEST,
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  DECOR_POINTS,
  HARVEST_FEST,
  SEASIDE_FEST,
  STARLIGHT_FEST,
  decorAllowed,
  festStage,
  isFestDay,
  itemById,
  itemSources,
  seasonFestNotice,
} from '../src/index.ts';

const day = (season: number, n: number, year = 0) =>
  year * DAYS_PER_YEAR + season * DAYS_PER_SEASON + n - 1;
const FESTS = [BLOSSOM_FEST, SEASIDE_FEST, HARVEST_FEST, STARLIGHT_FEST];

describe('봄 꽃 축제·여름 바닷가 축제', () => {
  it('봄·여름 22~28일, 하루에 축제는 많아야 하나', () => {
    expect(isFestDay(BLOSSOM_FEST, day(0, 22))).toBe(true);
    expect(isFestDay(BLOSSOM_FEST, day(0, 28))).toBe(true);
    expect(isFestDay(BLOSSOM_FEST, day(0, 21))).toBe(false);
    expect(isFestDay(SEASIDE_FEST, day(1, 22, 2))).toBe(true);
    expect(isFestDay(SEASIDE_FEST, day(0, 22))).toBe(false);
    for (let d = 0; d < DAYS_PER_YEAR; d++)
      expect(FESTS.filter((f) => isFestDay(f, d)).length).toBeLessThanOrEqual(1);
  });

  it('낼 수 있는 것: 꽃수레는 들꽃·봄 작물, 모래성은 조개·소라·해초', () => {
    for (const id of ['wildflower', 'spinach', 'strawberry', 'cherry_radish'])
      expect(BLOSSOM_FEST.accepts(id)).toBe(true);
    for (const id of ['pumpkin', 'clam', 'tomato']) expect(BLOSSOM_FEST.accepts(id)).toBe(false);
    for (const id of ['clam', 'conch', 'seaweed']) expect(SEASIDE_FEST.accepts(id)).toBe(true);
    for (const id of ['pearl', 'wildflower', 'watermelon'])
      expect(SEASIDE_FEST.accepts(id)).toBe(false);
  });

  it('그림 단계는 모인 수의 1/3·2/3·다 참', () => {
    const f = BLOSSOM_FEST;
    expect(festStage(f, 0)).toBe(0);
    expect(festStage(f, f.goal / 3)).toBe(1);
    expect(festStage(f, (f.goal * 2) / 3)).toBe(2);
    expect(festStage(f, f.goal - 1)).toBe(2);
    expect(festStage(f, f.goal)).toBe(3);
  });

  it('알림: 첫날은 모두에게, 그 뒤는 접속할 때만', () => {
    expect(seasonFestNotice(day(0, 22), false)).toContain('봄 꽃 축제가 시작됐어요');
    expect(seasonFestNotice(day(0, 23), false)).toBeNull();
    expect(seasonFestNotice(day(0, 23), true)).toContain('봄 꽃 축제 중이에요');
    expect(seasonFestNotice(day(1, 22), false)).toContain('여름 바닷가 축제가 시작됐어요');
    expect(seasonFestNotice(day(2, 22), false)).toContain('가을 수확제');
    expect(seasonFestNotice(day(3, 22), false)).toContain('겨울 별빛 축제');
    expect(seasonFestNotice(day(0, 10), true)).toBeNull();
  });

  it('기념품은 밖 꾸미기, 팔 수 없음, 섬 별점 6', () => {
    for (const [id, kind] of [
      ['flower_arch', 'flower_arch'],
      ['shell_chime', 'shell_chime'],
    ] as const) {
      const item = itemById(id)!;
      expect(item.sellPrice ?? 0).toBe(0);
      expect(decorAllowed(kind, 'farm')).toBe(true);
      expect(decorAllowed(kind, 'house')).toBe(false);
      expect(DECOR_POINTS[kind]).toBe(6);
      expect(itemSources(id).join()).toContain('축제 기념품');
    }
  });
});
