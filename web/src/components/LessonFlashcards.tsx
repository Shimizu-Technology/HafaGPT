import { useState, useCallback, useEffect } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { LearningTopic } from '../data/learningPath';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { PronunciationButton } from './PronunciationButton';
import { Button } from './Button';
import { LessonDock } from './LessonDock';
import { GreetingArt } from './GreetingArt';
import { LearnerProgress } from './LearnerProgress';
import { TTSDisclaimer } from './TTSDisclaimer';
import { getCuratedDeckConceptIds } from '../data/conceptEvidence';

interface LessonFlashcardsProps {
  topic: LearningTopic;
  onComplete: (cardsCount: number, conceptIds: string[]) => void;
  onSkip: () => void;
  initialIndex?: number;
  initialViewed?: number[];
  onProgress?: (index: number, viewed: number[]) => void;
}

/** Run the flashcard step of a lesson using the topic's aligned deck and trust. */
export function LessonFlashcards({ topic, onComplete, onSkip, initialIndex = 0, initialViewed = [0], onProgress }: LessonFlashcardsProps) {
  const deck = DEFAULT_FLASHCARD_DECKS[topic.flashcardCategory];
  const cards = deck?.cards || [];

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isFlipped, setIsFlipped] = useState(false);
  const [viewedCards, setViewedCards] = useState<Set<number>>(new Set(initialViewed));


  useEffect(() => {
    onProgress?.(currentIndex, [...viewedCards]);
  }, [currentIndex, viewedCards, onProgress]);

  const currentCard = cards[currentIndex];
  const progress = ((viewedCards.size) / cards.length) * 100;
  const allViewed = viewedCards.size === cards.length;

  const handleFlip = useCallback(() => {
    setIsFlipped(!isFlipped);
  }, [isFlipped]);

  const handleNext = useCallback(() => {
    if (currentIndex < cards.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setIsFlipped(false);
      setViewedCards(prev => new Set([...prev, currentIndex + 1]));
    }
  }, [currentIndex, cards.length]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setIsFlipped(false);
    }
  }, [currentIndex]);


  if (!deck || cards.length === 0) {
    return (
      <>
        <p className="py-8 text-lg">This topic has no cards yet. You can go on to the quiz.</p>
        <LessonDock><Button size="large" onClick={onSkip} className="w-full">Go to the quiz <ArrowRight className="h-5 w-5" aria-hidden="true" /></Button></LessonDock>
      </>
    );
  }

  const face = 'col-start-1 row-start-1 flex min-w-0 flex-col items-center justify-center rounded-3xl px-5 pb-24 pt-10 text-center beside:!flex-row beside:!justify-start beside:!gap-4 beside:!py-2 beside:!pr-28 beside:!text-left transition-opacity duration-150 motion-reduce:transition-none';
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3 text-base text-muted">
        <span>Card {currentIndex + 1} of {cards.length}</span>
        {!allViewed && <button type="button" onClick={onSkip} className="min-h-11 font-semibold text-coral-700 underline underline-offset-4">Skip to Quiz</button>}
      </div>
      <div className="short:hidden"><LearnerProgress value={progress} label="Cards viewed" /></div>

      <div className="relative mt-5 short:!mt-1">
        <button
          type="button"
          aria-pressed={isFlipped}
          aria-label={isFlipped ? `Show the Chamorro side for ${currentCard.back}` : `Show the meaning of ${currentCard.front}`}
          onClick={handleFlip}
          className="selectable group block w-full cursor-pointer rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role focus-visible:ring-offset-4 focus-visible:ring-offset-surface"
        >
          <div className="grid min-h-[min(24rem,50svh)] w-full beside:!min-h-[7.25rem]">
            <div className={`${face} bg-coral-100 text-ink ${isFlipped ? 'invisible opacity-0' : ''}`} aria-hidden={isFlipped}>
              <GreetingArt phrase={currentCard.front} className="mb-4 !h-24 !w-24 beside:!mb-0 beside:!h-20 beside:!w-20" />
              <div className="min-w-0 max-w-full">
                <p lang="ch" className="max-w-full break-words font-chamorro text-4xl font-semibold leading-tight [overflow-wrap:anywhere] sm:text-5xl short:!text-[min(3rem,9vw)]">{currentCard.front}</p>
                {currentCard.pronunciation && <p className="mt-3 beside:!mt-1 text-lg italic text-muted">({currentCard.pronunciation})</p>}
                <p className="mt-5 text-base text-muted short:!mt-1">Tap to see what it means</p>
              </div>
            </div>
            <div className={`${face} bg-teal-800 text-cream-50 ${isFlipped ? '' : 'invisible opacity-0'}`} aria-hidden={!isFlipped}>
              <div className="min-w-0 max-w-full">
                <p className="max-w-full break-words text-3xl font-bold leading-tight sm:text-4xl short:!text-[min(2.25rem,8vw)]">{currentCard.back}</p>
                {currentCard.pronunciation && <p className="mt-3 beside:!mt-1 text-lg italic">({currentCard.pronunciation})</p>}
                <p className="mt-5 text-base short:!mt-1">Tap to turn it back</p>
              </div>
            </div>
          </div>
        </button>
        {/* Over the card, not inside its button, so it can be reached and pressed on its own. */}
        <div className="big-sound pointer-events-none absolute inset-x-0 bottom-5 flex justify-center beside:!inset-y-0 beside:!left-auto beside:!right-4 beside:!items-center">
          <div className="pointer-events-auto"><PronunciationButton key={currentCard.front} text={currentCard.front} label="Hear it" /></div>
        </div>
      </div>
      <TTSDisclaimer variant="inline" className="mt-4" />

      <LessonDock>
        <div className="flex gap-3">
          <Button size="large" variant="secondary" aria-label="Previous card" onClick={handlePrev} disabled={currentIndex === 0} className="min-h-[3.25rem] w-16 flex-none">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Button>
          {currentIndex < cards.length - 1 ? (
            <Button size="large" onClick={handleNext} className="min-h-[3.25rem] flex-1 text-[1.0625rem]">Next card <ArrowRight className="h-5 w-5" aria-hidden="true" /></Button>
          ) : (
            <Button size="large" onClick={() => onComplete(cards.length, getCuratedDeckConceptIds(topic.flashcardCategory))} disabled={!allViewed} className="min-h-[3.25rem] flex-1 text-[1.0625rem]">
              {allViewed ? <>Continue to Quiz <ArrowRight className="h-5 w-5" aria-hidden="true" /></> : 'View all cards first'}
            </Button>
          )}
        </div>
      </LessonDock>
    </>
  );
}
