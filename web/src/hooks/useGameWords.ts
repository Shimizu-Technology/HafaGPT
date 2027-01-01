import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getCuratedConceptId } from '../data/conceptEvidence';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { askedTopic } from '../lib/playAgain';
import { useDictionaryFlashcards } from './useFlashcardsQuery';
import { useVocabularyCategories } from './useVocabularyQuery';

export type WordSource = 'beginner' | 'challenge';
export interface PlayWord {
  chamorro: string;
  english: string;
  conceptId?: string;
  /** Other meanings of the word, which keep it from a card for one of them. */
  also_means?: string[];
}

/** The decks' topics under the short names the games have always saved. */
export const TOPIC_NAMES: Record<string, string> = {
  greetings: 'Greetings', family: 'Family', numbers: 'Numbers', colors: 'Colors', food: 'Food', animals: 'Animals', body: 'Body',
  nature: 'Nature', places: 'Places', time: 'Time', verbs: 'Verbs', phrases: 'Phrases', 'common-phrases': 'Common',
};

const deckWords = (id: string): PlayWord[] => (DEFAULT_FLASHCARD_DECKS[id]?.cards ?? [])
  .map((card, at) => ({ chamorro: card.front, english: card.back, conceptId: getCuratedConceptId(id, at) }));

interface Live {
  source: WordSource;
  words: PlayWord[];
  /** The topic's full name. */
  title: string;
  topic: { id: string; name: string };
}

const howMany = (words: PlayWord[]) => words.length;

interface Needs {
  first: string;
  count: number;
  least: number;
  /** Which words the game can use. */
  fits: (word: PlayWord) => boolean;
  /** How many of them it can use together, when that is fewer. Counting may stop at `least`. */
  usable?: (words: PlayWord[]) => number;
}

/** The words of a word game: our own decks, or a topic of the dictionary. */
export function useGameWords({ first, count, least, fits, usable = howMany }: Needs) {
  const [asked] = useState(askedTopic(useLocation().search));
  const [source, setSource] = useState<WordSource>(asked?.dictionary ? 'challenge' : 'beginner');
  const [chosen, setTopicId] = useState(() => asked && (asked.dictionary || usable(deckWords(asked.id).filter(fits)) >= least) ? asked.id : first);
  const [picked, setPicked] = useState(false);
  const { data: list, isLoading: naming } = useVocabularyCategories();
  // Dictionary topics that turned out to have too few words this game can use.
  const [short, setShort] = useState<string[]>([]);

  const topics = useMemo(() => source === 'beginner'
    ? Object.keys(DEFAULT_FLASHCARD_DECKS).filter(id => usable(deckWords(id).filter(fits)) >= least).map(id => ({ id, name: TOPIC_NAMES[id] ?? DEFAULT_FLASHCARD_DECKS[id].displayName }))
    : (list?.categories ?? []).filter(one => (one.flashcard_count ?? one.word_count) >= least).map(one => ({ id: one.id, name: one.title })), [source, list, fits, least, usable]);

  // A round keeps the words and the topic it was started with, also when the dictionary loads again during it.
  const [round, setRound] = useState<Live | null>(null);

  // Nobody picked this topic from the list: it came with the address or with the change to the dictionary.
  // So when the game can't use it, or the dictionary doesn't have it, the first topic that works takes its place.
  const given = source === 'challenge' && !picked && !round;
  const works = (id: string) => !short.includes(id) && topics.some(one => one.id === id);
  const topicId = round ? round.topic.id : given && list && !works(chosen) ? topics.find(one => works(one.id))?.id ?? chosen : chosen;
  const dictionary = useDictionaryFlashcards(topicId, count, true, source === 'challenge');
  const words = useMemo(() => (source === 'beginner' ? deckWords(topicId)
    : (dictionary.data?.cards ?? []).map(card => ({ chamorro: card.front, english: card.back, also_means: card.also_means }))).filter(fits), [source, topicId, dictionary.data, fits]);

  const enough = useMemo(() => usable(words) >= least, [usable, words, least]);
  const tooFew = given && Boolean(dictionary.data) && !enough;
  useEffect(() => { if (tooFew) setShort(all => all.includes(topicId) ? all : [...all, topicId]); }, [tooFew, topicId]);

  const live: Live = {
    source, words,
    title: (source === 'beginner' ? DEFAULT_FLASHCARD_DECKS[topicId]?.displayName : list?.categories.find(one => one.id === topicId)?.title) ?? topicId,
    topic: topics.find(one => one.id === topicId) ?? { id: topicId, name: source === 'challenge' ? 'Dictionary topic' : TOPIC_NAMES[topicId] ?? topicId },
  };
  return {
    ...(round ?? live), topics,
    /** Why a game can't start yet. */
    waiting: round || enough && !(source === 'challenge' && naming) ? '' : source === 'challenge' && (dictionary.isLoading || naming) ? 'Getting the words…'
      : source === 'challenge' && dictionary.isError ? 'The dictionary didn’t load. Please try again later.' : 'This topic has too few words for this game.',
    /** Call it with the round's first words, and `release` when someone goes back to choose. */
    hold: () => setRound(round ?? live),
    release: () => setRound(null),
    setTopicId: (id: string) => { setPicked(true); setTopicId(id); },
    setSource: (next: WordSource) => {
      if (next === source) return;
      setSource(next);
      setPicked(false);
      setTopicId(next === 'beginner' ? first : list?.categories[0]?.id ?? 'greetings');
    },
  };
}

export type GameWords = ReturnType<typeof useGameWords>;
