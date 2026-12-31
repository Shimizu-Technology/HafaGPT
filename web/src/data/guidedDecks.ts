export interface GuidedDeck { topic: string; title: string; level: string }

/** The decks that come with the site, in the order a beginner meets them. */
export const GUIDED_DECKS: GuidedDeck[] = [
  { topic: 'greetings', title: 'Greetings & Basics', level: 'Beginner' },
  { topic: 'family', title: 'Family Members', level: 'Beginner' },
  { topic: 'numbers', title: 'Numbers 1-10', level: 'Beginner' },
  { topic: 'colors', title: 'Colors', level: 'Beginner' },
  { topic: 'food', title: 'Food & Cooking', level: 'Intermediate' },
  { topic: 'body', title: 'Body Parts', level: 'Beginner' },
  { topic: 'verbs', title: 'Common Verbs', level: 'Intermediate' },
  { topic: 'phrases', title: 'Common Phrases', level: 'Beginner' },
];
