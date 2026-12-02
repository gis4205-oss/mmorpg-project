// 월드 위 글자(머리 위 이름·말풍선·상자 이름표·떠오르는 글자) 공통 모양 — docs/ART_STYLE.md 3장
// 크기는 월드 px (화면에서는 × 배율). 2배 화면에서 이름 16px, 작은 글자 14px

/** 한글이 또렷한 시스템 글꼴 (윈도우 맑은 고딕, 맥·아이폰 애플 SD 고딕 Neo, 안드로이드 Noto) */
export const WORLD_FONT =
  "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Noto Sans CJK KR', system-ui, sans-serif";

/** 글자 크기 (월드 px) */
export const WORLD_TEXT = {
  /** 머리 위 이름 (사람·주민·동물) */
  name: '8px',
  /** 말풍선·상자 이름표·떠오르는 글자 */
  small: '7px',
} as const;

/** 외곽선 두께 (월드 px). 두꺼우면 한글 획 사이가 메워져 뭉쳐 보임 */
export const WORLD_STROKE = 2;

/**
 * 글자 그림 해상도 (월드 px 1칸을 몇 픽셀로 그릴지) = 화면 배율 (올림).
 * 캔버스는 CSS px 크기라 이보다 크게 그리면 메모리만 더 쓰고(2배면 4배), pixelArt(가까운 점) 축소로 획이 들쭉날쭉해짐
 */
export function textResolution(zoom: number): number {
  return Math.max(1, Math.ceil(zoom - 1e-6));
}
