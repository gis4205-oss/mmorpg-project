// 마을 상점 안 (맵 'shops'): 벽·바닥 그림, 가게마다 벽 선반·계산대, 구석 꾸밈, 가게 주인 여섯 (shared shops.ts).
// 맵 타일·충돌은 gen-maps가 정함 (주인 줄·계산대 줄은 보이지 않는 막힘 타일) — 여기서는 그림만.
// 깊이: 선반은 벽 그림(0.05) 바로 위, 계산대는 칸 아래 끝 y (주인 다리를 가림), 주인은 발 y
import type Phaser from 'phaser';
import {
  SHOP_KEEPERS,
  type Season,
  TILE_SIZE,
  encodeOutfit,
  tileCenter,
  type ShopKeeperId,
  type TiledMap,
  type MapInfo,
} from '@mmo/shared';
import {
  COUNTER_H,
  SHELF_H,
  drawShopCounter,
  drawShopDeco,
  drawShopShelf,
  type ShopDeco,
} from '../art/shopArt.ts';
import { ensureOutfit, idle, playIdle } from '../art/outfitSprites.ts';
import { HousePaint } from './housePaint.ts';
import { addShadow } from './footFx.ts';
import { nearLabel } from './labelFade.ts';
import { WORLD_FONT, textResolution, worldTextSize } from './worldText.ts';

/** 주인 말풍선이 떠 있는 시간 (ms) */
const SAY_MS = 4000;
/** 장면마다 주인 머리 위 자리와 떠 있는 말풍선 */
const heads = new WeakMap<
  Phaser.Scene,
  Map<ShopKeeperId, { x: number; y: number; bubble?: Phaser.GameObjects.Text }>
>();

/** 장면마다 선반 그림과 지금 계절 (setShopSeason이 바꿈) */
const shelves = new WeakMap<
  Phaser.Scene,
  { season: Season; list: { id: ShopKeeperId; img: Phaser.GameObjects.Image }[] }
>();

/** 계절이 바뀌었으면 선반 계절 장식을 다시 그림 (같은 계절이면 아무것도 안 함) */
export function setShopSeason(scene: Phaser.Scene, season: Season) {
  const s = shelves.get(scene);
  if (!s || s.season === season) return;
  s.season = season;
  for (const { id, img } of s.list)
    img.setTexture(texture(scene, `shop-shelf:${id}:${season}`, () => drawShopShelf(id, season)));
}

/** 가게 주인이 머리 위로 한마디 (가게 창을 열 때 — shops.ts keeperGreeting) */
export function keeperSay(scene: Phaser.Scene, id: ShopKeeperId, text: string) {
  const h = heads.get(scene)?.get(id);
  if (!h) return;
  h.bubble?.destroy();
  const t = scene.add
    .text(h.x, h.y, text.length > 40 ? text.slice(0, 39) + '…' : text, {
      fontFamily: WORLD_FONT,
      fontSize: worldTextSize('small'),
      color: '#2b2233',
      backgroundColor: '#fffaf0',
      padding: { x: 3, y: 2 },
      wordWrap: { width: 120, useAdvancedWrap: true },
      resolution: textResolution(scene.cameras.main.zoom),
    })
    .setOrigin(0.5, 1)
    .setDepth(200000);
  h.bubble = t;
  scene.time.delayedCall(SAY_MS, () => {
    if (h.bubble === t) h.bubble = undefined;
    t.destroy();
  });
}

/** 가게 안 벽지·바닥 (집 꾸미기 그림을 그대로 씀) */
const SHOP_WALL = 'wall_panel';
const SHOP_FLOOR = 'floor_wood';
const DECOS: readonly ShopDeco[] = ['barrel', 'crates', 'plant', 'bench'];

export interface ShopKeeperSpot {
  id: ShopKeeperId;
  tileX: number;
  tileY: number;
  /** 머리 위 "E" 안내 자리 (월드 px) */
  hintX: number;
  hintY: number;
}

