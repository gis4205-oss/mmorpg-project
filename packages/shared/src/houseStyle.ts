// 집 고치기: 잡화점에서 벽지·바닥을 사서 내 집 안을 바꿈 (docs/GAME_DATA.md 10장)
// 바깥 꾸밈: 섬의 집 지붕·벽 색·우체통·문패도 같은 방식 (화면은 집 그림 위 덧그림만 — 섬 지도·충돌은 그대로)
// 한 번 산 것은 언제든 다시 바꿔 쓸 수 있음 (잡화점 "집 고치기" 탭). 큰 골드 소모처
import { cleanChat, filterBadWords, takeChars } from './social.ts';

export type HousePart = 'wall' | 'floor' | 'roof' | 'siding' | 'mailbox' | 'nameplate';
/** 섬의 집 바깥 꾸밈 부분 */
export const EXTERIOR_PARTS = ['roof', 'siding', 'mailbox', 'nameplate'] as const;
export type ExteriorPart = (typeof EXTERIOR_PARTS)[number];

export interface HouseStyleDef {
  id: string;
  part: HousePart;
  name: string;
  /** 0이면 처음부터 있음 (reward가 있으면 살 수 없고 가구 도감 보상으로만) */
  price: number;
  /** 가구 도감을 이만큼 모으면 받는 한정 꾸밈 (furnitureSets.ts FURNITURE_BOOK_STYLES) */
  reward?: number;
  /** 보상 조건 글 (없으면 "가구 도감 N종") — 칠 견본 벽지처럼 가구 수가 아닌 보상 */
  rewardText?: string;
  /** tiles.png 타일 번호 (client/scripts/lib/tiles.mjs와 같아야 함). 벽지는 [벽, 창문], 바깥 꾸밈은 없음 */
  tiles: readonly number[];
  /**
   * 바깥 꾸밈 색 (화면이 집 그림의 원래 색을 이 색으로 바꿔 덧그림 — client world/houseExterior.ts).
   * 지붕은 기와 5단계(어두움 → 밝음), 벽은 [회벽, 회벽 그늘]
   */
  colors?: readonly string[];
}

