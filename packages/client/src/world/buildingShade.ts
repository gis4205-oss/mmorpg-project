// 건물 칠하기 (빽빽한 도트 5 — 다시 칠하기): 집 칸(지붕·처마·벽·창·문) 위에 빛과 그늘을 한 장으로 얹음.
// 칸 그림은 16px마다 되풀이라 지붕 전체의 명암을 못 넣음 → 건물 덩어리를 보고 픽셀마다 계산:
// - 지붕: 용마루 쪽은 따뜻한 빛, 처마 쪽으로 갈수록 차가운 그늘, 왼쪽 끝은 빛·오른쪽 끝은 그늘
// - 벽: 오른쪽 끝으로 갈수록 그늘 (빛은 늘 왼쪽 위에서 — docs/ART_STYLE.md 1장)
// - 땅: 건물 오른쪽에 비스듬한 그림자
// 모두 4×4 점찍기로 옅어짐 (반투명 한 장이라 바깥 꾸밈 지붕·벽 색을 바꿔도 그대로 맞음).
// 다시 칠하기 5 (결 — grain, 그 아래 한 장): 칸 그림이 16px마다 되풀이되는 것을 지움
// - 기와: 한 장마다 조금 밝거나 어두운 기와(늘 같은 자리), 몇 칸 크기의 바랜 얼룩
// - 회벽: 몇 칸 크기의 밝고 어두운 얼룩(점찍기 경계), 작은 티, 가끔 실금
// 맵 파일은 그대로 두고 장식 레이어만 보고 계산 → 어느 맵이든 같은 규칙, 늘 같은 그림
import type Phaser from 'phaser';
import { mapLayer, TILE, type TiledMap } from '@mmo/shared';
import { bayer4, ditherBands, rand01, valueNoise } from './noise.ts';

const ROOFS = new Set<number>([TILE.ROOF, TILE.ROOF_EAVE]);
// 열린 문(섬의 집 가운데)도 벽으로 — 아니면 집 정면이 문에서 두 동강으로 보임
const WALLS = new Set<number>([TILE.WALL, TILE.WINDOW, TILE.DOOR, TILE.DOOR_OPEN]);

/** 빛(따뜻한 흰색)·그늘(차가운 보라) */
export const SHADE_LIGHT = [255, 244, 214] as const;
export const SHADE_DARK = [40, 24, 58] as const;

/** 처마 칸에서 기와가 끝나는 줄 (scripts/gen-art.mjs ROOF_EAVE: 기와 3줄 = 12px) */
const EAVE_ROOF_PX = 12;
/** 땅 그림자 폭 (px) */
export const CAST_PX = 7;

/** 결: 기와 한 장 (gen-art shingles — 4px 줄, 8px 폭, 줄마다 4px 엇갈림) */
export const SHINGLE_H = 4;
export const SHINGLE_W = 8;
/** 어두운·밝은 기와 비율, 바랜 얼룩 문턱 */
export const SHINGLE_DARK = 0.14;
export const SHINGLE_LIGHT = 0.1;
/** 회벽 실금이 있는 벽 칸 비율 */
export const WALL_CRACK = 0.12;

/** 월드 px의 기와 한 장 (줄·열 번호, 한 장 안 위치) — 칸 그림과 같은 격자 */
export function shingleAt(x: number, y: number) {
  const row = Math.floor(y / SHINGLE_H);
  const shift = (row & 1) * (SHINGLE_W / 2);
  return {
    row,
    col: Math.floor((x + shift) / SHINGLE_W),
    lx: (x + shift) % SHINGLE_W,
    ly: y % SHINGLE_H,
  };
}

export interface BuildingShade {
  /** 칠한 구역의 왼쪽 위 (월드 px) — 건물과 그 오른쪽 그림자만 감싸는 크기 (맵 크기 텍스처를 만들지 않게) */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 건물 위 (지붕·벽) RGBA */
  over: Uint8ClampedArray;
  /** 땅 위 그림자 RGBA */
  ground: Uint8ClampedArray;
  /** 기와·회벽 결 RGBA (빛·그늘 아래 한 장) */
  grain: Uint8ClampedArray;
  /** 칠한 픽셀 수 (0이면 건물이 없음 — 그리지 않음) */
  count: number;
}

