import Phaser from 'phaser';
import {
  MAP_NAMES,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WEATHER_LABEL,
  formatGameTime,
  isMapId,
  pixelZoom,
  toGameTime,
  type NoticeMessage,
  type Weather,
} from '@mmo/shared';
import type { NetStatus } from '../network.ts';
import type { WorldStatus } from './WorldScene.ts';
import { PIXEL_FONT } from '../ui/theme.ts';

/** 도트 폰트(Galmuri11)는 12px 배수에서 선명함 */
const FONT = `${PIXEL_FONT}, system-ui, sans-serif`;

const COLOR = {
  text: '#f4e9d8',
  ok: '#b8e0a8',
  warn: '#ffd88a',
  error: '#ffb4a8',
  harvest: '#ffe38a',
  social: '#ffc8ec',
  town: '#9fe0ff',
};

const STATUS: Record<NetStatus['state'], { text: string; color: string }> = {
  connecting: { text: '서버 연결 중…', color: COLOR.text },
  online: { text: '서버 연결됨', color: COLOR.text },
  offline: { text: '오프라인 · 혼자 걷기 (저장 안 됨)', color: COLOR.warn },
  lost: { text: '서버와 연결이 끊겼습니다', color: COLOR.error },
  version: { text: '서버 버전이 다릅니다. 새로고침 해 주세요.', color: COLOR.error },
};

/** ui.png 프레임: 괭이·물뿌리개·씨앗·낫·맑음·비·바람·기력 */
const UI = { sunny: 4, rain: 5, wind: 6 } as const;

/** 밤 어둡기: 18~20시 점점 어두워지고, 4~6시 점점 밝아짐 */
function nightAlpha(hour: number, minute: number): number {
  const h = hour + minute / 60;
  const MAX = 0.45;
  if (h >= 20 || h < 4) return MAX;
  if (h >= 18) return ((h - 18) / 2) * MAX;
  if (h < 6) return ((6 - h) / 2) * MAX;
  return 0;
}

/**
 * 화면 위 정보 (확대하지 않은 카메라 → 글자가 선명함).
 * WorldScene이 registry('net', 'clock', 'world', 'me', 'hotbar')에 넣어 준 값을 그림.
 * F3: FPS 표시. 채팅·개발 명령 입력은 HTML 채팅창(ui/chat.ts)
 */
export class HudScene extends Phaser.Scene {
  private night!: Phaser.GameObjects.Rectangle;
  private lines!: Phaser.GameObjects.Text;
  private weatherIcon!: Phaser.GameObjects.Image;
  private fps!: Phaser.GameObjects.Text;
  /** 최근 10초의 1초 단위 fps (가장 낮은 값을 같이 보여 줌: 60fps 유지 확인용) */
  private fpsHistory: number[] = [];
  private fpsSampleAt = 0;
  private toasts: Phaser.GameObjects.Text[] = [];
  private zoom = 1;

  constructor() {
    super('hud');
  }

