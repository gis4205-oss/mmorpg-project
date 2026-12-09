// 가게 주인 심부름 이야기 (keeperStories.ts): 가게 여섯마다 이야기 하나, 진행 상태·저장 정리
import { describe, expect, it } from 'vitest';
import {
  KEEPER_STORIES,
  SHOP_KEEPERS,
  STORY_MIN_HEARTS,
  cleanErrands,
  cleanResidentBonds,
  deliveryFor,
  errandState,
  itemById,
  residentById,
  storyOfKeeper,
  type Errand,
  type ResidentBonds,
} from '../src/index.ts';

describe('가게 주인 심부름 이야기', () => {
  it('가게 여섯에 하나씩, 있는 주민·있는 선물, 세 장, 말은 짧게', () => {
    expect(KEEPER_STORIES.map((s) => s.keeper).sort()).toEqual(
      SHOP_KEEPERS.map((k) => k.id).sort(),
    );
    for (const s of KEEPER_STORIES) {
      expect(residentById(s.resident), s.keeper).toBeDefined();
      const gift = itemById(s.gift.itemId);
      expect(gift, s.gift.itemId).toBeDefined();
      // 한 번 받는 작은 선물 (골드로 바꿔도 크지 않게)
      expect((gift!.sellPrice ?? 0) * s.gift.quantity).toBeLessThanOrEqual(200);
      expect(s.chapters).toHaveLength(3);
      for (const c of s.chapters)
        for (const line of [c.ask, c.carry, c.reply, c.thanks]) {
          expect(line.length).toBeGreaterThan(5);
          expect(line.length, line).toBeLessThanOrEqual(60);
        }
    }
    expect(STORY_MIN_HEARTS).toEqual([0, 1, 2]);
  });

  it('맡기 → 전하러 가는 중 → 돌아가는 중 → 그날은 내일, 하트가 모자라면 잠김, 셋 다 마치면 끝', () => {
    const s = storyOfKeeper('fish')!;
    const day = 500;
    const at = (bonds: ResidentBonds | undefined) => errandState(s, bonds, day);
    expect(at(undefined)).toEqual({ kind: 'offer', ch: 0 });
    const b = (points: number, errand?: Errand): ResidentBonds => ({
      [s.resident]: {
        points,
        talkDay: -1,
        gifted: 0,
        ...(errand ? { errands: { fish: errand } } : {}),
      },
    });
    expect(at(b(0, { ch: 0, step: 'deliver', day: -1 }))).toEqual({ kind: 'deliver', ch: 0 });
    expect(at(b(0, { ch: 0, step: 'return', day: -1 }))).toEqual({ kind: 'return', ch: 0 });
    expect(at(b(0, { ch: 1, day }))).toEqual({ kind: 'tomorrow', ch: 1 });
    // 다음 날: 둘째 장은 하트 1부터
    expect(at(b(50, { ch: 1, day: day - 1 }))).toEqual({ kind: 'locked', ch: 1, hearts: 1 });
    expect(at(b(100, { ch: 1, day: day - 1 }))).toEqual({ kind: 'offer', ch: 1 });
    expect(at(b(150, { ch: 2, day: day - 1 }))).toEqual({ kind: 'locked', ch: 2, hearts: 2 });
    expect(at(b(500, { ch: 3, day }))).toEqual({ kind: 'done' });
    // 주민에게 전할 것: 그 주민에게 가는 중인 이야기 (너울은 대장간·옷가게 둘)
    const neoul: ResidentBonds = {
      neoul: {
        points: 0,
        talkDay: -1,
        gifted: 0,
        errands: { smith: { ch: 0, day: -1 }, tailor: { ch: 0, step: 'deliver', day: -1 } },
      },
    };
    expect(deliveryFor('neoul', neoul)?.keeper).toBe('tailor');
    expect(deliveryFor('solip', neoul)).toBeUndefined();
  });

  it('저장 정리: 모르는 가게·이상한 값은 버리고, 다 마친 이야기는 맡은 장이 없음', () => {
    expect(cleanErrands(undefined)).toBeUndefined();
    expect(
      cleanErrands({
        produce: { ch: 1, step: 'return', day: 9 },
        fish: { ch: 9, step: 'deliver', day: 3 },
        bakery: { ch: 1, day: 1 },
        grocer: { ch: 'x', step: 'fly', day: 1.5 },
      }),
    ).toEqual({
      produce: { ch: 1, step: 'return', day: 9 },
      fish: { ch: 3, day: 3 },
      grocer: { ch: 0, day: -1 },
    });
    const bonds = cleanResidentBonds({
      solip: { points: 30, talkDay: 1, gifted: 0, errands: { produce: { ch: 1, day: 4 } } },
      bori: { points: 0, talkDay: 1, gifted: 0, errands: { nope: { ch: 1, day: 4 } } },
    });
    expect(bonds.solip?.errands).toEqual({ produce: { ch: 1, day: 4 } });
    expect(bonds.bori?.errands).toBeUndefined();
  });
});
