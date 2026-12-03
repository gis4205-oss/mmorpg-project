// UI 색(theme.css)과 그림 팔레트(scripts/lib/palette.mjs)가 같은지 — docs/ART_STYLE.md
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error 그림 생성 스크립트(.mjs)라 타입이 없음
import { UI } from '../scripts/lib/palette.mjs';

const css = readFileSync(new URL('../src/ui/theme.css', import.meta.url), 'utf8');
const tokens = new Map(
  [...css.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]),
);

describe('UI 테마', () => {
  it('theme.css의 색 토큰이 팔레트와 같음', () => {
    const ui = UI as Record<string, string>;
    expect([...tokens.keys()].sort()).toEqual(Object.keys(ui).sort());
    for (const [name, hex] of tokens) expect(hex, name).toBe(ui[name]);
  });

  it('다른 UI CSS는 팔레트 색을 hex로 다시 쓰지 않음 (토큰을 씀)', () => {
    const files = [
      'auth',
      'board',
      'feedback',
      'fishing',
      'inventory',
      'settings',
      'social',
      'touch',
    ];
    const palette = new Set(Object.values(UI as Record<string, string>));
    for (const f of files) {
      const text = readFileSync(new URL(`../src/ui/${f}.css`, import.meta.url), 'utf8');
      const hexes = [...text.matchAll(/#([0-9a-f]{6})(?![0-9a-f])/gi)].map(
        (m) => `#${m[1]!.toLowerCase()}`,
      );
      expect(
        hexes.filter((h) => palette.has(h)),
        f,
      ).toEqual([]);
    }
  });
});
