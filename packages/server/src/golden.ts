// 황금섬 (서버 메모리, shared/golden.ts): 계정마다 오늘(KST) 굴렸는지, 열려 있는 워프, 황금섬에 머무는 시간.
// 서버가 다시 켜지면 비워짐 (그날 다시 굴릴 수 있음 — 배포가 드물어서 받아들임)
import { GOLDEN_CHANCE, GOLDEN_STAY_MS, GOLDEN_WARP_MS, kstDay } from '@mmo/shared';

export interface GoldenWarp {
  /** 내 섬 칸 (아직 자리를 안 정했으면 -1 → 농장 룸이 정함) */
  x: number;
  y: number;
  until: number;
}

interface GoldenDay {
  day: string;
  /** 오늘 굴렸음 */
  rolled: boolean;
  warp: GoldenWarp | null;
  /** 황금섬에 있을 수 있는 끝 시각 */
  visitUntil: number | null;
}

export class GoldenBoard {
  private days = new Map<string, GoldenDay>();

  private today(accountId: string, now: number): GoldenDay {
    const day = kstDay(now);
    let d = this.days.get(accountId);
    if (!d || d.day !== day) {
      // 날이 바뀌어도 머무는 중인 황금섬은 그대로
      d = { day, rolled: false, warp: null, visitUntil: d?.visitUntil ?? null };
      this.days.set(accountId, d);
    }
    return d;
  }

  /** 오늘 처음 내 섬에 들어옴: 굴려서 워프가 생기면 true (하루 한 번만 굴림) */
  roll(accountId: string, now: number, rand: () => number): boolean {
    const d = this.today(accountId, now);
    if (d.rolled) return false;
    d.rolled = true;
    if (rand() >= GOLDEN_CHANCE) return false;
    d.warp = { x: -1, y: -1, until: now + GOLDEN_WARP_MS };
    return true;
  }

  /** 운영자: 바로 워프를 엶 (오늘 이미 갔어도) */
  force(accountId: string, now: number) {
    const d = this.today(accountId, now);
    d.rolled = true;
    d.warp = { x: -1, y: -1, until: now + GOLDEN_WARP_MS };
  }

  /** 열려 있는 워프 (시간이 지났으면 닫음) */
  warp(accountId: string, now: number): GoldenWarp | null {
    const d = this.days.get(accountId);
    if (!d?.warp) return null;
    if (d.warp.until <= now) {
      d.warp = null;
      return null;
    }
    return d.warp;
  }

  /** 워프를 밟음: 워프는 닫히고 GOLDEN_STAY_MS 동안 황금섬 */
  enter(accountId: string, now: number): number | null {
    const w = this.warp(accountId, now);
    if (!w) return null;
    const d = this.days.get(accountId)!;
    d.warp = null;
    d.visitUntil = now + GOLDEN_STAY_MS;
    return d.visitUntil;
  }

  /** 황금섬에 있을 수 있는 끝 시각 (없거나 지났으면 null) */
  visitUntil(accountId: string, now: number): number | null {
    const until = this.days.get(accountId)?.visitUntil ?? null;
    return until !== null && until > now ? until : null;
  }

  end(accountId: string) {
    const d = this.days.get(accountId);
    if (d) d.visitUntil = null;
  }
}
