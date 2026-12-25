import { describe, expect, it } from 'vitest';
import {
  CHAT_MAX_LENGTH,
  ChatLimiter,
  addItem,
  cleanChat,
  countItem,
  cutText,
  emptyInventory,
  exchange,
  filterBadWords,
  isNear,
  moveSlot,
  removeItem,
  replaceHidden,
  takeChars,
  validOffer,
  type Inventory,
} from '../src/index.ts';

function inv(...items: [string, number][]): Inventory {
  let i = emptyInventory();
  for (const [id, q] of items) i = addItem(i, id, q).inventory;
  return i;
}

describe('채팅', () => {
  it('공백·제어 문자를 정리하고 길이를 자름', () => {
    expect(cleanChat('  안녕\n\t  하세요\u0000  ')).toBe('안녕 하세요');
    expect(cleanChat('가'.repeat(300))).toHaveLength(CHAT_MAX_LENGTH);
    expect(cleanChat('   ')).toBe('');
  });

  it('금칙어는 *로 가림 (사이에 공백·기호를 넣어도)', () => {
    expect(filterBadWords('아 시발 진짜')).toBe('아 ** 진짜');
    expect(filterBadWords('씨 . 발')).toBe('*****');
    expect(filterBadWords('FUCK this')).toBe('**** this');
    expect(filterBadWords('감자 시장 가요')).toBe('감자 시장 가요');
  });

  // 금칙어 사이에 숨기거나 글 방향을 뒤집을 수 있는 문자들
  const HIDDEN = [
    0x00, 0x7f, 0x85, 0xad, 0x34f, 0x61c, 0x115f, 0x1160, 0x180e, 0x200b, 0x200d, 0x200f, 0x2028,
    0x202a, 0x202e, 0x2060, 0x2064, 0x2066, 0x2067, 0x2068, 0x2069, 0x206f, 0x2800, 0x3164, 0xfe00,
    0xfe0e, 0xfe0f, 0xfeff, 0xffa0, 0xfff9, 0xe0001, 0xe0041, 0xe007f, 0xe0100,
  ];

  it('보이지 않는 문자와 방향 바꾸기 문자는 공백으로, 금칙어 사이에 숨겨도 가림', () => {
    for (const c of HIDDEN) {
      const ch = String.fromCodePoint(c);
      const at = `U+${c.toString(16)}`;
      expect(cleanChat(`가${ch}나`), at).toBe('가 나');
      expect(cleanChat(ch.repeat(5)), at).toBe('');
      expect(filterBadWords(cleanChat(`시${ch}발`)), at).toBe('***');
    }
  });

  it('보통 글자·기호·그림 글자는 그대로', () => {
    for (const s of [
      '안녕하세요 Hello 123 ~!?ㅋㅋㅠㅠ',
      '❤️ 좋아요 ☀️',
      '🌙별빛🥔',
      '日本語 ñ é',
      '[b]<b>',
    ])
      expect(cleanChat(s)).toBe(s);
    expect(replaceHidden('가\u2067나', '')).toBe('가나');
    // 보이지 않는 문자가 있어야 제 모양인 묶음은 두 번 정리해도 그대로 (저장된 이름표를 다시 읽을 때)
    const flag = '\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}';
    for (const s of [
      '2\ufe0f\u20e3방',
      '#\ufe0f\u20e3',
      '👩\u200d🌾',
      '👩🏽\u200d🌾',
      '🏳\ufe0f\u200d🌈',
      '❤\ufe0f\u200d🔥',
      flag,
      '葛\u{e0100}집',
    ])
      expect(cleanChat(cleanChat(s))).toBe(s);
    // 묶음이 아닌 자리에 숨긴 것은 거름
    expect(cleanChat('1\ufe0f가')).toBe('1 가');
    expect(cleanChat('🌾\u200d가')).toBe('🌾 가');
    // 진짜 깃발이 아닌 태그 문자는 남기지 않음
    expect(cleanChat('\u{1f3f4}\u{e0061}\u{e0061}\u{e0061}\u{e007f}')).toBe('\u{1f3f4}');
  });

  it('길이로 잘라도 그림 글자 묶음을 나누지 않고, 다시 정리해도 같음', () => {
    for (const mark of ['👩\u200d🌾', '2\ufe0f\u20e3', '🌙', '❤\ufe0f'])
      for (let n = CHAT_MAX_LENGTH - 6; n <= CHAT_MAX_LENGTH; n++) {
        const out = cleanChat('가'.repeat(n) + mark);
        const fits = n + mark.length <= CHAT_MAX_LENGTH;
        expect(out).toBe('가'.repeat(n) + (fits ? mark : ''));
        expect(cleanChat(out)).toBe(out);
      }
    expect(takeChars('가나👩\u200d🌾다', 4)).toBe('가나');
    expect(takeChars('가나👩\u200d🌾다', 5)).toBe('가나👩\u200d🌾');
    expect(cutText('가나 다라', 3)).toBe('가나');
  });

  it('풀어 쓴 한글·호환 자모·전각 영문도 같은 금칙어로 보고, 다른 글자는 바꾸지 않음', () => {
    expect(filterBadWords('아 시발 음'.normalize('NFD'))).toBe(
      `${'아'.normalize('NFD')} ** ${'음'.normalize('NFD')}`,
    );
    expect(filterBadWords('시바\u11af')).toBe('**');
    expect(filterBadWords('ㅅㅣ발')).toBe('***');
    // 뒤에 모음이 와도 줄임말을 가리고 모음은 남김
    expect(filterBadWords('ㅅㅂㅠㅠ')).toBe('**ㅠㅠ');
    expect(filterBadWords('ㅂㅅㅜㅜ')).toBe('**ㅜㅜ');
    expect(filterBadWords('시ㅂㅏ\u11af')).toBe('****');
    expect(filterBadWords('ㅅㅣ\n발')).toBe('**\n*');
    expect(filterBadWords(cleanChat('시\u2060발'.normalize('NFD')))).toBe('***');
    expect(filterBadWords('ㅅㅂ')).toBe('**');
    expect(filterBadWords('ㅅㅂ'.normalize('NFKC'))).toBe('**');
    expect(filterBadWords('ｆｕｃｋ')).toBe('****');
    for (const s of ['감자 시장 가요'.normalize('NFD'), 'ㅋㅋㅋ ㈎ ﷺ ①', '🌙별빛 é'])
      expect(filterBadWords(s)).toBe(s);
  });

  it('도배 방지: 5초에 5개, 같은 말 3번까지', () => {
    const l = new ChatLimiter();
    for (let i = 0; i < 5; i++) expect(l.check(`말${i}`, 1000 + i)).toBeNull();
    expect(l.check('하나 더', 1010)).not.toBeNull();
    expect(l.check('시간 지남', 7000)).toBeNull();

    const same = new ChatLimiter();
    expect(same.check('ㅋ', 0)).toBeNull();
    expect(same.check('ㅋ', 2000)).toBeNull();
    expect(same.check('ㅋ', 4000)).toBeNull();
    expect(same.check('ㅋ', 6000)).not.toBeNull();
    expect(same.check('다른 말', 6100)).toBeNull();
  });

  it('근처 = 기준 화면 안', () => {
    expect(isNear({ x: 0, y: 0 }, { x: 240, y: 135 })).toBe(true);
    expect(isNear({ x: 0, y: 0 }, { x: 241, y: 0 })).toBe(false);
    expect(isNear({ x: 0, y: 0 }, { x: 0, y: 136 })).toBe(false);
  });
});

