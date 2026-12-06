// 동굴 빽빽한 도트 (그림만): 픽셀마다 칠한 바닥·바위 벽(art/caveArt.ts) + 빛나는 수정·버섯, 벽에서 떨어지는 물방울.
// 수정·버섯은 어둠 속 불빛(ambience.ts)이 됨. 맵 타일·충돌은 그대로 (장식 레이어의 바위 칸만 지움)
import type Phaser from 'phaser';
import { TILE, mapLayer, type TiledMap } from '@mmo/shared';
import {
  CAVE_TILE,
  drawCaveFloor,
  drawCaveRocks,
  drawCrystal,
  drawDrip,
  drawMushroom,
  CRYSTAL_H,
  CRYSTAL_W,
  type Buf,
  type CaveGrid,
  type CaveGround,
} from '../art/caveArt.ts';
import { motion } from '../ui/motion.ts';
import type { LightSource } from './ambience.ts';
import { rand01 } from './noise.ts';

/** 맵마다 많아도 이만큼 (휴대폰) */
export const MAX_CRYSTALS = 14;
export const MAX_MUSHROOMS = 16;
export const MAX_DRIPS = 6;

const GROUND_KIND: Record<number, CaveGround> = {
  [TILE.PATH]: 'path',
  [TILE.PLAZA]: 'floor',
  [TILE.WATER]: 'water',
  [TILE.SAND]: 'gravel',
};

/** 동굴 지도 → 칠할 칸 정보 */
export function caveGrid(map: TiledMap): CaveGrid {
  const ground = mapLayer(map, 'ground').data ?? [];
  const decor = mapLayer(map, 'decor').data ?? [];
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < map.width && y < map.height;
  return {
    w: map.width,
    h: map.height,
    ground: (x, y) =>
      inside(x, y) ? (GROUND_KIND[ground[y * map.width + x]!] ?? 'floor') : 'none',
    rock: (x, y) => !inside(x, y) || decor[y * map.width + x] === TILE.ROCK,
  };
}

export interface CaveSpots {
  /** 수정: 아래가 바닥인 바위 면 (그림 왼쪽 위, 월드 px)과 색 */
  crystals: { x: number; y: number; hue: number }[];
  /** 빛나는 버섯: 바위 옆 바닥 */
  mushrooms: { x: number; y: number }[];
  /** 물방울: 두꺼운 벽 아래 (떨어지기 시작하는 자리) */
  drips: { x: number; y: number }[];
}

/** 장식 자리 (맵마다 늘 같은 자리) */
export function caveSpots(g: CaveGrid, walkable: (tx: number, ty: number) => boolean): CaveSpots {
  const T = CAVE_TILE;
  const out: CaveSpots = { crystals: [], mushrooms: [], drips: [] };
  for (let ty = 0; ty < g.h; ty++)
    for (let tx = 0; tx < g.w; tx++) {
      if (g.rock(tx, ty)) {
        // 아래가 걸을 수 있는 바닥인 바위 면 (혼자 있는 둥근 바위는 아래 줄 양옆이 비어 수정이 뜸 → 뺌)
        if (g.rock(tx, ty + 1) || !walkable(tx, ty + 1)) continue;
        const lone = !g.rock(tx - 1, ty) && !g.rock(tx + 1, ty) && !g.rock(tx, ty - 1);
        if (lone) continue;
        const r = rand01(tx, ty, 41);
        if (r < 0.2 && out.crystals.length < MAX_CRYSTALS)
          out.crystals.push({
            x: tx * T + 2 + Math.floor(rand01(tx, ty, 42) * (T - CRYSTAL_W - 3)),
            y: (ty + 1) * T - CRYSTAL_H,
            hue: Math.floor(rand01(tx, ty, 43) * 3),
          });
        else if (r > 0.82 && g.rock(tx, ty - 1) && out.drips.length < MAX_DRIPS)
          out.drips.push({ x: tx * T + 4 + Math.floor(rand01(tx, ty, 44) * 8), y: (ty + 1) * T });
        continue;
      }
      if (g.ground(tx, ty) !== 'floor' || !walkable(tx, ty)) continue;
      const beside = g.rock(tx - 1, ty) || g.rock(tx + 1, ty) || g.rock(tx, ty - 1);
      if (!beside || rand01(tx, ty, 45) > 0.12 || out.mushrooms.length >= MAX_MUSHROOMS) continue;
      const leftWall = g.rock(tx - 1, ty);
      out.mushrooms.push({
        x: tx * T + (leftWall ? 1 : 9) + Math.floor(rand01(tx, ty, 46) * 3),
        y: ty * T + 3 + Math.floor(rand01(tx, ty, 47) * 8),
      });
    }
  return out;
}

