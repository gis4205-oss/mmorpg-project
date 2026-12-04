// 플레이테스트 의견 창 (HTML, F8 또는 오른쪽 아래 버튼). 보낸 곳·게임 시각은 서버가 붙임
import {
  FEEDBACK_CLIENT_MAX,
  FEEDBACK_KINDS,
  FEEDBACK_LABEL,
  FEEDBACK_MAX,
  type FeedbackKind,
} from '@mmo/shared';
import './feedback.css';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';

/** 맵을 옮겨도 쓰던 글이 남도록 (창은 맵마다 새로 만듦) */
const draft = { kind: 'bug' as FeedbackKind, text: '' };

export class FeedbackUI {
  private button: HTMLButtonElement;
  private root: HTMLFormElement;
  private text!: HTMLTextAreaElement;
  private count!: HTMLElement;
  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'F8') {
      e.preventDefault();
      this.toggle();
    }
  };

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    private send: (kind: FeedbackKind, text: string, client: string) => void,
    private fps: () => number,
  ) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'feedback-open';
    this.button.textContent = keyHint('의견 보내기', 'F8');
    this.button.addEventListener('click', () => this.toggle());
    this.root = document.createElement('form');
    this.root.className = 'feedback-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    this.render();
    document.body.append(this.button, this.root);
    window.addEventListener('keydown', this.onKey);
  }

  get open() {
    return !this.root.hidden;
  }

  toggle() {
    if (this.open) return this.close();
    this.root.hidden = false;
    this.text.focus();
  }

  close() {
    this.root.hidden = true;
    this.text.blur();
  }

  destroy() {
    this.offPanel();
    window.removeEventListener('keydown', this.onKey);
    this.button.remove();
    this.root.remove();
  }

  private render() {
    const r = this.root;
    const head = document.createElement('div');
    head.className = 'feedback-head';
    const title = document.createElement('strong');
    title.textContent = '의견 보내기';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'social-btn';
    close.textContent = keyHint('닫기', 'F8');
    close.addEventListener('click', () => this.close());
    head.append(title, close);

    const kinds = document.createElement('div');
    kinds.className = 'feedback-kinds';
    for (const k of FEEDBACK_KINDS) {
      const label = document.createElement('label');
      const radio = Object.assign(document.createElement('input'), {
        type: 'radio',
        name: 'feedback-kind',
        value: k,
        checked: draft.kind === k,
      });
      radio.addEventListener('change', () => (draft.kind = k));
      label.append(radio, FEEDBACK_LABEL[k]);
      kinds.append(label);
    }

    this.text = Object.assign(document.createElement('textarea'), {
      maxLength: FEEDBACK_MAX,
      rows: 5,
      value: draft.text,
      placeholder: '무엇을 하다가 어땠는지 적어 주세요. 있던 곳과 게임 시각은 함께 전달돼요.',
    });
    this.count = document.createElement('span');
    this.count.className = 'feedback-count';
    const update = () => {
      draft.text = this.text.value;
      this.count.textContent = `${this.text.value.length}/${FEEDBACK_MAX}`;
    };
    update();
    this.text.addEventListener('input', update);
    // 글을 쓰는 동안 게임 단축키(I·E·스페이스 등)가 먹지 않게
    this.text.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) r.requestSubmit();
      if (e.key !== 'F8') e.stopPropagation();
    });

    const foot = document.createElement('div');
    foot.className = 'feedback-foot';
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'social-btn';
    submit.textContent = keyHint('보내기', 'Ctrl+Enter');
    foot.append(this.count, submit);

    r.append(head, kinds, this.text, foot);
    r.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.text.value.trim();
      if (!text) return this.text.focus();
      this.send(draft.kind, text, this.clientInfo());
      this.text.value = '';
      update();
      this.close();
    });
  }

  /** 버그 재현용: 화면 크기·배율·fps·브라우저 */
  private clientInfo(): string {
    const screen = `${innerWidth}x${innerHeight}@${devicePixelRatio}`;
    return `${screen} · ${Math.round(this.fps())}fps · ${navigator.userAgent}`.slice(
      0,
      FEEDBACK_CLIENT_MAX,
    );
  }
}
