// 마을 이야기 4부 「적어 두지 않은 노래」 (docs/STORY.md 3-8장): 3부를 마친 다음 날부터 여덟 장, 하루에 한 장.
// 바람이 불면 등불나무가 콧노래를 하는데 늘 같은 데서 끊김 — 첫 등불을 건 밤 다섯 집이 한 소절씩 지어 부르고 적어 두지 않은 노래.
// 진행은 도감 JSON Collection.town4 (DB 바꿈 없음), 판정 틀은 1~3부와 같음 (townStep에 장 목록만)
import { BUGS } from './bugs.ts';
import { INSTRUMENT_IDS } from './instruments.ts';
import { residentHearts } from './residents.ts';
import {
  TOWN_RESIDENTS,
  townStep,
  type TownChapter,
  type TownFacts,
  type TownStep,
  type TownStoryProgress,
} from './townStory.ts';
import { town3Done } from './townStory3.ts';

export const TOWN4_STORY_NAME = '적어 두지 않은 노래';
export const TOWN4_TITLE = '노래를 이은 사람';
/** 끝 장에서 가방에 넣는 꾸밈 (가방이 차면 장을 넘기지 않음) */
export const TOWN4_GIFT = 'song_chime';
/** 끝에 열리는 악보 (화면의 악보 목록 — Godot data/rules/songs.json) */
export const TOWN4_SONG_NAME = '다섯 집의 노래';
/** 끝: 다섯 주민 친밀도 + */
export const TOWN4_POINTS = 30;
/** 7장에서 쓰는 것 */
export const TOWN4_SHELL = 'clam';
export const TOWN4_SHELL_COUNT = 5;
/** 8장: 다섯 주민 모두 이 하트 이상 (가장 높은 5로 하면 마칠 때 친밀도 +30이 헛것이 됨) */
export const TOWN4_HEARTS = 4;
/** 6장: 밤 (이때부터, 이때 전까지) */
export const TOWN4_NIGHT = [20, 6] as const;
/** 8장: 게임 시각 이 사이 (저녁) */
export const TOWN4_EVENING = [17, 21] as const;
/** 5장: 밤에 나는 곤충 (철마다 하나 이상 — 겨울은 낮에도 나는 눈각다귀까지) */
export const TOWN4_NIGHT_BUGS: readonly string[] = [
  ...BUGS.filter((b) => b.when === 'night').map((b) => b.id),
  'snow_fly',
];

const hearts = (f: TownFacts, id: string) => residentHearts(f.bonds?.[id]?.points ?? 0);
const count = (f: TownFacts, id: string) => f.count?.(id) ?? 0;
const allFive = (f: TownFacts) => TOWN_RESIDENTS.every((id) => hearts(f, id) >= TOWN4_HEARTS);
const wet = (f: TownFacts) => f.weather === 'rain' || f.weather === 'snow';

