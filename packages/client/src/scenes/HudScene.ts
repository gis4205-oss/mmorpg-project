import Phaser from 'phaser';
import {
  MAP_NAMES,
  PROTOCOL_VERSION,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  formatGameTime,
  isMapId,
  toGameTime,
} from '@mmo/shared';
import { joinLobby } from '../network.ts';
import { pixelZoom } from '../world/tiled.ts';

const COLOR = {
  text: '#f4e9d8',
  muted: '#c9d6e2',
  ok: '#b8e0a8',
  warn: '#ffd88a',
  error: '#ffb4a8',
};

/**
 * 화면 위 정보 표시 (확대하지 않은 카메라 → 글자가 선명함).
 * 서버 연결은 M0의 lobby 룸을 그대로 씀. 서버가 꺼져 있어도 걷기는 됨 (M1은 클라이언트만).
 * F3: FPS 표시 켜기/끄기
 */
export class HudScene extends Phaser.Scene {
  private lines!: Phaser.GameObjects.Text;
  private fps!: Phaser.GameObjects.Text;
  private status = { text: '서버 연결 중…', color: COLOR.muted };
  private online: number | null = null;
  private clockOffsetMs = 0;
  private worldEpochMs: number | null = null;

  constructor() {
    super('hud');
  }

  create() {
    this.lines = this.add.text(0, 0, '', { color: COLOR.text, lineSpacing: 2 });
    this.lines.setShadow(1, 1, '#000000', 0, false, true).setBackgroundColor('#1b243099');
    this.fps = this.add
      .text(0, 0, '', { color: COLOR.ok })
      .setShadow(1, 1, '#000000', 0, false, true);
    this.fps.setVisible(import.meta.env.DEV);
    this.input.keyboard!.on('keydown-F3', () => this.fps.setVisible(!this.fps.visible));

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    void this.connect();
  }

  override update() {
    const map = this.registry.get('map');
    const parts = [isMapId(map) ? MAP_NAMES[map] : ''];
    if (this.worldEpochMs !== null) {
      parts.push(formatGameTime(toGameTime(Date.now() + this.clockOffsetMs, this.worldEpochMs)));
    }
    let status = this.status.text;
    if (this.online !== null) status += ` · 접속 ${this.online}명`;
    parts.push(status);
    this.lines.setText(parts);
    this.lines.setColor(this.status.color === COLOR.ok ? COLOR.text : this.status.color);
    if (this.fps.visible) this.fps.setText(`${Math.round(this.game.loop.actualFps)} fps`);
  }

  private layout() {
    const { width, height } = this.scale;
    const zoom = pixelZoom(width, height, VIEW_WIDTH, VIEW_HEIGHT);
    const size = Math.max(12, 5 * zoom + 1);
    const pad = Math.round(size / 2);
    this.lines
      .setFontSize(size)
      .setPadding(pad, pad / 2, pad, pad / 2)
      .setPosition(pad, pad);
    this.fps
      .setFontSize(size)
      .setOrigin(1, 0)
      .setPosition(width - pad, pad);
  }

  private async connect() {
    try {
      const { room, welcome } = await joinLobby();
      if (welcome.protocolVersion !== PROTOCOL_VERSION) {
        this.status = { text: '서버 버전이 다릅니다. 새로고침 해 주세요.', color: COLOR.error };
        return;
      }
      this.clockOffsetMs = welcome.serverTimeMs - Date.now();
      this.worldEpochMs = welcome.worldEpochMs;
      this.status =
        welcome.db === 'ok'
          ? { text: '서버 연결됨', color: COLOR.ok }
          : { text: '서버 연결됨 · DB 연결 안 됨', color: COLOR.warn };

      room.onStateChange((state: { onlineCount?: number }) => {
        this.online = state.onlineCount ?? 0;
      });
      room.onLeave(() => {
        this.online = null;
        this.status = { text: '서버와 연결이 끊겼습니다', color: COLOR.error };
      });
    } catch (err) {
      console.warn('lobby 연결 실패', err);
      this.status = { text: '오프라인 (서버 없음)', color: COLOR.warn };
    }
  }
}
