// 가게 주인 심부름 이야기 (docs/GAME_DATA.md 12장): 마을 상점 가게 주인 여섯이 마을 주민에게 소식을 전해 달라고 부탁하는
// 세 장짜리 짧은 이야기. 가게 창에서 맡고 → 그 주민에게 말을 걸면 대답 → 가게로 돌아와 전하면 한 장이 끝남.
// 한 장은 하루(오전 6시 기준 requestDay)에 하나, 둘째 장은 그 주민 하트 1, 셋째 장은 하트 2부터.
// 한 장마다 그 주민 친밀도 +STORY_POINTS, 마지막 장에 작은 선물 하나 (골드 아님, 캐릭터마다 한 번).
// 진행은 주민 친밀도(Character.residents)의 errands에 가게 주인별로 저장 (DB 표 바뀜 없음)
import type { ShopKeeperId } from './shops.ts';
import { residentHearts, type ResidentBond, type ResidentBonds } from './residents.ts';

export interface StoryChapter {
  /** 가게 주인이 부탁하는 말 (가게 창) */
  ask: string;
  /** 지금 할 일 한 줄 (가게 창·알림) */
  carry: string;
  /** 주민에게 말을 걸면 하는 대답 */
  reply: string;
  /** 돌아와 전하면 가게 주인이 하는 말 */
  thanks: string;
}

export interface KeeperStory {
  keeper: ShopKeeperId;
  /** 주민 id (residents.ts) */
  resident: string;
  title: string;
  chapters: readonly [StoryChapter, StoryChapter, StoryChapter];
  /** 마지막 장을 마치면 받는 선물 (한 번) */
  gift: { itemId: string; quantity: number };
}

/** 한 장을 마칠 때 그 주민 친밀도 */
export const STORY_POINTS = 20;
/** 장마다 필요한 그 주민 하트 (첫 장은 누구나) */
export const STORY_MIN_HEARTS: readonly [number, number, number] = [0, 1, 2];

