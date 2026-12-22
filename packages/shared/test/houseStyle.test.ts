import { describe, expect, it } from 'vitest';
import {
  HOUSE_STYLES,
  applyHouseStyle,
  cleanHouseStyle,
  emptyHouseStyle,
  houseTileSwap,
  ownsStyle,
  DEFAULT_EXTERIOR,
  EXTERIOR_PARTS,
  HOUSE_BASE_TILES,
  exteriorLook,
  parseExteriorLook,
  styleIn,
  cleanPlateText,
  PLATE_TEXT_MAX,
} from '../src/houseStyle.ts';

describe('집 고치기', () => {
  it('처음에는 크림 벽지·밝은 마루를 가지고 있음', () => {
    const h = emptyHouseStyle();
    expect(ownsStyle(h, 'wall_cream')).toBe(true);
    expect(ownsStyle(h, 'floor_wood')).toBe(true);
    expect(ownsStyle(h, 'wall_mint')).toBe(false);
    expect(houseTileSwap(h.wall, h.floor).size).toBe(0);
  });

  it('사면 골드만큼 비용, 가진 것으로 바꾸면 무료', () => {
    const bought = applyHouseStyle(emptyHouseStyle(), 'wall_mint', 5_000);
    expect(bought).toMatchObject({ ok: true, cost: 3_000 });
    if (!bought.ok) return;
    expect(bought.style).toMatchObject({ owned: ['wall_mint'], wall: 'wall_mint' });
    const back = applyHouseStyle(bought.style, 'wall_cream', 0);
    expect(back).toMatchObject({ ok: true, cost: 0 });
    if (!back.ok) return;
    const again = applyHouseStyle(back.style, 'wall_mint', 0);
    expect(again).toMatchObject({ ok: true, cost: 0, style: { wall: 'wall_mint' } });
  });

  it('골드가 모자라거나, 이미 쓰는 것이거나, 없는 것이면 안 됨', () => {
    expect(applyHouseStyle(emptyHouseStyle(), 'floor_carpet', 7_999).ok).toBe(false);
    expect(applyHouseStyle(emptyHouseStyle(), 'floor_wood', 0).ok).toBe(false);
    expect(applyHouseStyle(emptyHouseStyle(), 'roof_gold', 1e9).ok).toBe(false);
  });

  it('저장값 정리: 모르는 id·안 가진 것을 쓰고 있으면 처음 것 (산 목록의 모르는 id는 지우지 않음)', () => {
    expect(
      cleanHouseStyle({
        owned: ['wall_sky', 'x', 'wall_sky', 'wall_cream'],
        wall: 'wall_rose',
        floor: 5,
      }),
    ).toEqual({ owned: ['wall_sky', 'x'], wall: 'wall_cream', floor: 'floor_wood' }); // 모르는 id는 남겨 둠 (새 버전에서 산 것)
    expect(cleanHouseStyle({ owned: ['floor_stone'], floor: 'floor_stone' }).floor).toBe(
      'floor_stone',
    );
    // 벽지 자리에 바닥을 적어 두면 무시
    expect(cleanHouseStyle({ owned: ['floor_stone'], wall: 'floor_stone' }).wall).toBe(
      'wall_cream',
    );
    expect(cleanHouseStyle(null)).toEqual(emptyHouseStyle());
  });

  it('바꿔 그릴 타일: 벽·창문·바닥', () => {
    const swap = houseTileSwap('wall_panel', 'floor_carpet');
    expect([...swap]).toEqual([
      [34, 47],
      [35, 48],
      [33, 52],
    ]);
  });

  it('id는 하나씩, 벽지는 타일 둘·바닥은 하나 (바깥 꾸밈은 타일 없음)', () => {
    expect(new Set(HOUSE_STYLES.map((s) => s.id)).size).toBe(HOUSE_STYLES.length);
    for (const s of HOUSE_STYLES.filter((d) => d.part === 'wall' || d.part === 'floor'))
      expect(s.tiles.length, s.id).toBe(s.part === 'wall' ? 2 : 1);
    for (const s of HOUSE_STYLES.filter((d) => d.part !== 'wall' && d.part !== 'floor'))
      expect(s.tiles).toEqual([]);
  });
});

