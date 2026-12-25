// 플레이테스트 의견 → Markdown (scripts/feedback.ts가 씀, 테스트 가능하게 분리)
import {
  FEEDBACK_KINDS,
  FEEDBACK_LABEL,
  cleanFeedback,
  cleanFeedbackClient,
  isFeedbackKind,
  type FeedbackKind,
} from '@mmo/shared';
import type { FeedbackEntry } from './store.ts';

const KST = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** 2026-11-29 14:05 (한국 시각) */
export function kstTime(d: Date): string {
  return KST.format(d);
}

/** 한 줄 인용이 깨지지 않게: 줄마다 "> " */
function quote(text: string): string {
  return text
    .split('\n')
    .map((l) => `> ${l}`.trimEnd())
    .join('\n');
}

export function formatFeedback(list: FeedbackEntry[], opts: { since?: string; now: Date }): string {
  const out: string[] = [];
  out.push(`# 플레이테스트 의견 (${opts.since ? `${opts.since}부터` : '전체'})`, '');
  out.push(`뽑은 시각: ${kstTime(opts.now)} (한국 시각) · 의견 ${list.length}개`, '');
  const people = new Set(list.map((f) => f.characterName));
  out.push(`보낸 사람 ${people.size}명: ${[...people].join(', ') || '-'}`, '');

  const groups = new Map<FeedbackKind | 'other', FeedbackEntry[]>();
  for (const f of list) {
    const k = isFeedbackKind(f.kind) ? f.kind : 'other';
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  for (const k of [...FEEDBACK_KINDS, 'other'] as const) {
    const items = groups.get(k);
    if (!items?.length) continue;
    out.push(`## ${k === 'other' ? '기타' : FEEDBACK_LABEL[k]} (${items.length})`, '');
    for (const f of items) {
      out.push(
        `### #${f.id} · ${f.characterName} · ${kstTime(f.createdAt)}`,
        '',
        // 예전에 저장된 글도 지금 규칙으로 정리해서 뽑음
        quote(cleanFeedback(f.text) ?? ''),
        '',
        `- 있던 곳: ${f.map} (${f.tileX}, ${f.tileY}) · 게임 시각: ${f.gameTime} · 버전: ${f.appVersion}`,
      );
      const screen = cleanFeedbackClient(f.client);
      if (screen) out.push(`- 화면·브라우저: ${screen}`);
      out.push('');
    }
  }
  if (list.length === 0) out.push('아직 의견이 없어요.', '');
  return out.join('\n');
}
