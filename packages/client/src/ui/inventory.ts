// 인벤토리 화면 (HTML): 아래 툴바(1~0) + I로 여는 가방 24칸. 칸을 끌어다 놓으면 옮김
// 원본은 서버. 여기서는 서버가 보낸 inventory / inventoryUpdate를 그대로 보여 주고, 옮기기 요청만 보냄
import {
  BAG_MAX,
  ENERGY_MAX,
  emptyBag,
  type BagState,
  INVENTORY_SIZE,
  TOOLBAR_SIZE,
  WATER_CAN_CAPACITY,
  itemById,
  type InventoryMessage,
  type InventoryUpdateMessage,
  type ShippingEntry,
  type Slot,
  GRADE_LABEL,
  ICON_SHEETS,
  gradeOf,
  discardProblem,
} from '@mmo/shared';
import './inventory.css';
import { audio } from '../audio/engine.ts';
import { ITEM_TABS, inItemTab, tabBar, type ItemTab } from './tabs.ts';
import { isTouchDevice } from './touch.ts';
import { registerPanel } from './panelStack.ts';
import { attachItemTip, itemInfoNodes } from './itemInfo.ts';

/** 아이콘 그림판 (shared ICON_SHEETS) */
const SHEET = Object.fromEntries(
  Object.entries(ICON_SHEETS).map(([k, v]) => [
    k,
    { url: `assets/${v.file}`, cols: v.cols, rows: v.rows },
  ]),
) as Record<keyof typeof ICON_SHEETS, { url: string; cols: number; rows: number }>;
const ICON_PX = 32;

/** 스프라이트 시트의 한 프레임을 size px로 */
function frameStyle(el: HTMLElement, sheetKey: keyof typeof SHEET, frame: number, size: number) {
  const sheet = SHEET[sheetKey];
  const col = frame % sheet.cols;
  const row = Math.floor(frame / sheet.cols);
  el.style.backgroundImage = `url(${sheet.url})`;
  el.style.backgroundSize = `${sheet.cols * size}px ${sheet.rows * size}px`;
  el.style.backgroundPosition = `-${col * size}px -${row * size}px`;
}

/** 아이템 그림 한 칸 (2배). 씨앗은 씨앗 봉투 + 구석에 작은 수확물 그림 */
export function itemIcon(itemId: string | undefined): HTMLElement {
  const el = document.createElement('div');
  el.className = 'item-icon';
  const def = itemById(itemId);
  if (!def) return el;
  if (def.kind === 'seed') {
    frameStyle(el, 'ui', 2, ICON_PX);
    const mini = document.createElement('div');
    mini.className = 'item-icon-mini';
    const crop = itemById(def.crop)?.icon;
    if (crop) frameStyle(mini, crop.sheet, crop.frame, ICON_PX / 2);
    el.append(mini);
  } else {
    frameStyle(el, def.icon.sheet, def.icon.frame, ICON_PX);
  }
  return el;
}

export interface ItemGain {
  itemId: string;
  /** 늘어난 개수 */
  n: number;
  /** 늘어난 칸 */
  slots: number[];
}

/** 골드 바뀐 양 글: +1,200G · −50G (빼기는 긴 줄표) */
export function goldDeltaText(delta: number): string {
  return `${delta > 0 ? '+' : '−'}${Math.abs(delta).toLocaleString()}G`;
}

/** 바뀐 칸만 보고 아이템마다 늘어난 수 (옮기기·정리는 합이 같아서 빠짐) */
export function itemGains(
  before: readonly (Slot | null)[],
  after: readonly (Slot | null)[],
  changed: readonly number[],
): ItemGain[] {
  const net = new Map<string, ItemGain>();
  const at = (id: string) => net.get(id) ?? net.set(id, { itemId: id, n: 0, slots: [] }).get(id)!;
  for (const i of new Set(changed)) {
    const b = before[i];
    const a = after[i];
    if (b) at(b.itemId).n -= b.quantity;
    if (a) {
      const g = at(a.itemId);
      g.n += a.quantity;
      if (a.quantity > (b?.itemId === a.itemId ? b.quantity : 0)) g.slots.push(i);
    }
  }
  return [...net.values()].filter((g) => g.n > 0);
}

export class InventoryUI {
  gold = 0;
  private goldKnown = false;
  slots: (Slot | null)[] = Array.from({ length: INVENTORY_SIZE }, () => null);
  shipping: ShippingEntry[] = [];
  /** 내 농장 확장 단계 (잡화점 확장 표시) */
  farmLevel = 0;
  /** 가방 확장 진행 (확장권·특수 의뢰) */
  bag: BagState = emptyBag();
  selected = 0;
  /** 인벤토리 내용이 바뀔 때 (상점 창이 다시 그리려고) */
  onChange: (() => void) | null = null;
  /** 물건이 새로 들어옴 (수확·채집·낚시·구매·편지): 아이템마다 늘어난 수. 칸 옮기기·정리는 0이라 안 부름 */
  onGain: ((gains: ItemGain[]) => void) | null = null;

