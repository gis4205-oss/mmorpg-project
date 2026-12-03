// 받침에 맞는 조사 고르기: "괭이를", "당근을", "철 괭이가", "보관 상자로"
// (이름이 바뀌어도 맞게. "을(를)"처럼 두 개를 다 쓰던 것을 바꿈)

type Particle = '을' | '이' | '은' | '와' | '으로';

const PAIR: Record<Exclude<Particle, '으로'>, readonly [string, string]> = {
  을: ['을', '를'],
  이: ['이', '가'],
  은: ['은', '는'],
  와: ['과', '와'],
};

/** 숫자 읽는 소리의 받침 (0 영 · 1 일 · 3 삼 · 6 육 · 7 칠 · 8 팔), ㄹ 받침은 1 · 7 · 8 */
const DIGIT_FINAL = [true, true, false, true, false, false, true, true, true, false];
const DIGIT_RIEUL = [false, true, false, false, false, false, false, true, true, false];

/** 끝 글자의 받침: 'none' 없음, 'rieul' ㄹ, 'other' 그 밖, null 모름 */
function finalOf(word: string): 'none' | 'rieul' | 'other' | null {
  // 따옴표·괄호·공백·× 개수 표시는 건너뜀
  const trimmed = word.replace(/["'」』)\]\s]+$/u, '');
  const ch = trimmed.at(-1);
  if (!ch) return null;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    return jong === 0 ? 'none' : jong === 8 ? 'rieul' : 'other';
  }
  if (ch >= '0' && ch <= '9') {
    const d = Number(ch);
    return DIGIT_RIEUL[d] ? 'rieul' : DIGIT_FINAL[d] ? 'other' : 'none';
  }
  // 영어 글자: 엘·엠·엔·알만 받침이 있게 읽음 (G "지", A "에이" …)
  if (/[a-z]/i.test(ch)) return /[lr]/i.test(ch) ? 'rieul' : /[mn]/i.test(ch) ? 'other' : 'none';
  return null;
}

/** word 뒤에 붙일 조사만 돌려줌. 끝 글자를 모르면 "을(를)"처럼 둘 다 */
export function josa(word: string | number, p: Particle): string {
  const f = finalOf(String(word));
  if (p === '으로') return f === null ? '(으)로' : f === 'other' ? '으로' : '로';
  const [withFinal, without] = PAIR[p];
  if (f === null) return `${withFinal}(${without})`;
  return f === 'none' ? without : withFinal;
}
