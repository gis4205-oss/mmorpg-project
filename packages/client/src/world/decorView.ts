// 농장 꾸미기·집 안 가구 그리기: 울타리(옆 울타리와 이어짐)·돌길·화분·보관 상자·가구.
// 서버 상태(decor)를 그대로 따라 그림. 가구는 여러 칸 (furniture.png, 아래 가운데 기준)
import Phaser from 'phaser';
import { floatText, pop } from './effects.ts';
import { motion } from '../ui/motion.ts';
import { audio } from '../audio/engine.ts';
import {
  DECOR_FLAT,
  FURNITURE,
  TILE_SIZE,
  canPush,
  canTurn,
  cleanRot,
  decorFoot,
  decorGrid,
  decorKey,
  decorTiles,
  fenceMask,
  isDecorKind,
  isUnderlay,
  tileKey,
  treeGrown,
  FRUIT_TREES,
  isFruitTree,
  itemById,
  seasonOfDay,
  SEASONS,
  grownTreeFrame,
  snowmanFrame,
  type CollisionGrid,
  type DecorKind,
  type DecorRecord,
  cleanDecorLabel,
  decorFish,
  decorFishText,
  isTank,
  tankFishes,
  tankFishScale,
  cleanPaint,
  isFlowerBed,
  PHOTO_FRAME,
  ribbonFrame,
  isFavVase,
  vaseBloom,
  vaseFresh,
  vaseColors,
} from '@mmo/shared';
import { PHOTO_AT, PHOTO_FRAME_ART, photoTexture, releasePhoto } from './photoFrameView.ts';
import { paintedFurniture } from '../art/paintSheet.ts';
import { WORLD_FONT, WORLD_STROKE, worldTextSize, textResolution } from './worldText.ts';

/** 어항 속 물고기 하나 */
interface Swimmer {
  img: Phaser.GameObjects.Image;
  tween: Phaser.Tweens.Tween;
  home: number;
}

/** 서버가 보내는 꾸미기 (MapRoom.ts의 Decor) */
export interface DecorState {
  x: number;
  y: number;
  kind: string;
  /** 돌린 방향 (shared DECOR_TURNS) */
  rot?: number;
  /** 상자 이름표 */
  label?: string;
  /** 어린 나무를 심은 게임 날짜 (-1 = 모름) */
  planted?: number;
  /** 열매나무를 마지막으로 흔든 게임 날짜 (-1 = 없음) */
  shaken?: number;
  /** 가구 칠 (shared furniturePaint.ts, 0 = 본래 색) */
  paint?: number;
  /** 사진 액자: 걸린 사진이 받은 ♥ (가장 많은 액자에 리본) */
  hearts?: number;
}

/** 꽃 화단 그림: 0 섞어 심기는 22, 색 1~7은 decor.png 44~50 (gen-art.mjs flowerBedColorArt) */
export const flowerBedFrame = (paint = 0) => (paint > 0 ? 43 + paint : 22);

/** furniture.png: 앞모습 FURNITURE 순서, 그 뒤에 옆모습 TURN_FRAMES 순서 (gen-art.mjs와 같음) */
const TURN_FRAMES = FURNITURE.filter(canTurn);
/** 가구 그림 프레임과 좌우 뒤집기 */
export function furnitureFrame(kind: DecorKind, rot = 0): { frame: number; flip: boolean } {
  if (rot <= 0) return { frame: FURNITURE.indexOf(kind), flip: false };
  return { frame: FURNITURE.length + TURN_FRAMES.indexOf(kind), flip: rot === 2 };
}

