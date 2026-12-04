import { describe, expect, it } from 'vitest';
import { CROPS, cropById, cropsForSeason } from '../src/data/crops.ts';
import {
  advanceTile,
  cropStage,
  inToolRange,
  isRipe,
  useToolOn,
  walkSpeedFor,
  type FarmTileRecord,
  type ToolContext,
} from '../src/farm.ts';
import { DAYS_PER_SEASON } from '../src/gameClock.ts';
import {
  baseWeather,
  isFrozenWater,
  seasonOfDay,
  watersCrops,
  type Weather,
} from '../src/weather.ts';

const sunny = () => 'sunny' as Weather;
const empty = (day = 0): FarmTileRecord => ({
  x: 1,
  y: 1,
  crop: null,
  growth: 0,
  wateredDay: -1,
  withered: false,
  day,
});
const planted = (crop: string, day = 0): FarmTileRecord => ({ ...empty(day), crop });

/** 매일 물 주고 다음 날로 */
function waterAndSleep(t: FarmTileRecord, days: number, weather = sunny): FarmTileRecord {
  let cur = t;
  for (let i = 0; i < days; i++) {
    cur = advanceTile({ ...cur, wateredDay: cur.day }, cur.day + 1, weather);
  }
  return cur;
}

const ctx = (over: Partial<ToolContext>): ToolContext => ({
  tool: 'hoe',
  x: 1,
  y: 1,
  tile: undefined,
  tillable: true,
  waterSource: false,
  today: 0,
  season: 'spring',
  energy: 150,
  water: 40,
  ...over,
});

describe('작물 데이터', () => {
  it('계절마다 3종(겨울은 쪽파까지 4종) + 희귀 1종, 모두 17종', () => {
    expect(CROPS).toHaveLength(17);
    for (const s of ['spring', 'summer', 'autumn', 'winter'] as const) {
      expect(cropsForSeason(s).filter((c) => !c.rare)).toHaveLength(s === 'winter' ? 4 : 3);
      expect(cropsForSeason(s).filter((c) => c.rare)).toHaveLength(1);
    }
    // 겨울에도 다시 자라는 작물이 하나 있음
    expect(cropsForSeason('winter').some((c) => c.regrowDays > 0)).toBe(true);
  });
});

describe('성장', () => {
  it('시금치: 3일 물을 주면 수확 가능', () => {
    const t = waterAndSleep(planted('spinach'), 3);
    expect(isRipe(t)).toBe(true);
    expect(cropStage(t)).toBe(3);
  });

  it('물을 안 준 날은 자라지 않고 시들지도 않음', () => {
    const t = advanceTile(planted('spinach'), 5, sunny);
    expect(t).toMatchObject({ growth: 0, withered: false, day: 5 });
  });

  it('비 오는 날은 물을 안 줘도 자람', () => {
    const t = advanceTile(planted('spinach'), 3, () => 'rain');
    expect(isRipe(t)).toBe(true);
  });

  it('접속 안 한 동안 지난 날도 한꺼번에 계산 (물 준 날·비 온 날만 성장)', () => {
    // 0일에 물 줌, 1일 비, 2~9일 맑음 → 2일 성장
    const weather = (d: number): Weather => (d === 1 ? 'rain' : 'sunny');
    const t = advanceTile({ ...planted('potato'), wateredDay: 0 }, 10, weather);
    expect(t.growth).toBe(2);
  });

  it('계절이 바뀌면 지난 계절 작물은 시든 덩굴', () => {
    const lastSpringDay = DAYS_PER_SEASON - 1;
    const t = advanceTile(planted('potato', lastSpringDay), DAYS_PER_SEASON, sunny);
    expect(t.withered).toBe(true);
    expect(isRipe({ ...t, growth: 99 })).toBe(false);
  });

  it('재수확 작물: 수확 후 regrowDays만큼 더 자라면 다시 열림', () => {
    const ripe = waterAndSleep(planted('strawberry'), 7);
    const r = useToolOn(ctx({ tool: 'water', tile: ripe, today: 7 }));
    expect(r.ok && r.harvested?.id).toBe('strawberry');
    const after = r.ok ? r.tile! : ripe;
    expect(after.crop).toBe('strawberry');
    expect(isRipe(waterAndSleep(after, 2))).toBe(false);
    expect(isRipe(waterAndSleep(after, 3))).toBe(true);
  });
});

