// 주민 고르기 대화 (하트 1~5): 질문과 대답 단추. 고르면 서버로 보내고 닫힘. Esc로 닫으면 다음에 말을 걸 때 다시
import './residentChat.css';
import { registerPanel } from './panelStack.ts';

export class ResidentChatPanel {
  private root: HTMLElement;

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    private choose: (residentId: string, heart: number, choice: number, q?: number) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'rchat';
    this.root.setAttribute('role', 'dialog');
    this.root.hidden = true;
    this.offPanel = registerPanel(this.root, () => this.close());
    document.body.append(this.root);
  }

  /** text = "이름: 질문" */
  open(text: string, chat: { residentId: string; heart: number; options: string[]; q?: number }) {
    const title = document.createElement('strong');
    title.textContent = text;
    const buttons = chat.options.map((label, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${i + 1}. ${label}`;
      b.addEventListener('click', () => {
        this.close();
        this.choose(chat.residentId, chat.heart, i, chat.q);
      });
      return b;
    });
    const hint = document.createElement('small');
    hint.textContent = '대답을 골라 주세요 (Esc: 다음에)';
    this.root.replaceChildren(title, ...buttons, hint);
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
