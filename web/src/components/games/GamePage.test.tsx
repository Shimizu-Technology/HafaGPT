import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Headphones } from 'lucide-react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TodaySession } from '../../lib/todaySession';
import type { GameRun } from '../../hooks/useGameRun';
import { GameEnd } from './GameEnd';
import { GamePageHeader } from './GamePage';

vi.mock('../../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

const plan = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('../../hooks/useTodaySession', () => ({ useTodaySessionProgress: () => plan }));
beforeEach(() => { plan.session = null; });

vi.mock('../TTSDisclaimer', () => ({
  TTSDisclaimer: () => <button type="button">Audio note</button>,
}));

const end = (onAgain = vi.fn(), unresolved = false) => (
  <GameEnd title="8 of 10 right" detail="850 points" round={{ game_type: 'sound_match', moves: 10, pairs: 8 }} words={[]} onAgain={onAgain} run={{ save: null, unresolved, startStatus: { pending: false }, allowance: '' } as unknown as GameRun} />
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

  it('exposes the shared replay actions', () => {
    const onReplay = vi.fn();
    render(
      <MemoryRouter>
        {end(onReplay)}
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    expect(onReplay).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'More games' })).toHaveAttribute('href', '/games');
  });

  it('offers a free story, not another game, once today’s games are used up', () => {
    render(<MemoryRouter><GameEnd title="3 of 10 right" detail="300 points" round={{ game_type: 'sound_match', moves: 10, pairs: 3 }} onAgain={vi.fn()}
      run={{ save: null, unresolved: false, startStatus: { pending: false }, noneLeft: true, allowance: 'You have used today’s 10 free games. You get 10 more at midnight, Guam time.' } as unknown as GameRun} /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Play again' })).not.toBeInTheDocument();
    expect(screen.getByText(/You get 10 more at midnight, Guam time/)).toBeInTheDocument();
    expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/stories', '/games', '/pricing']);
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

  describe('finished from the day\'s plan', () => {
    const soundMatch = '/games/sound-match?play=animals&topic=animals&category=animals&source=today&return_to=%2F';
    const lesson = { id: 'lesson-greetings', kind: 'lesson', title: 'Learn Greetings & Basics', description: '', minutes: 5, to: '/learn/greetings?topic=greetings&category=greetings&source=today&return_to=%2F' } as const;
    const listen = { id: 'listen-animals', kind: 'play', title: 'Sound Match: Animals', description: '', minutes: 3, to: soundMatch } as const;
    const due = { id: 'due-review', kind: 'review', title: 'Review 4 due cards', description: '', minutes: 2, to: '/flashcards/review' } as const;
    const use = { id: 'use-greetings', kind: 'play', title: 'Use Greetings & Basics', description: '', minutes: 3, to: '/games/memory?topic=greetings&category=greetings&source=today&return_to=%2F' } as const;
    const ways = (activities: readonly unknown[], completed: string[], run: Partial<GameRun> = {}) => {
      plan.session = { version: 1, day: 'x', completed, plan: { activities } } as unknown as TodaySession;
      const page = render(<MemoryRouter initialEntries={[soundMatch]}><GameEnd title="8 of 10 right" detail="850 points" round={{ game_type: 'sound_match', moves: 10, pairs: 8 }} onAgain={vi.fn()}
        run={{ save: null, unresolved: false, startStatus: { pending: false }, allowance: '', ...run } as unknown as GameRun} /></MemoryRouter>);
      const found = [...page.container.querySelectorAll('.action-button')].map(one => [one.textContent?.trim(), one.classList.contains('action-primary')]);
      page.unmount();
      return found;
    };

    it('puts the next step first, and the way back second', () => {
      const expected = [['Continue to Greetings & Basics', true], ['Back to My day', false], ['Play again', false]];
      expect(ways([listen, lesson], ['listen-animals'])).toEqual(expected);
      // The same while the result is still being saved, so the buttons don't change under a finger.
      expect(ways([listen, lesson], [])).toEqual(expected);
      expect(ways([listen, due, lesson], ['listen-animals'])[0]).toEqual(['Review 4 due cards', true]);
    });

    it('leads back to My day once nothing is left, or no game is', () => {
      expect(ways([listen, lesson], ['listen-animals', 'lesson-greetings'])).toEqual([['Back to My day', true], ['Play again', false]]);
      expect(ways([listen, use], ['listen-animals'], { noneLeft: true })).toEqual([['Back to My day', true], ['Read a free story', false]]);
    });

    it('opens the next step as a step of today', () => {
      plan.session = { version: 1, day: 'x', completed: [], plan: { activities: [listen, lesson] } };
      render(<MemoryRouter initialEntries={[soundMatch]}>{end()}</MemoryRouter>);
      expect(screen.getByRole('link', { name: 'Continue to Greetings & Basics' })).toHaveAttribute('href', expect.stringMatching(/^\/learn\/greetings\?.*source=today.*today_step=learn&today_day=/));
    });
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
