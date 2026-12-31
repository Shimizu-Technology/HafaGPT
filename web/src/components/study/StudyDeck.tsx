import { useCallback, useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import type { QualityRating } from '../../hooks/useSpacedRepetition';
import type { Rated } from '../../lib/deckRatings';
import { DeckFinished } from './DeckFinished';
import { RatingPanel } from './RatingPanel';
import { StudyCard } from './StudyCard';
import { StudyPage } from './StudyPage';

export interface DeckCard { front: string; back: string; pronunciation?: string; example?: string; art?: ReactNode; notes?: ReactNode }

const SWIPE = 50;

/** Go through a deck: turn a card, rate it, and finish with what was really saved. Start a new one with a new `key`. */
export function StudyDeck({ title, source, cards, startAt = 0, backTo, backLabel, trailing, holdWhileSaving = false, onRate, finish }: {
  title: string;
  /** What kind of deck this is, before the card count. */
  source?: string;
  cards: DeckCard[]; startAt?: number;
  backTo: string; backLabel: string; trailing?: ReactNode;
  /** Stay on the card until its rating is saved. */
  holdWhileSaving?: boolean;
  /** Save one rating. The answer says in how many days the card comes back, if the server gave one. */
  onRate: (index: number, quality: QualityRating) => Promise<{ days?: number }>;
  /** Where to go from the last page. */
  finish: (restart: () => void) => ReactNode;
}) {
  const [index, setIndex] = useState(startAt); // One past the last card is the finish page
  const [flipped, setFlipped] = useState(false);
  const [rated, setRated] = useState<Record<number, Rated>>({});
  const [status, setStatus] = useState('');
  const page = useRef({ index: startAt, saving: new Set<number>(), live: true, run: 0 });
  const cardButton = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const last = cards.length - 1;
  const done = index > last;
  const mine = rated[index];

  useEffect(() => { const now = page.current; now.live = true; return () => { now.live = false; }; }, []);

  const goTo = useCallback((next: number, said = '') => {
    if (next < 0 || next > cards.length) return;
    page.current.index = next;
    setIndex(next);
    setFlipped(false);
    setStatus(next < cards.length ? `${said}Card ${next + 1} of ${cards.length}` : '');
  }, [cards.length]);

  const move = useCallback((by: number) => {
    if (holdWhileSaving && page.current.saving.size) return;
    goTo(page.current.index + by);
  }, [goTo, holdWhileSaving]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return; // Alt and an arrow is the browser's own Back
      if (event.key === 'ArrowLeft') move(-1);
      if (event.key === 'ArrowRight' && page.current.index <= last) move(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, last]);

  const rate = async (quality: QualityRating) => {
    const at = index;
    const { run, saving } = page.current;
    if (saving.has(at)) return;
    saving.add(at);
    const isCurrent = () => page.current.live && page.current.run === run; // Not after a restart
    setStatus('Saving…');
    setRated(all => ({ ...all, [at]: { quality, state: 'saving' } }));
    try {
      const { days } = await onRate(at, quality);
      if (!isCurrent()) return;
      setRated(all => ({ ...all, [at]: { quality, state: 'saved', days } }));
      if (page.current.index !== at) return;
      const fromRatings = document.activeElement?.closest('[role="group"]');
      goTo(at + 1, 'Saved. ');
      // The ratings switch off for the next card, so a keyboard moves on to that card.
      if (fromRatings) cardButton.current?.focus({ preventScroll: true });
    } catch {
      if (!isCurrent()) return;
      setStatus('');
      setRated(all => ({ ...all, [at]: { quality, state: 'failed' } }));
    } finally {
      saving.delete(at);
    }
  };

  const touchEnd = (event: TouchEvent) => {
    const from = touch.current;
    const to = event.changedTouches[0];
    touch.current = null;
    if (!from || !to) return;
    const x = to.clientX - from.x;
    if (Math.abs(x) <= SWIPE || Math.abs(x) < Math.abs(to.clientY - from.y)) return;
    move(x < 0 ? 1 : -1);
  };

  const restart = () => {
    page.current.run += 1;
    page.current.saving = new Set();
    setRated({});
    goTo(0);
  };
  const notSaved = cards.findIndex((_, at) => rated[at]?.state === 'failed');

  const header = { title, backTo, backLabel, trailing };
  if (done) return <DeckFinished {...header} source={source} total={cards.length} rated={Object.values(rated)} onFix={() => goTo(notSaved)}>{finish(restart)}</DeckFinished>;

  const card = cards[index];
  const previous = index > 0 ? rated[index - 1] : undefined;
  return (
    <StudyPage
      {...header}
      subtitle={`${source ? `${source} · ` : ''}Card\u00a0${index + 1}\u00a0of\u00a0${cards.length}`}
      step={index}
      progress={((index + 1) / cards.length) * 100}
      status={status}
      onTouchStart={event => { touch.current = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null; }}
      onTouchEnd={touchEnd}
      card={<StudyCard front={card.front} back={card.back} pronunciation={card.pronunciation} example={card.example} art={card.art} flipped={flipped} onFlip={() => setFlipped(turned => !turned)} cardRef={cardButton} />}
      notes={card.notes}
      ratings={(
        <RatingPanel
          turned={flipped}
          saving={mine?.state === 'saving' ? mine.quality : null}
          saved={!mine && previous?.state === 'saved'}
          error={mine?.state === 'failed' ? 'Not saved. Please try again.' : null}
          onRate={quality => void rate(quality)}
          moves={{ onPrevious: index > 0 ? () => move(-1) : undefined, onNext: () => move(1), last: index === last }}
        />
      )}
    />
  );
}
