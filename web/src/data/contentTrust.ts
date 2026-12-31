export type ContentTrustLevel =
  | 'current_source'
  | 'source_backed'
  | 'developing'
  | 'ai_practice';

export interface ContentTrustSource {
  name: string;
  url?: string;
}

export interface ContentTrust {
  level: ContentTrustLevel;
  label: string;
  summary: string;
  sources: ContentTrustSource[];
  region?: string;
  orthography?: string;
  independentlyReviewed: boolean;
  notes?: string[];
}

export const TRUST_LEVEL_SURFACE_CLASSES: Record<ContentTrustLevel, string> = {
  current_source: 'border-teal-200 bg-teal-50 dark:border-teal-800 dark:bg-teal-950/30',
  source_backed: 'border-teal-200 bg-white dark:border-teal-800 dark:bg-brown-900',
  developing: 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30',
  ai_practice: 'border-cream-300 bg-cream-100 dark:border-brown-600 dark:bg-brown-900',
};

const KUMISION_WORD_LISTS: ContentTrustSource = {
  name: "Kumisión i Fino' CHamoru specialized lists",
  url: 'https://kumisionchamoru.guam.gov/listan-palabra-word-lists/listan-espesi%C7%BBt-specialized-lists/',
};

const HAFAGPT_CANONICAL: ContentTrustSource = {
  name: 'HåfaGPT vocabulary list',
};

/** The dictionaries that the entries of the HåfaGPT vocabulary list cite. */
const DICTIONARIES: ContentTrustSource[] = [
  { name: 'Chamorro-English Dictionary by Topping, Ogo, and Dungca' },
  { name: 'Revised Chamorro dictionary' },
  { name: 'Chamoru.info dictionary' },
];

const CHUNG_GRAMMAR: ContentTrustSource = {
  name: 'Chamorro Grammar by Sandra Chung',
  url: 'https://escholarship.org/uc/item/2sx7w4h5',
};

const GDOE_STANDARDS: ContentTrustSource = {
  name: 'GDOE CHamoru Language and Culture standards',
  url: 'https://ocpes.gdoe.net/programs/chamoru-language-and-culture',
};

export const TRUST_LABELS: Record<ContentTrustLevel, { label: string; description: string }> = {
  current_source: {
    label: 'Compared with official word lists',
    description: 'We compared the words with a current list from a named language authority, such as the Kumisión. No fluent speaker has checked the whole lesson.',
  },
  source_backed: {
    label: 'From published sources',
    description: 'The words come from the dictionaries and references named here. No fluent speaker has checked how HåfaGPT uses them.',
  },
  developing: {
    label: 'Not yet checked by a fluent speaker',
    description: 'HåfaGPT put this together for practice. Some words, spellings or sentences may be wrong.',
  },
  ai_practice: {
    label: 'AI practice',
    description: 'Generated during the session for low-stakes practice. It is not an authoritative correction or grade.',
  },
};

const SOURCE_BACKED_LESSON: ContentTrust = {
  level: 'source_backed',
  label: TRUST_LABELS.source_backed.label,
  summary: 'The main words come from the HåfaGPT vocabulary list and published dictionaries. Guam and CNMI spellings may both appear.',
  sources: [HAFAGPT_CANONICAL, ...DICTIONARIES],
  region: 'Guam and the Northern Marianas',
  orthography: 'Each word as its dictionary spells it',
  independentlyReviewed: false,
  notes: ['No teacher or fluent speaker has checked this lesson yet.'],
};

const CURRENT_GUAHAN_LESSON: ContentTrust = {
  level: 'current_source',
  label: TRUST_LABELS.current_source.label,
  summary: 'We compared the main words with the word lists the Kumisión has published for Guam.',
  sources: [KUMISION_WORD_LISTS],
  region: 'Guåhan',
  orthography: 'Utugrafihan CHamoru, Guåhan',
  independentlyReviewed: false,
  notes: ['Older and regional variants remain useful and may appear elsewhere in the dictionary.'],
};

const DEVELOPING_LESSON: ContentTrust = {
  level: 'developing',
  label: TRUST_LABELS.developing.label,
  summary: 'No teacher or fluent speaker has checked this lesson’s phrases and examples yet, so some may be wrong.',
  sources: [...DICTIONARIES, GDOE_STANDARDS],
  region: 'Not marked for every word yet',
  orthography: 'Each word as its source spells it',
  independentlyReviewed: false,
};

