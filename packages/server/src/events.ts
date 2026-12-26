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
  /** 저장된 이벤트를 불러왔는지 (못 불러왔으면 만들기·끝내기를 막음 → 저장된 것을 덮어쓰지 않게) */
  private loaded = false;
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
        this.loaded = true;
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

  /** 만들기·옮기기·끝내기는 한 줄로: 저장하는 사이 옛 목록으로 덮어써 끝낸 이벤트가 되살아나지 않게 */
  private queue: Promise<void> = Promise.resolve();
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn);
    this.queue = run.then(
      () => {},
      () => {},
    );
    return run;
  }

  create(e: Omit<GameEvent, 'id'>): Promise<GameEvent> {
    return this.serial(() => this.createNow(e));
  }

  private async createNow(e: Omit<GameEvent, 'id'>): Promise<GameEvent> {
    if (!this.loaded) throw new Error('저장된 이벤트를 불러오지 못했어요');
    const ev: GameEvent = { ...e, id: randomUUID().slice(0, 8) };
    const now = this.now();
    const next = [...this.events.filter((x) => now - eventEnd(x) < KEEP_ENDED_MS), ev];
    // 저장이 된 뒤에 바꿈 (저장 실패면 그대로)
    await this.save(next);
    this.events = next;
    this.check();
    return ev;
  }

  /** 아직 시작하지 않은 이벤트의 기간 바꾸기 (없거나 이미 시작했으면 null) */
  move(
    id: string,
    startsAt: number,
    endsAt: number,
  ): Promise<{ before: GameEvent; after: GameEvent } | null> {
    return this.serial(() => this.moveNow(id, startsAt, endsAt));
  }

  private async moveNow(
    id: string,
    startsAt: number,
    endsAt: number,
  ): Promise<{ before: GameEvent; after: GameEvent } | null> {
    if (!this.loaded) throw new Error('저장된 이벤트를 불러오지 못했어요');
    const before = this.events.find((e) => e.id === id);
    if (!before || before.endedAt || before.startsAt <= this.now()) return null;
    const after = { ...before, startsAt, endsAt };
    const next = this.events.map((e) => (e.id === id ? after : e));
    await this.save(next);
    this.events = next;
    this.check();
    return { before, after };
  }

  /** 일찍 끝냄 (없거나 이미 끝났으면 null) */
  end(id: string): Promise<GameEvent | null> {
    return this.serial(() => this.endNow(id));
  }

  private async endNow(id: string): Promise<GameEvent | null> {
    const now = this.now();
    if (!this.loaded) throw new Error('저장된 이벤트를 불러오지 못했어요');
    const ev = this.events.find((e) => e.id === id);
    if (!ev || eventEnd(ev) <= now) return null;
    const ended = { ...ev, endedAt: now };
    const next = this.events.map((e) => (e.id === id ? ended : e));
    await this.save(next);
    this.events = next;
    this.check();
    return ended;
  }

  private save(events: GameEvent[]) {
    return this.store.setServerState(EVENTS_STATE_KEY, events);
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
