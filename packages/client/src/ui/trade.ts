// 잡화점(사기·팔기)·출하함(넣기)·떠돌이 상인(할인 사기) 창 (HTML). 실제 판정은 서버, 여기서는 요청만 보냄
import {
  MERCHANT_PRICE_RATE,
  PREMIUM_FARMING_LEVEL,
  itemById,
  lockedSeeds,
  shopStock,
  type Season,
} from '@mmo/shared';
import { itemIcon, type InventoryUI } from './inventory.ts';

export type TradeMode = 'shop' | 'bin' | 'merchant';

export interface TradeActions {
  buy(itemId: string, quantity: number, merchant: boolean): void;
  sell(slot: number, quantity: number): void;
  ship(slot: number, quantity: number): void;
}

export class TradePanel {
  mode: TradeMode | null = null;
  private root: HTMLElement;
  private season: Season = 'spring';

  constructor(
    private inv: InventoryUI,
    private actions: TradeActions,
    /** 농사 숙련도 XP (고급 씨앗은 Lv2부터) */
    private farmingXp: () => number = () => 0,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel';
    this.root.hidden = true;
    document.body.append(this.root);
  }

  open(mode: TradeMode, season: Season) {
    this.mode = mode;
    this.season = season;
    this.root.hidden = false;
    this.render();
  }

  close() {
    this.mode = null;
    this.root.hidden = true;
  }

  destroy() {
    this.root.remove();
  }

  /** 인벤토리가 바뀌면 다시 그림 */
  refresh() {
    if (this.mode) this.render();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent =
      this.mode === 'shop' ? '잡화점' : this.mode === 'merchant' ? '떠돌이 상인' : '출하함';
    const gold = document.createElement('span');
    gold.textContent = `${this.inv.gold.toLocaleString()}G`;
    const x = button('닫기 (E)', () => this.close());
    head.append(title, gold, x);
    r.append(head);

    if (this.mode === 'shop' || this.mode === 'merchant') {
      const merchant = this.mode === 'merchant';
      r.append(section(merchant ? '이번 계절 씨앗 (주말 20% 할인)' : '이번 계절 씨앗 · 도구'));
      const stock = shopStock(this.season, this.farmingXp()).filter(
        (i) => !merchant || i.kind === 'seed',
      );
      for (const item of stock) {
        const base = item.buyPrice ?? 0;
        const price = merchant ? Math.ceil(base * MERCHANT_PRICE_RATE) : base;
        r.append(
          row(item.id, `${item.name}`, merchant ? `${price}G (원래 ${base}G)` : `${price}G`, [
            button('1개', () => this.actions.buy(item.id, 1, merchant), this.inv.gold < price),
            button('5개', () => this.actions.buy(item.id, 5, merchant), this.inv.gold < price * 5),
          ]),
        );
      }
      for (const item of lockedSeeds(this.season, this.farmingXp())) {
        r.append(row(item.id, item.name, `농사 Lv${PREMIUM_FARMING_LEVEL}부터`, []));
      }
      if (merchant) return;
    }

    r.append(section(this.mode === 'shop' ? '팔기 (바로 골드)' : '넣기 (내일 아침 06:00에 골드)'));
    const sellable = this.inv.slots
      .map((s, i) => ({ s, i, def: itemById(s?.itemId) }))
      .filter((x) => x.s && x.def?.sellPrice);
    if (sellable.length === 0) r.append(empty('팔 수 있는 물건이 없어요.'));
    for (const { s, i, def } of sellable) {
      const act = this.mode === 'shop' ? this.actions.sell : this.actions.ship;
      r.append(
        row(s!.itemId, `${def!.name} ×${s!.quantity}`, `개당 ${def!.sellPrice}G`, [
          button('1개', () => act(i, 1)),
          button(`전부 (${def!.sellPrice! * s!.quantity}G)`, () => act(i, s!.quantity)),
        ]),
      );
    }

    if (this.mode === 'bin') {
      r.append(section('출하함 안'));
      if (this.inv.shipping.length === 0) r.append(empty('비어 있어요.'));
      let total = 0;
      for (const e of this.inv.shipping) {
        const def = itemById(e.itemId);
        total += (def?.sellPrice ?? 0) * e.quantity;
        r.append(
          row(
            e.itemId,
            `${def?.name ?? e.itemId} ×${e.quantity}`,
            `${(def?.sellPrice ?? 0) * e.quantity}G`,
            [],
          ),
        );
      }
      if (total > 0) r.append(empty(`내일 아침 받을 골드: ${total}G`));
    }
  }
}

function button(text: string, onClick: () => void, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function section(text: string) {
  const h = document.createElement('div');
  h.className = 'trade-section';
  h.textContent = text;
  return h;
}

function empty(text: string) {
  const p = document.createElement('div');
  p.className = 'trade-empty';
  p.textContent = text;
  return p;
}

function row(itemId: string, name: string, price: string, buttons: HTMLElement[]) {
  const el = document.createElement('div');
  el.className = 'trade-row';
  const label = document.createElement('span');
  label.className = 'trade-name';
  label.textContent = name;
  const p = document.createElement('span');
  p.className = 'trade-price';
  p.textContent = price;
  const acts = document.createElement('span');
  acts.className = 'trade-actions';
  acts.append(...buttons);
  el.append(itemIcon(itemId), label, p, acts);
  return el;
}
