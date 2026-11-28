import Phaser from 'phaser';
import {
  MAP_NAMES,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  formatGameTime,
  isMapId,
  pixelZoom,
  toGameTime,
} from '@mmo/shared';
import type { NetStatus } from '../network.ts';

const COLOR = {
  text: '#f4e9d8',
  ok: '#b8e0a8',
  warn: '#ffd88a',
  error: '#ffb4a8',
};

const STATUS: Record<NetStatus['state'], { text: string; color: string }> = {
  connecting: { text: '서버 연결 중…', color: COLOR.text },
  online: { text: '서버 연결됨', color: COLOR.text },
  offline: { text: '오프라인 · 혼자 걷기 (저장 안 됨)', color: COLOR.warn },
  lost: { text: '서버와 연결이 끊겼습니다', color: COLOR.error },
  version: { text: '서버 버전이 다릅니다. 새로고침 해 주세요.', color: COLOR.error },
};

/**
 * 화면 위 정보 표시 (확대하지 않은 카메라 → 글자가 선명함).
 * 연결 상태는 WorldScene이 registry('net', 'clock')에 넣어 줌. F3: FPS 표시 켜기/끄기
 */
export class HudScene extends Phaser.Scene {
  private lines!: Phaser.GameObjects.Text;
  private fps!: Phaser.GameObjects.Text;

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
  }

  override update() {
    const map: unknown = this.registry.get('map');
    const net = this.registry.get('net') as NetStatus | undefined;
    const clock = this.registry.get('clock') as
      { worldEpochMs: number; clockOffsetMs: number } | undefined;

    const parts = [isMapId(map) ? MAP_NAMES[map] : ''];
    if (clock)
      parts.push(formatGameTime(toGameTime(Date.now() + clock.clockOffsetMs, clock.worldEpochMs)));
    const status = STATUS[net?.state ?? 'connecting'];
    let line = status.text;
    if (net?.state === 'online') {
      line += ` · 이 맵에 ${net.players}명`;
      if (net.db === 'unavailable') line += ' · DB 연결 안 됨';
    }
    parts.push(line);
    this.lines.setText(parts).setColor(status.color);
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
}
