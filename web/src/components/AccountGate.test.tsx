import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccountGate } from './AccountGate';
import { useSubscription } from '../hooks/useSubscription';

const clerk = vi.hoisted(() => ({ signedIn: true, openUserProfile: vi.fn(), signOut: vi.fn() }));
vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: clerk.signedIn, userId: clerk.signedIn ? 'member-1' : null, sessionId: 'session-1', getToken: async () => 'token' }),
  useClerk: () => clerk,
}));

const plain = { admin: false, owner: false, banned: false, premium: false as boolean | null, premium_from: null as string | null, plan_name: null, gift_ends_at: null as string | null };
let me: typeof plain | null;
let gift: boolean;
let asked: string[];

beforeEach(() => {
  me = plain; gift = false; asked = []; clerk.signedIn = true;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const { pathname } = new URL(String(input), 'http://localhost');
    asked.push(pathname);
    if (pathname === '/api/me') return me ? Response.json(me) : new Response('{}', { status: 503 });
    if (pathname === '/api/promo/status') return Response.json({ active: gift, theme: 'default' });
    return Response.json({ chat_count: 0, chat_limit: 8, game_count: 0, game_limit: 10, quiz_count: 0, quiz_limit: 5 });
  }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

function Plan() {
  const { isPremium, premiumUnknown, isLoading } = useSubscription();
  return <p>{isLoading ? 'Checking' : premiumUnknown ? 'Unknown' : isPremium ? 'Premium' : 'Free'}</p>;
}
const open = (path = '/', client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => render(
  <QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><AccountGate><Plan /></AccountGate></MemoryRouter></QueryClientProvider>,
);

it('shows the site at once and never asks about a guest', async () => {
  clerk.signedIn = false;
  open();
  expect(screen.getByText(/Free|Checking/)).toBeInTheDocument();
  await waitFor(() => expect(asked).toContain('/api/promo/status'));
  expect(asked).not.toContain('/api/me');
});

it('shows a suspended person the page that says so, with their plan and account still theirs', async () => {
  me = { ...plain, banned: true };
  open('/games');
  expect(await screen.findByRole('heading', { level: 1, name: 'This account is suspended' })).toBeInTheDocument();
  expect(screen.queryByText('Free')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'support@shimizu-technology.com' })).toHaveAttribute('href', 'mailto:support@shimizu-technology.com');
  fireEvent.click(screen.getByRole('button', { name: 'Manage plan or account' }));
  expect(clerk.openUserProfile).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(clerk.signOut).toHaveBeenCalledOnce();
});

it.each(['/privacy', '/support/'])('leaves %s open to a suspended person', async path => {
  me = { ...plain, banned: true };
  open(path);
  expect(await screen.findByText('Free')).toBeInTheDocument();
  expect(screen.queryByText('This account is suspended')).not.toBeInTheDocument();
});

it('shows neither Free nor Premium when the server cannot tell', async () => {
  me = { ...plain, premium: null };
  open();
  expect(await screen.findByText('Unknown')).toBeInTheDocument();
});

it('shows the site, and no plan, when the server cannot be asked', async () => {
  me = null;
  open();
  expect(await screen.findByText('Unknown')).toBeInTheDocument();
});

it('asks again when the free gift ends, so an open page stops saying Premium', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  gift = true;
  me = { ...plain, premium: true, premium_from: 'gift', gift_ends_at: new Date(Date.now() + 60_000).toISOString() };
  open();
  expect(await screen.findByText('Premium')).toBeInTheDocument();
  gift = false; me = plain; asked = [];
  await act(async () => { await vi.advanceTimersByTimeAsync(59_000); });
  expect(asked).toEqual([]);
  await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
  expect(await screen.findByText('Free')).toBeInTheDocument();
  expect([...asked].sort()).toEqual(['/api/me', '/api/promo/status', '/api/usage/today']);
});
