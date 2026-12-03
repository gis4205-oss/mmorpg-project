// 섬 생성기 (docs/ISLAND_DESIGN.md): 시드 하나로 내 농장 섬 지도(Tiled JSON 모양)를 만듦.
// 서버(충돌·판정)와 클라이언트(그리기)가 같은 함수로 같은 지도를 만들어서 DB에는 시드만 저장.
// - 고정 뼈대: 집·집 문·출하함·상자·화덕·집 앞 길·동쪽 마을 문·처음 서는 자리는 모든 섬이 지금 농장(classic)과 같은 자리
// - 섬마다 다른 것: 해안선, 연못, 경작지 위치, 1·2차 확장 구역, 나무·바위·꽃 (섬 성격에 따라)
import { MAP_DATA, type TiledMap } from './world/maps.ts';
import { mapInfoOf, type MapInfo } from './world/collision.ts';
import {
  BLOCKING_DECOR_TILES,
  BLOCKING_GROUND_TILES,
  TILE,
  TILESET_INFO,
} from './world/tileIds.ts';

export const ISLAND_W = 40;
export const ISLAND_H = 30;
/** 기존 캐릭터의 섬 = 지금 농장(farm.json) */
export const CLASSIC_ISLAND = 'classic';
/** 섬 고르기: 후보 수·다시 뽑기 횟수 */
export const ISLAND_CHOICES = 4;
export const ISLAND_REROLLS = 3;
/** 섬 이사 (잡화점): 값. 농장의 꾸미기·작물·스프링클러를 다 치워야 함 (갈아 둔 흙은 사라짐) */
export const ISLAND_MOVE_PRICE = 5000;

/** C→S: 섬 이사 (잡화점 가까이에서) */
export interface IslandMoveMessage {
  req: string;
  seed: string;
}

/** 이사할 수 없는 이유 (없으면 null). farmDecor = 농장에 놓은 꾸미기·상자 수 */
export function islandMoveProblem(p: {
  gold: number;
  current: string;
  seed: string;
  farmDecor: number;
  crops: number;
  sprinklers: number;
}): string | null {
  if (!isIslandSeed(p.seed) || p.seed === CLASSIC_ISLAND) return '고를 수 없는 섬이에요.';
  if (p.seed === p.current) return '지금 사는 섬이에요.';
  if (p.gold < ISLAND_MOVE_PRICE)
    return `섬 이사는 ${ISLAND_MOVE_PRICE.toLocaleString('ko-KR')}G예요. 골드가 모자라요.`;
  if (p.farmDecor > 0) return '농장에 놓은 꾸미기·보관 상자를 낫으로 모두 거둬 주세요.';
  if (p.crops > 0 || p.sprinklers > 0) return '밭의 작물과 스프링클러를 모두 치워 주세요.';
  return null;
}

/** 칸 영역 [x, y, 폭, 높이] */
export type Rect = readonly [number, number, number, number];

export type IslandMood = 'flower' | 'pine' | 'stone' | 'lake' | 'sand';

export const ISLAND_MOODS: Record<IslandMood, { name: string; desc: string }> = {
  flower: { name: '꽃바람 섬', desc: '들꽃이 가득한 섬' },
  pine: { name: '솔숲 섬', desc: '나무가 우거진 섬' },
  stone: { name: '돌담 섬', desc: '바위가 많은 섬' },
  lake: { name: '물안개 섬', desc: '연못이 큰 섬' },
  sand: { name: '햇모래 섬', desc: '모래사장이 넓은 섬' },
};

export interface IslandLayout {
  seed: string;
  mood: IslandMood;
  name: string;
  map: TiledMap;
  /** 처음 경작지 (울타리 안 흙) */
  field: Rect;
  /** 1·2차 확장 구역 (풀밭, 넓히면 괭이로 갈 수 있음) */
  expansions: readonly [Rect, Rect];
}

// ── 시드 ──────────────────────────────────────────────

const SEED_RE = /^[a-z0-9]{6,12}$/;
export const isIslandSeed = (v: unknown): v is string =>
  typeof v === 'string' && (v === CLASSIC_ISLAND || SEED_RE.test(v));

