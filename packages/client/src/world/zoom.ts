// 화면 배율 (정수, 도트가 선명하게). 휴대폰은 화면이 작아도 최소 2배로 (이름·캐릭터가 읽히게)
import { pixelZoom } from '@mmo/shared';
import { isTouchDevice } from '../ui/touch.ts';

export function gameZoom(width: number, height: number, baseW: number, baseH: number): number {
  return Math.max(pixelZoom(width, height, baseW, baseH), isTouchDevice() ? 2 : 1);
}

/**
 * 월드(맵) 화면의 기준 크기. 이 크기를 정수 배로 최대한 크게 → 1600×900·1920×1080 화면에서 한 칸이 64px
 * (HUD 기준 480×270보다 작게 잡아 맵 그림을 크게 — 1366×768 노트북은 32 → 48px). 서버의 "가까이" 범위(NEAR_RANGE,
 * 480×270의 반)보다 좁으니 화면 안 사람은 늘 보임
 */
export const WORLD_VIEW = { width: 400, height: 225 } as const;

/** 월드 카메라 배율 (HUD 배율은 gameZoom(…, VIEW_WIDTH, VIEW_HEIGHT) 그대로) */
export const worldZoom = (width: number, height: number) =>
  gameZoom(width, height, WORLD_VIEW.width, WORLD_VIEW.height);
