import { useUser } from '@clerk/clerk-react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUserDecks } from '../hooks/useFlashcardsQuery';
import { useDueCards } from '../hooks/useSpacedRepetition';
import { Button } from './Button';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { Spot, topicSpot } from './SpotArt';

const browse = <Link to="/flashcards" className="action-button action-primary min-h-12">Browse flashcards <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>;

export function MyDecks() {
  const { user, isLoaded } = useUser();
  const { data, isLoading, isError, refetch } = useUserDecks(user?.id, isLoaded && !!user);
  const decks = data?.decks || [];
  // Counted from the same list as the review page: the decks' own dates are from an older schedule. If the list isn't all here, or is an old one, say nothing.
  const { data: due, isError: dueFailed } = useDueCards(undefined, 100);
  const complete = due && !dueFailed && due.due_cards.length >= due.total_due;
  const dueIn = (deckId: string) => due!.due_cards.filter(card => card.deck_id === `saved:${deckId}`).length;
  const cardsDue = complete ? decks.reduce((total, deck) => total + dueIn(deck.id), 0) : 0;

  return (
    <LearnerPageShell>
      <LearnerPageHeader
        title="Saved decks"
        subtitle={decks.length > 0 ? `${decks.length} ${decks.length === 1 ? 'deck' : 'decks'}${!complete ? '' : cardsDue ? `, ${cardsDue} ${cardsDue === 1 ? 'card' : 'cards'} due` : ', nothing due'}` : 'Your personal flashcard practice'}
        spot="cards"
        backTo="/flashcards"
        backLabel="Back to flashcards"
        maxWidthClassName={WIDE}
      />

      <main className={`mx-auto px-4 py-6 sm:py-8 ${WIDE}`}>
        {isLoaded && !user ? (
          <PageNotice title="Sign in to use saved decks" action={browse}>Sign in to review decks already saved to your account.</PageNotice>
        ) : !isLoaded || isLoading ? (
          <PageLoading label="Loading your saved decks…" className="min-h-64" />
        ) : isError ? (
          <PageNotice alert title="Saved decks are unavailable" action={<Button size="large" onClick={() => void refetch()}>Try again</Button>}>Your decks have not been changed. Check your connection and try again.</PageNotice>
        ) : decks.length === 0 ? (
          <PageNotice title="No saved decks yet" action={browse}>Practice with the ready-made ones.</PageNotice>
        ) : (
          <>
            <h2 className="sr-only">Your decks</h2>
            <ul className="grid gap-x-10 lg:grid-cols-2">
              {decks.map(deck => (
                <li key={deck.id} className="min-w-0 border-b border-cream-300 dark:border-brown-700">
                  <Link to={`/flashcards/my-deck/${deck.id}`} className="group flex min-h-20 items-center gap-4 py-2.5 bigtext:gap-[12px]">
                    <Spot name={topicSpot(deck.topic)} className="!h-14 !w-14 bigtext:!h-[48px] bigtext:!w-[48px]" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-lg bigtext:text-[min(1.125rem,8.2vw)] font-semibold leading-snug [overflow-wrap:anywhere]">{deck.title}</span>{' '}
                      <span className="flex flex-wrap gap-x-3 text-base text-muted">
                        <span>{deck.cards_reviewed} of {deck.total_cards} reviewed</span>{' '}
                        {complete && <span className={dueIn(deck.id) ? 'font-semibold text-coral-700' : ''}>{dueIn(deck.id) ? `${dueIn(deck.id)} due` : 'Nothing due'}</span>}
                      </span>
                    </span>
                    <ArrowRight className="h-5 w-5 flex-none text-coral-700 transition-transform bigtext:hidden group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </LearnerPageShell>
  );
}
