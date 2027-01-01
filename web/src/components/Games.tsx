import { GAME_CONTENT_TRUST } from '../data/contentTrust';
import { GAME_GROUP_IDS, gameGroups } from '../data/gameCatalog';
import { useRestorableViewParam } from '../hooks/useRestorableViewParam';
import { backToPlace } from '../lib/cameFrom';
import { ContentTrustNote } from './ContentTrustNote';
import { GameGroup } from './games/GameGroup';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';

/** Every game: first the ones to play by ear, picked by their picture, then the ones with reading. */
export function Games() {
  const [selected, setSelected] = useRestorableViewParam('group', GAME_GROUP_IDS, 'all');
  const groups = gameGroups.filter(group => group.id !== 'all' && (selected === 'all' || group.id === selected));

  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Games" subtitle="Play with Chamorro words" spot="games" {...backToPlace()} maxWidthClassName={WIDE} />
      <main className={`mx-auto px-4 py-5 sm:py-8 ${WIDE}`}>
        <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <div role="group" aria-label="Kinds of games" className="flex min-w-max gap-2">
            {gameGroups.map(group => (
              <button key={group.id} type="button" aria-pressed={selected === group.id} onClick={() => setSelected(group.id)}
                className={`min-h-11 whitespace-nowrap rounded-full border px-4 text-base font-semibold ${selected === group.id ? 'border-transparent bg-ink text-surface' : 'border-brown-300 text-ink dark:border-brown-500'}`}>{group.label}</button>
            ))}
          </div>
        </div>
        {groups.map(group => <GameGroup key={group.id} {...group} />)}
        <ContentTrustNote trust={GAME_CONTENT_TRUST} className="mt-8" />
      </main>
    </LearnerPageShell>
  );
}
