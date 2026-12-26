// 연날리기(kite.ts)·요리 대회(cookoff.ts)·숨바꼭질(hideSeek.ts) 규칙
import { describe, expect, it } from 'vitest';
import {
  COOKOFF_GIFT,
  COOKOFF_PRIZES,
  COOKOFF_TABLE,
  COOKOFF_TRIES,
  COOKOFF_TROPHY,
  COOK_JUDGES,
  COOK_THEMES,
  DAYS_PER_SEASON,
  DERBY_PRIZES,
  HIDE_KINDS,
  HIDE_SIGN,
  HIDE_TITLE,
  HIDE_TITLE_ESCAPED,
  HIDE_TITLE_FOUND,
  KITE_GIFT,
  KITE_GOOD_MS,
  KITE_IDS,
  KITE_PERFECT_MS,
  KITE_START,
  KITE_TITLE,
  KITE_TITLE_AT,
  addHide,
  allTitles,
  cleanCollection,
  cleanCookoff,
  cookoffDishes,
  cleanHide,
  cleanKite,
  cookJudges,
  cookScore,
  cookTheme,
  cookoffHudLine,
  cookoffLetter,
  cookoffOn,
  cookoffOver,
  cookoffPlateText,
  hideEndText,
  hideSeekers,
  hideTitleDone,
  inHideZone,
  isCookoffDay,
  isDerbyDay,
  isDish,
  itemById,
  itemSources,
  kiteCap,
  kiteGrade,
  kiteMove,
  kiteProblem,
  kiteTitleDone,
  lastCookoffDay,
  nearCookoff,
  nearHideSign,
  recordCookoff,
  residentById,
  seasonCalendar,
  sellerOf,
  spawnSpots,
  tileCenter,
} from '../src/index.ts';

const YEAR = DAYS_PER_SEASON * 4;
const SPRING = 16;
const WINTER = DAYS_PER_SEASON * 3 + 16;
const standable = (x: number, y: number) => spawnSpots('town').some((s) => s.x === x && s.y === y);

describe('연날리기', () => {
  it('바람 부는 언덕이 가장 높고, 비·눈이나 막힌 곳에서는 못 날림', () => {
    expect(kiteCap('hill', 'wind')).toBe(KITE_TITLE_AT);
    expect(kiteCap('hill', 'sunny')).toBeGreaterThan(kiteCap('farm', 'sunny'));
    for (const map of ['hill', 'beach', 'farm'] as const) {
      expect(kiteCap(map, 'wind')).toBeGreaterThan(kiteCap(map, 'sunny'));
      expect(kiteProblem(map, 'sunny')).toBeNull();
      for (const w of ['rain', 'snow'] as const) {
        expect(kiteCap(map, w)).toBe(0);
        expect(kiteProblem(map, w)).toBeTruthy();
      }
    }
    expect(kiteCap('cave', 'wind')).toBe(0);
    expect(kiteProblem('cave', 'wind')).toBeTruthy();
  });

  it('때를 맞출수록 높이, 바닥과 끝 사이에서만', () => {
    expect(kiteGrade(0)).toBe(2);
    expect(kiteGrade(-KITE_PERFECT_MS)).toBe(2);
    expect(kiteGrade(KITE_GOOD_MS)).toBe(1);
    expect(kiteGrade(-KITE_GOOD_MS - 1)).toBe(0);
    expect(kiteMove(KITE_START, -6, 80)).toBe(KITE_START);
    expect(kiteMove(75, 14, 80)).toBe(80);
    expect(kiteMove(40, 8, 80)).toBe(48);
  });

  it('연은 목공방에서, 별연만 팔지 않고 귀속', () => {
    for (const id of KITE_IDS) {
      const item = itemById(id)!;
      expect(item.kite).toBe(id);
      expect(sellerOf(item)).toBe(id === KITE_GIFT ? null : 'carpenter');
    }
    expect(itemById(KITE_GIFT)!.bound).toBe(true);
    expect(itemSources(KITE_GIFT).join()).toContain('100m');
  });

  it('기록 다듬기·칭호', () => {
    expect(cleanKite(null)).toBeUndefined();
    expect(cleanKite({ best: 'x' })).toBeUndefined();
    expect(cleanKite({ best: 9999, day: -1, gift: 'yes' })).toEqual({ best: KITE_TITLE_AT });
    expect(cleanKite({ best: 52, day: 3, gift: true })).toEqual({ best: 52, day: 3, gift: true });
    expect(kiteTitleDone({ best: KITE_TITLE_AT - 1 })).toBe(false);
    expect(kiteTitleDone({ best: KITE_TITLE_AT })).toBe(true);
    expect(allTitles()).toContain(KITE_TITLE);
  });
});

