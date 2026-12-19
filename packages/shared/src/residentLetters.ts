// 주민 편지 (docs/GAME_DATA.md 19장): 하트 3 이상인 주민이 사흘에 한 번 우편함으로 짧은 안부 편지를 보냄.
// 친한 주민이 여럿이면 차례로 돌아가며 (하루 한 통까지). 물건·골드 없음 — 우편함에 남아 다시 읽을 수 있음.
// 글은 계절·그날 날씨·내 집·물고기 도감으로 고름 (같은 날·같은 상태면 늘 같은 글).
// 받은 편지에 고르는 말로 답장하면 (편지마다 한 번, 친밀도 +5) 그 주민의 다음 편지 첫머리에 답이 옴.
// 고르는 말 넷째는 계절 인사 (답장하는 때의 계절). 하트 5 주민은 답장을 받은 다음 편지에 작은 선물을 넣음 (REPLY_GIFTS)
import { SEASONS, type Season } from './gameClock.ts';
import { RESIDENTS, residentHearts, type ResidentBonds } from './residents.ts';
import { WEATHERS, type Weather } from './weather.ts';

export const LETTER_HEARTS = 3;
export const LETTER_EVERY_DAYS = 3;
/** 우편함에 이만큼 자리가 남지 않으면 안부 편지는 쉼 (방문 기념품·사람 편지 자리) */
export const LETTER_ROOM = 5;

/** 답장 한 번에 오르는 친밀도 (편지마다 한 번) */
export const REPLY_POINTS = 5;

/** 답장으로 고를 수 있는 말 (RESIDENT_LETTERS echo와 같은 순서). 넷째는 계절 인사 (REPLY_SEASON) */
export const REPLY_CHOICES = [
  '편지 고마워요. 잘 지내고 있어요.',
  '곧 놀러 갈게요. 기다려 주세요.',
  '요즘 조금 지쳤어요. 응원해 주세요.',
] as const;

/** 넷째 고르는 말: 계절 인사 (답장하는 때의 계절) */
export const REPLY_SEASON: Record<Season, string> = {
  spring: '봄꽃이 피었어요. 나들이하기 좋은 날씨예요.',
  summer: '더운데 시원한 것 챙겨 드세요.',
  autumn: '바람이 선선해졌어요. 단풍 구경 같이 가요.',
  winter: '날이 추워요. 따뜻하게 지내세요.',
};

/** 고를 수 있는 답장 수 (REPLY_CHOICES + 계절 인사) */
export const REPLY_PICKS = REPLY_CHOICES.length + 1;

/** 이 계절에 고를 수 있는 답장 (계절을 모르면 계절 인사는 빼고) */
export const replyChoices = (season: Season | null | undefined): string[] =>
  season ? [...REPLY_CHOICES, REPLY_SEASON[season]] : [...REPLY_CHOICES];

/** 올바른 답장 번호인지 */
export const isReplyPick = (pick: unknown): pick is number =>
  Number.isInteger(pick) && (pick as number) >= 0 && (pick as number) < REPLY_PICKS;

/** 하트 5 주민이 답장을 받은 다음 편지에 넣는 작은 선물 (편지마다 한 번 — 받기는 우편함에서) */
export const REPLY_GIFT_HEARTS = 5;
export interface ReplyGift {
  itemId: string;
  quantity: number;
  /** 편지 끝에 붙는 말 */
  line: string;
}
export const REPLY_GIFTS: Readonly<Record<string, ReplyGift>> = {
  solip: { itemId: 'mushroom', quantity: 2, line: '답장 고마워서 숲버섯 두 송이 같이 넣었어요.' },
  mulgyeol: { itemId: 'bait', quantity: 5, line: '미끼 좀 넣었어요! 이걸로 큰 녀석 낚아요.' },
  bori: {
    itemId: 'wild_berry',
    quantity: 3,
    line: '잼 만들고 남은 산딸기예요. 맛보라고 넣었어요.',
  },
  morak: { itemId: 'seaweed_soup', quantity: 1, line: '해초국 한 그릇 담아 보내요. 데워 먹어요.' },
  neoul: {
    itemId: 'camellia_tea',
    quantity: 1,
    line: '동백꽃차를 조금 넣었어요. 추운 밤에 마셔요.',
  },
};

