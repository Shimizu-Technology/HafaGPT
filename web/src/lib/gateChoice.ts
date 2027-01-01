import { ALL_TOPICS, getTopic } from '../data/learningPath';
import { games } from '../data/gameCatalog';
import { GUIDED_DECKS } from '../data/guidedDecks';

/** What a visitor picked on a signed-out gate: a topic, a quiz, a deck or a game from the static catalogue. */
export interface GateChoice {
  title: string;
  description: string;
  meta: string;
  /** The list this choice came from, so a visitor can keep browsing. */
  backTo: string;
  backLabel: string;
  /** Visible text for the in-page link back to that list. */
  listLabel: string;
}

/** The topic, quiz, deck or game a visitor picked, taken from the route and the static catalogue. */
export function gateChoiceFor(pathname: string): GateChoice | null {
  const topicId = /^\/learn(?:ing)?\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (topicId) {
    let id: string;
    try {
      id = decodeURIComponent(topicId);
    } catch {
      return null;
    }
    const topic = getTopic(id);
    if (!topic) return null;
    return {
      title: topic.title,
      description: topic.description,
      meta: `About ${topic.estimatedMinutes} minutes. Free account.`,
      backTo: '/learning',
      backLabel: 'Back to lessons',
      listLabel: 'See all lessons',
    };
  }
  const quiz = ALL_TOPICS.find(topic => pathname.replace(/\/$/, '') === `/quiz/${topic.quizCategory}`);
  if (quiz) {
    return {
      title: `${quiz.title} quiz`,
      description: 'See which words you know and which to look at again',
      meta: 'Look around. Taking it needs a free account',
      backTo: '/quiz',
      backLabel: 'Back to quizzes',
      listLabel: 'See all quizzes',
    };
  }
  const deck = GUIDED_DECKS.find(({ topic }) => pathname.replace(/\/$/, '') === `/flashcards/${topic}`);
  if (deck) {
    return {
      title: `${deck.title} cards`,
      description: 'Turn the cards, and see them again when it’s time',
      meta: 'Look around. Studying them needs a free account',
      backTo: '/flashcards',
      backLabel: 'Back to flashcards',
      listLabel: 'See all decks',
    };
  }
  const game = games.find(candidate => candidate.to === pathname.replace(/\/$/, ''));
  if (!game) return null;
  return {
    title: game.title,
    description: game.description,
    meta: game.difficulty,
    backTo: '/games',
    backLabel: 'Back to all games',
    listLabel: 'See all games',
  };
}
