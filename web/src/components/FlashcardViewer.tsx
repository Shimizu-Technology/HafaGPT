import { PageLoading } from './PageState';
import { useState, useEffect } from 'react';
import { Link, Navigate, useLocation, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Loader2, ChevronLeft, ChevronRight, AlertCircle, RefreshCw, Plus, CheckCircle2, Layers3 } from 'lucide-react';
import { Flashcard } from './Flashcard';
import { TTSDisclaimer } from './TTSDisclaimer';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { getCuratedCardSourceId } from '../data/conceptEvidence';
import { useUser } from '@clerk/clerk-react';
import { useDictionaryFlashcards } from '../hooks/useFlashcardsQuery';
import { useRecordReview, type QualityRating } from '../hooks/useSpacedRepetition';
import { createCardIdentity, resolveReviewSourceKind } from '../lib/cardIdentity';
import { ReviewRatingButtons } from './ReviewRatingButtons';
import { browserStorage } from '../lib/browserStorage';
import { LearnerPageHeader, LearnerPageShell } from './LearnerPage';
import { ContentTrustNote } from './ContentTrustNote';
import {
  getFlashcardTrustForCard,
  type ContentTrust,
  type FlashcardContentSource,
} from '../data/contentTrust';
import { ALL_TOPICS } from '../data/learningPath';
import { readTopicReturn } from '../lib/topicReturn';
import { readConceptReview } from '../lib/conceptReview';
import { getLearningReturn, readLearningContext } from '../lib/lessonPractice';
import { appRoutes, currentAppPath } from '../lib/routes';

interface FlashcardData {
  contentSource: FlashcardContentSource;
  sourceId?: string;
  wordId?: string;
  front: string;
  back: string;
  pronunciation?: string;
  example?: string;
  category: string;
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
  'common-phrases': 'Everyday Phrases'
};

/** The topic comes from the address, so a name that every object has, such as "constructor", must not count. */
const own = <T,>(record: Record<string, T>, key: string | undefined): T | undefined =>
  key && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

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
  return <FlashcardSession key={`${user?.id ?? 'signed-out'}:${topic}:${searchParams.get('type') ?? 'curated'}`} />;
}

