import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminRoute } from './AdminRoute';

const auth = vi.hoisted(() => ({ isLoaded: false, user: null as null | { id: string } }));
const me = vi.hoisted(() => ({ data: undefined as undefined | { admin: boolean }, isError: false, refetch: vi.fn() }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => auth }));
vi.mock('../../hooks/useMe', () => ({ useMe: () => me }));
afterEach(() => { vi.useRealTimers(); Object.assign(auth, { isLoaded: false, user: null }); Object.assign(me, { data: undefined, isError: false }); me.refetch.mockReset(); });

const page = () => <MemoryRouter><AdminRoute><p>Private admin content</p></AdminRoute></MemoryRouter>;
const hidden = () => expect(screen.queryByText('Private admin content')).not.toBeInTheDocument();

it('offers recovery without exposing protected content when auth stalls', () => {
  vi.useFakeTimers();
  const { rerender } = render(page());
  hidden();
  act(() => { vi.advanceTimersByTime(3000); });
  expect(screen.getByRole('alert')).toHaveTextContent('We could not check your sign-in');
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  auth.isLoaded = true; auth.user = { id: 'admin-1' }; me.data = { admin: true };
  rerender(page());
  expect(screen.getByText('Private admin content')).toBeInTheDocument();
});

it('waits for the server, and turns away someone who is not an admin', () => {
  auth.isLoaded = true; auth.user = { id: 'member-1' };
  const { rerender } = render(page());
  hidden();
  expect(screen.queryByText('Access Denied')).not.toBeInTheDocument();
  me.data = { admin: false };
  rerender(page());
  expect(screen.getByRole('heading', { name: 'Access Denied' })).toBeInTheDocument();
  hidden();
});

it('says it could not check, rather than denying, and asks again', () => {
  auth.isLoaded = true; auth.user = { id: 'admin-1' }; me.isError = true;
  render(page());
  hidden();
  expect(screen.getByRole('alert')).toHaveTextContent('We could not check your account');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(me.refetch).toHaveBeenCalledOnce();
});
