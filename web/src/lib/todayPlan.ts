import type {
  AllProgressData,
  RecommendedData,
  SRSummaryData,
  WeakAreasData,
  XPData,
} from '../hooks/useHomepageData';
import type { UserPreferences } from '../hooks/useUserPreferences';
import { DEFAULT_DAILY_SESSION_MINUTES, wantsPictures } from '../data/learningPreferences';
import { ALL_TOPICS, getTopic } from '../data/learningPath';
import { nextLesson } from './nextLesson';
import { getLessonPractice, withLearningContext } from './lessonPractice';
import { appRoutes } from './routes';

export type TodayActivityKind = 'review' | 'lesson' | 'listen' | 'practice' | 'play';

export interface TodayActivity {
  id: string;
  kind: TodayActivityKind;
  title: string;
  description: string;
  minutes: number;
  to: string;
  /** A lesson they have opened before and not finished. */
  begun?: boolean;
}

/** What the day was planned for. `pictures` starts with a listening game; `quiet` is for the same learner when that game can't be played. */
export type TodayShape = 'standard' | 'pictures' | 'quiet';

/** The Sound Match topics that are lessons too, by topic id. */
export const PICTURE_TOPICS = ['animals', 'colors', 'food', 'numbers'];

export interface TodayPlan {
  /** Not in a plan kept by an older page: that one is `standard`. */
  shape?: TodayShape;
  budgetMinutes: number;
  remainingMinutes: number;
  totalMinutes: number;
  goalComplete: boolean;
  goalDisabled: boolean;
  headline: string;
  summary: string;
  primaryLabel: string;
  activities: TodayActivity[];
}

export interface TodayPlanInput {
  preferences: UserPreferences;
  recommended: RecommendedData | null;
  /** Names the lesson when it's there. Without it, the server's own advice does. */
  allProgress?: AllProgressData | null;
  srSummary: SRSummaryData | null;
  weakAreas: WeakAreasData | null;
  xp: XPData | null;
  /** Whether a listening game can be started and heard now. */
  canListen?: boolean;
}

/** The step for the cards that are due. */
export const DUE_REVIEW = 'due-review';
/** With the count of now, or without one where it isn't known. */
export const dueTitle = (due?: number) => due ? `Review ${due} due card${due === 1 ? '' : 's'}` : due === 0 ? 'No cards to review now' : 'Review due cards';

/** The plan's listening game. */
export const SOUND_MATCH = '/games/sound-match';

function withTodayContext(path: string, topic: NonNullable<RecommendedData['topic']>) {
  const canonicalTopic = getTopic(topic.id);
  if (
    !canonicalTopic
    || canonicalTopic.flashcardCategory !== topic.flashcard_category
    || canonicalTopic.quizCategory !== topic.quiz_category
  ) {
    return path;
  }
  return withLearningContext(path, canonicalTopic, { source: 'today' });
}

/** The same lesson as on Lessons and Progress. Once every lesson is done, the server says which one to see again. */
function sameLesson(recommended: RecommendedData | null, all?: AllProgressData | null): RecommendedData | null {
  const next = all && nextLesson(all);
  const item = next && all.topics.find(one => one.topic.id === next.topic.id);
  if (!recommended || !next || !item || item.topic.id === recommended.topic?.id) return recommended;
  return { ...recommended, topic: item.topic, progress: item.progress, recommendation_type: next.started ? 'continue' : 'next' };
}

export function buildTodayPlan({
  preferences,
  recommended: advised,
  allProgress,
  srSummary,
  weakAreas,
  xp,
  canListen = true,
}: TodayPlanInput): TodayPlan {
  // Time is an estimate for planning, never a claim about activity recorded.
  const budgetMinutes = xp?.daily_goal_minutes || DEFAULT_DAILY_SESSION_MINUTES;
  const recommended = sameLesson(advised, allProgress);
  const fallback = ALL_TOPICS[0];
  const topic = recommended?.topic ?? (recommended?.recommendation_type === 'complete' ? {
    ...fallback, estimated_minutes: fallback.estimatedMinutes,
    flashcard_category: fallback.flashcardCategory, quiz_category: fallback.quizCategory,
  } : null);
  const canonicalTopic = topic ? getTopic(topic.id) : undefined;
  const dueCount = srSummary?.due_today ?? 0;
  const pictures = wantsPictures(preferences);
  const activities: TodayActivity[] = [];
  if (pictures && canListen) {
    const played = getTopic(topic && PICTURE_TOPICS.includes(topic.id) ? topic.id : 'animals')!;
    activities.push({
      id: `listen-${played.id}`, kind: 'play', title: `Sound Match: ${played.title}`,
      description: 'Hear a word and tap its picture. No reading needed.', minutes: 3,
      to: withLearningContext(`${SOUND_MATCH}?play=${played.flashcardCategory}`, played, { source: 'today' }),
    });
  }
  if (dueCount > 0) {
    activities.push({
      id: DUE_REVIEW, kind: 'review', title: dueTitle(dueCount),
      description: 'Refresh what you learned before adding more.',
      minutes: Math.min(4, Math.max(2, Math.ceil(dueCount / 5))), to: '/flashcards/review',
    });
  } else if (weakAreas?.recommendation && !pictures) {
    const weak = weakAreas.recommendation;
    const weakTopic = ALL_TOPICS.find(candidate => candidate.quizCategory === weak.category_id);
    activities.push({
      id: `weak-${weak.category_id}`, kind: 'review', title: `Review ${weak.category_title || weak.category_id}`,
      description: 'Revisit a weaker area with a short quiz.', minutes: 4,
      to: weakTopic ? withLearningContext(appRoutes.quiz(weak.category_id), weakTopic, { source: 'today' })
        : appRoutes.quiz(weak.category_id),
    });
  }
  if (topic) {
    activities.push({
      id: `lesson-${topic.id}`, kind: 'lesson',
      title: `${recommended?.recommendation_type === 'complete' ? 'Revisit' : recommended?.recommendation_type === 'continue' ? 'Continue' : 'Learn'} ${topic.title}`,
      description: pictures
        ? 'Listen to each card, reveal its meaning, then try a short quiz.' : topic.description,
      minutes: topic.estimated_minutes, to: withTodayContext(appRoutes.lesson(topic.id), topic),
      ...(recommended?.recommendation_type === 'continue' && { begun: true }),
    });
    const practice = canonicalTopic && !pictures ? getLessonPractice(canonicalTopic, { source: 'today' }) : null;
    if (practice) activities.push({
      id: `use-${topic.id}`, kind: 'play', title: `Use ${topic.title}`,
      description: practice.description, minutes: 3, to: practice.href,
    });
  }
  if (!activities.length) activities.push({
    id: 'review-path', kind: 'lesson', title: 'Choose a topic to revisit',
    description: 'You have completed the path. Keep recall fresh with another lesson.',
    minutes: 5, to: '/learning',
  });
  const shape: TodayShape = !pictures ? 'standard' : canListen ? 'pictures' : 'quiet';
  // With no game to begin with, this learner begins with the lesson, and its cards to review come after.
  if (shape === 'quiet') activities.sort((a, b) => Number(b.kind === 'lesson') - Number(a.kind === 'lesson'));
  return {
    shape,
    budgetMinutes, remainingMinutes: budgetMinutes,
    totalMinutes: activities.reduce((sum, activity) => sum + activity.minutes, 0),
    goalComplete: false, goalDisabled: false,
    headline: 'Your session for today',
    summary: 'Review, learn, and use what you know. Finish at your own pace.',
    primaryLabel: 'Start today', activities,
  };
}
