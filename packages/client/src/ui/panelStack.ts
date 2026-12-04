// Esc 한 번 = 맨 위(가장 나중에 연) 창 하나만 닫기. 열린 창이 없으면 fallback (낚시 그만두기 등).
// 창은 만들 때 registerPanel(root, close)로 알려 주고, 열고 닫는 것은 root.hidden이 바뀌는 것을 지켜봄
// (창마다 열기 코드를 고치지 않아도 순서를 앎). 글을 쓰는 칸에서는 Esc를 그 칸이 씀
interface Panel {
  el: HTMLElement;
  close: () => void;
}

const panels: Panel[] = [];
/** 연 순서 (끝 = 맨 위) */
let order: HTMLElement[] = [];
let fallback: (() => void) | null = null;
let observer: MutationObserver | null = null;

const visible = (el: HTMLElement) => el.isConnected && !el.hidden;

/** 창이 놓인 맨 바깥 층 (body 바로 아래). 가방은 툴바와 같은 .inv-root 안에 있어서 그 층을 올림 */
function layerOf(el: HTMLElement): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let x: HTMLElement = el;
  while (x.parentElement && x.parentElement !== document.body) x = x.parentElement;
  return x.parentElement === document.body ? x : null;
}

function bringToTop(el: HTMLElement) {
  order = order.filter((x) => x !== el && visible(x));
  const layer = layerOf(el);
  if (!visible(el)) {
    // 안쪽 창(가방)이 닫히면 층은 원래 z-index로 (툴바가 계속 위에 떠 있지 않게)
    if (layer && layer !== el) layer.style.zIndex = '';
    return;
  }
  order.push(el);
  // 보이는 것도 맨 위로: 같은 z-index 창끼리는 DOM 순서로 겹쳐서, 나중에 연 창이 먼저 만든 창 뒤에
  // 가려지는데 Esc는 그 가려진 창을 닫던 것. 다른 열린 창보다 하나 높게 (없으면 원래 값)
  if (!layer) return;
  // 원래 z-index (CSS): 덧쓴 값을 지운 뒤에 읽음 (가방을 열면 .inv-root가 바뀌는 것처럼 상태마다 다를 수 있어서)
  layer.style.zIndex = '';
  const base = Number(getComputedStyle(layer).zIndex) || 0;
  let top = 0;
  for (const o of order) {
    const l = o === el ? null : layerOf(o);
    if (l && l !== layer) top = Math.max(top, Number(getComputedStyle(l).zIndex) || 0);
  }
  layer.style.zIndex = top >= base ? String(top + 1) : '';
}

/** 떼어 낸 창(장면이 바뀌어 지운 것)은 버림 — 창과 닫기 함수를 계속 붙잡지 않게 */
function prune() {
  for (let i = panels.length - 1; i >= 0; i--) if (!panels[i]!.el.isConnected) panels.splice(i, 1);
  order = order.filter(visible);
}

/**
 * 창 하나 등록. el.hidden이 false가 되면 맨 위로.
 * 돌려받은 함수로 등록을 풂 (창의 destroy에서 — 맵을 오가도 지운 창이 목록에 남지 않게)
 */
export function registerPanel(el: HTMLElement, close: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => {};
  prune();
  observer ??= new MutationObserver((records) => {
    for (const r of records) bringToTop(r.target as HTMLElement);
  });
  observer.observe(el, { attributes: true, attributeFilter: ['hidden'] });
  const entry: Panel = { el, close };
  panels.push(entry);
  if (visible(el)) bringToTop(el);
  ensureListener();
  return () => {
    const i = panels.indexOf(entry);
    if (i >= 0) panels.splice(i, 1);
    order = order.filter((x) => x !== el);
  };
}

/** 등록된 창 수 (테스트용) */
export const panelCount = () => panels.length;

/** 열린 창이 없을 때 Esc가 할 일 (WorldScene: 입질 기다리는 낚시 그만두기) */
export function setEscFallback(fn: (() => void) | null) {
  fallback = fn;
  ensureListener();
}

/** 맨 위 창을 닫음. 닫은 게 있으면 true */
export function closeTopPanel(): boolean {
  prune();
  const top = order.at(-1) ?? panels.find((p) => visible(p.el))?.el;
  if (!top) return false;
  panels.find((p) => p.el === top)?.close();
  order = order.filter((x) => x !== top);
  return true;
}

/** 지금 맨 위에 열린 창 (없으면 null) — 게임패드가 창 안을 움직일 때 */
export function topPanel(): HTMLElement | null {
  order = order.filter(visible);
  return order.at(-1) ?? panels.find((p) => visible(p.el))?.el ?? null;
}

/** 창이 하나라도 열려 있는지 */
export const panelOpen = () => topPanel() !== null;

/** 글을 쓰는 칸에 있는지 (채팅·상자 이름표 …) */
export function typingInField(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  return !!el?.closest?.('input, textarea, select, [contenteditable]');
}

/**
 * 월드 행동(사용·말 걸기·돌리기·밀기)을 막을 때: 창이 열려 있거나 글을 쓰는 중.
 * 키보드·터치 버튼·마우스·게임패드가 모두 이 기준을 씀 (창을 보는 동안 뒤에서 밭을 갈지 않게)
 */
export const worldInputBlocked = () => typingInField() || panelOpen();

/** Esc와 같음: 맨 위 창을 닫고, 없으면 fallback (게임패드 B) */
export function pressEscape() {
  if (!closeTopPanel()) fallback?.();
}

let listening = false;
function ensureListener() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.repeat) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [contenteditable]')) return;
    if (!closeTopPanel()) fallback?.();
  });
}
