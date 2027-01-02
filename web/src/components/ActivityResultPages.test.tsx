import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCuratedConceptId } from '../data/conceptEvidence';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { TRIVIA_QUESTIONS } from '../data/triviaQuestions';
import { keepGameMisses, keepMissedQuestions } from '../lib/gameMisses';
import { GameHistory } from './GameHistory';
import { GameResultDetail } from './GameResultDetail';

const RESULT_ID = '018f6a6e-9c3d-7b2a-a1c4-8e9f12345678';
const gameResult = {
  id: RESULT_ID,
  game_type: 'memory_match',
  mode: 'beginner',
  category_id: 'greetings',
  category_title: 'Greetings & Basics',
  difficulty: 'easy',
  score: 375,
  moves: 8,
  pairs: 6,
  time_seconds: 42,
  stars: 3,
  created_at: '2026-08-28T00:00:00Z',
  learning_topic_id: 'greetings',
  learning_source: 'topic',
  evidence_scope: 'concept',
  concept_ids: [getCuratedConceptId('greetings', 1)],
};
const mocks = vi.hoisted(() => ({
  useGameHistory: vi.fn(),
  useGameResultRecord: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ userId: 'learner' }) }));
vi.mock('../hooks/useGamesQuery', () => ({
  useGameHistory: (...args: unknown[]) => mocks.useGameHistory(...args),
}));

