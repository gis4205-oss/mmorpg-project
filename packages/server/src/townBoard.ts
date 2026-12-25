/**
 * 마을 의뢰 게시판 (서버 전체가 하나를 함께 채움, 서버 1대 기준).
 * 서버가 켜질 때 DB의 기여 합계로 진행률을 계산하고, 기여는 메모리에서 바로 더한 뒤 DB에 저장.
 * 진행률이 바뀌면 접속한 모두에게 게시판 내용을 보냄 (사람마다 "내 기여량"이 달라서 따로).
 * 주민들도 날마다 조금씩 보탬 (shared residentHelp) — 보탠 양은 저장하지 않고 의뢰가 열린 날(ServerState 'town-open')에서 계산.
 * 달성은 언제나 사람이 낼 때만: 주민들 몫으로 다 차도 마지막 하나는 남겨 둠 (달성·감사 편지는 그 기여와 한 트랜잭션).
 */
import {
  MESSAGE,
  RESIDENT_HELP_TEXT,
  WEEK_DAYS,
  activeProject,
  goalAvailable,
  planContribution,
  weekDaysLeft,
  weekOfDay,
  weeklyProject,
  weeklyWeek,
  projectThanksGold,
  projectThanksList,
  PROJECT_THANKS_GOLD,
  projectDone,
  residentHelp,
  type ContributionPlan,
  type NoticeMessage,
  type ProjectsMessage,
  type TownProjectDef,
  josa,
} from '@mmo/shared';
import type { SocialHub } from './social.ts';
import type { MailNew, Store } from './store.ts';

const RANKING_SIZE = 5;
/** 고정 의뢰마다 열린 게임 날짜 { id: day } (앞 의뢰 것도 지우지 않음 — 마지막 기여를 저장하지 못하고 꺼져도 이어지게) */
export const TOWN_OPEN_KEY = 'town-open';
/** 날이 바뀌었는지 보는 간격 */
const TOWN_CHECK_MS = 30_000;

export type ContributeResult =
  | { ok: true; project: TownProjectDef; plan: ContributionPlan; completed: boolean }
  | { ok: false; reason: string };

/** 마을 의뢰 처음 불러오기가 실패했을 때 다시 해 보는 간격 (번째 × 이 값, 최대 1분) */
export const TOWN_RELOAD_MS = 5000;

export class TownBoard {
  readonly ready: Promise<void>;
  /** DB에서 다 불러왔는지 (그 전에는 기여를 받지 않음) */
  loaded = false;
  /** 의뢰 id → 목표별 합계 */
  private progress = new Map<string, number[]>();
  /** 의뢰 id → 캐릭터 id → { 이름, 목표별 기여 } */
  private players = new Map<string, Map<string, { name: string; goals: number[] }>>();
  private completed = new Set<string>();
  /** 운영자가 바로 달성시키고 저장을 기다리는 의뢰 */
  private forcing = new Set<string>();
  private unlockListeners = new Set<(unlock: string) => void>();
  /** 고정 의뢰마다 열린 날. null = 아직 읽지 못함 */
  private opened: Record<string, number> | null = null;
  /** 주민들 몫을 셈하는지 (start 뒤부터) */
  private helping = false;
  /** 게임 시계를 되돌리지 못함 → 날짜를 믿을 수 없어 다시 켤 때까지 열린 날도 적지 않고 의뢰도 받지 않음 */
  private clockLost = false;
  private checking = false;
  private shownDay = -1;
  private timer?: ReturnType<typeof setInterval>;
  private readonly store: Store;
  private readonly social: SocialHub;
  readonly defs: readonly TownProjectDef[];
  /** 오늘 게임 날짜 (이번 주 목표를 고름). 없으면 주간 목표 없음 */
  private readonly today?: () => number;
  /** 개발 서버에서 목표량 줄이기 (주간 목표에도 같게) */
  private readonly scale: number;

  constructor(
    store: Store,
    social: SocialHub,
    defs: readonly TownProjectDef[],
    opts: { today?: () => number; scale?: number } = {},
  ) {
    this.store = store;
    this.social = social;
    this.defs = defs;
    this.today = opts.today;
    this.scale = opts.scale ?? 1;
    this.ready = this.load().catch((err: unknown) => {
      console.error('[town] 마을 의뢰를 불러오지 못함 — 조금 뒤 다시', err);
      this.retryLoad();
    });
  }

