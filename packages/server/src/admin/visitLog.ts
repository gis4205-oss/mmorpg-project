// 접속 기록 (운영자 "한 사람의 하루"): 누가 언제 어느 맵에 들어오고 나갔는지.
// 새 표 없이 ServerState 한 칸(visitLog)에 최근 것만 둠 — 14일·3000개까지, 바뀌었을 때만 1분마다 저장.
// 서버를 켠 때도 적어서, 나간 기록 없이 끊긴 접속을 "서버가 다시 켜짐"으로 알아봄
import type { Store } from '../store.ts';

export const VISIT_STATE_KEY = 'visitLog';
export const VISIT_KEEP_MS = 14 * 86_400_000;
export const VISIT_MAX = 3000;
const SAVE_EVERY_MS = 60_000;

/** in = 맵에 들어옴, out = 떠남, boot = 서버를 켬 (계정 없음) */
export interface VisitRow {
  t: number;
  k: 'in' | 'out' | 'boot';
  a?: string;
  /** 있는 곳 이름 ("마을 광장", "도토리님의 섬") */
  w?: string;
}

const isRow = (v: unknown): v is VisitRow => {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.t === 'number' &&
    (r.k === 'boot' || ((r.k === 'in' || r.k === 'out') && typeof r.a === 'string'))
  );
};

export class VisitLog {
  private rows: VisitRow[];
  private dirty = true;
  /** 저장된 것을 읽기 전에는 저장하지 않음 (옛 기록을 덮어쓰지 않게) */
  private loaded = false;
  private loading: Promise<void> | null = null;
  private saving: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private store: Pick<Store, 'getServerState' | 'setServerState'>,
    private now: () => number = Date.now,
  ) {
    this.rows = [{ t: now(), k: 'boot' }];
  }

  /** 저장된 기록을 읽어 앞에 붙임 (읽는 사이 들어온 것은 뒤에 그대로) */
  load(): Promise<void> {
    // 겹쳐 불러도 한 번만 붙임. 실패하면 다음에 다시
    this.loading ??= this.read().catch((err: unknown) => {
      this.loading = null;
      throw err;
    });
    return this.loading;
  }

  private async read() {
    const saved = await this.store.getServerState(VISIT_STATE_KEY);
    const old = Array.isArray(saved) ? saved.filter(isRow) : [];
    this.rows = [...old, ...this.rows];
    this.loaded = true;
    this.trim();
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), SAVE_EVERY_MS);
    this.timer.unref();
  }

  private async tick() {
    try {
      // 켤 때 읽지 못했으면 다시
      await this.load();
      await this.flush();
    } catch (err) {
      console.error('[visits] 접속 기록을 저장하지 못함', err);
    }
  }

  enter(accountId: string, where: string) {
    this.add({ t: this.now(), k: 'in', a: accountId, w: where });
  }

  leave(accountId: string) {
    this.add({ t: this.now(), k: 'out', a: accountId });
  }

  private add(r: VisitRow) {
    this.rows.push(r);
    this.dirty = true;
    this.trim();
  }

  private trim() {
    const from = this.now() - VISIT_KEEP_MS;
    let cut = Math.max(0, this.rows.length - VISIT_MAX);
    while (cut < this.rows.length && this.rows[cut]!.t < from) cut++;
    if (!cut) return;
    this.rows.splice(0, cut);
    this.dirty = true;
  }

  /** 이 사람의 기록과 서버를 켠 때 (오래된 것부터) */
  of(accountId: string): VisitRow[] {
    this.trim();
    return this.rows.filter((r) => r.k === 'boot' || r.a === accountId);
  }

  /** 남아 있는 가장 오래된 기록 시각 (그 앞은 "기록 없음"으로 알림) */
  since(): number {
    this.trim();
    return this.rows[0]?.t ?? this.now();
  }

  /** 바뀐 것이 있으면 저장 (차례대로) */
  flush(): Promise<void> {
    this.saving = this.saving
      .catch(() => undefined)
      .then(async () => {
        if (!this.loaded) return;
        // 새 접속이 없어도 보관 기한이 지난 것은 DB에서도 지움
        this.trim();
        if (!this.dirty) return;
        this.dirty = false;
        try {
          await this.store.setServerState(VISIT_STATE_KEY, this.rows);
        } catch (err) {
          this.dirty = true;
          throw err;
        }
      });
    return this.saving;
  }

  /** 서버를 끌 때: 마지막으로 저장 */
  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.tick();
  }
}
