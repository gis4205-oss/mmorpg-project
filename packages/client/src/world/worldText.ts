// 월드 위 글자(머리 위 이름·말풍선·상자 이름표·떠오르는 글자) 공통 모양 — docs/ART_STYLE.md 3장
// 크기는 월드 px (화면에서는 × 배율). 2배 화면에서 이름 16px, 작은 글자 14px (글자 크게: 20·18px).
// 1배 화면(작은 PC 창)에서도 화면에 11px 아래로 보이지 않게 월드 px를 키움 (이름 12 · 작은 글자 11)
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

/** 화면에 보이는 최소 크기 (화면 px, ART_STYLE 3장: 11px 아래 글자 없음) */
const MIN_SCREEN: Record<WorldTextKind, number> = { name: 12, small: 11 };

/** 월드 카메라의 기본 배율 (정수, WorldScene.applyZoom이 알려 줌) */
let baseZoom = 2;

/** 글자 크기 (월드 px): 설정 크기, 배율이 작아 화면에 너무 작으면 그만큼 키움 */
export function worldTextPx(kind: WorldTextKind, large: boolean, zoom: number): number {
  const z = Math.max(1, Math.floor(zoom));
  return Math.max(SIZES[kind][large ? 1 : 0], Math.ceil(MIN_SCREEN[kind] / z));
}

/** 지금 설정(글자 크게)·배율에 맞는 월드 글자 크기 */
export const worldTextSize = (kind: WorldTextKind): string =>
  `${worldTextPx(kind, textSize.large, baseZoom)}px`;

/** 배율이 바뀜 (창 크기). 이미 있는 글자는 resizeWorldTexts로 */
export function setWorldTextZoom(zoom: number) {
  baseZoom = Math.max(1, Math.floor(zoom));
}

/** 이 종류가 가질 수 있는 모든 크기 (보통·크게 × 배율 1·2배 이상) — 종류끼리 겹치지 않음 */
const sizesOf = (kind: WorldTextKind) =>
  new Set([false, true].flatMap((large) => [1, 2].map((z) => `${worldTextPx(kind, large, z)}px`)));
const KNOWN = (Object.keys(SIZES) as WorldTextKind[]).map((k) => [k, sizesOf(k)] as const);

/** 설정·배율이 바뀌면 이미 있는 월드 글자도 새 크기로 (보통 ↔ 크게, 작은 창 ↔ 큰 창) */
export function resizeWorldTexts(list: readonly Phaser.GameObjects.GameObject[]) {
  for (const o of list) {
    // Phaser를 불러오지 않고(테스트) 종류로 가림
    if (o.type !== 'Text') continue;
    const t = o as Phaser.GameObjects.Text;
    const kind = KNOWN.find(([, set]) => set.has(String(t.style.fontSize)))?.[0];
    if (!kind) continue;
    const next = worldTextSize(kind);
    if (t.style.fontSize !== next) t.setFontSize(next);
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
