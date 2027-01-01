import { useLayoutEffect } from 'react';

/** The pages that list the ways to practice. Each of those goes back to the one it was opened from. */
const PLACES = {
  '/': 'Back to My day',
  '/learning': 'Back to lessons',
  '/library': 'Back to all the tools',
} as const;
type Place = keyof typeof PLACES;

/** In memory only: a page opened from a link, or loaded again, goes back to My day. */
let last: Place = '/';
/** The same without All the tools, which has its own way back. */
let lastMain: Exclude<Place, '/library'> = '/';

/** Called by the three pages themselves. */
export function useRememberPlace(place: Place) {
  useLayoutEffect(() => {
    last = place;
    if (place !== '/library') lastMain = place;
  }, [place]);
}

/** Where Back leads from a list of decks, quizzes, games, stories or conversations. */
export const backToPlace = () => ({ backTo: last as string, backLabel: PLACES[last] as string });
export const backFromLibrary = () => ({ backTo: lastMain as string, backLabel: PLACES[lastMain] as string });
