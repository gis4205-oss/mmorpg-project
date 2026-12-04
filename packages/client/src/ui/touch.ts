// 휴대폰·태블릿 조작 (HTML): 왼쪽 조이스틱으로 걷기, 오른쪽 버튼으로 사용·E·가방·더보기.
// 키보드와 같은 동작을 부름 (WorldScene이 키 입력과 함께 읽음). 터치 기기에서만 보임
import type { MoveInput } from '@mmo/shared';
import './touch.css';
import { minimapPrefs } from './minimapPrefs.ts';
import { takePhoto } from './photo.ts';

export interface TouchActions {
  /** 스페이스와 같음: 고른 도구·씨앗·음식 쓰기, 낚싯대 던지기 */
  use(): void;
  /** E와 같음: 말 걸기·열기 */
  interact(): void;
  /** Q와 같음: 바라보는 내 가구를 한 칸 밀기 */
  push(): void;
  bag(): void;
  skills(): void;
  friends(): void;
  wardrobe(): void;
  collection(): void;
  help(): void;
}

/**
 * 휴대폰·태블릿 (손가락이 주된 입력이고 마우스 올리기가 없음).
 * 터치 화면 노트북처럼 마우스도 있는 기기는 키보드로 하니 띄우지 않음
 */
export function isTouchDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches
  );
}

/** 버튼 글에 붙이는 키 안내: PC는 "닫기 (K)", 휴대폰은 키보드가 없으니 "닫기" */
export const keyHint = (label: string, key: string): string =>
  isTouchDevice() ? label : `${label} (${key})`;

/** 조이스틱이 이만큼(반지름 비율) 넘게 기울어야 그 방향으로 걸음 */
const DEAD = 0.3;
/** 대각선: 다른 축도 이 비율을 넘으면 같이 누름 (8방향) */
const DIAGONAL = 0.42;

/** 조이스틱 기울기(-1~1) → 방향키 */
export function stickToInput(dx: number, dy: number): MoveInput {
  const len = Math.hypot(dx, dy);
  if (len < DEAD) return { up: false, down: false, left: false, right: false };
  const nx = dx / len;
  const ny = dy / len;
  return {
    up: ny < -DIAGONAL,
    down: ny > DIAGONAL,
    left: nx < -DIAGONAL,
    right: nx > DIAGONAL,
  };
}

/** 손가락이 버튼 밖으로 나가도 계속 받기 (지원하지 않는 환경이면 그냥 둠) */
function capture(el: HTMLElement, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // 합성 이벤트·오래된 브라우저
  }
}

export class TouchControls {
  private root: HTMLElement;
  private knob: HTMLElement;
  private more: HTMLElement;
  /** 내 집에서 가구를 바라볼 때만 보이는 "밀기" */
  private pushBtn: HTMLButtonElement;
  private stick = { x: 0, y: 0 };
  private stickPointer: number | null = null;
  /** "사용" 버튼을 누르고 있는지 (낚시 릴 감기) */
  holding = false;
  private releaseAll: () => void = () => {};

  constructor(private actions: TouchActions) {
    document.body.classList.add('touch');
    this.root = document.createElement('div');
    this.root.className = 'touch-root';

    const base = document.createElement('div');
    base.className = 'touch-stick';
    this.knob = document.createElement('div');
    this.knob.className = 'touch-knob';
    base.append(this.knob);
    this.bindStick(base);

    const pad = document.createElement('div');
    pad.className = 'touch-pad';
    const use = this.button('사용', 'touch-use');
    use.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      capture(use, e.pointerId);
      this.holding = true;
      this.actions.use();
    });
    const release = () => (this.holding = false);
    use.addEventListener('pointerup', release);
    use.addEventListener('pointercancel', release);
    use.addEventListener('lostpointercapture', release);
    // 홈 화면으로 나가거나 알림이 뜨면 아이폰은 손을 뗀 것을 알려 주지 않을 때가 있음 → 모두 놓음
    this.releaseAll = () => {
      this.holding = false;
      this.stickPointer = null;
      this.stick = { x: 0, y: 0 };
      this.knob.style.transform = '';
    };
    window.addEventListener('blur', this.releaseAll);
    document.addEventListener('visibilitychange', this.releaseAll);
    const interact = this.tap('E', () => this.actions.interact());
    const bag = this.tap('가방', () => this.actions.bag());
    this.pushBtn = this.tap('밀기', () => this.actions.push());
    this.pushBtn.classList.add('touch-push');
    this.pushBtn.hidden = true;
    this.more = document.createElement('div');
    this.more.className = 'touch-more';
    this.more.hidden = true;
    this.more.append(
      this.tap('숙련도', () => this.pick(this.actions.skills)),
      this.tap('친구', () => this.pick(this.actions.friends)),
      this.tap('옷장', () => this.pick(this.actions.wardrobe)),
      this.tap('도감', () => this.pick(this.actions.collection)),
      this.tap('도움말', () => this.pick(this.actions.help)),
      // 지도: 작게 → 크게 → 끔 (scenes/hudMinimap.ts)
      this.tap('지도', () => this.pick(() => minimapPrefs.cycle())),
      // 사진: 지금 화면을 저장·공유 (ui/photo.ts)
      this.tap('사진', () => this.pick(() => takePhoto())),
    );
    const moreBtn = this.tap('⋯', () => (this.more.hidden = !this.more.hidden));
    moreBtn.setAttribute('aria-label', '더보기');
    pad.append(this.more, this.pushBtn, use, interact, bag, moreBtn);

    this.root.append(base, pad);
    document.body.append(this.root);
  }

  /** 내 가구를 바라볼 때만 "밀기" 버튼 */
  setPush(on: boolean) {
    if (this.pushBtn.hidden === !on) return;
    this.pushBtn.hidden = !on;
  }

  /** 지금 조이스틱 방향 (키보드 입력과 합쳐서 씀) */
  input(): MoveInput {
    return stickToInput(this.stick.x, this.stick.y);
  }

  destroy() {
    window.removeEventListener('blur', this.releaseAll);
    document.removeEventListener('visibilitychange', this.releaseAll);
    this.root.remove();
    document.body.classList.remove('touch');
  }

  private pick(fn: () => void) {
    this.more.hidden = true;
    fn();
  }

  private button(text: string, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `touch-btn ${cls}`.trim();
    b.textContent = text;
    // 길게 누를 때 뜨는 메뉴·글자 선택 막기
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  }

  private tap(text: string, fn: () => void) {
    const b = this.button(text);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fn();
    });
    return b;
  }

  private bindStick(base: HTMLElement) {
    const move = (e: PointerEvent) => {
      const r = base.getBoundingClientRect();
      const radius = r.width / 2;
      let dx = (e.clientX - (r.left + radius)) / radius;
      let dy = (e.clientY - (r.top + radius)) / radius;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      this.stick = { x: dx, y: dy };
      this.knob.style.transform = `translate(${dx * radius * 0.6}px, ${dy * radius * 0.6}px)`;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointer) return;
      this.stickPointer = null;
      this.stick = { x: 0, y: 0 };
      this.knob.style.transform = '';
    };
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.stickPointer = e.pointerId;
      capture(base, e.pointerId);
      move(e);
    });
    base.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickPointer) move(e);
    });
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
    base.addEventListener('lostpointercapture', end);
  }
}
