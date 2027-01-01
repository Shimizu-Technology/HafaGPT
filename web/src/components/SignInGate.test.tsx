import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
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
