// 가구 칠하기 (docs/GAME_DATA.md 10장): 목공방에서 칠 붓(paint_brush, 300G)을 사서 들고
// 내 집 가구를 바라보고 쓰면 다음 색 (본래 색 → 호두나무 → 자작나무 → 하늘빛 → 벚꽃빛 → 이끼빛 → 먹색 → 노을빛 → 본래 색). 칠은 값이 없음.
// 처음 칠해 본 색은 도감 '가구' 탭에 남음 (Collection.paints)
// 색은 놓인 가구(DecorRecord.paint)에 저장, 거두면 본래 색으로. 그림은 화면이 furniture.png를 색 바꿔 만듦
import { FURNITURE, isTank, type DecorKind } from './decor.ts';
import { cleanFlower, isFlowerBed } from './flowerBreed.ts';

export const PAINT_BRUSH = 'paint_brush';

export const FURNITURE_PAINTS = [
  '본래 색',
  '호두나무 색',
  '자작나무 색',
  '하늘빛 칠',
  '벚꽃빛 칠',
  '이끼빛 칠',
  '먹색 칠',
  '노을빛 칠',
] as const;

/** 칠할 수 있는 가구: 집 안 가구 (어항은 물 색이 바뀌어 뺌) */
export const canPaint = (kind: DecorKind) => FURNITURE.includes(kind) && !isTank(kind);

export const nextPaint = (paint = 0) => (paint + 1) % FURNITURE_PAINTS.length;

/** DB·메시지 값 → 칠 (칠할 수 없는 것·모르는 값은 0). 꽃 화단은 같은 칸에 꽃 색 (flowerBreed.ts) */
export const cleanPaint = (kind: DecorKind, raw: unknown): number =>
  isFlowerBed(kind)
    ? cleanFlower(raw)
    : canPaint(kind) &&
        Number.isInteger(raw) &&
        (raw as number) > 0 &&
        (raw as number) < FURNITURE_PAINTS.length
      ? (raw as number)
      : 0;

/** 칠해 본 색을 모두 모으면 받는 한정 벽지 (houseStyle.ts — 집 고치기 산 목록에 넣음, 골드 아님) */
export const PAINT_BOOK_STYLE = 'wall_swatch';
/** 칠해 본 색을 모두 모으면 받는 칭호 (숙련도·가구 수집가·심부름꾼 칭호가 없을 때) */
export const PAINT_TITLE = '색칠 장인';

/** 칠해 본 색(Collection.paints)이 본래 색 말고 모두 있는지 */
export const allPaintsTried = (paints: Readonly<Record<string, number>> | undefined): boolean =>
  !!paints && FURNITURE_PAINTS.every((_, i) => i === 0 || paints[String(i)] !== undefined);
