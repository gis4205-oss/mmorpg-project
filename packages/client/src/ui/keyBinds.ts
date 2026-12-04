// 키 바꾸기 (설정 창 "키 안내"): 걷기·사용·말 걸기·가구 돌리기·밀기 키를 이 브라우저에 저장.
// 키보드 배치(한글 입력 중이어도)와 상관없이 자판 위치(KeyboardEvent.code)로 셈. 방향키는 늘 걷기
const KEY = 'mmo.keys';

export type BindAction = 'up' | 'down' | 'left' | 'right' | 'use' | 'talk' | 'turn' | 'push';

export const BIND_LABEL: Record<BindAction, string> = {
  up: '위로 걷기',
  down: '아래로 걷기',
  left: '왼쪽으로 걷기',
  right: '오른쪽으로 걷기',
  use: '사용 (도구·줍기·먹이·흔들기)',
  talk: '말 걸기·열기',
  turn: '가구 돌리기',
  push: '꾸미기 밀기',
};

export const DEFAULT_BINDS: Readonly<Record<BindAction, string>> = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  use: 'Space',
  talk: 'KeyE',
  turn: 'KeyR',
  push: 'KeyQ',
};

/** 다른 단축키가 이미 쓰는 키 (바꿀 수 없음): [code, 이름] */
const RESERVED: Readonly<Record<string, string>> = {
  KeyI: '가방',
  KeyK: '숙련도',
  KeyO: '옷장',
  KeyB: '도감',
  KeyF: '친구',
  KeyH: '도움말',
  KeyN: '지도',
  KeyP: '사진',
  KeyM: '소리',
  Enter: '채팅',
  NumpadEnter: '채팅',
  Tab: '채팅 범위',
  Escape: '창 닫기',
  F8: '의견 보내기',
  Slash: '채팅',
  ArrowUp: '걷기',
  ArrowDown: '걷기',
  ArrowLeft: '걷기',
  ArrowRight: '걷기',
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`Digit${i}`, '툴바 칸'])),
};

/** 이 키를 바꿀 수 없으면 이유 (다른 단축키 이름), 되면 null */
export const reservedBy = (code: string): string | null =>
  RESERVED[code] ?? (/^(Meta|OS|ContextMenu|F\d+)/.test(code) ? '시스템 키' : null);

/** 화면에 보이는 키 이름 ("KeyW" → "W") */
export function keyLabel(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `숫자판 ${code.slice(6)}`;
  const names: Record<string, string> = {
    Space: 'Space',
    ShiftLeft: '왼쪽 Shift',
    ShiftRight: '오른쪽 Shift',
    ControlLeft: '왼쪽 Ctrl',
    ControlRight: '오른쪽 Ctrl',
    AltLeft: '왼쪽 Alt',
    AltRight: '오른쪽 Alt',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Minus: '-',
    Equal: '=',
    Backquote: '`',
    CapsLock: 'CapsLock',
    Backspace: 'Backspace',
  };
  return names[code] ?? code;
}

function load(): Record<BindAction, string> {
  const out = { ...DEFAULT_BINDS };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    for (const a of Object.keys(out) as BindAction[]) {
      const v = raw[a];
      if (typeof v === 'string' && v && !reservedBy(v)) out[a] = v;
    }
  } catch {
    // 저장소를 못 쓰면 기본 키
  }
  // 겹치면 기본으로 (손으로 고친 저장값 등)
  const seen = new Set<string>();
  for (const a of Object.keys(out) as BindAction[]) {
    if (seen.has(out[a])) return { ...DEFAULT_BINDS };
    seen.add(out[a]);
  }
  return out;
}

const binds = load();
const listeners = new Set<() => void>();
const down = new Set<string>();
const pressHandlers = new Set<{ action: BindAction; fn: () => void }>();
/** 게임패드로 누르고 있는 행동 (ui/gamepad.ts가 매 프레임 채움) */
const padDown = new Set<BindAction>();

const isField = (el: EventTarget | null) =>
  el instanceof HTMLElement && !!el.closest('input, textarea, select, [contenteditable]');

/** 키를 바꾸는 중이면 게임 입력을 막음 (설정 창이 다음 키를 받음) */
let capturing = false;

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (capturing || isField(e.target)) return;
    const action = (Object.keys(binds) as BindAction[]).find((a) => binds[a] === e.code);
    if (!action) return;
    // Space가 단추를 누르거나 화면을 내리지 않게
    e.preventDefault();
    down.add(e.code);
    if (e.repeat) return;
    for (const h of [...pressHandlers]) if (h.action === action) h.fn();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());
}

export const keyBinds = {
  get(action: BindAction) {
    return binds[action];
  },
  label(action: BindAction) {
    return keyLabel(binds[action]);
  },
  isDown(action: BindAction) {
    return !capturing && (down.has(binds[action]) || padDown.has(action));
  },
  /** 게임패드: 이 행동 버튼을 누름·뗌 (누른 순간이면 키를 누른 것과 같이) */
  pad(action: BindAction, pressed: boolean) {
    if (capturing) return;
    if (pressed && !padDown.has(action)) {
      padDown.add(action);
      for (const h of [...pressHandlers]) if (h.action === action) h.fn();
    } else if (!pressed) padDown.delete(action);
  },
  /** 키를 눌렀을 때 (반복 제외). 돌려받은 함수로 해제 */
  onPress(action: BindAction, fn: () => void) {
    const h = { action, fn };
    pressHandlers.add(h);
    return () => void pressHandlers.delete(h);
  },
  /**
   * action을 code로. 다른 단축키 키면 이유를 돌려줌.
   * 다른 행동이 쓰던 키면 서로 바꿈 (그 행동은 이 행동이 쓰던 키로)
   */
  set(action: BindAction, code: string): string | null {
    const why = reservedBy(code);
    if (why) return `${keyLabel(code)} 키는 ${why} 키예요.`;
    const other = (Object.keys(binds) as BindAction[]).find(
      (a) => a !== action && binds[a] === code,
    );
    if (other) binds[other] = binds[action];
    binds[action] = code;
    this.save();
    return null;
  },
  reset() {
    Object.assign(binds, DEFAULT_BINDS);
    this.save();
  },
  save() {
    down.clear();
    try {
      localStorage.setItem(KEY, JSON.stringify(binds));
    } catch {
      // 저장 못 해도 이번 접속 동안은 바뀐 키
    }
    for (const fn of listeners) fn();
  },
  setCapturing(on: boolean) {
    capturing = on;
    down.clear();
  },
  onChange(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
};
