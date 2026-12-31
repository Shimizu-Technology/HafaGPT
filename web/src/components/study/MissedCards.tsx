import { useEffect, useRef, useState } from 'react';
import type { DeckCard } from './StudyDeck';
import { StudyCard } from './StudyCard';
import { StudyPage } from './StudyPage';

/** The cards someone missed, once more, until each one is known. Only practice: nothing is sent, so no card comes back sooner or later for it. */
export function MissedCards({ title, cards, backTo, backLabel, onDone }: { title: string; cards: DeckCard[]; backTo: string; backLabel: string; onDone: () => void }) {
  const [waiting, setWaiting] = useState(cards);
  const [step, setStep] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const cardButton = useRef<HTMLButtonElement>(null);
  const [card, ...others] = waiting;
  const left = `${waiting.length} ${waiting.length === 1 ? 'card' : 'cards'} left`;

  // The two answers switch off for the next card, so focus moves on to it.
  useEffect(() => {
    if (!step) document.getElementById('root')?.scrollTo({ top: 0, behavior: 'instant' });
    cardButton.current?.focus({ preventScroll: true });
  }, [step]);

  const answer = (known: boolean) => {
    if (known && !others.length) { onDone(); return; }
    setWaiting(known ? others : [...others, card]);
    setFlipped(false);
    setStep(now => now + 1);
  };

  return (
    <StudyPage
      title={title}
      subtitle={`Practice · ${left}`}
      step={step}
      progress={((cards.length - waiting.length) / cards.length) * 100}
      backTo={backTo}
      backLabel={backLabel}
      status={step ? left : ''}
      card={<StudyCard key={step} front={card.front} back={card.back} pronunciation={card.pronunciation} example={card.example} art={card.art} fromDictionary={card.fromDictionary} flipped={flipped} onFlip={() => setFlipped(turned => !turned)} cardRef={cardButton} />}
      notes={card.notes}
      ratings={(
        <>
          <p id="missed-question" className="min-h-12 text-center text-base leading-6"><span className="block font-semibold">{flipped ? 'Do you know it now?' : 'Say it, then turn the card'}</span><span className="block text-muted">Just practice. Your ratings stay.</span></p>
          <div role="group" aria-labelledby="missed-question" className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={!flipped} onClick={() => answer(false)} className="action-button action-secondary min-h-14 text-[1.0625rem]">Not yet</button>
            <button type="button" disabled={!flipped} onClick={() => answer(true)} className="action-button action-primary min-h-14 text-[1.0625rem]">Got it</button>
          </div>
        </>
      )}
    />
  );
}
