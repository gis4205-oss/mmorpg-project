// UI 공통 모양(theme.css)과 도트 폰트 불러오기 — docs/ART_STYLE.md 3장
// Galmuri11 (SIL Open Font License 1.1, https://github.com/quiple/galmuri): 제목·버튼·숫자·HUD에 씀
import regularUrl from 'galmuri/dist/Galmuri11.woff2?url';
import boldUrl from 'galmuri/dist/Galmuri11-Bold.woff2?url';
import './theme.css';

export const PIXEL_FONT = 'Galmuri11';

/**
 * 도트 폰트를 불러옴. Phaser 글자(HUD)는 처음 그릴 때 폰트가 있어야 하므로 게임 시작 전에 기다림.
 * 느리거나 실패하면 시스템 글꼴로 그냥 시작 (최대 waitMs).
 */
export async function loadPixelFont(waitMs = 2500): Promise<boolean> {
  if (typeof FontFace === 'undefined') return false;
  const faces = [
    new FontFace(PIXEL_FONT, `url(${regularUrl}) format('woff2')`, { weight: '400' }),
    new FontFace(PIXEL_FONT, `url(${boldUrl}) format('woff2')`, { weight: '700' }),
  ];
  const load = Promise.all(
    faces.map(async (f) => {
      document.fonts.add(await f.load());
    }),
  ).then(
    () => true,
    () => false,
  );
  const timeout = new Promise<boolean>((r) => setTimeout(() => r(false), waitMs));
  return Promise.race([load, timeout]);
}
