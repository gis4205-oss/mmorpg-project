// 타일 맵 레이어를 그림 한 장으로 (성능): Phaser TilemapLayer는 매 프레임 보이는 타일(휴대폰 화면에 1,000칸 넘게)을
// 하나씩 다시 그리며 쓰레기를 많이 만듦(재 보니 초당 2.5MB — 휴대폰에서 GC 멈춤). 맵 타일은 거의 바뀌지 않으니
// 한 번 RenderTexture에 그려 두고 그것만 보여 줌. 타일을 바꾸면(집 벽지·바닥) redraw, WebGL을 다시 얻어도 redraw
import Phaser from 'phaser';

export class BakedLayer {
  private rt: Phaser.GameObjects.RenderTexture;

  constructor(
    private scene: Phaser.Scene,
    readonly layer: Phaser.Tilemaps.TilemapLayer,
  ) {
    this.rt = scene.add
      .renderTexture(0, 0, Math.ceil(layer.width), Math.ceil(layer.height))
      .setOrigin(0)
      .setDepth(layer.depth);
    this.redraw();
    scene.game.renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, this.redraw);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  /** 레이어 타일을 다시 그림 (그리는 동안만 레이어를 보이게 — 숨긴 것은 RenderTexture도 건너뜀) */
  redraw = () => {
    this.layer.setVisible(true);
    this.rt.clear();
    this.rt.draw(this.layer, 0, 0);
    this.layer.setVisible(false);
  };

  destroy() {
    this.scene.game.renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, this.redraw);
    this.rt.destroy();
  }
}
