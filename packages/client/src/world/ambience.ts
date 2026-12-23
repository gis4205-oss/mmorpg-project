// 화면 효과: 시간대 색, 밤 불빛, 날씨 파티클 (docs/ART_STYLE.md 7장)
// HUD 장면(확대하지 않은 화면 좌표)에 그림. 불빛 자리는 월드 카메라로 화면 좌표를 계산
import type Phaser from 'phaser';
import type { Season, Weather } from '@mmo/shared';
import { motion, precipFactor } from '../ui/motion.ts';

/** fx.png 칸 (scripts/lib/mapArt.mjs의 buildFxSheet 순서) */
export const FX = {
  rain: 0,
  snow: 1,
  petal: 2,
  leaf: 3,
  fallLeaf: 4,
  firefly: 5,
  flurry: 6,
} as const;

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
export const DARK_MAPS: readonly string[] = ['cave', 'cave2', 'cave3'];
/** 지붕 아래: 비·눈·꽃잎이 내리지 않음 */
export const INDOOR_MAPS: readonly string[] = ['cave', 'cave2', 'cave3', 'house', 'shops'];

/** 불빛 밝기 0~1: 해 질 녘부터 켜지고 해 뜰 무렵 꺼짐 */
export function lightLevel(hour: number, minute: number): number {
  const h = hour + minute / 60;
  if (h >= 19.5 || h < 5) return 1;
  if (h >= 17.5) return (h - 17.5) / 2;
  if (h < 6.5) return (6.5 - h) / 1.5;
  return 0;
}

export type Precip =
  | 'rain'
  | 'shower'
  | 'snow'
  | 'flurry'
  | 'petal'
  | 'lightPetal'
  | 'leaf'
  | 'fallLeaf'
  | 'lightFallLeaf'
  | null;

/** 계절·날씨·시각으로 정한 화면 효과 */
export interface WeatherFx {
  /** 위에서 내리는 파티클 (없으면 null) */
  precip: Precip;
  /** 여름 밤 반딧불 */
  fireflies: boolean;
  /** 여름 맑은 낮의 아주 옅은 따뜻한 색 */
  warm: boolean;
}

export const NO_WEATHER_FX: WeatherFx = { precip: null, fireflies: false, warm: false };

/** 반딧불이 나오는 시각: 20시~새벽 4시 전 */
export const isFireflyHour = (hour: number) => hour >= 20 || hour < 4;
/** 여름 맑은 날 따뜻한 색을 얹는 시각 (6시~19시 전, 노을·밤 색이 더 진하면 그쪽을 따름) */
const isWarmHour = (hour: number) => hour >= 6 && hour < 19;

/**
 * 계절·날씨·시각·맵에 따른 화면 효과 (순수 함수, 테스트로 확인)
 * - 눈 오는 날(어느 계절이든): 눈. 겨울 바람 = 옆으로 날리는 눈발, 겨울 비(운영자 명령) = 눈
 * - 봄: 맑음 = 꽃잎 조금, 바람 = 꽃잎, 비 = 비
 * - 여름: 맑은 낮 = 따뜻한 색, 맑음·바람 밤(20~4시) = 반딧불, 바람 = 잎, 비 = 소나기
 * - 가을: 맑음 = 낙엽 조금, 바람 = 낙엽, 비 = 비
 * - 동굴·집 안(INDOOR_MAPS): 아무것도 없음
 */
export function weatherFx(
  season: Season,
  weather: Weather | string | undefined,
  hour: number,
  mapId?: string,
): WeatherFx {
  if (mapId !== undefined && INDOOR_MAPS.includes(mapId)) return NO_WEATHER_FX;
  const fx = (precip: Precip, fireflies = false, warm = false): WeatherFx => ({
    precip,
    fireflies,
    warm,
  });
  if (weather === 'snow') return fx('snow');
  if (season === 'winter') {
    if (weather === 'rain') return fx('snow');
    if (weather === 'wind') return fx('flurry');
    return NO_WEATHER_FX;
  }
  if (weather === 'rain') return fx(season === 'summer' ? 'shower' : 'rain');
  if (season === 'summer') {
    if (weather !== 'sunny' && weather !== 'wind') return NO_WEATHER_FX;
    return fx(
      weather === 'wind' ? 'leaf' : null,
      isFireflyHour(hour),
      weather === 'sunny' && isWarmHour(hour),
    );
  }
  if (weather === 'sunny') return fx(season === 'spring' ? 'lightPetal' : 'lightFallLeaf');
  if (weather === 'wind') return fx(season === 'spring' ? 'petal' : 'fallLeaf');
  return NO_WEATHER_FX;
}