describe('요리 대회', () => {
  it('봄·겨울 17일 10~18시, 낚시 대회와 겹치지 않고 달력에 보임', () => {
    const days = Array.from({ length: YEAR }, (_, d) => d).filter(isCookoffDay);
    expect(days).toEqual([SPRING, WINTER]);
    for (const d of days) {
      expect(isDerbyDay(d)).toBe(false);
      const marks = seasonCalendar(d)[16]!.marks;
      expect(marks.map((m) => m.kind)).toEqual(['cookoff']);
      expect(marks[0]!.text).toContain(cookTheme(d).name);
    }
    expect(cookoffOn(SPRING, 9)).toBe(false);
    expect(cookoffOn(SPRING, 10)).toBe(true);
    expect(cookoffOn(SPRING, 18)).toBe(false);
    expect(cookoffOver(SPRING, SPRING, 17)).toBe(false);
    expect(cookoffOver(SPRING, SPRING, 18)).toBe(true);
    expect(cookoffOver(SPRING, SPRING + 1, 6)).toBe(true);
    expect(lastCookoffDay(SPRING - 1)).toBeNull();
    expect(lastCookoffDay(WINTER + 3)).toBe(WINTER);
    expect(lastCookoffDay(YEAR + 1)).toBe(WINTER);
  });

  it('주제 여섯이 여섯 대회 동안 한 번씩, 심사는 셋씩 돌아감', () => {
    const six = [0, 1, 2].flatMap((y) => [y * YEAR + SPRING, y * YEAR + WINTER]);
    expect(new Set(six.map((d) => cookTheme(d).id)).size).toBe(COOK_THEMES.length);
    const off = six.map((d) => {
      const j = cookJudges(d);
      expect(j).toHaveLength(3);
      return Object.keys(COOK_JUDGES).find((id) => !j.includes(id));
    });
    expect(new Set(off).size).toBe(4);
  });

  it('주제의 요리는 모두 낼 수 있는 요리, 심사 주민은 있는 주민', () => {
    for (const t of COOK_THEMES) {
      expect(new Set(t.dishes).size).toBe(t.dishes.length);
      for (const d of t.dishes) expect(isDish(d), `${t.id} ${d}`).toBe(true);
    }
    for (const id of Object.keys(COOK_JUDGES)) expect(residentById(id)).toBeTruthy();
  });

  it('주제에 맞는 싼 요리가 주제와 다른 비싼 요리를 이김, 같은 요리가 많으면 새로움이 줄어듦', () => {
    // 첫 봄의 주제는 속이 따뜻해지는 요리
    expect(cookTheme(SPRING).id).toBe('warm');
    const soup = cookScore('radish_soup', SPRING, 0);
    const gratin = cookScore('potato_gratin', SPRING, 0);
    expect(soup.theme).toBe(true);
    expect(soup.score).toBeGreaterThan(gratin.score);
    expect(cookScore('radish_soup', SPRING, 1).score).toBe(soup.score - 40);
    expect(cookScore('radish_soup', SPRING, 9).score).toBe(soup.score - 100);
    for (const t of COOK_THEMES)
      for (const d of t.dishes)
        for (const day of [SPRING, WINTER, YEAR + SPRING]) {
          const s = cookScore(d, day, 0).score;
          expect(Number.isInteger(s)).toBe(true);
          expect(s).toBeGreaterThanOrEqual(0);
          expect(s).toBeLessThanOrEqual(1000);
        }
  });

  it('하루 가장 좋은 접시만 기록, 낸 수는 늘 셈, 새 대회 날은 새로', () => {
    const a = recordCookoff(undefined, 16, 'radish_soup', 500, 10, true);
    expect(a).toEqual({
      improved: true,
      rec: {
        day: 16,
        score: 500,
        dish: 'radish_soup',
        at: 10,
        ok: true,
        tries: 1,
        dishes: ['radish_soup'],
      },
    });
    const b = recordCookoff(a.rec, 16, 'baked_potato', 500, 20, true);
    expect(b.improved).toBe(false);
    expect(b.rec).toEqual({ ...a.rec, tries: 2, dishes: ['radish_soup', 'baked_potato'] });
    const c = recordCookoff(b.rec, 16, 'crab_stew', 800, 30, true);
    expect(c.rec).toMatchObject({ dish: 'crab_stew', score: 800, tries: 3 });
    expect(recordCookoff(c.rec, 100, 'crab_stew', 100, 40, true).rec.tries).toBe(1);
    expect(cleanCookoff({ ...c.rec, tries: 99 })!.tries).toBe(COOKOFF_TRIES);
    expect(cleanCookoff({ ...c.rec, score: 5000 })).toBeUndefined();
    expect(cleanCookoff('x')).toBeUndefined();
    expect(cleanCookoff(c.rec)).toEqual(c.rec);
    expect(cleanCookoff({ ...c.rec, dishes: [1, 'crab_stew', null] })!.dishes).toEqual([
      'crab_stew',
    ]);
    expect(cookoffDishes({ dish: 'crab_stew' })).toEqual(['crab_stew']);
  });

  it('상금은 낚시 대회보다 적고, 국자는 팔 수 없음', () => {
    COOKOFF_PRIZES.forEach((p, i) => expect(p).toBeLessThan(DERBY_PRIZES[i]!));
    expect(itemById(COOKOFF_TROPHY)!.sellPrice ?? 0).toBe(0);
    expect(itemById(COOKOFF_GIFT.itemId)).toBeTruthy();
  });

  it('심사 상은 걸을 수 있는 칸 둘레, 가까이에서만', () => {
    expect(standable(COOKOFF_TABLE.x, COOKOFF_TABLE.y)).toBe(true);
    expect(standable(COOKOFF_TABLE.x + 1, COOKOFF_TABLE.y)).toBe(true);
    expect(nearCookoff({ x: COOKOFF_TABLE.x - 2, y: COOKOFF_TABLE.y + 2 })).toBe(true);
    expect(nearCookoff({ x: COOKOFF_TABLE.x - 3, y: COOKOFF_TABLE.y })).toBe(false);
    expect(nearCookoff({ x: COOKOFF_TABLE.x + 4, y: COOKOFF_TABLE.y })).toBe(false);
  });

  it('편지·알림·화면 줄', () => {
    expect(cookoffLetter(1, 5, 900, 'crab_stew')).toContain('200G');
    expect(cookoffLetter(1, 5, 900, 'crab_stew', false)).not.toContain('200G');
    expect(cookoffLetter(5, 5, 300, 'crab_stew')).toContain('꽃게탕');
    const s = cookScore('radish_soup', SPRING, 0);
    const text = cookoffPlateText('radish_soup', s, s.score, 1, 3, true, 2, (id) => id);
    expect(text).toContain('주제에 딱 맞아요');
    expect(text).toContain('2접시 더');
    const line = (hour: number, me = '나') =>
      cookoffHudLine({ absDay: SPRING, hour, entries: [{ name: '너', score: 700, at: 1 }], me });
    expect(line(8)).toContain('10~18시');
    expect(line(12)).toContain('심사 상');
    expect(line(12, '너')).toContain('1등/1명');
    expect(line(18)).toBeNull();
    expect(cookoffHudLine({ absDay: 3, hour: 12, entries: [], me: '나' })).toBeNull();
  });
});

