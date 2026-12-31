import { GameTestRouter as MemoryRouter } from '../test/GameTestRouter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChamorroWordle } from './ChamorroWordle';
import { CulturalTrivia } from './CulturalTrivia';

const saveResult = vi.fn();
const auth = vi.hoisted(() => ({ id: undefined as string | undefined }));
const storage = vi.hoisted(() => ({ get: vi.fn<(key: string) => string | null>(() => null), set: vi.fn(), remove: vi.fn() }));

vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({ isSignedIn: !!auth.id, isLoaded: true, user: auth.id ? { id: auth.id } : undefined }),
}));

vi.mock('../hooks/useGamesQuery', () => ({
  useSaveGameResult: () => ({ mutate: saveResult, reset: vi.fn() }),
}));

vi.mock('../hooks/useSubscription', () => ({
  useSubscription: () => ({
    canUse: () => true,
    tryUse: async () => true, reserveUse: async () => ({ success: true }),
    getCount: () => 0,
    getLimit: () => 10,
  }),
}));

vi.mock('../hooks/useVocabularyQuery', () => ({
  useVocabularyCategories: () => ({
    data: { categories: [{ id: 'greetings', title: 'Greetings' }] },
  }),
}));

vi.mock('../hooks/useFlashcardsQuery', () => ({
  useDictionaryFlashcards: () => ({ data: { cards: [] } }),
}));

vi.mock('../lib/browserStorage', () => ({
  browserStorage: storage,
}));

afterEach(() => vi.useRealTimers());

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

