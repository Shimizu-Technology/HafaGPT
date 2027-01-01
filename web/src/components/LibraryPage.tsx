import { Link } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { useUserPreferences } from '../hooks/useUserPreferences';
import { useUserDecks } from '../hooks/useFlashcardsQuery';
import { backFromLibrary, useRememberPlace } from '../lib/cameFrom';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { Spot } from './SpotArt';
import { PRACTICE_TOOLS, ToolLinks, TOOLS } from './ToolLinks';

export function LibraryPage() {
  const { preferences } = useUserPreferences();
  const together = preferences.learner_mode === 'with_child';
  const audioFirst = preferences.reading_support === 'audio_pictures';
  const { user } = useUser();
  useRememberPlace('/library');
  // Only what another page already loaded: no request for a link, and nothing moves. Not known, or not known any more, means the link stays.
  const { data: saved, isError } = useUserDecks(user?.id, false);
  const kept = [['/flashcards/my-decks', 'Saved decks'], ['/dashboard/quiz-history', 'Quiz history'], ['/dashboard/game-history', 'Game history'], ['/settings', 'Learning settings']]
    .filter(([to]) => to !== '/flashcards/my-decks' || isError || saved?.decks.length !== 0);
  return (
    <LearnerPageShell>
      <LearnerPageHeader title="All the tools" subtitle="Practice a different way, or find what you saved" {...backFromLibrary()} maxWidthClassName={WIDE} />
      <main className={`mx-auto px-4 py-6 sm:py-8 ${WIDE}`}>
        {(together || audioFirst) && (
          <section aria-labelledby="listening-heading" className="mb-8 flex items-center gap-5 rounded-3xl bg-surface-subtle p-5 sm:p-6">
            <Spot name="family" className="!h-20 !w-20 max-sm:hidden" />
            <div>
              <h2 id="listening-heading" className="text-2xl font-bold tracking-tight">{together ? 'Learn together' : 'Listen and look first'}</h2>
              <p className="mt-1 text-base text-muted">{together ? 'Take turns listening and choosing a picture. An adult can replay audio and help with instructions.' : 'Start with a picture or sound activity. Replay audio whenever you need.'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to="/games/sound-match" className="action-button action-primary min-h-12">Sound Match</Link>
                <Link to="/games/picture-pairs" className="action-button action-secondary min-h-12">Picture Pairs</Link>
              </div>
            </div>
          </section>
        )}
        <ToolLinks guest={!user} descriptions tools={[TOOLS.dictionary, ...PRACTICE_TOOLS]} className="sm:grid-cols-2" />
        {user && <nav aria-label="What you saved" className="mt-6 flex flex-wrap gap-x-6 text-base font-semibold text-coral-700">
          {kept.map(([to, label]) => (
            <Link key={to} to={to} className="inline-flex min-h-11 items-center underline underline-offset-4">{label}</Link>
          ))}
        </nav>}
      </main>
    </LearnerPageShell>
  );
}
