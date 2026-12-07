// 주민 하루 일과: 시간대 자리로 걸어가서 그 근처를 돌아다님
import { describe, expect, it } from 'vitest';
import {
  RESIDENTS,
  RESIDENT_SCHEDULES,
  distanceField,
  nearestSpot,
  residentAnchor,
  residentRestSpot,
  groundAt,
  TILE_GID,
  residentActivity,
  residentStays,
  residentMap,
  RESIDENT_MAPS,
  residentPeriod,
  spawnSpots,
  CAMPFIRE_SEATS,
  campfireEvening,
  mapInfo,
  tileBlocked,
  stepToward,
  walkableTiles,
  MAP_IDS,
} from '../src/index.ts';

const spots = spawnSpots('town');
const walkable = walkableTiles('town');

describe('주민 하루 일과', () => {
  it('시간대: 06 아침, 11 낮, 17 저녁, 21 밤 (자정 넘어 06 전까지 밤)', () => {
    expect([5, 6, 10, 11, 16, 17, 20, 21, 0].map(residentPeriod)).toEqual([
      'night',
      'morning',
      'morning',
      'day',
      'day',
      'evening',
      'evening',
      'night',
      'night',
    ]);
  });

  it('주민 5명 모두 일과가 있고, 비·눈 오는 낮엔 처마 밑(밤엔 그대로 집)', () => {
    for (const r of RESIDENTS) expect(RESIDENT_SCHEDULES[r.id], r.id).toBeDefined();
    expect(residentAnchor('bori', 12, 'rain')).toEqual(RESIDENT_SCHEDULES.bori!.wet);
    expect(residentAnchor('bori', 12, 'wind')).toEqual(RESIDENT_SCHEDULES.bori!.day);
    expect(residentAnchor('bori', 23, 'snow')).toEqual(RESIDENT_SCHEDULES.bori!.night);
    expect(residentAnchor('nobody', 12, 'sunny')).toBeUndefined();
  });

  it('모든 자리가 (그 맵의) 등장 칸 바로 옆(2칸 안)이고 걸어서 닿음', () => {
    for (const [id, sc] of Object.entries(RESIDENT_SCHEDULES))
      for (const [period, at] of Object.entries(sc)) {
        const map = at.map ?? 'town';
        const spot = nearestSpot(map === 'town' ? spots : spawnSpots(map), at)!;
        expect(
          Math.abs(spot.x - at.x) + Math.abs(spot.y - at.y),
          `${id} ${period}`,
        ).toBeLessThanOrEqual(2);
        const reach = map === 'town' ? walkable : walkableTiles(map);
        expect(reach.has(`${spot.x},${spot.y}`), `${id} ${period} 닿음`).toBe(true);
      }
  });

  it('등대지기: 아침·낮엔 마을, 저녁·밤엔 등대언덕 (비가 와도 등대로)', () => {
    expect(residentMap('neoul', 8, 'sunny')).toBe('town');
    expect(residentMap('neoul', 13, 'rain')).toBe('town');
    expect(residentAnchor('neoul', 13, 'rain')).toEqual(RESIDENT_SCHEDULES.neoul!.wet);
    expect(residentMap('neoul', 18, 'rain')).toBe('hill');
    expect(residentMap('neoul', 2, 'sunny')).toBe('hill');
    expect(residentMap('bori', 18, 'rain')).toBe('town');
    expect(residentMap('bori', 22, 'sunny')).toBe('town');
    expect(RESIDENT_MAPS).toEqual(['town', 'hill', 'beach']);
  });

  it('모든 맵의 등장 칸(반짝이는 자리·땅 파기·큰 나무·동물)은 처음 위치에서 걸어서 닿음', () => {
    for (const id of MAP_IDS) {
      const w = walkableTiles(id);
      const stuck = spawnSpots(id).filter((p) => !w.has(`${p.x},${p.y}`));
      expect(stuck, id).toEqual([]);
    }
  });

  it('한 칸씩 다가가서 결국 도착, 막힌 칸은 피해 감', () => {
    const target = nearestSpot(spots, RESIDENT_SCHEDULES.mulgyeol!.day)!;
    const field = distanceField(walkable, target);
    let at = nearestSpot(spots, RESIDENT_SCHEDULES.solip!.night)!;
    const start = field.get(`${at.x},${at.y}`)!;
    for (let i = 0; i < start; i++) {
      const next = stepToward(at, field, () => false);
      expect(field.get(`${next.x},${next.y}`)).toBe(field.get(`${at.x},${at.y}`)! - 1);
      at = next;
    }
    expect(at).toEqual(target);
    // 다음 칸이 모두 막혔으면 그대로
    const stuck = stepToward({ x: target.x + 2, y: target.y }, field, () => true);
    expect(stuck).toEqual({ x: target.x + 2, y: target.y });
  });

  it('주민이 하는 일: 시간대·비에 따라, 낚시·앉기만 가만히', () => {
    expect(residentActivity('mulgyeol', 8, 'sunny')).toBe('rod');
    expect(residentActivity('mulgyeol', 8, 'rain')).toBe('rod'); // 비 와도 낚시
    expect(residentActivity('mulgyeol', 22, 'sunny')).toBeNull();
    expect(residentActivity('mulgyeol', 18, 'sunny')).toBe('sit'); // 맑은 저녁엔 모닥불
    expect(residentActivity('solip', 8, 'sunny')).toBe('basket');
    expect(residentActivity('solip', 8, 'rain')).toBeNull(); // 처마 밑에선 빈손
    expect(residentActivity('morak', 18, 'sunny')).toBe('sit');
    expect(residentActivity('neoul', 23, 'rain')).toBe('lantern'); // 밤엔 비 와도 등대
    expect(residentActivity('bori', 7, 'sunny')).toBe('can');
    expect(residentActivity('nobody', 8, 'sunny')).toBeNull();
    expect(residentStays('rod')).toBe(true);
    expect(residentStays('sit')).toBe(true);
    expect(residentStays('basket')).toBe(false);
    expect(residentStays(null)).toBe(false);
    // 하는 일이 있는 주민은 모두 일과가 있음
    for (const r of RESIDENTS)
      for (let h = 0; h < 24; h++)
        if (residentActivity(r.id, h, 'sunny')) expect(RESIDENT_SCHEDULES[r.id]).toBeDefined();
  });
});

