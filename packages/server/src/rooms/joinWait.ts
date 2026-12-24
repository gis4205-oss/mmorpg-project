import { ServerError, type Client } from 'colyseus';

/**
 * 입장(onAuth + onJoin)을 기다려 주는 시간. 화면은 10초면 포기하므로(meadow-godot colyseus_client.gd TIMEOUT_SEC)
 * 그보다 먼저 까닭을 알려 주고 끊음 — DB가 대답하지 않아도 자리와 접속 기록을 쥔 채 매달려 있지 않게
 */
export const JOIN_WAIT = { ms: 9_000 };

export const JOIN_WAIT_TEXT = '서버가 잠시 바빠요. 조금 뒤에 다시 접속해 주세요.';

const startedAt = new WeakMap<Client, number>();

/** 입장을 시작함 (onAuth 맨 처음) */
export function beginJoin(client: Client) {
  startedAt.set(client, Date.now());
}

/**
 * 남은 시간 안에 끝나지 않으면 거절. 하던 일은 멈출 수 없으니 뒤에서 마저 끝나는데, 부른 쪽이 접속 기록을 놓으면
 * (sessions.release) 그 일은 등록하기 전에 스스로 멈춤.
 * settled: 이미 들어온 것으로 등록했으면 true — 그 뒤에는 끊지 않음
 */
export function withinJoinWait<T>(
  client: Client,
  work: Promise<T>,
  settled: () => boolean = () => false,
): Promise<T> {
  const left = JOIN_WAIT.ms - (Date.now() - (startedAt.get(client) ?? Date.now()));
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => {
        if (settled()) return;
        console.warn(`[join] ${client.sessionId} 입장이 너무 오래 걸려 거절`);
        reject(new ServerError(503, JOIN_WAIT_TEXT));
      },
      Math.max(0, left),
    );
    void work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
