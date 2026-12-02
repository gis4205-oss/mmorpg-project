// 월드 위 글자(머리 위 이름·말풍선·상자 이름표·떠오르는 글자) 공통 모양 — docs/ART_STYLE.md 3장
// 크기는 월드 px (화면에서는 × 배율). 2배 화면에서 이름 16px, 작은 글자 14px (글자 크게: 20·18px)
import type Phaser from 'phaser';
import { textSize } from '../ui/textSize.ts';

/** 한글이 또렷한 시스템 글꼴 (윈도우 맑은 고딕, 맥·아이폰 애플 SD 고딕 Neo, 안드로이드 Noto) */
export const WORLD_FONT =
  "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Noto Sans CJK KR', system-ui, sans-serif";

/** 글자 크기 (월드 px): [보통, 글자 크게] */
const SIZES = {
  /** 머리 위 이름 (사람·주민·동물) */
  name: [8, 10],
  /** 말풍선·상자 이름표·떠오르는 글자 */
  small: [7, 9],
} as const;

export type WorldTextKind = keyof typeof SIZES;

/** 지금 설정(글자 크게)에 맞는 월드 글자 크기 */
export const worldTextSize = (kind: WorldTextKind): string =>
  `${SIZES[kind][textSize.large ? 1 : 0]}px`;

/** 설정을 바꾸면 이미 있는 월드 글자도 새 크기로 (보통 ↔ 크게) */
export function resizeWorldTexts(list: readonly Phaser.GameObjects.GameObject[]) {
  const from = textSize.large ? 0 : 1;
  const to = textSize.large ? 1 : 0;
  for (const o of list) {
    // Phaser를 불러오지 않고(테스트) 종류로 가림
    if (o.type !== 'Text') continue;
    const t = o as Phaser.GameObjects.Text;
    for (const pair of Object.values(SIZES))
      if (t.style.fontSize === `${pair[from]}px`) {
        t.setFontSize(`${pair[to]}px`);
        break;
      }
  }
}

/** 외곽선 두께 (월드 px). 두꺼우면 한글 획 사이가 메워져 뭉쳐 보임 */
export const WORLD_STROKE = 2;

/**
 * 글자 그림 해상도 (월드 px 1칸을 몇 픽셀로 그릴지) = 화면 배율 (올림).
 * 캔버스는 CSS px 크기라 이보다 크게 그리면 메모리만 더 쓰고(2배면 4배), pixelArt(가까운 점) 축소로 획이 들쭉날쭉해짐
 */
export function textResolution(zoom: number): number {
  return Math.max(1, Math.ceil(zoom - 1e-6));
}
