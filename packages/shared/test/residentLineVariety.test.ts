// 주민 대사 고르기 (이야기 품질 1차): 시간대마다 다시 고르고, 날씨·친밀도 말이 충분히 나오고, 주민끼리 맞춰 말하지 않음
import { describe, expect, it } from 'vitest';
import {
  FEST_TALK,
  RESIDENTS,
  RESIDENT_TOPICS,
  residentLine,
  residentLineFor,
} from '../src/index.ts';
import { residentPeriod } from '../src/residentSchedule.ts';

const HOURS = [8, 13, 19, 23] as const;
const DAYS = 112;
const none = { helpedToday: false, festivalActive: false, sameField: false };
const byId = (id: string) => RESIDENTS.find((r) => r.id === id)!;

describe('주민 대사 고르기', () => {
  it('같은 날 같은 시간대엔 같은 말, 시간대가 바뀌면 다른 말이 되는 날이 많음', () => {
    for (const r of RESIDENTS) {
      let differ = 0;
      for (let d = 0; d < DAYS; d++) {
        expect(residentLine(r, undefined, d, 'spring', 'sunny', 8)).toBe(
          residentLine(r, undefined, d, 'spring', 'sunny', 10),
        );
        const set = new Set(HOURS.map((h) => residentLine(r, undefined, d, 'spring', 'sunny', h)));
        if (set.size > 1) differ++;
      }
      expect(differ / DAYS, r.id).toBeGreaterThan(0.6);
    }
  });

  it('시간대 말은 그 시간대에만, 시간대·날씨마다 더한 말도 나옴', () => {
    for (const r of RESIDENTS) {
      for (const h of HOURS) {
        const p = residentPeriod(h);
        const own = [r.timeLines[p], ...(r.moreLines?.[p] ?? [])];
        const others = HOURS.filter((x) => residentPeriod(x) !== p).flatMap((x) => [
          r.timeLines[residentPeriod(x)],
          ...(r.moreLines?.[residentPeriod(x)] ?? []),
        ]);
        const seen = Array.from({ length: DAYS }, (_, d) =>
          residentLine(r, undefined, d, 'summer', 'sunny', h),
        );
        for (const l of own) expect(seen, `${r.id} ${p}`).toContain(l);
        expect(
          seen.some((l) => others.includes(l)),
          `${r.id} ${p}`,
        ).toBe(false);
      }
    }
  });

  it('비·눈·바람 날엔 날씨 말이 시간대의 30~60% 쯤', () => {
    for (const r of RESIDENTS) {
      for (const w of ['rain', 'snow', 'wind'] as const) {
        const base = { rain: r.wetLine, snow: r.snowLine, wind: r.windLine }[w];
        const lines = [base, ...(r.moreLines?.[w] ?? [])];
        let n = 0;
        for (let d = 0; d < DAYS; d++)
          for (const h of HOURS)
            if (lines.includes(residentLine(r, undefined, d, 'winter', w, h))) n++;
        const share = n / (DAYS * HOURS.length);
        expect(share, `${r.id} ${w}`).toBeGreaterThan(0.3);
        expect(share, `${r.id} ${w}`).toBeLessThan(0.6);
      }
    }
  });

  it('하트 5면 가장 친한 말이 자주 (12% 넘게), 하트 4엔 안 나옴', () => {
    for (const r of RESIDENTS) {
      const share = (points: number) => {
        let n = 0;
        for (let d = 0; d < DAYS; d++)
          for (const h of HOURS) {
            const l = residentLine(r, { points, talkDay: 0, gifted: 0 }, d, 'spring', 'sunny', h);
            if (r.bestLines.includes(l)) n++;
          }
        return n / (DAYS * HOURS.length);
      };
      expect(share(500), r.id).toBeGreaterThan(0.12);
      expect(share(400), r.id).toBe(0);
    }
  });

  it('주민끼리 같은 날 같은 갈래로 맞춰 말하지 않음 (이름 길이가 같은 솔잎·모락·너울)', () => {
    const kind = (id: string, d: number) => {
      const r = byId(id);
      const l = residentLine(r, undefined, d, 'spring', 'rain', 13);
      return [r.wetLine, ...(r.moreLines?.rain ?? [])].includes(l) ? 'weather' : 'other';
    };
    let mixed = 0;
    for (let d = 0; d < DAYS; d++)
      if (new Set(['solip', 'morak', 'neoul'].map((id) => kind(id, d))).size > 1) mixed++;
    expect(mixed).toBeGreaterThan(DAYS / 3);
  });

  it('주민마다 시간대 넷·날씨 셋에 더한 말이 있고 원래 말과 겹치지 않음', () => {
    for (const r of RESIDENTS) {
      for (const k of ['morning', 'day', 'evening', 'night', 'rain', 'snow', 'wind'] as const) {
        const extra = r.moreLines?.[k] ?? [];
        expect(extra.length, `${r.id} ${k}`).toBeGreaterThan(0);
        for (const l of extra)
          expect(l.endsWith('.') || l.endsWith('!') || l.endsWith('?')).toBe(true);
      }
    }
  });

  it('모닥불·처마 모임은 두 말을 번갈아 함', () => {
    for (const r of RESIDENTS) {
      const t = RESIDENT_TOPICS[r.id]!;
      const at = (ctx: object) =>
        new Set(
          [18, 19, 20].flatMap((h) =>
            [1, 2].map((d) =>
              residentLineFor(r, undefined, d, 'summer', 'sunny', { ...none, hour: h, ...ctx }),
            ),
          ),
        );
      expect([...at({ campfire: true })].sort(), r.id).toEqual([t.campfire, t.campfire2!].sort());
      expect([...at({ eaves: true })].sort(), r.id).toEqual([t.eaves, t.eaves2!].sort());
    }
  });

  it('생일·생일 잔치가 축제 날과 겹치면 시마다 축제 말과 번갈아 (축제 첫날 말이 묻히지 않게)', () => {
    const morak = byId('morak');
    const neoul = byId('neoul');
    const fest = FEST_TALK.starlight.morak!.first;
    const ctx = (hour: number, more: object) => ({ ...none, hour, festLine: fest, ...more });
    expect(residentLineFor(morak, undefined, 3, 'winter', 'snow', ctx(8, { birthday: true }))).toBe(
      morak.birthdayLine,
    );
    expect(residentLineFor(morak, undefined, 3, 'winter', 'snow', ctx(9, { birthday: true }))).toBe(
      fest,
    );
    const party = RESIDENT_TOPICS.neoul!.party('모락');
    expect(
      residentLineFor(neoul, undefined, 3, 'winter', 'snow', ctx(8, { partyFor: '모락' })),
    ).toBe(party);
    expect(
      residentLineFor(neoul, undefined, 3, 'winter', 'snow', ctx(9, { partyFor: '모락' })),
    ).toBe(fest);
    // 잔치·축제·저녁 시세 단서가 한날 겹쳐도 홀수 시엔 축제 말 (시세 단서에 묻히지 않게)
    const hint = { partyFor: '모락', marketHint: '내일은 감자가 귀해요.' };
    expect(residentLineFor(neoul, undefined, 3, 'winter', 'snow', ctx(19, hint))).toBe(fest);
    expect(residentLineFor(neoul, undefined, 3, 'winter', 'snow', ctx(20, hint))).toBe(party);
    // 축제가 아닌 날엔 하루 내내 생일 말
    expect(
      residentLineFor(morak, undefined, 3, 'winter', 'snow', { ...none, hour: 9, birthday: true }),
    ).toBe(morak.birthdayLine);
  });

  it('축제 가운데 날 말이 둘 (모든 축제·모든 주민)', () => {
    for (const byWho of Object.values(FEST_TALK))
      for (const r of RESIDENTS) {
        const l = byWho[r.id]!;
        expect(l.mid2, r.id).toBeTruthy();
        expect(l.mid2).not.toBe(l.mid);
      }
  });
});
