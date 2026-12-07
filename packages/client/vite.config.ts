import { defineConfig } from 'vite';
import { DEFAULT_CLIENT_PORT } from '@mmo/shared';

export default defineConfig({
  envDir: '../..',
  server: { port: DEFAULT_CLIENT_PORT, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    // 브라우저로 내려가는 라이브러리(Phaser·Colyseus 등)의 저작권 고지를 함께 배포 (assets/CREDITS.md)
    license: { fileName: 'licenses/third-party.md' },
  },
});
