// 플레이테스트 의견: 게임 안에서 바로 보내고, 서버가 DB에 모아 둠 (docs/playtest/README.md)

export const FEEDBACK_KINDS = ['bug', 'hard', 'idea', 'good'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_LABEL: Record<FeedbackKind, string> = {
  bug: '버그',
  hard: '불편해요',
  idea: '이런 게 있으면',
  good: '좋았어요',
};

export const FEEDBACK_MAX = 500;
/** 같은 계정이 다음 의견을 보낼 수 있을 때까지 */
export const FEEDBACK_COOLDOWN_MS = 20_000;
/** 1시간에 보낼 수 있는 의견 수 */
export const FEEDBACK_PER_HOUR = 20;
/** 브라우저·화면 정보 (버그 재현용) 최대 길이 */
export const FEEDBACK_CLIENT_MAX = 200;

export function isFeedbackKind(v: unknown): v is FeedbackKind {
  return typeof v === 'string' && (FEEDBACK_KINDS as readonly string[]).includes(v);
}

/** 앞뒤 공백·제어 문자 정리. 비면 null */
export function cleanFeedback(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const s = text
    .slice(0, FEEDBACK_MAX * 2)
    .replace(/\r\n?/g, '\n')
    // 줄바꿈과 탭은 남기고 나머지 제어 문자는 지움
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, FEEDBACK_MAX);
  return s || null;
}

/** 계정별 보내기 제한: 20초 간격, 1시간에 20개. 막히면 안내 문구 */
export class FeedbackLimiter {
  private sent = new Map<string, number[]>();

  check(accountId: string, now: number): string | null {
    const recent = (this.sent.get(accountId) ?? []).filter((t) => now - t < 3_600_000);
    const last = recent.at(-1);
    if (last !== undefined && now - last < FEEDBACK_COOLDOWN_MS) {
      const s = Math.ceil((FEEDBACK_COOLDOWN_MS - (now - last)) / 1000);
      return `${s}초 뒤에 다시 보낼 수 있어요.`;
    }
    if (recent.length >= FEEDBACK_PER_HOUR)
      return '의견을 많이 보내 주셨어요. 조금 뒤에 다시 보내 주세요.';
    recent.push(now);
    this.sent.set(accountId, recent);
    return null;
  }
}
