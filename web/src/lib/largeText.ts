import { useSyncExternalStore } from 'react';

import type { CSSProperties } from 'react';

/**
 * Marks the page when text is large for the space it has: 200% text on a phone,
 * for example. Rows that sit side by side then stack, so words never break apart
 * and nothing covers anything else. Tailwind: `bigtext:`. CSS: `[data-large-text]`.
 * `data-snug-text` comes a little earlier, for labels that can go. Tailwind: `snug:`.
 * `data-short-text` says the same about height: no room for anything docked.
 * `data-beside` is a phone held sideways with room for a picture beside the words. Tailwind: `beside:`.
 */
const NARROW_IN_REMS = 18;
const SNUG_IN_REMS = 20;
const SHORT_IN_REMS = 32.5;
const BESIDE_IN_REMS = 32;

/** Sent when the reader's text size changes. Browsers don't always tell `matchMedia` about it. */
export const TEXT_SIZE_CHANGED = 'hafagpt:text-size';

export function watchLargeText() {
  const root = document.documentElement;
  const update = () => {
    const rem = parseFloat(getComputedStyle(root).fontSize);
    const before = root.hasAttribute('data-large-text');
    if (root.toggleAttribute('data-large-text', window.innerWidth / rem < NARROW_IN_REMS) !== before) {
      // Safari keeps the old widths after a phone is turned, unless the page is measured at another width in between.
      document.body.style.width = '99%';
      void document.body.offsetWidth;
      document.body.style.width = '';
    }
    root.toggleAttribute('data-snug-text', window.innerWidth / rem < SNUG_IN_REMS);
    root.toggleAttribute('data-short-text', window.innerHeight / rem <= SHORT_IN_REMS);
    root.toggleAttribute('data-beside', window.innerHeight <= 500 && window.innerWidth < 1024 && window.innerWidth / rem >= BESIDE_IN_REMS);
  };
  update();
  window.addEventListener('resize', update);
  if (typeof ResizeObserver === 'undefined') return;
  // One rem wide, so it changes size whenever the reader changes theirs.
  const ruler = document.createElement('span');
  ruler.setAttribute('aria-hidden', 'true');
  ruler.style.cssText = 'position:fixed;left:0;top:0;width:1rem;height:1px;visibility:hidden;pointer-events:none';
  document.body.append(ruler);
  new ResizeObserver(() => { update(); window.dispatchEvent(new Event(TEXT_SIZE_CHANGED)); }).observe(ruler);
}

/** How many letters the longest word has. A word never breaks, so this is what has to fit. */
export const longestPart = (text: string) => Math.max(1, ...text.split(/[\s-]+/).map(part => part.length));

/**
 * For a word set in large type: the size at which its longest part still fits a narrow screen, as `--fit`.
 * Use it with large text only: `bigtext:!text-[min(2.25rem,var(--fit))]`.
 */
export function fitWord(text: string) {
  return { '--fit': `${Math.round(1200 / longestPart(text)) / 10}vw` } as CSSProperties;
}

const isLarge = () => document.documentElement.hasAttribute('data-large-text');
const onChange = (notify: () => void) => {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ['data-large-text'] });
  return () => observer.disconnect();
};
/** For what has to stand somewhere else on the page with large text. Use `bigtext:` for everything else. */
export const useLargeText = () => useSyncExternalStore(onChange, isLarge);
