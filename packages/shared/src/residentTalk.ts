// 주민 대화 (docs/GAME_DATA.md 19장): 그날의 일에 맞는 말 + 하트 1~5마다 한 번씩 고르기 대화.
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
import { josa } from './josa.ts';
import { palAfterLine } from './residentPal.ts';
import { HELPED_WITH } from './residentNews.ts';
import type { Weather } from './weather.ts';
import type { SkyEvent } from './sky.ts';

export interface TalkContext {
  /** 오늘 이 주민의 부탁을 들어줌 */
  helpedToday: boolean;
  /** 오늘 들어준 부탁의 물건 (달걀·우유·양털이면 그 말 — residentNews.ts HELPED_WITH) */
  helpedItem?: string;
  festivalActive: boolean;
  /** 진행 중인 마을 의뢰 이름 */
  projectName?: string;
  /** 플레이어 칭호가 이 주민 분야 (titleOf와 같은 숙련도) */
  sameField: boolean;
  /** 게임 시각 (시) — 있으면 시간대 말도 섞임 */
  hour?: number;
  /** 오늘 하늘 일 (무지개·안개, sky.ts) */
  sky?: SkyEvent | string;
  /** 오늘이 이 주민 생일이고 아직 생일 선물을 안 받음 */
  birthday?: boolean;
  /** 오늘 생일인 다른 주민 이름 (광장 생일 잔치 이야기) */
  partyFor?: string;
  /** 저녁(한국 시간 18시~): 내일 귀해질 이 주민 분야 물건 이야기 (market.ts marketHintLine) */
  marketHint?: string;
  /** 손재주 좋은 너울: 내 집 공사·저금통 이야기 (houseLevel.ts carpenterLine) */
  houseTalk?: string;
  /** 내 꽃병에 이 주민이 좋아하는 색 꽃이 싱싱함 (flowerBreed.ts favVaseLine) */
  vaseTalk?: string;
  /** 광장 첫 등불 나무 이야기 (lanternTree.ts lanternTreeLine) */
  treeTalk?: string;
  /** 이 주민 별자리를 본 뒤의 별 이야기 (residentStars.ts residentStarTalk) */
  starTalk?: string;
  /** 등대 복구 뒤 등대 이야기 (lighthouseTalk.ts) */
  lightTalk?: string;
  /** 내 닭장·외양간·온실… 이야기 (residentNews.ts newsTalk) */
  newsTalk?: string;
  /** 바닷가 모닥불 저녁 모임 중 (residentSchedule.ts campfireEvening) */
  campfire?: boolean;
  /** 비 오는 저녁 잡화점 처마 모임 중 (residentSchedule.ts eavesEvening) */
  eaves?: boolean;
  /** 비 오는 낮 우산 산책 중 (rainWalk.ts — 산책 자리 가까이에 있을 때) */
  rainWalk?: boolean;
  /** 눈 오는 아침 광장 눈 쓸기 중 (snowSweep.ts — 광장 가까이에 있을 때) */
  sweep?: boolean;
  /** 계절 축제 날 이 주민의 말 (festStories.ts festTalkLine — 첫날·가운데·마지막 날·다 참) */
  festLine?: string;
  /** 광장 등불나무 밤마실 자리에 와 있음 (leafLantern.ts treeGatherLine — 잎등 밤 말 포함) */
  treeGather?: string;
  /** 계절 소풍 돗자리 자리에 와 있음 (picnic.ts picnicLine) */
  picnic?: string;
}

interface Topics {
  helped: string;
  festival: string;
  project: (name: string) => string;
  title: string;
  /** 다른 주민 생일 잔치 날 */
  party: (name: string) => string;
  /** 바닷가 모닥불에 앉아 있을 때 */
  campfire: string;
  /** 비·눈 오는 저녁 처마 모임 */
  eaves: string;
  /** 모닥불·처마 모임 둘째 말 (시마다 번갈아 — 같은 말이 덜 반복되게) */
  campfire2?: string;
  eaves2?: string;
  /** 우산 산책 중 말 (산책하는 주민만) */
  rainWalk?: string;
  /** 눈 쓸기 이야기 (snowSweep.ts SNOW_SWEEPER만) */
  sweep?: string;
  /** 우산 산책을 함께 걷자고 할 때·다 걸었을 때 (rainWalk.ts RAIN_WALKERS만) */
  walkAsk?: string;
  walkThanks?: string;
}

