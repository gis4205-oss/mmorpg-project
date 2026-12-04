// 게임패드 (브라우저 Gamepad API, 표준 배치 — 엑스박스·플스 패드):
// 창이 열려 있으면 십자키·스틱으로 창 안을 고르고 A로 누름 (B 닫기).
// 왼쪽 스틱·십자키 걷기 · A 사용 · X 말 걸기 · B 창 닫기 · Y 가방 · LB/RB 툴바 칸 · LT 가구 돌리기 · RT 꾸미기 밀기 · 보기 지도.
// 사용·말 걸기·돌리기·밀기는 키 바꾸기(ui/keyBinds.ts)와 같은 행동으로 들어감
import { keyBinds, type BindAction } from './keyBinds.ts';
import { pressEscape, topPanel } from './panelStack.ts';
import { motion } from './motion.ts';
import { minimapPrefs } from './minimapPrefs.ts';

/** 스틱이 이만큼 기울어야 걸음 (스틱이 조금 쏠려 있어도 가만히 있게) */
export const STICK_DEADZONE = 0.35;

const BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  /** 보기(View)·Select·공유 버튼 */
  BACK: 8,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
};
/** 버튼 → 키 바꾸기 행동 (누르고 있는 동안도 셈: 낚시 게이지) */
const ACTION_BUTTONS: [number, BindAction][] = [
  [BTN.A, 'use'],
  [BTN.X, 'talk'],
  [BTN.LT, 'turn'],
  [BTN.RT, 'push'],
];

export interface PadMove {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface PadHooks {
  /** Y: 가방 열기·닫기 */
  bag: () => void;
  /** LB/RB: 툴바 칸 -1 / +1 */
  slot: (step: -1 | 1) => void;
}

const pressedBtn = (pad: Gamepad, i: number) => {
  const b = pad.buttons[i];
  return !!b && (b.pressed || b.value > 0.5);
};

/** 스틱 기울기 → 네 방향 (데드존 안이면 없음) */
export function stickMove(x: number, y: number, dead = STICK_DEADZONE): PadMove {
  if (Math.hypot(x, y) < dead) return { up: false, down: false, left: false, right: false };
  // 대각선은 두 방향 모두 (기울기가 한쪽으로 많이 쏠리면 한 방향만)
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  return {
    up: y < 0 && ay > ax * 0.4,
    down: y > 0 && ay > ax * 0.4,
    left: x < 0 && ax > ay * 0.4,
    right: x > 0 && ax > ay * 0.4,
  };
}

/** 창 안에서 고를 수 있는 것 (단추·입력칸·가방 칸 등) */
const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"]), .inv-slot';

const shown = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && !el.closest('[hidden]');
};

/** 창 안에서 dir 쪽으로 가장 가까운 것 (가운데 기준, 옆으로 벗어난 만큼 더 멀게 침) */
export function nearestInDirection<
  T extends { rect: { x: number; y: number; w: number; h: number } },
>(from: T['rect'], items: T[], dir: 'up' | 'down' | 'left' | 'right'): T | null {
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  let best: T | null = null;
  let bestScore = Infinity;
  for (const it of items) {
    const x = it.rect.x + it.rect.w / 2;
    const y = it.rect.y + it.rect.h / 2;
    const dx = x - cx;
    const dy = y - cy;
    const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
    const side = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    if (along <= 1) continue;
    // 같은 줄(왼쪽·오른쪽)·같은 칸(위·아래)에 겹치는 것을 먼저
    const overlap =
      dir === 'up' || dir === 'down'
        ? it.rect.x < from.x + from.w && from.x < it.rect.x + it.rect.w
        : it.rect.y < from.y + from.h && from.y < it.rect.y + it.rect.h;
    const score = along + side * 2 + (overlap ? 0 : 1000);
    if (score < bestScore) {
      bestScore = score;
      best = it;
    }
  }
  return best;
}

