/**
 * Marks the page when text is large for the space it has: 200% text on a phone,
 * for example. Rows that sit side by side then stack, so words never break apart
 * and nothing covers anything else. Tailwind: `bigtext:`. CSS: `[data-large-text]`.
 */
const NARROW_IN_REMS = 18;

export function watchLargeText() {
  const root = document.documentElement;
  const update = () => root.toggleAttribute('data-large-text', window.innerWidth / parseFloat(getComputedStyle(root).fontSize) < NARROW_IN_REMS);
  update();
  window.addEventListener('resize', update);
  if (typeof ResizeObserver === 'undefined') return;
  // One rem wide, so it changes size whenever the reader changes theirs.
  const ruler = document.createElement('span');
  ruler.setAttribute('aria-hidden', 'true');
  ruler.style.cssText = 'position:fixed;left:0;top:0;width:1rem;height:1px;visibility:hidden;pointer-events:none';
  document.body.append(ruler);
  new ResizeObserver(update).observe(ruler);
}
