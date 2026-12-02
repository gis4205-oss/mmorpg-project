// 움직임 줄이기 (접근성): 날씨 파티클을 줄이고, 반딧불·튀어 오르는 효과·떠오르는 글자 움직임을 끔.
// 기본값은 기기 설정(prefers-reduced-motion)을 따르고, 소리 창에서 켜고 끈 값은 이 브라우저에만 저장
const KEY = 'mmo.motion';

function initial(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'reduce') return true;
    if (v === 'full') return false;
  } catch {
    /* 저장소를 못 쓰면 기기 설정 */
  }
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const listeners = new Set<() => void>();

export const motion = {
  reduced: typeof window === 'undefined' ? false : initial(),
  set(reduced: boolean) {
    this.reduced = reduced;
    try {
      localStorage.setItem(KEY, reduced ? 'reduce' : 'full');
    } catch {
      /* 저장 못 해도 이번 접속에는 적용 */
    }
    applyClass();
    for (const l of listeners) l();
  },
  onChange(cb: () => void) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
};

/** CSS가 알 수 있게 body에 표시 (칸 반짝임 등) */
function applyClass() {
  if (typeof document !== 'undefined')
    document.body?.classList.toggle('reduce-motion', motion.reduced);
}
applyClass();

/** 날씨 파티클 양 배수 */
export const precipFactor = (reduced: boolean) => (reduced ? 0.25 : 1);
