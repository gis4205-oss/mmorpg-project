// 집 방명록 창 (HTML). 집 문 옆 방명록 받침대 앞에서 E.
// 손님: ♥ 누르기/거두기, 한마디 남기기. 주인: 받은 ♥ 수와 손님들의 한마디, 답글 달기, 한 줄 지우기.
// 원본은 서버: 서버가 보낸 guestbook 메시지를 그대로 보여 주고, 요청만 보냄
import {
  GUEST_NOTE_MAX,
  PHOTO_H,
  PHOTO_PALETTE,
  PHOTO_W,
  decodePhoto,
  type GuestbookMessage,
} from '@mmo/shared';
import './board.css';
import { registerPanel } from './panelStack.ts';
import { keyHint } from './touch.ts';

export interface GuestbookActions {
  like(liked: boolean): void;
  note(text: string): void;
  erase(characterId: string): void;
  /** 주인이 한 줄에 답글 (빈 글 = 답글 지우기) */
  reply(characterId: string, text: string): void;
}

export class GuestbookPanel {
  readonly root: HTMLElement;
  open = false;
  private book: GuestbookMessage | null = null;
  /** 쓰던 한마디 (창을 닫았다 열어도 남음) */
  private draft = '';
  /** 주인이 답글을 쓰고 있는 줄 (손님 캐릭터 id)과 쓰던 답글 */
  private replying: string | null = null;
  private replyDraft = '';

  /** 창 목록(panelStack) 등록 풀기 — destroy에서 */
  private offPanel: () => void = () => {};

  constructor(
    /** 내 캐릭터 이름 (내가 남긴 줄 찾기) */
    private myName: string,
    /** 내 집인지 */
    private owner: boolean,
    private actions: GuestbookActions,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trade-panel board-panel mail-panel guestbook-panel';
    this.offPanel = registerPanel(this.root, () => this.close());
    this.root.hidden = true;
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

  set(book: GuestbookMessage) {
    const first = !this.book;
    this.book = book;
    // 처음 받을 때 내가 남긴 한마디를 입력 칸에
    if (first && !this.draft) this.draft = this.mine()?.note ?? '';
    if (this.open) this.render();
  }

  private replyForm(e: { characterId: string; reply: string }) {
    return replyFormFor(
      { draft: this.replyDraft, setDraft: (v) => (this.replyDraft = v) },
      !!e.reply,
      (text) => {
        this.replying = null;
        this.replyDraft = '';
        this.actions.reply(e.characterId, text);
      },
    );
  }

  private mine() {
    return this.book?.entries.find((e) => e.name === this.myName);
  }

  private render() {
    const r = this.root;
    r.replaceChildren();
    const head = document.createElement('div');
    head.className = 'trade-head';
    const title = document.createElement('strong');
    title.textContent = this.book ? `${this.book.ownerName}의 집 방명록` : '방명록';
    head.append(
      title,
      button(keyHint('닫기', 'E'), () => this.close()),
    );
    r.append(head);
    const book = this.book;
    if (!book) return r.append(note('방명록을 불러오는 중…'));

    const likes = document.createElement('div');
    likes.className = 'guestbook-likes';
    likes.textContent = `♥ ${book.likes}${book.photoLikes ? ` · 사진 ♥ ${book.photoLikes}` : ''}`;
    r.append(likes);
    if (book.photos?.length) r.append(photoAlbumEl(book.photos));

    if (this.owner) {
      r.append(note('친구들이 놀러 와서 ♥와 한마디를 남겨 줄 거예요.'));
    } else {
      const mine = this.mine();
      const liked = !!mine?.liked;
      const like = button(liked ? '♥ 눌렀어요 (거두기)' : '♡ 이 집 좋아요', () =>
        this.actions.like(!liked),
      );
      like.className = liked ? 'guestbook-like on' : 'guestbook-like';
      const form = document.createElement('form');
      form.className = 'mail-form guestbook-form';
      const input = Object.assign(document.createElement('input'), {
        placeholder: '한마디 (예: 난로가 참 아늑해요!)',
        maxLength: GUEST_NOTE_MAX,
        value: this.draft,
      });
      const len = document.createElement('div');
      len.className = 'mail-when';
      const count = () => (len.textContent = `${input.value.length} / ${GUEST_NOTE_MAX}`);
      count();
      input.addEventListener('input', () => {
        this.draft = input.value;
        count();
      });
      const row = document.createElement('div');
      row.className = 'mail-row';
      const send = button(mine?.note ? '고쳐 남기기' : '남기기', () => {});
      send.type = 'submit';
      // 입력 칸은 한 줄 전체 (휴대폰에서 버튼 옆에 끼어 너무 좁던 것), 버튼은 그 아래
      row.append(len, send);
      if (mine?.note)
        row.append(
          button('지우기', () => {
            this.draft = '';
            this.actions.note('');
          }),
        );
      form.append(input, row);
      // 고쳐 남기거나 지우면 주인의 답글도 지워짐 (shared houseVisit.ts replyAfter) → 미리 알림
      if (mine?.reply) form.append(note('글을 고치거나 지우면 주인이 단 답글도 지워져요.'));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (text) this.actions.note(text);
      });
      r.append(like, form);
    }

