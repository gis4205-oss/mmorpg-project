// 소리: Web Audio로 직접 합성 (소리 파일 없음, 모두 원작) — docs/ART_STYLE.md 8장
// - 효과음(sfx)·배경음악(bgm)·환경음(amb: 비·파도·새·귀뚜라미·바람·동굴 물방울)은 따로 음량.
//   설정은 이 브라우저에만 저장(localStorage)
// - 같은 효과음이 기계처럼 똑같지 않게 칠 때마다 음 높이 ±1반음·크기 ±2dB를 살짝 바꿈
// - 마스터에 부드러운 리미터 (여러 소리가 겹쳐도 찢어지지 않게)
// - 브라우저는 사람이 한 번 누르기 전에는 소리를 막으므로 첫 클릭·키 입력 때 켬
// - 탭을 숨기면 멈춤
import type { Season } from '@mmo/shared';
import { isNight, makeBar, midiToHz, moodFor, seeded, type Mood } from './musicPlan.ts';

export interface AudioSettings {
  /** 0~1 */
  bgm: number;
  /** 0~1 */
  sfx: number;
  /** 환경음 0~1 */
  amb: number;
  muted: boolean;
}

export const DEFAULT_SETTINGS: AudioSettings = { bgm: 0.5, sfx: 0.7, amb: 0.6, muted: false };
const STORAGE_KEY = 'mmo.audio';

