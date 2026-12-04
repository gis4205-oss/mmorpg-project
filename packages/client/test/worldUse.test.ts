import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, SEASONS, residentById, RESIDENTS } from '@mmo/shared';
import { bufferedActOk, eatWaste, talkPick, useOnResident } from '../src/scenes/worldUse.ts';

describe('주민 옆 사용 키', () => {
  const r = RESIDENTS[0]!;
  const def = residentById(r.id)!;
  // 그 주민의 생일 (월드 시작부터 센 날)
  const bday = SEASONS.indexOf(def.birthday.season) * DAYS_PER_SEASON + def.birthday.day - 1;
  const liked = def.likes[0]!;

  it('도구·빈손이면 말 걸기, 음식이면 먹기', () => {
    expect(useOnResident(undefined, r.id, 0)).toBe('talk');
    expect(useOnResident({ id: 'hoe', kind: 'tool' }, r.id, 0)).toBe('talk');
    expect(useOnResident({ id: 'tteokguk', kind: 'food' }, r.id, bday + 1)).toBe('eat');
  });

  it('생일인 주민이 좋아하는 음식이면 말 걸기 (생일 선물)', () => {
    expect(useOnResident({ id: liked, kind: 'food' }, r.id, bday)).toBe('talk');
    expect(useOnResident({ id: liked, kind: 'food' }, r.id, bday + 1)).toBe('eat');
  });
});

describe('귀한 음식 아깝게 먹기 확인', () => {
  it('귀속 음식이 반도 안 차면 물음 (145/150에 떡국 60 → +5)', () => {
    expect(eatWaste({ bound: true, energy: 145, energyMax: 150, food: 60 })).toEqual({
      gain: 5,
      food: 60,
    });
  });
  it('충분히 차거나, 귀속이 아니거나, 가득 차 서버가 막으면 묻지 않음', () => {
    expect(eatWaste({ bound: true, energy: 100, energyMax: 150, food: 60 })).toBeNull();
    expect(eatWaste({ bound: false, energy: 145, energyMax: 150, food: 60 })).toBeNull();
    expect(eatWaste({ bound: true, energy: 150, energyMax: 150, food: 60 })).toBeNull();
    expect(eatWaste({ bound: true, energy: 170, energyMax: 150, food: 60 })).toBeNull();
  });
});

describe('말 걸기 키: 주민과 지점 중', () => {
  const me = { x: 10, y: 10 };
  it('바라보는 쪽이 먼저', () => {
    expect(talkPick(me, { x: 10, y: 11 }, { x: 10, y: 11 }, { x: 11, y: 10 })).toBe('resident');
    expect(talkPick(me, { x: 11, y: 10 }, { x: 10, y: 11 }, { x: 11, y: 10 })).toBe('spot');
  });
  it('둘 다 앞이 아니면 가까운 쪽, 같으면 주민 (주민 옆에서 우편함이 열리던 것)', () => {
    expect(talkPick(me, { x: 9, y: 10 }, { x: 11, y: 11 }, { x: 12, y: 10 })).toBe('resident');
    expect(talkPick(me, { x: 9, y: 10 }, { x: 11, y: 11 }, { x: 10, y: 11 })).toBe('resident');
    expect(talkPick(me, { x: 9, y: 10 }, { x: 11, y: 11 }, { x: 10, y: 10 })).toBe('spot');
  });
});

describe('쿨다운 끝에 예약한 사용', () => {
  const hoe = { slot: 2, itemId: 'hoe' };
  it('같은 칸·같은 물건이면 실행', () => {
    expect(bufferedActOk(hoe, { slot: 2, itemId: 'hoe' }, false)).toBe(true);
  });
  it('툴바를 바꿨거나 칸의 물건이 바뀌었거나 바쁘면 버림', () => {
    expect(bufferedActOk(hoe, { slot: 3, itemId: 'bread' }, false)).toBe(false);
    expect(bufferedActOk(hoe, { slot: 2, itemId: 'snowball' }, false)).toBe(false);
    expect(bufferedActOk(hoe, { slot: 2, itemId: null }, false)).toBe(false);
    expect(bufferedActOk(hoe, hoe, true)).toBe(false);
  });
});