describe('숨바꼭질', () => {
  it('팻말은 걸을 수 있는 칸, 놀이터 안에 숨을 자리가 넉넉함', () => {
    expect(standable(HIDE_SIGN.x, HIDE_SIGN.y)).toBe(true);
    expect(nearHideSign({ x: HIDE_SIGN.x + 2, y: HIDE_SIGN.y - 2 })).toBe(true);
    expect(nearHideSign({ x: HIDE_SIGN.x + 3, y: HIDE_SIGN.y })).toBe(false);
    const inside = spawnSpots('town').filter((s) =>
      inHideZone(tileCenter({ tileX: s.x, tileY: s.y })),
    );
    expect(inside.length).toBeGreaterThan(80);
    expect(inHideZone(tileCenter({ tileX: 55, tileY: 30 }))).toBe(false);
  });

  it('술래는 넷마다 하나', () => {
    expect([1, 2, 3, 4, 7, 8, 12].map(hideSeekers)).toEqual([1, 1, 1, 1, 1, 2, 3]);
  });

  it('기록·칭호·끝 글', () => {
    const r = addHide(addHide(undefined, 3, false), 0, true);
    expect(r).toEqual({ games: 2, found: 3, escaped: 1 });
    expect(cleanHide(r)).toEqual(r);
    expect(cleanHide({ found: 3 })).toBeUndefined();
    expect(cleanHide({ games: 2, found: -4, escaped: 'x' })).toEqual({
      games: 2,
      found: 0,
      escaped: 0,
    });
    expect(hideTitleDone(r)).toBe(false);
    expect(hideTitleDone({ ...r, found: HIDE_TITLE_FOUND })).toBe(true);
    expect(hideTitleDone({ ...r, escaped: HIDE_TITLE_ESCAPED })).toBe(true);
    expect(allTitles()).toContain(HIDE_TITLE);
    expect(hideEndText(5, 5, [])).toContain('모두');
    expect(hideEndText(3, 5, ['가', '나'])).toContain('가, 나');
    expect(hideEndText(3, 5, [])).toContain('고양이');
    expect(new Set(HIDE_KINDS).size).toBe(HIDE_KINDS.length);
  });

  it('도감 JSON에 셋 다 남음', () => {
    const c = cleanCollection({
      found: {},
      kite: { best: 70 },
      hide: { games: 1, found: 2, escaped: 0 },
      cookoff: { day: 16, score: 500, dish: 'radish_soup', at: 1, ok: true, tries: 1 },
    });
    expect(c.kite).toEqual({ best: 70 });
    expect(c.hide!.found).toBe(2);
    expect(c.cookoff!.dish).toBe('radish_soup');
  });
});
