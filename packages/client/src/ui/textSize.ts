// 글자 크게 (접근성): 창·채팅·HUD·머리 위 이름을 더 크게. 소리 창에서 켜고 끄며, 이 브라우저에만 저장
// - HTML 창: body.text-large → CSS zoom (theme.css)
// - HUD: 시스템 한글 글꼴로 1.25배 (도트 글꼴은 15px 배수에서만 선명해서)
// - 월드 글자: 이름 8 → 10px, 작은 글자 7 → 9px (worldText.ts)
const KEY = 'mmo.textSize';

function initial(): boolean {
  try {
    return localStorage.getItem(KEY) === 'large';
  } catch {
    return false;
  }
}

const listeners = new Set<() => void>();

export const textSize = {
  large: typeof window === 'undefined' ? false : initial(),
  set(large: boolean) {
    if (this.large === large) return;
    this.large = large;
    try {
      localStorage.setItem(KEY, large ? 'large' : 'normal');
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

function applyClass() {
  if (typeof document !== 'undefined')
    document.body?.classList.toggle('text-large', textSize.large);
}
applyClass();
