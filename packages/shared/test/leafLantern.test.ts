// 등불나무 밤마실·잎등 (leafLantern.ts): 잎등 밤 날짜·미룸, 모이는 주민 구간, 자리, 띄울 수 있는지, 칭호, 정리
import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_SEASON,
  LEAF_TITLE,
  LEAF_TITLE_AT,
  TREE_SEATS,
  TREE_GATHER_LINES,
  TOWN_RESIDENTS,
  cleanCollection,
  emptySkills,
  gatheringSeat,
  isLeafNight,
  leafNightNotice,
  leafProblem,
  nearLeafTree,
  playerTitle,
  residentActivity,
  residentMap,
  treeGathers,
  walkableTiles,
  type Weather,
} from '../src/index.ts';

const sunny = () => 'sunny' as Weather;
const day = (season: number, d: number) => season * DAYS_PER_SEASON + d - 1;

describe('잎등 밤', () => {
  it('계절의 7·14·21·28일, 비·눈이면 다음 날, 이틀 다 비면 쉼', () => {
    for (const d of [7, 14, 21, 28]) expect(isLeafNight(day(1, d), sunny)).toBe(true);
    expect(isLeafNight(day(1, 8), sunny)).toBe(false);
    const rainOn = (bad: number[]) => (x: number) =>
      (bad.includes(x) ? 'rain' : 'sunny') as Weather;
    expect(isLeafNight(day(1, 7), rainOn([day(1, 7)]))).toBe(false);
    expect(isLeafNight(day(1, 8), rainOn([day(1, 7)]))).toBe(true);
    expect(isLeafNight(day(1, 8), rainOn([day(1, 7), day(1, 8)]))).toBe(false);
    // 28일이 미뤄지면 다음 계절 1일
    expect(isLeafNight(day(2, 1), rainOn([day(1, 28)]))).toBe(true);
  });

  it('띄울 수 있는지: 잎등 밤·21시·맑음·등불 1+·오늘 아직, 나무 2칸 안', () => {
    expect(leafProblem(21, 'sunny', true, 1, false)).toBeNull();
    expect(leafProblem(20, 'sunny', true, 1, false)).not.toBeNull();
    expect(leafProblem(22, 'sunny', false, 1, false)).not.toBeNull();
    expect(leafProblem(22, 'rain', true, 1, false)).not.toBeNull();
    expect(leafProblem(22, 'sunny', true, 0, false)).not.toBeNull();
    expect(leafProblem(22, 'sunny', true, 3, true)).toContain('벌써');
    expect(nearLeafTree({ x: 35, y: 12 })).toBe(true);
    expect(nearLeafTree({ x: 36, y: 10 })).toBe(false);
  });
});

describe('등불나무 밤마실', () => {
  it('등불 수만큼 모임: 3+ 솔잎·모락, 5+ 보리, 8+ 다섯(너울은 21시만), 잎등 밤엔 다섯 모두', () => {
    const who = (lit: number, hour = 22, leaf = false) =>
      TOWN_RESIDENTS.filter((id) => treeGathers(id, hour, 'sunny', { lit, leaf })).sort();
    expect(who(2)).toEqual([]);
    expect(who(3)).toEqual(['morak', 'solip']);
    expect(who(5)).toEqual(['bori', 'morak', 'solip']);
    expect(who(8, 21)).toEqual([...TOWN_RESIDENTS].sort());
    expect(who(8, 22)).not.toContain('neoul');
    expect(who(1, 23, true)).toEqual([...TOWN_RESIDENTS].sort());
    expect(who(0, 23, true)).toEqual([]);
    // 비 오는 밤·저녁엔 없음, 모닥불 저녁과 겹치지 않음
    expect(treeGathers('solip', 22, 'rain', { lit: 12, leaf: true })).toBe(false);
    expect(treeGathers('bori', 19, 'sunny', { lit: 12, leaf: true })).toBe(false);
  });

  it('자리는 마을에서 걸을 수 있는 칸, 일과도 그 자리로 (너울은 등대에서 내려옴)', () => {
    const walk = walkableTiles('town');
    for (const [id, s] of Object.entries(TREE_SEATS)) {
      expect(walk.has(`${s.x},${s.y}`), `${id} ${s.x},${s.y}`).toBe(true);
      expect(TREE_GATHER_LINES[id]).toHaveLength(3);
    }
    const night = { lit: 9, leaf: false };
    expect(gatheringSeat('solip', 22, 'sunny', night)).toMatchObject(TREE_SEATS.solip!);
    expect(residentActivity('solip', 22, 'sunny', night)).toBe('sit');
    expect(residentMap('neoul', 21, 'sunny', night)).toBe('town');
    expect(residentMap('neoul', 22, 'sunny', night)).toBe('hill');
    expect(residentMap('neoul', 21, 'sunny')).toBe('hill');
  });

  it('잎등 28번이면 칭호, 도감 정리', () => {
    const leaf = { n: LEAF_TITLE_AT, first: 3, day: 40 };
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
        leaf,
      ),
    ).toBe(LEAF_TITLE);
    const c = cleanCollection({
      found: {},
      rewarded: 0,
      leaf: { n: 2, first: 1, day: 5, garland: 'x' },
    });
    expect(c.leaf).toEqual({ n: 2, first: 1, day: 5 });
    expect(
      cleanCollection({ found: {}, rewarded: 0, leaf: { n: 0, first: 1, day: 5 } }).leaf,
    ).toBeUndefined();
  });

  it('잎등 밤 알림: 등불이 없거나 벌써 띄웠거나 자정이 지나면 없음, 접속 때는 21시 전 예고', () => {
    const base = { hour: 21, leafNight: true, lit: 1, doneToday: false, login: false };
    expect(leafNightNotice(base)).toContain('잎등 밤이 시작됐어요');
    expect(leafNightNotice({ ...base, login: true })).toContain('지금은 잎등 밤');
    expect(leafNightNotice({ ...base, hour: 15 })).toBeNull();
    expect(leafNightNotice({ ...base, hour: 15, login: true })).toContain('21시부터');
    expect(leafNightNotice({ ...base, lit: 0 })).toBeNull();
    expect(leafNightNotice({ ...base, doneToday: true })).toBeNull();
    expect(leafNightNotice({ ...base, leafNight: false })).toBeNull();
    expect(leafNightNotice({ ...base, hour: 1, login: true })).toBeNull();
  });
});