/** 물방울: 떨어지는 시간·튀는 시간 (ms), 다음까지 쉬는 시간 */
const DRIP_FALL_MS = 420;
const DRIP_SPLASH_MS = 300;
const DRIP_FALL_PX = 10;

export class CaveView {
  private scene: Phaser.Scene;
  private spots: CaveSpots;
  private crystals: Phaser.GameObjects.Image[] = [];
  private mushrooms: Phaser.GameObjects.Image[] = [];
  private drips: { img: Phaser.GameObjects.Image; at: number; wait: number; next: number }[] = [];
  private grid: CaveGrid;

  constructor(scene: Phaser.Scene, map: TiledMap, walkable: (tx: number, ty: number) => boolean) {
    this.scene = scene;
    this.grid = caveGrid(map);
    this.spots = caveSpots(this.grid, walkable);
    // 지도 크기 그림 두 장 (휴대폰 메모리): 동굴을 떠나면 지움 — 다른 맵에서 들고 있지 않게
    put(scene, 'cave-floor', () => [drawCaveFloor(this.grid)]);
    put(scene, 'cave-rocks', () => [drawCaveRocks(this.grid)]);
    // 'shutdown' = Phaser.Scenes.Events.SHUTDOWN (이 파일은 Phaser를 타입으로만 읽음)
    scene.events.once('shutdown', () => {
      for (const key of ['cave-floor', 'cave-rocks'])
        if (scene.textures.exists(key)) scene.textures.remove(key);
    });
    scene.add.image(0, 0, 'cave-floor').setOrigin(0, 0).setDepth(-2.9);
    // 바위 벽은 장식 레이어 자리 (깊이 0) 바로 위 — 사람(깊이 = 발 y)보다 아래
    scene.add.image(0, 0, 'cave-rocks').setOrigin(0, 0).setDepth(0.05);
    put(scene, 'cave-crystal', () =>
      [0, 1, 2].flatMap((h) => [drawCrystal(h, false), drawCrystal(h, true)]),
    );
    put(scene, 'cave-mushroom', () => [drawMushroom()]);
    put(scene, 'cave-drip', () => [drawDrip(0), drawDrip(1), drawDrip(2)]);
    for (const c of this.spots.crystals)
      this.crystals.push(
        scene.add
          .image(c.x, c.y, 'cave-crystal', c.hue * 2)
          .setOrigin(0, 0)
          .setDepth(0.06),
      );
    for (const m of this.spots.mushrooms)
      // 바닥에 붙은 작은 버섯 — 사람 발밑 그림자(-0.5)보다 아래가 되도록 바닥 위 깊이
      this.mushrooms.push(
        scene.add.image(m.x, m.y, 'cave-mushroom').setOrigin(0, 0).setDepth(-2.8),
      );
    this.spots.drips.forEach((d, i) => {
      const img = scene.add.image(d.x, d.y, 'cave-drip', 0).setOrigin(0.5, 0).setDepth(0.07);
      img.setVisible(false);
      // 첫 물방울은 동굴에 들어온 뒤(첫 update 시각)부터 셈 — 게임 시계는 장면을 다시 열어도 이어짐
      this.drips.push({ img, at: 0, wait: 600 + i * 900 + rand01(i, 0, 48) * 2000, next: -1 });
    });
  }

