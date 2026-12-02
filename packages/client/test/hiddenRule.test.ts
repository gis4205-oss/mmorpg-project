// 닫힌 HTML 창이 빈 막대로 남지 않게: [hidden]은 창 CSS의 display보다 우선 (index.html)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('숨긴 창', () => {
  it('index.html에 [hidden] { display: none !important } 규칙이 있음', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toMatch(/\[hidden\]\s*\{\s*display:\s*none\s*!important;?\s*\}/);
  });
});
