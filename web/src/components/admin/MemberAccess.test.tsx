import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser, MemberChange } from '../../hooks/useAdminQuery';
import { changeWords, dayAndTime, paidPlan } from '../../lib/memberWords';
import { AdminChanges } from './AdminChanges';
import { AdminUserDetail } from './AdminUserDetail';
import { AdminUsers } from './AdminUsers';

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ userId: 'user_admin', isSignedIn: true, getToken: async () => 'token' }) }));
vi.mock('./AdminLayout', () => ({ AdminLayout: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const demo = {
  user_id: 'user_ana', email: 'ana@example.com', first_name: 'Ana', last_name: 'Example', image_url: null,
  is_premium: false, is_whitelisted: false, given_premium: false, is_banned: false, can_change_ban: true, is_owner: false, role: null,
  plan_name: null, subscription_status: null, paid_until: null, created_at: '1790000000000', last_sign_in: null, last_activity: null,
  total_conversations: 0, total_messages: 0, total_quizzes: 0, total_games: 0, today_chat: 0, today_games: 0, today_quizzes: 0,
  skill_level: null, learning_goal: null, onboarding_completed: true,
} as AdminUser;

let person: AdminUser;
let history: MemberChange[];
let sent: { url: string; body: unknown }[];
let answer: () => Response | Promise<Response>;
let reads: number;

beforeEach(() => {
  person = demo; history = []; sent = []; reads = 0;
  answer = () => {
    const body = sent[sent.length - 1].body as Record<string, boolean>;
    person = { ...person, is_banned: body.banned ?? person.is_banned, is_whitelisted: body.friends_family ?? person.is_whitelisted,
      given_premium: body.given_premium ?? person.given_premium, role: body.is_admin === undefined ? person.role : body.is_admin ? 'admin' : null };
    return Response.json({ success: true, user: person, message: 'Saved' });
  };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === 'PATCH') { sent.push({ url, body: JSON.parse(String(init.body)) }); return answer(); }
    if (url.endsWith('/api/admin/member-changes')) return Response.json(history);
    if (url.includes('/api/admin/users?')) return Response.json({ users: [person], total: 1, page: 1, per_page: 20, total_pages: 1 });
    reads += 1;
    return Response.json(person);
  }));
});
afterEach(() => vi.unstubAllGlobals());

function open(path = `/admin/users/${person.user_id}`) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/admin/users" element={<AdminUsers />} />
    <Route path="/admin/users/:userId" element={<AdminUserDetail />} />
    <Route path="/admin/changes" element={<AdminChanges />} />
  </Routes></MemoryRouter></QueryClientProvider>);
  return userEvent.setup();
}
const sheet = () => screen.findByRole('dialog');

