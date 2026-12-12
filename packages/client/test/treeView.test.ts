// 큰 나무 (src/world/treeView.ts): 자리·모양·계절 그림·잎 뒤 판정, trees.png 크기
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAP_DATA, mapLayer } from '@mmo/shared';
import { TILE } from '../src/world/mapDressing.ts';
import {
  BEHIND_ALPHA,
  TREE_FRAME,
  TREE_LOOKS,
  TREE_SHADOW_FRAME,
  TREE_VARIANTS,
  behindTree,
  treeWindFrame,
  windPose,
  TREE_WIND_START,
  WIND_SWAY_MS,
  CANOPY_SPAN,
  treeFrame,
  treeOnScreen,
  treeLook,
  treeSpots,
} from '../src/world/treeView.ts';
import {
  TREE_H,
  TREE_LOOK_ROWS,
  TREE_VARIANTS as ART_VARIANTS,
  TREE_W,
} from '../scripts/lib/treeArt.mjs';

const png = readFileSync(join(__dirname, '../public/assets/trees.png'));

describe('큰 나무', () => {
  it('그림판 칸 크기·줄 순서가 그림 스크립트와 같고, 그늘 칸까지 그림 안에', () => {
    expect([TREE_W, TREE_H]).toEqual([TREE_FRAME.w, TREE_FRAME.h]);
    expect(TREE_LOOK_ROWS).toEqual([...TREE_LOOKS]);
    expect(ART_VARIANTS).toBe(TREE_VARIANTS);
    const w = png.readUInt32BE(16);
    const h = png.readUInt32BE(20);
    expect(w).toBe(TREE_FRAME.w * TREE_VARIANTS);
    expect((w / TREE_FRAME.w) * (h / TREE_FRAME.h)).toBeGreaterThan(TREE_SHADOW_FRAME);
  });

  it('바깥 맵의 나무 밑동마다 자리 하나, 모양은 0~3이고 늘 같음', () => {
    let total = 0;
    for (const [name, map] of Object.entries(MAP_DATA)) {
      const decor = mapLayer(map, 'decor').data ?? [];
      const spots = treeSpots(map);
      expect(spots.length, name).toBe(decor.filter((d) => d === TILE.TREE_TRUNK).length);
      for (const s of spots) {
        expect(s.variant).toBeGreaterThanOrEqual(0);
        expect(s.variant).toBeLessThan(TREE_VARIANTS);
        expect(s.top).toBe(decor[(s.y - 1) * map.width + s.x] === TILE.TREE_TOP);
      }
      expect(treeSpots(map)).toEqual(spots);
      total += spots.length;
    }
    expect(total).toBeGreaterThan(0);
    // 모양이 한 가지로 몰리지 않음
    const all = Object.values(MAP_DATA).flatMap((m) => treeSpots(m).map((s) => s.variant));
    for (let v = 0; v < TREE_VARIANTS; v++)
      expect(all.filter((x) => x === v).length).toBeGreaterThan(0);
  });

  it('계절·눈에 맞는 그림 줄', () => {
    expect(treeLook('spring', false)).toBe('spring');
    expect(treeLook('summer', false)).toBe('summer');
    expect(treeLook('autumn', false)).toBe('autumn');
    expect(treeLook('winter', false)).toBe('summer');
    expect(treeLook('autumn', true)).toBe('snow');
    expect(treeFrame('snow', 2)).toBe(3 * TREE_VARIANTS + 2);
  });

  it('잎 뒤 판정: 밑동 위·옆은 뒤, 아래 칸·멀리는 아님', () => {
    const T = 16;
    const [tx, ty] = [10, 10];
    const cx = (tx + 0.5) * T;
    expect(behindTree(cx, ty * T - 8, tx, ty, T)).toBe(true); // 바로 위 칸
    expect(behindTree(cx + 16, (ty + 0.5) * T, tx, ty, T)).toBe(true); // 밑동 옆 칸
    expect(behindTree(cx, (ty + 1.5) * T, tx, ty, T)).toBe(false); // 아래 칸 (앞)
    expect(behindTree(cx + 40, ty * T, tx, ty, T)).toBe(false); // 옆으로 멀리
    expect(behindTree(cx, (ty - 4) * T, tx, ty, T)).toBe(false); // 위로 멀리
    // 발 중심은 잎 폭 밖이어도 캐릭터 그림이 잎 가장자리에 걸치면 뒤 (기본 농장 (37,11) 나무 옆 (578,163))
    expect(behindTree(578, 163, 37, 11, T)).toBe(true);
    expect(BEHIND_ALPHA).toBeGreaterThan(0.3);
  });

  it('잎 뒤 판정은 나무 모양마다 잎 폭으로 (홀쭉한 나무는 잎 옆을 지나도 반투명 안 됨)', async () => {
    const { canopySpan } = await import('../scripts/lib/treeArt.mjs');
    CANOPY_SPAN.forEach((span, v) => expect(span).toEqual(canopySpan(v)));
    const T = 16;
    const [tx, ty] = [10, 10];
    const cx = (tx + 0.5) * T;
    const fy = ty * T - 8;
    // 홀쭉한 나무(2): 22px 옆은 잎 밖, 둥근 나무(0)는 잎 안
    expect(behindTree(cx + 22, fy, tx, ty, T, 2)).toBe(false);
    expect(behindTree(cx + 22, fy, tx, ty, T, 0)).toBe(true);
    expect(behindTree(cx + 10, fy, tx, ty, T, 2)).toBe(true);
    // 기운 나무(3)는 오른쪽이 더 넓음
    expect(behindTree(cx + 27, fy, tx, ty, T, 3)).toBe(true);
    expect(behindTree(cx - 27, fy, tx, ty, T, 3)).toBe(false);
  });

  it('화면 밖 나무는 그리지 않음: 그림(48×64)이 조금이라도 걸치면 그림', () => {
    const view = { x: 100, y: 100, width: 200, height: 100 };
    expect(treeOnScreen(200, 150, view)).toBe(true);
    expect(treeOnScreen(80, 150, view)).toBe(true); // 왼쪽으로 반쯤 걸침
    expect(treeOnScreen(70, 150, view)).toBe(false);
    expect(treeOnScreen(200, 260, view)).toBe(true); // 아래 끝이 화면 밑, 잎은 화면 안
    expect(treeOnScreen(200, 270, view)).toBe(false);
    expect(treeOnScreen(200, 100, view)).toBe(false); // 아래 끝이 화면 위 끝
  });
});

