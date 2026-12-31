import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_TOPICS } from '../data/learningPath';
import { LearningPathPage } from './LearningPathPage';

const mocks = vi.hoisted(() => ({ user: null as { id: string } | null, progress: {} as Record<string, unknown>, streak: undefined as { current_streak: number } | undefined }));
vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({ user: mocks.user }),
  SignUpButton: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('../hooks/useLearningPath', () => ({ useAllProgress: () => mocks.progress }));
vi.mock('../hooks/useStreak', () => ({ useStreak: () => ({ streak: mocks.streak }) }));

const show = () => render(<MemoryRouter><LearningPathPage /></MemoryRouter>);
const row = (title: string) => screen.getAllByRole('link').find(link => link.getAttribute('href') === `/learning/${ALL_TOPICS.find(topic => topic.title === title)!.id}`)!;
const blank = { started_at: null, completed_at: null, best_quiz_score: null, flashcards_viewed: 0, last_activity_at: null };

beforeEach(() => { mocks.user = null; mocks.streak = undefined; mocks.progress = { data: undefined, isError: false, isFetching: false, refetch: vi.fn() }; });

describe('LearningPathPage', () => {
  it('lists all 21 lessons for a visitor and says which one needs no account', () => {
    show();
    expect(screen.getByRole('heading', { level: 1, name: 'Lessons' })).toBeInTheDocument();
    expect(ALL_TOPICS).toHaveLength(21);
    for (const topic of ALL_TOPICS) {
      expect(row(topic.title)).toHaveTextContent(topic.id === 'greetings' ? 'Free, no account' : 'Free account');
      if (topic.id !== 'greetings') expect(row(topic.title)).not.toHaveTextContent('no account');
    }
    expect(screen.getByRole('link', { name: 'Start Greetings & Basics' })).toHaveAttribute('href', '/learn/greetings');
    expect(screen.queryByText('Your progress')).not.toBeInTheDocument();
    expect(screen.queryByText(/% done|of \d+ done/)).not.toBeInTheDocument();
  });

  it('sends a member back to the lesson they were last in, and shows their stars', () => {
    mocks.user = { id: 'learner' };
    const topics = ALL_TOPICS.map(topic => ({ topic, progress: { ...blank, topic_id: topic.id } as Record<string, unknown> }));
    Object.assign(topics[0].progress, { started_at: '2026-01-01', completed_at: '2026-01-02', best_quiz_score: 80 });
    Object.assign(topics[3].progress, { started_at: '2026-01-03', last_activity_at: '2026-01-03' });
    mocks.progress = { ...mocks.progress, data: { completed_topics: 1, total_topics: 21, topics } };
    show();
    expect(screen.getByRole('link', { name: `Continue ${ALL_TOPICS[3].title}` })).toHaveAttribute('href', `/learn/${ALL_TOPICS[3].id}`);
    expect(within(row(ALL_TOPICS[0].title)).getByText('2 of 3 stars')).toBeInTheDocument();
    expect(row(ALL_TOPICS[0].title)).toHaveTextContent('80%');
    expect(row(ALL_TOPICS[3].title)).toHaveTextContent('Started');
    expect(screen.queryByText('Free account')).not.toBeInTheDocument();
  });

  it('keeps the lessons usable when progress cannot be loaded, and claims none', () => {
    mocks.user = { id: 'learner' };
    mocks.progress = { ...mocks.progress, isError: true };
    show();
    expect(screen.getByRole('alert')).toHaveTextContent('Your lesson progress is unavailable');
    expect(row('Colors')).toBeInTheDocument();
    expect(screen.queryByText(/0 of 21/)).not.toBeInTheDocument();
  });

  it('shows a streak only when the server returned one, a real zero included', () => {
    mocks.user = { id: 'learner' };
    const topics = ALL_TOPICS.map(topic => ({ topic, progress: { ...blank, topic_id: topic.id } }));
    mocks.progress = { ...mocks.progress, data: { completed_topics: 0, total_topics: 21, topics } };
    const streak = () => screen.getByText('Day streak').parentElement!;
    const { rerender } = show();
    expect(streak()).toHaveTextContent('Not available');
    expect(streak()).not.toHaveTextContent(/\d/);
    for (const current_streak of [0, 4]) {
      mocks.streak = { current_streak };
      rerender(<MemoryRouter><LearningPathPage /></MemoryRouter>);
      expect(streak()).toHaveTextContent(String(current_streak));
    }
  });

  it('promises stars only for scores the server counts as finished', () => {
    mocks.user = { id: 'learner' };
    show();
    expect(screen.getByText('Two stars for a quiz score of 70% or more, three for 90% or more.')).toBeInTheDocument();
    expect(screen.queryByText(/one star/i)).not.toBeInTheDocument();
  });
});