  private root: HTMLElement;
  private toolbar: HTMLElement;
  private bagEl: HTMLElement;
  private bagGrid: HTMLElement;
  private bagTabs: HTMLElement;
  private bagClose: HTMLButtonElement;
  /** 가방에서 고른 분류 (전체면 모두 그대로) */
  private bagTab: ItemTab = 'all';
  private bagTitle!: HTMLElement;
  /** 가방 아래 버튼 줄: 정리 · (집은 칸이 있으면) 버리기 */
  private bagTools: HTMLElement;
  /** 누른 아이템 설명 (무엇인지·어디에 쓰는지·어디서 얻는지) */
  private infoEl: HTMLElement;
  private status: HTMLElement;
  private energy = ENERGY_MAX;
  private energyMax = ENERGY_MAX;
  private water = WATER_CAN_CAPACITY;

  /** 가방 버튼: 정리·버리기 (WorldScene이 연결) */
  bagActions: { sort(): void; discard(slot: number, quantity: number): void } | null = null;

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(private onMove: (from: number, to: number) => void) {
    this.bagClose = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'inv-bag-close',
      textContent: '닫기',
    });
    this.bagClose.addEventListener('click', () => this.toggleBag());
    this.root = document.createElement('div');
    this.root.className = 'inv-root';
    this.status = document.createElement('div');
    this.status.className = 'inv-status';
    this.toolbar = document.createElement('div');
    this.toolbar.className = 'inv-toolbar';
    this.bagEl = document.createElement('div');
    this.bagEl.className = 'inv-bag';
    this.bagEl.hidden = true;
    this.offPanel = registerPanel(this.bagEl, () => !this.bagEl.hidden && this.toggleBag());
    const title = document.createElement('div');
    title.className = 'inv-bag-title';
    title.textContent = '가방';
    this.bagTitle = title;
    this.bagTools = document.createElement('div');
    this.bagTools.className = 'inv-bag-tools';
    this.bagGrid = document.createElement('div');
    this.bagGrid.className = 'inv-grid';
    this.bagTabs = document.createElement('div');
    this.infoEl = document.createElement('div');
    this.infoEl.className = 'inv-info empty';
    this.bagEl.append(title, this.bagTabs, this.bagGrid, this.infoEl, this.bagTools);
    this.root.append(this.bagEl, this.status, this.toolbar);
    document.body.append(this.root);
    this.render();
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }

  /** 골드가 바뀌면 골드 글자 위로 "+120G"(늘면 금색)·"−50G"(줄면 흐린 빨강)가 떠올랐다 사라지고 골드 글자가 톡 튐 */
  private flashGold(delta: number) {
    const goldEl = this.status.querySelector<HTMLElement>('.inv-gold');
    if (!goldEl || this.root.hidden) return;
    goldEl.classList.add('bump');
    const el = document.createElement('span');
    el.className = `inv-gold-delta ${delta > 0 ? 'up' : 'down'}`;
    el.textContent = goldDeltaText(delta);
    // 묶음(.inv-root, transform이 있어 기준 상자)에서 골드 글자 위치
    const r = goldEl.getBoundingClientRect();
    const base = this.root.getBoundingClientRect();
    el.style.left = `${Math.round(r.left - base.left)}px`;
    // 골드 글자 한 줄 위 (움직임 줄이기로 떠오르지 않아도 골드와 겹치지 않게)
    el.style.top = `${Math.round(r.top - base.top) - 20}px`;
    this.root.append(el);
    // 여러 번 바뀌면 겹쳐 떠오름. 애니메이션이 끝나면(또는 못 돌면 1.5초 뒤) 지움
    const drop = () => el.remove();
    el.addEventListener('animationend', drop, { once: true });
    setTimeout(drop, 1500);
  }

  setVisible(v: boolean) {
    this.root.hidden = !v;
  }

  setFull(m: InventoryMessage) {
    this.gold = m.gold;
    this.goldKnown = true;
    this.slots = [...m.slots];
    this.shipping = m.shipping;
    this.farmLevel = m.farmLevel ?? 0;
    if (m.bag) this.bag = m.bag;
    this.render();
  }

  applyUpdate(m: InventoryUpdateMessage) {
    let goldDelta = 0;
    if (m.gold !== undefined) {
      // 골드가 바뀌면 짤랑 (처음 받은 값은 빼고)
      if (this.goldKnown && m.gold !== this.gold) {
        audio.play('coin');
        goldDelta = m.gold - this.gold;
      }
      this.gold = m.gold;
    }
    const before = this.slots;
    this.slots = [...this.slots];
    for (const [i, s] of m.slots ?? []) this.slots[i] = s;
    if (m.shipping) this.shipping = m.shipping;
    if (m.farmLevel !== undefined) this.farmLevel = m.farmLevel;
    if (m.bag) this.bag = m.bag;
    this.render();
    if (goldDelta) this.flashGold(goldDelta);
    const gains = itemGains(
      before,
      this.slots,
      (m.slots ?? []).map(([i]) => i),
    );
    if (gains.length === 0) return;
    // 늘어난 칸을 잠깐 반짝 (툴바와 열려 있으면 가방 칸)
    for (const g of gains)
      for (const i of g.slots) {
        this.toolbar.children[i]?.classList.add('gain');
        this.bagGrid.children[i]?.classList.add('gain');
      }
    this.onGain?.(gains);
  }

  setMe(energy: number, water: number, energyMax = ENERGY_MAX) {
    if (energy === this.energy && water === this.water && energyMax === this.energyMax) return;
    this.energy = energy;
    this.water = water;
    this.energyMax = energyMax;
    this.renderStatus();
  }

  select(i: number) {
    if (i < 0 || i >= TOOLBAR_SIZE) return;
    this.selected = i;
    this.onSelect?.(i);
    this.render();
  }

  /** 툴바 칸을 고를 때 (맵을 옮겨도 그대로 들고 있게) */
  onSelect: ((i: number) => void) | null = null;
  /** 옮기려고 누른 칸 (다른 칸을 누르면 그리로 옮김. 손가락으로도 되게) */
  private picked: number | null = null;

  /** 칸을 누름: 가방 칸은 집기 → 다른 칸을 누르면 옮김. 툴바는 집은 게 없으면 그 도구를 듦 */
  private tapSlot(i: number, inBag: boolean) {
    if (this.picked !== null) {
      const from = this.picked;
      this.picked = null;
      if (from !== i) this.onMove(from, i);
      this.render();
      return;
    }
    if (inBag) {
      if (this.slots[i]) this.picked = i;
      this.render();
    } else this.select(i);
  }

  toggleBag() {
    this.bagEl.hidden = !this.bagEl.hidden;
    if (this.bagEl.hidden && this.picked !== null) {
      this.picked = null;
      this.render();
    }
  }

  selectedItem() {
    return this.slots[this.selected] ?? null;
  }

  /** 가방 아래 버튼: 정리, 집은 칸이 있으면 버리기 (되돌릴 수 없어서 한 번 더 물음) */
  private renderBagTools() {
    const sort = Object.assign(document.createElement('button'), {
      type: 'button',
      textContent: '정리',
      title: '같은 물건을 모으고 종류 순으로 (툴바는 그대로)',
    });
    sort.addEventListener('click', () => {
      this.picked = null;
      this.bagActions?.sort();
    });
    const tools: HTMLElement[] = [sort];
    const slot = this.picked !== null ? this.slots[this.picked] : null;
    const def = itemById(slot?.itemId);
    if (slot && def && !discardProblem(this.slots, this.picked!)) {
      const at = this.picked!;
      const drop = Object.assign(document.createElement('button'), {
        type: 'button',
        textContent: `버리기 (${def.name}${slot.quantity > 1 ? ` ×${slot.quantity}` : ''})`,
      });
      drop.addEventListener('click', () => {
        if (!window.confirm(`${def.name} ${slot.quantity}개를 버릴까요? 되돌릴 수 없어요.`)) return;
        this.picked = null;
        this.bagActions?.discard(at, slot.quantity);
        this.render();
      });
      tools.push(drop);
    }
    this.bagTools.replaceChildren(...tools);
  }

  private render() {
    this.renderStatus();
    this.renderBagTools();
    this.toolbar.replaceChildren(
      ...Array.from({ length: TOOLBAR_SIZE }, (_, i) =>
        this.slotEl(i, String((i + 1) % 10), false),
      ),
    );
    // "24/36칸"은 24칸을 쓰는 중으로 읽혀서: 지금 칸 수와 늘릴 수 있는 최대를 따로
    const size =
      this.slots.length < BAG_MAX
        ? `가방 ${this.slots.length}칸 (최대 ${BAG_MAX}칸)`
        : `가방 ${this.slots.length}칸`;
    this.bagTitle.replaceChildren(
      document.createTextNode(
        isTouchDevice()
          ? `${size} · 칸을 누르고 옮길 칸을 누르면 옮겨요 (앞 10칸 = 툴바)`
          : `${size} · I 닫기 · 누르거나 끌어서 옮기기 · 앞 10칸 = 툴바 · K 숙련도`,
      ),
      this.bagClose,
    );
    this.bagTabs.replaceChildren(
      tabBar(ITEM_TABS, this.bagTab, (id) => {
        this.bagTab = id;
        this.render();
      }),
    );
    this.bagGrid.replaceChildren(
      ...Array.from({ length: this.slots.length }, (_, i) => {
        const el = this.slotEl(i, i < TOOLBAR_SIZE ? String((i + 1) % 10) : '', true);
        // 고른 분류가 아니면 흐리게 (칸 자리는 그대로 → 끌어서 옮기기·툴바 번호가 바뀌지 않음)
        const kind = itemById(this.slots[i]?.itemId)?.kind;
        if (this.bagTab !== 'all' && !inItemTab(kind, this.bagTab)) el.classList.add('dim');
        return el;
      }),
    );
    this.renderInfo();
    this.onChange?.();
  }

  /** 가방에서 누른(옮기려고 집은) 아이템의 설명 카드 */
  private renderInfo() {
    const slot = this.picked !== null ? this.slots[this.picked] : null;
    const nodes = slot
      ? itemInfoNodes(
          slot.itemId,
          slot.quantity,
          '다른 칸을 누르면 그리로 옮겨요 · 같은 칸을 다시 누르면 닫혀요',
        )
      : [];
    // 고른 칸이 없으면 안내 한 줄 (넓은 화면에서는 오른쪽 칸에 보이고, 좁은 화면에서는 숨김)
    this.infoEl.classList.toggle('empty', !nodes.length);
    this.infoEl.replaceChildren(
      ...(nodes.length ? nodes : [document.createTextNode('칸을 누르면 여기에 설명이 나와요.')]),
    );
  }

  private renderStatus() {
    const s = this.selectedItem();
    const def = itemById(s?.itemId);
    const pct = Math.min(100, Math.round((this.energy / this.energyMax) * 100));
    this.status.innerHTML = '';
    const gold = document.createElement('span');
    gold.className = 'inv-gold';
    gold.textContent = `${this.gold.toLocaleString()}G`;
    const energy = document.createElement('span');
    energy.className = 'inv-energy';
    energy.title = `기력 ${this.energy}/${this.energyMax}`;
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    // 침대에서 자거나 든든한 아침을 먹고 최대치를 넘은 기력은 빛나는 색
    fill.dataset.level =
      this.energy > this.energyMax
        ? 'rested'
        : this.energy > 30
          ? 'ok'
          : this.energy > 0
            ? 'low'
            : 'empty';
    if (this.energy > this.energyMax)
      energy.title += ` (푹 자거나 든든한 아침으로 +${this.energy - this.energyMax})`;
    energy.append(fill);
    const label = document.createElement('span');
    label.className = 'inv-label';
    const picked = this.picked !== null ? this.slots[this.picked] : null;
    const pickedDef = itemById(picked?.itemId);
    label.textContent = pickedDef
      ? `${pickedDef.name}${picked!.quantity > 1 ? ` ×${picked!.quantity}` : ''}${gradeOf(pickedDef.id) !== 'common' ? ` · ${GRADE_LABEL[gradeOf(pickedDef.id)]}` : ''} → 옮길 칸을 누르세요`
      : def
        ? def.tool === 'water'
          ? `${def.name} ${this.water}/${def.capacity ?? WATER_CAN_CAPACITY}`
          : def.name
        : '빈 칸';
    this.status.append(gold, energy, label);
  }

  private slotEl(i: number, key: string, inBag: boolean): HTMLElement {
    const s = this.slots[i];
    const el = document.createElement('div');
    el.className = 'inv-slot';
    if (i === this.selected) el.classList.add('selected');
    if (inBag && i === this.picked) el.classList.add('picked');
    el.dataset.index = String(i);
    if (key) {
      const k = document.createElement('span');
      k.className = 'inv-key';
      k.textContent = key;
      el.append(k);
    }
    if (s) {
      el.append(itemIcon(s.itemId));
      const grade = gradeOf(s.itemId);
      // 일반이 아닌 아이템은 등급 색 테두리 (고급 초록 · 희귀 파랑 · 진귀 보라 · 전설 주황)
      if (grade !== 'common') el.dataset.grade = grade;
      // 마우스를 올리거나 길게 누르면 설명 말풍선 (가방에서 고른 칸은 아래 카드로)
      attachItemTip(el, () => (inBag && this.picked === i ? null : this.slots[i]));
      if (s.quantity > 1) {
        const q = document.createElement('span');
        q.className = 'inv-qty';
        q.textContent = String(s.quantity);
        el.append(q);
      }
      el.draggable = !isTouchDevice();
      el.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/plain', String(i)));
    }
    el.addEventListener('dragover', (e) => e.preventDefault());
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      const from = Number(e.dataTransfer?.getData('text/plain'));
      if (Number.isInteger(from) && from !== i) this.onMove(from, i);
    });
    if (inBag || i < TOOLBAR_SIZE) el.addEventListener('click', () => this.tapSlot(i, inBag));
    return el;
  }
}
