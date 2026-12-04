// 얼음 미끄럼 (src/ice.ts): 언 물 위를 걷고 미끄러짐, 땅에서는 평소와 똑같음, 녹으면 땅으로
import { describe, expect, it } from 'vitest';
import {
  ICE_GRIP,
  MAP_DATA,
  TILE_GID,
  TILE_SIZE,
  WALK_SPEED,
  boxBlocked,
  collisionGrid,
  iceMask,
  isFrozenWater,
  mapLayer,
  onIce,
  slidingOnIce,
  stepMove,
  stepSlide,
  thawRescue,
  tileCenter,
  withIce,
  type CollisionGrid,
  type MoveInput,
} from '../src/index.ts';

const NONE: MoveInput = { up: false, down: false, left: false, right: false };
const RIGHT: MoveInput = { ...NONE, right: true };
const DOWN: MoveInput = { ...NONE, down: true };
const DT = 0.05;

/** 20×5 칸: 가운데 줄 x 3~16이 얼음(물), 나머지 땅. 테두리 막힘 */
function rink(): { grid: CollisionGrid; ice: Uint8Array } {
  const w = 20;
  const h = 5;
  const blocked = new Uint8Array(w * h);
  const ice = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) blocked[i] = 1;
      else if (x >= 3 && x <= 16) {
        blocked[i] = 1; // 물
        ice[i] = 1;
      }
    }
  return { grid: { width: w, height: h, blocked }, ice };
}

