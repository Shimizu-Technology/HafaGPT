import { ArrowRight, History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { getQuizCategory, QUIZ_CATEGORIES } from '../data/quizData';
import { useRestorableViewParam } from '../hooks/useRestorableViewParam';
import { useLastQuizScores } from '../hooks/useStudyProgress';
import { useSubscription } from '../hooks/useSubscription';
import { useVocabularyCategories, type VocabularyCategory } from '../hooks/useVocabularyQuery';
import { backToPlace } from '../lib/cameFrom';
import { unfinishedQuizzes } from '../lib/standaloneQuizResume';
import { petalsFor } from '../lib/deckRatings';
import { Button } from './Button';
import { Bloom } from './day/DayScenes';
import './day/day.css';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { QuizRow } from './study/QuizRow';
import { SourceSwitch } from './study/SourceSwitch';

const QUIZ_SOURCES = ['curated', 'dictionary'] as const;
const QUIZ_LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;
const SOURCE_NAMES = { curated: 'Guided quizzes', dictionary: 'Dictionary' };
const ASKED = 10;

const quizWords = (category: VocabularyCategory) => category.quiz_count ?? category.word_count;

export function QuizList() {
  const [source, setSource] = useRestorableViewParam('source', QUIZ_SOURCES, 'curated');
  const [level, setLevel] = useRestorableViewParam('level', QUIZ_LEVELS, 'Beginner');
  const { user } = useUser();
  const { data: vocabulary, isError, refetch } = useVocabularyCategories();
  const topics = vocabulary?.categories?.filter(category => category.word_count >= 10) ?? [];
  const words = topics.reduce((total, category) => total + quizWords(category), 0);
  const dictionary = source === 'dictionary';
  const opened = unfinishedQuizzes(user?.id ?? 'guest');
  const unfinished = opened.filter(quiz => quiz.answered > 0);
  const left = unfinished[0];
  // Only for someone the free limit applies to, and only once the server has said how many are used.
  const { usage, getCount, getLimit } = useSubscription();
  const limit = usage ? getLimit('quiz') ?? -1 : -1;
  const freeLeft = Math.max(0, limit - getCount('quiz'));
  const allowance = limit < 0 ? null
    : freeLeft ? `You have ${freeLeft} free ${freeLeft === 1 ? 'quiz' : 'quizzes'} left today. Opening a new one uses it.`
      : `You have used today’s ${limit} free quizzes.${opened.length ? ' You can still finish one you started.' : ''}`;
  const topicOf = (quiz: string) => quiz.slice(5);
  const nameOf = (quiz: string) => quiz.startsWith('dict-') ? `${vocabulary?.categories?.find(category => category.id === topicOf(quiz))?.title ?? `${topicOf(quiz)[0]?.toUpperCase()}${topicOf(quiz).slice(1)}`} (dictionary)` : getQuizCategory(quiz)?.title ?? 'your quiz';
  const scores = useLastQuizScores();
  /** Where this quiz was left, how the last time went, or what it holds. */
  const line = (quiz: string, holds: string) => {
    // One that was opened and not answered can still be opened when the free ones are used up.
    const mine = (limit >= 0 && !freeLeft ? opened : unfinished).find(item => item.category === quiz && item.count === ASKED);
    return mine ? <span className="font-semibold text-coral-700">Question {mine.at} of {mine.total}</span> : scores?.[quiz] ? <span className="font-semibold text-ink">Last score {scores[quiz].score} of {scores[quiz].total}</span> : holds;
  };
  const flower = (quiz: string) => scores?.[quiz] && <span aria-hidden="true"><Bloom petals={petalsFor(scores[quiz].score, scores[quiz].total)} className="h-9 w-9" /></span>;

  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Quizzes" subtitle="Find out what is sticking" spot="quiz" {...backToPlace()} maxWidthClassName={WIDE}
        trailing={(
          <Link to="/dashboard/quiz-history" className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-surface px-3 text-base font-semibold text-ink snug:gap-0 bigtext:h-[60px] bigtext:w-[60px] bigtext:min-w-0 bigtext:px-0">
            <History className="h-5 w-5" aria-hidden="true" /> <span className="snug:sr-only">History</span>
          </Link>
        )}
        below={left && (
          <Link to={`/quiz/${left.category}${left.count === ASKED && !left.category.startsWith('dict-') ? '' : `?count=${left.count}`}`} className="action-button action-primary min-h-[3.25rem] px-6 text-[1.0625rem]">
            Continue {nameOf(left.category)} <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" />
          </Link>
        )} />

      <main className={`mx-auto px-4 py-6 sm:py-8 ${WIDE}`}>
        <div className="flex flex-col gap-x-6 gap-y-2 lg:flex-row lg:items-center">
          <SourceSwitch label="Quiz source" names={SOURCE_NAMES} value={source} onChange={setSource} />
          <p className="min-h-12 text-base text-muted sm:min-h-0">{allowance ?? (dictionary ? `New questions each time${words ? `, from ${words.toLocaleString()} dictionary words` : ', from the dictionary'}.` : 'Choose or type your answers. Each one is explained.')}</p>
        </div>

        {!dictionary && (
          <div role="group" aria-label="Quiz level" className="mt-4 flex max-w-md flex-wrap gap-2 upto-[359px]:gap-1.5 bigtext:flex-col">
            {QUIZ_LEVELS.map(option => (
              <button key={option} type="button" aria-pressed={level === option} onClick={() => setLevel(option)}
                className={`min-h-11 flex-auto whitespace-nowrap rounded-full border px-2 text-base font-semibold upto-[359px]:px-1 ${level === option ? 'border-transparent bg-ink text-surface' : 'border-brown-300 text-ink dark:border-brown-500'}`}>{option}</button>
            ))}
          </div>
        )}

        <h2 className="sr-only">{dictionary ? 'Choose a dictionary topic' : `Choose ${level.toLowerCase()} quizzes`}</h2>
        {dictionary && !topics.length ? (
          isError || vocabulary
            ? <PageNotice alert title="The dictionary topics did not load" action={<Button size="large" onClick={() => void refetch()}>Try again</Button>}>Check your connection, then try again.</PageNotice>
            : <PageLoading label="Loading dictionary topics…" className="min-h-64" />
        ) : (
          <ul className="mt-3 grid gap-x-10 sm:grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
            {dictionary
              ? topics.map(topic => (
                <QuizRow key={topic.id} quiz={`dict-${topic.id}`} to={`/quiz/dict-${topic.id}?count=${ASKED}`} title={topic.title} end={flower(`dict-${topic.id}`)}>
                  {line(`dict-${topic.id}`, quizWords(topic) > ASKED ? `${ASKED} questions from ${quizWords(topic).toLocaleString()} words` : `Up to ${quizWords(topic)} questions`)}
                </QuizRow>
              ))
              : QUIZ_CATEGORIES.filter(category => category.difficulty === level).map(({ id, title, questions }) => (
                <QuizRow key={id} quiz={id} to={`/quiz/${id}`} title={title} end={flower(id)}>{line(id, `${questions.length} questions`)}</QuizRow>
              ))}
          </ul>
        )}
      </main>
    </LearnerPageShell>
  );
}
