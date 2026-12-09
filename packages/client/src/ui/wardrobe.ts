// 옷장 창 (O): 산 옷을 골라 입기, 머리 모양·색은 자유. 실제 판정은 서버 (shared/src/outfit.ts)
import {
  HAIR_COLORS,
  HAIR_STYLES,
  HAIR_STYLE_LABEL,
  decodeOutfit,
  encodeOutfit,
  outfitItemById,
  type HairColor,
  type Outfit,
  type OutfitItem,
  type WardrobeMessage,
} from '@mmo/shared';
import { CHAR_H, CHAR_W, drawOutfit } from '../art/character.ts';
import { outfitIcon } from '../art/outfitIcons.ts';
import './wardrobe.css';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';

/** 옷 한 벌 미리보기: 아래·왼쪽·오른쪽·위를 보고 서 있는 모습 (가로로 네 칸, 칸마다 16×32) */
export function outfitPreview(o: Outfit, canvas = document.createElement('canvas')) {
  const { walk } = drawOutfit(o);
  canvas.width = CHAR_W * 4;
  canvas.height = CHAR_H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = new ImageData(new Uint8ClampedArray(walk.data), walk.w, walk.h);
    const tmp = document.createElement('canvas');
    tmp.width = walk.w;
    tmp.height = walk.h;
    tmp.getContext('2d')?.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // 각 방향 줄의 첫 칸(서 있는 그림)
    for (let row = 0; row < 4; row++)
      ctx.drawImage(tmp, 0, row * CHAR_H, CHAR_W, CHAR_H, row * CHAR_W, 0, CHAR_W, CHAR_H);
  }
  return canvas;
}

/** 색 견본 (머리 색) */
export function swatch(color: string) {
  const s = document.createElement('span');
  s.className = 'outfit-swatch';
  s.style.background = color;
  return s;
}

export class WardrobePanel {
  private root: HTMLElement;
  private state: WardrobeMessage | null = null;
  /** 고르는 중인 옷 (입기 전) */
  private draft: Outfit | null = null;

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(private wear: (code: string) => void) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel wardrobe-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    document.body.append(this.root);
  }

  get open() {
    return !this.root.hidden;
  }

  set(state: WardrobeMessage) {
    this.state = state;
    // 입은 옷이 바뀌었으면(입기 성공 등) 고르던 것을 새 옷으로
    this.draft = decodeOutfit(state.outfit);
    if (this.open) this.render();
  }

  toggle(open = this.root.hidden) {
    this.root.hidden = !open;
    if (open) {
      this.draft = this.state ? decodeOutfit(this.state.outfit) : null;
      this.render();
    }
  }

  close() {
    this.toggle(false);
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = el('div', 'trade-head');
    const x = btn(keyHint('닫기', 'O'), () => this.close());
    head.append(el('strong', '', '옷장'), x);
    r.append(head);
    const o = this.draft;
    if (!this.state || !o) {
      r.append(el('div', 'trade-empty', '옷장을 불러오는 중이에요…'));
      return;
    }
    const preview = outfitPreview(o);
    preview.className = 'wardrobe-preview';
    r.append(preview);

    const pick = (next: Partial<Outfit>) => {
      this.draft = { ...o, ...next };
      this.render();
    };
    const owned = this.state.owned.map(outfitItemById).filter((i): i is OutfitItem => !!i);

    r.append(section('머리 모양 (무료)'));
    r.append(
      options(
        HAIR_STYLES.map((h) => ({
          label: HAIR_STYLE_LABEL[h],
          on: o.hair === h,
          act: () => pick({ hair: h }),
        })),
      ),
    );
    r.append(section('머리 색 (무료)'));
    r.append(
      options(
        (Object.keys(HAIR_COLORS) as HairColor[]).map((c) => ({
          label: HAIR_COLORS[c].name,
          color: HAIR_COLORS[c].base,
          on: o.hairColor === c,
          act: () => pick({ hairColor: c }),
        })),
      ),
    );
    const slotOptions = (slot: OutfitItem['slot']) =>
      owned
        .filter((i) => i.slot === slot)
        .map((i) => ({
          label: i.name,
          item: i,
          on:
            slot === 'top'
              ? o.top === i.kind && o.topColor === i.color
              : slot === 'bottom'
                ? o.bottom === i.kind && o.bottomColor === i.color
                : o.hat === i.kind && o.hatColor === i.color,
          act: () =>
            pick(
              slot === 'top'
                ? { top: i.kind as Outfit['top'], topColor: i.color }
                : slot === 'bottom'
                  ? { bottom: i.kind as Outfit['bottom'], bottomColor: i.color }
                  : { hat: i.kind as Outfit['hat'], hatColor: i.color },
            ),
        }));
    r.append(section('모자'));
    r.append(
      options([
        { label: '안 씀', on: o.hat === 'none', act: () => pick({ hat: 'none' }) },
        ...slotOptions('hat'),
      ]),
    );
    r.append(section('윗옷'));
    r.append(options(slotOptions('top')));
    r.append(section('아래옷'));
    r.append(options(slotOptions('bottom')));

    const code = encodeOutfit(o);
    const same = code === this.state.outfit;
    const acts = el('div', 'wardrobe-actions');
    acts.append(
      btn('처음대로', () => this.toggle(true), same),
      btn('입기', () => this.wear(code), same),
    );
    r.append(acts);
    r.append(
      el(
        'div',
        'trade-empty',
        '옷은 마을 상점 옷가게에서 살 수 있어요. 계절마다 파는 옷이 바뀌어요.',
      ),
    );
  }
}

function el(tag: string, className: string, text?: string) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function btn(text: string, onClick: () => void, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function section(text: string) {
  return el('div', 'trade-section', text);
}

function options(
  list: { label: string; color?: string; item?: OutfitItem; on: boolean; act: () => void }[],
) {
  const wrap = el('div', 'wardrobe-options');
  for (const o of list) {
    const b = btn('', o.act);
    b.className = o.on ? 'wardrobe-option on' : 'wardrobe-option';
    b.setAttribute('aria-pressed', String(o.on));
    if (o.item) b.append(outfitIcon(o.item, 24));
    else if (o.color) b.append(swatch(o.color));
    b.append(document.createTextNode(o.label));
    wrap.append(b);
  }
  return wrap;
}
