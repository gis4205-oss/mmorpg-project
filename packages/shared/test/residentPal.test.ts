// 단짝 이웃 규칙 (shared residentPal.ts)
import { describe, expect, it } from 'vitest';
import {
  DECOR_KINDS,
  PAL_COLORS,
  PAL_GRASS,
  PAL_TITLE,
  PAL_WAIT_DAYS,
  RESIDENTS,
  RESIDENT_PALS,
  RESIDENT_TALES,
  allTitles,
  cleanPal,
  cleanResidentBonds,
  earnedTitles,
  emptySkills,
  itemById,
  itemSources,
  palAfterLine,
  palGrass,
  palKeeps,
  palSceneAfter,
  palSceneLines,
  palStep,
  palTalk,
  palTodo,
  palWalkLeft,
  type PalFacts,
  type PalProgress,
  type ResidentBond,
} from '../src/index.ts';

const facts = (o: Partial<PalFacts> = {}): PalFacts => ({
  day: 100,
  hour: 12,
  weather: 'sunny',
  rainedYesterday: false,
  found: ['wildflower', 'reed'],
  count: () => 0,
  ...o,
});
const bond = (pal?: PalProgress, o: Partial<ResidentBond> = {}): ResidentBond => ({
  points: 500,
  talkDay: 1,
  gifted: 5,
  chats: [1, 2, 3, 4, 5],
  tale: { n: 4, f: 2, g: 1, day: 1 },
  ...(pal ? { pal } : {}),
  ...o,
});
const kind = (id: string, b: ResidentBond, f: Partial<PalFacts> = {}) =>
  palStep(id, b, facts(f))?.kind ?? null;

