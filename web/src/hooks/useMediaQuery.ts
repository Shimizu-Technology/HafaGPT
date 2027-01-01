import { useEffect, useState } from 'react';
import { TEXT_SIZE_CHANGED } from '../lib/largeText';
import { TOP_MENU } from '../lib/layoutWidths';

/** Track a CSS media query; false where matchMedia is unavailable. */
export function useMediaQuery(query: string): boolean {
  const read = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    const list = window.matchMedia?.(query);
    if (!list) return;
    const update = () => setMatches(window.matchMedia(query).matches);
    update();
    list.addEventListener?.('change', update);
    window.addEventListener(TEXT_SIZE_CHANGED, update);
    return () => { list.removeEventListener?.('change', update); window.removeEventListener(TEXT_SIZE_CHANGED, update); };
  }, [query]);
  return matches;
}

/** The menu is a bar at the top, not the tab bar of a phone held upright. In styles: `topmenu:`. */
export const useTopMenu = () => useMediaQuery(TOP_MENU);