  /** 처음 불러오기가 실패하면 DB가 돌아올 때까지 조금씩 다시 (안 그러면 서버를 켤 때까지 기여가 계속 막힘) */
  private retryLoad(attempt = 1) {
    const timer = setTimeout(
      () => {
        if (this.loaded) return;
        this.load()
          .then(() => {
            // 그사이 열린 맵 룸은 해금이 꺼진 채로 만들어졌으니 지금 켬 (장터 카운터·꽃밭 기력)
            // (운영자 바로 달성을 저장하는 중인 것은 빼고 — 확정된 것만)
            for (const d of this.defs)
              if (this.completed.has(d.id) && !this.forcing.has(d.id))
                for (const fn of this.unlockListeners) fn(d.unlock);
            this.broadcast();
          })
          .catch((err: unknown) => {
            console.error(`[town] 마을 의뢰 다시 불러오기 실패 (${attempt})`, err);
            this.retryLoad(attempt + 1);
          });
      },
      Math.min(60_000, TOWN_RELOAD_MS * attempt),
    );
    timer.unref?.();
  }

  private async load() {
    const rec = await this.store.loadTownProjects();
    for (const c of rec.contributions) {
      const def = this.defOf(c.projectId);
      if (!def || c.goalIndex < 0 || c.goalIndex >= def.goals.length) continue;
      const sum = this.goalsOf(this.progress, c.projectId, def);
      sum[c.goalIndex]! += c.amount;
      const p = this.playerOf(c.projectId, c.characterId, c.name, def);
      p.goals[c.goalIndex]! += c.amount;
    }
    for (const id of rec.completed) this.completed.add(id);
    // 목표량을 바꿔서(개발용 축소 등) 이미 찬 의뢰도 달성으로
    for (const d of this.defs)
      if (projectDone(d, this.progress.get(d.id))) this.completed.add(d.id);
    this.loaded = true;
  }