const clamp01 = (v: unknown, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d;

/** 저장된 값 읽기 (깨졌거나 없으면 기본값) */
export function parseSettings(raw: string | null): AudioSettings {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<AudioSettings> | null;
    if (!v || typeof v !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      bgm: clamp01(v.bgm, DEFAULT_SETTINGS.bgm),
      sfx: clamp01(v.sfx, DEFAULT_SETTINGS.sfx),
      amb: clamp01(v.amb, DEFAULT_SETTINGS.amb),
      muted: v.muted === true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export const SFX_NAMES = [
  'till',
  'water',
  'plant',
  'harvest',
  'chop',
  'mine',
  'rustle',
  'coin',
  'click',
  'error',
  'bell',
  'fanfare',
  'cast',
  'bite',
  'catch',
  'miss',
  'pop',
  'levelup',
  'heart',
  'shutter',
  'toss',
  'splat',
  'step',
  'stepWood',
] as const;
export type SfxName = (typeof SFX_NAMES)[number];

/** 사람이 들을 만한 음량 곡선 (슬라이더 0.5 ≈ 절반 크기로 들림) */
const curve = (v: number) => v * v;

/** 효과음 한 번의 흔들림: 음 높이 배수(±1반음)와 크기 배수(±2dB). rand는 0~1 두 개 */
export function sfxJitter(r1: number, r2: number): { pitch: number; gain: number } {
  return { pitch: 2 ** ((r1 * 2 - 1) / 12), gain: 10 ** (((r2 * 2 - 1) * 2) / 20) };
}

/** 환경음 종류: 맵·낮밤·계절·날씨로 정함 (집 안은 없음) */
/** 가까이 가면 커지는 소리 */
export type NearKind = 'fire' | 'surf';

export type AmbienceKind = 'none' | 'birds' | 'crickets' | 'wind' | 'waves' | 'cave';

export function ambienceFor(
  map: string | undefined,
  season: Season,
  hour: number,
  weather: string | undefined,
): AmbienceKind {
  if (!map || map === 'house' || map === 'shops') return 'none';
  if (map.startsWith('cave')) return 'cave';
  if (map === 'beach') return 'waves';
  if (season === 'winter' || weather === 'wind') return 'wind';
  if (weather === 'rain') return 'none';
  return isNight(hour) ? 'crickets' : 'birds';
}

export class AudioEngine {
  settings: AudioSettings;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private bgmBus!: GainNode;
  private ambBus!: GainNode;
  private noise!: AudioBuffer;
  /** 지금 효과음의 흔들림 (play 안에서만) */
  private vary: { pitch: number; gain: number } | null = null;
  private amb: { kind: AmbienceKind; stop: () => void } | null = null;
  private wantAmb: AmbienceKind = 'none';
  private music: {
    mood: Mood;
    key: string;
    bar: number;
    nextAt: number;
    rand: () => number;
  } | null = null;
  private want: { season: Season; hour: number; rain: boolean } | null = null;
  private rainNode: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** 가까이 가면 커지는 소리 (모닥불·파도 부서짐): 바라는 크기 0~1과 켜 둔 소리 */
  private wantNear: Record<NearKind, number> = { fire: 0, surf: 0 };
  private near: Partial<
    Record<NearKind, { gain: GainNode; stop: () => void; quietSince: number | null }>
  > = {};
  private listeners = new Set<() => void>();

  constructor() {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      /* 저장소를 못 쓰면 기본값 */
    }
    this.settings = parseSettings(raw);
  }

  /** 첫 클릭·키 입력 때 소리를 켜고, 탭을 숨기면 멈춤 */
  install() {
    const unlock = () => {
      this.ensure();
      if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
    };
    // 아이폰 Safari는 누를 때(pointerdown)가 아니라 뗄 때(touchend·pointerup·click)만 소리를 켜 줌.
    // 다른 앱에 다녀오면 멈춰 있을 수 있어서, 누를 때마다 다시 확인
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
      window.addEventListener(ev, unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    // 부드러운 리미터: 겹친 소리가 0dB를 넘어 찢어지지 않게
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    this.master.connect(limiter).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.bgmBus = ctx.createGain();
    this.ambBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.bgmBus.connect(this.master);
    this.ambBus.connect(this.master);
    // 1초짜리 흰 잡음 (물·흙·비 소리 재료)
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    setInterval(() => this.schedule(), 100);
    if (this.want) this.setScene(this.want.season, this.want.hour, this.want.rain);
    this.setAmbience(this.wantAmb);
    this.setNear(this.wantNear.fire, this.wantNear.surf);
    return ctx;
  }

  // ── 설정 ──

  set(next: Partial<AudioSettings>) {
    this.settings = parseSettings(JSON.stringify({ ...this.settings, ...next }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      /* 저장 못 해도 이번 접속에는 적용 */
    }
    this.applyVolumes();
    for (const l of this.listeners) l();
  }

  onChange(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.settings;
    this.master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(curve(s.sfx) * 0.9, t, 0.05);
    this.bgmBus.gain.setTargetAtTime(curve(s.bgm) * 0.35, t, 0.05);
    this.ambBus.gain.setTargetAtTime(curve(s.amb) * 0.5, t, 0.05);
  }

  // ── 합성 도구 ──

  /** 음 하나: 파형·주파수(시작→끝)·길이·크기 */
  private tone(
    bus: GainNode,
    at: number,
    opts: {
      type?: OscillatorType;
      freq: number;
      to?: number;
      dur: number;
      vol: number;
      attack?: number;
    },
  ) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const p = bus === this.sfxBus ? (this.vary?.pitch ?? 1) : 1;
    const v = bus === this.sfxBus ? (this.vary?.gain ?? 1) : 1;
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(opts.freq * p, at);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to * p, at + opts.dur);
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(opts.vol * v, at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + opts.dur);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + opts.dur + 0.05);
  }

  /** 잡음 한 번: 필터 종류·주파수(시작→끝)·길이·크기 */
  private hiss(
    bus: GainNode,
    at: number,
    opts: {
      filter: BiquadFilterType;
      freq: number;
      to?: number;
      q?: number;
      dur: number;
      vol: number;
    },
  ) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    // 잡음 버퍼는 1초 — 더 긴 소리(물가 파도 등)도 끊기지 않게 되풀이하고 정한 때 멈춤
    src.loop = true;
    const f = ctx.createBiquadFilter();
    const p = bus === this.sfxBus ? (this.vary?.pitch ?? 1) : 1;
    const v = bus === this.sfxBus ? (this.vary?.gain ?? 1) : 1;
    f.type = opts.filter;
    f.frequency.setValueAtTime(opts.freq * p, at);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to * p, at + opts.dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(opts.vol * v, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + opts.dur);
    src.connect(f).connect(g).connect(bus);
    src.start(at, Math.random() * 0.5);
    src.stop(at + opts.dur + 0.05);
  }

  // ── 효과음 ──

  play(name: SfxName) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.settings.muted) return;
    const t = ctx.currentTime + 0.01;
    const b = this.sfxBus;
    const notes = (freqs: number[], step: number, type: OscillatorType, vol: number, dur = 0.25) =>
      freqs.forEach((f, i) => this.tone(b, t + i * step, { type, freq: f, dur, vol }));
    // 같은 소리도 칠 때마다 조금씩 다르게 (선율이 있는 알림음은 음정을 지킴)
    const melodic = ['fanfare', 'catch', 'miss', 'levelup', 'heart', 'harvest', 'coin', 'bell'];
    const j = sfxJitter(Math.random(), Math.random());
    this.vary = melodic.includes(name) ? { pitch: 1, gain: j.gain } : j;
    switch (name) {
      case 'till': // 흙을 파는 둔탁한 소리
        this.hiss(b, t, { filter: 'lowpass', freq: 900, to: 200, dur: 0.18, vol: 0.5 });
        this.tone(b, t, { freq: 140, to: 60, dur: 0.15, vol: 0.4 });
        break;
      case 'water': // 쏴아 + 물방울
        this.hiss(b, t, { filter: 'bandpass', freq: 2500, to: 1200, q: 0.8, dur: 0.45, vol: 0.35 });
        this.tone(b, t + 0.25, { freq: 900, to: 1500, dur: 0.08, vol: 0.12 });
        break;
      case 'plant': // 흙에 쏙
        this.tone(b, t, { freq: 320, to: 520, dur: 0.1, vol: 0.25 });
        this.hiss(b, t, { filter: 'lowpass', freq: 600, dur: 0.08, vol: 0.2 });
        break;
      case 'harvest': // 밝게 두 음 위로
        notes([784, 1175], 0.07, 'triangle', 0.22, 0.22);
        break;
      case 'chop': // 나무를 치는 딱
        this.tone(b, t, { type: 'triangle', freq: 260, to: 120, dur: 0.12, vol: 0.45 });
        this.hiss(b, t, { filter: 'bandpass', freq: 1400, q: 2, dur: 0.06, vol: 0.4 });
        break;
      case 'mine': // 돌을 치는 쨍
        this.tone(b, t, { type: 'square', freq: 1800, to: 1400, dur: 0.09, vol: 0.08 });
        this.tone(b, t, { freq: 2600, dur: 0.2, vol: 0.1 });
        this.hiss(b, t, { filter: 'highpass', freq: 3000, dur: 0.05, vol: 0.25 });
        break;
      case 'rustle': // 덤불 바스락
        this.hiss(b, t, { filter: 'bandpass', freq: 3500, q: 0.7, dur: 0.22, vol: 0.25 });
        break;
      case 'coin': // 짤랑
        notes([1319, 1976], 0.06, 'square', 0.06, 0.18);
        break;
      case 'click': // 단추 톡
        this.tone(b, t, { type: 'triangle', freq: 1100, to: 800, dur: 0.04, vol: 0.12 });
        break;
      case 'error': // 낮은 붕
        this.tone(b, t, { type: 'square', freq: 180, to: 140, dur: 0.18, vol: 0.06 });
        break;
      case 'bell': // 편지·소셜 딩
        this.tone(b, t, { freq: 1568, dur: 0.6, vol: 0.18 });
        this.tone(b, t, { freq: 3136, dur: 0.3, vol: 0.05 });
        break;
      case 'fanfare': // 마을 소식: 짧은 오름
        notes([523, 659, 784, 1047], 0.09, 'triangle', 0.18, 0.3);
        break;
      case 'cast': // 낚싯줄 휙 + 퐁당
        this.hiss(b, t, { filter: 'bandpass', freq: 1500, to: 4000, q: 2, dur: 0.18, vol: 0.2 });
        this.tone(b, t + 0.3, { freq: 600, to: 220, dur: 0.15, vol: 0.25 });
        break;
      case 'bite': // 입질!
        this.tone(b, t, { type: 'triangle', freq: 880, dur: 0.08, vol: 0.25 });
        this.tone(b, t + 0.1, { type: 'triangle', freq: 880, dur: 0.08, vol: 0.25 });
        break;
      case 'catch':
        notes([659, 784, 988, 1319], 0.08, 'triangle', 0.2, 0.3);
        break;
      case 'miss':
        notes([440, 349], 0.12, 'sine', 0.18, 0.3);
        break;
      case 'pop':
        this.tone(b, t, { freq: 500, to: 900, dur: 0.07, vol: 0.18 });
        break;
      case 'levelup': // 숙련도 레벨업: 반짝 오르는 아르페지오 + 맑은 끝음
        notes([523, 659, 784, 1047, 1319], 0.07, 'triangle', 0.17, 0.28);
        this.tone(b, t + 0.38, { freq: 2093, dur: 0.7, vol: 0.08 });
        break;
      case 'toss': // 눈덩이 휙
        this.hiss(b, t, { filter: 'bandpass', freq: 1200, to: 3000, q: 1.5, dur: 0.12, vol: 0.16 });
        break;
      case 'splat': // 눈덩이 퍽: 부드럽게 부서지는 소리 + 낮은 퉁
        this.hiss(b, t, { filter: 'lowpass', freq: 2200, dur: 0.16, vol: 0.3 });
        this.tone(b, t, { freq: 220, to: 120, dur: 0.08, vol: 0.12 });
        break;
      case 'shutter': // 사진 찰칵: 짧은 딸깍 두 번
        this.hiss(b, t, { filter: 'highpass', freq: 2500, dur: 0.03, vol: 0.3 });
        this.hiss(b, t + 0.07, { filter: 'bandpass', freq: 1800, q: 1.5, dur: 0.05, vol: 0.25 });
        break;
      case 'step': // 발소리 (바깥): 아주 작게 사박
        this.hiss(b, t, { filter: 'lowpass', freq: 700, to: 300, dur: 0.07, vol: 0.07 });
        break;
      case 'stepWood': // 발소리 (집 안 나무 바닥): 작게 톡
        this.tone(b, t, { type: 'triangle', freq: 210, to: 150, dur: 0.05, vol: 0.06 });
        this.hiss(b, t, { filter: 'bandpass', freq: 1200, q: 1.2, dur: 0.03, vol: 0.05 });
        break;
      case 'heart': // 주민과 더 친해짐: 부드러운 두 음 + 울림
        this.tone(b, t, { freq: 880, dur: 0.35, vol: 0.14, attack: 0.03 });
        this.tone(b, t + 0.16, { freq: 1175, dur: 0.6, vol: 0.14, attack: 0.03 });
        break;
    }
    this.vary = null;
  }

  // ── 배경음악 ──

  /** 지금 장면(계절·시각·비)에 맞는 음악. 같은 분위기면 그대로 이어서 */
  setScene(season: Season, hour: number, rain: boolean) {
    this.want = { season, hour, rain };
    if (!this.ctx) return;
    const key = `${season}:${isNight(hour) ? 'night' : 'day'}`;
    if (this.music?.key !== key) {
      this.music = {
        mood: moodFor(season, hour),
        key,
        bar: 0,
        nextAt: this.ctx.currentTime + 0.5,
        rand: seeded(Date.now()),
      };
    }
    this.setRain(rain);
  }

  /** 앞으로 0.6초 안에 시작할 마디를 미리 예약 (setInterval이 늦어도 박자가 밀리지 않게) */
  private schedule() {
    const ctx = this.ctx;
    const m = this.music;
    if (!ctx || !m || ctx.state !== 'running') return;
    while (m.nextAt < ctx.currentTime + 0.6) {
      this.playBar(m.mood, m.bar, m.nextAt, m.rand);
      m.nextAt += (4 * 60) / m.mood.bpm;
      m.bar++;
    }
  }

  private playBar(mood: Mood, index: number, at: number, rand: () => number) {
    const beat = 60 / mood.bpm;
    const bar = makeBar(mood, index, rand);
    const b = this.bgmBus;
    const barDur = 4 * beat;
    // 화음 깔개: 부드럽게 들어왔다 나감
    for (const midi of bar.chord)
      this.tone(b, at, {
        type: 'triangle',
        freq: midiToHz(midi),
        dur: barDur * 1.05,
        vol: 0.05,
        attack: 0.6,
      });
    for (const n of bar.bass)
      this.tone(b, at + n.beat * beat, {
        freq: midiToHz(n.midi),
        dur: n.beats * beat,
        vol: 0.12,
        attack: 0.02,
      });
    const type: OscillatorType = mood.brightness > 0.6 ? 'triangle' : 'sine';
    for (const n of bar.melody)
      this.tone(b, at + n.beat * beat, {
        type,
        freq: midiToHz(n.midi),
        dur: Math.max(0.25, n.beats * beat * 1.4),
        vol: 0.07 + 0.05 * mood.brightness,
        attack: 0.01,
      });
  }

  // ── 환경음 ──

  /** 맵·낮밤·계절에 맞는 환경음. 같으면 그대로, 바뀌면 천천히 바꿈 */
  setAmbience(kind: AmbienceKind) {
    this.wantAmb = kind;
    const ctx = this.ctx;
    if (!ctx || this.amb?.kind === kind) return;
    this.amb?.stop();
    this.amb = kind === 'none' ? null : { kind, stop: this.startAmbience(kind) };
  }

  /** 환경음 하나를 켜고, 끄는 함수를 돌려줌 */
  private startAmbience(kind: AmbienceKind): () => void {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 2);
    out.connect(this.ambBus);
    const stops: (() => void)[] = [];
    // 잡음 바닥 (파도·바람·동굴 웅웅): 필터 + 천천히 오르내리는 크기
    const bed = (
      filter: BiquadFilterType,
      freq: number,
      vol: number,
      lfoHz: number,
      depth: number,
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = vol;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = lfoHz;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = vol * depth;
      lfo.connect(lfoGain).connect(g.gain);
      src.connect(f).connect(g).connect(out);
      src.start();
      lfo.start();
      stops.push(() => {
        src.stop(ctx.currentTime + 2.5);
        lfo.stop(ctx.currentTime + 2.5);
      });
    };
    // 띄엄띄엄 나는 소리 (새·귀뚜라미·물방울): 다음 소리를 무작위 간격으로 예약
    const every = (minS: number, maxS: number, fn: (at: number) => void) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const next = () => {
        timer = setTimeout(
          () => {
            if (ctx.state === 'running') fn(ctx.currentTime + 0.05);
            next();
          },
          (minS + Math.random() * (maxS - minS)) * 1000,
        );
      };
      next();
      stops.push(() => timer && clearTimeout(timer));
    };
    switch (kind) {
      case 'waves': // 밀려왔다 빠지는 파도 (8초쯤)
        bed('lowpass', 700, 0.18, 0.12, 0.8);
        every(3, 7, (at) =>
          this.tone(out, at, { freq: 1600 + Math.random() * 600, to: 900, dur: 0.12, vol: 0.02 }),
        );
        break;
      case 'wind': // 낮게 부는 바람
        bed('bandpass', 400, 0.12, 0.07, 0.7);
        break;
      case 'birds': // 짧게 오르내리는 새소리 두세 번
        every(2.5, 7, (at) => {
          const base = 2400 + Math.random() * 1400;
          const n = 2 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++)
            this.tone(out, at + i * 0.11, {
              freq: base * (1 + Math.random() * 0.15),
              to: base * (1.25 + Math.random() * 0.2),
              dur: 0.07,
              vol: 0.035,
            });
        });
        break;
      case 'crickets': // 귀뚜라미: 빠른 펄스 묶음
        every(0.8, 2.2, (at) => {
          const f = 4200 + Math.random() * 500;
          for (let i = 0; i < 4; i++)
            this.tone(out, at + i * 0.045, { type: 'square', freq: f, dur: 0.025, vol: 0.006 });
        });
        break;
      case 'cave': // 동굴: 낮은 웅웅 + 똑 떨어지는 물방울
        bed('lowpass', 160, 0.12, 0.05, 0.4);
        every(1.5, 5, (at) =>
          this.tone(out, at, { freq: 1400 + Math.random() * 900, to: 500, dur: 0.12, vol: 0.06 }),
        );
        break;
    }
    return () => {
      out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6);
      for (const s of stops) s();
      setTimeout(() => out.disconnect(), 3000);
    };
  }

  // ── 가까운 소리 ──

  /**
   * 모닥불·파도 부서지는 소리의 크기 (0~1, world/nearSounds.ts). 자주 불러도 됨 — 크기는 부드럽게 따라감.
   * 0이 3초 이어지면 그 소리를 끔 (경계에서 켰다 껐다 하지 않게)
   */
  setNear(fire: number, surf: number) {
    this.wantNear = { fire, surf };
    const ctx = this.ctx;
    if (!ctx) return;
    for (const kind of ['fire', 'surf'] as const) {
      const level = Math.max(0, Math.min(1, kind === 'fire' ? fire : surf));
      let layer = this.near[kind];
      if (level > 0.001 && !layer) {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.connect(this.ambBus);
        layer = { gain, stop: this.startNear(kind, gain), quietSince: null };
        this.near[kind] = layer;
      }
      if (!layer) continue;
      layer.gain.gain.setTargetAtTime(Math.max(0.0001, level), ctx.currentTime, 0.25);
      if (level > 0.001) layer.quietSince = null;
      else if (layer.quietSince === null) layer.quietSince = ctx.currentTime;
      else if (ctx.currentTime - layer.quietSince > 3) {
        layer.stop();
        const g = layer.gain;
        setTimeout(() => g.disconnect(), 1000);
        delete this.near[kind];
      }
    }
  }

  /** 가까운 소리 하나를 켜고 끄는 함수를 돌려줌 (크기는 gain이 맡음) */
  private startNear(kind: NearKind, out: GainNode): () => void {
    const ctx = this.ctx!;
    const stops: (() => void)[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const every = (minS: number, maxS: number, fn: (at: number) => void) => {
      const next = () => {
        timer = setTimeout(
          () => {
            if (ctx.state === 'running') fn(ctx.currentTime + 0.03);
            next();
          },
          (minS + Math.random() * (maxS - minS)) * 1000,
        );
      };
      next();
    };
    stops.push(() => timer && clearTimeout(timer));
    // 바닥에 깔린 잡음 (계속)
    const bed = (filter: BiquadFilterType, freq: number, q: number, vol: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(f).connect(g).connect(out);
      src.start(ctx.currentTime, Math.random());
      stops.push(() => src.stop(ctx.currentTime + 0.6));
    };
    if (kind === 'fire') {
      // 낮게 일렁이는 불길 + 띄엄띄엄 타닥 (짧고 높은 잡음), 가끔 툭 (낮은 소리)
      bed('lowpass', 420, 0.7, 0.05);
      every(0.05, 0.4, (at) => {
        this.hiss(out, at, {
          filter: 'highpass',
          freq: 1800 + Math.random() * 2600,
          dur: 0.015 + Math.random() * 0.035,
          vol: 0.05 + Math.random() * 0.1,
        });
        if (Math.random() < 0.08)
          this.tone(out, at, { freq: 180 + Math.random() * 80, to: 70, dur: 0.06, vol: 0.06 });
      });
    } else {
      // 물가: 얕은 쏴아 + 6~10초마다 밀려와 부서지는 물결
      bed('bandpass', 900, 0.4, 0.035);
      every(6, 10, (at) => {
        this.hiss(out, at, {
          filter: 'bandpass',
          freq: 500,
          to: 1500,
          q: 0.6,
          dur: 1.2,
          vol: 0.09,
        });
        this.hiss(out, at + 0.9, { filter: 'lowpass', freq: 2200, to: 600, dur: 2.2, vol: 0.07 });
      });
    }
    return () => {
      out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
      for (const s of stops) s();
    };
  }

  /** 비 오는 소리 (환경음 음량을 따름) */
  private setRain(on: boolean) {
    const ctx = this.ctx!;
    if (on && !this.rainNode) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1800;
      f.Q.value = 0.5;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 2);
      src.connect(f).connect(gain).connect(this.ambBus);
      src.start();
      this.rainNode = { src, gain };
    } else if (!on && this.rainNode) {
      const { src, gain } = this.rainNode;
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6);
      src.stop(ctx.currentTime + 3);
      this.rainNode = null;
    }
  }
}

/** 게임 전체에서 하나만 씀 */
export const audio = new AudioEngine();
