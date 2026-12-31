import { useState, useCallback, useEffect } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { LearningTopic } from '../data/learningPath';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { Button } from './Button';
import { LessonDock } from './LessonDock';
import { GreetingArt } from './GreetingArt';
import { LearnerProgress } from './LearnerProgress';
import { StudyCard } from './study/StudyCard';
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

  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3 text-base text-muted">
        <span>Card {currentIndex + 1} of {cards.length}</span>
        {!allViewed && <button type="button" onClick={onSkip} className="min-h-11 font-semibold text-coral-700 underline underline-offset-4">Skip to Quiz</button>}
      </div>
      <div className="short:hidden"><LearnerProgress value={progress} label="Cards viewed" /></div>

      <div className="mt-5 short:!mt-1">
        <StudyCard
          front={currentCard.front}
          back={currentCard.back}
          pronunciation={currentCard.pronunciation}
          sayOnFront
          art={<GreetingArt phrase={currentCard.front} className="mb-4 !h-24 !w-24 beside:!mb-0 beside:!h-20 beside:!w-20" />}
          flipped={isFlipped}
          onFlip={handleFlip}
        />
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
