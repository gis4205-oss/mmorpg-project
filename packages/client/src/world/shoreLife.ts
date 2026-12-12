// 물가 빽빽한 도트 (그림만, 바깥 맵): 바다 모래가에 밀려왔다 빠지는 물거품, 연못가 잔물결,
// 바닷가 게, 연못의 연잎·부들, 봄·여름 낮 잠자리. 맵 파일은 그대로 두고 바닥 레이어를 보고 자리를 정함 (맵마다 늘 같은 자리).
// 바다 = 지도 가장자리에 닿은 물 (shared iceMask에서 얼지 않는 물). 화면 안 것만 움직이고, 움직임 줄이기면 멈춘 그림
import type Phaser from 'phaser';
import { TILE, iceMask, mapLayer, type Season, type TiledMap, type Weather } from '@mmo/shared';
import {
  FOAM_H,
  FOAM_LAND,
  LILY_H,
  LILY_W,
  POND_FOAM_FRAMES,
  SEA_FOAM_FRAMES,
  drawCrab,
  drawDragonfly,
  drawLily,
  drawPondRipple,
  drawReed,
  drawSeaFoam,
  type Buf,
} from '../art/shoreArt.ts';
import { motion } from '../ui/motion.ts';
import { rand01 } from './noise.ts';

/** 맵마다 많아도 이만큼 (휴대폰) */
/** 물거품은 화면 안 것만 보이고 움직이므로 넉넉히 (늪 경계 190여 곳) */
export const MAX_FOAM = 400;
export const MAX_CRABS = 2;
export const MAX_LILIES = 24;
export const MAX_REEDS = 30;
export const DRAGONFLIES = 2;
/** 잠자리 8자 길의 가로·세로 폭 상한(px) */
export const FLY_RX = 22;
export const FLY_RY = 9;

type Pt = { x: number; y: number };
type View = { x: number; y: number; width: number; height: number };

export interface ShoreContext {
  season: Season;
  hour: number;
  weather: Weather | undefined;
  /** 연못이 얼었으면 연못 장식(잔물결·연잎·잠자리) 숨김 */
  frozen: boolean;
}

/** 물거품 하나: 물 칸 가장자리 (그림 기준점 = 물과 땅 경계 가운데), 땅 쪽 방향(각도), 바다인지 */
export interface FoamSpot extends Pt {
  angle: 0 | 90 | 180 | -90;
  sea: boolean;
  phase: number;
}

export interface ShoreSpots {
  foam: FoamSpot[];
  /** 게가 노는 모래 칸 가운데 */
  crabs: Pt[];
  lilies: (Pt & { flower: boolean })[];
  /** 부들 (아래 끝 가운데) */
  reeds: Pt[];
  /** 잠자리가 맴도는 연못 칸 가운데와 물 위에 머무는 폭(px) */
  ponds: (Pt & { rx: number; ry: number })[];
}

const DIRS = [
  [0, -1, 0],
  [1, 0, 90],
  [0, 1, 180],
  [-1, 0, -90],
] as const;
const GRASSY = new Set<number>([TILE.GRASS, TILE.GRASS_FLOWERS, TILE.GRASS_TUFT]);