export const RESIDENT_TOPICS: Record<string, Topics> = {
  solip: {
    helped: '아까 가져다준 채집물, 정말 잘 쓰고 있어요. 고마워요!',
    festival: '축제 날엔 숲에서 꽃을 따다 머리에 꽂고 가요.',
    project: (n) => `"${n}" 말이에요, 저도 숲에서 조금씩 보태고 있어요.`,
    title: '숲의 친구라니… 저보다 숲을 더 잘 아는 것 같아요.',
    party: (n) => `오늘 ${n}의 생일이라 광장에 들꽃을 한 아름 꽂아 뒀어요. 보셨어요?`,
    campfire: '마른 솔잎을 한 줌 넣으면 불 냄새가 좋아져요. 숲 냄새가 나죠?',
    eaves: '비 오는 날 숲은 이끼 냄새가 진해요. 내일 아침엔 버섯이 쑥쑥 올라올 거예요.',
    campfire2: '불 앞에 앉으면 숲에서 들은 소리가 하나씩 떠올라요. 오늘은 딱따구리였어요.',
    eaves2: '처마 끝에서 떨어지는 소리를 듣다 보면 마음이 차분해져요. 숲도 지금 쉬고 있을 거예요.',
    rainWalk: '우산 쓰고 한 바퀴 도는 중이에요. 웅덩이마다 하늘이 하나씩 들어 있어요.',
    walkAsk: '다음 웅덩이까지 같이 걸을래요? 가는 길에 비 맞은 이끼가 예뻐요.',
    walkThanks: '같이 걸으니 금방이네요. 우산 두 개가 나란히 가는 게 좋았어요.',
  },
  mulgyeol: {
    helped: '오늘 준 물고기, 손질하면서 계속 웃음이 나더라고요.',
    festival: '축제엔 제일 반짝이는 물고기를 내 볼 생각이에요.',
    project: (n) => `"${n}"${josa(n, '이')} 끝나면 바다에서 보는 마을이 또 달라지겠죠.`,
    title: '바다의 친구가 왔네요! 오늘 물때 좀 봐 줄래요?',
    party: (n) => `${n}의 생일이에요! 광장 잔치에 생선구이 한 접시 올려놨어요.`,
    campfire: '하루 종일 물 위에 있다가 불 앞에 앉으면 손이 녹아요. 생선 하나 구워 볼래요?',
    eaves: '비 오는 저녁엔 물고기가 수면 가까이 올라와요. 그래도 오늘은 처마 밑이 좋네요.',
    campfire2: '파도 소리랑 장작 소리가 번갈아 나요. 바다도 불을 쬐러 온 것 같아요.',
    eaves2: '날이 개면 바로 나가 보려고요. 궂은 날 다음 첫 입질이 제일 세거든요.',
  },
  bori: {
    helped: '덕분에 오늘 빵 반죽이 아주 잘 부풀었어요!',
    festival: '축제 날엔 빵을 평소의 두 배로 구워요. 냄새 맡으러 와요.',
    project: (n) => `"${n}" 기여하러 가는 길이에요? 빵 하나 들고 가요.`,
    title: '섬의 농부님! 올해 밭도 잘 부탁해요. 감자빵 재료는 늘 모자라거든요.',
    party: (n) => `광장 케이크 제가 구웠어요! 오늘 ${n}의 생일이거든요. 한 조각 어때요?`,
    campfire: '빵 굽는 불이랑 모닥불은 냄새가 달라요. 감자 하나 묻어 두면 딱 좋아요.',
    eaves: '빗소리 들으며 끓인 보리차가 제일 구수해요. 한 잔 따라 줄까요?',
    campfire2: '구운 감자 껍질 벗기다 손 데지 마요. 후후 불어서 먹어요!',
    eaves2: '처마 밑에 모이니까 꼭 빵집 앞 줄 같아요. 다들 따뜻한 데를 좋아하죠.',
  },
  morak: {
    helped: '아까 그 재료로 만든 요리, 손님들이 다 비웠어요.',
    festival: '축제 음식 냄새가 광장까지 퍼지면 그게 제 자랑이에요.',
    project: (n) => `"${n}" 다 되면 식당에서 잔치 한번 해야겠어요.`,
    title: '섬의 요리사가 오셨다! 비법 하나만 알려 줘요.',
    party: (n) => `오늘은 ${n}의 생일! 잔치 음식은 역시 제 몫이죠. 광장에 들러요.`,
    campfire: '불 앞에선 아무 요리나 다 맛있어요. 비법은 기다리는 거예요.',
    eaves: '이런 날엔 뜨끈한 국물이 당기죠. 식당 문 닫고 여기서 비 구경 중이에요.',
    campfire2: '장작 쌓는 것도 국 끓이는 거랑 비슷해요. 서두르면 불이 금방 죽어요.',
    eaves2: '처마 밑에서 내일 메뉴 정하는 중이에요. 국물이냐, 전이냐… 같이 골라 줄래요?',
    rainWalk: '빗길 산책하면 입맛이 돌아요. 저녁엔 뭘 끓일지 걸으면서 정하는 중이에요.',
    sweep: '아침 손님들 미끄러지지 말라고 광장 눈을 쓸어 둬요. 다 쓸고 나면 뜨끈한 국 한 그릇이죠.',
    walkAsk: '다음 자리까지 같이 걸어요. 걸으면서 저녁 국거리 이야기 좀 들어 줘요.',
    walkThanks: '덕분에 국거리를 정했어요. 버섯 듬뿍 넣고 끓일게요. 고마워요!',
  },
  neoul: {
    helped: '가져다준 재료로 등대 창틀을 고쳤어요. 오늘 밤 불빛이 더 환할 거예요.',
    festival: '축제 날 밤엔 등대 불을 한 번 더 깜빡여요. 마을에 보내는 인사예요.',
    project: (n) => `"${n}" 소식, 등대 위에서도 다 보여요. 힘내요!`,
    title: '숲의 친구시군요. 좋은 나무 고르는 법 좀 알려 줘요. 등대 계단을 고쳐야 하거든요.',
    party: (n) => `${n}의 생일이라 광장에 깃발 줄을 걸었어요. 등대에서 쓰던 거예요.`,
    campfire: '여기서 보면 등대 불빛이 바다에 길게 비쳐요. 제가 켠 불이에요.',
    eaves: '비 오는 밤엔 등대 불을 더 오래 켜 둬요. 배들이 길을 잃지 않게요.',
    campfire2: '모닥불도 작은 등대예요. 여기 앉은 사람들, 다 이 불빛 보고 모였잖아요.',
    eaves2: '처마 밑에서 보는 등대도 괜찮네요. 제가 없어도 잘 돌아가요. 대견해요.',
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
  // 축제 날과 겹친 생일·잔치 날에는 시마다 축제 말과 번갈아 (축제 첫날 말이 묻히지 않게)
  const festTurn = !!ctx.festLine && (ctx.hour ?? 0) % 2 === 1;
  if (ctx.birthday) return festTurn ? ctx.festLine! : def.birthdayLine;
  const t = RESIDENT_TOPICS[def.id];
  if (!t) return residentLine(def, bond, day, season, weather, ctx.hour, ctx.sky);
  if (ctx.helpedToday) return HELPED_WITH[ctx.helpedItem ?? ''] ?? t.helped;
  // 다른 주민 생일이면 그날은 잔치 이야기
  // 잔치 날 홀수 시엔 축제 말을 바로 (저녁 시세 단서가 있어도 축제 첫날 말이 묻히지 않게)
  if (ctx.partyFor) return festTurn ? ctx.festLine! : t.party(ctx.partyFor);
  // 모임 둘째 말: 날짜·두 시마다 번갈아 (시세 단서는 짝수 시에만 비켜 주므로 두 시 단위)
  const alt = (a: string, b?: string) =>
    b && (day + Math.floor((ctx.hour ?? 0) / 2)) % 2 === 1 ? b : a;
  // 모닥불 모임: 불 이야기 (시세 단서가 있는 저녁엔 시마다 번갈아)
  if (ctx.campfire && (!ctx.marketHint || (ctx.hour ?? 0) % 2 === 0))
    return alt(t.campfire, t.campfire2);
  // 처마 모임: 비 이야기 (시세 단서와 시마다 번갈아)
  if (ctx.eaves && (!ctx.marketHint || (ctx.hour ?? 0) % 2 === 0)) return alt(t.eaves, t.eaves2);
  // 등불나무 밤마실: 나무 이야기
  if (ctx.treeGather) return ctx.treeGather;
  if (ctx.picnic) return ctx.picnic;
  // 우산 산책: 산책 이야기 (시세 단서·축제가 있으면 시마다 번갈아)
  const walkBusy = ctx.marketHint || ctx.festivalActive;
  if (ctx.rainWalk && t.rainWalk && (!walkBusy || (ctx.hour ?? 0) % 2 === 0)) return t.rainWalk;
  if (ctx.rainWalk && ctx.festivalActive && !ctx.marketHint) return t.festival;
  // 눈 쓸기: 쓸기 이야기 (축제가 있으면 시마다 번갈아 — 아침이라 시세 단서는 없음)
  if (ctx.sweep && t.sweep && (!ctx.festivalActive || (ctx.hour ?? 0) % 2 === 0)) return t.sweep;
  if (ctx.sweep && t.sweep && ctx.festivalActive) return t.festival;
  // 계절 축제 날엔 매일 축제 이야기 (저녁 시세 단서와는 시마다 번갈아)
  if (ctx.festLine && (!ctx.marketHint || (ctx.hour ?? 0) % 2 === 0)) return ctx.festLine;
  // 저녁엔 내일 시세 단서 (보리 작물·물결 물고기·솔잎 채집물)
  if (ctx.marketHint) return ctx.marketHint;
  // 손재주 좋은 너울: 내 집 공사 이야기 (목공방 목수를 돕는 일꾼)
  if (ctx.houseTalk) return ctx.houseTalk;
  // 내 꽃병의 좋아하는 색 꽃 소문: 이틀에 하루 (다른 이야깃거리와 번갈아)
  if (ctx.vaseTalk && (day + def.id.length) % 2 === 1) return ctx.vaseTalk;
  const extra: string[] = [];
  if (ctx.festivalActive) extra.push(t.festival);
  if (ctx.projectName) extra.push(t.project(ctx.projectName));
  if (ctx.sameField) extra.push(t.title);
  if (ctx.treeTalk) extra.push(ctx.treeTalk);
  if (ctx.starTalk) extra.push(ctx.starTalk);
  if (ctx.lightTalk) extra.push(ctx.lightTalk);
  if (ctx.newsTalk) extra.push(ctx.newsTalk);
  // 이야깃거리가 있으면 이틀에 하루쯤 그 이야기 (같은 날엔 같은 말).
  // 이틀에 하루라 날짜 그대로 나누면 짝수 번째(또는 홀수 번째)만 나와서, 두 날씩 셈
  if (extra.length && (day + def.id.length) % 2 === 0)
    return extra[Math.floor(day / 2) % extra.length]!;
  // 단짝 이웃이면 지난 약속의 말은 다녀온 뒤의 말로 (residentPal.ts)
  return palAfterLine(
    def.id,
    bond,
    residentLine(def, bond, day, season, weather, ctx.hour, ctx.sky),
  );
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

/** 주민마다 하트 1~5 대화 (1 처음 알아 가기 · 3 속마음 · 5 가장 친한 사이) */
export const RESIDENT_CHATS: Record<string, Record<number, ResidentChat>> = {
  solip: {
    1: {
      question: '처음 숲에 왔을 때 뭐가 제일 신기했어요?',
      options: [
        opt('발밑에 숨어 있는 작은 것들이요', '그쵸? 숲은 고개를 숙여야 보이는 게 많아요.', true),
        opt('키 큰 나무들이요', '저 나무들, 저보다 훨씬 오래 여기 있었대요.'),
        opt('길이 다 비슷해 보이는 거요', '하하, 처음엔 다 그래요. 이끼 쪽이 북쪽이에요.'),
      ],
    },
    2: {
      question: '숲에서 제일 좋아하는 소리가 뭐예요?',
      options: [
        opt('바람에 잎이 스치는 소리', '저도요! 그 소리를 들으면 걸음이 느려져요.', true),
        opt('새가 우는 소리', '아침 숲의 새소리, 정말 부지런하죠.'),
        opt('발밑에서 가지가 부러지는 소리', '하하, 그건 제가 자주 내는 소리예요.'),
      ],
    },
    3: {
      question: '가끔은 숲에 혼자 있는 게 외롭기도 해요. 당신은 혼자 있는 시간 좋아해요?',
      options: [
        opt(
          '좋아해요. 그래도 같이 걷는 날도 좋아요.',
          '…그 말 들으니 마음이 놓여요. 다음엔 같이 걸어요.',
          true,
        ),
        opt('저는 사람 많은 게 좋아요', '그럼 광장에서 만나요. 저도 가끔은 북적이고 싶거든요.'),
        opt('외로우면 저를 불러요', '정말요? 그럼 진짜로 부를 거예요.'),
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
    5: {
      question: '제 약초 수첩, 당신한테 맡겨도 될까요? 제가 아는 숲이 다 적혀 있어요.',
      options: [
        opt(
          '소중히 간직할게요. 같이 채워 가요.',
          '고마워요. 이제 이 수첩은 우리 둘의 숲이에요.',
          true,
        ),
        opt('제가 받아도 되는 걸까요?', '당신이니까 주는 거예요. 망설이지 마요.'),
        opt('저도 제 걸 하나 적어 넣을게요', '좋아요! 당신이 찾은 자리, 제일 앞장에 적어 줘요.'),
      ],
    },
  },
  mulgyeol: {
    1: {
      question: '바다랑 연못, 어디가 더 좋아요?',
      options: [
        opt(
          '둘 다요. 그날 기분에 따라 달라요.',
          '역시 아는 사람이네요. 물도 기분이 매일 달라요.',
          true,
        ),
        opt('넓은 바다요', '파도 소리 들으면 마음이 확 트이죠.'),
        opt('조용한 연못이요', '연못은 생각하기 좋은 곳이에요.'),
      ],
    },
    2: {
      question: '낚시할 때 무슨 생각 해요?',
      options: [
        opt('아무 생각 안 해요. 그게 좋아요.', '맞아요, 찌만 보는 시간이 제일 맑아요.', true),
        opt('오늘 저녁 메뉴요', '하하, 잡히면 생선구이, 안 잡히면 해초국이죠.'),
        opt('큰 물고기 잡는 상상이요', '그 상상이 있어야 또 던지게 돼요.'),
      ],
    },
    3: {
      question: '사실 한 번 큰 파도에 배를 잃은 적이 있어요. 그래도 바다가 좋은 건 이상하죠?',
      options: [
        opt('그만큼 바다를 사랑하는 거예요', '…맞아요. 무서워도 좋은 건 좋은 거더라고요.', true),
        opt('다치지 않아서 다행이에요', '고마워요. 그날 이후로 등대 불빛이 제일 반가워요.'),
        opt('다음 배는 더 튼튼하게 만들어요', '그럼요! 이번엔 돛도 두 개 달 거예요.'),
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
    5: {
      question: '새 배 이름을 "파도소리호"로 하려고요. 할머니가 좋아하던 소리거든요. 어때요?',
      options: [
        opt('파도 소리를 싣고 다니는 배네요', '맞아요! 들을 때마다 오늘이 생각날 거예요.', true),
        opt(
          '등대가 들어간 이름도 좋겠어요',
          '그것도 좋네요. 대신 뱃머리에 작은 등을 달게요. 등대를 닮게요.',
        ),
        opt(
          '물결호는 어때요?',
          '하하, 제 이름이요? 쑥스러워요. 그래도 고마워요, 마음에 담아 둘게요.',
        ),
      ],
    },
  },
  bori: {
    1: {
      question: '아침은 꼭 먹는 편이에요?',
      options: [
        opt('네, 하루의 시작이니까요', '훌륭해요! 내일 아침엔 빵 냄새 따라 와요.', true),
        opt('바빠서 자주 거르는 편이에요', '안 돼요! 빵 한 조각이라도 들고 가요.'),
        opt('늦잠 자서 점심이 아침이에요', '하하, 그럼 점심에 갓 구운 걸로 챙겨 둘게요.'),
      ],
    },
    2: {
      question: '빵 중에 뭐가 제일 좋아요?',
      options: [
        opt('갓 구운 식빵이요', '그쵸! 겉은 바삭, 속은 폭신. 내일 하나 남겨 둘게요.', true),
        opt('달콤한 잼빵이요', '딸기잼 듬뿍 바른 거요? 다음에 꼭 만들게요.'),
        opt('빵보다 밥이요', '하하, 솔직해서 좋아요. 그래도 한 입만 먹어 봐요.'),
      ],
    },
    3: {
      question: '빵이 망가진 날엔 속상해서 혼자 다 먹어 버려요. 당신은 속상할 때 뭐 해요?',
      options: [
        opt(
          '맛있는 걸 먹어요. 보리 씨처럼요.',
          '하하! 우리 둘 다 먹보네요. 다음엔 같이 먹어요.',
          true,
        ),
        opt('밭에 나가서 흙을 만져요', '그거 좋네요. 저도 반죽 만지면 마음이 풀려요.'),
        opt('그냥 일찍 자요', '맞아요, 자고 나면 내일 빵은 또 잘 부풀 거예요.'),
      ],
    },
    4: {
      question:
        '새 빵 이름을 "섬 아침빵"으로 하려고요. 아침마다 바다 냄새가 나는 빵이거든요. 어때요?',
      options: [
        opt('이름만 들어도 배고파져요', '그쵸? 매일 아침 이 이름으로 구울게요!', true),
        opt(
          '보리빵도 귀여울 것 같아요',
          '제 이름이요? 부끄러워요! 그 이름은 나중에 작은 빵에 붙여 볼게요.',
        ),
        opt('구름빵처럼 폭신한 이름은요?', '귀여워요! 다음 빵 이름으로 적어 둘게요.'),
      ],
    },
    5: {
      question: '나중에 섬에 빵 축제를 열고 싶어요. 같이 준비해 줄래요?',
      options: [
        opt(
          '물론이죠. 재료는 제 밭에서 키울게요.',
          '최고의 짝꿍이에요! 첫 빵은 당신 밭 채소로 구울게요.',
          true,
        ),
        opt('저는 시식 담당 할게요', '하하, 제일 중요한 자리예요. 맡겨요!'),
        opt('포스터를 그려 볼게요', '와, 마을 게시판에 크게 붙여요!'),
      ],
    },
  },
  morak: {
    1: {
      question: '오늘 뭐 먹었어요? 솔직하게요.',
      options: [
        opt('아직 제대로 못 먹었어요', '그럴 줄 알았어요. 다음엔 식당에 먼저 들러요.', true),
        opt('직접 해 먹었어요', '오, 요리하는 사람이네요! 다음에 실력 좀 봐야겠어요.'),
        opt('산딸기 몇 개요', '그건 간식이에요. 밥을 먹어요, 밥을!'),
      ],
    },
    2: {
      question: '요리할 때 제일 중요한 게 뭐라고 생각해요?',
      options: [
        opt('먹을 사람 생각하는 마음이요', '역시! 그게 제일 좋은 양념이에요.', true),
        opt('좋은 재료요', '맞아요, 그래서 장터에 제일 먼저 가요.'),
        opt('불 조절이요', '오, 뭘 좀 아시네요. 센 불은 성격이 급하거든요.'),
      ],
    },
    3: {
      question: '사실 저, 처음엔 요리를 정말 못했어요. 믿겨요?',
      options: [
        opt('지금 맛을 보면 노력한 게 느껴져요', '…그 말이 제일 듣고 싶었어요. 고마워요.', true),
        opt('전혀 안 믿겨요', '하하, 냄비 세 개를 태우고 나서야 지금이 됐어요.'),
        opt('어떻게 잘하게 됐어요?', '매일 한 그릇씩, 먹어 줄 사람을 생각하면서요.'),
      ],
    },
    4: {
      question: '식당에 당신 이름을 딴 메뉴를 하나 만들고 싶은데, 어떤 맛이 좋아요?',
      options: [
        opt('따뜻하고 순한 국물 맛이요', '비 오는 날 생각나는 그 맛으로 만들게요.', true),
        opt('맵고 화끈한 맛이요', '좋아요, 대신 물 한 컵은 꼭 같이 드릴게요.'),
        opt('달콤한 디저트요', '식당 첫 디저트네요! 보리 씨한테 빵 좀 빌려야겠어요.'),
      ],
    },
    5: {
      question: '제 비법 육수 만드는 법, 당신한테 알려 줘도 될까요? 아무한테도 안 알려 준 거예요.',
      options: [
        opt('영광이에요. 소중히 배울게요.', '좋아요. 첫 번째 비밀은… 서두르지 않는 거예요.', true),
        opt('제가 따라 할 수 있을까요?', '할 수 있어요. 제가 옆에서 볼게요.'),
        opt('대신 저도 비밀 하나 알려 줄게요', '하하, 거래 성립! 기대할게요.'),
      ],
    },
  },
  neoul: {
    1: {
      question: '바다 좋아해요? 아니면 조금 무서워요?',
      options: [
        opt('보고 있으면 마음이 편해져요', '저도요. 그래서 평생 바다 옆에 살아요.', true),
        opt('조금 무서워요', '괜찮아요. 무서운 걸 아는 사람이 바다를 더 조심하거든요.'),
        opt('물고기 잡는 곳이요!', '하하, 물결 씨랑 잘 맞겠네요.'),
      ],
    },
    2: {
      question: '밤에 길을 잃으면 뭘 보고 찾아와요?',
      options: [
        opt('불빛이요', '맞아요. 그래서 등대 불은 절대 꺼지면 안 돼요.', true),
        opt('별자리요', '오, 옛 뱃사람 같네요. 북쪽 별은 늘 같은 자리에 있죠.'),
        opt('그냥 감으로요', '하하, 그러다 바다에 빠져요. 불빛을 봐요, 불빛을.'),
      ],
    },
    3: {
      question: '등대지기는 꽤 외로운 일이에요. 그래도 제가 왜 계속하는지 알아요?',
      options: [
        opt('누군가 무사히 돌아오니까요', '…맞아요. 그거 하나면 충분하더라고요.', true),
        opt('바다가 좋아서요?', '그것도 있죠. 더 큰 이유는… 다음에 말해 줄게요.'),
        opt('혼자가 편해서요?', '하하, 처음엔 그랬는데 요즘은 사람 얼굴이 반가워요.'),
      ],
    },
    4: {
      question: '등대 불빛 색을 하나 바꿀 수 있다면 무슨 색이 좋겠어요?',
      options: [
        opt('지금처럼 따뜻한 노란빛이요', '역시 그렇죠? 집에 돌아오는 색이니까요.', true),
        opt('바다 같은 파란빛이요', '멋지지만 바다에 묻혀서 배가 못 찾을지도 몰라요.'),
        opt('무지개색이요', '하하, 축제 날 하루만 해 볼까요?'),
      ],
    },
    5: {
      question: '제가 나중에 쉬게 되면… 등대 불을 같이 켜 줄 사람이 필요해요. 가끔 와 줄래요?',
      options: [
        opt(
          '언제든지요. 불 켜는 법 알려 주세요.',
          '고마워요. 첫 번째는… 해가 지기 전에 유리를 닦는 거예요.',
          true,
        ),
        opt('제가 잘할 수 있을까요?', '할 수 있어요. 바다를 아끼는 마음이면 돼요.'),
        opt('쉬는 건 아직 멀었잖아요', '하하, 그렇죠? 그래도 함께라면 든든해요.'),
      ],
    },
  },
};

/** 고르기 대화가 남은 주민은 이만큼(칸) 떨어져서도 부를 수 있음 — 화면에서 주민이 걸어와 이야기를 꺼냄 */
export const HEART_CALL_RANGE = 6;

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
