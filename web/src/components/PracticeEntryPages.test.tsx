import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ConversationList } from './ConversationList';
import { FlashcardDeckList } from './FlashcardDeckList';
import { getQuizCategory } from '../data/quizData';
import { saveStandaloneQuiz } from '../lib/standaloneQuizResume';
import { QuizList } from './QuizList';
import { StoryList } from './StoryList';

vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ user: null }) }));
const plan = vi.hoisted(() => ({ used: undefined as number | undefined, limit: 5 as number | undefined }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ usage: plan.used === undefined ? undefined : {}, getCount: () => plan.used ?? 0, getLimit: () => plan.limit }) }));
const study = vi.hoisted(() => ({ decks: undefined as object | undefined, quizzes: undefined as object | undefined }));
vi.mock('../hooks/useStudyProgress', () => ({ useNextDays: () => ({ askAgain: vi.fn() }), useDeckProgress: () => study.decks, useLastQuizScores: () => study.quizzes }));
vi.mock('../hooks/useSpacedRepetition', () => ({ useDueCards: () => ({}), useSRSummary: () => ({}) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useUserDecks: () => ({}) }));

vi.mock('../hooks/useVocabularyQuery', () => ({
  useVocabularyCategories: () => ({
    data: {
      total_words: 10_350,
      categories: [{
        id: 'greetings',
        title: 'Greetings & Basics',
        icon: 'G',
        description: 'Essential greetings',
        word_count: 17,
        flashcard_count: 15,
        quiz_count: 5,
      }],
    },
  }),
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

vi.mock('../hooks/useStoryQuery', () => ({
  useAvailableStories: () => ({
    data: {
      by_category: {},
      availability: {
        status: 'permission_required',
        enabled: false,
        sourceName: 'Lengguahi-ta',
        sourceUrl: 'https://example.com',
        message: 'Original source access only.',
      },
    },
    isLoading: false,
  }),
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</output>;
}

function renderPage(page: React.ReactNode, initialEntry = '/') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      {page}
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('practice entry pages', () => {
  it('counts only the words a learner can get on a card', () => {
    renderPage(<FlashcardDeckList />);

    expect(screen.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dictionary' }));

    expect(screen.getByText('Up to 10 cards at a time, picked at random from 15 words.')).toBeInTheDocument();
    expect(screen.getByText('15 words')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Greetings & Basics/ })).toHaveAttribute('href', '/flashcards/greetings?type=dictionary');
    expect(screen.getByTestId('location')).toHaveTextContent('/?source=dictionary');
  });

  it('restores a flashcard source from the URL', () => {
    renderPage(<FlashcardDeckList />, '/flashcards?source=dictionary#decks');

    expect(screen.getByRole('button', { name: 'Dictionary' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/flashcards?source=dictionary#decks',
    );
  });

  it.each([
    [1, 5, 'You have 4 free quizzes left today. Opening a new one uses it.'], [4, 5, 'You have 1 free quiz left today. Opening a new one uses it.'],
    [5, 5, 'You have used today’s 5 free quizzes.'], [7, 5, 'You have used today’s 5 free quizzes.'],
    [3, -1, 'Choose or type your answers. Each one is explained.'], [3, undefined, 'Choose or type your answers. Each one is explained.'], [undefined, 5, 'Choose or type your answers. Each one is explained.'],
  ])('with %s of %s quizzes used, says: %s', (used, limit, line) => {
    Object.assign(plan, { used, limit });
    renderPage(<QuizList />);
    expect(screen.getByText(line)).toBeInTheDocument();
    Object.assign(plan, { used: undefined, limit: 5 });
  });

  it('starts quizzes at a manageable level and keeps every level available', () => {
    renderPage(<QuizList />);

    expect(screen.getByRole('button', { name: 'Beginner' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));

    expect(screen.getByRole('heading', { name: 'Choose advanced quizzes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Advanced' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('location')).toHaveTextContent('/?level=Advanced');
  });

  it('puts an unfinished quiz first, and says where it was left', () => {
    const { questions } = getQuizCategory('family')!;
    saveStandaloneQuiz('guest', 'family', 10, { version: 1, questions, currentIndex: 2, userAnswer: '', answerState: 'unanswered', attemptId: 'left-one', startedAt: 1, updatedAt: 1,
      results: questions.slice(0, 2).map(question => ({ question, userAnswer: question.correctAnswer, isCorrect: true })) });
    renderPage(<QuizList />, '/quiz');
    expect(screen.getByRole('link', { name: 'Continue Family Members' })).toHaveAttribute('href', '/quiz/family');
    expect(screen.getByRole('link', { name: /^Family Members Question 3 of/ })).toBeInTheDocument();
    window.localStorage.clear();
  });

  it('calls an unfinished dictionary quiz by its full name', () => {
    const { questions } = getQuizCategory('family')!;
    const kept = { version: 1 as const, questions, userAnswer: '', answerState: 'unanswered' as const, startedAt: 1, updatedAt: 1 };
    const [question] = questions;
    saveStandaloneQuiz('guest', 'dict-greetings', 10, { ...kept, currentIndex: 1, attemptId: 'left-two', results: [{ question, userAnswer: '', isCorrect: false }] });
    vi.spyOn(Date, 'now').mockReturnValueOnce(Date.now() + 5000);
    saveStandaloneQuiz('guest', 'family', 10, { ...kept, currentIndex: 0, attemptId: 'only-opened', results: [] }); // Later, but only looked at
    renderPage(<QuizList />, '/quiz');
    expect(screen.getByRole('link', { name: 'Continue Greetings & Basics (dictionary)' })).toBeInTheDocument();
    window.localStorage.clear();
  });

  it('shows what was done in each deck and quiz, and the usual line where nothing was', () => {
    study.decks = { 'curated:greetings': { rated: 9, remembered: 6 }, 'dictionary:greetings': { rated: 3, remembered: 2 } };
    study.quizzes = { greetings: { score: 6, total: 8 } };
    try {
      const decks = renderPage(<FlashcardDeckList />, '/flashcards');
      expect(screen.getByRole('link', { name: /Greetings & Basics 6 of \d+ remembered$/ })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Family Members \d+ cards Beginner$/ })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Dictionary' }));
      expect(screen.getByRole('link', { name: /15 words 2 remembered$/ })).toBeInTheDocument();
      decks.unmount();
      renderPage(<QuizList />, '/quiz');
      expect(screen.getByRole('link', { name: /Last score 6 of 8$/ })).toHaveAttribute('href', '/quiz/greetings');
      expect(screen.getByRole('link', { name: /^Family Members \d+ questions$/ })).toBeInTheDocument();
    } finally { study.decks = undefined; study.quizzes = undefined; }
  });

  it('promises only the questions a dictionary topic can make', () => {
    renderPage(<QuizList />, '/quiz?source=dictionary');

    expect(screen.getByText('New questions each time, from 5 dictionary words.')).toBeInTheDocument();
    expect(screen.getByText('Up to 5 questions')).toBeInTheDocument();
  });

  it('restores quiz source and level together', () => {
    renderPage(<QuizList />, '/quiz?source=dictionary&level=Advanced#quizzes');

    expect(screen.getByRole('button', { name: 'Dictionary' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Guided quizzes' }));
    expect(screen.getByRole('button', { name: 'Advanced' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('location')).toHaveTextContent('/quiz?level=Advanced#quizzes');
  });

  it('removes empty quiz values while preserving unrelated URL state', async () => {
    renderPage(<QuizList />, '/quiz?source=&level=&keep=yes#quizzes');

    expect(screen.getByRole('button', { name: 'Guided quizzes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/quiz?keep=yes#quizzes');
    });
  });

  it('restores the selected story source from the URL', () => {
    renderPage(<StoryList />, '/stories?source=lengguahita#sources');

    expect(screen.getByRole('button', { name: 'Lengguahi-ta' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/stories?source=lengguahita#sources',
    );
  });

  it('removes an empty story source while preserving unrelated URL state', async () => {
    renderPage(<StoryList />, '/stories?source=&keep=yes#sources');

    expect(screen.getByRole('button', { name: 'Our stories' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/stories?keep=yes#sources');
    });
  });

  it('organizes conversation scenarios by learner readiness', () => {
    renderPage(<ConversationList />);

    expect(screen.getByRole('heading', { name: 'Practice a real-life moment' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Beginner' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Intermediate' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Advanced' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Meeting Someone New/ })).toHaveAttribute('href', '/practice/meeting-someone');
    // Each card names its level in words, never as styling tokens.
    for (const [title, level] of [
      [/Meeting Someone New/, 'Beginner'],
      [/Visiting Grandparents/, 'Intermediate'],
      [/At a Village Fiesta/, 'Advanced'],
    ] as const) {
      const card = screen.getByRole('link', { name: title });
      expect(card).toHaveTextContent(level);
      expect(card.textContent).not.toMatch(/bg-|text-|dark:/);
    }
  });
});