describe('바깥 꾸밈 (섬의 집 지붕·벽 색·우체통·문패)', () => {
  it('처음엔 붉은 기와·크림 회벽·우체통 없음·문패 없음, 부분마다 처음 것 하나와 살 것 여럿', () => {
    const h = emptyHouseStyle();
    expect(EXTERIOR_PARTS.map((p) => styleIn(h, p))).toEqual([
      'roof_red',
      'siding_cream',
      'mailbox_none',
      'nameplate_none',
    ]);
    expect(exteriorLook(h)).toBe('roof_red,siding_cream,mailbox_none,nameplate_none');
    for (const part of EXTERIOR_PARTS) {
      const defs = HOUSE_STYLES.filter((d) => d.part === part);
      expect(defs.filter((d) => d.price === 0 && !d.reward).map((d) => d.id)).toEqual([
        DEFAULT_EXTERIOR[part],
      ]);
      expect(defs.length).toBeGreaterThanOrEqual(4);
    }
    // 지붕은 5단계, 벽은 2색 (화면이 처음 색을 이 색으로 바꿈)
    for (const d of HOUSE_STYLES.filter((x) => x.part === 'roof')) expect(d.colors).toHaveLength(5);
    for (const d of HOUSE_STYLES.filter((x) => x.part === 'siding'))
      expect(d.colors).toHaveLength(2);
    // 집 안 타일 바꾸기에는 섞이지 않음
    expect(HOUSE_BASE_TILES).toEqual(new Set([34, 35, 33]));
  });

  it('사면 골드, 가진 것으로 바꾸면 무료, 처음 것으로 돌아가도 무료', () => {
    const bought = applyHouseStyle(emptyHouseStyle(), 'roof_blue', 3_000);
    expect(bought).toMatchObject({ ok: true, cost: 2_500, style: { roof: 'roof_blue' } });
    if (!bought.ok) return;
    expect(applyHouseStyle(bought.style, 'roof_blue', 0)).toMatchObject({ ok: false });
    const back = applyHouseStyle(bought.style, 'roof_red', 0);
    expect(back).toMatchObject({ ok: true, cost: 0, style: { roof: 'roof_red' } });
    if (!back.ok) return;
    expect(applyHouseStyle(back.style, 'roof_blue', 0)).toMatchObject({ ok: true, cost: 0 });
    // 처음 것은 처음부터 쓰는 중
    expect(applyHouseStyle(emptyHouseStyle(), 'mailbox_none', 0)).toMatchObject({ ok: false });
    expect(applyHouseStyle(emptyHouseStyle(), 'mailbox_shell', 100)).toMatchObject({ ok: false });
    // 벽지·바닥은 그대로
    const mail = applyHouseStyle(emptyHouseStyle(), 'mailbox_bird', 9_000);
    expect(mail.ok && mail.style.wall).toBe('wall_cream');
  });

  it('저장 정리: 안 가진 것·모르는 것·다른 부분 id는 버림, 처음 것은 저장하지 않음', () => {
    const h = cleanHouseStyle({
      owned: ['roof_plum', 'mailbox_red'],
      roof: 'roof_plum',
      siding: 'siding_mint', // 안 가짐
      mailbox: 'roof_blue', // 다른 부분
    });
    expect(h.roof).toBe('roof_plum');
    expect(h.siding).toBeUndefined();
    expect(h.mailbox).toBeUndefined();
    expect(exteriorLook(h)).toBe('roof_plum,siding_cream,mailbox_none,nameplate_none');
    expect(cleanHouseStyle({ roof: 'roof_red' }).roof).toBeUndefined();
    // 모르는 산 것 id는 지우지 않음 (새 버전에서 산 것 — 이 버전에선 쓸 수 없음)
    const future = cleanHouseStyle({
      owned: ['roof_gold_future', 'wall_cream'],
      roof: 'roof_gold_future',
    });
    expect(future.owned).toEqual(['roof_gold_future']);
    // 산 목록에 있는 모르는 것을 쓰고 있으면 그대로 저장 (화면은 처음 것 — parseExteriorLook)
    expect(future.roof).toBe('roof_gold_future');
    expect(parseExteriorLook(exteriorLook(future)).roof).toBe('roof_red');
    // 산 목록에 없는 모르는 것은 버림
    expect(cleanHouseStyle({ roof: 'roof_gold_future' }).roof).toBeUndefined();
    expect(ownsStyle(future, 'roof_gold_future')).toBe(false);
  });

  it('문패 글: 한 줄, 길이 제한, 빈 글은 지우기, 저장 정리', () => {
    expect(cleanPlateText('  솔바람\n집 ')).toBe('솔바람 집');
    expect(cleanPlateText('가나다라마바사아').length).toBe(PLATE_TEXT_MAX);
    expect(cleanPlateText(42)).toBe('');
    // 이모지는 글자 하나로 세고 반쪽으로 자르지 않음 (jsonb 저장 실패 막기), 짝 잃은 서로게이트는 버림
    expect(cleanPlateText('별빛집🌙🌙🌙🌙')).toBe('별빛집🌙🌙🌙');
    expect(cleanPlateText('집\ud83d')).toBe('집');
    // 전각 영문·풀어 쓴 한글도 보통 글자로 (금칙어가 같은 글자로 걸리게)
    expect(cleanPlateText('ＨＯＭＥ')).toBe('HOME');
    expect(cleanPlateText('\u1100\u1161')).toBe('가');
    expect(cleanPlateText('   ')).toBe('');
    expect(cleanPlateText('ㅅ\u2060ㅂ집')).toBe('***집');
    expect(cleanPlateText(cleanPlateText('2\ufe0f\u20e3방'))).toBe('2\ufe0f\u20e3방');
    expect(cleanHouseStyle({ owned: [], plateText: '별빛집' }).plateText).toBe('별빛집');
    expect(cleanHouseStyle({ owned: [], plateText: '' }).plateText).toBeUndefined();
    expect(cleanHouseStyle({ owned: [], plateText: 7 }).plateText).toBeUndefined();
  });

  it('겉모습 한 줄 읽기: 모르는 값·빈 값은 처음 것', () => {
    expect(parseExteriorLook('roof_moss,siding_sky,mailbox_bird,nameplate_brass')).toEqual({
      roof: 'roof_moss',
      siding: 'siding_sky',
      mailbox: 'mailbox_bird',
      nameplate: 'nameplate_brass',
    });
    // 문패가 없던 예전 한 줄은 문패 없음으로
    expect(parseExteriorLook('roof_moss,siding_sky,mailbox_bird').nameplate).toBe('nameplate_none');
    expect(parseExteriorLook('')).toEqual(DEFAULT_EXTERIOR);
    expect(parseExteriorLook('siding_sky,roof_moss,x')).toEqual(DEFAULT_EXTERIOR);
    expect(parseExteriorLook(undefined)).toEqual(DEFAULT_EXTERIOR);
  });
});
