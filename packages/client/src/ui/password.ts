// 비밀번호 바꾸기 창 (소리·설정 창의 단추에서). 지금 비밀번호 + 새 비밀번호 두 번.
// 바꾸면 다른 기기는 다음에 맵을 옮기거나 다시 접속할 때 로그아웃, 이 기기는 새 토큰으로 이어서
import { PASSWORD_MAX, PASSWORD_MIN, passwordError, type SessionInfo } from '@mmo/shared';
import { ApiRequestError, api, saveToken } from '../api.ts';
import { registerPanel } from './panelStack.ts';
import './password.css';

export class PasswordPanel {
  private root: HTMLElement;

  constructor(private session: SessionInfo) {
    this.root = document.createElement('form');
    this.root.className = 'pw-panel';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '비밀번호 바꾸기');
    this.root.hidden = true;
    registerPanel(this.root, () => this.close());
    document.body.append(this.root);
  }

  open() {
    const field = (label: string, autocomplete: string) => {
      const input = Object.assign(document.createElement('input'), {
        type: 'password',
        autocomplete,
        minLength: PASSWORD_MIN,
        maxLength: PASSWORD_MAX,
        required: true,
      });
      const row = Object.assign(document.createElement('label'), { className: 'pw-row' });
      row.append(Object.assign(document.createElement('span'), { textContent: label }), input);
      return { row, input };
    };
    const cur = field('지금 비밀번호', 'current-password');
    const next = field(`새 비밀번호 (${PASSWORD_MIN}자 이상)`, 'new-password');
    const again = field('새 비밀번호 한 번 더', 'new-password');
    const msg = Object.assign(document.createElement('p'), { className: 'pw-msg' });
    const submit = Object.assign(document.createElement('button'), {
      type: 'submit',
      textContent: '바꾸기',
    });
    const cancel = Object.assign(document.createElement('button'), {
      type: 'button',
      textContent: '닫기',
    });
    cancel.addEventListener('click', () => this.close());
    const buttons = Object.assign(document.createElement('div'), { className: 'pw-buttons' });
    buttons.append(cancel, submit);
    const title = Object.assign(document.createElement('strong'), {
      textContent: '비밀번호 바꾸기',
    });
    this.root.replaceChildren(title, cur.row, next.row, again.row, msg, buttons);
    this.root.onsubmit = async (e) => {
      e.preventDefault();
      const err =
        passwordError(next.input.value) ??
        (next.input.value !== again.input.value ? '새 비밀번호 두 칸이 달라요.' : null);
      if (err) {
        msg.textContent = err;
        return;
      }
      submit.disabled = true;
      msg.textContent = '바꾸는 중…';
      try {
        const fresh = await api.changePassword(
          this.session.token,
          cur.input.value,
          next.input.value,
        );
        // 이 기기는 새 토큰으로 계속 (다음 맵 이동·새로고침부터 씀)
        this.session.token = fresh.token;
        saveToken(fresh.token);
        msg.textContent = '바꿨어요. 다른 기기는 로그아웃돼요.';
        for (const f of [cur, next, again]) f.input.value = '';
        setTimeout(() => this.close(), 1500);
      } catch (e2) {
        msg.textContent =
          e2 instanceof ApiRequestError ? e2.message : '바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.';
      } finally {
        submit.disabled = false;
      }
    };
    // 글을 쓰는 동안 게임 단축키가 먹지 않게
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation();
    });
    this.root.hidden = false;
    cur.input.focus();
  }

  close() {
    this.root.hidden = true;
    this.root.replaceChildren();
  }
}