// decor.png 프레임: 0~15 울타리(이어진 방향), 16 돌길, 17 화분, 18 상자, 19~21 상인 꾸미기, 22~26 섬 꾸미기,
// 27~29 열매나무 묘목, 30~33 눈사람 (shared snowmanFrame — 계절·꾸밈마다, FRAME에는 겨울 모자 그림), 34 호박 허수아비, 35 작은 별빛 트리, 36 작은 꽃 아치, 37 조개 풍경, 38~41 이번 주 꾸미기, 42 작은 망원경, 43 작은 찻상, 44~50 한 색 꽃 화단(flowerBedFrame)
const FRAME: Partial<Record<DecorKind, number>> = {
  stone_path: 16,
  flower_pot: 17,
  chest: 18,
  lantern: 19,
  bench: 20,
  scarecrow: 21,
  flower_bed: 22,
  young_tree: 23,
  signpost: 24,
  bird_bath: 25,
  well: 26,
  apple_tree: 27,
  peach_tree: 28,
  chestnut_tree: 29,
  snowman: 30,
  harvest_scarecrow: 34,
  star_tree: 35,
  flower_arch: 36,
  shell_chime: 37,
  weathervane: 38,
  stone_lantern: 39,
  sunflower_pot: 40,
  birdhouse: 41,
  telescope: 42,
  tea_table: 43,
  fav_vase_white: 51,
  fav_vase_sky: 52,
  fav_vase_yellow: 53,
  fav_vase_orange: 54,
  fav_vase_purple: 55,
  tale_pressed: 56,
  tale_boat: 57,
  tale_bread: 58,
  tale_lamp: 59,
  tale_lighthouse: 60,
  neighbor_star_jar: 61,
  lantern_sapling: 62,
  tale2_notebook: 63,
  tale2_knot: 64,
  tale2_bundle: 65,
  tale2_brazier: 66,
  tale2_signal: 67,
  pal_page: 72,
  pal_plate: 72,
  pal_mold: 72,
  pal_bowl: 72,
  pal_switch: 72,
  // 68~71 계절 등불 (봄·여름·가을·겨울 — 게임 계절을 따름, seasonLanternFrame)
  season_lantern: 68,
  // 잎등 줄 (leafLantern.ts LEAF_GARLAND, 밤에 빛)
  leaf_garland: 72,
  // 소풍 바구니 (picnic.ts PICNIC_BASKET, 서로 다른 계절 소풍 넷)
  picnic_basket: 73,
  derby_trophy: 74,
  golden_ladle: 74,
  pet_house: 75,
  feather_stand: 72,
  cow_bell: 72,
  song_chime: 72,
  sprout_lamp: 72,
  sheep_doll: 72,
  wish_cairn: 72,
  bird_feeder: 72,
  wooden_duck: 72,
  // 섬 설비 (islandWorks.ts)
  drying_rack: 76,
  beehive: 77,
  coop: 77,
  greenhouse: 77,
  barn: 77,
};

/** 꽃병 그림의 꽃송이 자리 (gen-art.mjs favVaseArt와 같음) */
const VASE_BUDS: readonly (readonly [number, number])[] = [
  [4, 2],
  [7, 1],
  [10, 2],
  [5, 4],
  [9, 4],
];
/** 꽃다발 색(화단 색 1~7)마다 꽃잎 [바탕, 밝은 점] */
const VASE_PETALS: Record<number, readonly [number, number]> = {
  1: [0xd95b4b, 0xf08a7a],
  2: [0xf2c84a, 0xffe38a],
  3: [0xe8e2d4, 0xffffff],
  4: [0xe88aa8, 0xf4b6c8],
  5: [0xe8904a, 0xf5b066],
  6: [0x9a78d0, 0xc8a8f0],
  7: [0x6aa8d8, 0xa8d8f4],
};
/** 시든 꽃 */
const VASE_WILTED: readonly [number, number] = [0x9a7a5a, 0xb89a72];

export class DecorView {
  private items = new Map<
    string,
    {
      rec: DecorRecord;
      img: Phaser.GameObjects.Image;
      tag?: Phaser.GameObjects.Text;
      /** 사진 액자에 건 사진 (photoFrameView.ts) */
      pic?: Phaser.GameObjects.Image;
      /** 사진 액자: 걸린 사진이 받은 ♥ */
      hearts?: number;
      grown?: boolean;
      /** 마지막으로 흔든 날 (열매나무) */
      shaken?: number;
      /** 바람 부는 날 나무 밑에 떨어진 열매 그림 */
      fallen?: Phaser.GameObjects.Image[];
      /** 어항 안에서 헤엄치는 물고기들과 왔다 갔다 하는 트윈 (움직임 줄이기면 멈춤) */
      fish?: Swimmer[];
      /** 답례 꽃병에 꽂은 꽃 (꽃병 그림의 꽃송이 자리를 덮어 그림) */
      bloom?: Phaser.GameObjects.Graphics;
    }
  >();
  /** 오늘 날씨 (바람 부는 날 떨어진 열매) */
  private weather = 'sunny';

