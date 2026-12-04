// 사진 찍기(ui/photo.ts)의 글: 파일 이름·도장 (Phaser 없이 테스트하려고 따로)

/** 파일 이름: meadow-20261204-153012.png (이 기기 시각) */
export function photoFileName(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `meadow-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`;
}

/** 도장 글: HUD 첫 두 줄(장소, 게임 날짜·날씨) */
export function stampText(hudText: string): string {
  return hudText.split('\n').slice(0, 2).filter(Boolean).join(' · ');
}
