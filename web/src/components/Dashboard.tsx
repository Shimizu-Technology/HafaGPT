import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { GUIDED_DECKS } from '../data/guidedDecks';
import { QUIZ_CATEGORIES } from '../data/quizData';
import { useInitUserData } from '../hooks/useConversationsQuery';
import { useGameStats } from '../hooks/useGamesQuery';
import { useQuizResultDetail, useQuizStats } from '../hooks/useQuizQuery';
import { useAllProgress } from '../hooks/useLearningPath';
import { useDueCards } from '../hooks/useSpacedRepetition';
import { useStreak, type StreakData } from '../hooks/useStreak';
import { useDeckRecord } from '../hooks/useStudyProgress';
import { missedWords } from '../lib/missedWords';
import { nextLesson } from '../lib/nextLesson';
import { dayWhen } from '../lib/quizWhen';
import { appRoutes } from '../lib/routes';
import { chatCount, gameCount, listInWords, quizCount, weekInWords } from '../lib/weekInWords';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading } from './PageState';
import { GameRow } from './progress/GameRow';
import { RecordsError } from './RecordsError';
import { GuidedDeckTile } from './study/DeckTile';
import { QuizRow } from './study/QuizRow';

/** The days in a row, as the server counts them. */
function headline({ current_streak: days, is_today_active: today }: StreakData) {
  if (days > 1) return `${days.toLocaleString()} days in a row`;
  if (days === 1) return today ? 'You practiced today' : 'You practiced yesterday';
  return 'Welcome back';
}

/** What today needs, as exactly as the server counts it. */
function whatCounts({ current_streak: days, saved_work_counts: saved }: StreakData) {
  if (saved) return `Finish a game, quiz or lesson, rate a card, or ask the tutor to ${days > 0 ? 'keep it going' : 'start a new run'}.`;
  return days > 0 ? 'A chat, a game or a quiz today keeps it going.' : 'A chat, a game or a quiz starts a new run of days.';
}

function Section({ id, title, line, lineClass = 'min-h-6', to, more, children }: { id: string; title: string; line?: ReactNode; lineClass?: string; to: string; more: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 id={id} className="text-2xl font-extrabold tracking-tight">{title}</h2>
        <Link to={to} className="inline-flex min-h-11 items-center text-base font-semibold text-coral-700 underline underline-offset-4">{more}</Link>
      </div>
      {line && <p className={`text-base text-muted ${lineClass}`}>{line}</p>}
      {children}
    </section>
  );
}

/** Side by side on a computer, both lines take two rows, so the two lists start at the same height. */
const beside = 'min-h-6 lg:min-h-12';

