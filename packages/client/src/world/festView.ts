// 계절 축제 (shared seasonFest.ts): 마을 광장의 축제 그림과 진행 이름표 ("수확 바구니 23/60").
// 낼 수 있는 것을 들고 가까이 오면 "Space 내기". 그림만 — 칸은 막지 않음.
// 가을 수확제 = 볏짚·바구니·호박 (harvest_deco), 겨울 별빛 축제 = 별빛 트리 (starlight_tree, 모인 만큼 장식·다 차면 밤에 별빛),
// 봄 꽃 축제 = 꽃수레 (blossom_cart), 여름 바닷가 축제 = 모래성 (sandcastle) — 둘 다 모인 만큼 4단계, 수확 바구니 자리
import type Phaser from 'phaser';
import {
  BLOSSOM_FEST,
  SEASIDE_FEST,
  STARLIGHT_FEST,
  TILE_SIZE,
  festStage,
  nearFest,
  starlightStage,
  type HarvestMessage,
  type SeasonFest,
} from '@mmo/shared';
import { motion } from '../ui/motion.ts';
import type { LightSource } from './ambience.ts';

interface FestLook {
  texture: string;
  /** 그림 크기 (칸) — 축제 자리(spot)가 가운데 아래 칸 */
  wide: number;
  tall: number;
  /** 모인 수 → 그림 칸 (없으면 한 장) */
  frame?: (total: number) => number;
  /** 다 찼을 때 이름표 끝 */
  fullWord: string;
  /** 내는 말 ("내기", "걸기") */
  verb: string;
  /** 내가 낸 수를 다음 줄에 (이름표를 좁게 — 별빛 트리 왼쪽 게시판 이름표와 겹치지 않게) */
  stack?: boolean;
}

const LOOKS: Record<SeasonFest['id'], FestLook> = {
  harvest: { texture: 'harvest_deco', wide: 3, tall: 2, fullWord: ' 가득!', verb: '내기' },
  starlight: {
    texture: 'starlight_tree',
    wide: 3,
    tall: 4,
    frame: (total) => starlightStage(total),
    fullWord: ' ★',
    verb: '걸기',
    stack: true,
  },
  blossom: {
    texture: 'blossom_cart',
    wide: 3,
    tall: 2,
    frame: (total) => festStage(BLOSSOM_FEST, total),
    fullWord: ' 활짝!',
    verb: '꽂기',
  },
  seaside: {
    texture: 'sandcastle',
    wide: 3,
    tall: 2,
    frame: (total) => festStage(SEASIDE_FEST, total),
    fullWord: ' 완성!',
    verb: '붙이기',
  },
};

/** 이름표 글자색 */
const LABEL_COLOR: Record<SeasonFest['id'], string> = {
  harvest: '#ffd27a',
  starlight: '#cfe8ff',
  blossom: '#ffc6dc',
  seaside: '#bfeee8',
};

export class FestView {
  private img: Phaser.GameObjects.Image | null = null;
  private label: Phaser.GameObjects.Text;
  protected status: HarvestMessage | null = null;
  private mine = 0;
  private canOffer = false;
  protected look: FestLook;
  /** 그림 왼쪽 위 (px) */
  protected left: number;
  protected top: number;

