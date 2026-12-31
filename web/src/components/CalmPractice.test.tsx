import { GameTestRouter as MemoryRouter } from '../test/GameTestRouter';
import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WordCatch } from './WordCatch';
import { FallingWords } from './FallingWords';
import { GameSaveStatus } from './games/GameSaveStatus';
const mocks = vi.hoisted(() => ({ speak: vi.fn(), mutate: vi.fn(), reset: vi.fn() }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: false }) }));
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: mocks.mutate, reset: mocks.reset }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, tryUse: async () => true, reserveUse: async () => ({ success: true }), getCount: () => 0, getLimit: () => 10 }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyCategories: () => ({ data: { categories: [] }, isLoading: false }) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: null, isLoading: false }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: mocks.speak, preload: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('./UpgradePrompt', () => ({ UpgradePrompt: () => null }));
vi.mock('./TTSDisclaimer', () => ({ TTSDisclaimer: () => null }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

/** The minute runs out. */
const end = () => { for (let second = 0; second < 61; second += 1) act(() => vi.advanceTimersByTime(1000)); };

describe('calm games', () => {
  it('hides answer colors and scores one catch once in Strict Mode', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<StrictMode><MemoryRouter><WordCatch /></MemoryRouter></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: /Change/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Fast/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
      await Promise.resolve();
    });
    act(() => vi.advanceTimersByTime(500));
    const pair = screen.getByRole('button', { name: /Håfa Adai.*Hello/ });
    for (let tick = 0; tick < 6; tick += 1) act(() => vi.advanceTimersByTime(500));
    const looks = screen.getAllByRole('button', { name: /=/ }).map(button => button.className);
    expect(looks).toHaveLength(2);
    expect(looks[1]).toBe(looks[0]);
    fireEvent.click(pair);
    end();
    expect(screen.getByRole('heading', { name: '1 word caught' })).toBeInTheDocument();
    expect(screen.getByText(/^100 points/)).toBeInTheDocument();
  });

  it('keeps the spawn pace when difficulty changes', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<MemoryRouter><WordCatch /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Change/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Fast/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); await Promise.resolve(); });
    for (let tick = 0; tick < 3; tick += 1) act(() => vi.advanceTimersByTime(500));
    expect(screen.getAllByRole('button', { name: /=/ })).toHaveLength(1);
    for (let tick = 0; tick < 4; tick += 1) act(() => vi.advanceTimersByTime(500));
    expect(screen.getAllByRole('button', { name: /=/ })).toHaveLength(2);
  });

  it('counts two catches before a render with the correct combo bonus', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<StrictMode><MemoryRouter><WordCatch /></MemoryRouter></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: /Change/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Fast/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); await Promise.resolve(); });
    for (let tick = 0; tick < 7; tick += 1) act(() => vi.advanceTimersByTime(500));
    const pairs = screen.getAllByRole('button', { name: /=/ });
    expect(pairs.length).toBeGreaterThanOrEqual(2);
    act(() => { fireEvent.click(pairs[0]); fireEvent.click(pairs[1]); });
    end();
    expect(screen.getByText('210 points, 2 in a row at best, 1:00')).toBeInTheDocument();
  });

  it('resets the combo and counts two wrong catches before a render', async () => {
    vi.useFakeTimers();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<StrictMode><MemoryRouter><WordCatch /></MemoryRouter></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: /Change/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Fast/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); await Promise.resolve(); });
    act(() => vi.advanceTimersByTime(500));
    fireEvent.click(screen.getByRole('button', { name: /Håfa Adai.*Hello/ }));
    random.mockReturnValue(0.999);
    for (let tick = 0; tick < 13; tick += 1) act(() => vi.advanceTimersByTime(500));
    const wrongPairs = screen.getAllByRole('button', { name: /=/ });
    expect(wrongPairs.length).toBeGreaterThanOrEqual(2);
    act(() => { fireEvent.click(wrongPairs[0]); fireEvent.click(wrongPairs[1]); });
    expect(screen.getByRole('img', { name: '1 of 3 hearts left' })).toBeInTheDocument();
    end();
    expect(screen.getByText('100 points, 1:00')).toBeInTheDocument();
  });

  it('Falling Words keeps keyboard focus on the new answer choices after Next word', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<MemoryRouter><FallingWords /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    const choices = await screen.findByRole('group', { name: /^What does/ });
    fireEvent.click(choices.querySelector('button')!);
    const next = await screen.findByRole('button', { name: 'Next word' });
    expect(next).toHaveFocus();
    fireEvent.click(next);
    await waitFor(() => expect(screen.getByRole('group', { name: /^What does/ })).toContainElement(document.activeElement as HTMLElement));
  });
});
it('shows a failed save and retries the exact attempt payload', () => {
  const payload = { game_type: 'number_tap', category_id: 'numbers', score: 100, client_attempt_id: 'attempt-1' };
  render(<GameSaveStatus mutation={{ isPending: false, isError: true, isSuccess: false, variables: payload, mutate: mocks.mutate }} />);
  expect(screen.getByRole('alert')).toHaveTextContent('hasn’t saved');
  fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
  expect(mocks.mutate).toHaveBeenCalledWith(payload);
});
