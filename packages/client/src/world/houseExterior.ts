// 섬의 집 겉모습 (집 넓히기 — shared houseLevel.ts, 바깥 꾸밈 — shared houseStyle.ts): 공사 중이면 비계,
// 넓힌 집은 굴뚝·꽃 상자·문 위 등, 산 지붕·벽 색은 집 타일 색을 바꾼 덧그림, 우체통, 문패(가까이 가면 "○○네 집" 이름판).
// 그림은 art/houseGrowArt.ts·art/mailboxArt.ts·art/nameplateArt.ts, 자리는 어느 섬이든 같은 집 칸 (타일 6~12 × 3~7). 맵 타일·충돌은 그대로
import type Phaser from 'phaser';
import {
  DEFAULT_EXTERIOR,
  TILE_SIZE,
  houseStyleById,
  mapLayer,
  parseExteriorLook,
  type TiledMap,
} from '@mmo/shared';
import type { PixelBuf } from '../art/character.ts';
import {
  drawGrowth1,
  drawGrowth2,
  drawGrowth3,
  drawScaffold,
  EXTERIOR_H,
  EXTERIOR_TILE,
  EXTERIOR_W,
} from '../art/houseGrowArt.ts';
import { drawMailbox } from '../art/mailboxArt.ts';
import { drawNameplate, PLATE_W, PLATE_X, PLATE_Y } from '../art/nameplateArt.ts';
import { nearLabel } from './labelFade.ts';

/** 집 타일·밤 창문(0.06) 바로 위, 집 앞을 걷는 사람(깊이 = 발 y)보다 아래 */
const DEPTH = 0.07;
/** 지붕·벽 색 덧그림: 장식 타일(0) 위, 밤 창문(0.06)·지붕의 눈(0.1)·넓힌 집 장식(0.07) 아래 */
const RECOLOR_DEPTH = 0.055;

const KEYS = {
  scaffold: 'house-scaffold',
  grow1: 'house-grow-1',
  grow2: 'house-grow-2',
  /** 바깥 꾸밈 문패를 단 집: 기본 나무 문패 없는 2단계 그림 */
  grow2Bare: 'house-grow-2-bare',
  grow3: 'house-grow-3',
} as const;

/** 색을 바꾸는 집 타일 (client/scripts/lib/tiles.mjs WALL·WINDOW·DOOR·ROOF·ROOF_EAVE·DOOR_OPEN) */
const HOUSE_TILES = new Set([9, 10, 11, 12, 13, 31]);

export class HouseExterior {
  private grow: Phaser.GameObjects.Image | null = null;
  private grow2: Phaser.GameObjects.Image | null = null;
  private grow3: Phaser.GameObjects.Image | null = null;
  private scaffold: Phaser.GameObjects.Image | null = null;
  private recolor: Phaser.GameObjects.Image | null = null;
  private mailbox: Phaser.GameObjects.Image | null = null;
  private plate: Phaser.GameObjects.Image | null = null;
  private plateLabel: Phaser.GameObjects.Text | null = null;
  private look = '';
  private owner = '';
  /** 문패에 새긴 글 (없으면 "○○네 집") */
  private plateText = '';

  constructor(
    private scene: Phaser.Scene,
    /** 이 섬 지도 (집 칸의 장식 타일을 읽음) */
    private map: TiledMap,
    /** 문패 위 이름판 글 (WorldScene.nameLabel) */
    private makeLabel: (text: string) => Phaser.GameObjects.Text,
  ) {}

  /** 주인 집 단계·공사 중·바깥 꾸밈 "지붕,벽,우체통,문패"·주인 이름 (룸 상태가 바뀔 때마다 불러도 됨) */
  update(level: number, building: boolean, look = '', owner = '', plateText = '') {
    const plated = parseExteriorLook(look).nameplate !== DEFAULT_EXTERIOR.nameplate;
    this.grow = this.toggle(this.grow, KEYS.grow1, level >= 1, drawGrowth1);
    this.grow2 = this.toggle(this.grow2, plated ? KEYS.grow2Bare : KEYS.grow2, level >= 2, () =>
      drawGrowth2(!plated),
    );
    this.grow3 = this.toggle(this.grow3, KEYS.grow3, level >= 3, drawGrowth3);
    this.scaffold = this.toggle(this.scaffold, KEYS.scaffold, building, drawScaffold);
    if (look !== this.look || owner !== this.owner || plateText !== this.plateText) {
      this.look = look;
      this.owner = owner;
      this.plateText = plateText;
      this.applyLook(look);
    }
  }

