// 섬 상태 보관: 황금섬·출입증·내보낸 손님·섬 구경 공개가 서버를 다시 켜도 이어짐 (ServerState 'islands')
import { describe, expect, it } from 'vitest';
import { GOLDEN_STAY_MS, kstDayEnd } from '@mmo/shared';
import { GoldenBoard } from '../src/golden.ts';
import { IslandState } from '../src/islandState.ts';
import { MemoryStore } from '../src/store.ts';
import { IslandVisits, OpenIslands } from '../src/visits.ts';

function boards(store: MemoryStore) {
  const golden = new GoldenBoard();
  const visits = new IslandVisits();
  const open = new OpenIslands();
  return { golden, visits, open, state: new IslandState(store, golden, visits, open) };
}

describe('섬 상태 보관', () => {
  it('바뀌면 저장되고, 새 서버가 불러옴 (지난 것은 버림)', async () => {
    const store = new MemoryStore();
    const a = boards(store);
    const now = Date.now();
    a.golden.force('acc1', now);
    a.golden.placeWarp('acc1', 12, 20);
    a.golden.force('acc2', now);
    a.golden.enter('acc2', now);
    a.visits.grant('guest', 'owner', now);
    a.visits.kick('bad', 'owner', now);
    a.open.set({
      accountId: 'owner',
      characterId: 'c1',
      name: '주인',
      island: 'abc12345',
      openedAt: now,
      until: kstDayEnd(now),
      stars: 3,
    });
    // 이미 끝난 공개는 저장하지 않음
    a.open.set({
      accountId: 'old',
      characterId: 'c2',
      name: '옛날',
      island: 'classic',
      openedAt: now - 10,
      until: now - 1,
      stars: 1,
    });
    await a.state.flush();

    const b = boards(store);
    await b.state.restore();
    expect(b.golden.warp('acc1', now)).toMatchObject({ x: 12, y: 20 });
    expect(b.golden.visitUntil('acc2', now)).toBe(now + GOLDEN_STAY_MS);
    // 오늘 이미 굴렸음 → 다시 안 굴림
    expect(b.golden.roll('acc1', now, () => 0)).toBe(false);
    expect(b.visits.has('guest', 'owner', now)).toBe(true);
    expect(b.visits.kicked('bad', 'owner', now)).toBe(true);
    expect(b.open.list(now).map((o) => o.name)).toEqual(['주인']);
    expect(b.open.get('owner', now)?.stars).toBe(3);
  });

  it('저장된 것이 없거나 깨져 있어도 그냥 빈 상태', async () => {
    const store = new MemoryStore();
    await store.setServerState('islands', { golden: 'x', visits: [1], open: { a: 1 } });
    const b = boards(store);
    await b.state.restore();
    expect(b.open.list()).toEqual([]);
    expect(b.golden.warp('acc', Date.now())).toBeNull();
  });
});
