// 분류 탭 (상점·가방): 고른 분류의 물건만 보여 줌. "전체"는 지금처럼 모두
import type { ItemKind } from '@mmo/shared';

export interface Tab<T extends string> {
  id: T;
  label: string;
}

/** 탭 줄. 누르면 onPick(id) */
export function tabBar<T extends string>(
  tabs: readonly Tab<T>[],
  current: T,
  onPick: (id: T) => void,
): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'tab-bar';
  bar.setAttribute('role', 'tablist');
  for (const t of tabs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = t.id === current ? 'tab on' : 'tab';
    b.textContent = t.label;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(t.id === current));
    b.addEventListener('click', () => onPick(t.id));
    bar.append(b);
  }
  return bar;
}

/** 가방 분류 (아이템 종류로) */
export type ItemTab = 'all' | 'tool' | 'seed' | 'crop' | 'gather' | 'fish' | 'food' | 'make';

export const ITEM_TABS: readonly Tab<ItemTab>[] = [
  { id: 'all', label: '전체' },
  { id: 'tool', label: '도구' },
  { id: 'seed', label: '씨앗' },
  { id: 'crop', label: '작물' },
  { id: 'gather', label: '채집물' },
  { id: 'fish', label: '물고기' },
  { id: 'food', label: '요리' },
  { id: 'make', label: '제작·꾸미기' },
];

const KIND_TAB: Record<ItemKind, Exclude<ItemTab, 'all'>> = {
  tool: 'tool',
  ticket: 'tool',
  seed: 'seed',
  crop: 'crop',
  forage: 'gather',
  fish: 'fish',
  bug: 'gather',
  food: 'food',
  craft: 'make',
  decor: 'make',
};

/** 이 종류의 아이템이 이 탭에 들어가는지 */
export const inItemTab = (kind: ItemKind | undefined, tab: ItemTab) =>
  tab === 'all' || (!!kind && KIND_TAB[kind] === tab);