  setWeather(weather: string) {
    if (weather === this.weather) return;
    this.weather = weather;
    for (const key of this.items.keys()) this.refreshFallen(key);
  }

  /** 바람 부는 날, 다 자란 제철 나무를 오늘 아직 안 흔들었으면 나무 밑에 열매 두어 개 */
  private refreshFallen(key: string) {
    const it = this.items.get(key);
    if (!it) return;
    const fruit = FRUIT_TREES[it.rec.kind]?.fruit[seasonOfDay(this.day)];
    const want = this.weather === 'wind' && !!it.grown && !!fruit && (it.shaken ?? -1) < this.day;
    if (!want) {
      it.fallen?.forEach((f) => f.destroy());
      it.fallen = undefined;
      return;
    }
    if (it.fallen) return;
    const icon = itemById(fruit!.itemId)?.icon;
    if (icon?.sheet !== 'items') return;
    const ground = (it.rec.y + 1) * TILE_SIZE;
    const cx = (it.rec.x + 0.5) * TILE_SIZE;
    it.fallen = [
      [-6, -1],
      [5, 1],
    ].map(([dx, dy]) =>
      this.scene.add
        .image(cx + dx!, ground + dy!, 'itemsheet', icon.frame)
        .setScale(0.45)
        .setDepth(ground + 0.5),
    );
  }
  /** 처음 받은 꾸미기를 다 그린 뒤 true → 새로 놓은 것만 효과 */
  live = false;
  /** 오늘 게임 날짜 (어린 나무가 다 자랐는지) */
  private day = 0;

  /** 날짜가 바뀌면 어린 나무를 다시 그림 (다 자라면 열매나무) */
  setDay(day: number) {
    if (day === this.day) return;
    this.day = day;
    for (const it of [...this.items.values()]) {
      // 계절이 바뀌면 눈사람이 녹음 (겨울이 오면 다시 그대로)
      if (it.rec.kind === 'snowman' || it.rec.kind === 'season_lantern')
        this.redraw(it.rec.x, it.rec.y);
      // 꽃병에 꽂은 꽃: 날이 지나면 시듦
      if (it.bloom) this.set({ ...it.rec }, false);
      if (!isFruitTree(it.rec.kind)) continue;
      const was = it.grown;
      this.set({ ...it.rec }, false);
      // 지금 보고 있는 동안 다 자람: 살짝 튀고 글자
      const now = this.items.get(decorKey(it.rec));
      if (this.live && !was && now?.grown) {
        pop(this.scene, now.img);
        floatText(
          this.scene,
          (it.rec.x + 0.5) * TILE_SIZE,
          it.rec.y * TILE_SIZE - 8,
          '다 자랐어요!',
          '#bff59a',
        );
        audio.play('harvest');
      }
    }
    for (const key of this.items.keys()) this.refreshFallen(key);
  }

