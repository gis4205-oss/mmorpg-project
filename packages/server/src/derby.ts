// 마을 낚시 대회 순위·정산 (규칙 shared/src/derby.ts, 틀 contestBoard.ts). 기록은 낚을 때 도감 JSON에 (rooms/features/crafting.ts)
import {
  DERBY_GIFT,
  DERBY_HOST,
  DERBY_START_TEXT,
  DERBY_TROPHY,
  MESSAGE,
  derbyEndedText,
  derbyLetter,
  derbyOn,
  derbyOver,
  derbyPrize,
  isDerbyDay,
  lastDerbyDay,
  type DerbyMessage,
} from '@mmo/shared';
import {
  CONTEST_SETTLE_DELAY_MS,
  CONTEST_SETTLE_MAX_WAIT_MS,
  ContestBoard,
  type ContestDef,
} from './contestBoard.ts';
import type { SocialHub } from './social.ts';
import type { DerbyRow, Store } from './store.ts';
import type { WorldClock } from './worldClock.ts';

export const derbySettledKey = (day: number) => `derby-settled:${day}`;
export const DERBY_SETTLE_DELAY_MS = CONTEST_SETTLE_DELAY_MS;
export const DERBY_SETTLE_MAX_WAIT_MS = CONTEST_SETTLE_MAX_WAIT_MS;

const DEF: ContestDef<DerbyRow> = {
  id: 'derby',
  host: DERBY_HOST,
  settledKey: derbySettledKey,
  isDay: isDerbyDay,
  isOn: derbyOn,
  isOver: derbyOver,
  lastDay: lastDerbyDay,
  rows: (store, day) => store.derbyEntries(day),
  startText: () => DERBY_START_TEXT,
  endedText: derbyEndedText,
  prize: derbyPrize,
  trophy: DERBY_TROPHY,
  gift: DERBY_GIFT,
  letter: (e, n) => derbyLetter(e.rank, n, e.score, e.ok),
};

export class DerbyBoard extends ContestBoard<DerbyRow> {
  constructor(store: Store, social: SocialHub, clock: WorldClock, now?: () => number) {
    super(DEF, store, social, clock, now);
  }

  message(): DerbyMessage {
    return this.status();
  }

  protected tell() {
    this.social.broadcast(MESSAGE.derby, this.message());
  }
}
