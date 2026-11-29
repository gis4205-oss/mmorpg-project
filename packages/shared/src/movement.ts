export type Facing = 'down' | 'left' | 'right' | 'up';

export interface MoveInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface MoveResult {
  vx: number;
  vy: number;
  /** 움직이지 않으면 null (마지막 방향 유지) */
  facing: Facing | null;
}

/**
 * 방향키 입력 → 속도. 대각선은 정규화해서 직선과 같은 속도.
 * 서버(M2)도 같은 함수로 이동을 검증한다.
 */
export function velocityFromInput(input: MoveInput, speed: number): MoveResult {
  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (dx === 0 && dy === 0) return { vx: 0, vy: 0, facing: null };

  const len = Math.hypot(dx, dy);
  // 대각선일 때는 좌우 방향을 보여 준다
  const facing: Facing = dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down';
  return { vx: (dx / len) * speed, vy: (dy / len) * speed, facing };
}

const BIT = { up: 1, down: 2, left: 4, right: 8 } as const;

/** 방향키 입력 → 4비트 숫자 (네트워크로 보낼 때) */
export function encodeInput(input: MoveInput): number {
  return (
    (input.up ? BIT.up : 0) |
    (input.down ? BIT.down : 0) |
    (input.left ? BIT.left : 0) |
    (input.right ? BIT.right : 0)
  );
}

export function decodeInput(bits: number): MoveInput {
  return {
    up: (bits & BIT.up) !== 0,
    down: (bits & BIT.down) !== 0,
    left: (bits & BIT.left) !== 0,
    right: (bits & BIT.right) !== 0,
  };
}