describe('점찍기 명암 (scripts/lib/pixels.mjs ditherLevel — 나무·소품·채집 지점)', () => {
  it('소수 부분만큼 4×4 칸에서 다음 단계가 섞이고, 범위로 자름', async () => {
    const { ditherLevel } = await import('../scripts/lib/pixels.mjs');
    const count = (sf: number) => {
      let up = 0;
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) if (ditherLevel(sf, x, y, 0, 9) > 2) up++;
      return up;
    };
    expect(count(2)).toBe(0);
    expect(count(2.5)).toBe(8);
    expect(count(2.99)).toBe(16);
    expect(ditherLevel(-3, 0, 0, 1, 5)).toBe(1);
    expect(ditherLevel(9, 0, 0, 1, 5)).toBe(5);
  });
});

describe('바람 부는 날 나무', () => {
  it('바람 자세 칸은 그늘 줄 다음 (그림 코드 TREE_WIND_ROW_START와 같음), 칸 수 16', async () => {
    const {
      TREE_WIND_ROW_START,
      TREE_VARIANTS: V,
      TREE_LOOK_ROWS,
    } = await import('../scripts/lib/treeArt.mjs');
    expect(TREE_WIND_START).toBe(TREE_WIND_ROW_START * V);
    expect(treeWindFrame('spring', 0)).toBe(TREE_WIND_START);
    expect(treeWindFrame('snow', 3)).toBe(TREE_WIND_START + TREE_LOOK_ROWS.length * V - 1);
    // 들어 있는 PNG에 마지막 바람 칸까지 있어야 (예전 그림이면 없는 칸을 부름)
    const cols = png.readUInt32BE(16) / TREE_FRAME.w;
    const rows = png.readUInt32BE(20) / TREE_FRAME.h;
    expect(cols * rows).toBeGreaterThan(treeWindFrame('snow', 3));
  });

  it('흔들림은 나무마다 때가 다르고, 한 주기 중 일부만 바람 자세', () => {
    let on = 0;
    for (let t = 0; t < WIND_SWAY_MS; t += 10) if (windPose(t, 3, 4)) on++;
    expect(on).toBeGreaterThan(0);
    expect(on).toBeLessThan(WIND_SWAY_MS / 10 / 2);
    const differ = [0, 200, 400, 600].some((t) => windPose(t, 3, 4) !== windPose(t, 9, 2));
    expect(differ).toBe(true);
  });
});