export const KEEPER_STORIES: readonly KeeperStory[] = [
  {
    keeper: 'produce',
    resident: 'solip',
    title: '숲가의 꽃밭',
    chapters: [
      {
        ask: '솔잎 씨가 숲가에 꽃밭을 만든대요. 들꽃 씨앗이 들어왔다고 전해 줄래요?',
        carry: '솔잎에게 들꽃 씨앗 소식 전하기',
        reply: '정말요? 내일 아침 일찍 들를게요. 고맙다고 전해 줘요!',
        thanks: '솔잎 씨가 기뻐했다니 다행이에요. 씨앗 한 줌 따로 남겨 둘게요.',
      },
      {
        ask: '솔잎 씨한테 물어봐 줄래요? 숲 그늘에서도 잘 크는 꽃이 뭔지요.',
        carry: '솔잎에게 그늘에서 크는 꽃 물어보기',
        reply: '이끼꽃이요! 축축한 그늘을 좋아해요. 씨앗 가게에 꼭 알려 줘요.',
        thanks: '이끼꽃이라… 그늘 좋아하는 꽃 씨앗도 들여 볼까 봐요.',
      },
      {
        ask: '솔잎 씨 꽃밭에 첫 꽃이 폈대요! 축하 인사 좀 대신 전해 줄래요?',
        carry: '솔잎에게 꽃밭 축하 인사 전하기',
        reply: '같이 키운 거나 마찬가지예요. 다음엔 꽃밭 구경하러 와요!',
        thanks: '마을에 꽃밭이 하나 늘었어요. 솔잎 씨가 보낸 이끼꽃, 당신 몫이에요.',
      },
    ],
    gift: { itemId: 'moss_bloom', quantity: 2 },
  },
  {
    keeper: 'fish',
    resident: 'mulgyeol',
    title: '오래된 낚싯대',
    chapters: [
      {
        ask: '물결 씨가 맡긴 낡은 낚싯대, 줄을 새로 감아 뒀어요. 찾아가라고 전해 줄래요?',
        carry: '물결에게 낚싯대 다 고쳤다고 전하기',
        reply: '벌써요? 할아버지 때부터 쓰던 건데… 이따 꼭 들를게요.',
        thanks: '물결 씨 들뜬 목소리가 여기까지 들리는 것 같네요.',
      },
      {
        ask: '물결 씨가 요즘 어디서 손맛을 보는지 궁금해요. 슬쩍 물어봐 줄래요?',
        carry: '물결에게 요즘 낚시 자리 물어보기',
        reply: '비밀인데… 비 오는 날 강 하류예요. 가게 주인한테만 알려 줘요.',
        thanks: '강 하류라… 비 오는 날 저도 한번 가 봐야겠어요. 쉿!',
      },
      {
        ask: '물결 씨가 그 낚싯대로 첫 고기를 낚았대요. 축하 쪽지 좀 전해 줄래요?',
        carry: '물결에게 축하 쪽지 전하기',
        reply: '할아버지 낚싯대가 아직 손맛을 기억하더라고요. 고맙다고 전해 줘요.',
        thanks: '물결 씨가 낚은 도미 한 마리, 당신 몫으로 남겨 뒀대요.',
      },
    ],
    gift: { itemId: 'sea_bream', quantity: 1 },
  },
  {
    keeper: 'grocer',
    resident: 'morak',
    title: '모락의 새 메뉴',
    chapters: [
      {
        ask: '모락 씨가 새 메뉴를 고민 중이래요. 버섯이 잔뜩 들어왔다고 전해 줄래요?',
        carry: '모락에게 버섯 들어온 소식 전하기',
        reply: '버섯이라니! 볶을까, 국을 끓일까… 행복한 고민이네요.',
        thanks: '모락 씨 고민이 길어지겠네요. 맛있는 쪽으로요.',
      },
      {
        ask: '모락 씨가 간을 어떻게 할지 정했대요. 무슨 맛인지 물어보고 와 줄래요?',
        carry: '모락에게 새 메뉴 맛 물어보기',
        reply: '살짝 짭짤하게, 끝에 참기름 한 방울! 먹거리 가게에 꼭 말해 줘요.',
        thanks: '참기름 한 방울… 역시 모락 씨예요. 받아 적어 둘게요.',
      },
      {
        ask: '모락 씨 새 메뉴가 다 됐대요. 잘 먹겠다고 인사 좀 대신 전해 줄래요?',
        carry: '모락에게 새 메뉴 인사 전하기',
        reply: '두 사람 덕분이에요. 버섯볶음, 제일 먼저 맛봐 줘요!',
        thanks: '모락 씨가 보낸 버섯볶음이에요. 따뜻할 때 먹어요.',
      },
    ],
    gift: { itemId: 'mushroom_saute', quantity: 1 },
  },
  {
    keeper: 'carpenter',
    resident: 'bori',
    title: '빵집 새 진열대',
    chapters: [
      {
        ask: '보리 씨가 빵 진열대가 좁대요. 크기 재러 가도 되는지 물어봐 줄래요?',
        carry: '보리에게 진열대 재러 가도 되는지 묻기',
        reply: '와, 정말요? 아침 빵 굽고 나면 언제든 좋아요!',
        thanks: '좋아요, 그럼 줄자 들고 가 볼게요.',
      },
      {
        ask: '보리 씨한테 물어봐 줄래요? 진열대는 밝은 나무가 좋은지, 짙은 나무가 좋은지요.',
        carry: '보리에게 진열대 나무 색 묻기',
        reply: '밝은 나무요! 갓 구운 빵 색이랑 잘 어울리거든요.',
        thanks: '밝은 나무라… 결 고운 걸로 골라 둘게요.',
      },
      {
        ask: '진열대를 다 짰어요. 보리 씨에게 오늘 들여놓는다고 전해 줄래요?',
        carry: '보리에게 진열대 들여놓는다고 전하기',
        reply: '빵들이 진열대에서 웃는 것 같아요! 고마운 마음 담아 잼 한 병 보낼게요.',
        thanks: '보리 씨가 보낸 딸기잼이에요. 같이 수고했으니 당신 거예요.',
      },
    ],
    gift: { itemId: 'berry_jam', quantity: 1 },
  },
  {
    keeper: 'smith',
    resident: 'neoul',
    title: '등대 등불 틀',
    chapters: [
      {
        ask: '너울 씨가 등대 등불 틀이 삐걱댄대요. 새 쇠 경첩을 만들어 뒀다고 전해 줄래요?',
        carry: '너울에게 새 경첩 소식 전하기',
        reply: '고마워라. 바닷바람에 쇠가 금방 녹슬어서요. 저녁에 들를게요.',
        thanks: '바닷바람은 쇠한테 짓궂다니까요. 녹 막는 기름도 챙겨 둬야겠어요.',
      },
      {
        ask: '너울 씨한테 등불 틀 크기 좀 물어봐 줄래요? 손가락 한 마디까지요.',
        carry: '너울에게 등불 틀 크기 묻기',
        reply: '가로 세 뼘, 세로 네 뼘! 손가락 한 마디는… 눈대중으로 부탁해요.',
        thanks: '세 뼘에 네 뼘이라… 한 마디는 제 눈썰미로 맞춰 볼게요.',
      },
      {
        ask: '새 등불 틀이 다 됐어요. 오늘 밤 불 켜 보라고 너울 씨에게 전해 줄래요?',
        carry: '너울에게 새 등불 틀 소식 전하기',
        reply: '오늘 밤 등대 불빛, 마을 쪽으로 한 번 더 비춰 볼게요. 고맙다고요!',
        thanks: '너울 씨가 쓰고 남은 구리 주괴를 돌려보냈어요. 당신이 가져요.',
      },
    ],
    gift: { itemId: 'copper_bar', quantity: 2 },
  },
  {
    keeper: 'tailor',
    resident: 'neoul',
    title: '너울의 목도리',
    chapters: [
      {
        ask: '너울 씨 목도리가 해졌대요. 새로 떠 주고 싶은데, 좋아하는 색 좀 물어봐 줄래요?',
        carry: '너울에게 좋아하는 색 묻기',
        reply: '음… 밤바다 색이요. 등불이 비치면 반짝이는 남색.',
        thanks: '밤바다 남색, 멋진 색이네요. 실부터 골라 둘게요.',
      },
      {
        ask: '목도리 길이를 정해야 해요. 너울 씨에게 얼마나 길면 좋은지 물어봐 줄래요?',
        carry: '너울에게 목도리 길이 묻기',
        reply: '두 바퀴 감고 끝이 바람에 날릴 만큼이요. 너무 길면 등대 계단에 걸려요.',
        thanks: '두 바퀴에 바람 한 줌… 재미있는 치수네요.',
      },
      {
        ask: '목도리를 다 떴어요! 너울 씨에게 찾으러 오라고 전해 줄래요?',
        carry: '너울에게 목도리 다 떴다고 전하기',
        reply: '벌써요? 올겨울은 등대 위에서도 따뜻하겠어요. 정말 고마워요.',
        thanks: '너울 씨가 고맙다며 별꽃을 두고 갔어요. 당신 몫이래요.',
      },
    ],
    gift: { itemId: 'star_flower', quantity: 1 },
  },
];

