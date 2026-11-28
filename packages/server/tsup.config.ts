import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  clean: true,
  sourcemap: true,
  // 워크스페이스 패키지(@mmo/shared)는 TS 소스 그대로라서 번들에 포함
  noExternal: [/^@mmo\//],
});
