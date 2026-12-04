// 1:1 거래 창 (HTML). 내가 줄 것을 고르면 서버에 내용 전체를 보내고(tradeOffer),
// 서버가 보내 주는 tradeState를 그대로 그림. 양쪽 다 "확인"하면 서버가 한 번에 교환
import {
  TRADE_MAX_ITEMS,
  countItem,
  itemById,
  type Slot,
  type TradeOffer,
  type TradeStateMessage,
} from '@mmo/shared';
import { itemIcon } from './inventory.ts';
import { registerPanel } from './panelStack.ts';

export interface ExchangeActions {
  offer(o: TradeOffer): void;
  confirm(): void;
  cancel(): void;
  answer(from: string, accept: boolean): void;
  /** 지금 내 가방·골드 */
  mine(): { slots: (Slot | null)[]; gold: number };
}

export class ExchangeUI {
  private root: HTMLElement;
  private invite: HTMLElement | null = null;
  private inviteTimer: ReturnType<typeof setTimeout> | undefined;
  private state: TradeStateMessage | null = null;

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(private actions: ExchangeActions) {
    this.root = document.createElement('div');
    this.root.className = 'xchg-panel';
    this.offPanel = registerPanel(this.root, () => this.actions.cancel());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  get open() {
    return this.state !== null;
  }

  destroy() {
    this.offPanel();
    this.closeInvite();
    this.root.remove();
  }

  /** 거래 신청 받음: 위쪽에 수락/거절 (30초 뒤 사라짐) */
  showInvite(from: string, name: string) {
    this.closeInvite();
    const box = document.createElement('div');
    box.className = 'xchg-invite';
    const text = document.createElement('span');
    text.textContent = `${name}님이 거래를 신청했어요.`;
    const answer = (accept: boolean) => {
      this.actions.answer(from, accept);
      this.closeInvite();
    };
    box.append(
      text,
      btn('수락', () => answer(true), true),
      btn('거절', () => answer(false)),
    );
    document.body.append(box);
    this.invite = box;
    this.inviteTimer = setTimeout(() => this.closeInvite(), 30_000);
  }

  private closeInvite() {
    clearTimeout(this.inviteTimer);
    this.invite?.remove();
    this.invite = null;
  }

  set(s: TradeStateMessage) {
    this.state = s;
    this.root.hidden = false;
    this.render();
  }

  /** 거래가 끝남 (완료 또는 취소) */
  close() {
    this.state = null;
    this.root.hidden = true;
    this.root.replaceChildren();
  }

  /** 가방이 바뀌면 고를 수 있는 목록을 다시 그림 */
  refresh() {
    if (this.state) this.render();
  }

  private render() {
    const s = this.state!;
    const r = this.root;
    // 입력 중인 값이 날아가지 않게, 입력칸에 초점이 있으면 다시 그리지 않음
    if (r.contains(document.activeElement) && document.activeElement?.tagName !== 'BUTTON') return;
    r.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = `${s.partner}님과 거래`;
    const status = document.createElement('div');
    status.className = 'xchg-status';
    status.textContent =
      s.myConfirm && s.theirConfirm
        ? '교환 중…'
        : s.myConfirm
          ? `${s.partner}님의 확인을 기다리는 중`
          : s.theirConfirm
            ? `${s.partner}님이 확인했어요. 내용을 보고 확인을 눌러 주세요.`
            : '서로 줄 것을 올리고 둘 다 확인을 누르면 교환돼요. 내용이 바뀌면 확인이 풀려요.';

    const cols = document.createElement('div');
    cols.className = 'xchg-cols';
    cols.append(this.mineColumn(s), this.theirColumn(s));

    const buttons = document.createElement('div');
    buttons.className = 'xchg-buttons';
    const confirm = btn(s.myConfirm ? '확인함' : '확인', () => this.actions.confirm(), true);
    confirm.disabled = s.myConfirm;
    buttons.append(
      confirm,
      btn('취소', () => this.actions.cancel()),
    );
    r.append(title, status, cols, buttons);
  }

  private mineColumn(s: TradeStateMessage) {
    const col = document.createElement('div');
    col.className = 'xchg-col';
    col.dataset.ok = String(s.myConfirm);
    const h = document.createElement('h4');
    h.textContent = `내가 줄 것${s.myConfirm ? ' ✔' : ''}`;
    col.append(h);
    const { slots, gold } = this.actions.mine();
    for (const it of s.mine.items) {
      col.append(
        itemRow(it.itemId, it.quantity, () =>
          this.actions.offer({
            ...s.mine,
            items: s.mine.items.filter((x) => x.itemId !== it.itemId),
          }),
        ),
      );
    }

    // 가방에서 고르기 (같은 아이템은 합쳐서)
    const owned = new Map<string, number>();
    for (const slot of slots) if (slot) owned.set(slot.itemId, countItem(slots, slot.itemId));
    const choices = [...owned].filter(([id]) => itemById(id)?.kind !== 'tool');
    if (choices.length > 0 && s.mine.items.length < TRADE_MAX_ITEMS) {
      const add = document.createElement('div');
      add.className = 'xchg-add';
      const select = document.createElement('select');
      for (const [id, n] of choices) {
        select.append(new Option(`${itemById(id)?.name ?? id} (${n})`, id));
      }
      const qty = Object.assign(document.createElement('input'), {
        type: 'number',
        min: '1',
        value: '1',
      });
      qty.addEventListener('keydown', (e) => e.stopPropagation());
      const put = btn('올리기', () => {
        const itemId = select.value;
        const max = owned.get(itemId) ?? 0;
        const quantity = Math.max(1, Math.min(max, Math.floor(Number(qty.value) || 1)));
        const items = s.mine.items.filter((x) => x.itemId !== itemId);
        items.push({ itemId, quantity });
        this.actions.offer({ ...s.mine, items });
      });
      add.append(select, qty, put);
      col.append(add);
    }

    const g = document.createElement('label');
    g.className = 'xchg-gold';
    const goldInput = Object.assign(document.createElement('input'), {
      type: 'number',
      min: '0',
      max: String(gold),
      value: String(s.mine.gold),
    });
    goldInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') goldInput.blur();
    });
    goldInput.addEventListener('change', () => {
      const v = Math.max(0, Math.min(gold, Math.floor(Number(goldInput.value) || 0)));
      if (v !== s.mine.gold) this.actions.offer({ ...s.mine, gold: v });
    });
    g.append('골드', goldInput, `G / ${gold.toLocaleString()}G`);
    col.append(g);
    return col;
  }

  private theirColumn(s: TradeStateMessage) {
    const col = document.createElement('div');
    col.className = 'xchg-col';
    col.dataset.ok = String(s.theirConfirm);
    const h = document.createElement('h4');
    h.textContent = `${s.partner}님이 줄 것${s.theirConfirm ? ' ✔' : ''}`;
    col.append(h);
    for (const it of s.theirs.items) col.append(itemRow(it.itemId, it.quantity));
    const g = document.createElement('div');
    g.className = 'xchg-gold';
    g.textContent = `골드 ${s.theirs.gold.toLocaleString()}G`;
    col.append(g);
    if (s.theirs.items.length === 0 && s.theirs.gold === 0) {
      const none = document.createElement('div');
      none.className = 'friends-empty';
      none.textContent = '아직 올린 것이 없어요.';
      col.append(none);
    }
    return col;
  }
}

function itemRow(itemId: string, quantity: number, onRemove?: () => void) {
  const row = document.createElement('div');
  row.className = 'xchg-item';
  const name = document.createElement('span');
  name.textContent = `${itemById(itemId)?.name ?? itemId} ×${quantity}`;
  row.append(itemIcon(itemId), name);
  if (onRemove) row.append(btn('빼기', onRemove));
  return row;
}

function btn(text: string, onClick: () => void, primary = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = primary ? 'social-btn primary' : 'social-btn';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
