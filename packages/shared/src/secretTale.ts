// 숨은 길 뒷이야기 「쉬어 가는 자리」 (docs/STORY.md 3-7장): 쪽지 넷을 다 찾은 다음부터, 쪽지를 남긴 사람이 누구인지
// 다섯 주민에게 하나씩 듣는 다섯 장. 하루 한 장, 판정 틀은 마을 이야기와 같음(townStep). 진행은 도감 JSON Collection.secretTale
import { secretsDone, type SecretRecord } from './secrets.ts';
import {
  townStep,
  type TownChapter,
  type TownFacts,
  type TownStep,
  type TownStoryProgress,
} from './townStory.ts';

export const SECRET_TALE_NAME = '쉬어 가는 자리';
export const SECRET_TALE_TITLE = '쉬어 가는 사람';
/** 다 들으면 다섯 주민 친밀도 */
export const SECRET_TALE_POINTS = 20;
/** 끝 장에서 모락이 떠 주는 것 */
export const SECRET_TALE_GIFT = { itemId: 'pumpkin_soup', quantity: 3 } as const;
/** 끝 장: 식당에 불이 켜진 저녁 */
export const SECRET_TALE_EVENING = [17, 21] as const;

const evening = (f: TownFacts) =>
  f.hour >= SECRET_TALE_EVENING[0] && f.hour < SECRET_TALE_EVENING[1];

export const SECRET_TALE_CHAPTERS: readonly TownChapter[] = [
  {
    title: '맨 위의 둥근 돌',
    who: 'solip',
    line: '숲 구석 돌탑을 보셨군요! 선생님 수첩에도 그려져 있어요. "납작한 돌부터 쌓고, 맨 위에는 꼭 둥근 돌. 쉬어 가라는 뜻이라더라." 누가 그랬는지는 안 적혀 있네요. 배 이야기라면 물결 씨가 알지도 몰라요.',
    todo: '약초꾼 솔잎에게 숲에서 본 돌탑 이야기를 해 봐요.',
    notice: '돌탑을 쌓은 사람은 맨 위에 늘 둥근 돌을 올렸대요. 배 이야기는 어부 물결에게 물어봐요.',
  },
  {
    title: '노 한 짝',
    who: 'mulgyeol',
    line: '노가 한 짝뿐인 배요? 잠깐만요, 우리 창고에 짝 없는 노가 하나 있어요! 할머니가 절대 버리지 말랬거든요. 멀리 안 가기로 한 사람이 맡기고 갔대요. 봐요, 손잡이에 작은 국자가 새겨져 있어요.',
    todo: '어부 물결에게 노가 한 짝뿐인 나룻배 이야기를 해 봐요.',
    notice: '물결네 창고에 나머지 노 한 짝이 있었어요! 손잡이에는 작은 국자가 새겨져 있어요.',
  },
  {
    title: '조개껍데기 외상값',
    who: 'bori',
    line: '좋았던 날마다 조개껍데기를요? 어, 우리 빵집 옛 외상 장부에 이런 줄이 있어요! "오늘은 좋은 날이라며 빵을 둘 사 감. 하나는 다음에 올 사람 몫이라 함. 값은 조개껍데기 하나." 이상한 손님이라고만 생각했는데…!',
    todo: '빵집 보리에게 조개껍데기를 모은 유리병 이야기를 해 봐요.',
    notice:
      '그 사람은 빵을 살 때도 다음 사람 몫을 챙겼대요. 바람개비 이야기는 바람 부는 날 등대지기 너울에게 물어봐요.',
  },
  {
    title: '돌아온 배',
    who: 'neoul',
    ok: (f) => f.weather === 'wind',
    hint: () => '언덕 바람개비요? 그 이야기는 바람 부는 날에 할게요. 도는 걸 보면서 해야 하거든요.',
    line: '봐요, 잘 돌죠. 옛 등대 일지에 이렇게 적혀 있어요. "떠난 배가 사흘 만에 돌아옴. 언덕 등불이 보여서 돌렸다고 함. 바람개비를 꽂고 내려가 국을 끓이기 시작함." …국이래요. 이제 누군지 알 것 같죠?',
    todo: '바람 부는 날 등대지기 너울에게 가요.',
    notice: `떠났던 사람은 언덕 등불을 보고 돌아와 국을 끓였대요. 저녁(${SECRET_TALE_EVENING[0]}~${SECRET_TALE_EVENING[1]}시)에 식당 주인 모락에게 가요.`,
  },
  {
    title: '다음 사람 몫',
    who: 'morak',
    ok: evening,
    hint: () => '그 쪽지 이야기라면 앉아서 해야 해요. 저녁에 불 올려 둘 테니 그때 와요.',
    line: '네, 우리 첫 주인 할머니예요. 길을 잃고 들어온 숲에서 하룻밤 쉬었고, 떠났다가, 돌아와서 이 식당을 여셨어요. 장부 첫 장에 이렇게 적혀 있어요. "쪽지를 다 찾은 사람이 오면 국부터 떠 줄 것." 오래 기다린 국이에요. 자, 앉아요.',
    todo: `저녁(${SECRET_TALE_EVENING[0]}~${SECRET_TALE_EVENING[1]}시)에 식당 주인 모락에게 가요 (가방 한 칸 비우기).`,
    notice: '쪽지를 남긴 사람은 식당 첫 주인 할머니였어요. 쉬어 갈 자리가 하나 더 생겼어요.',
  },
];

/** 쪽지 넷을 다 찾았으면 그날부터 (뒤의 장은 앞 장 다음 날부터) */
export const secretTaleStep = (
  secrets: SecretRecord | undefined,
  p: TownStoryProgress | undefined,
  residentId: string,
  day: number,
  f: TownFacts,
): TownStep =>
  secretsDone(secrets) ? townStep(p, residentId, day, f, SECRET_TALE_CHAPTERS) : null;

export const secretTaleDone = (p: TownStoryProgress | undefined) =>
  (p?.ch ?? 0) >= SECRET_TALE_CHAPTERS.length;