    if (book.entries.length === 0) {
      r.append(note(this.owner ? '아직 다녀간 손님이 없어요.' : '첫 손님이 되어 주세요!'));
      return;
    }
    for (const e of book.entries) {
      const el = document.createElement('div');
      el.className = 'mail-letter';
      const top = document.createElement('div');
      top.className = 'mail-top';
      const who = document.createElement('strong');
      who.textContent = `${e.liked ? '♥ ' : ''}${e.name}${e.photoLikes ? ` · 사진 ♥${e.photoLikes}` : ''}`;
      const when = document.createElement('span');
      when.className = 'mail-when';
      when.textContent = new Date(e.at).toLocaleDateString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
      });
      top.append(who, when);
      if (this.owner && e.note)
        top.append(
          button(e.reply ? '답글 고치기' : '답글', () => {
            this.replying = this.replying === e.characterId ? null : e.characterId;
            this.replyDraft = e.reply;
            this.render();
          }),
        );
      if (this.owner) top.append(button('지우기', () => this.actions.erase(e.characterId)));
      el.append(top);
      if (e.note) {
        const t = document.createElement('div');
        t.className = 'mail-text';
        t.textContent = e.note;
        el.append(t);
      }
      if (e.reply) {
        const t = document.createElement('div');
        t.className = 'mail-text guestbook-reply';
        t.textContent = `↳ ${book.ownerName}: ${e.reply}`;
        el.append(t);
      }
      if (this.owner && this.replying === e.characterId) el.append(this.replyForm(e));
      r.append(el);
    }
  }
}

/** 주인 답글 칸: 한 줄 + 달기 (답글이 있으면 지우기도) */
function replyFormFor(
  panel: { draft: string; setDraft(v: string): void },
  hasReply: boolean,
  send: (text: string) => void,
) {
  const form = document.createElement('form');
  form.className = 'mail-form guestbook-form guestbook-reply-form';
  const input = Object.assign(document.createElement('input'), {
    placeholder: '답글 (예: 와 줘서 고마워요!)',
    maxLength: GUEST_NOTE_MAX,
    value: panel.draft,
  });
  input.addEventListener('input', () => panel.setDraft(input.value));
  const row = document.createElement('div');
  row.className = 'mail-row';
  const ok = button('달기', () => {});
  ok.type = 'submit';
  row.append(input, ok);
  if (hasReply) row.append(button('답글 지우기', () => send('')));
  form.append(row);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const text = input.value.trim();
    if (text) send(text);
  });
  queueMicrotask(() => input.focus());
  return form;
}

function button(text: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

function note(text: string) {
  const p = document.createElement('div');
  p.className = 'trade-empty';
  p.textContent = text;
  return p;
}

/** 작은 사진 글 → 그림 (잘못된 글이면 null) — 방명록 사진 모음·게시판 이번 주 사진 */
export function photoCanvas(photo: string): HTMLCanvasElement | null {
  const colors = decodePhoto(photo);
  if (!colors) return null;
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_W;
  canvas.height = PHOTO_H;
  const g = canvas.getContext('2d')!;
  colors.forEach((c, k) => {
    g.fillStyle = PHOTO_PALETTE[c]!;
    g.fillRect(k % PHOTO_W, Math.floor(k / PHOTO_W), 1, 1);
  });
  return canvas;
}

/** 사진 모음: 이 집 액자에 걸린 사진들 (♥ 많은 차례, 가장 사랑받은 사진에 리본) */
function photoAlbumEl(photos: NonNullable<GuestbookMessage['photos']>) {
  const box = document.createElement('div');
  box.className = 'guestbook-album';
  const title = document.createElement('div');
  title.className = 'guestbook-album-title';
  title.textContent = '사진 모음';
  const grid = document.createElement('div');
  grid.className = 'guestbook-album-grid';
  photos.forEach((p, i) => {
    const canvas = photoCanvas(p.photo);
    if (!canvas) return;
    const cell = document.createElement('figure');
    cell.className = i === 0 && p.hearts > 0 ? 'guestbook-photo best' : 'guestbook-photo';
    const cap = document.createElement('figcaption');
    cap.textContent = i === 0 && p.hearts > 0 ? `리본 · ♥ ${p.hearts}` : `♥ ${p.hearts}`;
    cell.append(canvas, cap);
    grid.append(cell);
  });
  box.append(title, grid);
  return box;
}
