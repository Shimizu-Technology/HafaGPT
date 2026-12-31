import { isRetiredQuizQuestion } from '../data/historicalQuizQuestions';
import { TRUST_LABELS, type ContentTrust } from '../data/contentTrust';
import { getQuizCategory, type AnswerVerdict, type QuizQuestion } from '../data/quizData';
import { browserStorage } from './browserStorage';
import { createClientAttemptId } from './clientAttemptId';
export interface QuizResumeResult { question: QuizQuestion; userAnswer: string; isCorrect: boolean; isClose?: boolean }
export interface StandaloneQuizResume {
  version: 1;
  questions: QuizQuestion[];
  currentIndex: number;
  results: QuizResumeResult[];
  userAnswer: string;
  answerState: 'unanswered' | AnswerVerdict;
  attemptId: string;
  startedAt: number;
  /** How long the quiz was open so far. A quiz kept by an older page has none. */
  spentMs?: number;
  /** A dictionary quiz's name, which otherwise comes with its questions. */
  title?: string;
  /** Whose quiz this is. A quiz kept by an older page has only its key. */
  owner?: string;
  updatedAt: number;
}
/** A close answer is neither right nor wrong, so it is not one of the scored results. */
export const verdictOf = (result: Pick<QuizResumeResult, 'isCorrect' | 'isClose'>): AnswerVerdict => result.isClose ? 'close' : result.isCorrect ? 'correct' : 'incorrect';
const PREFIX = 'hafagpt_standalone_quiz_v1_';
const key = (owner: string, category: string, count: number) => `${PREFIX}${owner}_${category}_${count}`;
/** The questions a guided quiz has now. A dictionary quiz keeps its own, so nothing limits it. */
export const askedNow = (category: string) => category.startsWith('dict-') ? undefined
  : new Set(getQuizCategory(category)?.questions.map(question => question.id) ?? []);
