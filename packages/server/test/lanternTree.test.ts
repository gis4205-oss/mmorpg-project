// 광장 첫 등불 나무 수: 새로 마치면 DB에서 다시 셈 (읽는 중에 마쳐도 한 번만), 읽기 실패는 다시
import { describe, expect, it, vi } from 'vitest';
import { LanternTree } from '../src/lanternTree.ts';
import type { Store } from '../src/store.ts';

describe('등불 나무 수', () => {
  it('켤 때 읽는 중에 새로 마쳐도 기록 수 그대로 (+1 두 번 세지 않음)', async () => {
    let keys = 8;
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    let started!: () => void;
    const reading = new Promise<void>((r) => (started = r));
    let first = true;
    const store = {
      countServerState: async () => {
        if (first) {
          first = false;
          const n = keys;
          started();
          await slow;
          return n;
        }
        return keys;
      },
    } as unknown as Store;
    const tree = new LanternTree(store);
    const seen: number[] = [];
    tree.onChange((n) => seen.push(n));
    const loading = tree.load();
    // 첫 셈이 8을 읽은 뒤에 한 사람이 마침 (기록이 들어간 뒤 add)
    await reading;
    keys = 9;
    tree.add();
    release();
    await loading;
    await vi.waitFor(() => expect(tree.count).toBe(9));
    expect(seen.at(-1)).toBe(9);
  });

  it('읽기가 실패하면 뒤에 다시 읽음', async () => {
    vi.useFakeTimers();
    try {
      let fail = true;
      const store = {
        countServerState: async () => {
          if (fail) throw new Error('db down');
          return 3;
        },
      } as unknown as Store;
      const tree = new LanternTree(store);
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      await tree.load();
      expect(tree.count).toBe(0);
      fail = false;
      await vi.advanceTimersByTimeAsync(31_000);
      expect(tree.count).toBe(3);
      err.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });
});
