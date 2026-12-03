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

/** 창의 원래 z-index (CSS) */
const baseZ = new WeakMap<HTMLElement, number>();

function bringToTop(el: HTMLElement) {
  order = order.filter((x) => x !== el && visible(x));
  if (!visible(el)) return;
  order.push(el);
  // 보이는 것도 맨 위로: 같은 z-index 창끼리는 DOM 순서로 겹쳐서, 나중에 연 창이 먼저 만든 창 뒤에
  // 가려지는데 Esc는 그 가려진 창을 닫던 것. 다른 열린 창보다 하나 높게 (없으면 원래 값)
  if (el.parentElement !== document.body) return;
  if (!baseZ.has(el)) baseZ.set(el, Number(getComputedStyle(el).zIndex) || 0);
  const base = baseZ.get(el)!;
  let top = 0;
  for (const o of order)
    if (o !== el && o.parentElement === document.body)
      top = Math.max(top, Number(getComputedStyle(o).zIndex) || 0);
  el.style.zIndex = top >= base ? String(top + 1) : '';
}

/** 창 하나 등록. el.hidden이 false가 되면 맨 위로 */
export function registerPanel(el: HTMLElement, close: () => void) {
  if (typeof MutationObserver === 'undefined') return;
  observer ??= new MutationObserver((records) => {
    for (const r of records) bringToTop(r.target as HTMLElement);
  });
  observer.observe(el, { attributes: true, attributeFilter: ['hidden'] });
  panels.push({ el, close });
  if (visible(el)) bringToTop(el);
  ensureListener();
}

/** 열린 창이 없을 때 Esc가 할 일 (WorldScene: 입질 기다리는 낚시 그만두기) */
export function setEscFallback(fn: (() => void) | null) {
  fallback = fn;
  ensureListener();
}

/** 맨 위 창을 닫음. 닫은 게 있으면 true */
export function closeTopPanel(): boolean {
  // 떼어 낸 창(장면이 바뀌어 지운 것)은 버림
  for (let i = panels.length - 1; i >= 0; i--) if (!panels[i]!.el.isConnected) panels.splice(i, 1);
  order = order.filter(visible);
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
