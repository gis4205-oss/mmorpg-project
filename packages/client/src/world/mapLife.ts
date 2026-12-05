// 움직이는 맵 장식 (docs/ART_STYLE.md 6장, 그림은 life.png): 지붕 굴뚝과 연기, 낮의 나비, 바람에 흔들리는 키 큰 풀,
// 물결, 분수 물방울. 맵 파일은 그대로 두고 바닥·장식 레이어를 보고 자리를 정함 (맵마다 늘 같은 자리).
// 매 프레임 화면 안 것만 움직이고, 움직임 줄이기면 멈춘 그림만 (나비·물결·연기·물방울은 숨김)
import type Phaser from 'phaser';
import { TILE, iceMask, mapLayer, type Season, type TiledMap, type Weather } from '@mmo/shared';
import { motion } from '../ui/motion.ts';
import { hash, rand01 } from './noise.ts';

/** life.png 칸 (scripts/lib/lifeArt.mjs 순서) */
export const LIFE = {
  chimney: 0,
  butterflies: [1, 3, 5],
  smoke: [7, 8, 9],
  grass: [10, 11, 12],
  wave: [13, 14],
  drop: 15,
} as const;

/** 맵마다 많아도 이만큼 (휴대폰) */
export const MAX_GRASS = 60;
export const MAX_WAVES = 24;
const SMOKE_PER_CHIMNEY = 3;
const DROPS_PER_FOUNTAIN = 6;

type Pt = { x: number; y: number };
type View = { x: number; y: number; width: number; height: number };

const ROOFS = new Set<number>([TILE.ROOF, TILE.ROOF_EAVE]);
/** 분수 왼쪽 위 칸 (client scripts/lib/tiles.mjs T.FOUNTAIN_TL — shared TILE에는 없음) */
export const FOUNTAIN_TL = 17;

/**
 * 굴뚝 자리 (월드 px, 굴뚝 그림 아래 끝 가운데): 지붕 칸 덩어리마다 하나, 맨 윗줄 오른쪽에서 두 번째 칸.
 * 지붕 칸이 한 줄뿐이면(처마만) 굴뚝 없음
 */
export function chimneySpots(map: TiledMap, tile: number): Pt[] {
  const decor = mapLayer(map, 'decor').data ?? [];
  const { width: w, height: h } = map;
  const seen = new Uint8Array(w * h);
  const out: Pt[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (seen[i] || !ROOFS.has(decor[i] ?? 0)) continue;
      // 이어진 지붕 칸 모으기
      const stack = [i];
      const cells: number[] = [];
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        cells.push(j);
        const jx = j % w;
        const jy = Math.floor(j / w);
        for (const [nx, ny] of [
          [jx + 1, jy],
          [jx - 1, jy],
          [jx, jy + 1],
          [jx, jy - 1],
        ] as const) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const k = ny * w + nx;
          if (seen[k] || !ROOFS.has(decor[k] ?? 0)) continue;
          seen[k] = 1;
          stack.push(k);
        }
      }
      const rows = new Set(cells.map((c) => Math.floor(c / w)));
      if (rows.size < 2) continue;
      // 맨 윗줄에 실제로 있는 지붕 칸 중 오른쪽에서 두 번째 (하나뿐이면 그 칸 — 윗줄에 빈칸이 끼어 있어도 지붕 위)
      const top = Math.min(...rows);
      const xs = cells
        .filter((c) => Math.floor(c / w) === top)
        .map((c) => c % w)
        .sort((a, b) => a - b);
      const cx = xs.length > 1 ? xs[xs.length - 2]! : xs[0]!;
      out.push({ x: (cx + 0.5) * tile, y: top * tile + 12 });
    }
  return out;
}

/** 키 큰 풀 자리 (월드 px, 포기 아래 끝 가운데): 풀포기 칸 중 장식이 없는 칸의 절반쯤, 많아도 MAX_GRASS */
export function tallGrassSpots(map: TiledMap, tile: number): Pt[] {
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const out: Pt[] = [];
  for (let i = 0; i < ground.length && out.length < MAX_GRASS; i++) {
    if (ground[i] !== TILE.GRASS_TUFT || decor[i]) continue;
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    if (rand01(x, y, 61) > 0.5) continue;
    out.push({ x: x * tile + 4 + Math.floor(rand01(x, y, 62) * 8), y: (y + 1) * tile - 1 });
  }
  return out;
}

