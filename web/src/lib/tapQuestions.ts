/*
 * A lesson for a child, or for anyone who asked for sound and pictures first: a few cards at a time,
 * and a quiz about those cards with every answer there to tap. Nothing is added to what the lesson
 * teaches: the choices are the same deck's own cards.
 */
import { getCuratedDeckConceptIds, getQuestionConceptId } from '../data/conceptEvidence';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import type { LearningTopic } from '../data/learningPath';
import { judgeAnswer, QUIZ_CATEGORIES, type QuizQuestion } from '../data/quizData';
import { answersInChamorro } from './quizWords';

const MOST_CARDS = 7;
const QUESTIONS = 5;
const CHOICES = 4;

/** Where the set with this card starts and ends. A longer deck is split into even sets, so none is left with one card. */
export function cardSet(count: number, index: number): { from: number; to: number } {
  const size = Math.ceil(count / Math.ceil(count / MOST_CARDS)) || 1;
  const from = Math.floor(Math.min(index, count - 1) / size) * size;
  return { from, to: Math.min(from + size, count) };
}

/** The same number for the same question each time, so a quiz that is opened again has its choices in the same places. */
const numberFor = (id: string) => [...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);

function choices(id: string, right: string, others: string[]): string[] {
  const at = numberFor(id);
  const wrong = [...new Set(others)].filter(other => other !== right);
  const picked = [...wrong.slice(at % wrong.length), ...wrong.slice(0, at % wrong.length)].slice(0, CHOICES - 1);
  picked.splice(at % CHOICES, 0, right);
  return picked;
}

const meanings = (english: string) => english.toLowerCase().replace(/\(.*?\)/g, '').split('/').map(one => one.trim());
/** "End / Finish" is no wrong choice beside "Finish / Complete". */
const sameMeaning = (one: string, other: string) => meanings(one).some(meaning => meanings(other).includes(meaning));

const cardsOf = (topic: LearningTopic) => DEFAULT_FLASHCARD_DECKS[topic.flashcardCategory]?.cards ?? [];

/** A question to type an answer to, with choices instead. */
export function asTap(question: QuizQuestion, topic: LearningTopic): QuizQuestion {
  if (question.type !== 'type_answer') return question;
  const chamorro = answersInChamorro(question.question);
  const sides = cardsOf(topic).map(card => ({ side: chamorro ? card.front : card.back, english: card.back }));
  const own = sides.find(({ side }) => judgeAnswer(question, side) === 'correct');
  const right = own?.side ?? question.correctAnswer[0].toUpperCase() + question.correctAnswer.slice(1);
  const meaning = own?.english ?? (chamorro ? '' : right);
  // Nothing that is right too, or nearly right.
  const wrong = sides.filter(({ side, english }) => judgeAnswer(question, side) === 'incorrect' && !sameMeaning(english, meaning)).map(({ side }) => side);
  return { ...question, type: 'multiple_choice', question: question.question.replace(/^Type (the Chamorro word for .+)$/, 'What is $1?'), correctAnswer: right, acceptableAnswers: undefined, options: choices(question.id, right, wrong) };
}

const CARD = /^card:([a-z-]+):(\d+)$/;

/** "What does this card mean?", for a card the quiz has no question about. */
export function cardQuestion(id: string, topic: LearningTopic): QuizQuestion | undefined {
  const [, category, index] = CARD.exec(id) ?? [];
  const card = category === topic.flashcardCategory ? cardsOf(topic)[Number(index)] : undefined;
  if (!card) return undefined;
  return {
    id, type: 'multiple_choice', question: `What does "${card.front}" mean?`, correctAnswer: card.back,
    options: choices(id, card.back, cardsOf(topic).filter(other => !sameMeaning(other.back, card.back)).map(other => other.back)),
    explanation: `"${card.front}" means "${card.back}".`,
  };
}

/** The quiz about the set with this card. */
export function tapQuiz(topic: LearningTopic, cardIndex: number, random = Math.random): QuizQuestion[] {
  const concepts = getCuratedDeckConceptIds(topic.flashcardCategory);
  const { from, to } = cardSet(cardsOf(topic).length, cardIndex);
  const shuffled = <T,>(list: T[]) => list.map(one => [random(), one] as const).sort(([a], [b]) => a - b).map(([, one]) => one);
  const cardOf = (question: QuizQuestion) => concepts.indexOf(getQuestionConceptId(question.id) ?? '');
  const written = shuffled((QUIZ_CATEGORIES.find(({ id }) => id === topic.quizCategory)?.questions ?? [])
    .filter(question => question.type !== 'fill_blank' && cardOf(question) >= from && cardOf(question) < to)).slice(0, QUESTIONS);
  const unasked = Array.from({ length: to - from }, (_, at) => from + at).filter(index => !written.some(question => cardOf(question) === index));
  const made = shuffled(unasked).slice(0, QUESTIONS - written.length).map(index => cardQuestion(`card:${topic.flashcardCategory}:${index}`, topic)!);
  return shuffled([...written.map(question => asTap(question, topic)), ...made]);
}
