// 화면 효과: 시간대 색, 밤 불빛, 날씨 파티클 (docs/ART_STYLE.md 7장)
// HUD 장면(확대하지 않은 화면 좌표)에 그림. 불빛 자리는 월드 카메라로 화면 좌표를 계산
import type Phaser from 'phaser';
import type { Season, Weather } from '@mmo/shared';

/** fx.png 칸 (scripts/lib/mapArt.mjs의 buildFxSheet 순서) */
export const FX = { rain: 0, snow: 1, petal: 2, leaf: 3, fallLeaf: 4 } as const;

/** 하루 중 색이 바뀌는 지점: [시각(시), 색, 진하기]. 사이는 고르게 섞음 */
const SKY: [number, number, number][] = [
  [0, 0x0b1030, 0.45],
  [4, 0x0b1030, 0.45],
  [5.5, 0x4a3a7a, 0.3], // 새벽: 보랏빛
  [6.5, 0xffa060, 0.12], // 해 뜰 무렵: 따뜻한 주황
  [8, 0xffa060, 0],
  [16.5, 0xff9040, 0],
  [18, 0xff7a3a, 0.2], // 노을
  [19.5, 0x3a2a6a, 0.36], // 해 진 뒤: 보라
  [20.5, 0x0b1030, 0.45],
  [24, 0x0b1030, 0.45],
];

const mixColor = (a: number, b: number, t: number) => {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return m(16) | m(8) | m(0);
};

/** 그 시각의 화면 색과 진하기 (0이면 그리지 않음) */
export function skyTint(hour: number, minute: number): { color: number; alpha: number } {
  const h = (((hour + minute / 60) % 24) + 24) % 24;
  for (let i = 0; i < SKY.length - 1; i++) {
    const [h0, c0, a0] = SKY[i]!;
    const [h1, c1, a1] = SKY[i + 1]!;
    if (h < h0 || h > h1) continue;
    const t = h1 === h0 ? 0 : (h - h0) / (h1 - h0);
    // 색은 진한 쪽을 따라감 (진하기가 0인 지점의 색이 섞여 들지 않게)
    const color = a0 === 0 ? c1 : a1 === 0 ? c0 : mixColor(c0, c1, t);
    return { color, alpha: a0 + (a1 - a0) * t };
  }
  return { color: SKY[0]![1], alpha: SKY[0]![2] };
}

/** 동굴처럼 늘 어두운 맵: 이만큼은 어둡고, 불빛은 늘 켜짐 */
export const CAVE_DARK = { color: 0x140f26, alpha: 0.5 };
export const DARK_MAPS: readonly string[] = ['cave'];
/** 지붕 아래: 비·눈·꽃잎이 내리지 않음 */
export const INDOOR_MAPS: readonly string[] = ['cave', 'house'];

/** 불빛 밝기 0~1: 해 질 녘부터 켜지고 해 뜰 무렵 꺼짐 */
export function lightLevel(hour: number, minute: number): number {
  const h = hour + minute / 60;
  if (h >= 19.5 || h < 5) return 1;
  if (h >= 17.5) return (h - 17.5) / 2;
  if (h < 6.5) return (6.5 - h) / 1.5;
  return 0;
}

export type Precip = 'rain' | 'snow' | 'petal' | 'leaf' | 'fallLeaf' | null;

/** 날씨·계절에 따른 파티클. 겨울 바람 = 눈보라, 다른 계절 바람 = 꽃잎·잎·낙엽 */
export function precipFor(weather: Weather | string | undefined, season: Season): Precip {
  if (weather === 'rain') return season === 'winter' ? 'snow' : 'rain';
  if (weather === 'wind')
    return season === 'winter'
      ? 'snow'
      : season === 'spring'
        ? 'petal'
        : season === 'summer'
          ? 'leaf'
          : 'fallLeaf';
  return null;
}

/** 불빛 하나 (월드 좌표, px) */
export interface LightSource {
  x: number;
  y: number;
  /** 1 = 기본 크기 */
  size: number;
}

interface PrecipStyle {
  frame: number;
  /** 1초에 화면 1000px 폭당 개수 */
  rate: number;
  speedX: [number, number];
  speedY: [number, number];
  rotate: boolean;
  lifespan: number;
}

const STYLE: Record<Exclude<Precip, null>, PrecipStyle> = {
  rain: {
    frame: FX.rain,
    rate: 120,
    speedX: [-60, -40],
    speedY: [380, 460],
    rotate: false,
    lifespan: 1600,
  },
  snow: {
    frame: FX.snow,
    rate: 30,
    speedX: [-50, 10],
    speedY: [40, 80],
    rotate: false,
    lifespan: 9000,
  },
  petal: {
    frame: FX.petal,
    rate: 6,
    speedX: [60, 120],
    speedY: [20, 50],
    rotate: true,
    lifespan: 9000,
  },
  leaf: {
    frame: FX.leaf,
    rate: 5,
    speedX: [70, 130],
    speedY: [20, 50],
    rotate: true,
    lifespan: 9000,
  },
  fallLeaf: {
    frame: FX.fallLeaf,
    rate: 7,
    speedX: [60, 120],
    speedY: [30, 60],
    rotate: true,
    lifespan: 9000,
  },
};

