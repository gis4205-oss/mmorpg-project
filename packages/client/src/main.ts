import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.ts';

// 기준 해상도 480 × 270 (16px 타일 30 × 17칸), 화면에 맞춰 정수배로 확대 (docs/SPEC.md 3.1)
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 480,
  height: 270,
  backgroundColor: '#1b2430',
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene],
});