  /**
   * 열매나무를 흔든 모습 (서버 treeShaken): 좌우로 흔들리고 잎이 날리고,
   * 열매가 있으면 나무 아래로 톡톡 떨어졌다 사라짐. 움직임 줄이기면 소리만
   */
  shake(x: number, y: number, itemId?: string, quantity = 0) {
    const it = [...this.items.values()].find((v) => v.rec.x === x && v.rec.y === y && v.grown);
    audio.play('rustle');
    if (!it || motion.reduced) return;
    const { img } = it;
    const scene = this.scene;
    scene.tweens.killTweensOf(img);
    img.setAngle(0);
    scene.tweens.add({
      targets: img,
      angle: { from: -4, to: 4 },
      duration: 70,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.InOut',
      onComplete: () => img.setAngle(0),
    });
    const cx = (x + 0.5) * TILE_SIZE;
    const ground = (y + 1) * TILE_SIZE;
    const crown = ground - 24;
    // 잎 몇 장 (봄 꽃나무는 꽃잎, 겨울 눈 나무는 눈송이)
    const season = seasonOfDay(this.day);
    const tree = FRUIT_TREES[it.rec.kind];
    const bits =
      season === 'winter' && tree?.snowFrame !== undefined
        ? { color: 0xf4f8ff, n: 9 }
        : season === 'spring' && tree?.blossomFrame !== undefined
          ? { color: 0xffd6e0, n: 7 }
          : { color: 0x6fbf4a, n: 5 };
    for (let i = 0; i < bits.n; i++) {
      const leaf = scene.add
        .rectangle(
          cx + Phaser.Math.Between(-7, 7),
          crown + Phaser.Math.Between(-4, 4),
          2,
          2,
          bits.color,
        )
        .setDepth(ground + 2);
      scene.tweens.add({
        targets: leaf,
        x: leaf.x + Phaser.Math.Between(-6, 6),
        y: leaf.y + Phaser.Math.Between(10, 18),
        alpha: 0,
        duration: Phaser.Math.Between(450, 700),
        ease: 'Sine.In',
        onComplete: () => leaf.destroy(),
      });
    }
    // 열매: 나무 아래 발치로 떨어져 한 번 튀고 사라짐
    const icon = itemId ? itemById(itemId)?.icon : undefined;
    const key = icon?.sheet === 'items' ? 'itemsheet' : icon?.sheet === 'crops' ? 'crops' : null;
    if (!icon || !key) return;
    for (let i = 0; i < Math.min(quantity, 5); i++) {
      const fx = cx + (i - (Math.min(quantity, 5) - 1) / 2) * 6 + Phaser.Math.Between(-1, 1);
      const fruit = scene.add
        .image(fx, crown + Phaser.Math.Between(-3, 3), key, icon.frame)
        .setScale(0.5)
        .setDepth(ground + 2);
      scene.tweens.add({
        targets: fruit,
        y: ground + 3,
        delay: 80 + i * 90,
        duration: 320,
        ease: 'Bounce.Out',
      });
      scene.tweens.add({
        targets: fruit,
        alpha: 0,
        y: ground - 2,
        delay: 1000 + i * 90,
        duration: 300,
        onComplete: () => fruit.destroy(),
      });
    }
  }

  constructor(
    private scene: Phaser.Scene,
    /** 꾸미기가 바뀌면 (충돌 다시 계산) */
    private onChange: () => void,
  ) {
    const off = motion.onChange(() => this.applyMotion());
    scene.events.once('shutdown', off);
  }

