// 숙련도 창 (HTML, K키): 농사·채집·낚시·요리 레벨, 다음 레벨까지 경험치, 받은 보상·다음 보상
import {
  LEVEL_REWARDS,
  SKILLS,
  SKILL_NAMES,
  emptySkills,
  levelOf,
  levelRange,
  type SkillXp,
} from '@mmo/shared';
import './board.css';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';

export class SkillsPanel {
  private root: HTMLElement;
  xp: SkillXp = emptySkills();

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel board-panel';
    this.offPanel = registerPanel(this.root, () => this.open && this.toggle());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  get open() {
    return !this.root.hidden;
  }

  toggle() {
    this.root.hidden = !this.root.hidden;
    if (this.open) this.render();
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }

  set(xp: SkillXp) {
    this.xp = xp;
    if (this.open) this.render();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent = '숙련도';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = keyHint('닫기', 'K');
    close.addEventListener('click', () => this.toggle());
    head.append(title, close);
    r.append(head);

    for (const skill of SKILLS) {
      const xp = this.xp[skill];
      const level = levelOf(xp);
      const range = levelRange(xp);
      const box = document.createElement('div');
      box.className = 'board-goal';
      const label = document.createElement('div');
      label.className = 'board-goal-label';
      label.textContent = range
        ? `${SKILL_NAMES[skill]} Lv${level}  (${xp} / ${range[1]} XP)`
        : `${SKILL_NAMES[skill]} Lv${level} (최고 레벨)`;
      const bar = document.createElement('div');
      bar.className = 'board-bar';
      const fill = document.createElement('i');
      fill.style.width = range
        ? `${Math.min(100, ((xp - range[0]) / (range[1] - range[0])) * 100)}%`
        : '100%';
      bar.append(fill);
      const rewards = LEVEL_REWARDS[skill] ?? {};
      const got = Object.entries(rewards).filter(([lv]) => Number(lv) <= level);
      const next = Object.entries(rewards).find(([lv]) => Number(lv) > level);
      const info = document.createElement('div');
      info.className = 'board-mine';
      const lines = got.map(([lv, text]) => `✔ Lv${lv}: ${text}`);
      if (next) lines.push(`다음 Lv${next[0]}: ${next[1]}`);
      if (lines.length === 0)
        lines.push(skill === 'fishing' || skill === 'cooking' ? '다음 업데이트에서 열려요' : '');
      info.textContent = lines.join('\n');
      info.style.whiteSpace = 'pre-line';
      box.append(label, bar, info);
      r.append(box);
    }
    const help = document.createElement('div');
    help.className = 'trade-empty';
    help.textContent = '농사: 수확할 때, 채집: 숲·해변·언덕에서 채집할 때 경험치를 얻어요.';
    r.append(help);
  }
}
