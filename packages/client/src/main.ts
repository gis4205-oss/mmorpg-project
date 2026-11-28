import Phaser from 'phaser';
import { PreloadScene } from './scenes/PreloadScene.ts';
import { WorldScene } from './scenes/WorldScene.ts';
import { HudScene } from './scenes/HudScene.ts';

// 캔버스는 창 크기 그대로(RESIZE) 두고, 월드 카메라만 정수배 확대 → 창 크기를 바꿔도 픽셀이 선명함.
// 기준 해상도 480 × 270 (16px 타일 30 × 17칸), docs/SPEC.md 3.1
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1b2430',
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.RESIZE },
  physics: { default: 'arcade', arcade: { debug: false } },
  // 순서 = 그리는 순서. HUD가 맨 위
  scene: [PreloadScene, WorldScene, HudScene],
});

// 개발 중 브라우저 콘솔에서 상태를 확인할 수 있게 (빌드에는 포함 안 됨)
if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
