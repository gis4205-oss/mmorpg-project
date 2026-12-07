// 아주 작은 픽셀 캔버스 + PNG 인코더 (외부 의존성 없음)
import { deflateSync, crc32 } from 'node:zlib';

/** '#rrggbb' 또는 '#rrggbbaa' → [r,g,b,a] */
export function rgba(hex) {
  const h = hex.replace('#', '');
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 255];
}

export class Pixels {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  set(x, y, color) {
    if (!this.inside(x, y) || !color) return;
    const [r, g, b, a] = rgba(color);
    const i = (y * this.w + x) * 4;
    this.data.set([r, g, b, a], i);
  }

  alpha(x, y) {
    return this.inside(x, y) ? this.data[(y * this.w + x) * 4 + 3] : 0;
  }

  rect(x, y, w, h, color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
  }

  /** 중심 (cx, cy), 반지름 r 원 채우기 (픽셀 중심 기준) */
  circle(cx, cy, r, color) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) this.set(x, y, color);
  }

  /** 다른 Pixels를 (dx, dy)에 복사 (투명 픽셀은 건너뜀). flipX면 좌우 반전 */
  blit(src, dx, dy, { sx = 0, sy = 0, w = src.w, h = src.h, flipX = false } = {}) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const fx = flipX ? sx + w - 1 - x : sx + x;
        const i = ((sy + y) * src.w + fx) * 4;
        if (src.data[i + 3] === 0) continue;
        this.data.set(src.data.subarray(i, i + 4), ((dy + y) * this.w + dx + x) * 4);
      }
  }

  /** 불투명 픽셀 주변의 투명 픽셀에 외곽선 */
  outline(x0, y0, w, h, color) {
    const marks = [];
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        if (this.alpha(x, y) > 0) continue;
        const near = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(
          ([ox, oy]) =>
            x + ox >= x0 &&
            x + ox < x0 + w &&
            y + oy >= y0 &&
            y + oy < y0 + h &&
            this.alpha(x + ox, y + oy) > 0,
        );
        if (near) marks.push([x, y]);
      }
    for (const [x, y] of marks) this.set(x, y, color);
  }

  toPng() {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      raw[y * (this.w * 4 + 1)] = 0; // filter: none
      Buffer.from(this.data.buffer, y * this.w * 4, this.w * 4).copy(raw, y * (this.w * 4 + 1) + 1);
    }
    const chunk = (type, body) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(body.length);
      const tb = Buffer.concat([Buffer.from(type, 'ascii'), body]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(tb));
      return Buffer.concat([len, tb, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

/** 시드 고정 난수 (매번 같은 그림이 나오도록) */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 4×4 순서 디더 문턱 0~1 — 두 색을 계단 대신 점무늬로 섞을 때 (client src/world/noise.ts bayer4와 같음) */
export const bayer = (x, y) => (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/** 실수 단계 → 정수 단계: 소수 부분이 4×4 문턱보다 크면 한 단계 위 (lo~hi로 자름) — 반올림 대신 점찍기 명암 */
export function ditherLevel(sf, x, y, lo, hi) {
  const base = Math.floor(sf);
  const s = base + (sf - base > bayer(x, y) ? 1 : 0);
  return Math.max(lo, Math.min(hi, s));
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