  /** 장식 레이어의 바위 칸을 지움 (그림이 대신함, 충돌은 그대로) */
  clearTiles(layer: Phaser.Tilemaps.TilemapLayer) {
    for (let ty = 0; ty < this.grid.h; ty++)
      for (let tx = 0; tx < this.grid.w; tx++)
        if (layer.getTileAt(tx, ty)?.index === TILE.ROCK) layer.removeTileAt(tx, ty);
  }

  /** 어둠 속 불빛 자리: 수정·버섯 (자리는 그대로이니 한 번만 만듦) */
  private lightList: LightSource[] | null = null;
  lights(): LightSource[] {
    return (this.lightList ??= [
      ...this.spots.crystals.map((c) => ({
        x: c.x + CRYSTAL_W / 2,
        y: c.y + CRYSTAL_H / 2,
        size: 0.6,
      })),
      ...this.spots.mushrooms.map((m) => ({ x: m.x + 2, y: m.y + 2, size: 0.35 })),
    ]);
  }

  /** 수정 반짝임·버섯 숨쉬기·물방울 (움직임 줄이기면 멈춘 그림, 물방울 없음) */
  update(time: number) {
    const still = motion.reduced;
    this.crystals.forEach((img, i) => {
      const hue = this.spots.crystals[i]!.hue;
      // 수정마다 다른 때에 잠깐 반짝
      const twinkle = !still && (time / 140 + i * 7.3) % 24 < 1.2;
      const frame = hue * 2 + (twinkle ? 1 : 0);
      if (String(img.frame.name) !== String(frame)) img.setFrame(frame);
    });
    this.mushrooms.forEach((img, i) => {
      const a = still ? 1 : 0.8 + 0.2 * Math.sin(time / 700 + i * 1.9);
      img.setAlpha(a);
    });
    for (const d of this.drips) {
      if (still) {
        if (d.img.visible) d.img.setVisible(false);
        continue;
      }
      if (d.next < 0) d.next = time + d.wait;
      if (time < d.next) continue;
      const t = time - d.next;
      const sx = this.spots.drips[this.drips.indexOf(d)]!;
      if (t < DRIP_FALL_MS) {
        const k = t / DRIP_FALL_MS;
        d.img
          .setFrame(0)
          .setPosition(sx.x, sx.y + Math.round(k * k * DRIP_FALL_PX))
          .setVisible(true);
      } else if (t < DRIP_FALL_MS + DRIP_SPLASH_MS) {
        d.img
          .setFrame(t < DRIP_FALL_MS + DRIP_SPLASH_MS / 2 ? 1 : 2)
          .setPosition(sx.x, sx.y + DRIP_FALL_PX - 1);
      } else {
        d.img.setVisible(false);
        d.next = time + 2500 + rand01(Math.floor(time), sx.x, 49) * 4000;
      }
    }
  }
}

/** 그림 여러 장을 가로로 이어 한 텍스처에 칸(0, 1, …)으로 */
function put(scene: Phaser.Scene, key: string, draw: () => Buf[]) {
  // 있으면 그리지 않음 (지도 크기 그림은 그리는 데 100ms쯤 걸림)
  if (scene.textures.exists(key)) return;
  const frames = draw();
  const w = frames.reduce((s, f) => s + f.w, 0);
  const h = Math.max(...frames.map((f) => f.h));
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  let x = 0;
  frames.forEach((f, i) => {
    tex.context.putImageData(new ImageData(new Uint8ClampedArray(f.data), f.w, f.h), x, 0);
    if (frames.length > 1) tex.add(i, 0, x, 0, f.w, f.h);
    x += f.w;
  });
  tex.refresh();
}