/** What a learner did this week, what they remember, and how the last quizzes and games went. */
export function Dashboard() {
  const { user, isLoaded } = useUser();
  const chats = useInitUserData(null, isLoaded && !!user?.id);
  const quizzes = useQuizStats();
  const games = useGameStats();
  const { streak, error: streakError, refetch: readStreak, isLoading: streakLoading, isFetching: readingStreak } = useStreak();
  const { data: due } = useDueCards(undefined, 20);
  const deckRecord = useDeckRecord();
  const decks = deckRecord.data;

  const talks = chats.data?.conversations.length;
  const quizStats = quizzes.data, gameStats = games.data;
  const ratedDecks = Object.values(decks ?? {}).filter(deck => deck.rated > 0);
  // Said only when all five were read, and all five are empty.
  const nothingYet = chats.isSuccess && talks === 0 && quizzes.isSuccess && quizStats?.total_quizzes === 0 && games.isSuccess && gameStats?.total_games === 0
    && !streakError && streak?.current_streak === 0 && streak.longest_streak === 0 && !!decks && ratedDecks.length === 0;

  const today = streak && listInWords([
    streak.today_activities.quizzes > 0 && quizCount(streak.today_activities.quizzes), streak.today_activities.games > 0 && gameCount(streak.today_activities.games),
    streak.today_activities.chat > 0 && `${streak.today_activities.chat} ${streak.today_activities.chat === 1 ? 'question' : 'questions'} to the tutor`,
  ]);
  const week = weekInWords(quizStats && { total: quizStats.total_quizzes, recent: quizStats.recent_results }, gameStats && { total: gameStats.total_games, recent: gameStats.recent_results });

  const remembered = ratedDecks.reduce((sum, deck) => sum + deck.remembered, 0);
  const knownDecks = ratedDecks.filter(deck => deck.remembered > 0).length;
  const known = (topic: string) => decks?.[`curated:${topic}`]?.remembered ?? 0;
  // The ones with the most remembered cards, then the next ones to start.
  const shown = [...GUIDED_DECKS].sort((a, b) => known(b.topic) - known(a.topic)).slice(0, 4);

  const progress = useAllProgress();
  const lesson = progress.data && nextLesson(progress.data);
  const lastQuiz = lesson?.started ? quizStats?.recent_results.find(result => result.category_id === lesson.topic.quizCategory) : undefined;
  const { data: lastAnswers } = useQuizResultDetail(lastQuiz && lastQuiz.score < lastQuiz.total ? lastQuiz.id : undefined);
  const missed = lesson && lastAnswers ? missedWords(lastAnswers.answers, lesson.topic.flashcardCategory) : [];
  const dueCount = due?.total_due ?? 0;
  // The same steps as My day: cards that are due, then the lesson.
  const learn = lesson && { to: appRoutes.lesson(lesson.topic.id), label: `${lesson.started ? 'Continue' : 'Start'} ${lesson.topic.title}` };
  const step = dueCount > 0 ? { to: '/flashcards/review', label: `Review ${dueCount} due ${dueCount === 1 ? 'card' : 'cards'}` }
    : learn ?? (nothingYet ? { to: appRoutes.lesson('greetings'), label: 'Start with Greetings' } : { to: '/quiz', label: 'Take a quiz' });

  // A dictionary quiz isn't among ours, so the server's title comes first.
  const best = quizStats?.best_category_title || QUIZ_CATEGORIES.find(category => category.id === quizStats?.best_category)?.title;
  const since = user?.createdAt && new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Your progress" subtitle={nothingYet ? 'It fills up as you practice' : 'What you remember so far'} spot="calendar" backTo="/" backLabel="Back to My day" maxWidthClassName={WIDE} />

      <main className={`mx-auto space-y-10 px-4 py-6 sm:py-8 lg:space-y-14 ${WIDE}`}>
        <section aria-labelledby="week" className="lg:flex lg:items-center lg:justify-between lg:gap-12">
          <div className="min-w-0">
            {/* The lines keep their height, so the page stays still while they load. */}
            <h2 id="week" className="min-h-10 text-balance break-words text-3xl font-extrabold leading-tight tracking-tight sm:min-h-12 sm:text-4xl">
              {nothingYet ? 'Nothing here yet' : streak ? headline(streak) : streakLoading ? <span className="text-muted">Loading…</span> : 'Your week'}
            </h2>
            <div className="mt-1 min-h-[3.75rem] space-y-0.5 text-lg leading-snug">
              {nothingYet ? <p>Finish a quiz or a game, or rate a few cards, and it shows here.</p> : <>
                {streak && (today || !streak.is_today_active || streak.current_streak > 1) && <p>{today ? `Today: ${today}.` : streak.is_today_active ? 'You practiced today.' : whatCounts(streak)}</p>}
                {week && <p>{week}</p>}
                {streak && streak.longest_streak > streak.current_streak && streak.longest_streak > 1 && <p className="text-base text-muted">Your longest run is {streak.longest_streak.toLocaleString()} days.</p>}
              </>}
            </div>
          </div>
          <div className="mt-4 sm:max-w-md lg:mt-0 lg:flex-none">
            <Link to={step.to} className="action-button action-primary min-h-[3.25rem] w-full px-6 text-[1.0625rem]">{step.label} <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>
            {/* Two lines are kept, so the page stays still when the words arrive. */}
            {!nothingYet && <div className="mt-2 min-h-[5.75rem] text-base">
              {learn && learn.to !== step.to && <Link to={learn.to} className="inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-4">Then: {learn.label}</Link>}
              {lastQuiz && missed.length > 0 && <p>Missed in your last quiz there: {missed.slice(0, 3).map((word, at) => <span key={word}>{at > 0 && ', '}<span lang="ch" className="font-chamorro font-semibold">{word}</span></span>)}{missed.length > 3 && ` and ${missed.length - 3} more`}. <Link to={appRoutes.quizReview(lastQuiz.id, { returnTo: '/dashboard' })} className="text-link">See them</Link></p>}
            </div>}
          </div>
        </section>

        {([
          ['Your days in a row are unavailable', { isError: !!streakError, data: streak, isFetching: readingStreak, refetch: readStreak }],
          // The tutor shares this request, and there it waits for the connection. Here that is said.
          ['Chat history is unavailable', { ...chats, isError: chats.isError || (chats.isPaused && !chats.data) }],
        ] as const).map(([title, query]) => query.isError && (
          <RecordsError key={title} title={title} hasData={Boolean(query.data)} retrying={query.isFetching} onRetry={() => void query.refetch()} />
        ))}

        <Section id="cards" title={nothingYet ? 'Decks to start with' : 'Cards you remember'} to="/flashcards" more="All decks"
          line={!decks ? '' : remembered ? `You knew ${remembered} ${remembered === 1 ? 'card' : 'cards'} in ${knownDecks} ${knownDecks === 1 ? 'deck' : 'decks'} the last time you saw them.` : 'Rate a card after you turn it, and it counts here.'}>
          {deckRecord.isError && <div className="mt-3"><RecordsError title="Your remembered cards are unavailable" retrying={deckRecord.isFetching} onRetry={() => void deckRecord.refetch()} /></div>}
          <ul className="mt-3 grid grid-cols-2 gap-3 bigtext:grid-cols-1 sm:gap-5 lg:grid-cols-4">
            {shown.map(deck => <GuidedDeckTile key={deck.topic} deck={deck} remembered={decks?.[`curated:${deck.topic}`]?.remembered} />)}
          </ul>
        </Section>

        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <Section id="quizzes" lineClass={beside} title="Last quizzes" to={quizStats?.total_quizzes === 0 ? '/quiz' : '/dashboard/quiz-history'} more={quizStats?.total_quizzes === 0 ? 'Take a quiz' : 'Quiz history'}
            line={quizStats && (quizStats.total_quizzes === 0 ? 'No quizzes yet.' : <>
              {quizCount(quizStats.total_quizzes)} so far, {Math.round(quizStats.average_score)}% right on average.
              {best && quizStats.total_quizzes > 1 && ` Best topic: ${best}, ${Math.round(quizStats.best_category_percentage ?? 0)}%.`}
            </>)}>
            {quizzes.isError && <div className="mt-3"><RecordsError title="Quiz progress is unavailable" hasData={Boolean(quizStats)} retrying={quizzes.isFetching} onRetry={() => void quizzes.refetch()} /></div>}
            {quizzes.isLoading && <PageLoading label="Loading your quizzes…" className="min-h-80" />}
            <ul className="mt-1">
              {quizStats?.recent_results.slice(0, 4).map(result => (
                <QuizRow key={result.id} quiz={result.category_id} to={appRoutes.quizReview(result.id, { returnTo: '/dashboard' })} title={result.category_title || 'Quiz'}
                  end={<span className="block text-right text-base bigtext:text-left"><span className="block text-lg font-bold">{result.score} of {result.total}</span><span className="block text-muted">{Math.round(result.percentage)}%</span></span>}>
                  {result.category_id.startsWith('dict-') && 'Dictionary quiz · '}<time dateTime={result.created_at}>{dayWhen(result.created_at)}</time>
                </QuizRow>
              ))}
            </ul>
          </Section>

          <Section id="games" lineClass={beside} title="Last games" to={gameStats?.total_games === 0 ? appRoutes.games : appRoutes.gameHistory} more={gameStats?.total_games === 0 ? 'Play a game' : 'Game history'}
            line={gameStats && (gameStats.total_games === 0 ? 'No games yet.' : `${gameCount(gameStats.total_games)} so far.`)}>
            {games.isError && <div className="mt-3"><RecordsError title="Game progress is unavailable" hasData={Boolean(gameStats)} retrying={games.isFetching} onRetry={() => void games.refetch()} /></div>}
            {games.isLoading && <PageLoading label="Loading your games…" className="min-h-80" />}
            <ul className="mt-1">{gameStats?.recent_results.slice(0, 4).map(result => <GameRow key={result.id} game={result} when={dayWhen(result.created_at)} returnTo="/dashboard" />)}</ul>
          </Section>
        </div>

        <p className="text-base text-muted">
          {since && `You joined in ${since}. `}
          {talks !== undefined && (talks ? `You had ${chatCount(talks)} with the tutor. ` : 'You have not asked the tutor anything yet. ')}
          <Link to="/chat" className="text-link">Ask the tutor</Link>
        </p>
      </main>
    </LearnerPageShell>
  );
}