describe('challenge game screens', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    saveResult.mockReset();
    auth.id = undefined;
    storage.get.mockReset().mockReturnValue(null);
    storage.set.mockReset();
    storage.remove.mockReset();
  });

  it('starts Wordle with the word of the day, and guards an open round', async () => {
    render(<MemoryRouter initialEntries={['/games/wordle']}><ChamorroWordle /><CurrentPath /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Chamorro Wordle' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Today’s word, 5 letters/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(await screen.findByRole('group', { name: 'Letters' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Back to games' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Leave this round?');
    fireEvent.click(screen.getByRole('button', { name: 'Keep playing' }));
    expect(screen.getByText('/games/wordle')).toBeInTheDocument();
  });

  it.each(['GUMA', "GUMA'"])('takes %s, and shows the word with its glottal stop once it is found', async typed => {
    storage.get.mockImplementation(key => key.includes('resume') ? JSON.stringify({
      targetWord: { word: 'GUMA', meaning: 'house' }, guesses: [], currentGuess: '',
      gameMode: 'practice', difficulty: 'easy', wordMode: 'beginner', category: 'greetings',
    }) : null);
    render(<MemoryRouter><ChamorroWordle /></MemoryRouter>);
    for (const key of [...typed, 'Enter']) fireEvent.keyDown(window, { key });
    expect(await screen.findByText("Guma'")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByRole('heading', { name: 'Found in 1 try' })).toBeInTheDocument();
  });

  it.each(['the field', 'a keyboard'])('takes the curly apostrophe of a phone from %s as the glottal stop', async from => {
    storage.get.mockImplementation(key => key.includes('resume') ? JSON.stringify({
      targetWord: { word: "CHE'LU", meaning: 'sibling' }, guesses: [], currentGuess: '',
      gameMode: 'practice', difficulty: 'hard', wordMode: 'beginner', category: 'greetings',
    }) : null);
    render(<MemoryRouter><ChamorroWordle /></MemoryRouter>);
    const field = screen.getByLabelText('Type your guess');
    if (from === 'the field') fireEvent.change(field, { target: { value: 'che’lu' } });
    else for (const key of 'che’lu') fireEvent.keyDown(window, { key });
    expect(field).toHaveValue("CHE'LU");
    if (from === 'the field') fireEvent.submit(field); else fireEvent.keyDown(window, { key: 'Enter' });
    expect(await screen.findByText('Bunitu! You found it.')).toBeInTheDocument();
  });

  it('offers practice once the word of the day is done', () => {
    storage.get.mockImplementation(key => (key.startsWith('wordle-daily-') ? 'true' : null));
    render(<MemoryRouter><ChamorroWordle /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Practice, 5 letters/ }));
    expect(screen.getByRole('button', { name: 'Today’s word is done' })).toBeDisabled();
  });

  it('resumes unfinished Wordle and leaves browser shortcuts alone', async () => {
    storage.get.mockImplementation(key => key.includes('resume') ? JSON.stringify({
      targetWord: { word: 'HÅNOM', meaning: 'water' }, guesses: [], currentGuess: 'H',
      gameMode: 'practice', difficulty: 'medium', wordMode: 'beginner', category: 'greetings',
    }) : null);
    render(<MemoryRouter initialEntries={['/games/wordle']}><ChamorroWordle /></MemoryRouter>);
    expect(await screen.findByText('Resumed your unfinished game')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'l', metaKey: true });
    const latest = JSON.parse(storage.set.mock.calls[storage.set.mock.calls.length - 1][1]);
    expect(latest.currentGuess).toBe('H');
    fireEvent.keyDown(window, { key: 'å' });
    expect(JSON.parse(storage.set.mock.calls[storage.set.mock.calls.length - 1][1]).currentGuess).toBe('HÅ');
  });

  it('keeps an open daily game tied to the day it started', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-05T13:59:00Z'));
    const { rerender } = render(<MemoryRouter><ChamorroWordle /></MemoryRouter>);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
      await Promise.resolve();
    });
    const saved = JSON.parse(storage.set.mock.calls[storage.set.mock.calls.length - 1][1]);
    expect(saved.dailyKey).toBe('wordle-daily-2026-10-05');
    vi.setSystemTime(new Date('2026-10-05T14:01:00Z'));
    rerender(<MemoryRouter><ChamorroWordle /></MemoryRouter>);
    for (const letter of saved.targetWord.word) fireEvent.keyDown(window, { key: letter });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(storage.set).toHaveBeenCalledWith('wordle-daily-2026-10-05', 'true');
    expect(storage.set).not.toHaveBeenCalledWith('wordle-daily-2026-10-06', 'true');
  });

  it('does not copy an unfinished Wordle into another account', async () => {
    auth.id = 'account-a';
    storage.get.mockImplementation(key => key.endsWith('account-a') ? JSON.stringify({
      targetWord: { word: 'HÅNOM', meaning: 'water' }, guesses: [], currentGuess: 'H',
      gameMode: 'practice', difficulty: 'medium', wordMode: 'beginner', category: 'greetings',
    }) : null);
    const { rerender } = render(<MemoryRouter><ChamorroWordle /></MemoryRouter>);
    expect(await screen.findByText('Resumed your unfinished game')).toBeInTheDocument();
    auth.id = 'account-b';
    rerender(<MemoryRouter><ChamorroWordle /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(storage.set.mock.calls.some(([key]) => key.endsWith('account-b'))).toBe(false);
  });

  it('starts trivia without a timer by default', async () => {
    render(<MemoryRouter><CulturalTrivia /></MemoryRouter>);
    expect(screen.getByRole('checkbox', { name: /Timed challenge/ })).not.toBeChecked();
    expect(screen.queryByRole('button', { name: /Medium 20s/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start Trivia' }));
    expect(await screen.findByLabelText('No time limit')).toBeInTheDocument();
  });

  it('uses selected-state semantics and an in-app leave guard for Cultural Trivia', async () => {
    render(
      <MemoryRouter initialEntries={['/games/trivia']}>
        <CulturalTrivia />
        <CurrentPath />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Cultural Trivia' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /Timed challenge/ }));
    expect(screen.getByRole('button', { name: /Medium 20s/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /All Categories/ })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Start Trivia' }));
    await screen.findByText('Question 1 of 10');
    fireEvent.click(screen.getByRole('button', { name: 'Back to games' }));

    expect(screen.getByRole('heading', { name: 'Leave this round?' })).toBeInTheDocument();
    expect(screen.getByText('/games/trivia')).toBeInTheDocument();

    const pausedTime = screen.getByLabelText(/seconds remaining/).textContent;
    await new Promise(resolve => setTimeout(resolve, 1100));
    expect(screen.getByLabelText(/seconds remaining/)).toHaveTextContent(pausedTime ?? '');

    fireEvent.click(screen.getByRole('button', { name: 'Keep playing' }));
    await waitFor(
      () => expect(screen.getByLabelText(/seconds remaining/).textContent).not.toBe(pausedTime),
      { timeout: 1500 },
    );
  });
});
