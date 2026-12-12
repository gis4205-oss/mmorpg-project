// 비 웅덩이 (그림만, 바깥 맵): 비가 오면 길·광장 칸 몇 곳에 물이 고이고(천천히 나타남), 빗방울 동그라미가 퍼지고,
// 사람이 밟고 지나가면 첨벙. 비가 그치면 천천히 마름. 눈 오는 날(언 길)엔 없음.
// 자리는 맵마다 늘 같음 — 마을은 우산 산책(shared rainWalk.ts) 자리 옆 길 칸에 꼭 하나씩.
// 젖은 얼룩: 웅덩이 둘레와 길·광장 칸 몇 곳이 비에 젖어 조금 짙어짐 (낮은 대비 점찍기 — 유리처럼 비치지 않게), 웅덩이와 함께 마름
import type Phaser from 'phaser';
import { RAIN_WALK_ROUTE, TILE, mapLayer, type TiledMap, type Weather } from '@mmo/shared';
import { PixelBuf } from '../art/character.ts';
import { motion } from '../ui/motion.ts';
import { rand01 } from './noise.ts';

/** 맵마다 많아도 이만큼 (휴대폰) */
export const MAX_PUDDLES = 18;
/** 길·광장 칸 가운데 웅덩이가 생기는 비율 */
export const PUDDLE_RATE = 0.035;
export const PUDDLE_W = 14;
export const PUDDLE_H = 6;
/** 나타나는 데·마르는 데 걸리는 시간(ms) */
const FILL_MS = 6000;
const DRY_MS = 30000;
/** 빗방울 동그라미: 한 번 퍼지는 시간, 다음까지 쉬는 시간 범위 */
const RIPPLE_MS = 420;
const RIPPLE_GAP = [500, 1500] as const;
/** 첨벙: 물방울 수·시간 */
const SPLASH_DROPS = 5;
const SPLASH_MS = 380;
const SPLASH_SLOTS = 3;
/** 땅 장식(-1.95) 위, 창·문 불빛 번짐(-1.85) 아래 */
const DEPTH = -1.9;
/** 젖은 얼룩 (웅덩이 아래) */
export const STAIN_W = 30;
export const STAIN_H = 12;
/** 웅덩이 없이 젖은 얼룩만 있는 칸 (맵마다 많아도) */
export const MAX_STAINS = 24;
export const STAIN_RATE = 0.06;
/** 가장 젖었을 때 얼룩 진하기 */
export const STAIN_ALPHA = 0.42;

const COLORS = {
  rim: '#7a6248',
  water: '#5d7fa3',
  deep: '#4d6d92',
  sky: '#7fa0c2',
  glint: '#c4d8ea',
} as const;

type Pt = { x: number; y: number };
type View = { x: number; y: number; width: number; height: number };

/** 웅덩이 그림: 납작한 타원 — 젖은 흙 테두리, 가운데 깊은 물, 왼쪽 위 하늘 비침과 반짝 두 점 */
export function drawPuddle(): PixelBuf {
  const p = new PixelBuf(PUDDLE_W, PUDDLE_H);
  const cx = (PUDDLE_W - 1) / 2;
  const cy = (PUDDLE_H - 1) / 2;
  for (let y = 0; y < PUDDLE_H; y++)
    for (let x = 0; x < PUDDLE_W; x++) {
      const d = ((x - cx) / (PUDDLE_W / 2)) ** 2 + ((y - cy) / (PUDDLE_H / 2)) ** 2;
      if (d > 1) continue;
      if (d > 0.62) p.set(x, y, COLORS.rim);
      else if (d < 0.2 && y >= cy) p.set(x, y, COLORS.deep);
      else p.set(x, y, x < cx && y < cy ? COLORS.sky : COLORS.water);
    }
  p.set(4, 2, COLORS.glint);
  p.set(5, 2, COLORS.glint);
  return p;
}

