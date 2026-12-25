// 곤충 채집 (shared bugs.ts): 이 시간대에 누가 어느 자리의 곤충을 잡았거나 놓쳤는지.
// 맵을 옮기거나 나갔다 들어와도 이어지게 룸 밖(서버 하나)에 둠. 시간대(실제 10분)가 바뀌면 다 비움 — 저장하지 않음
import { BUG_TRIES } from '@mmo/shared';

export class BugBoard {
  private slot = -1;
  /** 캐릭터|곳 → 곤충 번호 → 놓친 수 (잡았으면 BUG_TRIES) */
  private readonly seen = new Map<string, Map<number, number>>();

  private of(slot: number, characterId: string, place: string): Map<number, number> {
    if (slot !== this.slot) {
      this.slot = slot;
      this.seen.clear();
    }
    const key = `${characterId}|${place}`;
    let m = this.seen.get(key);
    if (!m) this.seen.set(key, (m = new Map()));
    return m;
  }

  /** 이미 잡았거나 날아가 버렸는지 */
  gone(slot: number, characterId: string, place: string, i: number): boolean {
    return (this.of(slot, characterId, place).get(i) ?? 0) >= BUG_TRIES;
  }

  caught(slot: number, characterId: string, place: string, i: number) {
    this.of(slot, characterId, place).set(i, BUG_TRIES);
  }

  /** 놓침 → 날아가 버렸으면 true */
  missed(slot: number, characterId: string, place: string, i: number): boolean {
    const m = this.of(slot, characterId, place);
    const n = (m.get(i) ?? 0) + 1;
    m.set(i, n);
    return n >= BUG_TRIES;
  }
}
