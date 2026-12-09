// 우편함 창 (HTML). 광장 우편함 앞에서 E. 받은 편지(받기·지우기)와 편지 쓰기
// 원본은 서버: 받은 목록은 서버가 보낸 mail 메시지를 그대로 보여 주고, 요청만 보냄
import {
  MAIL_GOLD_MAX,
  MAIL_POSTAGE,
  MAIL_TEXT_MAX,
  NAME_MAX_LENGTH,
  attachProblem,
  describeAttachment,
  hasAttachment,
  itemById,
  mailCost,
  replyChoices,
  type Season,
  type MailInfo,
} from '@mmo/shared';
import { itemIcon, type InventoryUI } from './inventory.ts';
import './board.css';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';

export interface MailActions {
  send(
    to: string,
    text: string,
    attach: { slot: number; quantity: number } | null,
    gold: number,
  ): void;
  claim(id: number): void;
  remove(id: number): void;
  /** 주민 편지에 답장 (REPLY_CHOICES 번호, 넷째는 계절 인사) */
  reply?(id: number, pick: number): void;
  /** 지금 게임 계절 (답장 넷째 계절 인사 — 모르면 null) */
  season?(): Season | null;
  /** 물건·골드를 줄 수 없는 까닭 (갓 만든 캐릭터), 줄 수 있으면 null */
  giveProblem?(): string | null;
}

type Tab = 'inbox' | 'write';

