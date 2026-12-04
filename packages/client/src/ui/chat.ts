// 채팅창 (HTML): 기록 + 입력. Enter로 입력, 근처/전체 전환, 이모트 버튼, 친구 버튼.
// 명령: /w 이름 내용 (귓속말), /r 내용 (마지막 귓속말에 답), 그 밖의 /명령은 서버로 (/도움, 운영자 명령)
import {
  CHAT_MAX_LENGTH,
  EMOTES,
  type ChatChannel,
  type ChatMessage,
  type ChatSendMessage,
  type EmoteId,
} from '@mmo/shared';
import { keyHint } from './touch.ts';

const MAX_LINES = 60;

export interface ChatActions {
  send(msg: ChatSendMessage): void;
  emote(id: EmoteId): void;
  dev(command: string): void;
  toggleFriends(): void;
}

export class ChatUI {
  private root: HTMLElement;
  private log: HTMLElement;
  private input: HTMLInputElement;
  private channelBtn: HTMLButtonElement;
  private channel: Exclude<ChatChannel, 'whisper'> = 'near';
  /** 마지막으로 귓속말을 보낸 사람 (/r) */
  private lastWhisper = '';
  /** 휴대폰 가로 화면의 채팅 펼치기 단추 */
  private toggle: HTMLButtonElement;

  constructor(private actions: ChatActions) {
    this.root = document.createElement('div');
    this.root.className = 'chat-root';
    this.log = document.createElement('div');
    this.log.className = 'chat-log';

    const emotes = document.createElement('div');
    emotes.className = 'chat-emotes';
    EMOTES.forEach((e, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'emote-btn';
      b.title = e.name;
      const icon = document.createElement('div');
      icon.className = 'emote-icon';
      icon.style.backgroundPosition = `-${i * 20}px 0`;
      b.append(icon);
      b.addEventListener('click', () => this.actions.emote(e.id));
      emotes.append(b);
    });
    const friends = this.button(keyHint('친구', 'F'), () => this.actions.toggleFriends());
    const top = document.createElement('div');
    top.className = 'chat-row';
    top.append(emotes, friends);

    const row = document.createElement('div');
    row.className = 'chat-row';
    this.channelBtn = this.button('', () =>
      this.setChannel(this.channel === 'near' ? 'all' : 'near'),
    );
    this.input = Object.assign(document.createElement('input'), {
      maxLength: CHAT_MAX_LENGTH + 30,
      placeholder: 'Enter로 채팅 · /w 이름 귓속말 · /도움',
    });
    // 휴대폰 키보드의 Enter 자리에 "보내기"
    this.input.enterKeyHint = 'send';
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      // 한글을 조합하는 중의 Enter는 글자를 끝내는 것 (보내면 마지막 글자가 빠지거나 남음)
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        this.submit();
        this.input.blur();
      } else if (e.key === 'Escape') {
        this.input.blur();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        this.setChannel(this.channel === 'near' ? 'all' : 'near');
      }
    });
    row.append(this.channelBtn, this.input);
    this.root.append(this.log, top, row);
    // 휴대폰 가로 화면: 채팅이 캐릭터를 가리지 않게 접어 두고 "채팅" 단추로 펼침 (social.css)
    this.toggle = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'chat-toggle',
      textContent: '채팅',
    });
    this.toggle.addEventListener('click', () => {
      // 펼치면 바로 쓸 수 있게 입력칸에 (한 번 더 누르지 않아도), 접으면 키보드도 내림
      if (document.body.classList.contains('chat-open')) {
        document.body.classList.remove('chat-open');
        this.input.blur();
      } else this.open();
    });
    document.body.append(this.root, this.toggle);
    this.setChannel('near');

    // 입력창 밖에서 Enter → 채팅 입력 시작
    window.addEventListener('keydown', this.onKey);
  }

  private onKey = (e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
    if (typing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      this.open();
    } else if (e.key === '/' && document.activeElement === document.body) {
      e.preventDefault();
      this.input.value = '/';
      this.open();
    } else if (e.key === 'f' || e.key === 'F' || e.key === 'ㄹ') {
      this.actions.toggleFriends();
    }
  };

  destroy() {
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
  }

  /**
   * 채팅 입력 시작: 채팅 단추·Enter·/·귓속말이 모두 이것 (휴대폰 가로 화면에서는 접혀 있던 채팅을 펼침 —
   * 외장 키보드로 Enter를 눌러도 숨은 입력칸에만 들어가 아무것도 안 보이던 것)
   */
  open() {
    document.body.classList.add('chat-open');
    this.toggle.classList.remove('unread');
    this.input.focus();
  }

  /** 귓속말 보낼 준비 (플레이어 메뉴·친구 창에서) */
  startWhisper(name: string) {
    this.input.value = `/w ${name} `;
    this.open();
  }

  add(m: ChatMessage) {
    let text: string;
    if (m.channel === 'whisper') {
      if (m.to) text = `[귓속말 → ${m.to}] ${m.text}`;
      else {
        this.lastWhisper = m.from;
        text = `[귓속말 ← ${m.from}] ${m.text}`;
      }
    } else {
      text = `${m.channel === 'all' ? '[전체] ' : ''}${m.from}: ${m.text}`;
    }
    this.line(m.channel, text);
  }

  /** 시스템 줄. gm = 운영자 명령 결과, error = 실패 */
  system(text: string, tone?: 'gm' | 'error') {
    this.line('system', text, tone);
  }

  private line(channel: ChatChannel | 'system', text: string, tone?: 'gm' | 'error') {
    const el = document.createElement('div');
    el.className = 'chat-line';
    el.dataset.channel = channel;
    if (tone) el.dataset.tone = tone;
    el.textContent = text;
    const atBottom = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 20;
    this.log.append(el);
    if (!document.body.classList.contains('chat-open')) this.toggle.classList.add('unread');
    while (this.log.childElementCount > MAX_LINES) this.log.firstElementChild?.remove();
    if (atBottom) this.log.scrollTop = this.log.scrollHeight;
  }

  private setChannel(c: 'near' | 'all') {
    this.channel = c;
    this.channelBtn.textContent = c === 'near' ? '근처' : '전체';
    this.channelBtn.title = 'Tab: 근처 ↔ 전체';
  }

  private submit() {
    const raw = this.input.value.trim();
    this.input.value = '';
    if (!raw) return;
    const whisper = /^\/(?:w|귓|귓속말)\s+(\S+)\s+([\s\S]+)$/.exec(raw);
    if (whisper) {
      return this.actions.send({ channel: 'whisper', to: whisper[1]!, text: whisper[2]! });
    }
    const reply = /^\/r\s+([\s\S]+)$/.exec(raw);
    if (reply) {
      if (!this.lastWhisper) return this.system('답할 귓속말이 없어요.');
      return this.actions.send({ channel: 'whisper', to: this.lastWhisper, text: reply[1]! });
    }
    if (raw.startsWith('/')) return this.actions.dev(raw);
    this.actions.send({ channel: this.channel, text: raw });
  }

  private button(text: string, onClick: () => void) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'social-btn';
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }
}
