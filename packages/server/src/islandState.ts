// 섬 상태 보관: 황금섬(워프·머무는 시간)·초대장 출입증·내보낸 손님·섬 구경 공개를 서버 상태(ServerState 'islands')에
// 저장해서, 배포하거나 서버를 다시 켜도 이어짐. 바뀌면 1초 뒤 한 번에 저장, 서버가 켜질 때 불러옴
import type { GoldenBoard } from './golden.ts';
import type { Store } from './store.ts';
import type { IslandVisits, OpenIslands } from './visits.ts';

export const ISLAND_STATE_KEY = 'islands';
const SAVE_DELAY_MS = 1000;

export class IslandState {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> = Promise.resolve();

  constructor(
    private store: Store,
    private golden: GoldenBoard,
    private visits: IslandVisits,
    private open: OpenIslands,
  ) {
    const touch = () => this.touch();
    golden.onChange = touch;
    visits.onChange = touch;
    open.onChange = touch;
  }

  /** 바뀜: 잠시 뒤 저장 (여러 번 바뀌어도 한 번) */
  touch() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.save();
    }, SAVE_DELAY_MS);
  }

  /** 지금 저장 (앞 저장이 끝난 뒤) */
  save(): Promise<void> {
    this.saving = this.saving
      .then(() =>
        this.store.setServerState(ISLAND_STATE_KEY, {
          golden: this.golden.toJSON(),
          visits: this.visits.toJSON(),
          open: this.open.toJSON(),
        }),
      )
      .catch((err: unknown) => console.error('[island] 섬 상태 저장 실패', err));
    return this.saving;
  }

  /** 서버가 켜질 때: 저장해 둔 것 불러오기 (지난 것은 버림) */
  async restore() {
    const raw = (await this.store.getServerState(ISLAND_STATE_KEY)) as {
      golden?: unknown;
      visits?: unknown;
      open?: unknown;
    } | null;
    if (!raw || typeof raw !== 'object') return;
    this.golden.load(raw.golden);
    this.visits.load(raw.visits);
    this.open.load(raw.open);
  }

  /** 서버 종료·테스트 정리: 기다리던 저장을 바로 */
  async flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
      await this.save();
    }
    await this.saving;
  }
}
