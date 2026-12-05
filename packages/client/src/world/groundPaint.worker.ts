// 땅 칠하기 워커: 맵 픽셀 계산(groundPaint.ts의 paintGround)을 메인 스레드 밖에서 — 맵에 들어갈 때 화면이 멈추지 않게
import type { TiledMap } from '@mmo/shared';
import { paintGround } from './groundPaint.ts';

self.onmessage = (e: MessageEvent<{ id: number; map: TiledMap; tileSize: number }>) => {
  const { id, map, tileSize } = e.data;
  try {
    const paint = paintGround(map, tileSize);
    // 큰 배열은 복사하지 않고 넘김
    self.postMessage({ id, paint }, { transfer: [paint.rgba.buffer, paint.kinds.buffer] });
  } catch {
    self.postMessage({ id, paint: null });
  }
};