describe('도구', () => {
  it('괭이 → 씨앗 → 물 순서, 기력·물 소모', () => {
    const tilled = useToolOn(ctx({ tool: 'hoe' }));
    expect(tilled).toMatchObject({ ok: true, energyCost: 2 });
    const tile = tilled.ok ? tilled.tile! : empty();
    expect(tile).toMatchObject({ x: 1, y: 1, crop: null });

    const seeded = useToolOn(ctx({ tool: 'seed', cropId: 'spinach', tile }));
    expect(seeded).toMatchObject({ ok: true, energyCost: 0 });
    const watered = useToolOn(ctx({ tool: 'water', tile: seeded.ok ? seeded.tile! : tile }));
    expect(watered).toMatchObject({ ok: true, energyCost: 1, waterAfter: 39 });
  });

  it('갈 수 없는 칸, 계절이 아닌 씨앗, 기력 0, 빈 물뿌리개는 거부', () => {
    expect(useToolOn(ctx({ tool: 'hoe', tillable: false })).ok).toBe(false);
    expect(useToolOn(ctx({ tool: 'seed', cropId: 'tomato', tile: empty() })).ok).toBe(false);
    expect(useToolOn(ctx({ tool: 'hoe', energy: 1 })).ok).toBe(false);
    expect(useToolOn(ctx({ tool: 'water', tile: empty(), water: 0 })).ok).toBe(false);
    expect(useToolOn(ctx({ tool: 'water', tile: { ...empty(), wateredDay: 0 } })).ok).toBe(false);
  });

  it('연못에서 물뿌리개를 채움 (기력 소모 없음)', () => {
    expect(useToolOn(ctx({ tool: 'water', waterSource: true, water: 3 }))).toMatchObject({
      ok: true,
      waterAfter: 40,
      energyCost: 0,
    });
  });

  it('기력이 0이어도 연못에서 물뿌리개는 채움', () => {
    expect(useToolOn(ctx({ tool: 'water', waterSource: true, water: 0, energy: 0 }))).toMatchObject(
      {
        ok: true,
        waterAfter: 40,
      },
    );
    expect(useToolOn(ctx({ tool: 'hoe', energy: 0 })).ok).toBe(false);
  });

  it('다 자란 작물은 아무 도구로나 수확, 기력 0이어도 됨', () => {
    const ripe = waterAndSleep(planted('spinach'), 3);
    const r = useToolOn(ctx({ tool: 'hoe', tile: ripe, energy: 0, today: 3 }));
    expect(r).toMatchObject({ ok: true, energyCost: 0, harvested: cropById('spinach') });
    expect(r.ok && r.tile).toMatchObject({ crop: null, growth: 0 });
  });

  it('낫: 시든 덩굴 치우기, 빈 경작지 되돌리기', () => {
    expect(
      useToolOn(ctx({ tool: 'sickle', tile: { ...planted('potato'), withered: true } })),
    ).toMatchObject({
      ok: true,
      tile: { crop: null, withered: false },
    });
    expect(useToolOn(ctx({ tool: 'sickle', tile: empty() }))).toMatchObject({
      ok: true,
      tile: null,
    });
  });

  it('도구 거리 2칸 (대각선 포함)', () => {
    expect(inToolRange(10, 10, 12, 12)).toBe(true);
    expect(inToolRange(10, 10, 13, 10)).toBe(false);
  });

  it('기력 0이면 걷는 속도 70%', () => {
    expect(walkSpeedFor(0)).toBeCloseTo(walkSpeedFor(1) * 0.7);
  });
});

