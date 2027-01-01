import { browserStorage, tabStorage } from './browserStorage';
import { guamDay } from './todaySession';
import type { Answered } from '../components/study/AnswerList';
import { CURATED_CONCEPT_MANIFEST } from '../data/conceptEvidence';
export type LessonStep = 'intro' | 'flashcards' | 'quiz' | 'complete';
export interface LessonResume {
  step: LessonStep;
  cardIndex: number;
  viewed: number[];
  score: number | null;
  saved: boolean;
  /** What was asked in the quiz, for the result. */
  answers?: Answered[];
  xpPending?: boolean;
  cardOrderSignature?: string;
  updatedAt: number;
}
export const emptyLessonResume = (): LessonResume => ({ step: 'intro', cardIndex: 0, viewed: [0], score: null, saved: false, updatedAt: Date.now() });
/** The same cards once more, after a quiz about them that wasn't passed. Cards of another set stay seen. */
export const cardsAgain = ({ viewed }: LessonResume, { from, to }: { from: number; to: number }): LessonResume =>
  ({ ...emptyLessonResume(), step: 'flashcards', cardIndex: from, viewed: [...viewed.filter(index => index < from || index >= to), from] });
/** The owner of a lesson done without an account. */
export const GUEST = 'guest';
const storeFor = (owner: string) => owner === GUEST ? tabStorage : browserStorage;
const key = (owner: string, topic: string) => `hafagpt_lesson_resume_v1_${owner}_${topic}`;
export function loadLessonResume(owner: string, topic: string, cardCount: number): LessonResume {
  try {
    const raw = storeFor(owner).get(key(owner, topic));
    let value = raw ? JSON.parse(raw) as LessonResume : null;
    const sourceIndices = CURATED_CONCEPT_MANIFEST.card_source_indices?.[topic];
    // Earlier saves use the original source positions. Migrate those positions
    // once so removing a held card neither reassigns exposure nor loses a
    // pending lesson result. New saves carry the current order signature.
    if (value && sourceIndices && value.cardOrderSignature === undefined
      && Number.isInteger(value.cardIndex) && value.cardIndex >= 0
      && value.cardIndex <= Math.max(...sourceIndices)
      && Array.isArray(value.viewed)
      && value.viewed.every(index => Number.isInteger(index) && index >= 0 && index <= Math.max(...sourceIndices))) {
      const previous = value;
      const nextIndex = sourceIndices.findIndex(index => index >= previous.cardIndex);
      const cardIndex = nextIndex < 0 ? sourceIndices.length - 1 : nextIndex;
      const viewed = sourceIndices.flatMap((sourceIndex, index) => previous.viewed.includes(sourceIndex) ? [index] : []);
      value = { ...value, cardIndex, viewed: [...new Set([...viewed, cardIndex])], cardOrderSignature: sourceIndices.join(',') };
    }
    if (value && ['intro', 'flashcards', 'quiz', 'complete'].includes(value.step)
      && (!sourceIndices || value.cardOrderSignature === sourceIndices.join(','))
      && Number.isInteger(value.cardIndex) && value.cardIndex >= 0 && value.cardIndex < Math.max(1, cardCount)
      && Array.isArray(value.viewed) && value.viewed.every(index => Number.isInteger(index) && index >= 0 && index < cardCount)
      && (value.score === null || (Number.isInteger(value.score) && value.score >= 0 && value.score <= 100))
      && (value.xpPending === undefined || typeof value.xpPending === 'boolean')
      && typeof value.saved === 'boolean' && Number.isFinite(value.updatedAt)
      && Date.now() - value.updatedAt < 30 * 24 * 60 * 60 * 1000
      && (value.step !== 'complete' || value.score !== null)) {
      if (value.step === 'complete' && value.saved && !value.xpPending && guamDay(new Date(value.updatedAt)) !== guamDay()) return emptyLessonResume();
      if (!Array.isArray(value.answers) || !value.answers.every(one => one && typeof one.question === 'string' && typeof one.said === 'string' && typeof one.answer === 'string' && ['correct', 'close', 'incorrect'].includes(one.verdict))) delete value.answers;
      return value;
    }
  } catch { /* Optional browser state may be malformed. */ }
  return emptyLessonResume();
}
export function saveLessonResume(owner: string, topic: string, value: LessonResume) {
  return storeFor(owner).set(key(owner, topic), JSON.stringify({ ...value, cardOrderSignature: CURATED_CONCEPT_MANIFEST.card_source_indices?.[topic]?.join(','), updatedAt: Date.now() }));
}
export function clearLessonResume(owner: string, topic: string) { storeFor(owner).remove(key(owner, topic)); }
