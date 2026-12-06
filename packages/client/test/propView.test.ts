// 꽉 찬 맵 (docs/ART_STYLE.md 6장): 큰 소품(propView.ts)·땅 장식(scatter.ts)·큰 채집 지점(nodeArt.ts)·월드 배율(zoom.ts)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BLOCKING_DECOR_TILES,
  GATHER_KINDS,
  MAP_DATA,
  TILE,
  collisionGrid,
  mapLayer,
  pixelZoom,
} from '@mmo/shared';
import {
  PROP,
  PROP_FRAME,
  PROP_FRAMES,
  PROP_TILES,
  LAMP_LIGHT_DY,
  propFrame,
  propSpots,
} from '../src/world/propView.ts';
import {
  SAND_SET,
  SCATTER_FRAMES,
  SCATTER_SETS,
  UNSCATTERED_MAPS,
  scatterFrame,
  scatterSpots,
} from '../src/world/scatter.ts';
import { NODE2_FRAMES, NODE_BIG, nodeTexture } from '../src/world/nodeArt.ts';
import { WORLD_VIEW } from '../src/world/zoom.ts';
import { mapLights } from '../src/world/mapDressing.ts';
import {
  NODE2_COLS,
  NODE2_ROWS,
  PROP_COLS,
  PROP_H,
  PROP_ROWS,
  PROP_W,
  SCATTER_COLS,
  SCATTER_ROWS,
} from '../scripts/lib/propArt.mjs';

const pngSize = (file: string) => {
  const b = readFileSync(join(__dirname, '../public/assets', file));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};
const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;