/** 이 편지에 선물을 넣는지: 하트 5이고 지난 편지에 답장했을 때 */
export function replyGiftFor(
  residentId: string,
  hearts: number,
  usedPick: number | undefined,
): ReplyGift | null {
  if (usedPick === undefined || hearts < REPLY_GIFT_HEARTS) return null;
  return REPLY_GIFTS[residentId] ?? null;
}

/** 주민 편지의 보낸 사람 칸 (Mail.fromCharacterId — 사람 캐릭터 id와 겹치지 않음) */
export const letterSender = (residentId: string) => `resident:${residentId}`;

/** 보낸 사람 칸 → 편지를 쓴 주민 (주민 편지가 아니면 null) */
export function letterResident(from: string): string | null {
  if (!from.startsWith('resident:')) return null;
  const id = from.slice('resident:'.length);
  return RESIDENT_LETTERS[id] ? id : null;
}

/** 이 편지에 답장할 수 있는지: 답장한 가장 최근 편지(replied, 편지 번호)보다 뒤에 온 편지만 */
export const canReply = (replied: number | undefined, mailId: number) => mailId > (replied ?? 0);

export type LetterTopic = 'season' | 'weather' | 'house' | 'fish';

export interface LetterContext {
  season: Season;
  weather: Weather;
  /** 집 단계 (houseLevel.ts, 0 = 텐트) */
  houseLevel: number;
  /** 도감에 적은 물고기 종류 수 */
  fishKinds: number;
}

interface LetterLines {
  open: string;
  season: Record<Season, string>;
  /** 맑은 날은 계절 이야기 */
  weather: Record<Exclude<Weather, 'sunny'>, string>;
  house: string;
  fish: string;
  close: string;
  /** 지난 편지에 내가 보낸 답장(REPLY_CHOICES 순서, 넷째는 계절 인사)에 주민이 다음 편지 첫머리에 하는 말 */
  echo: readonly [string, string, string, string];
}