  set(d: DecorState, effect = true) {
    if (!isDecorKind(d.kind)) return;
    const rot = cleanRot(d.kind, d.rot);
    const label = cleanDecorLabel(d.kind, d.label ?? '');
    const rec: DecorRecord = {
      x: d.x,
      y: d.y,
      kind: d.kind,
      ...(rot ? { rot } : {}),
      ...(label ? { label } : {}),
      ...(isFruitTree(d.kind) && (d.planted ?? -1) >= 0 ? { planted: d.planted } : {}),
      ...(cleanPaint(d.kind, d.paint) ? { paint: cleanPaint(d.kind, d.paint) } : {}),
    };
    const key = decorKey(rec);
    // 다 자란 나무 = 열매나무 (nodes.png FRUIT_TREES.grownFrame, 두 칸 높이)
    const grown = treeGrown(rec, this.day);
    const old = this.items.get(key);
    old?.img.destroy();
    old?.tag?.destroy();
    this.dropPic(old?.pic);
    this.dropFish(old?.fish);
    old?.bloom?.destroy();
    const [fw, fh] = decorFoot(d.kind, rot);
    const bottom = (d.y + fh) * TILE_SIZE;
    const furniture = FURNITURE.includes(d.kind) ? furnitureFrame(d.kind, rot) : null;
    const img = grown
      ? this.scene.add
          .image(
            d.x * TILE_SIZE + TILE_SIZE / 2,
            bottom,
            'nodes',
            grownTreeFrame(d.kind, seasonOfDay(this.day))!,
          )
          .setOrigin(0.5, 1)
      : furniture
        ? this.scene.add
            .image(
              (d.x + fw / 2) * TILE_SIZE,
              bottom,
              paintedFurniture(this.scene, rec.paint ?? 0),
              furniture.frame,
            )
            .setOrigin(0.5, 1)
            .setFlipX(furniture.flip)
        : this.scene.add.image(
            d.x * TILE_SIZE + TILE_SIZE / 2,
            d.y * TILE_SIZE + TILE_SIZE / 2,
            'decor',
            0,
          );
    // 돌길·러그는 바닥(작물 아래), 나머지는 아래쪽 끝 기준으로 캐릭터와 앞뒤로 겹침
    img.setDepth(DECOR_FLAT.includes(d.kind) ? 0.25 : bottom - 1);
    // 상자 이름표·탁본 "붕어 23.4cm": 위에 작은 글씨. 어항은 물고기가 헤엄침
    const fish = decorFish(d.kind, label);
    const tagText =
      d.kind === 'chest' ? label : d.kind === 'fish_print' && fish ? decorFishText(fish) : '';
    // 나란히 건 탁본은 이름표가 겹치지 않게 한 칸 걸러 위로 올림
    const tag = tagText
      ? this.labelText(d.x, d.y, tagText, d.kind === 'fish_print' && d.x % 2 ? 9 : 0)
      : undefined;
    const swimmers = isTank(d.kind)
      ? tankFishes(d.kind, label).flatMap((id, i, all) => {
          const f = this.tankFish(id, d.kind, d.x, bottom, rot, i, all.length);
          return f ? [f] : [];
        })
      : [];
    // 사진 액자: 틀(32×24, 원점 아래 가운데) 안 PHOTO_AT에 사진
    const photo = d.kind === PHOTO_FRAME ? photoTexture(this.scene, label) : null;
    const pic = photo
      ? this.scene.add
          .image(
            img.x - PHOTO_FRAME_ART.w / 2 + PHOTO_AT.x,
            img.y - PHOTO_FRAME_ART.h + PHOTO_AT.y,
            photo,
          )
          .setOrigin(0, 0)
          .setDepth(img.depth + 0.01)
      : undefined;
    const bloom = isFavVase(d.kind) ? this.vaseBloomArt(img, label) : undefined;
    old?.fallen?.forEach((f) => f.destroy());
    this.items.set(key, {
      rec,
      img,
      tag,
      ...(pic ? { pic, hearts: d.hearts ?? 0 } : {}),
      grown,
      shaken: d.shaken ?? old?.shaken ?? -1,
      ...(swimmers.length ? { fish: swimmers } : {}),
      ...(bloom ? { bloom } : {}),
    });
    this.refreshFallen(key);
    this.refreshRibbon();
    this.redraw(d.x, d.y);
    if (this.live && effect) {
      pop(this.scene, img);
      audio.play('pop');
    }
    this.onChange();
  }

  /** 서버가 방향이나 이름표를 바꿈: 다시 그림 (돌리면 살짝 튀는 효과) */
  update(d: DecorState) {
    if (!isDecorKind(d.kind)) return;
    const prev = this.items.get(decorKey({ x: d.x, y: d.y, kind: d.kind }))?.rec;
    const turned = (prev?.rot ?? 0) !== cleanRot(d.kind, d.rot);
    const relabeled = (prev?.label ?? '') !== cleanDecorLabel(d.kind, d.label ?? '');
    const replanted = isFruitTree(d.kind) && (prev?.planted ?? -1) !== (d.planted ?? -1);
    const repainted = (prev?.paint ?? 0) !== cleanPaint(d.kind, d.paint);
    // 흔든 날만 바뀜: 그림은 그대로, 떨어진 열매만 다시
    const key = decorKey({ x: d.x, y: d.y, kind: d.kind });
    const cur = this.items.get(key);
    if (cur && (d.shaken ?? -1) !== (cur.shaken ?? -1)) {
      cur.shaken = d.shaken ?? -1;
      this.refreshFallen(key);
    }
    // 사진 ♥만 바뀜: 리본만 다시
    if (cur?.pic && (d.hearts ?? 0) !== (cur.hearts ?? 0)) {
      cur.hearts = d.hearts ?? 0;
      this.refreshRibbon();
    }
    if (!turned && !relabeled && !replanted && !repainted) return;
    this.set(d, false);
    const it = this.items.get(decorKey({ x: d.x, y: d.y, kind: d.kind }));
    if (it && this.live && (turned || repainted)) {
      pop(this.scene, it.img);
      audio.play('pop');
    }
  }

