// 꽃 교배 (docs/GAME_DATA.md 10장): 섬 꾸미기 꽃 화단(flower_bed)에 색이 있음 (DecorRecord.paint 칸을 같이 씀).
// 놓으면 섞어 심은 화단(0). E로 기본 세 색(빨강·노랑·하양)과 피워 본 새 색을 차례로 고름.
// 물뿌리개로 화단에 물을 주면(화단마다 하루 한 번) 바로 옆(위아래·좌우) 화단과 색이 짝이 맞을 때 가끔 새 색이 핌
// → 그 화단이 새 색으로 바뀌고 도감(Collection.blooms)에 남음. 물건·골드 보상 없음
import type { DecorKind } from './decor.ts';

export const FLOWER_BED = 'flower_bed';

export interface FlowerColor {
  name: string;
  /** 도감 한 줄 */
  note: string;
}

/** 화단 색 (번호 = DecorRecord.paint). 0 섞어 심기, 1~3 기본, 4~ 교배로 피움 */
export const FLOWER_COLORS: readonly FlowerColor[] = [
  { name: '섞어 심은 꽃', note: '여러 색을 섞어 심은 화단' },
  { name: '빨간 꽃', note: '처음부터 고를 수 있어요' },
  { name: '노란 꽃', note: '처음부터 고를 수 있어요' },
  { name: '하얀 꽃', note: '처음부터 고를 수 있어요' },
  { name: '분홍 꽃', note: '빨간 꽃과 하얀 꽃 사이에서 피어요' },
  { name: '주황 꽃', note: '빨간 꽃과 노란 꽃 사이에서 피어요' },
  { name: '보라 꽃', note: '분홍 꽃과 주황 꽃 사이에서 드물게 피어요' },
  { name: '하늘색 꽃', note: '보라 꽃과 하얀 꽃 사이에서 아주 드물게 피어요' },
];

/** 처음부터 고를 수 있는 색 */
export const BASE_FLOWERS = [1, 2, 3] as const;

export interface FlowerCross {
  /** 두 화단 색 (순서 없음) */
  a: number;
  b: number;
  child: number;
  /** 물을 줄 때 피어날 확률 */
  chance: number;
}

export const FLOWER_CROSSES: readonly FlowerCross[] = [
  { a: 1, b: 3, child: 4, chance: 0.35 },
  { a: 1, b: 2, child: 5, chance: 0.35 },
  { a: 4, b: 5, child: 6, chance: 0.2 },
  { a: 6, b: 3, child: 7, chance: 0.15 },
];

/** 하루에 물을 주어 교배를 볼 수 있는 화단 수 (밀어 옮겨 같은 날 또 주는 것을 막음) */
export const FLOWER_WATER_MAX = 8;

export const isFlowerBed = (kind: DecorKind | string) => kind === FLOWER_BED;

/** 이 두 색 사이에서 필 수 있는 색 (없으면 null) */
export function crossOf(a: number, b: number): FlowerCross | null {
  return FLOWER_CROSSES.find((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)) ?? null;
}

/** 고를 수 있는 색: 섞어 심기·기본 세 색 + 피워 본 색 (번호 차례) */
export function flowerChoices(blooms: Readonly<Record<string, number>> | undefined): number[] {
  const out: number[] = [0, ...BASE_FLOWERS];
  for (let i = BASE_FLOWERS.length + 1; i < FLOWER_COLORS.length; i++)
    if (blooms?.[String(i)] !== undefined) out.push(i);
  return out;
}

/** E로 다음 색 (고를 수 없는 색에 있으면 처음부터) */
export function nextFlower(cur: number, blooms: Readonly<Record<string, number>> | undefined) {
  const list = flowerChoices(blooms);
  const i = list.indexOf(cur);
  return list[(i + 1) % list.length]!;
}

/** DB·메시지 값 → 화단 색 (모르는 값은 0) */
export const cleanFlower = (raw: unknown): number =>
  Number.isInteger(raw) && (raw as number) > 0 && (raw as number) < FLOWER_COLORS.length
    ? (raw as number)
    : 0;

/**
 * 물을 준 화단 둘레(위아래·좌우)의 화단 색으로 필 수 있는 색들 (같은 색은 한 번만, 이 화단 색이 이미 그것이면 뺌).
 * neighbors = 바로 옆 화단들의 색
 */
export function crossesAround(color: number, neighbors: readonly number[]): FlowerCross[] {
  const out: FlowerCross[] = [];
  for (const n of neighbors) {
    const c = crossOf(color, n);
    if (c && c.child !== color && !out.some((o) => o.child === c.child)) out.push(c);
  }
  return out;
}

/** 굴린 수(0~1)로 피어날 색 하나 (어려운 것부터 — 하나만). 안 피면 null */
export function rollBloom(crosses: readonly FlowerCross[], roll: () => number): number | null {
  for (const c of [...crosses].sort((x, y) => x.chance - y.chance))
    if (roll() < c.chance) return c.child;
  return null;
}
