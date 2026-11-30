// 화면 배율 (정수, 도트가 선명하게). 휴대폰은 화면이 작아도 최소 2배로 (이름·캐릭터가 읽히게)
import { pixelZoom } from '@mmo/shared';
import { isTouchDevice } from '../ui/touch.ts';

export function gameZoom(width: number, height: number, baseW: number, baseH: number): number {
  return Math.max(pixelZoom(width, height, baseW, baseH), isTouchDevice() ? 2 : 1);
}
