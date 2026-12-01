// 농장 꾸미기·집 안 가구 그리기: 울타리(옆 울타리와 이어짐)·돌길·화분·보관 상자·가구. 서버 상태(decor)를 그대로 따라 그림
import Phaser from 'phaser';
import { pop } from './effects.ts';
import { audio } from '../audio/engine.ts';
import {
  DECOR_FLAT,
  TILE_SIZE,
  decorGrid,
  fenceMask,
  isDecorKind,
  tileKey,
  type CollisionGrid,
  type DecorKind,
  type DecorRecord,
} from '@mmo/shared';

/** 서버가 보내는 꾸미기 (MapRoom.ts의 Decor) */
export interface DecorState {
  x: number;
  y: number;
  kind: string;
}

// decor.png 프레임: 0~15 울타리(이어진 방향), 16 돌길, 17 화분, 18 상자
const FRAME: Record<Exclude<DecorKind, 'fence'>, number> = {
  stone_path: 16,
  flower_pot: 17,
  chest: 18,
  lantern: 19,
  bench: 20,
  scarecrow: 21,
  bed: 22,
  table: 23,
  chair: 24,
  rug: 25,
  bookshelf: 26,
  sofa: 27,
  floor_lamp: 28,
  grandfather_clock: 29,
};

export class DecorView {
  private items = new Map<string, { rec: DecorRecord; img: Phaser.GameObjects.Image }>();
  /** 처음 받은 꾸미기를 다 그린 뒤 true → 새로 놓은 것만 효과 */
  live = false;

  constructor(
    private scene: Phaser.Scene,
    /** 꾸미기가 바뀌면 (충돌 다시 계산) */
    private onChange: () => void,
  ) {}

  set(d: DecorState) {
    if (!isDecorKind(d.kind)) return;
    const key = tileKey(d.x, d.y);
    this.items.get(key)?.img.destroy();
    const cx = d.x * TILE_SIZE + TILE_SIZE / 2;
    const cy = d.y * TILE_SIZE + TILE_SIZE / 2;
    const img = this.scene.add.image(cx, cy, 'decor', 0);
    // 돌길·러그는 바닥(작물 아래), 나머지는 캐릭터와 앞뒤로 겹침
    img.setDepth(DECOR_FLAT.includes(d.kind) ? 0.25 : cy + 7);
    this.items.set(key, { rec: { x: d.x, y: d.y, kind: d.kind }, img });
    this.redraw(d.x, d.y);
    if (this.live) {
      pop(this.scene, img);
      audio.play('pop');
    }
    this.onChange();
  }

  remove(x: number, y: number) {
    const key = tileKey(x, y);
    const it = this.items.get(key);
    if (!it) return;
    it.img.destroy();
    this.items.delete(key);
    this.redraw(x, y);
    this.onChange();
  }

  /** 이 종류의 꾸미기가 놓인 칸들 */
  ofKind(kind: DecorKind): DecorRecord[] {
    return [...this.items.values()].map((i) => i.rec).filter((r) => r.kind === kind);
  }

  at(x: number, y: number): DecorKind | undefined {
    return this.items.get(tileKey(x, y))?.rec.kind;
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
    const isFence = (fx: number, fy: number) => this.at(fx, fy) === 'fence';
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
      it.img.setFrame(rec.kind === 'fence' ? fenceMask(isFence, rec.x, rec.y) : FRAME[rec.kind]);
    }
  }
}