/** 불빛 그림 하나의 기본 지름 (월드 px) */
const GLOW_WORLD_PX = 40;

/**
 * HUD 장면에 붙는 화면 효과. update()를 매 프레임 부름.
 * 그리는 순서: 날씨 파티클 → 시간대 색 → 불빛(더하기 혼합)
 */
export class Ambience {
  private tint: Phaser.GameObjects.Rectangle;
  private glows: Phaser.GameObjects.Image[] = [];
  private emitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private precip: Precip = null;
  private zoom = 1;

  constructor(private scene: Phaser.Scene) {
    // HUD 글자(depth 0)보다 아래: 파티클(-3) → 시간대 색(-2) → 불빛(-1)
    this.tint = scene.add
      .rectangle(0, 0, 10, 10, 0x0b1030, 1)
      .setOrigin(0)
      .setAlpha(0)
      .setDepth(-2);
  }

  /** 화면 크기·확대 배율이 바뀌면 */
  layout(width: number, height: number, zoom: number) {
    this.tint.setSize(width, height);
    this.zoom = zoom;
    const p = this.precip;
    this.precip = null;
    this.setPrecip(p);
  }

  /** 시간대 색 + 불빛. cam = 월드 카메라 */
  update(
    hour: number,
    minute: number,
    lights: LightSource[],
    cam: Phaser.Cameras.Scene2D.Camera | undefined,
    /** 동굴 등: 늘 어둡고 불빛은 늘 켜짐 */
    dark = false,
  ) {
    const outside = skyTint(hour, minute);
    const sky = dark && outside.alpha < CAVE_DARK.alpha ? CAVE_DARK : outside;
    this.tint.setFillStyle(sky.color, 1).setAlpha(sky.alpha);

    const level = dark ? 1 : lightLevel(hour, minute);
    const view = cam?.worldView;
    let used = 0;
    if (level > 0 && cam && view) {
      const t = this.scene.time.now;
      for (const l of lights) {
        const r = (GLOW_WORLD_PX * l.size) / 2;
        if (l.x + r < view.x || l.x - r > view.right || l.y + r < view.y || l.y - r > view.bottom)
          continue;
        const g = this.glows[used] ?? this.newGlow();
        used++;
        // 촛불처럼 조금씩 흔들림 (자리마다 다르게)
        const flicker = 0.9 + 0.1 * Math.sin(t / 180 + l.x * 0.7 + l.y * 1.3);
        g.setPosition((l.x - view.x) * cam.zoom, (l.y - view.y) * cam.zoom)
          .setScale(((GLOW_WORLD_PX * l.size) / 32) * cam.zoom)
          .setAlpha(level * flicker)
          .setVisible(true);
      }
    }
    for (let i = used; i < this.glows.length; i++) this.glows[i]!.setVisible(false);
  }

  private newGlow() {
    const g = this.scene.add.image(0, 0, 'glow').setBlendMode('ADD').setDepth(-1);
    this.glows.push(g);
    return g;
  }

  /** 날씨 파티클 바꾸기 (같으면 그대로) */
  setPrecip(p: Precip) {
    if (p === this.precip) return;
    this.precip = p;
    this.emitter?.destroy();
    this.emitter = null;
    if (!p) return;
    const s = STYLE[p];
    const { width, height } = this.scene.scale;
    const z = this.zoom;
    // 화면 위쪽 바깥(옆으로 흘러가는 것은 왼쪽 바깥까지)에서 생겨서 내려옴
    const sideways = s.speedX[0] > 0;
    this.emitter = this.scene.add.particles(0, 0, 'fx', {
      frame: s.frame,
      x: { min: sideways ? -width * 0.5 : 0, max: width * 1.1 },
      y: { min: -20 * z, max: sideways ? height * 0.6 : -4 },
      speedX: { min: s.speedX[0] * z, max: s.speedX[1] * z },
      speedY: { min: s.speedY[0] * z, max: s.speedY[1] * z },
      lifespan: s.lifespan,
      scale: z,
      rotate: s.rotate ? { min: 0, max: 360 } : 0,
      alpha: { start: 1, end: 0.6 },
      frequency: 1000 / Math.max(1, (s.rate * width) / 1000),
      quantity: 1,
    });
    // 색·불빛보다 아래 (밤에는 파티클도 어두워 보이게)
    this.emitter.setDepth(-3);
  }
}
