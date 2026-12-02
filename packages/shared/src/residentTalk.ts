// 주민 대화 (docs/GAME_DATA.md 19장): 그날의 일에 맞는 말 + 하트 2·4에서 한 번씩 고르기 대화.
// - 오늘 그 주민의 부탁을 들어줬으면 먼저 고마워함
// - 축제 중·마을 의뢰 진행 중·그 분야 Lv10 칭호가 있으면 가끔 그 이야기 (같은 날엔 같은 말)
// - 고르기 대화: 질문 하나에 대답 셋. 마음에 드는 대답은 친밀도 +15, 나머지도 +5 (나쁜 대답은 없음)
import {
  CHAT_HEARTS,
  residentHearts,
  residentLine,
  type ResidentBond,
  type ResidentDef,
} from './residents.ts';
import type { Season } from './gameClock.ts';
import type { Weather } from './weather.ts';

export interface TalkContext {
  /** 오늘 이 주민의 부탁을 들어줌 */
  helpedToday: boolean;
  festivalActive: boolean;
  /** 진행 중인 마을 의뢰 이름 */
  projectName?: string;
  /** 플레이어 칭호가 이 주민 분야 (titleOf와 같은 숙련도) */
  sameField: boolean;
}

interface Topics {
  helped: string;
  festival: string;
  project: (name: string) => string;
  title: string;
}

export const RESIDENT_TOPICS: Record<string, Topics> = {
  solip: {
    helped: '아까 가져다준 채집물, 정말 잘 쓰고 있어요. 고마워요!',
    festival: '축제 날엔 숲에서 꽃을 따다 머리에 꽂고 가요.',
    project: (n) => `"${n}" 말이에요, 저도 숲에서 조금씩 보태고 있어요.`,
    title: '숲의 친구라니… 저보다 숲을 더 잘 아는 것 같아요.',
  },
  mulgyeol: {
    helped: '오늘 준 물고기, 손질하면서 계속 웃음이 나더라고요.',
    festival: '축제엔 제일 반짝이는 물고기를 내 볼 생각이에요.',
    project: (n) => `"${n}"이 끝나면 바다에서 보는 마을이 또 달라지겠죠.`,
    title: '바다의 친구가 왔네요! 오늘 물때 좀 봐 줄래요?',
  },
  bori: {
    helped: '덕분에 오늘 빵 반죽이 아주 잘 부풀었어요!',
    festival: '축제 날엔 빵을 평소의 두 배로 구워요. 냄새 맡으러 와요.',
    project: (n) => `"${n}" 기여하러 가는 길이에요? 빵 하나 들고 가요.`,
    title: '섬의 농부님! 올해 밀 농사도 부탁해요.',
  },
  morak: {
    helped: '아까 그 재료로 만든 요리, 손님들이 다 비웠어요.',
    festival: '축제 음식 냄새가 광장까지 퍼지면 그게 제 자랑이에요.',
    project: (n) => `"${n}" 다 되면 식당에서 잔치 한번 해야겠어요.`,
    title: '섬의 요리사가 오셨다! 비법 하나만 알려 줘요.',
  },
};

/** 오늘 할 말: 부탁을 들어줬으면 고맙다는 말, 아니면 그날 정해지는 말 (축제·의뢰·칭호 이야기도 섞임) */
export function residentLineFor(
  def: ResidentDef,
  bond: ResidentBond | undefined,
  day: number,
  season: Season,
  weather: Weather,
  ctx: TalkContext,
): string {
  const t = RESIDENT_TOPICS[def.id];
  if (!t) return residentLine(def, bond, day, season, weather);
  if (ctx.helpedToday) return t.helped;
  const extra: string[] = [];
  if (ctx.festivalActive) extra.push(t.festival);
  if (ctx.projectName) extra.push(t.project(ctx.projectName));
  if (ctx.sameField) extra.push(t.title);
  // 이야깃거리가 있으면 이틀에 하루쯤 그 이야기 (같은 날엔 같은 말)
  if (extra.length && (day + def.id.length) % 2 === 0) return extra[day % extra.length]!;
  return residentLine(def, bond, day, season, weather);
}

export interface ResidentChat {
  question: string;
  options: readonly { text: string; reply: string; points: number }[];
}

export const CHAT_BEST_POINTS = 15;
export const CHAT_POINTS = 5;

const opt = (text: string, reply: string, best = false) => ({
  text,
  reply,
  points: best ? CHAT_BEST_POINTS : CHAT_POINTS,
});

