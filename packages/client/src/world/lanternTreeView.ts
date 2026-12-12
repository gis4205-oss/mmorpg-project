// 광장 첫 등불 나무 (shared lanternTree.ts, 그림 art/lanternTreeArt.ts): 마을 룸 상태 lanterns(마을 이야기를 마친 사람 수)만큼
// 등불이 켜짐. 그림만 — 칸은 막지 않음. 가까이 오면 이름표, 밤엔 켜진 등불이 화면 불빛
import type Phaser from 'phaser';
import {
  LANTERN_TREE_NEAR,
  LANTERN_TREE_SPOT,
  TILE_SIZE,
  lanternTreeLabel,
  lanternTreeLit,
  lanternTreeStage,
} from '@mmo/shared';
import {
  LANTERN_SLOTS,
  LANTERN_TREE_H,
  LANTERN_TREE_W,
  SEASON_LANTERN_MAX,
  drawLanternTree,
  drawSeasonLamp,
  lanternSpots,
  seasonLanternSpots,
} from '../art/lanternTreeArt.ts';
import type { LightSource } from './ambience.ts';

export class LanternTreeView {
  private img: Phaser.GameObjects.Image | null = null;
  private label: Phaser.GameObjects.Text;
  private count = -1;
  /** 계절 등불 (마을 이야기 3부를 마친 사람 수)·지금 계절 */
  private seasonal = 0;
  private season = 'spring';
  private lamps: Phaser.GameObjects.Image[] = [];
  /** 그림 왼쪽 위 (px) */
  private readonly left = (LANTERN_TREE_SPOT.tileX + 0.5) * TILE_SIZE - LANTERN_TREE_W / 2;
  private readonly top = (LANTERN_TREE_SPOT.tileY + 1) * TILE_SIZE - LANTERN_TREE_H;

  constructor(
    private scene: Phaser.Scene,
    makeLabel: (text: string, color: string) => Phaser.GameObjects.Text,
  ) {
    this.label = makeLabel('', '#ffe7a0')
      .setPosition(this.left + LANTERN_TREE_W / 2, this.top - 4)
      .setDepth(100000)
      .setVisible(false);
    this.set(0);
  }

  /** 마친 사람 수 (룸 상태가 바뀔 때) */
  set(finished: number) {
    if (finished === this.count) return;
    this.count = finished;
    // 그림 모양이 같은 수끼리는 같은 텍스처 (단계·켜진 등불 수)
    const stage = lanternTreeStage(finished);
    const lit = Math.min(lanternTreeLit(finished), LANTERN_SLOTS[stage]);
    const key = `lantern_tree_${stage}_${lit}`;
    if (!this.scene.textures.exists(key)) {
      const buf = drawLanternTree(finished);
      const tex = this.scene.textures.createCanvas(key, buf.w, buf.h);
      if (tex) {
        tex.context.putImageData(
          new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h),
          0,
          0,
        );
        tex.refresh();
      }
    }
    const bottom = this.top + LANTERN_TREE_H;
    if (!this.img)
      this.img = this.scene.add
        .image(this.left, this.top, key)
        .setOrigin(0)
        .setDepth(bottom - 6);
    else this.img.setTexture(key);
    this.label.setText(this.labelText());
    this.placeLamps();
  }

  /** 계절 등불 수 (룸 상태 seasonLanterns) */
  setSeasonal(n: number) {
    if (n === this.seasonal) return;
    this.seasonal = n;
    this.label.setText(this.labelText());
    this.placeLamps();
  }

  /** 게임 계절 (계절 등불 색) */
  setSeason(season: string) {
    if (season === this.season) return;
    this.season = season;
    this.placeLamps();
  }

  private labelText() {
    const n = Math.min(SEASON_LANTERN_MAX, this.seasonal);
    return lanternTreeLabel(Math.max(0, this.count)) + (n > 0 ? ` · 계절 등불 ${n}` : '');
  }

  /** 계절 등불을 잎 둥치 아래에 (지금 계절 색) */
  private placeLamps() {
    const spots = seasonLanternSpots(lanternTreeStage(Math.max(0, this.count)));
    const n = Math.min(SEASON_LANTERN_MAX, this.seasonal, spots.length);
    const key = `season_lamp_${this.season}`;
    if (n > 0 && !this.scene.textures.exists(key)) {
      const buf = drawSeasonLamp(this.season);
      const tex = this.scene.textures.createCanvas(key, buf.w, buf.h);
      if (tex) {
        tex.context.putImageData(
          new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h),
          0,
          0,
        );
        tex.refresh();
      }
    }
    const depth = this.top + LANTERN_TREE_H - 5.5;
    for (let i = 0; i < n; i++) {
      const [x, y] = spots[i]!;
      const img =
        this.lamps[i] ?? this.scene.add.image(0, 0, key).setOrigin(0.5, 0).setDepth(depth);
      this.lamps[i] = img;
      img
        .setTexture(key)
        .setPosition(this.left + x, this.top + y)
        .setVisible(true);
    }
    for (let i = n; i < this.lamps.length; i++) this.lamps[i]!.setVisible(false);
  }

  /** 매 프레임 (내 칸): 가까이면 이름표 */
  update(me: { x: number; y: number }) {
    const near =
      Math.abs(me.x - LANTERN_TREE_SPOT.tileX) <= LANTERN_TREE_NEAR &&
      Math.abs(me.y - LANTERN_TREE_SPOT.tileY) <= LANTERN_TREE_NEAR;
    if (near !== this.label.visible) this.label.setVisible(near);
  }

  /** 밤 불빛: 켜진 등불마다 작게 */
  lights(): LightSource[] {
    const seasonal = this.lamps
      .filter((l) => l.visible)
      .map((l) => ({ x: l.x, y: l.y + 4, size: 0.35 }));
    if (this.count <= 0) return seasonal;
    const stage = lanternTreeStage(this.count);
    const lit = Math.min(lanternTreeLit(this.count), LANTERN_SLOTS[stage]);
    return lanternSpots(stage)
      .slice(0, lit)
      .map(([x, y]) => ({ x: this.left + x, y: this.top + y - 2, size: 0.45 }))
      .concat(seasonal);
  }

  destroy() {
    this.img?.destroy();
    for (const l of this.lamps) l.destroy();
    this.label.destroy();
  }
}
