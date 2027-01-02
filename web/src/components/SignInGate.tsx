import { lazy, Suspense, type ComponentType } from 'react';
import { SignInButton, SignUpButton } from '@clerk/clerk-react';
import { Link, useLocation } from 'react-router-dom';
import { usePromoStatus } from '../hooks/useSubscription';
import { gateChoiceFor } from '../lib/gateChoice';
import { BrandMark } from './BrandMark';
import { getTopic } from '../data/learningPath';
import { OPEN_LESSON_ID } from '../lib/openLesson';
import { appRoutes } from '../lib/routes';
import { lazyNamed, loadRoute } from '../lib/lazyNamed';
import { gameGroups } from '../data/gameCatalog';
import { backToPlace } from '../lib/cameFrom';
import { GameGroup } from './games/GameGroup';
import { KeyPhrases } from './KeyPhrases';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { topicSpot } from './SpotArt';
import { TTSDisclaimer } from './TTSDisclaimer';

/** What a page would show, loaded only by the page that shows it. */
const PREVIEWS: Record<string, { List: ReturnType<typeof lazyNamed>; subtitle: string; wide?: boolean }> = {
  '/flashcards': { List: lazyNamed(() => import('./study/StudyPreview'), 'DecksPreview'), subtitle: 'Look around. Studying a deck needs a free account' },
  '/quiz': { List: lazyNamed(() => import('./study/StudyPreview'), 'QuizzesPreview'), subtitle: 'Look around. Taking one needs a free account' },
  '/practice': { List: lazyNamed(() => import('./ConversationList'), 'Scenes'), subtitle: 'Look around. Talking needs a free account', wide: true },
  '/dashboard': { List: lazyNamed(() => import('./AccountPreviews'), 'ProgressPreview'), subtitle: 'What you remember, kept in a free account', wide: true },
  '/settings': { List: lazyNamed(() => import('./AccountPreviews'), 'SettingsPreview'), subtitle: 'Make practice fit you' },
};

/** One quiz or one deck: a few of its own questions or cards. */
const SAMPLES: Record<string, ComponentType<{ id: string }>> = {
  quiz: lazy(async () => ({ default: (await loadRoute(() => import('./study/StudyPreview'))).QuizSample })),
  flashcards: lazy(async () => ({ default: (await loadRoute(() => import('./study/StudyPreview'))).DeckSample })),
};

interface FeatureInfo {
  title: string;
  description: string;
  subtitle?: string;
}

// Copy for the gate, chosen by route. Titles match the page a signed-in learner sees.
function getFeatureInfo(pathname: string): FeatureInfo {
  if (pathname.startsWith('/chat')) {
    return { title: 'AI Chat', description: 'Have conversations with our Chamorro AI tutor' };
  }
  if (pathname.startsWith('/learning') || pathname.startsWith('/learn/')) {
    return {
      title: 'Lessons',
      description: 'Follow guided Chamorro lessons and save your progress',
      subtitle: 'Build skills one short topic at a time',
    };
  }
  if (pathname.startsWith('/quiz')) {
    return { title: 'Quizzes', description: 'See which words you know and which to look at again' };
  }
  if (pathname.startsWith('/flashcards')) {
    return { title: 'Flashcards', description: 'Study vocabulary with flashcards' };
  }
  if (pathname.startsWith('/practice')) {
    return { title: 'Conversation practice', description: 'Pick a scene and type what you would say. AI plays the other person.' };
  }
  if (pathname.startsWith('/games/results')) {
    return { title: 'Game results', description: 'Game results are saved to your account' };
  }
  if (pathname.startsWith('/games')) {
    return {
      title: 'Games',
      description: 'Learn Chamorro through short games and save your scores',
      subtitle: 'Short activities for every kind of learner',
    };
  }
  if (pathname.startsWith('/dashboard')) {
    return { title: 'Your progress', description: 'See the days you practiced, the words you remember and what to look at again' };
  }
  if (pathname.startsWith('/settings')) {
    return { title: 'Settings', description: 'Choose how you learn, how much you read and how long a day takes' };
  }
  return { title: 'Your account', description: 'Sign in to save your progress and preferences' };
}

const primaryAction = 'action-button action-primary min-h-12';
const quietAction = 'action-button min-h-12 text-coral-700';

/**
 * What a signed-out visitor sees on a route that needs an account. Games shows
 * its real catalogue read-only; a chosen topic or game is named, a topic with
 * its first phrases, a quiz or a deck with a few of its own;
 * everything else gets a plain explanation. Signing up or in returns to the
 * same address, so the visitor lands on what they chose.
 */
