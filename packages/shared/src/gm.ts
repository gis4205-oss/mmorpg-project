// 운영자(GM) 명령: 채팅창에 "/" 로 입력. 한국어 이름이 기본이고 영어 별칭도 받음.
// 이 표 하나로 게임 안 /도움, 웹 관리 페이지의 명령어 안내, docs/GM_GUIDE.md 검사를 함께 씀
import { ITEMS, type ItemDef } from './items.ts';
import { WEATHERS, type Weather } from './weather.ts';

export type GmGroup = '조회' | '지급' | '이동' | '관리' | '월드';

export interface GmCommandDef {
  /** 한국어 명령 이름 (/ 없이) */
  name: string;
  /** 영어 별칭 */
  aliases: readonly string[];
  group: GmGroup;
  usage: string;
  summary: string;
  example: string;
  /** 운영자가 아니어도 쓸 수 있음 (/도움만) */
  open?: boolean;
}

/** 일반 플레이어의 /도움 (운영자 명령이 있다는 것은 알리지 않음) */
export const PLAYER_HELP: readonly string[] = [
  '채팅 도움말',
  'Enter 채팅 쓰기 · Tab 근처 ↔ 전체',
  '/귓 이름 내용 (또는 /w) 귓속말 · /r 내용 마지막 귓속말에 답장',
  '조작: 방향키·WASD 걷기 · 1~0 도구 고르기 · 스페이스 사용 · E 말 걸기·열기',
  'I 가방 · K 숙련도 · O 옷장 · B 도감 · F 친구 · H 도움말 · F8 의견 보내기 · M 소리 끄기/켜기',
];

export const GM_GROUPS: readonly GmGroup[] = ['조회', '지급', '이동', '관리', '월드'];

