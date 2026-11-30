// 입은 옷대로 캐릭터 스프라이트 시트·애니메이션을 만들어 둠 (옷 조합마다 한 번, 캐시)
// 텍스처 'outfit:<코드>': walk 16칸(4줄 × 4열) + act 8칸(4줄 × 2열) — art/character.ts의 drawOutfit
import type Phaser from 'phaser';
import { decodeOutfit, encodeOutfit, outfitFromLook } from '@mmo/shared';
import { drawOutfit, type PixelBuf } from './character.ts';

export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;
export type Dir = (typeof DIRECTIONS)[number];

/** 도구 쓰는 동작 길이 (ms). 이 동안은 서 있는 그림으로 덮지 않음 */
export const ACT_MS = 260;

const texKey = (code: string) => `outfit:${code}`;
export const walkKey = (code: string, dir: string) => `walk:${code}:${dir}`;
export const actKey = (code: string, dir: string) => `act:${code}:${dir}`;
/** 서 있는 그림 (walk 시트에서 그 방향 줄의 첫 칸) */
export const idle = (code: string, dir: Dir) => ({
  key: texKey(code),
  frame: DIRECTIONS.indexOf(dir) * 4,
});

/** 외형 번호의 기본 옷 코드 (옷 정보가 오기 전) */
export const lookCode = (look: number) => encodeOutfit(outfitFromLook(look));

/** walk 칸 0~15, act 칸 16~23 */
const ACT_BASE = 16;

/** 이 옷 조합의 텍스처·애니메이션을 준비하고 코드를 돌려줌 (깨진 코드면 외형 0) */
export function ensureOutfit(scene: Phaser.Scene, code: string): string {
  const outfit = decodeOutfit(code);
  const safe = outfit ? code : lookCode(0);
  const key = texKey(safe);
  if (scene.textures.exists(key)) return safe;
  const { walk, act } = drawOutfit(outfit ?? outfitFromLook(0));
  // 한 캔버스에 walk(64×64) 왼쪽, act(32×64) 오른쪽
  const tex = scene.textures.createCanvas(key, 96, 64);
  if (!tex) return safe;
  const put = (buf: PixelBuf, x: number) =>
    tex.context.putImageData(new ImageData(new Uint8ClampedArray(buf.data), buf.w, buf.h), x, 0);
  put(walk, 0);
  put(act, 64);
  tex.refresh();
  for (let i = 0; i < 16; i++) tex.add(i, 0, (i % 4) * 16, Math.floor(i / 4) * 16, 16, 16);
  for (let i = 0; i < 8; i++)
    tex.add(ACT_BASE + i, 0, 64 + (i % 2) * 16, Math.floor(i / 2) * 16, 16, 16);
  DIRECTIONS.forEach((dir, row) => {
    scene.anims.create({
      key: walkKey(safe, dir),
      frames: [0, 1, 2, 3].map((c) => ({ key, frame: row * 4 + c })),
      frameRate: 8,
      repeat: -1,
    });
    scene.anims.create({
      key: actKey(safe, dir),
      frames: [
        { key, frame: ACT_BASE + row * 2, duration: 110 },
        { key, frame: ACT_BASE + row * 2 + 1, duration: ACT_MS - 110 },
      ],
      repeat: 0,
    });
  });
  return safe;
}
