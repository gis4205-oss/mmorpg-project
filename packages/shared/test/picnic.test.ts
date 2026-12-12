// 계절 소풍 (picnic.ts): 소풍 날·미룸, 자리·돗자리가 걸을 수 있는 칸, 모임 자리, 기록·바구니, 나눌 수 없는 까닭, 알림
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  PICNIC_BASKET_AT,
  PICNIC_DAY,
  PICNIC_FAVS,
  PICNIC_TITLE,
  PICNIC_MAT,
  PICNIC_SEATS,
  TOWN_RESIDENTS,
  cleanCollection,
  cleanPicnicProgress,
  gatheringSeat,
  isPicnicDay,
  nearPicnic,
  picnicBasketDue,
  picnicGathers,
  picnicLine,
  picnicNotice,
  picnicFansOf,
  picnicProblem,
  picnicSpreadLevel,
  picnicTitleDone,
  playerTitle,
  emptySkills,
  isDish,
  residentActivity,
  sharePicnic,
  walkableTiles,
  type Weather,
} from '../src/index.ts';

const sunny = () => 'sunny' as Weather;
const day = (season: number, d: number) => season * DAYS_PER_SEASON + d - 1;
const PICNIC = { lit: 0, leaf: false, picnic: true };

describe('계절 소풍', () => {
  it('소풍 날: 계절 10일, 비·눈이면 다음 날 (그날도 젖으면 쉼)', () => {
    expect(isPicnicDay(day(0, PICNIC_DAY), sunny)).toBe(true);
    expect(isPicnicDay(day(1, PICNIC_DAY), () => 'wind')).toBe(true);
    expect(isPicnicDay(day(0, PICNIC_DAY + 1), sunny)).toBe(false);
    const rainOn10 = (d: number) => (d === day(2, PICNIC_DAY) ? 'rain' : 'sunny') as Weather;
    expect(isPicnicDay(day(2, PICNIC_DAY), rainOn10)).toBe(false);
    expect(isPicnicDay(day(2, PICNIC_DAY + 1), rainOn10)).toBe(true);
    expect(isPicnicDay(day(2, PICNIC_DAY + 1), () => 'rain')).toBe(false);
  });

  it('돗자리와 다섯 자리는 걸을 수 있는 칸, 자리는 돗자리 2칸 안', () => {
    const walk = walkableTiles('town');
    for (let y = PICNIC_MAT.y; y < PICNIC_MAT.y + PICNIC_MAT.h; y++)
      for (let x = PICNIC_MAT.x; x < PICNIC_MAT.x + PICNIC_MAT.w; x++)
        expect(walk.has(`${x},${y}`), `${x},${y}`).toBe(true);
    for (const id of TOWN_RESIDENTS) {
      const s = PICNIC_SEATS[id]!;
      expect(walk.has(`${s.x},${s.y}`), id).toBe(true);
      expect(nearPicnic(s)).toBe(true);
    }
    expect(nearPicnic({ x: PICNIC_MAT.x - 3, y: PICNIC_MAT.y })).toBe(false);
    expect(
      nearPicnic({ x: PICNIC_MAT.x + PICNIC_MAT.w + 1, y: PICNIC_MAT.y + PICNIC_MAT.h + 1 }),
    ).toBe(true);
  });

  it('소풍 날 11~15시 맑으면 다섯 모두 돗자리에 앉음, 비·시간 밖·소풍 날 아니면 아님', () => {
    for (const id of TOWN_RESIDENTS) {
      expect(picnicGathers(id, 12, 'sunny', PICNIC)).toBe(true);
      const seat = gatheringSeat(id, 12, 'sunny', PICNIC);
      expect(seat).toEqual(PICNIC_SEATS[id]);
      expect(residentActivity(id, 12, 'sunny', PICNIC)).toBe('sit');
      expect(picnicLine(id, 12)).toBeTruthy();
    }
    expect(picnicGathers('bori', 15, 'sunny', PICNIC)).toBe(false);
    expect(picnicGathers('bori', 10, 'sunny', PICNIC)).toBe(false);
    expect(picnicGathers('bori', 12, 'rain', PICNIC)).toBe(false);
    expect(picnicGathers('bori', 12, 'sunny', { ...PICNIC, picnic: false })).toBe(false);
    expect(picnicGathers('bori', 12, 'sunny', undefined)).toBe(false);
  });

  it('기록: 나눈 수·서로 다른 계절, 넷이면 바구니 (한 번), 도감 정리', () => {
    let p = sharePicnic(undefined, day(0, PICNIC_DAY));
    expect(p).toEqual({ n: 1, day: day(0, PICNIC_DAY), seasons: ['spring'] });
    p = sharePicnic(p, day(4, PICNIC_DAY));
    expect(p.seasons).toEqual(['spring']);
    p = sharePicnic(p, day(3, PICNIC_DAY));
    p = sharePicnic(p, day(1, PICNIC_DAY));
    expect(picnicBasketDue(p)).toBe(false);
    p = sharePicnic(p, day(2, PICNIC_DAY + 1));
    expect(p.seasons).toHaveLength(PICNIC_BASKET_AT);
    expect(p.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(picnicBasketDue(p)).toBe(true);
    expect(picnicBasketDue({ ...p, basket: true })).toBe(false);
    expect(sharePicnic({ ...p, basket: true }, day(5, PICNIC_DAY)).basket).toBe(true);
    expect(cleanPicnicProgress({ n: 2, day: 9, seasons: ['winter', 'x', 'spring'] })).toEqual({
      n: 2,
      day: 9,
      seasons: ['spring', 'winter'],
    });
    expect(cleanPicnicProgress({ n: 0, day: 1 })).toBeUndefined();
    expect(
      cleanCollection({ found: {}, picnic: { n: 1, day: 3, seasons: ['autumn'] } }).picnic,
    ).toEqual({
      n: 1,
      day: 3,
      seasons: ['autumn'],
    });
  });

  it('나눌 수 없는 까닭과 알림', () => {
    expect(picnicProblem(12, 'sunny', true, true, false)).toBeNull();
    expect(picnicProblem(12, 'sunny', false, true, false)).toContain('10일');
    expect(picnicProblem(16, 'sunny', true, true, false)).toContain('11시부터');
    expect(picnicProblem(12, 'sunny', true, true, true)).toContain('벌써');
    expect(picnicProblem(12, 'sunny', true, false, false)).toContain('요리를 들고');
    const base = { hour: 11, picnicDay: true, doneToday: false, login: false };
    expect(picnicNotice(base)).toContain('시작됐어요');
    expect(picnicNotice({ ...base, login: true })).toContain('소풍 중');
    expect(picnicNotice({ ...base, hour: 8 })).toBeNull();
    expect(picnicNotice({ ...base, hour: 8, login: true })).toContain('11~15시');
    expect(picnicNotice({ ...base, hour: 16, login: true })).toBeNull();
    expect(picnicNotice({ ...base, doneToday: true })).toBeNull();
    expect(picnicNotice({ ...base, picnicDay: false })).toBeNull();
  });

  it('좋아하는 도시락: 다섯 요리, 둘레 주민만, 기록은 차례대로 모이고 다 펼치면 칭호', () => {
    expect(Object.keys(PICNIC_FAVS).sort()).toEqual([...TOWN_RESIDENTS].sort());
    for (const id of Object.values(PICNIC_FAVS)) expect(isDish(id)).toBe(true);
    for (const id of TOWN_RESIDENTS) expect(picnicLine(id, 11)).toContain(itemNameHint(id));
    expect(picnicFansOf('apple_pie', ['bori', 'morak'])).toEqual(['bori']);
    expect(picnicFansOf('apple_pie', ['morak'])).toEqual([]);
    let p = sharePicnic(undefined, day(0, PICNIC_DAY), ['neoul']);
    expect(p.favs).toEqual(['neoul']);
    p = sharePicnic(p, day(1, PICNIC_DAY), ['solip']);
    expect(p.favs).toEqual(['solip', 'neoul']);
    expect(picnicTitleDone(p)).toBe(false);
    p = sharePicnic(p, day(2, PICNIC_DAY), ['mulgyeol', 'bori', 'morak']);
    expect(picnicTitleDone(p)).toBe(true);
    expect(
      playerTitle(
        emptySkills(),
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        p,
      ),
    ).toBe(PICNIC_TITLE);
    // 모르는 주민은 버림, 저장해도 그대로
    expect(cleanPicnicProgress({ ...p, favs: [...p.favs!, 'nobody'] })).toEqual(p);
  });

  it('돗자리 그림 단계', () => {
    expect([0, 1, 2, 3, 5, 6, 40].map(picnicSpreadLevel)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
});

/** 귀띔 대사에 든 요리 이름 (11시 = 셋째 대사) */
function itemNameHint(id: string) {
  return (
    {
      solip: '시금치나물',
      mulgyeol: '생선구이',
      bori: '사과파이',
      morak: '채소전',
      neoul: '군고구마',
    } as Record<string, string>
  )[id]!;
}