/** 물가 장식 자리 */
export function shoreSpots(map: TiledMap, tile: number): ShoreSpots {
  const { width: w, height: h } = map;
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const ice = iceMask(map);
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : ground[y * w + x]!;
  const free = (x: number, y: number) => (decor[y * w + x] ?? 0) === 0;
  const isWater = (x: number, y: number) => at(x, y) === TILE.WATER;
  // 바다 = 물이고 얼지 않는 칸 (지도 가장자리에 닿은 물). 장식이 있는 물(다리 등)은 빼고
  const sea = (x: number, y: number) => isWater(x, y) && free(x, y) && ice[y * w + x] !== 1;
  const pondCands: (Pt & { rx: number; ry: number; score: number })[] = [];
  const out: ShoreSpots = { foam: [], crabs: [], lilies: [], reeds: [], ponds: [] };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const g = at(x, y);
      if (g === TILE.WATER) {
        if (!free(x, y)) continue;
        const isSea = sea(x, y);
        let land = 0;
        let grassy = -1;
        for (const [dx, dy, angle] of DIRS) {
          const n = at(x + dx, y + dy);
          if (n === 0 || n === TILE.WATER) continue;
          land++;
          if (GRASSY.has(n)) grassy = angle;
          if (n !== TILE.SAND || out.foam.length >= MAX_FOAM) continue;
          out.foam.push({
            x: (x + 0.5 + dx * 0.5) * tile,
            y: (y + 0.5 + dy * 0.5) * tile,
            angle,
            sea: isSea,
            // 같은 물가 줄은 한 파도: 물가와 수직인 좌표로 위상을 정하고, 물가를 따라서는 천천히만 밀림
            // (칸마다 다른 위상이면 이웃 거품이 따로 놀아 파도 앞줄이 끊겨 보임)
            phase: shorePhase(x, y, dx, dy),
          });
        }
        if (isSea) continue;
        // 연못: 물에 둘러싸인 칸엔 연잎, 풀밭 가에는 부들
        if (land === 0 && rand01(x, y, 71) < 0.2 && out.lilies.length < MAX_LILIES)
          out.lilies.push({
            x: x * tile + 2 + Math.floor(rand01(x, y, 72) * (tile - LILY_W - 3)),
            y: y * tile + 2 + Math.floor(rand01(x, y, 73) * (tile - LILY_H - 3)),
            flower: rand01(x, y, 74) < 0.35,
          });
        if (grassy !== -1 && rand01(x, y, 75) < 0.45 && out.reeds.length < MAX_REEDS) {
          // 풀밭 쪽 가장자리에 붙여서 (아래 끝 = 칸 안)
          const side = grassy === 90 ? 1 : grassy === -90 ? -1 : 0;
          out.reeds.push({
            x: (x + 0.5) * tile + side * 5 + Math.round((rand01(x, y, 76) - 0.5) * 4),
            y: grassy === 0 ? y * tile + 6 : (y + 1) * tile - 2,
          });
        }
        // 잠자리 자리 후보: 둘레 물이 넓을수록 (좁은 연못에서도 물 위를 맴돌게 폭을 줄임)
        const reach = (dx: number, dy: number) => {
          let n = 0;
          while (
            n < 2 &&
            isWater(x + dx * (n + 1), y + dy * (n + 1)) &&
            !sea(x + dx * (n + 1), y + dy * (n + 1))
          )
            n++;
          return n;
        };
        const sx = Math.min(reach(-1, 0), reach(1, 0));
        const sy = Math.min(reach(0, -1), reach(0, 1));
        pondCands.push({
          x: (x + 0.5) * tile,
          y: (y + 0.5) * tile,
          rx: Math.min(FLY_RX, sx * tile + 4),
          ry: Math.min(FLY_RY, sy * tile + 4),
          score: sx + sy + rand01(x, y, 77),
        });
        continue;
      }
      if (g !== TILE.SAND || !free(x, y)) continue;
      // 모래 위 조개·불가사리는 땅 장식(scatter.ts)이 그림
      // 게: 바다에 닿은 모래 칸
      const touchSea = DIRS.some(([dx, dy]) => sea(x + dx, y + dy));
      if (touchSea && out.crabs.length < MAX_CRABS && rand01(x, y, 82) < 0.12)
        out.crabs.push({ x: (x + 0.5) * tile, y: (y + 0.5) * tile });
    }
  out.ponds = pondCands
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ x, y, rx, ry }) => ({ x, y, rx, ry }));
  return out;
}

/** 물가 거품 위상: 수직(across)으로는 크게, 물가를 따라서는(along) 작게 흔들리기만 — 긴 물가가 한 줄로 밀려옴 */
export function shorePhase(x: number, y: number, dx: number, dy: number): number {
  const along = dy !== 0 ? x : y;
  const across = dy !== 0 ? y : x;
  // 물가를 따라서는 쌓이지 않는 작은 흔들림만 (±0.08 주기) — 한 화면의 곧은 물가가 같은 파도로 보이게
  const v = across * 0.13 + Math.sin(along * 0.15) * 0.08;
  return ((v % 1) + 1) % 1;
}

const cycle = (time: number, period: number, phase: number) =>
  (((time / period + phase) % 1) + 1) % 1;
const onScreen = (p: Pt, v: View, m: number) =>
  p.x > v.x - m && p.x < v.x + v.width + m && p.y > v.y - m && p.y < v.y + v.height + m;

/** 게가 나오는 때: 낮(6~18시), 비·눈 아닐 때 */
export const crabsOut = (hour: number, weather: Weather | undefined) =>
  hour >= 6 && hour < 18 && weather !== 'rain' && weather !== 'snow';
