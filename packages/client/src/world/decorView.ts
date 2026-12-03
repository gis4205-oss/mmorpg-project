// 농장 꾸미기·집 안 가구 그리기: 울타리(옆 울타리와 이어짐)·돌길·화분·보관 상자·가구.
// 서버 상태(decor)를 그대로 따라 그림. 가구는 여러 칸 (furniture.png, 아래 가운데 기준)
import Phaser from 'phaser';
import { pop } from './effects.ts';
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
  type CollisionGrid,
  type DecorKind,
  type DecorRecord,
} from '@mmo/shared';
import { WORLD_FONT, WORLD_STROKE, worldTextSize, textResolution } from './worldText.ts';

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
}

/** furniture.png: 앞모습 FURNITURE 순서, 그 뒤에 옆모습 TURN_FRAMES 순서 (gen-art.mjs와 같음) */
const TURN_FRAMES = FURNITURE.filter(canTurn);
/** 가구 그림 프레임과 좌우 뒤집기 */
export function furnitureFrame(kind: DecorKind, rot = 0): { frame: number; flip: boolean } {
  if (rot <= 0) return { frame: FURNITURE.indexOf(kind), flip: false };
  return { frame: FURNITURE.length + TURN_FRAMES.indexOf(kind), flip: rot === 2 };
}

// decor.png 프레임: 0~15 울타리(이어진 방향), 16 돌길, 17 화분, 18 상자, 19~21 상인 꾸미기, 22~26 섬 꾸미기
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
};

export class DecorView {
  private items = new Map<
    string,
    {
      rec: DecorRecord;
      img: Phaser.GameObjects.Image;
      tag?: Phaser.GameObjects.Text;
      grown?: boolean;
    }
  >();
  /** 처음 받은 꾸미기를 다 그린 뒤 true → 새로 놓은 것만 효과 */
  live = false;
  /** 오늘 게임 날짜 (어린 나무가 다 자랐는지) */
  private day = 0;

  /** 날짜가 바뀌면 어린 나무를 다시 그림 (다 자라면 열매나무) */
  setDay(day: number) {
    if (day === this.day) return;
    this.day = day;
    for (const it of [...this.items.values()])
      if (isFruitTree(it.rec.kind)) this.set({ ...it.rec }, false);
  }

  constructor(
    private scene: Phaser.Scene,
    /** 꾸미기가 바뀌면 (충돌 다시 계산) */
    private onChange: () => void,
  ) {}

  set(d: DecorState, effect = true) {
    if (!isDecorKind(d.kind)) return;
    const rot = cleanRot(d.kind, d.rot);
    const label = d.kind === 'chest' ? (d.label ?? '') : '';
    const rec: DecorRecord = {
      x: d.x,
      y: d.y,
      kind: d.kind,
      ...(rot ? { rot } : {}),
      ...(label ? { label } : {}),
      ...(isFruitTree(d.kind) && (d.planted ?? -1) >= 0 ? { planted: d.planted } : {}),
    };
    const key = decorKey(rec);
    // 다 자란 나무 = 열매나무 (nodes.png FRUIT_TREES.grownFrame, 두 칸 높이)
    const grown = treeGrown(rec, this.day);
    const old = this.items.get(key);
    old?.img.destroy();
    old?.tag?.destroy();
    const [fw, fh] = decorFoot(d.kind, rot);
    const bottom = (d.y + fh) * TILE_SIZE;
    const furniture = FURNITURE.includes(d.kind) ? furnitureFrame(d.kind, rot) : null;
    const img = grown
      ? this.scene.add
          .image(d.x * TILE_SIZE + TILE_SIZE / 2, bottom, 'nodes', FRUIT_TREES[d.kind]!.grownFrame)
          .setOrigin(0.5, 1)
      : furniture
        ? this.scene.add
            .image((d.x + fw / 2) * TILE_SIZE, bottom, 'furniture', furniture.frame)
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
    // 상자 이름표: 상자 위에 작은 글씨
    const tag = label ? this.labelText(d.x, d.y, label) : undefined;
    this.items.set(key, { rec, img, tag, grown });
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
    const relabeled = (prev?.label ?? '') !== (d.kind === 'chest' ? (d.label ?? '') : '');
    const replanted = isFruitTree(d.kind) && (prev?.planted ?? -1) !== (d.planted ?? -1);
    if (!turned && !relabeled && !replanted) return;
    this.set(d, false);
    const it = this.items.get(decorKey({ x: d.x, y: d.y, kind: d.kind }));
    if (it && this.live && turned) {
      pop(this.scene, it.img);
      audio.play('pop');
    }
  }

  private labelText(x: number, y: number, text: string) {
    const zoom = this.scene.cameras.main.zoom;
    return this.scene.add
      .text((x + 0.5) * TILE_SIZE, y * TILE_SIZE - 1, text, {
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
    this.items.delete(key);
    this.redraw(d.x, d.y);
    this.onChange();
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
      else if (FRAME[rec.kind] !== undefined) it.img.setFrame(FRAME[rec.kind]!);
    }
  }
}
