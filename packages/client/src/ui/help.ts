// 도움말 창 (H 또는 "도움말" 단추): 처음 하는 사람이 할 일·조작법·즐길거리를 한눈에.
// 처음 접속한 기기에서는 저절로 한 번 열림 (localStorage). 맨 위는 이번 계절 달력 (shared calendar.ts — 게임 시각은 WorldScene이 알려 줌)
import {
  SEASON_NAMES,
  calendarYear,
  seasonCalendar,
  upcomingEvents,
  type CalendarToday,
  type Season,
  josa,
} from '@mmo/shared';
import { isTouchDevice } from './touch.ts';
import './help.css';
import { registerPanel } from './panelStack.ts';
import { keyLines, pcKeys } from './keyGuide.ts';
import { PAD_KEYS } from './gamepad.ts';
import { keyBinds } from './keyBinds.ts';

const SEEN_KEY = 'mmo.help.seen';

/** 달력에 쓰는 지금 게임 날짜와 오늘의 서버 판정 (서버 시각을 받기 전이면 clock이 null) */
export interface CalendarClock {
  absoluteDay: number;
  season: Season;
  day: number;
  today?: CalendarToday;
}

interface Section {
  title: string;
  lines: string[];
}

function sections(touch: boolean): Section[] {
  const use = touch ? '사용 버튼' : keyBinds.label('use');
  const talk = touch ? 'E 버튼' : keyBinds.label('talk');
  const touchPush = touch ? '밀기 버튼' : keyBinds.label('push');
  const book = touch ? '⋯ → 도감' : '도감 B';
  return [
    {
      title: '처음 할 일',
      lines: [
        '내 농장은 마을 광장에서 왼쪽(서쪽) 길 끝에 있어요. 맵 왼쪽 가장자리의 "← 내 농장" 표시를 따라가세요.',
        `농장 흙에서 괭이로 갈고(${use}) → 씨앗을 골라 심고 → 물뿌리개로 물을 주면 며칠 뒤 수확해요.`,
        `광장 잡화점 건물 문으로 들어가면 마을 상점: 가게 주인 앞에서 ${talk} — 씨앗 가게·낚시 가게·대장간·목공방·옷가게·먹거리 가게가 물건 종류마다 따로 사고팔아요. 농장 출하함에 넣으면 다음 날 아침 돈이 들어와요.`,
        '새 캐릭터는 화면 왼쪽 위 "✦ 첫 걸음"이 다음 할 일을 알려 줘요 (다섯 가지를 다 하면 사라져요 · 설정에서 끄기)',
      ],
    },
    {
      title: touch ? '조작 (휴대폰)' : '조작',
      lines: touch
        ? [
            '왼쪽 동그라미로 걷기 · 사용 버튼 = 도구 쓰기·줍기·먹이 주기 · E = 말 걸기·열기',
            '아래 칸을 누르면 그 도구·물건을 들어요 · ⋯ 버튼에 숙련도·친구·옷장·도감·도움말·지도·사진',
            '가방: 칸을 누르고 옮길 칸을 누르면 옮겨요 · 가로로 돌렸을 때 작으면 "전체 화면" 단추',
          ]
        : [
            ...keyLines(pcKeys()),
            ...keyLines(PAD_KEYS, 8).map((l) => `게임패드: ${l}`),
            '설정 창(오른쪽 아래 "설정")에서 소리·글자 크기·움직임 줄이기·지도 투명도, 키 안내·키 바꾸기',
          ],
    },
    {
      title: '내 섬',
      lines: [
        '내 농장 = 내 섬이에요. 새 캐릭터는 만들 때 섬 후보 4개 중에서 골라요 (다시 뽑기 3번)',
        `친구 창(F) "초대장": 이름으로 섬 초대장을 보내요 (24시간). 받은 초대장을 두 번 누르면 비행기를 타고 그 섬으로`,
        `친구 창 "섬 구경": "오늘 내 섬 공개하기"를 켜면 누구나 초대장 없이 구경 와요. 남의 섬은 "✈ 구경 가기"`,
        `섬 마을 문 옆 비행장에서 ${talk}: 비행기를 타고 마을로 · 내 섬의 손님을 ${touch ? '누르면' : '클릭하면'} "내 섬에서 내보내기" (그날 다시 못 와요)`,
        '섬 주인이 접속하지 않았으면 손님은 구경만 할 수 있어요 (도구·채집·상자·출하함 안 됨)',
        '섬 별점 ★: 내 섬에 놓은 꾸미기(종류가 다양할수록)·자라는 작물로 매겨져요. 별이 처음 오를 때마다 골드',
        '마을 상점 목공방 "가구" 탭의 섬 꾸미기(꽃 화단·어린 나무·표지판·새 물그릇·우물)는 섬 밖에만 놓고 별점이 많이 올라요',
        '마을 게시판 "예쁜 섬": 이번 주 구경 온 사람이 많은 섬 순위 (지난주 1등은 1,000G 편지) · 다른 섬에 처음 가면 여행 수첩 도장 (10·25·50곳 보상)과 섬 주인에게 방문 기념품',
        '아주 드물게(하루 2%) 내 섬에 반짝이는 황금 워프가 생겨요: 밟으면 10분 동안 황금섬에서 좋은 재료·희귀 씨앗을 주워요',
        '마을 상점 목공방 "집 고치기" 탭 "섬 이사" (5,000G): 농장의 꾸미기·작물을 다 치운 뒤 새 섬으로 옮길 수 있어요',
      ],
    },
    {
      title: '즐길거리',
      lines: [
        '숲·해변·언덕·습지·동굴에서 채집 (도끼·곡괭이는 마을 상점 대장간), 물가에서 낚시, 화덕·작업대에서 요리',
        `흙이 들썩이는 작은 흙더미 = 땅 파기 자리: 괭이를 들고 ${use}`,
        '반짝이는 빛무리 = 누구나 한 번씩 줍는 자리 · 큰 나무·바위는 여럿이 함께 치면 금방 쓰러져요',
        `맵마다 사는 동물에게 좋아하는 먹이를 들고 ${use} → 하트가 오르면 선물 (${book} → 동물 친구)`,
        '처음 얻은 작물·물고기·채집물·요리·만든 물건은 도감에 기록되고, 많이 모으면 골드 보상',
        `낚싯대를 들고 물가에서 ${use} → 입질이 오면 ${use}${josa(use, '을')} 누르고 있으면 칸이 올라가고 떼면 내려가요. 물고기를 칸 안에 3초 두면 잡혀요`,
        '광장의 우편함에서 친구에게 편지와 물건을 보내고 받아요',
        `다른 사람을 ${touch ? '누르면' : '클릭하면'} 귓속말·친구 추가·거래 신청·선물·차단·신고 (선물은 툴바에서 고른 물건)`,
        `마을 게시판(${talk})의 마을 의뢰: 필요한 물건을 내면 값의 120% 골드, 다 모이면 새 시설이 열리고 기여한 모두에게 감사 선물 편지 (다 열린 뒤엔 게임 7일마다 이번 주 목표)`,
        '장터가 열리면 주말마다 떠돌이 상인이 와요 (이번 계절 씨앗 할인·희귀 씨앗·한정 꾸미기)',
        '출하함에 넣으면 다음 날 아침 6시에 돈이 들어오고(그 전엔 출하함 창에서 꺼내기), 마을 상점에서는 바로 팔 수 있어요 (물고기는 낚시 가게, 광석은 대장간처럼 종류마다 사 주는 가게가 달라요)',
        '가방 아래 "정리": 같은 물건을 모아 종류별로 늘어놓아요 (툴바 1~0칸은 자리 그대로, 같은 물건이면 그 칸에 모음). 칸을 누른 뒤 "버리기"로 버려요 (확장권은 못 버림)',
        `농장 집 문으로 들어가면 내 집: 마을 상점 목공방에서 산 가구를 들고 ${use}${josa(use, '으로')} 놓아요 (낫으로 거둠)`,
        `내 집에서 의자·식탁·소파·러그 같은 가구를 바라보고 ${talk}${touch ? '' : ` (또는 ${keyBinds.label('turn')})`}: 옆으로 돌리기`,
        `내 집 가구·내 농장 꾸미기를 바라보고 ${touchPush}: 바라보는 쪽으로 한 칸 밀기`,
        '보관 상자 창 맨 위에서 이름표(8자)를 붙이면 상자 위에 보여요',
        `밤(20:00~)에 내 집 침대 옆에서 ${talk}: 푹 자면 기력이 가득 차고 +20`,
        '아침(6:00~10:00)에 그날 처음 먹는 요리는 든든한 아침: 기력이 가득해도 먹을 수 있고 +20 더',
        '비·바람 부는 날과 겨울엔 따뜻한 국물, 여름 맑은 날엔 시원한 주스·샐러드를 아침으로 먹으면 +10 더',
        `친구 창(F)의 "집 구경"으로 친구 집에 놀러 가서, 문 옆 방명록에서 ${talk}: ♥와 한마디 남기기 (친구 창 "내 방명록 글"에서 받은 답글 보기)`,
        `마을 게시판(${talk})의 "오늘의 부탁": 주민 부탁 3개를 들어주면 골드 (현실 시간 매일 오전 6시에 새로)`,
        `광장의 주민에게 ${talk}${josa(talk, '으로')} 말을 걸면 친해져요. 하트가 오르면 선물 (${book} → 주민)`,
        `하트가 오른 주민·마을 이야기는 말을 걸 때마다 이어져요 (하루 한 장, ${book} → 이야기 탭에서 진행·다시 읽기)`,
        '계절 22~28일은 광장 축제: 축제 날 그 계절 주민에게 말을 걸면 축제 부탁 (하루 한 번, 그해 처음이면 답례)',
        '계절의 10일 11~15시는 계절 소풍: 연못 북쪽 돗자리에서 요리를 들고 Space로 도시락 나누기 (비·눈이면 다음 날)',
        '비·눈이 아닌 아침 6~9시엔 그날의 주민 하나가 마을 길을 한 바퀴: 곁에서 손 흔들기(👋)로 인사하면 오늘 마을 소식과 친밀도 +5 (하루 한 번)',
        '여름·가을 16일 8~18시는 마을 낚시 대회: 어디서든 낚은 물고기가 그 물고기 치고 얼마나 큰지로 겨룸 (1~3등 상금, 1등 트로피)',
        `맑은 밤 21시부터 광장 등불나무 둘레에 주민이 모여요. 계절의 7·14·21·28일 밤엔 나무 앞에서 ${use}${josa(use, '으로')} 잎등 띄우기 (하루 한 번)`,
        '드물게 희귀·진귀·전설 아이템이 나와요. 운이 좋으면 나만!',
      ],
    },
  ];
}

