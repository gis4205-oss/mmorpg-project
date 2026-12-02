import { describe, expect, it } from 'vitest';
import {
  projectThanksGold,
  projectThanksList,
  TOWN_PROJECTS,
  activeProject,
  goalAvailable,
  isWeekend,
  itemById,
  planContribution,
  projectDone,
  scaleProjects,
} from '../src/index.ts';

const market = TOWN_PROJECTS[0]!;

describe('마을 의뢰', () => {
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