/** 불빛 하나 (월드 좌표, px) */
export interface LightSource {
  x: number;
  y: number;
  /** 1 = 기본 크기 */
  size: number;
  /** 빛 웅덩이 모양 (없으면 둥글게): 가로등은 땅에 낮은 타원, 창문은 아래로 퍼짐, 불은 작고 진한 가운데 */
  shape?: LightShape;
  /** 빛 웅덩이만 이만큼 아래(px)에 — 가로등은 유리(후광) 아래 땅을 밝힘 */
  poolDy?: number;
}

export type LightShape = 'round' | 'lamp' | 'window' | 'fire';
export const LIGHT_SHAPES: readonly LightShape[] = ['round', 'lamp', 'window', 'fire'];

interface PrecipStyle {
  frame: number;
  /** 1초에 화면 1000px 폭당 개수 */
  rate: number;
  speedX: [number, number];
  speedY: [number, number];
  rotate: boolean;
  lifespan: number;
}

const RAIN: PrecipStyle = {
  frame: FX.rain,
  rate: 120,
  speedX: [-60, -40],
  speedY: [380, 460],
  rotate: false,
  lifespan: 1600,
};
const PETAL: PrecipStyle = {
  frame: FX.petal,
  rate: 6,
  speedX: [60, 120],
  speedY: [20, 50],
  rotate: true,
  lifespan: 9000,
};
const FALL_LEAF: PrecipStyle = {
  frame: FX.fallLeaf,
  rate: 7,
  speedX: [60, 120],
  speedY: [30, 60],
  rotate: true,
  lifespan: 9000,
};

const STYLE: Record<Exclude<Precip, null>, PrecipStyle> = {
  rain: RAIN,
  // 여름 소나기: 더 많고 더 빠르게
  shower: { ...RAIN, rate: 200, speedX: [-80, -55], speedY: [460, 560], lifespan: 1300 },
  snow: {
    frame: FX.snow,
    rate: 36,
    speedX: [-50, 10],
    speedY: [40, 80],
    rotate: false,
    lifespan: 9000,
  },
  // 겨울 바람: 작은 눈발이 적게, 옆으로 빠르게
  flurry: {
    frame: FX.flurry,
    rate: 14,
    speedX: [110, 190],
    speedY: [45, 85],
    rotate: false,
    lifespan: 7000,
  },
  petal: PETAL,
  // 봄 맑은 날: 바람 부는 날의 1/3쯤, 천천히
  lightPetal: { ...PETAL, rate: 2, speedX: [25, 60], speedY: [15, 35], lifespan: 12000 },
  leaf: {
    frame: FX.leaf,
    rate: 5,
    speedX: [70, 130],
    speedY: [20, 50],
    rotate: true,
    lifespan: 9000,
  },
  fallLeaf: FALL_LEAF,
  // 가을 맑은 날: 낙엽이 가끔, 거의 곧게 떨어짐
  lightFallLeaf: { ...FALL_LEAF, rate: 2.5, speedX: [15, 45], speedY: [25, 45], lifespan: 12000 },
};

/** 무지개 띠 (바깥 빨강 → 안쪽 보라, 옅은 파스텔) */
const RAINBOW = [0xff8a8a, 0xffbf7a, 0xfff08a, 0xa8ec8a, 0x8ad4ff, 0xa59cff, 0xd6a0ff];
const FOG_COLOR = 0xe8eef2;
const FOG_BANDS = 5;

/** 여름 맑은 낮의 따뜻한 색 (아주 옅게) */
export const WARM_TINT = { color: 0xffd27a, alpha: 0.05 };
/** 반딧불: 1초에 이만큼 (화면 크기와 상관없이, 휴대폰에서도 가볍게) */
const FIREFLY_PER_SEC = 4;

/** 불빛 그림 하나의 기본 지름 (월드 px) */
const GLOW_WORLD_PX = 40;
/** 밤 어둠 속 불빛 웅덩이 그림의 지름 (월드 px, size 1). 불빛 그림보다 넓게: 땅에 빛 웅덩이 */
export const HOLE_WORLD_PX = 56;
/** 어둠을 걷어 내는 세기 (1이면 불빛 한가운데는 시간대 색을 덮기 전 밝기로) */
const HOLE_STRENGTH = 0.65;
/** 빛 웅덩이가 있을 때 더하기 혼합 불빛 진하기 (그 위에 따뜻한 색을 조금만) */
const GLOW_ALPHA = 0.6;
const HOLE_KEY = 'light-hole';
const holeKey = (shape: LightShape) => (shape === 'round' ? HOLE_KEY : `${HOLE_KEY}-${shape}`);

