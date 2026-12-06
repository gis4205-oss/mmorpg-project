// 밤에 불 켜진 창문·문 유리 (바깥 맵의 집 타일 위에 겹침 — world/nightWindows.ts)
// 그림 자리는 scripts/gen-art.mjs의 T.WINDOW·T.DOOR와 맞춤 (유리 3~12 × 2~10, 창살 7~8열·6줄, 커튼 양쪽 두 줄)
import { PixelBuf } from './character.ts';

/** 따뜻한 불빛 유리 (위가 밝고 아래로 진한 주황) */
const LIT = { top: '#fff1b8', mid: '#ffdc84', low: '#ffc562' };
/** 불빛이 비치는 커튼 (뒤에서 밝음) */
const CURTAIN_LIT = { base: '#f4a983', tie: '#ffd1a1' };

/** 창문 타일 하나 (16×16): 유리 칸은 불빛, 커튼은 뒤에서 비친 색, 창살·창틀은 투명 (아래 그림이 보임) */
export function drawLitWindow(): PixelBuf {
  const p = new PixelBuf(16, 16);
  for (let y = 2; y <= 10; y++)
    for (let x = 3; x <= 12; x++) {
      if (x === 7 || x === 8 || y === 6) continue; // 창살
      if (x <= 4 || x >= 11) {
        p.set(x, y, y === 6 ? CURTAIN_LIT.tie : CURTAIN_LIT.base);
        continue;
      }
      p.set(x, y, y < 5 ? LIT.top : y < 9 ? LIT.mid : LIT.low);
    }
  return p;
}

/** 문의 작은 유리 (16×16 중 6~9 × 4~6만) */
export function drawLitDoorGlass(): PixelBuf {
  const p = new PixelBuf(16, 16);
  for (let y = 4; y <= 6; y++)
    for (let x = 6; x <= 9; x++) p.set(x, y, y === 4 ? LIT.top : LIT.mid);
  return p;
}
