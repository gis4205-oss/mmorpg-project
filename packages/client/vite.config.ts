import { defineConfig } from 'vite';
import { DEFAULT_CLIENT_PORT } from '@mmo/shared';

export default defineConfig({
  envDir: '../..',
  server: { port: DEFAULT_CLIENT_PORT, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
