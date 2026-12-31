import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Plus, RefreshCw } from 'lucide-react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { getCuratedCardSourceId } from '../data/conceptEvidence';
import { getFlashcardTrustForCard, type ContentTrust, type FlashcardContentSource } from '../data/contentTrust';
import { ALL_TOPICS } from '../data/learningPath';
import { useDictionaryFlashcards } from '../hooks/useFlashcardsQuery';
import { useRecordReview, type QualityRating } from '../hooks/useSpacedRepetition';
import { useNextDays } from '../hooks/useStudyProgress';
import { browserStorage } from '../lib/browserStorage';
import { CARD_ART } from '../lib/cardArt';
import { createCardIdentity, resolveReviewSourceKind } from '../lib/cardIdentity';
import { readConceptReview } from '../lib/conceptReview';
import { keepDeckCards, keptDeckCards } from '../lib/deckPlace';
import { getLearningReturn, readLearningContext } from '../lib/lessonPractice';
import { appRoutes, currentAppPath } from '../lib/routes';
import { readTopicReturn } from '../lib/topicReturn';
import { Button } from './Button';
import { ContentTrustNote } from './ContentTrustNote';
import { GreetingArt, hasGreetingArt } from './GreetingArt';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading, PageNotice } from './PageState';
import { mainAction, secondAction, thirdAction } from './study/DeckFinished';
import { StudyDeck } from './study/StudyDeck';

interface FlashcardData {
  contentSource: FlashcardContentSource;
  sourceId?: string;
  wordId?: string;
  front: string;
  back: string;
  pronunciation?: string;
  example?: string;
  trust?: ContentTrust;
}

const topicTitles: Record<string, string> = {
  greetings: 'Greetings & Basics',
  family: 'Family Members',
  food: 'Food & Cooking',
  numbers: 'Numbers 1-10',
  colors: 'Colors',
  body: 'Body Parts',
  verbs: 'Common Verbs',
  phrases: 'Common Phrases',
  'common-phrases': 'Everyday Phrases',
};

/** The topic comes from the address, so a name that every object has, such as "constructor", must not count. */
const own = <T,>(record: Record<string, T>, key: string | undefined): T | undefined =>
  key && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

/** The name a card is reviewed under. */
const reviewId = (card: FlashcardData, topic: string, index: number) => {
  const sourceKind = resolveReviewSourceKind(card);
  return createCardIdentity({ sourceKind, sourceId: card.sourceId ?? `${sourceKind}:${topic}:${index}` });
};

/** Coordinate curated and dictionary-backed flashcard study with trust context. */
export function FlashcardViewer() {
  const { user } = useUser();
  const { topic } = useParams();
  const [searchParams] = useSearchParams();
  const { hash } = useLocation();
  // An address from when more cards could be written for a set: the topic's ordinary cards, the rest of the address kept.
  if (searchParams.get('type') === 'custom') {
    const next = new URLSearchParams(searchParams);
    next.set('type', own(DEFAULT_FLASHCARD_DECKS, topic) ? 'curated' : 'dictionary');
    return <Navigate to={{ search: `?${next}`, hash }} replace />;
  }
  // ProtectedRoute preserves children across account/route changes; start fresh for each.
  return <FlashcardSession key={`${user?.id ?? 'signed-out'}:${topic}:${searchParams.get('type') ?? 'curated'}`} topic={topic ?? ''} />;
}

