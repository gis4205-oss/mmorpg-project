// 마을 전시 보관 (shared museum.ts): 서버가 켜질 때 모두의 도감 기록에서 "처음 맡긴 사람"을 모으고,
// 그 뒤로는 맡길 때마다 메모리에 더함. 따로 저장하지 않음 (원본은 저마다의 도감 기록)
import { museumShown, type MuseumShown } from '@mmo/shared';
import type { Store } from './store.ts';

export const MUSEUM_RELOAD_MS = 5000;

export class MuseumBoard {
  readonly ready: Promise<void>;
  /** 다 읽었는지 (그 전에는 맡기기를 받지 않음 — 처음 맡긴 사람을 잘못 알리지 않게) */
  loaded = false;
  private shown: Record<string, MuseumShown> = {};
  private listeners = new Set<() => void>();
  private readonly store: Store;

  constructor(store: Store) {
    this.store = store;
    this.ready = this.load(1);
  }

  /** 읽지 못하면 DB가 돌아올 때까지 조금씩 다시 */
  private async load(attempt: number): Promise<void> {
    try {
      this.shown = museumShown(await this.store.museumRows());
      this.loaded = true;
    } catch (err) {
      console.error(`[museum] 전시 기록을 읽지 못함 (${attempt}) — 조금 뒤 다시`, err);
      const timer = setTimeout(
        () => void this.load(attempt + 1),
        Math.min(60_000, MUSEUM_RELOAD_MS * attempt),
      );
      timer.unref?.();
      return;
    }
    this.emit();
  }

  view(): Record<string, MuseumShown> {
    return { ...this.shown };
  }

  /** 맡긴 때로 적을 시각: 이미 맡긴 사람이 있으면 그보다 늘 뒤 (같은 밀리초여도 다시 켰을 때 처음 사람이 바뀌지 않게) */
  timeFor(itemId: string, now: number): number {
    const first = this.shown[itemId];
    return first ? Math.max(now, first.at + 1) : now;
  }

  /** 맡긴 것을 더함. 마을에서 처음이면 true */
  add(itemId: string, name: string, at: number): boolean {
    if (this.shown[itemId]) return false;
    this.shown[itemId] = { name, at };
    this.emit();
    return true;
  }

  /** 전시가 바뀔 때 (마을 룸이 모두에게 보내려고). 끄는 함수를 돌려줌 */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }
}
