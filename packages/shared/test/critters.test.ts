import { describe, expect, it } from 'vitest';
import {
  CRITTERS,
  HEART_GIFTS,
  MAX_HEARTS,
  cleanBonds,
  critterById,
  feed,
  fedTodayText,
  heartsText,
  itemById,
  mapInfo,
  wanderStep,
} from '../src/index.ts';

const squirrel = critterById('squirrel')!;

describe('친해지기', () => {
  it('모든 동물의 먹이·선물은 있는 아이템, 맵에 설 자리가 있음', () => {
    for (const c of CRITTERS) {
      for (const id of c.likes) expect(itemById(id), id).toBeDefined();
      for (const g of c.gifts) expect(itemById(g.itemId), g.itemId).toBeDefined();
      expect(mapInfo(c.map)).toBeDefined();
    }
    expect(new Set(CRITTERS.map((c) => c.frame)).size).toBe(CRITTERS.length);
  });

  it('좋아하는 먹이만, 하루 한 번', () => {
    expect(feed(squirrel, undefined, 'stone', 1, () => 0)).toEqual({
      ok: false,
      reason: 'dislike',
    });
    const r = feed(squirrel, undefined, 'wild_berry', 1, () => 0);
    expect(r).toMatchObject({ ok: true, gained: true, gift: null, bond: { hearts: 1, fedDay: 1 } });
    expect(feed(squirrel, { hearts: 1, fedDay: 1 }, 'wild_berry', 1, () => 0)).toEqual({
      ok: false,
      reason: 'fed_today',
    });
  });

  it('하트 3·6·10에 그 선물, 단짝은 가끔 첫 선물', () => {
    HEART_GIFTS.forEach((h, i) => {
      const r = feed(squirrel, { hearts: h - 1, fedDay: 0 }, 'pinecone', 1, () => 0.99);
      expect(r.ok && r.gift).toEqual(squirrel.gifts[i]);
    });
    const best = { hearts: MAX_HEARTS, fedDay: 0 };
    expect(feed(squirrel, best, 'pinecone', 1, () => 0)).toMatchObject({
      gained: false,
      gift: squirrel.gifts[0],
    });
    expect(feed(squirrel, best, 'pinecone', 1, () => 0.99)).toMatchObject({ gift: null });
  });

  it('돌아다니기: 처음 자리 근처, 막힌 칸은 안 감', () => {
    const home = { x: 10, y: 10 };
    expect(
      wanderStep(
        home,
        home,
        () => 0.99,
        () => false,
      ),
    ).toEqual(home);
    expect(
      wanderStep(
        home,
        home,
        () => 0,
        () => false,
      ),
    ).toEqual({ x: 11, y: 10 });
    expect(
      wanderStep(
        home,
        home,
        () => 0,
        () => true,
      ),
    ).toEqual(home);
    expect(
      wanderStep(
        { x: 14, y: 10 },
        home,
        () => 0,
        () => false,
      ),
    ).toEqual({ x: 14, y: 10 });
  });

  it('DB 값 정리, 하트 표시', () => {
    expect(
      cleanBonds({ squirrel: { hearts: 99, fedDay: 3 }, nope: { hearts: 1 }, frog: 'x' }),
    ).toEqual({ squirrel: { hearts: MAX_HEARTS, fedDay: 3 } });
    expect(heartsText(3)).toBe('♥♥♥♡♡♡♡♡♡♡');
  });

  it('오늘 이미 먹은 동물 안내: 두 마리 사는 동물은 하트를 같이 쓴다고', () => {
    expect(fedTodayText(squirrel)).toBe(
      '오늘은 벌써 다람쥐 한 마리에게 먹이를 줬어요 (다람쥐끼리 하트를 같이 써서 하루 한 번). 내일 또 와요.',
    );
    expect(fedTodayText(critterById('bat')!)).toBe('박쥐는 오늘 배불러요. 내일 또 와요.');
  });
});
