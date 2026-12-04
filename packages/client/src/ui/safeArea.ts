// 아이폰 노치·홈 막대 자리(px): CSS var(--sa-*)(theme.css, env(safe-area-inset-*))를 읽음. 다른 기기는 모두 0
// Phaser HUD처럼 CSS가 아닌 곳에서 위치를 정할 때 씀
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

let probe: HTMLDivElement | null = null;

export function safeInsets(): Insets {
  if (typeof document === 'undefined') return { top: 0, right: 0, bottom: 0, left: 0 };
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;' +
      'padding:var(--sa-t) var(--sa-r) var(--sa-b) var(--sa-l)';
    document.body.append(probe);
  }
  const cs = getComputedStyle(probe);
  const px = (v: string) => Number.parseFloat(v) || 0;
  return {
    top: px(cs.paddingTop),
    right: px(cs.paddingRight),
    bottom: px(cs.paddingBottom),
    left: px(cs.paddingLeft),
  };
}

/** 화면 좌표 (x, y)에 w×h 상자를 둘 자리: 화면 가장자리 8px + 노치·홈 막대(안전 영역) 안쪽 */
export function fitInSafeArea(
  x: number,
  y: number,
  w: number,
  h: number,
  view = { width: window.innerWidth, height: window.innerHeight },
  safe = safeInsets(),
): { left: number; top: number } {
  const minX = 8 + safe.left;
  const minY = 8 + safe.top;
  const maxX = view.width - 8 - safe.right - w;
  const maxY = view.height - 8 - safe.bottom - h;
  return {
    left: Math.round(Math.max(minX, Math.min(x, maxX))),
    top: Math.round(Math.max(minY, Math.min(y, maxY))),
  };
}
