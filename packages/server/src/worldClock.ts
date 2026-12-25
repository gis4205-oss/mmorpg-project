// 서버 전체가 함께 쓰는 게임 시계 (docs/SPEC.md 3.2). 모든 플레이어가 같은 시간
// 운영자 명령(/시간 /날짜 /계절 /날씨, shared/src/gm.ts)으로 앞당길 수 있고, 바꾼 시계는 DB에 저장됨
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

export interface ClockSnapshot {
  offsetMs: number;
  weather: [number, Weather][];
}

export class WorldClock {
  /** 운영자 명령으로 앞당긴 시간 (ms) */
  private offsetMs = 0;
  /** 운영자 명령으로 정한 날씨 (게임 날짜 → 날씨) */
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

  /** 지금부터 실제 ms 만큼 지난 때의 게임 날 */
  dayIn(ms: number): number {
    return toGameTime(this.now() + ms, this.epochMs).absoluteDay;
  }

  weather = (absoluteDay: number): Weather =>
    this.weatherOverride.get(absoluteDay) ?? baseWeather(absoluteDay);

  /** 운영자가 바꾼 시계 (서버를 다시 켜도 이어지게 DB에 저장) */
  snapshot(): ClockSnapshot {
    return { offsetMs: this.offsetMs, weather: [...this.weatherOverride] };
  }

  /** 저장해 둔 시계로. 날짜가 뒤로 가지 않게 지금보다 늦을 때만 시간을 맞춤 */
  restore(s: unknown) {
    const v = s as Partial<ClockSnapshot> | null;
    if (!v) return;
    if (typeof v.offsetMs === 'number' && Number.isFinite(v.offsetMs) && v.offsetMs > this.offsetMs)
      this.offsetMs = v.offsetMs;
    if (Array.isArray(v.weather))
      for (const [day, w] of v.weather)
        if (Number.isInteger(day) && WEATHERS.includes(w)) this.weatherOverride.set(day, w);
    this.emit();
  }

  /** 시계가 바뀌면(개발 명령) 알림 받기. 돌려받은 함수로 해제 */
  onChange(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ── 운영자 명령 ───────────────────────────────────────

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