/** 장식 레이어의 집 칸을 보고 빛·그늘을 계산 (그리지 않음, 테스트용으로 따로) */
export function paintBuildingShade(map: TiledMap, ts: number): BuildingShade {
  const { width: mw, height: mh } = map;
  const decor = mapLayer(map, 'decor').data ?? [];
  const gid = (tx: number, ty: number) =>
    tx < 0 || ty < 0 || tx >= mw || ty >= mh ? 0 : (decor[ty * mw + tx] ?? 0);
  const isRoof = (tx: number, ty: number) => ROOFS.has(gid(tx, ty));
  const isWall = (tx: number, ty: number) => WALLS.has(gid(tx, ty));
  const isBuilding = (tx: number, ty: number) => isRoof(tx, ty) || isWall(tx, ty);
  // 건물 칸을 감싸는 구역 (오른쪽은 땅 그림자 한 칸까지)
  let tx0 = mw;
  let ty0 = mh;
  let tx1 = -1;
  let ty1 = -1;
  for (let ty = 0; ty < mh; ty++)
    for (let tx = 0; tx < mw; tx++)
      if (isBuilding(tx, ty)) {
        tx0 = Math.min(tx0, tx);
        ty0 = Math.min(ty0, ty);
        tx1 = Math.max(tx1, tx);
        ty1 = Math.max(ty1, ty);
      }
  if (tx1 < 0) {
    const none = new Uint8ClampedArray(0);
    return { x: 0, y: 0, width: 0, height: 0, over: none, ground: none, grain: none, count: 0 };
  }
  tx1 = Math.min(mw - 1, tx1 + 1);
  const OX = tx0 * ts;
  const OY = ty0 * ts;
  const W = (tx1 - tx0 + 1) * ts;
  const H = (ty1 - ty0 + 1) * ts;
  const mapW = mw * ts;
  const over = new Uint8ClampedArray(W * H * 4);
  const ground = new Uint8ClampedArray(W * H * 4);
  const grain = new Uint8ClampedArray(W * H * 4);
  let count = 0;
  /** x, y는 월드 px */
  const put = (buf: Uint8ClampedArray, x: number, y: number, rgb: readonly number[], a: number) => {
    const i = ((y - OY) * W + (x - OX)) * 4;
    buf[i] = rgb[0]!;
    buf[i + 1] = rgb[1]!;
    buf[i + 2] = rgb[2]!;
    buf[i + 3] = Math.round(a * 255);
    count++;
  };
  /** density(0~1)만큼 점찍기로 칠함 */
  const dot = (density: number, x: number, y: number) => density > bayer4(x, y);

  for (let ty = 0; ty < mh; ty++)
    for (let tx = 0; tx < mw; tx++) {
      const roof = isRoof(tx, ty);
      const wall = isWall(tx, ty);
      if (!roof && !wall) continue;
      // 같은 줄에서 이어진 건물 칸의 왼쪽·오른쪽 끝
      const same = roof ? isRoof : isWall;
      let left = tx;
      while (same(left - 1, ty)) left--;
      let right = tx;
      while (same(right + 1, ty)) right++;
      // 지붕: 이 열에서 위아래로 이어진 지붕 칸 (처마까지)
      let top = ty;
      let bottom = ty;
      if (roof) {
        while (isRoof(tx, top - 1)) top--;
        while (isRoof(tx, bottom + 1)) bottom++;
      }
      const eave = gid(tx, bottom) === TILE.ROOF_EAVE;
      const roofH = (bottom - top) * ts + (eave ? EAVE_ROOF_PX : ts);
      // 결 (칸 그림 위, 빛·그늘 아래): 기와는 기와 몸(틈 빼고)만, 회벽은 민벽 칸의 걸레받이 위만
      if (roof) paintShingles(grain, put, tx, ty, ts, eave ? (bottom === ty ? 9 : ts) : ts);
      else if (gid(tx, ty) === TILE.WALL) paintPlaster(grain, put, tx, ty, ts);
      for (let ly = 0; ly < ts; ly++)
        for (let lx = 0; lx < ts; lx++) {
          const x = tx * ts + lx;
          const y = ty * ts + ly;
          const dl = x - left * ts;
          const dr = (right + 1) * ts - 1 - x;
          if (roof) {
            const fromTop = y - top * ts;
            if (fromTop >= roofH) continue; // 처마 밑 받침·벽 (칸 그림 그대로)
            const t = fromTop / roofH;
            if (
              (dr < 8 && dot(((8 - dr) / 8) * 0.8, x, y)) ||
              (t > 0.55 && dot(((t - 0.55) / 0.45) * 0.7, x, y))
            )
              put(over, x, y, SHADE_DARK, 0.2);
            else if (
              (t < 0.3 && dot(((0.3 - t) / 0.3) * 0.6, x, y)) ||
              (dl < 4 && dot(((4 - dl) / 4) * 0.7, x, y))
            )
              put(over, x, y, SHADE_LIGHT, 0.16);
          } else if (dr < 14 && dot(((14 - dr) / 14) * 0.75, x, y))
            put(over, x, y, SHADE_DARK, 0.16);
          else if (dl < 3 && dot(((3 - dl) / 3) * 0.5, x, y)) put(over, x, y, SHADE_LIGHT, 0.1);
        }
      // 땅 그림자: 건물 오른쪽 끝 칸 바로 오른쪽 (지붕 꼭대기 줄은 비스듬히 아래에서 시작)
      if (tx === right && !isBuilding(tx + 1, ty)) {
        const topRow = roof && !isRoof(tx, ty - 1);
        for (let ly = topRow ? 8 : 0; ly < ts; ly++)
          for (let dx = 0; dx < CAST_PX; dx++) {
            const x = (tx + 1) * ts + dx;
            const y = ty * ts + ly;
            if (x >= mapW || x >= OX + W) break;
            // 꼭대기 줄은 비스듬히 (오른쪽으로 갈수록 아래에서 시작)
            if (topRow && ly < 8 + dx) continue;
            if (dot(((CAST_PX - dx) / CAST_PX) * 0.85, x, y)) put(ground, x, y, SHADE_DARK, 0.22);
          }
      }
    }
  return { x: OX, y: OY, width: W, height: H, over, ground, grain, count };
}