/** 새 섬 시드 (소문자·숫자 8자) */
export function randomIslandSeed(rand: () => number = Math.random): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(rand() * chars.length)];
  return s;
}

/** 문자열 → 32비트 정수 (FNV-1a) */
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 같은 시드면 같은 수열 (mulberry32) */
function rng(seed: string): () => number {
  let a = hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── 지도 만들기 도구 ──────────────────────────────────

class Grid {
  ground: number[];
  decor: number[];
  /** 다른 것이 들어오면 안 되는 칸 (뼈대·경작지·확장 구역·길) */
  reserved: Uint8Array;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.ground = new Array(w * h).fill(TILE.GRASS);
    this.decor = new Array(w * h).fill(0);
    this.reserved = new Uint8Array(w * h);
  }
  in(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  i(x: number, y: number) {
    return y * this.w + x;
  }
  g(x: number, y: number) {
    return this.ground[this.i(x, y)]!;
  }
  setG(x: number, y: number, gid: number) {
    if (this.in(x, y)) this.ground[this.i(x, y)] = gid;
  }
  setD(x: number, y: number, gid: number) {
    if (this.in(x, y)) this.decor[this.i(x, y)] = gid;
  }
  reserve([x, y, w, h]: Rect, margin = 0) {
    for (let j = y - margin; j < y + h + margin; j++)
      for (let k = x - margin; k < x + w + margin; k++)
        if (this.in(k, j)) this.reserved[this.i(k, j)] = 1;
  }

  blocked(x: number, y: number) {
    if (!this.in(x, y)) return true;
    const i = this.i(x, y);
    return BLOCKING_GROUND_TILES.has(this.ground[i]!) || BLOCKING_DECOR_TILES.has(this.decor[i]!);
  }
}

const S = TILESET_INFO.size;

function toTiled(g: Grid, objects: Record<string, unknown>[]): TiledMap {
  const layer = (id: number, name: string, data: number[]) => ({
    id,
    name,
    type: 'tilelayer',
    x: 0,
    y: 0,
    width: g.w,
    height: g.h,
    opacity: 1,
    visible: name !== 'collision',
    data,
  });
  const collision = g.ground.map((gid, i) =>
    BLOCKING_GROUND_TILES.has(gid) || BLOCKING_DECOR_TILES.has(g.decor[i]!) ? TILE.COLLIDE : 0,
  );
  return {
    type: 'map',
    version: '1.10',
    orientation: 'orthogonal',
    renderorder: 'right-down',
    infinite: false,
    width: g.w,
    height: g.h,
    tilewidth: S,
    tileheight: S,
    nextlayerid: 5,
    nextobjectid: objects.length + 1,
    layers: [
      layer(1, 'ground', g.ground),
      layer(2, 'decor', g.decor),
      layer(3, 'collision', collision),
      {
        id: 4,
        name: 'objects',
        type: 'objectgroup',
        objects: objects.map((o, i) => ({ id: i + 1, rotation: 0, visible: true, ...o })),
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: TILESET_INFO.name,
        image: '../../client/public/assets/tiles.png',
        imagewidth: TILESET_INFO.columns * S,
        imageheight: TILESET_INFO.rows * S,
        columns: TILESET_INFO.columns,
        tilecount: TILESET_INFO.columns * TILESET_INFO.rows,
        tilewidth: S,
        tileheight: S,
        margin: 0,
        spacing: 0,
      },
    ],
  } as unknown as TiledMap;
}

const point = (name: string, type: string, tx: number, ty: number, props: unknown[] = []) => ({
  name,
  type,
  x: tx * S,
  y: ty * S,
  width: S,
  height: S,
  properties: props,
});

// ── 고정 뼈대 (classic 농장과 같은 자리) ────────────────

/** 집·집 앞 마당 */
const HOUSE_AREA: Rect = [4, 2, 13, 9];
/** 집 문 → 아래 길 */
const PATH_DOWN: Rect = [9, 8, 1, 6];
/** 동쪽 마을 문까지 큰 길 (바다 위면 다리) */
const PATH_EAST: Rect = [9, 14, 31, 2];
/** 처음 경작지 크기 (classic 14 × 8 = 112칸) */
const FIELD_SIZE = [14, 8] as const;
/** 확장 구역 크기 (classic 9 × 10 = 90칸, 15 × 9 = 135칸). 섬마다 가로세로를 바꿀 수 있음 */
const EXPANSION_SIZES = [
  [9, 10],
  [15, 9],
] as const;

function skeleton(g: Grid, objects: Record<string, unknown>[]) {
  // 집 (지붕 2줄 + 처마 + 벽 2줄), 창문 두 개, 열린 문
  const [bx, by, bw] = [6, 3, 7];
  for (let i = 0; i < bw; i++) {
    g.setD(bx + i, by, TILE.ROOF);
    g.setD(bx + i, by + 1, TILE.ROOF);
    g.setD(bx + i, by + 2, TILE.ROOF_EAVE);
    g.setD(bx + i, by + 3, i === 1 || i === 5 ? TILE.WINDOW : TILE.WALL);
    g.setD(bx + i, by + 4, TILE.WALL);
  }
  g.setD(9, 7, TILE.DOOR_OPEN);
  g.setD(14, 7, TILE.BIN);
  g.setD(15, 7, TILE.CHEST);
  g.setD(5, 7, TILE.FLOWER_POT);
  for (const [x, y, w, h] of [PATH_DOWN, PATH_EAST])
    for (let j = y; j < y + h; j++) for (let k = x; k < x + w; k++) g.setG(k, j, TILE.PATH);
  g.reserve(HOUSE_AREA);
  g.reserve(PATH_DOWN, 1);
  g.reserve(PATH_EAST, 1);
  objects.push(point('spawn', 'spawn', 9, 9));
  objects.push(point('shipping_bin', 'point', 14, 7));
  objects.push(point('stove', 'point', 11, 9));
  objects.push({
    ...point('to_town', 'portal', 39, 14, [
      { name: 'target_map', type: 'string', value: 'town' },
      { name: 'target_x', type: 'int', value: 2 },
      { name: 'target_y', type: 'int', value: 19 },
    ]),
    height: 2 * S,
  });
  objects.push(
    point('to_house', 'portal', 9, 7, [
      { name: 'target_map', type: 'string', value: 'house' },
      { name: 'target_x', type: 'int', value: 9 },
      { name: 'target_y', type: 'int', value: 9 },
    ]),
  );
}

// ── 바다·해안선 ─────────────────────────────────────

/** 섬 모양: 가운데에서 방향마다 다른 반지름(부드럽게 이어진 16방향). 바깥은 바다, 물가는 모래 */
function coastline(g: Grid, rand: () => number, mood: IslandMood) {
  const n = 16;
  const wob = Array.from({ length: n }, () => 0.74 + rand() * 0.3);
  // 곶·만 몇 개 (튀어나오거나 깊이 들어간 곳)
  for (let k = 0; k < 2 + Math.floor(rand() * 3); k++)
    wob[Math.floor(rand() * n)]! += rand() < 0.5 ? 0.16 : -0.14;
  const radius = (a: number) => {
    const t = ((a / (Math.PI * 2)) * n + n) % n;
    const i = Math.floor(t);
    const f = t - i;
    return wob[i]! * (1 - f) + wob[(i + 1) % n]! * f;
  };
  const cx = g.w / 2;
  const cy = g.h / 2;
  const rx = g.w / 2 + 1.5;
  const ry = g.h / 2 + 1;
  const sandWidth = mood === 'sand' ? 0.16 : 0.08;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = Math.hypot(dx, dy) / radius(Math.atan2(dy, dx));
      if (d >= 1) g.setG(x, y, TILE.WATER);
      else if (d >= 1 - sandWidth) g.setG(x, y, TILE.SAND);
    }
  // 고정 뼈대 자리는 늘 땅 (집 둘레 1칸까지)
  const land = (r: Rect, margin: number) => {
    const [x, y, w, h] = r;
    for (let j = y - margin; j < y + h + margin; j++)
      for (let k = x - margin; k < x + w + margin; k++)
        if (g.in(k, j) && g.g(k, j) !== TILE.PATH) g.setG(k, j, TILE.GRASS);
  };
  land(HOUSE_AREA, 1);
  land(PATH_DOWN, 1);
  // 동쪽 큰 길: 땅 위는 길, 바다 위는 다리(길 타일, 지나갈 수 있음)
  for (let x = PATH_EAST[0]; x < PATH_EAST[0] + PATH_EAST[2]; x++)
    for (let y = PATH_EAST[1]; y < PATH_EAST[1] + PATH_EAST[3]; y++) g.setG(x, y, TILE.PATH);
}

