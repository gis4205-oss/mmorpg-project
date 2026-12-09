// 섬 고르기 (캐릭터 만들기·잡화점 섬 이사): 후보 ISLAND_CHOICES개(작은 지도 + 섬 이름), 다시 뽑기 ISLAND_REROLLS번
import {
  ISLAND_MOODS,
  ISLAND_MOVE_PRICE,
  ISLAND_REROLLS,
  islandChoices,
  islandLayout,
} from '@mmo/shared';
import { islandPreview } from './islandPreview.ts';
import './auth.css';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/**
 * 섬 고르기: 후보 ISLAND_CHOICES개(작은 지도 + 섬 이름), 다시 뽑기 ISLAND_REROLLS번.
 * submit이 오류 문구를 돌려주면 화면에 보여 줌
 */
export function islandPicker(opts: {
  back: () => void;
  submit: (seed: string) => Promise<string | null>;
  /** 뒤로 버튼 글 (기본 "뒤로") */
  backLabel?: string;
  /** 안내 글 */
  hint?: string;
  /** 출발 버튼 글: 섬 이름 → 글 (기본 "OO으로 출발") */
  goLabel?: (islandName: string) => string;
}) {
  let seeds = islandChoices();
  let chosen = 0;
  let rerolls = ISLAND_REROLLS;

  const hint = el('p', {
    className: 'auth-hint',
    textContent:
      opts.hint ??
      `잘 골라 주세요. 나중에 바꾸려면 마을 상점 목공방에서 섬 이사(${ISLAND_MOVE_PRICE.toLocaleString('ko-KR')}G, 농장을 비운 뒤)를 해야 해요. 마을·숲·바다는 모두 함께 써요.`,
  });
  const grid = el('div', { className: 'auth-islands', role: 'radiogroup' });
  grid.setAttribute('aria-label', '섬 후보');
  const reroll = el('button', { type: 'button', className: 'auth-secondary' });
  const back = el('button', {
    type: 'button',
    className: 'auth-secondary',
    textContent: opts.backLabel ?? '뒤로',
  });
  const error = el('p', { className: 'auth-error', role: 'alert' });
  const go = el('button', { type: 'submit', className: 'auth-primary' });
  const root = el('form', {}, [
    hint,
    grid,
    el('div', { className: 'auth-row' }, [back, reroll]),
    error,
    go,
  ]);

  const cards: HTMLButtonElement[] = [];
  const select = (i: number) => {
    chosen = i;
    cards.forEach((c, j) => {
      c.setAttribute('aria-checked', String(j === i));
      c.tabIndex = j === i ? 0 : -1;
    });
    const name = islandLayout(seeds[i]).name;
    go.textContent = opts.goLabel ? opts.goLabel(name) : `${name}으로 출발`;
  };
  const draw = () => {
    grid.replaceChildren();
    cards.length = 0;
    seeds.forEach((seed, i) => {
      const layout = islandLayout(seed);
      const pic = islandPreview(layout.map, 3);
      pic.className = 'auth-island-map';
      const card = el('button', { type: 'button', className: 'auth-island' }, [
        pic,
        el('strong', { textContent: layout.name }),
        el('span', { textContent: ISLAND_MOODS[layout.mood].desc }),
      ]);
      card.setAttribute('role', 'radio');
      card.addEventListener('click', () => select(i));
      // 방향키로 후보 옮기기 (2열)
      card.addEventListener('keydown', (e) => {
        const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 } as const)[
          e.key as 'ArrowRight'
        ] as number | undefined;
        if (step === undefined) return;
        e.preventDefault();
        const n = (i + step + seeds.length) % seeds.length;
        select(n);
        cards[n]!.focus();
      });
      cards.push(card);
      grid.append(card);
    });
    select(0);
    reroll.textContent = `다시 뽑기 ${rerolls}/${ISLAND_REROLLS}`;
    reroll.setAttribute('aria-label', `다시 뽑기, ${rerolls}번 남음`);
    reroll.disabled = rerolls <= 0;
  };
  draw();

  reroll.addEventListener('click', () => {
    if (rerolls <= 0) return;
    rerolls--;
    seeds = islandChoices();
    error.textContent = '';
    draw();
    cards[0]!.focus();
  });
  back.addEventListener('click', opts.back);
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    go.disabled = true;
    error.textContent = '';
    try {
      const msg = await opts.submit(seeds[chosen]!);
      if (msg) error.textContent = msg;
    } finally {
      go.disabled = false;
    }
  });

  return { root, focus: () => cards[chosen]?.focus() };
}
