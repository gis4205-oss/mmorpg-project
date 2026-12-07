// 집 안 작은 방의 대들보 (상량 — shared houseLevel.ts HOUSE_RAISE_LEVEL·raisedBeamText).
// 작은 방 벽 위(26~32열, 벽 두 줄의 아래 끝)에 나무 대들보 그림 + 주인 이름·상량한 날 글씨. 맵 타일·충돌은 그대로
import type Phaser from 'phaser';
import { TILE_SIZE, raisedBeamText } from '@mmo/shared';
import { PixelBuf } from '../art/character.ts';
import { WORLD_FONT, WORLD_STROKE, worldTextSize, textResolution } from './worldText.ts';

/** 작은 방 첫 칸 (칸막이 25열 다음)·칸 수 */
const ROOM_X = 26;
const ROOM_W = 7;
/** 글씨를 가운데 맞추는 칸 수 (작은 방 31~32열은 다락 계단 — shared houseLevel.ts ATTIC_STAIRS) */
const LABEL_COLS = 5;
const BEAM_H = 7;
/** 대들보 윗변 (벽 두 줄 = 16~48px의 아래쪽) */
const BEAM_Y = 3 * TILE_SIZE - BEAM_H - 2;
/** 벽 그림(0.05) 위, 가구(깊이 = 발 y)보다 아래 */
const DEPTH = 0.06;
const KEY = 'house-beam';

const WOOD = { light: '#e0b884', base: '#b98a58', dark: '#8a6239', deep: '#5e4128' };

export function drawBeam(): PixelBuf {
  const w = ROOM_W * TILE_SIZE - 4;
  const p = new PixelBuf(w, BEAM_H);
  for (let x = 0; x < w; x++) {
    p.set(x, 0, WOOD.deep);
    p.set(x, 1, WOOD.light);
    for (let y = 2; y < BEAM_H - 2; y++)
      p.set(x, y, (x * 7 + y * 3) % 23 === 0 ? WOOD.dark : WOOD.base);
    p.set(x, BEAM_H - 2, WOOD.dark);
    p.set(x, BEAM_H - 1, WOOD.deep);
  }
  // 양 끝 나무못
  for (const x of [3, w - 5]) {
    p.rect(x, 2, 2, 2, WOOD.deep);
    p.set(x, 2, WOOD.light);
  }
  return p;
}

export class HouseBeam {
  private img: Phaser.GameObjects.Image | null = null;
  private label: Phaser.GameObjects.Text | null = null;

  constructor(private scene: Phaser.Scene) {}

  /** raisedDay < 0이면 숨김 (아직 상량 안 함) */
  update(raisedDay: number, ownerName: string) {
    if (raisedDay < 0) {
      this.img?.setVisible(false);
      this.label?.setVisible(false);
      return;
    }
    if (!this.scene.textures.exists(KEY)) {
      const buf = drawBeam();
      const tex = this.scene.textures.createCanvas(KEY, buf.w, buf.h);
      if (tex) {
        tex.context.putImageData(
          new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h),
          0,
          0,
        );
        tex.refresh();
      }
    }
    const x = ROOM_X * TILE_SIZE + 2;
    this.img ??= this.scene.add.image(x, BEAM_Y, KEY).setOrigin(0, 0).setDepth(DEPTH);
    this.img.setVisible(true);
    // 이름(12자까지)과 날짜를 두 줄로 — 한 줄이면 작은 방 폭(7칸)을 넘어 맵 오른쪽 끝에서 잘림
    const text = raisedBeamText(ownerName, raisedDay).replace(' · ', '\n');
    if (!this.label) {
      this.label = this.scene.add
        // 글씨는 대들보 바로 아래 (위는 작은 방 창문). 오른쪽 2칸은 다락 계단이 서는 자리라 왼쪽 5칸 가운데에
        .text(x + (LABEL_COLS * TILE_SIZE) / 2, BEAM_Y + BEAM_H + 1, text, {
          fontFamily: WORLD_FONT,
          fontSize: worldTextSize('small'),
          color: '#fff6c8',
          stroke: '#5e4128',
          strokeThickness: WORLD_STROKE,
          align: 'center',
          resolution: textResolution(this.scene.cameras.main.zoom),
        })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH + 0.001);
    }
    this.label.setText(text).setVisible(true);
  }
}
