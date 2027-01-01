/**
 * Everything the parts of the day on Home say in Chamorro.
 *
 * Every Chamorro string here is copied from an entry in
 * api/language_content/canonical_vocabulary.json, spelling included.
 * day.test.ts fails if one drifts from its entry, if the entry loses its
 * verified/source_backed status, or if a string has no recorded audio.
 */
export interface DayWord {
  entryId: string;
  chamorro: string;
  english: string;
}

/** Something to tap in the picture. `box` is x, y, width, height in scene units. */
export interface DayObject extends DayWord {
  key: string;
  box: [number, number, number, number];
}

export type SceneId = 'morning' | 'dinner' | 'bedtime';
export type MomentId = SceneId | 'school';

export interface DayMoment {
  id: MomentId;
  name: string;
  place: string;
  phrase: DayWord;
  openLabel: string;
}

/** A moment with a picture to tap and a game in it. School has the note instead. */
export interface SceneMoment extends DayMoment {
  id: SceneId;
  tip: string;
  playLabel: string;
  doneTitle: string;
  doneText: string;
  objects: DayObject[];
}

export const hasScene = (moment: DayMoment): moment is SceneMoment => 'objects' in moment;

export const DAY_MOMENTS: (DayMoment | SceneMoment)[] = [
  {
    id: 'morning',
    name: 'Morning',
    place: 'Breakfast',
    phrase: { entryId: 'greetings.good_morning', chamorro: 'Buenas dias', english: 'Good morning' },
    tip: 'Say it when your child comes to the table. Then wait, and let them say it back.',
    openLabel: 'Go to breakfast',
    playLabel: 'Play: listen and find',
    doneTitle: 'Breakfast, done.',
    doneText: 'Tomorrow, be the first one to say it.',
    objects: [
      { key: 'mango', entryId: 'food.mango', chamorro: 'Mångga', english: 'Mango', box: [60, 168, 56, 54] },
      { key: 'egg', entryId: 'food.egg', chamorro: "Chåda'", english: 'Egg', box: [120, 178, 62, 48] },
      { key: 'water', entryId: 'food.water', chamorro: 'Hånom', english: 'Water', box: [188, 164, 50, 58] },
      { key: 'coffee', entryId: 'food.coffee', chamorro: 'Kafé', english: 'Coffee', box: [256, 160, 60, 62] },
    ],
  },
  {
    id: 'school',
    name: 'School',
    place: 'The note from school',
    phrase: { entryId: 'common_phrases.lets_go', chamorro: 'Nihi ta hånåo', english: "Let's go" },
    openLabel: 'Read the school note',
  },
  {
    id: 'dinner',
    name: 'Dinner',
    place: 'Dinner outside',
    phrase: { entryId: 'food.delicious', chamorro: "Månnge'", english: 'Delicious' },
    tip: 'Taste something and say it. Let your child try a bite and tell you too.',
    openLabel: 'Sit down to dinner',
    playLabel: 'Play: listen and find',
    doneTitle: 'Dinner, done.',
    doneText: 'Whoever cooked would like to hear it.',
    objects: [
      { key: 'rice', entryId: 'food.cooked_rice', chamorro: "Hineksa'", english: 'Cooked rice', box: [50, 180, 62, 56] },
      { key: 'fish', entryId: 'food.fish', chamorro: 'Guihan', english: 'Fish', box: [120, 190, 78, 48] },
      { key: 'vegetables', entryId: 'food.vegetable', chamorro: 'Gollai', english: 'Vegetables', box: [206, 180, 60, 56] },
      { key: 'soup', entryId: 'food.soup_stew', chamorro: 'Kåddo', english: 'Soup, stew', box: [280, 172, 68, 64] },
    ],
  },
  {
    id: 'bedtime',
    name: 'Bedtime',
    place: 'Bedtime',
    phrase: { entryId: 'greetings.good_evening_night', chamorro: 'Buenas noches', english: 'Good night' },
    tip: 'Say it last, when the light goes off. It also means good evening.',
    openLabel: 'Go to bedtime',
    playLabel: 'Play: light the stars',
    doneTitle: 'Lights out.',
    doneText: 'That was the whole day. It starts again in the morning.',
    objects: [
      { key: 'child', entryId: 'family.child', chamorro: 'Påtgon', english: 'Child', box: [78, 170, 54, 56] },
      { key: 'toyfish', entryId: 'food.fish', chamorro: 'Guihan', english: 'Fish', box: [146, 178, 60, 48] },
      { key: 'mother', entryId: 'family.mother', chamorro: 'Nåna', english: 'Mother, mom', box: [234, 146, 58, 66] },
      { key: 'nightwater', entryId: 'food.water', chamorro: 'Hånom', english: 'Water', box: [312, 186, 48, 50] },
    ],
  },
];

