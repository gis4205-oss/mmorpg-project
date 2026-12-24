import { defineConfig } from 'vitest/config';

// 시험마다 실제 서버를 띄워 주고받으므로, 여러 묶음을 함께 돌려 PC가 바쁠 때 기본 5초로는 모자람
export default defineConfig({
  test: { testTimeout: 20_000, hookTimeout: 30_000 },
});
