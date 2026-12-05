// 처음 온 사람 안내 "첫 걸음": 섬을 고르고 들어온 새 캐릭터에게 다섯 가지 할 일을 차례로 (화면 위 정보 글 한 줄).
// 서버가 보내 주는 숙련도·주민 하트·출하함으로 다 했는지 보고, 한 번 한 것은 이 기기에 기억 (localStorage, 계정별).
// 보상은 없음 (기기마다 다시 받을 수 있어서) — 안내만. 다 하면 알림 한 번 뒤 사라지고, 설정 창에서 끌 수도 있음
import type Phaser from 'phaser';
import type { NoticeMessage, ResidentsMessage, ShippingEntry, SkillXp } from '@mmo/shared';

export type FirstStepId = 'talk' | 'forage' | 'harvest' | 'ship' | 'fish';

export interface FirstStep {
  id: FirstStepId;
  /** 화면 위 "다음:" 뒤에 붙는 짧은 말 */
  title: string;
}

/** 해 볼 차례 (앞에서부터 아직 안 한 것을 "다음"으로) */
export const FIRST_STEPS: readonly FirstStep[] = [
  { id: 'talk', title: '광장 주민에게 말 걸기' },
  { id: 'forage', title: '나뭇가지·돌·열매 줍기' },
  { id: 'harvest', title: '씨앗 심어 거두기' },
  { id: 'ship', title: '출하함에 넣어 팔기' },
  { id: 'fish', title: '물가에서 물고기 낚기' },
];

/** 처음 볼 때 숙련도 합이 이만큼 넘으면 이미 익숙한 사람 → 안내하지 않음 */
export const FIRST_STEPS_MAX_XP = 100;

export interface FirstStepsInput {
  xp?: SkillXp;
  bonds?: ResidentsMessage['bonds'];
  shipping?: readonly ShippingEntry[];
}

/** 받은 값으로 지금 끝난 단계들 */
export function stepsDoneBy(input: FirstStepsInput): FirstStepId[] {
  const done: FirstStepId[] = [];
  const bonds = Object.values(input.bonds ?? {});
  // 하트는 게시판 부탁으로도 오르니 말을 건 날(talkDay)로만
  if (bonds.some((b) => b.talkDay > 0)) done.push('talk');
  if ((input.xp?.foraging ?? 0) > 0) done.push('forage');
  if ((input.xp?.farming ?? 0) > 0) done.push('harvest');
  if (input.shipping?.some((s) => s.quantity > 0)) done.push('ship');
  if ((input.xp?.fishing ?? 0) > 0) done.push('fish');
  return done;
}

/** 화면 위 한 줄 ("✦ 첫 걸음 2/5 · 다음: 씨앗 심어 거두기"), 다 했으면 null */
export function firstStepsLine(done: ReadonlySet<FirstStepId>): string | null {
  const next = FIRST_STEPS.find((s) => !done.has(s.id));
  if (!next) return null;
  const n = FIRST_STEPS.filter((s) => done.has(s.id)).length;
  return `✦ 첫 걸음 ${n}/${FIRST_STEPS.length} · 다음: ${next.title}`;
}

interface Saved {
  /** 끝낸 단계 */
  done: FirstStepId[];
  /** 안내 안 함 (이미 익숙한 사람·다 함) */
  off?: boolean;
}

const KEY = (account: string) => `mmo.firstSteps.${account}`;
const HIDE_KEY = 'mmo.firstSteps.hide';

function readSaved(account: string): Saved | null {
  try {
    const raw = localStorage.getItem(KEY(account));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Saved>;
    const ids = new Set(FIRST_STEPS.map((s) => s.id));
    return {
      done: Array.isArray(v.done) ? v.done.filter((d): d is FirstStepId => ids.has(d)) : [],
      off: v.off === true,
    };
  } catch {
    return null;
  }
}

function writeSaved(account: string, s: Saved) {
  try {
    localStorage.setItem(KEY(account), JSON.stringify(s));
  } catch {
    // 저장이 막힌 기기: 이번 접속 동안만
  }
}

