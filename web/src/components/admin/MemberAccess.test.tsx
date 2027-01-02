import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser, MemberChange } from '../../hooks/useAdminQuery';
import { changeWords, dayAndTime, paidPlan } from '../../lib/memberWords';
import { AdminChanges } from './AdminChanges';
import { AdminUserDetail } from './AdminUserDetail';
import { AdminUsers } from './AdminUsers';

const clerk = vi.hoisted(() => ({ getToken: async (): Promise<string> => 'token' }));
vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ userId: 'user_admin', isSignedIn: true, getToken: () => clerk.getToken() }) }));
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
let read: () => Response | Promise<Response>;

beforeEach(() => {
  person = demo; history = []; sent = []; reads = 0; clerk.getToken = async () => 'token'; read = () => Response.json(person);
  answer = () => {
    const body = sent[sent.length - 1].body as Record<string, boolean>;
    person = { ...person, is_banned: body.banned ?? person.is_banned, is_whitelisted: body.friends_family ?? person.is_whitelisted,
      given_premium: body.given_premium ?? person.given_premium, role: body.is_admin === undefined ? person.role : body.is_admin ? 'admin' : null };
    return Response.json({ success: true, user: person, message: 'Saved' });
  };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === 'PATCH') { sent.push({ url, body: JSON.parse(String(init.body)) }); return answer(); }
    if (init?.method === 'POST') { sent.push({ url, body: null }); return Response.json({ success: true, message: 'Saved' }); }
    if (url.endsWith('/api/admin/member-changes')) return Response.json(history);
    if (url.includes('/api/admin/users?')) return Response.json({ users: [person], total: 1, page: 1, per_page: 20, total_pages: 1 });
    reads += 1;
    return read();
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); onlineManager.setOnline(true); });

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

