// 계절 소풍 (shared picnic.ts): 소풍 날 11~15시(맑음·바람) 연못 북쪽 잔디에 돗자리 그림과 이름표 "계절 소풍".
// 요리를 들고 돗자리 2칸 안이면 "Space 도시락 나누기" (판정은 서버가 다시). 그림만 — 칸은 막지 않음.
// 그날 마을이 펼친 도시락 수(룸 picnicSpread)만큼 돗자리 위 음식이 늘어남 (picnicSpreadLevel 0~3)
import type Phaser from 'phaser';
import {
  PICNIC_MAT,
  TILE_SIZE,
  isDish,
  nearPicnic,
  picnicHour,
  picnicProblem,
  picnicSpreadLevel,
  type Weather,
} from '@mmo/shared';
import { PICNIC_MAT_H, PICNIC_MAT_W, drawPicnicMat } from '../art/picnicArt.ts';
import { nearLabel } from './labelFade.ts';

const MAT_KEY = 'picnic_mat';
const matKey = (level: number) => `${MAT_KEY}${level}`;

export class PicnicView {
  private img: Phaser.GameObjects.Image | null = null;
  private label: Phaser.GameObjects.Text;
  private prompt: Phaser.GameObjects.Text;
  private can = false;
  /** 지금 그린 돗자리 단계 (-1 = 없음) */
  private level = -1;
  private useKey = '';
  private readonly left = PICNIC_MAT.x * TILE_SIZE + (PICNIC_MAT.w * TILE_SIZE - PICNIC_MAT_W) / 2;
  private readonly top = PICNIC_MAT.y * TILE_SIZE + (PICNIC_MAT.h * TILE_SIZE - PICNIC_MAT_H) / 2;

  constructor(
    private scene: Phaser.Scene,
    makeLabel: (text: string, color: string) => Phaser.GameObjects.Text,
  ) {
    const cx = this.left + PICNIC_MAT_W / 2;
    // 이름판: 가까이 있을 때만 (world/labelFade.ts) — 발은 돗자리 아래 끝
    this.label = nearLabel(
      scene,
      makeLabel('계절 소풍', '#ffd9a8')
        .setPosition(cx, this.top - 18)
        .setDepth(100000),
      PICNIC_MAT_H + 18,
    );
    this.label.setVisible(false);
    this.prompt = makeLabel('', '#fff2c8')
      .setPosition(cx, this.top + PICNIC_MAT_H + 14)
      .setDepth(100000)
      .setVisible(false);
  }

  /** 지금 Space가 도시락 나누기인지 */
  get ready() {
    return this.can;
  }

  /** 매 프레임: 소풍 중이면 돗자리, 요리를 들고 가까이면 안내 */
  update(
    me: { x: number; y: number },
    o: {
      hour: number;
      weather: Weather | undefined;
      picnicDay: boolean;
      /** 그날 마을이 펼친 도시락 수 */
      spread: number;
      heldId: string | undefined;
      doneToday: boolean;
      useKey: string;
    },
  ) {
    const on = o.picnicDay && picnicHour(o.hour) && o.weather !== 'rain' && o.weather !== 'snow';
    this.show(on, picnicSpreadLevel(o.spread));
    const can =
      on &&
      !!o.weather &&
      nearPicnic(me) &&
      picnicProblem(o.hour, o.weather, o.picnicDay, !!o.heldId && isDish(o.heldId), o.doneToday) ===
        null;
    if (can === this.can && o.useKey === this.useKey) return;
    this.can = can;
    this.useKey = o.useKey;
    this.prompt.setText(`${o.useKey} 도시락 나누기`).setVisible(can);
  }

  private show(on: boolean, level: number) {
    if (on === !!this.img && (!on || level === this.level)) return;
    this.label.setVisible(on);
    this.img?.destroy();
    this.img = null;
    this.level = -1;
    if (!on) return;
    const key = matKey(level);
    if (!this.scene.textures.exists(key)) {
      const buf = drawPicnicMat(level);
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
    // 바닥 그림: 사람·주민(깊이 = 발 y)보다 늘 아래
    this.img = this.scene.add.image(this.left, this.top, key).setOrigin(0).setDepth(-1);
    this.level = level;
  }

  destroy() {
    this.img?.destroy();
    this.label.destroy();
    this.prompt.destroy();
  }
}
