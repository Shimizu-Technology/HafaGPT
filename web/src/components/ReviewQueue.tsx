import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';
import { useDueCards, useRecordReview, type DueCard, type QualityRating } from '../hooks/useSpacedRepetition';
import { getCuratedDeckConceptIds } from '../data/conceptEvidence';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { useTodaySessionProgress } from '../hooks/useTodaySession';
import { CARD_ART } from '../lib/cardArt';
import { readTodayStep } from '../lib/todaySession';
import { createClientAttemptId } from '../lib/clientAttemptId';
import { Button } from './Button';
import { readNextDays } from '../lib/studyAnswers';
import { cardArt } from './CardArt';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { mainAction, MissedAgain, secondAction } from './study/DeckFinished';
import { MissedCards } from './study/MissedCards';
import { RatingPanel } from './study/RatingPanel';
import type { DeckCard } from './study/StudyDeck';
import { StudyCard } from './study/StudyCard';
import { StudyPage } from './study/StudyPage';

const TITLE = 'Review due cards';

/** A rating keeps a copy of its card. One of our own cards is shown as its deck has it now, so a corrected word or sound reaches it here too.
 * Its ID is its place in the deck. If the deck has another card there now, with another word and another meaning, the copy stays. */
const asInDeck = (card: DueCard): DueCard => {
  if (card.source_kind !== 'curated') return card;
  const topic = card.deck_id.replace(/^curated:/, '');
  const now = DEFAULT_FLASHCARD_DECKS[topic]?.cards?.[getCuratedDeckConceptIds(topic).indexOf(card.card_id)];
  return now && (now.front === card.front || now.back === card.back) ? { ...card, front: now.front, back: now.back, pronunciation: now.pronunciation ?? null, example: now.example ?? null } : card;
};

const asCard = (card: DueCard): DeckCard => ({
  front: card.front, back: card.back, pronunciation: card.pronunciation ?? undefined, example: card.example ?? undefined,
  art: cardArt({ front: card.front, back: card.back, colors: card.deck_id.endsWith(':colors') }, CARD_ART),
  fromDictionary: card.source_kind === 'dictionary',
});

export function ReviewQueue() {
  const { userId } = useAuth();
  return <ReviewQueueSession key={userId ?? 'guest'} />;
}