/** 주민마다 하트 2·4 대화 */
export const RESIDENT_CHATS: Record<string, Record<number, ResidentChat>> = {
  solip: {
    2: {
      question: '숲에서 제일 좋아하는 소리가 뭐예요?',
      options: [
        opt('바람에 잎이 스치는 소리', '저도요! 그 소리를 들으면 걸음이 느려져요.', true),
        opt('새가 우는 소리', '아침 숲의 새소리, 정말 부지런하죠.'),
        opt('발밑에서 가지가 부러지는 소리', '하하, 그건 제가 자주 내는 소리예요.'),
      ],
    },
    4: {
      question: '제 비밀 채집 자리, 같이 가 볼래요? 아무한테도 말하면 안 돼요.',
      options: [
        opt('약속할게요. 둘만 아는 자리로 해요.', '좋아요. 다음 비 온 날 아침에 같이 가요.', true),
        opt('친구들이랑 같이 가도 돼요?', '음… 한 명까지만요. 숲이 놀라지 않게.'),
        opt('저는 길을 잘 잃어서요', '걱정 마요, 이끼가 길을 알려 줘요.'),
      ],
    },
  },
  mulgyeol: {
    2: {
      question: '낚시할 때 무슨 생각 해요?',
      options: [
        opt('아무 생각 안 해요. 그게 좋아요.', '맞아요, 찌만 보는 시간이 제일 맑아요.', true),
        opt('오늘 저녁 메뉴요', '하하, 잡히면 생선구이, 안 잡히면 해초국이죠.'),
        opt('큰 물고기 잡는 상상이요', '그 상상이 있어야 또 던지게 돼요.'),
      ],
    },
    4: {
      question: '언젠가 배를 만들어서 먼 바다에 나가 보고 싶어요. 이상한 꿈인가요?',
      options: [
        opt('하나도 안 이상해요. 꼭 나가요.', '…고마워요. 돌아오면 제일 먼저 보여 줄게요.', true),
        opt('저도 태워 줄 거죠?', '물론이죠. 미끼 담당으로요.'),
        opt('마을이 그리워지지 않을까요?', '그래서 꼭 돌아올 거예요. 여기 등대가 보이는 곳으로.'),
      ],
    },
  },
  bori: {
    2: {
      question: '빵 중에 뭐가 제일 좋아요?',
      options: [
        opt('갓 구운 식빵이요', '그쵸! 겉은 바삭, 속은 폭신. 내일 하나 남겨 둘게요.', true),
        opt('달콤한 잼빵이요', '딸기잼 듬뿍 바른 거요? 다음에 꼭 만들게요.'),
        opt('빵보다 밥이요', '하하, 솔직해서 좋아요. 그래도 한 입만 먹어 봐요.'),
      ],
    },
    4: {
      question: '새로운 빵을 만들고 있는데, 이름을 붙여 줄래요?',
      options: [
        opt('섬 아침빵', '섬 아침빵… 딱이에요! 매일 아침 이 이름으로 구울게요.', true),
        opt('보리빵', '제 이름이요? 부끄럽지만… 고마워요.'),
        opt('폭신폭신 구름빵', '귀여워요! 아이들이 좋아하겠어요.'),
      ],
    },
  },
  morak: {
    2: {
      question: '요리할 때 제일 중요한 게 뭐라고 생각해요?',
      options: [
        opt('먹을 사람 생각하는 마음이요', '역시! 그게 제일 좋은 양념이에요.', true),
        opt('좋은 재료요', '맞아요, 그래서 장터에 제일 먼저 가요.'),
        opt('불 조절이요', '오, 뭘 좀 아시네요. 센 불은 성격이 급하거든요.'),
      ],
    },
    4: {
      question: '식당에 당신 이름을 딴 메뉴를 하나 만들고 싶은데, 어떤 맛이 좋아요?',
      options: [
        opt('따뜻하고 순한 국물 맛이요', '비 오는 날 생각나는 그 맛으로 만들게요.', true),
        opt('맵고 화끈한 맛이요', '좋아요, 대신 물 한 컵은 꼭 같이 드릴게요.'),
        opt('달콤한 디저트요', '식당 첫 디저트네요! 보리한테 빵 좀 빌려야겠어요.'),
      ],
    },
  },
};

/** 지금 열 수 있는 고르기 대화 (하트가 닿았고 아직 안 한 것 중 낮은 것) */
export function pendingChat(
  residentId: string,
  bond: ResidentBond | undefined,
): { heart: number; chat: ResidentChat } | null {
  const hearts = residentHearts(bond?.points ?? 0);
  const done = bond?.chats ?? [];
  for (const heart of CHAT_HEARTS) {
    const chat = RESIDENT_CHATS[residentId]?.[heart];
    if (chat && hearts >= heart && !done.includes(heart)) return { heart, chat };
  }
  return null;
}
