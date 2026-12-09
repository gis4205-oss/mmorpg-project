// 주민끼리 심부름 (docs/GAME_DATA.md 19장): 하루에 한 번, 그날의 주민이 다른 주민에게 소식을 전해 달라고 부탁함.
// 부탁하는 주민과 하트 1 이상이면 말을 걸 때 그날의 말 대신 부탁 → 받을 주민에게 말을 걸면 대답, 두 주민 모두 친밀도 +RELAY_POINTS.
// 물건을 들고 가지 않음 (골드·아이템 보상 없음). 진행은 부탁한 주민의 친밀도 relay(맡은 날)·relayDone(전한 날)에 저장
import { residentHearts, type ResidentBonds } from './residents.ts';

export interface ResidentRelay {
  /** 부탁하는 주민 id */
  from: string;
  /** 전해 받을 주민 id */
  to: string;
  /** 부탁하는 말 */
  ask: string;
  /** 할 일 한 줄 (알림·도감) */
  carry: string;
  /** 받을 주민의 대답 */
  reply: string;
}

/** 전하면 두 주민 모두 */
export const RELAY_POINTS = 15;
/** 부탁하는 주민과 이만큼 친해야 부탁함 */
export const RELAY_MIN_HEARTS = 1;

export const RESIDENT_RELAYS: readonly ResidentRelay[] = [
  {
    from: 'solip',
    to: 'bori',
    ask: '보리 씨가 빵에 넣을 허브를 찾더라고요. 말려 둔 게 있다고 전해 줄래요?',
    carry: '보리에게 말린 허브 소식 전하기',
    reply: '솔잎 씨 허브라면 믿을 수 있죠! 내일은 허브빵을 구워 볼게요.',
  },
  {
    from: 'bori',
    to: 'morak',
    ask: '모락 씨한테 오늘 빵이 조금 남았다고 전해 줄래요? 수프랑 같이 내면 좋겠어요.',
    carry: '모락에게 남은 빵 소식 전하기',
    reply: '마침 수프를 끓이던 참이에요. 보리 씨한테 고맙다고 해 줘요!',
  },
  {
    from: 'morak',
    to: 'mulgyeol',
    ask: '물결 씨한테 생선 몇 마리 부탁해도 되는지 물어봐 줄래요? 저녁에 구우려고요.',
    carry: '물결에게 생선 부탁 전하기',
    reply: '물론이죠. 해 질 녘에 제일 통통한 걸로 챙겨 갈게요.',
  },
  {
    from: 'mulgyeol',
    to: 'neoul',
    ask: '너울 씨한테 어젯밤 안개가 짙었는데 등대 불빛 덕분에 살았다고 전해 줄래요?',
    carry: '너울에게 안개 낀 밤 이야기 전하기',
    reply: '그 불빛이 닿았다니 다행이에요. 오늘 밤도 꼭 켜 둘게요.',
  },
  {
    from: 'neoul',
    to: 'solip',
    ask: '솔잎 씨한테 등대언덕에 처음 보는 들꽃이 폈다고 전해 줄래요?',
    carry: '솔잎에게 등대언덕 들꽃 소식 전하기',
    reply: '처음 보는 꽃이요? 바구니 들고 당장 가 봐야겠어요!',
  },
  {
    from: 'solip',
    to: 'morak',
    ask: '모락 씨가 감기 기운이 있대요. 생강차 끓이는 법을 적어 뒀다고 전해 줄래요?',
    carry: '모락에게 생강차 소식 전하기',
    reply: '역시 솔잎 씨예요. 오늘 저녁엔 생강차부터 끓일게요.',
  },
  {
    from: 'bori',
    to: 'neoul',
    ask: '너울 씨는 밤새 등대를 지키잖아요. 아침에 갓 구운 빵 먹으러 들르라고 전해 줄래요?',
    carry: '너울에게 아침 빵 소식 전하기',
    reply: '아침 빵이라니, 밤샘이 하나도 안 힘들겠네요. 꼭 들를게요.',
  },
  {
    from: 'morak',
    to: 'solip',
    ask: '솔잎 씨한테 버섯 요리에 어울리는 향초가 뭔지 물어봐 줄래요?',
    carry: '솔잎에게 버섯에 어울리는 향초 묻기',
    reply: '타임이 좋아요! 숲가에 조금 있으니 모락 씨 몫으로 따 둘게요.',
  },
  {
    from: 'mulgyeol',
    to: 'bori',
    ask: '보리 씨한테 낚시 갈 때 먹을 주먹빵 두 개를 부탁한다고 전해 줄래요?',
    carry: '보리에게 주먹빵 부탁 전하기',
    reply: '주먹빵 두 개, 바닷바람에 식지 않게 꼭 싸 둘게요.',
  },
  {
    from: 'neoul',
    to: 'mulgyeol',
    ask: '물결 씨한테 내일은 파도가 높겠다고 전해 줄래요? 바닷가 낚시는 쉬는 게 좋겠어요.',
    carry: '물결에게 내일 파도 소식 전하기',
    reply: '고마워요. 내일은 강가에서 느긋하게 낚싯대를 드리울게요.',
  },
];

/** 그날의 부탁 (모두 같음, 매일 06시에 바뀜 — 어제와 다른 주민이 부탁하게) */
export function relayOfDay(day: number): ResidentRelay {
  const n = RESIDENT_RELAYS.length;
  const h = Math.imul(Math.floor(day), 2654435761) >>> 0;
  return RESIDENT_RELAYS[h % n]!;
}

export type RelayState =
  /** 부탁하는 주민에게 말을 걸면 부탁 */
  | 'offer'
  /** 아직 그 주민과 덜 친함 */
  | 'locked'
  /** 받을 주민에게 가는 중 */
  | 'carry'
  /** 오늘은 전했음 */
  | 'done';

/** 오늘의 부탁이 어디쯤인지 */
export function relayState(bonds: ResidentBonds | undefined, day: number): RelayState {
  const r = relayOfDay(day);
  const b = bonds?.[r.from];
  if (b?.relayDone === day) return 'done';
  if (b?.relay === day) return 'carry';
  if (residentHearts(b?.points ?? 0) < RELAY_MIN_HEARTS) return 'locked';
  return 'offer';
}
