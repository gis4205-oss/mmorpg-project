// 요리·제작 창 (HTML). 농장 화덕(요리), 광장 작업대(요리·제작) 앞에서 E. 판정은 서버
import {
  FIRE_WARM_DAILY,
  RECIPES,
  SKILL_NAMES,
  SMELT_DEVICES,
  STATION_RECIPES,
  countItem,
  itemById,
  smeltJobDevice,
  smeltRecipesOf,
  smeltWaiting,
  type SmeltJob,
  type SmeltRecipe,
  pickOption,
  recipeUnlocked,
  type Ingredient,
  type Recipe,
  type SkillXp,
  type Station,
  stationHas,
} from '@mmo/shared';
import { itemIcon, type InventoryUI } from './inventory.ts';
import './board.css';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';

const ingredientName = (ing: Ingredient) =>
  ing.itemId
    ? (itemById(ing.itemId)?.name ?? ing.itemId)
    : ing.tag === 'fish:common'
      ? '일반 물고기'
      : (ing.tag ?? '');

const optionText = (r: Recipe) =>
  r.options
    .map((o) => o.map((i) => `${ingredientName(i)} ${i.quantity}`).join(' + '))
    .join(' 또는 ');

export class CraftPanel {
  readonly root: HTMLElement;
  station: Station | null = null;
  /** 모닥불에 불이 붙어 있음 (꺼져 있으면 앉기만) */
  private lit = true;
  /** 화로에 들어 있는 것 (서버가 smelting 메시지로 알려 줌) */
  private smelting: SmeltJob[] = [];

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    private inv: InventoryUI,
    private skills: () => SkillXp,
    private make: (recipeId: string, quantity: number) => void,
    private smelt: (recipeId: string, quantity: number) => void = () => {},
    private today: () => number = () => 0,
    /** 모닥불 옆에 앉기 (서버 sitFire — shared campfireSit.ts) */
    private sit: () => void = () => {},
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel board-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  open(station: Station, lit = true) {
    this.station = station;
    this.lit = lit;
    this.root.hidden = false;
    this.render();
  }

  close() {
    this.station = null;
    this.root.hidden = true;
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }

  refresh() {
    if (this.station) this.render();
  }

  setSmelting(jobs: SmeltJob[]) {
    this.smelting = jobs;
    this.refresh();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent =
      this.station === 'stove'
        ? '화덕 (요리)'
        : this.station === 'campfire'
          ? this.lit
            ? '모닥불 (굽기)'
            : '모닥불 (꺼짐)'
          : '작업대 (요리·제작)';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = keyHint('닫기', 'E');
    close.addEventListener('click', () => this.close());
    head.append(title, close);
    r.append(head);
    if (this.station === 'campfire') {
      // 불 바로 옆에 서서 앉으면 불 쪽을 봄, 불이 붙어 있으면 기력이 조금씩 (움직이면 일어남)
      const row = document.createElement('div');
      row.className = 'trade-row';
      const name = document.createElement('span');
      name.className = 'trade-name';
      name.textContent = '불 옆에 앉기';
      const note = document.createElement('span');
      note.className = 'trade-price';
      note.textContent = `불이 붙어 있으면 기력이 조금씩 (하루 ${FIRE_WARM_DAILY}까지)`;
      const acts = document.createElement('span');
      acts.className = 'trade-actions';
      const sit = document.createElement('button');
      sit.type = 'button';
      sit.textContent = '앉기';
      sit.addEventListener('click', () => {
        this.sit();
        this.close();
      });
      acts.append(sit);
      row.append(name, note, acts);
      r.append(row);
    }

    if (this.station === 'campfire' && !this.lit) {
      const p = document.createElement('div');
      p.className = 'trade-empty';
      p.textContent = '불이 꺼져 있어요. 저녁(17:30)이 되면 불이 붙고 굽기를 할 수 있어요.';
      r.append(p);
      return;
    }
    const kinds = STATION_RECIPES[this.station!];
    for (const kind of kinds) {
      const sec = document.createElement('div');
      sec.className = 'trade-section';
      sec.textContent = kind === 'cook' ? '요리 (먹으면 기력 회복)' : '제작';
      r.append(sec);
      for (const recipe of RECIPES.filter(
        (x) => x.station === kind && stationHas(this.station!, x),
      ))
        r.append(this.row(recipe));
    }
    if (this.station === 'workbench') this.renderFurnace(r);
    if (this.station === 'stove' || this.station === 'campfire') {
      const p = document.createElement('div');
      p.className = 'trade-empty';
      p.textContent =
        this.station === 'campfire'
          ? '모닥불에서는 굽는 요리만 돼요. 다른 요리는 화덕·작업대에서.'
          : '미끼·스프링클러·꾸미기 제작은 광장 작업대에서 할 수 있어요.';
      r.append(p);
    }
  }

