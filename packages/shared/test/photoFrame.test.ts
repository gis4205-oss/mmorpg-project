import { describe, expect, it } from 'vitest';
import {
  PHOTO_H,
  PHOTO_PALETTE,
  PHOTO_W,
  cleanDecorLabel,
  decodePhoto,
  encodePhoto,
  isPhoto,
  nearestPhotoColor,
  photoFromPixels,
  photoAlbum,
  photoKey,
  ribbonFrame,
  PHOTO_ALBUM_MAX,
} from '../src/index.ts';

const hex = (h: string) => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

describe('사진 액자', () => {
  it('색 번호 ↔ 액자 글 (384자 16진수), 모양이 다르면 null', () => {
    const colors = Array.from({ length: PHOTO_W * PHOTO_H }, (_, i) => (i * 7) % 16);
    const text = encodePhoto(colors);
    expect(text).toHaveLength(2 + PHOTO_W * PHOTO_H);
    expect(decodePhoto(text)).toEqual(colors);
    expect(isPhoto(text)).toBe(true);
    expect(decodePhoto(text.slice(0, -1))).toBeNull();
    expect(decodePhoto(text.replace('p:', 'q:'))).toBeNull();
    expect(decodePhoto(`${text.slice(0, -1)}G`)).toBeNull();
    expect(decodePhoto(`${text}0`)).toBeNull();
    expect(decodePhoto(42)).toBeNull();
    expect(() => encodePhoto([1, 2, 3])).toThrow();
  });

  it('사진 액자 이름표 칸은 사진 글만 (다른 가구 글은 그대로 규칙)', () => {
    const text = encodePhoto(Array.from({ length: PHOTO_W * PHOTO_H }, () => 3));
    expect(cleanDecorLabel('photo_frame', text)).toBe(text);
    expect(cleanDecorLabel('photo_frame', 'hello')).toBe('');
    expect(cleanDecorLabel('chest', text)).not.toBe(text);
  });

  it('가장 가까운 사진 색: 팔레트 색은 자기 자신', () => {
    PHOTO_PALETTE.forEach((h, i) => {
      const [r, g, b] = hex(h);
      expect(nearestPhotoColor(r!, g!, b!)).toBe(i);
    });
  });

  it('화면 → 작은 사진: 가운데를 3:2로 잘라 칸마다 색 (왼쪽 빨강·오른쪽 하늘)', () => {
    // 4:3 화면 (위아래가 잘림): 왼쪽 절반 빨강, 오른쪽 절반 하늘
    const w = 96;
    const h = 72;
    const data = new Uint8ClampedArray(w * h * 4);
    const red = hex('#d95b4b');
    const sky = hex('#a8d8f4');
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const c = x < w / 2 ? red : sky;
        data.set([c[0]!, c[1]!, c[2]!, 255], (y * w + x) * 4);
      }
    const photo = photoFromPixels(data, w, h);
    expect(photo).toHaveLength(PHOTO_W * PHOTO_H);
    expect(photo[0]).toBe(11);
    expect(photo[PHOTO_W - 1]).toBe(10);
    expect(photo[(PHOTO_H - 1) * PHOTO_W + 3]).toBe(11);
    // 작은 화면도 칸마다 점이 하나는 있음
    expect(photoFromPixels(new Uint8ClampedArray(10 * 10 * 4), 10, 10)).toHaveLength(
      PHOTO_W * PHOTO_H,
    );
  });
});

describe('사진 모음', () => {
  const pic = (c: number) => encodePhoto(Array.from({ length: PHOTO_W * PHOTO_H }, () => c));
  it('같은 사진은 같은 키, 다른 사진은 다른 키', () => {
    expect(photoKey(pic(1))).toBe(photoKey(pic(1)));
    expect(photoKey(pic(1))).not.toBe(photoKey(pic(2)));
  });
  it('♥ 많은 차례, 같은 사진은 한 번, 빈 액자는 뺌, 최대 PHOTO_ALBUM_MAX장', () => {
    const hearts: Record<string, number> = { [photoKey(pic(2))]: 3, [photoKey(pic(3))]: 1 };
    const album = photoAlbum(
      [
        { x: 1, y: 1, label: pic(1) },
        { x: 5, y: 1, label: pic(2) },
        { x: 9, y: 1, label: pic(2) },
        { x: 3, y: 4, label: pic(3) },
        { x: 7, y: 4, label: '' },
      ],
      (k) => hearts[k] ?? 0,
    );
    expect(album).toEqual([
      { photo: pic(2), hearts: 3 },
      { photo: pic(3), hearts: 1 },
      { photo: pic(1), hearts: 0 },
    ]);
    const many = Array.from({ length: 20 }, (_, i) => ({ x: i, y: 0, label: pic(i % 16) }));
    expect(photoAlbum(many, () => 0).length).toBeLessThanOrEqual(PHOTO_ALBUM_MAX);
  });
  it('리본은 ♥ 1 이상 중 가장 많은 액자 하나 (같으면 위·왼쪽)', () => {
    expect(ribbonFrame([{ x: 1, y: 1, hearts: 0 }])).toBeNull();
    expect(
      ribbonFrame([
        { x: 5, y: 2, hearts: 2 },
        { x: 1, y: 2, hearts: 2 },
        { x: 9, y: 1, hearts: 1 },
      ]),
    ).toEqual({ x: 1, y: 2, hearts: 2 });
  });
});