describe('what a person has', () => {
  it.each([
    [{}, 'Give: Friends & Family', 'Give', { friends_family: true }, 'Ana Example has Friends & Family.'],
    [{ is_whitelisted: true }, 'Take away: Friends & Family', 'Take away', { friends_family: false }, 'Ana Example no longer has Friends & Family.'],
    [{ is_whitelisted: true }, 'Give: Premium from an admin', 'Give', { given_premium: true }, 'Ana Example has Premium.'],
    [{ given_premium: true }, 'Take away: Premium from an admin', 'Take away', { given_premium: false }, 'Ana Example no longer has the Premium you gave.'],
    [{}, 'Make admin: Admin', 'Make admin', { is_admin: true, given_premium: true }, 'Ana Example is an admin.'],
    [{ is_whitelisted: true }, 'Make admin: Admin', 'Make admin', { is_admin: true }, 'Ana Example is an admin.'],
    [{ role: 'admin', given_premium: true }, 'Remove admin: Admin', 'Remove admin', { is_admin: false }, 'Ana Example is no longer an admin.'],
    [{}, 'Ban: Banned', 'Ban', { banned: true }, 'Ana Example is banned.'],
    [{ is_banned: true }, 'Lift ban: Banned', 'Lift ban', { banned: false }, 'Ana Example can use HåfaGPT again.'],
  ])('%o, %s: asks, sends only that, and says so', async (has, row, confirm, body, done) => {
    person = { ...demo, ...has };
    const user = open();
    await user.click(await screen.findByRole('button', { name: row }));
    expect(sent).toEqual([]);
    await user.click(within(await sheet()).getByRole('button', { name: confirm }));
    expect(await screen.findByRole('status')).toHaveTextContent(done);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toMatch(/\/api\/admin\/members\/user_ana$/);
    expect(sent[0].body).toEqual(body);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says what a ban does, warns about a paid plan, and does nothing on Cancel', async () => {
    person = { ...demo, is_premium: true, plan_name: 'Premium', subscription_status: 'active' };
    const user = open();
    const ban = await screen.findByRole('button', { name: 'Ban: Banned' });
    await user.click(ban);
    const asked = await sheet();
    expect(asked).toHaveAccessibleName('Ban Ana Example?');
    expect(asked).toHaveTextContent('can’t use HåfaGPT with this account until you lift the ban. Nothing they saved is deleted.');
    expect(asked).toHaveTextContent('still sign in to manage or cancel their plan, or to delete their account');
    expect(asked).toHaveTextContent('A ban doesn’t cancel it.');
    await user.click(within(asked).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(ban).toHaveFocus());
    expect(sent).toEqual([]);
  });

  it('warns someone about to lock themselves out', async () => {
    person = { ...demo, user_id: 'user_admin', role: 'admin' };
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Remove admin: Admin' }));
    expect(await sheet()).toHaveTextContent('This is your own account. You will lose these admin pages.');
  });

  it('offers no way to ban the owner or take their admin away', async () => {
    person = { ...demo, is_owner: true, role: 'admin', can_change_ban: false };
    open();
    expect(await screen.findByText('Owner')).toBeInTheDocument();
    expect(screen.getAllByText('This is the owner, so this can’t be changed here.')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^(Ban|Remove admin)/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Give: Friends & Family' })).toBeInTheDocument();
  });

  it.each([false, undefined])('says a ban can’t be changed instead of offering it, when the server says %s', async open_ => {
    person = { ...demo, is_banned: true, can_change_ban: open_ };
    open();
    expect(await screen.findByText('Bans can’t be changed right now.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ban/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Make admin: Admin' })).toBeInTheDocument();
  });

  it.each([
    ['the server says why', () => Response.json({ error: 'Changes to members are paused for a few minutes.', detail: null }, { status: 409 }), /^Changes to members are paused for a few minutes\.$/],
    ['the answer was lost on the server', () => Response.json({ error: "We couldn't confirm whether this was saved. Reload this person to check." }, { status: 503 }), /confirm whether this was saved\. This page shows what is saved now\.$/],
    ['the connection drops', () => Promise.reject(new TypeError('Load failed')), /confirm whether this was saved\. This page shows what is saved now\.$/],
    ['it was saved but could not be shown', () => Response.json({ error: 'Saved. Reload this person to see it.' }, { status: 503 }), /^Saved\.$/],
    ['a fault with private words', () => Response.json({ error: 'psycopg private' }, { status: 500 }), /^We couldn’t confirm/],
  ])('reads the person again when %s', async (_, reply, words) => {
    answer = () => { person = { ...demo, is_banned: true }; return reply(); };
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Ban: Banned' }));
    await user.click(within(await sheet()).getByRole('button', { name: 'Ban' }));
    expect(within(await screen.findByRole('alert')).getByText(words)).toBeInTheDocument();
    expect(reads).toBe(2);
    expect(await screen.findByRole('button', { name: 'Lift ban: Banned' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

it.each([
  [{}, 'None', false],
  [{ subscription_status: 'unknown' }, 'We can’t tell right now', false],
  [{ plan_name: 'Premium', subscription_status: 'active' }, 'Premium, active', true],
  [{ plan_name: 'Premium', subscription_status: 'canceled', paid_until: '2027-01-20T02:00:00+00:00' }, 'Premium, canceled. Paid until Jan 20, 2027', true],
  [{ plan_name: 'Premium', subscription_status: 'past_due' }, 'Premium, the last payment didn’t go through', false],
  [{ plan_name: 'Friends & Family', subscription_status: 'active' }, 'None', false],
])('says %o as "%s"', (has, text, running) => {
  expect(paidPlan({ ...demo, ...has })).toEqual({ text, running });
});

it('writes every time one way, from Clerk and from us', () => {
  const at = new Date(2026, 11, 28, 14, 0);
  expect(dayAndTime(at.toISOString()).replace(/\s/g, ' ')).toBe('Dec 28, 2026, 2:00 PM');
  expect(dayAndTime(String(at.getTime()))).toBe(dayAndTime(at.toISOString()));
  expect([dayAndTime(null), dayAndTime('soon')]).toEqual(['—', '—']);
});

it('never calls anyone Free in the list, which does not know who pays', async () => {
  open('/admin/users');
  expect(await screen.findAllByRole('link', { name: 'Ana Example' })).toHaveLength(2);
  expect(screen.queryByText(/Free/)).not.toBeInTheDocument();
});

describe('the last changes', () => {
  const line = (field: string, on: boolean, more = {}): MemberChange => ({ changed_at: '2027-01-02T03:04:05Z', changed_by: 'user_admin',
    changed_by_name: 'Demo Admin', member_id: 'user_ana', member_name: 'Ana Example', field, new_value: on, ...more });

  it('reads as sentences, also for someone deleted or without a name', async () => {
    history = [line('friends_family', true), line('is_admin', false), line('banned', false, { member_id: 'deleted-account', member_name: null }),
      line('given_premium', true, { changed_by: 'copy-script', changed_by_name: null, member_name: null })];
    open('/admin/changes');
    const lines = await screen.findAllByRole('listitem');
    expect(lines.map(item => item.querySelector('p')!.textContent)).toEqual([
      'Demo Admin gave Ana Example Friends & Family', 'Demo Admin removed Ana Example as an admin',
      'Demo Admin lifted the ban on a deleted account', 'The move from Clerk gave user_ana Premium',
    ]);
    expect(within(lines[0]).getByRole('link', { name: 'Ana Example' })).toHaveAttribute('href', '/admin/users/user_ana?return_to=%2Fadmin%2Fchanges');
  });

  it('says so when there are none', async () => {
    open('/admin/changes');
    expect(await screen.findByText('No changes recorded yet')).toBeInTheDocument();
    expect(screen.getByText('Changes show here once accounts move to our own records.')).toBeInTheDocument();
  });

  it('has words for every field', () => {
    for (const field of ['is_admin', 'friends_family', 'given_premium', 'banned']) for (const on of [true, false]) {
      expect(changeWords({ field, new_value: on })[0]).not.toBe('changed');
    }
  });
});
