import type { SpotName } from '../components/SpotArt';
import { TRIVIA_QUESTIONS } from '../data/triviaQuestions';
import type { MissedQuestion } from './gameMisses';
import { shuffle } from './listenRounds';

export const TRIVIA_ROUND = 10;

export interface TriviaTopic {
  id: string;
  name: string;
  spot: SpotName;
}
/** The topics, by the ids and names they have always been saved under. */
export const TRIVIA_TOPICS: TriviaTopic[] = [
  { id: 'all', name: 'All Categories', spot: 'questions' }, { id: 'culture', name: 'Culture', spot: 'celebration' }, { id: 'history', name: 'History', spot: 'stories' },
  { id: 'geography', name: 'Geography', spot: 'directions' }, { id: 'language', name: 'Language', spot: 'speech' }, { id: 'food', name: 'Food', spot: 'rice' },
  { id: 'nature', name: 'Nature', spot: 'weather' }, { id: 'modern', name: 'Modern', spot: 'house' },
];

export type TriviaLevel = 'easy' | 'medium' | 'hard';
/** Seconds for each question. */
export const TRIVIA_TIME: Record<TriviaLevel, number> = { easy: 30, medium: 20, hard: 10 };

export const questionsOf = (topic: string) => (topic === 'all' ? TRIVIA_QUESTIONS : TRIVIA_QUESTIONS.filter(question => question.category === topic));
export const dealTrivia = (topic: string) => shuffle(questionsOf(topic)).slice(0, TRIVIA_ROUND);

/** Questions missed in an earlier round, with today's answer. One that is no longer asked is left out. */
export const missedAgain = (missed: MissedQuestion[]) => missed.flatMap(({ question, said }) => {
  const asked = TRIVIA_QUESTIONS.find(one => one.question === question);
  return asked ? [{ question, said, timeUp: !said, answer: asked.options[asked.correctIndex], verdict: 'incorrect' as const, explanation: asked.explanation, chamorro: false }] : [];
});

/** What a right answer gives: more for the seconds that were left, and for each one in a row before it. */
export const triviaPoints = (secondsLeft: number, streak: number) => 100 + secondsLeft * 5 + streak * 10;
export const triviaStars = (right: number, total: number) => (right / total >= 0.8 ? 3 : right / total >= 0.5 ? 2 : 1);
