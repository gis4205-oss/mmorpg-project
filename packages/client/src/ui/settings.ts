// 설정 창: 소리(음량·끄기 M) · 화면(글자 크게·움직임 줄이기) · 키 안내 · 계정(비밀번호).
// 맵을 옮겨도 그대로 (main.ts에서 한 번 만듦)
import { audio } from '../audio/engine.ts';
import './settings.css';
import { TOUCH_KEYS, padKeyCell, pcKeys } from './keyGuide.ts';
import { PAD_KEYS, isPadActive } from './gamepad.ts';
import { BIND_LABEL, keyBinds, keyLabel, type BindAction } from './keyBinds.ts';
import { isTouchDevice, keyHint } from './touch.ts';
import { registerPanel } from './panelStack.ts';
import { motion } from './motion.ts';
import {
  minimapPrefs,
  MINIMAP_MODE_LABEL,
  OPACITY_MAX,
  OPACITY_MIN,
  type MinimapMode,
} from './minimapPrefs.ts';
import { textSize } from './textSize.ts';
import { firstStepsPref } from './firstSteps.ts';
import { SCENE_FX_LABEL, sceneFxPrefs } from './sceneFxPrefs.ts';

const isField = (el: EventTarget | null) =>
  el instanceof HTMLElement && !!el.closest('input, textarea, select');

export class SettingsUI {
  private button: HTMLButtonElement;
  private root: HTMLDivElement;
  /** 키 안내 표를 다시 그림 (창을 열 때마다: 패드를 쓰는 중이면 패드 표가 먼저) */
  private redrawKeys?: () => void;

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
    const drawTable = () => {
      table.replaceChildren();
      const group = (title: string, rows: readonly (readonly [string, string])[], pad = false) => {
        const head = Object.assign(document.createElement('dt'), {
          className: 'keys-group',
          textContent: title,
        });
        table.append(head);
        for (const [k, v] of rows) {
          const dt = document.createElement('dt');
          if (pad) dt.append(padKeyCell(k));
          else dt.textContent = k;
          const dd = Object.assign(document.createElement('dd'), { textContent: v });
          table.append(dt, dd);
        }
      };
      if (isTouchDevice()) return group('휴대폰', TOUCH_KEYS);
      // 패드를 쓰는 중이면 패드 표를 먼저
      const pc = () => group('키보드', pcKeys());
      const pad = () => group('게임패드', PAD_KEYS, true);
      if (isPadActive()) {
        pad();
        pc();
      } else {
        pc();
        pad();
      }
    };
    drawTable();
    keys.append(summary);
    if (!isTouchDevice()) keys.append(this.rebindRows());
    keys.append(table);
    keyBinds.onChange(drawTable);
    this.redrawKeys = drawTable;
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
    mute.append(box, document.createTextNode(` ${keyHint('소리 끄기', 'M')}`));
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
    // 처음 온 사람 안내 (ui/firstSteps.ts): 화면 위 "첫 걸음" 줄
    const first = Object.assign(document.createElement('label'), { className: 'sound-mute' });
    const firstBox = Object.assign(document.createElement('input'), {
      type: 'checkbox',
      checked: !firstStepsPref.hidden,
    });
    firstBox.addEventListener('change', () => firstStepsPref.set(!firstBox.checked));
    first.append(firstBox, document.createTextNode(' 첫 걸음 안내 (처음 온 사람에게 다음 할 일)'));
    // 장면 효과: 위아래 흐림·불빛 번짐·시간대 색감 (world/sceneFx.ts)
    const fxRow = Object.assign(document.createElement('label'), { className: 'sound-row' });
    const fxMode = document.createElement('select');
    fxMode.setAttribute('aria-label', '장면 효과');
    for (const m of ['full', 'light', 'off'] as const)
      fxMode.append(new Option(SCENE_FX_LABEL[m], m));
    fxMode.value = sceneFxPrefs.mode;
    fxMode.addEventListener('change', () =>
      sceneFxPrefs.set(fxMode.value as 'full' | 'light' | 'off'),
    );
    fxRow.append(
      Object.assign(document.createElement('span'), { textContent: '장면 효과' }),
      fxMode,
    );
    // 지도 (N): 모양과 투명도 (scenes/hudMinimap.ts)
    const mapRow = Object.assign(document.createElement('label'), { className: 'sound-row' });
    const mapMode = document.createElement('select');
    mapMode.setAttribute('aria-label', '지도 모양');
    for (const m of ['corner', 'overlay', 'off'] as const)
      mapMode.append(new Option(MINIMAP_MODE_LABEL[m], m));
    mapMode.addEventListener('change', () =>
      minimapPrefs.set({ mode: mapMode.value as MinimapMode }),
    );
    mapRow.append(
      Object.assign(document.createElement('span'), { textContent: keyHint('지도', 'N') }),
      mapMode,
    );
    const alphaRow = Object.assign(document.createElement('label'), { className: 'sound-row' });
    const alpha = Object.assign(document.createElement('input'), {
      type: 'range',
      min: String(Math.round(OPACITY_MIN * 100)),
      max: String(Math.round(OPACITY_MAX * 100)),
      step: '5',
    });
    const alphaValue = Object.assign(document.createElement('span'), {
      className: 'sound-value',
    });
    alpha.addEventListener('input', () => {
      minimapPrefs.set({ opacity: Number(alpha.value) / 100 });
      alphaValue.textContent = alpha.value;
    });
    const syncMap = () => {
      mapMode.value = minimapPrefs.mode;
      alpha.value = String(Math.round(minimapPrefs.opacity * 100));
      alphaValue.textContent = alpha.value;
    };
    syncMap();
    minimapPrefs.onChange(syncMap);
    alphaRow.append(
      Object.assign(document.createElement('span'), { textContent: '진하기' }),
      alpha,
      alphaValue,
    );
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
      first,
      fxRow,
      mapRow,
      alphaRow,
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

