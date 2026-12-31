import { useRef, type ReactNode } from 'react';
import { useUser } from '@clerk/clerk-react';
import { ArrowRight } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useDeckCards, useReviewCard } from '../hooks/useFlashcardsQuery';
import type { QualityRating } from '../hooks/useSpacedRepetition';
import { useNextDays } from '../hooks/useStudyProgress';
import { SAVED_DECK_CONTENT_TRUST } from '../data/contentTrust';
import { CARD_ART } from '../lib/cardArt';
import { NotFoundError } from '../lib/readState';
import { Button } from './Button';
import { ContentTrustNote } from './ContentTrustNote';
import { GreetingArt, hasGreetingArt } from './GreetingArt';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { mainAction, secondAction } from './study/DeckFinished';
import { StudyDeck } from './study/StudyDeck';

const BACK = { backTo: '/flashcards/my-decks', backLabel: 'Back to saved decks' };
const back = <Link to={BACK.backTo} replace className="action-button action-primary min-h-12">{BACK.backLabel} <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>;

export function SavedDeckViewer() {
  const { deckId } = useParams<{ deckId: string }>();
  const { user } = useUser();
  return <SavedDeckSession key={`${user?.id}:${deckId}`} deckId={deckId} />;
}

function SavedDeckSession({ deckId }: { deckId: string | undefined }) {
  const { user, isLoaded } = useUser();
  const { data, isLoading, isError, error, refetch } = useDeckCards(deckId, user?.id, isLoaded && !!user);
  const reviewCard = useReviewCard(deckId || '');
  const cards = data?.cards || [];
  const title = data?.title || 'Saved deck';

  // Its own answer to a rating gives the old fixed days. When a card really comes back is what the schedule says.
  const cardIds = cards.map(card => `v1:saved:${card.id}`);
  const { nextDays, askAgain } = useNextDays(cardIds);
  const fresh = useRef(new Set<string>()); // Rated since those times were asked for

  const rate = async (index: number, quality: QualityRating) => {
    if (!user) throw new Error('Signed out');
    const confidence: 1 | 2 | 3 = quality <= 3 ? 1 : quality === 4 ? 2 : 3;
    await reviewCard.mutateAsync({ user_id: user.id, flashcard_id: cards[index].id, confidence, quality });
    const days = fresh.current.has(cardIds[index]) ? undefined : nextDays?.[cardIds[index]]?.[quality];
    fresh.current.add(cardIds[index]);
    return { days };
  };

  const page = (content: ReactNode) => (
    <LearnerPageShell>
      <LearnerPageHeader title={title} {...BACK} maxWidthClassName={WIDE} />
      <main>{content}</main>
    </LearnerPageShell>
  );
  if (isLoaded && !user) return page(<PageNotice title="Sign in to study this deck" action={back}>Saved decks and your review progress are connected to your account.</PageNotice>);
  if (!isLoaded || isLoading) return page(<PageLoading label="Loading your deck…" className="min-h-64" />);
  if (error instanceof NotFoundError && !data) return page(<PageNotice title="This deck is gone" action={back}>It may have been deleted. Your other decks and your review progress are still here.</PageNotice>);
  if (isError && !data) return page(<PageNotice alert title="This deck is unavailable" action={<Button size="large" onClick={() => void refetch()}>Try again</Button>}>Your saved cards and review progress have not been changed. Try loading the deck again.</PageNotice>);
  if (!cards.length) return page(<PageNotice title="This deck has no cards" action={back}>Choose another saved deck or study a topic from the flashcard library.</PageNotice>);

  return (
    <StudyDeck
      title={title}
      source="Saved deck"
      cards={cards.map(({ front, back: meaning, pronunciation, example, progress }) => ({
        front, back: meaning, pronunciation: pronunciation || undefined, example: example || undefined,
        art: hasGreetingArt(front) && <GreetingArt phrase={front} className={CARD_ART} />,
        notes: (
          <>
            <ContentTrustNote trust={SAVED_DECK_CONTENT_TRUST} compact />
            {progress && (
              <p className="text-base text-muted">
                Rated {progress.times_reviewed} {progress.times_reviewed === 1 ? 'time' : 'times'} in this deck
                {progress.last_reviewed && <>, last on {new Date(progress.last_reviewed).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</>}
              </p>
            )}
          </>
        ),
      }))}
      {...BACK}
      place={`${user?.id}:saved:${deckId}`}
      holdWhileSaving
      days={index => nextDays?.[cardIds[index]]}
      onRate={rate}
      onStartAgain={() => { fresh.current.clear(); askAgain(); }}
      finish={restart => (
        <>
          <Link to={BACK.backTo} replace className={mainAction}>{BACK.backLabel} <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
          <button type="button" onClick={restart} className={secondAction}>Go through it again</button>
        </>
      )}
    />
  );
}