/** 물결 자리 (월드 px): 둘레 두 칸까지 모두 물인 깊은 물 칸에서 고르게, 많아도 MAX_WAVES */
export function waveSpots(map: TiledMap, tile: number): Pt[] {
  const ground = mapLayer(map, 'ground').data ?? [];
  const { width: w, height: h } = map;
  const water = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && ground[y * w + x] === TILE.WATER;
  const deep: Pt[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let ok = true;
      for (let dy = -2; dy <= 2 && ok; dy++)
        for (let dx = -2; dx <= 2 && ok; dx++) if (!water(x + dx, y + dy)) ok = false;
      if (ok) deep.push({ x, y });
    }
  // 고르게 흩어 뽑기: 칸마다 정해진 값 순서로
  deep.sort((a, b) => hash(a.x * 3 + 1, a.y * 5 + 2) - hash(b.x * 3 + 1, b.y * 5 + 2));
  return deep.slice(0, MAX_WAVES).map((p) => ({ x: (p.x + 0.5) * tile, y: (p.y + 0.5) * tile }));
}

/** 분수 물줄기 꼭대기 (월드 px): 분수 왼쪽 위 칸마다 */
export function fountainSpots(map: TiledMap, tile: number): Pt[] {
  const decor = mapLayer(map, 'decor').data ?? [];
  const out: Pt[] = [];
  decor.forEach((d, i) => {
    if (d !== FOUNTAIN_TL) return;
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    out.push({ x: (x + 1) * tile, y: y * tile + 4 });
  });
  return out;
}

/** 나비 수: 맑은 낮(7~17시)에만, 봄·여름 4마리·가을 2마리, 겨울·비·눈·바람은 없음 */
export function butterflyCount(season: Season, hour: number, weather: Weather | undefined): number {
  if (weather && weather !== 'sunny') return 0;
  if (hour < 7 || hour >= 17) return 0;
  if (season === 'winter') return 0;
  return season === 'autumn' ? 2 : 4;
}

/** 0~1 주기 위치 (phase 0~1로 엇갈림) */
const cycle = (time: number, period: number, phase: number) =>
  (((time / period + phase) % 1) + 1) % 1;

const onScreen = (p: Pt, v: View, m: number) =>
  p.x > v.x - m && p.x < v.x + v.width + m && p.y > v.y - m && p.y < v.y + v.height + m;

interface Butterfly {
  img: Phaser.GameObjects.Image;
  color: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** 날갯짓 엇갈림 (ms) */
  flap: number;
  /** 다음 목표를 고를 시각 */
  until: number;
}

export interface LifeContext {
  season: Season;
  hour: number;
  weather: Weather | undefined;
  /** 물이 얼었으면 물결·물방울 숨김 */
  frozen: boolean;
}

export class MapLife {
  private grass: {
    img: Phaser.GameObjects.Image;
    phase: number;
    tx: number;
    ty: number;
    frame: number;
    /** 꾸미기(돌길 등)를 놓은 칸이면 숨김 */
    covered: boolean;
  }[] = [];
  /** ice = 눈 오는 날 그 칸이 어는지 (shared iceMask — 바다와 이어진 물은 안 얼음) */
  private waves: { img: Phaser.GameObjects.Image; at: Pt; phase: number; ice: boolean }[] = [];
  private smoke: { img: Phaser.GameObjects.Image; at: Pt; phase: number }[] = [];
  private drops: { img: Phaser.GameObjects.Image; at: Pt; phase: number; dir: number }[] = [];
  private chimneys: Phaser.GameObjects.Image[] = [];
  private flies: Butterfly[] = [];
  private scene: Phaser.Scene;
  /** 맵 크기 (월드 px) — 나비가 맵 밖 빈 배경으로 날아가지 않게 */
  private mapW: number;
  private mapH: number;

