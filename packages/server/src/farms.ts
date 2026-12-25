import type { Barn, Coop, FarmTileRecord, Greenhouse, HouseStyle } from '@mmo/shared';
import type { Economy } from './store.ts';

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

  private styleListeners = new Map<string, Set<(style: HouseStyle) => void>>();

  /** 집 주인(계정)이 잡화점에서 벽지·바닥을 바꾸면 fn (열려 있는 집 룸이 바로 다시 그리게) */
  onStyle(owner: string, fn: (style: HouseStyle) => void): () => void {
    let set = this.styleListeners.get(owner);
    if (!set) this.styleListeners.set(owner, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (set.size === 0) this.styleListeners.delete(owner);
    };
  }

  setStyle(owner: string, style: HouseStyle) {
    for (const fn of this.styleListeners.get(owner) ?? []) fn(style);
  }

  private restoreListeners = new Map<
    string,
    Set<(eco: Economy, tiles?: FarmTileRecord[]) => void>
  >();

  /** 운영자가 주인을 스냅샷으로 되돌리면 fn (손님만 남은 섬·집 룸이 옛 꾸미기를 들고 있다가 돌아온 주인에게 다시 싣지 않게) */
  onRestore(owner: string, fn: (eco: Economy, tiles?: FarmTileRecord[]) => void): () => void {
    let set = this.restoreListeners.get(owner);
    if (!set) this.restoreListeners.set(owner, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (set.size === 0) this.restoreListeners.delete(owner);
    };
  }

  /** tiles: 밭도 DB대로 (맡아 둔 저장을 포기할 때 — 스냅샷에는 밭이 없음) */
  setRestored(owner: string, eco: Economy, tiles?: FarmTileRecord[]) {
    for (const fn of this.restoreListeners.get(owner) ?? []) fn(eco, tiles);
  }

  private coopListeners = new Map<string, Set<(coop: Coop) => void>>();

  /** 주인(계정)이 목공방에서 닭장을 넓히면 fn (손님이 남아 있는 섬의 닭장도 바로 넓은 모습으로) */
  onCoop(owner: string, fn: (coop: Coop) => void): () => void {
    let set = this.coopListeners.get(owner);
    if (!set) this.coopListeners.set(owner, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (set.size === 0) this.coopListeners.delete(owner);
    };
  }

  setCoop(owner: string, coop: Coop) {
    for (const fn of this.coopListeners.get(owner) ?? []) fn(coop);
  }

  private greenhouseListeners = new Map<string, Set<(g: Greenhouse) => void>>();

  /** 주인(계정)이 목공방에서 온실을 넓히면 fn (onCoop과 같음) */
  onGreenhouse(owner: string, fn: (g: Greenhouse) => void): () => void {
    let set = this.greenhouseListeners.get(owner);
    if (!set) this.greenhouseListeners.set(owner, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (set.size === 0) this.greenhouseListeners.delete(owner);
    };
  }

  setGreenhouse(owner: string, g: Greenhouse) {
    for (const fn of this.greenhouseListeners.get(owner) ?? []) fn(g);
  }

  private barnListeners = new Map<string, Set<(b: Barn) => void>>();

  /** 주인(계정)이 목공방에서 외양간을 넓히면 fn (onCoop과 같음) */
  onBarn(owner: string, fn: (b: Barn) => void): () => void {
    let set = this.barnListeners.get(owner);
    if (!set) this.barnListeners.set(owner, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (set.size === 0) this.barnListeners.delete(owner);
    };
  }

  setBarn(owner: string, b: Barn) {
    for (const fn of this.barnListeners.get(owner) ?? []) fn(b);
  }

  private islandListeners = new Map<string, Set<(island: string) => void>>();

  /** 농장 주인(계정)이 섬 이사를 하면 fn (열려 있는 농장 룸이 손님을 내보내고 닫히게) */
  onIsland(owner: string, fn: (island: string) => void): () => void {
    let set = this.islandListeners.get(owner);
    if (!set) this.islandListeners.set(owner, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (set.size === 0) this.islandListeners.delete(owner);
    };
  }

  setIsland(owner: string, island: string) {
    for (const fn of this.islandListeners.get(owner) ?? []) fn(island);
  }
}
