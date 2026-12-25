import { describe, expect, it } from 'vitest';
import {
  BASE_BAR,
  CAMPFIRE_RECIPES,
  FISH,
  campfireBurning,
  stationHas,
  FISH_SPEED,
  addItem,
  barSize,
  canPay,
  countItem,
  craftOnce,
  createCatch,
  emptyInventory,
  emptySkills,
  fishAvailable,
  foodEnergy,
  inExpansion,
  itemById,
  payItems,
  rareChance,
  recipeById,
  rollFish,
  simulateCatch,
  skillGauge,
  validToggles,
  type CatchParams,
  type Inventory,
  type FishConditions,
  type FishSpot,
} from '../src/index.ts';

const day = { weather: 'sunny' as const, season: 'spring' as const, hour: 12, unlocks: [] };

/** 화면에서 사람이 하는 것처럼: 물고기가 칸 가운데보다 위면 누르고 아래면 뗌 → 누르고 뗀 틱 기록 */
function play(p: CatchParams) {
  const g = createCatch(p);
  const toggles: number[] = [];
  let holding = false;
  while (!g.state.done) {
    const want = g.state.fish > g.state.barPos + p.bar / 2;
    if (want !== holding) {
      holding = want;
      toggles.push(g.state.tick);
    }
    g.step(holding);
  }
  return { toggles, caught: g.state.done === 'caught', ticks: g.state.tick };
}

function inv(...items: [string, number][]): Inventory {
  let i = emptyInventory();
  for (const [id, q] of items) i = addItem(i, id, q).inventory;
  return i;
}