  constructor(scene: Phaser.Scene, map: TiledMap, tile: number) {
    this.scene = scene;
    this.mapW = map.width * tile;
    this.mapH = map.height * tile;
    const ice = iceMask(map);
    for (const c of chimneySpots(map, tile)) {
      // 굴뚝은 굽힌 지붕(깊이 0)과 지붕 눈(0.1) 위
      this.chimneys.push(
        scene.add.image(c.x, c.y, 'life', LIFE.chimney).setOrigin(0.5, 1).setDepth(0.11),
      );
      for (let i = 0; i < SMOKE_PER_CHIMNEY; i++)
        this.smoke.push({
          img: scene.add
            .image(c.x, c.y - 14, 'life', LIFE.smoke[0])
            .setDepth(0.12)
            .setVisible(false),
          at: { x: c.x, y: c.y - 14 },
          phase: i / SMOKE_PER_CHIMNEY + rand01(c.x, c.y, 63) * 0.1,
        });
    }
    for (const g of tallGrassSpots(map, tile))
      this.grass.push({
        // 깊이 = 포기 아래 끝 → 캐릭터와 앞뒤가 맞음
        img: scene.add.image(g.x, g.y, 'life', LIFE.grass[1]).setOrigin(0.5, 1).setDepth(g.y),
        phase: rand01(g.x, g.y, 64),
        tx: Math.floor(g.x / tile),
        ty: Math.floor((g.y - 1) / tile),
        frame: LIFE.grass[1],
        covered: false,
      });
    for (const w of waveSpots(map, tile))
      this.waves.push({
        img: scene.add.image(w.x, w.y, 'life', LIFE.wave[0]).setDepth(-1).setVisible(false),
        at: w,
        phase: rand01(w.x, w.y, 65),
        ice: ice[Math.floor(w.y / tile) * map.width + Math.floor(w.x / tile)] === 1,
      });
    for (const f of fountainSpots(map, tile))
      for (let i = 0; i < DROPS_PER_FOUNTAIN; i++)
        this.drops.push({
          img: scene.add
            .image(f.x, f.y, 'life', LIFE.drop)
            .setDepth(f.y + 28)
            .setVisible(false),
          at: f,
          phase: i / DROPS_PER_FOUNTAIN,
          dir: i % 2 ? 1 : -1,
        });
  }

  /** 꾸미기를 놓거나 치우면: 꾸미기가 있는 칸(covered(tx, ty))의 키 큰 풀은 숨김 */
  setCovered(covered: (tx: number, ty: number) => boolean) {
    for (const g of this.grass) g.covered = covered(g.tx, g.ty);
  }

  update(time: number, view: View, ctx: LifeContext) {
    const still = motion.reduced;
    const windy = ctx.weather === 'wind';
    // 키 큰 풀: 가운데 → 왼쪽 → 가운데 → 오른쪽 (바람 부는 날은 빠르게)
    const sway = [LIFE.grass[1], LIFE.grass[0], LIFE.grass[1], LIFE.grass[2]];
    for (const g of this.grass) {
      const vis = !g.covered && onScreen(g.img, view, 16);
      if (g.img.visible !== vis) g.img.setVisible(vis);
      if (!vis) continue;
      const f = still
        ? LIFE.grass[1]
        : sway[Math.floor(cycle(time, windy ? 700 : 2400, g.phase) * 4)]!;
      if (g.frame !== f) {
        g.frame = f;
        g.img.setFrame(f);
      }
    }
    // 물결: 생겼다가(작게) 펴지며 옆으로 조금 흐르고 사라짐, 주기 절반은 쉼
    for (const w of this.waves) {
      const t = cycle(time, 3600, w.phase);
      // 얼음 날에는 실제로 언 칸의 물결만 숨김 (바다는 그대로)
      const vis = !still && !(ctx.frozen && w.ice) && t < 0.55 && onScreen(w.at, view, 16);
      if (w.img.visible !== vis) w.img.setVisible(vis);
      if (!vis) continue;
      const k = t / 0.55;
      w.img.setFrame(k < 0.3 ? LIFE.wave[0] : LIFE.wave[1]);
      w.img.setPosition(w.at.x + (k - 0.5) * 6, w.at.y);
      w.img.setAlpha(Math.sin(k * Math.PI));
    }
    // 굴뚝 연기: 올라가며 커지고 흐려짐, 바람 부는 날은 옆으로 많이
    for (const s of this.smoke) {
      const vis = !still && onScreen(s.at, view, 40);
      if (s.img.visible !== vis) s.img.setVisible(vis);
      if (!vis) continue;
      const t = cycle(time, 2800, s.phase);
      s.img.setFrame(LIFE.smoke[Math.min(2, Math.floor(t * 3))]!);
      s.img.setPosition(s.at.x + t * (windy ? 18 : 6), s.at.y - t * 22);
      s.img.setAlpha(0.95 * Math.pow(1 - t, 0.7));
    }
    // 분수 물방울: 물줄기 꼭대기에서 양옆으로 떨어짐
    for (const d of this.drops) {
      const vis = !still && !ctx.frozen && onScreen(d.at, view, 24);
      if (d.img.visible !== vis) d.img.setVisible(vis);
      if (!vis) continue;
      const t = cycle(time, 900, d.phase);
      d.img.setPosition(d.at.x + d.dir * (2 + t * 7), d.at.y - Math.sin(t * Math.PI) * 4 + t * 8);
    }
    this.updateButterflies(
      time,
      view,
      still ? 0 : butterflyCount(ctx.season, ctx.hour, ctx.weather),
    );
  }