export function SignInGate() {
  const { pathname, search, hash } = useLocation();
  const { data: promo } = usePromoStatus();
  const seasonal = promo?.theme === 'christmas' ? 'christmas' : promo?.theme === 'newyear' ? 'newyear' : null;
  const info = getFeatureInfo(pathname);
  const path = pathname.replace(/\/$/, '');
  const [, kind, id] = /^\/(quiz|flashcards)\/(.+)$/.exec(path) ?? [];
  // A dictionary deck has the same address as one of ours, but for its `type`.
  const choice = kind && new URLSearchParams(search).get('type') === 'dictionary' ? null : gateChoiceFor(pathname);
  const Sample = kind && choice ? SAMPLES[kind] : null;
  const catalogue = !choice && path === '/games';
  const place = backToPlace();
  // A quiz or a deck that isn't one of ours has nothing to show, so the list of ours is there.
  const list = kind && !choice ? `/${kind}` : path;
  const preview = Object.prototype.hasOwnProperty.call(PREVIEWS, list) ? PREVIEWS[list] : null;
  const width = catalogue || preview?.wide ? WIDE : 'max-w-3xl';
  const topic = getTopic(/^\/learn(?:ing)?\/([^/]+)$/.exec(path)?.[1] ?? '');
  const returnTo = `${pathname}${search}${hash}`;

  return (
    <LearnerPageShell>
      <LearnerPageHeader
        title={choice?.title ?? info.title}
        subtitle={choice?.meta ?? preview?.subtitle ?? info.subtitle}
        backTo={choice?.backTo ?? place.backTo}
        backLabel={choice?.backLabel ?? place.backLabel}
        spot={topic ? topicSpot(topic.id) : path.startsWith('/quiz') ? 'quiz' : path.startsWith('/flashcards') ? 'cards' : catalogue ? 'games' : path === '/practice' ? 'speech' : path === '/dashboard' ? 'calendar' : undefined}
        maxWidthClassName={width}
      />

      <main className={`mx-auto px-4 py-6 sm:py-8 ${width}`}>
        {Sample && id && (
          <div className="mb-8">
            <Suspense fallback={<div className="min-h-[100svh]" />}><Sample id={id} /></Suspense>
          </div>
        )}
        {preview && (
          <div className="mb-8">
            <Suspense fallback={<div className="min-h-[100svh]" />}><preview.List /></Suspense>
          </div>
        )}
        <section
          aria-label="Create a free account"
          className={`rounded-3xl bg-surface-subtle p-5 sm:p-6 ${width === WIDE ? 'max-w-3xl' : ''}`}
        >
          <div className="flex items-start gap-4">
            <BrandMark className="h-10 w-10 flex-none max-sm:hidden" seasonal={seasonal} />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold leading-snug">{choice?.description ?? info.description}</p>
              <p className="mt-1 text-base text-muted">Free, no card needed. You&rsquo;ll come straight back to this page.</p>
              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1">
                <SignUpButton mode="modal" forceRedirectUrl={returnTo} signInForceRedirectUrl={returnTo}>
                  <button type="button" className={primaryAction}>Create a free account</button>
                </SignUpButton>
                <SignInButton mode="modal" forceRedirectUrl={returnTo} signUpForceRedirectUrl={returnTo}>
                  <button type="button" className={quietAction}>Sign in</button>
                </SignInButton>
              </div>
            </div>
          </div>
        </section>

        {catalogue && gameGroups.filter(group => group.id !== 'all').map(group => <GameGroup key={group.id} {...group} />)}

        {topic && (
          <section aria-labelledby="gate-phrases" className="mt-8">
            <h2 id="gate-phrases" className="text-2xl font-bold tracking-tight">You’ll learn to say</h2>
            <KeyPhrases topic={topic} />
            <TTSDisclaimer variant="inline" className="mt-3" />
          </section>
        )}
        {topic && (
          <p className="mt-6 text-base text-muted">
            Want to try one first? <Link to={appRoutes.lesson(OPEN_LESSON_ID)} className="font-semibold text-coral-700 underline underline-offset-4">Greetings &amp; Basics</Link> is free, no account.
          </p>
        )}

        {kind === 'quiz' && (
          <p className="mt-6 text-base text-muted">
            Want to answer some now? <Link to={appRoutes.lesson(OPEN_LESSON_ID)} className="font-semibold text-coral-700 underline underline-offset-4">Greetings &amp; Basics</Link> is a free lesson with a short quiz at its end, no account.
          </p>
        )}

        {choice && (
          <p className="mt-6">
            <Link to={choice.backTo} className="inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-4">{choice.listLabel}</Link>
          </p>
        )}
        {!choice && !catalogue && (
          <p className="mt-6 text-base text-muted">
            Just browsing?{' '}
            <Link to="/vocabulary" className="text-link">
              Explore free content &rarr;
            </Link>
          </p>
        )}
      </main>
    </LearnerPageShell>
  );
}