/** 게임마다 한 번 만든 밝히기 섞기 번호 (WebGL만) */
const brightenBlends = new WeakMap<object, number>();

/**
 * 빛 웅덩이 섞기: 결과 = 화면 × (1 + 그림 색) — 시간대 색으로 어두워진 화면을 다시 밝힘.
 * RenderTexture(공유 캡처 버퍼를 쓰는 미니맵과 크기가 달라 매번 다시 만들어짐) 없이 그림 한 장씩.
 * WebGL이 아니면 null (빛 웅덩이 없이 시간대 색 네모와 불빛만)
 */
function brightenBlend(scene: Phaser.Scene): number | null {
  const r = scene.sys.game.renderer as unknown as {
    gl?: WebGLRenderingContext;
    addBlendMode?: (func: number[], equation: number) => number;
  };
  if (!r.gl || !r.addBlendMode) return null;
  let mode = brightenBlends.get(r);
  if (mode === undefined) {
    const gl = r.gl;
    mode = r.addBlendMode([gl.DST_COLOR, gl.ONE], gl.FUNC_ADD);
    brightenBlends.set(r, mode);
  }
  return mode;
}

/**
 * 시간대 색(진하기 a)으로 어두워진 화면을 원래 밝기로 되돌리는 빛 웅덩이 색 (0~1):
 * 어두워진 화면 ≈ 원래 × (1 - a) 이므로 × (1 + a / (1 - a))
 */
export function liftFor(alpha: number): number {
  const a = Math.max(0, Math.min(0.9, alpha));
  return Math.min(1, a / (1 - a));
}

/** 4×4 순서 디더 (0~15) */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * 어둠을 뚫는 그림 (흰색, 알파만): 가운데는 다 뚫고 가장자리로 갈수록 덜. 투명도를 다섯 단으로 나누고
 * 단 사이는 순서 디더로 섞음 — 도트 그림처럼 빛 둘레가 계단져 보이게 (부드러운 그라데이션 대신)
 */
export function lightHolePixels(
  d: number = HOLE_WORLD_PX,
  shape: LightShape = 'round',
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(d * d * 4);
  const c = (d - 1) / 2;
  for (let y = 0; y < d; y++)
    for (let x = 0; x < d; x++) {
      const v = holeLevel(shape, (x - c) / (d / 2), (y - c) / (d / 2));
      const step = Math.floor(v * 4 + BAYER4[(y % 4) * 4 + (x % 4)]! / 16);
      const k = (y * d + x) * 4;
      out[k] = out[k + 1] = out[k + 2] = 255;
      out[k + 3] = Math.round((Math.min(4, step) / 4) * 255);
    }
  return out;
}

/**
 * 빛 웅덩이 모양마다 밝기 0~1 (u·v = 가운데 0, 가장자리 ±1).
 * round: 둥글게 (0.45 안쪽은 다 뚫고 1에서 0). lamp: 등 아래 땅에 납작한 타원 (가운데가 조금 아래).
 * window: 창에서 아래로 갈수록 넓어지는 빛 (위는 좁게). fire: 작고 진한 가운데에 빨리 옅어짐
 */
export function holeLevel(shape: LightShape, u: number, v: number): number {
  const ramp = (r: number, inner: number) => Math.max(0, Math.min(1, (1 - r) / (1 - inner)));
  switch (shape) {
    case 'lamp':
      return ramp(Math.hypot(u, (v - 0.15) / 0.62), 0.45);
    case 'window': {
      if (v < -0.55) return 0;
      // 위(-0.55)에서 폭 0.35, 아래(1)로 갈수록 폭 0.9
      const half = 0.35 + ((v + 0.55) / 1.55) * 0.55;
      return ramp(Math.hypot(u / half, (v - 0.2) / 0.8), 0.4);
    }
    case 'fire':
      return ramp(Math.hypot(u, v) / 0.8, 0.25);
    default:
      return ramp(Math.hypot(u, v), 0.45);
  }
}

/**
 * HUD 장면에 붙는 화면 효과. update()를 매 프레임 부름.
 * 그리는 순서: 날씨 파티클 → 시간대 색 → 반딧불·불빛(더하기 혼합)
 */