  /**
   * 주민들 몫 셈하기 시작 (저장된 게임 시계를 되돌린 뒤에 부를 것 — 열린 날을 적으므로).
   * clockOk = false: 시계를 되돌리지 못함 → 주민들 몫을 알 수 없으니 다시 켤 때까지 의뢰를 받지 않음
   */
  start(clockOk = true) {
    this.helping = true;
    this.clockLost = !clockOk;
    if (!clockOk) return;
    void this.ready.then(() => this.check());
    this.timer ??= setInterval(() => void this.check(), TOWN_CHECK_MS);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  /** 새 의뢰가 열린 날을 적고, 날이 바뀌면 게시판을 다시 보냄 */
  async check(): Promise<void> {
    if (!this.today || !this.helping || this.clockLost || !this.loaded || this.checking) return;
    this.checking = true;
    try {
      const day = this.today();
      if (!this.opened) {
        const raw = await this.store.getServerState(TOWN_OPEN_KEY);
        // 아직 차례가 아닌 의뢰의 날은 버림 (앞 의뢰의 마지막 기여를 저장하지 못하고 꺼졌던 것 — 열릴 때 다시 적음)
        const now = activeProject(this.defs, this.completed)?.id;
        this.opened = Object.fromEntries(
          Object.entries((raw ?? {}) as Record<string, unknown>).filter(
            (e): e is [string, number] =>
              Number.isInteger(e[1]) && (e[0] === now || this.completed.has(e[0])),
          ),
        );
      }
      const fixed = activeProject(this.defs, this.completed);
      if (fixed && this.opened[fixed.id] === undefined) {
        const next = { ...this.opened, [fixed.id]: day };
        await this.store.setServerState(TOWN_OPEN_KEY, next);
        this.opened = next;
      }
      if (day !== this.shownDay) {
        this.shownDay = day;
        this.broadcast();
      }
    } catch (err) {
      console.error('[town] 의뢰가 열린 날을 읽거나 적지 못함 (다음에 다시)', err);
    } finally {
      this.checking = false;
    }
  }

  /** 주민들이 지금까지 보탠 양 (목표마다). 끝난 의뢰·열린 날을 모르는 의뢰는 0 */
  private helpOf(def: TownProjectDef): number[] {
    const week = weeklyWeek(def.id);
    const from = week !== null ? week * WEEK_DAYS : this.opened?.[def.id];
    if (!this.today || !this.helping || from === undefined || this.completed.has(def.id))
      return def.goals.map(() => 0);
    return residentHelp(def, this.today() - from);
  }

  /** 사람들 기여 + 주민들 몫 */
  private rawOf(def: TownProjectDef): number[] {
    const progress = this.progress.get(def.id);
    return this.helpOf(def).map((h, i) => h + (progress?.[i] ?? 0));
  }

  /** 보이는 진행 (목표까지만). 날이 지나 저절로 다 찼으면 사람이 다 채우지 않은 목표에 하나를 남겨 사람이 마무리하게 */
  private totalOf(def: TownProjectDef): number[] {
    const raw = this.rawOf(def);
    const total = def.goals.map((g, i) => Math.min(g.amount, raw[i]!));
    if (!this.completed.has(def.id) && projectDone(def, raw)) {
      const progress = this.progress.get(def.id);
      const last = def.goals.map((g, i) => (progress?.[i] ?? 0) < g.amount).lastIndexOf(true);
      if (last >= 0) total[last]! -= 1;
    }
    return total;
  }

  private goalsOf(map: Map<string, number[]>, id: string, def: TownProjectDef) {
    let g = map.get(id);
    if (!g) map.set(id, (g = def.goals.map(() => 0)));
    return g;
  }

  private playerOf(projectId: string, characterId: string, name: string, def: TownProjectDef) {
    let byChar = this.players.get(projectId);
    if (!byChar) this.players.set(projectId, (byChar = new Map()));
    let p = byChar.get(characterId);
    if (!p) byChar.set(characterId, (p = { name, goals: def.goals.map(() => 0) }));
    p.name = name;
    return p;
  }

  /** 켜진 해금 이름들 */
  unlocks(): string[] {
    return this.defs.filter((d) => this.completed.has(d.id)).map((d) => d.unlock);
  }

  isUnlocked(unlock: string) {
    return this.unlocks().includes(unlock);
  }

  /** 고정 의뢰 또는 주간 목표 ("week-12") */
  defOf(id: string): TownProjectDef | undefined {
    const fixed = this.defs.find((d) => d.id === id);
    if (fixed) return fixed;
    const week = weeklyWeek(id);
    return week === null ? undefined : weeklyProject(week, this.scale);
  }

  /** 고정 의뢰를 다 끝냈으면 이번 주 목표 (달성 여부와 상관없이) */
  private thisWeek(): TownProjectDef | undefined {
    if (!this.today || activeProject(this.defs, this.completed)) return undefined;
    return weeklyProject(weekOfDay(this.today()), this.scale);
  }

  /** 진행 중인 의뢰: 고정 의뢰를 순서대로, 다 끝나면 이번 주 목표 (이번 주 것을 이뤘으면 없음) */
  active(): TownProjectDef | undefined {
    const fixed = activeProject(this.defs, this.completed);
    if (fixed) return fixed;
    const week = this.thisWeek();
    return week && !this.completed.has(week.id) ? week : undefined;
  }

  /**
   * 기여를 메모리에 반영 (남은 양까지만). 저장은 부른 쪽이 골드·가방과 함께 한 트랜잭션으로.
   * 바로 이어서 broadcast()를 불러 모두에게 알려야 함.
   */
  contribute(
    characterId: string,
    name: string,
    itemId: string,
    quantity: number,
  ): ContributeResult {
    // 운영자 바로 달성을 저장하는 중에는 다음 의뢰를 받지 않음 (저장이 실패해 앞 의뢰로 돌아가면 엉뚱한 의뢰에 기여가 남음)
    // 주민들 몫을 아직 모를 때도 (남은 양보다 많이 받지 않게)
    if (!this.loaded || this.forcing.size || (this.helping && !this.opened))
      return { ok: false, reason: '게시판을 준비하는 중이에요. 잠시 뒤에 다시 해 주세요.' };
    const project = this.active();
    if (!project)
      return {
        ok: false,
        reason: this.today
          ? '이번 주 마을 목표를 이뤘어요! 다음 주에 새 목표가 열려요.'
          : '모든 마을 의뢰를 끝냈어요. 고마워요!',
      };
    const progress = this.goalsOf(this.progress, project.id, project);
    const plan = planContribution(project, this.totalOf(project), itemId, quantity);
    if (!plan) return { ok: false, reason: '지금 의뢰에 필요한 물건이 아니에요.' };
    progress[plan.goalIndex]! += plan.accepted;
    this.playerOf(project.id, characterId, name, project).goals[plan.goalIndex]! += plan.accepted;
    const completed = projectDone(project, this.rawOf(project));
    if (completed) this.completed.add(project.id);
    return { ok: true, project, plan, completed };
  }

  /** 바로 달성 + 기록 + 모두에게 알림 (운영자 /의뢰완료) */
  async forceComplete(id: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (!this.loaded)
      return { ok: false, reason: '게시판을 아직 불러오지 못했어요. 잠시 뒤에 다시 해 주세요.' };
    const def = this.defOf(id);
    if (!def) return { ok: false, reason: '없는 의뢰예요.' };
    if (this.completed.has(id))
      return { ok: false, reason: `"${def.name}"${josa(def.name, '은')} 이미 달성했어요.` };
    // 기다리기 전에 먼저 달성으로 (저장하는 사이 마지막 기여가 들어와 감사 편지가 두 번 가지 않게)
    this.completed.add(id);
    this.forcing.add(id);
    try {
      await this.store.completeTownProject(id, this.thanksMails(def));
    } catch (err) {
      this.completed.delete(id);
      throw err;
    } finally {
      this.forcing.delete(id);
    }
    this.announce(def);
    this.broadcast();
    return { ok: true };
  }

  /** 이 사람에게 보여 줄 게시판 */
  view(characterId: string): ProjectsMessage {
    const active = this.active();
    const week = this.thisWeek();
    const projects = [...this.defs, ...(week ? [week] : [])].map((d) => {
      const completed = this.completed.has(d.id);
      const total = this.totalOf(d);
      return {
        id: d.id,
        name: d.name,
        description:
          this.helping && d.id === active?.id
            ? `${d.description} ${RESIDENT_HELP_TEXT}`
            : d.description,
        unlockText: d.unlockText,
        completed,
        goals: d.goals.map((g, i) => ({
          label: g.label,
          itemId: g.itemId,
          kind: g.kind,
          amount: g.amount,
          current: completed ? g.amount : total[i]!,
          available: goalAvailable(g),
        })),
      };
    });
    const byChar = active ? this.players.get(active.id) : undefined;
    const ranking = [...(byChar?.values() ?? [])]
      .map((p) => ({ name: p.name, amount: p.goals.reduce((a, b) => a + b, 0) }))
      .filter((r) => r.amount > 0)
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
      .slice(0, RANKING_SIZE);
    return {
      projects,
      activeId: active?.id,
      unlocks: this.unlocks(),
      mine: active ? (byChar?.get(characterId)?.goals ?? active.goals.map(() => 0)) : [],
      ranking,
      ...(week && this.today ? { weekDaysLeft: weekDaysLeft(this.today()) } : {}),
    };
  }

  /** 접속한 모두에게 게시판 내용 (진행률·순위가 바뀜) */
  broadcast() {
    this.social.forEach((p) => p.send(MESSAGE.projects, this.view(p.characterId)));
  }

  /** 해금이 켜질 때 (맵 룸이 기력 최대치 등을 바로 바꾸려고). 끄는 함수를 돌려줌 */
  onUnlock(fn: (unlock: string) => void): () => void {
    this.unlockListeners.add(fn);
    return () => this.unlockListeners.delete(fn);
  }

  /** 의뢰 달성: 모두에게 알림 + 해금 알림 (감사 편지는 달성 기록과 같은 트랜잭션으로 이미 저장) */
  announce(project: TownProjectDef) {
    for (const fn of this.unlockListeners) fn(project.unlock);
    const notice: NoticeMessage = {
      text: `마을 의뢰 "${project.name}" 달성! ${project.unlockText}${this.thanksOf(project).length ? ' 기여한 모두에게 편지로 감사 선물을 보냈어요.' : ''}`,
      kind: 'town',
    };
    this.social.broadcast(MESSAGE.notice, notice);
    // 다음 의뢰가 열린 날을 바로 적음
    void this.check();
  }

  private thanksOf(project: TownProjectDef) {
    return projectThanksList(
      [...(this.players.get(project.id)?.entries() ?? [])].map(([characterId, p]) => ({
        characterId,
        name: p.name,
        amount: p.goals.reduce((a, b) => a + b, 0),
      })),
    );
  }

  /** 달성할 때 보낼 감사 선물 편지 (기여 순위대로). 달성 기록과 한 트랜잭션으로 저장할 것 */
  thanksMails(project: TownProjectDef): MailNew[] {
    const thanks = this.thanksOf(project);
    return thanks.map((p, i) => ({
      toCharacterId: p.characterId,
      fromCharacterId: 'system',
      fromName: '마을 게시판',
      text: `마을 의뢰 "${project.name}"${josa(project.name, '을')} 함께 이뤄 줘서 고마워요. ${i < PROJECT_THANKS_GOLD.length ? `기여 ${i + 1}등! ` : ''}감사 선물을 보내요. (기여 ${p.amount}개, ${i + 1}등 / ${thanks.length}명)`,
      quantity: 0,
      gold: projectThanksGold(i),
    }));
  }
}
