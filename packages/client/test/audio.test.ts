// 소리: 설정 읽기, 배경음악 악보 — docs/ART_STYLE.md
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SFX_NAMES,
  ambienceFor,
  parseSettings,
  sfxJitter,
} from '../src/audio/engine.ts';
import { degreeToMidi, makeBar, moodFor, seeded } from '../src/audio/musicPlan.ts';

describe('소리 설정', () => {
  it('저장된 값이 없거나 깨지면 기본값, 범위를 넘으면 잘라냄', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{oops')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('"x"')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"bgm":2,"sfx":-1,"muted":true}')).toEqual({
      bgm: 1,
      sfx: 0,
      amb: DEFAULT_SETTINGS.amb,
      muted: true,
    });
    expect(parseSettings('{"amb":0.25}').amb).toBe(0.25);
    expect(parseSettings('{"bgm":"loud","muted":"yes"}')).toEqual({ ...DEFAULT_SETTINGS });
  });

  it('효과음 이름이 겹치지 않음', () => {
    expect(new Set(SFX_NAMES).size).toBe(SFX_NAMES.length);
  });

  it('효과음 흔들림: 음 높이 ±1반음, 크기 ±2dB 안 (가운데는 그대로)', () => {
    expect(sfxJitter(0.5, 0.5)).toEqual({ pitch: 1, gain: 1 });
    const lo = sfxJitter(0, 0);
    const hi = sfxJitter(1, 1);
    expect(lo.pitch).toBeCloseTo(2 ** (-1 / 12));
    expect(hi.pitch).toBeCloseTo(2 ** (1 / 12));
    expect(20 * Math.log10(lo.gain)).toBeCloseTo(-2);
    expect(20 * Math.log10(hi.gain)).toBeCloseTo(2);
  });

  it('환경음: 집 안은 없음, 바닷가 파도, 동굴, 겨울·바람 부는 날 바람, 낮 새·밤 귀뚜라미, 비는 빗소리만', () => {
    expect(ambienceFor('house', 'summer', 12, 'sunny')).toBe('none');
    expect(ambienceFor('beach', 'summer', 23, 'rain')).toBe('waves');
    expect(ambienceFor('cave', 'winter', 12, 'snow')).toBe('cave');
    expect(ambienceFor('town', 'winter', 12, 'snow')).toBe('wind');
    expect(ambienceFor('forest', 'spring', 12, 'wind')).toBe('wind');
    expect(ambienceFor('farm', 'spring', 10, 'sunny')).toBe('birds');
    expect(ambienceFor('farm', 'summer', 23, 'sunny')).toBe('crickets');
    expect(ambienceFor('town', 'summer', 12, 'rain')).toBe('none');
    expect(ambienceFor(undefined, 'summer', 12, 'sunny')).toBe('none');
  });
});

describe('배경음악', () => {
  it('계절마다 분위기가 다르고, 밤에는 느리고 드묾', () => {
    const day = moodFor('summer', 12);
    const night = moodFor('summer', 22);
    expect(night.bpm).toBeLessThan(day.bpm);
    expect(night.density).toBeLessThan(day.density);
    expect(moodFor('autumn', 12).scale).not.toEqual(moodFor('spring', 12).scale);
    expect(moodFor('winter', 12).bpm).toBeLessThan(moodFor('summer', 12).bpm);
  });

  it('마디: 4박 안에 멜로디, 화음 3음, 베이스 2음, 모두 음계 안의 음', () => {
    const mood = moodFor('spring', 10);
    const inScale = (midi: number) => mood.scale.includes((((midi - mood.root) % 12) + 12) % 12);
    const rand = seeded(42);
    for (let i = 0; i < 32; i++) {
      const bar = makeBar(mood, i, rand);
      expect(bar.chord).toHaveLength(3);
      expect(bar.bass).toHaveLength(2);
      expect(bar.melody.length).toBeGreaterThan(0);
      for (const n of bar.melody) {
        expect(n.beat).toBeGreaterThanOrEqual(0);
        expect(n.beat).toBeLessThan(4);
        expect(inScale(n.midi)).toBe(true);
      }
      for (const m of [...bar.chord, ...bar.bass.map((b) => b.midi)]) expect(inScale(m)).toBe(true);
    }
  });

  it('같은 씨앗이면 같은 악보', () => {
    const mood = moodFor('autumn', 15);
    const a = makeBar(mood, 3, seeded(7));
    const b = makeBar(mood, 3, seeded(7));
    expect(a).toEqual(b);
    expect(degreeToMidi(mood, 5)).toBe(mood.root + 12);
  });
});
