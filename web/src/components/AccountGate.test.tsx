import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountGate } from './AccountGate';
import { AdminRoute } from './admin/AdminRoute';
import { useSubscription, type UsageType } from '../hooks/useSubscription';
import { formatUsageSummary } from '../lib/usageDisplay';

const clerk = vi.hoisted(() => ({ signedIn: true, sessionId: 'session-1', getToken: async (): Promise<string> => 'token', openUserProfile: vi.fn(), signOut: vi.fn() }));
vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: clerk.signedIn, userId: clerk.signedIn ? 'member-1' : null, sessionId: clerk.sessionId, getToken: () => clerk.getToken() }),
  useUser: () => ({ isLoaded: true, user: clerk.signedIn ? { id: 'member-1' } : null }),
  useClerk: () => clerk,
}));

const plain = { admin: false, owner: false, banned: false, premium: false as boolean | null, premium_from: null as string | null, plan_name: null, gift_ends_at: null as string | null };
let me: typeof plain | null;
let gift: boolean;
let asked: string[];
let used: number;
let offline: boolean;

beforeEach(() => {
  me = plain; gift = false; asked = []; used = 0; offline = false; Object.assign(clerk, { signedIn: true, sessionId: 'session-1', getToken: async () => 'token' });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const { pathname } = new URL(String(input), 'http://localhost');
    asked.push(pathname);
    if (offline) throw new TypeError('Load failed');
    if (pathname === '/api/me') return me ? Response.json(me) : new Response('{}', { status: 503 });
    if (pathname === '/api/promo/status') return Response.json({ active: gift, theme: 'default' });
    return Response.json({ chat_count: used, chat_limit: 8, game_count: used, game_limit: 10, quiz_count: used, quiz_limit: 5 });
  }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); onlineManager.setOnline(true); });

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

const KINDS: UsageType[] = ['chat', 'game', 'quiz'];
function Limits() {
  const { canUse, getCount, getLimit, usage } = useSubscription();
  return <>{KINDS.map(kind => <p key={kind} data-testid={kind}>{usage ? `${formatUsageSummary(getCount(kind), getLimit(kind)).trim() || 'nothing'}, ${canUse(kind) ? 'may ask' : 'stopped here'}` : 'not read yet'}</p>)}</>;
}
const limits = () => KINDS.map(kind => screen.getByTestId(kind).textContent);
const openLimits = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><Limits /></MemoryRouter></QueryClientProvider>);

describe('the free limits', () => {
  it.each([
    ['is still on its way', () => { clerk.getToken = async () => 'token'; const real = globalThis.fetch; vi.stubGlobal('fetch', (input: RequestInfo | URL) => String(input).endsWith('/api/me') ? new Promise(() => {}) : real(input)); }],
    ['cannot be asked', () => { me = null; }],
    ['cannot tell', () => { me = { ...plain, premium: null }; }],
  ])('are neither shown nor applied by the page while the plan %s', async (_, unclear) => {
    used = 20;
    unclear();
    openLimits();
    await waitFor(() => expect(limits()).toEqual(['nothing, may ask', 'nothing, may ask', 'nothing, may ask']));
  });

  it('are shown and applied once the server says there is no Premium', async () => {
    used = 9;
    openLimits();
    await waitFor(() => expect(limits()).toEqual(['9/8 used today, stopped here', '9/10 used today, may ask', '9/5 used today, stopped here']));
  });

  it('are not there with Premium', async () => {
    me = { ...plain, premium: true, premium_from: 'friends_family' };
    openLimits();
    await waitFor(() => expect(limits()).toEqual(KINDS.map(() => 'Unlimited today, may ask')));
  });
});

const openAdmin = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><AdminRoute><p>Private admin content</p></AdminRoute></MemoryRouter></QueryClientProvider>,
);

it('says it could not check an admin who is offline, and opens on Try again', async () => {
  offline = true; onlineManager.setOnline(false); me = { ...plain, admin: true };
  openAdmin();
  expect(await screen.findByRole('alert')).toHaveTextContent('We could not check your account');
  offline = false; onlineManager.setOnline(true);
  if (!screen.queryByText('Private admin content')) fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Private admin content')).toBeInTheDocument();
});

it('says so too when the question never gets an answer, and opens if one comes', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let answer: (token: string) => void = () => {};
  clerk.getToken = () => new Promise(resolve => { answer = resolve; });
  me = { ...plain, admin: true };
  openAdmin();
  await act(async () => { await vi.advanceTimersByTimeAsync(9_000); });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
  expect(screen.getByRole('alert')).toHaveTextContent('We could not check your account');
  await act(async () => { answer('token'); });
  expect(await screen.findByText('Private admin content')).toBeInTheDocument();
});

it('asks again after signing out and in, so a lifted ban is over at once', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  me = { ...plain, banned: true };
  const first = open('/', client);
  expect(await screen.findByText('This account is suspended')).toBeInTheDocument();
  first.unmount();
  me = plain; clerk.sessionId = 'session-2';
  open('/', client);
  expect(screen.queryByText('This account is suspended')).not.toBeInTheDocument();
  expect(await screen.findByText('Free')).toBeInTheDocument();
});