describe('모닥불 저녁 모임', () => {
  it('맑음·바람 부는 저녁(17~21시)에만, 비·눈·밤은 평소 일과', () => {
    expect(campfireEvening(17, 'sunny')).toBe(true);
    expect(campfireEvening(20, 'wind')).toBe(true);
    expect(campfireEvening(21, 'sunny')).toBe(false);
    expect(campfireEvening(16, 'sunny')).toBe(false);
    expect(campfireEvening(18, 'rain')).toBe(false);
    expect(campfireEvening(18, 'snow')).toBe(false);
    for (const id of Object.keys(CAMPFIRE_SEATS)) {
      expect(residentMap(id, 18, 'sunny')).toBe('beach');
      expect(residentActivity(id, 18, 'sunny')).toBe('sit');
      expect(residentMap(id, 18, 'snow')).toBe('town');
    }
    // 모임에 안 가는 주민은 그대로
    expect(residentMap('morak', 18, 'sunny')).toBe('town');
    expect(residentMap('neoul', 18, 'sunny')).toBe('hill');
  });

  it('자리는 모닥불 양옆의 걸어서 닿는 칸이고(점 옆이라 등장 칸은 아님 — 서버가 그 칸으로 바로), 불 쪽을 봄', () => {
    const info = mapInfo('beach');
    const fire = info.points.campfire!;
    for (const [id, seat] of Object.entries(CAMPFIRE_SEATS)) {
      expect(tileBlocked(info.grid, seat.x, seat.y), `${id} 막히지 않음`).toBe(false);
      expect(walkableTiles('beach').has(`${seat.x},${seat.y}`), `${id} 닿음`).toBe(true);
      expect(Math.abs(seat.x - fire.tileX) + Math.abs(seat.y - fire.tileY)).toBe(1);
      const rest = residentRestSpot(id, 18, 'sunny', 'beach')!;
      expect(rest).toEqual({ x: seat.x, y: seat.y, face: seat.face });
      expect(rest.face).toBe(fire.tileX > seat.x ? 'right' : 'left');
      expect(residentAnchor(id, 18, 'sunny')).toEqual({ x: seat.x, y: seat.y, map: 'beach' });
    }
  });
});

describe('일과 자리에서 보는 쪽', () => {
  it('낚시 자리는 물 쪽을 보고, 서버 residentTarget과 같은 칸', () => {
    for (const h of [8, 12]) {
      const spot = residentRestSpot('mulgyeol', h, 'sunny', 'town')!;
      expect(spot).toBeTruthy();
      const anchor = residentAnchor('mulgyeol', h, 'sunny')!;
      expect({ x: spot.x, y: spot.y }).toEqual(nearestSpot(spawnSpots('town'), anchor));
      // 보는 쪽으로 3칸 안에 물이 있음
      const dirs: Record<string, readonly [number, number]> = {
        down: [0, 1],
        up: [0, -1],
        left: [-1, 0],
        right: [1, 0],
      };
      const [fx, fy] = dirs[spot.face]!;
      let water = false;
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++)
          if (
            dx * fx + dy * fy > 0 &&
            groundAt('town', spot.x + dx, spot.y + dy) === TILE_GID.WATER
          )
            water = true;
      expect(water).toBe(true);
    }
    // 이 맵에 있을 시간이 아니면 없음 (등대지기 저녁은 등대언덕)
    expect(residentRestSpot('neoul', 19, 'sunny', 'town')).toBeNull();
    expect(residentRestSpot('neoul', 19, 'sunny', 'hill')).toBeTruthy();
  });
});
