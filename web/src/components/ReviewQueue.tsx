import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';
import { useDueCards, useRecordReview, type QualityRating } from '../hooks/useSpacedRepetition';
import { useTodaySessionProgress } from '../hooks/useTodaySession';
import { readTodayStep } from '../lib/todaySession';
import { Button } from './Button';
import { GreetingArt, hasGreetingArt } from './GreetingArt';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { RatingPanel } from './study/RatingPanel';
import { StudyCard } from './study/StudyCard';
import { StudyPage } from './study/StudyPage';

const TITLE = 'Review due cards';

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
  const [isFlipped, setIsFlipped] = useState(false);
  const [saving, setSaving] = useState<QualityRating | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoadingNextPage, setIsLoadingNextPage] = useState(false);
  const [total, setTotal] = useState(0);
  const cardButton = useRef<HTMLButtonElement>(null);

  const cards = (data?.due_cards ?? []).filter(card => !reviewedCardIds.has(card.card_id));
  const currentCard = cards[0];
  const reviewed = reviewedCardIds.size;

  // How many were due at the start. More can come due while someone is here.
  useEffect(() => { if (data) setTotal(first => first || data.total_due); }, [data]);

  useEffect(() => {
    if (data && !currentCard && !isLoading && !isFetching && !isError && !error && !isLoadingNextPage) completeStep('review');
  }, [data, currentCard, isLoading, isFetching, isError, error, isLoadingNextPage, completeStep]);

  const handleRate = async (quality: QualityRating) => {
    if (!currentCard || saving !== null) return;

    setError(null);
    setSaving(quality);
    try {
      await reviewMutation.mutateAsync({
        cardId: currentCard.card_id,
        deckId: currentCard.deck_id,
        quality,
        content: {
          front: currentCard.front,
          back: currentCard.back,
          pronunciation: currentCard.pronunciation,
          example: currentCard.example,
          source_kind: currentCard.source_kind,
        },
      });
      if (!active.current) return;
      const fromRatings = document.activeElement?.closest('[role="group"]');
      setSaving(null);
      setIsFlipped(false);
      setReviewedCardIds(cardIds => new Set(cardIds).add(currentCard.card_id));
      // The ratings switch off for the next card, so a keyboard moves on to that card.
      if (fromRatings) cardButton.current?.focus({ preventScroll: true });

      if (cards.length === 1 && (data?.total_due ?? 0) > 1) {
        setIsLoadingNextPage(true);
        const refreshed = await refetch();
        if (!active.current) return;
        setIsLoadingNextPage(false);
        if (refreshed.isError) setError('More reviews could not load. Please try again.');
      }
    } catch {
      if (!active.current) return;
      setSaving(null);
      setIsLoadingNextPage(false);
      setError('Not saved. Please try again.');
    }
  };

  if (isLoading) return <LearnerPageShell><PageLoading label="Loading your reviews…" className="min-h-[80vh]" /></LearnerPageShell>;

  const header = <LearnerPageHeader title={TITLE} backTo={today ? '/' : '/flashcards'} backLabel={today ? 'Back to My day' : 'Back to flashcards'} maxWidthClassName={WIDE} />;
  if (!currentCard && (isError || error) && !isFetching) {
    return (
      <LearnerPageShell>
        {header}
        <main><PageNotice alert title="Reviews could not load" action={<Button size="large" onClick={() => { setError(null); void refetch(); }}>Try again</Button>}>Your saved ratings have not changed.</PageNotice></main>
      </LearnerPageShell>
    );
  }

  if (!currentCard && (isFetching || isLoadingNextPage)) return <LearnerPageShell><PageLoading label="Loading more reviews…" className="min-h-[80vh]" /></LearnerPageShell>;

  if (!currentCard) {
    return (
      <LearnerPageShell>
        {header}
        <main>
          <PageNotice title="You are caught up" action={<>
            <Link to="/" className="action-button action-primary min-h-12">{today ? 'Continue my day' : 'Back to My day'} <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
            <Link to="/flashcards" className="action-button action-secondary min-h-12">Study more cards</Link>
          </>}>
            {reviewed > 0 && <p>You reviewed {reviewed} {reviewed === 1 ? 'card' : 'cards'}, and your ratings are saved.</p>}
            <p>New reviews will appear here when they are due.</p>
          </PageNotice>
        </main>
      </LearnerPageShell>
    );
  }

  const place = `Card ${reviewed + 1} of ${Math.max(total, reviewed + cards.length)}`;
  return (
    <StudyPage
      title={TITLE}
      subtitle={place}
      step={reviewed}
      progress={((reviewed + 1) / Math.max(total, reviewed + cards.length)) * 100}
      backTo={today ? '/' : '/flashcards'}
      backLabel={today ? 'Back to My day' : 'Back to flashcards'}
      status={saving !== null ? 'Saving…' : reviewed ? `Saved. ${place}` : ''}
      card={(
        <StudyCard
          front={currentCard.front}
          back={currentCard.back}
          pronunciation={currentCard.pronunciation ?? undefined}
          example={currentCard.example ?? undefined}
          art={hasGreetingArt(currentCard.front) && <GreetingArt phrase={currentCard.front} className="mb-4 !h-24 !w-24 beside:!mb-0 beside:!h-20 beside:!w-20 lg:!h-32 lg:!w-32" />}
          flipped={isFlipped}
          onFlip={() => setIsFlipped(turned => !turned)}
          cardRef={cardButton}
        />
      )}
      ratings={<RatingPanel turned={isFlipped} saving={saving} saved={reviewed > 0} error={error} onRate={quality => void handleRate(quality)} />}
    />
  );
}