  /**
   * 상자 이름표가 사람 머리 위 이름과 겹치면 흐리게 (겹치는 동안만, 매 프레임 부름).
   * 이름표는 원점 (0.5, 1)이라 x ± 폭/2, y - 높이 ~ y
   */
  fadeTags(names: readonly Phaser.GameObjects.Text[]) {
    for (const it of this.items.values()) {
      const t = it.tag;
      if (!t) continue;
      const hit = names.some(
        (n) =>
          n.visible &&
          Math.abs(n.x - t.x) * 2 < n.width + t.width &&
          n.y - n.height < t.y &&
          t.y - t.height < n.y,
      );
      const a = hit ? 0.2 : 1;
      if (t.alpha !== a) t.setAlpha(a);
    }
  }

  /** 어항 물고기 지우기 (반복 트윈도 같이 끝냄 — 그림만 지우면 트윈이 남음) */
  private dropFish(fish: Swimmer[] | undefined) {
    for (const f of fish ?? []) {
      f.tween.remove();
      f.img.destroy();
    }
  }

  /** 움직임 줄이기를 켜고 끄면 헤엄치던 물고기도 바로 멈추거나 다시 헤엄침 */
  private applyMotion() {
    for (const it of this.items.values())
      for (const f of it.fish ?? []) {
        if (motion.reduced) {
          f.tween.pause();
          f.img.setX(f.home).setFlipX(false);
        } else f.tween.resume();
      }
  }

  /**
   * 어항 속 물고기: 가방 아이콘을 물고기 크기에 맞춰 줄여서 (tankFishScale), 유리 안에서 천천히 왔다 갔다 (움직임 줄이기면 가만히).
   * 큰 어항은 물고기마다 자리·높이·빠르기를 다르게
   */
  private tankFish(
    itemId: string,
    kind: string,
    x: number,
    bottom: number,
    rot: number,
    index: number,
    count: number,
  ): Swimmer | undefined {
    const icon = itemById(itemId)?.icon;
    const key = icon?.sheet === 'items' ? 'itemsheet' : icon?.sheet === 'crops' ? 'crops' : null;
    if (!icon || !key) return undefined;
    let cx: number;
    let cy: number;
    let reach: number;
    let duration: number;
    if (kind === 'big_tank') {
      // 48×32: 물은 위에서 4~17px. 물고기마다 칸을 나눠 헤엄침
      const lane = 32 / count;
      cx = x * TILE_SIZE + 8 + lane * (index + 0.5);
      cy = bottom - [22, 26, 19, 24][index % 4]!;
      reach = Math.max(3, Math.min(8, lane / 2 - 2));
      duration = 2600 + index * 700;
    } else if (rot > 0) {
      // 옆모습(16×40): 좁은 유리 가운데
      cx = (x + 0.5) * TILE_SIZE;
      cy = bottom - 27;
      reach = 2;
      duration = 1800;
    } else {
      // 앞모습(32×24): 유리 가운데
      cx = (x + 1) * TILE_SIZE;
      cy = bottom - 15;
      reach = 7;
      duration = 3200;
    }
    const img = this.scene.add
      .image(cx, cy, key, icon.frame)
      .setScale(tankFishScale(itemId))
      .setDepth(bottom - 0.5)
      .setFlipX(index % 2 === 1);
    const flip = index % 2 === 1;
    const tween = this.scene.tweens.add({
      targets: img,
      x: flip ? { from: cx + reach, to: cx - reach } : { from: cx - reach, to: cx + reach },
      duration,
      ease: 'Sine.InOut',
      yoyo: true,
      repeat: -1,
      onYoyo: () => img.setFlipX(!flip),
      onRepeat: () => img.setFlipX(flip),
    });
    if (motion.reduced) {
      tween.pause();
      img.setX(cx);
    }
    return { img, tween, home: cx };
  }

