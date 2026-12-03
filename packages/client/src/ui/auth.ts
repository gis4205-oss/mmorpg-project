// 로그인·회원가입·캐릭터 만들기 화면 (HTML). 게임(Phaser)은 로그인이 끝난 뒤에 시작
import {
  ISLAND_MOODS,
  ISLAND_REROLLS,
  LOOK_COUNT,
  islandChoices,
  islandLayout,
  PASSWORD_MIN,
  characterNameError,
  passwordError,
  usernameError,
  type SessionInfo,
} from '@mmo/shared';
import { ApiRequestError, api, saveToken, savedToken } from '../api.ts';
import { islandPreview } from './islandPreview.ts';
import './auth.css';

type Mode = 'login' | 'signup';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function panel(title: string): { root: HTMLElement; body: HTMLElement } {
  const body = el('div', { className: 'auth-body' });
  const root = el('div', { className: 'auth-screen' }, [
    el('div', { className: 'auth-panel' }, [el('h1', { textContent: title }), body]),
  ]);
  document.body.append(root);
  return { root, body };
}

function field(label: string, input: HTMLInputElement) {
  return el('label', { className: 'auth-field' }, [el('span', { textContent: label }), input]);
}

/** 아이디·비밀번호 입력 → 로그인 또는 가입. 성공하면 세션 */
function credentialsForm(): Promise<SessionInfo> {
  return new Promise((resolve) => {
    const { root, body } = panel('Project Meadow');
    let mode: Mode = 'login';

    const username = el('input', { name: 'username', autocomplete: 'username', maxLength: 16 });
    const password = el('input', { name: 'password', type: 'password', maxLength: 128 });
    const error = el('p', { className: 'auth-error', role: 'alert' });
    const hint = el('p', { className: 'auth-hint' });
    const submit = el('button', { type: 'submit', className: 'auth-primary' });
    const toggle = el('button', { type: 'button', className: 'auth-link' });
    const form = el('form', {}, [
      field('아이디', username),
      field('비밀번호', password),
      hint,
      error,
      submit,
      toggle,
    ]);
    body.append(form);

    const render = () => {
      submit.textContent = mode === 'login' ? '로그인' : '가입하기';
      toggle.textContent =
        mode === 'login' ? '처음이신가요? 가입하기' : '이미 계정이 있어요. 로그인';
      password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
      hint.textContent =
        mode === 'signup' ? `아이디 4~16자 영문·숫자, 비밀번호 ${PASSWORD_MIN}자 이상` : '';
      error.textContent = '';
    };
    toggle.addEventListener('click', () => {
      mode = mode === 'login' ? 'signup' : 'login';
      render();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const check =
        mode === 'signup' ? (usernameError(username.value) ?? passwordError(password.value)) : null;
      if (check) {
        error.textContent = check;
        return;
      }
      submit.disabled = true;
      error.textContent = '';
      try {
        const session =
          mode === 'login'
            ? await api.login(username.value, password.value)
            : await api.signup(username.value, password.value);
        root.remove();
        resolve(session);
      } catch (err) {
        error.textContent = err instanceof Error ? err.message : String(err);
        password.select();
      } finally {
        submit.disabled = false;
      }
    });

    render();
    username.focus();
  });
}

/** 외형 미리보기: player.png에서 해당 외형의 정면 서 있는 그림 */
function lookPreview(look: number, sheet: HTMLImageElement): HTMLCanvasElement {
  const c = el('canvas', { width: 16, height: 16, className: 'auth-look-canvas' });
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const draw = () => ctx.drawImage(sheet, 0, look * 4 * 16, 16, 16, 0, 0, 16, 16);
  if (sheet.complete) draw();
  else sheet.addEventListener('load', draw, { once: true });
  return c;
}

/** 이름·외형 고르기 → 섬 고르기 → 캐릭터 만들기 */
function characterForm(session: SessionInfo): Promise<SessionInfo> {
  return new Promise((resolve) => {
    const { root, body } = panel('캐릭터 만들기');
    const title = root.querySelector('h1')!;
    const panelEl = root.querySelector('.auth-panel')!;
    const sheet = el('img', { src: 'assets/player.png' });
    let look = 0;

    // ── 1. 이름·외형 ──
    const name = el('input', { name: 'name', maxLength: 12, autocomplete: 'off' });
    const looks = el('div', { className: 'auth-looks', role: 'radiogroup' });
    const buttons = Array.from({ length: LOOK_COUNT }, (_, i) => {
      const b = el('button', { type: 'button', className: 'auth-look' }, [lookPreview(i, sheet)]);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', `외형 ${i + 1}`);
      b.addEventListener('click', () => {
        look = i;
        buttons.forEach((x, j) => x.setAttribute('aria-checked', String(j === i)));
      });
      return b;
    });
    buttons[0]!.setAttribute('aria-checked', 'true');
    looks.append(...buttons);

    const error = el('p', { className: 'auth-error', role: 'alert' });
    const next = el('button', {
      type: 'submit',
      className: 'auth-primary',
      textContent: '다음: 섬 고르기',
    });
    const form = el('form', {}, [
      field('이름 (2~12자 한글·영문·숫자)', name),
      el('span', { className: 'auth-label', textContent: '외형' }),
      looks,
      error,
      next,
    ]);

    // ── 2. 섬 고르기 ──
    const picker = islandPicker({
      back: () => showStep(1),
      submit: async (island) => {
        try {
          const character = await api.createCharacter(
            session.token,
            name.value.trim(),
            look,
            island,
          );
          root.remove();
          resolve({ ...session, character });
          return null;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          // 이름 문제(중복 등)는 앞 화면에서 고치게
          if (msg.includes('이름')) {
            showStep(1);
            error.textContent = msg;
            name.focus();
            return null;
          }
          return msg;
        }
      },
    });

    const showStep = (step: 1 | 2) => {
      form.hidden = step !== 1;
      picker.root.hidden = step !== 2;
      panelEl.classList.toggle('auth-panel-wide', step === 2);
      title.textContent = step === 1 ? '캐릭터 만들기' : '내 섬 고르기';
      if (step === 2) picker.focus();
    };
    body.append(form, picker.root);
    showStep(1);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const check = characterNameError(name.value);
      error.textContent = check ?? '';
      if (!check) showStep(2);
    });
    name.focus();
  });
}

