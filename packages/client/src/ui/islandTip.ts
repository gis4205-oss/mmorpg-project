// 처음 내 섬에 들어올 때 (이 기기에서 한 번) 섬에서 할 수 있는 것을 알림으로. 자세한 것은 도움말(H) "내 섬"
import type Phaser from 'phaser';
import type { NoticeMessage } from '@mmo/shared';

const KEY = 'mmo.tip.island';

export function showIslandTipOnce(game: Phaser.Game) {
  try {
    if (localStorage.getItem(KEY) === '1') return;
    localStorage.setItem(KEY, '1');
  } catch {
    return;
  }
  setTimeout(() => {
    game.events.emit('notice', {
      text: '✦ 여기가 내 섬이에요! 꾸미기를 놓으면 섬 별점이 오르고, 친구 창(F)의 초대장·섬 구경으로 놀러 오게 할 수 있어요. 자세한 건 도움말(H) "내 섬"',
      kind: 'town',
    } satisfies NoticeMessage);
  }, 1500);
}