function ReviewQueueSession() {
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const location = useLocation();
  const today = readTodayStep(location.search) === 'review';
  const { completeStep } = useTodaySessionProgress();
  const { data, isLoading, isFetching, isError, refetch } = useDueCards(undefined, 20);
  const reviewMutation = useRecordReview();
  const [reviewedCardIds, setReviewedCardIds] = useState<Set<string>>(() => new Set());
  const [missed, setMissed] = useState<DueCard[]>([]);
  const [practice, setPractice] = useState<'before' | 'now' | 'done'>('before');
  const [isFlipped, setIsFlipped] = useState(false);
  const [saving, setSaving] = useState<QualityRating | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoadingNextPage, setIsLoadingNextPage] = useState(false);
  const [total, setTotal] = useState(0);
  const cardButton = useRef<HTMLButtonElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  /** The last rating sent. The same choice for the same card is that rating again. */
  const sent = useRef({ card: '', quality: -1, id: '' });
  /** The card focus is leaving. */
  const leaving = useRef<string | null>(null);

  // The list is asked for again in the background. The card on screen stays until it is rated, so a rating is always for the card a learner sees.
  const [held, setHeld] = useState<DueCard | null>(null);
  const waiting = (data?.due_cards ?? []).filter(card => !reviewedCardIds.has(card.card_id));
  const currentCard = held && !reviewedCardIds.has(held.card_id) ? held : waiting[0] && asInDeck(waiting[0]);
  if (currentCard && currentCard !== held) setHeld(currentCard);
  const left = waiting.filter(card => card.card_id !== currentCard?.card_id).length;
  const reviewed = reviewedCardIds.size;

  // How many were due at the start. More can come due while someone is here.
  useEffect(() => { if (data) setTotal(first => first || data.total_due); }, [data]);

  useEffect(() => {
    if (data && !currentCard && !isLoading && !isFetching && !isError && !error && !isLoadingNextPage) completeStep('review');
  }, [data, currentCard, isLoading, isFetching, isError, error, isLoadingNextPage, completeStep]);

  // The ratings switch off for the next card, or go with the last one, so focus moves on to what comes next.
  useEffect(() => {
    const next = cardButton.current ?? notice.current;
    if (!leaving.current || !next || leaving.current === currentCard?.card_id) return; // The page can be drawn once more before that card goes
    leaving.current = null;
    next.focus({ preventScroll: true });
  });

  const handleRate = async (quality: QualityRating) => {
    if (!currentCard || sending.current) return; // Two quick taps can both come before the page shows "Saving…"
    sending.current = true;
    if (sent.current.card !== currentCard.card_id || sent.current.quality !== quality) sent.current = { card: currentCard.card_id, quality, id: createClientAttemptId() };

    setError(null);
    setSaving(quality);
    try {
      await reviewMutation.mutateAsync({
        cardId: currentCard.card_id,
        deckId: currentCard.deck_id,
        quality,
        ratingId: sent.current.id,
        content: {
          front: currentCard.front,
          back: currentCard.back,
          pronunciation: currentCard.pronunciation,
          example: currentCard.example,
          source_kind: currentCard.source_kind,
        },
      });
      if (!active.current) return;
      sending.current = false;
      sent.current = { card: '', quality: -1, id: '' };
      if (left === 0 || document.activeElement?.closest('[role="group"]')) leaving.current = currentCard.card_id;
      setSaving(null);
      setIsFlipped(false);
      setReviewedCardIds(cardIds => new Set(cardIds).add(currentCard.card_id));
      if (quality < 3) {
        setMissed(cards => practice === 'done' ? [currentCard] : [...cards, currentCard]); // One that came due during the practice gets its own
        setPractice('before');
      }

      if (left === 0 && (data?.total_due ?? 0) > 1) {
        setIsLoadingNextPage(true);
        const refreshed = await refetch();
        if (!active.current) return;
        setIsLoadingNextPage(false);
        if (refreshed.isError) setError('More reviews could not load. Please try again.');
      }
    } catch {
      sending.current = false;
      if (!active.current) return;
      setSaving(null);
      setIsLoadingNextPage(false);
      setError('Not saved. Please try again.');
    }
  };

  // A card that comes due meanwhile waits until the practice is done.
  if (practice === 'now') return <MissedCards title={TITLE} cards={missed.map(asCard)} backTo={today ? '/' : '/flashcards'} backLabel={today ? 'Back to My day' : 'Back to flashcards'} onDone={() => { leaving.current = 'practice'; setPractice('done'); }} />;

  if (isLoading) return <LearnerPageShell><PageLoading label="Loading your reviews…" className="min-h-[80vh]" /></LearnerPageShell>;

  const header = <LearnerPageHeader title={TITLE} backTo={today ? '/' : '/flashcards'} backLabel={today ? 'Back to My day' : 'Back to flashcards'} maxWidthClassName={WIDE} />;
  if (!currentCard && (isError || error) && !isFetching) {
    return (
      <LearnerPageShell>
        {header}
        <main ref={notice} tabIndex={-1} className="focus:outline-none"><PageNotice alert title="Reviews could not load" action={<Button size="large" onClick={() => { setError(null); void refetch(); }}>Try again</Button>}>Your saved ratings have not changed.</PageNotice></main>
      </LearnerPageShell>
    );
  }

  if (!currentCard && (isFetching || isLoadingNextPage)) return <LearnerPageShell><PageLoading label="Loading more reviews…" className="min-h-[80vh]" /></LearnerPageShell>;

  if (!currentCard) {
    return (
      <LearnerPageShell>
        {header}
        <main ref={notice} tabIndex={-1} className="focus:outline-none">
          <PageNotice title="You are caught up" action={<>
            {missed.length > 0 && <MissedAgain count={missed.length} practiced={practice === 'done'} go={() => setPractice('now')} />}
            <Link to="/" className={missed.length ? mainAction : 'action-button action-primary min-h-12'}>{today ? 'Continue my day' : 'Back to My day'} <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
            <Link to="/flashcards" className={missed.length ? secondAction : 'action-button action-secondary min-h-12'}>Study more cards</Link>
          </>}>
            {reviewed > 0 && <p>You reviewed {reviewed} {reviewed === 1 ? 'card' : 'cards'}, and your ratings are saved.</p>}
            <p>New reviews will appear here when they are due.</p>
          </PageNotice>
        </main>
      </LearnerPageShell>
    );
  }

  const all = Math.max(total, reviewed + 1 + left);
  const place = `Card ${reviewed + 1} of ${all}`;
  return (
    <StudyPage
      title={TITLE}
      subtitle={place}
      step={reviewed}
      progress={((reviewed + 1) / all) * 100}
      backTo={today ? '/' : '/flashcards'}
      backLabel={today ? 'Back to My day' : 'Back to flashcards'}
      status={saving !== null ? 'Saving…' : reviewed ? `Saved. ${place}` : ''}
      card={(
        <StudyCard
          {...asCard(currentCard)}
          flipped={isFlipped}
          onFlip={() => setIsFlipped(turned => !turned)}
          cardRef={cardButton}
        />
      )}
      ratings={<RatingPanel turned={isFlipped} days={readNextDays(currentCard.next_days)} saving={saving} saved={reviewed > 0} error={error} onRate={quality => void handleRate(quality)} />}
    />
  );
}