/** Close-ups share a 4:3 frame so tap targets land the same way in all three. */
export const CLOSE_UP: Record<SceneId, [number, number, number, number]> = {
  morning: [40, 53, 320, 240],
  dinner: [40, 52, 320, 240],
  bedtime: [40, 55, 318, 238.5],
};

/**
 * What Bedtime's game says as it opens. "star" in the Revised Chamorro-English Dictionary and on
 * Chamoru.info. It isn't a lesson word yet, so it has no entry in the canonical list.
 */
export const STAR_WORD: DayWord = { entryId: 'day.star', chamorro: "Puti'on", english: 'Star' };

/** The five stars in the bedroom window, left to right. `x`, `y` are scene units. */
export const DAY_STARS = [
  { x: 98, y: 116 },
  { x: 149, y: 94 },
  { x: 200, y: 114 },
  { x: 251, y: 92 },
  { x: 302, y: 114 },
] as const;

export const DAY_NUMBERS: DayWord[] = [
  { entryId: 'numbers.one', chamorro: 'Unu', english: 'One' },
  { entryId: 'numbers.two', chamorro: 'Dos', english: 'Two' },
  { entryId: 'numbers.three', chamorro: 'Tres', english: 'Three' },
  { entryId: 'numbers.four', chamorro: 'Kuåtro', english: 'Four' },
  { entryId: 'numbers.five', chamorro: 'Sinko', english: 'Five' },
];

/** Said all day long, so they sit under the day on Home. */
export interface EverydayPhrase extends DayWord {
  /** The recording's key in audio_manifest.json. A key that misses would ask the live speech service. */
  soundKey: string;
  when: string;
}

export const EVERYDAY_PHRASES: EverydayPhrase[] = [
  { entryId: 'greetings.how_are_you', chamorro: 'Håfa tatatmånu hao?', english: 'How are you?', soundKey: 'Håfa tatatmånu hao?', when: 'After hello' },
  { entryId: 'greetings.thank_you', chamorro: "Si Yu'os Ma'åse'", english: 'Thank you', soundKey: "Si Yu'os Ma'åse'!", when: 'When someone helps' },
  { entryId: 'common_phrases.please', chamorro: 'Pot fabot', english: 'Please', soundKey: 'Pot fabot', when: 'Asking for something' },
  { entryId: 'common_phrases.what_are_you_doing', chamorro: 'Håfa bidåda-mu?', english: 'What are you doing?', soundKey: 'Håfa bidåda-mu?', when: 'It’s too quiet' },
  { entryId: 'common_phrases.say_that_again', chamorro: 'Atgun sumångan ennåo', english: 'Say that again', soundKey: 'Atgun sumångan ennåo', when: 'You missed it' },
  { entryId: 'common_phrases.i_dont_understand', chamorro: 'Ti hu komprende', english: "I don't understand", soundKey: 'Ti hu komprende', when: 'You’re still learning' },
  { entryId: 'basics.yes', chamorro: 'Hunggan', english: 'Yes', soundKey: 'Hunggan', when: 'Any time' },
  { entryId: 'greetings.see_you_tomorrow', chamorro: "Asta agupa'", english: 'See you tomorrow', soundKey: "Asta agupa'", when: 'Leaving school or work' },
];

const guamClock = new Intl.DateTimeFormat('en-US', { timeZone: 'Pacific/Guam', hour: 'numeric', minute: '2-digit' });
const guamHour = new Intl.DateTimeFormat('en-US', { timeZone: 'Pacific/Guam', hour: 'numeric', hourCycle: 'h23' });

/** The clock on Guam, e.g. "7:20 AM", and the part of the day it falls in. */
export function guamNow(now = new Date()): { time: string; index: number } {
  const hour = Number(guamHour.format(now));
  const index = hour >= 4 && hour < 7 ? 0 : hour >= 7 && hour < 16 ? 1 : hour >= 16 && hour < 19 ? 2 : 3;
  return { time: guamClock.format(now), index };
}
