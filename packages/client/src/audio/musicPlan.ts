// 배경음악 악보 만들기 (소리를 내지 않는 순수 계산 → 테스트 가능) — docs/ART_STYLE.md 8장
// 계절·시간대마다 음계·빠르기·악기 밝기가 다르고, 마디마다 화음 + 멜로디 + 베이스를 만듦
import type { Season } from '@mmo/shared';

export interface Mood {
  /** 으뜸음 (MIDI 번호) */
  root: number;
  /** 5음 음계 (으뜸음에서 반음 거리) */
  scale: readonly number[];
  /** 화음 진행: 음계 안 순서 번호 (0 = 으뜸음) */
  progression: readonly number[];
  /** 1분에 박 수 */
  bpm: number;
  /** 한 마디에 멜로디 음 수 (평균) */
  density: number;
  /** 멜로디 음 높이 (옥타브, 0 = 으뜸음 옥타브) */
  octave: number;
  /** 0~1: 1이면 밝은 소리(삼각파), 0이면 부드러운 소리(사인파) */
  brightness: number;
}

const MAJOR_PENTA = [0, 2, 4, 7, 9] as const;
const MINOR_PENTA = [0, 3, 5, 7, 10] as const;

const SEASON_MOOD: Record<Season, Mood> = {
  spring: {
    root: 60,
    scale: MAJOR_PENTA,
    progression: [0, 4, 2, 3],
    bpm: 84,
    density: 4,
    octave: 1,
    brightness: 0.8,
  },
  summer: {
    root: 62,
    scale: MAJOR_PENTA,
    progression: [0, 3, 4, 2],
    bpm: 96,
    density: 5,
    octave: 1,
    brightness: 1,
  },
  autumn: {
    root: 57,
    scale: MINOR_PENTA,
    progression: [0, 2, 3, 1],
    bpm: 76,
    density: 3,
    octave: 1,
    brightness: 0.5,
  },
  winter: {
    root: 65,
    scale: MAJOR_PENTA,
    progression: [0, 4, 3, 0],
    bpm: 66,
    density: 2,
    octave: 1,
    brightness: 0.3,
  },
};

/** 밤(20시~5시)이면 느리고 낮고 드물게 */
export const isNight = (hour: number) => hour >= 20 || hour < 5;

export function moodFor(season: Season, hour: number): Mood {
  const m = SEASON_MOOD[season];
  if (!isNight(hour)) return m;
  return {
    ...m,
    bpm: Math.round(m.bpm * 0.75),
    density: Math.max(1, m.density - 2),
    octave: 0,
    brightness: m.brightness * 0.4,
  };
}

/** 음계 안 순서 번호 → MIDI (음계를 넘으면 옥타브가 올라감) */
export function degreeToMidi(mood: Mood, degree: number, octave = 0): number {
  const n = mood.scale.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return mood.root + 12 * (octave + oct) + mood.scale[idx]!;
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** 한 마디의 음 하나: 마디 안 박 위치(0~4)와 길이(박) */
export interface Note {
  midi: number;
  beat: number;
  beats: number;
}

export interface Bar {
  chord: number[];
  bass: Note[];
  melody: Note[];
}

/** 같은 씨앗이면 같은 수열 (0 이상 1 미만) */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * barIndex번째 마디. 멜로디는 음계 위를 한두 칸씩 걷고(가끔 쉼), 마디 첫 박은 화음 음으로 시작.
 * 한 마디 = 4박
 */
export function makeBar(mood: Mood, barIndex: number, rand: () => number): Bar {
  const deg = mood.progression[barIndex % mood.progression.length]!;
  // 화음: 음계에서 한 칸 건너 세 음 (5음 음계라 부드럽게 울림)
  const chord = [0, 2, 4].map((k) => degreeToMidi(mood, deg + k, 0));
  const bass = [
    { midi: degreeToMidi(mood, deg, -1), beat: 0, beats: 2 },
    { midi: degreeToMidi(mood, deg, -1), beat: 2, beats: 2 },
  ];
  const melody: Note[] = [];
  const slots = 8; // 반 박 단위
  let pos = deg + 2 * Math.floor(rand() * 2);
  for (let i = 0; i < slots; i++) {
    const play = i === 0 || rand() < mood.density / slots;
    if (!play) continue;
    if (i > 0) pos += [-2, -1, -1, 1, 1, 2][Math.floor(rand() * 6)]!;
    pos = Math.max(deg - 2, Math.min(deg + 7, pos));
    const beats = rand() < 0.3 ? 1 : 0.5;
    melody.push({ midi: degreeToMidi(mood, pos, mood.octave), beat: i / 2, beats });
  }
  return { chord, bass, melody };
}