/** 바다 옆 풀은 모래로 (물가가 자연스럽게) */
function beaches(g: Grid) {
  const next: [number, number][] = [];
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if (g.g(x, y) !== TILE.GRASS || g.reserved[g.i(x, y)]) continue;
      const nearWater = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => g.in(x + dx!, y + dy!) && g.g(x + dx!, y + dy!) === TILE.WATER);
      if (nearWater) next.push([x, y]);
    }
  for (const [x, y] of next) g.setG(x, y, TILE.SAND);
}

// ── 경작지·확장 구역 ───────────────────────────────────

/** 경작지: 흙 + 울타리(바깥 1칸), 울타리 위쪽 또는 아래쪽 가운데 입구 → 큰 길까지 길 */
function field(g: Grid, r: Rect) {
  const [x, y, w, h] = r;
  for (let j = y; j < y + h; j++) for (let k = x; k < x + w; k++) g.setG(k, j, TILE.SOIL);
  for (let k = x - 1; k <= x + w; k++) {
    g.setD(k, y - 1, TILE.FENCE);
    g.setD(k, y + h, TILE.FENCE);
  }
  for (let j = y - 1; j <= y + h; j++) {
    g.setD(x - 1, j, TILE.FENCE);
    g.setD(x + w, j, TILE.FENCE);
  }
  // 입구: 큰 길(14~15줄) 쪽
  const gx = x + Math.floor(w / 2) - 1;
  const above = y > PATH_EAST[1];
  const gy = above ? y - 1 : y + h;
  g.setD(gx, gy, 0);
  g.setD(gx + 1, gy, 0);
  // 입구 → 큰 길까지 두 칸 폭 길
  const from = above ? PATH_EAST[1] + PATH_EAST[3] : gy + 1;
  const to = above ? gy : PATH_EAST[1] - 1;
  for (let j = Math.min(from, to); j <= Math.max(from, to); j++) {
    for (const k of [gx, gx + 1]) {
      if (g.g(k, j) === TILE.SOIL) continue;
      g.setG(k, j, TILE.PATH);
      g.setD(k, j, 0);
      g.reserved[g.i(k, j)] = 1;
    }
  }
  g.reserve([x - 1, y - 1, w + 2, h + 2]);
}

