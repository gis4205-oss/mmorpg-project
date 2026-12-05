// 하루 시계 (HUD 날씨 아이콘 옆): 반원 하늘에 해(06~20시)나 달(20~06시)이 왼쪽에서 오른쪽으로 지나감.
// 하늘색은 새벽·낮·노을·밤, 밤에는 별 몇 개. 게임 1분(실제 5초)이 바뀔 때만 다시 그림
import type Phaser from 'phaser';
import { DAY_START_HOUR, NIGHT_START_HOUR } from '@mmo/shared';

/** 다이얼 크기 (화면 확대 1배 px) — 날씨 아이콘(16px)과 같은 높이 */
export const DIAL_W = 24;
export const DIAL_H = 14;

export interface DialState {
  body: 'sun' | 'moon';
  /** 0 = 왼쪽 지평선 → 1 = 오른쪽 지평선 */
  t: number;
  sky: number;
  stars: boolean;
}

/** 시각(0~23시, 분)의 다이얼 모양 */
export function dialState(hour: number, minute: number): DialState {
  const h = hour + minute / 60;
  const dayLen = NIGHT_START_HOUR - DAY_START_HOUR;
  if (h >= DAY_START_HOUR && h < NIGHT_START_HOUR) {
    const t = (h - DAY_START_HOUR) / dayLen;
    const sky = h < 7.5 ? 0xf2b38a : h >= 17.5 ? 0xe89a6a : 0x8fc9ea;
    return { body: 'sun', t, sky, stars: false };
  }
  const night = 24 - dayLen;
  const t = (((h - NIGHT_START_HOUR + 24) % 24) / night) % 1;
  return { body: 'moon', t, sky: 0x243258, stars: true };
}

const INK = 0x2b2233;

/** 다이얼 그리기: g의 (x, y)에 zoom배로 */
export function drawDial(g: Phaser.GameObjects.Graphics, s: DialState, zoom: number) {
  const z = zoom;
  const cx = (DIAL_W / 2) * z;
  const base = (DIAL_H - 2) * z;
  const r = (DIAL_W / 2 - 1) * z;
  g.clear();
  // 잉크 테두리 → 하늘 반원 → 땅 줄
  g.fillStyle(INK, 1);
  g.slice(cx, base, r + z, Math.PI, 0, false).fillPath();
  g.fillStyle(s.sky, 1);
  g.slice(cx, base, r, Math.PI, 0, false).fillPath();
  if (s.stars) {
    g.fillStyle(0xfff6c8, 1);
    const stars: readonly (readonly [number, number])[] = [
      [-6, -6],
      [4, -8],
      [7, -3],
      [-2, -9],
    ];
    for (const [sx, sy] of stars) g.fillRect(cx + sx * z, base + sy * z, z, z);
  }
  // 해·달: 반원 안쪽 궤도
  const a = Math.PI * (1 - s.t);
  const or = r - 3 * z;
  const bx = cx + Math.cos(a) * or;
  const by = base - Math.sin(a) * or;
  if (s.body === 'sun') {
    g.fillStyle(0xffd24a, 1);
    g.fillCircle(bx, by, 2.5 * z);
    g.fillStyle(0xfff6c8, 1);
    g.fillRect(bx - z, by - z, z, z);
  } else {
    g.fillStyle(0xf4f1e0, 1);
    g.fillCircle(bx, by, 2.2 * z);
    g.fillStyle(s.sky, 1);
    g.fillCircle(bx + 1.2 * z, by - 0.6 * z, 1.8 * z);
  }
  g.fillStyle(INK, 1);
  g.fillRect(0, base, DIAL_W * z, 2 * z);
  g.fillStyle(0x7fb069, 1);
  g.fillRect(z, base, (DIAL_W - 2) * z, z);
}
