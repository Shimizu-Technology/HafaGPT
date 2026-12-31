/**
 * Everything the "note from school" preview says in Chamorro.
 *
 * Each term is copied exactly from api/language_content/canonical_vocabulary.json
 * (`entryId` is its id there) and NotePreview.test.tsx fails if one drifts. The
 * note's own sentences are English on purpose: no Chamorro is composed here.
 */
export type PictureId = 'hand' | 'rice' | 'vegetables' | 'water' | 'shirt' | 'envelope' | 'fish' | 'coffee';

export interface NoteWord {
  id: string;
  entryId: string;
  chamorro: string;
  /** Lower-case gloss, so it reads as part of the note's sentence. */
  english: string;
  /**
   * The key of this word's recording in audio_manifest.json. Two greetings are
   * stored there with an exclamation mark. A key that misses would make the
   * sound button ask the live speech service for new audio.
   */
  soundKey: string;
  picture: PictureId;
}

export interface NoteAskedWord extends NoteWord {
  /** An ordinary moment this week when the word fits. */
  whenToSay: string;
}

export const NOTE_WORDS = [
  { id: 'hafa-adai', entryId: 'greetings.hello', chamorro: 'Håfa Adai', english: 'hello', soundKey: 'Håfa Adai!', picture: 'hand', whenToSay: 'Say it at drop-off.' },
  { id: 'hineksa', entryId: 'food.cooked_rice', chamorro: "Hineksa'", english: 'cooked rice', soundKey: "Hineksa'", picture: 'rice', whenToSay: 'Say it when you serve dinner.' },
  { id: 'gollai', entryId: 'food.vegetable', chamorro: 'Gollai', english: 'vegetables', soundKey: 'Gollai', picture: 'vegetables', whenToSay: 'Say it at the store.' },
  { id: 'hanom', entryId: 'food.water', chamorro: 'Hånom', english: 'water', soundKey: 'Hånom', picture: 'water', whenToSay: 'Say it when you fill a bottle.' },
  { id: 'agaga', entryId: 'colors.red', chamorro: "Agaga'", english: 'red', soundKey: "Agaga'", picture: 'shirt', whenToSay: 'Say it when you pick out clothes.' },
  { id: 'si-yuos-maase', entryId: 'greetings.thank_you', chamorro: "Si Yu'os Ma'åse'", english: 'thank you', soundKey: "Si Yu'os Ma'åse'!", picture: 'envelope', whenToSay: 'Say it to the teacher.' },
] as const satisfies readonly NoteAskedWord[];

export type NoteWordId = (typeof NOTE_WORDS)[number]['id'];

/** On the shelf in the packing screen, but not in the note. */
export const EXTRA_ITEMS = [
  { id: 'guihan', entryId: 'food.fish', chamorro: 'Guihan', english: 'fish', soundKey: 'Guihan', picture: 'fish' },
  { id: 'kafe', entryId: 'food.coffee', chamorro: 'Kafé', english: 'coffee', soundKey: 'Kafé', picture: 'coffee' },
] as const satisfies readonly NoteWord[];

export interface NoteLine {
  wordId: NoteWordId;
  before: string;
  /** Punctuation that must stay on the word's line. */
  tail?: string;
  after: string;
}

export const NOTE_GREETING: NoteLine = { wordId: 'hafa-adai', before: '', tail: ',', after: ' families!' };
export const NOTE_BODY = 'Our class will share lunch together this Friday. Please send your child with:';
export const NOTE_LIST: readonly NoteLine[] = [
  { wordId: 'hineksa', before: 'a pot of ', after: ' to share' },
  { wordId: 'gollai', before: 'cut ', after: ' for the table' },
  { wordId: 'hanom', before: 'a bottle of ', after: '' },
  { wordId: 'agaga', before: 'something ', after: ' for our photo' },
];
export const NOTE_THANKS: NoteLine = { wordId: 'si-yuos-maase', before: '', tail: ',', after: ' everyone!' };

export function noteWord(id: NoteWordId): NoteAskedWord {
  return NOTE_WORDS.find(word => word.id === id)!;
}

/** Asked in a different order from the note, so the list can't be followed by position. */
export const PACK_ORDER: readonly NoteWordId[] = ['gollai', 'hanom', 'agaga', 'hineksa'];
export const PACK_LEAD: Partial<Record<NoteWordId, string>> = { agaga: 'Find something' };

/** What sits on the two shelves, left to right. */
export const SHELF: readonly string[] = ['hanom', 'guihan', 'agaga', 'kafe', 'hineksa', 'gollai'];

export const PICTURE_LABELS: Record<PictureId, string> = {
  hand: 'A waving hand',
  rice: 'A pot of rice',
  vegetables: 'Leafy greens and a carrot',
  water: 'A bottle of water',
  shirt: 'A red shirt',
  envelope: 'An envelope with a heart',
  fish: 'A fish',
  coffee: 'A cup of coffee',
};
