// 가을 수확제 (shared harvest.ts): 가을 22~28일 마을 광장 분수 왼쪽에 볏짚·바구니·호박 그림과
// 바구니 진행 "수확 바구니 23/60". 가을 작물을 들고 가까이 오면 "Space 내기". 그림만 — 칸은 막지 않음
import type Phaser from 'phaser';
import {
  HARVEST_SPOT,
  TILE_SIZE,
  isHarvestCrop,
  nearHarvest,
  type HarvestMessage,
} from '@mmo/shared';

/** 3×2칸 장식의 왼쪽 위 칸 (바구니 HARVEST_SPOT이 가운데 아래 칸) */
const LEFT = HARVEST_SPOT.x - 1;
const TOP = HARVEST_SPOT.y - 1;

export class HarvestView {
  private img: Phaser.GameObjects.Image | null = null;
  private label: Phaser.GameObjects.Text;
  private status: HarvestMessage | null = null;
  private mine = 0;
  private canOffer = false;

  constructor(
    private scene: Phaser.Scene,
    makeLabel: (text: string, color: string) => Phaser.GameObjects.Text,
  ) {
    this.label = makeLabel('', '#ffd27a')
      .setPosition((LEFT + 1.5) * TILE_SIZE, TOP * TILE_SIZE - 4)
      .setDepth(100000)
      .setVisible(false);
  }

  get active() {
    return !!this.status?.active;
  }

  /** 서버 상태 (모두에게 보낸 것은 mine이 0 → 내가 낸 수는 그대로) */
  set(m: HarvestMessage) {
    this.status = m;
    if (m.mine) this.mine = m.mine;
    if (!m.active) this.mine = 0;
    if (m.active && !this.img) {
      const top = TOP * TILE_SIZE;
      // 바구니 가운데쯤을 기준으로 캐릭터와 앞뒤로 겹침
      this.img = this.scene.add
        .image(LEFT * TILE_SIZE, top, 'harvest_deco')
        .setOrigin(0)
        .setDepth(top + 22);
    }
    if (!m.active) {
      this.img?.destroy();
      this.img = null;
    }
    this.refresh();
  }

  /** 매 프레임: 가을 작물을 들고 바구니 가까이면 "Space 내기" */
  update(me: { x: number; y: number }, heldId: string | undefined, useKey: string) {
    const can = this.active && isHarvestCrop(heldId) && nearHarvest(me.x, me.y);
    if (can !== this.canOffer || (can && !this.label.text.includes(useKey))) {
      this.canOffer = can;
      this.refresh(useKey);
    }
  }

  /** 지금 Space가 바구니에 내기인지 */
  get offerReady() {
    return this.canOffer;
  }

  private refresh(useKey = 'Space') {
    const s = this.status;
    if (!s?.active) {
      this.label.setVisible(false);
      return;
    }
    const full = s.total >= s.goal;
    const head = `수확 바구니 ${s.total}/${s.goal}${full ? ' 가득!' : ''}`;
    const mine = this.mine ? ` · 내가 낸 수 ${this.mine}` : '';
    this.label
      .setText(this.canOffer ? `${head}${mine}\n${useKey} 내기 (5개씩)` : `${head}${mine}`)
      .setVisible(true);
  }

  destroy() {
    this.img?.destroy();
    this.label.destroy();
  }
}
