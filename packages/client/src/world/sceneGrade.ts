// 장면 색감·깊이 (월드 카메라 후처리 world/sceneFx.ts가 씀). 순수 함수 — 테스트로 확인 (test/sceneGrade.test.ts)
// 시간대마다 채도·대비·색 곱·불빛 번짐·가장자리 어둡게를 정하고, 사이는 고르게 섞음.
// 밤의 어둠·불빛 웅덩이는 HUD 장면(ambience.ts)이 그 위에 덮음 — 여기는 "그림 자체의 색감"만.

/** 장면 효과 세기: 깊고 따뜻하게(전부) · 가볍게(색감·가장자리만, 휴대폰 처음 값) · 끔 */
export type SceneFxMode = 'full' | 'light' | 'off';

export interface Grade {
  /** 채도 (1 = 그대로) */
  sat: number;
  /** 대비 (1 = 그대로) */
  contrast: number;
  /** 색 곱 r·g·b (1 = 그대로) */
  r: number;
  g: number;
  b: number;
  /** 밝은 곳 번짐 세기 (0 = 없음) */
  bloom: number;
  /** 가장자리 어둡게 (0 = 없음) */
  vignette: number;
  /** 화면 위아래 흐림 (0 = 없음, 1 = 바깥 기본) */
  tilt: number;
}

export const NO_GRADE: Grade = {
  sat: 1,
  contrast: 1,
  r: 1,
  g: 1,
  b: 1,
  bloom: 0,
  vignette: 0,
  tilt: 0,
};

const g = (
  sat: number,
  contrast: number,
  [r, gg, b]: [number, number, number],
  bloom: number,
  vignette: number,
  tilt = 1,
): Grade => ({ sat, contrast, r, g: gg, b, bloom, vignette, tilt });

const NIGHT = g(1.0, 1.12, [0.86, 0.88, 0.94], 0.9, 0.5);
const DAWN = g(1.05, 1.04, [1.06, 0.98, 0.95], 0.45, 0.34);
const DAY = g(1.12, 1.06, [1.02, 1.0, 0.97], 0.3, 0.26);
/** 해 질 녘 금빛 */
const GOLDEN = g(1.14, 1.07, [1.05, 0.99, 0.92], 0.4, 0.36);
const DUSK = g(1.02, 1.08, [0.94, 0.92, 0.98], 0.75, 0.44);

/** 바깥 하루: [시각(시), 색감] */
const OUTDOOR: readonly (readonly [number, Grade])[] = [
  [0, NIGHT],
  [5, NIGHT],
  [6.5, DAWN],
  [9, DAY],
  [16, DAY],
  [17.75, GOLDEN],
  [19.5, DUSK],
  [21, NIGHT],
  [24, NIGHT],
];

/** 집 안: 늘 따뜻한 등불 빛 (화면이 좁아 위아래 흐림은 없음) */
export const HOUSE_GRADE = g(1.08, 1.04, [1.05, 1.0, 0.94], 0.6, 0.36, 0);
/** 동굴: 서늘하고 대비 강하게, 등불이 번짐 */
export const CAVE_GRADE = g(0.95, 1.1, [0.95, 0.97, 1.05], 0.9, 0.52, 0);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Grade, b: Grade, t: number): Grade => ({
  sat: lerp(a.sat, b.sat, t),
  contrast: lerp(a.contrast, b.contrast, t),
  r: lerp(a.r, b.r, t),
  g: lerp(a.g, b.g, t),
  b: lerp(a.b, b.b, t),
  bloom: lerp(a.bloom, b.bloom, t),
  vignette: lerp(a.vignette, b.vignette, t),
  tilt: lerp(a.tilt, b.tilt, t),
});

/** 바깥 그 시각의 색감 */
export function outdoorGrade(hour: number, minute: number): Grade {
  const h = (((hour + minute / 60) % 24) + 24) % 24;
  for (let i = 0; i < OUTDOOR.length - 1; i++) {
    const [h0, a] = OUTDOOR[i]!;
    const [h1, b] = OUTDOOR[i + 1]!;
    if (h >= h0 && h <= h1) return mix(a, b, h1 === h0 ? 0 : (h - h0) / (h1 - h0));
  }
  return NIGHT;
}

/**
 * 맵·시각·날씨·세기에 맞는 색감
 * - 집 안·동굴은 정해진 색감 (위아래 흐림 없음)
 * - 비·눈·안개 날은 채도·번짐을 낮추고 조금 서늘하게
 * - 가볍게: 위아래 흐림·번짐 없음 (휴대폰 성능), 끔: 아무것도 없음
 */
export function sceneGrade(
  hour: number,
  minute: number,
  mapId: string | undefined,
  weather: string | undefined,
  mode: SceneFxMode,
): Grade {
  if (mode === 'off') return NO_GRADE;
  let out =
    mapId === 'house' || mapId === 'shops'
      ? HOUSE_GRADE
      : mapId === 'cave'
        ? CAVE_GRADE
        : outdoorGrade(hour, minute);
  const indoor = mapId === 'house' || mapId === 'shops' || mapId === 'cave';
  if (!indoor && (weather === 'rain' || weather === 'snow')) {
    out = {
      ...out,
      sat: out.sat * 0.9,
      bloom: out.bloom * 0.6,
      r: out.r * 0.97,
      b: out.b * 1.03,
    };
  }
  if (mode === 'light') out = { ...out, bloom: 0, tilt: 0 };
  return out;
}
