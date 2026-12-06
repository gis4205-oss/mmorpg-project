// 집 안 HUD 한 줄: 집 온기 등불 (shared houseWarmth.ts). 점수 숫자 없이 등불 칸과 이름만 — 자세한 점수는 눌렀을 때 알림으로
import { WARMTH_LEVELS } from '@mmo/shared';

/** 월드 장면이 registry 'houseWarmth'에 넣는 값 */
export interface HudWarmth {
  level: number;
  name: string;
  /** 누르면 보여 줄 줄 (warmthDetail) */
  detail: string;
}

/** "✦ 집 온기 ◆◆◆◇◇ 아늑한 집 (누르면 자세히)" — 휴대폰은 끝말을 뺌 */
export function warmthLine(level: number, name: string, touch = false): string {
  const max = WARMTH_LEVELS.length;
  const lit = Math.max(1, Math.min(max, Math.floor(level)));
  return `✦ 집 온기 ${'◆'.repeat(lit)}${'◇'.repeat(max - lit)} ${name}${touch ? '' : ' (누르면 자세히)'}`;
}
