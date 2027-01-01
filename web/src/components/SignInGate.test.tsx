import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { GUIDED_DECKS } from '../data/guidedDecks';
import { QUIZ_CATEGORIES } from '../data/quizData';
import { conversationScenarios } from '../data/conversationScenarios';
import { SignInGate } from './SignInGate';

vi.mock('@clerk/clerk-react', () => ({ SignInButton: ({ children }: { children: React.ReactNode }) => children, SignUpButton: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('../hooks/useSubscription', () => ({ usePromoStatus: () => ({ data: undefined }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><SignInGate /></MemoryRouter>);

it('shows a visitor the scenes to practice', async () => {
  at('/practice');
  for (const { id, title } of conversationScenarios) expect(await screen.findByRole('link', { name: new RegExp(title) })).toHaveAttribute('href', `/practice/${id}`);
  expect(screen.getByRole('button', { name: 'Create a free account' })).toBeInTheDocument();
});

it('shows a visitor an example of Progress, and says that it is one', async () => {
  at('/dashboard');
  expect(await screen.findByText('An example, with made-up numbers')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '4 days in a row' })).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(7);
});

it('shows a visitor what Settings can change, with nothing to choose yet', async () => {
  at('/settings');
  const choices = (await screen.findByRole('heading', { name: 'What you can choose' })).parentElement!;
  expect(within(choices).getAllByRole('listitem')).toHaveLength(4);
  expect(choices).toHaveTextContent('Learning for myself, Learning with a child, Helping family');
  expect(within(choices).queryAllByRole('button')).toHaveLength(0);
});

it('shows a visitor two questions of the quiz they chose, with the answers', async () => {
  at('/quiz/greetings');
  expect(screen.getByRole('heading', { name: 'Greetings & Basics quiz' })).toBeInTheDocument();
  const sample = (await screen.findByRole('heading', { name: /^Two of its \d+ questions$/ })).parentElement!;
  expect(within(sample).getAllByText('The answer')).toHaveLength(2);
  expect(within(sample).queryAllByRole('button')).toHaveLength(0);
  expect(screen.getByRole('link', { name: 'See all quizzes' })).toHaveAttribute('href', '/quiz');
  expect(screen.getByRole('link', { name: 'Greetings & Basics' })).toHaveAttribute('href', '/learn/greetings');
});

it('shows a visitor the first cards of the deck they chose', async () => {
  at('/flashcards/numbers');
  expect(await screen.findByRole('heading', { name: '6 of its 10 cards' })).toBeInTheDocument();
  expect(screen.getByText('Unu')).toBeInTheDocument();
});

it.each([['/quiz/dict-food', /Greetings & Basics/, '/quiz/greetings'], ['/flashcards/food?type=dictionary', /Greetings & Basics/, '/flashcards/greetings?type=curated']])('lists ours for %s, which needs an account to open', async (path, name, href) => {
  at(path);
  await screen.findByRole('heading', { name: /^(Beginner|The decks)$/ });
  expect(screen.getAllByRole('link', { name }).map(link => link.getAttribute('href'))).toContain(href);
});

it('has a sample for every quiz and every deck of ours', async () => {
  for (const { id } of QUIZ_CATEGORIES) { const { unmount } = at(`/quiz/${id}`); expect(await screen.findByRole('heading', { name: /of its \d+ questions$/ }), id).toBeInTheDocument(); unmount(); }
  for (const { topic } of GUIDED_DECKS) { const { unmount } = at(`/flashcards/${topic}`); expect(await screen.findByRole('heading', { name: /of its \d+ cards$/ }), topic).toBeInTheDocument(); unmount(); }
});