/** 글을 쓰는 칸 (패드로 지나가기만 해서는 들어가지 않음 — 들어가면 패드가 쉬어서 못 빠져나오던 것) */
export const isTextField = (el: Element | null): boolean =>
  !!el?.matches?.(
    'textarea, select, [contenteditable], input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range])',
  );

let focused: HTMLElement | null = null;
function setFocus(el: HTMLElement | null) {
  focused?.classList.remove('pad-focus');
  focused = el;
  if (!el) return;
  el.classList.add('pad-focus');
  // 단추는 진짜 포커스도 (화면 읽기·Enter), 글 칸은 표시만 — A를 눌러야 들어감
  if (el.matches('button, select, summary, [tabindex], input') && !isTextField(el))
    el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest' });
}

/** 창이 열려 있으면: 십자키·스틱으로 고르고 A로 누름, B로 닫기 */
function menuStep(
  panel: HTMLElement,
  dir: 'up' | 'down' | 'left' | 'right' | null,
  press: boolean,
) {
  const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(shown);
  if (!items.length) return;
  if (!focused || !panel.contains(focused) || !shown(focused)) setFocus(items[0]!);
  else if (dir) {
    const rect = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    };
    const next = nearestInDirection(
      rect(focused),
      items.filter((el) => el !== focused).map((el) => ({ el, rect: rect(el) })),
      dir,
    );
    if (next) setFocus(next.el);
  }
  if (press && focused) {
    // 글 칸은 A로 들어감 (키보드로 씀, B로 나옴)
    if (isTextField(focused)) focused.focus({ preventScroll: true });
    else focused.click();
  }
}

/** 십자키·스틱을 누르고 있으면 처음 0.3초 뒤부터 0.12초마다 한 칸씩 */
let held: { dir: string; next: number } | null = null;
function repeatDir(dir: 'up' | 'down' | 'left' | 'right' | null, now: number) {
  if (!dir) {
    held = null;
    return null;
  }
  if (!held || held.dir !== dir) {
    held = { dir, next: now + 300 };
    return dir;
  }
  if (now >= held.next) {
    held.next = now + 120;
    return dir;
  }
  return null;
}

/** 마지막으로 쓴 것이 패드인지 (안내 글자를 패드 버튼으로, 진동은 이때만). 키보드를 누르면 false */
let padActive = false;
if (typeof window !== 'undefined')
  window.addEventListener('keydown', () => {
    padActive = false;
  });
export const isPadActive = () => padActive;

const PAD_LABEL: Partial<Record<BindAction, string>> = {
  use: 'A',
  talk: 'X',
  turn: 'LT',
  push: 'RT',
};
/** 머리 위 안내에 쓸 버튼 이름: 패드를 쓰는 중이면 패드 버튼, 아니면 (바꾼) 키 */
export const promptLabel = (action: BindAction) =>
  (padActive && PAD_LABEL[action]) || keyBinds.label(action);

let lastPad: Gamepad | null = null;
/** 짧은 진동 (패드를 쓰는 중이고 진동을 지원할 때만, 움직임 줄이기면 안 함) */
export function rumble(strong: number, weak: number, ms: number) {
  if (!padActive || !lastPad || motion.reduced) return;
  const act = (
    lastPad as Gamepad & {
      vibrationActuator?: { playEffect?: (type: string, p: object) => Promise<unknown> };
    }
  ).vibrationActuator;
  act
    ?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })
    ?.catch(() => {});
}

const NONE: PadMove = { up: false, down: false, left: false, right: false };
let prev = new Set<number>();
/** 글 칸에서 누른 채 나온 버튼 (뗄 때까지 행동으로 보내지 않음) */
let muted = new Set<number>();
let announced = false;

