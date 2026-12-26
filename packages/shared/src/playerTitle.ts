// 이름 아래 칭호 (docs/GAME_DATA.md 41장): 얻은 칭호를 차례대로 모으고, 그 가운데 보일 것을 고름.
// 얻었는지는 저장하지 않고 늘 진행에서 셈. 고른 것만 도감 JSON `Collection.title`에 (DB 바뀜 없음)
import { SKILL_TITLES, titlesOf, type SkillXp } from './skills.ts';
import { allSetsRecorded, FURNITURE_TITLE } from './furnitureSets.ts';
import { allStoriesDone, STORY_TITLE } from './keeperStories.ts';
import type { ResidentBonds } from './residents.ts';
import { allPaintsTried, PAINT_TITLE } from './furniturePaint.ts';
import { allLettersFrom, LETTER_TITLE, type LetterNote } from './residentLetters.ts';
import { allTalesDone, TALE_TITLE } from './residentTales.ts';
import { allTales2Done, TALE2_TITLE } from './residentTales2.ts';
import { anyPal, PAL_TITLE } from './residentPal.ts';
import { town3Done, TOWN3_TITLE } from './townStory3.ts';
import { town4Done, TOWN4_TITLE } from './townStory4.ts';
import { town5Done, TOWN5_TITLE } from './townStory5.ts';
import { allFestErrandsDone, FEST_HELPER_TITLE, type FestProgress } from './festStories.ts';
import { leafTitleDone, LEAF_TITLE, type LeafProgress } from './leafLantern.ts';
import { picnicTitleDone, PICNIC_TITLE, type PicnicProgress } from './picnic.ts';
import { petTitleDone, petTricksDone, PET_TITLE, PET_TRICK_TITLE, type Pet } from './pet.ts';
import { henTitleDone, HEN_TITLE, type Coop } from './coop.ts';
import { allBirds, BIRD_TITLE, type BirdRecord } from './birds.ts';
import { HIDE_TITLE, hideTitleDone, type HideRecord } from './hideSeek.ts';
import { KITE_TITLE, kiteTitleDone, type KiteRecord } from './kite.ts';
import { BARN_TITLE, barnTitleDone, type Barn } from './barn.ts';
import { greenhouseTitleDone, GREENHOUSE_TITLE, type Greenhouse } from './greenhouse.ts';
import {
  museumDone,
  museumFriend,
  MUSEUM_FRIEND_TITLE,
  MUSEUM_TITLE,
  type MuseumRecord,
} from './museum.ts';
import { secretsDone, SECRET_TITLE, type SecretRecord } from './secrets.ts';
import { secretTaleDone, SECRET_TALE_TITLE } from './secretTale.ts';
import { festLanternTitleDone, FEST_LANTERN_TITLE, type FestLanternRecord } from './festLantern.ts';
import { kingsDone, KING_TITLE, type KingRecord } from './kingCrop.ts';
import { townDone, TOWN_TITLE, type TownStoryProgress } from './townStory.ts';
import { allResidentStars, RESIDENT_STAR_TITLE } from './residentStars.ts';
import { STORYTELLER_TITLE, storytellerDone, town2Done, TOWN2_TITLE } from './townStory2.ts';
import { allFavKnown, allVasesSent, FLOWER_HEART_TITLE, VASE_OWNER_TITLE } from './flowerBreed.ts';

/** 칭호를 보이지 않기로 고름 (Collection.title) */
export const TITLE_NONE = 'none';

/** 바깥 놀이의 기록 (Collection의 칸 — 새로 생기는 놀이는 여기에 이름으로) */
export interface PlayRecords {
  birds?: BirdRecord;
  kite?: KiteRecord;
  hide?: HideRecord;
}

