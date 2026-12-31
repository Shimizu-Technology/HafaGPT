import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ theme: 'default', broken: false, throws: false }));
vi.mock('../hooks/useSubscription', () => ({ usePromoStatus: () => ({ data: { theme: mocks.theme } }) }));
vi.mock('./Snowfall', () => ({ get Snowfall() { if (mocks.broken) throw new Error('The file did not load'); return () => { if (mocks.throws) throw new Error('It broke while drawing'); return <p>snow</p>; }; } }));
vi.mock('./Fireworks', () => ({ Fireworks: () => <p>fireworks</p> }));

const show = async () => {
  vi.resetModules();
  const { ChristmasThemeWrapper } = await import('./ChristmasThemeWrapper');
  render(<ChristmasThemeWrapper><p>the site</p></ChristmasThemeWrapper>);
};
const settle = () => new Promise(resolve => setTimeout(resolve, 50));
beforeEach(() => { mocks.theme = 'default'; mocks.broken = false; mocks.throws = false; });
afterEach(cleanup);

it.each([['christmas', 'snow', 'fireworks'], ['newyear', 'fireworks', 'snow']])('shows the %s effect over the site, and only that one', async (theme, seen, other) => {
  mocks.theme = theme;
  await show();
  expect(screen.getByText('the site')).toBeInTheDocument(); // Before the effect has loaded
  expect(await screen.findByText(seen)).toBeInTheDocument();
  expect(screen.queryByText(other)).not.toBeInTheDocument();
});

it('shows nothing extra the rest of the year', async () => {
  await show();
  await settle();
  expect(document.body).toHaveTextContent(/^the site$/);
});

it('keeps the site when the effect breaks while it is drawn', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.theme = 'christmas';
  mocks.throws = true;
  await show();
  await settle();
  expect(document.body).toHaveTextContent(/^the site$/);
});

it('keeps the site when the effect cannot load', async () => {
  mocks.theme = 'christmas';
  mocks.broken = true;
  await show();
  await settle();
  await waitFor(() => expect(document.body).toHaveTextContent(/^the site$/));
});
