// 서버 전체가 함께 쓰는 게임 시계 (docs/SPEC.md 3.2). 모든 플레이어가 같은 시간
// 개발 모드에서는 /time, /day, /season, /weather 명령으로 시간을 앞당겨 테스트할 수 있음
import {
  DAYS_PER_SEASON,
  DAY_START_HOUR,
  REAL_MS_PER_GAME_DAY,
  REAL_MS_PER_GAME_MINUTE,
  WEATHERS,
  baseWeather,
  toGameTime,
  type GameTime,
  type Weather,
} from '@mmo/shared';

type Listener = () => void;

export class WorldClock {
  /** 개발 명령으로 앞당긴 시간 (ms). 운영에서는 항상 0 */
  private offsetMs = 0;
  /** 개발 명령으로 정한 날씨 (게임 날짜 → 날씨) */
  private weatherOverride = new Map<number, Weather>();
  private listeners = new Set<Listener>();

  constructor(
    readonly epochMs: number,
    private realNow: () => number = Date.now,
  ) {}

  now(): number {
    return this.realNow() + this.offsetMs;
  }

  time(): GameTime {
    return toGameTime(this.now(), this.epochMs);
  }

  today(): number {
    return this.time().absoluteDay;
  }

  weather = (absoluteDay: number): Weather =>
    this.weatherOverride.get(absoluteDay) ?? baseWeather(absoluteDay);

  /** 시계가 바뀌면(개발 명령) 알림 받기. 돌려받은 함수로 해제 */
  onChange(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ── 개발 명령 ─────────────────────────────────────────

  /** 오늘 날짜 안에서 시각만 바꿈 (예: 18:00). 날짜는 바뀌지 않음 */
  setTime(hour: number, minute: number) {
    const minutesFromDayStart = (hour * 60 + minute - DAY_START_HOUR * 60 + 24 * 60) % (24 * 60);
    const dayStart = this.epochMs + this.today() * REAL_MS_PER_GAME_DAY;
    // 분 경계 바로 뒤로 (반올림 오차로 1분 앞 시각이 되지 않게)
    this.jumpTo(dayStart + minutesFromDayStart * REAL_MS_PER_GAME_MINUTE + 1);
  }

  /** n일 뒤 아침 06:00으로 (기본 다음 날) */
  addDays(n = 1) {
    this.jumpTo(this.dayStartMs(this.today() + Math.max(1, n)));
  }

  /** 다음 계절 1일 06:00으로 */
  nextSeason() {
    const next = (Math.floor(this.today() / DAYS_PER_SEASON) + 1) * DAYS_PER_SEASON;
    this.jumpTo(this.dayStartMs(next));
  }

  setWeather(weather: Weather) {
    this.weatherOverride.set(this.today(), weather);
    this.emit();
  }

  /** 게임 날짜가 시작되는 실제 시각 (+1분 여유: 경계에서 반올림 오차 방지) */
  private dayStartMs(absoluteDay: number) {
    return this.epochMs + absoluteDay * REAL_MS_PER_GAME_DAY + REAL_MS_PER_GAME_MINUTE;
  }

  private jumpTo(targetMs: number) {
    this.offsetMs += targetMs - this.now();
    this.emit();
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }
}

/** 개발 명령 해석. 결과 메시지를 돌려줌 (모르는 명령이면 도움말) */
export function runDevCommand(clock: WorldClock, input: string): string {
  const [cmd, arg] = input.trim().split(/\s+/);
  switch (cmd) {
    case '/time': {
      const m = /^(\d{1,2}):(\d{2})$/.exec(arg ?? '');
      if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return '사용법: /time 18:00';
      clock.setTime(Number(m[1]), Number(m[2]));
      break;
    }
    case '/day': {
      const n = arg ? Number(arg) : 1;
      if (!Number.isInteger(n) || n < 1 || n > 365) return '사용법: /day [1~365]';
      clock.addDays(n);
      break;
    }
    case '/season':
      clock.nextSeason();
      break;
    case '/weather':
      if (!WEATHERS.includes(arg as Weather)) return `사용법: /weather ${WEATHERS.join('|')}`;
      clock.setWeather(arg as Weather);
      break;
    default:
      return '개발 명령: /time 18:00, /day [n], /season, /weather sunny|rain|wind';
  }
  const t = clock.time();
  return `시계 변경 → ${t.year}년차 ${t.season} ${t.day}일 ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')} (${clock.weather(t.absoluteDay)})`;
}