  private applyLook(look: string) {
    const ext = parseExteriorLook(look);
    // 지붕·벽 색: 처음 것이면 덧그림 없음
    this.recolor?.destroy();
    this.recolor = null;
    if (ext.roof !== DEFAULT_EXTERIOR.roof || ext.siding !== DEFAULT_EXTERIOR.siding) {
      const key = `house-look-${ext.roof}-${ext.siding}`;
      if (this.recolorTexture(key, ext.roof, ext.siding))
        this.recolor = this.place(key, RECOLOR_DEPTH);
    }
    this.mailbox?.destroy();
    this.mailbox = null;
    const key = `house-${ext.mailbox}`;
    if (
      this.scene.textures.exists(key) ||
      ensureTexture(this.scene, key, () => drawMailbox(ext.mailbox))
    )
      this.mailbox = this.place(key, DEPTH);
    // 문패 + 가까이 가면 "○○네 집" 이름판 (labelFade.ts — 3칸 안 또렷, 6칸 밖 숨김)
    this.plate?.destroy();
    this.plate = null;
    this.plateLabel?.destroy();
    this.plateLabel = null;
    const plateKey = `house-${ext.nameplate}`;
    if (
      this.scene.textures.exists(plateKey) ||
      ensureTexture(this.scene, plateKey, () => drawNameplate(ext.nameplate))
    ) {
      this.plate = this.place(plateKey, DEPTH);
      if (this.owner) {
        const x = EXTERIOR_TILE.x * TILE_SIZE + PLATE_X + PLATE_W / 2;
        const y = EXTERIOR_TILE.y * TILE_SIZE + PLATE_Y - 2;
        // 거리는 문 앞(8줄 위 끝)에서 잼
        const doorY = 8 * TILE_SIZE;
        this.plateLabel = nearLabel(
          this.scene,
          this.makeLabel(this.plateText || `${this.owner}네 집`),
          doorY - y,
        )
          .setPosition(x, y)
          .setDepth(100000);
      }
    }
  }

  /** 집 칸의 장식 타일을 tilesheet에서 옮겨 그리고, 처음 지붕·벽 색만 산 색으로 (나머지 픽셀은 투명) */
  private recolorTexture(key: string, roofId: string, sidingId: string): boolean {
    if (this.scene.textures.exists(key)) return true;
    const sheet = this.scene.textures.exists('tilesheet')
      ? (this.scene.textures.get('tilesheet').getSourceImage() as
          HTMLImageElement | HTMLCanvasElement)
      : null;
    const decor = mapLayer(this.map, 'decor');
    if (!sheet || !decor) return false;
    const swap = new Map<string, string>();
    for (const id of [roofId, sidingId]) {
      const to = houseStyleById(id)?.colors;
      const from = houseStyleById(
        DEFAULT_EXTERIOR[houseStyleById(id)!.part as 'roof' | 'siding'],
      )?.colors;
      if (!to || !from) continue;
      from.forEach((c, i) => to[i] && c !== to[i] && swap.set(c.toLowerCase(), to[i]!));
    }
    const tex = this.scene.textures.createCanvas(key, EXTERIOR_W, EXTERIOR_H);
    if (!tex) return false;
    const ctx = tex.context;
    ctx.imageSmoothingEnabled = false;
    const cols = Math.floor(sheet.width / TILE_SIZE);
    const tilesW = EXTERIOR_W / TILE_SIZE;
    const tilesH = EXTERIOR_H / TILE_SIZE;
    for (let ty = 0; ty < tilesH; ty++)
      for (let tx = 0; tx < tilesW; tx++) {
        const mx = EXTERIOR_TILE.x + tx;
        const my = EXTERIOR_TILE.y + ty;
        const gid = decor.data?.[my * this.map.width + mx] ?? 0;
        if (!HOUSE_TILES.has(gid)) continue;
        const f = gid - 1;
        ctx.drawImage(
          sheet,
          (f % cols) * TILE_SIZE,
          Math.floor(f / cols) * TILE_SIZE,
          TILE_SIZE,
          TILE_SIZE,
          tx * TILE_SIZE,
          ty * TILE_SIZE,
          TILE_SIZE,
          TILE_SIZE,
        );
      }
    const img = ctx.getImageData(0, 0, EXTERIOR_W, EXTERIOR_H);
    const d = img.data;
    const hex = (n: number) => n.toString(16).padStart(2, '0');
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const to = swap.get(`#${hex(d[i]!)}${hex(d[i + 1]!)}${hex(d[i + 2]!)}`);
      if (!to) {
        d[i + 3] = 0;
        continue;
      }
      d[i] = parseInt(to.slice(1, 3), 16);
      d[i + 1] = parseInt(to.slice(3, 5), 16);
      d[i + 2] = parseInt(to.slice(5, 7), 16);
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    tex.refresh();
    return true;
  }

  private place(key: string, depth: number) {
    return this.scene.add
      .image(EXTERIOR_TILE.x * TILE_SIZE, EXTERIOR_TILE.y * TILE_SIZE, key)
      .setOrigin(0, 0)
      .setDepth(depth);
  }

  private toggle(
    img: Phaser.GameObjects.Image | null,
    key: string,
    on: boolean,
    draw: () => PixelBuf,
  ): Phaser.GameObjects.Image | null {
    if (!on) {
      img?.setVisible(false);
      return img;
    }
    ensureTexture(this.scene, key, draw);
    if (img)
      return img.texture.key === key ? img.setVisible(true) : img.setTexture(key).setVisible(true);
    return this.place(key, DEPTH);
  }
}

/** 그림을 텍스처로 (이미 있으면 그대로). 그릴 것이 없으면 false */
function ensureTexture(scene: Phaser.Scene, key: string, draw: () => PixelBuf | null): boolean {
  if (scene.textures.exists(key)) return true;
  const buf = draw();
  if (!buf) return false;
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return false;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
  return true;
}
