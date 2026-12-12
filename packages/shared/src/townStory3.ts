// 마을 이야기 3부 「계절을 다는 나무」 (docs/STORY.md 3장): 2부를 마친 다음 날부터 여덟 장, 하루에 한 장.
// 옛 등대지기 일지의 남은 한 줄 — "등불나무가 서거든 계절마다 등불 하나씩. 넷을 다 걸면 나무가 한 해를 센다."
// 계절 등불 넷(3~6장)은 그 계절이면 말만 걸어도, 아니면 그 계절을 담은 물건 하나로 (1년을 기다리지 않게).
// 진행은 도감 JSON Collection.town3 (DB 바꿈 없음), 판정 틀은 1·2부와 같음 (townStep에 장 목록만)
import { residentHearts } from './residents.ts';
import type { Season } from './gameClock.ts';
import {
  TOWN_RESIDENTS,
  townStep,
  type TownChapter,
  type TownFacts,
  type TownStep,
  type TownStoryProgress,
} from './townStory.ts';
import { town2Done } from './townStory2.ts';

export const TOWN3_STORY_NAME = '계절을 다는 나무';
export const TOWN3_TITLE = '한 해를 밝힌 사람';
/** 끝에 받는 한정 바닥 (houseStyle.ts) */
export const TOWN3_STYLE = 'floor_seasons';
/** 끝 장에서 가방에 넣는 꾸밈 (2부 묘목처럼 — 가방이 차면 장을 넘기지 않음) */
export const TOWN3_GIFT = 'season_lantern';
/** 끝: 다섯 주민 친밀도 + */
export const TOWN3_POINTS = 30;
/** 2장: 갈대 등불 틀 */
export const TOWN3_FRAME_ITEM = 'reed';
export const TOWN3_FRAME_COUNT = 4;
/** 7장: 한 해를 거는 고리 */
export const TOWN3_HOOK_ITEM = 'iron_bar';
/** 7장: 너울 하트 */
export const TOWN3_HOOK_HEARTS = 5;
/** 8장: 다섯 주민 모두 이 하트 이상 */
export const TOWN3_HEARTS = 4;
/** 8장: 게임 시각 이 사이 (새벽 — 물결이 바다에서 돌아오는 때) */
export const TOWN3_DAWN = [4, 8] as const;

/** 계절 등불 장 (3~6장, 장 번호 2~5): 맡은 주민과 그 계절이 아닐 때 가져갈 물건 */
export const TOWN3_SEASON_LANTERNS: readonly {
  season: Season;
  who: string;
  keepsake: string;
}[] = [
  { season: 'spring', who: 'solip', keepsake: 'bouquet_pink' },
  { season: 'summer', who: 'mulgyeol', keepsake: 'conch' },
  { season: 'autumn', who: 'bori', keepsake: 'old_wood' },
  { season: 'winter', who: 'morak', keepsake: 'crystal' },
];

const hearts = (f: TownFacts, id: string) => residentHearts(f.bonds?.[id]?.points ?? 0);
const count = (f: TownFacts, id: string) => f.count?.(id) ?? 0;
const allFour = (f: TownFacts) => TOWN_RESIDENTS.every((id) => hearts(f, id) >= TOWN3_HEARTS);
const dawn = (f: TownFacts) => f.hour >= TOWN3_DAWN[0] && f.hour < TOWN3_DAWN[1];

/** 계절 등불 장이 열렸는지 (그 계절이거나 담은 물건이 있음) */
const lanternOk = (i: number) => (f: TownFacts) => {
  const s = TOWN3_SEASON_LANTERNS[i]!;
  return f.season === s.season || count(f, s.keepsake) >= 1;
};