  /** 키 바꾸기: 행동마다 지금 키 단추 → 누르고 새 키 (Esc 그만두기), 기본 키로 */
  private rebindRows() {
    const box = document.createElement('div');
    box.className = 'settings-rebind';
    const msg = Object.assign(document.createElement('p'), { className: 'sound-note' });
    msg.textContent = '단추를 누르고 새 키를 누르면 바뀌어요. 방향키는 늘 걷기.';
    const reset = Object.assign(document.createElement('button'), {
      type: 'button',
      textContent: '기본 키로',
    });
    const buttons = new Map<BindAction, HTMLButtonElement>();
    let waiting: { action: BindAction; stop: () => void } | null = null;
    const draw = () => {
      for (const [a, b] of buttons) b.textContent = keyBinds.label(a);
    };
    // 알림 글은 방금 바꾼 줄 바로 아래로 옮겨 보여 줌 (목록 아래에 두면 스크롤 밖이라 안 보이던 것)
    const say = (text: string, row: HTMLElement | null, error = false) => {
      msg.textContent = text;
      msg.classList.toggle('error', error);
      if (row) row.after(msg);
      else reset.before(msg);
      msg.scrollIntoView?.({ block: 'nearest' });
    };
    const stopWaiting = () => {
      waiting?.stop();
      waiting = null;
      keyBinds.setCapturing(false);
      draw();
    };
    for (const action of Object.keys(BIND_LABEL) as BindAction[]) {
      const row = Object.assign(document.createElement('div'), { className: 'sound-row' });
      const b = Object.assign(document.createElement('button'), { type: 'button' });
      b.setAttribute('aria-label', `${BIND_LABEL[action]} 키 바꾸기`);
      b.addEventListener('click', () => {
        stopWaiting();
        b.textContent = '키를 누르세요…';
        keyBinds.setCapturing(true);
        const onKey = (e: KeyboardEvent) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (e.code === 'Escape') {
            say('그대로 두었어요.', row);
            return stopWaiting();
          }
          const before = Object.fromEntries(
            (Object.keys(BIND_LABEL) as BindAction[]).map((a) => [a, keyBinds.label(a)]),
          );
          const err = keyBinds.set(action, e.code);
          // 다른 행동이 쓰던 키면 서로 바뀜 → 그쪽도 알려 줌
          const swapped = (Object.keys(BIND_LABEL) as BindAction[]).find(
            (a) => a !== action && keyBinds.label(a) !== before[a],
          );
          say(
            err ??
              `${BIND_LABEL[action]}: ${keyLabel(e.code)} 키로 바꿨어요.${swapped ? ` ${BIND_LABEL[swapped]} 키는 ${keyBinds.label(swapped)} 키로 바뀌었어요.` : ''}`,
            row,
            !!err,
          );
          stopWaiting();
        };
        // 다른 단축키(가방 I·소리 M·창 닫기 Esc …)보다 먼저 받음
        window.addEventListener('keydown', onKey, { capture: true, once: true });
        waiting = {
          action,
          stop: () => window.removeEventListener('keydown', onKey, { capture: true }),
        };
      });
      buttons.set(action, b);
      row.append(
        Object.assign(document.createElement('span'), { textContent: BIND_LABEL[action] }),
        b,
      );
      box.append(row);
    }
    reset.addEventListener('click', () => {
      stopWaiting();
      keyBinds.reset();
      say('기본 키(WASD·Space·E·R·Q)로 돌렸어요.', null);
    });
    keyBinds.onChange(draw);
    draw();
    // 창을 닫으면 기다리던 키 바꾸기도 그만
    this.onClose = stopWaiting;
    box.prepend(msg);
    box.append(reset);
    return box;
  }

  private onClose: () => void = () => {};

  private label() {
    this.button.textContent = audio.settings.muted ? '설정 · 소리 꺼짐' : '설정';
    this.button.setAttribute('aria-pressed', String(!this.root.hidden));
  }

  toggle(open = this.root.hidden) {
    if (!open) this.onClose();
    else this.redrawKeys?.();
    this.root.hidden = !open;
    this.label();
  }
}
