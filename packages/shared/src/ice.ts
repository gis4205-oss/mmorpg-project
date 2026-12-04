// 얼음 미끄럼: 눈 오는 날 언 물(연못·습지·숲 개울 — weather.ts isFrozenWater) 위를 걸을 수 있고, 얼음 위에서는 미끄러짐.
// 얼음 위 속도는 누른 방향 쪽으로 조금씩만 바뀜(관성) → 손을 떼도 주르륵, 방향을 틀면 크게 돎. 땅에 닿으면 바로 평소처럼.
// 서버(판정)와 클라이언트(예측)가 같은 stepSlide를 씀 → 같은 입력·속도면 같은 위치. 속도는 Player.vx·vy로 보내 예측 보정에 씀
import { TILE_SIZE, WALK_SPEED } from './constants.ts';
import { velocityFromInput, type MoveInput } from './movement.ts';
import {
  TILE_GID,
  boxBlocked,
  moveBox,
  stepMove,
  type CollisionGrid,
  type StepResult,
  type Vec,
} from './world/collision.ts';
import { mapLayer, type TiledMap } from './world/maps.ts';

/** 얼음 위에서 한 틱(50ms)에 누른 방향 속도 쪽으로 다가가는 비율 (작을수록 더 미끄러움) */
export const ICE_GRIP = 0.12;
/** 손을 뗀 채 이보다 느려지면 멈춤 (px/s) */
export const ICE_STOP = 4;

export interface Velocity {
  vx: number;
  vy: number;
}

export interface SlideResult extends StepResult, Velocity {}

const masks = new WeakMap<TiledMap, Uint8Array>();

/**
 * 얼 수 있는 물 칸 (바닥이 물이고 장식이 없는 칸) — 1이면 얼음. 얼었는지는 날씨로 (isFrozenWater). 지도마다 한 번만 계산.
 * 지도 가장자리에 닿은 물(섬을 둘러싼 바다)은 얼지 않음 — 연못·습지·개울만 (바다를 건너 외딴 땅에 갇히지 않게)
 */
export function iceMask(map: TiledMap): Uint8Array {
  const known = masks.get(map);
  if (known) return known;
  const { width: w, height: h } = map;
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const water = (i: number) => ground[i] === TILE_GID.WATER;
  // 가장자리 물에서 이어진 물 = 바다
  const sea = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && water(i)) {
      sea[i] = 1;
      stack.push(i);
    }
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = Math.floor(i / w);
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (!sea[j] && water(j)) {
        sea[j] = 1;
        stack.push(j);
      }
    }
  }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = water(i) && !sea[i] && !decor[i] ? 1 : 0;
  masks.set(map, out);
  return out;
}

const iceGrids = new WeakMap<CollisionGrid, WeakMap<Uint8Array, CollisionGrid>>();

/** 얼음 칸을 지나갈 수 있게 한 충돌 (같은 grid·ice면 같은 것을 다시 씀) */
export function withIce(grid: CollisionGrid, ice: Uint8Array): CollisionGrid {
  let byIce = iceGrids.get(grid);
  if (!byIce) iceGrids.set(grid, (byIce = new WeakMap()));
  let g = byIce.get(ice);
  if (!g) {
    const blocked = grid.blocked.slice();
    for (let i = 0; i < blocked.length; i++) if (ice[i]) blocked[i] = 0;
    g = { width: grid.width, height: grid.height, blocked };
    byIce.set(ice, g);
  }
  return g;
}

/** 발 위치(가운데)가 얼음 칸 위인지 */
export function onIce(grid: CollisionGrid, ice: Uint8Array | null, pos: Vec): boolean {
  if (!ice) return false;
  const tx = Math.floor(pos.x / TILE_SIZE);
  const ty = Math.floor(pos.y / TILE_SIZE);
  if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) return false;
  return ice[ty * grid.width + tx] === 1;
}

/**
 * 한 틱 이동 + 얼음 미끄럼. ice가 없으면(얼지 않은 날) stepMove와 똑같음.
 * 얼음 위: 속도가 누른 방향 쪽으로 ICE_GRIP만큼씩 바뀜, 벽에 부딪힌 축은 0. 땅 위: 누른 방향 속도 그대로.
 * moving은 누르고 있을 때만 (손을 떼고 미끄러질 때는 선 채로 미끄러지는 모습)
 */
