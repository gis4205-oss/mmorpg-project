// 설정 창: 소리(음량·끄기 M) · 화면(글자 크게·움직임 줄이기) · 키 안내 · 계정(비밀번호).
// 맵을 옮겨도 그대로 (main.ts에서 한 번 만듦)
import { audio } from '../audio/engine.ts';
import './settings.css';
import { PC_KEYS, TOUCH_KEYS } from './keyGuide.ts';
import { isTouchDevice } from './touch.ts';
import { registerPanel } from './panelStack.ts';
import { motion } from './motion.ts';
import { textSize } from './textSize.ts';

const isField = (el: EventTarget | null) =>
  el instanceof HTMLElement && !!el.closest('input, textarea, select');

export class SettingsUI {
  private button: HTMLButtonElement;
  private root: HTMLDivElement;

  constructor(openPassword?: () => void) {
    this.button = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'sound-open',
    });
    this.button.addEventListener('click', () => this.toggle());
    this.root = Object.assign(document.createElement('div'), {
      className: 'sound-panel',
      hidden: true,
    });
    registerPanel(this.root, () => this.toggle(false));
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '설정');

    const title = Object.assign(document.createElement('strong'), { textContent: '설정' });
    const section = (text: string) =>
      Object.assign(document.createElement('div'), {
        className: 'trade-section',
        textContent: text,
      });
    // 키 안내: 접어 두었다가 펼침 (창이 너무 길어지지 않게)
    const keys = document.createElement('details');
    keys.className = 'settings-keys';
    const summary = document.createElement('summary');
    summary.className = 'trade-section';
    summary.textContent = isTouchDevice() ? '조작 안내' : '키 안내';
    const table = document.createElement('dl');
    for (const [k, v] of isTouchDevice() ? TOUCH_KEYS : PC_KEYS) {
      const dt = Object.assign(document.createElement('dt'), { textContent: k });
      const dd = Object.assign(document.createElement('dd'), { textContent: v });
      table.append(dt, dd);
    }
    keys.append(summary, table);
    const slider = (label: string, key: 'bgm' | 'sfx' | 'amb') => {
      const row = Object.assign(document.createElement('label'), { className: 'sound-row' });
      const input = Object.assign(document.createElement('input'), {
        type: 'range',
        min: '0',
        max: '100',
        step: '5',
        value: String(Math.round(audio.settings[key] * 100)),
      });
      const value = Object.assign(document.createElement('span'), { className: 'sound-value' });
      const show = () => (value.textContent = `${input.value}`);
      input.addEventListener('input', () => {
        audio.set({ [key]: Number(input.value) / 100 });
        show();
      });
      show();
      row.append(
        Object.assign(document.createElement('span'), { textContent: label }),
        input,
        value,
      );
      return row;
    };
    const mute = Object.assign(document.createElement('label'), { className: 'sound-mute' });
    const box = Object.assign(document.createElement('input'), {
      type: 'checkbox',
      checked: audio.settings.muted,
    });
    box.addEventListener('change', () => audio.set({ muted: box.checked }));
    mute.append(box, document.createTextNode(' 소리 끄기 (M)'));
    const calm = Object.assign(document.createElement('label'), { className: 'sound-mute' });
    const calmBox = Object.assign(document.createElement('input'), {
      type: 'checkbox',
      checked: motion.reduced,
    });
    calmBox.addEventListener('change', () => motion.set(calmBox.checked));
    calm.append(calmBox, document.createTextNode(' 움직임 줄이기 (눈·비·반딧불·튀는 효과)'));
    const big = Object.assign(document.createElement('label'), { className: 'sound-mute' });
    const bigBox = Object.assign(document.createElement('input'), {
      type: 'checkbox',
      checked: textSize.large,
    });
    bigBox.addEventListener('change', () => textSize.set(bigBox.checked));
    big.append(bigBox, document.createTextNode(' 글자 크게 (창·채팅·이름·화면 위 정보)'));
    const close = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'sound-close',
      textContent: '닫기',
    });
    close.addEventListener('click', () => this.toggle(false));
    const pw = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'sound-close',
      textContent: '비밀번호 바꾸기',
    });
    pw.addEventListener('click', () => {
      this.toggle(false);
      openPassword?.();
    });
    const note = Object.assign(document.createElement('p'), {
      className: 'sound-note',
      textContent: '설정은 이 브라우저에만 저장돼요.',
    });
    this.root.append(
      title,
      section('소리'),
      slider('배경음악', 'bgm'),
      slider('효과음', 'sfx'),
      slider('환경음', 'amb'),
      mute,
      section('화면'),
      big,
      calm,
      keys,
      ...(openPassword ? [section('계정'), pw] : []),
      note,
      close,
    );

    audio.onChange(() => {
      box.checked = audio.settings.muted;
      this.label();
    });
    window.addEventListener('keydown', (e) => {
      if (isField(e.target) || e.repeat) return;
      if (e.key === 'm' || e.key === 'M' || e.key === 'ㅡ')
        audio.set({ muted: !audio.settings.muted });
    });
    this.label();
    document.body.append(this.button, this.root);
  }

  private label() {
    this.button.textContent = audio.settings.muted ? '설정 · 소리 꺼짐' : '설정';
    this.button.setAttribute('aria-pressed', String(!this.root.hidden));
  }

  toggle(open = this.root.hidden) {
    this.root.hidden = !open;
    this.label();
  }
}