export const HOUSE_STYLES: readonly HouseStyleDef[] = [
  { id: 'wall_cream', part: 'wall', name: '크림 줄무늬 벽지', price: 0, tiles: [34, 35] },
  { id: 'wall_mint', part: 'wall', name: '민트 줄무늬 벽지', price: 3_000, tiles: [41, 42] },
  { id: 'wall_sky', part: 'wall', name: '하늘 물방울 벽지', price: 4_000, tiles: [43, 44] },
  { id: 'wall_rose', part: 'wall', name: '장미 꽃무늬 벽지', price: 5_000, tiles: [45, 46] },
  { id: 'wall_panel', part: 'wall', name: '나무 판벽', price: 7_000, tiles: [47, 48] },
  // 가구 도감 한정 (타일은 비슷한 벽지 것 — 집 안 화면은 client art/houseArt.ts 그림으로 덮음)
  {
    id: 'wall_acorn',
    part: 'wall',
    name: '도토리 무늬 벽지',
    price: 0,
    reward: 12,
    tiles: [47, 48],
  },
  { id: 'wall_starry', part: 'wall', name: '별밤 벽지', price: 0, reward: 36, tiles: [43, 44] },
  // 칠해 본 색을 모두 모으면 (furniturePaint.ts PAINT_BOOK_STYLE)
  {
    id: 'wall_swatch',
    part: 'wall',
    name: '칠 견본 벽지',
    price: 0,
    reward: 7,
    rewardText: '칠해 본 색 7가지',
    tiles: [34, 35],
  },
  // 편지 모음첩 스티커를 모두 모으면 (residentLetters.ts LETTER_BOOK_STYLE)
  {
    id: 'wall_letters',
    part: 'wall',
    name: '편지지 벽지',
    price: 0,
    reward: 5,
    rewardText: '모음첩 스티커 5개',
    tiles: [34, 35],
  },
  // 마을 이야기를 마치면 (townStory.ts TOWN_STYLE)
  {
    id: 'wall_lantern',
    part: 'wall',
    name: '첫 등불 벽지',
    price: 0,
    reward: 1,
    rewardText: '마을 이야기 「첫 등불의 씨앗」',
    tiles: [47, 48],
  },
  // 마을 이야기 2부를 마치면 (townStory2.ts TOWN2_STYLE)
  {
    id: 'wall_lantern_tree',
    part: 'wall',
    name: '등불나무 벽지',
    price: 0,
    reward: 1,
    rewardText: '마을 이야기 2부 「등불나무 아래에서」',
    tiles: [43, 44],
  },
  { id: 'floor_wood', part: 'floor', name: '밝은 마룻바닥', price: 0, tiles: [33] },
  { id: 'floor_check', part: 'floor', name: '체크무늬 타일', price: 3_000, tiles: [49] },
  { id: 'floor_dark', part: 'floor', name: '짙은 마룻바닥', price: 4_000, tiles: [50] },
  { id: 'floor_stone', part: 'floor', name: '돌바닥', price: 5_000, tiles: [51] },
  { id: 'floor_carpet', part: 'floor', name: '보랏빛 카펫', price: 8_000, tiles: [52] },
  { id: 'floor_petal', part: 'floor', name: '꽃잎 쪽마루', price: 0, reward: 24, tiles: [50] },
  // 마을 이야기 3부를 마치면 (townStory3.ts TOWN3_STYLE)
  {
    id: 'wall_leaf_lantern',
    part: 'wall',
    name: '잎등 벽지',
    price: 0,
    reward: 1,
    rewardText: '잎등 12번 띄우기',
    tiles: [43, 44],
  },
  // 마을 전시실에 12종을 맡기면 (museum.ts MUSEUM_STYLE)
  {
    id: 'wall_museum',
    part: 'wall',
    name: '진열장 벽지',
    price: 0,
    reward: 1,
    rewardText: '마을 전시실에 12종 맡기기',
    tiles: [47, 48],
  },
  {
    id: 'floor_seasons',
    part: 'floor',
    name: '네 계절 마루',
    price: 0,
    reward: 1,
    rewardText: '마을 이야기 3부 「계절을 다는 나무」',
    tiles: [33],
  },
  // 바깥 꾸밈: 지붕 (처음 것 색 = client scripts/lib/palette.mjs TREE.roof)
  {
    id: 'roof_red',
    part: 'roof',
    name: '붉은 기와 지붕',
    price: 0,
    tiles: [],
    colors: ['#6a2f2c', '#7e3a35', '#a9514a', '#cf6b5c', '#e48b74'],
  },
  {
    id: 'roof_blue',
    part: 'roof',
    name: '푸른 기와 지붕',
    price: 2_500,
    tiles: [],
    colors: ['#26314f', '#2f3f68', '#3f5a8f', '#5a7fb8', '#8aaad6'],
  },
  {
    id: 'roof_moss',
    part: 'roof',
    name: '이끼빛 기와 지붕',
    price: 2_500,
    tiles: [],
    colors: ['#2a3f28', '#355033', '#486d42', '#638f57', '#8fb57c'],
  },
  {
    id: 'roof_plum',
    part: 'roof',
    name: '자두빛 기와 지붕',
    price: 3_000,
    tiles: [],
    colors: ['#38203a', '#4c2a47', '#683a58', '#8a5273', '#b47f9b'],
  },
  {
    id: 'roof_slate',
    part: 'roof',
    name: '잿빛 돌판 지붕',
    price: 3_500,
    tiles: [],
    colors: ['#2c3034', '#3b4046', '#535960', '#6f767e', '#979ea6'],
  },
  // 바깥 꾸밈: 벽 색 (처음 것 = palette.mjs C.wall·wallDark)
  {
    id: 'siding_cream',
    part: 'siding',
    name: '크림 회벽',
    price: 0,
    tiles: [],
    colors: ['#efe2c9', '#d4c2a2'],
  },
  {
    id: 'siding_mint',
    part: 'siding',
    name: '민트 회벽',
    price: 2_000,
    tiles: [],
    colors: ['#d9eedf', '#b2d4bd'],
  },
  {
    id: 'siding_peach',
    part: 'siding',
    name: '복숭아 회벽',
    price: 2_000,
    tiles: [],
    colors: ['#f5dccb', '#dfb9a2'],
  },
  {
    id: 'siding_sky',
    part: 'siding',
    name: '하늘 회벽',
    price: 2_500,
    tiles: [],
    colors: ['#dbe8f3', '#b4cadd'],
  },
  {
    id: 'siding_butter',
    part: 'siding',
    name: '버터 회벽',
    price: 2_500,
    tiles: [],
    colors: ['#f4e7ad', '#d9c785'],
  },
  // 바깥 꾸밈: 우체통 (문 왼쪽 벽 앞)
  { id: 'mailbox_none', part: 'mailbox', name: '우체통 없음', price: 0, tiles: [] },
  { id: 'mailbox_red', part: 'mailbox', name: '빨간 우체통', price: 1_500, tiles: [] },
  { id: 'mailbox_bird', part: 'mailbox', name: '새집 우체통', price: 2_500, tiles: [] },
  { id: 'mailbox_shell', part: 'mailbox', name: '조개 우체통', price: 3_000, tiles: [] },
  { id: 'mailbox_milk', part: 'mailbox', name: '우유통 우체통', price: 2_000, tiles: [] },
  // 가구 도감 한정 우체통
  {
    id: 'mailbox_star',
    part: 'mailbox',
    name: '별빛 우체통',
    price: 0,
    reward: 18,
    tiles: [],
  },
  // 바깥 꾸밈: 문패 (문 오른쪽 벽 — 가까이 가면 위에 "○○네 집" 이름판)
  { id: 'nameplate_none', part: 'nameplate', name: '문패 없음', price: 0, tiles: [] },
  { id: 'nameplate_log', part: 'nameplate', name: '통나무 문패', price: 1_200, tiles: [] },
  { id: 'nameplate_tile', part: 'nameplate', name: '도자기 문패', price: 2_000, tiles: [] },
  { id: 'nameplate_brass', part: 'nameplate', name: '놋쇠 문패', price: 2_800, tiles: [] },
  // 가구 도감 한정 문패
  {
    id: 'nameplate_acorn',
    part: 'nameplate',
    name: '도토리 문패',
    price: 0,
    reward: 30,
    tiles: [],
  },
];