describe('거래 교환', () => {
  it('여러 칸에 걸친 아이템을 세고 뺌 (모자라면 그대로)', () => {
    let i = inv(['potato', 99], ['potato', 10]);
    expect(countItem(i, 'potato')).toBe(109);
    const r = removeItem(i, 'potato', 105);
    expect(r.ok).toBe(true);
    expect(countItem(r.inventory, 'potato')).toBe(4);
    i = r.inventory;
    expect(removeItem(i, 'potato', 5).ok).toBe(false);
    expect(countItem(i, 'potato')).toBe(4);
  });

  it('양쪽이 낸 것을 한 번에 바꿈, 골드 합계는 그대로', () => {
    const a = { inventory: inv(['potato', 5]), gold: 100 };
    const b = { inventory: inv(['strawberry', 3]), gold: 50 };
    const r = exchange(a, { items: [{ itemId: 'potato', quantity: 5 }], gold: 30 }, b, {
      items: [{ itemId: 'strawberry', quantity: 2 }],
      gold: 0,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(countItem(r.a.inventory, 'potato')).toBe(0);
    expect(countItem(r.a.inventory, 'strawberry')).toBe(2);
    expect(countItem(r.b.inventory, 'potato')).toBe(5);
    expect(countItem(r.b.inventory, 'strawberry')).toBe(1);
    expect(r.a.gold + r.b.gold).toBe(150);
    expect(r.b.gold).toBe(80);
    // 입력은 바뀌지 않음
    expect(countItem(a.inventory, 'potato')).toBe(5);
  });

  it('올린 뒤 칸을 옮겨도 개수만 보므로 복사되지 않음', () => {
    let aInv = inv(['potato', 10]);
    const offer = { items: [{ itemId: 'potato', quantity: 10 }], gold: 0 };
    // 거래 중에 칸을 이리저리 옮김
    aInv = moveSlot(aInv, 0, 15);
    aInv = moveSlot(aInv, 15, 3);
    const r = exchange(
      { inventory: aInv, gold: 0 },
      offer,
      { inventory: emptyInventory(), gold: 0 },
      {
        items: [],
        gold: 0,
      },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(countItem(r.a.inventory, 'potato') + countItem(r.b.inventory, 'potato')).toBe(10);
  });

  it('올린 뒤 팔아서 모자라면 아무것도 바뀌지 않음', () => {
    const a = { inventory: inv(['potato', 2]), gold: 0 };
    const b = { inventory: emptyInventory(), gold: 500 };
    const r = exchange(a, { items: [{ itemId: 'potato', quantity: 5 }], gold: 0 }, b, {
      items: [],
      gold: 100,
    });
    expect(r.ok).toBe(false);
  });

  it('받는 쪽 가방이 가득 차면 실패', () => {
    const full = emptyInventory();
    for (let k = 0; k < full.length; k++) full[k] = { itemId: 'hoe', quantity: 1 };
    const r = exchange(
      { inventory: inv(['potato', 1]), gold: 0 },
      { items: [{ itemId: 'potato', quantity: 1 }], gold: 0 },
      { inventory: full, gold: 0 },
      { items: [], gold: 0 },
    );
    expect(r.ok).toBe(false);
  });

  it('잘못된 내용은 거름', () => {
    expect(validOffer({ items: [], gold: 0 })).toBe(true);
    expect(validOffer({ items: [{ itemId: 'potato', quantity: 1 }], gold: 10 })).toBe(true);
    expect(validOffer({ items: [], gold: -1 })).toBe(false);
    expect(validOffer({ items: [{ itemId: 'nope', quantity: 1 }], gold: 0 })).toBe(false);
    expect(validOffer({ items: [{ itemId: 'potato', quantity: 0 }], gold: 0 })).toBe(false);
    expect(
      validOffer({
        items: [
          { itemId: 'potato', quantity: 1 },
          { itemId: 'potato', quantity: 1 },
        ],
        gold: 0,
      }),
    ).toBe(false);
    expect(validOffer(null)).toBe(false);
  });
});