describe('단짝 이웃', () => {
  it('하트 5·하트 5의 대화·첫 이야기를 마쳐야 약속을 꺼냄 (둘째 장은 보지 않음)', () => {
    expect(kind('solip', bond())).toBe('promise');
    expect(kind('solip', bond(undefined, { points: 499 }))).toBeNull();
    expect(kind('solip', bond(undefined, { chats: [1, 2, 3, 4] }))).toBeNull();
    expect(kind('solip', bond(undefined, { tale: { n: 4, f: 1, day: 1 } }))).toBeNull();
    expect(palStep('nobody', bond(), facts())).toBeNull();
  });

  it('하루에 한 걸음: 같은 날에는 아무 말도 없음', () => {
    for (const r of RESIDENTS)
      for (const n of [1, 2, 3] as const)
        expect(kind(r.id, bond({ n, day: 100 }), { hour: 22, count: () => 9 })).toBeNull();
  });

  it('준비 하나: 주민마다 다른 일', () => {
    const p1 = { n: 1, day: 99 } as const;
    // 솔잎: 도감에 오른 풀 가운데 셋
    const s = palStep('solip', bond(p1), facts());
    expect(s?.kind === 'pick' && s.picks).toEqual(['reed', 'wildflower', 'wild_berry']);
    expect(palGrass([])).toHaveLength(3);
    expect(new Set(palGrass(PAL_GRASS)).size).toBe(3);
    // 물결: 나무 3
    expect(kind('mulgyeol', bond(p1), { count: () => 2 })).toBe('hint');
    expect(kind('mulgyeol', bond(p1), { count: () => 3 })).toBe('done');
    // 보리: 든 작물 (반짝 작물도 이름은 원래대로), 작물이 아니면 귀띔
    const b = palStep('bori', bond(p1), facts({ held: 'potato_star' }));
    expect(b?.kind === 'bring' && b.question).toContain('감자요?');
    expect(b?.kind === 'bring' && b.itemId).toBe('potato_star');
    expect(kind('bori', bond(p1), { held: 'wood' })).toBe('hint');
    // 모락: 든 요리
    expect(kind('morak', bond(p1), { held: 'seaweed_soup' })).toBe('bring');
    expect(kind('morak', bond(p1), { held: 'potato' })).toBe('hint');
    // 너울: 바닷가에서 등대 불빛을 보고 온 뒤
    expect(kind('neoul', bond(p1))).toBe('hint');
    expect(kind('neoul', bond({ ...p1, seen: 1 }))).toBe('done');
  });

  it('준비 둘: 보리는 밤에만, 물결은 글씨 색 셋', () => {
    const p2 = { n: 2, day: 99, pick: 'potato' } as const;
    expect(kind('bori', bond(p2), { hour: 20 })).toBe('hint');
    for (const hour of [21, 0, 5]) expect(kind('bori', bond(p2), { hour })).toBe('done');
    const m = palStep('mulgyeol', bond({ n: 2, day: 99 }), facts());
    expect(m?.kind === 'pick' && m.options).toEqual([...PAL_COLORS]);
    expect(kind('neoul', bond({ n: 2, day: 99 }))).toBe('done');
  });

  it('약속의 하루: 시각과 날씨, 닷새를 기다려도 안 오면 아무 날씨에나', () => {
    const at = (id: string, day: number, f: Partial<PalFacts>) => {
      const s = palStep(id, bond({ n: 3, day }), facts(f));
      return s?.kind === 'scene' ? (s.anyway ? 'anyway' : 'ok') : s?.kind;
    };
    expect(at('solip', 99, { hour: 7 })).toBe('hint');
    expect(at('solip', 99, { hour: 7, weather: 'rain' })).toBe('ok');
    expect(at('solip', 99, { hour: 7, rainedYesterday: true })).toBe('ok');
    expect(at('solip', 99, { hour: 10, weather: 'rain' })).toBe('hint');
    expect(at('solip', 100 - PAL_WAIT_DAYS, { hour: 7 })).toBe('hint');
    expect(at('solip', 99 - PAL_WAIT_DAYS, { hour: 7 })).toBe('anyway');
    // 날씨는 비켜도 시각은 그대로
    expect(at('solip', 1, { hour: 12 })).toBe('hint');
    expect(at('mulgyeol', 99, { hour: 17, weather: 'wind' })).toBe('ok');
    expect(at('mulgyeol', 99, { hour: 17, weather: 'rain' })).toBe('hint');
    expect(at('bori', 99, { hour: 8, weather: 'snow' })).toBe('ok');
    expect(at('bori', 99, { hour: 9 })).toBe('hint');
    expect(at('morak', 99, { hour: 23 })).toBe('ok');
    expect(at('morak', 99, { hour: 0 })).toBe('hint');
    // 너울: 자정을 넘겨 02시 전까지
    for (const hour of [20, 23, 0, 1]) expect(at('neoul', 99, { hour })).toBe('ok');
    for (const hour of [2, 19]) expect(at('neoul', 99, { hour })).toBe('hint');
  });

  it('단짝이 된 뒤: 물건을 못 받았으면 그것부터, 단짝의 말은 사흘에 한 번 여섯을 차례로', () => {
    expect(kind('solip', bond({ n: 4, day: 100, c: 0 }))).toBe('gift');
    const pal: PalProgress = { n: 4, day: 100, c: 2, g: 1, pick: 'reed' };
    expect(kind('solip', bond(pal), { day: 102 })).toBeNull();
    expect(kind('solip', bond(pal), { day: 103 })).toBe('say');
    expect(kind('solip', bond({ ...pal, said: 103 }), { day: 105 })).toBeNull();
    for (const r of RESIDENTS) {
      const def = RESIDENT_PALS[r.id]!;
      expect(def.talks).toHaveLength(6);
      const said = def.talks.map((_, i) => palTalk(def, { ...pal, pick: 'potato', i }));
      expect(new Set(said).size).toBe(6);
      // 고른 말에 따라 달라지는 말이 하나
      const by = ([0, 1, 2] as const).map((c) =>
        def.talks.map((_, i) => palTalk(def, { ...pal, pick: 'potato', c, i })).join(),
      );
      expect(new Set(by).size).toBe(3);
    }
  });

  it('지난 약속의 말은 다녀온 뒤의 말로 (원래 대사가 바뀌면 여기서 걸림)', () => {
    for (const r of RESIDENTS) {
      const after = RESIDENT_PALS[r.id]!.after;
      const own = [...r.closeLines, ...r.bestLines];
      for (const [before, line] of Object.entries(after)) {
        expect(own).toContain(before);
        expect(palAfterLine(r.id, bond({ n: 4, day: 1 }), before)).toBe(line);
        expect(palAfterLine(r.id, bond({ n: 3, day: 1 }), before)).toBe(before);
      }
    }
  });

  it('다섯 주민 모두 이야기 첫 장·꾸미기·그림 글이 있고, 고른 것이 글에 들어감', () => {
    expect(Object.keys(RESIDENT_PALS).sort()).toEqual(RESIDENTS.map((r) => r.id).sort());
    const pick: Record<string, string> = {
      solip: 'reed',
      mulgyeol: '1',
      bori: 'potato',
      morak: 'seaweed_soup',
      neoul: '',
    };
    const word: Record<string, string> = {
      solip: '갈대',
      mulgyeol: '바다색',
      bori: '감자',
      morak: '해초국',
      neoul: '',
    };
    for (const r of RESIDENTS) {
      const def = RESIDENT_PALS[r.id]!;
      expect(RESIDENT_TALES[r.id]).toBeDefined();
      expect(DECOR_KINDS as readonly string[]).toContain(def.gift);
      const gift = itemById(def.gift)!;
      expect([gift.kind, gift.sellPrice, gift.bound]).toEqual(['decor', 0, true]);
      expect(itemSources(def.gift).join()).toContain('단짝 이웃');
      const pal: PalProgress = { n: 3, day: 1, pick: pick[r.id]! };
      const all = [
        ...palSceneLines(def, pal, false),
        ...palSceneLines(def, pal, true),
        ...[0, 1, 2].flatMap((c) => palSceneAfter(def, pal, c)),
      ];
      expect(all.join()).toContain(word[r.id]!);
      for (const l of all) expect(l).not.toMatch(/undefined|\[object/);
      expect([1, 2, 3].map((n) => palTodo(r.id, { n: n as 1, day: 1 })).every(Boolean)).toBe(true);
      expect(palTodo(r.id, { n: 4, day: 1 })).toBe('');
    }
  });

  it('저장: 진행을 그대로 읽고 이상한 값은 버림, 준비 물건은 평소 선물로 새지 않음', () => {
    const full: PalProgress = {
      n: 4,
      day: 9,
      pick: 'potato',
      c: 2,
      g: 1,
      said: 12,
      i: 3,
      walk: 13,
    };
    expect(cleanResidentBonds({ bori: bond(full) }).bori?.pal).toEqual(full);
    expect(cleanPal({ n: 1, day: 3, seen: 1 })).toEqual({ n: 1, day: 3, seen: 1 });
    for (const bad of [null, 'x', {}, { n: 0, day: 1 }, { n: 5, day: 1 }, { n: 1 }])
      expect(cleanPal(bad)).toBeUndefined();
    // 단짝이 되기 전에는 고른 말·받은 물건이 없음
    expect(cleanPal({ n: 2, day: 1, c: 1, g: 1, walk: 1 })).toEqual({ n: 2, day: 1 });
    expect(palKeeps('mulgyeol', bond({ n: 1, day: 1 }), 'wood')).toBe(true);
    expect(palKeeps('mulgyeol', bond({ n: 2, day: 1 }), 'wood')).toBe(false);
    expect(palKeeps('morak', bond({ n: 2, day: 1 }), 'clam')).toBe(true);
  });

  it('칭호는 첫 단짝에 하나, 함께 걷기는 게임 하루 한 번', () => {
    expect(allTitles()).toContain(PAL_TITLE);
    expect(earnedTitles(emptySkills(), undefined, { bori: bond({ n: 4, day: 1 }) })).toContain(
      PAL_TITLE,
    );
    expect(earnedTitles(emptySkills(), undefined, { bori: bond({ n: 3, day: 1 }) })).not.toContain(
      PAL_TITLE,
    );
    expect(palWalkLeft(bond({ n: 4, day: 1 }), 5)).toBe(true);
    expect(palWalkLeft(bond({ n: 4, day: 1, walk: 5 }), 5)).toBe(false);
    expect(palWalkLeft(bond({ n: 3, day: 1 }), 5)).toBe(false);
  });
});