export const DEFAULT_HOUSE_STYLE = { wall: 'wall_cream', floor: 'floor_wood' } as const;
/** 바깥 꾸밈 처음 것 (저장에 없으면 이것) */
export const DEFAULT_EXTERIOR: Readonly<Record<ExteriorPart, string>> = {
  roof: 'roof_red',
  siding: 'siding_cream',
  mailbox: 'mailbox_none',
  nameplate: 'nameplate_none',
};

/** 저장하는 것: 산 것 목록(처음 것은 빼고) + 지금 쓰는 벽지·바닥 + 집 넓히기 (houseLevel.ts) */
export interface HouseStyle {
  owned: string[];
  wall: string;
  floor: string;
  /** 집 단계 (houseLevel.ts HOUSE_LEVELS, 없으면 0) */
  level?: number;
  /** 집 저금통에 모은 골드 (없으면 0) */
  fund?: number;
  /** 공사 중: 이 단계가 readyDay(게임 날짜) 06:00에 완성 */
  build?: { level: number; readyDay: number };
  /** 상량한 날 (작은 방이 완성된 게임 날짜 — 대들보 글씨, houseLevel.ts) */
  raised?: number;
  /** 바깥 꾸밈 (없으면 처음 것 DEFAULT_EXTERIOR) */
  roof?: string;
  siding?: string;
  mailbox?: string;
  nameplate?: string;
  /** 문패에 새긴 글 (없으면 "○○네 집" — PLATE_TEXT_MAX자, 금칙어 가림) */
  plateText?: string;
}

