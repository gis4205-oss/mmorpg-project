// 보관 상자 창 (HTML). 내 농장의 상자 앞에서 E. 가방 칸을 누르면 상자로, 상자 칸을 누르면 가방으로 (통째로).
// 원본은 서버: 서버가 보낸 chest 메시지와 가방을 그대로 보여 주고 옮기기 요청만 보냄
import {
  CHEST_LABEL_MAX,
  CHEST_SIZE,
  GRADE_LABEL,
  gradeOf,
  itemById,
  type ChestMessage,
  type Slot,
} from '@mmo/shared';
import { isTouchDevice, keyHint } from './touch.ts';
import { itemIcon, type InventoryUI } from './inventory.ts';
import { attachItemTip } from './itemInfo.ts';
import './board.css';
import { registerPanel } from './panelStack.ts';

export class ChestPanel {
  readonly root: HTMLElement;
  /** 열려 있는 상자 칸 (없으면 닫힘) */
  at: { x: number; y: number } | null = null;
  private items: (Slot | null)[] = Array.from({ length: CHEST_SIZE }, () => null);
  /** 이름표 */
  private label = '';

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    private inv: InventoryUI,
    private move: (x: number, y: number, dir: 'put' | 'take', slot: number) => void,
    /** 이름표 붙이기 (빈 글 = 떼기) */
    private setLabel: (x: number, y: number, text: string) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel board-panel chest-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    // 이름표를 쓰는 동안 게임 키(E·숫자)가 먹지 않게
    this.root.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).closest('input')) e.stopPropagation();
    });
    document.body.append(this.root);
  }

  /** 서버가 상자 내용을 보냄 (열 때·옮길 때마다) */
  set(m: ChestMessage) {
    if (m.closed) return this.close();
    this.at = { x: m.x, y: m.y };
    this.items = m.items;
    this.label = m.label ?? '';
    this.root.hidden = false;
    this.render();
  }

  /** 휴대폰: 이름을 보려고 한 번 누른 칸 */
  private picked: { dir: 'put' | 'take'; i: number } | null = null;

  close() {
    this.at = null;
    this.picked = null;
    this.root.hidden = true;
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }

  refresh() {
    if (this.at) this.render();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    const used = this.items.filter(Boolean).length;
    title.textContent = `${this.label || '보관 상자'} (${used}/${CHEST_SIZE})`;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = keyHint('닫기', 'E');
    close.addEventListener('click', () => this.close());
    head.append(title, close);

    const hint = document.createElement('div');
    hint.className = 'trade-empty';
    // 휴대폰: 처음 누르면 이름을 보여 주고, 한 번 더 누르면 옮김 (마우스를 올려 이름을 볼 수 없어서)
    const picked =
      this.picked && (this.picked.dir === 'take' ? this.items : this.inv.slots)[this.picked.i];
    if (picked) {
      const def = itemById(picked.itemId);
      const grade = gradeOf(picked.itemId);
      hint.classList.add('chest-picked');
      hint.textContent = `${def?.name ?? picked.itemId} ×${picked.quantity}${grade !== 'common' ? ` · ${GRADE_LABEL[grade]}` : ''} — 한 번 더 누르면 ${this.picked!.dir === 'take' ? '가방으로' : '상자로'} 옮겨요`;
    } else
      hint.textContent = isTouchDevice()
        ? '칸을 누르면 이름이 보이고, 한 번 더 누르면 통째로 옮겨요. 가방 ↔ 상자'
        : '칸을 누르면 통째로 옮겨요. 가방 → 상자, 상자 → 가방';

    r.append(
      head,
      this.labelForm(),
      this.section('상자', this.items, 'take'),
      this.section('가방', this.inv.slots, 'put'),
      hint,
    );
  }

  /** 이름표 칸: 한 줄 + 붙이기 (붙어 있으면 떼기도) */
  private labelForm() {
    const form = document.createElement('form');
    form.className = 'mail-form chest-label';
    const row = document.createElement('div');
    row.className = 'mail-row';
    const input = Object.assign(document.createElement('input'), {
      placeholder: '이름표 (예: 씨앗, 물고기)',
      maxLength: CHEST_LABEL_MAX,
      value: this.label,
    });
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.textContent = '붙이기';
    row.append(input, ok);
    if (this.label) {
      const off = document.createElement('button');
      off.type = 'button';
      off.textContent = '떼기';
      off.addEventListener('click', () => this.at && this.setLabel(this.at.x, this.at.y, ''));
      row.append(off);
    }
    form.append(row);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (text && this.at) this.setLabel(this.at.x, this.at.y, text);
    });
    return form;
  }

  private section(label: string, slots: (Slot | null)[], dir: 'put' | 'take') {
    const wrap = document.createElement('div');
    const sec = document.createElement('div');
    sec.className = 'trade-section';
    sec.textContent = label;
    const grid = document.createElement('div');
    grid.className = 'inv-grid chest-grid';
    slots.forEach((s, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'inv-slot';
      el.disabled = !s;
      if (s) {
        attachItemTip(el, () => s);
        el.append(itemIcon(s.itemId));
        if (s.quantity > 1) {
          const q = document.createElement('span');
          q.className = 'inv-qty';
          q.textContent = String(s.quantity);
          el.append(q);
        }
        if (this.picked?.dir === dir && this.picked.i === i) el.classList.add('picked');
        el.addEventListener('click', () => {
          if (!this.at) return;
          if (isTouchDevice() && !(this.picked?.dir === dir && this.picked.i === i)) {
            this.picked = { dir, i };
            return this.render();
          }
          this.picked = null;
          this.move(this.at.x, this.at.y, dir, i);
        });
      }
      grid.append(el);
    });
    wrap.append(sec, grid);
    return wrap;
  }
}