function texture(
  scene: Phaser.Scene,
  key: string,
  draw: () => { w: number; h: number; data: Uint8ClampedArray },
) {
  if (scene.textures.exists(key)) return key;
  const buf = draw();
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return key;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
  return key;
}

/** 가게 그림을 놓고 말 걸 자리(주인)들을 돌려줌. 장면이 닫히면 장면과 함께 사라짐 */
export function addShopView(
  scene: Phaser.Scene,
  map: TiledMap,
  info: MapInfo,
  nameLabel: (text: string, color: string) => Phaser.GameObjects.Text,
  /** 선반 계절 장식 */
  season: Season = 'spring',
): ShopKeeperSpot[] {
  new HousePaint(scene).paint(SHOP_WALL, SHOP_FLOOR, map, 'shops');
  const out: ShopKeeperSpot[] = [];
  const sayAt = new Map<ShopKeeperId, { x: number; y: number }>();
  heads.set(scene, sayAt);
  const shelfList: { id: ShopKeeperId; img: Phaser.GameObjects.Image }[] = [];
  shelves.set(scene, { season, list: shelfList });
  for (const k of SHOP_KEEPERS) {
    const p = info.points[k.point];
    if (!p) continue;
    const c = tileCenter(p);
    const left = (p.tileX - 1) * TILE_SIZE;
    // 벽 선반: 벽 두 줄(1~2줄) 아래쪽에 붙임
    const shelf = scene.add
      .image(
        left,
        3 * TILE_SIZE - SHELF_H,
        texture(scene, `shop-shelf:${k.id}:${season}`, () => drawShopShelf(k.id, season)),
      )
      .setOrigin(0, 0)
      .setDepth(0.1);
    shelfList.push({ id: k.id, img: shelf });
    // 주인: 계산대 뒤 (발밑 = 칸 아래 끝)
    const feet = c.y + TILE_SIZE / 2;
    const skin = ensureOutfit(scene, encodeOutfit(k.outfit));
    const stand = idle(skin, 'down');
    const spr = scene.add
      .sprite(c.x, feet, stand.key, stand.frame)
      .setOrigin(0.5, 1)
      .setDepth(feet);
    playIdle(spr, skin, 'down');
    addShadow(scene, c.x, feet - 2.5).setDepth(feet - 0.5);
    // 계산대: 주인 앞 줄 (아래 끝 = 다음 칸 아래 끝)
    const counterBottom = (p.tileY + 2) * TILE_SIZE;
    scene.add
      .image(
        c.x,
        counterBottom,
        texture(scene, `shop-counter:${k.id}`, () => drawShopCounter(k.id)),
      )
      .setOrigin(0.5, 1)
      .setDepth(counterBottom);
    // 이름: 머리 위, 가까이 오면 또렷하게
    nearLabel(scene, nameLabel(k.name, '#ffe38a'), 31 - TILE_SIZE / 2)
      .setPosition(c.x, feet - 31)
      .setDepth(100000);
    // 말풍선: 이름 위
    sayAt.set(k.id, { x: c.x, y: feet - 31 - 12 });
    out.push({
      id: k.id,
      tileX: p.tileX,
      tileY: p.tileY,
      hintX: c.x,
      // 계산대 위로 안내 (계산대 앞에 서서 E)
      hintY: counterBottom - COUNTER_H - 2,
    });
  }
  // 구석 꾸밈 (맵 점 deco_<종류> — 같은 이름이 여럿이라 맵 물체를 직접 읽음)
  const objects = map.layers.find((l) => l.type === 'objectgroup')?.objects ?? [];
  for (const o of objects) {
    const kind = o.name.startsWith('deco_') ? (o.name.slice(5) as ShopDeco) : null;
    if (!kind || !DECOS.includes(kind)) continue;
    const key = texture(scene, `shop-deco:${kind}`, () => drawShopDeco(kind));
    const bottom = o.y + TILE_SIZE;
    scene.add
      .image(o.x + TILE_SIZE / 2, bottom, key)
      .setOrigin(0.5, 1)
      .setDepth(bottom);
  }
  return out;
}