/**
 * 섬 고르기: 후보 ISLAND_CHOICES개(작은 지도 + 섬 이름), 다시 뽑기 ISLAND_REROLLS번.
 * submit이 오류 문구를 돌려주면 화면에 보여 줌
 */
function islandPicker(opts: {
  back: () => void;
  submit: (seed: string) => Promise<string | null>;
}) {
  let seeds = islandChoices();
  let chosen = 0;
  let rerolls = ISLAND_REROLLS;

  const hint = el('p', {
    className: 'auth-hint',
    textContent: '한 번 고르면 바꿀 수 없어요. 마을·숲·바다는 모두 함께 써요.',
  });
  const grid = el('div', { className: 'auth-islands', role: 'radiogroup' });
  grid.setAttribute('aria-label', '섬 후보');
  const reroll = el('button', { type: 'button', className: 'auth-secondary' });
  const back = el('button', { type: 'button', className: 'auth-secondary', textContent: '뒤로' });
  const error = el('p', { className: 'auth-error', role: 'alert' });
  const go = el('button', { type: 'submit', className: 'auth-primary' });
  const root = el('form', {}, [
    hint,
    grid,
    el('div', { className: 'auth-row' }, [back, reroll]),
    error,
    go,
  ]);

  const cards: HTMLButtonElement[] = [];
  const select = (i: number) => {
    chosen = i;
    cards.forEach((c, j) => {
      c.setAttribute('aria-checked', String(j === i));
      c.tabIndex = j === i ? 0 : -1;
    });
    go.textContent = `${islandLayout(seeds[i]).name}으로 출발`;
  };
  const draw = () => {
    grid.replaceChildren();
    cards.length = 0;
    seeds.forEach((seed, i) => {
      const layout = islandLayout(seed);
      const pic = islandPreview(layout.map, 3);
      pic.className = 'auth-island-map';
      const card = el('button', { type: 'button', className: 'auth-island' }, [
        pic,
        el('strong', { textContent: layout.name }),
        el('span', { textContent: ISLAND_MOODS[layout.mood].desc }),
      ]);
      card.setAttribute('role', 'radio');
      card.addEventListener('click', () => select(i));
      // 방향키로 후보 옮기기 (2열)
      card.addEventListener('keydown', (e) => {
        const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 } as const)[
          e.key as 'ArrowRight'
        ] as number | undefined;
        if (step === undefined) return;
        e.preventDefault();
        const n = (i + step + seeds.length) % seeds.length;
        select(n);
        cards[n]!.focus();
      });
      cards.push(card);
      grid.append(card);
    });
    select(0);
    reroll.textContent = `다시 뽑기 ${rerolls}/${ISLAND_REROLLS}`;
    reroll.setAttribute('aria-label', `다시 뽑기, ${rerolls}번 남음`);
    reroll.disabled = rerolls <= 0;
  };
  draw();

  reroll.addEventListener('click', () => {
    if (rerolls <= 0) return;
    rerolls--;
    seeds = islandChoices();
    error.textContent = '';
    draw();
    cards[0]!.focus();
  });
  back.addEventListener('click', opts.back);
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    go.disabled = true;
    error.textContent = '';
    try {
      const msg = await opts.submit(seeds[chosen]!);
      if (msg) error.textContent = msg;
    } finally {
      go.disabled = false;
    }
  });

  return { root, focus: () => cards[chosen]?.focus() };
}

/**
 * 저장된 토큰이 있으면 그대로, 없거나 만료되었으면 로그인 화면.
 * 캐릭터가 없으면 캐릭터 만들기까지 마친 세션을 돌려줌.
 */
export async function authenticate(): Promise<
  SessionInfo & { character: NonNullable<SessionInfo['character']> }
> {
  let session: SessionInfo | null = null;
  const token = savedToken();
  if (token) {
    try {
      session = await api.me(token);
    } catch (err) {
      if (!(err instanceof ApiRequestError) || err.status !== 401) {
        await showMessage(err instanceof Error ? err.message : String(err), '다시 시도');
        return authenticate();
      }
      saveToken(null);
    }
  }
  session ??= await credentialsForm();
  saveToken(session.token);
  if (!session.character) session = await characterForm(session);
  return session as SessionInfo & { character: NonNullable<SessionInfo['character']> };
}

export function logout() {
  saveToken(null);
  location.reload();
}

/** 화면 가운데 안내 + 버튼 하나. 버튼을 누르면 끝남 */
export function showMessage(message: string, button = '확인'): Promise<void> {
  return new Promise((resolve) => {
    const { root, body } = panel('알림');
    const ok = el('button', { type: 'button', className: 'auth-primary', textContent: button });
    ok.addEventListener('click', () => {
      root.remove();
      resolve();
    });
    body.append(el('p', { className: 'auth-message', textContent: message }), ok);
    ok.focus();
  });
}
