// 마을 의뢰 게시판 창 (HTML). 게시판지기 앞에서 E.
// 진행률·내 기여량·기여 순위를 보여 주고, 가방에서 맞는 물건을 골라 기여. 판정은 서버
import {
  CONTRIBUTE_REWARD_RATE,
  goalAccepts,
  itemById,
  type ProjectsMessage,
  type ProjectView,
} from '@mmo/shared';
import { itemIcon, type InventoryUI } from './inventory.ts';
import './board.css';

export class BoardPanel {
  private root: HTMLElement;
  private data: ProjectsMessage | null = null;
  open = false;

  constructor(
    private inv: InventoryUI,
    private contribute: (slot: number, quantity: number) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel board-panel';
    this.root.hidden = true;
    document.body.append(this.root);
  }

  show() {
    this.open = true;
    this.root.hidden = false;
    this.render();
  }

  close() {
    this.open = false;
    this.root.hidden = true;
  }

  destroy() {
    this.root.remove();
  }

  set(data: ProjectsMessage) {
    this.data = data;
    if (this.open) this.render();
  }

  /** 가방이 바뀌면 낼 수 있는 목록을 다시 그림 */
  refresh() {
    if (this.open) this.render();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent = '마을 의뢰 게시판';
    const gold = document.createElement('span');
    gold.textContent = `${this.inv.gold.toLocaleString()}G`;
    head.append(
      title,
      gold,
      button('닫기 (E)', () => this.close()),
    );
    r.append(head);

    const d = this.data;
    if (!d) {
      r.append(note('게시판을 불러오는 중…'));
      return;
    }
    const active = d.projects.find((p) => p.id === d.activeId);
    if (active) r.append(this.activeSection(active, d));
    else r.append(note('모든 마을 의뢰를 끝냈어요. 모두 고마워요!'));

    const done = d.projects.filter((p) => p.completed);
    if (done.length > 0) {
      r.append(section('달성한 의뢰'));
      for (const p of done) {
        const el = document.createElement('div');
        el.className = 'board-done';
        el.textContent = `✔ ${p.name} — ${p.unlockText}`;
        r.append(el);
      }
    }
    const later = d.projects.filter((p) => !p.completed && p.id !== d.activeId);
    if (later.length > 0) {
      r.append(section('다음 의뢰'));
      for (const p of later) {
        const el = document.createElement('div');
        el.className = 'board-later';
        el.textContent = `${p.name}: ${p.goals.map((g) => `${g.label} ${g.amount}`).join(', ')}`;
        r.append(el);
      }
    }
  }

  private activeSection(p: ProjectView, d: ProjectsMessage) {
    const box = document.createElement('div');
    box.className = 'board-active';
    const name = document.createElement('div');
    name.className = 'board-name';
    name.textContent = p.name;
    const desc = document.createElement('div');
    desc.className = 'board-desc';
    desc.textContent = `${p.description} 달성하면: ${p.unlockText}`;
    box.append(name, desc);

    p.goals.forEach((g, i) => {
      const row = document.createElement('div');
      row.className = 'board-goal';
      const label = document.createElement('div');
      label.className = 'board-goal-label';
      label.textContent = `${g.label}  ${g.current.toLocaleString()} / ${g.amount.toLocaleString()}`;
      const bar = document.createElement('div');
      bar.className = 'board-bar';
      const fill = document.createElement('i');
      fill.style.width = `${Math.min(100, (g.current / g.amount) * 100)}%`;
      bar.append(fill);
      const mine = document.createElement('div');
      mine.className = 'board-mine';
      mine.textContent = g.available
        ? `내 기여 ${d.mine[i] ?? 0}`
        : '이 재료는 채집이 생기면(다음 업데이트) 모을 수 있어요.';
      row.append(label, bar, mine);
      box.append(row);
    });

    if (d.ranking.length > 0) {
      box.append(section('기여 순위'));
      const ol = document.createElement('ol');
      ol.className = 'board-ranking';
      for (const r of d.ranking) {
        const li = document.createElement('li');
        li.textContent = `${r.name} — ${r.amount}`;
        ol.append(li);
      }
      box.append(ol);
    }

    // 가방에서 이 의뢰에 맞는 물건
    box.append(section(`내기 (판매가의 ${Math.round(CONTRIBUTE_REWARD_RATE * 100)}%를 골드로)`));
    const open = p.goals.filter((g) => g.current < g.amount);
    const choices = this.inv.slots
      .map((s, i) => ({ s, i, def: itemById(s?.itemId) }))
      .filter((x) => x.s && open.some((g) => goalAccepts(g, x.def)));
    if (choices.length === 0) box.append(note('지금 낼 수 있는 물건이 가방에 없어요.'));
    for (const { s, i, def } of choices) {
      const unit = Math.floor((def!.sellPrice ?? 0) * CONTRIBUTE_REWARD_RATE);
      const row = document.createElement('div');
      row.className = 'trade-row';
      const label = document.createElement('span');
      label.className = 'trade-name';
      label.textContent = `${def!.name} ×${s!.quantity}`;
      const price = document.createElement('span');
      price.className = 'trade-price';
      price.textContent = `개당 약 ${unit}G`;
      const acts = document.createElement('span');
      acts.className = 'trade-actions';
      acts.append(
        button('1개', () => this.contribute(i, 1)),
        button('전부', () => this.contribute(i, s!.quantity)),
      );
      row.append(itemIcon(s!.itemId), label, price, acts);
      box.append(row);
    }
    return box;
  }
}

function button(text: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

function section(text: string) {
  const h = document.createElement('div');
  h.className = 'trade-section';
  h.textContent = text;
  return h;
}

function note(text: string) {
  const p = document.createElement('div');
  p.className = 'trade-empty';
  p.textContent = text;
  return p;
}
