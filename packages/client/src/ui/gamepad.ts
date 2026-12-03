// 게임패드 (브라우저 Gamepad API, 표준 배치 — 엑스박스·플스 패드):
// 왼쪽 스틱·십자키 걷기 · A 사용 · X 말 걸기 · B 창 닫기 · Y 가방 · LB/RB 툴바 칸 · LT 가구 돌리기 · RT 꾸미기 밀기.
// 사용·말 걸기·돌리기·밀기는 키 바꾸기(ui/keyBinds.ts)와 같은 행동으로 들어감
import { keyBinds, type BindAction } from './keyBinds.ts';
import { pressEscape } from './panelStack.ts';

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

const NONE: PadMove = { up: false, down: false, left: false, right: false };
let prev = new Set<number>();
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
  // 글을 쓰는 중이면 패드는 쉼
  const typing = !!(document.activeElement as HTMLElement | null)?.closest?.(
    'input, textarea, select, [contenteditable]',
  );
  const now = new Set<number>();
  if (!typing) for (let i = 0; i < pad.buttons.length; i++) if (pressedBtn(pad, i)) now.add(i);
  const edge = (i: number) => now.has(i) && !prev.has(i);
  for (const [b, a] of ACTION_BUTTONS) keyBinds.pad(a, now.has(b));
  if (edge(BTN.B)) pressEscape();
  if (edge(BTN.Y)) hooks.bag();
  if (edge(BTN.LB)) hooks.slot(-1);
  if (edge(BTN.RB)) hooks.slot(1);
  prev = now;
  if (typing) return NONE;
  const stick = stickMove(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
  return {
    up: stick.up || now.has(BTN.UP),
    down: stick.down || now.has(BTN.DOWN),
    left: stick.left || now.has(BTN.LEFT),
    right: stick.right || now.has(BTN.RIGHT),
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
  ['Y', '가방'],
  ['LB / RB', '툴바 칸 옮기기'],
  ['LT / RT', '가구 돌리기 / 꾸미기 밀기'],
];
