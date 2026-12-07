// 밤 불빛 (빽빽한 도트 5 — 밤 불빛): 바깥 맵의 집에 두 가지를 더함 (그림만, 서버 바뀜 없음)
// - 벽 등불: 문 옆 벽에 작은 등불 하나. 낮에도 보이고(꺼진 유리), 밤에는 유리에 불이 켜짐 + 어둠에 뚫리는 불빛 자리
// - 불빛 번짐: 불 켜진 창·문 아래 땅에 따뜻한 빛이 사다리꼴로 번짐 (4×4 점찍기, 더하기 섞기)
// 진하기는 nightWindows.ts처럼 ambience.ts lightLevel. 자리는 장식 레이어의 집 칸만 보고 계산 → 어느 맵이든 같은 규칙
import type Phaser from 'phaser';
import { mapLayer, TILE, type TiledMap } from '@mmo/shared';
import { PixelBuf } from '../art/character.ts';
import type { LightSource } from './ambience.ts';
import { bayer4 } from './noise.ts';

const BUILDING = new Set<number>([
  TILE.ROOF,
  TILE.ROOF_EAVE,
  TILE.WALL,
  TILE.WINDOW,
  TILE.DOOR,
  TILE.DOOR_OPEN,
]);
const DOORS = new Set<number>([TILE.DOOR, TILE.DOOR_OPEN]);

/** 깊이: 번짐은 땅 그림자·땅 장식(-1.95)·땅에 쌓인 눈(-1.9)·얼음(-1.89) 위, 장식(0) 아래. 등불은 밤 창문(0.06) 위·우체통(0.07) 아래 */
const SPILL_DEPTH = -1.85;
const LANTERN_DEPTH = 0.065;
/** 번짐 진하기 (밤 한가운데) */
export const SPILL_ALPHA = 0.5;

/** 번짐 그림 크기: 창 아래는 넓고 얕게, 문 아래는 좁고 길게 */
export const SPILL = {
  window: { w: 22, h: 9, top: 10, bottom: 20 },
  door: { w: 20, h: 12, top: 8, bottom: 18 },
} as const;
/** 등불 그림 (5×9) — 문 옆 벽 칸의 문 쪽 끝 */
const LANTERN_W = 5;
const LANTERN_H = 9;

export interface GlowSpill {
  /** 그림 가운데 위 (월드 px) */
  x: number;
  y: number;
  kind: 'window' | 'door';
}

export interface GlowLantern {
  /** 그림 왼쪽 위 (월드 px) */
  x: number;
  y: number;
}

export interface GlowLayout {
  spills: GlowSpill[];
  lanterns: GlowLantern[];
}

/** 장식 레이어의 집 칸을 보고 번짐·등불 자리를 계산 (그리지 않음, 테스트용으로 따로) */
export function glowLayout(map: TiledMap, ts: number): GlowLayout {
  const { width: mw, height: mh } = map;
  const decor = mapLayer(map, 'decor').data ?? [];
  const gid = (tx: number, ty: number) =>
    tx < 0 || ty < 0 || tx >= mw || ty >= mh ? 0 : (decor[ty * mw + tx] ?? 0);
  const spills: GlowSpill[] = [];
  const lanterns: GlowLantern[] = [];
  for (let ty = 0; ty < mh; ty++)
    for (let tx = 0; tx < mw; tx++) {
      const g = gid(tx, ty);
      const door = DOORS.has(g);
      if (g !== TILE.WINDOW && !door) continue;
      // 번지는 땅: 문은 바로 아래, 창은 아래 민벽 줄을 지나 벽이 끝나는 곳 (마을 집은 벽이 두 줄).
      // 창 아래에 창·문이 또 있으면 그 칸이 번짐을 맡음, 지붕 위 등 땅에 안 닿으면 없음
      let below = ty + 1;
      if (!door) while (gid(tx, below) === TILE.WALL) below++;
      if (!BUILDING.has(gid(tx, below)))
        spills.push({ x: tx * ts + ts / 2, y: below * ts, kind: door ? 'door' : 'window' });
      if (!door) continue;
      // 문 옆 벽 칸 (창이 아닌 민벽) — 왼쪽을 먼저, 없으면 오른쪽. 문 쪽 끝에 붙임
      const y = ty * ts + 3;
      if (gid(tx - 1, ty) === TILE.WALL) lanterns.push({ x: tx * ts - LANTERN_W - 1, y });
      else if (gid(tx + 1, ty) === TILE.WALL) lanterns.push({ x: (tx + 1) * ts + 1, y });
    }
  return { spills, lanterns };
}