describe('큰 소품', () => {
  it('그림판 칸 크기·칸 수가 그림 스크립트와 같음', () => {
    expect([PROP_W, PROP_H]).toEqual([PROP_FRAME.w, PROP_FRAME.h]);
    expect(pngSize('props2.png')).toEqual({ w: PROP_W * PROP_COLS, h: PROP_H * PROP_ROWS });
    expect(PROP_COLS * PROP_ROWS).toBe(PROP_FRAMES);
    for (const f of Object.values(PROP)) expect(f).toBeLessThan(PROP_FRAMES);
  });

  it('소품 칸은 모두 막힌 칸 (그림만 크고 충돌은 맵 그대로)', () => {
    for (const gid of PROP_TILES.keys())
      expect(BLOCKING_DECOR_TILES.has(gid), String(gid)).toBe(true);
  });

  it('2칸 소품의 오른쪽 칸은 보이지 않는 막힘, 우물은 위 줄까지 (모든 맵)', () => {
    for (const [id, map] of Object.entries(MAP_DATA)) {
      const decor = mapLayer(map, 'decor').data ?? [];
      const at = (x: number, y: number) => decor[y * map.width + x];
      for (const s of propSpots(map)) {
        if (s.w === 1) continue;
        expect(at(s.x + 1, s.y), `${id} ${s.x},${s.y}`).toBe(TILE.HIDDEN_BLOCK);
        if (s.frame === PROP.well) {
          expect(at(s.x, s.y - 1)).toBe(TILE.HIDDEN_BLOCK);
          expect(at(s.x + 1, s.y - 1)).toBe(TILE.HIDDEN_BLOCK);
        }
      }
    }
  });

  it('마을: 가로등·우물·꽃밭 상자·덤불이 큰 그림이 되고, 덤불은 두 가지가 섞임', () => {
    const spots = propSpots(MAP_DATA.town);
    const count = (f: number) => spots.filter((s) => s.frame === f).length;
    expect(count(PROP.lamp)).toBeGreaterThanOrEqual(12);
    expect(count(PROP.well)).toBe(1);
    expect(count(PROP.planter)).toBeGreaterThanOrEqual(4);
    expect(count(PROP.bush)).toBeGreaterThan(0);
    expect(count(PROP.bushFlowers)).toBeGreaterThan(0);
    // 같은 맵은 늘 같은 그림
    expect(propSpots(MAP_DATA.town)).toEqual(spots);
  });

  it('꽃밭 상자는 겨울에 늘푸른 그림, 다른 소품은 계절과 상관없음', () => {
    expect(propFrame(PROP.planter, 'winter')).toBe(PROP.planterWinter);
    expect(propFrame(PROP.planter, 'summer')).toBe(PROP.planter);
    expect(propFrame(PROP.lamp, 'winter')).toBe(PROP.lamp);
  });

  it('가로등 불빛은 키 큰 가로등의 유리 자리', () => {
    const decor = mapLayer(MAP_DATA.town, 'decor').data ?? [];
    const i = decor.indexOf(TILE.LAMP);
    const y = Math.floor(i / MAP_DATA.town.width) * 16 + 8;
    const light = mapLights(MAP_DATA.town, 16).find((l) => l.size === 1.3)!;
    expect(light.y).toBe(y + LAMP_LIGHT_DY);
    // 칸 아래 끝에서 그림 위로 32~40px (유리)
    expect(y + 8 - light.y).toBeGreaterThan(32);
    expect(y + 8 - light.y).toBeLessThan(42);
  });

  it('큰 소품 그림이 뒤의 채집 지점을 가리지 않음 (선착장 가로등 뒤 조개 등)', () => {
    for (const [id, map] of Object.entries(MAP_DATA)) {
      const objects = map.layers.find((l) => l.type === 'objectgroup')?.objects ?? [];
      const gathers = objects.filter((o) => o.type === 'gather');
      for (const s of propSpots(map))
        for (const g of gathers) {
          const gx = g.x / 16;
          const gy = g.y / 16;
          // 그림은 발 디딘 칸 위로 두 칸, 양옆 반 칸씩 (32×48)
          const behind = gy >= s.y - 2 && gy < s.y && gx >= s.x - 1 && gx <= s.x + s.w;
          expect(behind, `${id} 소품 ${s.x},${s.y} 뒤 ${g.name} ${gx},${gy}`).toBe(false);
        }
    }
  });

  it('마을 우편함은 하나: 깃발 우편함(points.mailbox)만, 장식 우체통 그림은 없음', () => {
    expect(propSpots(MAP_DATA.town).filter((s) => s.frame === PROP.mailbox)).toEqual([]);
    const objects = MAP_DATA.town.layers.find((l) => l.type === 'objectgroup')?.objects ?? [];
    expect(objects.filter((o) => o.name === 'mailbox')).toHaveLength(1);
  });

  it('소품 때문에 막힌 칸 수: 마을이 걸을 수 있는 칸의 대부분을 그대로 둠', () => {
    const g = collisionGrid(MAP_DATA.town);
    const open = g.blocked.filter((b) => !b).length;
    expect(open / g.blocked.length).toBeGreaterThan(0.6);
  });
});

