// 장면 효과 세기 (world/sceneFx.ts): 깊고 따뜻하게 · 가볍게 · 끔. 이 브라우저에만 저장.
// 휴대폰은 처음에 "가볍게" (위아래 흐림·번짐은 화면 전체를 여러 번 읽어서 느린 폰에서 무거움)
import type { SceneFxMode } from '../world/sceneGrade.ts';

const KEY = 'mmo.sceneFx';

export const SCENE_FX_LABEL: Record<SceneFxMode, string> = {
  full: '깊고 따뜻하게',
  light: '가볍게 (색감만)',
  off: '끔',
};

const isMode = (v: unknown): v is SceneFxMode => v === 'full' || v === 'light' || v === 'off';

/** ui/touch.ts isTouchDevice와 같은 조건 (그 파일은 CSS를 불러와서 여기서는 따로) */
const touchLike = () =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

function initial(): SceneFxMode {
  const fallback: SceneFxMode = touchLike() ? 'light' : 'full';
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    return isMode(raw) ? raw : fallback;
  } catch {
    return fallback;
  }
}

const listeners = new Set<() => void>();

export const sceneFxPrefs = {
  mode: initial(),
  set(mode: SceneFxMode) {
    if (!isMode(mode) || mode === this.mode) return;
    this.mode = mode;
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* 저장 못 해도 이번 접속에는 적용 */
    }
    for (const l of listeners) l();
  },
  onChange(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
