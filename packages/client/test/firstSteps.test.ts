// 처음 온 사람 안내 "첫 걸음" (ui/firstSteps.ts)
import { beforeEach, describe, expect, it } from 'vitest';
import type { NoticeMessage, SkillXp } from '@mmo/shared';
import {
  FIRST_STEPS,
  FIRST_STEPS_MAX_XP,
  FirstSteps,
  firstStepsLine,
  firstStepsPref,
  stepsDoneBy,
  type FirstStepId,
} from '../src/ui/firstSteps.ts';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  };
});

const xp = (p: Partial<SkillXp> = {}): SkillXp => ({
  farming: 0,
  foraging: 0,
  fishing: 0,
  cooking: 0,
  ...p,
});

function make(account = 'acc1') {
  const lines: (string | null)[] = [];
  const notices: NoticeMessage[] = [];
  const f = new FirstSteps(
    account,
    (l) => lines.push(l),
    (n) => notices.push(n),
  );
  return { f, lines, notices, line: () => lines[lines.length - 1] };
}

describe('첫 걸음', () => {
  it('받은 값으로 끝난 단계: 주민 말·채집·수확·출하함·낚시', () => {
    expect(stepsDoneBy({})).toEqual([]);
    expect(
      stepsDoneBy({
        xp: xp({ foraging: 3, fishing: 1 }),
        bonds: { mora: { points: 0, talkDay: 80, gifted: 0 } },
        shipping: [{ itemId: 'turnip', quantity: 2 }],
      }),
    ).toEqual(['talk', 'forage', 'ship', 'fish']);
    expect(stepsDoneBy({ xp: xp({ farming: 5 }), shipping: [] })).toEqual(['harvest']);
    // 게시판 부탁으로 하트만 오른 것은 말 건 것이 아님
    expect(stepsDoneBy({ bonds: { mora: { points: 5, talkDay: 0, gifted: 0 } } })).toEqual([]);
  });

  it('화면 위 한 줄: 앞에서부터 안 한 것이 다음, 다 하면 없음', () => {
    expect(firstStepsLine(new Set())).toBe(`✦ 첫 걸음 0/5 · 다음: ${FIRST_STEPS[0]!.title}`);
    expect(firstStepsLine(new Set<FirstStepId>(['talk', 'harvest']))).toBe(
      `✦ 첫 걸음 2/5 · 다음: ${FIRST_STEPS[1]!.title}`,
    );
    expect(firstStepsLine(new Set(FIRST_STEPS.map((s) => s.id)))).toBeNull();
  });

  it('새 캐릭터: 숙련도를 받으면 안내가 뜨고, 한 단계마다 알림, 다 하면 끝 알림 뒤 사라짐', () => {
    const t = make();
    expect(t.line()).toBeNull(); // 숙련도를 받기 전엔 모름
    t.f.skills(xp());
    expect(t.line()).toContain('0/5');
    t.f.residents({ mora: { points: 2, talkDay: 80, gifted: 0 } });
    expect(t.notices.at(-1)?.text).toContain('(1/5)');
    expect(t.line()).toContain('1/5');
    // 같은 값을 또 받아도 알림은 한 번
    t.f.residents({ mora: { points: 4, talkDay: 80, gifted: 0 } });
    expect(t.notices).toHaveLength(1);
    t.f.skills(xp({ foraging: 2, farming: 4 }));
    // 접속 때 받은 출하함 전체 목록은 조용히 기록
    const n = t.notices.length;
    t.f.shipping([{ itemId: 'turnip', quantity: 1 }], false);
    expect(t.notices).toHaveLength(n);
    expect(t.line()).toContain('4/5');
    t.f.skills(xp({ foraging: 2, farming: 4, fishing: 1 }));
    expect(t.notices.at(-1)?.text).toContain('다 마쳤어요');
    expect(t.line()).toBeNull();
    // 다시 접속해도 (같은 기기) 꺼진 채로
    const again = make();
    again.f.skills(xp({ foraging: 2 }));
    expect(again.line()).toBeNull();
  });

  it('이미 익숙한 사람(숙련도 합이 많음)은 안내하지 않음, 처음 정할 때 이미 한 것은 알림 없이', () => {
    const old = make('old');
    old.f.skills(xp({ farming: FIRST_STEPS_MAX_XP + 1 }));
    expect(old.line()).toBeNull();
    old.f.residents({ mora: { points: 2, talkDay: 1, gifted: 0 } });
    expect(old.notices).toHaveLength(0);

    const fresh = make('fresh');
    fresh.f.residents({ mora: { points: 2, talkDay: 1, gifted: 0 } }); // 숙련도보다 먼저 와도
    fresh.f.skills(xp({ foraging: 3 }));
    expect(fresh.notices).toHaveLength(0);
    expect(fresh.line()).toContain('2/5');
  });

  it('설정에서 끄면 줄·알림이 없고, 켜면 다시', () => {
    const t = make();
    t.f.skills(xp());
    firstStepsPref.set(true);
    expect(t.line()).toBeNull();
    t.f.skills(xp({ fishing: 1 }));
    expect(t.notices).toHaveLength(0);
    firstStepsPref.set(false);
    expect(t.line()).toContain('1/5');
    t.f.destroy();
    expect(t.line()).toBeNull();
  });

  it('계정마다 따로, 망가진 저장값은 버림', () => {
    store.set('mmo.firstSteps.b', '{"done":["talk","nope"],"off":false}');
    const b = make('b');
    expect(b.line()).toContain('1/5');
    store.set('mmo.firstSteps.c', '{oops');
    const c = make('c');
    expect(c.line()).toBeNull();
    c.f.skills(xp());
    expect(c.line()).toContain('0/5');
  });
});
