// 가을 수확제 보관 (shared/src/harvest.ts): 계절 축제 공통 보관·정산(seasonFest.ts)에 가을 수확제 틀을 끼운 것.
// 낸 수는 마을 의뢰 기여(Contribution)와 같은 표에 의뢰 id `harvest-<해>`로, 정산 키 `harvest-settled:<해>`
import { BLOSSOM_FEST, HARVEST_FEST, SEASIDE_FEST, STARLIGHT_FEST } from '@mmo/shared';
import { FEST_SETTLE_DELAY_MS, SeasonFestBoard, festSettledKey } from './seasonFest.ts';
import type { SocialHub } from './social.ts';
import type { Store } from './store.ts';

export const harvestSettledKey = (year: number) => festSettledKey(HARVEST_FEST, year);
/** 수확제가 끝나고 이만큼 지나서 정산 (마지막 날 늦게 낸 것의 저장·재시도가 끝나도록) */
export const HARVEST_SETTLE_DELAY_MS = FEST_SETTLE_DELAY_MS;

export class HarvestBoard extends SeasonFestBoard {
  constructor(store: Store, social: SocialHub, today: () => number, now?: () => number) {
    super(HARVEST_FEST, store, social, today, now);
  }
}

/** 겨울 별빛 축제 (shared/src/starlight.ts): 의뢰 id `starlight-<해>`, 정산 키 `starlight-settled:<해>` */
export class StarlightBoard extends SeasonFestBoard {
  constructor(store: Store, social: SocialHub, today: () => number, now?: () => number) {
    super(STARLIGHT_FEST, store, social, today, now);
  }
}

/** 봄 꽃 축제 (shared/src/springSummerFest.ts): 의뢰 id `blossom-<해>`, 정산 키 `blossom-settled:<해>` */
export class BlossomBoard extends SeasonFestBoard {
  constructor(store: Store, social: SocialHub, today: () => number, now?: () => number) {
    super(BLOSSOM_FEST, store, social, today, now);
  }
}

/** 여름 바닷가 축제 (shared/src/springSummerFest.ts): 의뢰 id `seaside-<해>`, 정산 키 `seaside-settled:<해>` */
export class SeasideBoard extends SeasonFestBoard {
  constructor(store: Store, social: SocialHub, today: () => number, now?: () => number) {
    super(SEASIDE_FEST, store, social, today, now);
  }
}
