// 요리·제작 창 (HTML). 농장 화덕(요리), 광장 작업대(요리·제작) 앞에서 E. 판정은 서버
import {
  RECIPES,
  SKILL_NAMES,
  STATION_RECIPES,
  itemById,
  pickOption,
  recipeUnlocked,
  type Ingredient,
  type Recipe,
  type SkillXp,
  type Station,
} from '@mmo/shared';
import { itemIcon, type InventoryUI } from './inventory.ts';
import './board.css';
import { registerPanel } from './panelStack.ts';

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
  private root: HTMLElement;
  station: Station | null = null;

  constructor(
    private inv: InventoryUI,
    private skills: () => SkillXp,
    private make: (recipeId: string, quantity: number) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel board-panel';
    registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  open(station: Station) {
    this.station = station;
    this.root.hidden = false;
    this.render();
  }

  close() {
    this.station = null;
    this.root.hidden = true;
  }

  destroy() {
    this.root.remove();
  }

  refresh() {
    if (this.station) this.render();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent = this.station === 'stove' ? '화덕 (요리)' : '작업대 (요리·제작)';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '닫기 (E)';
    close.addEventListener('click', () => this.close());
    head.append(title, close);
    r.append(head);

    const kinds = STATION_RECIPES[this.station!];
    for (const kind of kinds) {
      const sec = document.createElement('div');
      sec.className = 'trade-section';
      sec.textContent = kind === 'cook' ? '요리 (먹으면 기력 회복)' : '제작';
      r.append(sec);
      for (const recipe of RECIPES.filter((x) => x.station === kind)) r.append(this.row(recipe));
    }
    if (this.station === 'stove') {
      const p = document.createElement('div');
      p.className = 'trade-empty';
      p.textContent = '미끼·스프링클러·꾸미기 제작은 광장 작업대에서 할 수 있어요.';
      r.append(p);
    }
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
