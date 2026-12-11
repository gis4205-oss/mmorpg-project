import { describe, expect, it } from 'vitest';
import { cleanResidentBonds, lighthouseOnceLine, lighthouseTalk } from '../src/index.ts';

const bond = (extra: object = {}) => ({ points: 100, talkDay: -1, gifted: 1, ...extra });

describe('등대 복구 뒤 한마디', () => {
  it('켜진 뒤 한 번 하는 말, 그 뒤로 이야깃거리, 등대 이야기가 없는 주민·꺼진 등대는 없음', () => {
    expect(lighthouseOnceLine('neoul', bond(), false)).toBeNull();
    expect(lighthouseOnceLine('neoul', bond(), true)).toContain('마을 모두가 켬');
    expect(lighthouseOnceLine('neoul', bond({ lightSaid: true }), true)).toBeNull();
    expect(lighthouseOnceLine('bori', bond(), true)).toBeNull();
    expect(lighthouseOnceLine('mulgyeol', undefined, true)).toBeNull();
    expect(lighthouseTalk('morak', bond(), true)).toBeUndefined();
    expect(lighthouseTalk('morak', bond({ lightSaid: true }), true)).toContain('창가 등');
    expect(lighthouseTalk('morak', bond({ lightSaid: true }), false)).toBeUndefined();
    expect(cleanResidentBonds({ neoul: bond({ lightSaid: true }) }).neoul?.lightSaid).toBe(true);
    expect(cleanResidentBonds({ neoul: bond({ lightSaid: 'y' }) }).neoul).not.toHaveProperty(
      'lightSaid',
    );
  });
});