export function stepSlide(
  grid: CollisionGrid,
  ice: Uint8Array | null,
  pos: Vec,
  vel: Velocity,
  input: MoveInput,
  dtSec: number,
  speed = WALK_SPEED,
): SlideResult {
  if (!ice) return { ...stepMove(grid, pos, input, dtSec, speed), vx: 0, vy: 0 };
  const g = withIce(grid, ice);
  const want = velocityFromInput(input, speed);
  let { vx, vy } = vel;
  if (onIce(grid, ice, pos)) {
    vx += (want.vx - vx) * ICE_GRIP;
    vy += (want.vy - vy) * ICE_GRIP;
    if (!want.facing && Math.hypot(vx, vy) < ICE_STOP) vx = vy = 0;
  } else {
    vx = want.vx;
    vy = want.vy;
  }
  const r = moveBox(g, pos, vx, vy, dtSec);
  if (r.hitX) vx = 0;
  if (r.hitY) vy = 0;
  // 서버가 보내는 값(float32)과 똑같이 맞춤 → 클라이언트가 받은 값에서 다시 계산해도 얼음 경계 판정이 같음
  return {
    x: Math.fround(r.x),
    y: Math.fround(r.y),
    vx: Math.fround(vx),
    vy: Math.fround(vy),
    facing: want.facing,
    moving: want.facing !== null,
  };
}

/** 미끄러지는 중인지 (손을 떼도 다음 틱을 계산·전송해야 함) */
export const sliding = (v: Velocity) => v.vx !== 0 || v.vy !== 0;

/**
 * 얼음 위에서 미끄러지는 중 (낚싯대 못 던짐). 언 날 땅 위에서는 걷는 속도가 vx·vy에 남지만(얼음에 들어설 때 관성)
 * 그건 미끄럼이 아님 — 발밑이 얼음일 때만
 */
export const slidingOnIce = (grid: CollisionGrid, ice: Uint8Array | null, pos: Vec, v: Velocity) =>
  onIce(grid, ice, pos) && sliding(v);

/**
 * 얼음이 녹았을 때(날씨가 바뀜) 물 위에 서 있으면, 맵 시작 자리(home)에서 걸어갈 수 있는 땅 중 가장 가까운 칸 가운데로.
 * 막히지 않았으면 null (그대로). 걸어갈 수 있는 땅이 하나도 없으면 home
 */
export function thawRescue(grid: CollisionGrid, pos: Vec, home: Vec): Vec | null {
  if (!boxBlocked(grid, pos.x, pos.y)) return null;
  const { width: w, height: h } = grid;
  const center = (i: number) => ({
    x: (i % w) * TILE_SIZE + TILE_SIZE / 2,
    y: Math.floor(i / w) * TILE_SIZE + TILE_SIZE / 2,
  });
  const free = (i: number) => !boxBlocked(grid, center(i).x, center(i).y);
  const tileOf = (v: Vec) => {
    const tx = Math.floor(v.x / TILE_SIZE);
    const ty = Math.floor(v.y / TILE_SIZE);
    return tx < 0 || ty < 0 || tx >= w || ty >= h ? -1 : ty * w + tx;
  };
  const near = (i: number) => {
    const x = i % w;
    const y = Math.floor(i / w);
    return [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]
      .filter(([nx, ny]) => nx! >= 0 && ny! >= 0 && nx! < w && ny! < h)
      .map(([nx, ny]) => ny! * w + nx!);
  };
  // 시작 자리에서 걸어갈 수 있는 칸
  const reach = new Uint8Array(w * h);
  const start = tileOf(home);
  if (start < 0 || !free(start)) return home;
  reach[start] = 1;
  const stack = [start];
  while (stack.length)
    for (const j of near(stack.pop()!))
      if (!reach[j] && free(j)) {
        reach[j] = 1;
        stack.push(j);
      }
  // 서 있던 칸에서 가장 가까운, 걸어갈 수 있는 칸 (사이에 무엇이 있든 칸 수로)
  const from = tileOf(pos);
  if (from < 0) return home;
  const seen = new Uint8Array(w * h);
  seen[from] = 1;
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    if (reach[i]) return center(i);
    for (const j of near(i))
      if (!seen[j]) {
        seen[j] = 1;
        queue.push(j);
      }
  }
  return home;
}