describe('낚시', () => {
  it('장소·조건에 맞는 물고기만', () => {
    expect(fishAvailable('pond', day).map((f) => f.id)).toEqual(['crucian', 'carp', 'minnow']);
    expect(fishAvailable('pond', { ...day, weather: 'rain' }).map((f) => f.id)).toContain(
      'golden_carp',
    );
    expect(fishAvailable('sea', day).map((f) => f.id)).not.toContain('flounder');
    expect(fishAvailable('sea', { ...day, season: 'autumn' }).map((f) => f.id)).toContain(
      'flounder',
    );
    // 달빛가오리: 선착장 + 밤 + 등대 복구
    expect(fishAvailable('dock', { ...day, hour: 22 }).map((f) => f.id)).not.toContain('moon_ray');
    expect(
      fishAvailable('dock', { ...day, hour: 22, unlocks: ['lighthouse'] }).map((f) => f.id),
    ).toContain('moon_ray');
  });

  it('계절·날씨·밤 물고기: 계절마다 새로 만날 물고기가 있고, 제때가 아니면 안 나옴', () => {
    const ids = (spot: FishSpot, c: Partial<FishConditions>) =>
      fishAvailable(spot, { ...day, ...c }).map((f) => f.id);
    for (const [id, spot, on, off] of [
      ['minnow', 'pond', { season: 'summer' }, { season: 'winter' }],
      ['mandarin_fish', 'pond', { season: 'summer' }, { season: 'autumn' }],
      ['cherry_trout', 'pond', { season: 'autumn' }, { season: 'summer' }],
      ['sturgeon', 'marsh', { weather: 'rain' }, { weather: 'sunny' }],
      ['anchovy', 'sea', { season: 'summer' }, { season: 'spring' }],
      ['mullet', 'sea', { season: 'spring' }, { season: 'winter' }],
      ['cod', 'dock', { season: 'winter' }, { season: 'autumn' }],
      ['squid', 'dock', { season: 'autumn', hour: 21 }, { season: 'autumn', hour: 12 }],
    ] as const) {
      expect(ids(spot, on), id).toContain(id);
      expect(ids(spot, off), id).not.toContain(id);
    }
    // 오징어는 선착장 끝에서만
    expect(ids('sea', { season: 'autumn', hour: 21 })).not.toContain('squid');
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const)
      expect(
        FISH.some((f) => f.seasons?.includes(season)),
        season,
      ).toBe(true);
  });

  it('등급 확률: 희귀 5% + 레벨, 그 등급이 없으면 한 단계 아래', () => {
    expect(rareChance(0)).toBeCloseTo(0.05);
    expect(rareChance(1400)).toBeCloseTo(0.05 + 0.03 + 0.01); // Lv7
    const seq =
      (...v: number[]) =>
      () =>
        v.shift() ?? 0;
    // 맑은 날 연못에는 희귀가 없음 → 고급(잉어)
    expect(rollFish('pond', day, 0, seq(0.01, 0))?.id).toBe('carp');
    expect(rollFish('pond', { ...day, weather: 'rain' }, 0, seq(0.01, 0))?.id).toBe('golden_carp');
    expect(rollFish('pond', day, 0, seq(0.9, 0))?.id).toBe('crucian');
  });

  it('잡기 칸: 숙련도 Lv2 +5%, Lv5 +10%, 낚싯대·미끼 더함', () => {
    expect(skillGauge(0)).toBe(0);
    expect(skillGauge(100)).toBe(0.05);
    expect(skillGauge(700)).toBe(0.1);
    expect(barSize(0)).toBe(BASE_BAR);
    expect(barSize(0.2)).toBe(36);
  });

  it('같은 시드·같은 입력이면 서버가 다시 돌려도 결과가 같음 (지연과 상관없음)', () => {
    for (const seed of [1, 7, 42, 1234, 99999]) {
      const p = { seed, speed: FISH_SPEED.common, bar: barSize(0) };
      const played = play(p);
      const replay = simulateCatch(p, played.toggles);
      expect(replay).toEqual({ caught: played.caught, ticks: played.ticks });
    }
  });

  it('잘 따라가면 일반 물고기는 잡히고, 아무것도 안 하면 놓침', () => {
    const p = { seed: 42, speed: FISH_SPEED.common, bar: barSize(0) };
    expect(play(p).caught).toBe(true);
    expect(simulateCatch(p, []).caught).toBe(false);
    // 계속 누르고만 있어도 대체로 놓침 (맨 위에 붙음)
    expect(simulateCatch({ ...p, seed: 7 }, [0]).caught).toBe(false);
  });

  it('사람처럼 0.2초 늦게 반응해도 대부분 잡힘 (일반 > 고급 > 희귀 순으로 어려움)', () => {
    const rate = (speed: number) => {
      let ok = 0;
      for (let seed = 1; seed <= 100; seed++) {
        const p = { seed: seed * 7919, speed, bar: barSize(0) };
        const g = createCatch(p);
        const seen: { fish: number; barPos: number }[] = [];
        while (!g.state.done) {
          seen.push({ fish: g.state.fish, barPos: g.state.barPos });
          const s = seen[Math.max(0, seen.length - 5)]!; // 4틱(200ms) 전 화면을 보고 판단
          g.step(s.fish > s.barPos + p.bar / 2);
        }
        if (g.state.done === 'caught') ok++;
      }
      return ok;
    };
    const [common, fine, rare] = [
      rate(FISH_SPEED.common),
      rate(FISH_SPEED.fine),
      rate(FISH_SPEED.rare),
    ];
    expect(common).toBeGreaterThanOrEqual(70);
    expect(fine).toBeGreaterThanOrEqual(40);
    expect(rare).toBeGreaterThanOrEqual(15);
    expect(common).toBeGreaterThan(rare);
  });

  it('입력 기록 검사', () => {
    expect(validToggles([0, 5, 5, 30])).toBe(true);
    expect(validToggles([5, 3])).toBe(false);
    expect(validToggles([-1])).toBe(false);
    expect(validToggles('x')).toBe(false);
    expect(validToggles(Array.from({ length: 401 }, (_, i) => i))).toBe(false);
  });
});

