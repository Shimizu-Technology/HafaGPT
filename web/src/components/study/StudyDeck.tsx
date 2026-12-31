import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import type { QualityRating } from '../../hooks/useSpacedRepetition';
import type { NextDays } from '../../lib/studyAnswers';
import { clearDeckPlace, deckCardsId, loadDeckPlace, saveDeckPlace } from '../../lib/deckPlace';
import { createClientAttemptId } from '../../lib/clientAttemptId';
import type { Rated } from '../../lib/deckRatings';
import { DeckFinished } from './DeckFinished';
import { MissedCards } from './MissedCards';
import { RatingPanel } from './RatingPanel';
import { StudyCard } from './StudyCard';
import { StudyPage } from './StudyPage';

export interface DeckCard { front: string; back: string; pronunciation?: string; example?: string; art?: ReactNode; notes?: ReactNode; fromDictionary?: boolean }

const SWIPE = 50;

/** A rating, and how to send it again: the card it was for may no longer be here. */
interface Sent extends Rated { send: () => Promise<{ days?: number }>; again?: boolean }

/** Go through a deck: turn a card, rate it, and finish with what was really saved. A rating that was refused can be sent again until the page is left. */
export function StudyDeck({ title, source, cards, set = 0, startAt = 0, place, backTo, backLabel, trailing, holdWhileSaving = false, days, onRate, onStartAgain, finish }: {
  title: string;
  /** What kind of deck this is, before the card count. */
  source?: string;
  cards: DeckCard[];
  /** Another number for other cards. They start from the first one. */
  set?: number;
  startAt?: number;
  /** A name for this learner's deck, to come back to the same card after a reload. */
  place?: string;
  backTo: string; backLabel: string; trailing?: ReactNode;
  /** Stay on the card until its rating is saved. */
  holdWhileSaving?: boolean;
  /** When a card comes back for each rating. It counts until the card is rated. */
  days?: (index: number) => NextDays | undefined;
  /** Save one rating. Its ID stays the same when it is sent again, so the server counts it once. The answer says in how many days the card comes back, if the server gave one. */
  onRate: (index: number, quality: QualityRating, ratingId: string) => Promise<{ days?: number }>;
  /** The deck starts again from its last page. */
  onStartAgain?: () => void;
  /** Where to go from the last page. */
  finish: (restart: () => void) => ReactNode;
}) {
  const [kept] = useState(() => (place ? loadDeckPlace(place, cards) : null));
  const [index, setIndex] = useState(kept?.index ?? startAt); // One past the last card is the finish page
  const [from, setFrom] = useState(kept?.from ?? startAt); // The earliest card reached this time through
  const [flipped, setFlipped] = useState(false);
  const [rated, setRated] = useState<Record<string, Sent>>(() => Object.fromEntries((kept?.rated ?? []).map(({ at, quality, days }) => [`${set}:${at}`, { quality, days, state: 'saved' as const, send: () => onRate(at, quality, createClientAttemptId()) }])));
  const [status, setStatus] = useState('');
  const [practice, setPractice] = useState<'before' | 'now' | 'done'>('before');
  const page = useRef({ index, saving: new Set<string>(), live: true, run: 0 });
  const cardButton = useRef<HTMLButtonElement>(null);
  const finishHeading = useRef<HTMLHeadingElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const landing = useRef<'card' | 'top' | null>(null);
  const last = cards.length - 1;
  const done = index > last;
  /** The rating of a card this time through, or one from before that isn't saved yet. */
  const ratingOf = (at: number): Sent | undefined => {
    const rating = rated[`${set}:${at}`];
    return rating?.old && rating.state === 'saved' ? undefined : rating;
  };

  useEffect(() => { const now = page.current; now.live = true; return () => { now.live = false; }; }, []);

  const cardsId = deckCardsId(cards);
  useEffect(() => {
    if (!place) return;
    const saved = Object.entries(rated).flatMap(([id, { state, old, quality, days }]) => (state === 'saved' && !old && id.startsWith(`${set}:`) ? [{ at: Number(id.split(':')[1]), quality, days }] : []));
    if (done || (index === 0 && !saved.length)) clearDeckPlace(place);
    else saveDeckPlace(place, cardsId, { index, from, rated: saved });
  }, [place, cardsId, set, index, from, rated, done]);

  const goTo = useCallback((next: number, said = '') => {
    if (next < 0 || next > cards.length) return;
    // The finish page goes away, and the ratings switch off for the next card. Focus would go with them, so it moves on to the card.
    landing.current = finishHeading.current ? 'top' : document.activeElement?.closest('[role="group"]') ? 'card' : null;
    page.current.index = next;
    setIndex(next);
    setFrom(first => Math.min(first, next));
    setFlipped(false);
    setStatus(next < cards.length ? `${said}Card ${next + 1} of ${cards.length}` : '');
  }, [cards.length]);

  useEffect(() => {
    if (!landing.current || !cardButton.current) return;
    if (landing.current === 'top') document.getElementById('root')?.scrollTo({ top: 0, behavior: 'instant' });
    landing.current = null;
    cardButton.current.focus({ preventScroll: true });
  }, [index, set]);

  const startOver = useCallback(() => {
    page.current.run += 1;
    setPractice('before');
    // What isn't saved yet stays until it is.
    setRated(all => Object.fromEntries(Object.entries(all).filter(([, rating]) => rating.state !== 'saved').map(([id, rating]) => [id, { ...rating, old: true }])));
    goTo(0);
  }, [goTo]);

  const shownSet = useRef(set);
  useLayoutEffect(() => {
    if (shownSet.current === set) return;
    shownSet.current = set;
    startOver();
  }, [set, startOver]);

  const move = useCallback((by: number) => {
    if (holdWhileSaving && page.current.saving.size) return;
    goTo(page.current.index + by);
  }, [goTo, holdWhileSaving]);

  useEffect(() => {
    if (practice === 'now') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return; // Alt and an arrow is the browser's own Back
      if (event.key === 'ArrowLeft') move(-1);
      if (event.key === 'ArrowRight' && page.current.index <= last) move(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, last, practice]);

  /** Send one rating, never twice at a time. */
  const save = async (id: string, rating: Omit<Sent, 'state'>) => {
    const { saving } = page.current;
    if (saving.has(id)) return false;
    saving.add(id);
    setRated(all => ({ ...all, [id]: { ...rating, state: 'saving' } }));
    const settle = (result: Partial<Sent>) => setRated(all => ({ ...all, [id]: { ...all[id], ...result, again: false } })); // It may have become old meanwhile
    try {
      const { days } = await rating.send();
      settle({ state: 'saved', days });
      return true;
    } catch {
      settle({ state: 'failed' });
      return false;
    } finally {
      saving.delete(id);
    }
  };

  const rate = async (quality: QualityRating) => {
    const at = index;
    const { run, saving } = page.current;
    if (saving.has(`${set}:${at}`)) return;
    setStatus('Saving…');
    // The same choice after a refusal is that rating again. Another choice, or another time through, is a new one.
    const before = ratingOf(at);
    const ratingId = createClientAttemptId();
    const send = before?.state === 'failed' && !before.old && before.quality === quality ? before.send : () => onRate(at, quality, ratingId);
    const saved = await save(`${set}:${at}`, { quality, send });
    if (!page.current.live || page.current.run !== run || page.current.index !== at) return;
    if (saved) goTo(at + 1, 'Saved. ');
    else setStatus('');
  };

  const sent = Object.values(rated);
  const failed = Object.entries(rated).filter(([, rating]) => rating.state === 'failed');
  const resending = sent.some(rating => rating.again);
  const resend = async () => {
    if (resending || !failed.length) return;
    const results = await Promise.all(failed.map(([id, rating]) => save(id, { ...rating, again: true })));
    if (!page.current.live || !results.every(Boolean)) return;
    // The button goes now that its work is done, unless the learner has moved on already.
    const focused = document.activeElement;
    if (!focused || focused === document.body || focused.closest('[data-resend]')) (finishHeading.current ?? cardButton.current)?.focus({ preventScroll: true });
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

  const header = { title, backTo, backLabel, trailing };
  const missed = cards.filter((_, at) => { const rating = ratingOf(at); return rating && !rating.old && rating.quality < 3; });
  if (done && practice === 'now') return <MissedCards title={title} cards={missed} backTo={backTo} backLabel={backLabel} onDone={() => setPractice('done')} />;
  if (done) {
    return (
      <DeckFinished {...header} source={source} total={cards.length - from} rated={sent} headingRef={finishHeading} resending={resending} onResend={() => void resend()}
        missed={missed.length ? { count: missed.length, practiced: practice === 'done', go: () => setPractice('now') } : undefined}>
        {finish(() => { onStartAgain?.(); startOver(); })}
      </DeckFinished>
    );
  }

  const card = cards[index];
  const mine = ratingOf(index);
  const refused = mine?.state === 'failed' && !mine.old;
  return (
    <StudyPage
      {...header}
      subtitle={`${source ? `${source} · ` : ''}Card\u00a0${index + 1}\u00a0of\u00a0${cards.length}`}
      step={index}
      progress={((index + 1) / cards.length) * 100}
      status={status}
      onTouchStart={event => { touch.current = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null; }}
      onTouchEnd={touchEnd}
      card={<StudyCard front={card.front} back={card.back} pronunciation={card.pronunciation} example={card.example} art={card.art} fromDictionary={card.fromDictionary} flipped={flipped} onFlip={() => setFlipped(turned => !turned)} cardRef={cardButton} />}
      notes={card.notes}
      ratings={(
        <RatingPanel
          turned={flipped}
          days={rated[`${set}:${index}`] ? undefined : days?.(index)}
          saving={mine?.state === 'saving' ? mine.quality : null}
          saved={!mine && ratingOf(index - 1)?.state === 'saved'}
          error={refused ? 'Not saved. Please try again.' : null}
          resend={{ failed: failed.length, busy: resending, go: () => void resend() }}
          onRate={quality => void rate(quality)}
          moves={{ onPrevious: index > 0 ? () => move(-1) : undefined, onNext: () => move(1), last: index === last }}
        />
      )}
    />
  );
}