/** 주민마다 편지 글 (말투는 그 주민의 대화와 같게) */
export const RESIDENT_LETTERS: Record<string, LetterLines> = {
  solip: {
    open: '숲길에서 안부 전해요.',
    season: {
      spring: '양지바른 비탈에 쑥이 올라왔어요. 어린 잎이 제일 향긋하답니다.',
      summer: '그늘진 계곡에 이끼가 폭신하게 깔렸어요. 더운 날엔 거기서 쉬어 가요.',
      autumn: '도토리가 톡톡 떨어지는 소리에 아침마다 잠이 깨요. 다람쥐랑 나눠 줍는 중이에요.',
      winter: '눈 밑에서도 겨우살이는 푸르러요. 숲은 자는 척만 하는 거예요.',
    },
    weather: {
      rain: '비 오는 날 숲 냄새를 좋아해요. 흙이 숨 쉬는 냄새거든요.',
      wind: '바람이 나뭇잎을 다 뒤집어 놨어요. 잎 뒷면이 이렇게 하얀 줄 몰랐죠?',
      snow: '눈 위에 토끼 발자국이 길게 이어져 있었어요. 따라가 보니 덤불 속 굴이 있더라고요.',
    },
    house: '집이 점점 아늑해지는 것 같아요. 창가에 말린 꽃 한 다발 걸어 두면 잘 어울릴 거예요.',
    fish: '물결 씨가 당신 이야기를 하더라고요. 물고기를 그렇게 많이 안다니, 숲에도 놀러 와요.',
    close: '감기 조심하고요. — 솔잎',
    echo: [
      '편지 잘 받았다고 해서 기뻤어요. 숲에도 그 말 전해 줬어요.',
      '놀러 온다는 말에 오솔길 낙엽을 미리 쓸어 뒀어요.',
      '지쳤다는 말이 마음에 남았어요. 숲 그늘은 언제든 비어 있어요.',
      '계절 인사 고마워요. 숲도 철마다 옷을 갈아입으며 인사해요.',
    ],
  },
  mulgyeol: {
    open: '바다에서 한 줄 적어요!',
    season: {
      spring: '봄 물때는 물이 맑아서 바닥까지 다 보여요. 고기 떼가 반짝반짝해요.',
      summer: '여름 바다는 해가 길어서 좋아요. 해 질 녘에 같이 낚싯대 드리워요.',
      autumn: '가을엔 고기들이 살이 올라요. 입질이 묵직하면 큰 녀석이에요!',
      winter: '겨울 바다는 차갑지만 그만큼 귀한 녀석이 나와요. 장갑 꼭 끼고 와요.',
    },
    weather: {
      rain: '비 오는 날은 고기들이 물 위로 올라와요. 우산 쓰고 낚시하는 맛이 있죠.',
      wind: '바람이 세서 오늘은 배를 묶어 뒀어요. 대신 그물을 손질했어요.',
      snow: '눈이 바다에 닿자마자 사라지는 걸 한참 봤어요. 조용해서 좋더라고요.',
    },
    house: '집 넓혔다면서요? 나중에 어항 하나 들여놔요. 제가 고르는 거 도와줄게요.',
    fish: '낚아 본 물고기가 꽤 늘었다면서요! 다음엔 누가 더 큰 걸 낚나 내기해요.',
    close: '바다에서 봐요! — 물결',
    echo: [
      '답장 받고 바다에 대고 소리쳤어요. 잘 지낸다니 다행이에요!',
      '온다고 했죠? 제일 좋은 낚시 자리 맡아 둘게요!',
      '힘들 땐 파도 소리 들으러 와요. 아무 말 안 해도 돼요.',
      '계절 인사라니 멋져요! 바다도 철마다 색이 바뀌는 거 알아요?',
    ],
  },
  bori: {
    open: '빵 굽는 틈에 편지 써요.',
    season: {
      spring: '딸기잼을 새로 졸였어요. 봄빵에 듬뿍 발라 먹으면 얼마나 맛있게요.',
      summer: '더워서 반죽이 금방 부풀어요. 요즘은 새벽에 일찍 구워 둬요.',
      autumn: '햇밀이 들어왔어요! 고소한 냄새가 골목 끝까지 퍼져요.',
      winter: '오븐 앞이 마을에서 제일 따뜻한 자리예요. 언 손 녹이러 들러요.',
    },
    weather: {
      rain: '비가 오면 손님이 적어서 새 빵을 연습해요. 이번엔 쑥 넣은 빵이에요.',
      wind: '바람에 간판이 덜컹거려서 끈으로 꽁꽁 묶었어요. 빵 냄새는 바람 타고 멀리 가겠죠?',
      snow: '눈 오는 날엔 단팥빵이 제일 잘 팔려요. 따끈할 때 먹어야 해요.',
    },
    house: '집들이는 언제 해요? 저는 식빵 한 줄 들고 갈게요.',
    fish: '물고기를 그렇게 많이 낚았으면 생선빵도 만들어 볼까 봐요. 농담이에요!',
    close: '빵집에서 기다릴게요. — 보리',
    echo: [
      '답장 고마워요. 읽으면서 반죽을 두 번이나 잊었어요.',
      '온다는 날엔 갓 구운 빵을 따로 남겨 둘게요.',
      '지칠 땐 단 게 최고예요. 꿀빵 하나 챙겨 둘게요.',
      '계절 인사 받고 철 따라 새 빵을 구워 보기로 했어요.',
    ],
  },
  morak: {
    open: '식당 문 닫고 몇 자 적어요.',
    season: {
      spring: '봄나물 무침을 새로 올렸어요. 입맛 없을 때 딱이에요.',
      summer: '여름엔 시원한 국수가 제일이죠. 육수는 밤새 식혀 둬요.',
      autumn: '가을 무가 달아요. 국에 넣으면 그 맛이 그대로 우러나요.',
      winter: '뜨끈한 국물이 생각나는 계절이에요. 추우면 언제든 들러요.',
    },
    weather: {
      rain: '비 오는 날엔 다들 전이 생각나나 봐요. 오늘 기름 냄새가 끊이질 않았어요.',
      wind: '바람 부는 날은 국물이 더 맛있게 느껴져요. 이상하죠?',
      snow: '눈 오면 손님들이 오래 앉아 있다 가요. 창밖 보느라고요.',
    },
    house: '집 손봤다는 소식 들었어요. 부엌 자리는 넉넉하게 남겨 둬요. 요리는 거기서 시작이거든요.',
    fish: '잡은 물고기 중에 맛 좋은 게 있으면 가져와요. 제대로 손질해 줄게요.',
    close: '밥 거르지 말고요. — 모락',
    echo: [
      '잘 지낸다니 됐어요. 밥은 꼭 챙겨 먹고요.',
      '온다는 소식에 국을 한 솥 더 끓여 놨어요.',
      '힘든 날엔 따뜻한 국물부터 먹어요. 자리 비워 둘게요.',
      '철마다 인사해 주니 고마워요. 제철 나물로 반찬 하나 더 했어요.',
    ],
  },
  neoul: {
    open: '등대 꼭대기에서 적어요.',
    season: {
      spring: '봄밤엔 바다 안개가 자주 껴요. 그럴수록 불을 더 오래 켜 둬요.',
      summer: '여름밤 별이 바다에 비쳐서 하늘이 두 개 같아요.',
      autumn: '가을엔 철새들이 등대를 지나가요. 밤마다 날개 소리가 들려요.',
      winter: '겨울 밤은 길어서 등불 기름이 금방 줄어요. 그래도 이 일이 좋아요.',
    },
    weather: {
      rain: '빗방울이 등대 유리에 부딪히는 소리가 꼭 노래 같아요.',
      wind: '바람이 세면 등대가 낮게 울어요. 오래된 건물도 말을 하나 봐요.',
      snow: '눈 내리는 바다를 비추면 빛줄기 안에서 눈송이가 반짝여요.',
    },
    house: '집 짓는 망치 소리가 여기까지 들리는 것 같았어요. 튼튼하게 지어졌을 거예요.',
    fish: '밤바다에 물고기 떼가 지나가는 걸 자주 봐요. 다음엔 어디로 가는지 알려 줄게요.',
    close: '밤길 조심해요. — 너울',
    echo: [
      '답장은 등대 창가에 두고 몇 번이나 읽었어요.',
      '언덕길 등불은 제가 켜 둘게요. 천천히 와요.',
      '지친 밤엔 등대 불빛을 봐요. 늘 거기 켜져 있을 거예요.',
      '계절 인사 고마워요. 등대에서 보는 하늘도 철마다 달라요.',
    ],
  },
};

