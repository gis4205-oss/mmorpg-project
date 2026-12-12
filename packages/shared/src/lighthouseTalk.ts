// 등대 복구 뒤 한마디 (docs/GAME_DATA.md 마을 의뢰 "등대"): 마을 의뢰로 등대에 불이 다시 들어오면
// 너울·물결·모락이 다음 대화에 한 번 그 이야기를 하고, 그 뒤로는 가끔 이야깃거리로
import type { ResidentBond } from './residents.ts';

export const LIGHTHOUSE_UNLOCK = 'lighthouse';

const LINES: Partial<Record<string, { once: string; often: string }>> = {
  neoul: {
    once: "등대에 불이 다시 들어왔어요. 오늘 일지에 한 줄 더 써요. '마을 모두가 켬.'",
    often: '요즘 밤바다가 환해요. 달빛가오리도 불 구경 오나 봐요.',
  },
  mulgyeol: {
    once: '어젯밤 바다에서 등대 불빛이 보였어요! 할머니 계신 섬에서도 보였을 거예요.',
    often: '등대 불이 있으니 밤 낚시가 하나도 안 무서워요. 파도소리호도 그렇대요!',
  },
  morak: {
    once: '등대 불이 켜졌으니 우리 창가 등은 조금 일찍 꺼도 되겠네요. …그래도 제일 늦게 끌 거예요.',
    often: '불빛 둘이 마주 보면 밤이 덜 외로워요. 등대랑 우리 창가 등 말이에요.',
  },
};

/** 등대가 켜졌고 이 주민이 아직 한 번 하는 말을 안 했으면 그 말 */
export function lighthouseOnceLine(
  residentId: string,
  bond: ResidentBond | undefined,
  lit: boolean,
): string | null {
  const l = LINES[residentId];
  return lit && l && bond && !bond.lightSaid ? l.once : null;
}

/** 한 번 하는 말을 한 뒤로 이야깃거리 모음에 섞는 등대 이야기 */
export function lighthouseTalk(
  residentId: string,
  bond: ResidentBond | undefined,
  lit: boolean,
): string | undefined {
  const l = LINES[residentId];
  return lit && l && bond?.lightSaid ? l.often : undefined;
}
