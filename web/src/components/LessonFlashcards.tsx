import { useState, useCallback, useEffect } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { LearningTopic } from '../data/learningPath';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { Button } from './Button';
import { LessonDock } from './LessonDock';
import { cardArt } from './CardArt';
import { StudyCard } from './study/StudyCard';
import { TTSDisclaimer } from './TTSDisclaimer';
import { getCuratedDeckConceptIds } from '../data/conceptEvidence';
import { cardSet } from '../lib/tapQuestions';

interface LessonFlashcardsProps {
  topic: LearningTopic;
  onComplete: (cardsCount: number, conceptIds: string[]) => void;
  onSkip: () => void;
  initialIndex?: number;
  initialViewed?: number[];
  onProgress?: (index: number, viewed: number[]) => void;
  /** A few cards at a time, each set with its own way to the quiz. */
  inSets?: boolean;
}

/** Run the flashcard step of a lesson using the topic's aligned deck and trust. */
export function LessonFlashcards({ topic, onComplete, onSkip, initialIndex = 0, initialViewed = [0], onProgress, inSets = false }: LessonFlashcardsProps) {
  const deck = DEFAULT_FLASHCARD_DECKS[topic.flashcardCategory];
  const cards = deck?.cards || [];

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isFlipped, setIsFlipped] = useState(false);
  const [viewedCards, setViewedCards] = useState<Set<number>>(new Set(initialViewed));


  useEffect(() => {
    onProgress?.(currentIndex, [...viewedCards]);
  }, [currentIndex, viewedCards, onProgress]);

  const currentCard = cards[currentIndex];
  const { from, to } = inSets ? cardSet(cards.length, currentIndex) : { from: 0, to: cards.length };
  const allViewed = cards.slice(from, to).every((_, at) => viewedCards.has(from + at));
  const atEnd = currentIndex === to - 1;
  const more = Math.min(cardSet(cards.length, to).to, cards.length) - to;
  const concepts = getCuratedDeckConceptIds(topic.flashcardCategory);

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
        <span>Card {currentIndex - from + 1} of {to - from}</span>
        {atEnd && allViewed && more > 0 && <button type="button" onClick={handleNext} className="min-h-11 font-semibold text-coral-700 underline underline-offset-4">{more} more cards</button>}
        {!allViewed && <button type="button" onClick={onSkip} className="min-h-11 font-semibold text-coral-700 underline underline-offset-4">Skip to quiz</button>}
      </div>

      <div className="mt-2 short:!mt-1">
        <StudyCard
          front={currentCard.front}
          back={currentCard.back}
          pronunciation={currentCard.pronunciation}
          teaching
          art={cardArt({ ...currentCard, colors: topic.flashcardCategory === 'colors' }, 'mb-4 !h-24 !w-24 low:!hidden beside:!block beside:!mb-0 beside:!h-20 beside:!w-20')}
          flipped={isFlipped}
          onFlip={handleFlip}
        />
      </div>
      <TTSDisclaimer variant="inline" className="mt-4" />

      <LessonDock>
        <div className="flex gap-3">
          <Button size="large" variant="secondary" aria-label="Previous card" onClick={handlePrev} disabled={currentIndex === from} className="min-h-[3.25rem] w-16 flex-none bigtext:!w-[56px] bigtext:!px-0">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Button>
          {!atEnd ? (
            <Button size="large" onClick={handleNext} className="min-h-[3.25rem] min-w-0 flex-1 text-[1.0625rem] bigtext:!px-[8px]">Next card <ArrowRight className="h-5 w-5 flex-none bigtext:hidden" aria-hidden="true" /></Button>
          ) : (
            <Button size="large" onClick={() => onComplete(viewedCards.size, inSets ? concepts.filter((_, index) => viewedCards.has(index)) : concepts)} disabled={!allViewed} className="min-h-[3.25rem] min-w-0 flex-1 text-[1.0625rem] bigtext:!px-[8px]">
              {allViewed ? <>Continue to quiz <ArrowRight className="h-5 w-5 flex-none bigtext:hidden" aria-hidden="true" /></> : 'View all cards first'}
            </Button>
          )}
        </div>
      </LessonDock>
    </>
  );
}
