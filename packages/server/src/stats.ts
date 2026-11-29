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

/** everySec마다 기록. 끄는 함수를 돌려줌 */
export function startStatsLog(online: () => number, everySec: number, log = console.log) {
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
    log(formatStats(sample));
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
