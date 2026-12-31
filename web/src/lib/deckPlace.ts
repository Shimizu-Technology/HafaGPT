import type { QualityRating } from '../hooks/useSpacedRepetition';
import { tabStorage } from './browserStorage';

/** Where someone is in a deck. Kept in this tab through a reload, until the deck is finished or six hours pass. */
export interface DeckPlace {
  index: number;
  /** The earliest card reached. */
  from: number;
  /** The ratings the server has, by card. */
  rated: { at: number; quality: QualityRating; days?: number }[];
}

const KEPT_FOR = 6 * 60 * 60 * 1000;
const placeKey = (deck: string) => `hafagpt_deck_place_v1_${deck}`;
const cardsKey = (deck: string) => `hafagpt_deck_cards_v1_${deck}`;
const read = (key: string) => {
  try { return JSON.parse(tabStorage.get(key) ?? 'null'); } catch { return null; }
};
const isCard = (at: unknown, count: number) => Number.isInteger(at) && (at as number) >= 0 && (at as number) < count;

/** Which cards these are, in order: a place among other cards means nothing. */
export const deckCardsId = (cards: { front: string }[]) => JSON.stringify(cards.map(card => card.front));

export function loadDeckPlace(deck: string, cards: { front: string }[]): DeckPlace | null {
  const kept = read(placeKey(deck));
  if (!kept || !(Date.now() - kept.at < KEPT_FOR) || kept.cards !== deckCardsId(cards)) return null;
  if (!isCard(kept.index, cards.length) || !isCard(kept.from, kept.index + 1) || !Array.isArray(kept.rated)) return null;
  if (!kept.rated.every((one: DeckPlace['rated'][number] | null) => one && isCard(one.at, cards.length) && isCard(one.quality, 6) && (one.days === undefined || Number.isFinite(one.days)))) return null;
  return { index: kept.index, from: kept.from, rated: kept.rated };
}

export function saveDeckPlace(deck: string, cards: string, place: DeckPlace) {
  tabStorage.set(placeKey(deck), JSON.stringify({ ...place, cards, at: Date.now() }));
}

export const clearDeckPlace = (deck: string) => tabStorage.remove(placeKey(deck));

/** Dictionary cards are picked at random, so they are kept for the place among them. Without a place they aren't used again. */
export const keepDeckCards = (deck: string, cards: unknown) => tabStorage.set(cardsKey(deck), JSON.stringify(cards));

export function keptDeckCards<T extends { cards: { front: string }[] }>(deck: string): T | undefined {
  const kept = read(cardsKey(deck)) as T | null;
  if (!Array.isArray(kept?.cards) || !kept.cards.every(card => typeof card?.front === 'string')) return undefined;
  return loadDeckPlace(deck, kept.cards) ? kept : undefined;
}