describe('날씨', () => {
  it('날짜가 같으면 항상 같은 날씨, 겨울엔 비가 없음, 첫날은 맑음', () => {
    expect(baseWeather(0)).toBe('sunny');
    for (let d = 1; d < 200; d++) expect(baseWeather(d)).toBe(baseWeather(d));
    const winter = Array.from({ length: 28 }, (_, i) => baseWeather(3 * 28 + i));
    expect(winter).not.toContain('rain');
    expect(seasonOfDay(3 * 28)).toBe('winter');
  });

  it('비 오는 날이 대략 4분의 1 (봄·여름·가을)', () => {
    const days = Array.from({ length: 84 * 10 }, (_, i) => i + 1).filter(
      (d) => seasonOfDay(d) !== 'winter',
    );
    const rain = days.filter((d) => baseWeather(d) === 'rain').length / days.length;
    expect(rain).toBeGreaterThan(0.15);
    expect(rain).toBeLessThan(0.35);
    // 눈은 겨울에만
    expect(days.some((d) => baseWeather(d) === 'snow')).toBe(false);
  });

  it('겨울: 첫날은 첫눈, 눈 오는 날이 대략 4분의 1', () => {
    for (let y = 0; y < 5; y++) expect(baseWeather(y * 112 + 3 * 28)).toBe('snow');
    const winter = Array.from({ length: 112 * 10 }, (_, i) => i + 1).filter(
      (d) => seasonOfDay(d) === 'winter' && d % 28 !== 0,
    );
    const snow = winter.filter((d) => baseWeather(d) === 'snow').length / winter.length;
    expect(snow).toBeGreaterThan(0.15);
    expect(snow).toBeLessThan(0.35);
  });

  it('눈도 비처럼 작물에 물을 준 셈, 연못·습지는 얼고 바다·동굴은 안 얼음', () => {
    expect(watersCrops('snow')).toBe(true);
    expect(watersCrops('rain')).toBe(true);
    expect(watersCrops('wind')).toBe(false);
    expect(isFrozenWater('farm', 'snow')).toBe(true);
    expect(isFrozenWater('marsh', 'snow')).toBe(true);
    expect(isFrozenWater('beach', 'snow')).toBe(false);
    expect(isFrozenWater('cave', 'snow')).toBe(false);
    expect(isFrozenWater('farm', 'sunny')).toBe(false);
    // 물을 안 줘도 눈 오는 날에는 자람
    const t = advanceTile(planted('napa_cabbage', 84), 85, () => 'snow');
    expect(t.growth).toBe(1);
    const dry = advanceTile(planted('napa_cabbage', 84), 85, () => 'sunny');
    expect(dry.growth).toBe(0);
  });
});

describe('밭 칸 정리 (작물 id 바뀜)', () => {
  const base = { x: 1, y: 1, growth: 2, wateredDay: -1, withered: false, day: 3 };
  it('옛 작물 id는 새 id로, 모르는 작물은 시든 덩굴, 그대로면 같은 객체', async () => {
    const { cleanFarmTile } = await import('../src/farm.ts');
    const { CROPS } = await import('../src/data/crops.ts');
    const real = CROPS[0]!.id;
    const renames = { test_old_crop: real };
    expect(cleanFarmTile({ ...base, crop: 'test_old_crop' }, renames)).toMatchObject({
      crop: real,
      withered: false,
    });
    expect(cleanFarmTile({ ...base, crop: 'gone_crop' }, renames)).toMatchObject({
      crop: 'gone_crop',
      withered: true,
    });
    const same = { ...base, crop: real };
    expect(cleanFarmTile(same, renames)).toBe(same);
    const empty = { ...base, crop: null };
    expect(cleanFarmTile(empty, renames)).toBe(empty);
  });
});
