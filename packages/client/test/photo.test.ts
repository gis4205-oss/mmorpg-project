// 사진 찍기 (ui/photo.ts): 파일 이름과 오른쪽 아래 도장 글
import { describe, expect, it } from 'vitest';
import { photoFileName, stampText } from '../src/ui/photoText.ts';

describe('사진 찍기', () => {
  it('파일 이름: meadow-날짜-시각.png (두 자리로 채움)', () => {
    expect(photoFileName(new Date(2026, 11, 4, 9, 5, 7))).toBe('meadow-20261204-090507.png');
  });

  it('도장: HUD 첫 두 줄(장소, 게임 날짜·날씨)만', () => {
    expect(stampText('마을 광장\n4년차 가을 20일 23:14 · 비\n서버 연결됨 · 이 맵에 2명')).toBe(
      '마을 광장 · 4년차 가을 20일 23:14 · 비',
    );
    expect(stampText('새내기의 농장')).toBe('새내기의 농장');
  });
});
