import plugin from 'tailwindcss/plugin.js';
import { LOW_COMPUTER, LOW_SIDEWAYS, LOW_WINDOW, SIDEWAYS_PHONE, TOP_MENU } from './src/lib/layoutWidths.ts';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  future: {
    // Touch devices fire :hover on tap and keep it; hover styles only apply
    // where a real pointer can hover.
    hoverOnlyWhenSupported: true,
  },
  theme: {
    // In rem, so a computer with large text gets the layout of a window that is narrow for its text, instead of
    // columns too thin for a word. At the usual text size these are 640, 768, 1024, 1280 and 1536 pixels.
    screens: { sm: '40rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' },
    media: { short: SIDEWAYS_PHONE, topmenu: TOP_MENU, lowWindow: LOW_WINDOW, lowComputer: LOW_COMPUTER },
    extend: {
      // Nothing on the site is smaller than 14px. The two small names keep
      // working on every page, at sizes a parent can read on a phone.
      fontSize: {
        xs: ['0.875rem', { lineHeight: '1.25rem' }],
        sm: ['0.9375rem', { lineHeight: '1.375rem' }],
      },
      fontFamily: {
        // Chamorro language text (words, phrases, stories). English UI text
        // stays in the platform sans-serif face set on <body>.
        chamorro: ['"Literata Variable"', 'Literata', 'Georgia', 'serif'],
      },
      colors: {
        // Small semantic contract. Existing palette aliases remain compatible.
        action: 'rgb(var(--action) / <alpha-value>)',
        'action-hover': 'rgb(var(--action-hover) / <alpha-value>)',
        'on-action': 'rgb(var(--on-action) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        'surface-subtle': 'rgb(var(--surface-subtle) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        'focus-role': 'rgb(var(--focus-role) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        'danger-hover': 'rgb(var(--danger-hover) / <alpha-value>)',
        // New tropical color palette inspired by HafaGPT icon
        // Token-backed so dark mode can re-key it by role (index.css).
        coral: {
          50: 'rgb(var(--coral-50) / <alpha-value>)',
          100: 'rgb(var(--coral-100) / <alpha-value>)',
          200: 'rgb(var(--coral-200) / <alpha-value>)',
          300: 'rgb(var(--coral-300) / <alpha-value>)',
          400: 'rgb(var(--coral-400) / <alpha-value>)',
          500: 'rgb(var(--coral-500) / <alpha-value>)',
          600: 'rgb(var(--coral-600) / <alpha-value>)',
          700: 'rgb(var(--coral-700) / <alpha-value>)',
          800: 'rgb(var(--coral-800) / <alpha-value>)',
          900: 'rgb(var(--coral-900) / <alpha-value>)',
          950: 'rgb(var(--coral-950) / <alpha-value>)',
        },
        teal: {
          50: '#F0F9F9',
          100: '#D9F1F1',
          200: '#B8E6E6',
          300: '#88D5D6',
          400: '#6BC3C4',
          500: '#5DAFB0',  // Main teal - from icon robot
          600: '#4A8E8F',
          700: '#3D7273',
          800: '#355D5E',
          900: '#304E4F',
          950: '#173334',
        },
        cream: {
          50: '#FEFDFB',
          100: '#FFF8F0',  // Light mode surface
          200: '#F5E6D3',  // Light mode background - from icon
          300: '#E8D4BC',
          400: '#D9BFA0',
          500: '#C9A883',
          600: '#B18E68',
          700: '#8F7050',
          800: '#6F5540',
          900: '#584436',
        },
        brown: {
          50: '#F7F3F0',
          100: '#E8DED6',
          200: '#D4BFB0',
          300: '#B89B85',
          400: '#9D7A5F',
          500: '#76593E',
          600: '#5A4430',
          700: '#453428',  // Dark mode surfaces
          800: '#3A2A1D',  // Main brown - from icon outlines
          950: '#1C1512',
          900: '#2A1F1A',  // Dark mode background
        },
        // Keep ocean for backward compatibility but add hibiscus
        ocean: {
          50: '#F0F9F9', 100: '#D9F1F1', 200: '#B8E6E6',
          300: '#88D5D6', 400: '#6BC3C4', 500: '#5DAFB0',
          600: '#4A8E8F', 700: '#3D7273', 800: '#355D5E',
          900: '#304E4F', 950: '#173334',
        },
        hibiscus: {
          50: '#FEF3F1',
          100: '#FCE7E3',
          200: '#F9CFC7',
          300: '#F5A598',
          400: '#F17B6A',
          500: '#E96757',  // Hibiscus flower red
          600: '#D8574A',
          700: '#B83730',
          800: '#96302E',
          900: '#7B2B2C',
          950: '#451517',
        },
      },
      // Motion contract: strong ease-out for UI that responds or enters,
      // strong ease-in-out for things moving on screen. Built-in CSS curves
      // feel sluggish. Durations stay under 300ms for interface feedback.
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.23, 1, 0.32, 1)',
        out: 'cubic-bezier(0.23, 1, 0.32, 1)',
        'in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
        drawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
      // `scale` is the press-feedback property (see index.css). Including it
      // keeps press feedback smooth on elements that set their own transition.
      transitionProperty: {
        DEFAULT: 'color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, filter, backdrop-filter, scale',
        colors: 'color, background-color, border-color, text-decoration-color, fill, stroke, scale',
        opacity: 'opacity, scale',
        shadow: 'box-shadow, scale',
        transform: 'transform, scale',
      },
    },
  },
  plugins: [
    // Text that is large for the width of the screen. Set by src/lib/largeText.ts.
    plugin(({ addVariant }) => addVariant('bigtext', '[data-large-text] &')),
    // Text a little too large for this width: labels that also have a sign can go. `bigtext` is always this too.
    plugin(({ addVariant }) => addVariant('snug', '[data-snug-text] &')),
    // An upright phone about as short as an iPhone SE.
    plugin(({ addVariant }) => addVariant('small', '@media (max-width: 499px) and (max-height: 700px)')),
    plugin(({ addVariant }) => addVariant('tiny', '@media (max-width: 499px) and (max-height: 640px)')),
    // The menu is at the top: a wide window, or a phone held sideways. Anything that makes room for the tab bar asks this, not `sm:`.
    plugin(({ addVariant }) => addVariant('topmenu', `@media ${TOP_MENU}`)),
    // A phone held sideways: no height to spare. Put `!` on these, because sm: and lg: come after them.
    plugin(({ addVariant }) => addVariant('short', `@media ${SIDEWAYS_PHONE}`)),
    // A window that is low for its text: what is docked joins the page.
    plugin(({ addVariant }) => addVariant('low', `@media ${LOW_WINDOW}, ${LOW_SIDEWAYS}, ${LOW_COMPUTER}`)),
    plugin(({ addVariant }) => addVariant('lowdesk', `@media ${LOW_COMPUTER}`)),
    // The sideways phone, when the text also leaves room for a picture beside the words.
    plugin(({ addVariant }) => addVariant('beside', '[data-beside] &')),
    // The narrowest phones: `upto-[359px]:`. Where two apply, the narrower one wins. (Tailwind has no `max-[…px]:` while its screens are in rem.)
    plugin(({ matchVariant }) => matchVariant('upto', width => `@media (max-width: ${width})`, { sort: (a, b) => parseFloat(b.value) - parseFloat(a.value) })),
  ],
};