/** 잠자리: 봄·여름 낮(9~17시), 비·눈·바람 아닐 때 */
export const dragonfliesOut = (season: Season, hour: number, weather: Weather | undefined) =>
  (season === 'spring' || season === 'summer') &&
  hour >= 9 &&
  hour < 17 &&
  weather !== 'rain' &&
  weather !== 'snow' &&
  weather !== 'wind';

export class ShoreLife {
  private foam: { img: Phaser.GameObjects.Image; s: FoamSpot; frame: number }[] = [];
  private crabs: { img: Phaser.GameObjects.Image; home: Pt; phase: number }[] = [];
  private lilies: { img: Phaser.GameObjects.Image; flower: boolean; at: Pt }[] = [];
  private reeds: { img: Phaser.GameObjects.Image; phase: number; frame: number }[] = [];
  private flies: {
    img: Phaser.GameObjects.Image;
    pond: Pt & { rx: number; ry: number };
    phase: number;
  }[] = [];

  constructor(scene: Phaser.Scene, map: TiledMap, tile: number) {
    const spots = shoreSpots(map, tile);
    ensure(
      scene,
      'shore-sea-foam',
      Array.from({ length: SEA_FOAM_FRAMES }, (_, i) => drawSeaFoam(i)),
    );
    ensure(
      scene,
      'shore-pond-foam',
      Array.from({ length: POND_FOAM_FRAMES }, (_, i) => drawPondRipple(i)),
    );
    ensure(scene, 'shore-crab', [drawCrab(0), drawCrab(1)]);
    ensure(scene, 'shore-lily', [drawLily(false), drawLily(true)]);
    ensure(
      scene,
      'shore-reed',
      [0, 1, 2, 0, 1, 2].map((f, i) => drawReed(f, i >= 3)),
    );
    ensure(scene, 'shore-fly', [drawDragonfly(0), drawDragonfly(1)]);
    for (const s of spots.foam)
      this.foam.push({
        // 기준점 = 물과 땅 경계 (그림 위 FOAM_LAND줄이 땅 쪽). 땅 칠하기(-2.9)·물가 조각(-2) 위, 물결(-1) 아래
        img: scene.add
          .image(s.x, s.y, s.sea ? 'shore-sea-foam' : 'shore-pond-foam', 0)
          .setOrigin(0.5, FOAM_LAND / FOAM_H)
          .setAngle(s.angle)
          .setDepth(-1.5)
          .setVisible(false),
        s,
        frame: 0,
      });
    spots.crabs.forEach((c, i) =>
      this.crabs.push({
        img: scene.add.image(c.x, c.y, 'shore-crab', 0).setDepth(c.y).setVisible(false),
        home: c,
        phase: rand01(c.x, c.y, 83) + i * 0.37,
      }),
    );
    for (const l of spots.lilies)
      this.lilies.push({
        img: scene.add
          .image(l.x, l.y, 'shore-lily', 0)
          .setOrigin(0, 0)
          .setDepth(-1.4)
          .setVisible(false),
        flower: l.flower,
        at: l,
      });
    for (const r of spots.reeds)
      this.reeds.push({
        // 깊이 = 아래 끝 (사람과 앞뒤가 맞게)
        img: scene.add
          .image(r.x, r.y, 'shore-reed', 1)
          .setOrigin(0.5, 1)
          .setDepth(r.y)
          .setVisible(false),
        phase: rand01(r.x, r.y, 84),
        frame: 1,
      });
    for (let i = 0; i < Math.min(DRAGONFLIES, spots.ponds.length); i++) {
      const pond = spots.ponds[Math.floor((i * spots.ponds.length) / DRAGONFLIES)]!;
      this.flies.push({
        img: scene.add.image(pond.x, pond.y, 'shore-fly', 0).setDepth(99970).setVisible(false),
        pond,
        phase: i * 0.43,
      });
    }
  }