vi.mock('../hooks/useActivityResults', () => ({
  useGameResultRecord: (...args: unknown[]) => mocks.useGameResultRecord(...args),
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

describe('activity result pages', () => {
  beforeEach(() => {
    mocks.refetch.mockReset();
    mocks.useGameHistory.mockReturnValue({
      data: {
        results: [{
          id: RESULT_ID,
          game_type: 'memory_match',
          category_id: 'greetings',
          category_title: 'Greetings & Basics',
          difficulty: 'easy',
          score: 375,
          moves: 8,
          pairs: 6,
          time_seconds: 42,
          stars: 3,
          created_at: '2026-08-28T00:00:00Z',
        }],
        pagination: {
          page: 2,
          per_page: 20,
          total_count: 21,
          total_pages: 2,
          has_next: false,
          has_prev: true,
        },
      },
      isLoading: false,
      error: null,
      refetch: mocks.refetch,
    });
    mocks.useGameResultRecord.mockReturnValue({
      data: gameResult,
      isLoading: false,
      error: null,
      refetch: mocks.refetch,
    });
  });

  it('restores game-history page and filter state from the URL', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/game-history?page=2&game=memory_match#results']}>
        <GameHistory />
      </MemoryRouter>,
    );

    expect(mocks.useGameHistory).toHaveBeenCalledWith(2, 20, 'memory_match');
    expect(screen.getByRole('combobox', { name: 'Show' })).toHaveValue('memory_match');
    expect(screen.getByRole('link', { name: /Greetings & Basics/ })).toHaveAttribute(
      'href',
      `/games/results/${RESULT_ID}?return_to=%2Fdashboard%2Fgame-history%3Fpage%3D2%26game%3Dmemory_match%23results`,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(mocks.useGameHistory).toHaveBeenLastCalledWith(1, 20, 'memory_match');
  });

  it('lists games in the order the server sends them, newest first', () => {
    const { data, ...rest } = mocks.useGameHistory();
    const titles = ['Food', 'Animals', 'Colors'];
    mocks.useGameHistory.mockReturnValue({
      ...rest,
      data: { ...data, results: titles.map((category_title, i) => ({ ...data.results[0], id: `${RESULT_ID.slice(0, -1)}${i}`, category_title, created_at: `2026-08-2${8 - i}T00:00:00Z` })) },
    });
    render(<MemoryRouter initialEntries={['/dashboard/game-history?page=2']}><GameHistory /></MemoryRouter>);

    expect(screen.getAllByRole('listitem').map(row => titles.find(title => row.textContent?.includes(title)))).toEqual(titles);
  });

  it('repairs an out-of-range game-history page using the last known page', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/game-history?page=99&game=memory_match']}>
        <GameHistory />
      </MemoryRouter>,
    );

    expect(mocks.useGameHistory).toHaveBeenCalledWith(99, 20, 'memory_match');
    expect(mocks.useGameHistory).toHaveBeenLastCalledWith(2, 20, 'memory_match');
  });

  it('does not mislabel a custom game-result return as game history', () => {
    render(<MemoryRouter initialEntries={[`/games/results/${RESULT_ID}?return_to=%2Fvocabulary%3Fq%3Dhafa%23words`]}><GameResultDetail /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Back to where you were' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to game history' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to where you were' })).toHaveAttribute('href', '/vocabulary?q=hafa#words');
  });

  it('connects an exact game result to its topic and cards', () => {
    render(
      <MemoryRouter initialEntries={[`/games/results/${RESULT_ID}?return_to=%2Flearning%2Fgreetings`]}>
        <Routes>
          <Route path="/games/results/:resultId" element={<GameResultDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Back to topic' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Memory Match' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '375 points' })).toBeInTheDocument();
    expect(screen.getByText('6 pairs in 8 turns · Easy')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play again' })).toHaveAttribute('href', '/games/memory?play=greetings');
    expect(screen.getByRole('link', { name: 'Choose another game' })).toHaveAttribute('href', '/games');
    expect(screen.getByRole('link', { name: 'Go to Greetings & Basics' })).toHaveAttribute('href', '/learning/greetings');
    const second = DEFAULT_FLASHCARD_DECKS.greetings.cards[1];
    const word = screen.getByRole('link', { name: /See the card/ });
    expect(word).toHaveTextContent(second.front);
    expect(word).toHaveTextContent(second.back);
    expect(word).toHaveAttribute(
      'href',
      expect.stringContaining(`/flashcards/greetings?`),
    );
    expect(screen.getByText(/don't say how much Chamorro you know/)).toBeInTheDocument();
  });

  it('renders an honest legacy result without inventing a topic relationship', () => {
    mocks.useGameResultRecord.mockReturnValue({
      data: {
        ...gameResult,
        learning_topic_id: null,
        learning_source: null,
        evidence_scope: 'legacy',
        concept_ids: [],
      },
      isLoading: false,
      error: null,
      refetch: mocks.refetch,
    });

    render(
      <MemoryRouter initialEntries={[`/games/results/${RESULT_ID}`]}>
        <Routes>
          <Route path="/games/results/:resultId" element={<GameResultDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/The words of this round were not saved here/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Words in this round' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Go to/ })).not.toBeInTheDocument();
  });

  it('shows the words missed in a round that was played in this browser, to this member only', () => {
    mocks.useGameResultRecord.mockReturnValue({ data: { ...gameResult, game_type: 'color_touch', category_id: 'colors', learning_topic_id: null, concept_ids: [] }, isLoading: false, error: null, refetch: mocks.refetch });
    keepGameMisses('someone-else', RESULT_ID, [{ chamorro: 'Katu', english: 'Cat' }]);
    keepGameMisses('learner', RESULT_ID, [{ chamorro: 'Betde', english: 'Green' }]);
    render(<MemoryRouter initialEntries={[`/games/results/${RESULT_ID}`]}><Routes><Route path="/games/results/:resultId" element={<GameResultDetail />} /></Routes></MemoryRouter>);
    expect(screen.getByRole('region', { name: 'The word you missed' })).toHaveTextContent('Betde Green');
    expect(screen.queryByText('Katu')).toBeNull();
    expect(screen.queryByText(/were not saved here/)).toBeNull();
    localStorage.clear();
  });

  describe('a round of Cultural Trivia', () => {
    const [first, second] = TRIVIA_QUESTIONS;
    const open = (pairs: number) => {
      mocks.useGameResultRecord.mockReturnValue({ data: { ...gameResult, game_type: 'cultural_trivia', category_id: 'all', learning_topic_id: null, concept_ids: [], moves: 10, pairs }, isLoading: false, error: null, refetch: mocks.refetch });
      render(<MemoryRouter initialEntries={[`/games/results/${RESULT_ID}`]}><Routes><Route path="/games/results/:resultId" element={<GameResultDetail />} /></Routes></MemoryRouter>);
    };
    afterEach(() => localStorage.clear());

    it('shows the missed questions with what they said and the answer, to this member only', () => {
      keepMissedQuestions('someone-else', RESULT_ID, [{ question: TRIVIA_QUESTIONS[2].question, said: 'x' }]);
      keepMissedQuestions('learner', RESULT_ID, [{ question: first.question, said: 'Aloha' }, { question: second.question, said: '' }, { question: 'Not asked any more?', said: 'x' }]);
      open(7);
      const [one, two, ...more] = within(screen.getByRole('region', { name: 'Questions you missed' })).getAllByRole('listitem');
      expect(one).toHaveTextContent(first.options[first.correctIndex]);
      expect(one).toHaveTextContent('You said: Aloha');
      expect(two).toHaveTextContent('Time ran out');
      expect(more).toEqual([]);
      expect(screen.getByText('They are kept in this browser only.')).toBeInTheDocument();
      expect(screen.queryByText(/were not saved here/)).toBeNull();
    });

    it('says when they were not kept, and nothing when there were none', () => {
      open(7);
      expect(screen.getByText(/The questions of this round were not saved here/)).toBeInTheDocument();
      cleanup();
      open(10);
      expect(screen.queryByText(/were not saved here/)).toBeNull();
    });
  });

  it('says which game has no results yet, and leads to it', () => {
    mocks.useGameHistory.mockReturnValue({ data: { results: [], pagination: { page: 1, per_page: 20, total_count: 0, total_pages: 0, has_next: false, has_prev: false } }, isLoading: false, error: null, refetch: mocks.refetch });
    render(<MemoryRouter initialEntries={['/dashboard/game-history?game=hangman']}><GameHistory /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'No Word Guess games yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play Word Guess' })).toHaveAttribute('href', '/games/hangman');
  });

  it.each([['history', <GameHistory key="history" />], ['result', <GameResultDetail key="result" />]])('never calls a %s that did not load empty, and tries again', (_name, page) => {
    const failed = { data: undefined, isLoading: false, error: new Error('offline'), refetch: mocks.refetch };
    mocks.useGameHistory.mockReturnValue(failed); mocks.useGameResultRecord.mockReturnValue(failed);
    render(<MemoryRouter>{page}</MemoryRouter>);
    expect(screen.getByRole('alert')).toHaveTextContent(/did not load/);
    expect(screen.queryByText(/No games yet|0 games/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });
});