export class Ambience {
  private tint: Phaser.GameObjects.Rectangle;
  private glows: Phaser.GameObjects.Image[] = [];
  /** 빛 웅덩이 그림 (시간대 색 위·불빛 아래, 밝히기 섞기) */
  private pools: Phaser.GameObjects.Image[] = [];
  private emitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private fireflyEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private precip: Precip = null;
  private precipReduced = false;
  private fireflies = false;
  private warm = false;
  private zoom = 1;
  /**
   * 무지개·안개 (sky.ts). 날씨 파티클(-3) 위, 시간대 색(-2) 아래: 새벽·밤 색이 위에 덮임.
   * 매 프레임 Graphics로 다시 그리면 휴대폰에서 쓰레기가 많이 생겨(안개 띠 타원을 프레임마다 나눔) 그림은 한 번
   * 만들어 두고 위치·투명도만 바꿈: 무지개·안개 띠는 화면 크기마다 텍스처 하나(늘이면 도트 계단이 생겨서),
   * 안개는 덮개 네모 + 띠 그림 FOG_BANDS개
   */
  private rainbow: Phaser.GameObjects.Image;
  /** 이 HUD가 만든 하늘 텍스처 키 (크기가 바뀌거나 장면이 끝나면 지움) */
  private skyKeys: { rainbow: string; fog: string } = { rainbow: '', fog: '' };
  private fogVeil: Phaser.GameObjects.Rectangle;
  private fogBands: Phaser.GameObjects.Image[] = [];

  constructor(private scene: Phaser.Scene) {
    // HUD 글자(depth 0)보다 아래: 파티클(-3) → 시간대 색(-2) → 반딧불(-1.5) → 불빛(-1)
    this.tint = scene.add
      .rectangle(0, 0, 10, 10, 0x0b1030, 1)
      .setOrigin(0)
      .setAlpha(0)
      .setDepth(-2);
    this.rainbow = scene.add.image(0, 0, '__DEFAULT').setOrigin(0).setDepth(-2.5).setVisible(false);
    this.fogVeil = scene.add
      .rectangle(0, 0, 10, 10, FOG_COLOR, 1)
      .setOrigin(0)
      .setDepth(-2.5)
      .setVisible(false);
    for (let i = 0; i < FOG_BANDS; i++)
      this.fogBands.push(scene.add.image(0, 0, '__DEFAULT').setDepth(-2.5).setVisible(false));
    // 'shutdown' = Phaser.Scenes.Events.SHUTDOWN (이 파일은 Phaser를 타입으로만 읽음)
    scene.events.once('shutdown', () => {
      for (const key of Object.values(this.skyKeys))
        if (key && scene.textures.exists(key)) scene.textures.remove(key);
      this.skyKeys = { rainbow: '', fog: '' };
      this.pools = [];
    });
  }