describe('while Clerk decides, where Friends & Family and given Premium are one', () => {
  beforeEach(() => {
    person = { ...demo, can_change_ban: false };
    answer = () => {
      const body = sent[sent.length - 1].body as Record<string, boolean>;
      const friends = body.friends_family ?? person.is_whitelisted;
      person = { ...person, is_whitelisted: friends, given_premium: !friends && !!(body.given_premium ?? (body.friends_family === undefined && person.given_premium)) };
      return Response.json({ success: true, user: person, message: 'Saved' });
    };
  });

  it('offers no Premium to someone who has it from Friends & Family, and warns that both go together', async () => {
    person = { ...person, is_whitelisted: true };
    const user = open();
    expect(await screen.findByText('Included with Friends & Family.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Premium from an admin/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/separate from Friends & Family/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Take away: Friends & Family' }));
    expect(await sheet()).toHaveTextContent('For now this also takes away any Premium an admin gave them.');
    await user.click(within(await sheet()).getByRole('button', { name: 'Take away' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Ana Example no longer has Friends & Family.');
    expect(await screen.findByRole('button', { name: 'Give: Premium from an admin' })).toBeInTheDocument();
  });

  it('gives Premium to someone without Friends & Family', async () => {
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Give: Premium from an admin' }));
    await user.click(within(await sheet()).getByRole('button', { name: 'Give' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Ana Example has Premium.');
  });
});

it.each([
  ['Give: Premium from an admin', 'Give'], ['Give: Friends & Family', 'Give'], ['Make admin: Admin', 'Make admin'], ['Ban: Banned', 'Ban'],
])('%s: never says it is done when the person who comes back does not show it', async (row, confirm) => {
  answer = () => Response.json({ success: true, user: person, message: 'Saved' });
  const user = open();
  await user.click(await screen.findByRole('button', { name: row }));
  await user.click(within(await sheet()).getByRole('button', { name: confirm }));
  expect(await screen.findByText('That wasn’t saved as asked. This page shows what is saved now.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: row })).toBeInTheDocument();
});

describe('without a connection', () => {
  const drop = () => { vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false); onlineManager.setOnline(false); read = () => Promise.reject(new TypeError('Load failed')); window.dispatchEvent(new Event('offline')); };
  const back = () => { vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true); onlineManager.setOnline(true); read = () => Response.json(person); window.dispatchEvent(new Event('online')); };
  const unconfirmed = /^We couldn’t confirm whether this was saved\. Reload this person to check\.$/;

  it('fails at once and is never sent when the connection returns', async () => {
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Ban: Banned' }));
    const ban = within(await sheet()).getByRole('button', { name: 'Ban' });
    drop();
    await user.click(ban);
    expect(await screen.findByText(unconfirmed)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await act(async () => { back(); await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(sent).toEqual([]);
  });

  it('is not sent later when it was still being prepared', async () => {
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Ban: Banned' }));
    const ban = within(await sheet()).getByRole('button', { name: 'Ban' });
    let ready: (token: string) => void = () => {};
    clerk.getToken = () => new Promise(resolve => { ready = resolve; });
    await user.click(ban);
    act(drop);
    expect(await screen.findByText(unconfirmed)).toBeInTheDocument();
    await act(async () => { back(); ready('token'); await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(sent).toEqual([]);
  });

  it('says it is not confirmed when the connection goes after sending', async () => {
    answer = () => new Promise(() => {});
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Ban: Banned' }));
    await user.click(within(await sheet()).getByRole('button', { name: 'Ban' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    act(drop);
    expect(await screen.findByText(unconfirmed)).toBeInTheDocument();
    await act(async () => { back(); await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(sent).toHaveLength(1);
  });

  it('does not send the welcome steps or the learning preferences later either', async () => {
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Show again' }));
    const again = within(await sheet()).getByRole('button', { name: 'Show again' });
    drop();
    await user.click(again);
    expect(await screen.findByText(unconfirmed)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await act(async () => { back(); await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(sent).toEqual([]);
  });
});

it('claims to show what is saved only after reading it again', async () => {
  answer = () => { read = () => Response.json({ error: 'private' }, { status: 500 }); return Response.json({ error: 'private' }, { status: 500 }); };
  const user = open();
  await user.click(await screen.findByRole('button', { name: 'Ban: Banned' }));
  await user.click(within(await sheet()).getByRole('button', { name: 'Ban' }));
  expect(await screen.findByText('We couldn’t confirm whether this was saved. Reload this person to check.')).toBeInTheDocument();
});

it('keeps one place for good news and a new one for each problem, so a screen reader hears both', async () => {
  const user = open();
  const said = await screen.findByRole('status');
  answer = () => Response.json({ error: 'Nothing was changed. Please try again.' }, { status: 503 });
  await user.click(screen.getByRole('button', { name: 'Ban: Banned' }));
  await user.click(within(await sheet()).getByRole('button', { name: 'Ban' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was changed. Please try again.');
  expect(screen.getByRole('status')).toBe(said);
  expect(said).toBeEmptyDOMElement();
  await user.click(await screen.findByRole('button', { name: 'Show again' }));
  await user.click(within(await sheet()).getByRole('button', { name: 'Show again' }));
  await waitFor(() => expect(said).toHaveTextContent('The welcome steps will show again.'));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('sends once for a double tap', async () => {
  const user = open();
  await user.click(await screen.findByRole('button', { name: 'Ban: Banned' }));
  const ban = within(await sheet()).getByRole('button', { name: 'Ban' });
  act(() => { ban.click(); ban.click(); });
  expect(await screen.findByRole('status')).toHaveTextContent('Ana Example is banned.');
  expect(sent).toHaveLength(1);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await user.click(screen.getByRole('button', { name: 'Show again' }));
  const again = within(await sheet()).getByRole('button', { name: 'Show again' });
  act(() => { again.click(); again.click(); });
  expect(await screen.findByText('The welcome steps will show again.')).toBeInTheDocument();
  expect(sent).toHaveLength(2);
});

it.each([
  ['a change', 'Ban: Banned'], ['the welcome steps', 'Show again'],
])('drops an open question about %s when the browser goes to another person', async (_, row) => {
  const people: Record<string, AdminUser> = { user_ana: demo, user_ben: { ...demo, user_id: 'user_ben', first_name: 'Ben' } };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  for (const [id, one] of Object.entries(people)) client.setQueryData(['admin', 'user', id], one);
  const router = createMemoryRouter([{ path: '/admin/users/:userId', element: <AdminUserDetail /> }], { initialEntries: ['/admin/users/user_ben', '/admin/users/user_ana'], initialIndex: 1 });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: row }));
  await sheet();
  await act(async () => { await router.navigate(-1); });
  expect(await screen.findByRole('heading', { level: 1, name: 'Ben Example' })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.body.style.overflow).not.toBe('hidden');
  expect(sent).toEqual([]);
});

const gone = () => Response.json({ error: 'This account no longer exists.', detail: null }, { status: 404 });
it.each([
  ['the change says so', () => gone()],
  ['only the next read says so', () => { read = gone; return Response.json({ error: 'private' }, { status: 500 }); }],
])('takes a deleted person off the page when %s', async (_, reply) => {
  answer = reply;
  const user = open();
  await user.click(await screen.findByRole('button', { name: 'Ban: Banned' }));
  await user.click(within(await sheet()).getByRole('button', { name: 'Ban' }));
  expect(await screen.findByRole('heading', { name: 'This account no longer exists' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Friends|Premium|Admin|Ban|again/ })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Back to Users/ })).toBeInTheDocument();
});

it('keeps the keyboard on the page when a refused change takes its button away', async () => {
  answer = () => { person = { ...person, can_change_ban: false }; return Response.json({ error: 'Bans can’t be changed right now.' }, { status: 409 }); };
  const user = open();
  await user.click(await screen.findByRole('button', { name: 'Ban: Banned' }));
  await user.click(within(await sheet()).getByRole('button', { name: 'Ban' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Ban: Banned' })).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
});

it.each([
  [{}, 'None', false],
  [{ subscription_status: 'unknown' }, 'We can’t tell right now', false],
  [{ plan_name: 'Premium', subscription_status: 'active' }, 'Premium, active', true],
  [{ plan_name: 'Premium', subscription_status: 'canceled', paid_until: new Date(2027, 0, 20, 12).toISOString() }, 'Premium, canceled. Paid until Jan 20, 2027', true],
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