/** 이날 편지를 보낼 주민 (사흘에 한 번, 하트 3 이상 주민이 차례로). 없으면 null */
export function letterDue(bonds: ResidentBonds | undefined, day: number): string | null {
  if (!bonds || day < 0 || day % LETTER_EVERY_DAYS !== 0) return null;
  const close = RESIDENTS.filter(
    (r) => RESIDENT_LETTERS[r.id] && residentHearts(bonds[r.id]?.points ?? 0) >= LETTER_HEARTS,
  );
  if (!close.length) return null;
  return close[Math.floor(day / LETTER_EVERY_DAYS) % close.length]!.id;
}

/** 이 편지에 쓸 수 있는 이야기 (계절은 늘) */
export function letterTopics(ctx: LetterContext): LetterTopic[] {
  const out: LetterTopic[] = ['season'];
  if (ctx.weather !== 'sunny') out.push('weather');
  if (ctx.houseLevel >= 1) out.push('house');
  if (ctx.fishKinds >= 5) out.push('fish');
  return out;
}

/** 편지 글 (날짜로 이야기를 고름 — 같은 날·같은 상태면 늘 같음). 모르는 주민은 null */
export function letterText(
  residentId: string,
  day: number,
  ctx: LetterContext,
  /** 지난 편지에 보낸 답장 (REPLY_CHOICES 번호) — 있으면 첫머리에 그 이야기 */
  reply?: number,
  /** 함께 넣은 선물 (REPLY_GIFTS) — 있으면 끝인사 앞에 한 줄 */
  gift?: ReplyGift | null,
): string | null {
  const l = RESIDENT_LETTERS[residentId];
  if (!l) return null;
  const topics = letterTopics(ctx);
  const topic = topics[(Math.imul(day + 1, 2654435761) >>> 0) % topics.length]!;
  const body =
    topic === 'weather' && ctx.weather !== 'sunny'
      ? l.weather[ctx.weather]
      : topic === 'house'
        ? l.house
        : topic === 'fish'
          ? l.fish
          : l.season[ctx.season];
  const echo = reply === undefined ? undefined : l.echo[reply];
  return [l.open, echo, body, gift?.line, l.close].filter(Boolean).join(' ');
}

