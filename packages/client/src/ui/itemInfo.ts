// 아이템 설명 (무엇인지·어디에 쓰는지·어디서 얻는지): 가방 아래 카드, 툴바·잡화점·상자의 말풍선.
// PC는 마우스를 잠깐 올리면, 휴대폰은 길게 누르면 말풍선
import { GRADE_LABEL, gradeOf, itemById, itemKindLabel, itemSources, itemUses } from '@mmo/shared';
import { itemIcon } from './inventory.ts';
import { isTouchDevice } from './touch.ts';
import { fitInSafeArea, safeInsets } from './safeArea.ts';

/** 설명 카드 내용 (inv-info 모양) */
export function itemInfoNodes(itemId: string, quantity = 1, hint?: string): HTMLElement[] {
  const def = itemById(itemId);
  if (!def) return [];
  const grade = gradeOf(def.id);
  const head = document.createElement('div');
  head.className = 'inv-info-head';
  head.append(itemIcon(def.id));
  const name = document.createElement('strong');
  name.textContent = `${def.name}${quantity > 1 ? ` ×${quantity}` : ''}`;
  if (grade !== 'common') name.dataset.grade = grade;
  const kind = document.createElement('span');
  kind.className = 'inv-info-kind';
  kind.textContent = `${itemKindLabel(def)}${grade !== 'common' ? ` · ${GRADE_LABEL[grade]}` : ''}`;
  head.append(name, kind);
  const list = (title: string, lines: string[]) => {
    if (!lines.length) return [];
    const h = document.createElement('div');
    h.className = 'inv-info-sub';
    h.textContent = title;
    const ul = document.createElement('ul');
    for (const line of lines) {
      const li = document.createElement('li');
      li.textContent = line;
      ul.append(li);
    }
    return [h, ul];
  };
  const out: HTMLElement[] = [
    head,
    ...list('어디에 쓰나요', itemUses(def.id)),
    ...list('어디서 얻나요', itemSources(def.id).slice(0, 4)),
  ];
  if (hint) {
    const h = document.createElement('div');
    h.className = 'inv-info-hint';
    h.textContent = hint;
    out.push(h);
  }
  return out;
}

let tip: HTMLElement | null = null;
let showTimer: ReturnType<typeof setTimeout> | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;

function tipEl() {
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'inv-info item-tip';
    tip.hidden = true;
    document.body.append(tip);
  }
  return tip;
}

function hideTip() {
  if (showTimer) clearTimeout(showTimer);
  if (hideTimer) clearTimeout(hideTimer);
  showTimer = hideTimer = null;
  if (tip) tip.hidden = true;
}

function showTip(anchor: HTMLElement, itemId: string, quantity: number) {
  const nodes = itemInfoNodes(itemId, quantity);
  if (!nodes.length || !anchor.isConnected) return;
  const t = tipEl();
  t.replaceChildren(...nodes);
  t.hidden = false;
  // 칸 위쪽에, 모자라면 아래에 (화면 밖·노치·홈 막대 자리로 나가지 않게)
  const r = anchor.getBoundingClientRect();
  const w = t.offsetWidth;
  const h = t.offsetHeight;
  const safe = safeInsets();
  const above = r.top - h - 6 >= 8 + safe.top;
  const pos = fitInSafeArea(
    r.left + r.width / 2 - w / 2,
    above ? r.top - h - 6 : r.bottom + 6,
    w,
    h,
    { width: window.innerWidth, height: window.innerHeight },
    safe,
  );
  t.style.left = `${pos.left}px`;
  t.style.top = `${pos.top}px`;
}

/**
 * 이 칸·줄에 아이템 말풍선을 붙임. item()은 그때의 아이템 (없으면 말풍선 없음).
 * PC: 0.35초 올려 두면, 휴대폰: 0.45초 길게 누르면 (손을 떼고 3초 뒤 닫힘)
 */
export function attachItemTip(
  el: HTMLElement,
  item: () => { itemId: string; quantity?: number } | null | undefined,
) {
  const open = () => {
    const it = item();
    if (it) showTip(el, it.itemId, it.quantity ?? 1);
  };
  if (isTouchDevice()) {
    el.addEventListener('touchstart', () => {
      hideTip();
      showTimer = setTimeout(open, 450);
    });
    const end = () => {
      if (showTimer) clearTimeout(showTimer);
      showTimer = null;
      if (tip && !tip.hidden) hideTimer = setTimeout(hideTip, 3000);
    };
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('touchmove', end);
  } else {
    el.addEventListener('mouseenter', () => {
      hideTip();
      showTimer = setTimeout(open, 350);
    });
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('mousedown', hideTip);
  }
}
