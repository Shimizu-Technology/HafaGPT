import { Check } from 'lucide-react';
import { DEFAULT_FLASHCARD_DECKS } from '../../data/defaultFlashcards';
import { GUIDED_DECKS } from '../../data/guidedDecks';
import { QUIZ_CATEGORIES } from '../../data/quizData';
import { answersInChamorro, plainQuotes } from '../../lib/quizWords';
import { cardArt } from '../CardArt';
import { QuestionWords } from './AnswerList';
import { GuidedDeckTile } from './DeckTile';
import { QuizRow } from './QuizRow';

/*
 * What a visitor may see of the flashcards and the quizzes: the lists that come with the site. No request is made, and
 * choosing one leads to the account page for it, as before.
 */

export function DecksPreview() {
  return (
    <section>
      <h2 className="sr-only">The decks</h2>
      <ul className="grid grid-cols-2 gap-3 bigtext:grid-cols-1 sm:grid-cols-3 sm:gap-5">{GUIDED_DECKS.map(deck => <GuidedDeckTile key={deck.topic} deck={deck} />)}</ul>
    </section>
  );
}

export function QuizzesPreview() {
  return (
    <div className="space-y-6">
      {(['Beginner', 'Intermediate', 'Advanced'] as const).map(level => (
        <section key={level}>
          <h2 className="text-xl font-bold tracking-tight">{level}</h2>
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {QUIZ_CATEGORIES.filter(quiz => quiz.difficulty === level).map(({ id, title, questions }) => <QuizRow key={id} quiz={id} to={`/quiz/${id}`} title={title}>{questions.length} questions</QuizRow>)}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Two questions of one quiz, one in each direction, with the right answer already marked. */
export function QuizSample({ id }: { id: string }) {
  const questions = QUIZ_CATEGORIES.find(quiz => quiz.id === id)?.questions ?? [];
  const choices = questions.filter(question => question.type === 'multiple_choice');
  const shown = [false, true].flatMap(chamorro => choices.find(({ question }) => answersInChamorro(question) === chamorro) ?? []);
  if (!shown.length) return null;
  return (
    <section aria-labelledby="sample-title">
      <h2 id="sample-title" className="text-2xl font-bold leading-tight tracking-tight">{shown.length === 1 ? 'One' : 'Two'} of its {questions.length} questions</h2>
      <ol className="mt-4 grid items-start gap-8 sm:grid-cols-2">
        {shown.map(({ id, question, options, correctAnswer, explanation }) => {
          const chamorro = answersInChamorro(question);
          return (
            <li key={id} className="min-w-0">
              <p className="break-words text-xl font-bold leading-snug"><QuestionWords question={question} /></p>
              <ul className="mt-3 space-y-2">
                {options?.map(option => {
                  const right = option === correctAnswer;
                  return (
                    <li key={option} className={`flex min-h-12 items-center justify-between gap-3 rounded-2xl border-2 px-4 py-2 font-semibold ${right ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950' : 'border-cream-300 dark:border-brown-700'}`}>
                      <span lang={chamorro ? 'ch' : undefined} className={`min-w-0 break-words ${chamorro ? 'font-chamorro text-xl' : 'text-lg'}`}>{option}</span>
                      {right && <span className="flex-none"><Check className="h-6 w-6 text-emerald-700 dark:text-emerald-300" strokeWidth={3} aria-hidden="true" /><span className="sr-only">The answer</span></span>}
                    </li>
                  );
                })}
              </ul>
              {explanation && <p className="mt-2 text-base text-muted">{plainQuotes(explanation)}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The first cards of one deck, both sides at once. */
export function DeckSample({ id }: { id: string }) {
  const cards = DEFAULT_FLASHCARD_DECKS[id]?.cards ?? [];
  const shown = cards.slice(0, 6);
  const art = shown.map(card => cardArt({ ...card, colors: id === 'colors' }, '!h-14 !w-14 flex-none'));
  return (
    <section aria-labelledby="sample-title">
      <h2 id="sample-title" className="text-2xl font-bold leading-tight tracking-tight">{shown.length} of its {cards.length} cards</h2>
      <ul className="mt-2 grid gap-x-10 sm:grid-cols-2">
        {shown.map(({ front, back }, index) => (
          <li key={front} className="flex min-h-20 items-center gap-4 border-b border-cream-300 py-2.5 dark:border-brown-700 bigtext:flex-wrap">
            {art.every(Boolean) && art[index]}
            <span className="min-w-0 break-words">
              <span lang="ch" className="block font-chamorro text-xl font-semibold leading-snug">{front}</span>
              <span className="block text-base text-muted">{back}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
