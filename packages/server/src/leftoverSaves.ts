// 떠날 때 끝내 저장하지 못한 것 (DB가 오래 안 될 때): 버리지 않고 맡아 두었다가 될 때까지 다시 저장.
// 버리면 가방은 옛 상태로 남는데 밭·꾸미기는 룸이 나중에 따로 저장해서, 거둔 작물이 사라지거나 심은 씨앗이 둘이 됨.
// 맡아 둔 것이 있는 동안은 그 계정의 접속과 그 사람 섬 읽기·밭 저장을 먼저 이것을 저장한 뒤로 미룸.
// 서버가 꺼지면 사라짐 (끌 때 마지막으로 한 번 더 저장)
import { forgetShipReport } from './shipReports.ts';
import type { EconomySave, Store } from './store.ts';

/** 다시 해 보는 간격 */
export const LEFTOVER_RETRY_MS = 5_000;
/** 접속·정산이 저장을 기다려 주는 시간 (DB가 대답하지 않아도 접속이 매달려 있지 않게) */
export const LEFTOVER_WAIT = { ms: 8_000 };
/** DB는 되는데 이 저장만 계속 안 되면(지워진 캐릭터 등) 이만큼 뒤에 포기 — 영영 접속하지 못하는 일이 없게 */
export const LEFTOVER_GIVE_UP = { tries: 5, ms: 10 * 60_000 };

export const LEFTOVER_WAIT_TEXT =
  '아까 하던 일을 아직 저장하는 중이에요. 잠시 뒤에 다시 접속해 주세요.';

interface Entry {
  save: EconomySave;
  running: Promise<boolean> | null;
  /** DB는 되는데 이 저장만 실패한 횟수와 처음 그런 때 */
  refused: number;
  refusedAt: number;
}

export class LeftoverSaves {
  private readonly byAccount = new Map<string, Entry>();
  private readonly store: Store;
  private readonly now: () => number;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** 포기할 때: 열려 있는 그 사람 섬·집 룸을 DB에 있는 대로 되돌림 (룸의 새 상자와 DB의 옛 가방이 만나 물건이 둘이 되지 않게) */
  onGiveUp: ((accountId: string, characterId: string) => Promise<void>) | null = null;

  constructor(store: Store, now: () => number = Date.now) {
    this.store = store;
    this.now = now;
  }

  has(accountId: string) {
    return this.byAccount.has(accountId);
  }

  /** 맡김. 이미 맡은 것이 있으면 새 상태로 바꾸되, 앞의 골드 기록·기여·밭은 이어서 */
  park(accountId: string, save: EconomySave) {
    const old = this.byAccount.get(accountId);
    if (old) {
      const farm = save.farm ?? old.save.farm;
      old.save = {
        ...save,
        logs: [...old.save.logs, ...save.logs],
        contributions: [...(old.save.contributions ?? []), ...(save.contributions ?? [])],
        withDecor: !!(old.save.withDecor || save.withDecor),
        ...(farm ? { farm } : {}),
      };
    } else this.byAccount.set(accountId, { save, running: null, refused: 0, refusedAt: 0 });
    console.warn(`[save] ${save.characterId} 떠날 때 저장하지 못해 맡아 둠`);
    if (!this.timer) {
      this.timer = setInterval(() => void this.flushAll(), LEFTOVER_RETRY_MS);
      this.timer.unref?.();
    }
  }

  /** 맡은 것을 지금 저장해 봄. 남은 것이 없으면 true */
  flush(accountId: string): Promise<boolean> {
    const e = this.byAccount.get(accountId);
    if (!e) return Promise.resolve(true);
    e.running ??= this.write(accountId, e).finally(() => (e.running = null));
    let timer: ReturnType<typeof setTimeout>;
    const late = new Promise<boolean>((r) => {
      timer = setTimeout(() => r(false), LEFTOVER_WAIT.ms);
    });
    return Promise.race([e.running, late]).finally(() => clearTimeout(timer));
  }

  /** 이 의뢰·축제에 낸 것 중 아직 저장하지 못하고 맡아 둔 것이 있는지 (먼저 저장해 봄) — 있으면 정산을 미룸 */
  async owes(projectId: string): Promise<boolean> {
    const mine = () =>
      [...this.byAccount].filter(([, e]) =>
        e.save.contributions?.some((c) => c.projectId === projectId),
      );
    await Promise.all(mine().map(([id]) => this.flush(id)));
    return mine().length > 0;
  }

  async flushAll() {
    await Promise.all([...this.byAccount.keys()].map((id) => this.flush(id)));
  }

  private async write(accountId: string, e: Entry): Promise<boolean> {
    const save = e.save;
    try {
      await this.store.saveEconomies([save]);
      console.log(`[save] ${save.characterId} 맡아 둔 것을 저장함`);
    } catch (err) {
      if (!(await this.refused(e))) return false;
      console.error(
        `[save] ${save.characterId} 맡아 둔 것을 저장할 수 없어 포기 (골드 ${save.economy.gold}G, 기록 ${save.logs.length}줄)`,
        err,
      );
      try {
        await this.onGiveUp?.(accountId, save.characterId);
      } catch (e2) {
        console.error(`[save] ${save.characterId} 룸을 DB대로 되돌리지 못해 더 맡아 둠`, e2);
        return false;
      }
      forgetShipReport(save.characterId);
    }
    // 저장하는 사이 새로 맡긴 것이 있으면 남겨 둠 (방금 저장한 기록·기여는 빼고 — 두 번 남지 않게)
    if (e.save !== save) {
      e.save = {
        ...e.save,
        logs: e.save.logs.slice(save.logs.length),
        contributions: e.save.contributions?.slice(save.contributions?.length ?? 0),
      };
      return false;
    }
    this.byAccount.delete(accountId);
    if (this.byAccount.size === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    return true;
  }

  /** DB에 쓸 수 있는데도 이 저장만 오래 거절되면 true */
  private async refused(e: Entry): Promise<boolean> {
    try {
      // 읽기만 되고 쓰기는 안 되는 때도 있으니 써 봄
      await this.store.setServerState('leftover-probe', { at: this.now() });
    } catch {
      return false;
    }
    if (e.refused++ === 0) e.refusedAt = this.now();
    return e.refused >= LEFTOVER_GIVE_UP.tries && this.now() - e.refusedAt >= LEFTOVER_GIVE_UP.ms;
  }
}