describe('얼음 미끄럼', () => {
  it('얼지 않은 날(ice 없음)은 stepMove와 똑같고 속도는 0', () => {
    const { grid } = rink();
    const pos = tileCenter({ tileX: 1, tileY: 2 });
    const a = stepSlide(grid, null, pos, { vx: 50, vy: 0 }, RIGHT, DT);
    const b = stepMove(grid, pos, RIGHT, DT);
    expect(a).toMatchObject({ x: b.x, y: b.y, facing: b.facing, moving: b.moving, vx: 0, vy: 0 });
    // 물은 막힘
    let p = { ...pos };
    for (let i = 0; i < 40; i++) p = stepSlide(grid, null, p, { vx: 0, vy: 0 }, RIGHT, DT);
    expect(p.x).toBeLessThan(3 * TILE_SIZE);
  });

  it('얼음 위로 걸어 들어가고, 손을 떼도 한동안 미끄러지다 멈춤', () => {
    const { grid, ice } = rink();
    let p = { ...tileCenter({ tileX: 1, tileY: 2 }), vx: 0, vy: 0 };
    // 땅에서는 누르면 바로 걷는 속도
    p = { ...p, ...stepSlide(grid, ice, p, p, RIGHT, DT) };
    expect(p.vx).toBe(WALK_SPEED);
    while (!onIce(grid, ice, p)) p = { ...p, ...stepSlide(grid, ice, p, p, RIGHT, DT) };
    const start = p.x;
    let ticks = 0;
    let r = stepSlide(grid, ice, p, p, NONE, DT);
    expect(r.moving).toBe(false);
    expect(r.vx).toBeCloseTo(WALK_SPEED * (1 - ICE_GRIP));
    while (r.vx !== 0 && ticks < 200) {
      p = { ...p, ...r };
      r = stepSlide(grid, ice, p, p, NONE, DT);
      ticks++;
    }
    expect(r.vx).toBe(0);
    // 걷는 속도에서 손을 떼면 두 칸쯤 더 감
    expect(r.x - start).toBeGreaterThan(1.5 * TILE_SIZE);
    expect(r.x - start).toBeLessThan(4 * TILE_SIZE);
  });

  it('얼음에서 방향을 틀면 천천히 돎, 벽에 부딪힌 축은 0', () => {
    const { grid, ice } = rink();
    let p = { ...tileCenter({ tileX: 8, tileY: 2 }), vx: WALK_SPEED, vy: 0 };
    p = { ...p, ...stepSlide(grid, ice, p, p, DOWN, DT) };
    // 아래로 눌러도 오른쪽으로 계속 감
    expect(p.vx).toBeGreaterThan(WALK_SPEED * 0.8);
    expect(p.vy).toBeCloseTo(WALK_SPEED * ICE_GRIP);
    // 아래 벽(테두리)에 닿으면 vy = 0
    for (let i = 0; i < 40; i++) p = { ...p, ...stepSlide(grid, ice, p, p, DOWN, DT) };
    expect(p.vy).toBe(0);
    expect(boxBlocked(grid, p.x, p.y) && !onIce(grid, ice, p)).toBe(false);
  });

  it('같은 입력이면 같은 결과 (서버 판정·클라이언트 예측)', () => {
    const { grid, ice } = rink();
    const inputs = [RIGHT, RIGHT, RIGHT, DOWN, NONE, NONE, RIGHT, NONE, NONE, NONE];
    const run = () => {
      let p = { ...tileCenter({ tileX: 2, tileY: 2 }), vx: 0, vy: 0 };
      for (let i = 0; i < 60; i++)
        p = { ...p, ...stepSlide(grid, ice, p, p, inputs[i % inputs.length]!, DT) };
      return p;
    };
    expect(run()).toEqual(run());
  });

  it('지도: 물 칸이 얼음, 얼음 충돌은 다시 씀, 언 맵은 눈 오는 날만', () => {
    const map = MAP_DATA.town;
    const ice = iceMask(map);
    expect(iceMask(map)).toBe(ice);
    const ground = mapLayer(map, 'ground').data!;
    const i = ice.indexOf(1);
    expect(i).toBeGreaterThan(-1);
    expect(ground[i]).toBe(TILE_GID.WATER);
    const grid = collisionGrid(map);
    expect(grid.blocked[i]).toBe(1);
    const g = withIce(grid, ice);
    expect(g.blocked[i]).toBe(0);
    expect(withIce(grid, ice)).toBe(g);
    expect(isFrozenWater('town', 'snow')).toBe(true);
    expect(isFrozenWater('town', 'sunny')).toBe(false);
    expect(isFrozenWater('beach', 'snow')).toBe(false);
  });

  it('녹으면 물 위에 있던 사람은 시작 자리에서 걸어갈 수 있는 가장 가까운 땅으로', () => {
    const { grid } = rink();
    const home = tileCenter({ tileX: 1, tileY: 2 });
    expect(thawRescue(grid, home, home)).toBeNull();
    // 왼쪽 땅이 가까움 (오른쪽 땅 17~18은 시작 자리와 물로 끊겨 있음 → 녹으면 못 감)
    expect(thawRescue(grid, tileCenter({ tileX: 4, tileY: 2 }), home)).toEqual(
      tileCenter({ tileX: 2, tileY: 2 }),
    );
    // 오른쪽 끝(외딴 땅 바로 옆)이어도 시작 자리 쪽 땅으로
    expect(thawRescue(grid, tileCenter({ tileX: 16, tileY: 2 }), home)).toEqual(
      tileCenter({ tileX: 2, tileY: 2 }),
    );
  });

  it('지도 가장자리에 닿은 물(바다)은 얼지 않고 안쪽 연못만', () => {
    // 6×5: 맨 아래 줄은 바다(가장자리), 가운데 (2,1)~(3,2)는 연못, 연못 하나는 장식(다리) 밑
    const W = TILE_GID.WATER;
    const G = 1;
    const ground = [
      G,
      G,
      G,
      G,
      G,
      G,
      G,
      G,
      W,
      W,
      G,
      G,
      G,
      G,
      W,
      W,
      G,
      G,
      G,
      G,
      G,
      G,
      G,
      G,
      W,
      W,
      W,
      W,
      W,
      W,
    ];
    const decor = new Array(30).fill(0);
    decor[9] = 99;
    const map = {
      width: 6,
      height: 5,
      tilewidth: 16,
      tileheight: 16,
      layers: [
        { name: 'ground', type: 'tilelayer', data: ground },
        { name: 'decor', type: 'tilelayer', data: decor },
      ],
    } as unknown as Parameters<typeof iceMask>[0];
    const ice = iceMask(map);
    expect([...ice.keys()].filter((i) => ice[i])).toEqual([8, 14, 15]);
  });

  it('언 날 땅 위에서 걷는 것은 미끄럼이 아님 (낚싯대를 던질 수 있음)', () => {
    const { grid, ice } = rink();
    const land = tileCenter({ tileX: 1, tileY: 2 });
    const walk = stepSlide(grid, ice, land, { vx: 0, vy: 0 }, RIGHT, DT);
    expect(walk.vx).toBeGreaterThan(0);
    expect(slidingOnIce(grid, ice, walk, walk)).toBe(false);
    const onRink = tileCenter({ tileX: 5, tileY: 2 });
    expect(slidingOnIce(grid, ice, onRink, { vx: 10, vy: 0 })).toBe(true);
    expect(slidingOnIce(grid, ice, onRink, { vx: 0, vy: 0 })).toBe(false);
    expect(slidingOnIce(grid, null, onRink, { vx: 10, vy: 0 })).toBe(false);
  });

  it('얼음 날의 위치·속도는 보내는 값(float32) 그대로', () => {
    const { grid, ice } = rink();
    let p = { x: 50.123456789, y: 40.987654321, vx: 33.333333333, vy: 0 };
    for (let i = 0; i < 5; i++) {
      p = { ...p, ...stepSlide(grid, ice, p, p, RIGHT, DT) };
      for (const v of [p.x, p.y, p.vx, p.vy]) expect(Math.fround(v)).toBe(v);
    }
  });
});
