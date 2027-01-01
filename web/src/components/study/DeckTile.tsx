import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_FLASHCARD_DECKS } from '../../data/defaultFlashcards';
import type { GuidedDeck } from '../../data/guidedDecks';
import { petalsFor } from '../../lib/deckRatings';
import { Bloom } from '../day/DayScenes';
import '../day/day.css';
import { Spot, topicSpot, type SpotName } from '../SpotArt';

/** A deck that looks like one: the front card over the teal back of the next. */
export function DeckTile({ to, spot, title, word, meta, done }: {
  to: string; spot: SpotName; title: string; word?: string; meta: string[];
  /** How many of its cards the learner remembered the last time. It takes the place of `meta`, and the first card opens a petal. */
  done?: { remembered: number; total: number };
}) {
  return (
    <li className="min-w-0">
      <Link to={to} className="pressable group relative block h-full rounded-3xl pb-2 pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role focus-visible:ring-offset-4 focus-visible:ring-offset-surface">
        <span aria-hidden="true" className="absolute inset-0 left-2 top-2 rounded-3xl bg-teal-800 transition-transform duration-150 motion-reduce:transition-none [@media(hover:hover)]:group-hover:translate-x-1 [@media(hover:hover)]:group-hover:translate-y-1" />
        <span className="relative flex h-full min-h-48 flex-col items-start rounded-3xl bg-coral-100 p-4 text-ink upto-[359px]:p-3 sm:p-5">
          <span className="flex w-full items-start justify-between">
            <Spot name={spot} className="!h-14 !w-14 sm:!h-16 sm:!w-16" />
            {done && <span aria-hidden="true"><Bloom petals={Math.max(done.remembered ? 1 : 0, petalsFor(done.remembered, done.total))} className="h-10 w-10 sm:h-12 sm:w-12" /></span>}
          </span>
          {word && <span lang="ch" className="mt-3 block max-w-full break-words font-chamorro text-xl font-semibold leading-tight upto-[359px]:text-[1.0625rem] [overflow-wrap:anywhere] md:text-2xl">{word}</span>}{' '}
          <span className={`block max-w-full break-words font-bold leading-snug ${word ? 'mt-0.5 text-base' : 'mt-3 text-lg'}`}>{title}</span>{' '}
          <span className="mt-auto flex flex-wrap gap-x-3 pt-2 text-base leading-snug text-muted">{done ? <span className="font-semibold text-ink">{done.remembered} of {done.total} remembered</span> : meta.map((part, at) => <Fragment key={part}>{at > 0 && ' '}<span>{part}</span></Fragment>)}</span>
        </span>
      </Link>
    </li>
  );
}

/** One of the decks that come with the site. */
export function GuidedDeckTile({ deck: { topic, title, level }, remembered }: { deck: GuidedDeck; remembered?: number }) {
  const { cards } = DEFAULT_FLASHCARD_DECKS[topic];
  return (
    <DeckTile to={`/flashcards/${topic}?type=curated`} spot={topicSpot(topic)} title={title} word={cards.find(card => card.front.length < 13)?.front} meta={[`${cards.length} cards`, level]}
      done={remembered === undefined ? undefined : { remembered: Math.min(remembered, cards.length), total: cards.length }} />
  );
}
