import { useMemo, useState } from 'react';
import { getCuratedConceptId } from '../data/conceptEvidence';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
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

/** The words of a word game: our own decks, or a topic of the dictionary. `fits` says which words the game can use. */
export function useGameWords({ first, count, least, fits }: { first: string; count: number; least: number; fits: (word: PlayWord) => boolean }) {
  const [source, setSource] = useState<WordSource>('beginner');
  const [topicId, setTopicId] = useState(first);
  const { data: list } = useVocabularyCategories();
  const dictionary = useDictionaryFlashcards(topicId, count, true, source === 'challenge');

  const topics = useMemo(() => source === 'beginner'
    ? Object.keys(DEFAULT_FLASHCARD_DECKS).filter(id => deckWords(id).filter(fits).length >= least).map(id => ({ id, name: TOPIC_NAMES[id] ?? DEFAULT_FLASHCARD_DECKS[id].displayName }))
    : (list?.categories ?? []).filter(one => one.word_count >= least).map(one => ({ id: one.id, name: one.title })), [source, list, fits, least]);
  const words = useMemo(() => (source === 'beginner' ? deckWords(topicId)
    : (dictionary.data?.cards ?? []).map(card => ({ chamorro: card.front, english: card.back, also_means: card.also_means }))).filter(fits), [source, topicId, dictionary.data, fits]);

  return {
    source, topics, words,
    /** The topic's full name. */
    title: (source === 'beginner' ? DEFAULT_FLASHCARD_DECKS[topicId]?.displayName : list?.categories.find(one => one.id === topicId)?.title) ?? topicId,
    topic: topics.find(one => one.id === topicId) ?? { id: topicId, name: TOPIC_NAMES[topicId] ?? topicId },
    /** Why a game can't start yet. */
    waiting: words.length >= least ? '' : source === 'challenge' && dictionary.isLoading ? 'Getting the words…'
      : source === 'challenge' && dictionary.isError ? 'The dictionary didn’t load. Please try again later.' : 'This topic has too few words for this game.',
    setTopicId,
    setSource: (next: WordSource) => {
      if (next === source) return;
      setSource(next);
      setTopicId(next === 'beginner' ? first : list?.categories[0]?.id ?? 'greetings');
    },
  };
}

export type GameWords = ReturnType<typeof useGameWords>;