  private labelText(x: number, y: number, text: string, lift = 0) {
    const zoom = this.scene.cameras.main.zoom;
    return this.scene.add
      .text((x + 0.5) * TILE_SIZE, y * TILE_SIZE - 1 - lift, text, {
        fontFamily: WORLD_FONT,
        fontSize: worldTextSize('small'),
        color: '#fff6c8',
        stroke: '#1b2430',
        strokeThickness: WORLD_STROKE,
        resolution: textResolution(zoom),
      })
      .setOrigin(0.5, 1)
      .setDepth((y + 1) * TILE_SIZE);
  }

  /** (x, y) 칸을 차지한 바닥 가구 (위에 놓인 가구가 먼저, 서버 handleDecorPush와 같음) */
  furnitureAt(x: number, y: number): DecorRecord | undefined {
    const covering = [...this.items.values()]
      .map((i) => i.rec)
      .filter((r) => decorTiles(r).some(([tx, ty]) => tx === x && ty === y));
    const top = covering.find((r) => !isUnderlay(r.kind)) ?? covering[0];
    return top && canPush(top.kind) ? top : undefined;
  }

  remove(d: DecorState) {
    if (!isDecorKind(d.kind)) return;
    const key = decorKey({ x: d.x, y: d.y, kind: d.kind });
    const it = this.items.get(key);
    if (!it) return;
    it.img.destroy();
    it.tag?.destroy();
    this.dropPic(it.pic);
    this.dropFish(it.fish);
    it.bloom?.destroy();
    it.fallen?.forEach((f) => f.destroy());
    this.items.delete(key);
    this.refreshRibbon();
    this.redraw(d.x, d.y);
    this.onChange();
  }