/** 등불의 불빛 자리 (HUD 화면 효과가 어둠에 구멍을 뚫는 자리) */
export function lanternLights(layout: GlowLayout): LightSource[] {
  return layout.lanterns.map((l) => ({ x: l.x + LANTERN_W / 2, y: l.y + 5, size: 0.75 }));
}

/** 번짐 그림: 위(창 바로 아래)가 진하고 아래로 갈수록 옅어지는 사다리꼴, 4×4 점찍기 (흰 점 = 빛, 색은 틴트로) */
export function drawSpill(kind: GlowSpill['kind']): PixelBuf {
  const s = SPILL[kind];
  const p = new PixelBuf(s.w, s.h);
  for (let y = 0; y < s.h; y++) {
    const t = y / s.h;
    const half = (s.top + (s.bottom - s.top) * t) / 2;
    for (let x = 0; x < s.w; x++) {
      const dx = Math.abs(x + 0.5 - s.w / 2);
      if (dx > half) continue;
      // 가운데·위가 진함, 가장자리는 1.5px에 걸쳐 옅어짐
      const edge = Math.min(1, (half - dx) / 1.5);
      const density = (1 - t) * 0.95 * edge;
      if (density > bayer4(x, y)) p.set(x, y, y < 2 ? '#fff4d6' : '#ffd590');
    }
  }
  return p;
}

/** 등불 (5×9): 고리·갓·유리·받침. lit이면 유리만 (켜진 불빛 덧그림) */
export function drawLantern(lit: boolean): PixelBuf {
  const p = new PixelBuf(LANTERN_W, LANTERN_H);
  const iron = '#3a2c34';
  const ironLight = '#5c4650';
  if (!lit) {
    p.set(2, 0, iron); // 벽 고리
    for (let x = 1; x <= 3; x++) p.set(x, 1, iron); // 갓 꼭대기
    for (let x = 0; x <= 4; x++) p.set(x, 2, x === 0 ? ironLight : iron); // 갓
    for (let y = 3; y <= 6; y++) {
      p.set(0, y, iron);
      p.set(4, y, iron);
    }
    for (let x = 0; x <= 4; x++) p.set(x, 7, iron); // 받침
    p.set(2, 8, iron);
  }
  // 유리 (3×4): 꺼지면 어두운 노란 회색, 켜지면 위가 흰빛
  for (let y = 3; y <= 6; y++)
    for (let x = 1; x <= 3; x++) {
      if (!lit) p.set(x, y, x === 1 && y === 3 ? '#a49882' : '#7c705e');
      else p.set(x, y, y <= 4 && x === 2 ? '#fffbe8' : y <= 4 ? '#ffe7a6' : '#ffc767');
    }
  return p;
}

export class NightGlow {
  private spills: Phaser.GameObjects.Image[] = [];
  private lit: Phaser.GameObjects.Image[] = [];
  /** 지금 보이는 진하기 (1/20 단위, 바뀔 때만 일함) */
  private shown = -1;

  constructor(scene: Phaser.Scene, layout: GlowLayout) {
    for (const s of layout.spills) {
      const key = ensure(scene, `glow-spill-${s.kind}`, () => drawSpill(s.kind));
      this.spills.push(
        scene.add
          .image(s.x, s.y, key)
          .setOrigin(0.5, 0)
          .setDepth(SPILL_DEPTH)
          .setBlendMode('ADD') // 문자열로 (phaser 값을 들이면 테스트에서 window가 없음)
          .setVisible(false),
      );
    }
    const off = ensure(scene, 'wall-lantern', () => drawLantern(false));
    const on = ensure(scene, 'wall-lantern-lit', () => drawLantern(true));
    for (const l of layout.lanterns) {
      scene.add.image(l.x, l.y, off).setOrigin(0).setDepth(LANTERN_DEPTH);
      this.lit.push(
        scene.add
          .image(l.x, l.y, on)
          .setOrigin(0)
          .setDepth(LANTERN_DEPTH + 0.001)
          .setVisible(false),
      );
    }
  }

  /** level 0~1 (매 프레임 불러도 됨) */
  update(level: number) {
    const q = Math.round(Math.max(0, Math.min(1, level)) * 20);
    if (q === this.shown) return;
    this.shown = q;
    for (const img of this.spills) img.setAlpha((q / 20) * SPILL_ALPHA).setVisible(q > 0);
    for (const img of this.lit) img.setAlpha(q / 20).setVisible(q > 0);
  }
}

/** 그림은 장면을 넘어 텍스처 관리자에 남겨 둠 (작은 그림 몇 장, nightWindows.ts와 같음) */
function ensure(scene: Phaser.Scene, key: string, draw: () => PixelBuf) {
  if (scene.textures.exists(key)) return key;
  const buf = draw();
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return key;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
  return key;
}
