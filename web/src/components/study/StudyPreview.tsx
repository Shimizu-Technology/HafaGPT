import { GUIDED_DECKS } from '../../data/guidedDecks';
import { QUIZ_CATEGORIES } from '../../data/quizData';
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