  private updateButterflies(time: number, view: View, want: number) {
    while (this.flies.length > want) this.flies.pop()!.img.destroy();
    while (this.flies.length < want) {
      const color = this.flies.length % LIFE.butterflies.length;
      const img = this.scene.add.image(0, 0, 'life', LIFE.butterflies[color]!).setDepth(99980);
      const b: Butterfly = {
        img,
        color,
        x: 0,
        y: 0,
        tx: 0,
        ty: 0,
        flap: Math.random() * 200,
        until: 0,
      };
      this.spawn(b, view, time);
      this.flies.push(b);
    }
    const dt = Math.min(50, this.lastTime ? time - this.lastTime : 16);
    this.lastTime = time;
    for (const b of this.flies) {
      // 화면에서 멀리 벗어나면 화면 가장자리에서 다시 날아옴
      if (!onScreen(b, view, 64)) this.spawn(b, view, time);
      if (time > b.until || Math.hypot(b.tx - b.x, b.ty - b.y) < 3) {
        b.tx = this.clampX(b.x + (Math.random() - 0.5) * 120);
        b.ty = this.clampY(b.y + (Math.random() - 0.5) * 80);
        b.until = time + 2500 + Math.random() * 3000;
      }
      const d = Math.hypot(b.tx - b.x, b.ty - b.y) || 1;
      const speed = 0.018 * dt;
      b.x += ((b.tx - b.x) / d) * speed;
      b.y += ((b.ty - b.y) / d) * speed;
      // 팔랑팔랑: 위아래로 흔들리고 날개를 폈다 접음
      const bob = Math.sin((time + b.flap) / 140) * 2;
      b.img.setPosition(Math.round(b.x), Math.round(b.y + bob));
      const open = Math.floor((time + b.flap) / 120) % 2 === 0;
      b.img.setFrame(LIFE.butterflies[b.color]! + (open ? 0 : 1));
      b.img.setFlipX(b.tx < b.x);
    }
  }

  private lastTime = 0;

  /** 맵 안 (가장자리 8px 안쪽) */
  private clampX(x: number) {
    return Math.max(8, Math.min(this.mapW - 8, x));
  }
  private clampY(y: number) {
    return Math.max(8, Math.min(this.mapH - 8, y));
  }

  /** 화면 가장자리(맵과 겹치는 곳)에서 날아 들어옴: 화면 왼쪽·오른쪽 또는 아래 끝, 목표는 화면 가운데쪽 */
  private spawn(b: Butterfly, view: View, time: number) {
    const x0 = this.clampX(view.x);
    const x1 = this.clampX(view.x + view.width);
    const y0 = this.clampY(view.y);
    const y1 = this.clampY(view.y + view.height);
    const edge = Math.floor(Math.random() * 3);
    b.x = edge === 0 ? x0 : edge === 1 ? x1 : x0 + Math.random() * (x1 - x0);
    b.y = edge === 2 ? y1 : y0 + Math.random() * (y1 - y0);
    b.tx = x0 + (x1 - x0) * (0.2 + Math.random() * 0.6);
    b.ty = y0 + (y1 - y0) * (0.2 + Math.random() * 0.6);
    b.until = time + 4000;
  }

  destroy() {
    for (const o of [
      ...this.chimneys,
      ...this.grass.map((g) => g.img),
      ...this.waves.map((w) => w.img),
      ...this.smoke.map((s) => s.img),
      ...this.drops.map((d) => d.img),
      ...this.flies.map((b) => b.img),
    ])
      o.destroy();
    this.chimneys = [];
    this.grass = [];
    this.waves = [];
    this.smoke = [];
    this.drops = [];
    this.flies = [];
  }
}
