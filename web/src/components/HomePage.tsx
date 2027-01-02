import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Flame, Languages, MessageCircleQuestion, Moon, Settings, Sun } from 'lucide-react';
import { useClerk, useUser } from '@clerk/clerk-react';
import { useInitUserData } from '../hooks/useConversationsQuery';
import { useHomepageData } from '../hooks/useHomepageData';
import { useSubscription } from '../hooks/useSubscription';
import { useTheme } from '../hooks/useTheme';
import { useCanListen } from '../hooks/useCanListen';
import { useAuthLoadTimeout } from '../hooks/useAuthLoadTimeout';
import { useUserPreferences } from '../hooks/useUserPreferences';
import { RETURNING_ACCOUNT_TIMEOUT_MS, mayHaveClerkSession } from '../lib/clerkSessionHint';
import { buildTodayPlan } from '../lib/todayPlan';
import { getHomepageSectionAvailability } from '../lib/homepageAvailability';
import { DEFAULT_DAILY_SESSION_MINUTES, wantsPictures } from '../data/learningPreferences';
import { OPEN_LESSON_CARDS } from '../lib/openLesson';
import { getTopic } from '../data/learningPath';
import { appRoutes } from '../lib/routes';
import { AuthButton } from './AuthButton';
import { OnboardingModal } from './OnboardingModal';
import { TodayPlanCard } from './TodayPlanCard';
import { BrandMark } from './BrandMark';
import { PageNotice } from './PageState';
import { Spot } from './SpotArt';
import { ToolLinks } from './ToolLinks';
import { useRememberPlace } from '../lib/cameFrom';
import { Honesty, LookUp, useTold } from './day/DayChrome';
import { DayStrip } from './day/DayStrip';
import { EverydayPhrases } from './day/EverydayPhrases';

const headerControl = 'flex h-11 w-11 flex-none items-center justify-center rounded-full text-ink hover:bg-surface-subtle';

/** Phones only: from the sm breakpoint up, the top bar carries the brand, theme, settings and account. */
function HomeHeader({ signedIn }: { signedIn: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const { isChristmasTheme, isNewYearTheme } = useSubscription();

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 bg-surface px-4 pt-[max(.375rem,env(safe-area-inset-top))] topmenu:hidden">
      <Link to="/" className="flex min-h-11 items-center gap-2 rounded-xl">
        <BrandMark className="h-9 w-9" seasonal={isChristmasTheme ? 'christmas' : isNewYearTheme ? 'newyear' : null} />
        <span className="text-lg font-bold text-ink">HåfaGPT</span>
      </Link>
      <div className="flex items-center gap-2 bigtext:gap-[4px]">
        {signedIn && <Link to="/settings" aria-label="Learning settings" className={headerControl}><Settings className="h-5 w-5" aria-hidden="true" /></Link>}
        <button type="button" onClick={toggleTheme} aria-label="Toggle theme" className={headerControl}>
          {theme === 'light' ? <Moon className="h-5 w-5" aria-hidden="true" /> : <Sun className="h-5 w-5" aria-hidden="true" />}
        </button>
        <AuthButton />
      </div>
    </header>
  );
}

const wrap = 'mx-auto max-w-6xl px-4 lg:px-8';
const heading = 'text-2xl bigtext:text-[min(1.5rem,10.7vw)] font-bold tracking-tight';

interface ProgressSummaryProps {
  isLoading: boolean;
  hasError?: boolean;
  onRetry?: () => void;
  todayMinutes: number;
  goalMinutes: number;
  completedTopics: number;
  totalTopics: number;
  dueCards: number;
  streak: number;
}

