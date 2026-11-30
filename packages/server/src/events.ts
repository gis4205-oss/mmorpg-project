// 운영자 이벤트 보관 (shared/src/events.ts): 서버 상태(ServerState 'events')에 저장해서 다시 켜도 남음.
// 시작·끝을 30초마다 확인해서 바뀌면 접속한 모두에게 알림
import { randomUUID } from 'node:crypto';
import {
  MESSAGE,
  cleanEvents,
  eventBoost,
  eventEffectText,
  eventEnd,
  type EventBoost,
  type EventMessage,
  type GameEvent,
  type NoticeMessage,
} from '@mmo/shared';
import type { SocialHub } from './social.ts';
import type { Store } from './store.ts';

export const EVENTS_STATE_KEY = 'events';
/** 끝난 이벤트는 이만큼 지나면 목록에서 지움 */
const KEEP_ENDED_MS = 30 * 86_400_000;

export class EventBoard {
  readonly ready: Promise<void>;
  private events: GameEvent[] = [];
  /** 마지막으로 알린 진행 중 이벤트 (바뀌면 다시 알림) */
  private lastKey = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private store: Store,
    private social: SocialHub,
    private now: () => number = Date.now,
  ) {
    this.ready = store
      .getServerState(EVENTS_STATE_KEY)
      .then((raw) => {
        this.events = cleanEvents(raw);
        this.lastKey = this.key();
      })
      .catch((err: unknown) => console.error('[events] 불러오기 실패', err));
  }

  /** 30초마다 시작·끝 확인 (서버를 켤 때 한 번) */
  start() {
    this.timer ??= setInterval(() => this.check(), 30_000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  list(): GameEvent[] {
    return [...this.events].sort((a, b) => b.startsAt - a.startsAt);
  }

  boost(): EventBoost {
    return eventBoost(this.events, this.now());
  }

  /** 접속한 사람에게 보낼 지금 이벤트 */
  message(): EventMessage {
    const b = this.boost();
    return {
      events: b.active.map((e) => ({
        name: e.name,
        luck: e.luck,
        xp: e.xp,
        endsAt: eventEnd(e),
      })),
    };
  }

  async create(e: Omit<GameEvent, 'id'>): Promise<GameEvent> {
    const ev: GameEvent = { ...e, id: randomUUID().slice(0, 8) };
    const now = this.now();
    this.events = [...this.events.filter((x) => now - eventEnd(x) < KEEP_ENDED_MS), ev];
    await this.save();
    this.check();
    return ev;
  }

  /** 일찍 끝냄 (없거나 이미 끝났으면 null) */
  async end(id: string): Promise<GameEvent | null> {
    const now = this.now();
    const ev = this.events.find((e) => e.id === id);
    if (!ev || eventEnd(ev) <= now) return null;
    ev.endedAt = now;
    await this.save();
    this.check();
    return ev;
  }

  private save() {
    return this.store.setServerState(EVENTS_STATE_KEY, this.events);
  }

  private key() {
    return this.boost()
      .active.map((e) => `${e.id}:${eventEnd(e)}`)
      .join(',');
  }

  /** 진행 중인 이벤트가 바뀌었으면 모두에게 알림 */
  check() {
    const key = this.key();
    if (key === this.lastKey) return;
    const before = new Set(this.lastKey.split(',').map((k) => k.split(':')[0]));
    this.lastKey = key;
    this.social.broadcast(MESSAGE.event, this.message());
    for (const e of this.boost().active)
      if (!before.has(e.id))
        this.social.broadcast(MESSAGE.notice, {
          text: `✦ 이벤트 시작: ${e.name} (${eventEffectText(e)})`,
          kind: 'town',
        } satisfies NoticeMessage);
  }
}