function validTrust(value: unknown) {
  if (value === undefined) return true;
  const trust = value as ContentTrust | null;
  return !!trust && Object.keys(TRUST_LABELS).includes(trust.level) && typeof trust.label === 'string' && typeof trust.summary === 'string'
    && Array.isArray(trust.sources) && trust.sources.every(source => typeof source?.name === 'string')
    && (trust.notes === undefined || Array.isArray(trust.notes));
}
function validQuestion(value: unknown): value is QuizQuestion {
  if (!value || typeof value !== 'object') return false;
  const question = value as QuizQuestion;
  return typeof question.id === 'string' && typeof question.question === 'string'
    && typeof question.correctAnswer === 'string' && validTrust(question.trust)
    && ['multiple_choice', 'fill_blank', 'type_answer'].includes(question.type)
    && (question.type !== 'multiple_choice' || (Array.isArray(question.options)
      && question.options.every(option => typeof option === 'string')
      && question.options.includes(question.correctAnswer)));
}
export function loadStandaloneQuiz(owner: string, category: string, count: number, allowedIds?: Set<string>): StandaloneQuizResume | null {
  try {
    const raw = browserStorage.get(key(owner, category, count));
    if (!raw) return null;
    const saved = JSON.parse(raw) as StandaloneQuizResume;
    if (saved.version !== 1 || (saved.owner !== undefined && saved.owner !== owner)
      || (saved.spentMs !== undefined && !(Number.isFinite(saved.spentMs) && saved.spentMs >= 0)) || !['undefined', 'string'].includes(typeof saved.title)
      || !Array.isArray(saved.questions) || !saved.questions.length || saved.questions.length > 100
      || !saved.questions.every(question => validQuestion(question) && (!allowedIds || allowedIds.has(question.id) || (category === 'verbs' && isRetiredQuizQuestion(question.id))))
      || new Set(saved.questions.map(question => question.id)).size !== saved.questions.length
      || !Number.isInteger(saved.currentIndex) || saved.currentIndex < 0 || saved.currentIndex >= saved.questions.length
      || !Array.isArray(saved.results) || ![saved.currentIndex, saved.currentIndex + 1].includes(saved.results.length)
      || !saved.results.every((result, index) => result && typeof result.userAnswer === 'string'
        && typeof result.isCorrect === 'boolean' && ['undefined', 'boolean'].includes(typeof result.isClose) && !(result.isClose && result.isCorrect) && result.question?.id === saved.questions[index].id)
      || typeof saved.userAnswer !== 'string' || !['unanswered', 'correct', 'close', 'incorrect'].includes(saved.answerState)
      || (saved.answerState === 'unanswered' ? saved.results.length !== saved.currentIndex
        : saved.results.length !== saved.currentIndex + 1 || verdictOf(saved.results[saved.currentIndex]) !== saved.answerState)
      || typeof saved.attemptId !== 'string' || !saved.attemptId || !Number.isFinite(saved.startedAt)
      || !Number.isFinite(saved.updatedAt) || Date.now() - saved.updatedAt > 30 * 86400000) return null;
    // Keep the answered prefix verbatim, including retired results and retry ID.
    // Only unanswered retired questions disappear; answers never move to new IDs.
    if (allowedIds && category === 'verbs') {
      const answeredCount = saved.results.length;
      const priorCurrentId = saved.questions[saved.currentIndex].id;
      const keep = (question: QuizQuestion, index: number) => index < answeredCount || allowedIds.has(question.id);
      const retainedBeforeCurrent = saved.questions.slice(0, saved.currentIndex).filter(keep).length;
      saved.questions = saved.questions.filter(keep);
      if (!saved.questions.length) return null;
      saved.currentIndex = Math.min(retainedBeforeCurrent, saved.questions.length - 1);
      const answer = saved.results[saved.currentIndex];
      saved.answerState = answer ? verdictOf(answer) : 'unanswered';
      if (saved.questions[saved.currentIndex].id !== priorCurrentId) saved.userAnswer = answer?.userAnswer ?? '';
    }
    return saved;
  } catch { return null; }
}
export function saveStandaloneQuiz(owner: string, category: string, count: number, saved: StandaloneQuizResume) {
  return browserStorage.set(key(owner, category, count), JSON.stringify({ ...saved, owner, updatedAt: Date.now() }));
}
/** The quizzes this learner left before the end on this browser, the latest first. `at` counts from 1. One that was only opened has no answers yet. */
export function unfinishedQuizzes(owner: string): { category: string; count: number; at: number; total: number; answered: number; leftAt: number }[] {
  let keys: string[] = [];
  try { keys = Object.keys(window.localStorage); } catch { /* No storage, so nothing was kept. */ }
  return keys.flatMap(name => {
    const place = name.startsWith(`${PREFIX}${owner}_`) && /^(.+)_(\d+)$/.exec(name.slice(PREFIX.length + owner.length + 1));
    if (!place) return [];
    const [, category, count] = place;
    const saved = loadStandaloneQuiz(owner, category, Number(count), askedNow(category));
    return saved ? [{ category, count: Number(count), at: saved.currentIndex + 1, total: saved.questions.length, answered: saved.results.length, leftAt: saved.updatedAt }] : [];
  }).sort((one, other) => other.leftAt - one.leftAt);
}
/** Add the time since the last answer to this attempt, if it's still kept here. A quiz that is finished or replaced stays as it is. */
export function keepQuizTime(owner: string, category: string, count: number, attemptId: string, spentMs: number) {
  const saved = loadStandaloneQuiz(owner, category, count, askedNow(category));
  if (saved?.attemptId !== attemptId || saved.spentMs === undefined || saved.spentMs >= spentMs) return;
  browserStorage.set(key(owner, category, count), JSON.stringify({ ...saved, spentMs }));
}
/** Only this attempt: another tab may have saved a newer quiz in the same place. */
export function clearStandaloneQuiz(owner: string, category: string, count: number, attemptId: string) {
  try {
    const saved = JSON.parse(browserStorage.get(key(owner, category, count)) ?? 'null') as StandaloneQuizResume | null;
    if (saved?.attemptId === attemptId) browserStorage.remove(key(owner, category, count));
  } catch { /* Not a quiz that could be resumed, so there is nothing to clear. */ }
}

/*
 * One start, one ID, kept until its questions are on the screen. Asking again
 * with the same ID counts as the same quiz, after a lost answer or a reload.
 */
const startKey = (owner: string, category: string, count: number) => `hafagpt_standalone_quiz_start_v1_${owner}_${category}_${count}`;
/** The ID of a start that was sent and hasn't opened yet. */
export function unopenedQuizStart(owner: string, category: string, count: number): string | null {
  const id = browserStorage.get(startKey(owner, category, count));
  return id && /^[\w.:-]{8,200}$/.test(id) ? id : null;
}
/** `stored` is false when the browser can't keep it, so only this page knows the ID. */
export function newQuizStart(owner: string, category: string, count: number): { id: string; stored: boolean } {
  const id = createClientAttemptId();
  return { id, stored: browserStorage.set(startKey(owner, category, count), id) };
}
/** Another tab may have sent a newer start since, so only this one is forgotten. */
export function forgetQuizStart(owner: string, category: string, count: number, id: string) {
  if (unopenedQuizStart(owner, category, count) === id) browserStorage.remove(startKey(owner, category, count));
}
