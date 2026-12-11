// 마을 이야기 2부 「등불나무 아래에서」 (docs/STORY.md 2부, GAME_DATA.md 19장): 1부를 마친 다음 날부터 여덟 장, 하루에 한 장.
// 광장에 심은 다섯 씨앗이 다섯 집의 손길로 한 줄기 등불나무가 되는 이야기. 진행은 도감 JSON Collection.town2 (DB 바꿈 없음),
// 판정 틀은 1부와 같음 (townStory.ts townStep에 장 목록만 바꿔 넣음)
import { residentHearts, type ResidentBonds } from './residents.ts';
import { allTalesDone } from './residentTales.ts';
import {
  TOWN_RESIDENTS,
  townDone,
  townStep,
  type TownChapter,
  type TownFacts,
  type TownStep,
  type TownStoryProgress,
} from './townStory.ts';

export const TOWN2_STORY_NAME = '등불나무 아래에서';
export const TOWN2_TITLE = '등불나무 지기';
/** 끝에 받는 한정 벽지 (houseStyle.ts) */
export const TOWN2_STYLE = 'wall_lantern_tree';
/** 끝에 받는 꾸미기 (decor.ts) */
export const TOWN2_GIFT = 'lantern_sapling';
/** 끝: 다섯 주민 친밀도 + */
export const TOWN2_POINTS = 30;
/** 2장에서 쓰는 것 */
export const TOWN2_MOSS = 'moss_bloom';
export const TOWN2_MOSS_COUNT = 2;
/** 6장: 도감에 있어야 하는 물고기 (바람골 동굴) */
export const TOWN2_FISH = 'lantern_fish';
/** 2·5·8장 하트 */
export const TOWN2_HEARTS = 4;
/** 8장: 게임 시각 이 사이 (저녁) */
export const TOWN2_EVENING = [17, 21] as const;

const hearts = (f: TownFacts, id: string) => residentHearts(f.bonds?.[id]?.points ?? 0);
const allFour = (f: TownFacts) => TOWN_RESIDENTS.every((id) => hearts(f, id) >= TOWN2_HEARTS);

