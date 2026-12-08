// 그림판(public/assets/*.png) 크기 자동 검사: 게임이 읽는 칸 크기로 나누어 떨어지고,
// 코드·데이터가 쓰는 프레임 번호가 그림 안에 있는지 (아이콘 줄 수가 모자라 찌그러졌던 일 #132 같은 것을 막음)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CRITTERS, FRUIT_TREES, FURNITURE, GATHER_KINDS, canTurn } from '@mmo/shared';

const ASSETS = join(__dirname, '../public/assets');
const pngSize = (file: string) => {
  const b = readFileSync(join(ASSETS, file));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};
const src = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf8');

/** PreloadScene의 spritesheet('키', 'assets/파일', { frameWidth, frameHeight }) */
const SHEETS = [
  ...src('scenes/PreloadScene.ts').matchAll(
    /spritesheet\('(\w+)',\s*'assets\/([\w.]+)',\s*\{\s*frameWidth:\s*(\d+),\s*frameHeight:\s*(\d+)/g,
  ),
].map(([, key, file, fw, fh]) => ({ key: key!, file: file!, fw: Number(fw), fh: Number(fh) }));

/** 그림판 하나의 프레임 수 */
const frames = (key: string) => {
  const s = SHEETS.find((x) => x.key === key);
  if (!s) throw new Error(`${key} 그림판이 PreloadScene에 없음`);
  const { w, h } = pngSize(s.file);
  return (w / s.fw) * (h / s.fh);
};

describe('그림판 크기', () => {
  it('PreloadScene이 읽는 그림판을 모두 찾음', () => {
    expect(SHEETS.map((s) => s.key)).toEqual(
      expect.arrayContaining(['nodes', 'itemsheet', 'decor', 'furniture', 'giants', 'critters']),
    );
  });

  it('그림 크기가 칸 크기로 나누어 떨어짐', () => {
    for (const s of SHEETS) {
      const { w, h } = pngSize(s.file);
      expect({ file: s.file, w: w % s.fw, h: h % s.fh }).toEqual({ file: s.file, w: 0, h: 0 });
    }
  });

  it('nodes.png: 채집 지점·열매나무·화덕·우편함·표지 프레임이 그림 안에', () => {
    const used = [
      ...GATHER_KINDS.flatMap((k) => [
        k.frame,
        ...Object.values(k.seasonFrames ?? {}),
        ...(k.emptyFrame !== undefined ? [k.emptyFrame] : []),
      ]),
      ...Object.values(FRUIT_TREES).flatMap((t) => [
        t!.grownFrame,
        ...(t!.blossomFrame !== undefined ? [t!.blossomFrame] : []),
        ...(t!.snowFrame !== undefined ? [t!.snowFrame] : []),
      ]),
      // worldUi·worldOverlays가 직접 쓰는 번호
      ...[
        ...src('scenes/worldUi.ts').matchAll(/'nodes',[^)]*?(\d+)\s*:\s*(\d+)/g),
        ...src('scenes/worldOverlays.ts').matchAll(/'nodes',\s*(\d+)/g),
      ].flatMap((m) => m.slice(1).map(Number)),
    ];
    expect(Math.max(...used)).toBeLessThan(frames('nodes'));
  });

  it('decor.png: 꾸미기 그림 번호(decorView FRAME)가 그림 안에', () => {
    const body = src('world/decorView.ts').split('const FRAME')[1]!.split('};')[0]!;
    const used = [...body.matchAll(/:\s*(\d+)/g)].map((m) => Number(m[1]));
    expect(used.length).toBeGreaterThan(10);
    expect(Math.max(...used)).toBeLessThan(frames('decor'));
  });

  it('furniture.png: 가구 앞모습 + 돌린 옆모습 칸이 모두 있음', () => {
    expect(frames('furniture')).toBeGreaterThanOrEqual(
      FURNITURE.length + FURNITURE.filter(canTurn).length,
    );
  });

  it('critters.png: 동물 그림 번호가 그림 안에', () => {
    expect(Math.max(...CRITTERS.map((c) => c.frame))).toBeLessThan(frames('critters'));
  });

  it('창 테두리 그림: CSS border-image가 쓰는 파일이 있고, 모서리 두 칸 + 늘릴 가운데가 들어감', () => {
    const css = src('ui/theme.css');
    const used = [...css.matchAll(/url\('\/assets\/(ui_\w+\.png)'\)\s*(\d+)?/g)];
    expect(used.length).toBeGreaterThanOrEqual(4);
    for (const [, file, slice] of used) {
      const { w, h } = pngSize(file!);
      // 조각 수가 적혀 있으면 (source만 바꾸는 줄은 없음) 양쪽 모서리보다 커야 가운데가 늘어남
      if (slice) expect(Math.min(w, h)).toBeGreaterThan(Number(slice) * 2);
    }
    // HUD 정보 판 (HudScene NineSlice)
    expect(src('scenes/PreloadScene.ts')).toContain("'assets/ui_wood.png'");
  });
});
