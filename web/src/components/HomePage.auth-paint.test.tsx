import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { RETURNING_ACCOUNT_TIMEOUT_MS } from '../lib/clerkSessionHint';
import { HomePage } from './HomePage';

const auth = vi.hoisted(() => ({ isLoaded: false, user: null as null | { id: string; firstName: string } }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => auth, useClerk: () => ({}) }));
vi.mock('../hooks/useConversationsQuery', () => ({ useInitUserData: vi.fn() }));
vi.mock('../hooks/useUserPreferences', () => ({ useUserPreferences: () => ({ preferences: {}, needsOnboarding: false }) }));
vi.mock('../hooks/useHomepageData', () => ({ useHomepageData: () => ({ isLoading: true }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true }) }));
vi.mock('./AuthButton', () => ({ AuthButton: () => null }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false, playbackSource: null, speechError: null }) }));
vi.mock('./TodayPlanCard', () => ({ TodayPlanCard: () => <p>The plan card</p> }));
vi.mock('./OnboardingModal', () => ({ OnboardingModal: () => null }));
const clearSessionCookie = () => { document.cookie = '__client_uat=; expires=Thu, 01 Jan 1970 00:00:00 GMT'; };
afterEach(() => { vi.useRealTimers(); auth.isLoaded = false; auth.user = null; clearSessionCookie(); });

const home = () => <QueryClientProvider client={new QueryClient()}><MemoryRouter><HomePage /></MemoryRouter></QueryClientProvider>;

it.each([['no session cookie', ''], ['a signed-out session cookie', '__client_uat=0']])('shows a guest real Home before Clerk loads with %s', (_name, cookie) => {
  if (cookie) document.cookie = cookie;
  render(home());
  expect(screen.getByText('Start with the first lesson')).toBeInTheDocument();
  expect(screen.queryByText('We could not check your sign-in')).not.toBeInTheDocument();
});

it('gives a visitor the words first, and says what needs an account before the tap', () => {
  auth.isLoaded = true;
  render(home());
  expect(screen.getByRole('searchbox', { name: /Look up a word/ })).toBeInTheDocument();
  for (const phrase of ['Buenas dias', "Månnge'", 'Buenas noches']) expect(screen.getAllByText(phrase).length).toBeGreaterThan(0);
  expect(screen.getByRole('link', { name: 'Start the lesson' })).toHaveAttribute('href', '/learn/greetings');
  for (const [name, note] of [[/Flashcards/, 'Free account'], [/Quizzes/, 'Free account'], [/Games/, 'Free account'], [/Conversation practice/, 'Free account'], [/Stories/, 'Free, no account']] as const) {
    expect(within(screen.getByRole('link', { name })).getByText(note)).toBeInTheDocument();
  }
  expect(screen.getByText('No fluent speaker has checked these words yet.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Why HåfaGPT was built' })).toHaveAttribute('href', '/about');
});

it('opens signed-in Home with where they left off, then every practice one tap away', () => {
  auth.isLoaded = true;
  auth.user = { id: 'stand-in-account', firstName: 'Learner' };
  render(home());
  const session = screen.getByText('The plan card');
  const after = (element: HTMLElement) => Boolean(session.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(after(screen.getByRole('searchbox'))).toBe(true);
  for (const [name, href] of [[/Flashcards/, '/flashcards'], [/Quizzes/, '/quiz'], [/Games/, '/games'], [/Stories/, '/stories'], [/Conversation practice/, '/practice'], [/^All the tools$/, '/library'], [/Translate/, '/chat?intent=translate']] as const) {
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
  }
  expect(screen.queryByText('Free account')).not.toBeInTheDocument();
});

it('never substitutes guest Home while a returning account takes a long time to resolve', () => {
  document.cookie = '__client_uat=1793750000';
  vi.useFakeTimers();
  const view = render(home());
  expect(screen.getByRole('status')).toHaveTextContent('Loading your home page');
  expect(screen.queryByText('Start with the first lesson')).not.toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(RETURNING_ACCOUNT_TIMEOUT_MS); });
  expect(screen.getByRole('heading', { name: 'We could not check your sign-in' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  expect(screen.queryByText('Start with the first lesson')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Learn Chamorro at home' })).not.toBeInTheDocument();
  auth.isLoaded = true;
  auth.user = { id: 'stand-in-account', firstName: 'Learner' };
  view.rerender(home());
  expect(screen.getByRole('heading', { level: 1, name: /Håfa Adai\s*, Learner/ })).toBeInTheDocument();
  expect(screen.queryByText('Start with the first lesson')).not.toBeInTheDocument();
});
