// 가구 칠 (shared furniturePaint.ts): furniture.png를 색 바꾼 판을 처음 쓸 때 한 번 만들어 둠.
// 나뭇결·그림자 밝기는 그대로 두고 색만 바꿈 (투명한 칸은 그대로)
import Phaser from 'phaser';

/** 칠마다 [r, g, b] → [r, g, b] (0~255). 0번(본래 색)은 그대로 */
export function paintPixel(
  paint: number,
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  const lum = 0.3 * r + 0.59 * g + 0.11 * b;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  // 밝기를 그대로 두고 색을 입힘 (본래 색을 조금 남겨 결이 보이게)
  const tint = (tr: number, tg: number, tb: number, keep: number) =>
    [
      clamp(lum * tr * (1 - keep) + r * keep),
      clamp(lum * tg * (1 - keep) + g * keep),
      clamp(lum * tb * (1 - keep) + b * keep),
    ] as [number, number, number];
  switch (paint) {
    case 1: // 호두나무: 짙고 따뜻하게
      return [clamp(r * 0.72), clamp(g * 0.58), clamp(b * 0.5)];
    case 2: // 자작나무: 밝은 크림빛으로
      return [
        clamp(r + (246 - r) * 0.42),
        clamp(g + (236 - g) * 0.42),
        clamp(b + (214 - b) * 0.42),
      ];
    case 3: // 하늘빛 칠
      return tint(0.82, 1.02, 1.28, 0.2);
    case 4: // 벚꽃빛 칠
      return tint(1.24, 0.9, 0.98, 0.2);
    case 5: // 이끼빛 칠
      return tint(0.86, 1.12, 0.74, 0.2);
    case 6: // 먹색 칠: 어둡고 살짝 푸른 잿빛
      return tint(0.5, 0.53, 0.6, 0.12);
    case 7: // 노을빛 칠
      return tint(1.3, 0.92, 0.66, 0.2);
    default:
      return [r, g, b];
  }
}

/** 칠한 furniture 판의 텍스처 키 (없으면 만듦). 0이면 본래 'furniture' */
export function paintedFurniture(scene: Phaser.Scene, paint: number): string {
  if (!paint) return 'furniture';
  const key = `furniture~p${paint}`;
  if (scene.textures.exists(key)) return key;
  const base = scene.textures.get('furniture');
  const src = base.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const canvas = document.createElement('canvas');
  canvas.width = src.width;
  canvas.height = src.height;
  const g = canvas.getContext('2d')!;
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  for (let i = 0; i < px.length; i += 4) {
    // 반투명 그림자(검정)는 그대로
    if (px[i + 3] === 0 || (px[i] === 0 && px[i + 1] === 0 && px[i + 2] === 0)) continue;
    const [r, gg, b] = paintPixel(paint, px[i]!, px[i + 1]!, px[i + 2]!);
    px[i] = r;
    px[i + 1] = gg;
    px[i + 2] = b;
  }
  g.putImageData(img, 0, 0);
  const tex = scene.textures.addCanvas(key, canvas)!;
  // 본래 판과 같은 번호의 칸 (48×48)
  for (const name of base.getFrameNames()) {
    const f = base.get(name);
    tex.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
  }
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}