  /**
   * 하늘 텍스처 하나 (같은 키면 그대로): 이전 키를 지우고, 같은 키가 남아 있어도 지운 뒤 새로 그림
   * (generateTexture는 있는 캔버스를 지우지 않고 덧그려서 띠가 진해짐)
   */
  private skyTexture(
    slot: 'rainbow' | 'fog',
    key: string,
    width: number,
    height: number,
    draw: (g: Phaser.GameObjects.Graphics) => void,
  ): string {
    const textures = this.scene.textures;
    if (this.skyKeys[slot] === key && textures.exists(key)) return key;
    const old = this.skyKeys[slot];
    if (old && textures.exists(old)) textures.remove(old);
    if (textures.exists(key)) textures.remove(key);
    this.skyKeys[slot] = key;
    const g = this.scene.make.graphics({}, false);
    draw(g);
    g.generateTexture(key, Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
    g.destroy();
    return key;
  }

  /** 무지개 텍스처 (화면 크기·확대 배율마다 한 번): 띠 진하기 0.32 그대로, 세기는 그림 투명도로 */
  private rainbowTexture(width: number, height: number, z: number): string {
    return this.skyTexture(
      'rainbow',
      `sky_rainbow_${Math.round(width)}x${Math.round(height)}@${z}`,
      width,
      height,
      (g) => {
        // 화면 위쪽에 크게 걸린 반원. 띠마다 도트 2칸 굵기, 옅게
        const r = Math.max(width, height) * 0.55;
        const cx = width * 0.62;
        const cy = height * 0.78;
        const band = 2 * z;
        RAINBOW.forEach((color, i) => {
          g.lineStyle(band, color, 0.32);
          g.beginPath();
          g.arc(cx, cy, r - i * band, Math.PI, Math.PI * 2);
          g.strokePath();
        });
      },
    );
  }

  /**
   * 무지개·안개: strength 0~1 (skyStrength). 화면에 붙어 있음 (하늘 일이라 카메라를 따라가지 않음).
   * 안개 띠는 천천히 흐름 (움직임 줄이기면 멈춤)
   */
  setSky(event: string, strength: number) {
    const on = strength > 0;
    const rainbow = on && event === 'rainbow';
    const fog = on && event === 'fog';
    if (this.rainbow.visible !== rainbow) this.rainbow.setVisible(rainbow);
    if (this.fogVeil.visible !== fog) {
      this.fogVeil.setVisible(fog);
      for (const b of this.fogBands) b.setVisible(fog);
    }
    if (!rainbow && !fog) return;
    const { width, height } = this.scene.scale;
    const z = this.zoom;
    if (rainbow) {
      const key = this.rainbowTexture(width, height, z);
      if (this.rainbow.texture.key !== key) this.rainbow.setTexture(key);
      this.rainbow.setAlpha(strength);
      return;
    }
    // 안개: 화면 전체를 옅게 + 옆으로 흐르는 띠
    this.fogVeil.setSize(width, height).setAlpha(0.26 * strength);
    const drift = motion.reduced ? 0 : this.scene.time.now * 0.006 * z;
    const bw = Math.max(2, Math.round(width * 0.9));
    const bh = Math.max(2, Math.round(34 * z));
    // 띠 그림은 화면 크기대로 한 번 (늘이면 타원 가장자리에 큰 계단이 생김)
    const band = this.skyTexture('fog', `sky_fog_band_${bw}x${bh}`, bw, bh, (g) =>
      g.fillStyle(FOG_COLOR, 1).fillEllipse(bw / 2, bh / 2, bw, bh),
    );
    this.fogBands.forEach((b, i) => {
      if (b.texture.key !== band) b.setTexture(band);
      const y = ((i + 0.5) / FOG_BANDS) * height;
      const speed = i % 2 ? 1 : -0.7;
      const x =
        ((((drift * speed + i * 137 * z) % (width + bw)) + width + bw) % (width + bw)) - bw / 2;
      b.setPosition(x, y).setAlpha(0.16 * strength);
    });
  }

  /** 화면 크기·확대 배율이 바뀌면 */
  layout(width: number, height: number, zoom: number) {
    this.tint.setSize(width, height);
    this.zoom = zoom;
    const p = this.precip;
    this.precip = null;
    this.setPrecip(p);
    const f = this.fireflies;
    this.fireflies = false;
    this.setFireflies(f);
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
    let sky = dark && outside.alpha < CAVE_DARK.alpha ? CAVE_DARK : outside;
    // 여름 맑은 낮: 시간대 색이 더 옅을 때만 따뜻한 색을 살짝
    if (this.warm && !dark && sky.alpha < WARM_TINT.alpha) sky = WARM_TINT;
    this.tint.setFillStyle(sky.color, 1).setAlpha(sky.alpha);

    const level = dark ? 1 : lightLevel(hour, minute);
    const view = cam?.worldView;
    let used = 0;
    let pooled = 0;
    // 빛 웅덩이는 WebGL에서 시간대 색이 있을 때만. 없으면 불빛을 예전처럼 다 밝게
    const blend = sky.alpha > 0.02 ? brightenBlend(this.scene) : null;
    const lift = blend === null ? 0 : liftFor(sky.alpha);
    const glowAlpha = blend === null ? 1 : GLOW_ALPHA;
    if (level > 0 && cam && view) {
      const t = this.scene.time.now;
      const z = cam.zoom;
      for (const l of lights) {
        const r = (HOLE_WORLD_PX * l.size) / 2;
        const dy = l.poolDy ?? 0;
        if (
          l.x + r < view.x ||
          l.x - r > view.right ||
          l.y + Math.max(0, dy) + r < view.y ||
          l.y + Math.min(0, dy) - r > view.bottom
        )
          continue;
        // 촛불처럼 조금씩 흔들림 (자리마다 다르게)
        const flicker = 0.9 + 0.1 * Math.sin(t / 180 + l.x * 0.7 + l.y * 1.3);
        const sx = (l.x - view.x) * z;
        const sy = (l.y - view.y) * z;
        if (blend !== null) {
          const p = this.pools[pooled] ?? this.newPool(blend);
          pooled++;
          const key = holeKey(l.shape ?? 'round');
          if (p.texture.key !== key) p.setTexture(key);
          const k = Math.round(Math.min(1, lift * level * flicker * HOLE_STRENGTH) * 255);
          p.setPosition(sx, sy + dy * z)
            .setScale(l.size * z)
            .setTint((k << 16) | (k << 8) | k)
            .setVisible(true);
        }
        const g = this.glows[used] ?? this.newGlow();
        used++;
        g.setPosition(sx, sy)
          .setScale(((GLOW_WORLD_PX * l.size) / 32) * z)
          .setAlpha(level * flicker * glowAlpha)
          .setVisible(true);
      }
    }
    for (let i = used; i < this.glows.length; i++) this.glows[i]!.setVisible(false);
    for (let i = pooled; i < this.pools.length; i++) this.pools[i]!.setVisible(false);
  }

  private newPool(blend: number) {
    for (const shape of LIGHT_SHAPES) {
      const key = holeKey(shape);
      if (this.scene.textures.exists(key)) continue;
      const tex = this.scene.textures.createCanvas(key, HOLE_WORLD_PX, HOLE_WORLD_PX);
      tex?.context.putImageData(
        new ImageData(
          new Uint8ClampedArray(lightHolePixels(HOLE_WORLD_PX, shape)),
          HOLE_WORLD_PX,
          HOLE_WORLD_PX,
        ),
        0,
        0,
      );
      tex?.refresh();
    }
    // 시간대 색(-2) 위, 반딧불(-1.5)·불빛(-1) 아래
    const p = this.scene.add.image(0, 0, HOLE_KEY).setBlendMode(blend).setDepth(-1.8);
    this.pools.push(p);
    return p;
  }

  private newGlow() {
    const g = this.scene.add.image(0, 0, 'glow').setBlendMode('ADD').setDepth(-1);
    this.glows.push(g);
    return g;
  }

  /** weatherFx() 결과를 한꺼번에 (같은 것은 그대로) */
  setWeather(fx: WeatherFx) {
    this.setPrecip(fx.precip);
    // 움직임 줄이기: 반딧불 없음
    this.setFireflies(fx.fireflies && !motion.reduced);
    this.warm = fx.warm;
  }

  /** 날씨 파티클 바꾸기 (같으면 그대로) */
  setPrecip(p: Precip) {
    if (p === this.precip && motion.reduced === this.precipReduced) return;
    this.precip = p;
    this.precipReduced = motion.reduced;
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
      frequency: 1000 / Math.max(0.5, (s.rate * precipFactor(motion.reduced) * width) / 1000),
      quantity: 1,
    });
    // 색·불빛보다 아래 (밤에는 파티클도 어두워 보이게)
    this.emitter.setDepth(-3);
  }

  /** 여름 밤 반딧불 켜고 끄기 (같으면 그대로) */
  setFireflies(on: boolean) {
    if (on === this.fireflies) return;
    this.fireflies = on;
    this.fireflyEmitter?.destroy();
    this.fireflyEmitter = null;
    if (!on) return;
    const { width, height } = this.scene.scale;
    const z = this.zoom;
    // 화면 곳곳에서 생겨 천천히 떠다니고, 깜빡이다 사라짐 (더하기 혼합)
    this.fireflyEmitter = this.scene.add.particles(0, 0, 'fx', {
      frame: FX.firefly,
      x: { min: 0, max: width },
      y: { min: height * 0.1, max: height },
      speedX: { min: -14 * z, max: 14 * z },
      speedY: { min: -10 * z, max: 6 * z },
      lifespan: { min: 3500, max: 6000 },
      scale: z,
      blendMode: 'ADD',
      alpha: {
        // t: 0→1 (살아 있는 동안). 천천히 켜졌다 꺼지면서 반짝반짝
        onUpdate: (p, _key, t) =>
          Math.sin(t * Math.PI) * (0.55 + 0.45 * Math.sin(t * 26 + p.life * 0.01)),
      },
      frequency: 1000 / FIREFLY_PER_SEC,
      quantity: 1,
    });
    // 시간대 색(-2) 위, 불빛(-1)·HUD 글자(0) 아래: 밤에도 어둡게 묻히지 않음
    this.fireflyEmitter.setDepth(-1.5);
  }
}
