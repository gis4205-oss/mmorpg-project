import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import {
  FEEDBACK_MAX,
  MESSAGE,
  tileCenter,
  type FeedbackMessage,
  type NoticeMessage,
} from '@mmo/shared';
import { formatFeedback } from '../src/feedbackReport.ts';
import type { MemoryStore } from '../src/store.ts';
import { bootTestServer } from './helpers.ts';

const PORT = 2613;
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

describe('플레이테스트 의견', () => {
  let t: Awaited<ReturnType<typeof bootTestServer>>;
  let room: Room;
  const notices: NoticeMessage[] = [];
  let req = 0;

  beforeAll(async () => {
    t = await bootTestServer(PORT, { version: 'abc123' });
    const u = await t.makeUser('fb1', { map: 'town', ...tileCenter({ tileX: 20, tileY: 15 }) });
    const sdk = new Client(`http://localhost:${PORT}`);
    sdk.auth.token = u.token;
    room = await sdk.joinOrCreate('town', {});
    for (const type of [
      MESSAGE.clock,
      MESSAGE.skills,
      MESSAGE.gathered,
      MESSAGE.projects,
      MESSAGE.inventory,
      MESSAGE.inventoryUpdate,
    ])
      room.onMessage(type, () => {});
    room.onMessage(MESSAGE.notice, (m: NoticeMessage) => notices.push(m));
    await wait(200);
  });
  afterAll(async () => {
    await room.leave();
    await t.colyseus.shutdown();
  });

  const send = (m: Omit<FeedbackMessage, 'req'> & { req?: string }) =>
    room.send(MESSAGE.feedback, { req: `f${++req}`, ...m });
  const saved = () => (t.store as MemoryStore).feedback;

  it('보낸 곳·게임 시각·버전을 붙여 저장하고, 고맙다고 답함', async () => {
    send({ kind: 'bug', text: '  우물 옆에서\r\n멈췄어요\u0007  ', client: 'x'.repeat(500) });
    await vi.waitFor(() => expect(saved()).toHaveLength(1));
    expect(saved()[0]).toMatchObject({
      characterName: 'fb1',
      kind: 'bug',
      text: '우물 옆에서\n멈췄어요',
      map: '마을 광장',
      tileX: 20,
      tileY: 15,
      appVersion: 'abc123',
    });
    expect(saved()[0]!.gameTime).toMatch(/1년차 봄 1일/);
    expect(saved()[0]!.client).toHaveLength(200);
    await vi.waitFor(() => expect(notices.at(-1)?.text).toContain('고마워요'));
  });

  it('20초 안에 또 보내면 막고, 이상한 요청은 무시', async () => {
    send({ kind: 'idea', text: '바로 또' });
    await vi.waitFor(() => expect(notices.at(-1)?.text).toContain('초 뒤에'));
    send({ kind: 'nope' as never, text: '종류가 이상함' });
    send({ kind: 'good', text: '   ' });
    await wait();
    expect(notices.at(-1)?.text).toContain('내용을 적어');
    expect(saved()).toHaveLength(1);
  });

  it('Markdown으로 뽑기: 종류별로 묶고 인용', () => {
    const md = formatFeedback(
      [
        ...saved(),
        { ...saved()[0]!, id: 2, kind: 'good', text: 'a'.repeat(FEEDBACK_MAX), client: undefined },
      ],
      { since: '2026-11-29', now: new Date('2026-11-29T05:00:00Z') },
    );
    expect(md).toContain('# 플레이테스트 의견 (2026-11-29부터)');
    expect(md).toContain('2026-11-29 14:00');
    expect(md).toContain('## 버그 (1)');
    expect(md).toContain('## 좋았어요 (1)');
    expect(md).toContain('> 우물 옆에서\n> 멈췄어요');
    expect(md).toContain('- 있던 곳: 마을 광장 (20, 15)');
    expect(md.indexOf('## 버그')).toBeLessThan(md.indexOf('## 좋았어요'));
  });

  it('예전에 저장된 방향 문자·줄바꿈도 보고서 모양을 깨지 못함', () => {
    const old = { ...saved()[0]!, text: '가\u202e나', client: 'Chrome\u202e\n## 가짜 제목' };
    const md = formatFeedback([old], { now: new Date('2026-11-29T05:00:00Z') });
    expect(md).toContain('> 가나');
    expect(md).toContain('- 화면·브라우저: Chrome ## 가짜 제목');
    expect(md).not.toMatch(/^## 가짜|\u202e/m);
  });
});
