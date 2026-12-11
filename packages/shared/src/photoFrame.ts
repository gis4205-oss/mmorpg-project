// 방 사진 액자 (docs/GAME_DATA.md 21장): 목공방 가구 '사진 액자'(벽에 거는 2칸). P로 찍은 사진의 작은 판(24×16, 16색)을
// 내 집 액자 앞에서 E로 걺. 사진은 액자 이름표 칸(DecorRecord.label)에 글로 — "p:" + 칸마다 색 번호 16진수 한 글자(384자).
// 그림 파일을 올리지 않음 (색 번호만 — 손님도 같은 그림을 봄)
export const PHOTO_FRAME = 'photo_frame';
export const PHOTO_W = 24;
export const PHOTO_H = 16;

/** 사진 색 16가지 (게임 그림의 색에서 고름) */
export const PHOTO_PALETTE: readonly string[] = [
  '#1b2430', // 먹
  '#3a3a4a', // 짙은 회청
  '#6a4428', // 짙은 나무
  '#9a6a3c', // 나무
  '#d8b48a', // 모래
  '#f4eedd', // 크림
  '#3b713c', // 짙은 풀
  '#6aae5c', // 풀
  '#2a5a8a', // 깊은 물
  '#5aaad0', // 물
  '#a8d8f4', // 하늘
  '#d95b4b', // 빨강
  '#f4b6c8', // 분홍
  '#ffe38a', // 노랑
  '#8a8682', // 회색
  '#9a7ad8', // 보라 (밤)
];

const RGB = PHOTO_PALETTE.map((h) => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
]);

/** 가장 가까운 사진 색 번호 (눈에 맞게 초록을 무겁게) */
export function nearestPhotoColor(r: number, g: number, b: number): number {
  let best = 0;
  let bestD = Infinity;
  RGB.forEach(([pr, pg, pb], i) => {
    const d = 2 * (r - pr!) ** 2 + 4 * (g - pg!) ** 2 + 3 * (b - pb!) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

const PHOTO_RE = new RegExp(`^p:[0-9a-f]{${PHOTO_W * PHOTO_H}}$`);

/** 색 번호들(가로 24 × 세로 16, 왼쪽 위부터) → 액자 글 */
export function encodePhoto(colors: readonly number[]): string {
  if (colors.length !== PHOTO_W * PHOTO_H) throw new Error('사진 크기가 달라요');
  return `p:${colors.map((c) => (c & 15).toString(16)).join('')}`;
}

/** 액자 글 → 색 번호들 (모양이 다르면 null) */
export function decodePhoto(text: unknown): number[] | null {
  if (typeof text !== 'string' || !PHOTO_RE.test(text)) return null;
  return [...text.slice(2)].map((c) => parseInt(c, 16));
}

export const isPhoto = (text: unknown): text is string =>
  typeof text === 'string' && PHOTO_RE.test(text);

/**
 * 화면 픽셀(RGBA, 가로 w × 세로 h) → 작은 사진 색 번호들. 가운데를 3:2로 잘라 칸마다 평균 색 → 가장 가까운 사진 색
 */
export function photoFromPixels(data: ArrayLike<number>, w: number, h: number): number[] {
  const cropW = Math.min(w, Math.floor((h * PHOTO_W) / PHOTO_H));
  const cropH = Math.min(h, Math.floor((cropW * PHOTO_H) / PHOTO_W));
  const x0 = Math.floor((w - cropW) / 2);
  const y0 = Math.floor((h - cropH) / 2);
  const out: number[] = [];
  for (let cy = 0; cy < PHOTO_H; cy++)
    for (let cx = 0; cx < PHOTO_W; cx++) {
      const sx = x0 + Math.floor((cx * cropW) / PHOTO_W);
      const ex = x0 + Math.max(sx - x0 + 1, Math.floor(((cx + 1) * cropW) / PHOTO_W));
      const sy = y0 + Math.floor((cy * cropH) / PHOTO_H);
      const ey = y0 + Math.max(sy - y0 + 1, Math.floor(((cy + 1) * cropH) / PHOTO_H));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      // 큰 화면은 칸 안을 듬성듬성 (최대 8×8 점)
      const stepX = Math.max(1, Math.floor((ex - sx) / 8));
      const stepY = Math.max(1, Math.floor((ey - sy) / 8));
      for (let y = sy; y < ey; y += stepY)
        for (let x = sx; x < ex; x += stepX) {
          const i = (y * w + x) * 4;
          r += data[i]!;
          g += data[i + 1]!;
          b += data[i + 2]!;
          n++;
        }
      out.push(n ? nearestPhotoColor(r / n, g / n, b / n) : 0);
    }
  return out;
}

// ── 사진 모음 (docs/GAME_DATA.md 21장): 손님의 사진 ♥를 사진마다 쌓음 (PhotoHeart 표) ──
/** 사진마다 ♥를 쌓는 키 (같은 사진이면 액자를 옮기거나 밀어도 같음, 사진을 바꾸면 새로 0부터) */
export function photoKey(photo: string): string {
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < photo.length; i++) {
    const c = photo.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = (Math.imul(b, 33) + c) | 0;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** 방명록 사진 모음에 보이는 사진 수 */
export const PHOTO_ALBUM_MAX = 12;

export interface PhotoAlbumEntry {
  /** 액자 글 (encodePhoto) */
  photo: string;
  /** 이 사진이 받은 ♥ */
  hearts: number;
}

/** 위·왼쪽 차례 */
const byPlace = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  a.y - b.y || a.x - b.x;

/** 사진이 걸린 액자들 → 사진 모음 (같은 사진은 한 번, ♥ 많은 차례, 같으면 위·왼쪽 액자 차례, PHOTO_ALBUM_MAX장) */
export function photoAlbum(
  frames: readonly { x: number; y: number; label?: string }[],
  hearts: (key: string) => number,
): PhotoAlbumEntry[] {
  const seen = new Set<string>();
  const out: (PhotoAlbumEntry & { x: number; y: number })[] = [];
  for (const f of [...frames].sort(byPlace)) {
    if (!isPhoto(f.label)) continue;
    const key = photoKey(f.label);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ photo: f.label, hearts: hearts(key), x: f.x, y: f.y });
  }
  return out
    .sort((a, b) => b.hearts - a.hearts || byPlace(a, b))
    .slice(0, PHOTO_ALBUM_MAX)
    .map(({ photo, hearts: h }) => ({ photo, hearts: h }));
}

/** 리본을 다는 액자: ♥가 가장 많은(1 이상) 액자 하나 (같으면 위·왼쪽) */
export function ribbonFrame<T extends { x: number; y: number; hearts: number }>(
  frames: readonly T[],
): T | null {
  let best: T | null = null;
  for (const f of frames)
    if (
      f.hearts > 0 &&
      (!best || f.hearts > best.hearts || (f.hearts === best.hearts && byPlace(f, best) < 0))
    )
      best = f;
  return best;
}
