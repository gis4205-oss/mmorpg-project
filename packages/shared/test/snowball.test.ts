// 눈싸움 날아가는 길 (snowball.ts snowFlight)
import { describe, expect, it } from 'vitest';
import {
  SNOWBALL_HIT_SIDE,
  SNOWBALL_RANGE,
  TILE_SIZE,
  itemUses,
  snowFlight,
  tileCenter,
} from '../src/index.ts';
import type { CollisionGrid } from '../src/world/collision.ts';

/** 20×5 빈 맵, blocked에 적은 칸만 막힘 */
function grid(blocked: [number, number][] = []): CollisionGrid {
  const g = { width: 20, height: 5, blocked: new Uint8Array(100) };
  for (const [x, y] of blocked) g.blocked[y * 20 + x] = 1;
  return g as unknown as CollisionGrid;
}

const from = tileCenter({ tileX: 2, tileY: 2 });

describe('snowFlight', () => {
  it('아무도 없으면 SNOWBALL_RANGE칸 날아가 떨어짐', () => {
    const f = snowFlight(grid(), from, 'right', []);
    expect(f.hit).toBeUndefined();
    expect(f.toX - from.x).toBe(SNOWBALL_RANGE * TILE_SIZE);
    expect(f.toY).toBe(from.y);
  });

  it('막힌 칸 앞에서 멈춤', () => {
    const f = snowFlight(grid([[5, 2]]), from, 'right', []);
    expect(Math.floor(f.toX / TILE_SIZE)).toBe(4);
  });

  it('줄 가까이 있는 사람 중 가장 가까운 사람이 맞음, 뒤·옆으로 먼 사람·벽 뒤 사람은 안 맞음', () => {
    const at = (tx: number, dy = 0) => ({ ...tileCenter({ tileX: tx, tileY: 2 }), y: from.y + dy });
    const near = { id: 'near', ...at(5, SNOWBALL_HIT_SIDE - 1) };
    const far = { id: 'far', ...at(4) };
    const behind = { id: 'behind', ...at(1) };
    const aside = { id: 'aside', ...at(3, SNOWBALL_HIT_SIDE + 2) };
    expect(snowFlight(grid(), from, 'right', [near, far, behind, aside]).hit).toBe('far');
    expect(snowFlight(grid(), from, 'right', [near, behind, aside]).hit).toBe('near');
    expect(snowFlight(grid(), from, 'left', [near, far, behind]).hit).toBe('behind');
    expect(snowFlight(grid([[4, 2]]), from, 'right', [near]).hit).toBeUndefined();
    // 맞으면 그 사람 자리에서 멈춤
    expect(snowFlight(grid(), from, 'right', [far]).toX).toBe(far.x);
  });

  it('최대 사거리·벽 경계 밖은 안 맞음 (경계 안은 맞음)', () => {
    const max = SNOWBALL_RANGE * TILE_SIZE;
    const at = (dx: number) => ({ id: 'p', x: from.x + dx, y: from.y });
    expect(snowFlight(grid(), from, 'right', [at(max)]).hit).toBe('p');
    expect(snowFlight(grid(), from, 'right', [at(max + 1)]).hit).toBeUndefined();
    // 5번 칸이 막힘: 경계(5 × 16 = 80px) 바로 앞까지
    const wall = 5 * TILE_SIZE - from.x;
    expect(snowFlight(grid([[5, 2]]), from, 'right', [at(wall - 1)]).hit).toBe('p');
    expect(snowFlight(grid([[5, 2]]), from, 'right', [at(wall + 1)]).hit).toBeUndefined();
  });

  it('겹쳐 선 사람은 안 맞음, 너무 먼 사람도', () => {
    const same = { id: 'same', x: from.x + 1, y: from.y };
    const away = { id: 'away', ...tileCenter({ tileX: 2 + SNOWBALL_RANGE + 2, tileY: 2 }) };
    expect(snowFlight(grid(), from, 'right', [same, away]).hit).toBeUndefined();
  });

  it('눈덩이 설명 카드에 던지기', () => {
    expect(itemUses('snowball').join(' ')).toContain('던져');
  });
});