  create() {
    // 밤 화면은 맨 아래 (글자보다 먼저 추가)
    this.night = this.add.rectangle(0, 0, 10, 10, 0x0b1030, 1).setOrigin(0).setAlpha(0);
    this.lines = this.add.text(0, 0, '', {
      fontFamily: FONT,
      color: COLOR.text,
      lineSpacing: 4,
    });
    this.lines.setShadow(1, 1, '#000000', 0, false, true).setBackgroundColor('#1b243099');
    this.weatherIcon = this.add.image(0, 0, 'ui', UI.sunny).setOrigin(0, 0).setVisible(false);
    this.fps = this.add
      .text(0, 0, '', { fontFamily: FONT, color: COLOR.ok })
      .setShadow(1, 1, '#000000', 0, false, true);
    this.fps.setVisible(import.meta.env.DEV);

    const kb = this.input.keyboard!;
    kb.on('keydown-F3', () => this.fps.setVisible(!this.fps.visible));

    const onNotice = (n: NoticeMessage) => this.toast(n);
    this.game.events.on('notice', onNotice);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off('notice', onNotice));

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
  }

  override update() {
    const map: unknown = this.registry.get('map');
    const net = this.registry.get('net') as NetStatus | undefined;
    const clock = this.registry.get('clock') as
      { worldEpochMs: number; clockOffsetMs: number } | undefined;
    const world = this.registry.get('world') as WorldStatus | undefined;

    const label = this.registry.get('mapLabel') as string | undefined;
    const parts = [label ?? (isMapId(map) ? MAP_NAMES[map] : '')];
    if (clock) {
      const t = toGameTime(Date.now() + clock.clockOffsetMs, clock.worldEpochMs);
      const weather = world ? ` · ${WEATHER_LABEL[world.weather as Weather] ?? ''}` : '';
      parts.push(`${formatGameTime(t)}${weather}`);
      this.night.setAlpha(nightAlpha(t.hour, t.minute));
    }
    const status = STATUS[net?.state ?? 'connecting'];
    let line = status.text;
    if (net?.state === 'online') {
      line += ` · 이 맵에 ${net.players}명`;
      if (net.db === 'unavailable') line += ' · DB 연결 안 됨';
    }
    parts.push(line);
    this.lines.setText(parts).setColor(status.color);
    if (world && world.weather in UI) {
      this.weatherIcon.setFrame(UI[world.weather as Weather]).setVisible(true);
      this.weatherIcon.setPosition(this.lines.x + this.lines.width + 4 * this.zoom, this.lines.y);
    }
    this.sampleFps();
    if (this.fps.visible) {
      const low = Math.min(...this.fpsHistory);
      this.fps.setText(
        `${Math.round(this.game.loop.actualFps)} fps · 최근 10초 최저 ${Number.isFinite(low) ? low : '-'}`,
      );
      // 정보 상자 바로 아래 (오른쪽 위는 의견·로그아웃 버튼 자리)
      this.fps.setPosition(this.lines.x, this.lines.y + this.lines.height + 4);
    }
  }

  private sampleFps() {
    const now = performance.now();
    if (now - this.fpsSampleAt < 1000) return;
    this.fpsSampleAt = now;
    this.fpsHistory.push(Math.round(this.game.loop.actualFps));
    if (this.fpsHistory.length > 10) this.fpsHistory.shift();
  }

  private toast(n: NoticeMessage) {
    const color =
      n.kind === 'error'
        ? COLOR.error
        : n.kind === 'harvest'
          ? COLOR.harvest
          : n.kind === 'social'
            ? COLOR.social
            : n.kind === 'town'
              ? COLOR.town
              : COLOR.text;
    const z = this.zoom;
    const text = this.add
      .text(0, 0, n.text, { fontFamily: FONT, color, fontSize: `${this.fontSize()}px` })
      .setOrigin(0.5, 1)
      .setShadow(1, 1, '#000', 0)
      .setBackgroundColor('#1b2430cc')
      .setPadding(6 * z, 3 * z, 6 * z, 3 * z);
    this.toasts.push(text);
    if (this.toasts.length > 3) this.toasts.shift()?.destroy();
    this.layoutToasts();
    this.tweens.add({
      targets: text,
      alpha: 0,
      delay: n.kind === 'town' ? 6000 : 2200,
      duration: 400,
      onComplete: () => {
        this.toasts = this.toasts.filter((t) => t !== text);
        text.destroy();
        this.layoutToasts();
      },
    });
  }

  /** 확대 배율에 맞춘 글자 크기, 도트 폰트가 선명한 12px 배수로 (배율 2~3: 12px, 4~6: 24px) */
  private fontSize() {
    return 12 * Math.max(1, Math.round((5 * this.zoom + 1) / 12));
  }

  private layout() {
    const { width, height } = this.scale;
    this.zoom = pixelZoom(width, height, VIEW_WIDTH, VIEW_HEIGHT);
    const z = this.zoom;
    const size = this.fontSize();
    const pad = Math.round(size / 2);
    this.night.setSize(width, height);
    this.lines
      .setFontSize(size)
      .setPadding(pad, pad / 2, pad, pad / 2)
      .setPosition(pad, pad);
    this.weatherIcon.setScale(z);
    this.fps.setFontSize(size).setOrigin(0, 0);

    this.layoutToasts();
  }

  private layoutToasts() {
    const { width, height } = this.scale;
    const size = this.fontSize();
    let y = height - 130;
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i]!;
      t.setFontSize(size).setPosition(width / 2, y);
      y -= t.height + 2 * this.zoom;
    }
  }
}
