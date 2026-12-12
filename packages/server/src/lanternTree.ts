// 광장 첫 등불 나무 (shared lanternTree.ts): 마을 이야기 끝 편지 기록(ServerState town-story:<캐릭터>) 수를 세어 마을 룸에 알림
import type { Store } from './store.ts';

/** 마을 이야기 끝 편지 기록 키 (rooms/features/stories.ts sendTownLetter) */
export const TOWN_LETTER_KEY = (characterId: string) => `${TOWN_LETTER_PREFIX}${characterId}`;
export const TOWN_LETTER_PREFIX = 'town-story:';
/** 마을 이야기 3부를 마친 기록 키 (rooms/features/stories.ts sendTown3Mark) — 광장 나무 계절 등불 수 */
export const TOWN3_MARK_PREFIX = 'town3-story:';
export const TOWN3_MARK_KEY = (characterId: string) => `${TOWN3_MARK_PREFIX}${characterId}`;

export class LanternTree {
  /** 마친 사람 수 (읽기 전엔 0) */
  count = 0;
  private listeners = new Set<(n: number) => void>();

  constructor(
    private readonly store: Store,
    /** 셀 기록 키 앞머리 (1부 끝 편지 = 등불, 3부 끝 = 계절 등불) */
    private readonly prefix: string = TOWN_LETTER_PREFIX,
  ) {}

  private chain: Promise<void> = Promise.resolve();
  private retry: ReturnType<typeof setTimeout> | undefined;

  /** 서버가 켜질 때 한 번 */
  load() {
    return this.refresh();
  }

  /** 누군가 마을 이야기를 마쳤음 (끝 편지 기록을 처음 넣은 트랜잭션이 끝난 뒤) — DB에서 다시 셈 */
  add() {
    void this.refresh();
  }

  /**
   * 기록 키 수를 다시 셈. 차례대로 하나씩 (먼저 읽기 시작한 셈이 늦게 끝나 새 수를 덮지 않게),
   * 실패하면 30초 뒤 다시 (그림·대사만이라 게임은 계속)
   */
  refresh(): Promise<void> {
    this.chain = this.chain.then(async () => {
      try {
        const n = await this.store.countServerState(this.prefix);
        if (n !== this.count) {
          this.count = n;
          this.emit();
        }
      } catch (err) {
        console.error('[lanternTree] 등불 수 읽기 실패', err);
        this.retry ??= setTimeout(() => {
          this.retry = undefined;
          void this.refresh();
        }, 30_000);
        this.retry.unref?.();
      }
    });
    return this.chain;
  }

  onChange(fn: (n: number) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn(this.count);
  }
}
