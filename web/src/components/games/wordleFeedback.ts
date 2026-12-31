export const WORDLE_FEEDBACK = {
  correct: { mark: '✓', label: 'right letter, right spot' },
  present: { mark: '↔', label: 'right letter, different spot' },
  absent: { mark: '×', label: 'not in the word' },
  unused: { mark: '', label: 'not tried' },
  empty: { mark: '', label: 'not submitted' },
} as const;

/** The color of a mark. Its sign says the same, for whoever doesn't see the color. */
export const MARK_STYLE = {
  correct: 'border-teal-700 bg-teal-700 text-white',
  present: 'border-amber-700 bg-amber-700 text-white',
  absent: 'border-brown-500 bg-brown-500 text-white dark:border-brown-600 dark:bg-brown-600',
} as const;
