import { findCuratedConceptIndex } from '../data/conceptEvidence';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { answersInChamorro } from './quizWords';

interface Answer { question_text: string; correct_answer: string; is_correct: boolean; is_close?: boolean | null; concept_id?: string | null }

/** The Chamorro words behind the wrong answers of a quiz, each one once. A close answer isn't a miss. */
export function missedWords(answers: Answer[], deck: string): string[] {
  const words = answers.filter(answer => !answer.is_correct && !answer.is_close).flatMap(({ question_text, correct_answer, concept_id }) => {
    const at = concept_id ? findCuratedConceptIndex(deck, concept_id) : null;
    const card = at === null ? undefined : DEFAULT_FLASHCARD_DECKS[deck]?.cards[at]?.front;
    return card ?? (answersInChamorro(question_text) ? correct_answer : []);
  });
  return [...new Set(words)];
}