// ── 편지 모음첩 (docs/GAME_DATA.md 19장): 받은 주민 편지를 도감 '편지' 탭에 남김 (우편함에서 지워도) ──
// 글 대신 글을 만든 재료만 남기고 화면이 letterText로 같은 글을 다시 만듦 (도감 JSON이 커지지 않게)
/** 편지 모음첩에 남기는 편지 수 (넘으면 오래된 것부터 빠짐) */
export const LETTER_ALBUM_MAX = 60;

export interface LetterNote {
  /** 보낸 주민 */
  r: string;
  /** 게임 날짜 */
  d: number;
  s: Season;
  w: Weather;
  /** 그때 집 단계 */
  h: number;
  /** 그때 물고기 도감 종류 수 */
  f: number;
  /** 편지 첫머리의 내 답장 (REPLY_CHOICES 번호) */
  p?: number;
  /** 작은 선물을 넣은 편지 (REPLY_GIFTS) */
  g?: true;
  /** 아끼는 편지 ★ (LETTER_KEEP_MAX통까지 — 모음첩이 가득 차도 남음) */
  k?: true;
}

/** 보낸 편지의 재료 */
export function letterNote(
  residentId: string,
  day: number,
  ctx: LetterContext,
  reply?: number,
  gift?: ReplyGift | null,
): LetterNote {
  return {
    r: residentId,
    d: day,
    s: ctx.season,
    w: ctx.weather,
    h: ctx.houseLevel,
    f: ctx.fishKinds,
    ...(reply !== undefined ? { p: reply } : {}),
    ...(gift ? { g: true as const } : {}),
  };
}

/** 남긴 재료 → 편지 글 (보낸 때와 같은 글) */
export function letterNoteText(n: LetterNote): string | null {
  return letterText(
    n.r,
    n.d,
    { season: n.s, weather: n.w, houseLevel: n.h, fishKinds: n.f },
    n.p,
    n.g ? (REPLY_GIFTS[n.r] ?? null) : null,
  );
}

/** 아끼는 편지 ★로 남길 수 있는 수 */
export const LETTER_KEEP_MAX = 5;

/**
 * 모음첩에 한 통 더 (같은 날 편지는 하나 — 바꿔 씀, ★는 이어받음, 날짜 차례).
 * LETTER_ALBUM_MAX통이 넘으면 ★가 없는 가장 오래된 편지부터 뺌
 */
export function addLetterNote(
  list: readonly LetterNote[] | undefined,
  n: LetterNote,
): LetterNote[] {
  const same = (list ?? []).find((o) => o.d === n.d);
  const add: LetterNote = same?.k ? { ...n, k: true } : n;
  const out = [...(list ?? []).filter((o) => o.d !== n.d), add].sort((a, b) => a.d - b.d);
  while (out.length > LETTER_ALBUM_MAX) {
    const i = out.findIndex((o) => !o.k);
    out.splice(i < 0 ? 0 : i, 1);
  }
  return out;
}