export function ProgressSummary({ isLoading, hasError = false, onRetry, completedTopics, totalTopics, dueCards, streak }: ProgressSummaryProps) {
  if (isLoading) {
    return (
      <section
        aria-labelledby="progress-heading"
        aria-busy="true"
       
      >
        <h2 id="progress-heading" className="text-xl font-bold text-brown-950 dark:text-cream-100">Your progress</h2>
        <span className="sr-only">Loading your progress</span>
        <div className="mt-4 animate-pulse space-y-3 motion-reduce:animate-none" aria-hidden="true">
          <div className="h-2 rounded-full bg-cream-200 dark:bg-brown-700" />
          <div className="h-4 w-36 rounded bg-cream-100 dark:bg-brown-700" />
          <div className="h-16 rounded-xl bg-cream-50 dark:bg-brown-950/50" />
        </div>
      </section>
    );
  }

  if (hasError) {
    return (
      <section aria-labelledby="progress-heading" className="rounded-2xl border border-amber-200 bg-white p-4 dark:border-amber-900 dark:bg-brown-900 sm:p-5">
        <h2 id="progress-heading" className="text-xl font-bold text-brown-950 dark:text-cream-100">Progress unavailable</h2>
        <p role="alert" className="mt-2 text-sm text-brown-600 dark:text-brown-100">
          We could not load your progress. Nothing was reset or changed.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 min-h-11 rounded-xl border border-amber-300 px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-amber-800 dark:text-amber-200 dark:hover:bg-amber-950/30"
          >
            Try again
          </button>
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby="progress-heading">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="progress-heading" className={heading}>Your progress</h2>
        <Link to="/dashboard" className="inline-flex min-h-11 items-center gap-1 rounded-xl text-base font-semibold text-coral-700 underline underline-offset-4">
          Details <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center bigtext:grid-cols-1">
        <ProgressNumber label="Lessons done" value={`${completedTopics}/${totalTopics}`} />
        <ProgressNumber label="Cards due" value={dueCards.toLocaleString()} />
        <ProgressNumber label="Day streak" value={streak.toLocaleString()} />
      </dl>
    </section>
  );
}

function ProgressNumber({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col-reverse justify-end rounded-2xl bg-surface-subtle px-2 py-3 bigtext:!flex-row bigtext:flex-wrap bigtext:items-baseline bigtext:!justify-between bigtext:gap-x-3">
      <dt className="text-base leading-tight text-muted">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums text-ink">{value}</dd>
    </div>
  );
}

function TodayDataError({ onRetry }: { onRetry: () => void }) {
  return (
    <div data-area="lessons" className="page-bar">
      <PageNotice
        title="Your plan is temporarily unavailable"
        alert
        className="!text-ink"
        action={<button type="button" onClick={onRetry} className="action-button action-primary min-h-11">Try loading again</button>}
      >
        <p>We could not load your learning history, so we will not guess at your next step. Your progress is safe.</p>
      </PageNotice>
    </div>
  );
}

function HomeFooter({ children }: { children?: React.ReactNode }) {
  const link = 'inline-flex min-h-11 min-w-11 items-center font-semibold hover:underline';
  return (
    <footer className="mt-12 border-t border-cream-300 dark:border-brown-700">
      <nav aria-label="Home information" className={`${wrap} flex flex-wrap items-center gap-x-6 py-4 text-base text-muted`}>
        <Link to="/about" className={`${link} text-coral-700`}>Why HåfaGPT was built</Link>
        <Link to="/pricing" className={link}>Plans</Link>
        <Link to="/support" className={link}>Support</Link>
        <Link to="/privacy" className={link}>Privacy</Link>
        {children}
      </nav>
    </footer>
  );
}

/** Ask the tutor, straight from Home. */
function AskLinks({ guest = false }: { guest?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6">
      {[
        { to: '/chat?intent=translate', label: 'Translate', icon: Languages },
        { to: '/chat?intent=ask', label: 'Explain a phrase', icon: MessageCircleQuestion },
      ].map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-coral-700 underline decoration-1 underline-offset-4">
          <Icon className="h-5 w-5" aria-hidden="true" />{label}
          {guest && <span className="sr-only">(free account)</span>}
        </Link>
      ))}
      {guest && <span className="text-base text-muted" aria-hidden="true">Free account</span>}
    </div>
  );
}

const FIRST_LESSON = getTopic('greetings')!;

