// 광장 첫 등불 나무 (docs/STORY.md 3장): 마을 이야기 「첫 등불의 씨앗」을 마친 사람 수만큼 등불이 켜지는,
// 모두가 함께 보는 그림. 수는 서버가 셈(끝 편지 기록 town-story:<캐릭터> 수 — server lanternTree.ts), 그림은 client world/lanternTreeView.ts
/** 나무 밑동 칸 (광장 북쪽 덤불 줄 바로 위 풀밭 — 그림만, 칸은 막지 않음) */
export const LANTERN_TREE_SPOT: { readonly tileX: number; readonly tileY: number } = {
  tileX: 33,
  tileY: 10,
};
/** 그림에 다는 등불 자리 수 (이보다 많이 마쳐도 이만큼, 이름표에는 실제 수) */
export const LANTERN_TREE_MAX = 12;
/** 이름표가 보이는 거리 (칸) */
export const LANTERN_TREE_NEAR = 3;

/** 마친 사람 수 → 켤 등불 수 */
export const lanternTreeLit = (finished: number) =>
  Math.max(0, Math.min(LANTERN_TREE_MAX, Math.floor(finished)));

/** 나무 모습: 0 아직 아무도(씨앗 자리 — 작은 새싹), 1 어린 나무(1~3), 2 자란 나무(4~8), 3 큰 나무(9+) */
export const lanternTreeStage = (finished: number): 0 | 1 | 2 | 3 =>
  finished <= 0 ? 0 : finished < 4 ? 1 : finished < 9 ? 2 : 3;

/** 나무 앞 이름표 */
export const lanternTreeLabel = (finished: number) =>
  finished <= 0 ? '첫 등불 나무 · 아직 씨앗이에요' : `첫 등불 나무 · 켜진 등불 ${finished}`;

/** 등불 수 구간 (주민 한마디): 1~2 적음 · 3~9 조금 · 10+ 많음 */
const TREE_LINES: Record<'few' | 'some' | 'many', Partial<Record<string, string>>> = {
  few: {
    solip: '아직 등불이 몇 개 없지만, 숲도 처음엔 풀 한 포기였어요.',
    bori: '광장 나무에 등불이 켜졌어요! 아침마다 빵 냄새로 제일 먼저 인사해요.',
  },
  some: {
    bori: '등불이 하나 늘 때마다 광장 빵 냄새가 더 따뜻해져요!',
    mulgyeol: '이 나무 아래서 그물을 기우면 매듭이 더 잘 묶여요.',
    solip: '등불 나무 잎이 숲 나무보다 반짝여요. 등불 덕분일까요?',
  },
  many: {
    morak: '이 등불이 다 누군가 이어 켠 거예요. 첫 주인 할머니가 보시면 좋아하실 텐데.',
    mulgyeol: '광장 나무가 환해서 밤바다에서도 마을이 보여요!',
  },
};
/** 밤(20~06시)에만 하는 말 */
const TREE_NIGHT_LINES: Partial<Record<string, string>> = {
  neoul: '이제 등대가 쉬는 밤에도 광장이 길을 비춰 주겠네요.',
};

/** 주민이 등불 나무 이야기를 할 말 (없으면 undefined) — 이야깃거리 모음에 섞임 */
export function lanternTreeLine(residentId: string, finished: number, hour?: number) {
  if (finished <= 0) return undefined;
  const tier = finished < 3 ? 'few' : finished < 10 ? 'some' : 'many';
  const night = hour !== undefined && (hour >= 20 || hour < 6);
  if (night && finished >= 3 && TREE_NIGHT_LINES[residentId]) return TREE_NIGHT_LINES[residentId];
  return TREE_LINES[tier][residentId];
}