/** 젖은 얼룩: 구불구불한 납작한 덩어리, 가운데는 꽉 차고 둘레는 점찍기로 옅어짐 (색은 웅덩이 테두리 흙색) */
export function drawStain(): PixelBuf {
  const p = new PixelBuf(STAIN_W, STAIN_H);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const cx = (STAIN_W - 1) / 2;
  const cy = (STAIN_H - 1) / 2;
  for (let y = 0; y < STAIN_H; y++)
    for (let x = 0; x < STAIN_W; x++) {
      // 가장자리가 구불구불하게 (가로 위치마다 반지름이 조금씩)
      const wob = 1 + 0.18 * Math.sin(x * 0.9) + 0.12 * Math.sin(x * 2.3 + 1);
      const d = Math.hypot((x - cx) / (STAIN_W / 2), (y - cy) / ((STAIN_H / 2) * wob));
      if (d > 1) continue;
      const k = d < 0.55 ? 1 : (1 - d) / 0.45;
      if (k < 1 && (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 >= k) continue;
      p.set(x, y, COLORS.rim);
    }
  return p;
}

/**
 * 얼룩(30px — 칸보다 넓음)이 이 칸에 놓일 수 있는지: 그 칸과 좌우 칸이 모두 길·광장 (물·풀에 번지지 않게).
 * 세로는 얼룩(12px)과 비낌(±2)이 칸 안에 들어감
 */
export function stainFits(map: TiledMap, x: number, y: number): boolean {
  const ground = mapLayer(map, 'ground').data ?? [];
  for (let dx = -1; dx <= 1; dx++) {
    const g = ground[y * map.width + x + dx];
    if (g !== TILE.PATH && g !== TILE.PLAZA) return false;
  }
  return x >= 1 && x < map.width - 1;
}

/** 웅덩이 없이 젖은 얼룩만 생기는 길·광장 칸 (웅덩이 칸과 겹치지 않게) */
export function stainTiles(map: TiledMap, puddles: readonly Pt[]): Pt[] {
  const decor = mapLayer(map, 'decor').data ?? [];
  const w = map.width;
  const taken = new Set(puddles.map((p) => `${p.x},${p.y}`));
  const out: Pt[] = [];
  for (let y = 1; y < map.height - 1 && out.length < MAX_STAINS; y++)
    for (let x = 1; x < w - 1 && out.length < MAX_STAINS; x++) {
      if (!stainFits(map, x, y)) continue;
      if (decor[y * w + x] || taken.has(`${x},${y}`) || rand01(x, y, 74) >= STAIN_RATE) continue;
      out.push({ x, y });
    }
  return out;
}

/** 빗방울 동그라미 세 크기 (3×1 → 5×3 → 7×3 테두리) */
export function drawRipple(frame: 0 | 1 | 2): PixelBuf {
  const w = 3 + frame * 2;
  const h = frame === 0 ? 1 : 3;
  const p = new PixelBuf(w, h);
  if (h === 1) for (let x = 0; x < w; x++) p.set(x, 0, COLORS.glint);
  else {
    for (let x = 1; x < w - 1; x++) {
      p.set(x, 0, COLORS.glint);
      p.set(x, 2, COLORS.glint);
    }
    p.set(0, 1, COLORS.glint);
    p.set(w - 1, 1, COLORS.glint);
  }
  return p;
}

/** 웅덩이 칸: 길·광장이고 장식이 없는 칸 중 정해진 몇 곳 (+ 꼭 넣을 칸) */
export function puddleTiles(map: TiledMap, must: readonly Pt[] = []): Pt[] {
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const w = map.width;
  const ok = (x: number, y: number) => {
    const g = ground[y * w + x];
    return (g === TILE.PATH || g === TILE.PLAZA) && !(decor[y * w + x] ?? 0);
  };
  const out: Pt[] = must.filter((p) => ok(p.x, p.y));
  const taken = new Set(out.map((p) => `${p.x},${p.y}`));
  for (let y = 1; y < map.height - 1 && out.length < MAX_PUDDLES; y++)
    for (let x = 1; x < w - 1 && out.length < MAX_PUDDLES; x++) {
      if (!ok(x, y) || rand01(x, y, 71) >= PUDDLE_RATE) continue;
      // 이웃 칸에 이미 있으면 건너뜀 (웅덩이끼리 붙지 않게)
      if (
        [...taken].some((k) => {
          const [px, py] = k.split(',').map(Number) as [number, number];
          return Math.abs(px - x) <= 1 && Math.abs(py - y) <= 1;
        })
      )
        continue;
      out.push({ x, y });
      taken.add(`${x},${y}`);
    }
  return out;
}

const texture = (scene: Phaser.Scene, key: string, buf: PixelBuf) => {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
};

interface Puddle {
  x: number;
  y: number;
  img: Phaser.GameObjects.Image;
  ripple: Phaser.GameObjects.Image;
  /** 다음 동그라미가 시작하는 때·지금 동그라미 자리 */
  nextAt: number;
  startAt: number;
  rx: number;
  ry: number;
  /** 이 웅덩이 칸에 서 있던 사람 수 (새로 밟을 때만 첨벙) */
  standing: number;
}

export interface PuddleContext {
  weather: Weather | undefined;
  /** 지금 걷고 있는 사람들의 발 자리 (월드 px) */
  walkers: readonly Pt[];
}

export class Puddles {
  private list: Puddle[] = [];
  /** 젖은 얼룩 (웅덩이 아래 + 얼룩만 있는 칸) */
  private stains: Phaser.GameObjects.Image[] = [];
  /** 첨벙 자리 몇 개를 돌려 씀 (다른 사람 첨벙이 내 첨벙을 막지 않게) */
  private splashes: { x: number; y: number; at: number; drops: Phaser.GameObjects.Rectangle[] }[] =
    [];
  /** 0(마름) ~ 1(가득) */
  private wet = 0;
  private lastMs = 0;
  private tile: number;

  constructor(scene: Phaser.Scene, map: TiledMap, tile: number, must: readonly Pt[] = []) {
    this.tile = tile;
    texture(scene, 'puddle', drawPuddle());
    for (const f of [0, 1, 2] as const) texture(scene, `puddle_rip${f}`, drawRipple(f));
    texture(scene, 'puddle_stain', drawStain());
    const tiles = puddleTiles(map, must);
    const stainAt = (x: number, y: number, flip: boolean) =>
      this.stains.push(
        scene.add
          .image(x, y, 'puddle_stain')
          .setDepth(DEPTH - 0.001)
          .setFlipX(flip)
          .setAlpha(0)
          .setVisible(false),
      );
    for (const t of stainTiles(map, tiles))
      stainAt(
        t.x * tile + tile / 2 + Math.round((rand01(t.x, t.y, 75) - 0.5) * 6),
        t.y * tile + tile / 2 + Math.round((rand01(t.x, t.y, 76) - 0.5) * 4),
        rand01(t.x, t.y, 77) < 0.5,
      );
    for (const t of tiles) {
      // 칸 안에서 조금 비껴서 (칸마다 정해진 대로)
      const x = t.x * tile + tile / 2 + Math.round((rand01(t.x, t.y, 72) - 0.5) * 3);
      const y = t.y * tile + tile / 2 + Math.round((rand01(t.x, t.y, 73) - 0.5) * 4);
      // 웅덩이 둘레 얼룩도 좌우 칸이 길·광장일 때만
      if (stainFits(map, t.x, t.y)) stainAt(x, y, rand01(t.x, t.y, 78) < 0.5);
      this.list.push({
        x,
        y,
        img: scene.add.image(x, y, 'puddle').setDepth(DEPTH).setAlpha(0).setVisible(false),
        ripple: scene.add
          .image(x, y, 'puddle_rip0')
          .setDepth(DEPTH + 0.001)
          .setVisible(false),
        nextAt: 0,
        startAt: -Infinity,
        rx: 0,
        ry: 0,
        standing: 0,
      });
    }
    for (let k = 0; k < SPLASH_SLOTS; k++) {
      const drops: Phaser.GameObjects.Rectangle[] = [];
      for (let i = 0; i < SPLASH_DROPS; i++)
        drops.push(
          scene.add
            .rectangle(0, 0, 1, 1, 0xc4d8ea)
            .setOrigin(0)
            .setDepth(DEPTH + 0.002)
            .setVisible(false),
        );
      this.splashes.push({ x: 0, y: 0, at: -Infinity, drops });
    }
  }

  /** 첨벙을 볼 수 있을 때만 걷는 사람 자리가 필요함 (마른 날·움직임 줄이기면 모으지 않음) */
  get wantsWalkers() {
    return this.wet > 0.5 && !motion.reduced;
  }

  /** 웅덩이 수 (테스트·확인용) */
  get count() {
    return this.list.length;
  }

  update(now: number, view: View, ctx: PuddleContext) {
    const dt = this.lastMs ? Math.min(1000, now - this.lastMs) : 0;
    this.lastMs = now;
    const raining = ctx.weather === 'rain';
    // 눈 오는 날은 바로 없앰, 비가 그치면 천천히 마름
    if (ctx.weather === 'snow') this.wet = 0;
    else this.wet = Math.max(0, Math.min(1, this.wet + dt * (raining ? 1 / FILL_MS : -1 / DRY_MS)));
    const shown = this.wet > 0;
    const pad = this.tile * 2;
    // 젖은 얼룩: 비가 오면 웅덩이보다 먼저 짙어지고 함께 마름
    for (const st of this.stains) {
      const inView =
        shown &&
        st.x > view.x - pad &&
        st.x < view.x + view.width + pad &&
        st.y > view.y - pad &&
        st.y < view.y + view.height + pad;
      if (st.visible !== inView) st.setVisible(inView);
      if (inView) st.setAlpha(STAIN_ALPHA * Math.min(1, this.wet * 2));
    }
    for (const p of this.list) {
      const inView =
        shown &&
        p.x > view.x - pad &&
        p.x < view.x + view.width + pad &&
        p.y > view.y - pad &&
        p.y < view.y + view.height + pad;
      p.img.setVisible(inView);
      if (!inView) {
        p.ripple.setVisible(false);
        continue;
      }
      // 마를 때는 작아지면서 옅어짐
      p.img.setAlpha(Math.min(1, this.wet * 1.4)).setScale(0.6 + 0.4 * this.wet, 1);
      // 첨벙: 걷는 사람이 이 웅덩이에 새로 들어섬
      // 매 프레임 웅덩이마다 배열을 만들지 않게 셈만 (휴대폰 쓰레기 줄이기)
      let on = 0;
      for (const w of ctx.walkers)
        if (Math.abs(w.x - p.x) <= PUDDLE_W / 2 && Math.abs(w.y - p.y) <= PUDDLE_H) on++;
      if (on > p.standing && this.wantsWalkers) {
        // 빈 자리(끝난 첨벙)가 없으면 가장 오래된 것을 씀
        const slot = this.splashes.reduce((a, b) => (b.at < a.at ? b : a));
        slot.at = now;
        slot.x = p.x;
        slot.y = p.y;
      }
      p.standing = on;
      // 빗방울 동그라미 (비가 올 때만)
      if (!raining || motion.reduced) {
        p.ripple.setVisible(false);
        continue;
      }
      if (now >= p.nextAt) {
        p.startAt = now;
        p.rx = p.x + Math.round((Math.random() - 0.5) * (PUDDLE_W - 6));
        p.ry = p.y + Math.round((Math.random() - 0.5) * 2);
        p.nextAt =
          now + RIPPLE_MS + RIPPLE_GAP[0] + Math.random() * (RIPPLE_GAP[1] - RIPPLE_GAP[0]);
      }
      const t = (now - p.startAt) / RIPPLE_MS;
      if (t < 0 || t >= 1) p.ripple.setVisible(false);
      else
        p.ripple
          .setTexture(`puddle_rip${Math.min(2, Math.floor(t * 3))}`)
          .setPosition(p.rx, p.ry)
          .setAlpha(1 - t * 0.6)
          .setVisible(true);
    }
    // 첨벙 물방울: 위로 튀었다 떨어짐
    // (눈이 오거나 움직임 줄이기를 켜면 튀던 것도 바로 숨김)
    const hideAll = ctx.weather === 'snow' || motion.reduced;
    for (const s of this.splashes) {
      const st = (now - s.at) / SPLASH_MS;
      s.drops.forEach((d, i) => {
        if (hideAll || st < 0 || st >= 1) {
          d.setVisible(false);
          return;
        }
        const dir = (i / (SPLASH_DROPS - 1)) * 2 - 1;
        d.setPosition(
          Math.round(s.x + dir * 6 * st),
          Math.round(s.y - 7 * Math.sin(st * Math.PI) * (1 - Math.abs(dir) * 0.4)),
        )
          .setAlpha(1 - st * 0.5)
          .setVisible(true);
      });
    }
  }
}

/** 마을이면 우산 산책 웅덩이 칸을 꼭 넣음 */
export const mustPuddles = (mapId: string): Pt[] =>
  mapId === 'town' ? RAIN_WALK_ROUTE.map((s) => s.puddle) : [];
