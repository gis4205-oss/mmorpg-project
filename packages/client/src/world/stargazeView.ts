// 등대언덕 별 보기 안내 (shared stars.ts): 겨울 맑은 밤 등대 옆에 서면 등대 문 아래에 "Space 별 보기".
// 볼 수 있는지는 서버가 다시 판정하고, 결과(오늘 밤의 별자리)는 ui/stargaze.ts 창으로
import type Phaser from 'phaser';
import {
  TILE_SIZE,
  nearStargazeSpot,
  stargazeProblem,
  type GameTime,
  type Weather,
} from '@mmo/shared';

/** 등대 문 칸 아래 (등대가 지도 위쪽에 있어 탑 위는 지도 밖) */
const BELOW_PX = 10;

export class StargazeView {
  private label: Phaser.GameObjects.Text;
  private can = false;
  private key = '';

  constructor(
    private spot: { tileX: number; tileY: number },
    makeLabel: (text: string, color: string) => Phaser.GameObjects.Text,
  ) {
    this.label = makeLabel('', '#cfe0ff').setVisible(false).setDepth(99992);
    this.label.setPosition(
      spot.tileX * TILE_SIZE + TILE_SIZE / 2,
      (spot.tileY + 1) * TILE_SIZE + BELOW_PX,
    );
  }

  /** 매 프레임: 등대 옆이고 별이 보이는 밤이면 안내 */
  update(
    me: { x: number; y: number },
    t: GameTime,
    weather: Weather | undefined,
    useKey: string,
    /** 주민이 알려 준 못 본 별자리가 있음 (겨울이 아니어도 봄) */
    residentPending = false,
  ) {
    const can =
      !!weather &&
      nearStargazeSpot(me, this.spot) &&
      stargazeProblem(t, weather, residentPending) === null;
    if (can === this.can && useKey === this.key) return;
    this.can = can;
    this.key = useKey;
    this.label.setText(`${useKey} 별 보기`).setVisible(can);
  }

  /** 지금 Space가 별 보기인지 */
  get ready() {
    return this.can;
  }

  destroy() {
    this.label.destroy();
  }
}