export const TOWN2_CHAPTERS: readonly TownChapter[] = [
  {
    title: '감감무소식',
    who: 'bori',
    line: '광장 한가운데 다섯 씨앗을 같이 심었잖아요. 그런데 아직 감감무소식이에요. 물도 매일 줬는데… 솔잎 씨라면 씨앗 마음을 알 거예요.',
    todo: '빵집 보리에게 광장 씨앗 소식을 물어봐요.',
    notice: '씨앗이 아직 싹을 안 틔웠어요. 약초꾼 솔잎에게 물어봐요.',
  },
  {
    title: '이끼꽃 이불',
    who: 'solip',
    ok: (f) =>
      hearts(f, 'solip') >= TOWN2_HEARTS && (f.count?.(TOWN2_MOSS) ?? 0) >= TOWN2_MOSS_COUNT,
    hint: (f) =>
      hearts(f, 'solip') >= TOWN2_HEARTS
        ? '씨앗이 추운가 봐요. 이끼꽃 두 송이로 덮어 주면 좋을 텐데요.'
        : null,
    line: '이끼꽃 이불을 덮었어요. 선생님 수첩에 이렇게 적혀 있어요. "오래 잔 씨앗은 기다리던 손을 다 타야 깬다." 다섯 집 사람 손 말이에요!',
    todo: `이끼꽃 ${TOWN2_MOSS_COUNT}송이를 가지고 솔잎에게 가요 (솔잎 ♥${TOWN2_HEARTS}).`,
    notice: '씨앗은 다섯 집의 손길을 기다린대요. 물결·보리·모락·너울에게 부탁해 봐요.',
  },
  {
    title: '다섯 집의 손길',
    each: ['mulgyeol', 'bori', 'morak', 'neoul'],
    lines: {
      mulgyeol: '할머니한테 배운 다시 묶이는 매듭으로 울타리를 쳤어요. 바람에 풀려도 또 묶여요!',
      bori: '빵 굽고 남은 따뜻한 재를 한 줌 뿌렸어요. 씨앗도 따뜻한 아침을 좋아할 거예요.',
      morak: '식당 냄비 뚜껑으로 바람막이를 세웠어요. 그날 국 끓인 그 냄비요. 하하.',
      neoul: '일지에 오늘 날짜를 적었어요. "광장 씨앗, 깨울 것." 이제 지켜보는 일만 남았네요.',
    },
    todo: '물결·보리·모락·너울에게 씨앗을 부탁해요.',
    notice: '다섯 집의 손길이 모였어요. 젖은 날이면 무슨 일이 생길지도 몰라요.',
  },
  {
    title: '비 오는 날의 싹',
    who: 'morak',
    ok: (f) => f.weather === 'rain' || f.weather === 'snow',
    hint: () => '비 오는 날엔 창가 등을 켜고 광장을 내다봐요. 그런 날 같이 봐요.',
    line: '봤어요? 창가 불빛 아래서 싹이 났어요! 다섯 개가 한데 꼬여서 한 줄기로 올라와요. 다섯 집이 한 집이 된 것처럼요.',
    todo: '비나 눈이 오는 날 식당 주인 모락에게 말을 걸어요.',
    notice: '다섯 씨앗이 한 줄기로 싹 텄어요! 밤에는 누가 지켜 줄까요? 등대지기 너울에게 가 봐요.',
  },
  {
    title: '밤을 지키는 불빛',
    who: 'neoul',
    ok: (f) => hearts(f, 'neoul') >= TOWN2_HEARTS && (f.hour >= 20 || f.hour < 6),
    hint: (f) =>
      hearts(f, 'neoul') >= TOWN2_HEARTS
        ? '어린 싹 이야기는 불 켜는 밤에 해요. 밤에 등대로 와요.'
        : null,
    line: '어린 싹은 밤이 길대요. 그래서 다섯 집이 첫 밤에 등불을 걸었나 봐요. 이 불빛, 오늘부터 광장 쪽으로도 조금 돌려 둘게요.',
    todo: `밤(20~06시)에 등대언덕의 너울에게 가요 (너울 ♥${TOWN2_HEARTS}).`,
    notice: '너울이 광장 쪽으로 불빛을 돌려 주었어요. 싹 끝에 봉오리가 맺혔어요.',
  },
  {
    title: '등불고기 빛',
    who: 'mulgyeol',
    ok: (f) => !!f.found?.includes(TOWN2_FISH),
    hint: () =>
      '봉오리 빛이 꼭 동굴 물고기 같아요. 바람골 동굴에 스스로 빛나는 고기가 산대요. 낚아 본 적 있어요?',
    line: '등불고기 빛이랑 똑같죠? 할머니가 그랬어요. 길 잃은 배는 그 빛을 따라 집에 온다고요. 이 나무, 등불을 다는 나무예요!',
    todo: '바람골 동굴에서 등불고기를 한 번 낚아 보고(도감) 어부 물결에게 말해요.',
    notice: '봉오리가 등불고기처럼 빛나요. "등불나무"라는 이름이 생겼어요. 보리가 뭔가 준비한대요.',
  },
  {
    title: '꽃 띠',
    who: 'bori',
    ok: (f) => !!f.bouquet,
    hint: () => '첫 등불을 켜는 날엔 줄기에 꽃 띠를 매고 싶어요. 꽃다발 하나만 있으면 돼요!',
    line: '와, 예뻐요! 줄기에 꽃 띠를 둘렀어요. 내일 저녁 다 같이 첫 등불을 켜요. 모락 씨가 광장에서 기다린대요.',
    todo: '꽃다발 1개(아무 색)를 가지고 보리에게 가요.',
    notice: `등불나무에 꽃 띠를 둘렀어요. 저녁에 광장의 모락에게 가요 (다섯 주민 모두 ♥${TOWN2_HEARTS}).`,
  },
  {
    title: '첫 등불',
    who: 'morak',
    ok: (f) => allFour(f) && f.hour >= TOWN2_EVENING[0] && f.hour < TOWN2_EVENING[1],
    hint: (f) =>
      !allFour(f)
        ? '다섯 집이 다 모여야 켤 수 있어요. 아직 덜 친한 분이 있나 봐요.'
        : '첫 등불은 해 질 녘에 켜기로 했잖아요. 저녁에 광장으로 와요.',
    line: '다섯 집이 하나씩 걸고, 맨 위 첫 등불은 당신이 켜요. …켜졌어요! 첫 주인 할머니도 이 불을 보고 계실 거예요. 이제 이 나무는 마을 모두의 거예요.',
    todo: `저녁(17~21시)에 모락에게 가요 (다섯 주민 모두 ♥${TOWN2_HEARTS}).`,
    notice: '등불나무에 첫 등불을 켰어요! 이제 이 나무는 마을 모두의 거예요.',
  },
];

/** 2장·7장에서 가방에서 쓰는 것 (장 번호 0부터) */
export const TOWN2_USES: Readonly<Record<number, 'moss' | 'bouquet'>> = { 1: 'moss', 6: 'bouquet' };

/** 2부 장: 1부를 마친 다음 날부터, 하루에 한 장 */
export function town2Step(
  town: TownStoryProgress | undefined,
  p: TownStoryProgress | undefined,
  residentId: string,
  day: number,
  f: TownFacts,
): TownStep {
  if (!townDone(town)) return null;
  // 2부 첫 장도 1부 끝 장 다음 날부터 (뒤의 장은 townStep이 앞 장 다음 날을 봄)
  if (!p && town!.day >= day) return null;
  return townStep(p, residentId, day, f, TOWN2_CHAPTERS);
}

export const town2Done = (p: TownStoryProgress | undefined) =>
  (p?.ch ?? 0) >= TOWN2_CHAPTERS.length;

/** 마을 이야기 1·2부와 주민 이야기 다섯을 모두 마침 → 칭호 (가장 앞) */
export const STORYTELLER_TITLE = '마을 이야기꾼';
export const storytellerDone = (
  town: TownStoryProgress | undefined,
  town2: TownStoryProgress | undefined,
  bonds: ResidentBonds | undefined,
): boolean => townDone(town) && town2Done(town2) && allTalesDone(bonds);
