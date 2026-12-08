// 처마 찻집 창 (shared teaStall.ts): 오늘의 계절 차 한 잔 · 처마 밑 빈 의자에 앉기. 고르면 서버로 보내고 닫힘
// (모양은 주민 고르기 대화 창과 같음 — residentChat.css)
import './residentChat.css';
import {
  SEASONS,
  SEASON_NAMES,
  SEASON_TEAS,
  TEA_ENERGY,
  TEA_PRICE,
  itemById,
  TEA_STAMP_REWARD,
  type Season,
} from '@mmo/shared';
import { registerPanel } from './panelStack.ts';

export class TeaPanel {
  private root: HTMLElement;
  private offPanel: () => void = () => {};

  constructor(
    /** claim = 찻상 받기 (차를 사지 않음) */
    private drink: (claim: boolean) => void,
    private sit: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'rchat';
    this.root.setAttribute('role', 'dialog');
    this.root.hidden = true;
    this.offPanel = registerPanel(this.root, () => this.close());
    // 창 안의 키는 창이 처리 (Enter가 채팅을 열거나 Space가 월드로 가지 않게): 1·2로 고르고, 단추에서 Enter·Space
    this.root.addEventListener('keydown', (e) => {
      const n = Number(e.key);
      const buttons = [...this.root.querySelectorAll<HTMLButtonElement>('button[data-pick]')];
      if (n >= 1 && n <= buttons.length) buttons[n - 1]!.click();
      else if (e.key === 'Enter' || e.key === ' ') {
        const b = (e.target as HTMLElement | null)?.closest?.('button');
        if (b) b.click();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    });
    document.body.append(this.root);
  }

  get isOpen() {
    return !this.root.hidden;
  }

  /** stamps = 단골 수첩에 도장 찍은 계절, rewarded = 찻상을 받았는지 (도감 상태 — 서버가 마실 때 찍음) */
  open(season: Season, stamps: readonly Season[] = [], rewarded = false) {
    const tea = SEASON_TEAS[season];
    const title = document.createElement('strong');
    title.textContent = `처마 찻집 · 오늘의 차는 ${tea.name}`;
    // 단골 수첩: 계절마다 한 칸 (찍은 계절은 ●, 아직은 ○), 다 모으면 작은 찻상
    const book = document.createElement('small');
    book.className = 'rchat-stamps';
    const marks = SEASONS.map((s) => `${SEASON_NAMES[s]} ${stamps.includes(s) ? '●' : '○'}`);
    const reward = itemById(TEA_STAMP_REWARD)?.name ?? '';
    book.textContent =
      stamps.length >= SEASONS.length
        ? `단골 수첩 ${marks.join(' · ')} — 사계절 단골!`
        : `단골 수첩 ${marks.join(' · ')} (계절 차를 다 마시면 ${reward})`;
    // 도장을 다 모았는데 아직 못 받은 찻상이 있으면 (그때 가방이 찼으면): 차 대신 찻상 받기 (무료 — 서버도 같은 차례)
    const claim = stamps.length >= SEASONS.length && !rewarded;
    const options: [string, () => void][] = [
      claim
        ? [`${reward} 받기 (단골 수첩 선물, 가방 한 칸)`, () => this.drink(true)]
        : [
            `${tea.name} 한 잔 (${TEA_PRICE}G, 기력 +${TEA_ENERGY}, 하루 한 잔)`,
            () => this.drink(false),
          ],
      ['처마 밑 빈 의자에 앉기 (쉬며 기력이 조금씩)', this.sit],
    ];
    const buttons = options.map(([label, act], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.pick = String(i + 1);
      b.textContent = `${i + 1}. ${label}`;
      b.addEventListener('click', () => {
        this.close();
        act();
      });
      return b;
    });
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '닫기';
    close.addEventListener('click', () => this.close());
    const hint = document.createElement('small');
    hint.textContent = '1·2로 골라요 (Esc: 닫기)';
    this.root.replaceChildren(title, book, ...buttons, close, hint);
    this.root.hidden = false;
    buttons[0]?.focus();
  }

  close() {
    this.root.hidden = true;
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }
}