type Put = (
  buf: Uint8ClampedArray,
  x: number,
  y: number,
  rgb: readonly number[],
  a: number,
) => void;

/** 기와 결: 한 장마다 정해진 밝기 + 몇 칸 크기의 바랜 얼룩 (rows px까지 — 처마 칸은 기와 3줄 9px) */
function paintShingles(
  buf: Uint8ClampedArray,
  put: Put,
  tx: number,
  ty: number,
  ts: number,
  rows: number,
) {
  for (let ly = 0; ly < rows; ly++)
    for (let lx = 0; lx < ts; lx++) {
      const x = tx * ts + lx;
      const y = ty * ts + ly;
      const s = shingleAt(x, y);
      // 기와 몸만 (둥근 아래 끝·오른쪽 아래 모서리 그늘·오른쪽 틈은 칸 그림 그대로)
      if (s.lx < 1 || s.lx > 6 || s.ly > 2 || (s.lx === 6 && s.ly === 2)) continue;
      const tone = rand01(s.col, s.row, 31);
      // 바랜 얼룩: 몇 칸 크기, 경계는 점찍기
      const worn = ditherBands(valueNoise(x, y, 40, 32), [0.68], 0.05, x, y);
      if (tone < SHINGLE_DARK) put(buf, x, y, SHADE_DARK, s.ly === 0 ? 0.1 : 0.16);
      else if (tone > 1 - SHINGLE_LIGHT) put(buf, x, y, SHADE_LIGHT, s.ly === 2 ? 0.08 : 0.16);
      else if (worn) put(buf, x, y, SHADE_LIGHT, 0.1);
    }
}

/** 회벽 결: 큰 얼룩 두 가지 밝기(점찍기 경계), 작은 티, 칸마다 정해진 대로 가끔 실금 */
function paintPlaster(buf: Uint8ClampedArray, put: Put, tx: number, ty: number, ts: number) {
  // 걸레받이(13~14줄)와 맨 아래 줄은 그대로
  const bottom = 13;
  for (let ly = 0; ly < bottom; ly++)
    for (let lx = 0; lx < ts; lx++) {
      const x = tx * ts + lx;
      const y = ty * ts + ly;
      const band = ditherBands(valueNoise(x, y, 22, 41), [0.36, 0.66], 0.05, x, y);
      if (band === 0) put(buf, x, y, SHADE_DARK, 0.1);
      else if (band === 2) put(buf, x, y, SHADE_LIGHT, 0.14);
      if (rand01(x, y, 43) < 0.025) put(buf, x, y, SHADE_DARK, 0.18);
    }
  // 실금: 칸 안 정해진 자리에서 아래로 4~6px 비뚤게
  if (rand01(tx, ty, 47) >= WALL_CRACK) return;
  let cx = 3 + Math.floor(rand01(tx, ty, 48) * (ts - 6));
  let cy = 2 + Math.floor(rand01(tx, ty, 49) * 4);
  const len = 4 + Math.floor(rand01(tx, ty, 50) * 3);
  for (let i = 0; i < len && cy < bottom - 1; i++) {
    put(buf, tx * ts + cx, ty * ts + cy, SHADE_DARK, 0.3);
    cy++;
    if (rand01(tx * 31 + i, ty, 51) < 0.45) cx += rand01(tx, ty * 31 + i, 52) < 0.5 ? -1 : 1;
    cx = Math.max(1, Math.min(ts - 2, cx));
  }
}

let seq = 0;

/** 계산한 결·빛·그늘을 그림 세 장으로 (건물 위 결 0.0575·빛 그늘 0.058 — 바깥 꾸밈 덧그림 0.055 위·밤 창문 0.06 아래, 땅 -1.95) */
export function drawBuildingShade(scene: Phaser.Scene, map: TiledMap, ts: number) {
  const shade = paintBuildingShade(map, ts);
  if (shade.count === 0) return;
  const keys: string[] = [];
  const add = (data: Uint8ClampedArray, depth: number) => {
    const key = `building_shade_${++seq}`;
    const tex = scene.textures.createCanvas(key, shade.width, shade.height);
    if (!tex) return;
    const ctx = tex.getContext();
    const img = ctx.createImageData(shade.width, shade.height);
    img.data.set(data);
    ctx.putImageData(img, 0, 0);
    tex.refresh();
    keys.push(key);
    scene.add.image(shade.x, shade.y, key).setOrigin(0).setDepth(depth);
  };
  add(shade.grain, 0.0575);
  add(shade.over, 0.058);
  add(shade.ground, -1.95);
  scene.events.once('shutdown', () => {
    for (const k of keys) if (scene.textures.exists(k)) scene.textures.remove(k);
  });
}
