// 플레이테스트 의견: 게임 안에서 바로 보내고, 서버가 DB에 모아 둠 (docs/playtest/README.md)
import { cutText, replaceHidden } from './social.ts';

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

/** 앞뒤 공백·보이지 않는 문자 정리 (줄바꿈과 탭은 남김). 비면 null */
export function cleanFeedback(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const s = text
    .slice(0, FEEDBACK_MAX * 2)
    .replace(/\r\n?/g, '\n')
    .split(/([\n\t])/)
    .map((part) => (part === '\n' || part === '\t' ? part : replaceHidden(part, '')))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cutText(s, FEEDBACK_MAX) || null;
}

/** 브라우저·화면 정보 정리: 한 줄로 (보고서 모양이 깨지지 않게). 비면 undefined */
export function cleanFeedbackClient(text: unknown): string | undefined {
  if (typeof text !== 'string') return undefined;
  const s = replaceHidden(text.slice(0, FEEDBACK_CLIENT_MAX), ' ').replace(/\s+/g, ' ').trim();
  return s || undefined;
}

/** 계정별 보내기 제한: 일정 간격 + 1시간 개수. 막히면 안내 문구 (의견·편지가 같이 씀) */
export class SendLimiter {
  private sent = new Map<string, number[]>();

  private cooldownMs: number;
  private perHour: number;

  // 매개변수 속성(private x)은 쓰지 않음: vite 설정이 Node 타입 제거로 이 패키지를 읽음
  constructor(cooldownMs: number, perHour: number) {
    this.cooldownMs = cooldownMs;
    this.perHour = perHour;
  }

  check(accountId: string, now: number): string | null {
    const recent = (this.sent.get(accountId) ?? []).filter((t) => now - t < 3_600_000);
    const last = recent.at(-1);
    if (last !== undefined && now - last < this.cooldownMs) {
      const s = Math.ceil((this.cooldownMs - (now - last)) / 1000);
      return `${s}초 뒤에 다시 보낼 수 있어요.`;
    }
    if (recent.length >= this.perHour) return '많이 보내셨어요. 조금 뒤에 다시 보내 주세요.';
    recent.push(now);
    this.sent.set(accountId, recent);
    return null;
  }
}

/** 의견: 20초 간격, 1시간에 20개 */
export class FeedbackLimiter extends SendLimiter {
  constructor() {
    super(FEEDBACK_COOLDOWN_MS, FEEDBACK_PER_HOUR);
  }
}