/** 문패 글 길이 */
export const PLATE_TEXT_MAX = 6;

/** 문패 글 정리: 한 줄, 금칙어 가림, 길이 제한 (빈 글 = 지우기 → "○○네 집") */
export function cleanPlateText(text: unknown): string {
  if (typeof text !== 'string') return '';
  // 호환 정규화(전각 영문·풀어 쓴 한글 → 보통 글자) 뒤에 금칙어, 글자 단위로 자름 (손님에게 늘 보이는 글)
  const plain = takeChars(text, PLATE_TEXT_MAX * 4).normalize('NFKC');
  return takeChars(filterBadWords(cleanChat(plain)), PLATE_TEXT_MAX).trim();
}

/** 지금 쓰는 것 (바깥 꾸밈은 없으면 처음 것) */
export const styleIn = (h: HouseStyle, part: HousePart): string =>
  part === 'wall' || part === 'floor' ? h[part] : (h[part] ?? DEFAULT_EXTERIOR[part]);

/** 섬의 집 겉모습 한 줄 "지붕,벽,우체통,문패" (룸 상태 houseLook — 손님 화면도 같은 그림) */
export const exteriorLook = (h: HouseStyle): string =>
  EXTERIOR_PARTS.map((p) => styleIn(h, p)).join(',');

/** houseLook을 읽음: 모르는 값은 처음 것 */
export function parseExteriorLook(look: string | undefined): Record<ExteriorPart, string> {
  const ids = (look ?? '').split(',');
  const out = { ...DEFAULT_EXTERIOR };
  EXTERIOR_PARTS.forEach((p, i) => {
    const id = ids[i];
    if (id && houseStyleById(id)?.part === p) out[p] = id;
  });
  return out;
}

export const houseStyleById = (id: string): HouseStyleDef | undefined =>
  HOUSE_STYLES.find((s) => s.id === id);

export const emptyHouseStyle = (): HouseStyle => ({ owned: [], ...DEFAULT_HOUSE_STYLE });

/** 처음부터 있는 것 (값 0, 도감 보상이 아님) */
export const isStarterStyle = (def: HouseStyleDef): boolean => def.price === 0 && !def.reward;

/** 한정 꾸밈을 받는 조건 ("가구 도감 12종", "칠해 본 색 7가지") */
export const styleRewardLabel = (def: HouseStyleDef): string =>
  def.rewardText ?? `가구 도감 ${def.reward}종`;

/** 가지고 있는지 (처음 것은 늘 있음) */
export const ownsStyle = (h: HouseStyle, id: string): boolean => {
  const def = houseStyleById(id);
  return !!def && (isStarterStyle(def) || h.owned.includes(id));
};