/** 매 프레임 (WorldScene.update): 버튼을 행동으로 보내고 걷는 방향을 돌려줌 */
export function pollGamepad(hooks: PadHooks): PadMove {
  const pads =
    typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = [...pads].find((p): p is Gamepad => !!p && p.connected);
  if (!pad) {
    if (prev.size) for (const [, a] of ACTION_BUTTONS) keyBinds.pad(a, false);
    prev = new Set();
    return NONE;
  }
  if (!announced) {
    announced = true;
    onConnect?.();
  }
  // 글을 쓰는 중이면 패드는 쉼 — 단 B는 글 칸에서 나옴 (패드만으로도 빠져나올 수 있게)
  const active = document.activeElement as HTMLElement | null;
  // 체크박스·라디오·단추는 글 칸이 아님 (패드로 골라 A로 누를 수 있게)
  const typing = isTextField(active);
  const now = new Set<number>();
  for (let i = 0; i < pad.buttons.length; i++) if (pressedBtn(pad, i)) now.add(i);
  for (const b of muted) if (!now.has(b)) muted.delete(b);
  if (typing) {
    if (now.has(BTN.B) && !prev.has(BTN.B)) active?.blur();
    for (const [, a] of ACTION_BUTTONS) keyBinds.pad(a, false);
    // 글 칸에서 누르고 있던 버튼은 나온 뒤 한 번 뗄 때까지 쉼 (새로 누른 것으로 셈되지 않게)
    prev = now;
    muted = new Set(now);
    lastPad = pad;
    return NONE;
  }
  lastPad = pad;
  if (now.size || Math.hypot(pad.axes[0] ?? 0, pad.axes[1] ?? 0) > STICK_DEADZONE) padActive = true;
  const edge = (i: number) => now.has(i) && !prev.has(i);
  const stick = stickMove(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 0.5);
  // 창이 열려 있으면 창 안을 움직임 (걷기·사용은 쉼)
  const panel = topPanel();
  if (panel) {
    for (const [, a] of ACTION_BUTTONS) keyBinds.pad(a, false);
    const dir =
      now.has(BTN.UP) || stick.up
        ? 'up'
        : now.has(BTN.DOWN) || stick.down
          ? 'down'
          : now.has(BTN.LEFT) || stick.left
            ? 'left'
            : now.has(BTN.RIGHT) || stick.right
              ? 'right'
              : null;
    menuStep(panel, repeatDir(dir, performance.now()), edge(BTN.A));
    if (edge(BTN.B)) pressEscape();
    if (edge(BTN.Y)) hooks.bag();
    prev = now;
    return NONE;
  }
  setFocus(null);
  held = null;
  for (const [b, a] of ACTION_BUTTONS) keyBinds.pad(a, now.has(b) && !muted.has(b));
  if (edge(BTN.B)) pressEscape();
  if (edge(BTN.Y)) hooks.bag();
  if (edge(BTN.LB)) hooks.slot(-1);
  if (edge(BTN.RB)) hooks.slot(1);
  if (edge(BTN.BACK)) minimapPrefs.cycle();
  prev = now;
  const walk = stickMove(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
  return {
    up: walk.up || now.has(BTN.UP),
    down: walk.down || now.has(BTN.DOWN),
    left: walk.left || now.has(BTN.LEFT),
    right: walk.right || now.has(BTN.RIGHT),
  };
}

let onConnect: (() => void) | null = null;
/** 처음 패드를 찾았을 때 한 번 (안내 글) */
export function onGamepadFirstSeen(fn: () => void) {
  onConnect = fn;
}

/** 키 안내에 넣을 패드 버튼 */
export const PAD_KEYS: readonly (readonly [string, string])[] = [
  ['왼쪽 스틱·십자키', '걷기'],
  ['A', '사용'],
  ['X', '말 걸기·열기'],
  ['B', '맨 위 창 닫기'],
  ['창 안에서', '십자키·스틱으로 고르고 A로 누르기'],
  ['Y', '가방'],
  ['LB / RB', '툴바 칸 옮기기'],
  ['LT / RT', '가구 돌리기 / 꾸미기 밀기'],
  ['보기(View·Select) 버튼', '지도: 작게 → 크게 → 끔'],
];