export const TOWN3_CHAPTERS: readonly TownChapter[] = [
  {
    title: '일지의 남은 줄',
    who: 'neoul',
    line: '옛 등대지기 일지를 다시 넘기다가, 끝 장 뒤에 붙은 한 줄을 찾았어요. "등불나무가 서거든 계절마다 등불 하나씩. 넷을 다 걸면 나무가 한 해를 센다." 첫 등불은 우리가 켰으니, 이제 계절 등불 넷이 남았네요. 등 틀은 모락 씨가 잘 짜요.',
    todo: '등대지기 너울에게 등불나무 소식을 물어봐요.',
    notice:
      '나무가 한 해를 세려면 계절 등불 넷이 필요하대요. 식당 주인 모락에게 등불 틀을 부탁해요.',
  },
  {
    title: '갈대 등불 틀',
    who: 'morak',
    ok: (f) => count(f, TOWN3_FRAME_ITEM) >= TOWN3_FRAME_COUNT,
    hint: () => '등 틀은 갈대로 짜야 가볍고 질겨요. 물안개 습지 갈대 네 개만 가져와 줄래요?',
    line: '첫 주인 할머니 장부 끝에 등 틀 짜는 법이 있었어요. 갈대 넷이면 틀이 넷이죠. …다 됐어요! 틀마다 한 집이 계절 하나씩 맡아요. 봄은 숲을 제일 잘 아는 솔잎 씨가 좋겠어요.',
    todo: `갈대 ${TOWN3_FRAME_COUNT}개를 가지고 식당 주인 모락에게 가요.`,
    notice: '갈대 등불 틀 네 개가 생겼어요. 봄 등불은 약초꾼 솔잎에게 가져가요.',
  },
  {
    title: '봄 등불',
    who: 'solip',
    ok: lanternOk(0),
    hint: () =>
      '봄 등불엔 봄이 들어가야 해요. 봄을 기다려도 되고, 분홍 꽃다발 하나로 봄을 담아 와도 돼요.',
    line: '봄 등불엔 꽃잎을 넣어요. 선생님 수첩에도 "봄 등불은 연분홍"이라고 적혀 있어요. …보세요, 꽃잎 그림자가 등 안에서 살랑거려요.',
    todo: '봄에 약초꾼 솔잎에게 가요. 봄이 아니면 분홍 꽃다발 1개를 가지고 가요.',
    notice: '연분홍 봄 등불을 만들었어요. 여름 등불은 어부 물결에게 가져가요.',
  },
  {
    title: '여름 등불',
    who: 'mulgyeol',
    ok: lanternOk(1),
    hint: () =>
      '여름 등불은 바다 소리가 나야 해요. 여름에 오거나, 소라 하나 들고 와요. 소라엔 여름 바다가 들어 있거든요.',
    line: '소라 껍데기를 등 안에 매달았어요. 바람이 불면 등불에서 파도 소리가 나요! 할머니는 여름밤마다 이런 등을 뱃머리에 달았대요.',
    todo: '여름에 어부 물결에게 가요. 여름이 아니면 소라 1개를 가지고 가요.',
    notice: '물빛 여름 등불을 만들었어요. 가을 등불은 빵집 보리에게 가져가요.',
  },
  {
    title: '가을 등불',
    who: 'bori',
    ok: lanternOk(2),
    hint: () => '가을 등불엔 잘 마른 나무 결이 필요해요. 가을이 오거나, 고목 한 토막을 구해 와요.',
    line: '가을 등불은 화덕 불 색이 제일이에요. 고목 결 사이로 불빛이 새어 나오니까 꼭 노릇하게 구운 빵 껍질 같죠? 냄새는 안 나지만요, 헤헤.',
    todo: '가을에 빵집 보리에게 가요. 가을이 아니면 고목 1개를 가지고 가요.',
    notice: '호박색 가을 등불을 만들었어요. 겨울 등불은 식당 주인 모락에게 가져가요.',
  },
  {
    title: '겨울 등불',
    who: 'morak',
    ok: lanternOk(3),
    hint: () =>
      '겨울 등불은 차가워 보여도 안은 따뜻해야 해요. 겨울을 기다리거나, 수정 하나를 가져와요.',
    line: '겨울 등불은 수정으로 덮어요. 눈 오는 밤 창가 등을 켜면 유리에 김이 서리잖아요. 꼭 그 빛이에요. 이제 네 계절 등불이 다 모였어요.',
    todo: '겨울에 식당 주인 모락에게 가요. 겨울이 아니면 수정 1개를 가지고 가요.',
    notice: '눈빛 겨울 등불까지, 네 계절 등불이 다 모였어요! 등대지기 너울에게 알려요.',
  },
  {
    title: '한 해를 거는 고리',
    who: 'neoul',
    ok: (f) => hearts(f, 'neoul') >= TOWN3_HOOK_HEARTS && count(f, TOWN3_HOOK_ITEM) >= 1,
    hint: (f) =>
      hearts(f, 'neoul') >= TOWN3_HOOK_HEARTS
        ? '고리는 철로 만들어야 오래 버텨요. 철 주괴 하나만 구해 줄래요?'
        : null,
    line: '네 등불을 한 고리에 걸어야 나무가 한 해를 센대요. 구리는 녹이 슬지만 철은 오래가요. …고리 다 됐어요. 일지 마지막 말은 "날이 바뀌는 새벽에 건다"예요. 새벽엔 물결 씨가 제일 먼저 깨잖아요.',
    todo: `철 주괴 1개를 가지고 등대지기 너울에게 가요 (너울 ♥${TOWN3_HOOK_HEARTS}).`,
    notice: `너울이 철 고리를 만들었어요. 새벽(${TOWN3_DAWN[0]}~${TOWN3_DAWN[1]}시)에 어부 물결에게 가요 (다섯 주민 모두 ♥${TOWN3_HEARTS}).`,
  },
  {
    title: '새벽의 한 해 등불',
    who: 'mulgyeol',
    ok: (f) => allFour(f) && dawn(f),
    hint: (f) =>
      !allFour(f)
        ? '다섯 집이 다 모여야 걸 수 있어요. 아직 덜 친한 분이 있나 봐요.'
        : '날이 바뀌는 새벽에 다 같이 걸기로 했잖아요. 새벽에 와요.',
    line: '새벽 바다에서 돌아오면 광장 나무가 제일 먼저 보여요. 자, 봄·여름·가을·겨울 차례로 걸어요. …해가 뜨니까 등불 넷이 한꺼번에 반짝였어요! 이제 이 나무도 한 살을 먹었네요.',
    todo: `새벽(${TOWN3_DAWN[0]}~${TOWN3_DAWN[1]}시)에 어부 물결에게 가요 (다섯 주민 모두 ♥${TOWN3_HEARTS}).`,
    notice: '등불나무에 네 계절 등불을 걸었어요! 나무가 한 해를 세기 시작했어요.',
  },
];

