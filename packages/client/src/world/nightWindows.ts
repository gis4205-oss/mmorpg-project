// 밤 창문: 바깥 맵은 집 창문·문 유리에 불이 켜지고, 집 안은 창밖이 밤하늘로 (그림만).
// 진하기는 ambience.ts lightLevel (해 질 녘부터 켜지고 해 뜰 무렵 꺼짐). 어둠에 뚫리는 불빛 자리는 mapDressing.ts mapLights
import type Phaser from 'phaser';
import { mapLayer, TILE, type TiledMap } from '@mmo/shared';
import { drawNightGlass } from '../art/houseArt.ts';
import { drawLitDoorGlass, drawLitWindow } from '../art/nightWindowArt.ts';
import { houseWallLayout } from './housePaint.ts';

/** 바닥·장식 그림(깊이 0)과 집 벽 그림(0.05) 바로 위, 사람·가구(깊이 = 발 y)보다 아래 */
const DEPTH = 0.06;

export interface WindowSpot {
  x: number;
  y: number;
  key: 'lit-window' | 'lit-door' | 'night-glass';
}

/** 그 맵에서 밤에 바뀌는 창문 자리 (월드 px, 그림 왼쪽 위) */
export function windowSpots(map: TiledMap, mapId: string, tile: number): WindowSpot[] {
  if (mapId === 'house' || mapId === 'shops') {
    const { windows, row } = houseWallLayout(map);
    return windows.map((c) => ({ x: c * tile, y: row * tile, key: 'night-glass' }));
  }
  const decor = mapLayer(map, 'decor').data ?? [];
  const out: WindowSpot[] = [];
  decor.forEach((gid, i) => {
    const key = gid === TILE.WINDOW ? 'lit-window' : gid === TILE.DOOR ? 'lit-door' : null;
    if (key) out.push({ x: (i % map.width) * tile, y: Math.floor(i / map.width) * tile, key });
  });
  return out;
}

export class NightWindows {
  private images: Phaser.GameObjects.Image[] = [];
  /** 지금 보이는 진하기 (1/20 단위, 바뀔 때만 일함) */
  private shown = -1;

  constructor(scene: Phaser.Scene, spots: WindowSpot[]) {
    for (const s of spots) {
      ensureTexture(scene, s.key);
      this.images.push(
        scene.add.image(s.x, s.y, s.key).setOrigin(0, 0).setDepth(DEPTH).setVisible(false),
      );
    }
  }

  /** level 0~1 (매 프레임 불러도 됨) */
  update(level: number) {
    const q = Math.round(Math.max(0, Math.min(1, level)) * 20);
    if (q === this.shown) return;
    this.shown = q;
    for (const img of this.images) img.setAlpha(q / 20).setVisible(q > 0);
  }
}

function ensureTexture(scene: Phaser.Scene, key: WindowSpot['key']) {
  if (scene.textures.exists(key)) return;
  const buf =
    key === 'lit-window'
      ? drawLitWindow()
      : key === 'lit-door'
        ? drawLitDoorGlass()
        : drawNightGlass();
  const tex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!tex) return;
  tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), 0, 0);
  tex.refresh();
}