/** DB에서 읽은 값 정리: 모르는 id는 빼고, 쓰는 것이 없거나 안 가진 것이면 처음 것 */
export function cleanHouseStyle(raw: unknown): HouseStyle {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<
    Record<keyof HouseStyle, unknown>
  >;
  const owned = Array.isArray(r.owned)
    ? [...new Set(r.owned.filter((v): v is string => typeof v === 'string'))].filter(
        // 처음 것(값 0)은 빼고, 모르는 id는 그대로 둠 (새 버전에서 산 꾸밈을 서버를 되돌려도 지우지 않게)
        (id) => {
          const def = houseStyleById(id);
          return !def || !isStarterStyle(def);
        },
      )
    : [];
  const h: HouseStyle = { owned, ...DEFAULT_HOUSE_STYLE };
  for (const part of ['wall', 'floor'] as const) {
    const id = r[part];
    if (typeof id === 'string' && houseStyleById(id)?.part === part && ownsStyle(h, id))
      h[part] = id;
  }
  // 바깥 꾸밈: 가진 것이고 처음 것이 아닐 때만 저장
  for (const part of EXTERIOR_PARTS) {
    const id = r[part];
    if (typeof id !== 'string' || id === DEFAULT_EXTERIOR[part]) continue;
    const def = houseStyleById(id);
    // 아는 것: 그 부분이고 가진 것만. 모르는 것(새 버전에서 산 것): 산 목록에 있으면 지우지 않음 (화면은 처음 것으로 그림)
    if (def ? def.part === part && ownsStyle(h, id) : h.owned.includes(id)) h[part] = id;
  }
  const plate = cleanPlateText(r.plateText);
  if (plate) h.plateText = plate;
  // 집 넓히기: 0 이상 정수만 (모르는 값은 버림 — 단계 상한은 houseLevel.ts가 읽을 때 자름)
  const nat = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);
  if (nat(r.level) > 0) h.level = nat(r.level);
  if (nat(r.fund) > 0) h.fund = nat(r.fund);
  const b = r.build as Partial<{ level: unknown; readyDay: unknown }> | undefined;
  if (b && typeof b === 'object' && nat(b.level) > 0 && Number.isSafeInteger(b.readyDay))
    h.build = { level: nat(b.level), readyDay: b.readyDay as number };
  if (Number.isSafeInteger(r.raised) && (r.raised as number) >= 0) h.raised = r.raised as number;
  return h;
}

/** 맵에 그려진 처음 벽지·창문·바닥 타일 (집 안 화면에서 이것만 바꿔 그림) */
export const HOUSE_BASE_TILES: ReadonlySet<number> = new Set(
  HOUSE_STYLES.filter(
    (s) => isStarterStyle(s) && (s.part === 'wall' || s.part === 'floor'),
  ).flatMap((s) => s.tiles),
);

/** 집 안 화면에서 바꿔 그릴 타일: 원래 타일 번호 → 새 타일 번호 */
export function houseTileSwap(wall: string, floor: string): Map<number, number> {
  const swap = new Map<number, number>();
  const base = (part: 'wall' | 'floor') => houseStyleById(DEFAULT_HOUSE_STYLE[part])!.tiles;
  const w = houseStyleById(wall);
  const f = houseStyleById(floor);
  if (w?.part === 'wall')
    base('wall').forEach((t, i) => t !== w.tiles[i] && swap.set(t, w.tiles[i]!));
  if (f?.part === 'floor')
    base('floor').forEach((t, i) => t !== f.tiles[i] && swap.set(t, f.tiles[i]!));
  return swap;
}

export type HouseStyleResult =
  { ok: true; style: HouseStyle; cost: number } | { ok: false; error: string };

/** 사기(안 가진 것) 또는 바꾸기(가진 것). 골드는 부르는 쪽에서 cost만큼 뺌 */
export function applyHouseStyle(h: HouseStyle, id: string, gold: number): HouseStyleResult {
  const def = houseStyleById(id);
  if (!def) return { ok: false, error: '없는 꾸밈이에요.' };
  if (styleIn(h, def.part) === id) return { ok: false, error: '이미 쓰고 있어요.' };
  const have = ownsStyle(h, id);
  if (!have && def.reward)
    return {
      ok: false,
      error: def.rewardText
        ? `${def.rewardText}를 모으면 받아요.`
        : `가구 도감을 ${def.reward}종 모으면 받아요.`,
    };
  if (!have && gold < def.price)
    return { ok: false, error: `골드가 모자라요. (${def.price.toLocaleString('ko-KR')}G 필요)` };
  return {
    ok: true,
    cost: have ? 0 : def.price,
    style: { ...h, owned: have ? h.owned : [...h.owned, id], [def.part]: id },
  };
}
