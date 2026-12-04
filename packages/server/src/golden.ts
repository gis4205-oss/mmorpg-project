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
  /** 바뀌면 (서버 상태에 저장하려고, islandState.ts) */
  onChange: () => void = () => {};

  /** 저장할 모양 (오늘 기록만) */
  toJSON(now = Date.now()) {
    const day = kstDay(now);
    return [...this.days].filter(
      ([, d]) => d.day === day || (d.visitUntil ?? 0) > now || (d.warp?.until ?? 0) > now,
    );
  }

  /** 저장해 둔 것 불러오기 (모양이 이상한 줄은 버림) */
  load(raw: unknown, now = Date.now()) {
    if (!Array.isArray(raw)) return;
    const day = kstDay(now);
    for (const row of raw) {
      if (!Array.isArray(row) || typeof row[0] !== 'string') continue;
      const d = row[1] as Partial<GoldenDay> | null;
      if (!d || typeof d.day !== 'string') continue;
      const warp =
        d.warp && typeof d.warp.until === 'number' && d.warp.until > now
          ? { x: Number(d.warp.x) || -1, y: Number(d.warp.y) || -1, until: d.warp.until }
          : null;
      const visitUntil =
        typeof d.visitUntil === 'number' && d.visitUntil > now ? d.visitUntil : null;
      if (d.day !== day && !visitUntil && !warp) continue;
      this.days.set(row[0], { day: d.day, rolled: d.rolled === true, warp, visitUntil });
    }
  }

  /** 농장 룸이 워프 자리를 정함 */
  placeWarp(accountId: string, x: number, y: number) {
    const w = this.days.get(accountId)?.warp;
    if (!w) return;
    w.x = x;
    w.y = y;
    this.onChange();
  }

  private today(accountId: string, now: number): GoldenDay {
    const day = kstDay(now);
    let d = this.days.get(accountId);
    if (!d || d.day !== day) {
      // 날이 바뀌어도 머무는 중인 황금섬과 아직 시간이 남은 워프는 그대로 (자정 직전에 열린 워프도 1시간)
      const warp = d?.warp && d.warp.until > now ? d.warp : null;
      d = { day, rolled: false, warp, visitUntil: d?.visitUntil ?? null };
      this.days.set(accountId, d);
    }
    return d;
  }

  /** 오늘 처음 내 섬에 들어옴: 굴려서 워프가 생기면 true (하루 한 번만 굴림) */
  roll(accountId: string, now: number, rand: () => number): boolean {
    const d = this.today(accountId, now);
    if (d.rolled) return false;
    d.rolled = true;
    // 어제 밤에 열린 워프가 아직 남아 있으면 그대로 (새로 굴려 자리·시간을 덮지 않음)
    if (d.warp && d.warp.until > now) {
      this.onChange();
      return false;
    }
    if (rand() >= GOLDEN_CHANCE) {
      this.onChange();
      return false;
    }
    d.warp = { x: -1, y: -1, until: now + GOLDEN_WARP_MS };
    this.onChange();
    return true;
  }

  /** 운영자: 바로 워프를 엶 (오늘 이미 갔어도) */
  force(accountId: string, now: number) {
    const d = this.today(accountId, now);
    d.rolled = true;
    d.warp = { x: -1, y: -1, until: now + GOLDEN_WARP_MS };
    this.onChange();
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
    this.onChange();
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
    this.onChange();
  }
}