/** Everything a visitor can do before any account comes first; what needs one says so. */
function GuestHome({ onSignUp, onSignIn }: { onSignUp: () => void; onSignIn: () => void }) {
  useTold();
  return (
    <main className="pb-24 topmenu:pb-0">
      <div className="px-4 pb-3 pt-1 sm:pt-6 lg:flex lg:items-end lg:justify-between lg:gap-16 lg:px-8 lg:pb-7 lg:pt-8">
        <div>
          <h1 className="text-balance text-[1.625rem] font-extrabold leading-tight tracking-tight upto-[359px]:text-[1.375rem] sm:text-4xl lg:text-5xl">Learn Chamorro at home</h1>
          <p className="mt-2 hidden text-lg text-muted sm:block">Hear a phrase for each part of your day, tap the picture and play a short game. Free, no account.</p>
        </div>
        <div className="mt-2.5 sm:mt-4 sm:max-w-md lg:mb-1 lg:mt-0 lg:w-[min(20rem,30vw)] lg:flex-none"><LookUp /></div>
      </div>

      <DayStrip />

      <section aria-labelledby="first-lesson" className={`${wrap} pt-8 lg:pt-12`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8 short:!flex-col short:!items-stretch beside:!flex-row beside:!items-center">
          <div className="flex flex-1 flex-wrap items-center gap-4 sm:gap-8">
            <Spot name="hand" className="!h-20 !w-20 lg:!h-24 lg:!w-24" />
            <div className="min-w-[min(100%,11rem)] flex-1">
              <h2 id="first-lesson" className={heading}>Start with the first lesson</h2>
              <p className="mt-1 text-lg leading-snug">{FIRST_LESSON.title}: {OPEN_LESSON_CARDS} cards, then five questions. About {FIRST_LESSON.estimatedMinutes} minutes. Free, no account.</p>
            </div>
          </div>
          <Link to={appRoutes.lesson(FIRST_LESSON.id)} className="action-button action-primary min-h-[3.25rem] flex-none px-6 text-[1.0625rem]">Start the lesson <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
        </div>
      </section>

      <div className={`${wrap} pt-10 lg:pt-14`}><EverydayPhrases /></div>

      <div className={`${wrap} grid gap-10 pt-10 lg:grid-cols-[1.15fr_1fr] lg:gap-20 lg:pt-14`}>
        <section aria-labelledby="day-why">
          <h2 id="day-why" className={`text-balance ${heading}`}>For the Chamorro that comes home in the backpack</h2>
          <p className="mt-3 text-base leading-relaxed text-muted">School messages on Guam often carry a few Chamorro words. Using some at home makes the next message easier to read, for you and for your child. Learning on your own works the same way.</p>
          <div className="mt-2"><AskLinks guest /></div>
          <div className="mt-6"><Honesty id="words" /></div>
          <p className="mt-3 text-base text-muted">The family and the school note are made up.</p>
        </section>
        <section aria-labelledby="day-more">
          <h2 id="day-more" className={heading}>Go further</h2>
          <ToolLinks guest className="mt-2" />
          <p className="mt-6 text-base leading-relaxed text-muted">A free account opens all 21 lessons, the games and the tutor, and keeps your place. There’s a daily limit on some of them; <Link to="/pricing" className="font-semibold text-coral-700 underline underline-offset-4">see the plans</Link>.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={onSignUp} className="action-button action-secondary min-h-12">Create a free account</button>
            <button type="button" onClick={onSignIn} className="action-button min-h-12 text-coral-700">Sign in</button>
          </div>
        </section>
      </div>
      <HomeFooter />
    </main>
  );
}

export function HomePage() {
  const { user, isLoaded } = useUser();
  const authLoadTimedOut = useAuthLoadTimeout(isLoaded, RETURNING_ACCOUNT_TIMEOUT_MS);
  const clerk = useClerk();
  const isSignedIn = Boolean(user);
  useRememberPlace('/');
  const { hash } = useLocation();
  useEffect(() => { if (hash === '#words') document.getElementById('words')?.scrollIntoView(); }, [hash]);
  useInitUserData(null, isLoaded && isSignedIn);
  const { preferences, needsOnboarding } = useUserPreferences();
  const {
    isLoading,
    error: homepageError,
    refetch: refetchHomepage,
    streak,
    xp,
    weakAreas,
    srSummary,
    recommended,
    allProgress,
  } = useHomepageData();
  const [showOnboarding, setShowOnboarding] = useState(false);

  const { todayUnavailable, progressUnavailable } = getHomepageSectionAvailability({
    isLoading,
    hasRequestError: Boolean(homepageError),
    xp,
    weak_areas: weakAreas,
    sr_summary: srSummary,
    recommended,
    all_progress: allProgress,
    streak,
  });

  useEffect(() => {
    if (!needsOnboarding) {
      setShowOnboarding(false);
      return;
    }
    const timer = window.setTimeout(() => setShowOnboarding(true), 500);
    return () => window.clearTimeout(timer);
  }, [needsOnboarding, user?.id]);

  const pictures = isSignedIn && wantsPictures(preferences);
  const { gamesLeft, sound, isLoading: countingGames } = useCanListen(pictures);
  const canListen = gamesLeft && sound;
  const planning = isLoading || (pictures && countingGames);

  const todayPlan = useMemo(() => {
    if (planning || todayUnavailable) return null;
    return buildTodayPlan({
      preferences,
      recommended,
      allProgress,
      srSummary,
      weakAreas,
      xp,
      canListen,
    });
  }, [allProgress, canListen, planning, preferences, recommended, srSummary, todayUnavailable, weakAreas, xp]);

  // A guest sees real Home right away. Only a possible returning account waits
  // for Clerk, so it never sees guest Home first.
  if (!isLoaded && mayHaveClerkSession()) {
    return (
      <div className="min-h-screen bg-surface text-ink">
        <HomeHeader signedIn={false} />
        <main>
          {authLoadTimedOut ? (
            <PageNotice
              title="We could not check your sign-in"
              headingLevel={1}
              alert
              className="pt-16"
              action={(
                <>
                  <button type="button" onClick={() => window.location.reload()} className="action-button action-primary min-h-11">Try again</button>
                  <Link to="/vocabulary" className="action-button action-secondary min-h-11">Open the dictionary</Link>
                </>
              )}
            >
              <p>This is taking longer than usual. Try again, or open the dictionary while you wait.</p>
            </PageNotice>
          ) : <HomeSkeleton />}
        </main>
      </div>
    );
  }

  return (
    <div className="day min-h-screen bg-surface text-ink">
      <HomeHeader signedIn={isSignedIn} />
      {isLoaded && isSignedIn ? (
        <main className="pb-24 topmenu:pb-0">
          <div data-area="lessons" className="page-sky">
            <div className={`${wrap} pb-8 pt-4 sm:pt-8`}>
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight sm:text-4xl"><span lang="ch" className="font-chamorro font-semibold">Håfa Adai</span>{user?.firstName ? `, ${user.firstName}` : ''}</h1>
                {streak && streak.current_streak > 0 && (
                  <p className="inline-flex min-h-9 items-center gap-2 rounded-full bg-surface px-3.5 text-base font-semibold text-ink">
                    <Flame className="h-5 w-5 text-coral-700" aria-hidden="true" /> {streak.current_streak.toLocaleString()}-day streak
                  </p>
                )}
              </div>
              <div className="mt-4">
                {todayUnavailable ? <TodayDataError onRetry={() => void refetchHomepage()} /> : <TodayPlanCard plan={todayPlan} isLoading={planning} gamesLeft={gamesLeft} sound={sound} due={srSummary?.due_today} />}
              </div>
            </div>
          </div>

          <div className={`${wrap} py-6 lg:flex lg:items-center lg:gap-10`}>
            <div className="lg:w-[min(24rem,40vw)] lg:flex-none"><LookUp /></div>
            <div className="mt-2 lg:mt-0"><AskLinks /></div>
          </div>

          <div className={`${wrap} grid gap-10 pb-10 pt-2 lg:grid-cols-[1.35fr_1fr] lg:gap-16`}>
            <section aria-labelledby="practice-heading">
              <h2 id="practice-heading" className={`flex min-h-11 items-center ${heading}`}>Practice</h2>
              <ToolLinks guest={false} className="mt-1 sm:grid-cols-2" />
              <Link to="/library" className="mt-2 inline-flex min-h-11 items-center gap-1 text-base font-semibold text-coral-700 underline underline-offset-4">All the tools</Link>
            </section>
            <ProgressSummary
              isLoading={isLoading}
              hasError={progressUnavailable}
              onRetry={() => void refetchHomepage()}
              todayMinutes={xp?.today_minutes ?? 0}
              goalMinutes={xp?.daily_goal_minutes ?? DEFAULT_DAILY_SESSION_MINUTES}
              completedTopics={allProgress?.summary.total_completed ?? 0}
              totalTopics={allProgress?.summary.total_topics ?? 21}
              dueCards={srSummary?.due_today ?? 0}
              streak={streak?.current_streak ?? 0}
            />
          </div>

          <div className={`${wrap} pb-3`}><h2 className={heading}>Use it today</h2></div>
          <DayStrip />
          <div className={`${wrap} pt-10`}><EverydayPhrases /></div>
          <div className={`${wrap} max-w-3xl pt-8 lg:max-w-6xl`}><div className="max-w-3xl"><Honesty id="words" /></div></div>
          <HomeFooter><Link to="/dashboard" className="inline-flex min-h-11 items-center font-semibold hover:underline">Progress</Link></HomeFooter>
        </main>
      ) : (
        <GuestHome onSignUp={() => clerk.openSignUp()} onSignIn={() => clerk.openSignIn()} />
      )}

      <OnboardingModal
        isOpen={showOnboarding && needsOnboarding}
        onClose={() => setShowOnboarding(false)}
        accountKey={user?.id}
      />
    </div>
  );
}

/** The shape of signed-in Home while the account is being checked. */
function HomeSkeleton() {
  return (
    <div data-area="lessons">
      <span role="status" className="sr-only">Loading your home page</span>
      <div className="page-sky h-72 animate-pulse motion-reduce:animate-none" />
    </div>
  );
}