/** 설정 창 "첫 걸음 안내" 켜기·끄기 (모든 계정 같이) */
export const firstStepsPref = {
  get hidden(): boolean {
    if (memHidden !== null) return memHidden;
    try {
      return localStorage.getItem(HIDE_KEY) === '1';
    } catch {
      return false;
    }
  },
  set(hidden: boolean) {
    // 저장이 막힌 기기에서도 이번 접속에는 바로
    memHidden = hidden;
    try {
      if (hidden) localStorage.setItem(HIDE_KEY, '1');
      else localStorage.removeItem(HIDE_KEY);
    } catch {
      // 무시
    }
    for (const f of listeners) f();
  },
  onChange(f: () => void) {
    listeners.add(f);
    return () => listeners.delete(f);
  },
};
const listeners = new Set<() => void>();
let memHidden: boolean | null = null;

/**
 * 계정 하나의 첫 걸음 (맵을 옮겨도 그대로 — registry 'firstStepsTracker'에 하나).
 * 숙련도를 처음 받을 때 안내할지 정함: 저장된 것이 없고 숙련도 합이 FIRST_STEPS_MAX_XP 넘으면 끔
 */
export class FirstSteps {
  private input: FirstStepsInput = {};
  private saved: Saved | null;
  private decided: boolean;

  constructor(
    readonly account: string,
    /** 화면 위 글을 바꿈 (null이면 줄 없음) */
    private setLine: (line: string | null) => void,
    private notice: (n: NoticeMessage) => void,
  ) {
    this.saved = readSaved(account);
    this.decided = this.saved !== null;
    this.offPref = firstStepsPref.onChange(() => this.render());
    this.render();
  }

  private offPref: () => void;

  skills(xp: SkillXp) {
    this.input.xp = xp;
    if (!this.decided) {
      const total = Object.values(xp).reduce((a, b) => a + b, 0);
      this.saved = { done: [], off: total > FIRST_STEPS_MAX_XP };
      this.decided = true;
      writeSaved(this.account, this.saved);
      // 처음 정할 때 이미 한 것은 알림 없이 기록
      this.check(false);
      this.render();
      return;
    }
    this.check(true);
  }

  residents(bonds: ResidentsMessage['bonds']) {
    this.input.bonds = bonds;
    this.check(true);
  }

  /** 출하함: 접속 때 받는 전체 목록(announce false)은 이미 한 것으로 조용히 기록, 플레이 중 바뀐 것만 알림 */
  shipping(list: readonly ShippingEntry[] | undefined, announce = true) {
    if (!list) return;
    this.input.shipping = list;
    this.check(announce);
  }

  private check(announce: boolean) {
    const s = this.saved;
    if (!this.decided || !s || s.off) return;
    const before = new Set(s.done);
    const fresh = stepsDoneBy(this.input).filter((id) => !before.has(id));
    if (!fresh.length) return;
    s.done = FIRST_STEPS.map((x) => x.id).filter((id) => before.has(id) || fresh.includes(id));
    const all = s.done.length === FIRST_STEPS.length;
    if (all) s.off = true;
    writeSaved(this.account, s);
    if (announce && !firstStepsPref.hidden) {
      const step = FIRST_STEPS.find((x) => x.id === fresh[fresh.length - 1])!;
      this.notice(
        all
          ? {
              text: '✦ 첫 걸음을 다 마쳤어요! 이제 마음 가는 대로 — 할 거리는 도움말 "즐길거리"에',
              kind: 'town',
            }
          : {
              text: `✓ 첫 걸음: ${step.title} (${s.done.length}/${FIRST_STEPS.length})`,
              kind: 'info',
            },
      );
    }
    this.render();
  }

  private render() {
    const s = this.saved;
    this.setLine(s && !s.off && !firstStepsPref.hidden ? firstStepsLine(new Set(s.done)) : null);
  }

  destroy() {
    this.offPref();
    this.setLine(null);
  }
}

/** 게임에 하나 (맵을 옮겨도 그대로, 계정이 바뀌면 새로): 화면 위 글은 registry 'firstStepsLine', 알림은 'notice' */
export function firstStepsFor(game: Phaser.Game, account: string | undefined): FirstSteps | null {
  const old = game.registry.get('firstStepsTracker') as FirstSteps | undefined;
  if (old && old.account === account) return old;
  old?.destroy();
  if (!account) {
    game.registry.remove('firstStepsTracker');
    return null;
  }
  const f = new FirstSteps(
    account,
    (line) => game.registry.set('firstStepsLine', line),
    (n) => game.events.emit('notice', n),
  );
  game.registry.set('firstStepsTracker', f);
  return f;
}