  /** 작업대 옆 화로(광석 + 나무 → 주괴)·절임 항아리(작물 3 → 김치·청): 다음 날 아침, 설비마다 따로 셈 */
  private renderFurnace(r: HTMLElement) {
    const today = this.today();
    for (const device of ['furnace', 'jar'] as const) {
      const dev = SMELT_DEVICES[device];
      const waiting = smeltWaiting(this.smelting, device);
      const sec = document.createElement('div');
      sec.className = 'trade-section';
      sec.textContent = `${dev.name} (다음 날 아침에 · ${waiting}/${dev.max})`;
      r.append(sec);
      for (const recipe of smeltRecipesOf(device))
        r.append(this.smeltRow(recipe, dev.max - waiting));
      for (const j of this.smelting) {
        if (smeltJobDevice(j) !== device) continue;
        const p = document.createElement('div');
        p.className = 'trade-empty';
        const name = itemById(j.itemId)?.name ?? j.itemId;
        p.textContent =
          j.readyDay <= today
            ? `${name} ${j.quantity}개 다 됐어요 (가방이 가득해서 기다리는 중)`
            : `${name} ${j.quantity}개 ${device === 'jar' ? '익는' : '녹이는'} 중 · 내일 아침 06:00`;
        r.append(p);
      }
    }
  }

  private smeltRow(recipe: SmeltRecipe, room: number) {
    const out = itemById(recipe.id)!;
    const canMake = (q: number) =>
      q <= room && recipe.input.every((i) => countItem(this.inv.slots, i.itemId) >= i.quantity * q);
    const el = document.createElement('div');
    el.className = 'trade-row';
    const name = document.createElement('span');
    name.className = 'trade-name';
    name.textContent = out.name;
    const need = document.createElement('span');
    need.className = 'trade-price';
    need.textContent = recipe.input
      .map((i) => `${itemById(i.itemId)?.name ?? i.itemId} ${i.quantity}`)
      .join(' + ');
    const acts = document.createElement('span');
    acts.className = 'trade-actions';
    for (const [label, q] of [
      ['1개', 1],
      ['5개', 5],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.disabled = !canMake(q);
      b.addEventListener('click', () => this.smelt(recipe.id, q));
      acts.append(b);
    }
    el.append(itemIcon(out.id), name, need, acts);
    return el;
  }

  private row(recipe: Recipe) {
    const out = itemById(recipe.output.itemId)!;
    const unlocked = recipeUnlocked(recipe, this.skills());
    const can = unlocked && pickOption(recipe, this.inv.slots) >= 0;
    const el = document.createElement('div');
    el.className = 'trade-row';
    const name = document.createElement('span');
    name.className = 'trade-name';
    name.textContent = `${out.name}${recipe.output.quantity > 1 ? ` ×${recipe.output.quantity}` : ''}${out.energy ? ` (기력 +${out.energy})` : ''}`;
    const need = document.createElement('span');
    need.className = 'trade-price';
    need.textContent = unlocked
      ? optionText(recipe)
      : `${SKILL_NAMES[recipe.skill]} Lv${recipe.level}부터`;
    const acts = document.createElement('span');
    acts.className = 'trade-actions';
    for (const [label, q] of [
      ['1개', 1],
      ['5개', 5],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.disabled = !can;
      b.addEventListener('click', () => this.make(recipe.id, q));
      acts.append(b);
    }
    el.append(itemIcon(out.id), name, need, acts);
    return el;
  }
}