/** 숙련도 말고 칭호들: 앞의 것이 먼저 보임 */
const titleRules = (
  book?: Record<string, number>,
  bonds?: ResidentBonds,
  paints?: Readonly<Record<string, number>>,
  letters?: readonly LetterNote[],
  town?: TownStoryProgress,
  stars?: Readonly<Record<string, number>>,
  town2?: TownStoryProgress,
  town3?: TownStoryProgress,
  fest?: FestProgress,
  leaf?: LeafProgress,
  picnic?: PicnicProgress,
  pet?: Pet | null,
  museum?: MuseumRecord,
  kings?: KingRecord,
  coop?: Coop | null,
  greenhouse?: Greenhouse | null,
  secrets?: SecretRecord,
  secretTale?: TownStoryProgress,
  festLantern?: FestLanternRecord,
  barn?: Barn | null,
  town4?: TownStoryProgress,
  play?: PlayRecords,
  town5?: TownStoryProgress,
): readonly (readonly [title: string, done: boolean])[] => [
  [STORYTELLER_TITLE, storytellerDone(town, town2, bonds)],
  [TOWN5_TITLE, town5Done(town5)],
  [TOWN4_TITLE, town4Done(town4)],
  [TOWN3_TITLE, town3Done(town3)],
  [TOWN2_TITLE, town2Done(town2)],
  [TOWN_TITLE, townDone(town)],
  [TALE2_TITLE, allTales2Done(bonds)],
  [TALE_TITLE, allTalesDone(bonds)],
  [PAL_TITLE, anyPal(bonds)],
  [FURNITURE_TITLE, allSetsRecorded(book)],
  [STORY_TITLE, allStoriesDone(bonds)],
  [FEST_HELPER_TITLE, allFestErrandsDone(fest)],
  [FEST_LANTERN_TITLE, festLanternTitleDone(festLantern)],
  [LEAF_TITLE, leafTitleDone(leaf)],
  [PICNIC_TITLE, picnicTitleDone(picnic)],
  [PET_TRICK_TITLE, petTricksDone(pet)],
  [PET_TITLE, petTitleDone(pet)],
  [BARN_TITLE, barnTitleDone(barn)],
  [HEN_TITLE, henTitleDone(coop)],
  [GREENHOUSE_TITLE, greenhouseTitleDone(greenhouse)],
  [MUSEUM_TITLE, museumDone(museum)],
  [KING_TITLE, kingsDone(kings)],
  [BIRD_TITLE, allBirds(play?.birds)],
  [KITE_TITLE, kiteTitleDone(play?.kite)],
  [HIDE_TITLE, hideTitleDone(play?.hide)],
  [SECRET_TALE_TITLE, secretTaleDone(secretTale)],
  [SECRET_TITLE, secretsDone(secrets)],
  [VASE_OWNER_TITLE, allVasesSent(bonds)],
  [PAINT_TITLE, allPaintsTried(paints)],
  [LETTER_TITLE, allLettersFrom(letters)],
  [FLOWER_HEART_TITLE, allFavKnown(bonds)],
  [RESIDENT_STAR_TITLE, allResidentStars(stars)],
  [MUSEUM_FRIEND_TITLE, museumFriend(museum)],
];

/** 얻은 칭호 모두: 숙련도 Lv10(XP가 많은 것부터) → 나머지 차례대로 */
export const earnedTitles = (xp: SkillXp, ...progress: Parameters<typeof titleRules>): string[] => [
  ...titlesOf(xp),
  ...titleRules(...progress)
    .filter(([, done]) => done)
    .map(([title]) => title),
];

/** 고르지 않았을 때 이름 아래 칭호: 얻은 것 가운데 맨 앞 (없으면 빈 글) */
export const playerTitle = (...a: Parameters<typeof earnedTitles>): string =>
  earnedTitles(...a)[0] ?? '';

/** 게임에 있는 칭호 모두 */
export const allTitles = (): string[] => [
  ...Object.values(SKILL_TITLES),
  ...titleRules().map(([title]) => title),
];

/** 이름 아래에 보일 칭호: 고른 것(지금 얻은 것일 때만), 안 골랐으면 맨 앞 */
export const shownTitle = (earned: readonly string[], pick: string | undefined): string =>
  pick === TITLE_NONE ? '' : pick && earned.includes(pick) ? pick : (earned[0] ?? '');

/** 이 칭호를 고를 수 없는 까닭 (되면 null). '' = 고르지 않음(맨 앞), TITLE_NONE = 안 보임 */
export const titlePickProblem = (earned: readonly string[], pick: unknown): string | null =>
  pick === '' || pick === TITLE_NONE || (typeof pick === 'string' && earned.includes(pick))
    ? null
    : '아직 얻지 못한 칭호예요.';

/** DB 값 → 고른 칭호 (모르는 것은 버림) */
export const cleanTitlePick = (raw: unknown): string | undefined =>
  typeof raw === 'string' && (raw === TITLE_NONE || allTitles().includes(raw)) ? raw : undefined;
