// 휴대폰 전체 화면 단추: 가로로 돌리면 브라우저 주소창·탭 줄 때문에 게임이 아주 작아짐 → 전체 화면으로.
// 전체 화면을 못 하는 브라우저(아이폰 Safari)는 "홈 화면에 추가"를 안내 (manifest: display fullscreen)
import { isTouchDevice } from './touch.ts';
import './fullscreen.css';

/** 홈 화면에 추가해서 앱처럼 열었는지 (이미 주소창이 없음) */
const standalone = () =>
  window.matchMedia?.('(display-mode: fullscreen), (display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** 잠깐 보이는 안내 (몇 초 뒤 사라짐) */
function notice(text: string) {
  const tip = Object.assign(document.createElement('div'), {
    className: 'fullscreen-tip',
    textContent: text,
  });
  document.body.append(tip);
  setTimeout(() => tip.remove(), 7000);
}

export function installFullscreenButton() {
  if (!isTouchDevice() || standalone()) return;
  const btn = Object.assign(document.createElement('button'), {
    type: 'button',
    className: 'fullscreen-open',
    textContent: '전체 화면',
  });
  const canFull = !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen;
  btn.addEventListener('click', () => {
    if (!canFull) {
      notice(
        '이 브라우저는 전체 화면을 못 해요. 공유(⬆) → "홈 화면에 추가"로 열면 주소창 없이 크게 보여요.',
      );
      return;
    }
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
      notice('전체 화면을 열지 못했어요. 브라우저 메뉴에서 "홈 화면에 추가"로 열어 보세요.');
    });
  });
  const sync = () => (btn.hidden = !!document.fullscreenElement);
  document.addEventListener('fullscreenchange', sync);
  sync();
  document.body.append(btn);
}
