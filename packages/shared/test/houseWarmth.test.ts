// 집 온기 (shared/src/houseWarmth.ts): 방마다 점수 → 등불 단계·이름, 잠 덤
import { describe, expect, it } from 'vitest';
import {
  HOUSE_PARTITION_X,
  OVERFULL_MAX,
  SLEEP_BONUS,
  WARMTH_ROOM_MAX,
  WARMTH_SLEEP_MAX,
  houseWarmth,
  warmthDetail,
  warmthSleepBonus,
} from '../src/index.ts';

const at = (kind: string, x = 3) => ({ kind, x, map: 'house' });

describe('집 온기', () => {
  it('빈 집은 1단계 "갓 지은 집", 벌칙 없음', () => {
    const w = houseWarmth([], 0);
    expect(w).toMatchObject({ total: 0, level: 1, name: '갓 지은 집', toNext: 15 });
    expect(w.rooms).toHaveLength(1);
    expect(w.rooms[0]!.missing).toHaveLength(6);
  });

  it('쓰임마다 점수 + 쓰임 하나마다 덤, 같은 종류는 방마다 2개까지', () => {
    // 침대 6 + 러그 8 + 스탠드 7 + 화분 5 + 탁자 4 + 그림 5 = 35, 쓰임 6 × 3 = 18
    const set = ['bed', 'rug', 'floor_lamp', 'flower_pot', 'table', 'painting'].map((k) => at(k));
    expect(houseWarmth(set, 1).total).toBe(53);
    expect(houseWarmth(set, 1)).toMatchObject({ level: 3, name: '아늑한 집' });
    // 스탠드를 다섯 개 놓아도 둘만 셈
    const lamps = Array.from({ length: 5 }, () => at('floor_lamp'));
    expect(houseWarmth(lamps, 1).total).toBe(7 * 2 + 3);
    // 보관 상자·밖 꾸미기는 0점
    expect(houseWarmth([at('chest'), at('fence')], 1).total).toBe(0);
  });

  it('처음 것이 아닌 벽지·바닥이면 가구가 있는 방마다 덤', () => {
    const one = [at('bed')];
    expect(houseWarmth(one, 0, { wall: 'wall_mint', floor: 'floor_dark' }).total).toBe(6 + 3 + 8);
    expect(houseWarmth(one, 0, { wall: 'wall_cream', floor: 'floor_wood' }).total).toBe(9);
    // 빈 방은 벽지 덤도 없음
    expect(houseWarmth([], 0, { wall: 'wall_mint' }).total).toBe(0);
  });

  it('방 하나는 60점까지, 5단계는 작은 방(집 2단계)이 있어야', () => {
    const full = [
      'bed',
      'sofa',
      'rug',
      'maple_rug',
      'floor_lamp',
      'fireplace',
      'painting',
      'wreath',
      'flower_pot',
      'cherry_vase',
      'table',
      'bookshelf',
    ].map((k) => at(k));
    const one = houseWarmth(full, 1);
    expect(one.rooms[0]!.points).toBe(WARMTH_ROOM_MAX);
    expect(one).toMatchObject({ level: 4, name: '포근한 집', toNext: 30 });
    expect(warmthDetail(one)).toBe('거실 60/60 (다음 등불은 작은 방이 생기면)');
    // 같은 가구가 작은 방(칸막이 오른쪽)에도 있으면 방이 둘 → 5단계
    const both = [...full, ...full.map((d) => ({ ...d, x: HOUSE_PARTITION_X + 2 }))];
    const two = houseWarmth(both, 2);
    expect(two.rooms.map((r) => r.name)).toEqual(['거실', '작은 방']);
    expect(two).toMatchObject({ total: 120, level: 5, name: '온기 가득한 집' });
    // 다락(집 3단계)이 생기면 방이 셋 — 다락 구역(12줄~)에 놓은 것은 다락 점수
    const attic = houseWarmth([at('bed'), { kind: 'rug', x: 12, y: 16, map: 'house' }], 3);
    expect(attic.rooms.map((r) => [r.name, r.points])).toEqual([
      ['거실', 9],
      ['작은 방', 0],
      ['다락', 11],
    ]);
    // 지하(집 4단계)가 생기면 방이 넷 — 지하 구역(23줄~)에 놓은 것은 지하 점수
    const cellar = houseWarmth(
      [
        at('bed'),
        { kind: 'rug', x: 12, y: 16, map: 'house' },
        { kind: 'rug', x: 12, y: 28, map: 'house' },
      ],
      4,
    );
    expect(cellar.rooms.map((r) => [r.name, r.points])).toEqual([
      ['거실', 9],
      ['작은 방', 0],
      ['다락', 11],
      ['지하', 11],
    ]);
    // 칸막이 열(문틀)에 놓인 것은 거실
    const door = houseWarmth([at('rug', HOUSE_PARTITION_X)], 2);
    expect(door.rooms[0]!.points).toBe(11);
    expect(door.rooms[1]!.points).toBe(0);
  });

  it('잠 덤: 3단계부터 +5·+10·+15, 최대치 위로 찰 수 있는 기력도 그만큼', () => {
    expect([1, 2, 3, 4, 5].map(warmthSleepBonus)).toEqual([0, 0, 5, 10, 15]);
    expect(warmthSleepBonus(0)).toBe(0);
    expect(warmthSleepBonus(9)).toBe(15);
    expect(OVERFULL_MAX).toBeGreaterThanOrEqual(SLEEP_BONUS + WARMTH_SLEEP_MAX);
  });

  it('물어볼 때: 방마다 점수·다음 등불까지·가장 빈 방에 없는 쓰임', () => {
    const w = houseWarmth([at('bed'), at('rug', HOUSE_PARTITION_X + 2)], 2);
    expect(warmthDetail(w)).toBe(
      '거실 9/60 · 작은 방 11/60 (다음 등불까지 15점) — 거실엔 아직 러그·불빛 같은 것이 없어요',
    );
    // 받침 없는 말 하나만 빠지면 "가"
    const almost = houseWarmth(
      ['table', 'rug', 'floor_lamp', 'flower_pot', 'painting'].map((k) => at(k)),
      0,
    );
    expect(warmthDetail(almost)).toContain('거실엔 아직 쉴 자리가 없어요');
  });
});
