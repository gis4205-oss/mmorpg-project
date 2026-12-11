// 광장 첫 등불 나무 (shared lanternTree.ts): 마을 이야기 끝 편지 기록(ServerState town-story:<캐릭터>) 수를 세어 마을 룸에 알림
import type { Store } from './store.ts';

/** 마을 이야기 끝 편지 기록 키 (rooms/features/stories.ts sendTownLetter) */
export const TOWN_LETTER_KEY = (characterId: string) => `${TOWN_LETTER_PREFIX}${characterId}`;
export const TOWN_LETTER_PREFIX = 'town-story:';

export class LanternTree {
  /** 마친 사람 수 (읽기 전엔 0) */
  count = 0;
  private listeners = new Set<(n: number) => void>();

  constructor(private readonly store: Store) {}

  /** 서버가 켜질 때 한 번 (실패하면 0 그대로 — 그림만이라 게임은 계속) */
  async load() {
    const n = await this.store.countServerState(TOWN_LETTER_PREFIX);
    // 읽는 사이에 마친 사람(add)이 있으면 더 큰 쪽
    this.count = Math.max(this.count, n);
    this.emit();
  }

  /** 누군가 마을 이야기를 마쳤음 (끝 편지 기록을 처음 넣었을 때) */
  add() {
    this.count++;
    this.emit();
  }

  onChange(fn: (n: number) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn(this.count);
  }
}