  constructor(
    protected scene: Phaser.Scene,
    readonly fest: SeasonFest,
    makeLabel: (text: string, color: string) => Phaser.GameObjects.Text,
  ) {
    this.look = LOOKS[fest.id];
    this.left = (fest.spot.x - Math.floor(this.look.wide / 2)) * TILE_SIZE;
    this.top = (fest.spot.y - this.look.tall + 1) * TILE_SIZE;
    this.label = makeLabel('', LABEL_COLOR[fest.id])
      // 두 줄로 쌓는 이름표는 한 줄만큼 더 위로 (왼쪽 게시판 이름표 높이를 비켜 감)
      .setPosition(
        this.left + (this.look.wide * TILE_SIZE) / 2,
        this.top - 4 - (this.look.stack ? 14 : 0),
      )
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
      const bottom = this.top + this.look.tall * TILE_SIZE;
      // 아래쪽 끝 조금 위를 기준으로 캐릭터와 앞뒤로 겹침
      this.img = this.scene.add
        .image(this.left, this.top, this.look.texture, 0)
        .setOrigin(0)
        .setDepth(bottom - 10);
    }
    if (!m.active) {
      this.img?.destroy();
      this.img = null;
    }
    if (this.img && this.look.frame) this.img.setFrame(this.look.frame(m.total));
    this.refresh();
  }

  /** 매 프레임: 낼 수 있는 것을 들고 가까이면 "Space 내기" */
  update(me: { x: number; y: number }, heldId: string | undefined, useKey: string) {
    const can =
      this.active && !!heldId && this.fest.accepts(heldId) && nearFest(this.fest, me.x, me.y);
    // 키 이름은 글에 들었는지가 아니라 마지막으로 쓴 값과 정확히 비교 (S로 바꿔도 "Space"에 S가 있어 그대로이던 것)
    if (can !== this.canOffer || useKey !== this.useKey) {
      this.canOffer = can;
      this.useKey = useKey;
      this.refresh();
    }
  }

  /** 지금 Space가 축제에 내기인지 */
  get offerReady() {
    return this.canOffer;
  }

  /** 이름표에 쓴 사용 키 이름 (바꾼 키·패드 A·휴대폰 "사용") — 서버 상태로 다시 그릴 때도 이것 */
  private useKey = 'Space';

  private refresh() {
    const useKey = this.useKey;
    const s = this.status;
    if (!s?.active) {
      this.label.setVisible(false);
      return;
    }
    const full = s.total >= s.goal;
    const head = `${this.fest.place} ${s.total}/${s.goal}${full ? this.look.fullWord : ''}`;
    const sep = this.look.stack ? '\n' : ' · ';
    const mine = this.mine ? `${sep}내가 낸 수 ${this.mine}` : '';
    this.label
      .setText(
        this.canOffer
          ? `${head}${mine}\n${useKey} ${this.look.verb} (${this.fest.batch}개씩)`
          : `${head}${mine}`,
      )
      .setVisible(true);
  }

  destroy() {
    this.img?.destroy();
    this.label.destroy();
  }
}

/** 별빛 트리: 다 차면 밤에 꼭대기 별이 빛나고(화면 불빛), 장식이 하나씩 반짝임 */
export class StarlightView extends FestView {
  private twinkle: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    makeLabel: (text: string, color: string) => Phaser.GameObjects.Text,
  ) {
    super(scene, STARLIGHT_FEST, makeLabel);
    this.twinkle = scene.add.graphics().setBlendMode('ADD').setDepth(99990).setVisible(false);
  }

  private get lit() {
    return !!this.status?.active && this.status.total >= this.status.goal;
  }

  /** 꼭대기 별 (그림 위에서 5px) */
  private get star() {
    return { x: this.left + (this.look.wide * TILE_SIZE) / 2, y: this.top + 5 };
  }

  /** 밤 불빛 (HUD 화면 효과가 lightLevel만큼 켬) */
  lights(): LightSource[] {
    return this.lit ? [{ ...this.star, size: 2.2 }] : [];
  }

  /** 매 프레임: level = 불빛 밝기 0~1. 장식 불빛이 차례로 반짝임 (움직임 줄이기면 그대로 켜 둠) */
  tick(timeMs: number, level: number) {
    const g = this.twinkle;
    if (!this.lit || level <= 0) {
      if (g.visible) g.clear().setVisible(false);
      return;
    }
    g.clear().setVisible(true);
    const { x, y } = this.star;
    g.fillStyle(0xfff3a0, 0.35 * level);
    g.fillCircle(x, y, 6);
    TWINKLES.forEach(([dx, dy, color], i) => {
      const a = motion.reduced ? 0.6 : 0.35 + 0.35 * Math.sin(timeMs / 380 + i * 1.7);
      g.fillStyle(color, a * level);
      g.fillCircle(x + dx, y + dy, 1.6);
    });
  }

  override destroy() {
    super.destroy();
    this.twinkle.destroy();
  }
}

/** 별에서 본 장식 불빛 자리 (그림의 다 찬 칸과 맞춤, mapArt buildStarlightTree) */
const TWINKLES: readonly [number, number, number][] = [
  [-4, 14, 0xff8a7a],
  [5, 19, 0xfff3a0],
  [-8, 27, 0x9fdcff],
  [2, 31, 0xff8a7a],
  [9, 36, 0xfff3a0],
  [-11, 41, 0x9fdcff],
  [-2, 45, 0xfff3a0],
  [11, 47, 0xff8a7a],
];
