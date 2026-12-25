import { describe, expect, it } from 'vitest';
import {
  WEEK_DAYS,
  cropById,
  goalAccepts,
  seasonOfDay,
  weekDaysLeft,
  weekOfDay,
  weeklyProject,
  weeklyWeek,
  projectThanksGold,
  projectThanksList,
  TOWN_PROJECTS,
  activeProject,
  goalAvailable,
  isWeekend,
  itemById,
  planContribution,
  projectDone,
  residentHelp,
  scaleProjects,
} from '../src/index.ts';

const market = TOWN_PROJECTS[0]!;

describe('마을 의뢰', () => {
  it('주민들의 손길: 고정 의뢰는 게임 하루 1%씩 70%까지, 이번 주 목표는 10%씩 (혼자 다 차지는 않음)', () => {
    const bridge = TOWN_PROJECTS[1]!; // 나무 800, 돌 400
    expect(residentHelp(bridge, -3)).toEqual([0, 0]);
    expect(residentHelp(bridge, 0)).toEqual([0, 0]);
    expect(residentHelp(bridge, 7)).toEqual([56, 28]);
    expect(residentHelp(bridge, 70)).toEqual([560, 280]);
    expect(residentHelp(bridge, 5000)).toEqual([560, 280]);
    for (let w = 0; w < 32; w++) {
      const p = weeklyProject(w);
      const last = residentHelp(p, WEEK_DAYS - 1);
      p.goals.forEach((g, i) => expect(last[i]).toBe(Math.floor(g.amount * 0.6 + 1e-6)));
      expect(projectDone(p, last)).toBe(false);
    }
  });

  it('이번 주 목표: 같은 주면 같은 목표, 그 계절 작물 + 하나, 기한 7일', () => {
    expect(weeklyProject(30)).toEqual(weeklyProject(30));
    for (let w = 0; w < 32; w++) {
      const p = weeklyProject(w);
      const season = seasonOfDay(w * WEEK_DAYS);
      expect(p.id).toBe(`week-${w}`);
      expect(weeklyWeek(p.id)).toBe(w);
      expect(p.goals).toHaveLength(2);
      expect(cropById(p.goals[0]!.itemId!)?.season, `${w}`).toBe(season);
      expect(p.goals[0]!.amount).toBeGreaterThanOrEqual(60);
      expect(p.goals[0]!.amount).toBeLessThanOrEqual(200);
      for (const g of p.goals) expect(goalAvailable(g), g.label).toBe(true);
      expect(p.unlock).toBe('');
    }
    // 주마다 바뀜
    expect(
      new Set(Array.from({ length: 8 }, (_, w) => JSON.stringify(weeklyProject(w).goals))).size,
    ).toBeGreaterThan(3);
    expect(weeklyProject(5, 0.01).goals.every((g) => g.amount >= 1 && g.amount <= 2)).toBe(true);
    expect(weeklyWeek('market')).toBeNull();
    expect(weeklyWeek('week-x')).toBeNull();
    expect([0, 3, 6, 7].map(weekDaysLeft)).toEqual([7, 4, 1, 7]);
    expect(weekOfDay(13)).toBe(1);
    // 요리 아무거나 목표는 요리를 받음
    expect(goalAccepts({ kind: 'food', label: '요리', amount: 1 }, itemById('baked_potato'))).toBe(
      true,
    );
  });

  it('달성 감사 선물: 많이 낸 순서(같으면 이름순), 1·2·3등 300·200·150G, 그 밖 100G', () => {
    const list = projectThanksList([
      { name: '나', amount: 3 },
      { name: '가', amount: 3 },
      { name: '다', amount: 0 },
      { name: '라', amount: 9 },
      { name: '마', amount: 1 },
    ]);
    expect(list.map((p) => p.name)).toEqual(['라', '가', '나', '마']);
    expect(list.map((_, i) => projectThanksGold(i))).toEqual([300, 200, 150, 100]);
  });

  it('4개, 첫 번째는 작물 아무거나', () => {
    expect(TOWN_PROJECTS.map((p) => p.id)).toEqual(['market', 'bridge', 'flowers', 'lighthouse']);
    expect(market.goals[0]).toMatchObject({ kind: 'crop', amount: 300 });
    expect(goalAvailable(market.goals[0]!)).toBe(true);
    // 나무(M8-1 채집), 생선(M8-2 낚시) 모두 이제 구할 수 있음
    expect(goalAvailable(TOWN_PROJECTS[1]!.goals[0]!)).toBe(true);
    expect(goalAvailable(TOWN_PROJECTS[3]!.goals[2]!)).toBe(true);
  });

  it('작물은 받고, 씨앗·도구는 안 받음. 보상은 판매가의 120%', () => {
    const p = planContribution(market, [0], 'potato', 10);
    expect(p).toEqual({ goalIndex: 0, accepted: 10, reward: Math.floor(80 * 10 * 1.2) });
    expect(planContribution(market, [0], 'potato_seed', 1)).toBeNull();
    expect(planContribution(market, [0], 'hoe', 1)).toBeNull();
  });

  it('목표보다 많이 내면 남은 양만 받음, 다 찼으면 안 받음', () => {
    expect(planContribution(market, [295], 'spinach', 20)).toMatchObject({ accepted: 5 });
    expect(planContribution(market, [300], 'spinach', 1)).toBeNull();
  });

  it('여러 목표: 맞는 목표에, 다 찬 목표는 건너뜀', () => {
    const def = {
      ...market,
      goals: [
        { itemId: 'potato', label: '감자', amount: 2 },
        { kind: 'crop', label: '작물', amount: 5 },
      ],
    };
    expect(planContribution(def, [0, 0], 'potato', 3)).toMatchObject({ goalIndex: 0, accepted: 2 });
    expect(planContribution(def, [2, 0], 'potato', 3)).toMatchObject({ goalIndex: 1, accepted: 3 });
    expect(projectDone(def, [2, 5])).toBe(true);
    expect(projectDone(def, [2, 4])).toBe(false);
  });

  it('진행 중인 의뢰 = 순서대로 처음으로 안 끝난 것', () => {
    expect(activeProject(TOWN_PROJECTS, new Set())?.id).toBe('market');
    expect(activeProject(TOWN_PROJECTS, new Set(['market']))?.id).toBe('bridge');
    expect(activeProject(TOWN_PROJECTS, new Set(TOWN_PROJECTS.map((p) => p.id)))).toBeUndefined();
  });

  it('주말 = 매주 6·7일째', () => {
    expect([1, 5, 6, 7, 8, 13, 14, 28].map(isWeekend)).toEqual([
      false,
      false,
      true,
      true,
      false,
      true,
      true,
      true,
    ]);
  });

  it('개발용 축소: 최소 1개', () => {
    const small = scaleProjects(TOWN_PROJECTS, 0.01);
    expect(small[0]!.goals[0]!.amount).toBe(3);
    expect(small[3]!.goals[1]!.amount).toBe(1);
    expect(itemById('potato')?.kind).toBe('crop');
  });
});
