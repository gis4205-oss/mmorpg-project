// 사진 액자 (shared photoFrame.ts): 액자 글(색 번호 384자)을 24×16 텍스처로 — 같은 사진은 한 번만 만듦
import Phaser from 'phaser';
import { PHOTO_H, PHOTO_PALETTE, PHOTO_W, decodePhoto } from '@mmo/shared';

/** 액자 그림(32×24, lib/furnitureArt.mjs photoFrame) 안에서 사진 왼쪽 위 */
export const PHOTO_AT = { x: 4, y: 3 } as const;
/** 액자 그림 크기 (furniture.png 48×48 칸의 아래 가운데에 놓임 — 이미지 원점은 칸 아래 가운데) */
export const PHOTO_FRAME_ART = { w: 32, h: 24 } as const;

/** 글 → 짧은 이름 (텍스처 키) */
function hash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** 텍스처마다 쓰는 액자 수 (0이 되면 지움 — 사진을 바꿀 때마다 쌓이지 않게) */
const uses = new Map<string, number>();

/** 액자 사진을 내릴 때 (photoTexture로 받은 키) */
export function releasePhoto(scene: Phaser.Scene, key: string) {
  const n = (uses.get(key) ?? 0) - 1;
  if (n > 0) return void uses.set(key, n);
  uses.delete(key);
  if (scene.textures.exists(key)) scene.textures.remove(key);
}

/** 사진 텍스처 키 (사진 글이 아니면 null). 다 쓰면 releasePhoto */
export function photoTexture(scene: Phaser.Scene, label: string | undefined): string | null {
  const colors = decodePhoto(label);
  if (!colors) return null;
  const key = `photo:${hash(label!)}`;
  uses.set(key, (uses.get(key) ?? 0) + 1);
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_W;
  canvas.height = PHOTO_H;
  const g = canvas.getContext('2d')!;
  colors.forEach((c, i) => {
    g.fillStyle = PHOTO_PALETTE[c]!;
    g.fillRect(i % PHOTO_W, Math.floor(i / PHOTO_W), 1, 1);
  });
  scene.textures.addCanvas(key, canvas)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}
