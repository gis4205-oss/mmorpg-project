import Phaser from 'phaser';
import { PROTOCOL_VERSION, formatGameTime, toGameTime } from '@mmo/shared';
import { joinLobby, serverUrl } from '../network.ts';

const COLOR = {
  text: '#f4e9d8',
  muted: '#9fb4c7',
  ok: '#b8e0a8',
  warn: '#ffd88a',
  error: '#ffb4a8',
};

/** M0: 서버 연결 상태와 게임 시계만 보여 주는 화면 */
export class BootScene extends Phaser.Scene {
  private statusText!: Phaser.GameObjects.Text;
  private clockText!: Phaser.GameObjects.Text;
  private onlineText!: Phaser.GameObjects.Text;
  /** 서버 시계 − 내 PC 시계 */
  private clockOffsetMs = 0;
  private worldEpochMs: number | null = null;

  constructor() {
    super('boot');
  }

  create() {
    const { width, height } = this.scale;
    const text = (y: number, value: string, size: number, color = COLOR.text) =>
      this.add
        .text(width / 2, y, value, {
          fontFamily: 'monospace',
          fontSize: `${size}px`,
          color,
          resolution: 4,
        })
        .setOrigin(0.5);

    text(height / 2 - 40, 'Project Meadow', 20);
    this.statusText = text(height / 2, `서버 연결 중… (${serverUrl()})`, 10, COLOR.muted);
    this.clockText = text(height / 2 + 20, '', 10);
    this.onlineText = text(height / 2 + 36, '', 10, COLOR.muted);

    void this.connect();
  }

  override update() {
    if (this.worldEpochMs === null) return;
    const t = toGameTime(Date.now() + this.clockOffsetMs, this.worldEpochMs);
    this.clockText.setText(formatGameTime(t));
  }

  private async connect() {
    try {
      const { room, welcome } = await joinLobby();
      if (welcome.protocolVersion !== PROTOCOL_VERSION) {
        this.statusText.setText('서버 버전이 다릅니다. 새로고침 해 주세요.').setColor(COLOR.error);
        return;
      }
      this.clockOffsetMs = welcome.serverTimeMs - Date.now();
      this.worldEpochMs = welcome.worldEpochMs;

      const dbOk = welcome.db === 'ok';
      this.statusText
        .setText(`서버 연결됨 · DB ${dbOk ? '정상' : '연결 안 됨'}`)
        .setColor(dbOk ? COLOR.ok : COLOR.warn);

      room.onStateChange((state: { onlineCount?: number }) => {
        this.onlineText.setText(`접속 중: ${state.onlineCount ?? 0}명`);
      });
      room.onLeave(() => {
        this.statusText.setText('서버와 연결이 끊겼습니다').setColor(COLOR.error);
      });
    } catch (err) {
      console.error(err);
      this.statusText.setText('서버에 연결할 수 없습니다').setColor(COLOR.error);
    }
  }
}