  update(time: number, view: View, ctx: ShoreContext) {
    const still = motion.reduced;
    // 물거품: 바다는 한 바퀴 3.2초(해안을 따라 차례로), 연못 잔물결은 느리게. 언 연못은 숨김
    for (const f of this.foam) {
      const vis = !(ctx.frozen && !f.s.sea) && onScreen(f.s, view, 20);
      if (f.img.visible !== vis) f.img.setVisible(vis);
      if (!vis) continue;
      const frames = f.s.sea ? SEA_FOAM_FRAMES : POND_FOAM_FRAMES;
      const frame = still ? 0 : Math.floor(cycle(time, f.s.sea ? 3200 : 2600, f.s.phase) * frames);
      if (frame !== f.frame) {
        f.frame = frame;
        f.img.setFrame(frame);
      }
    }
    // 게: 옆걸음으로 갔다가 멈췄다가 돌아옴 (제 칸 안, ±5px)
    const crabs = crabsOut(ctx.hour, ctx.weather);
    for (const c of this.crabs) {
      const vis = crabs && onScreen(c.home, view, 12);
      if (c.img.visible !== vis) c.img.setVisible(vis);
      if (!vis) continue;
      const t = still ? 0 : cycle(time, 7000, c.phase);
      // 0~0.2 오른쪽으로, 0.2~0.5 멈춤, 0.5~0.7 왼쪽으로, 0.7~1 멈춤
      const dx = t < 0.2 ? t / 0.2 : t < 0.5 ? 1 : t < 0.7 ? 1 - (t - 0.5) / 0.2 : 0;
      const walking = (t < 0.2 || (t >= 0.5 && t < 0.7)) && !still;
      c.img.setPosition(Math.round(c.home.x - 5 + dx * 10), c.home.y);
      c.img.setFrame(walking ? Math.floor(time / 90) % 2 : 0);
    }
    // 연잎: 봄·여름엔 꽃, 언 날은 숨김, 물 위에서 아주 조금 흔들림
    const bloom = ctx.season === 'spring' || ctx.season === 'summer';
    for (const l of this.lilies) {
      const vis = !ctx.frozen && onScreen(l.at, view, 12);
      if (l.img.visible !== vis) l.img.setVisible(vis);
      if (!vis) continue;
      const frame = l.flower && bloom ? 1 : 0;
      if (String(l.img.frame.name) !== String(frame)) l.img.setFrame(frame);
      const bob = still ? 0 : Math.round(Math.sin(time / 1300 + l.at.x) * 0.6);
      if (l.img.y !== l.at.y + bob) l.img.setY(l.at.y + bob);
    }
    // 부들: 바람에 흔들림 (가을·겨울엔 마른 색)
    const dry = ctx.season === 'winter' || ctx.season === 'autumn' ? 3 : 0;
    const sway = [1, 0, 1, 2];
    const windy = ctx.weather === 'wind';
    for (const r of this.reeds) {
      const vis = onScreen(r.img, view, 16);
      if (r.img.visible !== vis) r.img.setVisible(vis);
      if (!vis) continue;
      const f = dry + (still ? 1 : sway[Math.floor(cycle(time, windy ? 800 : 2800, r.phase) * 4)]!);
      if (r.frame !== f) {
        r.frame = f;
        r.img.setFrame(f);
      }
    }
    // 잠자리: 연못 위를 맴돌다 휙 (8자 모양)
    const flies = !still && !ctx.frozen && dragonfliesOut(ctx.season, ctx.hour, ctx.weather);
    for (const d of this.flies) {
      const vis = flies && onScreen(d.pond, view, 40);
      if (d.img.visible !== vis) d.img.setVisible(vis);
      if (!vis) continue;
      const t = cycle(time, 9000, d.phase) * Math.PI * 2;
      // 가끔 멈춰 떠 있음: 속도를 계단처럼
      const k = t + Math.sin(t * 3) * 0.6;
      d.img.setPosition(
        Math.round(d.pond.x + Math.sin(k) * d.pond.rx),
        Math.round(d.pond.y + Math.sin(k * 2) * d.pond.ry),
      );
      d.img.setFlipX(Math.cos(k) < 0);
      d.img.setFrame(Math.floor(time / 50) % 2);
    }
  }
}

/** 그림 여러 장을 가로로 이어 한 텍스처에 칸(0, 1, …)으로 */
function ensure(scene: Phaser.Scene, key: string, frames: Buf[]) {
  if (scene.textures.exists(key)) return;
  const w = frames.reduce((s, f) => s + f.w, 0);
  const h = Math.max(...frames.map((f) => f.h));
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  let x = 0;
  frames.forEach((f, i) => {
    tex.context.putImageData(new ImageData(new Uint8ClampedArray(f.data), f.w, f.h), x, 0);
    tex.add(i, 0, x, 0, f.w, f.h);
    x += f.w;
  });
  tex.refresh();
}