describe('요리·제작', () => {
  const xp = emptySkills();

  it('감자구이: 감자 1 → 감자구이 1', () => {
    const r = craftOnce(recipeById('baked_potato')!, inv(['potato', 2]), xp);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(countItem(r.inventory, 'potato')).toBe(1);
    expect(countItem(r.inventory, 'baked_potato')).toBe(1);
  });

  it('딸기잼: 딸기 2 또는 산딸기 3 (요리 Lv2)', () => {
    const jam = recipeById('berry_jam')!;
    expect(craftOnce(jam, inv(['wild_berry', 3]), xp)).toMatchObject({ ok: false });
    const lv2 = { ...xp, cooking: 100 };
    const r = craftOnce(jam, inv(['wild_berry', 3]), lv2);
    expect(r.ok && countItem(r.inventory, 'berry_jam')).toBe(1);
    expect(craftOnce(jam, inv(['wild_berry', 2]), lv2)).toMatchObject({ ok: false });
  });

  it('생선구이: 일반 물고기 아무거나 (고급은 안 됨)', () => {
    const lv3 = { ...xp, cooking: 250 };
    const fish = recipeById('grilled_fish')!;
    const r = craftOnce(fish, inv(['carp', 1], ['mackerel', 1]), lv3);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(countItem(r.inventory, 'mackerel')).toBe(0);
    expect(countItem(r.inventory, 'carp')).toBe(1);
    expect(craftOnce(fish, inv(['carp', 1]), lv3)).toMatchObject({ ok: false });
  });

  it('미끼 5개 (낚시 Lv3), 요리 Lv5는 음식 회복 +10%', () => {
    const r = craftOnce(recipeById('bait')!, inv(['seaweed', 1], ['clam', 1]), {
      ...xp,
      fishing: 250,
    });
    expect(r.ok && countItem(r.inventory, 'bait')).toBe(5);
    expect(foodEnergy(itemById('baked_potato')!, 0)).toBe(30);
    expect(foodEnergy(itemById('baked_potato')!, 700)).toBe(33);
  });

  it('가방이 가득 차면 아무것도 안 바뀜', () => {
    const full = emptyInventory().map((_, i) =>
      i === 0 ? { itemId: 'potato', quantity: 5 } : { itemId: 'hoe', quantity: 1 },
    );
    expect(craftOnce(recipeById('baked_potato')!, full, xp)).toMatchObject({ ok: false });
  });

  it('비용·농장 확장 영역', () => {
    const i = inv(['wood', 60]);
    expect(canPay(i, 2500, { gold: 2000, items: [{ itemId: 'wood', quantity: 50 }] })).toBeNull();
    expect(canPay(i, 1999, { gold: 2000, items: [] })).toContain('골드');
    expect(canPay(i, 9999, { gold: 0, items: [{ itemId: 'stone', quantity: 1 }] })).toContain('돌');
    expect(countItem(payItems(i, [{ itemId: 'wood', quantity: 50 }]).inventory, 'wood')).toBe(10);
    expect(inExpansion(5, 20, 0)).toBe(false);
    expect(inExpansion(5, 20, 1)).toBe(true);
    expect(inExpansion(30, 5, 1)).toBe(false);
    expect(inExpansion(30, 5, 2)).toBe(true);
  });
});

describe('모닥불 굽기 (crafting.ts)', () => {
  it('모닥불은 굽는 요리만, 화덕·작업대는 그대로', () => {
    for (const id of CAMPFIRE_RECIPES) {
      const r = recipeById(id)!;
      expect(r, id).toBeDefined();
      expect(r.station).toBe('cook');
      expect(stationHas('campfire', r)).toBe(true);
      expect(stationHas('stove', r)).toBe(true);
    }
    expect(stationHas('campfire', recipeById('seaweed_soup')!)).toBe(false);
    expect(stationHas('campfire', recipeById('bait')!)).toBe(false);
    expect(stationHas('stove', recipeById('bait')!)).toBe(false);
    expect(stationHas('workbench', recipeById('bait')!)).toBe(true);
  });

  it('불은 17:30~06:30, 비 오면 꺼짐', () => {
    expect(campfireBurning(17, 29, 'sunny')).toBe(false);
    expect(campfireBurning(17, 30, 'sunny')).toBe(true);
    expect(campfireBurning(23, 0, 'snow')).toBe(true);
    expect(campfireBurning(6, 29, 'wind')).toBe(true);
    expect(campfireBurning(6, 30, 'sunny')).toBe(false);
    expect(campfireBurning(12, 0, 'sunny')).toBe(false);
    expect(campfireBurning(20, 0, 'rain')).toBe(false);
  });
});
