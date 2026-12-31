import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Headphones } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import type { GameRun } from '../../hooks/useGameRun';
import { GameEnd } from './GameEnd';
import { GamePageHeader, GameProgress } from './GamePage';

vi.mock('../../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

vi.mock('../TTSDisclaimer', () => ({
  TTSDisclaimer: () => <button type="button">Audio note</button>,
}));

const end = (onAgain = vi.fn(), unresolved = false) => (
  <GameEnd title="8 of 10 right" detail="850 points" petals={4} words={[]} onAgain={onAgain} run={{ save: null, unresolved, startStatus: { pending: false }, allowance: '' } as unknown as GameRun} />
);

describe('shared game page UI', () => {
  it('provides consistent navigation and speech disclosure', () => {
    render(
      <MemoryRouter>
        <GamePageHeader title="Sound Match" subtitle="Listen and choose" icon={Headphones} hasSpeech />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Sound Match' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to games' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Audio note' })).toBeInTheDocument();
  });

  it('announces progress and exposes the shared replay actions', () => {
    const onReplay = vi.fn();
    const { rerender } = render(<GameProgress current={3} total={10} score={250} streak={2} />);

    expect(screen.getByRole('region', { name: 'Round 3 of 10. Score 250.' })).toBeInTheDocument();
    expect(screen.getByText('2 in a row')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        {end(onReplay)}
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    expect(onReplay).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'More games' })).toHaveAttribute('href', '/games');
  });

  it('keeps replay disabled while an attempt has not saved', () => {
    const replay = vi.fn();
    render(<MemoryRouter>{end(replay, true)}</MemoryRouter>);
    const button = screen.getByRole('button', { name: 'Play again' });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(replay).not.toHaveBeenCalled();
  });

  it('always returns to the game library instead of an unrelated history entry', () => {
    function CurrentPath() {
      return <output>{useLocation().pathname}</output>;
    }

    render(
      <MemoryRouter initialEntries={['/settings', '/games/sound-match']} initialIndex={1}>
        <GamePageHeader title="Sound Match" subtitle="Listen and choose" icon={Headphones} />
        <CurrentPath />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('link', { name: 'Back to games' }));
    expect(screen.getByText('/games')).toBeInTheDocument();
  });

  it('returns a contextual game to its validated Today source', () => {
    function CurrentLocation() {
      const location = useLocation();
      return <output>{`${location.pathname}${location.search}`}</output>;
    }

    const contextualGame = '/games/memory?topic=greetings&category=greetings&source=today&return_to=%2F';
    render(
      <MemoryRouter initialEntries={[contextualGame]}>
        <GamePageHeader title="Memory Match" subtitle="Pair the words" icon={Headphones} />
        {end()}
        <CurrentLocation />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('link', { name: 'Back to My day' })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Back to My day' })[0]).toHaveAttribute('href', '/');
    fireEvent.click(screen.getAllByRole('link', { name: 'Back to My day' })[0]);
    expect(screen.getByText('/')).toBeInTheDocument();
  });

  it('returns a topic-launched game and its result to the exact workspace', () => {
    function CurrentLocation() {
      const location = useLocation();
      return <output>{`${location.pathname}${location.search}`}</output>;
    }

    const contextualGame = '/games/memory?topic=greetings&category=greetings&source=topic&return_to=%2Flearning%2Fgreetings';
    render(
      <MemoryRouter initialEntries={[contextualGame]}>
        <GamePageHeader title="Memory Match" subtitle="Pair the words" icon={Headphones} />
        {end()}
        <CurrentLocation />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('link', { name: 'Back to topic' })[0]).toHaveAttribute(
      'href',
      '/learning/greetings',
    );
    fireEvent.click(screen.getAllByRole('link', { name: 'Back to topic' })[0]);
    expect(screen.getByText('/learning/greetings')).toBeInTheDocument();
  });

  it('falls back safely when contextual return data is hostile', () => {
    render(
      <MemoryRouter initialEntries={['/games/memory?topic=greetings&category=greetings&source=today&return_to=%2F%2Fevil.example']}>
        {end()}
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('link', { name: 'Back to My day' })[0]).toHaveAttribute('href', '/');
  });

  it('supports guarded navigation and a focused in-game action', () => {
    const onBack = vi.fn();

    render(
      <MemoryRouter>
        <GamePageHeader
          title="Memory Match"
          subtitle="Pair the words"
          icon={Headphones}
          onBack={onBack}
          trailing={<button type="button">Change game settings</button>}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Back to games' }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Change game settings' })).toBeInTheDocument();
  });
});
