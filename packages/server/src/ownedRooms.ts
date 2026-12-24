// 섬·집 룸은 주인마다 하나 (서버 1대 기준).
// 룸이 밭·꾸미기의 원본이라, 같은 섬이 두 룸으로 열리면 한쪽에서 거둔 꾸미기를 다른 쪽이 주인에게 다시 싣거나 밭을 번갈아 덮어씀.
// - 룸을 잠그지 않음: Colyseus는 가득 차 잠긴 룸을 건너뛰고 새 룸을 만듦 → 손님 수는 들어올 때 직접 셈 (MapRoom.onJoin)
// - 이미 열려 있으면 두 번째 룸은 만들지 못함 (클라이언트가 create를 직접 불러도)
// - 닫히는 룸의 마지막 저장이 끝난 뒤에 새 룸이 읽음

/** 섬·집에 함께 있을 수 있는 손님 수 (주인 자리는 따로 — 가득 차도 주인은 늘 들어감) */
export const OWNED_GUEST_MAX = 7;

/** 닫힌 룸의 밭을 저장하지 못했을 때 다시 해 보는 간격 */
export const OWNED_FARM_RETRY = { ms: 3_000 };

export const OWNED_FULL_TEXT = {
  farm: '지금 이 섬에 손님이 가득 찼어요. 조금 뒤에 다시 놀러 와 주세요.',
  house: '지금 이 집에 손님이 가득 찼어요. 조금 뒤에 다시 놀러 와 주세요.',
};
export const OWNED_OPEN_TEXT = '이미 열려 있는 곳이에요. 다시 들어와 주세요.';
export const OWNED_SAVING_TEXT = '이 섬을 아직 저장하는 중이에요. 잠시 뒤에 다시 와 주세요.';

export interface OwnedRoomSlot {
  /** 앞서 닫힌 같은 룸들의 마지막 저장이 끝날 때까지 기다림. ms 안에 안 끝나면 false */
  ready: (ms: number) => Promise<boolean>;
  /** 이 룸이 닫히고 마지막 저장까지 끝남 */
  closed: () => void;
}

export class OwnedRooms {
  private readonly byKey = new Map<string, { isClosing: () => boolean; done: Promise<void> }>();

  /** 룸을 엶. 같은 룸이 이미 열려 있으면 null (닫히는 중이면 새로 열 수 있음) */
  open(key: string, isClosing: () => boolean): OwnedRoomSlot | null {
    const prev = this.byKey.get(key);
    if (prev && !prev.isClosing()) return null;
    const before = prev?.done ?? Promise.resolve();
    let closed = () => {};
    const mine = new Promise<void>((r) => (closed = r));
    // 앞 룸을 기다리다 포기하고 먼저 닫혀도, 그다음 룸은 앞 룸까지 기다리게 이어 둠
    const entry = { isClosing, done: before.then(() => mine) };
    this.byKey.set(key, entry);
    void entry.done.then(() => {
      if (this.byKey.get(key) === entry) this.byKey.delete(key);
    });
    return {
      ready: (ms) => {
        let timer: ReturnType<typeof setTimeout>;
        const late = new Promise<boolean>((r) => {
          timer = setTimeout(() => r(false), ms);
        });
        return Promise.race([before.then(() => true), late]).finally(() => clearTimeout(timer));
      },
      closed,
    };
  }

  get size() {
    return this.byKey.size;
  }
}
