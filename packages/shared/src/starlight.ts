// 겨울 별빛 축제 (docs/GAME_DATA.md 29장): 해마다 겨울 22~28일, 마을 광장 분수 위 별빛 트리에 겨울 장식(솔방울·동백꽃)을 걺.
// 트리가 다 차면(STARLIGHT_GOAL) 꼭대기 별이 켜지고 밤마다 반짝임, 5개 넘게 건 사람은 끝날 때 작은 별빛 트리(섬 꾸미기)를 편지로.
// 틀은 가을 수확제와 같음 (seasonFest.ts)
import { festDaysLeft, festStart, festYear, isFestDay, type SeasonFest } from './seasonFest.ts';

/** 트리에 걸 수 있는 겨울 장식 */
export const STARLIGHT_ORNAMENTS: readonly string[] = ['pinecone', 'camellia'];

export const STARLIGHT_FEST: SeasonFest = {
  id: 'starlight',
  name: '겨울 별빛 축제',
  emoji: '⭐',
  season: 'winter',
  firstDay: 22,
  goal: 60,
  min: 5,
  reward: { itemId: 'star_tree', quantity: 1 },
  // 분수 위 (3×4칸 그림의 가운데 아래 칸 = 나무 밑동)
  spot: { x: 29, y: 16 },
  batch: 5,
  reach: 2,
  accepts: (id) => STARLIGHT_ORNAMENTS.includes(id),
  takes: '겨울 장식(솔방울·동백꽃)',
  place: '별빛 트리',
};

/** 트리 그림 단계 (0 빈 나무 ~ 3 다 참·별) — 모인 수에 따라 */
export function starlightStage(total: number): 0 | 1 | 2 | 3 {
  const g = STARLIGHT_FEST.goal;
  if (total >= g) return 3;
  if (total >= (g * 2) / 3) return 2;
  if (total >= g / 3) return 1;
  return 0;
}

/**
 * 알림: 축제 첫날 06:00 (모두), 축제 동안 새로 접속할 때 (login). 아니면 null
 */
export function starlightNotice(absoluteDay: number, login: boolean): string | null {
  const f = STARLIGHT_FEST;
  if (!isFestDay(f, absoluteDay)) return null;
  const first = absoluteDay === festStart(f, festYear(absoluteDay));
  if (!first && !login) return null;
  const left = festDaysLeft(f, absoluteDay);
  return `⭐ 겨울 별빛 축제${first ? '가 시작됐어요' : ' 중이에요'}! 광장 분수 위 별빛 트리에 ${f.takes}을 걸어 주세요 (${left}일 남음). 트리 ${f.goal}개를 채우면 별이 켜지고, ${f.min}개 넘게 건 사람에게 기념품.`;
}
