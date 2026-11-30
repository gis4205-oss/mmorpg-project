// 도감 창 (B): 처음 얻은 물고기·채집물·작물·요리를 기록. 못 얻은 것은 그림자 + 얻는 곳 힌트
// 기록·보상은 서버가 정함 (shared/src/collection.ts). 여기서는 받은 내용을 보여 주기만
import {
  COLLECTIBLES,
  COLLECTION_MILESTONES,
  COLLECTION_TABS,
  GRADE_LABEL,
  collectionTab,
  gradeOf,
  itemSources,
  type CollectionMessage,
  type CollectionTab,
} from '@mmo/shared';
import { itemIcon } from './inventory.ts';
import { tabBar } from './tabs.ts';
import './collection.css';

type Tab = 'all' | CollectionTab;

export class CollectionPanel {
  private root: HTMLElement;
  private state: CollectionMessage | null = null;
  private tab: Tab = 'all';
  private picked: string | null = null;
  /** 이번 접속에서 새로 기록된 것 (NEW 표시) */
  private fresh = new Set<string>();

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel collection-panel';
    this.root.hidden = true;
    document.body.append(this.root);
  }

  get open() {
    return !this.root.hidden;
  }

  set(state: CollectionMessage) {
    this.state = state;
    for (const id of state.added ?? []) this.fresh.add(id);
    if (this.open) this.render();
  }

  toggle(open = this.root.hidden) {
    this.root.hidden = !open;
    if (open) this.render();
  }

  close() {
    this.toggle(false);
  }

  destroy() {
    this.root.remove();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const s = this.state;
    const found = s?.found ?? {};
    const count = Object.keys(found).length;
    const total = COLLECTIBLES.length;

    const head = el('div', 'trade-head');
    head.append(el('strong', '', '도감'), el('span', '', `${count} / ${total}`));
    head.append(btn('닫기 (B)', () => this.close()));
    r.append(head);
    if (!s) {
      r.append(el('div', 'trade-empty', '도감을 불러오는 중이에요…'));
      return;
    }

    // 진행 막대 + 다음 보상
    const bar = el('div', 'collection-bar');
    const fill = el('div', 'collection-bar-fill');
    fill.style.width = `${Math.round((count / total) * 100)}%`;
    bar.append(fill);
    r.append(bar);
    const next = COLLECTION_MILESTONES[s.rewarded];
    r.append(
      el(
        'div',
        'collection-next',
        next
          ? `다음 보상: ${next.count}종을 모으면 ${next.gold.toLocaleString('ko-KR')}G (${Math.max(0, next.count - count)}종 남음)`
          : '도감 보상을 모두 받았어요!',
      ),
    );

    r.append(
      tabBar([{ id: 'all' as Tab, label: '전체' }, ...COLLECTION_TABS], this.tab, (id) => {
        this.tab = id;
        this.render();
      }),
    );

    const list = COLLECTIBLES.filter((i) => this.tab === 'all' || collectionTab(i) === this.tab);
    const inTab = list.filter((i) => i.id in found).length;
    if (this.tab !== 'all')
      r.append(el('div', 'collection-next', `이 분류 ${inTab} / ${list.length}`));

    const grid = el('div', 'collection-grid');
    for (const item of list) {
      const has = item.id in found;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'inv-slot collection-cell';
      if (!has) cell.classList.add('unfound');
      if (this.picked === item.id) cell.classList.add('selected');
      const grade = gradeOf(item.id);
      if (has && grade !== 'common') cell.dataset.grade = grade;
      cell.title = has ? item.name : '???';
      cell.setAttribute('aria-label', has ? item.name : '아직 못 얻은 것');
      cell.append(itemIcon(item.id));
      if (this.fresh.has(item.id)) cell.append(el('span', 'collection-new', 'NEW'));
      cell.addEventListener('click', () => {
        this.picked = this.picked === item.id ? null : item.id;
        this.fresh.delete(item.id);
        this.render();
      });
      grid.append(cell);
    }
    r.append(grid);

    // 고른 칸의 설명
    const item = this.picked ? COLLECTIBLES.find((i) => i.id === this.picked) : undefined;
    if (!item) {
      r.append(el('div', 'trade-empty', '칸을 누르면 자세히 볼 수 있어요.'));
      return;
    }
    const has = item.id in found;
    const info = el('div', 'collection-info');
    const name = el('div', 'trade-name collection-name', has ? item.name : '???');
    const grade = gradeOf(item.id);
    if (has) {
      if (grade !== 'common') name.dataset.grade = grade;
      name.append(el('small', '', ` ${GRADE_LABEL[grade]}`));
    }
    info.append(name);
    if (has) {
      const at = new Date(found[item.id]!);
      info.append(
        el(
          'div',
          'collection-meta',
          `처음 얻은 날 ${at.toLocaleDateString('ko-KR')}${item.sellPrice ? ` · 판매가 ${item.sellPrice.toLocaleString('ko-KR')}G` : ''}`,
        ),
      );
    }
    const sources = itemSources(item.id);
    info.append(el('div', 'trade-section', has ? '얻는 곳' : '힌트: 얻는 곳'));
    if (sources.length) {
      const ul = el('ul', 'collection-sources');
      for (const line of sources) ul.append(el('li', '', line));
      info.append(ul);
    } else info.append(el('div', 'trade-empty', '알려진 곳이 없어요.'));
    r.append(info);
  }
}

function el(tag: string, className: string, text?: string) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function btn(text: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