export const TOWN4_CHAPTERS: readonly TownChapter[] = [
  {
    title: '나무의 콧노래',
    who: 'bori',
    line: '새벽에 반죽하다가 들었어요. 바람이 지나가면 등불나무가 콧노래를 해요! 그런데 늘 같은 데서 뚝 끊겨요. 빵 반죽도 하다 말면 섭섭한데 노래는 더하잖아요. 너울 씨 일지에 뭐라도 적혀 있지 않을까요?',
    todo: '빵집 보리에게 등불나무 소식을 물어봐요.',
    notice:
      '바람이 불면 등불나무가 콧노래를 해요. 그런데 늘 같은 데서 끊긴대요. 등대지기 너울에게 물어봐요.',
  },
  {
    title: '일지의 빈 줄',
    who: 'neoul',
    line: '첫 등불을 건 밤, 일지에 이렇게 적혀 있어요. "다섯 집이 한 소절씩 지어 함께 부름. 적어 두지 않음. 집마다 기억할 테니까." 그 아래 한 줄은 비어 있고요. …집집에 한 소절씩은 남아 있을 거예요.',
    todo: '등대지기 너울에게 등불나무의 콧노래 이야기를 해요.',
    notice:
      '등불나무의 콧노래는 다섯 집이 한 소절씩 지은 노래였어요. 솔잎·물결·보리·모락에게 물어봐요.',
  },
  {
    title: '집집마다 한 소절',
    each: ['solip', 'mulgyeol', 'bori', 'morak'],
    lines: {
      solip:
        '선생님이 약초 달일 때 흥얼거리시던 거요! 물 끓기를 기다리는 노래인 줄만 알았는데, 그게 우리 집 소절이었네요. 음, 음음. 이렇게요.',
      mulgyeol:
        '할머니 노 젓는 노래예요! 당기고, 밀고, 밀고. 배 위에서 불러야 제맛이지만 여기서도 불러 볼게요!',
      bori: '화덕 옆 벽에 이런 글이 있어요. "이 노래를 다 부르면 빵이 익는다." 저는 그게 굽는 법인 줄 알고 매일 불렀어요! 그래서 한 번도 안 태웠나 봐요.',
      morak:
        '단골 어르신들이 국 나올 때마다 흥얼거리시는 가락이 있어요. 첫 주인 할머니가 국 저으면서 부르던 거래요. 음이 길어서 천천히 젓게 돼요. 급하게 부르면 국이 넘친대요. 하하.',
    },
    todo: '솔잎·물결·보리·모락에게 집에 남은 소절을 물어봐요.',
    notice: '네 집의 소절을 모았어요! 이어 보려면 소리를 내 봐야 한대요. 약초꾼 솔잎에게 가 봐요.',
  },
  {
    title: '소리를 내 봐야',
    who: 'solip',
    ok: (f) => INSTRUMENT_IDS.some((id) => count(f, id) >= 1),
    hint: () =>
      '소절 넷을 말로만 이으니까 자꾸 어긋나요. 악기가 하나 있으면 좋겠어요. 목공방에 있던데요.',
    line: '차례로 쳐 봐요. 물 끓이고, 노 젓고, 빵 굽고, 국 젓고. …들었어요? 이으니까 하루가 지나가요! 그런데 밤이 없네요. 밤바다를 제일 잘 아는 건 물결 씨예요.',
    todo: '악기 하나(목공방)를 가지고 약초꾼 솔잎에게 가요. 악기는 그대로 남아요.',
    notice: '네 소절을 이으니 하루가 지나가요. 밤 소절만 비어 있어요. 어부 물결에게 물어봐요.',
  },
  {
    title: '불빛에 추는 춤',
    who: 'mulgyeol',
    ok: (f) => TOWN4_NIGHT_BUGS.some((id) => !!f.found?.includes(id)),
    hint: () =>
      '밤에 배 등불을 켜면 벌레들이 모여들어요. 밤벌레 잡아 본 적 있어요? 겨울엔 눈밭에 나오는 눈각다귀도 좋아요!',
    line: '벌레 잡아 봤죠? 밤에 등불을 켜 두면 다들 그 앞에서 박자 맞춰 맴돌아요. 할머니가 그랬어요. 밤엔 벌레도 사람도 불빛을 보고 노래한다고요. 그럼 밤 소절은… 불빛이에요! 얼른 너울 씨한테 가 봐요!',
    todo: '밤에 나는 곤충(겨울엔 눈각다귀도)을 한 번 잡아 보고(도감) 어부 물결에게 말해요.',
    notice: `밤 소절은 불빛인가 봐요! 비나 눈이 안 오는 밤(${TOWN4_NIGHT[0]}~0${TOWN4_NIGHT[1]}시)에 등대지기 너울에게 가요.`,
  },
  {
    title: '길게 한 번, 짧게 두 번',
    who: 'neoul',
    ok: (f) => !wet(f) && (f.hour >= TOWN4_NIGHT[0] || f.hour < TOWN4_NIGHT[1]),
    hint: () => '밤 소절이 불빛이라면 보여 줄 게 있어요. 비도 눈도 없는 밤에 등대로 와요.',
    line: '봐요. 길게 한 번, 짧게 두 번. 옛 등대지기께 배운 불빛 인사예요. "잘 지내요" 하는 말이에요. …바다에도 비쳐서 똑같이 깜빡이죠? 이게 등대 집 소절이었네요. 소리가 아니라 불빛이라, 들어 본 사람이 없었던 거예요.',
    todo: `비나 눈이 안 오는 밤(${TOWN4_NIGHT[0]}~0${TOWN4_NIGHT[1]}시)에 등대언덕의 너울에게 가요.`,
    notice: '등대 집 소절은 불빛이었어요! 다섯 소절이 다 모였어요. 빵집 보리가 뭔가 만들고 싶대요.',
  },
  {
    title: '다섯 소리 풍경',
    who: 'bori',
    ok: (f) => count(f, TOWN4_SHELL) >= TOWN4_SHELL_COUNT,
    hint: () =>
      '밤 소절은 불빛이라 나무 혼자서는 못 부르잖아요. 같이 불러 줄 풍경을 달고 싶어요. 조개 다섯 개만 있으면 돼요!',
    line: '조개마다 크기가 달라서 소리도 다 달라요! 맨 끝 조개는 등대 불빛이 닿으면 반짝여요. 이제 밤 소절에서 안 멈춰도 돼요. 내일 저녁에 다 같이 맞춰 봐요. 모락 씨가 국도 끓인대요!',
    todo: `조개 ${TOWN4_SHELL_COUNT}개를 가지고 빵집 보리에게 가요.`,
    notice: `등불나무에 다섯 소리 풍경을 달았어요. 저녁(${TOWN4_EVENING[0]}~${TOWN4_EVENING[1]}시)에 식당 주인 모락에게 가요 (다섯 주민 모두 ♥${TOWN4_HEARTS}).`,
  },
  {
    title: '끝까지 부른 노래',
    who: 'morak',
    ok: (f) => allFive(f) && f.hour >= TOWN4_EVENING[0] && f.hour < TOWN4_EVENING[1],
    hint: (f) =>
      !allFive(f)
        ? '다섯 집이 다 모여야 끝까지 부를 수 있어요. 아직 덜 친한 분이 있나 봐요.'
        : '국은 저녁에 끓일게요. 그때 다 같이 불러 봐요.',
    line: '다 왔네요. 하나, 둘. …나무가 끝까지 불렀어요! 밤 소절에선 풍경이 반짝였고요. 적어 두지 않길 잘했네요. 그 덕에 이렇게 또 다 모였잖아요. 자, 국 식기 전에 먹어요.',
    todo: `저녁(${TOWN4_EVENING[0]}~${TOWN4_EVENING[1]}시)에 식당 주인 모락에게 가요 (다섯 주민 모두 ♥${TOWN4_HEARTS}, 가방 한 칸 비우기).`,
    notice: `등불나무와 노래를 끝까지 불렀어요! 이제 악기로 「${TOWN4_SONG_NAME}」를 칠 수 있어요.`,
  },
];

/** 이 장에서 가방에서 쓰는 것 (없으면 null). 4장 악기는 보여 주기만 */
export const town4Use = (ch: number): { itemId: string; n: number } | null =>
  ch === 6 ? { itemId: TOWN4_SHELL, n: TOWN4_SHELL_COUNT } : null;

/** 4부: 3부를 마친 다음 날부터 (뒤의 장은 townStep이 앞 장 다음 날을 봄) */
export function town4Step(
  town3: TownStoryProgress | undefined,
  p: TownStoryProgress | undefined,
  residentId: string,
  day: number,
  f: TownFacts,
): TownStep {
  if (!town3Done(town3)) return null;
  if (!p && town3!.day >= day) return null;
  return townStep(p, residentId, day, f, TOWN4_CHAPTERS);
}

export const town4Done = (p: TownStoryProgress | undefined) =>
  (p?.ch ?? 0) >= TOWN4_CHAPTERS.length;