/** 이 날 편지의 ★를 켜고 끔 (없는 편지·★가 가득이면 problem) */
export function toggleLetterKeep(
  list: readonly LetterNote[] | undefined,
  day: number,
): { list: LetterNote[]; kept: boolean } | { problem: string } {
  const all = [...(list ?? [])];
  const i = all.findIndex((o) => o.d === day);
  const cur = all[i];
  if (!cur) return { problem: '모음첩에 없는 편지예요.' };
  if (cur.k) {
    const rest = { ...cur };
    delete rest.k;
    all[i] = rest;
    return { list: all, kept: false };
  }
  if (all.filter((o) => o.k).length >= LETTER_KEEP_MAX)
    return {
      problem: `아끼는 편지는 ${LETTER_KEEP_MAX}통까지예요. 다른 편지의 ★를 먼저 빼 주세요.`,
    };
  all[i] = { ...cur, k: true };
  return { list: all, kept: true };
}

/** 편지를 쓰는 주민 모두에게서 편지를 한 통씩 받으면 받는 칭호 (모음첩에 남은 편지로 셈) */
export const LETTER_TITLE = '편지 친구';
/** 편지를 쓰는 주민 (RESIDENT_LETTERS 차례) */
export const LETTER_WRITERS: readonly string[] = Object.keys(RESIDENT_LETTERS);
/** 모음첩에 모든 주민의 편지가 있는지 */
export const allLettersFrom = (letters: readonly LetterNote[] | undefined): boolean =>
  !!letters && LETTER_WRITERS.every((r) => letters.some((n) => n.r === r));

const intIn = (v: unknown, lo: number, hi: number) =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** DB 값 → 편지 모음첩 (모르는 주민·이상한 값은 버림) */
export function cleanLetterNotes(raw: unknown): LetterNote[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  let out: LetterNote[] = [];
  for (const o of raw as Record<string, unknown>[]) {
    if (!o || typeof o !== 'object') continue;
    if (typeof o.r !== 'string' || !RESIDENT_LETTERS[o.r]) continue;
    if (!intIn(o.d, 0, 1e7) || !SEASONS.includes(o.s as Season)) continue;
    if (!WEATHERS.includes(o.w as Weather) || !intIn(o.h, 0, 20) || !intIn(o.f, 0, 999)) continue;
    out = addLetterNote(out, {
      r: o.r,
      d: o.d as number,
      s: o.s as Season,
      w: o.w as Weather,
      h: o.h as number,
      f: o.f as number,
      ...(isReplyPick(o.p) ? { p: o.p as number } : {}),
      ...(o.g === true ? { g: true as const } : {}),
      // ★는 LETTER_KEEP_MAX통까지만 (그 밖은 그냥 편지)
      ...(o.k === true && out.filter((n) => n.k).length < LETTER_KEEP_MAX
        ? { k: true as const }
        : {}),
    });
  }
  return out.length ? out : undefined;
}

// ── 모음첩 꾸미기 (GAME_DATA.md 19장): 표지는 모은 편지 수로, 스티커는 주민마다 편지에 ★를 처음 달면 ──
export interface LetterCover {
  name: string;
  /** 모음첩에 편지가 이만큼 있으면 고를 수 있음 */
  need: number;
}

/** 모음첩 표지 (번호 = 차례, 0은 처음부터) */
export const LETTER_COVERS: readonly LetterCover[] = [
  { name: '크림 종이', need: 0 },
  { name: '들꽃 무늬', need: 10 },
  { name: '물결 무늬', need: 20 },
  { name: '별빛 무늬', need: 30 },
  { name: '나뭇결', need: 45 },
];

export interface LetterSticker {
  name: string;
  /** 표지에 붙는 글자 그림 (글꼴 기호) */
  glyph: string;
}