/**
 * 이 장에서 가방에서 쓰는 것 (없으면 null): 2장 갈대 넷, 계절 등불 장은 그 계절이 아닐 때만 담은 물건 하나,
 * 7장 철 주괴. 판정(ok)과 같은 facts로 — 그 사이 06시가 지나 계절이 바뀌어도 다른 물건을 빼지 않게
 */
export function town3Use(ch: number, f: TownFacts): { itemId: string; n: number } | null {
  if (ch === 1) return { itemId: TOWN3_FRAME_ITEM, n: TOWN3_FRAME_COUNT };
  if (ch === 6) return { itemId: TOWN3_HOOK_ITEM, n: 1 };
  const s = TOWN3_SEASON_LANTERNS[ch - 2];
  if (s && f.season !== s.season) return { itemId: s.keepsake, n: 1 };
  return null;
}

/** 3부: 2부를 마친 다음 날부터 (뒤의 장은 townStep이 앞 장 다음 날을 봄) */
export function town3Step(
  town2: TownStoryProgress | undefined,
  p: TownStoryProgress | undefined,
  residentId: string,
  day: number,
  f: TownFacts,
): TownStep {
  if (!town2Done(town2)) return null;
  if (!p && town2!.day >= day) return null;
  return townStep(p, residentId, day, f, TOWN3_CHAPTERS);
}

export const town3Done = (p: TownStoryProgress | undefined) =>
  (p?.ch ?? 0) >= TOWN3_CHAPTERS.length;