export const GM_COMMANDS: readonly GmCommandDef[] = [
  {
    name: '도움',
    aliases: ['help'],
    group: '조회',
    usage: '/도움 [명령]',
    summary: '쓸 수 있는 명령 목록, 또는 한 명령의 자세한 사용법',
    example: '/도움 지급',
    open: true,
  },
  {
    name: '접속자',
    aliases: ['who'],
    group: '조회',
    usage: '/접속자',
    summary: '지금 접속한 사람과 있는 곳',
    example: '/접속자',
  },
  {
    name: '정보',
    aliases: ['info'],
    group: '조회',
    usage: '/정보 이름',
    summary: '캐릭터의 골드·위치·가방·제재 상태 (접속하지 않아도 됨)',
    example: '/정보 바다',
  },
  {
    name: '기록',
    aliases: ['log'],
    group: '조회',
    usage: '/기록 [개수]',
    summary: '최근 운영자 기록 (번호는 /되돌리기에 씀). 기본 10개',
    example: '/기록 20',
  },
  {
    name: '신고목록',
    aliases: ['reports'],
    group: '조회',
    usage: '/신고목록 [개수]',
    summary: '플레이어가 보낸 최근 신고 (신고한 사람 → 대상: 사유). 기본 10개',
    example: '/신고목록 20',
  },
  {
    name: '주민',
    aliases: ['residents'],
    group: '조회',
    usage: '/주민 캐릭터이름',
    summary: '그 캐릭터의 주민별 친밀도 (하트·점수·오늘 대화·받은 선물·고르기 대화)',
    example: '/주민 새내기',
  },
  {
    name: '화로',
    aliases: ['smelting'],
    group: '조회',
    usage: '/화로 캐릭터이름',
    summary: '그 캐릭터가 화로·절임 항아리에 넣은 것과 다 되는 날',
    example: '/화로 새내기',
  },
  {
    name: '기여',
    aliases: ['contrib'],
    group: '조회',
    usage: '/기여 캐릭터이름',
    summary: '그 캐릭터가 마을 의뢰에 낸 양 (의뢰별)',
    example: '/기여 새내기',
  },
  {
    name: '지급',
    aliases: ['give'],
    group: '지급',
    usage: '/지급 이름 아이템 개수 [이유]',
    summary: '아이템 주기. 접속 중이면 가방으로, 아니면 운영자 편지로',
    example: '/지급 바다 시금치 씨앗 10 버그 보상',
  },
  {
    name: '회수',
    aliases: ['take'],
    group: '지급',
    usage: '/회수 이름 아이템 개수 [이유]',
    summary: '가방에서 아이템 빼기 (접속 중일 때만)',
    example: '/회수 바다 산딸기 5 잘못 지급',
  },
  {
    name: '골드',
    aliases: ['gold'],
    group: '지급',
    usage: '/골드 이름 ±금액 [이유]',
    summary: '골드 더하기(+)·빼기(-). 오프라인이면 더하기만 (운영자 편지)',
    example: '/골드 바다 +500 테스트용',
  },
  {
    name: '소환',
    aliases: ['summon'],
    group: '이동',
    usage: '/소환 이름',
    summary: '그 사람을 내 옆으로 데려오기 (다른 맵이면 맵을 옮겨 옴)',
    example: '/소환 바다',
  },
  {
    name: '가기',
    aliases: ['goto'],
    group: '이동',
    usage: '/가기 이름',
    summary: '내가 그 사람 옆으로 가기',
    example: '/가기 바다',
  },
  {
    name: '구출',
    aliases: ['unstuck'],
    group: '이동',
    usage: '/구출 이름',
    summary: '갇힌 사람을 광장 처음 위치로 (오프라인이면 다음 접속 때)',
    example: '/구출 바다',
  },
  {
    name: '추방',
    aliases: ['kick'],
    group: '관리',
    usage: '/추방 이름 [이유]',
    summary: '접속을 끊음 (진행은 저장됨, 다시 들어올 수 있음)',
    example: '/추방 바다 새로고침 필요',
  },
  {
    name: '채팅금지',
    aliases: ['mute'],
    group: '관리',
    usage: '/채팅금지 이름 시간 [이유]',
    summary: '채팅 금지. 시간은 30분·2시간·3일·영구 (숫자만 쓰면 분)',
    example: '/채팅금지 바다 30분 도배',
  },
  {
    name: '채팅허용',
    aliases: ['unmute'],
    group: '관리',
    usage: '/채팅허용 이름',
    summary: '채팅 금지 풀기',
    example: '/채팅허용 바다',
  },
  {
    name: '차단',
    aliases: ['ban'],
    group: '관리',
    usage: '/차단 이름 시간 [이유]',
    summary: '로그인·접속 차단 (접속 중이면 끊음). 시간은 채팅금지와 같음',
    example: '/차단 바다 1일 테스트',
  },
  {
    name: '차단해제',
    aliases: ['unban'],
    group: '관리',
    usage: '/차단해제 이름',
    summary: '차단 풀기',
    example: '/차단해제 바다',
  },
  {
    name: '스냅샷',
    aliases: ['snapshot'],
    group: '관리',
    usage: '/스냅샷 캐릭터이름 [메모]',
    summary:
      '캐릭터의 지금 골드·가방·상자·꾸미기·집 등을 저장 (접속할 때 하루 한 번 자동으로도 저장)',
    example: '/스냅샷 새내기 아이템 사라짐 문의 전',
  },
  {
    name: '스냅샷목록',
    aliases: ['snapshots'],
    group: '조회',
    usage: '/스냅샷목록 캐릭터이름',
    summary: '캐릭터의 최근 스냅샷 10개 (번호·시각·골드·아이템 수)',
    example: '/스냅샷목록 새내기',
  },
  {
    name: '복원',
    aliases: ['restore'],
    group: '관리',
    usage: '/복원 스냅샷번호 [이유]',
    summary:
      '캐릭터를 스냅샷 때로 되돌림 (접속 중이 아닐 때만, 되돌리기 전 상태도 스냅샷으로 남김, /확인 필요)',
    example: '/복원 42 버그로 아이템 사라짐',
  },
  {
    name: '친밀도',
    aliases: ['bond'],
    group: '관리',
    usage: '/친밀도 캐릭터이름 주민 +점수|-점수 [이유]',
    summary: '주민 친밀도를 더하거나 뺌 (하트 1개 = 100점, 0~500). 주민은 이름 일부(예: 솔잎)',
    example: '/친밀도 새내기 솔잎 +100 부탁 보상 누락',
  },
  {
    name: '화로완료',
    aliases: ['smeltdone'],
    group: '관리',
    usage: '/화로완료 캐릭터이름 [이유]',
    summary:
      '화로·절임 항아리에 넣은 것을 지금 다 된 것으로 (둘 다 — 접속 중이면 바로 가방으로, 아니면 다음 접속 때)',
    example: '/화로완료 새내기 날짜가 꼬여 안 나옴',
  },
  {
    name: '황금섬',
    aliases: ['golden'],
    group: '관리',
    usage: '/황금섬 캐릭터이름 [이유]',
    summary:
      '그 캐릭터의 섬에 황금 워프를 바로 엶 (1시간, 오늘 이미 갔어도). 시험·이벤트용 — 내 섬에 들어가면 보임',
    example: '/황금섬 새내기 이벤트 당첨',
  },
  {
    name: '되돌리기',
    aliases: ['revert'],
    group: '관리',
    usage: '/되돌리기 기록번호 [이유]',
    summary: '운영자 기록 하나를 되돌림 (지급·회수·골드·채팅금지·차단)',
    example: '/되돌리기 12 잘못 입력',
  },
  {
    name: '시간',
    aliases: ['time'],
    group: '월드',
    usage: '/시간 시:분',
    summary: '오늘 안에서 시각만 바꿈 (모두에게)',
    example: '/시간 18:00',
  },
  {
    name: '날짜',
    aliases: ['day'],
    group: '월드',
    usage: '/날짜 [일수]',
    summary: '며칠 뒤 아침 06:00으로 (기본 1일, 작물이 자람)',
    example: '/날짜 3',
  },
  {
    name: '계절',
    aliases: ['season'],
    group: '월드',
    usage: '/계절',
    summary: '다음 계절 1일 06:00으로',
    example: '/계절',
  },
  {
    name: '날씨',
    aliases: ['weather'],
    group: '월드',
    usage: '/날씨 맑음|비|바람|눈',
    summary: '오늘 날씨 바꾸기',
    example: '/날씨 비',
  },
  {
    name: '공지',
    aliases: ['notice', 'announce'],
    group: '월드',
    usage: '/공지 내용',
    summary: '접속한 모두에게 운영자 공지',
    example: '/공지 5분 뒤 서버를 다시 켭니다',
  },
  {
    name: '예약공지',
    aliases: ['schedule'],
    group: '월드',
    usage: '/예약공지 시각|뒤 내용',
    summary:
      '정한 때에 모두에게 공지 (18:30 = 한국 시각, 지났으면 내일 / 10분·2시간 = 지금부터). 31일 안까지',
    example: '/예약공지 20:00 오늘 저녁 8시 마을 축제가 열려요!',
  },
  {
    name: '예약목록',
    aliases: ['schedules'],
    group: '조회',
    usage: '/예약목록',
    summary: '기다리는 예약 공지와 점검 예정',
    example: '/예약목록',
  },
  {
    name: '예약취소',
    aliases: ['unschedule'],
    group: '월드',
    usage: '/예약취소 번호',
    summary: '예약 공지 하나를 취소 (번호는 /예약목록)',
    example: '/예약취소 3',
  },
  {
    name: '점검',
    aliases: ['maintenance'],
    group: '월드',
    usage: '/점검 시각|뒤 [안내]',
    summary:
      '점검 카운트다운: 화면 위에 남은 시간, 10·5·1분 전 알림, 시각이 되면 모두 저장하고 접속을 끊음 (운영자만 들어올 수 있음, /확인 필요)',
    example: '/점검 10분 서버 업데이트',
  },
  {
    name: '점검취소',
    aliases: ['unmaintenance'],
    group: '월드',
    usage: '/점검취소',
    summary: '예정된 점검을 취소하거나, 점검 중이면 다시 모두 들어올 수 있게 함',
    example: '/점검취소',
  },
  {
    name: '의뢰완료',
    aliases: ['project'],
    group: '월드',
    usage: '/의뢰완료 [의뢰번호]',
    summary: '지금 마을 의뢰(또는 번호의 의뢰)를 바로 달성 (해금도 켜짐)',
    example: '/의뢰완료',
  },
  {
    name: '확인',
    aliases: ['confirm'],
    group: '관리',
    usage: '/확인 코드',
    summary:
      '되돌릴 수 없는 명령(/의뢰완료·/날짜·/계절)과 큰 지급(아이템 100개·골드 1만 이상)을 30초 안에 한 번 더 확인해 실행',
    example: '/확인 7K2Q',
  },
];

