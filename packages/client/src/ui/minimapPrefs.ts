// 지도(미니맵) 설정: 작게(구석) → 크게(화면 위 반투명) → 끔, 투명도. 이 브라우저에만 저장.
// N 키·패드 보기 버튼·휴대폰 ⋯ "지도"·설정 창이 같은 값을 바꿈 (그리기는 scenes/hudMinimap.ts)
const KEY = 'mmo.minimap';

export type MinimapMode = 'corner' | 'overlay' | 'off';

export const MINIMAP_MODE_LABEL: Record<MinimapMode, string> = {
  corner: '작게 (구석)',
  overlay: '크게 (반투명)',
  off: '끔',
};

/** 투명도(불투명한 정도) 범위와 기본값 */
export const OPACITY_MIN = 0.25;
export const OPACITY_MAX = 0.9;
const OPACITY_DEFAULT = 0.6;

/** N을 누를 때마다: 작게 → 크게 → 끔 → 작게 */
export const nextMode = (m: MinimapMode): MinimapMode =>
  m === 'corner' ? 'overlay' : m === 'overlay' ? 'off' : 'corner';

export const clampOpacity = (v: number) =>
  Number.isFinite(v) ? Math.min(OPACITY_MAX, Math.max(OPACITY_MIN, v)) : OPACITY_DEFAULT;

const isMode = (v: unknown): v is MinimapMode => v === 'corner' || v === 'overlay' || v === 'off';

/** 휴대폰은 화면이 좁고 구석에 단추가 많아서 처음에는 끔 (⋯ 메뉴에서 켬) */
function initial(touch: boolean): { mode: MinimapMode; opacity: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return {
      mode: isMode(raw.mode) ? raw.mode : touch ? 'off' : 'corner',
      opacity: clampOpacity(Number(raw.opacity ?? OPACITY_DEFAULT)),
    };
  } catch {
    return { mode: touch ? 'off' : 'corner', opacity: OPACITY_DEFAULT };
  }
}

/** announce = 바뀐 것을 화면에 알릴지 (N·⋯로 바꿀 때) */
type Listener = (announce: boolean) => void;
const listeners = new Set<Listener>();

/** ui/touch.ts isTouchDevice와 같은 조건 (그 파일은 CSS를 불러와서 여기서는 따로) */
const touchLike = () =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

const start = typeof window === 'undefined' ? null : initial(touchLike());

export const minimapPrefs = {
  mode: (start?.mode ?? 'corner') as MinimapMode,
  opacity: start?.opacity ?? OPACITY_DEFAULT,
  set(next: { mode?: MinimapMode; opacity?: number }, announce = false) {
    if (next.mode) this.mode = next.mode;
    if (next.opacity !== undefined) this.opacity = clampOpacity(next.opacity);
    try {
      localStorage.setItem(KEY, JSON.stringify({ mode: this.mode, opacity: this.opacity }));
    } catch {
      /* 저장 못 해도 이번 접속에는 적용 */
    }
    for (const l of listeners) l(announce);
  },
  /** N 키·패드·⋯ 메뉴 */
  cycle() {
    this.set({ mode: nextMode(this.mode) }, true);
  },
  onChange(cb: Listener) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
};
