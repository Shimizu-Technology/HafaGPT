import type { LucideIcon } from 'lucide-react';
import { CONFIDENCE_OPTIONS, LEARNER_MODE_OPTIONS, LEARNING_GOAL_OPTIONS, READING_SUPPORT_OPTIONS } from '../data/learningPreferences';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { GUIDED_DECKS } from '../data/guidedDecks';
import { QUIZ_CATEGORIES } from '../data/quizData';
import { CONFIDENCE_ICONS, GOAL_ICONS, MODE_ICONS, READING_ICONS } from './preferences/icons';
import { GuidedDeckTile } from './study/DeckTile';
import { QuizRow } from './study/QuizRow';

/*
 * What a visitor may see of the pages that fill up with their own learning: a made-up example, and it says so. No
 * request is made, and what can be chosen in it leads to the account page for it.
 */

const heading = 'text-xl font-bold tracking-tight';
const DECKS = [['greetings', .8], ['numbers', .5], ['family', .3], ['food', .1]] as const;
const QUIZZES = [['greetings', 7], ['numbers', 6], ['family', 5]] as const;

export function ProgressPreview() {
  return (
    <div className="space-y-8">
      <div>
        <p className="text-base font-semibold text-coral-700">An example, with made-up numbers</p>
        <h2 className="mt-1 text-3xl font-extrabold tracking-tight">4 days in a row</h2>
        <p className="mt-1 text-lg">Today: 1 quiz and 2 games.</p>
      </div>
      <section>
        <h2 className={heading}>Cards you remember</h2>
        <ul className="mt-3 grid grid-cols-2 gap-3 bigtext:grid-cols-1 sm:gap-5 lg:grid-cols-4">
          {DECKS.map(([topic, known]) => {
            const deck = GUIDED_DECKS.find(one => one.topic === topic);
            return deck && <GuidedDeckTile key={topic} deck={deck} remembered={Math.round(known * DEFAULT_FLASHCARD_DECKS[topic].cards.length)} />;
          })}
        </ul>
      </section>
      <section>
        <h2 className={heading}>Last quizzes</h2>
        <ul className="mt-1 max-w-3xl">
          {QUIZZES.map(([id, right]) => {
            const quiz = QUIZ_CATEGORIES.find(one => one.id === id);
            return quiz && <QuizRow key={id} quiz={id} to={`/quiz/${id}`} title={quiz.title} end={<span className="text-lg font-bold">{right} of {quiz.questions.length}</span>}>What you missed stays here to look at again</QuizRow>;
          })}
        </ul>
      </section>
    </div>
  );
}

const CHOICES: [string, LucideIcon, string][] = [
  ['How you are learning', MODE_ICONS.with_child, LEARNER_MODE_OPTIONS.map(one => one.title).join(', ')],
  ['Reading support', READING_ICONS.audio_pictures, READING_SUPPORT_OPTIONS.map(one => one.title).join(', ')],
  ['Chamorro confidence', CONFIDENCE_ICONS.beginner, CONFIDENCE_OPTIONS.map(one => one.title).join(', ')],
  ['Primary goal', GOAL_ICONS.conversation, LEARNING_GOAL_OPTIONS.map(one => one.title).join(', ')],
];

export function SettingsPreview() {
  return (
    <section>
      <h2 className={heading}>What you can choose</h2>
      <ul className="mt-1">
        {CHOICES.map(([label, Icon, options]) => (
          <li key={label} className="flex items-start gap-4 border-b border-cream-300 py-3 dark:border-brown-700 bigtext:flex-wrap">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-coral-100 text-coral-700"><Icon className="h-6 w-6" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 break-words bigtext:basis-full">
              <span className="block text-lg font-semibold leading-snug">{label}</span>
              <span className="block text-base text-muted">{options}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
