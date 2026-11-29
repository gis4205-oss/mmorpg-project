/**
 * 열려 있는 농장 룸에 알리기 (서버 1대 기준).
 * 잡화점(마을)에서 농장을 넓히면, 그 사람의 농장 룸이 열려 있을 때 바로 새 땅을 보여 주려고.
 */
export class FarmEvents {
  private listeners = new Map<string, Set<(level: number) => void>>();

  /** 농장 주인(계정)의 확장 단계가 바뀌면 fn. 끄는 함수를 돌려줌 */
  onLevel(owner: string, fn: (level: number) => void): () => void {
    let set = this.listeners.get(owner);
    if (!set) this.listeners.set(owner, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (set.size === 0) this.listeners.delete(owner);
    };
  }

  setLevel(owner: string, level: number) {
    for (const fn of this.listeners.get(owner) ?? []) fn(level);
  }
}
