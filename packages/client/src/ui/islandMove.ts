// 섬 이사 창 (잡화점 "집 고치기" 탭): 새 섬 후보 중 하나를 고름. 골드·조건 확인은 서버가 하고 결과는 알림으로
import { ISLAND_MOVE_PRICE } from '@mmo/shared';
import { islandPicker } from './islandPicker.ts';
import { registerPanel } from './panelStack.ts';

let open: HTMLElement | null = null;

/** 섬 고르기 창을 띄움. 고르면 pick(seed) 하고 닫음 */
export function openIslandMove(pick: (seed: string) => void) {
  if (open) return;
  const root = document.createElement('div');
  root.className = 'auth-screen island-move';
  const panel = document.createElement('div');
  panel.className = 'auth-panel auth-panel-wide';
  const title = document.createElement('h1');
  title.textContent = '섬 이사';
  let offPanel = () => {};
  const close = () => {
    offPanel();
    root.remove();
    open = null;
  };
  const picker = islandPicker({
    back: close,
    backLabel: '닫기',
    hint: `${ISLAND_MOVE_PRICE.toLocaleString('ko-KR')}G. 농장에 놓은 꾸미기·보관 상자와 밭의 작물·스프링클러를 먼저 모두 치워야 해요 (갈아 둔 흙은 사라져요). 집 안은 그대로예요.`,
    goLabel: (name) => `${name}으로 이사 (${ISLAND_MOVE_PRICE.toLocaleString('ko-KR')}G)`,
    submit: async (seed) => {
      pick(seed);
      close();
      return null;
    },
  });
  // 창이 떠 있는 동안 게임 키가 먹지 않게. Esc는 다른 창처럼 맨 위 창 닫기로 (panelStack)
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') e.stopPropagation();
  });
  panel.append(title, picker.root);
  root.append(panel);
  document.body.append(root);
  offPanel = registerPanel(root, close);
  open = root;
  picker.focus();
}