function FlashcardSession() {
  const { topic } = useParams<{ topic: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const cardTypeParam = searchParams.get('type') as 'curated' | 'dictionary' | 'default' | null;
  const cardType = cardTypeParam === 'dictionary' ? 'dictionary' : 'curated'; // 'default' is an old name for curated
  const connectedTopic = ALL_TOPICS.find((candidate) => candidate.flashcardCategory === topic);
  const topicReturn = connectedTopic
    ? readTopicReturn(searchParams.toString(), connectedTopic.id)
    : null;
  const learningContext = connectedTopic
    ? readLearningContext(searchParams.toString())
    : null;
  const learningReturn = learningContext && connectedTopic
    && learningContext.topicId === connectedTopic.id
    ? getLearningReturn(learningContext)
    : null;
  const conceptReview = cardType === 'curated' && topic
    ? readConceptReview(searchParams.toString(), topic)
    : null;
  const conceptReviewCardIndex = conceptReview?.cardIndex;
  const returnContext = conceptReview ?? learningReturn ?? topicReturn;
  
  const [flashcards, setFlashcards] = useState<FlashcardData[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isCardFlipped, setIsCardFlipped] = useState(false); // Track if current card is flipped
  const [cardsStudied, setCardsStudied] = useState(0); // Track total cards studied this session
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSaved, setReviewSaved] = useState(false);

  const recordReviewMutation = useRecordReview();
  
  // Use dictionary flashcards API for "dictionary" mode (instant loading from 10,350+ words)
  const {
    data: dictionaryData,
    isLoading: isDictionaryLoading,
    error: dictionaryError,
    refetch: refetchDictionary
  } = useDictionaryFlashcards(
    topic,
    10, // Get 10 cards per fetch
    true, // Shuffle for variety
    cardType === 'dictionary' && !!topic // Only fetch when in dictionary mode
  );

  // Load cards based on cardType from URL
  useEffect(() => {
    if (!topic) return;
    
    if (cardType === 'curated') {
      // Load hardcoded curated cards immediately
      loadCuratedCards();
    } else if (cardType === 'dictionary') {
      // Dictionary cards are loaded via React Query hook (useDictionaryFlashcards)
      // If dictionary fails, fallback to hardcoded cards
      if (dictionaryError) {
        console.warn('Dictionary API failed, falling back to curated cards');
        loadCuratedCards();
      }
      // Otherwise, dictionary data will be handled by the separate useEffect
    }
  }, [topic, cardType, dictionaryError]);

  useEffect(() => {
    if (cardType !== 'curated') return;
    setCurrentIndex(conceptReviewCardIndex ?? 0);
    setIsCardFlipped(false);
  }, [cardType, conceptReviewCardIndex]);

  // Load curated (hardcoded) cards
  const loadCuratedCards = () => {
    if (!topic) return;
    
    const deck = own(DEFAULT_FLASHCARD_DECKS, topic);
    if (deck) {
      const formattedCards: FlashcardData[] = deck.cards.map((card, index) => ({
        contentSource: 'curated',
        sourceId: getCuratedCardSourceId(topic, index),
        front: card.front,
        back: card.back,
        pronunciation: card.pronunciation,
        example: card.example,
        category: deck.displayName
      }));
      setFlashcards(formattedCards);
      setCurrentIndex(conceptReview?.cardIndex ?? 0);
      setError(null);
    } else {
      setError(`No curated cards found for topic: ${topic}`);
    }
  };

  // Cards an older version of this page left behind.
  useEffect(() => {
    if (topic) browserStorage.remove(`flashcards_temp_${topic}`);
  }, [topic]);

  // Load dictionary cards from API (instant loading from 10,350+ words)
  // This effect runs when dictionary data is fetched
  useEffect(() => {
    if (cardType === 'dictionary' && dictionaryData?.cards && dictionaryData.cards.length > 0) {
      // Map dictionary cards to FlashcardData format
      const mappedCards: FlashcardData[] = dictionaryData.cards.map(card => ({
        contentSource: 'dictionary',
        sourceId: card.source_id,
        wordId: card.word_id,
        front: card.front,
        back: card.back,
        pronunciation: undefined, // Dictionary doesn't have pronunciation
        example: card.example || undefined,
        category: dictionaryData.category?.title || topic || '',
        trust: card.trust,
      }));

      setFlashcards(mappedCards);
      setCurrentIndex(0);
      setError(null);
    }
  }, [dictionaryData, cardType, topic]);

  // Load more dictionary cards (for "Load More" button)
  const loadMoreDictionaryCards = () => {
    if (cardType === 'dictionary') {
      setCardsStudied(prev => prev + flashcards.length);
      setCurrentIndex(0);
      setIsCardFlipped(false);
      refetchDictionary();
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setIsCardFlipped(false); // Reset flip state
    }
  };

  const handleNext = () => {
    if (currentIndex < flashcards.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setIsCardFlipped(false); // Reset flip state
    }
  };

  // Handle card flip
  const handleCardFlip = (flipped: boolean) => {
    setIsCardFlipped(flipped);
  };

  // Handle card rating (Hard/Good/Easy)
  const handleRating = async (quality: QualityRating) => {
    if (!topic || !currentCard) return;

    setReviewError(null);
    setReviewSaved(false);
    const sourceKind = resolveReviewSourceKind(currentCard);

    try {
      await recordReviewMutation.mutateAsync({
        cardId: createCardIdentity({
          sourceKind,
          sourceId: currentCard.sourceId ?? `${sourceKind}:${topic}:${currentIndex}`,
        }),
        deckId: `${sourceKind}:${topic}`,
        quality,
        content: {
          front: currentCard.front,
          back: currentCard.back,
          pronunciation: currentCard.pronunciation,
          example: currentCard.example,
          source_kind: sourceKind,
        },
      });
      setReviewSaved(true);
      if (currentIndex < flashcards.length - 1) {
        handleNext();
      } else {
        setIsCardFlipped(false);
      }
    } catch {
      setReviewError('Your review was not saved. Please try again.');
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') handlePrevious();
      if (e.key === 'ArrowRight') handleNext();
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [currentIndex, flashcards.length]);

  // Touch swipe support
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  const minSwipeDistance = 50;

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe) {
      handleNext();
    } else if (isRightSwipe) {
      handlePrevious();
    }
  };

  if (error) {
    return (
      <LearnerPageShell className="flex items-center justify-center">
        <div className="text-center px-4">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <p className="text-red-600 dark:text-red-400 mb-4 font-medium">{error}</p>
          <button
            onClick={() => navigate(`/flashcards?source=${cardType}`, { replace: true })}
            className="min-h-11 rounded-xl bg-action px-6 py-2.5 font-semibold text-white hover:bg-action-hover"
          >
            Back to Decks
          </button>
        </div>
      </LearnerPageShell>
    );
  }

  // Show loading state for dictionary flashcards
  if (cardType === 'dictionary' && isDictionaryLoading) {
    return (
      <LearnerPageShell><PageLoading label="Loading dictionary flashcards…" className="min-h-[80vh]" /></LearnerPageShell>
    );
  }

  // Show loading state when no cards yet
  if (flashcards.length === 0 || !flashcards[currentIndex]) {
    return (
      <LearnerPageShell><PageLoading label="Loading flashcards…" className="min-h-[80vh]" /></LearnerPageShell>
    );
  }

  const currentCard = flashcards[currentIndex];
  const deckTitle = own(topicTitles, topic || '') || dictionaryData?.category?.title || topic || 'Flashcards';
  const progress = ((currentIndex + 1) / flashcards.length) * 100;
  const contentTrust = getFlashcardTrustForCard(
    currentCard,
    topic || '',
    dictionaryData?.trust,
  );
  const deckSourceLabel = currentCard.contentSource === 'curated'
    ? 'Guided deck'
    : 'Dictionary deck';

  return (
    <LearnerPageShell className="flex flex-col">
      <LearnerPageHeader
        title={deckTitle}
        subtitle={`${deckSourceLabel} · Card ${currentIndex + 1} of ${flashcards.length}`}
        icon={Layers3}
        backTo={returnContext?.to ?? `/flashcards?source=${cardType}`}
        backLabel={returnContext?.label ?? 'Back to flashcard decks'}
        trailing={(
          <div className="flex items-center gap-1">
            <TTSDisclaimer variant="tooltip" />
            {cardType === 'dictionary' && (
              <button type="button" onClick={loadMoreDictionaryCards} disabled={isDictionaryLoading} aria-label="Get new flashcards" className="flex h-11 w-11 items-center justify-center rounded-xl text-coral-700 hover:bg-coral-100 disabled:opacity-50">
                <RefreshCw className={`h-5 w-5 ${isDictionaryLoading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        )}
        below={(
          <div className="flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cream-200 dark:bg-brown-700" role="progressbar" aria-label="Flashcard progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
              <div className="h-full bg-action transition-[width,background-color] duration-300" style={{ width: `${progress}%` }} />
            </div>
            <span className="text-xs font-semibold text-brown-500 dark:text-brown-300">{currentIndex + 1} / {flashcards.length}</span>
          </div>
        )}
      />

      {/* Flashcard Area */}
      <div
        className="flex-1 flex flex-col items-center justify-center px-4 py-4 sm:py-8"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div className="w-full max-w-md">
          <p className="mb-4 text-base text-brown-600 dark:text-brown-100">Rate cards as you practice to keep your review progress.</p>
          <ContentTrustNote trust={contentTrust} className="mb-4" compact />
          <Flashcard
            front={currentCard.front}
            back={currentCard.back}
            pronunciation={currentCard.pronunciation}
            example={currentCard.example}
            onFlip={handleCardFlip}
          />
          {currentCard.wordId && (
            <Link
              to={appRoutes.word(currentCard.wordId, {
                returnTo: currentAppPath(
                  location.pathname,
                  location.search,
                  location.hash,
                ),
              })}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-coral-700 hover:bg-coral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Open this dictionary entry
            </Link>
          )}
        </div>

        {isCardFlipped && (
          <ReviewRatingButtons
            onRate={(quality) => void handleRating(quality)}
            disabled={recordReviewMutation.isPending}
            error={reviewError}
          />
        )}

        {reviewSaved && !isCardFlipped && (
          <p className="mt-4 text-sm font-semibold text-teal-700 dark:text-teal-300" role="status">
            Review saved. We will bring this card back at the right time.
          </p>
        )}
        
        {/* Navigation */}
        <div className="flex items-center justify-center gap-3 mt-4 sm:mt-6">
          <button
            onClick={handlePrevious}
            aria-label="Previous flashcard"
            disabled={currentIndex === 0}
            className="flex-none p-3 rounded-full bg-white dark:bg-brown-900 border-2 border-coral-200 disabled:opacity-30 disabled:cursor-not-allowed hover:border-coral-400 transition-colors touch-manipulation"
          >
            <ChevronLeft className="w-6 h-6 text-coral-700" />
          </button>

          {/* Decorative position strip; the header carries the "n / total" count. */}
          <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5 overflow-hidden" aria-hidden="true">
            {flashcards.map((_, index) => (
              <div
                key={index}
                className={`h-2 flex-none rounded-full transition-[width,background-color] duration-300 ${
                  index === currentIndex
                    ? 'w-8 bg-coral-500 '
                    : 'w-2 bg-gray-300 dark:bg-brown-600'
                }`}
              />
            ))}
          </div>

          <button
            onClick={handleNext}
            aria-label="Next flashcard"
            disabled={currentIndex === flashcards.length - 1}
            className="flex-none p-3 rounded-full bg-white dark:bg-brown-900 border-2 border-coral-200 disabled:opacity-30 disabled:cursor-not-allowed hover:border-coral-400 transition-colors touch-manipulation"
          >
            <ChevronRight className="w-6 h-6 text-coral-700" />
          </button>
        </div>

        {/* Deck Complete - Load More Section */}
        {currentIndex === flashcards.length - 1 && flashcards.length > 0 && (
          <div className="mt-6 p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl border-2 border-emerald-200 dark:border-emerald-700/50">
            <div className="text-center">
              <p className="text-emerald-700 dark:text-emerald-300 font-semibold mb-3">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
                Great job! You've finished this deck!
                {cardsStudied > 0 && (
                  <span className="block text-sm font-normal mt-1">
                    Cards studied this session: {cardsStudied + flashcards.length}
                  </span>
                )}
              </p>
              
              {cardType === 'dictionary' && (
                <button
                  onClick={loadMoreDictionaryCards}
                  disabled={isDictionaryLoading}
                  className="flex items-center gap-2 mx-auto px-6 py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl transition-colors disabled:opacity-50"
                >
                  {isDictionaryLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <Plus className="w-5 h-5" />
                      Load 10 More Cards
                    </>
                  )}
                </button>
              )}
              
              {cardType === 'curated' && (
                <p className="text-sm text-emerald-700 dark:text-emerald-400">
                  Try <span className="font-semibold">Dictionary mode</span> for unlimited practice!
                </p>
              )}
            </div>
          </div>
        )}

        {/* Desktop hint */}
        <p className="hidden sm:block text-sm text-brown-600 dark:text-brown-300 mt-6 font-medium">
          Use arrow keys to navigate • Click card to flip
        </p>

        {/* Mobile hint */}
        <p className="sm:hidden text-sm text-brown-600 dark:text-brown-300 mt-6 font-medium">
          Swipe to navigate • Tap card to flip
        </p>
      </div>

    </LearnerPageShell>
  );
}