/** 경작지·확장 구역이 들어갈 세 구역 [x, y, 폭, 높이] (둘레 한 칸 포함). 집·큰 길과 겹치지 않음 */
const ZONES: readonly Rect[] = [
  [17, 1, 22, 12],
  [1, 17, 19, 12],
  [20, 17, 19, 12],
];

const fitsZone = (w: number, h: number, [, , zw, zh]: Rect) => w + 2 <= zw && h + 2 <= zh;

function shuffle<T>(rand: () => number, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** r 안은 풀밭으로, 둘레 한 칸의 바다는 모래로 (지나갈 수 있게) */
function landFill(g: Grid, r: Rect): Rect {
  const [x, y, w, h] = r;
  for (let j = y - 1; j < y + h + 1; j++)
    for (let k = x - 1; k < x + w + 1; k++) {
      if (!g.in(k, j) || g.g(k, j) === TILE.PATH) continue;
      const inside = k >= x && k < x + w && j >= y && j < y + h;
      if (inside) g.setG(k, j, TILE.GRASS);
      else if (g.g(k, j) === TILE.WATER) g.setG(k, j, TILE.SAND);
    }
  return r;
}

// ── 연못·나무·바위·꽃 ─────────────────────────────────

function pond(g: Grid, rand: () => number, size: number) {
  const w = size + 2;
  const h = Math.max(2, size - 1) + 2;
  // 연못 자리: 예약·바다만 아니면 됨 (모래 위도 괜찮음), 작게도 한 번 더. 그리는 것은 고른 자리 안에서만
  const r = findPondSpot(g, rand, w + 2, h + 2) ?? findPondSpot(g, rand, w, h);
  if (!r) return;
  const [x, y, rw, rh] = r;
  const cx = x + rw / 2;
  const cy = y + rh / 2;
  for (let j = y; j < y + rh; j++)
    for (let k = x; k < x + rw; k++) {
      const dx = (k + 0.5 - cx) / ((rw - 1) / 2);
      const dy = (j + 0.5 - cy) / ((rh - 1) / 2);
      const d = Math.hypot(dx, dy);
      if (d < 0.75) g.setG(k, j, TILE.WATER);
      else if (d < 1.05) g.setG(k, j, TILE.SAND);
    }
  g.reserve(r);
}

function findPondSpot(g: Grid, rand: () => number, w: number, h: number): Rect | null {
  const spots: Rect[] = [];
  for (let y = 2; y + h <= g.h - 2; y++)
    for (let x = 1; x + w <= g.w - 1; x++) {
      let ok = true;
      for (let j = y; j < y + h && ok; j++)
        for (let k = x; k < x + w; k++)
          if (g.reserved[g.i(k, j)] || g.g(k, j) === TILE.WATER) {
            ok = false;
            break;
          }
      if (ok) spots.push([x, y, w, h]);
    }
  return spots.length ? spots[Math.floor(rand() * spots.length)]! : null;
}

function scatterDecor(
  g: Grid,
  rand: () => number,
  count: number,
  place: (x: number, y: number) => boolean,
) {
  let n = 0;
  for (let t = 0; n < count && t < count * 30; t++) {
    const x = 1 + Math.floor(rand() * (g.w - 2));
    const y = 2 + Math.floor(rand() * (g.h - 3));
    if (place(x, y)) n++;
  }
}

const isOpenGrass = (g: Grid, x: number, y: number) =>
  g.in(x, y) &&
  !g.reserved[g.i(x, y)] &&
  (g.g(x, y) === TILE.GRASS || g.g(x, y) === TILE.GRASS_FLOWERS || g.g(x, y) === TILE.GRASS_TUFT) &&
  g.decor[g.i(x, y)] === 0;

function nature(g: Grid, rand: () => number, mood: IslandMood) {
  const trees = mood === 'pine' ? 34 : mood === 'stone' ? 10 : 18;
  const rocks = mood === 'stone' ? 22 : 6;
  const flowers = mood === 'flower' ? 120 : 35;
  // 나무: 줄기 칸과 잎 칸(위) 모두 빈 풀, 서로 붙지 않게
  scatterDecor(g, rand, trees, (x, y) => {
    if (!isOpenGrass(g, x, y) || !isOpenGrass(g, x, y - 1)) return false;
    for (let j = -2; j <= 1; j++)
      for (let k = -1; k <= 1; k++)
        if (g.in(x + k, y + j) && g.decor[g.i(x + k, y + j)] !== 0) return false;
    g.setD(x, y - 1, TILE.TREE_TOP);
    g.setD(x, y, TILE.TREE_TRUNK);
    return true;
  });
  scatterDecor(g, rand, rocks, (x, y) => {
    if (!isOpenGrass(g, x, y)) return false;
    g.setD(x, y, rand() < 0.7 ? TILE.ROCK : TILE.BUSH);
    return true;
  });
  scatterDecor(g, rand, flowers, (x, y) => {
    if (!isOpenGrass(g, x, y) || g.g(x, y) !== TILE.GRASS) return false;
    g.setG(x, y, rand() < 0.6 ? TILE.GRASS_FLOWERS : TILE.GRASS_TUFT);
    return true;
  });
}

// ── 만들기 ──────────────────────────────────────────

const MOODS = Object.keys(ISLAND_MOODS) as IslandMood[];

/** 시드로 섬 만들기. 같은 시드면 늘 같은 섬 */
export function generateIsland(seed: string): IslandLayout {
  const rand = rng(seed);
  const mood = MOODS[Math.floor(rand() * MOODS.length)]!;
  const g = new Grid(ISLAND_W, ISLAND_H);
  const objects: Record<string, unknown>[] = [];
  coastline(g, rand, mood);
  skeleton(g, objects);

  // 경작지·확장 구역 두 개를 세 구역(오른쪽 위·왼쪽 아래·오른쪽 아래)에 섞어서 하나씩.
  // 구역 안에서 자리·방향은 랜덤, 바다가 걸리면 그만큼 땅으로 메움 → 늘 들어감
  const zones = shuffle(rand, [...ZONES]);
  const place = (w: number, h: number, zone: Rect, turn: boolean): Rect => {
    const [ww, hh] = turn && rand() < 0.5 && fitsZone(h, w, zone) ? [h, w] : [w, h];
    const [zx, zy, zw, zh] = zone;
    const x = zx + 1 + Math.floor(rand() * (zw - ww - 1));
    const y = zy + 1 + Math.floor(rand() * (zh - hh - 1));
    return landFill(g, [x, y, ww, hh]);
  };
  const f = place(FIELD_SIZE[0], FIELD_SIZE[1], zones[0]!, false);
  field(g, f);
  const ex: Rect[] = EXPANSION_SIZES.map(([w, h], k) => {
    const r = place(w, h, zones[k + 1]!, true);
    g.reserve(r, 1);
    return r;
  });

  // 연못 (물안개 섬은 크게·많이)
  const ponds = mood === 'lake' ? 2 : 1 + Math.floor(rand() * 2);
  for (let k = 0; k < ponds; k++) pond(g, rand, mood === 'lake' ? 4 : 2);
  beaches(g);
  nature(g, rand, mood);

  return {
    seed,
    mood,
    name: ISLAND_MOODS[mood].name,
    map: toTiled(g, objects),
    field: f,
    expansions: [ex[0]!, ex[1]!],
  };
}

/** 섬 후보 n개 (서로 다른 시드, 되도록 섬 성격도 서로 다르게 — 이름이 겹치지 않게) */
export function islandChoices(n = ISLAND_CHOICES, rand: () => number = Math.random): string[] {
  const out: string[] = [];
  const moods = new Set<IslandMood>();
  const distinct = n <= Object.keys(ISLAND_MOODS).length;
  for (let tries = 0; out.length < n; tries++) {
    const seed = randomIslandSeed(rand);
    if (out.includes(seed)) continue;
    const mood = islandLayout(seed).mood;
    // 성격이 겹치면 다시 (드물게 오래 걸리면 겹쳐도 받음)
    if (distinct && moods.has(mood) && tries < 60) continue;
    moods.add(mood);
    out.push(seed);
  }
  return out;
}

// ── 규칙 검사 (테스트·서버가 시드를 받을 때) ───────────────

/** (x, y)에서 걸어서 갈 수 있는 칸 (위·아래·왼쪽·오른쪽) */
export function reachableFrom(map: TiledMap, x: number, y: number): Set<number> {
  const ground = map.layers.find((l) => l.name === 'ground')!.data!;
  const decor = map.layers.find((l) => l.name === 'decor')!.data!;
  const w = map.width;
  const h = map.height;
  const blocked = (tx: number, ty: number) =>
    tx < 0 ||
    ty < 0 ||
    tx >= w ||
    ty >= h ||
    BLOCKING_GROUND_TILES.has(ground[ty * w + tx]!) ||
    BLOCKING_DECOR_TILES.has(decor[ty * w + tx]!);
  const seen = new Set<number>([y * w + x]);
  const queue = [[x, y]];
  while (queue.length) {
    const [cx, cy] = queue.pop()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx! + dx!;
      const ny = cy! + dy!;
      const k = ny * w + nx;
      if (blocked(nx, ny) || seen.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

// ── 섬 지도 꺼내기 (서버 농장 룸·클라이언트) ─────────────

/** classic(지금 농장)의 경작지·확장 구역 (crafting.ts FARM_EXPANSIONS와 같아야 함, 테스트) */
export const CLASSIC_FIELD: Rect = [14, 18, 14, 8];
export const CLASSIC_EXPANSIONS: readonly [Rect, Rect] = [
  [3, 17, 9, 10],
  [22, 3, 15, 9],
];

const layouts = new Map<string, IslandLayout>();
const infos = new Map<string, MapInfo>();
/** 기억해 두는 섬 수 (농장 룸이 열릴 때마다 하나씩) */
const CACHE_MAX = 64;

const remember = <T>(cache: Map<string, T>, key: string, value: T) => {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, value);
  return value;
};

/** 시드의 섬 (classic = 지금 농장 farm.json). 모르는 시드 모양이면 classic */
export function islandLayout(seed: string | null | undefined): IslandLayout {
  const key = seed && isIslandSeed(seed) ? seed : CLASSIC_ISLAND;
  const hit = layouts.get(key);
  if (hit) return hit;
  const layout: IslandLayout =
    key === CLASSIC_ISLAND
      ? {
          seed: CLASSIC_ISLAND,
          mood: 'flower',
          name: '첫 섬',
          map: MAP_DATA.farm,
          field: CLASSIC_FIELD,
          expansions: CLASSIC_EXPANSIONS,
        }
      : generateIsland(key);
  return remember(layouts, key, layout);
}

/**
 * 섬 비행장 자리 (초대장 손님이 E로 비행기를 타고 마을로): 동쪽 마을 문 근처, 큰 길 바로 위나 아래의
 * 땅이면서 비어 있는 첫 칸. 지도만으로 정해져서 서버·클라이언트가 같은 자리를 씀
 */
export function airportSpot(map: TiledMap): { tileX: number; tileY: number } {
  const ground = map.layers.find((l) => l.name === 'ground')?.data ?? [];
  const decor = map.layers.find((l) => l.name === 'decor')?.data ?? [];
  const ok = (x: number, y: number) => {
    const i = y * map.width + x;
    return (
      !BLOCKING_GROUND_TILES.has(ground[i]!) && !BLOCKING_DECOR_TILES.has(decor[i]!) && !decor[i]
    );
  };
  for (let x = PATH_EAST[0] + PATH_EAST[2] - 2; x > PATH_EAST[0] + 12; x--)
    for (const y of [PATH_EAST[1] - 1, PATH_EAST[1] + PATH_EAST[3]])
      if (ok(x, y)) return { tileX: x, tileY: y };
  return { tileX: PATH_EAST[0] + PATH_EAST[2] - 3, tileY: PATH_EAST[1] };
}

/**
 * 섬 지도를 칸마다 글자 하나로 (운영자 웹 미리보기, 40 × 30 = 1,200자).
 * w 바다 s 모래 d 흙 p 길 l 꽃 g 풀 t 나무 h 집 k 바위 b 덤불 f 울타리 c 출하함·상자
 */
export function islandCodes(map: TiledMap): string {
  const ground = map.layers.find((l) => l.name === 'ground')?.data ?? [];
  const decor = map.layers.find((l) => l.name === 'decor')?.data ?? [];
  const D: Record<number, string> = {
    [TILE.TREE_TOP]: 't',
    [TILE.TREE_TRUNK]: 't',
    [TILE.ROOF]: 'h',
    [TILE.ROOF_EAVE]: 'h',
    [TILE.WALL]: 'h',
    [TILE.WINDOW]: 'h',
    [TILE.DOOR]: 'h',
    [TILE.DOOR_OPEN]: 'h',
    [TILE.ROCK]: 'k',
    [TILE.BUSH]: 'b',
    [TILE.FENCE]: 'f',
    [TILE.BIN]: 'c',
    [TILE.CHEST]: 'c',
  };
  const G: Record<number, string> = {
    [TILE.WATER]: 'w',
    [TILE.SAND]: 's',
    [TILE.SOIL]: 'd',
    [TILE.PATH]: 'p',
    [TILE.GRASS_FLOWERS]: 'l',
  };
  let out = '';
  for (let i = 0; i < map.width * map.height; i++)
    out += D[decor[i] ?? 0] ?? G[ground[i] ?? 0] ?? 'g';
  return out;
}

/** 시드의 섬 충돌·포털·지점 (농장 룸이 씀) */
export function islandInfo(seed: string | null | undefined): MapInfo {
  const layout = islandLayout(seed);
  return infos.get(layout.seed) ?? remember(infos, layout.seed, mapInfoOf('farm', layout.map));
}