describe('땅 장식', () => {
  it('그림판 칸 수가 그림 스크립트와 같고, 계절마다 고르는 그림이 그림 안에', () => {
    expect(pngSize('scatter.png')).toEqual({ w: 16 * SCATTER_COLS, h: 16 * SCATTER_ROWS });
    expect(SCATTER_COLS * SCATTER_ROWS).toBe(SCATTER_FRAMES);
    for (const s of SEASONS)
      for (const f of SCATTER_SETS[s]) expect(f).toBeLessThan(SCATTER_FRAMES);
    for (const f of SAND_SET) expect(f).toBeLessThan(SCATTER_FRAMES);
  });

  it('빈 풀밭에만 (해변은 모래도, 장식·채집 지점 칸은 뺌), 섬·집·동굴은 없음', () => {
    for (const [id, map] of Object.entries(MAP_DATA)) {
      const spots = scatterSpots(map, id, 16);
      if (UNSCATTERED_MAPS.includes(id)) {
        expect(spots, id).toEqual([]);
        continue;
      }
      const ground = mapLayer(map, 'ground').data ?? [];
      const decor = mapLayer(map, 'decor').data ?? [];
      const objects = map.layers.find((l) => l.type === 'objectgroup')?.objects ?? [];
      const gathers = new Set(
        objects.filter((o) => o.type === 'gather').map((o) => `${o.x / 16},${o.y / 16}`),
      );
      for (const s of spots) {
        // 그림 왼쪽 위는 칸에서 -3~+3 px 비껴 있음 → 가운데로 칸을 찾음
        const x = Math.floor((s.px + 8) / 16);
        const y = Math.floor((s.py + 8) / 16);
        const i = y * map.width + x;
        expect(
          s.sand ? [TILE.SAND] : [TILE.GRASS, TILE.GRASS_FLOWERS],
          `${id} ${x},${y}`,
        ).toContain(ground[i]);
        if (s.sand) expect(id).toBe('beach');
        expect(decor[i]).toBe(0);
        expect(gathers.has(`${x},${y}`)).toBe(false);
      }
    }
  });

  it('마을은 빈 풀밭 열에 하나쯤, 숲은 더 빽빽하게, 계절마다 그림이 바뀜', () => {
    const town = scatterSpots(MAP_DATA.town, 'town', 16).length;
    const forest = scatterSpots(MAP_DATA.forest, 'forest', 16).length;
    expect(town).toBeGreaterThan(60);
    expect(forest / (MAP_DATA.forest.width * MAP_DATA.forest.height)).toBeGreaterThan(
      town / (MAP_DATA.town.width * MAP_DATA.town.height),
    );
    expect(scatterFrame(0, 'spring')).not.toBe(scatterFrame(0, 'autumn'));
    // 해변 모래: 조개·불가사리 (계절 상관없음)
    const beach = scatterSpots(MAP_DATA.beach, 'beach', 16).filter((s) => s.sand);
    expect(beach.length).toBeGreaterThan(20);
    for (const s of beach)
      expect(scatterFrame(s.pick, 'winter', true)).toBe(scatterFrame(s.pick, 'summer', true));
  });
});

describe('큰 채집 지점', () => {
  it('nodes2.png 칸 수, 채집 지점이 쓰는 그림 번호는 모두 그림 안에', () => {
    expect(pngSize('nodes2.png')).toEqual({ w: PROP_W * NODE2_COLS, h: PROP_H * NODE2_ROWS });
    for (const big of NODE_BIG.values()) expect(big).toBeLessThan(NODE2_FRAMES);
    const nodes = pngSize('nodes.png');
    const smallFrames = (nodes.w / 16) * (nodes.h / 32);
    for (const k of GATHER_KINDS) {
      const used = [k.frame, k.emptyFrame, ...Object.values(k.seasonFrames ?? {})].filter(
        (f): f is number => typeof f === 'number',
      );
      for (const f of used) {
        const art = nodeTexture(f);
        expect(art.frame, `${k.id} ${f}`).toBeLessThan(
          art.key === 'nodes2' ? NODE2_FRAMES : smallFrames,
        );
      }
    }
  });

  it('나무·바위·광맥과 벤·캔 뒤 그림은 큰 그림', () => {
    for (const id of ['tree', 'old_tree', 'rock', 'copper', 'iron', 'crystal', 'bush']) {
      const k = GATHER_KINDS.find((x) => x.id === id)!;
      expect(nodeTexture(k.frame).key, id).toBe('nodes2');
      if (k.emptyFrame !== undefined) expect(nodeTexture(k.emptyFrame).key).toBe('nodes2');
    }
    expect(nodeTexture(0).key).toBe('nodes'); // 나뭇가지는 그대로
  });
});

describe('월드 배율', () => {
  it('1600×900·1920×1080은 한 칸 64px, 1366×768 노트북은 48px (HUD 기준보다 크게)', () => {
    const z = (w: number, h: number) => pixelZoom(w, h, WORLD_VIEW.width, WORLD_VIEW.height);
    expect(z(1600, 900) * 16).toBe(64);
    expect(z(1920, 1080) * 16).toBe(64);
    expect(z(1366, 768) * 16).toBe(48);
    expect(z(1280, 720)).toBeGreaterThan(pixelZoom(1280, 720, 480, 270));
  });
});