/** 여섯 이야기를 다 마치면 이름 아래 칭호 (숙련도·가구 수집가 칭호가 없을 때) */
export const STORY_TITLE = '마을 심부름꾼';

/** 마친 장 수 (이야기마다) */
export const storyChapters = (story: KeeperStory, bonds: ResidentBonds | undefined): number =>
  Math.min(story.chapters.length, errandOf(bonds?.[story.resident], story.keeper).ch);

/** 여섯 이야기를 다 마쳤는지 */
export const allStoriesDone = (bonds: ResidentBonds | undefined): boolean =>
  KEEPER_STORIES.every((s) => storyChapters(s, bonds) >= s.chapters.length);

export const storyOfKeeper = (keeper: unknown): KeeperStory | undefined =>
  KEEPER_STORIES.find((s) => s.keeper === keeper);

/** 저장하는 진행 (주민 친밀도 errands[가게 주인 id]) */
export interface Errand {
  /** 마친 장 수 (0~3) */
  ch: number;
  /** 맡은 장: deliver = 주민에게 가는 중, return = 가게로 돌아가는 중. 없으면 맡은 것 없음 */
  step?: 'deliver' | 'return';
  /** 마지막으로 장을 마친 날 (requestDay) — 그날은 다음 장을 맡지 않음 */
  day: number;
}

export type ErrandState =
  | { kind: 'offer'; ch: number }
  | { kind: 'locked'; ch: number; hearts: number }
  | { kind: 'deliver'; ch: number }
  | { kind: 'return'; ch: number }
  | { kind: 'tomorrow'; ch: number }
  | { kind: 'done' };

export const errandOf = (bond: ResidentBond | undefined, keeper: ShopKeeperId): Errand =>
  bond?.errands?.[keeper] ?? { ch: 0, day: -1 };

/** 지금 이 이야기가 어디쯤인지 (그 주민 하트·오늘 날짜로) */
export function errandState(story: KeeperStory, bonds: ResidentBonds | undefined, day: number) {
  const bond = bonds?.[story.resident];
  const e = errandOf(bond, story.keeper);
  if (e.ch >= story.chapters.length) return { kind: 'done' } satisfies ErrandState;
  if (e.step) return { kind: e.step, ch: e.ch } satisfies ErrandState;
  if (e.day === day) return { kind: 'tomorrow', ch: e.ch } satisfies ErrandState;
  const need = STORY_MIN_HEARTS[e.ch] ?? 0;
  if (residentHearts(bond?.points ?? 0) < need)
    return { kind: 'locked', ch: e.ch, hearts: need } satisfies ErrandState;
  return { kind: 'offer', ch: e.ch } satisfies ErrandState;
}

/** 이 주민에게 전할 심부름 (가는 중인 것 중 첫째) */
export const deliveryFor = (
  resident: string,
  bonds: ResidentBonds | undefined,
): KeeperStory | undefined =>
  KEEPER_STORIES.find(
    (s) => s.resident === resident && errandOf(bonds?.[resident], s.keeper).step === 'deliver',
  );

/** DB에서 읽은 errands 정리 (모르는 가게·이상한 값은 버림) */
export function cleanErrands(raw: unknown): Partial<Record<ShopKeeperId, Errand>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<ShopKeeperId, Errand>> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const story = storyOfKeeper(k);
    if (!story || !v || typeof v !== 'object') continue;
    const o = v as Partial<Errand>;
    const ch = Number.isInteger(o.ch) ? Math.max(0, Math.min(story.chapters.length, o.ch!)) : 0;
    const day = Number.isInteger(o.day) ? o.day! : -1;
    const step =
      ch < story.chapters.length && (o.step === 'deliver' || o.step === 'return')
        ? o.step
        : undefined;
    out[story.keeper] = { ch, day, ...(step ? { step } : {}) };
  }
  return Object.keys(out).length ? out : undefined;
}