/** For decks people saved while the app could still write new cards. */
export const SAVED_DECK_CONTENT_TRUST: ContentTrust = {
  ...DEVELOPING_LESSON,
  summary: 'This deck can include cards written by AI. No fluent speaker has checked them, so some may be wrong.',
  sources: [HAFAGPT_CANONICAL, ...DICTIONARIES],
  notes: ['Look a word up in the dictionary before you rely on it.'],
};

const GRAMMAR_LESSON: ContentTrust = {
  ...DEVELOPING_LESSON,
  summary: 'The words come from published sources, but no fluent speaker has checked the sentences yet, so some may be wrong.',
  sources: [HAFAGPT_CANONICAL, CHUNG_GRAMMAR],
  notes: ['Treat examples as guided practice rather than a complete grammar rule.'],
};

const LESSON_TRUST_BY_CATEGORY: Record<string, ContentTrust> = {
  greetings: SOURCE_BACKED_LESSON,
  numbers: CURRENT_GUAHAN_LESSON,
  colors: SOURCE_BACKED_LESSON,
  family: SOURCE_BACKED_LESSON,
  food: SOURCE_BACKED_LESSON,
  animals: SOURCE_BACKED_LESSON,
  phrases: SOURCE_BACKED_LESSON,
  body: SOURCE_BACKED_LESSON,
  days: CURRENT_GUAHAN_LESSON,
  months: CURRENT_GUAHAN_LESSON,
  questions: GRAMMAR_LESSON,
  verbs: GRAMMAR_LESSON,
  sentences: GRAMMAR_LESSON,
};

/** Resolve the shared trust profile used by a lesson and its linked activities. */
export function getLessonTrust(category: string): ContentTrust {
  return LESSON_TRUST_BY_CATEGORY[category] ?? DEVELOPING_LESSON;
}

export type FlashcardContentSource = 'curated' | 'dictionary';

/** Resolve flashcard trust from the cards actually loaded rather than the URL mode. */
export function getFlashcardTrust(
  source: FlashcardContentSource,
  category: string,
  dictionaryTrust?: ContentTrust,
): ContentTrust {
  if (source === 'dictionary') return dictionaryTrust ?? DICTIONARY_CONTENT_TRUST;
  return getLessonTrust(category);
}

/** Resolve trust for one card. A dictionary card may carry its own. */
export function getFlashcardTrustForCard(
  card: { contentSource: FlashcardContentSource; trust?: ContentTrust },
  category: string,
  dictionaryTrust?: ContentTrust,
): ContentTrust {
  return card.trust ?? getFlashcardTrust(card.contentSource, category, dictionaryTrust);
}

export const STORY_CONTENT_TRUST: ContentTrust = {
  level: 'developing',
  label: TRUST_LABELS.developing.label,
  summary: 'HåfaGPT put this story together for reading practice. No fluent speaker has checked its Chamorro, translation or notes yet, so some may be wrong.',
  sources: [HAFAGPT_CANONICAL, ...DICTIONARIES],
  region: 'Not marked for every word yet',
  orthography: 'Different from story to story',
  independentlyReviewed: false,
};

export const CONVERSATION_CONTENT_TRUST: ContentTrust = {
  level: 'ai_practice',
  label: TRUST_LABELS.ai_practice.label,
  summary: 'The scenario gives the AI a guided setting and useful phrases, but its replies, translations, suggestions, and scores are generated live.',
  sources: [HAFAGPT_CANONICAL],
  region: 'Not marked',
  orthography: 'Not checked',
  independentlyReviewed: false,
  notes: ['Use feedback as a practice suggestion, not as proof that a phrase is correct.'],
};

export const DICTIONARY_CONTENT_TRUST: ContentTrust = {
  level: 'source_backed',
  label: TRUST_LABELS.source_backed.label,
  summary: 'These entries come from the Revised Chamorro dictionary, published in the CNMI. Guåhan spelling may differ. Our copy is missing some meanings, and those words say so.',
  sources: [
    {
      name: 'Revised Chamorro dictionary',
      url: 'https://natibunmarianas.org/dictionary-introduction/',
    },
  ],
  region: 'CNMI',
  orthography: 'CNMI 2010',
  independentlyReviewed: false,
  notes: ["Where this dictionary's text came from, and permission to reuse it, are still being confirmed."],
};

export const GAME_CONTENT_TRUST: ContentTrust = {
  level: 'developing',
  label: TRUST_LABELS.developing.label,
  summary: 'Games use words from the lessons and the dictionary. No fluent speaker has checked the game word sets yet.',
  sources: [HAFAGPT_CANONICAL, ...DICTIONARIES],
  region: 'Different from game to game',
  orthography: 'Each word as its source spells it',
  independentlyReviewed: false,
  notes: ['A game result measures performance on that activity, not overall language proficiency.'],
};
