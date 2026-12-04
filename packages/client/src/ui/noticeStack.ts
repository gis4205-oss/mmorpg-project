// 화면 가운데 알림(HUD 토스트) 규칙: 몇 개까지, 얼마나 오래, 어디에 쌓을지 (Phaser 없이 시험할 수 있게 따로)
// 06시처럼 알림이 한꺼번에 오면 셋이 쌓여 화면을 덮던 것 → 최대 2개(새것이 이김), 짧게.
// 채팅창에도 남는 알림(마을·친구 소식)은 길면 한 줄로 줄이고 전체는 채팅창에서
import type { NoticeMessage } from '@mmo/shared';

/** 한 번에 보이는 알림 수 (넘치면 오래된 것부터 사라짐) */
export const MAX_TOASTS = 2;
/** 채팅창에도 남는 알림을 가운데에는 이 글자 수까지만 */
export const LOGGED_TOAST_CHARS = 40;

/** HUD가 받는 알림: logged = 채팅창에도 같은 글이 남음 */
export type HudNotice = NoticeMessage & { logged?: boolean };

/** 가운데에 띄울 글과 떠 있는 시간 (ms) */
export function toastPlan(n: HudNotice): { text: string; ms: number } {
  const text =
    n.logged && n.text.length > LOGGED_TOAST_CHARS + 2
      ? `${n.text.slice(0, LOGGED_TOAST_CHARS).trimEnd()}… (채팅창)`
      : n.text;
  // 읽을 시간: 한 글자 50ms, 마을 소식은 조금 더. 너무 오래 덮지 않게 상한
  const base = n.kind === 'town' ? 3500 : 2200;
  const cap = n.kind === 'town' ? 6000 : 5000;
  return { text, ms: Math.min(cap, Math.max(base, text.length * 50)) };
}

/**
 * 알림 쌓기 (화면 px, 각 알림의 아래 끝 y): heights는 오래된 것 → 새것 순.
 * 새것이 bottom에, 그 위로 오래된 것. minTop보다 위로 올라가는 오래된 것은 뺌 (keep = 남길 개수, 새것부터).
 * 새것 하나도 들어가지 않으면 maxBottom까지 아래로 내림
 */
export function stackToasts(
  heights: readonly number[],
  o: { bottom: number; minTop: number; maxBottom: number; gap: number },
): { ys: number[]; keep: number } {
  const n = heights.length;
  if (n === 0) return { ys: [], keep: 0 };
  const newest = heights[n - 1]!;
  let bottom = o.bottom;
  if (bottom - newest < o.minTop)
    bottom = Math.max(bottom, Math.min(o.maxBottom, o.minTop + newest));
  const ys: number[] = new Array<number>(n).fill(Number.NaN);
  let y = bottom;
  let keep = 0;
  for (let i = n - 1; i >= 0; i--) {
    const h = heights[i]!;
    // 새것은 늘 남김 (자리가 모자라도), 오래된 것은 위로 넘치면 뺌
    if (keep > 0 && y - h < o.minTop) break;
    ys[i] = y;
    keep++;
    y -= h + o.gap;
  }
  return { ys, keep };
}