/** 주민마다 스티커 하나 — 그 주민의 편지에 ★를 처음 달면 생기고, ★를 풀어도 남음 */
export const LETTER_STICKERS: Readonly<Record<string, LetterSticker>> = {
  solip: { name: '들꽃 스티커', glyph: '✿' },
  mulgyeol: { name: '물결 스티커', glyph: '≋' },
  bori: { name: '아침 해 스티커', glyph: '☼' },
  morak: { name: '모락 김 스티커', glyph: '♨' },
  neoul: { name: '등대 별 스티커', glyph: '✦' },
};

/** 표지에 붙일 수 있는 스티커 수 */
export const LETTER_STICKER_MAX = 3;

/** 스티커를 모두 모으면 받는 한정 벽지 (houseStyle.ts) */
export const LETTER_BOOK_STYLE = 'wall_letters';

/** 표지·붙인 스티커 */
// (Prisma JSON에 넣으려면 interface가 아닌 type)
export type LetterCoverChoice = {
  /** LETTER_COVERS 번호 */
  c: number;
  /** 붙인 스티커 (주민 id, LETTER_STICKER_MAX까지) */
  s: string[];
};

/** C→S 표지 고르기 (q: 화면이 붙인 요청 번호 — 서버가 도감 답에 coverSeq로 돌려줌) */
export type LetterCoverMessage = LetterCoverChoice & { q?: number };

/** 이 주민의 스티커를 처음 얻으면 새 목록, 아니면 null (편지 쓰는 주민만) */
export function unlockSticker(
  stickers: readonly string[] | undefined,
  residentId: string,
): string[] | null {
  if (!LETTER_STICKERS[residentId] || stickers?.includes(residentId)) return null;
  return [...(stickers ?? []), residentId];
}

export const allStickers = (stickers: readonly string[] | undefined): boolean =>
  Object.keys(LETTER_STICKERS).every((id) => stickers?.includes(id));

/** 표지를 바꿀 수 없는 까닭 (되면 null) */
export function coverProblem(
  letters: readonly LetterNote[] | undefined,
  stickers: readonly string[] | undefined,
  choice: unknown,
): string | null {
  const ch = choice as Partial<LetterCoverChoice> | null;
  if (!ch || !Number.isInteger(ch.c) || !Array.isArray(ch.s)) return '잘못된 표지예요.';
  const cover = LETTER_COVERS[ch.c as number];
  if (!cover) return '잘못된 표지예요.';
  if ((letters?.length ?? 0) < cover.need)
    return `'${cover.name}' 표지는 편지 ${cover.need}통을 모으면 골라요.`;
  if (ch.s.length > LETTER_STICKER_MAX) return `스티커는 ${LETTER_STICKER_MAX}개까지 붙여요.`;
  if (new Set(ch.s).size !== ch.s.length) return '같은 스티커는 하나만 붙여요.';
  if (!ch.s.every((id) => typeof id === 'string' && stickers?.includes(id)))
    return '아직 없는 스티커예요.';
  return null;
}

/** DB 값 → 스티커 목록 (편지 쓰는 주민만, 겹치지 않게) */
export function cleanStickers(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = [
    ...new Set(raw.filter((id): id is string => typeof id === 'string' && !!LETTER_STICKERS[id])),
  ];
  return out.length ? out : undefined;
}

/** DB 값 → 표지 (모양만 봄 — 가진 스티커 안에서만, 모양이 틀리면 버림) */
export function cleanCover(
  raw: unknown,
  stickers: readonly string[] | undefined,
): LetterCoverChoice | undefined {
  const r = raw as Partial<LetterCoverChoice> | null;
  if (!r || !Number.isInteger(r.c) || !LETTER_COVERS[r.c as number] || !Array.isArray(r.s))
    return undefined;
  const s = [
    ...new Set(
      r.s.filter((id): id is string => typeof id === 'string' && !!stickers?.includes(id)),
    ),
  ];
  return { c: r.c as number, s: s.slice(0, LETTER_STICKER_MAX) };
}