/**
 * 게임 안 "운영 모드"에서 쓸 수 있는 명령: 보기와, 그 자리에서 사람을 돕거나 말리는 일만.
 * 아이템·골드·차단·복원·날짜처럼 크게 바꾸는 일은 운영자 페이지(/admin)에서만 (게임 계정이 새어도 만들어 내지 못하게)
 */
export const FIELD_COMMANDS: readonly string[] = [
  '도움',
  '접속자',
  '정보',
  '기록',
  '신고목록',
  '주민',
  '화로',
  '기여',
  '스냅샷목록',
  '예약목록',
  '소환',
  '가기',
  '구출',
  '추방',
  '채팅금지',
];
/** 게임 안에서 할 수 있는 가장 긴 채팅 금지 (더 길게는 운영자 페이지에서) */
export const FIELD_MUTE_MAX_MS = 24 * 60 * 60_000;
/** 운영 모드가 열려 있는 시간 */
export const GM_MODE_MS = 30 * 60_000;

/** 한 번 더 확인받는 큰 지급 기준 */
export const CONFIRM_ITEMS = 100;
export const CONFIRM_GOLD = 10_000;
export const CONFIRM_TTL_MS = 30_000;

const byName = new Map<string, GmCommandDef>();
for (const c of GM_COMMANDS) {
  byName.set(c.name, c);
  for (const a of c.aliases) byName.set(a.toLowerCase(), c);
}