export class MailPanel {
  readonly root: HTMLElement;
  open = false;
  private tab: Tab = 'inbox';
  private letters: MailInfo[] | null = null;
  // 쓰던 편지 (창을 닫았다 열어도 남음)
  private to = '';
  private text = '';
  private slot: number | null = null;
  private quantity = 1;
  private gold = 0;

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    private inv: InventoryUI,
    private actions: MailActions,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel board-panel mail-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
    // 글을 쓰는 동안 게임 단축키가 먹지 않게
    this.root.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).closest('input, textarea')) e.stopPropagation();
    });
    document.body.append(this.root);
  }

  show() {
    this.open = true;
    this.root.hidden = false;
    this.render();
  }

  close() {
    this.open = false;
    this.root.hidden = true;
  }

  destroy() {
    this.offPanel();
    this.root.remove();
  }

  /** 서버가 받은 편지 목록을 보냄 (열 때·받기·지우기 후) */
  set(letters: MailInfo[]) {
    this.letters = letters;
    if (this.open && this.tab === 'inbox') this.render();
  }

  /** 가방이 바뀌면 (편지 쓰기의 고른 칸·골드) 다시 그림 */
  refresh() {
    if (!this.open) return;
    if (this.slot !== null && !this.inv.slots[this.slot]) this.slot = null;
    if (this.tab === 'write') this.render();
  }

  /** 보낸 뒤 쓰던 편지 비우기 (받는 사람은 남김) */
  sent() {
    this.text = '';
    this.slot = null;
    this.quantity = 1;
    this.gold = 0;
    if (this.open && this.tab === 'write') this.render();
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent = '우편함';
    const close = button(keyHint('닫기', 'E'), () => this.close());
    head.append(title, close);

    const tabs = document.createElement('div');
    tabs.className = 'mail-tabs';
    const count = this.letters?.length ?? 0;
    for (const [t, label] of [
      ['inbox', `받은 편지 (${count})`],
      ['write', '편지 쓰기'],
    ] as const) {
      const b = button(label, () => {
        this.tab = t;
        this.render();
      });
      b.classList.toggle('active', this.tab === t);
      tabs.append(b);
    }
    r.append(head, tabs);
    if (this.tab === 'inbox') this.renderInbox(r);
    else this.renderWrite(r);
  }

  private renderInbox(r: HTMLElement) {
    if (!this.letters) return r.append(note('편지를 불러오는 중…'));
    if (this.letters.length === 0) return r.append(note('받은 편지가 없어요.'));
    for (const m of this.letters) {
      const el = document.createElement('div');
      el.className = 'mail-letter';
      const top = document.createElement('div');
      top.className = 'mail-top';
      const from = document.createElement('strong');
      from.textContent = m.from;
      const when = document.createElement('span');
      when.className = 'mail-when';
      when.textContent = new Date(m.sentAt).toLocaleString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      top.append(from, when);
      const body = document.createElement('div');
      body.className = 'mail-text';
      body.textContent = m.text;
      el.append(top, body);

      const acts = document.createElement('div');
      acts.className = 'mail-actions';
      const what = describeAttachment(m);
      if (hasAttachment(m)) {
        const att = document.createElement('span');
        att.className = 'mail-attach';
        if (m.itemId) att.append(itemIcon(m.itemId));
        att.append(m.claimed ? `${what} (받음)` : what);
        acts.append(att);
        if (!m.claimed) acts.append(button('받기', () => this.actions.claim(m.id)));
      }
      acts.append(
        button('지우기', () => this.actions.remove(m.id), hasAttachment(m) && !m.claimed),
      );
      el.append(acts);
      // 주민 편지: 고르는 말로 답장 (편지마다 한 번 — 다음 편지에 답이 옴)
      if (m.reply && this.actions.reply) {
        const box = document.createElement('div');
        box.className = 'mail-reply';
        const label = document.createElement('span');
        label.className = 'mail-reply-label';
        label.textContent = '답장 보내기';
        box.append(label);
        replyChoices(this.actions.season?.()).forEach((text, pick) =>
          box.append(button(text, () => this.actions.reply?.(m.id, pick))),
        );
        el.append(box);
      }
      r.append(el);
    }
  }

  private renderWrite(r: HTMLElement) {
    const form = document.createElement('form');
    form.className = 'mail-form';

    const to = Object.assign(document.createElement('input'), {
      placeholder: '받는 사람 (캐릭터 이름)',
      maxLength: NAME_MAX_LENGTH,
      value: this.to,
    });
    to.addEventListener('input', () => (this.to = to.value));

    const text = Object.assign(document.createElement('textarea'), {
      placeholder: '전할 말 (접속하지 않은 사람도 다음에 우편함에서 받아요)',
      maxLength: MAIL_TEXT_MAX,
      rows: 3,
      value: this.text,
    });
    const len = document.createElement('span');
    len.className = 'mail-when';
    const updateLen = () => (len.textContent = `${text.value.length}/${MAIL_TEXT_MAX}`);
    text.addEventListener('input', () => {
      this.text = text.value;
      updateLen();
    });
    updateLen();

    // 갓 만든 캐릭터는 물건·골드를 넣을 수 없음: 보내기를 누르기 전에 미리 알려 주고 칸을 막음
    const giveBlocked = this.actions.giveProblem?.() ?? null;
    if (giveBlocked) {
      this.slot = null;
      this.gold = 0;
    }
    // 넣을 물건: 가방 칸을 누르면 고름 (도구·귀속 물건은 못 고름)
    const pick = document.createElement('div');
    pick.className = 'inv-grid chest-grid';
    this.inv.slots.forEach((s, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'inv-slot';
      const ok = !giveBlocked && !!s && !attachProblem(itemById(s.itemId));
      el.disabled = !ok;
      if (s) {
        el.title = `${itemById(s.itemId)?.name ?? s.itemId} ×${s.quantity}`;
        el.append(itemIcon(s.itemId));
        if (s.quantity > 1) {
          const q = document.createElement('span');
          q.className = 'inv-qty';
          q.textContent = String(s.quantity);
          el.append(q);
        }
      }
      if (this.slot === i) el.classList.add('selected');
      if (ok)
        el.addEventListener('click', () => {
          this.slot = this.slot === i ? null : i;
          this.quantity = s!.quantity;
          this.render();
        });
      pick.append(el);
    });

    const attach = document.createElement('div');
    attach.className = 'mail-row';
    const chosen = this.slot !== null ? this.inv.slots[this.slot] : null;
    if (chosen) {
      const qty = Object.assign(document.createElement('input'), {
        type: 'number',
        min: '1',
        max: String(chosen.quantity),
        value: String(Math.min(this.quantity, chosen.quantity)),
      });
      qty.addEventListener('input', () => {
        this.quantity = Math.max(1, Math.min(chosen.quantity, Math.floor(Number(qty.value)) || 1));
        updateCost();
      });
      attach.append(
        itemIcon(chosen.itemId),
        `${itemById(chosen.itemId)?.name ?? chosen.itemId}`,
        qty,
        `/ ${chosen.quantity}개`,
      );
    } else {
      attach.append(giveBlocked ?? '넣을 물건: 위 가방 칸을 누르세요 (없어도 돼요)');
    }

    const goldRow = document.createElement('div');
    goldRow.className = 'mail-row';
    const gold = Object.assign(document.createElement('input'), {
      type: 'number',
      min: '0',
      max: String(MAIL_GOLD_MAX),
      step: '10',
      value: String(this.gold),
      disabled: !!giveBlocked,
    });
    gold.addEventListener('input', () => {
      this.gold = Math.max(0, Math.min(MAIL_GOLD_MAX, Math.floor(Number(gold.value)) || 0));
      updateCost();
    });
    goldRow.append('넣을 골드', gold, 'G');

    const foot = document.createElement('div');
    foot.className = 'mail-row mail-foot';
    const cost = document.createElement('span');
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = '보내기';
    const updateCost = () => {
      const c = mailCost(this.gold);
      cost.textContent = `${this.gold ? `우표 ${MAIL_POSTAGE}G + ${this.gold}G = ${c}G` : `우표 ${c}G`} (가진 골드 ${this.inv.gold}G)`;
      submit.disabled = c > this.inv.gold;
    };
    updateCost();
    foot.append(cost, submit);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = this.to.trim();
      // 빈 칸이면 말없이 칸만 고르던 것 → 무엇이 빠졌는지 보여 줌
      if (!name) {
        cost.textContent = '받는 사람 이름을 적어 주세요.';
        return to.focus();
      }
      if (!this.text.trim()) {
        cost.textContent = '편지 내용을 적어 주세요.';
        return text.focus();
      }
      const item = this.slot !== null && this.inv.slots[this.slot] ? this.slot : null;
      this.actions.send(
        name,
        this.text,
        item !== null ? { slot: item, quantity: this.quantity } : null,
        this.gold,
      );
    });
    form.append(
      to,
      text,
      len,
      section('넣을 물건 (도구·귀속 물건 제외)'),
      pick,
      attach,
      goldRow,
      foot,
    );
    r.append(form);
  }
}

function button(text: string, onClick: () => void, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function section(text: string) {
  const h = document.createElement('div');
  h.className = 'trade-section';
  h.textContent = text;
  return h;
}

function note(text: string) {
  const p = document.createElement('div');
  p.className = 'trade-empty';
  p.textContent = text;
  return p;
}
