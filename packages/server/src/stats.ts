// 서버 상태 기록: 접속자 수·CPU·메모리·이벤트 루프 지연을 일정 간격으로 로그에 남김
// (플레이테스트·봇 부하 확인용. 운영에서는 docker compose logs server 로 봄)
import { monitorEventLoopDelay } from 'node:perf_hooks';

export interface StatsSample {
  online: number;
  /** 지난 기록 이후 CPU 사용률 (1코어 = 100%) */
  cpuPct: number;
  rssMb: number;
  /** 이벤트 루프 지연 (ms). 틱이 밀리는지 보는 값 */
  lagP99Ms: number;
  lagMaxMs: number;
}

export function formatStats(s: StatsSample): string {
  return (
    `[stats] online ${s.online} · cpu ${s.cpuPct.toFixed(1)}% · rss ${s.rssMb.toFixed(0)}MB` +
    ` · loop lag p99 ${s.lagP99Ms.toFixed(1)}ms max ${s.lagMaxMs.toFixed(1)}ms`
  );
}

/** 최근 기록 (운영자 대시보드 그래프). 오래된 것부터 버림 */
export class StatsHistory {
  private list: (StatsSample & { at: number })[] = [];
  constructor(readonly size: number) {}
  push(s: StatsSample, at = Date.now()) {
    this.list.push({ ...s, at });
    if (this.list.length > this.size) this.list.splice(0, this.list.length - this.size);
  }
  samples() {
    return [...this.list];
  }
}

/** 30초마다 120개 = 최근 1시간 */
export const STATS_SAMPLE_SEC = 30;
export const statsHistory = new StatsHistory(120);

/** 서버를 켠 뒤 console.error 수 (운영자 대시보드) */
export const errorCounter = { count: 0, since: Date.now(), last: '', lastAt: 0 };

/** console.error를 세도록 감쌈 (한 번만) */
export function countErrors() {
  const orig = console.error.bind(console);
  if ((console.error as { counted?: boolean }).counted) return;
  const wrapped = (...args: unknown[]) => {
    errorCounter.count++;
    errorCounter.lastAt = Date.now();
    errorCounter.last = String(args[0] ?? '').slice(0, 200);
    orig(...args);
  };
  (wrapped as { counted?: boolean }).counted = true;
  console.error = wrapped;
}

/** 대시보드용 기록을 STATS_SAMPLE_SEC마다 남기고, logEverySec(0이면 끔)마다 로그에도 */
export function startStatsSampler(online: () => number, logEverySec: number, log = console.log) {
  let lastLog = 0;
  return startStatsLog(online, STATS_SAMPLE_SEC, (line, sample) => {
    if (sample) statsHistory.push(sample);
    if (logEverySec > 0 && Date.now() - lastLog >= logEverySec * 1000) {
      lastLog = Date.now();
      log(line);
    }
  });
}

/** everySec마다 기록. 끄는 함수를 돌려줌 */
export function startStatsLog(
  online: () => number,
  everySec: number,
  log: (line: string, sample?: StatsSample) => void = console.log,
) {
  const lag = monitorEventLoopDelay({ resolution: 10 });
  lag.enable();
  let cpu = process.cpuUsage();
  let at = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const used = process.cpuUsage(cpu);
    const sample: StatsSample = {
      online: online(),
      cpuPct: ((used.user + used.system) / 1000 / (now - at)) * 100,
      rssMb: process.memoryUsage.rss() / 1024 / 1024,
      lagP99Ms: lag.percentile(99) / 1e6,
      lagMaxMs: lag.max / 1e6,
    };
    log(formatStats(sample), sample);
    cpu = process.cpuUsage();
    at = now;
    lag.reset();
  }, everySec * 1000);
  timer.unref();
  return () => {
    clearInterval(timer);
    lag.disable();
  };
}