export const gmCommand = (name: string): GmCommandDef | undefined =>
  byName.get(name.replace(/^\//, '').toLowerCase());

/** "/지급 바다 시금치 씨앗 10" → 명령 + 나머지 토막. 모르는 명령이면 null */
export function parseGmCommand(input: string): { def: GmCommandDef; args: string[] } | null {
  const tokens = input.trim().replace(/^\//, '').split(/\s+/).filter(Boolean);
  const def = tokens[0] ? gmCommand(tokens[0]) : undefined;
  return def ? { def, args: tokens.slice(1) } : null;
}

/** 한 명령의 자세한 안내 (여러 줄) */
export function gmHelpLines(def: GmCommandDef): string[] {
  return [
    `${def.usage}  (영어: ${def.aliases.map((a) => `/${a}`).join(', ')})`,
    `  ${def.summary}`,
    `  예: ${def.example}`,
  ];
}

/**
 * 아이템 찾기: id → 이름 → 띄어쓰기 무시한 이름 → 이름에 들어 있는 것이 하나뿐이면 그것.
 * 여러 개면 후보를 돌려줌
 */
export function findItem(query: string): { item?: ItemDef; candidates: ItemDef[] } {
  const q = query.trim();
  if (!q) return { candidates: [] };
  const exact = ITEMS.find((i) => i.id === q || i.name === q);
  if (exact) return { item: exact, candidates: [exact] };
  const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase();
  const sq = squash(q);
  const loose = ITEMS.find((i) => squash(i.name) === sq || i.id.toLowerCase() === sq);
  if (loose) return { item: loose, candidates: [loose] };
  const candidates = ITEMS.filter((i) => squash(i.name).includes(sq) || i.id.includes(sq));
  return candidates.length === 1 ? { item: candidates[0], candidates } : { candidates };
}

const MINUTE = 60_000;

/** "30분", "2시간", "3일", "영구", "45"(분) → ms (영구는 Infinity). 모르면 null */
export function parseDuration(token: string | undefined): number | null {
  if (!token) return null;
  const t = token.trim();
  if (t === '영구' || t === 'forever' || t === 'perm') return Infinity;
  const m = /^(\d+)(분|m|시간|h|일|d)?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const unit = m[2] ?? '분';
  const ms =
    unit === '시간' || unit === 'h'
      ? n * 60 * MINUTE
      : unit === '일' || unit === 'd'
        ? n * 1440 * MINUTE
        : n * MINUTE;
  return ms;
}

/** 30분 / 2시간 / 3일 / 영구 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return '영구';
  const min = Math.round(ms / MINUTE);
  if (min % 1440 === 0) return `${min / 1440}일`;
  if (min % 60 === 0) return `${min / 60}시간`;
  return `${min}분`;
}

const WEATHER_WORDS: Record<string, Weather> = {
  맑음: 'sunny',
  비: 'rain',
  바람: 'wind',
  눈: 'snow',
};

/** "비"·"rain" → rain */
export function parseWeather(token: string | undefined): Weather | null {
  if (!token) return null;
  if (WEATHERS.includes(token as Weather)) return token as Weather;
  return WEATHER_WORDS[token] ?? null;
}

/** 운영자 기록의 종류 */
export const ADMIN_ACTIONS = [
  'give',
  'take',
  'gold',
  'summon',
  'goto',
  'unstuck',
  'kick',
  'mute',
  'unmute',
  'ban',
  'unban',
  'revert',
  'time',
  'day',
  'season',
  'weather',
  'announce',
  'project',
  'role',
  'logout',
  'eventStart',
  'eventEnd',
  'festivalStart',
  'festivalEnd',
  'reportResolve',
  'snapshot',
  'restore',
  'scheduleNotice',
  'cancelNotice',
  'maintenance',
  'maintenanceCancel',
  'residentPoints',
  'smeltFinish',
  'golden',
  'noticeMove',
  'maintenanceMove',
  'eventMove',
  'festivalMove',
  'webLogin',
  'webPassword',
  'gmModeOn',
  'gmModeOff',
] as const;
export type AdminActionKind = (typeof ADMIN_ACTIONS)[number];

/** 운영자 기록에서 보여 줄 한국어 이름 */
export const ADMIN_ACTION_LABEL: Record<AdminActionKind, string> = {
  give: '지급',
  take: '회수',
  gold: '골드',
  summon: '소환',
  goto: '가기',
  unstuck: '구출',
  kick: '추방',
  mute: '채팅금지',
  unmute: '채팅허용',
  ban: '차단',
  unban: '차단해제',
  revert: '되돌리기',
  time: '시간',
  day: '날짜',
  season: '계절',
  weather: '날씨',
  announce: '공지',
  project: '의뢰완료',
  role: '역할',
  logout: '강제 로그아웃',
  eventStart: '이벤트 시작',
  eventEnd: '이벤트 끝',
  festivalStart: '축제 열기',
  festivalEnd: '축제 끝',
  reportResolve: '신고 처리',
  snapshot: '스냅샷',
  restore: '스냅샷 복원',
  scheduleNotice: '예약 공지',
  cancelNotice: '예약 취소',
  maintenance: '점검 예약',
  maintenanceCancel: '점검 취소',
  residentPoints: '친밀도',
  smeltFinish: '화로 완료',
  golden: '황금섬',
  noticeMove: '예약 공지 옮기기',
  maintenanceMove: '점검 옮기기',
  eventMove: '이벤트 옮기기',
  festivalMove: '축제 옮기기',
  webLogin: '운영자 페이지 로그인',
  webPassword: '운영자 비밀번호 바꾸기',
  gmModeOn: '운영 모드 켜기',
  gmModeOff: '운영 모드 끄기',
};

/** 신고 상태: 새 신고 · 처리함 · 무시 */
export const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  open: '새 신고',
  resolved: '처리함',
  dismissed: '무시',
};

/** 되돌릴 수 있는 기록 종류 */
export const REVERTIBLE: readonly AdminActionKind[] = [
  'give',
  'take',
  'gold',
  'mute',
  'unmute',
  'ban',
  'unban',
];

/**
 * 계정 역할
 * - gm: 운영자 페이지 전용. 게임에는 로그인하지 못함 (운영 서버)
 * - gmplay: 게임 안 운영자. 평소에는 보통 플레이어이고, 운영자 페이지에서 운영 모드를 켜 준 동안만 FIELD_COMMANDS
 */
export const ROLES = ['player', 'gm', 'gmplay'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = {
  player: '플레이어',
  gm: '운영자 (페이지 전용)',
  gmplay: '게임 안 운영자',
};