let installed: HelpPanel | null = null;

/** 도움말 창 (한 번만 만들고 맵을 옮겨도 그대로) */
export function helpPanel(): HelpPanel {
  return (installed ??= new HelpPanel());
}

export class HelpPanel {
  private root: HTMLElement;
  private button: HTMLButtonElement;

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};
  /** 지금 게임 날짜 (달력) — 맵 장면이 알려 줌, 없으면 달력 없이 */
  private clock: (() => CalendarClock | null) | null = null;

  /** 맵 장면이 게임 시각을 알려 줌 (열려 있으면 다시 그림) */
  setClock(fn: (() => CalendarClock | null) | null) {
    this.clock = fn;
    if (this.open) this.render();
  }

  /** 열려 있는 동안: 서버 시각이 처음 오거나 날·오늘 판정이 바뀌면 다시 그림 */
  private watch = 0;
  private shownKey = '';
  private calendarKey() {
    const now = this.clock?.();
    return now ? `${now.absoluteDay}:${now.today?.picnic}:${now.today?.leaf}` : '';
  }

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel help-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    this.button = Object.assign(document.createElement('button'), {
      className: 'help-open',
      type: 'button',
      textContent: '도움말',
    });
    this.button.addEventListener('click', () => this.toggle());
    document.body.append(this.root, this.button);
    window.addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement | null;
      // 창·문서에서 온 키(대상이 요소가 아님)도 있음 — 다른 키 처리와 같이 closest가 없으면 건너뜀
      if (e.repeat || t?.closest?.('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'h' || e.key === 'H' || e.key === 'ㅗ') this.toggle();
    });
  }

  get open() {
    return !this.root.hidden;
  }

  /** 이 기기에서 처음이면 한 번 열어 줌 */
  showOnce() {
    // 저장소를 못 쓰면 그냥 열지 않음
    const seen = (() => {
      try {
        const was = localStorage.getItem(SEEN_KEY) === '1';
        localStorage.setItem(SEEN_KEY, '1');
        return was;
      } catch {
        return true;
      }
    })();
    if (!seen) this.toggle(true);
  }

  toggle(open = this.root.hidden) {
    this.root.hidden = !open;
    window.clearInterval(this.watch);
    if (!open) return;
    this.render();
    this.watch = window.setInterval(() => {
      if (this.root.hidden) return window.clearInterval(this.watch);
      if (this.calendarKey() !== this.shownKey) {
        const top = this.root.scrollTop;
        this.render();
        this.root.scrollTop = top;
      }
    }, 1000);
  }

  close() {
    this.toggle(false);
  }

  destroy() {
    window.clearInterval(this.watch);
    this.offPanel();
    this.root.remove();
    this.button.remove();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const touch = isTouchDevice();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent = '도움말';
    const close = Object.assign(document.createElement('button'), {
      type: 'button',
      textContent: touch ? '닫기' : '닫기 (H)',
    });
    close.addEventListener('click', () => this.close());
    head.append(title, close);
    r.append(head);
    const now = this.clock?.();
    this.shownKey = this.calendarKey();
    if (now) this.renderCalendar(now);
    for (const s of sections(touch)) {
      const h = document.createElement('div');
      h.className = 'trade-section';
      h.textContent = s.title;
      const ul = document.createElement('ul');
      ul.className = 'help-list';
      for (const line of s.lines) {
        const li = document.createElement('li');
        li.textContent = line;
        ul.append(li);
      }
      r.append(h, ul);
    }
  }

  /** 이번 계절 달력: 28칸(7×4)에 그날의 일 그림, 오늘 테두리, 지난 날 흐리게 + 다가오는 일 몇 줄 */
  private renderCalendar(now: CalendarClock) {
    const r = this.root;
    const h = document.createElement('div');
    h.className = 'trade-section';
    h.textContent = `이번 계절 달력 · ${calendarYear(now.absoluteDay)}년차 ${SEASON_NAMES[now.season]} (오늘 ${now.day}일)`;
    const grid = document.createElement('div');
    grid.className = 'cal-grid';
    for (const c of seasonCalendar(now.absoluteDay, now.today)) {
      const cell = document.createElement('div');
      cell.className = 'cal-day';
      if (c.absoluteDay === now.absoluteDay) cell.classList.add('today');
      else if (c.absoluteDay < now.absoluteDay) cell.classList.add('past');
      const num = document.createElement('span');
      num.className = 'cal-num';
      num.textContent = String(c.day);
      const icons = document.createElement('span');
      icons.className = 'cal-icons';
      // 축제가 아닌 일 먼저 (축제 칸이 이어져도 소풍·생일 그림이 보이게), 많으면 둘까지
      const marks = [
        ...c.marks.filter((m) => m.kind !== 'fest'),
        ...c.marks.filter((m) => m.kind === 'fest'),
      ];
      icons.textContent = marks
        .slice(0, 2)
        .map((m) => m.icon)
        .join('');
      if (c.marks.length) cell.title = c.marks.map((m) => m.text).join('\n');
      cell.append(num, icons);
      grid.append(cell);
    }
    const ul = document.createElement('ul');
    ul.className = 'help-list cal-next';
    const next = upcomingEvents(now.absoluteDay, now.today).slice(0, 5);
    if (!next.length) {
      const li = document.createElement('li');
      li.textContent = '이번 계절에 남은 마을 일이 없어요';
      ul.append(li);
    }
    for (const e of next) {
      const li = document.createElement('li');
      const when = e.inDays === 0 ? '오늘' : e.inDays === 1 ? '내일' : `${e.inDays}일 뒤`;
      li.textContent = `${when} (${e.day}일) · ${e.text}`;
      ul.append(li);
    }
    r.append(h, grid, ul);
  }
}