function FlashcardSession({ topic }: { topic: string }) {
  const { user } = useUser();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const search = searchParams.toString();
  const cardType = searchParams.get('type') === 'dictionary' ? 'dictionary' : 'curated'; // 'default' is an old name for curated
  const connectedTopic = ALL_TOPICS.find(candidate => candidate.flashcardCategory === topic);
  const topicReturn = connectedTopic ? readTopicReturn(search, connectedTopic.id) : null;
  const learningContext = connectedTopic ? readLearningContext(search) : null;
  const learningReturn = learningContext && learningContext.topicId === connectedTopic?.id ? getLearningReturn(learningContext) : null;
  const conceptReview = cardType === 'curated' ? readConceptReview(search, topic) : null;
  const returnContext = conceptReview ?? learningReturn ?? topicReturn;
  const backTo = returnContext?.to ?? `/flashcards?source=${cardType}`;
  const backLabel = returnContext?.label ?? 'Back to flashcard decks';

  const recordReview = useRecordReview();
  const { data, error, refetch } = useDictionaryFlashcards(topic, 10, true, cardType === 'dictionary');
  // The set on screen changes only when more cards are asked for, never under a learner's thumb.
  const place = `${user?.id}:${cardType}:${topic}`;
  const [set, setSet] = useState(() => (cardType === 'dictionary' ? keptDeckCards<NonNullable<typeof data>>(place) : undefined) ?? data);
  const [round, setRound] = useState(0);
  const [studied, setStudied] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  useEffect(() => { if (data) setSet(current => current ?? data); }, [data]);

  useEffect(() => { if (set) keepDeckCards(place, set); }, [place, set]);

  // Cards an older version of this page left behind.
  useEffect(() => { if (topic) browserStorage.remove(`flashcards_temp_${topic}`); }, [topic]);

  const deck = own(DEFAULT_FLASHCARD_DECKS, topic);
  // The dictionary can't be reached: use the deck that comes with the site, and stay with it if the dictionary comes back.
  const [standIn, setStandIn] = useState(false);
  const unreached = !set && Boolean(error);
  if (unreached && deck && cardType === 'dictionary' && !standIn) setStandIn(true);
  const readyMade = cardType === 'curated' || standIn || unreached;
  const cards = useMemo((): FlashcardData[] => {
    if (readyMade) return (deck?.cards ?? []).map((card, index) => ({ ...card, contentSource: 'curated', sourceId: getCuratedCardSourceId(topic, index) }));
    return (set?.cards ?? []).map(card => ({
      contentSource: 'dictionary', sourceId: card.source_id, wordId: card.word_id,
      front: card.front, back: card.back, example: card.example || undefined, trust: card.trust,
    }));
  }, [readyMade, deck, set, topic]);

  const cardIds = useMemo(() => cards.map((card, index) => reviewId(card, topic, index)), [cards, topic]);
  const { nextDays, askAgain } = useNextDays(cardIds);

  if (!readyMade && !set) return <LearnerPageShell><PageLoading label="Loading dictionary flashcards…" className="min-h-[80vh]" /></LearnerPageShell>;

  const title = own(topicTitles, topic) || set?.category?.title || deck?.displayName || 'Flashcards';
  if (!cards.length) {
    const unreachable = cardType === 'dictionary' && Boolean(error);
    return (
      <LearnerPageShell>
        <LearnerPageHeader title={title} backTo={backTo} backLabel={backLabel} maxWidthClassName={WIDE} />
        <main>
          <PageNotice alert title={unreachable ? 'These cards did not load' : 'There are no cards here'}
            action={<>
              {unreachable && <Button size="large" onClick={() => void refetch()}>Try again</Button>}
              <Link to={`/flashcards?source=${cardType}`} replace className={`action-button min-h-12 ${unreachable ? 'action-secondary' : 'action-primary'}`}>Back to decks</Link>
            </>}>
            {unreachable ? 'Check your connection, then try again.' : 'This address has no deck. Choose another one.'}
          </PageNotice>
        </main>
      </LearnerPageShell>
    );
  }

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setMoreFailed(false);
    const next = await refetch();
    setLoadingMore(false);
    if (!next?.data || next.isError) { setMoreFailed(true); return; }
    setSet(next.data);
    setStudied(count => count + cards.length);
    setRound(count => count + 1);
  };

  const rate = async (index: number, quality: QualityRating) => {
    const card = cards[index];
    const sourceKind = resolveReviewSourceKind(card);
    const result = await recordReview.mutateAsync({
      cardId: cardIds[index],
      deckId: `${sourceKind}:${topic}`,
      quality,
      content: { front: card.front, back: card.back, pronunciation: card.pronunciation, example: card.example, source_kind: sourceKind },
    });
    return { days: result?.interval_days };
  };

  const fromDictionary = !readyMade;
  const notLoaded = moreFailed && <p role="alert" className="text-base text-red-700 dark:text-red-300">More cards did not load. Please try again.</p>;
  const startAt = conceptReview?.cardIndex ?? 0;
  return (
    <StudyDeck
      key={startAt}
      set={round}
      title={title}
      source={fromDictionary ? 'Dictionary' : 'Guided deck'}
      cards={cards.map(card => ({
        ...card,
        fromDictionary,
        art: hasGreetingArt(card.front) && <GreetingArt phrase={card.front} className={CARD_ART} />,
        notes: (
          <div className="flex flex-col items-start">
            {notLoaded}
            <ContentTrustNote key={card.sourceId} trust={getFlashcardTrustForCard(card, topic, set?.trust)} compact />
            {card.wordId && (
              <Link to={appRoutes.word(card.wordId, { returnTo: currentAppPath(location.pathname, location.search, location.hash) })} className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-coral-700 underline underline-offset-4">
                <BookOpen className="h-4 w-4 flex-none" aria-hidden="true" /> Open this dictionary entry
              </Link>
            )}
          </div>
        ),
      }))}
      startAt={startAt}
      place={conceptReview ? undefined : place} // A link to one card always opens that card
      backTo={backTo}
      backLabel={backLabel}
      trailing={fromDictionary && (
        <button type="button" onClick={() => void loadMore()} aria-disabled={loadingMore} aria-label="Get new flashcards" className="flex h-11 w-11 items-center justify-center text-ink bigtext:h-[60px] bigtext:w-[60px]">
          <RefreshCw className={`h-5 w-5 ${loadingMore ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
        </button>
      )}
      days={index => nextDays?.[cardIds[index]]}
      onRate={rate}
      onStartAgain={askAgain}
      finish={restart => (
        <>
          {studied > 0 && <p className="text-base">{studied + cards.length} cards this session.</p>}
          {returnContext && <Link to={returnContext.to} replace className={mainAction}>{returnContext.label} <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>}
          {fromDictionary && (
            <Button size="large" variant={returnContext ? 'secondary' : 'primary'} aria-disabled={loadingMore} onClick={() => void loadMore()} className="min-h-[3.25rem] w-full text-[1.0625rem]">
              <Plus className="h-5 w-5 flex-none" aria-hidden="true" /> {loadingMore ? 'Loading more cards…' : `Load ${cards.length < 10 ? 'more' : '10 more'} cards`}
            </Button>
          )}
          {notLoaded}
          {!fromDictionary && !returnContext && connectedTopic && <Link to={appRoutes.quiz(connectedTopic.quizCategory)} className={mainAction}>Take the {title} quiz <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>}
          <button type="button" onClick={restart} className={secondAction}>Go through it again</button>
          <Link to={`/flashcards?source=${cardType}`} replace className={thirdAction}>Other decks</Link>
        </>
      )}
    />
  );
}