  /** 가장 사랑받은 사진 액자 (♥ 1 이상) 오른쪽 위에 작은 리본 하나 */
  private ribbon?: Phaser.GameObjects.Graphics;
  private refreshRibbon() {
    const frames = [...this.items.values()].flatMap((i) =>
      i.pic ? [{ x: i.rec.x, y: i.rec.y, hearts: i.hearts ?? 0, img: i.img }] : [],
    );
    const best = ribbonFrame(frames);
    this.ribbon?.destroy();
    this.ribbon = undefined;
    if (!best) return;
    const x0 = Math.round(best.img.x + PHOTO_FRAME_ART.w / 2 - 6);
    const y0 = Math.round(best.img.y - PHOTO_FRAME_ART.h - 2);
    const g = this.scene.add.graphics().setDepth(best.img.depth + 0.02);
    // 5×7: 빨간 꽃 모양 매듭 + 금빛 가운데 + 아래로 두 가닥
    const rows = ['.RRR.', 'RRYRR', 'RYYYR', 'RRYRR', '.DRD.', '.D.D.', 'D...D'];
    const col: Record<string, number> = { R: 0xd95b4b, D: 0xa83a34, Y: 0xffe38a };
    rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (!col[c]) return;
        g.fillStyle(col[c], 1).fillRect(x0 + x, y0 + y, 1, 1);
      }),
    );
    this.ribbon = g;
  }

  /**
   * 답례 꽃병에 꽂은 꽃: 꽃병 그림(gen-art favVaseArt, 16×16)의 꽃송이 다섯 자리를 그 색으로 덮음.
   * 시들면 갈색으로, 꽃잎 한 점이 아래로 처짐
   */
  private vaseBloomArt(img: Phaser.GameObjects.Image, label: string) {
    const b = vaseBloom('fav_vase_white', label);
    if (!b) return undefined;
    const fresh = vaseFresh(b, this.day);
    // 섞어 꽂았으면 꽃송이 자리를 두 색이 번갈아 (먼저 꽂은 색이 가운데·위)
    const colors = vaseColors(b);
    const x0 = Math.round(img.x - 8);
    const y0 = Math.round(img.y - 8);
    const g = this.scene.add.graphics().setDepth(img.depth + 0.01);
    for (const [i, [x, y]] of VASE_BUDS.entries()) {
      const c = colors[i % colors.length]!;
      const [main, hi] = fresh ? (VASE_PETALS[c] ?? VASE_PETALS[1]!) : VASE_WILTED;
      g.fillStyle(main, 1).fillRect(x0 + x, y0 + y, 2, 2);
      g.fillStyle(hi, 1).fillRect(x0 + x, y0 + y, 1, 1);
      if (!fresh) g.fillStyle(main, 1).fillRect(x0 + x + 1, y0 + y + 2, 1, 1);
    }
    if (fresh) g.fillStyle(0xf2c84a, 1).fillRect(x0 + 8, y0 + 2, 1, 1);
    return g;
  }

  private dropPic(pic: Phaser.GameObjects.Image | undefined) {
    if (!pic) return;
    const key = pic.texture.key;
    pic.destroy();
    releasePhoto(this.scene, key);
  }

  /** 이 종류의 꾸미기가 놓인 곳들 */
  ofKind(kind: DecorKind): DecorRecord[] {
    return [...this.items.values()].map((i) => i.rec).filter((r) => r.kind === kind);
  }

  /** (x, y) 칸을 차지한 꾸미기: 위에 놓인 가구가 먼저, 없으면 러그 (서버 decorAt과 같음) */
  at(x: number, y: number): DecorKind | undefined {
    const covering = [...this.items.values()]
      .map((i) => i.rec)
      .filter((r) => decorTiles(r).some(([tx, ty]) => tx === x && ty === y));
    return (covering.find((r) => !isUnderlay(r.kind)) ?? covering[0])?.kind;
  }

  /** 이 칸들 중 하나라도 같은 층(러그 / 그 밖)의 꾸미기가 있는지 (놓기 미리보기) */
  occupied(tiles: [number, number][], underlay: boolean): boolean {
    return [...this.items.values()].some(
      ({ rec }) =>
        isUnderlay(rec.kind) === underlay &&
        decorTiles(rec).some(([x, y]) => tiles.some(([tx, ty]) => tx === x && ty === y)),
    );
  }

  /** 맵 충돌 + 지나갈 수 없는 꾸미기 (서버와 같은 함수) */
  grid(base: CollisionGrid): CollisionGrid {
    return decorGrid(
      base,
      [...this.items.values()].map((i) => i.rec),
    );
  }

  /** 놓인 꾸미기 전부 (집 온기 셈) */
  records(): DecorRecord[] {
    return [...this.items.values()].map((i) => i.rec);
  }

  chests(): DecorRecord[] {
    return [...this.items.values()].map((i) => i.rec).filter((r) => r.kind === 'chest');
  }

  /** 이 칸과 옆 칸들의 울타리 모양 다시 */
  private redraw(x: number, y: number) {
    const isFence = (fx: number, fy: number) =>
      this.items.get(tileKey(fx, fy))?.rec.kind === 'fence';
    for (const [dx, dy] of [
      [0, 0],
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      const it = this.items.get(tileKey(x + dx!, y + dy!));
      if (!it) continue;
      const { rec } = it;
      if (it.grown) continue;
      if (rec.kind === 'fence') it.img.setFrame(fenceMask(isFence, rec.x, rec.y));
      // 눈사람: 겨울엔 꾸밈(rot)대로, 겨울이 지나면 녹은 모습
      else if (rec.kind === 'snowman')
        it.img.setFrame(snowmanFrame(rec.rot, seasonOfDay(this.day)));
      // 계절 등불: 등 빛이 게임 계절을 따름
      else if (rec.kind === 'season_lantern')
        it.img.setFrame(FRAME.season_lantern! + SEASONS.indexOf(seasonOfDay(this.day)));
      else if (isFlowerBed(rec.kind)) it.img.setFrame(flowerBedFrame(rec.paint));
      else if (FRAME[rec.kind] !== undefined) it.img.setFrame(FRAME[rec.kind]!);
    }
  }
}
