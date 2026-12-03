import Phaser from 'phaser';
import { PreloadScene } from './scenes/PreloadScene.ts';
import { WorldScene } from './scenes/WorldScene.ts';
import { HudScene } from './scenes/HudScene.ts';
import { authenticate, logout } from './ui/auth.ts';
import { SocialUI } from './ui/social.ts';
// 공통 UI 모양(색 토큰·도트 폰트·테두리)
import { loadPixelFont } from './ui/theme.ts';
import { audio } from './audio/engine.ts';
import { SettingsUI } from './ui/settings.ts';
import { helpPanel } from './ui/help.ts';
import { installFullscreenButton } from './ui/fullscreen.ts';
import { PasswordPanel } from './ui/password.ts';

// 도트 폰트는 로그인 화면과 함께 불러오고, 게임(Phaser 글자)은 폰트가 준비된 뒤 시작
const fontReady = loadPixelFont();

// 1) 로그인·캐릭터 만들기 (HTML 화면) → 2) 게임 시작
const session = await authenticate();
await fontReady;

const logoutButton = Object.assign(document.createElement('button'), {
  className: 'game-logout',
  textContent: '로그아웃',
  type: 'button',
});
logoutButton.addEventListener('click', logout);
document.body.append(logoutButton);

// 채팅·친구·거래 화면 (맵을 옮겨도 그대로)
const social = new SocialUI();

// 소리: 첫 클릭·키 입력 때 켜짐. 설정 창(소리 버튼, M = 끄기)
audio.install();
new SettingsUI(() => passwordPanel.open());
const passwordPanel = new PasswordPanel(session);
// 도움말 (H, 처음 접속한 기기에서는 저절로 한 번)
helpPanel().showOnce();
// 아이폰: 화면을 돌리거나 키보드가 닫히면 페이지가 밀린 채로 남아 누르는 위치가 어긋남 → 맨 위로 되돌림
const typing = () => {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
};
const unshift = () => {
  // 글을 쓰는 중에는 Safari가 입력 칸을 보이게 하려고 움직이는 것이니 그대로 둠
  if (typing()) return;
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
};
// 키보드 높이 (채팅 칸을 키보드 위로 올리는 데 씀, social.css --kb)
const keyboard = () => {
  const vv = window.visualViewport;
  const h = vv && typing() ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  document.documentElement.style.setProperty('--kb', `${Math.round(h)}px`);
  document.body.classList.toggle('typing', h > 0);
};
window.visualViewport?.addEventListener('resize', keyboard);
document.addEventListener('focusin', () => setTimeout(keyboard, 300));
document.addEventListener('focusout', () => setTimeout(keyboard, 50));
for (const ev of ['resize', 'orientationchange']) window.addEventListener(ev, unshift);
window.visualViewport?.addEventListener('resize', unshift);
window.visualViewport?.addEventListener('scroll', unshift);
document.addEventListener('focusout', () => setTimeout(unshift, 50));
// 휴대폰: 가로로 돌렸을 때 크게 보이도록 전체 화면 단추
installFullscreenButton();
// 화면 위 단추를 누르면 톡 (게임 화면 클릭은 제외)
document.addEventListener(
  'click',
  (e) => {
    if (e.target instanceof HTMLElement && e.target.closest('button')) audio.play('click');
  },
  { capture: true },
);

// 캔버스는 창 크기 그대로(RESIZE) 두고, 월드 카메라만 정수배 확대 → 창 크기를 바꿔도 픽셀이 선명함.
// 기준 해상도 480 × 270 (16px 타일 30 × 17칸), docs/SPEC.md 3.1
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1b2430',
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.RESIZE },
  // 120·144Hz 화면에서도 60번만 그림: 움직임은 50ms 고정 틱 + 보간이라 더 그려도 달라지지 않고 배터리만 씀
  fps: { limit: 60 },
  // 순서 = 그리는 순서. HUD가 맨 위
  scene: [PreloadScene, WorldScene, HudScene],
  callbacks: {
    preBoot: (g) => {
      g.registry.set('session', session);
      g.registry.set('social', social);
    },
  },
});

// 화면을 돌린 뒤 게임 화면 크기가 세로 그대로 남는 문제 (아이폰: 캐릭터가 아래 툴바에 가려짐, 잠금을 풀면
// 그제야 맞춰짐). Phaser가 바뀐 크기를 놓칠 때가 있어서, 돌리거나 크기가 바뀌면 몇 번 나눠서 직접 맞춤
const fitGame = () => {
  const parent = document.getElementById('game');
  if (!parent) return;
  const r = parent.getBoundingClientRect();
  if (
    Math.round(r.width) !== Math.round(game.scale.width) ||
    Math.round(r.height) !== Math.round(game.scale.height)
  )
    game.scale.refresh();
};
const fitSoon = () => {
  for (const ms of [0, 150, 400, 1000]) setTimeout(fitGame, ms);
};
for (const ev of ['resize', 'orientationchange']) window.addEventListener(ev, fitSoon);
window.visualViewport?.addEventListener('resize', fitSoon);
screen.orientation?.addEventListener?.('change', fitSoon);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) fitSoon();
});
// 혹시 이벤트가 오지 않아도 1초마다 한 번 확인 (가벼움: 크기 비교만)
setInterval(fitGame, 1000);

// HTML 입력칸(채팅·친구 이름·거래 개수)에 글을 쓰는 동안은 게임 키(이동·도구)를 멈춤
const isField = (el: EventTarget | null) =>
  el instanceof HTMLElement && !!el.closest('input, textarea, select');
const setTyping = (typing: boolean) => {
  for (const scene of game.scene.getScenes(true)) {
    const kb = scene.input.keyboard;
    if (!kb) continue;
    kb.enabled = !typing;
    if (typing) kb.disableGlobalCapture();
    else {
      kb.enableGlobalCapture();
      kb.resetKeys();
    }
  }
};
document.addEventListener('focusin', (e) => {
  if (isField(e.target)) setTyping(true);
});
document.addEventListener('focusout', (e) => {
  if (isField(e.target) && !isField(e.relatedTarget)) setTyping(false);
});

// 개발 중 브라우저 콘솔에서 상태를 확인할 수 있게 (빌드에는 포함 안 됨)
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, { __game: game, __audio: audio });
