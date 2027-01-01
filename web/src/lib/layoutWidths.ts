/**
 * Screen sizes that the styles and the scripts both ask about, each written once, here.
 * `tailwind.config.js` turns them into `topmenu:`, `short:` and `low:`, and gives them to the
 * style sheets as `theme('media.…')`. In scripts, use `useTopMenu()` or `useMediaQuery()`.
 */

/** A phone held sideways: no height to spare. */
export const SIDEWAYS_PHONE = '(min-width: 500px) and (max-width: 1023px) and (max-height: 500px)';

/** The menu is a bar at the top. Everywhere else it is the tab bar at the bottom of a phone. The first part is Tailwind's `sm`. */
export const TOP_MENU = `(min-width: 40rem), ${SIDEWAYS_PHONE}`;

/**
 * A window that is low for its text, so what is docked joins the page (`low:`). Only larger text gets there: at the
 * usual size 36rem is 576 pixels and 31rem is 496. Below 577 pixels it also takes a window too wide for an upright phone.
 */
export const LOW_WINDOW = '(min-height: 577px) and (max-height: 36rem), (min-width: 500px) and (min-height: 501px) and (max-height: 31rem)';

/** The same for a phone held sideways. Again only with larger text: the smallest one is 320 pixels high, and 19rem is 304. */
export const LOW_SIDEWAYS = '(min-width: 500px) and (max-width: 1023px) and (max-height: 19rem)';
