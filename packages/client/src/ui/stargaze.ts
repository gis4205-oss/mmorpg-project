// 별 보기 창 (shared stars.ts): 서버가 알려 준 오늘 밤의 별자리를 밤하늘 그림으로. 도감 "별자리" 탭도 같은 그림
import {
  CONSTELLATIONS,
  RESIDENT_CONSTELLATIONS,
  anyConstellationById,
  residentById,
  type Constellation,
  type StargazeMessage,
} from '@mmo/shared';
import { ditherStep } from '../world/noise.ts';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';
import './stargaze.css';

/** 밤하늘 그림 크기 (픽셀아트로 크게 늘려 보임) */
const W = 128;
const H = 96;

/** 같은 별자리는 늘 같은 배경 별 (id로 씨앗) */
function seeded(id: string) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** 밤하늘 띠 네 단계 (위 → 아래). 본 별자리는 아래가 푸르게 밝고, 못 본 것은 어둡게 */
export const SKY_SEEN = ['#0b1230', '#111a3c', '#192448', '#22305a'] as const;
export const SKY_DIM = ['#0b1230', '#0e152f', '#12182f', '#161c30'] as const;

/** (x, y) 픽셀의 하늘 띠 번호 0~3: 위에서 아래로 이어지는 값을 점찍기로 단계 나눔 */
export function skyBand(x: number, y: number, h: number): number {
  const level = (y / Math.max(1, h - 1)) * (SKY_SEEN.length - 1);
  return Math.min(SKY_SEEN.length - 1, ditherStep(level, x, y));
}

const hexRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** 별자리 칸 → 그림 픽셀 */
const toPx = ([x, y]: readonly [number, number]) => [
  Math.round(12 + (x / 100) * (W - 24)),
  Math.round(10 + (y / 100) * (H - 20)),
];

/**
 * 밤하늘에 별자리를 그림. con이 없으면(아직 못 본 것) 배경 별만 흐리게.
 * 선은 점선, 별은 2×2 밝은 점 + 둘레 빛
 */
export function drawSky(canvas: HTMLCanvasElement, con: Constellation | undefined, seed: string) {
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return;
  // 하늘: 위가 가장 어둡고 아래로 밝아지는 네 단계 띠, 띠 사이는 4×4 점찍기 (부드러운 캔버스 그러데이션 대신 도트)
  const bands = (con ? SKY_SEEN : SKY_DIM).map(hexRgb);
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [r, gg, b] = bands[skyBand(x, y, H)]!;
      const i = (y * W + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = gg;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const rnd = seeded(seed);
  for (let i = 0; i < 46; i++) {
    g.fillStyle = rnd() < 0.3 ? '#c8d4f0' : '#6a7aa8';
    g.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
  }
  if (!con) return;
  // 선 (점선: 두 칸에 한 번)
  g.fillStyle = '#5a72b0';
  for (const [a, b] of con.lines) {
    const [x0, y0] = toPx(con.stars[a]!);
    const [x1, y1] = toPx(con.stars[b]!);
    const n = Math.max(Math.abs(x1! - x0!), Math.abs(y1! - y0!));
    for (let i = 0; i <= n; i += 2) {
      const t = n ? i / n : 0;
      g.fillRect(Math.round(x0! + (x1! - x0!) * t), Math.round(y0! + (y1! - y0!) * t), 1, 1);
    }
  }
  for (const s of con.stars) {
    const [x, y] = toPx(s);
    g.fillStyle = '#8ea4e0';
    g.fillRect(x! - 2, y!, 1, 1);
    g.fillRect(x! + 1, y!, 1, 1);
    g.fillRect(x! - 1, y! - 2, 1, 1);
    g.fillRect(x! - 1, y! + 1, 1, 1);
    g.fillStyle = '#fff2c8';
    g.fillRect(x! - 1, y! - 1, 2, 2);
  }
}

export class StargazeUI {
  private root: HTMLElement;
  private offPanel: () => void = () => {};

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel stargaze-panel';
    this.root.hidden = true;
    this.offPanel = registerPanel(this.root, () => this.close());
    document.body.append(this.root);
  }

  get open() {
    return !this.root.hidden;
  }

  show(m: StargazeMessage) {
    const con = anyConstellationById(m.id);
    if (!con) return;
    const who = m.resident ? residentById(m.resident)?.name : undefined;
    const total = m.resident ? RESIDENT_CONSTELLATIONS.length : CONSTELLATIONS.length;
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent = m.isNew ? `새 별자리: ${con.name}` : con.name;
    const count = document.createElement('span');
    count.textContent = `${m.resident ? '이웃 별자리' : '별자리'} ${m.count}/${total}`;
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = keyHint('닫기', 'E');
    x.addEventListener('click', () => this.close());
    head.append(title, count, x);
    const canvas = document.createElement('canvas');
    canvas.className = 'stargaze-sky';
    drawSky(canvas, con, con.id);
    const story = document.createElement('p');
    story.className = 'stargaze-story';
    story.textContent = con.story;
    const tip = document.createElement('p');
    tip.className = 'stargaze-tip';
    tip.textContent = m.resident
      ? `${who ?? '주민'}에게 말을 걸어 봐요. 이웃 별자리는 하트 4 주민이 하나씩 알려 줘요. (도감 B → 별자리)`
      : m.count >= CONSTELLATIONS.length
        ? '별자리를 모두 봤어요. 도감(B) "별자리"에서 다시 볼 수 있어요.'
        : '별자리는 밤마다 바뀌어요. 다른 맑은 겨울밤에 또 와요. (도감 B → 별자리)';
    r.append(head, canvas, story, tip);
    r.hidden = false;
  }

  close() {
    this.root.hidden = true;
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }
}
